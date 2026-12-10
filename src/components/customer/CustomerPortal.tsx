import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  CreditCard,
  FileText,
  HelpCircle,
  IdCard,
  LogOut,
  MapPin,
  MessageSquarePlus,
  Moon,
  PackageCheck,
  Phone,
  Plus,
  QrCode,
  ScrollText,
  Search,
  ShieldCheck,
  ShoppingBag,
  Sun,
  Trash2,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatFirebaseErrorMessage } from '../../lib/firebase.ts';
import {
  computeDaysInclusive,
  formatDateID,
  formatIDR,
  getBookingStatusPresentation,
  getConditionLabel,
  getPaymentStatusPresentation,
  getRentalStatusPresentation,
} from '../../lib/utils.ts';
import {
  type AvailabilityResultItem,
  type BookingDraftItem,
  type CatalogProduct,
  type Category,
  isAuthorizedAdminUser,
  type RentalPolicy,
} from '../../types/bumb.ts';
import { AuthPanel } from '../auth/AuthPanel.tsx';
import { ArchiveImage } from '../common/ArchiveImage.tsx';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { FeedbackModal, type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

type CustomerView =
  | 'HOME'
  | 'DETAIL'
  | 'BOOKING_FORM'
  | 'BOOKING_SUCCESS'
  | 'TRACKER'
  | 'ACCOUNT'
  | 'SOP';

function shiftDateStr(dateStr: string, deltaDays: number): string {
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  d.setUTCDate(d.getUTCDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

interface CustomerPortalProps {
  onOpenAdminWorkspace: () => void;
}

export function CustomerPortal({ onOpenAdminWorkspace }: CustomerPortalProps) {
  const { appUser, darkMode, toggleDarkMode, signInWithGoogle, logout, refreshUser } =
    useAuth();

  const [view, setView] = React.useState<CustomerView>('HOME');
  const [categories, setCategories] = React.useState<Category[]>([]);
  const [products, setProducts] = React.useState<CatalogProduct[]>([]);
  const [loadingCatalog, setLoadingCatalog] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategorySlug, setActiveCategorySlug] = React.useState('semua');

  const [selectedProduct, setSelectedProduct] = React.useState<CatalogProduct | null>(
    null
  );
  const [cart, setCart] = React.useState<BookingDraftItem[]>([]);

  // Shared booking date range
  const todayStr = new Date().toISOString().slice(0, 10);
  const defaultEnd = new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10);
  const [startDate, setStartDate] = React.useState(todayStr);
  const [endDate, setEndDate] = React.useState(defaultEnd);
  const [detailQty, setDetailQty] = React.useState(1);

  // Live availability check state
  const [checkingAvail, setCheckingAvail] = React.useState(false);
  const [availResult, setAvailResult] = React.useState<{
    days: number;
    allAvailable: boolean;
    estimatedTotal: number;
    items: AvailabilityResultItem[];
  } | null>(null);
  const [availError, setAvailError] = React.useState<string | null>(null);

  // Booking form fields
  const [fullName, setFullName] = React.useState('');
  const [phone, setPhone] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [organizationName, setOrganizationName] = React.useState('');
  const [purpose, setPurpose] = React.useState('');
  const [preferredPaymentPlan, setPreferredPaymentPlan] = React.useState<'DP' | 'FULL' | 'COD'>('DP');
  const [customerNotes, setCustomerNotes] = React.useState('');
  const [agreedSop, setAgreedSop] = React.useState(false);
  const [formErrors, setFormErrors] = React.useState<Record<string, string>>({});
  const [submittingBooking, setSubmittingBooking] = React.useState(false);

  // SOP Policy state
  const [policy, setPolicy] = React.useState<RentalPolicy | null>(null);

  // Tutorial Sewa & FAQ state
  const [activeTutorialStep, setActiveTutorialStep] = React.useState(0);
  const [faqCategory, setFaqCategory] = React.useState<'semua' | 'sewa' | 'pembayaran' | 'aturan'>('semua');
  const [openFaqId, setOpenFaqId] = React.useState<string | null>('faq-1');

  // Confirmation state
  const [confirmedBooking, setConfirmedBooking] = React.useState<{
    bookingCode: string;
    customerName: string;
    startDate: string;
    endDate: string;
    estimatedTotal: number;
    days: number;
  } | null>(null);

  // Tracker & Post-approval Payment state
  const [trackInput, setTrackInput] = React.useState('');
  const [trackingLoading, setTrackingLoading] = React.useState(false);
  const [trackedResult, setTrackedResult] = React.useState<any>(null);
  const [trackError, setTrackError] = React.useState<string | null>(null);
  const [payPlan, setPayPlan] = React.useState<'FULL' | 'DP' | 'COD'>('DP');
  const [payMethod, setPayMethod] = React.useState<'TRANSFER' | 'QRIS' | 'CASH'>('TRANSFER');
  const [payAmount, setPayAmount] = React.useState<number>(0);
  const [payNote, setPayNote] = React.useState('');
  const [submittingPay, setSubmittingPay] = React.useState(false);

  // Customer Account state
  const [myData, setMyData] = React.useState<{
    bookings: any[];
    rentals: any[];
    complaints: any[];
  } | null>(null);
  const [loadingAccount, setLoadingAccount] = React.useState(false);
  const [profileForm, setProfileForm] = React.useState({
    fullName: '',
    phone: '',
    organizationName: '',
  });
  const [complaintForm, setComplaintForm] = React.useState({
    subject: '',
    description: '',
    priority: 'MEDIUM',
  });

  // Auth modal
  const [authDialogOpen, setAuthDialogOpen] = React.useState(false);
  const [switchingAccount, setSwitchingAccount] = React.useState(false);
  const [switchAccountError, setSwitchAccountError] = React.useState<string | null>(null);

  // Figma feedback modal
  const [feedback, setFeedback] = React.useState<FeedbackModalState>({
    open: false,
    kicker: '',
    title: '',
    description: '',
  });

  React.useEffect(() => {
    if (appUser) {
      setFullName((prev) => prev || appUser.fullName);
      setEmail((prev) => prev || appUser.email);
      if (appUser.phone) setPhone((prev) => prev || appUser.phone!);
      if (appUser.organizationName) {
        setOrganizationName((prev) => prev || appUser.organizationName!);
      }
      setProfileForm({
        fullName: appUser.fullName,
        phone: appUser.phone || '',
        organizationName: appUser.organizationName || '',
      });
    }
  }, [appUser]);

  const loadCatalog = React.useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const [data, sopRes] = await Promise.all([
        apiFetch<{ categories: Category[]; products: CatalogProduct[] }>('/api/catalog'),
        apiFetch<{ policy: RentalPolicy | null }>('/api/sop').catch(() => ({ policy: null })),
      ]);
      setCategories(data.categories);
      setProducts(data.products);
      if (sopRes.policy) setPolicy(sopRes.policy);
    } catch (err: any) {
      setCatalogError(err.message || 'Gagal memuat katalog.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  React.useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const loadMyAccount = React.useCallback(async () => {
    if (!appUser) return;
    setLoadingAccount(true);
    try {
      const data = await apiFetch<{
        bookings: any[];
        rentals: any[];
        complaints: any[];
      }>('/api/my/rentals');
      setMyData(data);
    } catch (err: any) {
      console.error(err);
    } finally {
      setLoadingAccount(false);
    }
  }, [appUser]);

  React.useEffect(() => {
    if (view === 'ACCOUNT' && appUser) {
      loadMyAccount();
    }
  }, [view, appUser, loadMyAccount]);

  const filteredProducts = React.useMemo(() => {
    return products.filter((p) => {
      const matchCat =
        activeCategorySlug === 'semua' || p.categorySlug === activeCategorySlug;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return matchCat && matchSearch;
    });
  }, [products, activeCategorySlug, searchQuery]);

  const openProductDetail = (prod: CatalogProduct) => {
    setSelectedProduct(prod);
    setDetailQty(1);
    setAvailResult(null);
    setAvailError(null);
    setView('DETAIL');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleCheckAvailability = async (
    itemsToCheck: Array<{ productId: number; quantity: number }>
  ) => {
    setCheckingAvail(true);
    setAvailError(null);
    try {
      const data = await apiFetch<{
        days: number;
        allAvailable: boolean;
        estimatedTotal: number;
        items: AvailabilityResultItem[];
      }>('/api/availability/check', {
        method: 'POST',
        body: JSON.stringify({
          startDate,
          endDate,
          items: itemsToCheck,
        }),
      });
      setAvailResult(data);
    } catch (err: any) {
      setAvailError(err.message || 'Gagal memeriksa ketersediaan.');
      setAvailResult(null);
    } finally {
      setCheckingAvail(false);
    }
  };

  const addToCart = (prod: CatalogProduct, qty = 1, goToForm = false) => {
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: next[idx].quantity + qty };
        return next;
      }
      return [...prev, { product: prod, quantity: qty }];
    });
    if (goToForm) {
      setView('BOOKING_FORM');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setFeedback({
        open: true,
        kicker: 'KATALOG / DAFTAR SEWA',
        title: 'Ditambahkan ke daftar penyewaan',
        description: `${prod.name} (${qty} unit) siap diajukan dalam formulir permintaan booking.`,
        tone: 'info',
      });
    }
  };

  const updateCartQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: qty } : i))
    );
  };

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appUser) {
      setFormErrors({
        submit:
          'Silakan masuk menggunakan akun Google Anda terlebih dahulu sebelum mengirim permintaan booking.',
      });
      setAuthDialogOpen(true);
      return;
    }

    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = 'Nama lengkap wajib diisi.';
    if (!phone.trim() || phone.trim().length < 8)
      errs.phone = 'Nomor WhatsApp aktif wajib diisi (minimal 8 digit).';
    if (cart.length === 0)
      errs.items = 'Pilih minimal 1 perlengkapan dari katalog sebelum mengirim.';
    if (computeDaysInclusive(startDate, endDate) <= 0)
      errs.dates = 'Tanggal kembali harus sama atau setelah tanggal mulai.';
    if (!agreedSop)
      errs.sop = 'Mohon centang persetujuan SOP & Regulasi penyewaan terlebih dahulu.';

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    setSubmittingBooking(true);
    try {
      const data = await apiFetch<{ booking: any }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: phone.trim(),
          email: email.trim() || undefined,
          organizationName: organizationName.trim() || undefined,
          purpose: purpose.trim() || undefined,
          preferredPaymentPlan,
          customerNotes: customerNotes.trim() || undefined,
          startDate,
          endDate,
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
        }),
      });

      setConfirmedBooking(data.booking);
      setCart([]);
      setAgreedSop(false);
      setView('BOOKING_SUCCESS');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setFormErrors({ submit: err.message || 'Gagal mengirim booking.' });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleTrackBooking = async (codeParam?: string) => {
    if (!appUser) {
      setTrackedResult(null);
      setTrackError(
        'Silakan masuk dengan akun Google Anda terlebih dahulu untuk melacak status & membayar booking.'
      );
      setAuthDialogOpen(true);
      return;
    }
    const code = (codeParam ?? trackInput).trim().toUpperCase();
    if (!code) {
      setTrackError('Masukkan kode booking seperti BR-240901.');
      return;
    }
    setTrackingLoading(true);
    setTrackError(null);
    try {
      const data = await apiFetch<{ booking: any }>(
        `/api/bookings/track/${encodeURIComponent(code)}`
      );
      setTrackedResult(data.booking);
      if (data.booking?.rental) {
        const remaining = Math.max(
          0,
          data.booking.rental.totalAmount - data.booking.rental.paidAmount
        );
        const dpRatio = (data.booking.policy?.minDpPercent ?? policy?.minDpPercent ?? 50) / 100;
        const prefPlan = data.booking.preferredPaymentPlan;
        const canCod = data.booking.policy?.codEnabled ?? true;

        if (data.booking.rental.paidAmount > 0) {
          setPayPlan('FULL');
          setPayMethod(data.booking.policy?.qrisImageUrl ? 'QRIS' : 'TRANSFER');
          setPayAmount(remaining);
        } else if (prefPlan === 'COD' && canCod) {
          setPayPlan('COD');
          setPayMethod('CASH');
          setPayAmount(remaining);
        } else if (prefPlan === 'FULL') {
          setPayPlan('FULL');
          setPayMethod(data.booking.policy?.qrisImageUrl ? 'QRIS' : 'TRANSFER');
          setPayAmount(remaining);
        } else {
          setPayPlan('DP');
          setPayMethod(data.booking.policy?.qrisImageUrl ? 'QRIS' : 'TRANSFER');
          setPayAmount(Math.max(0, Math.round(remaining * dpRatio)) || remaining);
        }
      }
    } catch (err: any) {
      setTrackedResult(null);
      setTrackError(err.message || 'Booking tidak ditemukan.');
    } finally {
      setTrackingLoading(false);
    }
  };

  const handleSubmitCustomerPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trackedResult?.bookingCode) return;
    if (payAmount <= 0) {
      setFeedback({
        open: true,
        kicker: 'PEMBAYARAN / VALIDASI',
        title: 'Nominal pembayaran belum valid',
        description: 'Masukkan nominal pembayaran DP, Lunas, atau COD lebih dari Rp 0.',
        tone: 'error',
      });
      return;
    }
    setSubmittingPay(true);
    try {
      const methodToSend = payPlan === 'COD' ? 'CASH' : payMethod;
      await apiFetch(`/api/bookings/${encodeURIComponent(trackedResult.bookingCode)}/pay`, {
        method: 'POST',
        body: JSON.stringify({
          amount: payAmount,
          paymentPlan: payPlan,
          paymentMethod: methodToSend,
          referenceNote: payNote.trim() || undefined,
        }),
      });
      setPayNote('');
      await handleTrackBooking(trackedResult.bookingCode);
      setFeedback({
        open: true,
        kicker: 'PEMBAYARAN / DIKIRIM',
        title:
          payPlan === 'COD'
            ? 'Konfirmasi COD saat ambil dicatat'
            : 'Konfirmasi pembayaran tercatat',
        description:
          payPlan === 'COD'
            ? 'Tim pengelola akan memverifikasi jadwal pengambilan COD Anda. Siapkan nominal pas & kartu identitas asli saat hadir.'
            : 'Pembayaran Anda menunggu verifikasi Admin. Setelah diverifikasi, perlengkapan siap diambil sesuai jadwal SOP.',
        tone: 'success',
      });
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'PEMBAYARAN / GAGAL',
        title: 'Gagal mengirim konfirmasi pembayaran',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setSubmittingPay(false);
    }
  };

  const handleCancelBooking = async (bookingCode: string) => {
    try {
      await apiFetch(`/api/bookings/${encodeURIComponent(bookingCode)}/cancel`, {
        method: 'POST',
      });
      await loadMyAccount();
      setFeedback({
        open: true,
        kicker: 'BOOKING / DIBATALKAN',
        title: `Booking ${bookingCode} dibatalkan`,
        description: 'Permintaan penyewaan yang menunggu konfirmasi telah dibatalkan.',
        tone: 'info',
      });
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'BOOKING / GAGAL',
        title: 'Tidak dapat membatalkan booking',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify(profileForm),
      });
      await refreshUser();
      setFeedback({
        open: true,
        kicker: 'PROFIL / TERSIMPAN',
        title: 'Data akun diperbarui',
        description: 'Informasi kontak dan organisasi Anda telah disimpan ke basis data.',
        tone: 'success',
      });
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'PROFIL / GAGAL',
        title: 'Tidak dapat menyimpan profil',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!complaintForm.subject.trim() || !complaintForm.description.trim()) return;
    try {
      await apiFetch('/api/my/complaints', {
        method: 'POST',
        body: JSON.stringify(complaintForm),
      });
      setComplaintForm({ subject: '', description: '', priority: 'MEDIUM' });
      await loadMyAccount();
      setFeedback({
        open: true,
        kicker: 'LAYANAN PELANGGAN / TERKIRIM',
        title: 'Laporan keluhan dicatat',
        description:
          'Tim operasional Teater Buih akan meninjau laporan Anda dan menindaklanjuti segera.',
        tone: 'success',
      });
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'LAYANAN PELANGGAN / GAGAL',
        title: 'Gagal mengirim keluhan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const scrollToSection = (sectionId: string) => {
    if (view !== 'HOME') {
      setView('HOME');
      setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 80);
    } else {
      document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
    }
  };

  const draftDays = computeDaysInclusive(startDate, endDate);
  const draftTotal = cart.reduce(
    (sum, c) => sum + c.product.dailyRate * c.quantity * Math.max(1, draftDays),
    0
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#F7F5EF] text-[#131F22] dark:bg-[#0E1618] dark:text-[#F2F0EA]">
      {/* TOP BAR CONTRACT: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#E2DDD1] bg-[#F7F5EF]/95 backdrop-blur-sm dark:border-[#243438] dark:bg-[#0E1618]/95">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-8 px-4 sm:px-6 lg:px-8">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setView('HOME')}
            className="font-display text-xl font-bold tracking-[0.04em] text-[#131F22] whitespace-nowrap shrink-0 cursor-pointer dark:text-[#F2F0EA]"
          >
            BUMB RENTAL
          </button>

          {/* Zone 2: 5 single-line nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#485659] dark:text-[#BCC7C9]">
            <button
              type="button"
              onClick={() => setView('HOME')}
              className="hover:text-[#131F22] dark:hover:text-[#F2F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('katalog-section')}
              className="hover:text-[#131F22] dark:hover:text-[#F2F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => {
                setView('SOP');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#131F22] dark:hover:text-[#F2F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              SOP &amp; Regulasi
            </button>
            <button
              type="button"
              onClick={() => setView('TRACKER')}
              className="hover:text-[#131F22] dark:hover:text-[#F2F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lacak &amp; Bayar
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('kontak-section')}
              className="hover:text-[#131F22] dark:hover:text-[#F2F0EA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Kontak
            </button>
          </nav>

          {/* Zone 3: 1 primary CTA */}
          <div className="flex items-center gap-3 shrink-0">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                if (cart.length > 0 && view !== 'BOOKING_FORM') {
                  setView('BOOKING_FORM');
                } else {
                  setAuthDialogOpen(true);
                }
              }}
            >
              {cart.length > 0
                ? `Booking (${cart.reduce((a, b) => a + b.quantity, 0)})`
                : appUser
                ? isAuthorizedAdminUser(appUser)
                  ? 'Menu & Workspace'
                  : 'Akun Saya'
                : 'Masuk / Booking'}
            </Button>
          </div>
        </div>
      </header>

      {/* Secondary Utility Ribbon (workspace access, dark mode, mobile links — keeps header strictly 3-zone) */}
      <div className="border-b border-[#E2DDD1] bg-[#EFECE4]/75 dark:border-[#243438] dark:bg-[#131F22]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-2 text-xs text-[#485659] sm:px-6 lg:px-8 dark:text-[#BCC7C9]">
          <div className="flex items-center gap-3 overflow-x-auto">
            <span>Solusi Sewa Busana &amp; Perlengkapan untuk Berbagai Kebutuhan</span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setView('BOOKING_FORM')}
              className="inline-flex items-center gap-1.5 font-medium text-[#1E5657] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:text-[#7BC0C2]"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Daftar sewa ({cart.reduce((a, b) => a + b.quantity, 0)})
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => scrollToSection('cara-sewa-section')}
              className="font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Tutorial Sewa
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => scrollToSection('faq-section')}
              className="font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              FAQ
            </button>
            <span className="md:hidden" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setView('SOP')}
              className="md:hidden font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              SOP
            </button>
            <span className="md:hidden" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setView('TRACKER')}
              className="md:hidden font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lacak &amp; Bayar
            </button>
          </div>

          <div className="flex items-center gap-4">
            {appUser ? (
              <button
                type="button"
                onClick={() => setView('ACCOUNT')}
                className="font-medium text-[#131F22] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:text-[#F2F0EA]"
              >
                {appUser.fullName} ({appUser.role})
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenAdminWorkspace}
              className="inline-flex items-center gap-1.5 font-semibold text-[#131F22] hover:text-[#1E5657] whitespace-nowrap shrink-0 cursor-pointer dark:text-[#F2F0EA] dark:hover:text-[#7BC0C2]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#A87B3E]" />
              {isAuthorizedAdminUser(appUser)
                ? 'Buka Workspace Admin'
                : 'Masuk Workspace Admin'}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema terang atau gelap"
              className="inline-flex items-center gap-1 text-[#485659] hover:text-[#131F22] cursor-pointer dark:text-[#BCC7C9] dark:hover:text-[#F2F0EA]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* MAIN PORTAL CONTENT */}
      <main className="flex-1">
        {view === 'HOME' && (
          <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 space-y-12">
            {/* STATEMENT HERO BANNER — 60-30-10 Stone-Ivory / Mineral-Teal / Antique Brass */}
            <section className="overflow-hidden rounded-xl border border-[#C6D6D3] bg-gradient-to-br from-[#DCE8E6] via-[#E6EEEC] to-[#EFECE4] shadow-xs dark:border-[#2A4244] dark:from-[#172B2D] dark:via-[#152427] dark:to-[#1C2A2D]">
              <div className="grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-7 flex flex-col justify-center p-7 sm:p-10 lg:p-12">
                  <p className="text-xs font-semibold tracking-[0.16em] text-[#1E5657] uppercase dark:text-[#89CBCB]">
                    RENTAL BUSANA &amp; PERLENGKAPAN ACARA · SEMARANG &amp; SEKITARNYA
                  </p>
                  <h1 className="mt-3 font-display text-4xl sm:text-[44px] lg:text-[50px] font-semibold leading-[1.06] text-[#131F22] text-balance dark:text-[#F2F0EA]">
                    Satu tempat untuk segala kebutuhan busana dan perlengkapan acara.
                  </h1>
                  <p className="mt-4 max-w-xl text-base leading-relaxed text-[#3D4C4F] dark:text-[#BCC7C9]">
                    Temukan beragam pilihan kostum, busana formal dan kasual, properti, lighting,
                    hingga geber untuk melengkapi berbagai kebutuhan. Mulai dari acara pribadi,
                    wisuda, pemotretan, pertunjukan, dan lainnya. Semua tersedia dalam satu tempat
                    dengan proses penyewaan yang praktis dan mudah.
                  </p>

                  {/* Search & CTA */}
                  <div className="mt-7 flex flex-col sm:flex-row gap-3 max-w-xl">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#667578]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari kostum, busana, properti, lighting, geber..."
                        className="h-11 w-full rounded-lg border border-[#C7D4D1] bg-white pl-10 pr-4 text-sm text-[#131F22] placeholder:text-[#667578] focus:outline-none focus:ring-2 focus:ring-[#1E5657] dark:border-[#324D4F] dark:bg-[#121D1F] dark:text-[#F2F0EA]"
                      />
                    </div>
                    <Button
                      size="lg"
                      onClick={() =>
                        document
                          .getElementById('katalog-section')
                          ?.scrollIntoView({ behavior: 'smooth' })
                      }
                    >
                      Jelajahi Katalog
                    </Button>
                  </div>

                  {/* Hero micro-proof row */}
                  <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-[#485659] dark:text-[#BCC7C9]">
                    <span className="tabular-nums">
                      <strong className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                        {products.length}+
                      </strong>{' '}
                      koleksi siap sewa
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Transfer Bank, QRIS, DP {policy?.minDpPercent ?? 50}% atau COD</span>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => setView('TRACKER')}
                      className="font-semibold text-[#1E5657] hover:underline cursor-pointer dark:text-[#7BC0C2]"
                    >
                      Cek status penyewaan
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-5 relative min-h-[260px] lg:min-h-full border-t lg:border-t-0 lg:border-l border-[#C6D6D3] dark:border-[#2A4244]">
                  <img
                    src="/src/assets/images/kostum_bangsawan_teater_1796568572887.jpg"
                    alt="Arsip Kostum dan Busana BUMB Rental"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover lg:absolute lg:inset-0"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#131F22]/90 via-[#131F22]/45 to-transparent p-5 text-white">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-[#D8C39E] uppercase">
                      Standar Kualitas Studio
                    </p>
                    <p className="mt-0.5 text-sm font-medium">
                      Steril, terawat, dan diperiksa kondisi fisik pada setiap transaksi.
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* 4-COLUMN MARKETABLE TRUST STRIP */}
            <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {[
                {
                  kicker: '01 / LENGKAP',
                  title: 'Beragam Pilihan Perlengkapan',
                  desc: 'Mulai dari kostum, pakaian formal dan casual, properti acara, hingga lighting dan geber untuk berbagai kebutuhan.',
                },
                {
                  kicker: '02 / ANTI-BENTROK',
                  title: 'Cek Tanggal Real-Time',
                  desc: 'Ketersediaan stok dihitung otomatis per rentang tanggal acara Anda.',
                },
                {
                  kicker: '03 / FLEKSIBEL',
                  title: `Transfer, QRIS, DP & COD`,
                  desc: `Bayar penuh, DP mulai ${policy?.minDpPercent ?? 50}%, atau COD saat ambil di studio.`,
                },
                {
                  kicker: '04 / TRANSPARAN',
                  title: `Jadwal SOP H-${policy?.pickupLeadDays ?? 1} & H+${policy?.returnGraceDays ?? 1}`,
                  desc: 'Ambil sebelum acara, kembalikan setelah acara dengan aturan jelas.',
                },
              ].map((item) => (
                <div
                  key={item.kicker}
                  className="rounded-xl border border-[#E2DDD1] bg-white p-4 dark:border-[#243438] dark:bg-[#152124]"
                >
                  <p className="font-mono-tabular text-[11px] font-bold tracking-[0.12em] text-[#A87B3E] dark:text-[#D8C39E]">
                    {item.kicker}
                  </p>
                  <h2 className="mt-1 text-sm font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                    {item.title}
                  </h2>
                  <p className="mt-1 text-xs leading-relaxed text-[#485659] dark:text-[#BCC7C9]">
                    {item.desc}
                  </p>
                </div>
              ))}
            </section>

            {/* CATEGORY FILTERS + CATALOG GRID */}
            <section id="katalog-section" className="space-y-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#A87B3E] uppercase dark:text-[#D8C39E]">
                    Jelajahi kategori
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                    Temukan Perlengkapan yang Anda Butuhkan
                  </h2>
                </div>

                {/* Interactive Filter Controls */}
                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E2DDD1] bg-white p-1 dark:border-[#243438] dark:bg-[#152124]">
                  <button
                    type="button"
                    onClick={() => setActiveCategorySlug('semua')}
                    className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeCategorySlug === 'semua'
                        ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2] dark:text-[#0E1618]'
                        : 'text-[#485659] hover:text-[#131F22] dark:text-[#BCC7C9] dark:hover:text-[#F2F0EA]'
                    }`}
                  >
                    Semua
                  </button>
                  {categories.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setActiveCategorySlug(cat.slug)}
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        activeCategorySlug === cat.slug
                          ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2] dark:text-[#0E1618]'
                          : 'text-[#485659] hover:text-[#131F22] dark:text-[#BCC7C9] dark:hover:text-[#F2F0EA]'
                      }`}
                    >
                      {cat.name}
                    </button>
                  ))}
                </div>
              </div>

              {loadingCatalog ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="rounded-xl border border-[#E2DDD1] bg-white p-4 animate-pulse dark:border-[#243438] dark:bg-[#152124]"
                    >
                      <div className="aspect-[4/3] rounded-lg bg-[#EFECE4] dark:bg-[#1C2A2D]" />
                      <div className="mt-4 h-3 w-28 rounded bg-[#EFECE4] dark:bg-[#1C2A2D]" />
                      <div className="mt-2 h-5 w-full rounded bg-[#EFECE4] dark:bg-[#1C2A2D]" />
                      <div className="mt-4 h-9 w-full rounded bg-[#EFECE4] dark:bg-[#1C2A2D]" />
                    </div>
                  ))}
                </div>
              ) : catalogError ? (
                <div className="rounded-xl border border-[#E4BEBE] bg-[#F7E5E5]/60 p-6 text-center dark:border-[#693232] dark:bg-[#3A1C1C]/40">
                  <p className="text-sm font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                    {catalogError}
                  </p>
                  <Button variant="secondary" size="sm" className="mt-3" onClick={loadCatalog}>
                    Muat ulang katalog
                  </Button>
                </div>
              ) : filteredProducts.length === 0 ? (
                <div className="rounded-xl border border-[#E2DDD1] bg-white p-10 text-center dark:border-[#243438] dark:bg-[#152124]">
                  <p className="text-base font-semibold">
                    Tidak ada perlengkapan yang sesuai pencarian
                  </p>
                  <p className="mt-1 text-sm text-[#485659] dark:text-[#BCC7C9]">
                    Coba ubah kata kunci atau pilih kategori Semua.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategorySlug('semua');
                    }}
                  >
                    Atur ulang filter
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {filteredProducts.map((product) => {
                    const avail = product.inventory?.availableQuantity ?? 0;
                    return (
                      <article
                        key={product.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E2DDD1] bg-white transition-all duration-150 hover:border-[#1E5657]/55 hover:shadow-sm dark:border-[#243438] dark:bg-[#152124] dark:hover:border-[#4BA0A2]/60"
                      >
                        <div>
                          <button
                            type="button"
                            onClick={() => openProductDetail(product)}
                            className="block w-full text-left cursor-pointer"
                          >
                            <ArchiveImage
                              src={product.imageUrl}
                              alt={product.name}
                              kicker={`BUMB / ${product.categoryName.toUpperCase()}`}
                            />
                          </button>

                          <div className="p-4">
                            {/* Zero-pill quiet metadata */}
                            <div className="flex items-center gap-1.5 text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                              <span className="truncate">{product.categoryName}</span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums whitespace-nowrap">
                                {avail > 0 ? `${avail} unit tersedia` : 'Stok terpakai'}
                              </span>
                            </div>

                            <h3 className="mt-1.5 text-base font-semibold leading-snug text-[#182326] dark:text-[#F2F0EA]">
                              <button
                                type="button"
                                onClick={() => openProductDetail(product)}
                                className="text-left hover:text-[#356F70] dark:hover:text-[#7BC0C2] cursor-pointer"
                              >
                                {product.name}
                              </button>
                            </h3>

                            <p className="mt-2 font-mono-tabular text-sm font-semibold text-[#356F70] dark:text-[#7BC0C2]">
                              {formatIDR(product.dailyRate)}
                              <span className="font-sans text-xs font-normal text-[#6C7B7E] dark:text-[#8B9A9D]">
                                {' '}
                                / hari
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 border-t border-[#E2DDD1] p-3.5 dark:border-[#263539]">
                          <Button
                            variant="secondary"
                            size="sm"
                            className="flex-1"
                            onClick={() => openProductDetail(product)}
                          >
                            Lihat detail
                          </Button>
                          <Button
                            variant="primary"
                            size="sm"
                            disabled={avail <= 0}
                            onClick={() => addToCart(product, 1, false)}
                            title="Tambah ke daftar sewa"
                          >
                            <Plus className="h-4 w-4" />
                            Sewa
                          </Button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* TUTORIAL SEWA + STUDIO CONTACT */}
            <section
              id="cara-sewa-section"
              className="grid grid-cols-1 lg:grid-cols-12 gap-6 border-t border-[#E2DDD1] pt-10 dark:border-[#263539]"
            >
              <div className="lg:col-span-7 space-y-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                      Tutorial Penyewaan
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-semibold text-balance">
                      Panduan langkah demi langkah menyewa di BUMB RENTAL
                    </h2>
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setView('SOP');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    <ScrollText className="h-4 w-4" />
                    Baca SOP &amp; Regulasi
                  </Button>
                </div>

                {(() => {
                  const tutorialSteps = [
                    {
                      num: '01',
                      shortTitle: 'Pilih & Cek Stok',
                      title: '1. Pilih perlengkapan & cek ketersediaan tanggal',
                      summary:
                        'Jelajahi katalog berdasarkan kategori (Kostum, Pakaian kasual & formal, Backdrop / Geber, Lighting, atau Properti). Buka detail barang yang Anda butuhkan, masukkan tanggal mulai hingga selesai acara serta jumlah unit, lalu tekan Cek ketersediaan untuk memastikan stok tidak bentrok dengan penyewa lain.',
                      tip: 'Anda dapat menambahkan beberapa jenis perlengkapan berbeda ke Daftar sewa agar diproses dalam satu pengajuan booking.',
                      ctaLabel: 'Lihat Katalog',
                      onCta: () => scrollToSection('katalog-section'),
                    },
                    {
                      num: '02',
                      shortTitle: 'Ajukan Booking',
                      title: '2. Masuk dengan Google & kirim formulir booking',
                      summary:
                        'Masuk ke halaman Booking untuk meninjau daftar barang dan estimasi total biaya sewa. Lengkapi nama penyewa, nomor WhatsApp aktif, keperluan acara, pilih rencana pembayaran (DP, Lunas, atau COD), centang persetujuan SOP, lalu kirim permintaan.',
                      tip: 'Setelah terkirim, sistem langsung menerbitkan kode booking unik BR-XXXXXX untuk melacak proses persetujuan admin.',
                      ctaLabel: 'Buka Formulir Booking',
                      onCta: () => setView('BOOKING_FORM'),
                    },
                    {
                      num: '03',
                      shortTitle: 'Bayar / Konfirmasi',
                      title: '3. Tunggu persetujuan & lakukan pembayaran',
                      summary: `Admin BUMB RENTAL akan mengecek kondisi fisik barang dan menyetujui booking Anda. Setelah disetujui, buka menu Lacak & Bayar dengan kode booking BR-XXXXXX untuk melihat rincian tagihan, rekening transfer atau QRIS, lalu kirim konfirmasi DP minimal ${
                        policy?.minDpPercent ?? 50
                      }% atau pelunasan.`,
                      tip:
                        policy?.codEnabled ?? true
                          ? 'Anda juga dapat memilih jadwal COD (bayar tunai langsung di studio saat pengambilan barang).'
                          : 'Simpan bukti transfer atau nomor referensi agar verifikasi pembayaran oleh admin lebih cepat.',
                      ctaLabel: 'Buka Lacak & Bayar',
                      onCta: () => setView('TRACKER'),
                    },
                    {
                      num: '04',
                      shortTitle: `Ambil H-${policy?.pickupLeadDays ?? 1}`,
                      title: `4. Pengambilan perlengkapan di studio (H-${policy?.pickupLeadDays ?? 1})`,
                      summary: `Datang ke BUMB RENTAL Studio (Gedung PKM FEB UNDIP, Tembalang) pada H-${
                        policy?.pickupLeadDays ?? 1
                      } sebelum hari acara. Petugas akan melakukan serah terima serta pemeriksaan kelengkapan dan kondisi barang bersama Anda.`,
                      tip:
                        policy?.identityCardRequired ?? true
                          ? 'Wajib membawa kartu identitas asli yang masih berlaku (KTP, SIM, atau KTM/Kartu Pelajar) saat serah terima.'
                          : 'Pastikan data penanggung jawab sesuai dengan formulir booking yang disetujui.',
                      ctaLabel: 'Cek SOP Pengambilan',
                      onCta: () => {
                        setView('SOP');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      },
                    },
                    {
                      num: '05',
                      shortTitle: `Kembali H+${policy?.returnGraceDays ?? 1}`,
                      title: `5. Pemakaian & pengembalian maksimal H+${policy?.returnGraceDays ?? 1}`,
                      summary: `Gunakan busana dan perlengkapan sesuai durasi acara, lalu kembalikan ke studio maksimal H+${
                        policy?.returnGraceDays ?? 1
                      } setelah acara selesai untuk inspeksi kondisi fisik dan pelunasan sisa biaya bila ada.`,
                      tip: `Kostum berbahan khusus/bordir tidak perlu dicuci paksa atau disetrika berat; perawatan ditangani studio. Keterlambatan dikenakan denda ${formatIDR(
                        policy?.lateFeePerDay ?? 25000
                      )}/hari.`,
                      ctaLabel: 'Lihat Ketentuan Lengkap',
                      onCta: () => {
                        setView('SOP');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      },
                    },
                  ];
                  const currentStep = tutorialSteps[activeTutorialStep] ?? tutorialSteps[0];

                  return (
                    <div className="overflow-hidden rounded-xl border border-[#E2DDD1] bg-white dark:border-[#263539] dark:bg-[#162124]">
                      {/* Step selector bar */}
                      <div
                        role="tablist"
                        aria-label="Langkah tutorial sewa"
                        className="flex items-center gap-1.5 overflow-x-auto border-b border-[#E2DDD1] bg-[#F7F5EF]/70 p-2 dark:border-[#263539] dark:bg-[#121C1F]"
                      >
                        {tutorialSteps.map((step, idx) => {
                          const isActive = idx === activeTutorialStep;
                          return (
                            <button
                              key={step.num}
                              type="button"
                              role="tab"
                              aria-selected={isActive}
                              onClick={() => setActiveTutorialStep(idx)}
                              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                isActive
                                  ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2] dark:text-[#0E1618]'
                                  : 'text-[#485659] hover:bg-white hover:text-[#131F22] dark:text-[#BCC7C9] dark:hover:bg-[#1C2A2D] dark:hover:text-[#F2F0EA]'
                              }`}
                            >
                              <span className="font-mono-tabular">{step.num}.</span>
                              <span>{step.shortTitle}</span>
                            </button>
                          );
                        })}
                      </div>

                      {/* Active step details */}
                      <div className="p-5 sm:p-6 space-y-4">
                        <div className="flex items-center justify-between gap-3">
                          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#9B7542] dark:text-[#D8C6A2]">
                            <BookOpen className="h-3.5 w-3.5" />
                            <span>
                              Langkah {activeTutorialStep + 1} dari {tutorialSteps.length}
                            </span>
                          </span>
                          <span className="font-mono-tabular text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                            {currentStep.num} / 05
                          </span>
                        </div>

                        <h3 className="font-display text-xl font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                          {currentStep.title}
                        </h3>

                        <p className="text-sm leading-relaxed text-[#485659] dark:text-[#BCC7C9]">
                          {currentStep.summary}
                        </p>

                        <div className="rounded-lg border border-[#E2DDD1] bg-[#F7F5EF]/80 px-4 py-3 text-xs leading-relaxed text-[#485659] dark:border-[#243438] dark:bg-[#121C1F] dark:text-[#BCC7C9]">
                          <strong className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                            Catatan penting:{' '}
                          </strong>
                          {currentStep.tip}
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                          <Button size="sm" variant="primary" onClick={currentStep.onCta}>
                            {currentStep.ctaLabel}
                          </Button>
                          <div className="flex items-center gap-2">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={activeTutorialStep === 0}
                              onClick={() => setActiveTutorialStep((s) => Math.max(0, s - 1))}
                            >
                              Sebelumnya
                            </Button>
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() =>
                                setActiveTutorialStep((s) => (s + 1) % tutorialSteps.length)
                              }
                            >
                              <span>
                                {activeTutorialStep === tutorialSteps.length - 1
                                  ? 'Ulangi dari awal'
                                  : 'Langkah berikutnya'}
                              </span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div
                id="kontak-section"
                className="lg:col-span-5 rounded-xl border border-[#E2DDD1] bg-white p-6 flex flex-col justify-between dark:border-[#263539] dark:bg-[#162124]"
              >
                <div>
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                    Layanan Publik &amp; Lokasi Pengambilan
                  </p>
                  <h3 className="mt-1 font-display text-2xl font-semibold">
                    BUMB RENTAL Studio
                  </h3>
                  <p className="mt-1.5 text-xs text-[#516063] dark:text-[#B8C3C5]">
                    Melayani kebutuhan sewa masyarakat umum, acara kampus/perusahaan, pernikahan,
                    pemotretan, maupun pertunjukan. Dikelola oleh unit usaha Teater Buih FEB
                    UNDIP.
                  </p>
                  <div className="mt-4 space-y-2.5 text-sm text-[#516063] dark:text-[#B8C3C5]">
                    <p className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#356F70] dark:text-[#7BC0C2]" />
                      <span>
                        Gedung PKM Fakultas Ekonomika dan Bisnis, Universitas Diponegoro,
                        Tembalang, Semarang
                      </span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-[#356F70] dark:text-[#7BC0C2]" />
                      <span className="tabular-nums">+62 858-4845-4265 (Admin Layanan Sewa)</span>
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-3 border-t border-[#E2DDD1] pt-4 dark:border-[#263539]">
                  <Button variant="secondary" size="sm" onClick={() => setView('TRACKER')}>
                    Cek status penyewaan
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => setView('BOOKING_FORM')}
                  >
                    Ajukan permintaan sewa
                  </Button>
                </div>
              </div>
            </section>

            {/* FREQUENTLY ASKED QUESTIONS (FAQ) */}
            <section
              id="faq-section"
              className="space-y-6 border-t border-[#E2DDD1] pt-10 dark:border-[#263539]"
            >
              <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
                <div>
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#A87B3E] uppercase dark:text-[#D8C39E]">
                    Pertanyaan Umum (FAQ)
                  </p>
                  <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold text-[#131F22] text-balance dark:text-[#F2F0EA]">
                    Hal yang sering ditanyakan penyewa
                  </h2>
                  <p className="mt-1.5 max-w-2xl text-sm text-[#485659] dark:text-[#BCC7C9]">
                    Informasi cepat seputar syarat penyewaan, pengecekan stok tanggal, metode
                    pembayaran, hingga perawatan perlengkapan.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#E2DDD1] bg-white p-1 dark:border-[#243438] dark:bg-[#152124]">
                  {[
                    { id: 'semua', label: 'Semua' },
                    { id: 'sewa', label: 'Cara Sewa & Jadwal' },
                    { id: 'pembayaran', label: 'Pembayaran & DP' },
                    { id: 'aturan', label: 'Aturan & Perawatan' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setFaqCategory(tab.id as 'semua' | 'sewa' | 'pembayaran' | 'aturan')
                      }
                      className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        faqCategory === tab.id
                          ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2] dark:text-[#0E1618]'
                          : 'text-[#485659] hover:text-[#131F22] dark:text-[#BCC7C9] dark:hover:text-[#F2F0EA]'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {(() => {
                const faqItems = [
                  {
                    id: 'faq-1',
                    category: 'sewa' as const,
                    categoryLabel: 'Cara Sewa & Jadwal',
                    question: 'Apakah penyewaan di BUMB RENTAL terbuka untuk umum di luar UNDIP?',
                    answer:
                      'Ya, layanan sewa kami terbuka untuk masyarakat umum, pelajar, mahasiswa, instansi, sekolah, komunitas seni, hingga kebutuhan acara pribadi (wisuda, pemotretan, pernikahan, dan pertunjukan) di wilayah Semarang dan sekitarnya.',
                  },
                  {
                    id: 'faq-2',
                    category: 'sewa' as const,
                    categoryLabel: 'Cara Sewa & Jadwal',
                    question: 'Bagaimana cara memastikan barang tersedia di tanggal acara saya?',
                    answer:
                      'Buka halaman detail produk yang diinginkan, pilih Tanggal Mulai dan Tanggal Selesai acara beserta jumlah unit, lalu klik Cek ketersediaan. Sistem akan menghitung stok real-time dan memvalidasi apakah ada bentrok dengan booking atau transaksi sewa lain.',
                  },
                  {
                    id: 'faq-3',
                    category: 'sewa' as const,
                    categoryLabel: 'Cara Sewa & Jadwal',
                    question: 'Kapan perlengkapan bisa diambil dan kapan batas pengembaliannya?',
                    answer: `Pengambilan barang dijadwalkan pada H-${
                      policy?.pickupLeadDays ?? 1
                    } sebelum tanggal mulai sewa di BUMB RENTAL Studio (Gedung PKM FEB UNDIP). Pengembalian dilakukan maksimal pada H+${
                      policy?.returnGraceDays ?? 1
                    } setelah tanggal selesai acara.`,
                  },
                  {
                    id: 'faq-4',
                    category: 'pembayaran' as const,
                    categoryLabel: 'Pembayaran & DP',
                    question: 'Apa saja metode pembayaran yang tersedia dan berapa minimal DP?',
                    answer: `Setelah booking disetujui admin, Anda dapat memilih pelunasan penuh atau DP minimal ${
                      policy?.minDpPercent ?? 50
                    }% melalui Transfer Bank (${
                      policy?.bankAccountInfo || 'rekening resmi BUMB RENTAL'
                    }) maupun QRIS di halaman Cek status penyewaan.${
                      policy?.codEnabled ?? true
                        ? ' Kami juga menyediakan opsi COD (bayar tunai saat ambil barang di studio).'
                        : ''
                    }`,
                  },
                  {
                    id: 'faq-5',
                    category: 'pembayaran' as const,
                    categoryLabel: 'Pembayaran & DP',
                    question: 'Bagaimana cara melacak persetujuan booking dan mengirim bukti bayar?',
                    answer:
                      'Simpan kode booking berformat BR-XXXXXX yang muncul setelah formulir dikirim. Masuk ke halaman Lacak & Bayar (atau tombol Cek status penyewaan), masukkan kode tersebut, lalu Anda dapat langsung memilih nominal DP/Lunas dan mengirim konfirmasi pembayaran.',
                  },
                  {
                    id: 'faq-6',
                    category: 'aturan' as const,
                    categoryLabel: 'Aturan & Perawatan',
                    question: 'Dokumen apa yang harus dibawa saat pengambilan barang?',
                    answer:
                      policy?.identityRuleText ||
                      'Penyewa wajib menunjukkan dan menitipkan verifikasi kartu identitas asli yang masih berlaku (KTP, SIM, atau KTM/Kartu Pelajar) saat serah terima barang di studio.',
                  },
                  {
                    id: 'faq-7',
                    category: 'aturan' as const,
                    categoryLabel: 'Aturan & Perawatan',
                    question: 'Apakah kostum harus dicuci sendiri sebelum dikembalikan?',
                    answer:
                      'Tidak perlu mencuci paksa dengan mesin cuci atau memotong/mengelem bagian busana. Untuk busana berbahan khusus atau bordir, proses laundry dan dry-clean ditangani langsung oleh tim studio agar material tetap awet.',
                  },
                  {
                    id: 'faq-8',
                    category: 'aturan' as const,
                    categoryLabel: 'Aturan & Perawatan',
                    question: 'Bagaimana ketentuan denda keterlambatan atau pembatalan booking?',
                    answer: `Keterlambatan pengembalian melewati H+${
                      policy?.returnGraceDays ?? 1
                    } dikenakan denda ${formatIDR(
                      policy?.lateFeePerDay ?? 25000
                    )} per hari. Untuk booking yang masih berstatus Menunggu Persetujuan (PENDING), Anda dapat membatalkannya langsung dari menu Akun Saya.`,
                  },
                ];

                const visibleFaqs =
                  faqCategory === 'semua'
                    ? faqItems
                    : faqItems.filter((item) => item.category === faqCategory);

                return (
                  <div className="rounded-xl border border-[#E2DDD1] bg-white divide-y divide-[#E2DDD1] dark:border-[#263539] dark:bg-[#162124] dark:divide-[#263539]">
                    {visibleFaqs.map((item) => {
                      const isOpen = openFaqId === item.id;
                      return (
                        <div key={item.id}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                            className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left transition-colors hover:bg-[#F7F5EF]/70 cursor-pointer dark:hover:bg-[#1C2A2D]/70"
                          >
                            <div className="space-y-1">
                              <span className="block text-[11px] font-semibold tracking-[0.08em] text-[#A87B3E] uppercase dark:text-[#D8C39E]">
                                {item.categoryLabel}
                              </span>
                              <span className="block text-sm sm:text-base font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                                {item.question}
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#485659] transition-transform duration-150 dark:text-[#BCC7C9] ${
                                isOpen ? 'rotate-180 text-[#1E5657] dark:text-[#7BC0C2]' : ''
                              }`}
                            />
                          </button>
                          {isOpen ? (
                            <div className="px-5 pb-5 pt-0.5 text-sm leading-relaxed text-[#485659] dark:text-[#BCC7C9]">
                              {item.answer}
                            </div>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}

              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E2DDD1] bg-[#EFECE4]/60 px-5 py-4 dark:border-[#263539] dark:bg-[#152124]">
                <div className="flex items-start gap-3">
                  <HelpCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#1E5657] dark:text-[#7BC0C2]" />
                  <div>
                    <p className="text-sm font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                      Butuh bantuan khusus untuk ukuran, paket acara, atau kendala sewa?
                    </p>
                    <p className="mt-0.5 text-xs text-[#485659] dark:text-[#BCC7C9]">
                      Hubungi admin di +62 858-4845-4265 atau kirim pertanyaan melalui Portal
                      Pelanggan.
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setView('SOP');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    Buka SOP Lengkap
                  </Button>
                  <Button
                    variant="primary"
                    size="sm"
                    onClick={() => {
                      if (appUser) {
                        setView('ACCOUNT');
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                      } else {
                        setAuthDialogOpen(true);
                      }
                    }}
                  >
                    {appUser ? 'Kirim Pesan di Akun Saya' : 'Masuk & Tanya Admin'}
                  </Button>
                </div>
              </div>
            </section>
          </div>
        )}

        {/* PAGE 7 — PRODUCT DETAIL & DATE AVAILABILITY CHECKER */}
        {view === 'DETAIL' && selectedProduct && (
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                <button
                  type="button"
                  onClick={() => setView('HOME')}
                  className="hover:text-[#182326] dark:hover:text-[#F2F0EA] cursor-pointer"
                >
                  Katalog
                </button>
                <span>/</span>
                <span>{selectedProduct.categoryName}</span>
                <span>/</span>
                <span className="text-[#182326] font-medium dark:text-[#F2F0EA]">
                  Detail
                </span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                <ArrowLeft className="h-4 w-4" />
                Kembali ke katalog
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
              {/* Left Visual Frame */}
              <div className="lg:col-span-6 overflow-hidden rounded-xl border border-[#E2DDD1] bg-white flex flex-col dark:border-[#263539] dark:bg-[#162124]">
                <ArchiveImage
                  src={selectedProduct.imageUrl}
                  alt={selectedProduct.name}
                  kicker={`BUMB / ${selectedProduct.sku}`}
                  aspectClass="aspect-[4/3] lg:flex-1"
                />
                <div className="border-t border-[#E2DDD1] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#516063] dark:border-[#263539] dark:text-[#B8C3C5]">
                  <span className="font-mono-tabular">
                    SKU: {selectedProduct.sku} · Aset {selectedProduct.inventory?.assetCode ?? '-'}
                  </span>
                  <span>Lokasi: {selectedProduct.inventory?.location ?? 'Gudang Utama'}</span>
                </div>
              </div>

              {/* Right Details + Cek Ketersediaan */}
              <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                    {selectedProduct.categoryName}
                  </p>
                  <h1 className="font-display text-3xl font-semibold leading-tight">
                    {selectedProduct.name}
                  </h1>
                  <p className="text-base leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                    {selectedProduct.description}
                  </p>

                  <div className="grid grid-cols-2 gap-4 rounded-xl border border-[#E2DDD1] bg-white p-4 dark:border-[#263539] dark:bg-[#162124]">
                    <div>
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">Tarif sewa</p>
                      <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#182326] dark:text-[#F2F0EA]">
                        {formatIDR(selectedProduct.dailyRate)}
                        <span className="text-xs font-normal text-[#6C7B7E]"> / hari</span>
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Kondisi &amp; Stok Fisik
                      </p>
                      <p className="mt-0.5 text-sm font-semibold">
                        {getConditionLabel(
                          selectedProduct.inventory?.physicalCondition || 'BAIK'
                        )}{' '}
                        ·{' '}
                        <span className="tabular-nums">
                          {selectedProduct.inventory?.availableQuantity ?? 0}/
                          {selectedProduct.inventory?.totalQuantity ?? 0} tersedia
                        </span>
                      </p>
                    </div>
                    {selectedProduct.sizeSpec ? (
                      <div>
                        <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">Ukuran</p>
                        <p className="mt-0.5 text-xs font-medium">{selectedProduct.sizeSpec}</p>
                      </div>
                    ) : null}
                    {selectedProduct.materialNote ? (
                      <div>
                        <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">Material</p>
                        <p className="mt-0.5 text-xs font-medium">
                          {selectedProduct.materialNote}
                        </p>
                      </div>
                    ) : null}
                  </div>
                </div>

                {/* CEK KETERSEDIAAN CARD */}
                <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-4 dark:border-[#263539] dark:bg-[#162124]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                      Cek Ketersediaan
                    </p>
                    <span className="text-xs text-[#6C7B7E] tabular-nums dark:text-[#8B9A9D]">
                      {computeDaysInclusive(startDate, endDate)} hari sewa
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#516063] dark:text-[#B8C3C5]">
                        Tanggal mulai
                      </label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#516063] dark:text-[#B8C3C5]">
                        Tanggal kembali
                      </label>
                      <Input
                        type="date"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#516063] dark:text-[#B8C3C5]">
                        Jumlah unit
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={Math.max(1, selectedProduct.inventory?.totalQuantity ?? 1)}
                        value={detailQty}
                        onChange={(e) => setDetailQty(Math.max(1, Number(e.target.value)))}
                      />
                    </div>
                  </div>

                  {availError ? (
                    <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] p-3 text-xs text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                      {availError}
                    </div>
                  ) : null}

                  {availResult ? (
                    <div
                      className={`rounded-lg border p-3.5 text-xs ${
                        availResult.allAvailable
                          ? 'border-[#B6D7C9] bg-[#E3EFEA] text-[#1E5643] dark:border-[#295948] dark:bg-[#163128] dark:text-[#9FD8C0]'
                          : 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                      }`}
                    >
                      {availResult.allAvailable ? (
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-start gap-2">
                            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                            <div>
                              <p className="font-semibold">
                                Tersedia untuk rentang tanggal dipilih (
                                {availResult.items[0]?.availableForDates ?? 0} unit bebas bentrok)
                              </p>
                              <p className="mt-0.5 opacity-90">
                                Estimasi biaya {availResult.days} hari:{' '}
                                <span className="font-mono-tabular font-semibold">
                                  {formatIDR(availResult.estimatedTotal)}
                                </span>
                              </p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-start gap-2">
                          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                          <p className="font-medium">
                            {availResult.items[0]?.conflictReason ||
                              'Bentrok jadwal dengan peminjaman lain.'}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : null}

                  <div className="flex flex-wrap gap-3 pt-1">
                    <Button
                      variant="secondary"
                      onClick={() =>
                        handleCheckAvailability([
                          { productId: selectedProduct.id, quantity: detailQty },
                        ])
                      }
                      disabled={checkingAvail}
                    >
                      <Calendar className="h-4 w-4" />
                      {checkingAvail ? 'Memeriksa...' : 'Cek jadwal'}
                    </Button>
                    <Button
                      variant="primary"
                      className="flex-1"
                      onClick={() => addToCart(selectedProduct, detailQty, true)}
                    >
                      Ajukan booking
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* PAGE 6 — AJUKAN PERMINTAAN SEWA */}
        {view === 'BOOKING_FORM' && (
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                  Formulir Booking
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold">
                  Ajukan permintaan sewa
                </h1>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                <ArrowLeft className="h-4 w-4" />
                Kembali ke katalog
              </Button>
            </div>

            {/* Warning Banner per Figma Page 6 */}
            <div className="flex items-start gap-3 rounded-xl border border-[#D8C6A2] bg-[#F5ECD8] px-4 py-3.5 text-sm text-[#6B4E1B] dark:border-[#68522B] dark:bg-[#3A2E19] dark:text-[#EAD8B1]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-semibold">Menunggu konfirmasi</span> — Booking belum
                otomatis disetujui setelah formulir dikirim. Admin Teater Buih akan memeriksa
                ketersediaan jadwal dan menghubungi Anda.
              </div>
            </div>

            {!appUser ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C6D6D3] bg-[#DCE8E6]/55 px-4 py-3 text-xs text-[#1E5657] dark:border-[#2A4244] dark:bg-[#172B2D] dark:text-[#7BC0C2]">
                <span>
                  Masuk dengan akun Google Anda agar permintaan booking tersimpan aman dan
                  dapat dilacak langsung dari akun Anda.
                </span>
                <Button size="sm" type="button" onClick={() => setAuthDialogOpen(true)}>
                  Masuk dengan Google
                </Button>
              </div>
            ) : null}

            <form onSubmit={submitBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: DATA PELANGGAN */}
              <div className="lg:col-span-7 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 dark:border-[#263539] dark:bg-[#162124]">
                <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                  Data Pelanggan
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      Nama lengkap *
                    </label>
                    <Input
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Nadia Kusuma"
                      error={formErrors.fullName}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      Nomor WhatsApp *
                    </label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="0812xxxxxxxx"
                      error={formErrors.phone}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">Email</label>
                    <Input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="nama@email.com"
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      Instansi / Komunitas / Pribadi (opsional)
                    </label>
                    <Input
                      value={organizationName}
                      onChange={(e) => setOrganizationName(e.target.value)}
                      placeholder="Contoh: Pribadi / Event Organizer / Komunitas"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    Jenis &amp; keperluan acara
                  </label>
                  <Input
                    value={purpose}
                    onChange={(e) => setPurpose(e.target.value)}
                    placeholder="Contoh: Wisuda, pernikahan, acara kantor, pemotretan, atau pentas"
                  />
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    Rencana Metode Pembayaran (setelah disetujui)
                  </label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                    {[
                      {
                        key: 'DP' as const,
                        title: `DP Min. ${policy?.minDpPercent ?? 50}%`,
                        desc: 'Transfer / QRIS uang muka lalu pelunasan saat ambil.',
                        enabled: true,
                      },
                      {
                        key: 'FULL' as const,
                        title: 'Bayar Penuh (100%)',
                        desc: 'Langsung lunas via Transfer Bank atau QRIS.',
                        enabled: true,
                      },
                      {
                        key: 'COD' as const,
                        title: 'COD di Lokasi',
                        desc: 'Bayar tunai di studio saat pengambilan H-1.',
                        enabled: policy?.codEnabled ?? true,
                      },
                    ]
                      .filter((opt) => opt.enabled)
                      .map((opt) => (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => setPreferredPaymentPlan(opt.key)}
                          className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                            preferredPaymentPlan === opt.key
                              ? 'border-[#1E5657] bg-[#DCE8E6]/65 dark:border-[#4BA0A2] dark:bg-[#172B2D]'
                              : 'border-[#E2DDD1] bg-[#F7F5EF]/45 hover:bg-[#EFECE4] dark:border-[#243438] dark:bg-[#1C2A2D]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                            {opt.title}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#485659] dark:text-[#BCC7C9]">
                            {opt.desc}
                          </p>
                        </button>
                      ))}
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    Catatan tambahan (opsional)
                  </label>
                  <Textarea
                    value={customerNotes}
                    onChange={(e) => setCustomerNotes(e.target.value)}
                    placeholder="Sebutkan ukuran busana yang diinginkan atau detail pengambilan..."
                  />
                </div>

                {/* SOP Schedule & Rules Reminder Card */}
                <div className="rounded-xl border border-[#C6D6D3] bg-[#DCE7E5]/45 p-4 space-y-2.5 text-xs dark:border-[#2A4244] dark:bg-[#1B2D2E]/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold uppercase tracking-[0.08em] text-[#356F70] dark:text-[#7BC0C2]">
                      Ketentuan SOP Penyewaan
                    </span>
                    <button
                      type="button"
                      onClick={() => setView('SOP')}
                      className="font-semibold text-[#356F70] hover:underline cursor-pointer dark:text-[#7BC0C2]"
                    >
                      Lihat SOP lengkap →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#162124]">
                      <p className="text-[11px] text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Ambil (H-{policy?.pickupLeadDays ?? 1})
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(
                          shiftDateStr(startDate, -(policy?.pickupLeadDays ?? 1))
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#162124]">
                      <p className="text-[11px] text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Hari Pemakaian
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(startDate)} – {formatDateID(endDate)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#162124]">
                      <p className="text-[11px] text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Batas Kembali (H+{policy?.returnGraceDays ?? 1})
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(
                          shiftDateStr(endDate, policy?.returnGraceDays ?? 1)
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="text-[#3F4E51] dark:text-[#B8C3C5]">
                    {policy?.identityRuleText ||
                      'Wajib menunjukkan kartu identitas asli (KTP/SIM/KTM) saat pengambilan fisik.'}{' '}
                    Denda keterlambatan:{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatIDR(policy?.lateFeePerDay ?? 25000)}/hari
                    </span>
                    .
                  </p>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-[#E2DDD1] bg-[#EFECE3]/60 p-3 text-xs cursor-pointer dark:border-[#263539] dark:bg-[#1D2B2E]">
                  <input
                    type="checkbox"
                    checked={agreedSop}
                    onChange={(e) => {
                      setAgreedSop(e.target.checked);
                      if (e.target.checked) {
                        setFormErrors((prev) => ({ ...prev, sop: '' }));
                      }
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#356F70]"
                  />
                  <span className="leading-relaxed text-[#182326] dark:text-[#F2F0EA]">
                    Saya telah membaca dan menyetujui{' '}
                    <button
                      type="button"
                      onClick={() => setView('SOP')}
                      className="font-semibold text-[#356F70] underline cursor-pointer dark:text-[#7BC0C2]"
                    >
                      SOP &amp; Regulasi BUMB RENTAL
                    </button>
                    , termasuk ketentuan pengambilan H-{policy?.pickupLeadDays ?? 1}, identitas
                    asli, DP minimal {policy?.minDpPercent ?? 50}% setelah disetujui, serta
                    ketentuan denda keterlambatan/kerusakan.
                  </span>
                </label>
                {formErrors.sop ? (
                  <p className="text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                    {formErrors.sop}
                  </p>
                ) : null}
              </div>

              {/* Right: RINGKASAN PENYEWAAN */}
              <div className="lg:col-span-5 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 flex flex-col justify-between dark:border-[#263539] dark:bg-[#162124]">
                <div className="space-y-4">
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                    Ringkasan Penyewaan
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#516063] dark:text-[#B8C3C5]">
                        Tanggal mulai
                      </label>
                      <Input
                        type="date"
                        value={startDate}
                        onChange={(e) => setStartDate(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#516063] dark:text-[#B8C3C5]">
                        Tanggal kembali
                      </label>
                      <Input
                        type="date"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => setEndDate(e.target.value)}
                      />
                    </div>
                  </div>
                  {formErrors.dates ? (
                    <p className="text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                      {formErrors.dates}
                    </p>
                  ) : null}

                  <div className="space-y-2.5 border-t border-[#E2DDD1] pt-3 dark:border-[#263539]">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#516063] dark:text-[#B8C3C5]">
                      <span>Daftar perlengkapan ({cart.length})</span>
                      <button
                        type="button"
                        onClick={() => setView('HOME')}
                        className="text-[#356F70] hover:underline cursor-pointer dark:text-[#7BC0C2]"
                      >
                        + Tambah item
                      </button>
                    </div>

                    {cart.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#D8D3C7] p-4 text-center text-xs text-[#6C7B7E] dark:border-[#2C3C40] dark:text-[#8B9A9D]">
                        Belum ada item dipilih. Kembali ke katalog untuk menambahkan barang.
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                        {cart.map((item) => (
                          <li
                            key={item.product.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium">{item.product.name}</p>
                              <p className="font-mono-tabular text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                                {formatIDR(item.product.dailyRate)}/hari
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(item.product.id, item.quantity - 1)
                                }
                                className="h-7 w-7 rounded border border-[#D8D3C7] text-xs font-bold hover:bg-[#EFECE3] cursor-pointer dark:border-[#2C3C40] dark:hover:bg-[#1D2B2E]"
                              >
                                -
                              </button>
                              <span className="w-6 text-center font-mono-tabular text-xs font-semibold">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(item.product.id, item.quantity + 1)
                                }
                                className="h-7 w-7 rounded border border-[#D8D3C7] text-xs font-bold hover:bg-[#EFECE3] cursor-pointer dark:border-[#2C3C40] dark:hover:bg-[#1D2B2E]"
                              >
                                +
                              </button>
                              <button
                                type="button"
                                onClick={() => updateCartQty(item.product.id, 0)}
                                aria-label="Hapus item"
                                className="ml-1 p-1 text-[#8B2B2B] hover:opacity-80 cursor-pointer dark:text-[#F0AAAA]"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                    {formErrors.items ? (
                      <p className="text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                        {formErrors.items}
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t border-[#E2DDD1] pt-3 space-y-1.5 text-sm dark:border-[#263539]">
                    <div className="flex justify-between text-[#516063] dark:text-[#B8C3C5]">
                      <span>Durasi sewa</span>
                      <span className="font-mono-tabular font-medium">
                        {Math.max(1, draftDays)} hari
                      </span>
                    </div>
                    <div className="flex justify-between text-base font-bold">
                      <span>Estimasi total sewa</span>
                      <span className="font-mono-tabular text-[#356F70] dark:text-[#7BC0C2]">
                        {formatIDR(draftTotal)}
                      </span>
                    </div>
                  </div>

                  {formErrors.submit ? (
                    <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] p-3 text-xs font-medium text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                      {formErrors.submit}
                    </div>
                  ) : null}
                </div>

                <div className="space-y-2.5 pt-2">
                  <Button
                    type="submit"
                    className="w-full"
                    size="lg"
                    disabled={submittingBooking}
                  >
                    {submittingBooking
                      ? 'Mengirim permintaan...'
                      : 'Kirim permintaan booking'}
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    className="w-full"
                    onClick={() => setView('HOME')}
                  >
                    Kembali ke katalog
                  </Button>
                </div>
              </div>
            </form>
          </div>
        )}

        {/* PAGE 5 — BOOKING CONFIRMATION CARD */}
        {view === 'BOOKING_SUCCESS' && confirmedBooking && (
          <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6">
            <div className="rounded-xl border border-[#E2DDD1] bg-white p-7 sm:p-9 space-y-6 dark:border-[#263539] dark:bg-[#162124]">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                  BUMB RENTAL / BOOKING
                </p>
                <h1 className="mt-2 font-display text-3xl font-semibold">
                  Permintaan berhasil dikirim.
                </h1>
                <p className="mt-2 text-sm text-[#516063] dark:text-[#B8C3C5]">
                  Terima kasih, {confirmedBooking.customerName}. Simpan kode booking di bawah
                  ini untuk memantau persetujuan admin.
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DDD1] bg-[#F4F2EC] p-5 flex flex-wrap items-center justify-between gap-4 dark:border-[#263539] dark:bg-[#1D2B2E]">
                <div>
                  <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">Kode Booking</p>
                  <p className="mt-0.5 font-mono-tabular text-2xl font-bold tracking-wider">
                    {confirmedBooking.bookingCode}
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-md border border-[#D8C6A2] bg-[#F5ECD8] px-3 py-1 text-xs font-semibold text-[#6B4E1B] dark:border-[#68522B] dark:bg-[#3A2E19] dark:text-[#EAD8B1]">
                  <AlertCircle className="h-3.5 w-3.5" />
                  Menunggu konfirmasi
                </span>
              </div>

              <div className="space-y-3">
                <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                  Alur Setelah Booking Disetujui
                </p>
                <div className="space-y-2.5 text-sm">
                  {[
                    {
                      n: '01',
                      t: 'Admin memeriksa ketersediaan stok dan menyetujui jadwal sewa Anda.',
                    },
                    {
                      n: '02',
                      t: `Setelah disetujui, tagihan & instruksi pembayaran (DP min. ${policy?.minDpPercent ?? 50}% atau Lunas) otomatis terbuka di halaman Lacak & Bayar.`,
                    },
                    {
                      n: '03',
                      t: `Lakukan pembayaran dan kirim konfirmasi, lalu ambil barang pada H-${policy?.pickupLeadDays ?? 1} dengan membawa kartu identitas asli.`,
                    },
                  ].map((s) => (
                    <div key={s.n} className="flex items-start gap-3">
                      <span className="font-mono-tabular text-xs font-bold text-[#356F70] mt-0.5 dark:text-[#7BC0C2]">
                        {s.n}
                      </span>
                      <p className="text-[#516063] dark:text-[#B8C3C5]">{s.t}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap gap-3 border-t border-[#E2DDD1] pt-5 dark:border-[#263539]">
                <Button
                  variant="primary"
                  onClick={() => {
                    setTrackInput(confirmedBooking.bookingCode);
                    setView('TRACKER');
                    handleTrackBooking(confirmedBooking.bookingCode);
                  }}
                >
                  Lacak &amp; Bayar Booking
                </Button>
                <Button variant="secondary" onClick={() => setView('HOME')}>
                  Kembali ke katalog
                </Button>
              </div>
            </div>
          </div>
        )}

        {/* DEDICATED SOP & REGULASI PAGE */}
        {view === 'SOP' && (
          <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.14em] text-[#9B7542] uppercase dark:text-[#D8C6A2]">
                  Regulasi Resmi Penyewaan
                </p>
                <h1 className="mt-1 font-display text-3xl sm:text-4xl font-semibold">
                  {policy?.title || 'SOP & Regulasi Penyewaan BUMB RENTAL'}
                </h1>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                  {policy?.summary ||
                    'Berlaku untuk seluruh penyewa umum, instansi, acara pribadi, maupun komunitas seni demi menjaga kualitas busana dan ketepatan jadwal.'}
                </p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                <ArrowLeft className="h-4 w-4" />
                Kembali ke katalog
              </Button>
            </div>

            {/* 3-Step Timeline Diagram */}
            <div className="rounded-xl border border-[#C6D6D3] bg-[#DCE7E5]/55 p-6 space-y-4 dark:border-[#2A4244] dark:bg-[#1B2D2E]">
              <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                Skema Jadwal Pengambilan &amp; Pengembalian
              </p>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="rounded-lg border border-[#C6D6D3] bg-white p-4 dark:border-[#263539] dark:bg-[#162124]">
                  <p className="font-mono-tabular text-xs font-bold text-[#356F70] dark:text-[#7BC0C2]">
                    TAHAP 1 · H-{policy?.pickupLeadDays ?? 1}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold">
                    Pengambilan ({policy?.pickupLeadDays ?? 1} hari sebelum acara)
                  </h3>
                  <p className="mt-1 text-xs text-[#516063] dark:text-[#B8C3C5]">
                    Pembayaran DP/Lunas terverifikasi &amp; penyewa datang mengambil barang
                    dengan membawa kartu identitas asli.
                  </p>
                </div>
                <div className="rounded-lg border border-[#C6D6D3] bg-white p-4 dark:border-[#263539] dark:bg-[#162124]">
                  <p className="font-mono-tabular text-xs font-bold text-[#9B7542] dark:text-[#D8C6A2]">
                    TAHAP 2 · HARI ACARA
                  </p>
                  <h3 className="mt-1 text-sm font-semibold">
                    Pemakaian Sesuai Durasi Sewa
                  </h3>
                  <p className="mt-1 text-xs text-[#516063] dark:text-[#B8C3C5]">
                    Barang digunakan sepanjang tanggal acara yang disepakati pada formulir
                    booking (1 hari atau multi-hari).
                  </p>
                </div>
                <div className="rounded-lg border border-[#C6D6D3] bg-white p-4 dark:border-[#263539] dark:bg-[#162124]">
                  <p className="font-mono-tabular text-xs font-bold text-[#356F70] dark:text-[#7BC0C2]">
                    TAHAP 3 · H+{policy?.returnGraceDays ?? 1}
                  </p>
                  <h3 className="mt-1 text-sm font-semibold">
                    Pengembalian ({policy?.returnGraceDays ?? 1} hari setelah acara)
                  </h3>
                  <p className="mt-1 text-xs text-[#516063] dark:text-[#B8C3C5]">
                    Barang dikembalikan maksimal H+{policy?.returnGraceDays ?? 1} untuk
                    inspeksi kelengkapan, kondisi fisik, dan pelunasan sisa biaya.
                  </p>
                </div>
              </div>
            </div>

            {/* 4 Key Policy Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-2 dark:border-[#263539] dark:bg-[#162124]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#356F70] dark:text-[#7BC0C2]">
                  <IdCard className="h-4 w-4" />
                  <span>Kartu Identitas</span>
                </div>
                <p className="text-sm font-semibold">
                  {policy?.identityCardRequired ?? true
                    ? 'Wajib Membawa Kartu Identitas Asli'
                    : 'Verifikasi Identitas Fleksibel'}
                </p>
                <p className="text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                  {policy?.identityRuleText ||
                    'Penyewa wajib menunjukkan KTP/SIM/Kartu Pelajar/KTM asli saat pengambilan perlengkapan.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-2 dark:border-[#263539] dark:bg-[#162124]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#9B7542] dark:text-[#D8C6A2]">
                  <CreditCard className="h-4 w-4" />
                  <span>Pembayaran &amp; Uang Muka</span>
                </div>
                <p className="text-sm font-semibold">
                  Minimal DP {policy?.minDpPercent ?? 50}% Setelah Disetujui
                </p>
                <p className="text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                  {policy?.paymentInstructions ||
                    'Pembayaran dilakukan setelah booking disetujui melalui menu Lacak & Bayar.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-2 dark:border-[#263539] dark:bg-[#162124]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#8B2B2B] dark:text-[#F0AAAA]">
                  <Clock className="h-4 w-4" />
                  <span>Denda Keterlambatan</span>
                </div>
                <p className="font-mono-tabular text-sm font-semibold">
                  {formatIDR(policy?.lateFeePerDay ?? 25000)} / hari keterlambatan
                </p>
                <p className="text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                  {policy?.lateFeeRuleText ||
                    'Keterlambatan pengembalian melewati H+1 akan dikenakan denda harian.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-2 dark:border-[#263539] dark:bg-[#162124]">
                <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em] text-[#356F70] dark:text-[#7BC0C2]">
                  <FileText className="h-4 w-4" />
                  <span>Kerusakan &amp; Kehilangan</span>
                </div>
                <p className="text-sm font-semibold">Ketentuan Perawatan &amp; Ganti Rugi</p>
                <p className="text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                  {policy?.damagePolicyText ||
                    'Biaya perbaikan kerusakan permanen atau kehilangan komponen ditanggung penyewa.'}
                </p>
              </div>
            </div>

            {/* Numbered Clauses */}
            <div className="rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 dark:border-[#263539] dark:bg-[#162124]">
              <h2 className="font-display text-2xl font-semibold">
                Daftar Klausul &amp; Aturan Penyewaan
              </h2>
              <div className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                {(policy?.rulesJson || []).map((rule) => (
                  <div key={rule.id} className="py-4 flex items-start gap-4">
                    <span className="font-mono-tabular text-xs font-bold text-[#356F70] pt-0.5 shrink-0 dark:text-[#7BC0C2]">
                      {rule.code}
                    </span>
                    <div>
                      <h3 className="text-sm font-semibold">{rule.title}</h3>
                      <p className="mt-1 text-xs leading-relaxed text-[#516063] dark:text-[#B8C3C5]">
                        {rule.description}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setView('HOME')}>Pilih perlengkapan di katalog</Button>
              <Button variant="secondary" onClick={() => setView('TRACKER')}>
                Lacak &amp; Bayar Booking
              </Button>
            </div>
          </div>
        )}

        {/* TRACKER & POST-APPROVAL PAYMENT VIEW */}
        {view === 'TRACKER' && (
          <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 space-y-6">
            <div>
              <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                STATUS PESANAN DAN PEMBAYARAN
              </p>
              <h1 className="mt-1 font-display text-3xl font-semibold">
                Cek Status Pesanan Anda
              </h1>
              <p className="mt-1.5 text-sm text-[#516063] dark:text-[#B8C3C5]">
                Masukkan kode booking Anda (contoh:{' '}
                <span className="font-mono-tabular">BR-240888</span> atau{' '}
                <span className="font-mono-tabular">BR-240901</span>) untuk melihat persetujuan
                admin, jadwal pengambilan H-{policy?.pickupLeadDays ?? 1}, dan mengirim
                konfirmasi pembayaran.
              </p>
            </div>

            {!appUser ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C6D6D3] bg-[#DCE8E6]/55 px-4 py-3 text-xs text-[#1E5657] dark:border-[#2A4244] dark:bg-[#172B2D] dark:text-[#7BC0C2]">
                <span>
                  Masuk menggunakan akun Google Anda untuk mengakses detail tagihan &amp; status
                  booking secara aman.
                </span>
                <Button size="sm" type="button" onClick={() => setAuthDialogOpen(true)}>
                  Masuk dengan Google
                </Button>
              </div>
            ) : null}

            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <Input
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder="Masukkan kode booking (mis. BR-240888)"
                />
                <Button
                  onClick={() => handleTrackBooking()}
                  disabled={trackingLoading}
                  className="sm:w-44"
                >
                  {trackingLoading ? 'Mencari...' : 'Periksa status'}
                </Button>
              </div>

              <div className="rounded-xl border border-[#E2DDD1] bg-[#EFECE4]/60 px-4 py-3 text-xs leading-relaxed text-[#485659] dark:border-[#243438] dark:bg-[#152124] dark:text-[#BCC7C9]">
                <p className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                  Belum memiliki kode pesanan?
                </p>
                <p className="mt-0.5">
                  Silakan lakukan pemesanan terlebih dahulu melalui{' '}
                  <button
                    type="button"
                    onClick={() => scrollToSection('katalog-section')}
                    className="font-semibold text-[#1E5657] hover:underline cursor-pointer dark:text-[#7BC0C2]"
                  >
                    katalog BUMB RENTAL
                  </button>
                  . Kode pesanan akan diberikan setelah proses pengajuan booking berhasil.
                </p>
              </div>
            </div>

            {trackError ? (
              <div className="rounded-xl border border-[#E4BEBE] bg-[#F7E5E5] p-4 text-sm text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                {trackError}
              </div>
            ) : null}

            {trackedResult ? (
              <div className="space-y-6">
                <div className="rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 dark:border-[#263539] dark:bg-[#162124]">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD1] pb-4 dark:border-[#263539]">
                    <div>
                      <p className="font-mono-tabular text-lg font-bold">
                        {trackedResult.bookingCode}
                      </p>
                      <p className="text-xs text-[#516063] dark:text-[#B8C3C5]">
                        {trackedResult.customerName}
                        {trackedResult.organizationName
                          ? ` · ${trackedResult.organizationName}`
                          : ''}
                      </p>
                    </div>
                    {(() => {
                      const badge = getBookingStatusPresentation(trackedResult.status);
                      return (
                        <span
                          className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${badge.classes}`}
                        >
                          {badge.label}
                        </span>
                      );
                    })()}
                  </div>

                  {/* SOP Timeline Dates */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E2DDD1] bg-[#F4F2EC] p-4 text-xs dark:border-[#263539] dark:bg-[#1D2B2E]">
                    <div>
                      <p className="text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Pengambilan (H-{trackedResult.policy?.pickupLeadDays ?? 1})
                      </p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.pickupDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6C7B7E] dark:text-[#8B9A9D]">Tanggal Acara / Sewa</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.startDate)} –{' '}
                        {formatDateID(trackedResult.endDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Batas Kembali (H+{trackedResult.policy?.returnGraceDays ?? 1})
                      </p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.returnDeadline)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Estimasi / Tagihan
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-semibold">
                        {formatIDR(
                          trackedResult.rental?.totalAmount ?? trackedResult.estimatedTotal
                        )}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Kode transaksi rental
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-semibold">
                        {trackedResult.rental?.rentalCode || 'Dibuat setelah disetujui'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Syarat Pengambilan
                      </p>
                      <p className="mt-0.5 text-xs font-medium">
                        {trackedResult.policy?.identityCardRequired ?? true
                          ? 'Bawa kartu identitas asli (KTP/SIM/KTM)'
                          : 'Sesuai konfirmasi admin'}
                      </p>
                    </div>
                  </div>

                  {trackedResult.adminNotes ? (
                    <div className="rounded-lg bg-[#EFECE3] p-3.5 text-xs text-[#182326] dark:bg-[#1D2B2E] dark:text-[#F2F0EA]">
                      <span className="font-semibold">Catatan admin: </span>
                      {trackedResult.adminNotes}
                    </div>
                  ) : null}

                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#6C7B7E] uppercase dark:text-[#8B9A9D]">
                      Daftar perlengkapan
                    </p>
                    <ul className="divide-y divide-[#E2DDD1] text-sm dark:divide-[#263539]">
                      {trackedResult.items?.map((it: any, idx: number) => (
                        <li key={idx} className="flex justify-between py-2">
                          <span>
                            {it.productName}{' '}
                            <span className="font-mono-tabular text-xs text-[#6C7B7E]">
                              ({it.sku}) × {it.quantity}
                            </span>
                          </span>
                          <span className="font-mono-tabular font-medium">
                            {formatIDR(it.subtotal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                {/* POST-APPROVAL PAYMENT WORKFLOW */}
                {trackedResult.status === 'PENDING' && (
                  <div className="rounded-xl border border-[#D8C6A2] bg-[#F5ECD8]/70 p-5 text-xs text-[#6B4E1B] space-y-1.5 dark:border-[#68522B] dark:bg-[#3A2E19]/60 dark:text-[#EAD8B1]">
                    <p className="font-semibold text-sm">
                      Menunggu Persetujuan Admin Sebelum Pembayaran
                    </p>
                    <p>
                      Untuk mencegah bentrok stok, pembayaran baru dibuka setelah admin
                      menyetujui booking ini. Setelah disetujui, menu instruksi transfer/QRIS
                      &amp; konfirmasi pembayaran akan otomatis aktif di halaman ini.
                    </p>
                  </div>
                )}

                {(trackedResult.status === 'APPROVED' ||
                  trackedResult.status === 'CONVERTED') &&
                  trackedResult.rental && (
                    <div className="rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 dark:border-[#263539] dark:bg-[#162124]">
                      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E2DDD1] pb-4 dark:border-[#263539]">
                        <div className="flex items-center gap-2.5">
                          <CreditCard className="h-5 w-5 text-[#356F70] dark:text-[#7BC0C2]" />
                          <div>
                            <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                              Tagihan &amp; Pembayaran Pasca-Persetujuan
                            </p>
                            <h2 className="font-display text-2xl font-semibold">
                              Transaksi {trackedResult.rental.rentalCode}
                            </h2>
                          </div>
                        </div>
                        {(() => {
                          const pst = getPaymentStatusPresentation(
                            trackedResult.rental.paymentStatus
                          );
                          return (
                            <span
                              className={`inline-flex items-center rounded-md border px-2.5 py-1 text-xs font-semibold ${pst.classes}`}
                            >
                              {pst.label}
                            </span>
                          );
                        })()}
                      </div>

                      {(() => {
                        const totalBill = trackedResult.rental.totalAmount;
                        const paid = trackedResult.rental.paidAmount;
                        const remaining = Math.max(0, totalBill - paid);
                        const minDpPercent = trackedResult.policy?.minDpPercent ?? 50;
                        const minDpAmount = Math.round(totalBill * (minDpPercent / 100));

                        return (
                          <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#E2DDD1] bg-[#F4F2EC] p-4 dark:border-[#263539] dark:bg-[#1D2B2E]">
                              <div>
                                <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                                  Total Tagihan
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold">
                                  {formatIDR(totalBill)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                                  Sudah Diverifikasi
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#1E5643] dark:text-[#9FD8C0]">
                                  {formatIDR(paid)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                                  Sisa Tagihan
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#9B7542] dark:text-[#D8C6A2]">
                                  {formatIDR(remaining)}
                                </p>
                              </div>
                            </div>

                            {/* Official Transfer, Dynamic QRIS & COD Details */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                              <div
                                className={`${
                                  trackedResult.policy?.qrisImageUrl
                                    ? 'md:col-span-7'
                                    : 'md:col-span-12'
                                } rounded-xl border border-[#C6D6D3] bg-[#DCE8E6]/45 p-4 text-xs space-y-2 dark:border-[#2A4244] dark:bg-[#172B2D]`}
                              >
                                <p className="font-semibold text-[#1E5657] uppercase tracking-[0.08em] dark:text-[#7BC0C2]">
                                  Instruksi &amp; Rekening Resmi
                                </p>
                                {trackedResult.policy?.bankAccountInfo ? (
                                  <p className="font-mono-tabular text-sm font-bold text-[#131F22] dark:text-[#F2F0EA]">
                                    {trackedResult.policy.bankAccountInfo}
                                  </p>
                                ) : null}
                                <p className="text-xs text-[#3D4C4F] dark:text-[#BCC7C9] leading-relaxed">
                                  {trackedResult.policy?.paymentInstructions ||
                                    'Lakukan transfer bank, QRIS, atau pilih COD sesuai rencana Anda lalu kirim konfirmasi di formulir bawah.'}
                                </p>
                                {trackedResult.policy?.codEnabled ? (
                                  <p className="rounded-lg bg-white/75 px-3 py-2 text-[11px] text-[#485659] dark:bg-[#152124] dark:text-[#BCC7C9]">
                                    <span className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                                      Info COD:{' '}
                                    </span>
                                    {trackedResult.policy.codRuleText}
                                  </p>
                                ) : null}
                              </div>

                              {trackedResult.policy?.qrisImageUrl ? (
                                <div className="md:col-span-5 rounded-xl border border-[#E2DDD1] bg-[#F7F5EF] p-4 text-center space-y-2 dark:border-[#243438] dark:bg-[#1C2A2D]">
                                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#A87B3E] dark:text-[#D8C39E]">
                                    Scan QRIS Resmi
                                  </p>
                                  <p className="text-xs font-semibold">
                                    {trackedResult.policy.qrisLabel || 'QRIS BUMB RENTAL'}
                                  </p>
                                  <div className="mx-auto max-w-[180px] overflow-hidden rounded-lg border border-[#E2DDD1] bg-white p-2 dark:border-[#243438]">
                                    <img
                                      src={trackedResult.policy.qrisImageUrl}
                                      alt={trackedResult.policy.qrisLabel || 'QRIS Pembayaran'}
                                      className="mx-auto aspect-square w-full object-contain"
                                    />
                                  </div>
                                </div>
                              ) : null}
                            </div>

                            {/* Existing Payment Submissions */}
                            {trackedResult.payments?.length > 0 ? (
                              <div className="space-y-2">
                                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#667578] dark:text-[#8B9A9D]">
                                  Riwayat Konfirmasi Pembayaran
                                </p>
                                <div className="divide-y divide-[#E2DDD1] rounded-lg border border-[#E2DDD1] dark:divide-[#243438] dark:border-[#243438]">
                                  {trackedResult.payments.map((p: any) => (
                                    <div
                                      key={p.id}
                                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
                                    >
                                      <div>
                                        <span className="font-mono-tabular font-semibold">
                                          {p.paymentCode}
                                        </span>{' '}
                                        · {p.paymentPlan || 'FULL'} ({p.paymentMethod}) ·{' '}
                                        {formatDateID(p.paymentDate)}
                                        {p.referenceNote ? (
                                          <p className="text-[#485659] dark:text-[#BCC7C9]">
                                            {p.referenceNote}
                                          </p>
                                        ) : null}
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span className="font-mono-tabular font-bold text-sm">
                                          {formatIDR(p.amount)}
                                        </span>
                                        <span
                                          className={`rounded-md border px-2 py-0.5 font-semibold ${
                                            p.status === 'RECORDED'
                                              ? 'border-[#B6D7C9] bg-[#E3EFEA] text-[#1E5643]'
                                              : p.status === 'VOIDED'
                                              ? 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B]'
                                              : 'border-[#D8C39E] bg-[#F5ECD8] text-[#6B4E1B]'
                                          }`}
                                        >
                                          {p.status === 'RECORDED'
                                            ? 'Terverifikasi'
                                            : p.status === 'VOIDED'
                                            ? 'Dibatalkan'
                                            : 'Menunggu verifikasi'}
                                        </span>
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </div>
                            ) : null}

                            {/* Payment Submission Form if balance remains */}
                            {remaining > 0 ? (
                              <form
                                onSubmit={handleSubmitCustomerPayment}
                                className="rounded-xl border border-[#E2DDD1] bg-[#F7F5EF]/75 p-5 space-y-4 dark:border-[#243438] dark:bg-[#1C2A2D]"
                              >
                                <div>
                                  <h3 className="text-sm font-semibold">
                                    Pilih Skema &amp; Kirim Konfirmasi Pembayaran
                                  </h3>
                                  <p className="mt-0.5 text-xs text-[#485659] dark:text-[#BCC7C9]">
                                    Anda dapat membayar lunas langsung, DP terlebih dahulu, atau
                                    memilih COD di studio saat pengambilan barang.
                                  </p>
                                </div>

                                {/* 3-Option Payment Plan Picker */}
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setPayPlan('FULL');
                                      setPayAmount(remaining);
                                      if (payMethod === 'CASH') setPayMethod('TRANSFER');
                                    }}
                                    className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                                      payPlan === 'FULL'
                                        ? 'border-[#1E5657] bg-[#DCE8E6] dark:border-[#4BA0A2] dark:bg-[#172B2D]'
                                        : 'border-[#E2DDD1] bg-white hover:bg-[#EFECE4] dark:border-[#243438] dark:bg-[#152124]'
                                    }`}
                                  >
                                    <p className="text-xs font-semibold">Transfer / QRIS Penuh</p>
                                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#1E5657] dark:text-[#7BC0C2]">
                                      {formatIDR(remaining)}
                                    </p>
                                  </button>

                                  {paid === 0 && minDpAmount < remaining ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPayPlan('DP');
                                        setPayAmount(minDpAmount);
                                        if (payMethod === 'CASH') setPayMethod('TRANSFER');
                                      }}
                                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                                        payPlan === 'DP'
                                          ? 'border-[#1E5657] bg-[#DCE8E6] dark:border-[#4BA0A2] dark:bg-[#172B2D]'
                                          : 'border-[#E2DDD1] bg-white hover:bg-[#EFECE4] dark:border-[#243438] dark:bg-[#152124]'
                                      }`}
                                    >
                                      <p className="text-xs font-semibold">
                                        DP (Min. {minDpPercent}%)
                                      </p>
                                      <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#A87B3E] dark:text-[#D8C39E]">
                                        {formatIDR(minDpAmount)}
                                      </p>
                                    </button>
                                  ) : null}

                                  {trackedResult.policy?.codEnabled ? (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPayPlan('COD');
                                        setPayMethod('CASH');
                                        setPayAmount(remaining);
                                      }}
                                      className={`rounded-lg border p-3 text-left transition-colors cursor-pointer ${
                                        payPlan === 'COD'
                                          ? 'border-[#1E5657] bg-[#DCE8E6] dark:border-[#4BA0A2] dark:bg-[#172B2D]'
                                          : 'border-[#E2DDD1] bg-white hover:bg-[#EFECE4] dark:border-[#243438] dark:bg-[#152124]'
                                      }`}
                                    >
                                      <p className="text-xs font-semibold">COD (Tunai saat Ambil)</p>
                                      <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#131F22] dark:text-[#F2F0EA]">
                                        {formatIDR(remaining)}
                                      </p>
                                    </button>
                                  ) : null}
                                </div>

                                {payPlan === 'COD' ? (
                                  <div className="rounded-lg border border-[#D8C39E] bg-[#F5ECD8]/65 p-3.5 text-xs text-[#6B4E1B] dark:border-[#68522B] dark:bg-[#3A2E19] dark:text-[#EAD8B1]">
                                    <p className="font-semibold">Skema COD / Bayar di Lokasi (H-{trackedResult.policy?.pickupLeadDays ?? 1})</p>
                                    <p className="mt-1">
                                      {trackedResult.policy?.codRuleText ||
                                        'Siapkan pembayaran tunai sesuai sisa tagihan & bawa kartu identitas asli saat datang ke studio.'}
                                    </p>
                                  </div>
                                ) : (
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                      <label className="mb-1 block text-xs font-semibold">
                                        Saluran Pembayaran
                                      </label>
                                      <div className="grid grid-cols-2 gap-2">
                                        <button
                                          type="button"
                                          onClick={() => setPayMethod('TRANSFER')}
                                          className={`h-10 rounded-lg border text-xs font-semibold cursor-pointer ${
                                            payMethod === 'TRANSFER'
                                              ? 'border-[#1E5657] bg-[#1E5657] text-white'
                                              : 'border-[#D8D3C7] bg-white text-[#131F22] dark:border-[#2C3C40] dark:bg-[#152124] dark:text-[#F2F0EA]'
                                          }`}
                                        >
                                          Transfer Bank
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => setPayMethod('QRIS')}
                                          className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                            payMethod === 'QRIS'
                                              ? 'border-[#1E5657] bg-[#1E5657] text-white'
                                              : 'border-[#D8D3C7] bg-white text-[#131F22] dark:border-[#2C3C40] dark:bg-[#152124] dark:text-[#F2F0EA]'
                                          }`}
                                        >
                                          <QrCode className="h-3.5 w-3.5" />
                                          QRIS
                                        </button>
                                      </div>
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-xs font-semibold">
                                        Nominal Dibayar (Rp)
                                      </label>
                                      <Input
                                        type="number"
                                        min={payPlan === 'DP' && paid === 0 ? minDpAmount : 1000}
                                        max={remaining}
                                        value={payAmount}
                                        onChange={(e) =>
                                          setPayAmount(Math.max(0, Number(e.target.value)))
                                        }
                                      />
                                    </div>
                                  </div>
                                )}

                                <div>
                                  <label className="mb-1 block text-xs font-semibold">
                                    {payPlan === 'COD'
                                      ? 'Perkiraan Jam Ambil / Catatan (opsional)'
                                      : 'Nama Pengirim / Nomor Referensi Transfer / QRIS'}
                                  </label>
                                  <Input
                                    value={payNote}
                                    onChange={(e) => setPayNote(e.target.value)}
                                    placeholder={
                                      payPlan === 'COD'
                                        ? 'Contoh: Ambil jam 15.00 WIB & bayar tunai pas'
                                        : 'Contoh: Transfer Mandiri / QRIS a.n. Nadia Kusuma'
                                    }
                                  />
                                </div>

                                <Button type="submit" disabled={submittingPay}>
                                  {submittingPay
                                    ? 'Mengirim konfirmasi...'
                                    : payPlan === 'COD'
                                    ? 'Konfirmasi Jadwal COD di Lokasi'
                                    : payPlan === 'DP'
                                    ? `Kirim Konfirmasi DP (${formatIDR(payAmount)})`
                                    : `Kirim Konfirmasi Pelunasan (${formatIDR(payAmount)})`}
                                </Button>
                              </form>
                            ) : (
                              <div className="rounded-lg border border-[#B6D7C9] bg-[#E3EFEA] p-3.5 text-xs font-medium text-[#1E5643] dark:border-[#295948] dark:bg-[#163128] dark:text-[#9FD8C0]">
                                Tagihan sewa sudah lunas. Silakan ambil perlengkapan pada{' '}
                                <span className="font-semibold">
                                  {formatDateID(trackedResult.pickupDate)}
                                </span>{' '}
                                dengan membawa kartu identitas asli.
                              </div>
                            )}
                          </>
                        );
                      })()}
                    </div>
                  )}
              </div>
            ) : null}
          </div>
        )}

        {/* LOGGED-IN CUSTOMER ACCOUNT VIEW */}
        {view === 'ACCOUNT' && (
          <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
                  Portal Pelanggan
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold">
                  Profil &amp; Riwayat Sewa
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isAuthorizedAdminUser(appUser) ? (
                  <Button size="sm" onClick={onOpenAdminWorkspace}>
                    <ShieldCheck className="h-4 w-4" />
                    Buka Workspace Pengelola
                  </Button>
                ) : null}
                <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                  Kembali ke katalog
                </Button>
                {appUser ? (
                  <Button variant="ghost" size="sm" onClick={logout}>
                    <LogOut className="h-4 w-4" />
                    Keluar
                  </Button>
                ) : null}
              </div>
            </div>

            {!appUser ? (
              <div className="mx-auto max-w-md rounded-xl border border-[#E2DDD1] bg-white p-7 space-y-4 dark:border-[#243438] dark:bg-[#152124]">
                <div>
                  <p className="text-base font-semibold">
                    Masuk untuk melihat riwayat booking &amp; penyewaan Anda
                  </p>
                  <p className="mt-1 text-xs text-[#485659] dark:text-[#BCC7C9]">
                    Pilih mode akses Portal Pelanggan atau Workspace Admin, lalu masuk dengan
                    akun Google Anda.
                  </p>
                </div>
                <AuthPanel
                  defaultTab="google"
                  onSuccess={(user, selectedMode) => {
                    if (selectedMode === 'admin' && isAuthorizedAdminUser(user)) {
                      onOpenAdminWorkspace();
                    }
                  }}
                />
              </div>
            ) : (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Profile + Set Password + Complaint submission */}
                <div className="lg:col-span-5 space-y-6">
                  <form
                    onSubmit={handleSaveProfile}
                    className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-4 dark:border-[#243438] dark:bg-[#152124]"
                  >
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#A87B3E] uppercase dark:text-[#D8C39E]">
                      Profil Saya
                    </p>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Nama lengkap</label>
                      <Input
                        value={profileForm.fullName}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, fullName: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">WhatsApp</label>
                      <Input
                        value={profileForm.phone}
                        onChange={(e) =>
                          setProfileForm({ ...profileForm, phone: e.target.value })
                        }
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium">Organisasi</label>
                      <Input
                        value={profileForm.organizationName}
                        onChange={(e) =>
                          setProfileForm({
                            ...profileForm,
                            organizationName: e.target.value,
                          })
                        }
                      />
                    </div>
                    <Button type="submit" size="sm" className="w-full">
                      Simpan perubahan profil
                    </Button>
                  </form>

                  <form
                    onSubmit={handleSubmitComplaint}
                    className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-4 dark:border-[#243438] dark:bg-[#152124]"
                  >
                    <div className="flex items-center gap-2">
                      <MessageSquarePlus className="h-4 w-4 text-[#1E5657] dark:text-[#7BC0C2]" />
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#1E5657] uppercase dark:text-[#7BC0C2]">
                        Layanan Pelanggan / Keluhan
                      </p>
                    </div>
                    <Input
                      placeholder="Subjek kendala (mis. ukuran kostum / kabel lampu)"
                      value={complaintForm.subject}
                      onChange={(e) =>
                        setComplaintForm({ ...complaintForm, subject: e.target.value })
                      }
                    />
                    <Textarea
                      placeholder="Jelaskan kendala atau masukan Anda..."
                      value={complaintForm.description}
                      onChange={(e) =>
                        setComplaintForm({ ...complaintForm, description: e.target.value })
                      }
                    />
                    <Button type="submit" variant="secondary" size="sm" className="w-full">
                      Kirim laporan layanan
                    </Button>
                  </form>
                </div>

                {/* History lists */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-4 dark:border-[#243438] dark:bg-[#152124]">
                    <div className="flex items-center gap-2">
                      <ClipboardList className="h-4 w-4 text-[#1E5657] dark:text-[#7BC0C2]" />
                      <h2 className="text-sm font-semibold">Permintaan Booking Anda</h2>
                    </div>

                    {loadingAccount ? (
                      <p className="text-xs text-[#667578]">Memuat riwayat...</p>
                    ) : !myData?.bookings?.length ? (
                      <p className="text-xs text-[#667578] dark:text-[#8B9A9D]">
                        Belum ada permintaan booking terkait akun ini.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2DDD1] dark:divide-[#243438]">
                        {myData.bookings.map((b) => {
                          const st = getBookingStatusPresentation(b.status);
                          return (
                            <div
                              key={b.id}
                              className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <p className="font-mono-tabular font-semibold">
                                  {b.bookingCode}
                                </p>
                                <p className="text-xs text-[#485659] tabular-nums dark:text-[#BCC7C9]">
                                  {formatDateID(b.startDate)} – {formatDateID(b.endDate)} ·{' '}
                                  {formatIDR(b.estimatedTotal)}
                                </p>
                              </div>
                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${st.classes}`}
                                >
                                  {st.label}
                                </span>
                                {b.status === 'PENDING' ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleCancelBooking(b.bookingCode)}
                                    title="Batalkan booking ini"
                                  >
                                    <XCircle className="h-3.5 w-3.5 text-[#8B2B2B]" />
                                    Batalkan
                                  </Button>
                                ) : null}
                                <Button
                                  size="sm"
                                  variant="secondary"
                                  onClick={() => {
                                    setTrackInput(b.bookingCode);
                                    setView('TRACKER');
                                    handleTrackBooking(b.bookingCode);
                                  }}
                                >
                                  {b.status === 'APPROVED' || b.status === 'CONVERTED'
                                    ? 'Bayar / Detail'
                                    : 'Detail'}
                                </Button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 space-y-4 dark:border-[#263539] dark:bg-[#162124]">
                    <div className="flex items-center gap-2">
                      <PackageCheck className="h-4 w-4 text-[#356F70] dark:text-[#7BC0C2]" />
                      <h2 className="text-sm font-semibold">Riwayat Penyewaan &amp; Pembayaran</h2>
                    </div>

                    {!myData?.rentals?.length ? (
                      <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                        Belum ada transaksi penyewaan aktif maupun selesai.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                        {myData.rentals.map((r) => {
                          const rst = getRentalStatusPresentation(r.status);
                          const pst = getPaymentStatusPresentation(r.paymentStatus);
                          return (
                            <div
                              key={r.id}
                              className="py-3 flex flex-wrap items-center justify-between gap-3 text-sm"
                            >
                              <div>
                                <p className="font-mono-tabular font-semibold">{r.rentalCode}</p>
                                <p className="text-xs text-[#516063] tabular-nums dark:text-[#B8C3C5]">
                                  {formatDateID(r.startDate)} – {formatDateID(r.expectedReturnDate)}{' '}
                                  · Total {formatIDR(r.totalAmount)}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${rst.classes}`}
                                >
                                  {rst.label}
                                </span>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-semibold ${pst.classes}`}
                                >
                                  {pst.label}
                                </span>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      {/* FOOTER */}
      <footer className="border-t border-[#E2DDD1] bg-[#EFECE3]/60 py-6 dark:border-[#263539] dark:bg-[#141E21]">
        <div className="mx-auto flex max-w-7xl flex-col sm:flex-row items-center justify-between gap-3 px-4 text-xs text-[#516063] sm:px-6 lg:px-8 dark:text-[#8B9A9D]">
          <p className="font-medium text-[#182326] dark:text-[#F2F0EA]">
            BUMB RENTAL · Teater Buih FEB UNDIP
          </p>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => scrollToSection('cara-sewa-section')}
              className="hover:text-[#182326] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F2F0EA]"
            >
              Tutorial Sewa
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq-section')}
              className="hover:text-[#182326] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F2F0EA]"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => {
                setView('SOP');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#182326] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F2F0EA]"
            >
              SOP &amp; Regulasi
            </button>
          </div>
        </div>
      </footer>

      {/* Auth & Quick Actions Dialog */}
      <Dialog
        open={authDialogOpen}
        onOpenChange={(open) => {
          setAuthDialogOpen(open);
          if (!open) setSwitchAccountError(null);
        }}
      >
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
              BUMB RENTAL / AKSES
            </p>
            <DialogTitle>
              {appUser ? `Halo, ${appUser.fullName}` : 'Masuk atau Ajukan Booking'}
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-3">
            {appUser ? (
              <>
                <div className="rounded-lg border border-[#E2DDD1] bg-[#F4F2EC] p-3.5 text-xs space-y-1 dark:border-[#263539] dark:bg-[#1D2B2E]">
                  <p className="font-semibold text-[#182326] dark:text-[#F2F0EA]">
                    {appUser.email}
                  </p>
                  <p className="text-[#516063] dark:text-[#B8C3C5]">
                    Hak akses aktif: <span className="font-semibold">{appUser.role}</span>
                  </p>
                </div>

                <Button
                  className="w-full"
                  onClick={() => {
                    setAuthDialogOpen(false);
                    setView('ACCOUNT');
                  }}
                >
                  Buka Portal Pelanggan &amp; Riwayat
                </Button>

                <Button
                  variant="secondary"
                  className="w-full"
                  onClick={() => {
                    setAuthDialogOpen(false);
                    onOpenAdminWorkspace();
                  }}
                >
                  <ShieldCheck className="h-4 w-4 text-[#9B7542]" />
                  {isAuthorizedAdminUser(appUser)
                    ? 'Buka Workspace Admin (ERP / SCM / CRM)'
                    : 'Masuk ke Workspace Admin'}
                </Button>

                {switchAccountError ? (
                  <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] px-3.5 py-2.5 text-xs font-medium text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                    {switchAccountError}
                  </div>
                ) : null}

                <Button
                  variant="outline"
                  className="w-full"
                  disabled={switchingAccount}
                  onClick={async () => {
                    setSwitchAccountError(null);
                    setSwitchingAccount(true);
                    try {
                      const nextUser = await signInWithGoogle();
                      if (nextUser) {
                        setAuthDialogOpen(false);
                        setFeedback({
                          open: true,
                          kicker: 'AKUN GOOGLE / AKTIF',
                          title: `Masuk sebagai ${nextUser.fullName}`,
                          description: `Akun aktif saat ini: ${nextUser.email} (${nextUser.role}).`,
                          tone: 'success',
                        });
                      }
                    } catch (err) {
                      setSwitchAccountError(formatFirebaseErrorMessage(err));
                    } finally {
                      setSwitchingAccount(false);
                    }
                  }}
                >
                  {switchingAccount ? 'Menghubungkan Google...' : 'Ganti Akun Google'}
                </Button>

                <Button
                  variant="ghost"
                  className="w-full"
                  onClick={async () => {
                    await logout();
                    setAuthDialogOpen(false);
                  }}
                >
                  <LogOut className="h-4 w-4" />
                  Keluar akun
                </Button>
              </>
            ) : (
              <div className="space-y-4">
                <AuthPanel
                  defaultTab="google"
                  onSuccess={(user, selectedMode) => {
                    setAuthDialogOpen(false);
                    if (selectedMode === 'admin' && isAuthorizedAdminUser(user)) {
                      onOpenAdminWorkspace();
                    }
                  }}
                />
                <div className="space-y-2 border-t border-[#E2DDD1] pt-3 dark:border-[#243438]">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setAuthDialogOpen(false);
                      setView('TRACKER');
                    }}
                  >
                    Lacak &amp; bayar kode booking (BR-XXXXXX)
                  </Button>
                </div>
              </div>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <FeedbackModal
        state={feedback}
        onClose={() => setFeedback((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
}
