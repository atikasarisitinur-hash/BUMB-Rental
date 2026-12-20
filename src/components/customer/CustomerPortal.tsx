import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Heart,
  History,
  IdCard,
  Image as ImageIcon,
  Layers,
  LogOut,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Minus,
  Moon,
  PackageCheck,
  Phone,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  ScrollText,
  Search,
  Share2,
  ShieldCheck,
  ShoppingBag,
  Sun,
  TicketPercent,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import { formatFirebaseErrorMessage } from '../../lib/firebase.ts';
import { readAndCompressImageFile } from '../../lib/imageUpload.ts';
import {
  addDaysWIB,
  computeDaysInclusive,
  computeOverdueDays,
  formatDateID,
  formatIDR,
  getBookingStatusPresentation,
  getComplaintPriorityLabel,
  getComplaintStatusPresentation,
  getConditionLabel,
  getPaymentStatusPresentation,
  getRentalStatusPresentation,
  getTodayWIB,
  isValidIndonesianPhone,
  normalizeIndonesianPhone,
  toWhatsAppUrl,
} from '../../lib/utils.ts';
import {
  type AvailabilityResultItem,
  type BookingDraftItem,
  type CatalogProduct,
  type Category,
  type DiscountCoupon,
  isAuthorizedAdminUser,
  type RentalPolicy,
} from '../../types/bumb.ts';
import { AuthPanel } from '../auth/AuthPanel.tsx';
import { ArchiveImage } from '../common/ArchiveImage.tsx';
import {
  RentalReceiptModal,
  type RentalReceiptData,
} from '../common/RentalReceiptModal.tsx';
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
  | 'HISTORY'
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

const CART_STORAGE_KEY = 'bumb_rental_cart';
const FAVORITES_STORAGE_KEY = 'bumb_rental_favorites';

function readStoredFavoriteIds(): number[] {
  try {
    const raw = window.localStorage.getItem(FAVORITES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.map((id) => Number(id)).filter((id) => Number.isFinite(id) && id > 0);
  } catch {
    return [];
  }
}

function readStoredCartMeta(): {
  items: Array<{ productId: number; quantity: number }>;
  startDate?: string;
  endDate?: string;
} | null {
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      items: Array.isArray(parsed.items) ? parsed.items : [],
      startDate: typeof parsed.startDate === 'string' ? parsed.startDate : undefined,
      endDate: typeof parsed.endDate === 'string' ? parsed.endDate : undefined,
    };
  } catch {
    return null;
  }
}

export function CustomerPortal({ onOpenAdminWorkspace }: CustomerPortalProps) {
  const {
    appUser,
    firebaseUser,
    darkMode,
    toggleDarkMode,
    signInWithGoogle,
    logout,
    refreshUser,
    updateUserPassword,
  } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const routeInfo = React.useMemo(() => {
    const p = location.pathname;
    if (p.startsWith('/produk/')) {
      const id = Number(p.slice('/produk/'.length).split('/')[0]);
      return { view: 'DETAIL' as CustomerView, productId: Number.isFinite(id) ? id : null, trackCode: '' };
    }
    if (p === '/sewa') return { view: 'BOOKING_FORM' as CustomerView, productId: null, trackCode: '' };
    if (p === '/berhasil') return { view: 'BOOKING_SUCCESS' as CustomerView, productId: null, trackCode: '' };
    if (p === '/lacak' || p.startsWith('/lacak/')) {
      const code = p.startsWith('/lacak/')
        ? decodeURIComponent(p.slice('/lacak/'.length).split('/')[0]).toUpperCase()
        : '';
      return { view: 'TRACKER' as CustomerView, productId: null, trackCode: code };
    }
    if (p === '/riwayat') return { view: 'HISTORY' as CustomerView, productId: null, trackCode: '' };
    if (p === '/akun') return { view: 'ACCOUNT' as CustomerView, productId: null, trackCode: '' };
    if (p === '/sop') return { view: 'SOP' as CustomerView, productId: null, trackCode: '' };
    return { view: 'HOME' as CustomerView, productId: null, trackCode: '' };
  }, [location.pathname]);

  const view = routeInfo.view;

  const setView = React.useCallback(
    (next: CustomerView, param?: string | number) => {
      let target = '/';
      switch (next) {
        case 'DETAIL':
          target = param ? `/produk/${param}` : '/';
          break;
        case 'BOOKING_FORM':
          target = '/sewa';
          break;
        case 'BOOKING_SUCCESS':
          target = '/berhasil';
          break;
        case 'TRACKER':
          target = param ? `/lacak/${encodeURIComponent(String(param).toUpperCase())}` : '/lacak';
          break;
        case 'HISTORY':
          target = '/riwayat';
          break;
        case 'ACCOUNT':
          target = '/akun';
          break;
        case 'SOP':
          target = '/sop';
          break;
        default:
          target = '/';
      }
      if (location.pathname !== target) {
        navigate(target);
      }
    },
    [location.pathname, navigate]
  );

  const [categories, setCategories] = React.useState<Category[]>([]);
  const [products, setProducts] = React.useState<CatalogProduct[]>([]);
  const [loadingCatalog, setLoadingCatalog] = React.useState(true);
  const [catalogError, setCatalogError] = React.useState<string | null>(null);

  const [searchQuery, setSearchQuery] = React.useState('');
  const [activeCategorySlug, setActiveCategorySlug] = React.useState('semua');
  const [catalogSort, setCatalogSort] = React.useState<
    'default' | 'price-asc' | 'price-desc' | 'stock-desc'
  >('default');
  const [onlyAvailable, setOnlyAvailable] = React.useState(false);
  const [onlyFavorites, setOnlyFavorites] = React.useState(false);
  const [favoriteIds, setFavoriteIds] = React.useState<number[]>(() => readStoredFavoriteIds());

  const [selectedProductState, setSelectedProductState] = React.useState<CatalogProduct | null>(
    null
  );
  const [cart, setCart] = React.useState<BookingDraftItem[]>([]);
  const [cartHydrated, setCartHydrated] = React.useState(false);

  // Shared booking date range (WIB timezone)
  const todayStr = getTodayWIB();
  const defaultEnd = addDaysWIB(2);
  const storedCartInitial = React.useMemo(() => readStoredCartMeta(), []);
  const [startDate, setStartDate] = React.useState(() => {
    const s = storedCartInitial?.startDate;
    return s && s >= todayStr ? s : todayStr;
  });
  const [endDate, setEndDate] = React.useState(() => {
    const e = storedCartInitial?.endDate;
    const s = storedCartInitial?.startDate;
    if (e && s && s >= todayStr && e >= s) return e;
    return defaultEnd;
  });
  const [detailQty, setDetailQty] = React.useState(1);
  const [receiptModalData, setReceiptModalData] = React.useState<RentalReceiptData | null>(null);
  const [cartDrawerOpen, setCartDrawerOpen] = React.useState(false);
  const [copiedToken, setCopiedToken] = React.useState<string | null>(null);
  const [productSchedule, setProductSchedule] = React.useState<
    Array<{
      date: string;
      usableStock: number;
      reservedQty: number;
      pendingQty: number;
      availableQty: number;
    }>
  >([]);
  const [loadingSchedule, setLoadingSchedule] = React.useState(false);
  const [catalogAvailMap, setCatalogAvailMap] = React.useState<
    Record<number, { availableForDates: number; isAvailable: boolean }>
  >({});
  const [catalogAvailRangeKey, setCatalogAvailRangeKey] = React.useState('');
  const [checkingCatalogDates, setCheckingCatalogDates] = React.useState(false);
  const [checkingFormAvail, setCheckingFormAvail] = React.useState(false);
  const [formAvailNotice, setFormAvailNotice] = React.useState<{
    ok: boolean;
    message: string;
  } | null>(null);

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

  // Coupon / Discount state
  const [couponInput, setCouponInput] = React.useState('');
  const [appliedCoupon, setAppliedCoupon] = React.useState<DiscountCoupon | null>(null);
  const [couponDiscount, setCouponDiscount] = React.useState(0);
  const [couponError, setCouponError] = React.useState<string | null>(null);
  const [validatingCoupon, setValidatingCoupon] = React.useState(false);

  // SOP Policy state
  const [policy, setPolicy] = React.useState<RentalPolicy | null>(null);

  // Tutorial Sewa & FAQ state
  const [activeTutorialStep, setActiveTutorialStep] = React.useState(0);
  const [faqCategory, setFaqCategory] = React.useState<'semua' | 'sewa' | 'pembayaran' | 'aturan'>('semua');
  const [openFaqId, setOpenFaqId] = React.useState<string | null>(null);
  const [showDateChecker, setShowDateChecker] = React.useState(false);
  const [expandedBundleId, setExpandedBundleId] = React.useState<string | null>(null);
  const [openSopRuleId, setOpenSopRuleId] = React.useState<string | null>(null);

  // Confirmation state
  const [confirmedBooking, setConfirmedBooking] = React.useState<{
    bookingCode: string;
    customerName: string;
    customerPhone?: string;
    organizationName?: string | null;
    startDate: string;
    endDate: string;
    subtotalAmount?: number;
    discountAmount?: number;
    couponCode?: string | null;
    estimatedDeposit?: number;
    estimatedTotal: number;
    days: number;
    items?: Array<{
      productName: string;
      sku?: string | null;
      quantity: number;
      dailyRate: number;
      subtotal: number;
    }>;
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
  const [payProofImageUrl, setPayProofImageUrl] = React.useState('');
  const [payProofFileName, setPayProofFileName] = React.useState('');
  const [readingProofFile, setReadingProofFile] = React.useState(false);
  const [submittingPay, setSubmittingPay] = React.useState(false);
  const [proofPreviewModal, setProofPreviewModal] = React.useState<{
    code: string;
    url: string;
  } | null>(null);

  // Searchable inventory dropdown in booking form
  const [itemPickerOpen, setItemPickerOpen] = React.useState(false);
  const [itemPickerQuery, setItemPickerQuery] = React.useState('');

  // Riwayat Sewa & Customer Account state
  const [historyFilter, setHistoryFilter] = React.useState<
    'ALL' | 'PENDING' | 'ACTIVE' | 'OVERDUE' | 'COMPLETED' | 'CANCELLED'
  >('ALL');
  const [historySearch, setHistorySearch] = React.useState('');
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
  const [passwordForm, setPasswordForm] = React.useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  const [updatingPassword, setUpdatingPassword] = React.useState(false);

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

  const selectedProduct = React.useMemo(() => {
    if (routeInfo.productId) {
      const fromCatalog = products.find((p) => p.id === routeInfo.productId);
      if (fromCatalog) return fromCatalog;
    }
    return selectedProductState;
  }, [products, routeInfo.productId, selectedProductState]);

  React.useEffect(() => {
    if (view !== 'DETAIL' || !selectedProduct?.id) {
      setProductSchedule([]);
      return;
    }
    let cancelled = false;
    setLoadingSchedule(true);
    apiFetch<{
      days: Array<{
        date: string;
        usableStock: number;
        reservedQty: number;
        pendingQty: number;
        availableQty: number;
      }>;
    }>(`/api/catalog/${selectedProduct.id}/schedule?days=14`)
      .then((res) => {
        if (!cancelled) setProductSchedule(res.days || []);
      })
      .catch(() => {
        if (!cancelled) setProductSchedule([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingSchedule(false);
      });
    return () => {
      cancelled = true;
    };
  }, [view, selectedProduct?.id]);

  const handleCopyText = React.useCallback(async (text: string, tokenKey: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    setCopiedToken(tokenKey);
    window.setTimeout(() => {
      setCopiedToken((prev) => (prev === tokenKey ? null : prev));
    }, 1800);
  }, []);

  React.useEffect(() => {
    if (cartHydrated || products.length === 0) return;
    const saved = readStoredCartMeta();
    if (saved?.items?.length) {
      const nextCart: BookingDraftItem[] = [];
      for (const entry of saved.items) {
        const prod = products.find((p) => p.id === entry.productId);
        const avail = prod?.inventory?.availableQuantity ?? 0;
        const status = prod?.inventory?.availabilityStatus;
        if (
          prod &&
          prod.isActive &&
          avail > 0 &&
          status !== 'TIDAK_TERSEDIA' &&
          status !== 'PERLU_PERAWATAN'
        ) {
          nextCart.push({
            product: prod,
            quantity: Math.min(avail, Math.max(1, Number(entry.quantity) || 1)),
          });
        }
      }
      if (nextCart.length > 0) {
        setCart(nextCart);
      }
    }
    setCartHydrated(true);
  }, [cartHydrated, products]);

  React.useEffect(() => {
    if (!cartHydrated) return;
    try {
      window.localStorage.setItem(
        CART_STORAGE_KEY,
        JSON.stringify({
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
          startDate,
          endDate,
        })
      );
    } catch {
      // ignore quota errors
    }
  }, [cart, startDate, endDate, cartHydrated]);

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
    if ((view === 'ACCOUNT' || view === 'HISTORY' || view === 'TRACKER') && appUser) {
      loadMyAccount();
    }
  }, [view, appUser, loadMyAccount]);

  React.useEffect(() => {
    try {
      window.localStorage.setItem(FAVORITES_STORAGE_KEY, JSON.stringify(favoriteIds));
    } catch {
      // ignore storage quota errors
    }
  }, [favoriteIds]);

  const toggleFavorite = React.useCallback((productId: number) => {
    setFavoriteIds((prev) =>
      prev.includes(productId) ? prev.filter((id) => id !== productId) : [...prev, productId]
    );
  }, []);

  const filteredProducts = React.useMemo(() => {
    const filtered = products.filter((p) => {
      const matchCat =
        activeCategorySlug === 'semua' || p.categorySlug === activeCategorySlug;
      const q = searchQuery.trim().toLowerCase();
      const matchSearch =
        !q ||
        p.name.toLowerCase().includes(q) ||
        p.sku.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      const avail = p.inventory?.availableQuantity ?? 0;
      const matchAvail =
        !onlyAvailable ||
        (p.isActive &&
          avail > 0 &&
          p.inventory?.availabilityStatus !== 'TIDAK_TERSEDIA' &&
          p.inventory?.availabilityStatus !== 'PERLU_PERAWATAN');
      const matchFav = !onlyFavorites || favoriteIds.includes(p.id);
      return matchCat && matchSearch && matchAvail && matchFav;
    });
    if (catalogSort === 'price-asc') {
      return [...filtered].sort((a, b) => a.dailyRate - b.dailyRate);
    }
    if (catalogSort === 'price-desc') {
      return [...filtered].sort((a, b) => b.dailyRate - a.dailyRate);
    }
    if (catalogSort === 'stock-desc') {
      return [...filtered].sort(
        (a, b) =>
          (b.inventory?.availableQuantity ?? 0) - (a.inventory?.availableQuantity ?? 0)
      );
    }
    return filtered;
  }, [products, activeCategorySlug, searchQuery, onlyAvailable, onlyFavorites, favoriteIds, catalogSort]);

  const openProductDetail = (prod: CatalogProduct) => {
    setSelectedProductState(prod);
    setDetailQty(1);
    setAvailResult(null);
    setAvailError(null);
    setView('DETAIL', prod.id);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartDateChange = (nextStart: string) => {
    if (!nextStart) return;
    const clampedStart = nextStart < todayStr ? todayStr : nextStart;
    setStartDate(clampedStart);
    if (endDate < clampedStart) {
      setEndDate(clampedStart);
    }
    setFormAvailNotice(null);
    setAvailResult(null);
    setAvailError(null);
    setFormErrors((prev) => (prev.dates ? { ...prev, dates: '' } : prev));
  };

  const handleEndDateChange = (nextEnd: string) => {
    if (!nextEnd) return;
    const clampedEnd = nextEnd < startDate ? startDate : nextEnd;
    setEndDate(clampedEnd);
    setFormAvailNotice(null);
    setAvailResult(null);
    setAvailError(null);
    setFormErrors((prev) => (prev.dates ? { ...prev, dates: '' } : prev));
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

  const handleCheckCatalogDates = async () => {
    if (computeDaysInclusive(startDate, endDate) <= 0) {
      setFeedback({
        open: true,
        kicker: 'JADWAL / VALIDASI',
        title: 'Rentang tanggal belum valid',
        description: 'Tanggal kembali harus sama atau setelah tanggal mulai.',
        tone: 'error',
      });
      return;
    }
    const activeItems = products
      .filter((p) => p.isActive)
      .map((p) => ({ productId: p.id, quantity: 1 }));
    if (activeItems.length === 0) return;
    setCheckingCatalogDates(true);
    try {
      const res = await apiFetch<{ items: AvailabilityResultItem[] }>(
        '/api/availability/check',
        {
          method: 'POST',
          body: JSON.stringify({ startDate, endDate, items: activeItems }),
        }
      );
      const nextMap: Record<number, { availableForDates: number; isAvailable: boolean }> = {};
      for (const it of res.items || []) {
        nextMap[it.productId] = {
          availableForDates: it.availableForDates,
          isAvailable: it.isAvailable,
        };
      }
      setCatalogAvailMap(nextMap);
      setCatalogAvailRangeKey(`${startDate}__${endDate}`);
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'KATALOG / CEK TANGGAL',
        title: 'Gagal memeriksa ketersediaan tanggal',
        description: err?.message || 'Silakan coba lagi.',
        tone: 'error',
      });
    } finally {
      setCheckingCatalogDates(false);
    }
  };

  const handleCheckFormCartAvailability = async () => {
    if (cart.length === 0) return;
    if (computeDaysInclusive(startDate, endDate) <= 0) {
      setFormAvailNotice({
        ok: false,
        message: 'Tanggal kembali harus sama atau setelah tanggal mulai.',
      });
      return;
    }
    setCheckingFormAvail(true);
    setFormAvailNotice(null);
    try {
      const res = await apiFetch<{
        days: number;
        allAvailable: boolean;
        items: AvailabilityResultItem[];
      }>('/api/availability/check', {
        method: 'POST',
        body: JSON.stringify({
          startDate,
          endDate,
          items: cart.map((c) => ({ productId: c.product.id, quantity: c.quantity })),
        }),
      });
      if (res.allAvailable) {
        setFormAvailNotice({
          ok: true,
          message: `Semua ${cart.length} perlengkapan tersedia untuk ${res.days} hari (${formatDateID(startDate)} – ${formatDateID(endDate)}).`,
        });
      } else {
        const issues = (res.items || [])
          .filter((i) => !i.isAvailable)
          .map((i) => `${i.productName}: ${i.conflictReason || 'stok kurang'}`)
          .join('; ');
        setFormAvailNotice({
          ok: false,
          message: issues || 'Terdapat jadwal bentrok pada salah satu item.',
        });
      }
    } catch (err: any) {
      setFormAvailNotice({
        ok: false,
        message: err?.message || 'Gagal memeriksa ketersediaan.',
      });
    } finally {
      setCheckingFormAvail(false);
    }
  };

  const addToCart = (prod: CatalogProduct, qty = 1, goToForm = false) => {
    const baseAvail = Math.max(0, prod.inventory?.availableQuantity ?? 0);
    const dateChecked = catalogAvailRangeKey === `${startDate}__${endDate}`;
    const dateAvail = dateChecked ? catalogAvailMap[prod.id]?.availableForDates : undefined;
    const maxAvail = dateAvail !== undefined ? Math.min(baseAvail, Math.max(0, dateAvail)) : baseAvail;
    if (!isProductSelectable(prod) || maxAvail <= 0) {
      setFeedback({
        open: true,
        kicker: 'KATALOG / STOK TIDAK TERSEDIA',
        title: dateAvail !== undefined ? 'Stok penuh pada tanggal ini' : 'Barang sedang tidak tersedia',
        description:
          dateAvail !== undefined
            ? `${prod.name} sudah terpakai untuk jadwal ${formatDateID(startDate)} – ${formatDateID(endDate)}.`
            : `${prod.name} saat ini tidak memiliki stok siap sewa atau sedang dalam perawatan.`,
        tone: 'error',
      });
      return;
    }

    const existing = cart.find((c) => c.product.id === prod.id);
    const nextQty = Math.min(maxAvail, (existing?.quantity ?? 0) + qty);
    if (existing && existing.quantity >= maxAvail && !goToForm) {
      setFeedback({
        open: true,
        kicker: 'KATALOG / BATAS STOK',
        title: 'Jumlah mencapai batas stok tersedia',
        description:
          dateAvail !== undefined
            ? `${prod.name} hanya memiliki ${maxAvail} unit bebas bentrok pada tanggal pilihan Anda.`
            : `${prod.name} saat ini hanya tersedia ${maxAvail} unit.`,
        tone: 'info',
      });
      return;
    }

    setFormAvailNotice(null);
    setCart((prev) => {
      const idx = prev.findIndex((c) => c.product.id === prod.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = { ...next[idx], quantity: nextQty };
        return next;
      }
      return [...prev, { product: prod, quantity: Math.min(maxAvail, Math.max(1, qty)) }];
    });
    if (goToForm) {
      setView('BOOKING_FORM');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      setFeedback({
        open: true,
        kicker: 'KATALOG / DAFTAR SEWA',
        title: 'Ditambahkan ke daftar penyewaan',
        description: `${prod.name} (${nextQty} unit) siap diajukan dalam formulir pengajuan penyewaan.`,
        tone: 'info',
      });
    }
  };

  const updateCartQty = (productId: number, qty: number) => {
    setFormAvailNotice(null);
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.product.id !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.product.id === productId ? { ...i, quantity: qty } : i))
    );
  };

  const isProductSelectable = (prod: CatalogProduct) => {
    const avail = prod.inventory?.availableQuantity ?? 0;
    const status = prod.inventory?.availabilityStatus;
    return (
      prod.isActive &&
      avail > 0 &&
      status !== 'TIDAK_TERSEDIA' &&
      status !== 'PERLU_PERAWATAN'
    );
  };

  const curatedBundles = React.useMemo(() => {
    if (products.length === 0) return [];
    const findProd = (sku: string, fallbackCatSlug?: string) =>
      products.find((p) => p.sku === sku && isProductSelectable(p)) ||
      (fallbackCatSlug
        ? products.find((p) => p.categorySlug === fallbackCatSlug && isProductSelectable(p))
        : undefined);

    const specs = [
      {
        id: 'paket-pentas-klasik',
        kicker: 'PAKET PEMENTASAN',
        title: 'Set Tokoh Klasik & Properti',
        subtitle: 'Ideal untuk pentas teater sejarah, monolog, maupun drama panggung.',
        entries: [
          { prod: findProd('KST-001', 'kostum-teater'), qty: 1 },
          { prod: findProd('PRP-001', 'properti'), qty: 1 },
        ],
      },
      {
        id: 'paket-formal-pemotretan',
        kicker: 'PAKET WISUDA & FOTO',
        title: 'Setelan Formal & Mantel Karakter',
        subtitle: 'Cocok untuk wisuda, sesi foto editorial, atau adegan drama modern.',
        entries: [
          { prod: findProd('PKF-001', 'pakaian-kasual-formal'), qty: 1 },
          { prod: findProd('PKF-002'), qty: 1 },
        ],
      },
      {
        id: 'paket-panggung-cahaya',
        kicker: 'PAKET TATA PANGGUNG',
        title: 'Geber Hitam & Tata Cahaya PAR LED',
        subtitle: 'Paket backdrop 4×6m dan lampu sorot untuk acara kampus atau pertunjukan.',
        entries: [
          { prod: findProd('BGP-001', 'backdrop-geber'), qty: 1 },
          { prod: findProd('LGT-001', 'lighting'), qty: 2 },
        ],
      },
    ];

    return specs
      .map((s) => {
        const validItems = s.entries.filter(
          (e): e is { prod: CatalogProduct; qty: number } =>
            Boolean(e.prod) && (e.prod!.inventory?.availableQuantity ?? 0) >= e.qty
        );
        if (validItems.length < 2) return null;
        const dailyTotal = validItems.reduce(
          (sum, it) => sum + it.prod.dailyRate * it.qty,
          0
        );
        return {
          id: s.id,
          kicker: s.kicker,
          title: s.title,
          subtitle: s.subtitle,
          items: validItems,
          dailyTotal,
        };
      })
      .filter((b): b is NonNullable<typeof b> => Boolean(b));
  }, [products]);

  const addBundleToCart = (
    bundleTitle: string,
    bundleItems: Array<{ prod: CatalogProduct; qty: number }>
  ) => {
    setFormAvailNotice(null);
    setCart((prev) => {
      const next = [...prev];
      for (const { prod, qty } of bundleItems) {
        const maxAvail = Math.max(0, prod.inventory?.availableQuantity ?? 0);
        if (maxAvail <= 0) continue;
        const idx = next.findIndex((c) => c.product.id === prod.id);
        if (idx >= 0) {
          next[idx] = {
            ...next[idx],
            quantity: Math.min(maxAvail, next[idx].quantity + qty),
          };
        } else {
          next.push({ product: prod, quantity: Math.min(maxAvail, qty) });
        }
      }
      return next;
    });
    setFeedback({
      open: true,
      kicker: 'PAKET ACARA / KERANJANG',
      title: `${bundleTitle} ditambahkan`,
      description:
        'Seluruh perlengkapan dalam paket telah dimasukkan ke Keranjang Sewa. Anda dapat menyesuaikan jumlah atau tanggal sebelum mengajukan.',
      tone: 'success',
    });
  };

  const dropdownProducts = React.useMemo(() => {
    const q = itemPickerQuery.trim().toLowerCase();
    return products
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          p.categoryName.toLowerCase().includes(q)
      )
      .sort((a, b) => Number(isProductSelectable(b)) - Number(isProductSelectable(a)));
  }, [products, itemPickerQuery]);

  const submitBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!appUser) {
      setFormErrors({
        submit:
          'Silakan masuk terlebih dahulu sebelum mengirim pengajuan penyewaan.',
      });
      setAuthDialogOpen(true);
      return;
    }

    const errs: Record<string, string> = {};
    if (!fullName.trim()) errs.fullName = 'Nama lengkap wajib diisi.';
    if (!phone.trim()) {
      errs.phone = 'Nomor HP / WhatsApp aktif wajib diisi sebelum memesan.';
    } else if (!isValidIndonesianPhone(phone)) {
      errs.phone =
        'Format nomor HP tidak valid. Gunakan nomor Indonesia aktif, mis. 0812xxxxxxxx atau +62812xxxxxxxx.';
    }
    if (cart.length === 0) {
      errs.items = 'Pilih minimal 1 perlengkapan tersedia melalui dropdown di panel kanan.';
    } else if (cart.some((c) => !isProductSelectable(c.product))) {
      errs.items = 'Terdapat barang yang tidak tersedia pada daftar sewa. Hapus item tersebut terlebih dahulu.';
    }
    if (startDate < todayStr) {
      errs.dates = 'Tanggal mulai sewa tidak boleh di masa lalu.';
    } else if (computeDaysInclusive(startDate, endDate) <= 0) {
      errs.dates = 'Tanggal kembali harus sama atau setelah tanggal mulai.';
    }
    if (!agreedSop)
      errs.sop = 'Mohon centang persetujuan SOP & Regulasi penyewaan terlebih dahulu.';

    setFormErrors(errs);
    if (Object.keys(errs).length > 0) return;

    const normalizedPhone = normalizeIndonesianPhone(phone);
    setSubmittingBooking(true);
    try {
      const data = await apiFetch<{ booking: any }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify({
          fullName: fullName.trim(),
          phone: normalizedPhone,
          email: email.trim() || undefined,
          organizationName: organizationName.trim() || undefined,
          purpose: purpose.trim() || undefined,
          preferredPaymentPlan,
          customerNotes: customerNotes.trim() || undefined,
          couponCode: appliedCoupon?.code || undefined,
          startDate,
          endDate,
          items: cart.map((c) => ({
            productId: c.product.id,
            quantity: c.quantity,
          })),
        }),
      });

      setPhone(normalizedPhone);
      setConfirmedBooking(data.booking);
      setCart([]);
      setAgreedSop(false);
      setCouponInput('');
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError(null);
      await refreshUser();
      setView('BOOKING_SUCCESS');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err: any) {
      setFormErrors({ submit: err.message || 'Gagal mengirim pengajuan penyewaan.' });
    } finally {
      setSubmittingBooking(false);
    }
  };

  const handleTrackBooking = React.useCallback(
    async (codeParam?: string) => {
      if (!appUser) {
        setTrackedResult(null);
        setTrackError(
          'Silakan masuk ke akun Anda terlebih dahulu untuk melacak status & membayar penyewaan.'
        );
        setAuthDialogOpen(true);
        return;
      }
      const code = (codeParam ?? trackInput).trim().toUpperCase();
      if (!code) {
        setTrackError('Masukkan kode penyewaan seperti BR-240901.');
        return;
      }
      setTrackingLoading(true);
      setTrackError(null);
      try {
        const data = await apiFetch<{ booking: any }>(
          `/api/bookings/track/${encodeURIComponent(code)}`
        );
        setTrackedResult(data.booking);
        setPayProofImageUrl('');
        setPayProofFileName('');
        if (routeInfo.view === 'TRACKER' && routeInfo.trackCode !== code) {
          navigate(`/lacak/${encodeURIComponent(code)}`);
        }
        if (data.booking?.rental) {
          const remaining = Math.max(
            0,
            data.booking.rental.totalAmount - data.booking.rental.paidAmount
          );
          const dpRatio =
            (data.booking.policy?.minDpPercent ?? policy?.minDpPercent ?? 50) / 100;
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
        setTrackError(err.message || 'Data penyewaan tidak ditemukan.');
      } finally {
        setTrackingLoading(false);
      }
    },
    [appUser, navigate, policy?.minDpPercent, routeInfo.trackCode, routeInfo.view, trackInput]
  );

  React.useEffect(() => {
    if (
      routeInfo.view === 'TRACKER' &&
      routeInfo.trackCode &&
      appUser &&
      trackedResult?.bookingCode !== routeInfo.trackCode &&
      !trackingLoading
    ) {
      setTrackInput(routeInfo.trackCode);
      handleTrackBooking(routeInfo.trackCode);
    }
  }, [
    appUser,
    handleTrackBooking,
    routeInfo.trackCode,
    routeInfo.view,
    trackedResult?.bookingCode,
    trackingLoading,
  ]);

  const handlePaymentProofFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setReadingProofFile(true);
    try {
      const dataUrl = await readAndCompressImageFile(file, 1200);
      setPayProofImageUrl(dataUrl);
      setPayProofFileName(file.name);
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'BUKTI PEMBAYARAN / VALIDASI',
        title: 'File gambar tidak valid',
        description:
          err?.message || 'Pilih file screenshot atau foto (PNG, JPG, WEBP maks. 5 MB).',
        tone: 'error',
      });
    } finally {
      setReadingProofFile(false);
      e.target.value = '';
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
        description: 'Masukkan nominal pembayaran lebih dari Rp 0.',
        tone: 'error',
      });
      return;
    }
    if (payPlan !== 'COD' && !payProofImageUrl) {
      setFeedback({
        open: true,
        kicker: 'BUKTI PEMBAYARAN WAJIB',
        title: 'Unggah foto atau screenshot bukti pembayaran',
        description:
          'Konfirmasi pembayaran Transfer Bank atau QRIS wajib melampirkan foto/screenshot bukti bayar (kecuali COD).',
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
          referenceNote: payPlan === 'COD' ? payNote.trim() || undefined : undefined,
          proofImageUrl: payPlan === 'COD' ? undefined : payProofImageUrl,
        }),
      });
      setPayNote('');
      setPayProofImageUrl('');
      setPayProofFileName('');
      await Promise.all([handleTrackBooking(trackedResult.bookingCode), loadMyAccount()]);
      setFeedback({
        open: true,
        kicker: 'PEMBAYARAN / DIKIRIM',
        title:
          payPlan === 'COD'
            ? 'Jadwal COD dicatat'
            : 'Bukti pembayaran berhasil dikirim',
        description:
          payPlan === 'COD'
            ? 'Siapkan uang pas & identitas asli saat pengambilan di studio.'
            : 'Bukti foto telah diterima dan menunggu verifikasi Tim BUMB RENTAL.',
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
        kicker: 'PENYEWAAN / DIBATALKAN',
        title: `Penyewaan ${bookingCode} dibatalkan`,
        description: 'Pengajuan penyewaan yang menunggu konfirmasi telah dibatalkan.',
        tone: 'info',
      });
    } catch (err: any) {
      setFeedback({
        open: true,
        kicker: 'PENYEWAAN / GAGAL',
        title: 'Tidak dapat membatalkan penyewaan',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedPhone = profileForm.phone.trim();
    if (cleanedPhone && !isValidIndonesianPhone(cleanedPhone)) {
      setFeedback({
        open: true,
        kicker: 'PROFIL / VALIDASI',
        title: 'Format nomor HP tidak valid',
        description: 'Gunakan nomor HP Indonesia aktif (mis. 0812xxxxxxxx atau +62812xxxxxxxx).',
        tone: 'error',
      });
      return;
    }
    try {
      const normalizedPhone = cleanedPhone ? normalizeIndonesianPhone(cleanedPhone) : '';
      await apiFetch('/api/me', {
        method: 'PATCH',
        body: JSON.stringify({
          ...profileForm,
          phone: normalizedPhone,
        }),
      });
      setProfileForm((prev) => ({ ...prev, phone: normalizedPhone }));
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

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordForm.currentPassword || passwordForm.newPassword.length < 8) {
      setFeedback({
        open: true,
        kicker: 'KEAMANAN / VALIDASI',
        title: 'Kata sandi baru minimal 8 karakter',
        description: 'Isi kata sandi saat ini dan kata sandi baru minimal 8 karakter.',
        tone: 'error',
      });
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setFeedback({
        open: true,
        kicker: 'KEAMANAN / VALIDASI',
        title: 'Konfirmasi kata sandi tidak cocok',
        description: 'Pastikan ulang kata sandi baru dan konfirmasinya sama.',
        tone: 'error',
      });
      return;
    }
    setUpdatingPassword(true);
    try {
      await updateUserPassword(passwordForm.currentPassword, passwordForm.newPassword);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      setFeedback({
        open: true,
        kicker: 'KEAMANAN / TERSIMPAN',
        title: 'Kata sandi berhasil diperbarui',
        description: 'Gunakan kata sandi baru Anda pada sesi masuk berikutnya.',
        tone: 'success',
      });
    } catch (err) {
      setFeedback({
        open: true,
        kicker: 'KEAMANAN / GAGAL',
        title: 'Gagal mengubah kata sandi',
        description: formatFirebaseErrorMessage(err),
        tone: 'error',
      });
    } finally {
      setUpdatingPassword(false);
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
          'Tim BUMB RENTAL akan meninjau laporan Anda dan menindaklanjuti segera.',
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
  const draftDeposit = cart.reduce(
    (sum, c) => sum + (c.product.depositAmount || 0) * c.quantity,
    0
  );
  const draftNetTotal = Math.max(0, draftTotal - couponDiscount);

  React.useEffect(() => {
    if (!appliedCoupon) return;
    if (cart.length === 0 || draftTotal <= 0) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError(null);
      return;
    }
    const minSub = Math.max(0, Number(appliedCoupon.minSubtotal || 0));
    if (draftTotal < minSub) {
      setCouponError(
        `Kupon ${appliedCoupon.code} dilepas karena subtotal di bawah minimal ${formatIDR(minSub)}.`
      );
      setAppliedCoupon(null);
      setCouponDiscount(0);
      return;
    }
    let nextDisc = 0;
    if (appliedCoupon.discountType === 'PERCENT') {
      const raw = Math.round((draftTotal * appliedCoupon.discountValue) / 100);
      nextDisc =
        appliedCoupon.maxDiscountAmount && appliedCoupon.maxDiscountAmount > 0
          ? Math.min(draftTotal, raw, appliedCoupon.maxDiscountAmount)
          : Math.min(draftTotal, raw);
    } else {
      nextDisc = Math.min(draftTotal, Math.round(appliedCoupon.discountValue));
    }
    setCouponDiscount(nextDisc);
  }, [appliedCoupon, cart.length, draftTotal]);

  const handleApplyCoupon = async (codeOverride?: unknown) => {
    const rawCode = typeof codeOverride === 'string' ? codeOverride : couponInput;
    const code = rawCode.trim().toUpperCase();
    if (typeof codeOverride === 'string') {
      setCouponInput(code);
    }
    if (!code) {
      setCouponError('Masukkan kode kupon terlebih dahulu.');
      return;
    }
    if (cart.length === 0 || draftTotal <= 0) {
      setCouponError('Pilih minimal 1 perlengkapan sebelum memasang kupon.');
      return;
    }
    setValidatingCoupon(true);
    setCouponError(null);
    try {
      const res = await apiFetch<{
        valid: boolean;
        coupon: DiscountCoupon;
        discountAmount: number;
        finalTotal: number;
      }>('/api/coupons/validate', {
        method: 'POST',
        body: JSON.stringify({ code, subtotal: draftTotal }),
      });
      setAppliedCoupon(res.coupon);
      setCouponDiscount(res.discountAmount);
      setCouponInput(res.coupon.code);
    } catch (err: any) {
      setAppliedCoupon(null);
      setCouponDiscount(0);
      setCouponError(err?.message || 'Kode kupon tidak valid.');
    } finally {
      setValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setCouponError(null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gradient-to-br from-[#FDF2F7] via-[#F4F6FD] to-[#EFFBF4] text-[#1D1F30] dark:bg-none dark:bg-[#11121D] dark:text-[#F4F2FA]">
      {/* TOP BAR CONTRACT: 3 clean zones separated by gap-8 */}
      <header className="sticky top-0 z-40 border-b border-[#E5DDF1] bg-[#FAF7FD]/90 backdrop-blur-md dark:border-[#2D3049] dark:bg-[#11121D]/95">
        <div className="flex h-[68px] w-full items-center justify-between gap-8 px-4 sm:px-6 lg:px-10 xl:px-12">
          {/* Zone 1: Single-line brand wordmark */}
          <button
            type="button"
            onClick={() => setView('HOME')}
            className="font-display text-[22px] font-bold tracking-[0.06em] text-[#1D1F30] whitespace-nowrap shrink-0 cursor-pointer dark:text-[#F4F2FA]"
          >
            BUMB RENTAL
          </button>

          {/* Zone 2: 5 single-line nav links */}
          <nav className="hidden md:flex items-center gap-7 text-[13px] tracking-[0.01em] text-[#4D4C66] dark:text-[#C2C0D6]">
            <button
              type="button"
              onClick={() => setView('HOME')}
              className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'HOME'
                  ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                  : 'border-transparent font-medium hover:text-[#1D1F30] dark:hover:text-[#F4F2FA]'
              }`}
            >
              Beranda
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('katalog-section')}
              className="py-1 border-b border-transparent font-medium hover:text-[#1D1F30] dark:hover:text-[#F4F2FA] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Katalog
            </button>
            <button
              type="button"
              onClick={() => {
                setView('HISTORY');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'HISTORY'
                  ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                  : 'border-transparent font-medium hover:text-[#1D1F30] dark:hover:text-[#F4F2FA]'
              }`}
            >
              Riwayat
            </button>
            <button
              type="button"
              onClick={() => {
                setView('TRACKER');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'TRACKER'
                  ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                  : 'border-transparent font-medium hover:text-[#1D1F30] dark:hover:text-[#F4F2FA]'
              }`}
            >
              Lacak &amp; Bayar
            </button>
            <button
              type="button"
              onClick={() => {
                setView('SOP');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className={`py-1 border-b transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                view === 'SOP'
                  ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                  : 'border-transparent font-medium hover:text-[#1D1F30] dark:hover:text-[#F4F2FA]'
              }`}
            >
              SOP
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
                ? `Daftar Sewa (${cart.reduce((a, b) => a + b.quantity, 0)})`
                : appUser
                ? isAuthorizedAdminUser(appUser)
                  ? 'Akun & Admin'
                  : 'Akun Saya'
                : 'Masuk / Daftar'}
            </Button>
          </div>
        </div>
      </header>

      {/* Secondary Slim Utility Strip */}
      <div className="border-b border-[#E5DDF1]/80 bg-[#F2EEFA]/60 dark:border-[#2D3049]/80 dark:bg-[#161826]">
        <div className="flex w-full items-center justify-between gap-4 px-4 py-1.5 text-[11px] text-[#4D4C66] sm:px-6 lg:px-10 xl:px-12 dark:text-[#C2C0D6]">
          <div className="flex items-center gap-3 overflow-x-auto">
            <button
              type="button"
              onClick={() => setCartDrawerOpen(true)}
              className="inline-flex items-center gap-1.5 font-semibold text-[#4A497A] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:text-[#B9B4F4]"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              Keranjang ({cart.reduce((a, b) => a + b.quantity, 0)})
            </button>
            <span className="md:hidden text-[#A8A1BA]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setView('HISTORY')}
              className="md:hidden font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Riwayat
            </button>
            <span className="md:hidden text-[#A8A1BA]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => setView('TRACKER')}
              className="md:hidden font-medium hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lacak
            </button>
            <span className="hidden sm:inline text-[#A8A1BA]" aria-hidden="true">
              ·
            </span>
            <button
              type="button"
              onClick={() => scrollToSection('cara-sewa-section')}
              className="hidden sm:inline font-medium hover:text-[#1D1F30] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F4F2FA]"
            >
              Cara Sewa
            </button>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            {appUser ? (
              <button
                type="button"
                onClick={() => setView('ACCOUNT')}
                className="hidden sm:inline font-medium text-[#1D1F30] hover:underline truncate max-w-[160px] cursor-pointer dark:text-[#F4F2FA]"
              >
                {appUser.fullName}
              </button>
            ) : null}
            <button
              type="button"
              onClick={onOpenAdminWorkspace}
              className="inline-flex items-center gap-1 font-semibold text-[#1D1F30] hover:text-[#4A497A] whitespace-nowrap shrink-0 cursor-pointer dark:text-[#F4F2FA] dark:hover:text-[#B9B4F4]"
            >
              <ShieldCheck className="h-3.5 w-3.5 text-[#82629C]" />
              {isAuthorizedAdminUser(appUser) ? 'Admin Workspace' : 'Admin'}
            </button>
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Ubah tema terang atau gelap"
              className="inline-flex items-center text-[#4D4C66] hover:text-[#1D1F30] cursor-pointer dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]"
            >
              {darkMode ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
          </div>
        </div>
      </div>

      {/* MAIN PORTAL CONTENT */}
      <main className="flex-1">
        {view === 'HOME' && (
          <div className="w-full px-4 py-7 sm:px-6 lg:px-10 xl:px-12 space-y-12 lg:space-y-14">
            {/* STATEMENT HERO BANNER */}
            <section className="relative overflow-hidden rounded-2xl border border-[#E2DAEF] bg-gradient-to-br from-[#F7F3FB] via-[#EEF3FC] to-[#F6F5FB] shadow-[0_12px_36px_-18px_rgba(34,32,68,0.12)] dark:border-[#343858] dark:from-[#1B1D30] dark:via-[#191B2E] dark:to-[#202238]">
              <img
                src="/assets/aistudio/Untitled_Design_4f0068ce.png"
                alt=""
                aria-hidden="true"
                referrerPolicy="no-referrer"
                className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover opacity-55 mix-blend-soft-light dark:hidden"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#F7F4FB]/95 via-[#F1F3FC]/85 to-transparent dark:from-[#1B1D30]/95 dark:via-[#1A1C2E]/85 dark:to-transparent"
              />

              <div className="relative z-10 grid grid-cols-1 lg:grid-cols-12 items-stretch">
                <div className="lg:col-span-6 flex flex-col justify-center p-7 sm:p-10 lg:p-12 xl:p-14">
                  <p className="text-[11px] font-semibold tracking-[0.18em] text-[#5B4F82] uppercase dark:text-[#B9B4F4]">
                    BUMB Rental &middot; Semarang
                  </p>
                  <h1 className="mt-3 font-display text-[38px] sm:text-[46px] lg:text-[54px] font-semibold leading-[1.03] tracking-[-0.02em] text-[#1D1F30] text-balance dark:text-[#F4F2FA]">
                    Sewa busana &amp; perlengkapan acara dengan praktis.
                  </h1>
                  <p className="mt-4 max-w-md text-sm sm:text-[15px] font-normal leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                    Kostum, busana, properti, lighting &amp; geber siap pakai.
                  </p>

                  {/* Search & CTA */}
                  <div className="mt-7 flex flex-col sm:flex-row gap-3 max-w-lg">
                    <div className="relative flex-1">
                      <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84]" />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari kostum, properti, lighting..."
                        className="h-11 w-full rounded-lg border border-[#DCD6EC] bg-white/90 pl-10 pr-4 text-sm text-[#1D1F30] placeholder:text-[#6C6B84] shadow-2xs backdrop-blur-xs focus:outline-none focus:ring-2 focus:ring-[#4A497A] dark:border-[#3C4063] dark:bg-[#151726] dark:text-[#F4F2FA]"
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
                      Lihat Katalog
                    </Button>
                  </div>

                  {/* Quiet unboxed summary line */}
                  <div className="mt-5 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    <span className="tabular-nums">
                      <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                        {products.length}+
                      </span>{' '}
                      koleksi
                    </span>
                    <span aria-hidden="true">&middot;</span>
                    <span>DP {policy?.minDpPercent ?? 50}%, Lunas, atau COD</span>
                    <span aria-hidden="true">&middot;</span>
                    <button
                      type="button"
                      onClick={() => setView('HISTORY')}
                      className="font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                    >
                      Riwayat &rarr;
                    </button>
                  </div>
                </div>

                <div className="lg:col-span-6 relative min-h-[260px] sm:min-h-[320px] lg:min-h-[420px] overflow-hidden">
                  <img
                    src="/src/assets/images/hero_editorial_studio_1797491489764.jpg"
                    alt="Koleksi Kostum, Busana, dan Properti Studio BUMB Rental"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover object-[58%_center] saturate-[0.94] contrast-[1.02] lg:absolute lg:inset-0"
                  />
                  {/* Seamless tonal veil + feather merge into the text surface */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0 bg-gradient-to-br from-[#EFEAF9]/20 via-transparent to-[#EBF1FA]/20 dark:from-[#1B1D30]/35 dark:via-transparent dark:to-[#181A2A]/25"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-x-0 top-0 h-14 bg-gradient-to-b from-[#F2F2FC] via-[#F2F2FC]/65 to-transparent lg:hidden dark:from-[#1A1C2E] dark:via-[#1A1C2E]/65"
                  />
                  <div
                    aria-hidden="true"
                    className="pointer-events-none hidden lg:block absolute inset-y-0 left-0 w-28 bg-gradient-to-r from-[#F2F2FC] via-[#F2F2FC]/70 to-transparent dark:from-[#1A1C2E] dark:via-[#1A1C2E]/70"
                  />
                  <div className="absolute bottom-4 right-4 rounded-lg border border-white/70 bg-white/85 px-3 py-1.5 backdrop-blur-md shadow-xs dark:border-[#343858] dark:bg-[#151726]/85">
                    <p className="text-[11px] font-medium tracking-[0.02em] text-[#1D1F30] dark:text-[#F4F2FA]">
                      Bersih &middot; Terawat &middot; Siap pakai
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* AIRY 4-COLUMN HIGHLIGHTS STRIP (Hairline dividers, zero heavy boxes) */}
            <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E5DFF2] py-5 lg:divide-x lg:divide-[#E5DFF2] dark:border-[#2D3049] dark:lg:divide-[#2D3049]">
              {[
                { num: '01', title: 'Lengkap & Siap Acara', meta: 'Kostum, Busana & Properti' },
                { num: '02', title: 'Stok Real-Time', meta: 'Cek jadwal anti-bentrok' },
                { num: '03', title: 'Bayar Fleksibel', meta: 'Transfer, QRIS & COD' },
                {
                  num: '04',
                  title: 'Jadwal Teratur',
                  meta: `Ambil H-${policy?.pickupLeadDays ?? 1} · Kembali H+${policy?.returnGraceDays ?? 1}`,
                },
              ].map((item) => (
                <div key={item.num} className="px-2 py-2 lg:px-6 lg:first:pl-1">
                  <div className="flex items-baseline gap-2">
                    <span className="font-mono-tabular text-[11px] font-medium text-[#7A639B] dark:text-[#DFBCEF]">
                      {item.num}
                    </span>
                    <h2 className="text-[13px] sm:text-sm font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                      {item.title}
                    </h2>
                  </div>
                  <p className="mt-1 pl-6 text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    {item.meta}
                  </p>
                </div>
              ))}
            </section>

            {/* CATEGORY FILTERS + CATALOG GRID */}
            <section id="katalog-section" className="space-y-6">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                <div className="flex items-baseline gap-3">
                  <h2 className="font-display text-3xl sm:text-[36px] font-semibold leading-tight tracking-[-0.015em] text-[#1D1F30] dark:text-[#F4F2FA]">
                    Katalog Perlengkapan
                  </h2>
                  <span className="text-xs font-medium text-[#6C6B84] tabular-nums dark:text-[#9190AB]">
                    {filteredProducts.length} item
                  </span>
                </div>

                {/* Clean Single-Row Controls */}
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    aria-label="Urutkan katalog"
                    value={catalogSort}
                    onChange={(e) =>
                      setCatalogSort(
                        e.target.value as 'default' | 'price-asc' | 'price-desc' | 'stock-desc'
                      )
                    }
                    className="h-9 rounded-lg border border-[#E5DFF2] bg-white/90 px-3 text-xs font-medium text-[#1D1F30] focus:outline-none focus:ring-2 focus:ring-[#4A497A] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#F4F2FA]"
                  >
                    <option value="default">Rekomendasi</option>
                    <option value="price-asc">Harga Terendah</option>
                    <option value="price-desc">Harga Tertinggi</option>
                    <option value="stock-desc">Stok Terbanyak</option>
                  </select>
                  <button
                    type="button"
                    onClick={() => setOnlyAvailable((prev) => !prev)}
                    className={`h-9 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      onlyAvailable
                        ? 'border-[#4A497A] bg-[#EFE8FB] text-[#4A497A] font-semibold dark:border-[#8E89E6] dark:bg-[#1F213B] dark:text-[#B9B4F4]'
                        : 'border-[#E5DFF2] bg-white/90 text-[#4D4C66] hover:text-[#1D1F30] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#C2C0D6]'
                    }`}
                  >
                    {onlyAvailable ? '✓ Tersedia' : 'Tersedia'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setOnlyFavorites((prev) => !prev)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                      onlyFavorites
                        ? 'border-[#C98D9F] bg-[#FCEAF1] text-[#843B54] font-semibold dark:border-[#DFBCEF] dark:bg-[#281E3B] dark:text-[#DFBCEF]'
                        : 'border-[#E5DFF2] bg-white/90 text-[#4D4C66] hover:text-[#1D1F30] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#C2C0D6]'
                    }`}
                  >
                    <Heart className={`h-3.5 w-3.5 ${onlyFavorites ? 'fill-current' : ''}`} />
                    Favorit ({favoriteIds.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowDateChecker((prev) => !prev)}
                    className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      showDateChecker || catalogAvailRangeKey === `${startDate}__${endDate}`
                        ? 'border-[#4A497A] bg-[#4A497A] text-white dark:border-[#8E89E6] dark:bg-[#8E89E6] dark:text-[#11121D]'
                        : 'border-[#E5DFF2] bg-white/90 text-[#4A497A] hover:border-[#4A497A]/50 dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#B9B4F4]'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {catalogAvailRangeKey === `${startDate}__${endDate}`
                      ? `${formatDateID(startDate)} – ${formatDateID(endDate)}`
                      : 'Cek Tanggal'}
                  </button>
                </div>
              </div>

              {/* Clean Underline Category Tabs */}
              <div className="flex items-center gap-6 overflow-x-auto border-b border-[#E5DFF2] dark:border-[#2D3049]">
                <button
                  type="button"
                  onClick={() => setActiveCategorySlug('semua')}
                  className={`pb-3 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    activeCategorySlug === 'semua'
                      ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                      : 'border-transparent text-[#6C6B84] font-medium hover:text-[#1D1F30] dark:text-[#9190AB] dark:hover:text-[#F4F2FA]'
                  }`}
                >
                  Semua
                </button>
                {categories.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setActiveCategorySlug(cat.slug)}
                    className={`pb-3 text-[13px] border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      activeCategorySlug === cat.slug
                        ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                        : 'border-transparent text-[#6C6B84] font-medium hover:text-[#1D1F30] dark:text-[#9190AB] dark:hover:text-[#F4F2FA]'
                    }`}
                  >
                    {cat.name}
                  </button>
                ))}
              </div>

              {/* Progressive Disclosure: Date Range Live Stock Checker */}
              {showDateChecker || catalogAvailRangeKey === `${startDate}__${endDate}` ? (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DFF2] bg-white/85 px-4 py-3 text-xs dark:border-[#2D3049] dark:bg-[#181A2A]">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                      Jadwal Acara:
                    </span>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="date"
                        aria-label="Tanggal mulai acara"
                        value={startDate}
                        min={todayStr}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                        className="h-8 rounded-md border border-[#DFD8EE] bg-[#F8F5FC] px-2.5 text-xs font-medium text-[#1D1F30] dark:border-[#323654] dark:bg-[#212438] dark:text-[#F4F2FA]"
                      />
                      <span className="text-[#6C6B84]">–</span>
                      <input
                        type="date"
                        aria-label="Tanggal selesai acara"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => handleEndDateChange(e.target.value)}
                        className="h-8 rounded-md border border-[#DFD8EE] bg-[#F8F5FC] px-2.5 text-xs font-medium text-[#1D1F30] dark:border-[#323654] dark:bg-[#212438] dark:text-[#F4F2FA]"
                      />
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <span
                      className={`tabular-nums ${
                        catalogAvailRangeKey === `${startDate}__${endDate}`
                          ? 'font-medium text-[#1D5C43] dark:text-[#9BE0C2]'
                          : 'text-[#6C6B84] dark:text-[#9190AB]'
                      }`}
                    >
                      {catalogAvailRangeKey === `${startDate}__${endDate}`
                        ? '✓ Stok sesuai tanggal aktif'
                        : `${Math.max(1, computeDaysInclusive(startDate, endDate))} hari`}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="primary"
                      onClick={handleCheckCatalogDates}
                      disabled={checkingCatalogDates}
                    >
                      {checkingCatalogDates ? 'Memeriksa...' : 'Terapkan'}
                    </Button>
                  </div>
                </div>
              ) : null}

              {loadingCatalog ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="rounded-xl border border-[#E4DDF1] bg-[#FDFCFE] p-2.5 pb-4 animate-pulse dark:border-[#2D3049] dark:bg-[#181A2A]"
                    >
                      <div className="aspect-[4/3] rounded-lg bg-[#F1ECF9] dark:bg-[#212438]" />
                      <div className="px-1.5">
                        <div className="mt-4 h-3 w-28 rounded bg-[#F1ECF9] dark:bg-[#212438]" />
                        <div className="mt-2.5 h-5 w-full rounded bg-[#F1ECF9] dark:bg-[#212438]" />
                        <div className="mt-4 h-9 w-full rounded bg-[#F1ECF9] dark:bg-[#212438]" />
                      </div>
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
                <div className="rounded-xl border border-[#E5DFF2] bg-white p-10 text-center dark:border-[#2D3049] dark:bg-[#181A2A]">
                  <p className="text-base font-semibold">
                    Tidak ada perlengkapan yang sesuai pencarian
                  </p>
                  <p className="mt-1 text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
                    Coba ubah kata kunci atau pilih kategori Semua.
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    className="mt-4"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveCategorySlug('semua');
                      setOnlyAvailable(false);
                      setOnlyFavorites(false);
                    }}
                  >
                    Atur ulang filter
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                  {filteredProducts.map((product) => {
                    const dateChecked = catalogAvailRangeKey === `${startDate}__${endDate}`;
                    const dateAvailInfo = dateChecked ? catalogAvailMap[product.id] : undefined;
                    const avail = dateAvailInfo
                      ? dateAvailInfo.availableForDates
                      : product.inventory?.availableQuantity ?? 0;
                    const selectable = isProductSelectable(product) && avail > 0;
                    const cartItem = cart.find((c) => c.product.id === product.id);
                    const inCartQty = cartItem?.quantity ?? 0;

                    return (
                      <article
                        key={product.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E4DDF1] bg-[#FDFCFE] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B6ABD8] hover:shadow-[0_10px_28px_-14px_rgba(34,32,68,0.16)] dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#7B75D4]/65"
                      >
                        <div>
                          <div className="p-2.5 pb-0">
                            <div className="relative overflow-hidden rounded-lg">
                              <button
                                type="button"
                                onClick={() => openProductDetail(product)}
                                className="block w-full text-left cursor-pointer"
                              >
                                <ArchiveImage
                                  src={product.imageUrl}
                                  alt={product.name}
                                  kicker={`BUMB · ${product.categoryName.toUpperCase()}`}
                                  className="rounded-lg"
                                />
                              </button>
                              <button
                                type="button"
                                aria-label={
                                  favoriteIds.includes(product.id)
                                    ? `Hapus ${product.name} dari favorit`
                                    : `Simpan ${product.name} ke favorit`
                                }
                                title={
                                  favoriteIds.includes(product.id)
                                    ? 'Hapus dari favorit'
                                    : 'Simpan ke favorit'
                                }
                                onClick={() => toggleFavorite(product.id)}
                                className={`absolute right-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full border backdrop-blur-sm transition-colors cursor-pointer ${
                                  favoriteIds.includes(product.id)
                                    ? 'border-[#DFBCEF] bg-[#FAF0F6]/95 text-[#82629C] dark:border-[#4B3969] dark:bg-[#281E3B]/90 dark:text-[#DFBCEF]'
                                    : 'border-[#E5DFF2]/90 bg-white/85 text-[#4D4C66] hover:text-[#1D1F30] dark:border-[#2D3049] dark:bg-[#181A2A]/85 dark:text-[#C2C0D6]'
                                }`}
                              >
                                <Heart
                                  className={`h-3.5 w-3.5 ${
                                    favoriteIds.includes(product.id) ? 'fill-current' : ''
                                  }`}
                                />
                              </button>
                            </div>
                          </div>

                          <div className="px-4 pt-3.5 pb-2">
                            {/* Quiet typographic metadata */}
                            <div className="flex items-center justify-between gap-2 text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                              <span className="truncate font-medium tracking-[0.04em] uppercase">
                                {product.categoryName}
                              </span>
                              <span
                                className={`tabular-nums whitespace-nowrap ${
                                  dateAvailInfo && avail === 0
                                    ? 'text-[#8B2B2B] font-semibold dark:text-[#F0AAAA]'
                                    : avail > 0
                                    ? 'font-medium'
                                    : 'text-[#8B2B2B]/80 dark:text-[#F0AAAA]/80'
                                }`}
                              >
                                {dateAvailInfo
                                  ? avail > 0
                                    ? `${avail} bebas`
                                    : 'Penuh'
                                  : avail > 0
                                  ? `${avail} stok`
                                  : 'Habis'}
                              </span>
                            </div>

                            <h3 className="mt-1.5 min-h-[2.6rem] line-clamp-2 text-[15px] font-semibold leading-snug tracking-[-0.01em] text-[#1D1F30] dark:text-[#F4F2FA]">
                              <button
                                type="button"
                                onClick={() => openProductDetail(product)}
                                className="text-left hover:text-[#4A497A] dark:hover:text-[#B9B4F4] cursor-pointer"
                              >
                                {product.name}
                              </button>
                            </h3>

                            <p className="mt-2 font-mono-tabular text-[16px] font-bold tracking-[-0.01em] text-[#1D1F30] dark:text-[#F4F2FA]">
                              {formatIDR(product.dailyRate)}
                              <span className="font-sans text-[12px] font-normal text-[#6C6B84] dark:text-[#9190AB]">
                                {' '}
                                / hari
                              </span>
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 px-4 pt-2 pb-4">
                          <button
                            type="button"
                            onClick={() => openProductDetail(product)}
                            className="text-xs font-medium text-[#4D4C66] hover:text-[#4A497A] hover:underline whitespace-nowrap cursor-pointer dark:text-[#C2C0D6] dark:hover:text-[#B9B4F4]"
                          >
                            Lihat Detail &rarr;
                          </button>
                          {inCartQty > 0 ? (
                            <div className="inline-flex h-8 items-center rounded-lg border border-[#4A497A] bg-[#EFE8FB]/65 dark:border-[#8E89E6] dark:bg-[#1F213B]">
                              <button
                                type="button"
                                aria-label={`Kurangi jumlah ${product.name}`}
                                onClick={() => updateCartQty(product.id, inCartQty - 1)}
                                className="flex h-full w-7 items-center justify-center text-[#4A497A] hover:bg-[#4A497A]/10 cursor-pointer dark:text-[#B9B4F4]"
                              >
                                <Minus className="h-3.5 w-3.5" />
                              </button>
                              <span className="w-6 text-center font-mono-tabular text-xs font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                                {inCartQty}
                              </span>
                              <button
                                type="button"
                                aria-label={`Tambah jumlah ${product.name}`}
                                disabled={inCartQty >= avail}
                                onClick={() => addToCart(product, 1, false)}
                                className="flex h-full w-7 items-center justify-center text-[#4A497A] hover:bg-[#4A497A]/10 disabled:opacity-40 cursor-pointer dark:text-[#B9B4F4]"
                              >
                                <Plus className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          ) : (
                            <Button
                              variant="primary"
                              size="sm"
                              disabled={!selectable}
                              onClick={() => addToCart(product, 1, false)}
                              title={selectable ? 'Tambah ke daftar sewa' : 'Stok tidak tersedia'}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              {selectable ? 'Sewa' : 'Habis'}
                            </Button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>

            {/* CURATED EVENT BUNDLES (Progressive Disclosure) */}
            {curatedBundles.length > 0 && (
              <section className="space-y-6 border-t border-[#E5DFF2] pt-10 dark:border-[#2D3049]">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
                      Rekomendasi Cepat
                    </p>
                    <h2 className="mt-1 font-display text-3xl sm:text-[34px] font-semibold leading-tight text-[#1D1F30] dark:text-[#F4F2FA]">
                      Paket Siap Acara
                    </h2>
                  </div>
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Tambah kombinasi populer dalam satu klik.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                  {curatedBundles.map((bundle) => {
                    const daysCount = Math.max(1, draftDays);
                    const estForDates = bundle.dailyTotal * daysCount;
                    const isExpanded = expandedBundleId === bundle.id;
                    return (
                      <div
                        key={bundle.id}
                        className="flex flex-col justify-between rounded-xl border border-[#E5DFF2] bg-white p-6 space-y-5 transition-colors hover:border-[#C5BAE0] dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#4A4E75]"
                      >
                        <div className="space-y-3">
                          <p className="text-[11px] font-semibold tracking-[0.1em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
                            {bundle.kicker}
                          </p>
                          <div>
                            <h3 className="font-display text-2xl font-semibold leading-snug text-[#1D1F30] dark:text-[#F4F2FA]">
                              {bundle.title}
                            </h3>
                            <p className="mt-1.5 text-xs text-[#6C6B84] tabular-nums dark:text-[#9190AB]">
                              {bundle.items.length} item · Estimasi {daysCount} hari:{' '}
                              <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                {formatIDR(estForDates)}
                              </span>
                            </p>
                          </div>

                          <p className="font-mono-tabular text-lg font-bold text-[#4A497A] dark:text-[#B9B4F4]">
                            {formatIDR(bundle.dailyTotal)}
                            <span className="font-sans text-xs font-normal text-[#6C6B84] dark:text-[#9190AB]">
                              {' '}
                              / hari
                            </span>
                          </p>

                          <button
                            type="button"
                            aria-expanded={isExpanded}
                            onClick={() => setExpandedBundleId(isExpanded ? null : bundle.id)}
                            className="inline-flex items-center gap-1 text-xs font-semibold text-[#4D4C66] hover:text-[#4A497A] cursor-pointer dark:text-[#C2C0D6] dark:hover:text-[#B9B4F4]"
                          >
                            <span>{isExpanded ? 'Sembunyikan isi paket' : 'Lihat isi paket'}</span>
                            <ChevronDown
                              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                isExpanded ? 'rotate-180' : ''
                              }`}
                            />
                          </button>

                          {isExpanded ? (
                            <div className="space-y-2 border-t border-[#EEEAF7] pt-3 dark:border-[#262940]">
                              <p className="text-xs leading-relaxed text-[#6C6B84] dark:text-[#9190AB]">
                                {bundle.subtitle}
                              </p>
                              <ul className="space-y-1.5 text-xs">
                                {bundle.items.map(({ prod, qty }) => (
                                  <li
                                    key={prod.id}
                                    className="flex items-center justify-between gap-2 text-[#1D1F30] dark:text-[#F4F2FA]"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => openProductDetail(prod)}
                                      className="truncate text-left hover:text-[#4A497A] hover:underline cursor-pointer dark:hover:text-[#B9B4F4]"
                                    >
                                      {qty}× {prod.name}
                                    </button>
                                    <span className="font-mono-tabular shrink-0 text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                                      {formatIDR(prod.dailyRate * qty)}
                                    </span>
                                  </li>
                                ))}
                              </ul>
                            </div>
                          ) : null}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          className="w-full"
                          onClick={() => addBundleToCart(bundle.title, bundle.items)}
                        >
                          <Plus className="h-3.5 w-3.5" />
                          Tambah Paket
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            {/* TUTORIAL SEWA + STUDIO CONTACT (Spacious Editorial Layout) */}
            <section
              id="cara-sewa-section"
              className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 border-t border-[#E5DFF2] pt-10 dark:border-[#2D3049]"
            >
              <div className="lg:col-span-7 space-y-5">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                      Alur Sewa
                    </p>
                    <h2 className="mt-1 font-display text-3xl sm:text-[34px] font-semibold leading-tight text-[#1D1F30] dark:text-[#F4F2FA]">
                      Cara Menyewa
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setView('SOP');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="text-xs font-semibold text-[#4A497A] hover:underline whitespace-nowrap cursor-pointer dark:text-[#B9B4F4]"
                  >
                    SOP Lengkap &rarr;
                  </button>
                </div>

                {(() => {
                  const tutorialSteps = [
                    {
                      num: '01',
                      shortTitle: 'Pilih',
                      title: 'Pilih perlengkapan & tanggal',
                      summary: 'Cek stok di katalog sesuai jadwal acara Anda.',
                      ctaLabel: 'Pilih di Katalog',
                      onCta: () => scrollToSection('katalog-section'),
                    },
                    {
                      num: '02',
                      shortTitle: 'Pesan',
                      title: 'Isi data & kirim pengajuan',
                      summary: 'Lengkapi nama & WhatsApp aktif. Kode BR diterbitkan otomatis.',
                      ctaLabel: 'Isi Formulir',
                      onCta: () => setView('BOOKING_FORM'),
                    },
                    {
                      num: '03',
                      shortTitle: 'Bayar',
                      title: 'Konfirmasi pembayaran',
                      summary: `Transfer/QRIS (DP min. ${policy?.minDpPercent ?? 50}% atau Lunas) + bukti, atau COD.`,
                      ctaLabel: 'Lacak & Bayar',
                      onCta: () => setView('TRACKER'),
                    },
                    {
                      num: '04',
                      shortTitle: 'Ambil',
                      title: `Ambil pada H-${policy?.pickupLeadDays ?? 1}`,
                      summary: 'Datang ke studio dengan kartu identitas asli (KTP/SIM/KTM).',
                      ctaLabel: 'Lihat Lokasi',
                      onCta: () => scrollToSection('kontak-section'),
                    },
                    {
                      num: '05',
                      shortTitle: 'Kembali',
                      title: `Kembali maks. H+${policy?.returnGraceDays ?? 1}`,
                      summary: `Tepat waktu untuk hindari denda ${formatIDR(policy?.lateFeePerDay ?? 25000)}/hari.`,
                      ctaLabel: 'Riwayat Sewa',
                      onCta: () => setView('HISTORY'),
                    },
                  ];
                  const currentStep = tutorialSteps[activeTutorialStep] ?? tutorialSteps[0];

                  return (
                    <div className="space-y-6">
                      <div
                        role="tablist"
                        aria-label="Langkah tutorial sewa"
                        className="flex items-center gap-5 sm:gap-7 overflow-x-auto border-b border-[#E5DFF2] dark:border-[#2D3049]"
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
                              className={`pb-3 border-b-2 text-[13px] transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-baseline gap-1.5 ${
                                isActive
                                  ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                                  : 'border-transparent text-[#6C6B84] font-medium hover:text-[#1D1F30] dark:text-[#9190AB] dark:hover:text-[#F4F2FA]'
                              }`}
                            >
                              <span className="font-mono-tabular text-[11px]">{step.num}</span>
                              <span>{step.shortTitle}</span>
                            </button>
                          );
                        })}
                      </div>

                      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5 rounded-xl bg-white/75 border border-[#E5DFF2] p-6 dark:border-[#2D3049] dark:bg-[#181A2A]">
                        <div className="space-y-1.5 max-w-md">
                          <h3 className="font-display text-2xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                            {currentStep.title}
                          </h3>
                          <p className="text-sm text-[#4D4C66] leading-relaxed dark:text-[#C2C0D6]">
                            {currentStep.summary}
                          </p>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <Button size="sm" variant="primary" onClick={currentStep.onCta}>
                            {currentStep.ctaLabel}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            aria-label="Langkah berikutnya"
                            onClick={() =>
                              setActiveTutorialStep((s) => (s + 1) % tutorialSteps.length)
                            }
                          >
                            <ArrowRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              <div
                id="kontak-section"
                className="lg:col-span-5 flex flex-col justify-between space-y-6 lg:border-l lg:border-[#E5DFF2] lg:pl-10 dark:lg:border-[#2D3049]"
              >
                <div className="space-y-4">
                  <div>
                    <p className="text-[11px] font-semibold tracking-[0.16em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                      Lokasi &amp; Bantuan
                    </p>
                    <h3 className="mt-1 font-display text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                      BUMB RENTAL Studio
                    </h3>
                  </div>

                  <div className="space-y-3 text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
                    <p className="flex items-start gap-2.5">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#4A497A] dark:text-[#B9B4F4]" />
                      <span>
                        Gedung PKM FEB UNDIP, Semarang{' '}
                        <a
                          href="https://maps.google.com/?q=Gedung+PKM+FEB+UNDIP+Tembalang+Semarang"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="ml-1 inline-flex items-center gap-0.5 font-medium text-[#4A497A] hover:underline dark:text-[#B9B4F4]"
                        >
                          Maps
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Clock className="h-4 w-4 shrink-0 text-[#4A497A] dark:text-[#B9B4F4]" />
                      <span>Sen–Sab &middot; 09.00–17.00 WIB</span>
                    </p>
                    <p className="flex items-center gap-2.5">
                      <Phone className="h-4 w-4 shrink-0 text-[#4A497A] dark:text-[#B9B4F4]" />
                      <a
                        href="https://wa.me/6285848454265"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="font-semibold text-[#4A497A] hover:underline tabular-nums dark:text-[#B9B4F4]"
                      >
                        +62 858-4845-4265
                      </a>
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-1">
                  <Button variant="primary" size="sm" onClick={() => setView('BOOKING_FORM')}>
                    Ajukan Sewa
                  </Button>
                  <button
                    type="button"
                    onClick={() => setView('TRACKER')}
                    className="text-xs font-medium text-[#4D4C66] hover:text-[#4A497A] hover:underline cursor-pointer dark:text-[#C2C0D6] dark:hover:text-[#B9B4F4]"
                  >
                    Lacak &amp; Bayar
                  </button>
                  <button
                    type="button"
                    onClick={() => setView('HISTORY')}
                    className="text-xs font-medium text-[#4D4C66] hover:text-[#4A497A] hover:underline cursor-pointer dark:text-[#C2C0D6] dark:hover:text-[#B9B4F4]"
                  >
                    Riwayat Sewa
                  </button>
                </div>
              </div>
            </section>

            {/* FREQUENTLY ASKED QUESTIONS (Clean Hairline Accordion) */}
            <section
              id="faq-section"
              className="space-y-5 border-t border-[#E5DFF2] pt-10 dark:border-[#2D3049]"
            >
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold tracking-[0.16em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                    Info Cepat
                  </p>
                  <h2 className="mt-1 font-display text-3xl sm:text-[34px] font-semibold leading-tight text-[#1D1F30] dark:text-[#F4F2FA]">
                    Pertanyaan Umum
                  </h2>
                </div>

                <div className="flex flex-wrap items-center gap-5 border-b border-[#E5DFF2] sm:border-b-0 dark:border-[#2D3049]">
                  {[
                    { id: 'semua', label: 'Semua' },
                    { id: 'sewa', label: 'Sewa' },
                    { id: 'pembayaran', label: 'Bayar' },
                    { id: 'aturan', label: 'Aturan' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() =>
                        setFaqCategory(tab.id as 'semua' | 'sewa' | 'pembayaran' | 'aturan')
                      }
                      className={`pb-1.5 border-b-2 text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        faqCategory === tab.id
                          ? 'border-[#4A497A] text-[#1D1F30] font-semibold dark:border-[#8E89E6] dark:text-[#F4F2FA]'
                          : 'border-transparent text-[#6C6B84] font-medium hover:text-[#1D1F30] dark:text-[#9190AB] dark:hover:text-[#F4F2FA]'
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
                    question: 'Apakah terbuka untuk masyarakat umum?',
                    answer:
                      'Ya, melayani umum, mahasiswa, sekolah, instansi, hingga pertunjukan di Semarang & sekitarnya.',
                  },
                  {
                    id: 'faq-2',
                    category: 'sewa' as const,
                    question: 'Kapan jadwal ambil dan kembali?',
                    answer: `Ambil H-${policy?.pickupLeadDays ?? 1} sebelum acara, kembali maks. H+${policy?.returnGraceDays ?? 1} di Gedung PKM FEB UNDIP.`,
                  },
                  {
                    id: 'faq-3',
                    category: 'pembayaran' as const,
                    question: 'Bagaimana cara pembayaran?',
                    answer: `Pilih Transfer/QRIS (DP min. ${policy?.minDpPercent ?? 50}% atau Lunas) + unggah bukti, atau bayar COD di lokasi.`,
                  },
                  {
                    id: 'faq-4',
                    category: 'aturan' as const,
                    question: 'Apa syarat & aturan denda?',
                    answer: `Wajib identitas asli (KTP/SIM/KTM). Denda keterlambatan ${formatIDR(policy?.lateFeePerDay ?? 25000)}/hari. Jangan dicuci paksa.`,
                  },
                ];

                const visibleFaqs =
                  faqCategory === 'semua'
                    ? faqItems
                    : faqItems.filter((item) => item.category === faqCategory);

                return (
                  <div className="divide-y divide-[#E5DFF2] border-y border-[#E5DFF2] dark:divide-[#2D3049] dark:border-[#2D3049]">
                    {visibleFaqs.map((item) => {
                      const isOpen = openFaqId === item.id;
                      return (
                        <div key={item.id}>
                          <button
                            type="button"
                            aria-expanded={isOpen}
                            onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                            className="flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[#4A497A] cursor-pointer dark:hover:text-[#B9B4F4]"
                          >
                            <span
                              className={`text-[15px] text-[#1D1F30] dark:text-[#F4F2FA] ${
                                isOpen ? 'font-semibold' : 'font-medium'
                              }`}
                            >
                              {item.question}
                            </span>
                            <ChevronDown
                              className={`h-4 w-4 shrink-0 text-[#6C6B84] transition-transform duration-150 dark:text-[#9190AB] ${
                                isOpen ? 'rotate-180 text-[#4A497A] dark:text-[#B9B4F4]' : ''
                              }`}
                            />
                          </button>
                          {isOpen ? (
                            <p className="pb-4 max-w-2xl text-sm leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                              {item.answer}
                            </p>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </section>
          </div>
        )}

        {/* PAGE 7 — PRODUCT DETAIL & DATE AVAILABILITY CHECKER */}
        {view === 'DETAIL' && !loadingCatalog && !selectedProduct && (
          <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-4">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
              KATALOG BUMB RENTAL
            </p>
            <h1 className="font-display text-2xl font-semibold">
              Perlengkapan tidak ditemukan
            </h1>
            <p className="text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
              Produk yang Anda cari mungkin sudah diarsipkan atau tautan tidak lengkap.
            </p>
            <Button onClick={() => setView('HOME')}>Kembali ke Katalog</Button>
          </div>
        )}
        {view === 'DETAIL' && selectedProduct && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-xs text-[#6C6B84] dark:text-[#9190AB]">
                <button
                  type="button"
                  onClick={() => setView('HOME')}
                  className="hover:text-[#1D1F30] dark:hover:text-[#F4F2FA] cursor-pointer"
                >
                  Katalog
                </button>
                <span>/</span>
                <span>{selectedProduct.categoryName}</span>
                <span>/</span>
                <span className="text-[#1D1F30] font-medium dark:text-[#F4F2FA]">
                  Detail
                </span>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                <ArrowLeft className="h-4 w-4" />
                Kembali ke katalog
              </Button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              {/* Left Visual Frame (Consistent 4:3 Studio Lookbook Proportion) */}
              <div className="lg:col-span-6 lg:sticky lg:top-24 space-y-4">
                <div className="overflow-hidden rounded-2xl border border-[#E4DDF1] bg-[#FDFCFE] shadow-[0_10px_30px_-16px_rgba(34,32,68,0.12)] dark:border-[#2D3049] dark:bg-[#181A2A]">
                  <div className="p-3 sm:p-4 bg-[#FAF8FD] dark:bg-[#151726]">
                    <ArchiveImage
                      src={selectedProduct.imageUrl}
                      alt={selectedProduct.name}
                      kicker={`BUMB / ${selectedProduct.sku}`}
                      aspectClass="aspect-[4/3]"
                      className="rounded-xl"
                    />
                  </div>
                  <div className="border-t border-[#EEEAF7] px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#4D4C66] dark:border-[#262940] dark:text-[#C2C0D6]">
                    <span className="font-mono-tabular">
                      SKU: {selectedProduct.sku} · Aset {selectedProduct.inventory?.assetCode ?? '-'}
                    </span>
                    <span>Lokasi: {selectedProduct.inventory?.location ?? 'Gudang Utama'}</span>
                  </div>
                </div>

                <div className="rounded-xl border border-[#E4DDF1] bg-gradient-to-br from-[#F7F4FB] to-[#EEF3FC] px-4 py-3 text-xs text-[#4D4C66] flex items-center justify-between gap-3 dark:border-[#2D3049] dark:from-[#1B1D30] dark:to-[#181A2A] dark:text-[#C2C0D6]">
                  <span>Disiapkan &amp; diperiksa kebersihan serta kelengkapannya sebelum serah terima H-1.</span>
                  <span className="font-mono-tabular shrink-0 font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                    H-{policy?.pickupLeadDays ?? 1} / H+{policy?.returnGraceDays ?? 1}
                  </span>
                </div>
              </div>

              {/* Right Details + Cek Ketersediaan */}
              <div className="lg:col-span-6 flex flex-col justify-between space-y-6">
                <div className="space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                      {selectedProduct.categoryName}
                    </p>
                    <button
                      type="button"
                      onClick={() => toggleFavorite(selectedProduct.id)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                        favoriteIds.includes(selectedProduct.id)
                          ? 'border-[#DFBCEF] bg-[#FAF0F6] text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]'
                          : 'border-[#E5DFF2] bg-white text-[#4D4C66] hover:text-[#1D1F30] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#C2C0D6]'
                      }`}
                    >
                      <Heart
                        className={`h-3.5 w-3.5 ${
                          favoriteIds.includes(selectedProduct.id) ? 'fill-current' : ''
                        }`}
                      />
                      {favoriteIds.includes(selectedProduct.id) ? 'Tersimpan' : 'Simpan Favorit'}
                    </button>
                  </div>
                  <h1 className="font-display text-3xl sm:text-4xl font-semibold leading-[1.08] tracking-[-0.015em] text-[#1D1F30] dark:text-[#F4F2FA]">
                    {selectedProduct.name}
                  </h1>
                  <div className="flex flex-wrap items-baseline gap-3">
                    <p className="font-mono-tabular text-2xl font-bold tracking-[-0.01em] text-[#1D1F30] dark:text-[#F4F2FA]">
                      {formatIDR(selectedProduct.dailyRate)}
                      <span className="font-sans text-sm font-normal text-[#6C6B84] dark:text-[#9190AB]">
                        {' '}
                        / hari
                      </span>
                    </p>
                    <span className="text-xs font-medium text-[#6C6B84] tabular-nums dark:text-[#9190AB]">
                      · {getConditionLabel(selectedProduct.inventory?.physicalCondition || 'BAIK')} ·{' '}
                      {selectedProduct.inventory?.availableQuantity ?? 0}/
                      {selectedProduct.inventory?.totalQuantity ?? 0} tersedia
                    </span>
                  </div>
                  <p className="text-sm leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                    {selectedProduct.description}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-x-6 gap-y-4 border-y border-[#E5DFF2] py-4 dark:border-[#2D3049]">
                    {selectedProduct.sizeSpec ? (
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6C6B84] dark:text-[#9190AB]">
                          Ukuran
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#1D1F30] dark:text-[#F4F2FA]">
                          {selectedProduct.sizeSpec}
                        </p>
                      </div>
                    ) : null}
                    {selectedProduct.materialNote ? (
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6C6B84] dark:text-[#9190AB]">
                          Material
                        </p>
                        <p className="mt-1 text-sm font-medium text-[#1D1F30] dark:text-[#F4F2FA]">
                          {selectedProduct.materialNote}
                        </p>
                      </div>
                    ) : null}
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6C6B84] dark:text-[#9190AB]">
                        Deposit
                      </p>
                      <p className="mt-1 font-mono-tabular text-sm font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                        {selectedProduct.depositAmount > 0
                          ? formatIDR(selectedProduct.depositAmount)
                          : 'Tanpa deposit'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* CEK KETERSEDIAAN CARD */}
                <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                      Cek Ketersediaan
                    </p>
                    <span className="text-xs text-[#6C6B84] tabular-nums dark:text-[#9190AB]">
                      {computeDaysInclusive(startDate, endDate)} hari sewa
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4D4C66] dark:text-[#C2C0D6]">
                        Tanggal mulai
                      </label>
                      <Input
                        type="date"
                        value={startDate}
                        min={todayStr}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4D4C66] dark:text-[#C2C0D6]">
                        Tanggal kembali
                      </label>
                      <Input
                        type="date"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => handleEndDateChange(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4D4C66] dark:text-[#C2C0D6]">
                        Jumlah unit
                      </label>
                      <Input
                        type="number"
                        min={1}
                        max={Math.max(1, selectedProduct.inventory?.availableQuantity ?? 1)}
                        value={detailQty}
                        onChange={(e) => {
                          const maxStock = Math.max(
                            1,
                            selectedProduct.inventory?.availableQuantity ?? 1
                          );
                          setDetailQty(Math.min(maxStock, Math.max(1, Number(e.target.value))));
                          setAvailResult(null);
                          setAvailError(null);
                        }}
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
                          ? 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]'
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
                      disabled={!isProductSelectable(selectedProduct)}
                      onClick={() => addToCart(selectedProduct, detailQty, true)}
                    >
                      {isProductSelectable(selectedProduct)
                        ? 'Ajukan penyewaan'
                        : 'Stok Tidak Tersedia'}
                    </Button>
                  </div>

                  {/* 14-Day Stock Calendar */}
                  <div className="border-t border-[#E5DFF2] pt-4 space-y-2.5 dark:border-[#2D3049]">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <p className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                        Jadwal Ketersediaan 14 Hari Ke Depan
                      </p>
                      <span className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Klik tanggal untuk memilih mulai sewa
                      </span>
                    </div>

                    {loadingSchedule ? (
                      <div className="grid grid-cols-7 gap-1.5">
                        {Array.from({ length: 14 }).map((_, i) => (
                          <div
                            key={i}
                            className="h-12 rounded-lg bg-[#F1ECF9] animate-pulse dark:bg-[#212438]"
                          />
                        ))}
                      </div>
                    ) : productSchedule.length > 0 ? (
                      <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                        {productSchedule.map((day) => {
                          const isSelected = day.date >= startDate && day.date <= endDate;
                          const isFull = day.availableQty <= 0;
                          const dt = new Date(`${day.date}T00:00:00`);
                          const shortDay = Number.isNaN(dt.getTime())
                            ? day.date.slice(8, 10)
                            : new Intl.DateTimeFormat('id-ID', {
                                day: '2-digit',
                                month: 'short',
                              }).format(dt);
                          return (
                            <button
                              key={day.date}
                              type="button"
                              onClick={() => handleStartDateChange(day.date)}
                              title={`${formatDateID(day.date)}: ${day.availableQty} dari ${day.usableStock} unit bebas`}
                              className={`rounded-lg border px-2 py-1.5 text-center transition-colors cursor-pointer ${
                                isSelected
                                  ? 'border-[#4A497A] bg-[#EFE8FB] ring-1 ring-[#4A497A] dark:border-[#8E89E6] dark:bg-[#1F213B]'
                                  : isFull
                                  ? 'border-[#E4BEBE] bg-[#F7E5E5]/70 dark:border-[#693232] dark:bg-[#3A1C1C]/60'
                                  : 'border-[#E5DFF2] bg-[#F8F5FC]/70 hover:border-[#4A497A]/50 dark:border-[#2D3049] dark:bg-[#212438]'
                              }`}
                            >
                              <p className="text-[10px] font-medium text-[#4D4C66] dark:text-[#C2C0D6] truncate">
                                {shortDay}
                              </p>
                              <p
                                className={`font-mono-tabular text-xs font-bold ${
                                  isFull
                                    ? 'text-[#8B2B2B] dark:text-[#F0AAAA]'
                                    : 'text-[#1D5C43] dark:text-[#9BE0C2]'
                                }`}
                              >
                                {day.availableQty}/{day.usableStock}
                              </p>
                            </button>
                          );
                        })}
                      </div>
                    ) : null}
                  </div>
                </div>
              </div>
            </div>

            {/* Complementary Recommendations */}
            {(() => {
              const complements = products
                .filter(
                  (p) =>
                    p.id !== selectedProduct.id &&
                    isProductSelectable(p) &&
                    p.categoryId !== selectedProduct.categoryId
                )
                .slice(0, 4);
              const fallbackComplements =
                complements.length > 0
                  ? complements
                  : products
                      .filter((p) => p.id !== selectedProduct.id && isProductSelectable(p))
                      .slice(0, 4);
              if (fallbackComplements.length === 0) return null;
              return (
                <section className="border-t border-[#E5DFF2] pt-6 space-y-4 dark:border-[#2D3049]">
                  <div className="flex flex-wrap items-end justify-between gap-2">
                    <div>
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
                        PADU PADAN PERLENGKAPAN
                      </p>
                      <h2 className="font-display text-2xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                        Sering Disewa Bersama Item Ini
                      </h2>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {fallbackComplements.map((item) => (
                      <div
                        key={item.id}
                        className="group flex flex-col justify-between overflow-hidden rounded-xl border border-[#E4DDF1] bg-[#FDFCFE] transition-all duration-200 hover:-translate-y-0.5 hover:border-[#B6ABD8] hover:shadow-[0_10px_28px_-14px_rgba(34,32,68,0.16)] dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#7B75D4]/65"
                      >
                        <div className="p-2.5 pb-0">
                          <button
                            type="button"
                            onClick={() => openProductDetail(item)}
                            className="block w-full text-left cursor-pointer"
                          >
                            <ArchiveImage
                              src={item.imageUrl}
                              alt={item.name}
                              kicker={`BUMB · ${item.categoryName.toUpperCase()}`}
                              className="rounded-lg"
                            />
                          </button>
                        </div>
                        <div className="p-4 pt-3.5 space-y-2">
                          <p className="text-[11px] font-medium tracking-[0.04em] text-[#6C6B84] uppercase dark:text-[#9190AB]">
                            {item.categoryName} · {item.inventory?.availableQuantity ?? 0} tersedia
                          </p>
                          <h3 className="min-h-[2.4rem] line-clamp-2 text-sm font-semibold leading-snug text-[#1D1F30] dark:text-[#F4F2FA]">
                            {item.name}
                          </h3>
                          <div className="flex items-center justify-between gap-2 border-t border-[#EEEAF7] pt-3 dark:border-[#262940]">
                            <span className="font-mono-tabular text-xs font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                              {formatIDR(item.dailyRate)}/hari
                            </span>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => addToCart(item, 1, false)}
                            >
                              <Plus className="h-3.5 w-3.5" />
                              Tambah
                            </Button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              );
            })()}
          </div>
        )}

        {/* PAGE 6 — AJUKAN PERMINTAAN SEWA */}
        {view === 'BOOKING_FORM' && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                  Formulir Penyewaan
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
            <div className="flex items-start gap-3 rounded-xl border border-[#DFBCEF] bg-[#FAF0F6] px-4 py-3.5 text-sm text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <div>
                <span className="font-semibold">Menunggu konfirmasi</span> — Pengajuan akan
                diperiksa stoknya oleh Tim BUMB RENTAL sebelum pembayaran dibuka.
              </div>
            </div>

            {!appUser ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CCF0] bg-[#EFE8FB]/55 px-4 py-3 text-xs text-[#4A497A] dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                <span>
                  Masuk terlebih dahulu agar data penyewa &amp; kode pelacakan tersimpan ke akun Anda.
                </span>
                <Button size="sm" type="button" onClick={() => setAuthDialogOpen(true)}>
                  Masuk Akun
                </Button>
              </div>
            ) : null}

            <form onSubmit={submitBooking} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              {/* Left: DATA PELANGGAN */}
              <div className="lg:col-span-7 rounded-xl border border-[#E5DFF2] bg-white p-6 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                  Data Pelanggan
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      Nama lengkap *
                    </label>
                    <Input
                      required
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Contoh: Nadia Kusuma"
                      error={formErrors.fullName}
                    />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold">
                      Nomor HP / WhatsApp Aktif *
                    </label>
                    <Input
                      required
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        const val = e.target.value;
                        setPhone(val);
                        if (val.trim() && isValidIndonesianPhone(val)) {
                          setFormErrors((prev) => ({ ...prev, phone: '' }));
                        }
                      }}
                      placeholder="0812xxxxxxxx / +62812xxxxxxxx"
                      error={formErrors.phone}
                    />
                    <p className="mt-1 text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                      Wajib diisi untuk konfirmasi jadwal dan pelacakan pesanan oleh admin.
                    </p>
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
                      Asal Penyewa (Opsional)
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
                    Keperluan Penyewaan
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
                        desc: 'Bayar uang muka melalui transfer bank atau QRIS, kemudian lunasi saat pengambilan barang.',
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
                              ? 'border-[#4A497A] bg-[#EFE8FB]/65 dark:border-[#8E89E6] dark:bg-[#1F213B]'
                              : 'border-[#E5DFF2] bg-[#F8F5FC]/45 hover:bg-[#F1ECF9] dark:border-[#2D3049] dark:bg-[#212438]'
                          }`}
                        >
                          <p className="text-xs font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                            {opt.title}
                          </p>
                          <p className="mt-0.5 text-[11px] leading-snug text-[#4D4C66] dark:text-[#C2C0D6]">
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
                <div className="rounded-xl border border-[#D5CCF0] bg-[#EFE8FB]/45 p-4 space-y-2.5 text-xs dark:border-[#3C4063] dark:bg-[#1F213B]/60">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold uppercase tracking-[0.08em] text-[#4A497A] dark:text-[#B9B4F4]">
                      Ketentuan SOP Penyewaan
                    </span>
                    <button
                      type="button"
                      onClick={() => setView('SOP')}
                      className="font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                    >
                      Lihat SOP lengkap →
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#181A2A]">
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Ambil (H-{policy?.pickupLeadDays ?? 1})
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(
                          shiftDateStr(startDate, -(policy?.pickupLeadDays ?? 1))
                        )}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#181A2A]">
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Hari Pemakaian
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(startDate)} – {formatDateID(endDate)}
                      </p>
                    </div>
                    <div className="rounded-lg bg-white/80 p-2.5 dark:bg-[#181A2A]">
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Batas Kembali (H+{policy?.returnGraceDays ?? 1})
                      </p>
                      <p className="font-semibold tabular-nums">
                        {formatDateID(
                          shiftDateStr(endDate, policy?.returnGraceDays ?? 1)
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="text-[#4D4C66] dark:text-[#C2C0D6]">
                    {policy?.identityRuleText ||
                      'Wajib menunjukkan kartu identitas asli (KTP/SIM/KTM) saat pengambilan fisik.'}{' '}
                    Denda keterlambatan:{' '}
                    <span className="font-mono-tabular font-semibold">
                      {formatIDR(policy?.lateFeePerDay ?? 25000)}/hari
                    </span>
                    .
                  </p>
                </div>

                <label className="flex items-start gap-2.5 rounded-lg border border-[#E5DFF2] bg-[#F1ECF9]/60 p-3 text-xs cursor-pointer dark:border-[#2D3049] dark:bg-[#212438]">
                  <input
                    type="checkbox"
                    checked={agreedSop}
                    onChange={(e) => {
                      setAgreedSop(e.target.checked);
                      if (e.target.checked) {
                        setFormErrors((prev) => ({ ...prev, sop: '' }));
                      }
                    }}
                    className="mt-0.5 h-4 w-4 accent-[#4A497A]"
                  />
                  <span className="leading-relaxed text-[#1D1F30] dark:text-[#F4F2FA]">
                    Saya telah membaca dan menyetujui{' '}
                    <button
                      type="button"
                      onClick={() => setView('SOP')}
                      className="font-semibold text-[#4A497A] underline cursor-pointer dark:text-[#B9B4F4]"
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
              <div className="lg:col-span-5 rounded-xl border border-[#E5DFF2] bg-white p-6 space-y-5 flex flex-col justify-between dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div className="space-y-4">
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                    Ringkasan Penyewaan
                  </p>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4D4C66] dark:text-[#C2C0D6]">
                        Tanggal mulai
                      </label>
                      <Input
                        type="date"
                        value={startDate}
                        min={todayStr}
                        onChange={(e) => handleStartDateChange(e.target.value)}
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#4D4C66] dark:text-[#C2C0D6]">
                        Tanggal kembali
                      </label>
                      <Input
                        type="date"
                        value={endDate}
                        min={startDate}
                        onChange={(e) => handleEndDateChange(e.target.value)}
                      />
                    </div>
                  </div>
                  {formErrors.dates ? (
                    <p className="text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                      {formErrors.dates}
                    </p>
                  ) : null}

                  <div className="space-y-2">
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      disabled={cart.length === 0 || checkingFormAvail}
                      onClick={handleCheckFormCartAvailability}
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      {checkingFormAvail ? 'Memeriksa jadwal...' : 'Cek Bentrok Jadwal'}
                    </Button>
                    {formAvailNotice ? (
                      <div
                        className={`rounded-lg border px-3 py-2 text-xs ${
                          formAvailNotice.ok
                            ? 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]'
                            : 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                        }`}
                      >
                        {formAvailNotice.message}
                      </div>
                    ) : null}
                  </div>

                  <div className="space-y-3 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#4D4C66] dark:text-[#C2C0D6]">
                      <span>Daftar Barang yang Disewa</span>
                      <button
                        type="button"
                        onClick={() => setItemPickerOpen((o) => !o)}
                        className="text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                      >
                        {itemPickerOpen ? 'Tutup pilihan' : '+ Pilih dari inventaris'}
                      </button>
                    </div>

                    {/* Searchable Inventory Dropdown Selector */}
                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setItemPickerOpen((o) => !o)}
                        aria-expanded={itemPickerOpen}
                        className="flex h-10 w-full items-center justify-between rounded-lg border border-[#DCD6EC] bg-[#F8F5FC]/70 px-3 text-xs font-medium text-[#1D1F30] transition-colors hover:border-[#4A497A] cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#F4F2FA]"
                      >
                        <span className="truncate">
                          Pilih barang dari daftar inventaris ({products.filter(isProductSelectable).length} tersedia)
                        </span>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 transition-transform ${
                            itemPickerOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </button>

                      {itemPickerOpen ? (
                        <div className="mt-1.5 overflow-hidden rounded-lg border border-[#DCD6EC] bg-white shadow-md dark:border-[#323654] dark:bg-[#181A2A]">
                          <div className="border-b border-[#E5DFF2] p-2 dark:border-[#2D3049]">
                            <div className="relative">
                              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6B84]" />
                              <input
                                type="text"
                                value={itemPickerQuery}
                                onChange={(e) => setItemPickerQuery(e.target.value)}
                                placeholder="Cari nama barang, kategori, atau SKU..."
                                className="h-8 w-full rounded border border-[#E5DFF2] bg-[#F8F5FC] pl-8 pr-2.5 text-xs focus:outline-none focus:ring-1 focus:ring-[#4A497A] dark:border-[#2D3049] dark:bg-[#212438]"
                              />
                            </div>
                          </div>
                          <div className="max-h-60 overflow-y-auto divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                            {dropdownProducts.length === 0 ? (
                              <p className="p-3 text-center text-xs text-[#6C6B84]">
                                Tidak ada barang yang cocok.
                              </p>
                            ) : (
                              dropdownProducts.map((p) => {
                                const selectable = isProductSelectable(p);
                                const avail = p.inventory?.availableQuantity ?? 0;
                                const inCartQty =
                                  cart.find((c) => c.product.id === p.id)?.quantity ?? 0;
                                const unavailLabel = !p.isActive
                                  ? 'Nonaktif'
                                  : p.inventory?.availabilityStatus === 'PERLU_PERAWATAN'
                                  ? 'Perawatan'
                                  : 'Stok Habis';
                                return (
                                  <button
                                    key={p.id}
                                    type="button"
                                    disabled={!selectable}
                                    onClick={() => {
                                      if (!selectable) return;
                                      addToCart(p, 1, false);
                                      setFormErrors((prev) => ({ ...prev, items: '' }));
                                      setItemPickerOpen(false);
                                    }}
                                    className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-left text-xs transition-colors ${
                                      selectable
                                        ? 'hover:bg-[#EFE8FB]/50 cursor-pointer dark:hover:bg-[#212438]'
                                        : 'opacity-50 bg-[#F8F5FC]/60 cursor-not-allowed dark:bg-[#151726]'
                                    }`}
                                  >
                                    <div className="min-w-0">
                                      <p className="truncate font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                        {p.name}
                                        {inCartQty > 0 ? (
                                          <span className="ml-1.5 text-[10px] font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                                            ✓ Di daftar ({inCartQty})
                                          </span>
                                        ) : null}
                                      </p>
                                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                                        {p.categoryName} · {p.sku} ·{' '}
                                        <span className="font-mono-tabular">
                                          {formatIDR(p.dailyRate)}/hari
                                        </span>
                                      </p>
                                    </div>
                                    <span
                                      className={`shrink-0 rounded px-2 py-0.5 text-[10px] font-semibold tabular-nums ${
                                        selectable
                                          ? 'bg-[#E6F6EE] text-[#1D5C43] dark:bg-[#173228] dark:text-[#9BE0C2]'
                                          : 'bg-[#F7E5E5] text-[#8B2B2B] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                                      }`}
                                    >
                                      {selectable ? `Tersedia ${avail}` : unavailLabel}
                                    </span>
                                  </button>
                                );
                              })
                            )}
                          </div>
                        </div>
                      ) : null}
                    </div>

                    {cart.length === 0 ? (
                      <div className="rounded-lg border border-dashed border-[#DCD6EC] p-4 text-center text-xs text-[#6C6B84] dark:border-[#323654] dark:text-[#9190AB]">
                        Belum ada item dipilih. Pilih barang tersedia dari dropdown di atas.
                      </div>
                    ) : (
                      <ul className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                        {cart.map((item) => (
                          <li
                            key={item.product.id}
                            className="flex items-center justify-between gap-3 py-2.5 text-sm"
                          >
                            <div className="min-w-0 flex-1">
                              <p className="truncate font-medium">{item.product.name}</p>
                              <p className="font-mono-tabular text-xs text-[#6C6B84] dark:text-[#9190AB]">
                                {formatIDR(item.product.dailyRate)}/hari · Stok{' '}
                                {item.product.inventory?.availableQuantity ?? 0}
                                {item.product.depositAmount > 0
                                  ? ` · Deposit ${formatIDR(item.product.depositAmount)}`
                                  : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() =>
                                  updateCartQty(item.product.id, item.quantity - 1)
                                }
                                className="h-7 w-7 rounded border border-[#DCD6EC] text-xs font-bold hover:bg-[#F1ECF9] cursor-pointer dark:border-[#323654] dark:hover:bg-[#212438]"
                              >
                                -
                              </button>
                              <span className="w-6 text-center font-mono-tabular text-xs font-semibold">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                disabled={
                                  item.quantity >=
                                  (item.product.inventory?.availableQuantity ?? item.quantity)
                                }
                                onClick={() =>
                                  updateCartQty(item.product.id, item.quantity + 1)
                                }
                                className="h-7 w-7 rounded border border-[#DCD6EC] text-xs font-bold hover:bg-[#F1ECF9] disabled:opacity-40 cursor-pointer dark:border-[#323654] dark:hover:bg-[#212438]"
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

                  {/* Coupon / Partner Discount Code */}
                  <div className="border-t border-[#E5DFF2] pt-3.5 space-y-2 dark:border-[#2D3049]">
                    <label
                      htmlFor="booking-coupon-input"
                      className="flex items-center gap-1.5 text-xs font-semibold text-[#4D4C66] dark:text-[#C2C0D6]"
                    >
                      <TicketPercent className="h-3.5 w-3.5 text-[#4A497A] dark:text-[#B9B4F4]" />
                      Kode Kupon / Diskon Sesama Teater
                    </label>
                    <div className="flex items-center gap-2">
                      <Input
                        id="booking-coupon-input"
                        value={couponInput}
                        disabled={Boolean(appliedCoupon)}
                        onChange={(e) => {
                          setCouponInput(
                            e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                          );
                          if (couponError) setCouponError(null);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (!appliedCoupon) void handleApplyCoupon();
                          }
                        }}
                        placeholder="Masukkan kode kupon (cth: TEATERKAWAN)"
                        className="h-9 text-xs font-mono-tabular uppercase"
                      />
                      {appliedCoupon ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={handleRemoveCoupon}
                          className="shrink-0"
                        >
                          <X className="h-3.5 w-3.5" />
                          Hapus
                        </Button>
                      ) : (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={validatingCoupon || !couponInput.trim()}
                          onClick={handleApplyCoupon}
                          className="shrink-0"
                        >
                          {validatingCoupon ? 'Cek...' : 'Pakai'}
                        </Button>
                      )}
                    </div>

                    {appliedCoupon ? (
                      <div className="rounded-lg border border-[#BBE2CE] bg-[#E6F6EE]/80 px-3 py-2 text-xs text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228]/80 dark:text-[#9BE0C2]">
                        <p className="font-semibold">
                          Kupon {appliedCoupon.code} diterapkan — Hemat {formatIDR(couponDiscount)}
                        </p>
                        <p className="mt-0.5 text-[11px] opacity-90">
                          {appliedCoupon.title}
                        </p>
                      </div>
                    ) : (
                      <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                        Kupon komunitas teater:{' '}
                        <button
                          type="button"
                          onClick={() => void handleApplyCoupon('TEATERKAWAN')}
                          className="font-mono-tabular font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                        >
                          TEATERKAWAN
                        </button>
                        {' · '}
                        <button
                          type="button"
                          onClick={() => void handleApplyCoupon('PENTASKAMPUS')}
                          className="font-mono-tabular font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                        >
                          PENTASKAMPUS
                        </button>
                      </p>
                    )}

                    {couponError ? (
                      <p className="text-xs font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                        {couponError}
                      </p>
                    ) : null}
                  </div>

                  <div className="border-t border-[#E5DFF2] pt-3 space-y-1.5 text-sm dark:border-[#2D3049]">
                    <div className="flex justify-between text-[#4D4C66] dark:text-[#C2C0D6]">
                      <span>Durasi sewa</span>
                      <span className="font-mono-tabular font-medium">
                        {Math.max(1, draftDays)} hari
                      </span>
                    </div>
                    {couponDiscount > 0 ? (
                      <>
                        <div className="flex justify-between text-xs text-[#6C6B84] dark:text-[#9190AB]">
                          <span>Subtotal sewa awal</span>
                          <span className="font-mono-tabular">{formatIDR(draftTotal)}</span>
                        </div>
                        <div className="flex justify-between text-xs font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                          <span>Diskon kupon ({appliedCoupon?.code})</span>
                          <span className="font-mono-tabular">
                            -{formatIDR(couponDiscount)}
                          </span>
                        </div>
                      </>
                    ) : null}
                    {draftDeposit > 0 ? (
                      <div className="flex justify-between text-xs text-[#66457F] dark:text-[#DFBCEF]">
                        <span>Estimasi Deposit Jaminan (dikembalikan saat kembali utuh)</span>
                        <span className="font-mono-tabular font-semibold">
                          {formatIDR(draftDeposit)}
                        </span>
                      </div>
                    ) : null}
                    <div className="flex justify-between text-base font-bold pt-1">
                      <span>Estimasi Total Biaya</span>
                      <span className="font-mono-tabular text-[#4A497A] dark:text-[#B9B4F4]">
                        {formatIDR(draftNetTotal)}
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
                      ? 'Mengirim pengajuan...'
                      : 'Kirim pengajuan penyewaan'}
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
        {view === 'BOOKING_SUCCESS' && !confirmedBooking && (
          <div className="mx-auto max-w-xl px-4 py-12 text-center space-y-4">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              BUMB RENTAL / PENYEWAAN
            </p>
            <h1 className="font-display text-2xl font-semibold">
              Lihat status penyewaan Anda
            </h1>
            <p className="text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
              Kode penyewaan yang sudah dikirim tersimpan di Riwayat Sewa dan dapat dipantau melalui Lacak &amp; Bayar.
            </p>
            <div className="flex flex-wrap justify-center gap-3">
              <Button onClick={() => setView('HISTORY')}>Buka Riwayat Sewa</Button>
              <Button variant="secondary" onClick={() => setView('TRACKER')}>
                Lacak &amp; Bayar
              </Button>
            </div>
          </div>
        )}
        {view === 'BOOKING_SUCCESS' && confirmedBooking && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
              <div className="lg:col-span-7 rounded-xl border border-[#E5DFF2] bg-white p-7 sm:p-9 space-y-6 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div>
                  <p className="text-xs font-semibold tracking-[0.14em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                    BUMB RENTAL / PENYEWAAN
                  </p>
                  <h1 className="mt-2 font-display text-3xl font-semibold">
                    Permintaan berhasil dikirim.
                  </h1>
                  <p className="mt-2 text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
                    Terima kasih, {confirmedBooking.customerName}. Simpan kode penyewaan di bawah
                    ini untuk memantau persetujuan Tim BUMB RENTAL.
                  </p>
                </div>

                <div className="rounded-xl border border-[#E5DFF2] bg-[#F6F2FC] p-5 flex flex-wrap items-center justify-between gap-4 dark:border-[#2D3049] dark:bg-[#212438]">
                  <div>
                    <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Kode Penyewaan</p>
                    <div className="mt-0.5 flex items-center gap-2.5">
                      <p className="font-mono-tabular text-2xl font-bold tracking-wider">
                        {confirmedBooking.bookingCode}
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(confirmedBooking.bookingCode, 'booking-code')
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#DCD6EC] bg-white px-2.5 py-1 text-xs font-semibold text-[#4A497A] hover:bg-[#EFE8FB]/50 cursor-pointer dark:border-[#323654] dark:bg-[#181A2A] dark:text-[#B9B4F4]"
                      >
                        {copiedToken === 'booking-code' ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[#1D5C43] dark:text-[#9BE0C2]" />
                            Tersalin
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Salin Kode
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-md border border-[#DFBCEF] bg-[#FAF0F6] px-3 py-1 text-xs font-semibold text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]">
                    <AlertCircle className="h-3.5 w-3.5" />
                    Menunggu konfirmasi
                  </span>
                </div>

                <div className="flex flex-wrap gap-2.5 border-t border-[#E5DFF2] pt-5 dark:border-[#2D3049]">
                  <Button
                    variant="primary"
                    onClick={() => {
                      setTrackInput(confirmedBooking.bookingCode);
                      setView('TRACKER', confirmedBooking.bookingCode);
                      handleTrackBooking(confirmedBooking.bookingCode);
                    }}
                  >
                    Lacak &amp; Bayar
                  </Button>
                  {(() => {
                    const waSummaryLines = [
                      `Halo Tim BUMB RENTAL, saya baru saja mengajukan penyewaan dengan kode *${confirmedBooking.bookingCode}*.`,
                      `Nama: ${confirmedBooking.customerName}`,
                      `Jadwal: ${formatDateID(confirmedBooking.startDate)} – ${formatDateID(confirmedBooking.endDate)} (${confirmedBooking.days} hari)`,
                      ...(confirmedBooking.items?.length
                        ? [
                            'Perlengkapan:',
                            ...confirmedBooking.items.map(
                              (it) => `- ${it.productName} (${it.quantity}×)`
                            ),
                          ]
                        : []),
                      confirmedBooking.discountAmount && confirmedBooking.discountAmount > 0
                        ? `Diskon kupon ${confirmedBooking.couponCode || ''}: -${formatIDR(confirmedBooking.discountAmount)}`
                        : null,
                      `Estimasi total: ${formatIDR(confirmedBooking.estimatedTotal ?? 0)}`,
                    ]
                      .filter((line): line is string => Boolean(line))
                      .join('\n');
                    const waUrl = toWhatsAppUrl('085848454265', waSummaryLines);
                    if (!waUrl) return null;
                    return (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#BBE2CE] bg-[#E6F6EE] px-4 text-sm font-semibold text-[#1D5C43] transition-colors hover:bg-[#D5EFE2] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]"
                      >
                        <MessageCircle className="h-4 w-4" />
                        Kirim ke WhatsApp Studio
                      </a>
                    );
                  })()}
                  {confirmedBooking.items && confirmedBooking.items.length > 0 ? (
                    <Button
                      variant="outline"
                      onClick={() =>
                        setReceiptModalData({
                          bookingCode: confirmedBooking.bookingCode,
                          customerName: confirmedBooking.customerName,
                          customerPhone: confirmedBooking.customerPhone || undefined,
                          organizationName: confirmedBooking.organizationName || undefined,
                          startDate: confirmedBooking.startDate,
                          endDate: confirmedBooking.endDate,
                          subtotalAmount:
                            confirmedBooking.subtotalAmount ?? confirmedBooking.estimatedTotal,
                          discountAmount: confirmedBooking.discountAmount ?? 0,
                          couponCode: confirmedBooking.couponCode ?? undefined,
                          estimatedDeposit: confirmedBooking.estimatedDeposit ?? 0,
                          totalAmount: confirmedBooking.estimatedTotal ?? 0,
                          paidAmount: 0,
                          paymentStatus: 'PENDING_BOOKING',
                          items: confirmedBooking.items || [],
                        })
                      }
                    >
                      <Printer className="h-4 w-4" />
                      Ringkasan PDF
                    </Button>
                  ) : null}
                  <Button
                    variant="secondary"
                    onClick={() => {
                      setView('HISTORY');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    Lihat Riwayat Sewa
                  </Button>
                  <Button variant="ghost" onClick={() => setView('HOME')}>
                    Kembali ke Katalog
                  </Button>
                </div>
              </div>

              <div className="lg:col-span-5 rounded-xl border border-[#D5CCF0] bg-gradient-to-br from-[#FAF0F6]/90 via-[#EFE8FB]/80 to-[#EFFBF4]/85 backdrop-blur-sm p-7 sm:p-9 flex flex-col justify-between space-y-5 dark:border-[#3C4063] dark:bg-none dark:bg-[#1F213B]">
                <div className="space-y-4">
                  <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                    Alur Setelah Penyewaan Disetujui
                  </p>
                  <div className="space-y-3 text-sm">
                    {[
                      {
                        n: '01',
                        t: 'Tim BUMB RENTAL memeriksa ketersediaan stok dan menyetujui jadwal sewa Anda.',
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
                        <span className="font-mono-tabular text-xs font-bold text-[#4A497A] mt-0.5 dark:text-[#B9B4F4]">
                          {s.n}
                        </span>
                        <p className="text-[#4D4C66] dark:text-[#C2C0D6]">{s.t}</p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="rounded-lg border border-[#D5CCF0] bg-white/80 p-4 text-xs space-y-1 dark:border-[#3C4063] dark:bg-[#181A2A]">
                  <p className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                    Estimasi Total Sewa
                  </p>
                  <p className="font-mono-tabular text-lg font-bold text-[#4A497A] dark:text-[#B9B4F4]">
                    {formatIDR(confirmedBooking.estimatedTotal ?? 0)}
                  </p>
                  {(confirmedBooking.discountAmount || 0) > 0 ? (
                    <p className="font-mono-tabular text-[11px] font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                      Termasuk diskon kupon {confirmedBooking.couponCode}: -
                      {formatIDR(confirmedBooking.discountAmount || 0)}
                    </p>
                  ) : null}
                  <p className="text-[#6C6B84] dark:text-[#9190AB]">
                    Jadwal: {formatDateID(confirmedBooking.startDate)} – {formatDateID(confirmedBooking.endDate)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* DEDICATED SOP & REGULASI PAGE (Scannable Summary + Expandable Clauses) */}
        {view === 'SOP' && (
          <div className="w-full px-4 py-10 sm:px-6 lg:px-10 xl:px-12 space-y-10">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <p className="text-[11px] font-semibold tracking-[0.16em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                  Regulasi Penyewaan
                </p>
                <h1 className="mt-1 font-display text-3xl sm:text-[42px] font-semibold leading-tight text-[#1D1F30] dark:text-[#F4F2FA]">
                  {policy?.title || 'SOP & Regulasi'}
                </h1>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                <ArrowLeft className="h-4 w-4" />
                Kembali ke katalog
              </Button>
            </div>

            {/* Key Numbers Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 border-y border-[#E5DFF2] py-5 lg:divide-x lg:divide-[#E5DFF2] dark:border-[#2D3049] dark:lg:divide-[#2D3049]">
              <div className="px-2 py-2 lg:px-6 lg:first:pl-1">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6C6B84] dark:text-[#9190AB]">
                  Pengambilan
                </p>
                <p className="mt-1 font-display text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  H-{policy?.pickupLeadDays ?? 1}
                </p>
              </div>
              <div className="px-2 py-2 lg:px-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6C6B84] dark:text-[#9190AB]">
                  Minimal DP
                </p>
                <p className="mt-1 font-display text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  {policy?.minDpPercent ?? 50}%
                </p>
              </div>
              <div className="px-2 py-2 lg:px-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6C6B84] dark:text-[#9190AB]">
                  Batas Kembali
                </p>
                <p className="mt-1 font-display text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  H+{policy?.returnGraceDays ?? 1}
                </p>
              </div>
              <div className="px-2 py-2 lg:px-6">
                <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#8B2B2B] dark:text-[#F0AAAA]">
                  Denda / Hari
                </p>
                <p className="mt-1 font-display text-3xl font-semibold text-[#8B2B2B] dark:text-[#F0AAAA]">
                  {formatIDR(policy?.lateFeePerDay ?? 25000)}
                </p>
              </div>
            </div>

            {/* 4 Concise Policy Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-1.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A497A] dark:text-[#B9B4F4]">
                  <IdCard className="h-3.5 w-3.5" />
                  <span>Identitas</span>
                </div>
                <p className="text-base font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  {policy?.identityCardRequired ?? true
                    ? 'Kartu Identitas Asli Wajib'
                    : 'Verifikasi Identitas Fleksibel'}
                </p>
                <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                  {policy?.identityRuleText ||
                    'Tunjukkan KTP/SIM/Kartu Pelajar/KTM asli saat serah terima.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-1.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#7A639B] dark:text-[#DFBCEF]">
                  <CreditCard className="h-3.5 w-3.5" />
                  <span>Pembayaran</span>
                </div>
                <p className="text-base font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  DP min. {policy?.minDpPercent ?? 50}%, Lunas, atau COD
                </p>
                <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                  {policy?.paymentInstructions ||
                    'Bayar setelah disetujui melalui menu Lacak & Bayar.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-1.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#8B2B2B] dark:text-[#F0AAAA]">
                  <Clock className="h-3.5 w-3.5" />
                  <span>Keterlambatan</span>
                </div>
                <p className="font-mono-tabular text-base font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  {formatIDR(policy?.lateFeePerDay ?? 25000)} / hari
                </p>
                <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                  {policy?.lateFeeRuleText ||
                    'Berlaku setelah melewati batas kembali H+1.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-1.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.1em] text-[#4A497A] dark:text-[#B9B4F4]">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Perawatan &amp; Kerusakan</span>
                </div>
                <p className="text-base font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  Ganti Rugi Kerusakan Permanen
                </p>
                <p className="text-xs leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                  {policy?.damagePolicyText ||
                    'Biaya perbaikan kerusakan permanen atau kehilangan ditanggung penyewa.'}
                </p>
              </div>
            </div>

            {/* Expandable Clause Accordion */}
            <div className="space-y-4">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  Daftar Klausul
                </h2>
                <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                  Klik judul untuk membaca rincian
                </span>
              </div>
              <div className="divide-y divide-[#E5DFF2] border-y border-[#E5DFF2] dark:divide-[#2D3049] dark:border-[#2D3049]">
                {(policy?.rulesJson || []).map((rule) => {
                  const isOpen = openSopRuleId === String(rule.id);
                  return (
                    <div key={rule.id}>
                      <button
                        type="button"
                        aria-expanded={isOpen}
                        onClick={() =>
                          setOpenSopRuleId(isOpen ? null : String(rule.id))
                        }
                        className="flex w-full items-center justify-between gap-4 py-4 text-left transition-colors hover:text-[#4A497A] cursor-pointer dark:hover:text-[#B9B4F4]"
                      >
                        <div className="flex items-baseline gap-4 min-w-0">
                          <span className="font-mono-tabular text-xs font-semibold text-[#7A639B] shrink-0 dark:text-[#DFBCEF]">
                            {rule.code}
                          </span>
                          <span
                            className={`text-[15px] text-[#1D1F30] dark:text-[#F4F2FA] ${
                              isOpen ? 'font-semibold' : 'font-medium'
                            }`}
                          >
                            {rule.title}
                          </span>
                        </div>
                        <ChevronDown
                          className={`h-4 w-4 shrink-0 text-[#6C6B84] transition-transform duration-150 dark:text-[#9190AB] ${
                            isOpen ? 'rotate-180 text-[#4A497A] dark:text-[#B9B4F4]' : ''
                          }`}
                        />
                      </button>
                      {isOpen ? (
                        <p className="pb-4 pl-10 max-w-3xl text-sm leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                          {rule.description}
                        </p>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="flex flex-wrap gap-3 pt-1">
              <Button onClick={() => setView('HOME')}>Lihat Katalog</Button>
              <Button variant="secondary" onClick={() => setView('TRACKER')}>
                Lacak &amp; Bayar
              </Button>
            </div>
          </div>
        )}

        {/* TRACKER & POST-APPROVAL PAYMENT VIEW */}
        {view === 'TRACKER' && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10 space-y-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                  STATUS PESANAN DAN PEMBAYARAN
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold">
                  Cek Status Pesanan Anda
                </h1>
                <p className="mt-1 text-sm text-[#4D4C66] dark:text-[#C2C0D6]">
                  Masukkan kode penyewaan (<span className="font-mono-tabular">BR-XXXXXX</span>) untuk melihat persetujuan dan mengirim bukti pembayaran.
                </p>
              </div>
              {appUser ? (
                <Button variant="secondary" size="sm" onClick={() => setView('HISTORY')}>
                  <History className="h-4 w-4" />
                  Buka Riwayat Sewa
                </Button>
              ) : null}
            </div>

            {!appUser ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CCF0] bg-[#EFE8FB]/55 px-4 py-3 text-xs text-[#4A497A] dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                <span>
                  Masuk terlebih dahulu untuk mengakses detail pesanan &amp; mengunggah bukti bayar.
                </span>
                <Button size="sm" type="button" onClick={() => setAuthDialogOpen(true)}>
                  Masuk Akun
                </Button>
              </div>
            ) : null}

            <div className="space-y-3">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleTrackBooking();
                }}
                className="flex flex-col sm:flex-row gap-3"
              >
                <Input
                  value={trackInput}
                  onChange={(e) => setTrackInput(e.target.value)}
                  placeholder="Masukkan kode penyewaan (mis. BR-240888)"
                />
                <Button
                  type="submit"
                  disabled={trackingLoading}
                  className="sm:w-44"
                >
                  {trackingLoading ? 'Mencari...' : 'Periksa status'}
                </Button>
              </form>

              {appUser && myData?.bookings?.length ? (
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="text-[#6C6B84] dark:text-[#9190AB]">Pesanan Anda:</span>
                  {myData.bookings.slice(0, 5).map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setTrackInput(b.bookingCode);
                        handleTrackBooking(b.bookingCode);
                      }}
                      className="rounded-lg border border-[#DCD6EC] bg-white px-2.5 py-1 font-mono-tabular font-semibold text-[#4A497A] hover:border-[#4A497A] cursor-pointer dark:border-[#323654] dark:bg-[#181A2A] dark:text-[#B9B4F4]"
                    >
                      {b.bookingCode}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-[#E5DFF2] bg-[#F1ECF9]/60 px-4 py-3 text-xs leading-relaxed text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#181A2A] dark:text-[#C2C0D6]">
                  <p className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                    Belum memiliki kode pesanan?
                  </p>
                  <p className="mt-0.5">
                    Silakan lakukan pemesanan terlebih dahulu melalui{' '}
                    <button
                      type="button"
                      onClick={() => scrollToSection('katalog-section')}
                      className="font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                    >
                      katalog BUMB RENTAL
                    </button>
                    . Kode pesanan akan diberikan setelah proses pengajuan penyewaan berhasil.
                  </p>
                </div>
              )}
            </div>

            {trackError ? (
              <div className="rounded-xl border border-[#E4BEBE] bg-[#F7E5E5] p-4 text-sm text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                {trackError}
              </div>
            ) : null}

            {trackedResult ? (
              <div
                className={
                  (trackedResult.status === 'APPROVED' ||
                    trackedResult.status === 'CONVERTED') &&
                  trackedResult.rental
                    ? 'grid grid-cols-1 lg:grid-cols-12 gap-6 items-start'
                    : 'space-y-6'
                }
              >
                <div
                  className={`${
                    (trackedResult.status === 'APPROVED' ||
                      trackedResult.status === 'CONVERTED') &&
                    trackedResult.rental
                      ? 'lg:col-span-5'
                      : ''
                  } rounded-xl border border-[#E5DFF2] bg-white p-6 space-y-5 dark:border-[#2D3049] dark:bg-[#181A2A]`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFF2] pb-4 dark:border-[#2D3049]">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono-tabular text-lg font-bold">
                          {trackedResult.bookingCode}
                        </p>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(trackedResult.bookingCode, 'booking-code')
                          }
                          className="inline-flex items-center gap-1 rounded border border-[#DCD6EC] bg-[#F8F5FC] px-2 py-0.5 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB]/50 cursor-pointer dark:border-[#323654] dark:bg-[#212438] dark:text-[#B9B4F4]"
                        >
                          {copiedToken === 'booking-code' ? (
                            <>
                              <Check className="h-3 w-3 text-[#1D5C43] dark:text-[#9BE0C2]" />
                              Tersalin
                            </>
                          ) : (
                            <>
                              <Copy className="h-3 w-3" />
                              Salin Kode
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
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
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl border border-[#E5DFF2] bg-[#F6F2FC] p-4 text-xs dark:border-[#2D3049] dark:bg-[#212438]">
                    <div>
                      <p className="text-[#6C6B84] dark:text-[#9190AB]">
                        Pengambilan (H-{trackedResult.policy?.pickupLeadDays ?? 1})
                      </p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.pickupDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6C6B84] dark:text-[#9190AB]">Tanggal Acara / Sewa</p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.startDate)} –{' '}
                        {formatDateID(trackedResult.endDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[#6C6B84] dark:text-[#9190AB]">
                        Batas Kembali (H+{trackedResult.policy?.returnGraceDays ?? 1})
                      </p>
                      <p className="mt-0.5 text-sm font-semibold tabular-nums">
                        {formatDateID(trackedResult.returnDeadline)}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        Estimasi / Tagihan
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-semibold">
                        {formatIDR(
                          trackedResult.rental?.totalAmount ?? trackedResult.estimatedTotal
                        )}
                      </p>
                      {(trackedResult.rental?.discountAmount ?? trackedResult.discountAmount ?? 0) > 0 ? (
                        <p className="mt-0.5 font-mono-tabular text-[11px] font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                          Kupon {trackedResult.rental?.couponCode || trackedResult.couponCode || 'Diskon'}: -
                          {formatIDR(
                            trackedResult.rental?.discountAmount ?? trackedResult.discountAmount
                          )}
                        </p>
                      ) : null}
                    </div>
                    <div>
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        Kode transaksi rental
                      </p>
                      <p className="mt-0.5 font-mono-tabular font-semibold">
                        {trackedResult.rental?.rentalCode || 'Dibuat setelah disetujui'}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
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
                    <div className="rounded-lg bg-[#F1ECF9] p-3.5 text-xs text-[#1D1F30] dark:bg-[#212438] dark:text-[#F4F2FA]">
                      <span className="font-semibold">Catatan admin: </span>
                      {trackedResult.adminNotes}
                    </div>
                  ) : null}

                  <div>
                    <p className="mb-2 text-xs font-semibold text-[#6C6B84] uppercase dark:text-[#9190AB]">
                      Daftar perlengkapan
                    </p>
                    <ul className="divide-y divide-[#E5DFF2] text-sm dark:divide-[#2D3049]">
                      {trackedResult.items?.map((it: any, idx: number) => (
                        <li key={idx} className="flex justify-between py-2">
                          <span>
                            {it.productName}{' '}
                            <span className="font-mono-tabular text-xs text-[#6C6B84]">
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
                  <div className="rounded-xl border border-[#DFBCEF] bg-[#FAF0F6]/70 p-5 text-xs text-[#66457F] space-y-1.5 dark:border-[#4B3969] dark:bg-[#281E3B]/60 dark:text-[#DFBCEF]">
                    <p className="font-semibold text-sm">
                      Menunggu Persetujuan Tim BUMB RENTAL Sebelum Pembayaran
                    </p>
                    <p>
                      Untuk mencegah bentrok stok, pembayaran baru dibuka setelah Tim BUMB RENTAL
                      menyetujui penyewaan ini. Setelah disetujui, menu instruksi transfer/QRIS
                      &amp; konfirmasi pembayaran akan otomatis aktif di halaman ini.
                    </p>
                  </div>
                )}

                {(trackedResult.status === 'APPROVED' ||
                  trackedResult.status === 'CONVERTED') &&
                  trackedResult.rental &&
                  (() => {
                    const trackerToday = getTodayWIB();
                    const trackerDeadline =
                      trackedResult.rental.expectedReturnDate ||
                      trackedResult.returnDeadline ||
                      trackedResult.endDate;
                    const trackerLateRate =
                      trackedResult.policy?.lateFeePerDay ?? policy?.lateFeePerDay ?? 25000;
                    const trackerRecordedLate = trackedResult.rental.lateFee ?? 0;
                    const trackerIsOverdue =
                      trackedResult.rental.status !== 'COMPLETED' &&
                      trackedResult.rental.status !== 'CANCELLED' &&
                      (trackedResult.rental.status === 'OVERDUE' ||
                        (trackedResult.rental.status === 'ONGOING' &&
                          Boolean(trackerDeadline) &&
                          trackerDeadline < trackerToday));
                    const trackerOverdueDays = trackerIsOverdue
                      ? computeOverdueDays(trackerDeadline, trackerToday)
                      : trackerRecordedLate > 0
                      ? Math.max(
                          1,
                          computeOverdueDays(
                            trackerDeadline,
                            trackedResult.rental.actualReturnDate || trackerToday
                          ) || Math.round(trackerRecordedLate / trackerLateRate)
                        )
                      : 0;
                    const trackerAccruedLate =
                      trackerIsOverdue && trackerRecordedLate === 0
                        ? trackerOverdueDays * trackerLateRate
                        : 0;
                    const trackerEffectiveLate =
                      trackerRecordedLate > 0 ? trackerRecordedLate : trackerAccruedLate;
                    const trackerBaseTotal =
                      trackerRecordedLate > 0
                        ? Math.max(0, trackedResult.rental.totalAmount - trackerRecordedLate)
                        : trackedResult.rental.totalAmount;
                    const totalBill = trackedResult.rental.totalAmount;
                    const effectiveTotalBill = trackerBaseTotal + trackerEffectiveLate;
                    const paid = trackedResult.rental.paidAmount;
                    const remaining = Math.max(0, totalBill - paid);
                    const effectiveRemaining = Math.max(0, effectiveTotalBill - paid);
                    const minDpPercent = trackedResult.policy?.minDpPercent ?? 50;
                    const minDpAmount = Math.round(totalBill * (minDpPercent / 100));
                    const pendingPayment = (trackedResult.payments || []).find(
                      (p: any) => p.status === 'PENDING'
                    );

                    return (
                      <div className="lg:col-span-7 rounded-xl border border-[#E5DFF2] bg-white p-6 space-y-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFF2] pb-4 dark:border-[#2D3049]">
                          <div className="flex items-center gap-2.5">
                            <CreditCard className="h-5 w-5 text-[#4A497A] dark:text-[#B9B4F4]" />
                            <div>
                              <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                                Tagihan &amp; Pembayaran Pasca-Persetujuan
                              </p>
                              <h2 className="font-display text-2xl font-semibold">
                                Transaksi {trackedResult.rental.rentalCode}
                              </h2>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() =>
                                setReceiptModalData({
                                  bookingCode: trackedResult.bookingCode,
                                  rentalCode: trackedResult.rental.rentalCode,
                                  customerName: trackedResult.customerName,
                                  customerPhone: trackedResult.customerPhone || undefined,
                                  organizationName: trackedResult.organizationName || undefined,
                                  startDate: trackedResult.rental.startDate || trackedResult.startDate,
                                  endDate: trackedResult.rental.endDate || trackedResult.endDate,
                                  expectedReturnDate:
                                    trackedResult.rental.expectedReturnDate ||
                                    trackedResult.returnDeadline,
                                  actualReturnDate: trackedResult.rental.actualReturnDate,
                                  paymentStatus: trackedResult.rental.paymentStatus,
                                  subtotalAmount:
                                    trackedResult.rental.subtotalAmount ??
                                    trackedResult.subtotalAmount ??
                                    trackerBaseTotal,
                                  lateFee: trackerEffectiveLate,
                                  lateDays: trackerOverdueDays,
                                  lateRatePerDay: trackerLateRate,
                                  damageFee: trackedResult.rental.damageFee ?? 0,
                                  additionalCharges:
                                    trackedResult.rental.additionalCharges ?? 0,
                                  discountAmount:
                                    trackedResult.rental.discountAmount ??
                                    trackedResult.discountAmount ??
                                    0,
                                  couponCode:
                                    trackedResult.rental.couponCode ??
                                    trackedResult.couponCode ??
                                    undefined,
                                  estimatedDeposit: trackedResult.estimatedDeposit ?? 0,
                                  totalAmount: effectiveTotalBill,
                                  paidAmount: trackedResult.rental.paidAmount,
                                  items: (trackedResult.items || []).map((it: any) => ({
                                    productName: it.productName,
                                    sku: it.sku,
                                    quantity: it.quantity,
                                    dailyRate: it.dailyRate,
                                    subtotal: it.subtotal,
                                  })),
                                  payments: trackedResult.payments || [],
                                })
                              }
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Cetak Kwitansi
                            </Button>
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
                        </div>

                        <>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-xl border border-[#E5DFF2] bg-[#F6F2FC] p-4 dark:border-[#2D3049] dark:bg-[#212438]">
                              <div>
                                <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                                  {trackerEffectiveLate > 0
                                    ? 'Estimasi Total + Denda'
                                    : 'Total Tagihan'}
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold">
                                  {formatIDR(effectiveTotalBill)}
                                </p>
                                {trackerEffectiveLate > 0 ? (
                                  <p className="mt-0.5 text-[11px] font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                                    Sewa {formatIDR(trackerBaseTotal)} + Denda{' '}
                                    {formatIDR(trackerEffectiveLate)} ({trackerOverdueDays} hr ×{' '}
                                    {formatIDR(trackerLateRate)})
                                  </p>
                                ) : null}
                              </div>
                              <div>
                                <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                                  Sudah Dibayar
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#1D5C43] dark:text-[#9BE0C2]">
                                  {formatIDR(paid)}
                                </p>
                              </div>
                              <div>
                                <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                                  Sisa Tagihan
                                </p>
                                <p className="mt-0.5 font-mono-tabular text-lg font-bold text-[#7A639B] dark:text-[#DFBCEF]">
                                  {formatIDR(effectiveRemaining)}
                                </p>
                              </div>
                            </div>

                            {trackerIsOverdue && trackerAccruedLate > 0 ? (
                              <div className="flex items-start gap-2.5 rounded-xl border border-[#E4BEBE] bg-[#F7E5E5]/70 p-3.5 text-xs text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C]/60 dark:text-[#F0AAAA]">
                                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                                <p className="leading-relaxed">
                                  Masa pengembalian telah terlewati{' '}
                                  <strong>{trackerOverdueDays} hari</strong> (batas kembali{' '}
                                  {formatDateID(trackerDeadline)}). Estimasi denda keterlambatan{' '}
                                  <strong>{formatIDR(trackerLateRate)}/hari</strong> (
                                  {formatIDR(trackerAccruedLate)}) akan difinalisasi oleh admin saat
                                  barang diterima kembali di studio.
                                </p>
                              </div>
                            ) : null}

                            {/* Official Transfer, Dynamic QRIS & COD Details */}
                            <div className="grid grid-cols-1 md:grid-cols-12 gap-4">
                              <div
                                className={`${
                                  trackedResult.policy?.qrisImageUrl
                                    ? 'md:col-span-7'
                                    : 'md:col-span-12'
                                } rounded-xl border border-[#D5CCF0] bg-[#EFE8FB]/45 p-4 text-xs space-y-2 dark:border-[#3C4063] dark:bg-[#1F213B]`}
                              >
                                <p className="font-semibold text-[#4A497A] uppercase tracking-[0.08em] dark:text-[#B9B4F4]">
                                  Instruksi &amp; Rekening Resmi
                                </p>
                                {trackedResult.policy?.bankAccountInfo ? (
                                  <div className="flex flex-wrap items-center gap-2">
                                    <p className="font-mono-tabular text-sm font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                                      {trackedResult.policy.bankAccountInfo}
                                    </p>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyText(
                                          trackedResult.policy.bankAccountInfo,
                                          'bank-info'
                                        )
                                      }
                                      className="inline-flex items-center gap-1 rounded border border-[#D5CCF0] bg-white px-2 py-0.5 text-[11px] font-semibold text-[#4A497A] hover:bg-[#F1ECF9] cursor-pointer dark:border-[#3C4063] dark:bg-[#181A2A] dark:text-[#B9B4F4]"
                                    >
                                      {copiedToken === 'bank-info' ? (
                                        <>
                                          <Check className="h-3 w-3 text-[#1D5C43] dark:text-[#9BE0C2]" />
                                          Tersalin
                                        </>
                                      ) : (
                                        <>
                                          <Copy className="h-3 w-3" />
                                          Salin Rekening
                                        </>
                                      )}
                                    </button>
                                  </div>
                                ) : null}
                                <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6] leading-relaxed">
                                  {trackedResult.policy?.paymentInstructions ||
                                    'Lakukan transfer bank, QRIS, atau pilih COD sesuai rencana Anda lalu kirim konfirmasi di formulir bawah.'}
                                </p>
                                {trackedResult.policy?.codEnabled ? (
                                  <p className="rounded-lg bg-white/75 px-3 py-2 text-[11px] text-[#4D4C66] dark:bg-[#181A2A] dark:text-[#C2C0D6]">
                                    <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                      Info COD:{' '}
                                    </span>
                                    {trackedResult.policy.codRuleText}
                                  </p>
                                ) : null}
                              </div>

                              {trackedResult.policy?.qrisImageUrl ? (
                                <div className="md:col-span-5 rounded-xl border border-[#E5DFF2] bg-[#F8F5FC] p-4 text-center space-y-2 dark:border-[#2D3049] dark:bg-[#212438]">
                                  <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[#82629C] dark:text-[#DFBCEF]">
                                    Scan QRIS Resmi
                                  </p>
                                  <p className="text-xs font-semibold">
                                    {trackedResult.policy.qrisLabel || 'QRIS BUMB RENTAL'}
                                  </p>
                                  <div className="mx-auto max-w-[180px] overflow-hidden rounded-lg border border-[#E5DFF2] bg-white p-2 dark:border-[#2D3049]">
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
                                <p className="text-xs font-semibold uppercase tracking-[0.08em] text-[#6C6B84] dark:text-[#9190AB]">
                                  Riwayat Konfirmasi Pembayaran
                                </p>
                                <div className="divide-y divide-[#E5DFF2] rounded-lg border border-[#E5DFF2] dark:divide-[#2D3049] dark:border-[#2D3049]">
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
                                          <p className="text-[#4D4C66] dark:text-[#C2C0D6]">
                                            {p.referenceNote}
                                          </p>
                                        ) : null}
                                        {p.proofImageUrl ? (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setProofPreviewModal({
                                                code: p.paymentCode,
                                                url: p.proofImageUrl,
                                              })
                                            }
                                            className="mt-1 inline-flex items-center gap-1 rounded border border-[#D5CCF0] bg-[#EFE8FB]/60 px-2 py-0.5 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB] cursor-pointer dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]"
                                          >
                                            <ImageIcon className="h-3 w-3" />
                                            Lihat Bukti Foto
                                          </button>
                                        ) : null}
                                      </div>
                                      <div className="flex items-center gap-3">
                                        <span className="font-mono-tabular font-bold text-sm">
                                          {formatIDR(p.amount)}
                                        </span>
                                        <span
                                          className={`rounded-md border px-2 py-0.5 font-semibold ${
                                            p.status === 'RECORDED'
                                              ? 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43]'
                                              : p.status === 'VOIDED'
                                              ? 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B]'
                                              : 'border-[#DFBCEF] bg-[#FAF0F6] text-[#66457F]'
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

                            {/* Payment Submission Form if balance remains and no pending submission */}
                            {remaining > 0 ? (
                              pendingPayment ? (
                                <div className="rounded-xl border border-[#DFBCEF] bg-[#FAF0F6]/65 p-5 space-y-2.5 text-xs text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B]/70 dark:text-[#DFBCEF]">
                                  <div className="flex flex-wrap items-center justify-between gap-2">
                                    <p className="text-sm font-semibold">
                                      Konfirmasi Pembayaran Menunggu Verifikasi Admin
                                    </p>
                                    <span className="font-mono-tabular rounded border border-[#DFBCEF] bg-white/80 px-2 py-0.5 font-semibold dark:border-[#4B3969] dark:bg-[#181A2A]">
                                      {pendingPayment.paymentCode}
                                    </span>
                                  </div>
                                  <p>
                                    Pengajuan sebesar{' '}
                                    <strong className="font-mono-tabular">
                                      {formatIDR(pendingPayment.amount)}
                                    </strong>{' '}
                                    ({pendingPayment.paymentPlan || 'FULL'} ·{' '}
                                    {pendingPayment.paymentMethod}) telah kami terima dan
                                    sedang diperiksa Tim BUMB RENTAL. Pengiriman bukti baru
                                    dibuka kembali setelah konfirmasi ini diproses.
                                  </p>
                                  {pendingPayment.proofImageUrl ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setProofPreviewModal({
                                          code: pendingPayment.paymentCode,
                                          url: pendingPayment.proofImageUrl,
                                        })
                                      }
                                      className="inline-flex items-center gap-1.5 rounded-md border border-[#D5CCF0] bg-white px-3 py-1.5 font-semibold text-[#4A497A] hover:bg-[#F1ECF9] cursor-pointer dark:border-[#3C4063] dark:bg-[#181A2A] dark:text-[#B9B4F4]"
                                    >
                                      <ImageIcon className="h-3.5 w-3.5" />
                                      Lihat Foto Bukti yang Dikirim
                                    </button>
                                  ) : null}
                                </div>
                              ) : (
                              <form
                                onSubmit={handleSubmitCustomerPayment}
                                className="rounded-xl border border-[#E5DFF2] bg-[#F8F5FC]/75 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#212438]"
                              >
                                <div>
                                  <h3 className="text-sm font-semibold">
                                    Konfirmasi Pembayaran
                                  </h3>
                                  <p className="mt-0.5 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                                    Pilih skema bayar, lalu unggah foto/screenshot bukti pembayaran (kecuali COD).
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
                                        ? 'border-[#4A497A] bg-[#EFE8FB] dark:border-[#8E89E6] dark:bg-[#1F213B]'
                                        : 'border-[#E5DFF2] bg-white hover:bg-[#F1ECF9] dark:border-[#2D3049] dark:bg-[#181A2A]'
                                    }`}
                                  >
                                    <p className="text-xs font-semibold">Transfer / QRIS Penuh</p>
                                    <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#4A497A] dark:text-[#B9B4F4]">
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
                                          ? 'border-[#4A497A] bg-[#EFE8FB] dark:border-[#8E89E6] dark:bg-[#1F213B]'
                                          : 'border-[#E5DFF2] bg-white hover:bg-[#F1ECF9] dark:border-[#2D3049] dark:bg-[#181A2A]'
                                      }`}
                                    >
                                      <p className="text-xs font-semibold">
                                        DP (Min. {minDpPercent}%)
                                      </p>
                                      <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#82629C] dark:text-[#DFBCEF]">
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
                                          ? 'border-[#4A497A] bg-[#EFE8FB] dark:border-[#8E89E6] dark:bg-[#1F213B]'
                                          : 'border-[#E5DFF2] bg-white hover:bg-[#F1ECF9] dark:border-[#2D3049] dark:bg-[#181A2A]'
                                      }`}
                                    >
                                      <p className="text-xs font-semibold">COD (Tunai saat Ambil)</p>
                                      <p className="mt-0.5 font-mono-tabular text-xs font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                                        {formatIDR(remaining)}
                                      </p>
                                    </button>
                                  ) : null}
                                </div>

                                {payPlan === 'COD' ? (
                                  <div className="space-y-3">
                                    <div className="rounded-lg border border-[#DFBCEF] bg-[#FAF0F6]/65 p-3.5 text-xs text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]">
                                      <p className="font-semibold">
                                        COD / Bayar Tunai di Studio (H-{trackedResult.policy?.pickupLeadDays ?? 1})
                                      </p>
                                      <p className="mt-1">
                                        {trackedResult.policy?.codRuleText ||
                                          'Siapkan uang pas sesuai tagihan & bawa kartu identitas asli saat pengambilan. Tidak perlu unggah bukti foto.'}
                                      </p>
                                    </div>
                                    <div>
                                      <label className="mb-1 block text-xs font-semibold">
                                        Perkiraan Jam Ambil (opsional)
                                      </label>
                                      <Input
                                        value={payNote}
                                        onChange={(e) => setPayNote(e.target.value)}
                                        placeholder="Contoh: Ambil pukul 15.00 WIB"
                                      />
                                    </div>
                                  </div>
                                ) : (
                                  <div className="space-y-4">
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
                                                ? 'border-[#4A497A] bg-[#4A497A] text-white'
                                                : 'border-[#DCD6EC] bg-white text-[#1D1F30] dark:border-[#323654] dark:bg-[#181A2A] dark:text-[#F4F2FA]'
                                            }`}
                                          >
                                            Transfer Bank
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() => setPayMethod('QRIS')}
                                            className={`inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                                              payMethod === 'QRIS'
                                                ? 'border-[#4A497A] bg-[#4A497A] text-white'
                                                : 'border-[#DCD6EC] bg-white text-[#1D1F30] dark:border-[#323654] dark:bg-[#181A2A] dark:text-[#F4F2FA]'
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

                                    {/* REQUIRED SCREENSHOT / PHOTO UPLOAD */}
                                    <div className="space-y-2">
                                      <label className="block text-xs font-semibold">
                                        Bukti Pembayaran (Foto / Screenshot) *
                                      </label>

                                      {!payProofImageUrl ? (
                                        <label className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-[#4A497A]/50 bg-white px-4 py-6 text-center transition-colors hover:border-[#4A497A] hover:bg-[#EFE8FB]/25 cursor-pointer dark:border-[#8E89E6]/45 dark:bg-[#181A2A] dark:hover:bg-[#1F213B]">
                                          <Upload className="h-5 w-5 text-[#4A497A] dark:text-[#B9B4F4]" />
                                          <span className="text-xs font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                            {readingProofFile
                                              ? 'Memproses foto...'
                                              : 'Pilih File / Screenshot Bukti Pembayaran'}
                                          </span>
                                          <span className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                                            Format PNG, JPG, atau WEBP (maks. 5 MB)
                                          </span>
                                          <input
                                            type="file"
                                            accept="image/png,image/jpeg,image/webp"
                                            className="hidden"
                                            disabled={readingProofFile}
                                            onChange={handlePaymentProofFileChange}
                                          />
                                        </label>
                                      ) : (
                                        <div className="flex flex-wrap items-center gap-4 rounded-xl border border-[#BBE2CE] bg-white p-3 dark:border-[#2B5C49] dark:bg-[#181A2A]">
                                          <img
                                            src={payProofImageUrl}
                                            alt="Preview bukti pembayaran"
                                            className="h-20 w-20 rounded-lg border border-[#E5DFF2] object-cover dark:border-[#2D3049]"
                                          />
                                          <div className="min-w-0 flex-1 space-y-1">
                                            <p className="truncate text-xs font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                                              ✓ Foto siap dikirim
                                            </p>
                                            <p className="truncate text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                                              {payProofFileName || 'Screenshot bukti pembayaran'}
                                            </p>
                                            <div className="flex flex-wrap items-center gap-2 pt-1">
                                              <label className="inline-flex items-center gap-1 rounded-md border border-[#DCD6EC] px-2.5 py-1 text-[11px] font-semibold hover:bg-[#F1ECF9] cursor-pointer dark:border-[#323654] dark:hover:bg-[#212438]">
                                                Ganti Foto
                                                <input
                                                  type="file"
                                                  accept="image/png,image/jpeg,image/webp"
                                                  className="hidden"
                                                  onChange={handlePaymentProofFileChange}
                                                />
                                              </label>
                                              <button
                                                type="button"
                                                onClick={() => {
                                                  setPayProofImageUrl('');
                                                  setPayProofFileName('');
                                                }}
                                                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#8B2B2B] hover:bg-[#F7E5E5] cursor-pointer dark:text-[#F0AAAA]"
                                              >
                                                Hapus
                                              </button>
                                            </div>
                                          </div>
                                        </div>
                                      )}

                                      {!payProofImageUrl ? (
                                        <p className="text-[11px] font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                                          Wajib unggah foto/screenshot bukti bayar untuk mengirim konfirmasi ini.
                                        </p>
                                      ) : null}
                                    </div>
                                  </div>
                                )}

                                <Button
                                  type="submit"
                                  disabled={
                                    submittingPay ||
                                    readingProofFile ||
                                    (payPlan !== 'COD' && !payProofImageUrl)
                                  }
                                >
                                  {submittingPay
                                    ? 'Mengirim...'
                                    : payPlan === 'COD'
                                    ? 'Konfirmasi Jadwal COD di Lokasi'
                                    : payPlan === 'DP'
                                    ? `Kirim Bukti DP (${formatIDR(payAmount)})`
                                    : `Kirim Bukti Pelunasan (${formatIDR(payAmount)})`}
                                </Button>
                              </form>
                              )
                            ) : trackerIsOverdue && trackerAccruedLate > 0 ? (
                              <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5] p-3.5 text-xs font-medium text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
                                Biaya sewa awal sudah dibayar, namun terdapat estimasi denda
                                keterlambatan sebesar{' '}
                                <span className="font-mono-tabular font-bold">
                                  {formatIDR(trackerAccruedLate)}
                                </span>{' '}
                                ({trackerOverdueDays} hari × {formatIDR(trackerLateRate)}/hari).
                                Segera kembalikan perlengkapan ke studio untuk penyelesaian akhir.
                              </div>
                            ) : (
                              <div className="rounded-lg border border-[#BBE2CE] bg-[#E6F6EE] p-3.5 text-xs font-medium text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]">
                                Tagihan sewa sudah lunas. Ambil perlengkapan pada{' '}
                                <span className="font-semibold">
                                  {formatDateID(trackedResult.pickupDate)}
                                </span>{' '}
                                dengan membawa kartu identitas asli.
                              </div>
                            )}
                        </>
                      </div>
                    );
                  })()}
              </div>
            ) : null}
          </div>
        )}

        {/* DEDICATED RIWAYAT SEWA VIEW */}
        {view === 'HISTORY' && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                  RIWAYAT TRANSAKSI
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold">Riwayat Sewa Anda</h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="secondary" size="sm" onClick={() => setView('ACCOUNT')}>
                  Profil &amp; Bantuan
                </Button>
                <Button size="sm" onClick={() => setView('HOME')}>
                  <Plus className="h-4 w-4" />
                  Sewa Perlengkapan
                </Button>
              </div>
            </div>

            {!appUser ? (
              <div className="mx-auto max-w-md rounded-xl border border-[#E5DFF2] bg-white p-7 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div>
                  <p className="text-base font-semibold">
                    Masuk untuk melihat riwayat sewa Anda
                  </p>
                  <p className="mt-1 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                    Semua pengajuan, status persetujuan, dan bukti pembayaran tersimpan di akun Anda.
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
                <div className="border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                  <Button
                    variant="outline"
                    size="sm"
                    className="w-full"
                    onClick={() => setView('TRACKER')}
                  >
                    Lacak dengan kode BR-XXXXXX
                  </Button>
                </div>
              </div>
            ) : (() => {
              const allBookings = myData?.bookings || [];
              const directRentals = (myData?.rentals || []).filter((r) => !r.bookingId);
              const q = historySearch.trim().toLowerCase();
              const todayWIB = getTodayWIB();
              const lateRatePerDay = policy?.lateFeePerDay ?? 25000;

              const unifiedCards = [
                ...allBookings.map((b) => {
                  const rentalStatus = b.rental?.status || null;
                  const deadline = b.rental?.expectedReturnDate || b.returnDeadline || b.endDate;
                  const isCancelled =
                    b.status === 'CANCELLED' ||
                    b.status === 'REJECTED' ||
                    rentalStatus === 'CANCELLED';
                  const isCompleted = rentalStatus === 'COMPLETED';
                  const isPending = b.status === 'PENDING';
                  const isOverdue =
                    !isCompleted &&
                    !isCancelled &&
                    !isPending &&
                    (rentalStatus === 'OVERDUE' ||
                      ((rentalStatus === 'ONGOING' ||
                        (!rentalStatus && b.status === 'CONVERTED')) &&
                        Boolean(deadline) &&
                        deadline < todayWIB));

                  const group: 'PENDING' | 'ACTIVE' | 'OVERDUE' | 'COMPLETED' | 'CANCELLED' =
                    isPending
                      ? 'PENDING'
                      : isCancelled
                      ? 'CANCELLED'
                      : isCompleted
                      ? 'COMPLETED'
                      : isOverdue
                      ? 'OVERDUE'
                      : 'ACTIVE';

                  const rawTotalAmount = b.rental?.totalAmount ?? b.estimatedTotal ?? 0;
                  const paidAmount = b.rental?.paidAmount ?? 0;
                  const recordedLateFee = b.rental?.lateFee ?? 0;
                  const overdueDays = isOverdue
                    ? computeOverdueDays(deadline, todayWIB)
                    : recordedLateFee > 0
                    ? Math.max(
                        1,
                        computeOverdueDays(deadline, b.rental?.actualReturnDate || todayWIB) ||
                          Math.round(recordedLateFee / lateRatePerDay)
                      )
                    : 0;
                  const accruedLateFee =
                    isOverdue && recordedLateFee === 0 ? overdueDays * lateRatePerDay : 0;
                  const effectiveLateFee =
                    recordedLateFee > 0 ? recordedLateFee : accruedLateFee;
                  const baseTotal =
                    recordedLateFee > 0
                      ? Math.max(0, rawTotalAmount - recordedLateFee)
                      : rawTotalAmount;
                  const effectiveTotal = baseTotal + effectiveLateFee;
                  const effectiveRemaining = Math.max(0, effectiveTotal - paidAmount);

                  return {
                    key: `B-${b.id}`,
                    bookingCode: b.bookingCode,
                    rentalCode: b.rental?.rentalCode || null,
                    rentalObj: b.rental || null,
                    customerName: b.customerName,
                    customerPhone: b.customerPhone,
                    organizationName: b.organizationName,
                    status: b.status,
                    rentalStatus,
                    paymentStatus: b.rental?.paymentStatus || null,
                    startDate: b.startDate,
                    endDate: b.endDate,
                    pickupDate: b.pickupDate,
                    returnDeadline: deadline,
                    totalAmount: rawTotalAmount,
                    baseTotal,
                    overdueDays,
                    effectiveLateFee,
                    effectiveTotal,
                    paidAmount,
                    effectiveRemaining,
                    discountAmount: b.rental?.discountAmount ?? b.discountAmount ?? 0,
                    couponCode: b.rental?.couponCode ?? b.couponCode ?? null,
                    isOverdue,
                    items: b.items || [],
                    payments: b.payments || [],
                    group,
                    canPay:
                      (b.status === 'APPROVED' || b.status === 'CONVERTED') &&
                      Boolean(b.rental) &&
                      Math.max(0, rawTotalAmount - paidAmount) > 0,
                    canCancel: b.status === 'PENDING',
                  };
                }),
                ...directRentals.map((r) => {
                  const isCancelled = r.status === 'CANCELLED';
                  const isCompleted = r.status === 'COMPLETED';
                  const deadline = r.expectedReturnDate || r.endDate;
                  const isOverdue =
                    !isCompleted &&
                    !isCancelled &&
                    (r.status === 'OVERDUE' ||
                      (r.status === 'ONGOING' && Boolean(deadline) && deadline < todayWIB));
                  const group: 'PENDING' | 'ACTIVE' | 'OVERDUE' | 'COMPLETED' | 'CANCELLED' =
                    isCompleted
                      ? 'COMPLETED'
                      : isCancelled
                      ? 'CANCELLED'
                      : isOverdue
                      ? 'OVERDUE'
                      : 'ACTIVE';

                  const rawTotalAmount = r.totalAmount ?? 0;
                  const paidAmount = r.paidAmount ?? 0;
                  const recordedLateFee = r.lateFee ?? 0;
                  const overdueDays = isOverdue
                    ? computeOverdueDays(deadline, todayWIB)
                    : recordedLateFee > 0
                    ? Math.max(
                        1,
                        computeOverdueDays(deadline, r.actualReturnDate || todayWIB) ||
                          Math.round(recordedLateFee / lateRatePerDay)
                      )
                    : 0;
                  const accruedLateFee =
                    isOverdue && recordedLateFee === 0 ? overdueDays * lateRatePerDay : 0;
                  const effectiveLateFee =
                    recordedLateFee > 0 ? recordedLateFee : accruedLateFee;
                  const baseTotal =
                    recordedLateFee > 0
                      ? Math.max(0, rawTotalAmount - recordedLateFee)
                      : rawTotalAmount;
                  const effectiveTotal = baseTotal + effectiveLateFee;
                  const effectiveRemaining = Math.max(0, effectiveTotal - paidAmount);

                  return {
                    key: `R-${r.id}`,
                    bookingCode: null,
                    rentalCode: r.rentalCode,
                    rentalObj: r,
                    customerName: r.customerName || appUser?.fullName || 'Pelanggan',
                    customerPhone: r.customerPhone || appUser?.phone || undefined,
                    organizationName: r.organizationName || appUser?.organizationName || undefined,
                    status: r.status,
                    rentalStatus: r.status,
                    paymentStatus: r.paymentStatus,
                    startDate: r.startDate,
                    endDate: r.endDate,
                    pickupDate: r.startDate,
                    returnDeadline: deadline,
                    totalAmount: rawTotalAmount,
                    baseTotal,
                    overdueDays,
                    effectiveLateFee,
                    effectiveTotal,
                    paidAmount,
                    effectiveRemaining,
                    discountAmount: r.discountAmount ?? 0,
                    couponCode: r.couponCode ?? null,
                    isOverdue,
                    items: r.items || [],
                    payments: r.payments || [],
                    group,
                    canPay: false,
                    canCancel: false,
                  };
                }),
              ];

              const filteredCards = unifiedCards.filter((card) => {
                const matchGroup =
                  historyFilter === 'ALL' || card.group === historyFilter;
                const matchQuery =
                  !q ||
                  (card.bookingCode && card.bookingCode.toLowerCase().includes(q)) ||
                  (card.rentalCode && card.rentalCode.toLowerCase().includes(q)) ||
                  card.items.some((it: any) =>
                    String(it.productName || '').toLowerCase().includes(q)
                  );
                return matchGroup && matchQuery;
              });

              const countPending = unifiedCards.filter((c) => c.group === 'PENDING').length;
              const countActive = unifiedCards.filter((c) => c.group === 'ACTIVE').length;
              const countOverdue = unifiedCards.filter((c) => c.group === 'OVERDUE').length;
              const countDone = unifiedCards.filter((c) => c.group === 'COMPLETED').length;
              const totalOverdueFeeAccrued = unifiedCards
                .filter((c) => c.group === 'OVERDUE')
                .reduce((sum, c) => sum + c.effectiveLateFee, 0);

              const handleRentAgain = (items: any[]) => {
                let added = 0;
                const nextCart = [...cart];
                for (const it of items) {
                  const prod = products.find((p) => p.id === it.productId);
                  if (!prod || !isProductSelectable(prod)) continue;
                  const maxAvail = prod.inventory?.availableQuantity ?? 0;
                  const existingIdx = nextCart.findIndex((c) => c.product.id === prod.id);
                  const qty = Math.min(maxAvail, Math.max(1, it.quantity || 1));
                  if (existingIdx >= 0) {
                    nextCart[existingIdx] = {
                      ...nextCart[existingIdx],
                      quantity: Math.min(maxAvail, nextCart[existingIdx].quantity + qty),
                    };
                  } else {
                    nextCart.push({ product: prod, quantity: qty });
                  }
                  added++;
                }
                if (added === 0) {
                  setFeedback({
                    open: true,
                    kicker: 'RIWAYAT / STOK',
                    title: 'Barang sedang tidak tersedia',
                    description: 'Stok barang dari pesanan sebelumnya sedang habis atau nonaktif.',
                    tone: 'info',
                  });
                  return;
                }
                setCart(nextCart);
                setView('BOOKING_FORM');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              };

              return (
                <div className="space-y-5">
                  {/* Compact Summary Stats */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="rounded-xl border border-[#E5DFF2] bg-white px-4 py-3.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Total Transaksi</p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold">
                        {unifiedCards.length}
                      </p>
                    </div>
                    <div className="rounded-xl border border-[#E5DFF2] bg-white px-4 py-3.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        Menunggu / Sedang Berjalan
                      </p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#4A497A] dark:text-[#B9B4F4]">
                        {countPending + countActive}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setHistoryFilter('OVERDUE')}
                      className={`rounded-xl border px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        countOverdue > 0
                          ? 'border-[#E4BEBE] bg-[#F7E5E5]/65 hover:bg-[#F7E5E5] dark:border-[#693232] dark:bg-[#3A1C1C]/60 dark:hover:bg-[#3A1C1C]'
                          : 'border-[#E5DFF2] bg-white hover:bg-[#F8F5FC] dark:border-[#2D3049] dark:bg-[#181A2A]'
                      }`}
                    >
                      <p
                        className={`text-xs ${
                          countOverdue > 0
                            ? 'font-semibold text-[#8B2B2B] dark:text-[#F0AAAA]'
                            : 'text-[#6C6B84] dark:text-[#9190AB]'
                        }`}
                      >
                        Lewat Masa Sewa
                      </p>
                      <div className="mt-1 flex items-baseline justify-between gap-2">
                        <p
                          className={`font-mono-tabular text-2xl font-bold ${
                            countOverdue > 0
                              ? 'text-[#8B2B2B] dark:text-[#F0AAAA]'
                              : 'text-[#1D1F30] dark:text-[#F4F2FA]'
                          }`}
                        >
                          {countOverdue}
                        </p>
                        {totalOverdueFeeAccrued > 0 ? (
                          <span className="font-mono-tabular text-[11px] font-semibold text-[#8B2B2B] dark:text-[#F0AAAA]">
                            +{formatIDR(totalOverdueFeeAccrued)} denda
                          </span>
                        ) : null}
                      </div>
                    </button>
                    <div className="rounded-xl border border-[#E5DFF2] bg-white px-4 py-3.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Sewa Selesai</p>
                      <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#1D5C43] dark:text-[#9BE0C2]">
                        {countDone}
                      </p>
                    </div>
                  </div>

                  {/* Filter Tabs + Search */}
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white p-1 dark:border-[#2D3049] dark:bg-[#181A2A]">
                      {[
                        { id: 'ALL', label: 'Semua' },
                        {
                          id: 'PENDING',
                          label: countPending > 0 ? `Menunggu (${countPending})` : 'Menunggu',
                        },
                        {
                          id: 'ACTIVE',
                          label:
                            countActive > 0
                              ? `Siap Bayar / Aktif (${countActive})`
                              : 'Siap Bayar / Aktif',
                        },
                        {
                          id: 'OVERDUE',
                          label:
                            countOverdue > 0
                              ? `Lewat Masa Sewa (${countOverdue})`
                              : 'Lewat Masa Sewa',
                        },
                        { id: 'COMPLETED', label: 'Selesai' },
                        { id: 'CANCELLED', label: 'Dibatalkan' },
                      ].map((t) => {
                        const isSelected = historyFilter === t.id;
                        const isOverdueTab = t.id === 'OVERDUE';
                        return (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() =>
                              setHistoryFilter(
                                t.id as
                                  | 'ALL'
                                  | 'PENDING'
                                  | 'ACTIVE'
                                  | 'OVERDUE'
                                  | 'COMPLETED'
                                  | 'CANCELLED'
                              )
                            }
                            className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                              isSelected
                                ? isOverdueTab
                                  ? 'bg-[#8B2B2B] text-white dark:bg-[#B94A48] dark:text-white'
                                  : 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                                : isOverdueTab && countOverdue > 0
                                ? 'text-[#8B2B2B] hover:bg-[#F7E5E5]/70 dark:text-[#F0AAAA] dark:hover:bg-[#3A1C1C]/60'
                                : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6]'
                            }`}
                          >
                            {t.label}
                          </button>
                        );
                      })}
                    </div>

                    <div className="relative w-full lg:w-72">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6B84]" />
                      <Input
                        value={historySearch}
                        onChange={(e) => setHistorySearch(e.target.value)}
                        placeholder="Cari kode booking atau nama barang..."
                        className="pl-9 h-9 text-xs"
                      />
                    </div>
                  </div>

                  {/* Overdue Policy & Helper Banner */}
                  {(historyFilter === 'OVERDUE' ||
                    (historyFilter === 'ALL' && countOverdue > 0)) && (
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-[#E4BEBE] bg-[#F7E5E5]/70 px-4 py-3.5 text-xs text-[#6E1F1F] dark:border-[#693232] dark:bg-[#3A1C1C]/65 dark:text-[#F5C2C2]">
                      <div className="flex items-start gap-2.5">
                        <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                        <div className="space-y-0.5">
                          <p className="font-semibold">
                            Informasi Keterlambatan Pengembalian ({formatIDR(lateRatePerDay)}/hari)
                          </p>
                          <p className="leading-relaxed">
                            Item yang melewati batas waktu pengembalian dikenakan tambahan denda
                            keterlambatan <strong>{formatIDR(lateRatePerDay)} per hari</strong> dan
                            otomatis ditambahkan pada total tagihan di bawah hingga barang
                            dikembalikan ke studio.
                          </p>
                        </div>
                      </div>
                      {toWhatsAppUrl(
                        '085848454265',
                        `Halo Admin BUMB RENTAL, saya ingin mengonfirmasi pengembalian barang sewa atas nama ${appUser?.fullName || 'Pelanggan'}.`
                      ) ? (
                        <a
                          href={
                            toWhatsAppUrl(
                              '085848454265',
                              `Halo Admin BUMB RENTAL, saya ingin mengonfirmasi pengembalian barang sewa atas nama ${appUser?.fullName || 'Pelanggan'}.`
                            ) || '#'
                          }
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D49A9A] bg-white px-3 py-1.5 text-xs font-semibold text-[#8B2B2B] hover:bg-[#FFF5F5] dark:border-[#7B4040] dark:bg-[#1E1313] dark:text-[#F5C2C2]"
                        >
                          <Phone className="h-3.5 w-3.5" />
                          Hubungi Studio (WA)
                        </a>
                      ) : null}
                    </div>
                  )}

                  {/* History List */}
                  {loadingAccount ? (
                    <div className="rounded-xl border border-[#E5DFF2] bg-white p-8 text-center text-xs text-[#6C6B84] dark:border-[#2D3049] dark:bg-[#181A2A]">
                      Memuat riwayat sewa Anda...
                    </div>
                  ) : filteredCards.length === 0 ? (
                    <div className="rounded-xl border border-[#E5DFF2] bg-white p-10 text-center space-y-3 dark:border-[#2D3049] dark:bg-[#181A2A]">
                      <p className="text-sm font-semibold">
                        {historyFilter === 'OVERDUE'
                          ? 'Tidak ada sewa yang lewat masa pengembalian'
                          : 'Belum ada riwayat sewa pada kategori ini'}
                      </p>
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        {historyFilter === 'OVERDUE'
                          ? 'Semua penyewaan Anda berada dalam jadwal pengembalian yang tepat waktu.'
                          : 'Pilih perlengkapan dari katalog atau cari dengan kata kunci lain.'}
                      </p>
                      {historyFilter === 'OVERDUE' ? (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setHistoryFilter('ALL')}
                        >
                          Lihat Semua Riwayat
                        </Button>
                      ) : (
                        <Button size="sm" onClick={() => setView('HOME')}>
                          Lihat Katalog Perlengkapan
                        </Button>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {filteredCards.map((card) => {
                        const mainBadge = card.isOverdue
                          ? {
                              label:
                                card.overdueDays > 0
                                  ? `Lewat Masa Sewa (${card.overdueDays} hari)`
                                  : 'Lewat Masa Sewa',
                              classes:
                                'bg-[#F7E5E5] text-[#8B2B2B] border-[#E4BEBE] dark:bg-[#3A1C1C] dark:text-[#F0AAAA] dark:border-[#693232]',
                            }
                          : card.rentalStatus
                          ? getRentalStatusPresentation(card.rentalStatus)
                          : getBookingStatusPresentation(card.status);
                        const payBadge = card.paymentStatus
                          ? getPaymentStatusPresentation(card.paymentStatus)
                          : null;

                        return (
                          <div
                            key={card.key}
                            className={`rounded-xl border bg-white p-5 space-y-4 dark:bg-[#181A2A] ${
                              card.isOverdue
                                ? 'border-[#E4BEBE] dark:border-[#693232]'
                                : 'border-[#E5DFF2] dark:border-[#2D3049]'
                            }`}
                          >
                            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5DFF2] pb-3 dark:border-[#2D3049]">
                              <div className="flex flex-wrap items-center gap-2 text-xs">
                                {card.bookingCode ? (
                                  <span className="font-mono-tabular text-sm font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                                    {card.bookingCode}
                                  </span>
                                ) : null}
                                {card.rentalCode ? (
                                  <span className="font-mono-tabular text-xs font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                                    {card.bookingCode ? `· ${card.rentalCode}` : card.rentalCode}
                                  </span>
                                ) : null}
                                <span aria-hidden="true">·</span>
                                <span className="tabular-nums text-[#6C6B84] dark:text-[#9190AB]">
                                  Pakai {formatDateID(card.startDate)} – {formatDateID(card.endDate)}
                                </span>
                                {card.returnDeadline && card.group !== 'CANCELLED' ? (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span
                                      className={`tabular-nums font-medium ${
                                        card.isOverdue
                                          ? 'text-[#8B2B2B] dark:text-[#F0AAAA]'
                                          : 'text-[#6C6B84] dark:text-[#9190AB]'
                                      }`}
                                    >
                                      Batas kembali: {formatDateID(card.returnDeadline)}
                                    </span>
                                  </>
                                ) : null}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                <span
                                  className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${mainBadge.classes}`}
                                >
                                  {mainBadge.label}
                                </span>
                                {payBadge ? (
                                  <span
                                    className={`inline-flex items-center rounded-md border px-2.5 py-0.5 text-xs font-semibold ${payBadge.classes}`}
                                  >
                                    {payBadge.label}
                                  </span>
                                ) : null}
                              </div>
                            </div>

                            {/* Item list */}
                            {card.items.length > 0 ? (
                              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                                {card.items.map((it: any, idx: number) => (
                                  <div
                                    key={idx}
                                    className="flex items-center gap-3 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/60 p-2.5 text-xs dark:border-[#2D3049] dark:bg-[#212438]"
                                  >
                                    {it.imageUrl ? (
                                      <img
                                        src={it.imageUrl}
                                        alt={it.productName}
                                        referrerPolicy="no-referrer"
                                        className="h-11 w-11 shrink-0 rounded object-cover"
                                      />
                                    ) : (
                                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded bg-[#EFE8FB] text-[10px] font-bold text-[#4A497A] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                                        {it.sku}
                                      </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                      <p className="truncate font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                        {it.productName}
                                      </p>
                                      <p className="font-mono-tabular text-[#6C6B84] dark:text-[#9190AB]">
                                        {it.quantity} unit · {formatIDR(it.subtotal)}
                                      </p>
                                    </div>
                                  </div>
                                ))}
                              </div>
                            ) : null}

                            {/* Overdue / Late Fee Breakdown Highlight */}
                            {card.effectiveLateFee > 0 ? (
                              <div className="rounded-lg border border-[#E4BEBE] bg-[#F7E5E5]/55 px-4 py-3 text-xs space-y-1.5 dark:border-[#693232] dark:bg-[#3A1C1C]/45">
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[#4D4C66] dark:text-[#C2C0D6]">
                                  <span>Biaya Sewa Awal</span>
                                  <span className="font-mono-tabular font-medium text-[#1D1F30] dark:text-[#F4F2FA]">
                                    {formatIDR(card.baseTotal)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 text-[#8B2B2B] dark:text-[#F0AAAA]">
                                  <span>
                                    + Denda Keterlambatan ({card.overdueDays} hari ×{' '}
                                    {formatIDR(lateRatePerDay)}/hari)
                                  </span>
                                  <span className="font-mono-tabular font-semibold">
                                    +{formatIDR(card.effectiveLateFee)}
                                  </span>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E4BEBE]/80 pt-1.5 font-semibold text-[#1D1F30] dark:border-[#693232] dark:text-[#F4F2FA]">
                                  <span>
                                    {card.isOverdue
                                      ? 'Total Tagihan (Termasuk Denda Berjalan)'
                                      : 'Total Tagihan Akhir'}
                                  </span>
                                  <span className="font-mono-tabular text-sm font-bold text-[#8B2B2B] dark:text-[#F0AAAA]">
                                    {formatIDR(card.effectiveTotal)}
                                  </span>
                                </div>
                              </div>
                            ) : null}

                            {/* Footer totals + proofs + quick actions */}
                            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-xs">
                                <span>
                                  {card.effectiveLateFee > 0 ? 'Total + Denda:' : 'Total Tagihan:'}{' '}
                                  <strong
                                    className={`font-mono-tabular font-bold ${
                                      card.effectiveLateFee > 0
                                        ? 'text-[#8B2B2B] dark:text-[#F0AAAA]'
                                        : 'text-[#1D1F30] dark:text-[#F4F2FA]'
                                    }`}
                                  >
                                    {formatIDR(card.effectiveTotal)}
                                  </strong>
                                </span>
                                {(card.discountAmount || 0) > 0 ? (
                                  <span className="text-[#1D5C43] dark:text-[#9BE0C2]">
                                    Kupon {card.couponCode || 'Diskon'}:{' '}
                                    <strong className="font-mono-tabular">
                                      -{formatIDR(card.discountAmount)}
                                    </strong>
                                  </span>
                                ) : null}
                                {card.paidAmount > 0 ? (
                                  <span className="text-[#1D5C43] dark:text-[#9BE0C2]">
                                    Sudah Dibayar:{' '}
                                    <strong className="font-mono-tabular">
                                      {formatIDR(card.paidAmount)}
                                    </strong>
                                  </span>
                                ) : null}
                                {card.rentalCode && card.effectiveRemaining > 0 ? (
                                  <span className="text-[#82629C] dark:text-[#DFBCEF]">
                                    Sisa Tagihan:{' '}
                                    <strong className="font-mono-tabular">
                                      {formatIDR(card.effectiveRemaining)}
                                    </strong>
                                  </span>
                                ) : null}
                                {card.payments
                                  ?.filter((p: any) => p.proofImageUrl)
                                  .slice(0, 2)
                                  .map((p: any) => (
                                    <button
                                      key={p.id}
                                      type="button"
                                      onClick={() =>
                                        setProofPreviewModal({
                                          code: p.paymentCode,
                                          url: p.proofImageUrl,
                                        })
                                      }
                                      className="inline-flex items-center gap-1 font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                                    >
                                      <ImageIcon className="h-3.5 w-3.5" />
                                      Bukti {p.paymentCode}
                                    </button>
                                  ))}
                              </div>

                              <div className="flex flex-wrap items-center gap-2">
                                {card.canCancel && card.bookingCode ? (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={() => handleCancelBooking(card.bookingCode)}
                                  >
                                    <XCircle className="h-3.5 w-3.5 text-[#8B2B2B]" />
                                    Batalkan Pengajuan
                                  </Button>
                                ) : null}
                                {card.items.length > 0 &&
                                (card.group === 'COMPLETED' || card.group === 'CANCELLED') ? (
                                  <Button
                                    size="sm"
                                    variant="secondary"
                                    onClick={() => handleRentAgain(card.items)}
                                  >
                                    <RefreshCw className="h-3.5 w-3.5" />
                                    Sewa Lagi
                                  </Button>
                                ) : null}
                                {card.rentalCode ? (
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                      setReceiptModalData({
                                        bookingCode: card.bookingCode || undefined,
                                        rentalCode: card.rentalCode || undefined,
                                        customerName:
                                          card.customerName || appUser?.fullName || 'Pelanggan',
                                        customerPhone: card.customerPhone || undefined,
                                        organizationName: card.organizationName || undefined,
                                        startDate: card.rentalObj?.startDate || card.startDate,
                                        endDate: card.rentalObj?.endDate || card.endDate,
                                        expectedReturnDate:
                                          card.rentalObj?.expectedReturnDate ||
                                          card.returnDeadline,
                                        actualReturnDate: card.rentalObj?.actualReturnDate,
                                        paymentStatus: card.paymentStatus || 'UNPAID',
                                        subtotalAmount:
                                          card.rentalObj?.subtotalAmount ?? card.baseTotal,
                                        lateFee: card.effectiveLateFee,
                                        lateDays: card.overdueDays,
                                        lateRatePerDay,
                                        damageFee: card.rentalObj?.damageFee ?? 0,
                                        additionalCharges:
                                          card.rentalObj?.additionalCharges ?? 0,
                                        discountAmount: card.discountAmount ?? 0,
                                        couponCode: card.couponCode || undefined,
                                        estimatedDeposit: (card.items || []).reduce(
                                          (sum: number, it: any) => {
                                            const prod = products.find((p) => p.id === it.productId);
                                            return sum + (prod?.depositAmount ?? 0) * (it.quantity || 1);
                                          },
                                          0
                                        ),
                                        totalAmount: card.effectiveTotal,
                                        paidAmount: card.paidAmount,
                                        items: (card.items || []).map((it: any) => ({
                                          productName: it.productName,
                                          sku: it.sku,
                                          quantity: it.quantity,
                                          dailyRate: it.dailyRate,
                                          subtotal: it.subtotal,
                                        })),
                                        payments: card.payments || [],
                                      })
                                    }
                                  >
                                    <Printer className="h-3.5 w-3.5" />
                                    Lihat Kwitansi
                                  </Button>
                                ) : null}
                                {card.bookingCode ? (
                                  <Button
                                    size="sm"
                                    variant={card.canPay ? 'primary' : 'secondary'}
                                    onClick={() => {
                                      setTrackInput(card.bookingCode);
                                      setView('TRACKER', card.bookingCode);
                                      handleTrackBooking(card.bookingCode);
                                      window.scrollTo({ top: 0, behavior: 'smooth' });
                                    }}
                                  >
                                    {card.canPay ? 'Bayar / Upload Bukti' : 'Lihat Detail'}
                                  </Button>
                                ) : card.isOverdue ? (
                                  <a
                                    href={
                                      toWhatsAppUrl(
                                        '085848454265',
                                        `Halo Admin BUMB RENTAL, saya ingin mengonfirmasi pengembalian & pelunasan sewa ${card.rentalCode || ''}.`
                                      ) || '#'
                                    }
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#8B2B2B] px-3 text-xs font-semibold text-white hover:bg-[#732222]"
                                  >
                                    <Phone className="h-3.5 w-3.5" />
                                    Konfirmasi Pengembalian
                                  </a>
                                ) : null}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        )}

        {/* LOGGED-IN CUSTOMER ACCOUNT VIEW */}
        {view === 'ACCOUNT' && (
          <div className="w-full px-4 py-8 sm:px-6 lg:px-8 xl:px-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                  AKUN PELANGGAN
                </p>
                <h1 className="mt-1 font-display text-3xl font-semibold">
                  Profil &amp; Bantuan
                </h1>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isAuthorizedAdminUser(appUser) ? (
                  <Button size="sm" onClick={onOpenAdminWorkspace}>
                    <ShieldCheck className="h-4 w-4" />
                    Workspace Admin
                  </Button>
                ) : null}
                <Button variant="secondary" size="sm" onClick={() => setView('HISTORY')}>
                  <History className="h-4 w-4" />
                  Riwayat Sewa
                </Button>
                <Button variant="secondary" size="sm" onClick={() => setView('HOME')}>
                  Katalog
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
              <div className="mx-auto max-w-md rounded-xl border border-[#E5DFF2] bg-white p-7 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                <div>
                  <p className="text-base font-semibold">
                    Masuk untuk melihat riwayat pengajuan &amp; transaksi penyewaan Anda
                  </p>
                  <p className="mt-1 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                    Pilih mode akses Portal Pelanggan atau Workspace Admin, lalu masuk dengan
                    akun Anda.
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
                    className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]"
                  >
                    <p className="text-xs font-semibold tracking-[0.12em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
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
                    className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]"
                  >
                    <div className="flex items-center gap-2">
                      <MessageSquarePlus className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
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

                  {firebaseUser?.providerData?.some((p) => p.providerId === 'password') ? (
                    <form
                      onSubmit={handleChangePassword}
                      className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-3.5 dark:border-[#2D3049] dark:bg-[#181A2A]"
                    >
                      <p className="text-xs font-semibold tracking-[0.12em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
                        Keamanan Akun / Ubah Kata Sandi
                      </p>
                      <Input
                        type="password"
                        required
                        placeholder="Kata sandi saat ini"
                        value={passwordForm.currentPassword}
                        onChange={(e) =>
                          setPasswordForm({ ...passwordForm, currentPassword: e.target.value })
                        }
                      />
                      <Input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Kata sandi baru (minimal 8 karakter)"
                        value={passwordForm.newPassword}
                        onChange={(e) =>
                          setPasswordForm({ ...passwordForm, newPassword: e.target.value })
                        }
                      />
                      <Input
                        type="password"
                        required
                        minLength={8}
                        placeholder="Ulangi kata sandi baru"
                        value={passwordForm.confirmPassword}
                        onChange={(e) =>
                          setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })
                        }
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        size="sm"
                        className="w-full"
                        disabled={updatingPassword}
                      >
                        {updatingPassword ? 'Menyimpan...' : 'Perbarui kata sandi'}
                      </Button>
                    </form>
                  ) : null}
                </div>

                {/* Ringkasan Aktivitas + Riwayat Laporan & Keluhan */}
                <div className="lg:col-span-7 space-y-6">
                  <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-2">
                        <ClipboardList className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                        <h2 className="text-sm font-semibold">Ringkasan Aktivitas Akun</h2>
                      </div>
                      <Button size="sm" onClick={() => setView('HISTORY')}>
                        Buka Riwayat Sewa Lengkap →
                      </Button>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div className="rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-3 dark:border-[#2D3049] dark:bg-[#212438]">
                        <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          Total Pengajuan
                        </p>
                        <p className="mt-0.5 font-mono-tabular text-xl font-bold">
                          {myData?.bookings?.length ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-3 dark:border-[#2D3049] dark:bg-[#212438]">
                        <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          Transaksi Sewa
                        </p>
                        <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[#4A497A] dark:text-[#B9B4F4]">
                          {myData?.rentals?.length ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-3 dark:border-[#2D3049] dark:bg-[#212438]">
                        <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          Perlu Pembayaran
                        </p>
                        <p className="mt-0.5 font-mono-tabular text-xl font-bold text-[#82629C] dark:text-[#DFBCEF]">
                          {
                            (myData?.rentals || []).filter(
                              (r) =>
                                r.status !== 'CANCELLED' &&
                                Math.max(0, r.totalAmount - r.paidAmount) > 0
                            ).length
                          }
                        </p>
                      </div>
                      <div className="rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/70 p-3 dark:border-[#2D3049] dark:bg-[#212438]">
                        <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          Tiket Keluhan
                        </p>
                        <p className="mt-0.5 font-mono-tabular text-xl font-bold">
                          {myData?.complaints?.length ?? 0}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 border-t border-[#E5DFF2] pt-3 text-xs dark:border-[#2D3049]">
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() => setView('TRACKER')}
                      >
                        Lacak &amp; Bayar Kode Penyewaan
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setView('BOOKING_FORM')}
                      >
                        Ajukan Penyewaan Baru
                      </Button>
                    </div>
                  </div>

                  <div className="rounded-xl border border-[#E5DFF2] bg-white p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <PackageCheck className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                        <h2 className="text-sm font-semibold">
                          Riwayat Laporan &amp; Keluhan Anda
                        </h2>
                      </div>
                      <span className="font-mono-tabular text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        {myData?.complaints?.length ?? 0} tiket
                      </span>
                    </div>

                    {loadingAccount ? (
                      <p className="text-xs text-[#6C6B84]">Memuat laporan keluhan...</p>
                    ) : !myData?.complaints?.length ? (
                      <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        Belum ada laporan atau kendala yang Anda kirim. Gunakan formulir di
                        sebelah kiri bila membutuhkan bantuan Tim BUMB RENTAL.
                      </p>
                    ) : (
                      <div className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                        {myData.complaints.map((c: any) => {
                          const cst = getComplaintStatusPresentation(c.status);
                          return (
                            <div key={c.id} className="py-3.5 space-y-2 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-tabular font-bold text-[#1D1F30] dark:text-[#F4F2FA]">
                                    {c.complaintCode}
                                  </span>
                                  <span className="text-[#6C6B84] dark:text-[#9190AB]">
                                    · Prioritas {getComplaintPriorityLabel(c.priority)}
                                  </span>
                                </div>
                                <span
                                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${cst.classes}`}
                                >
                                  {cst.label}
                                </span>
                              </div>
                              <p className="text-sm font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                                {c.subject}
                              </p>
                              <p className="leading-relaxed text-[#4D4C66] dark:text-[#C2C0D6]">
                                {c.description}
                              </p>
                              {c.resolutionNotes ? (
                                <div className="rounded-lg border border-[#D5CCF0] bg-[#EFE8FB]/45 p-3 dark:border-[#3C4063] dark:bg-[#1F213B]">
                                  <p className="font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                                    Tindak Lanjut Tim BUMB RENTAL:
                                  </p>
                                  <p className="mt-0.5 text-[#1D1F30] dark:text-[#F4F2FA]">
                                    {c.resolutionNotes}
                                  </p>
                                </div>
                              ) : null}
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

      {/* Shopee-inspired Sticky Quick Rental Bar when items are selected */}
      {cart.length > 0 && (view === 'HOME' || view === 'DETAIL') ? (
        <div className="sticky bottom-3 z-30 w-full px-4 sm:px-6 lg:px-8 xl:px-10 pointer-events-none">
          <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-[#4A497A]/35 bg-[#1D1F30] px-4 py-2.5 text-white shadow-lg dark:border-[#8E89E6]/45 dark:bg-[#1F213B]">
            <div className="flex items-center gap-3 text-xs sm:text-sm">
              <ShoppingBag className="h-4 w-4 text-[#B9B4F4] shrink-0" />
              <div>
                <p className="font-semibold">
                  {cart.reduce((a, b) => a + b.quantity, 0)} unit dipilih ({cart.length} jenis)
                </p>
                <p className="text-[11px] text-[#C2C0D6] font-mono-tabular">
                  Estimasi {Math.max(1, draftDays)} hari: {formatIDR(draftNetTotal)}
                  {couponDiscount > 0 ? ` (hemat ${formatIDR(couponDiscount)})` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => setCartDrawerOpen(true)}
              >
                Lihat Keranjang
              </Button>
              <Button
                size="sm"
                variant="primary"
                onClick={() => {
                  setView('BOOKING_FORM');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
              >
                Ajukan Sewa →
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {/* FOOTER */}
      <footer className="mt-6 border-t border-[#E5DFF2] bg-[#FAF7FD]/85 backdrop-blur-sm py-8 dark:border-[#2D3049] dark:bg-[#161827]">
        <div className="flex w-full flex-col sm:flex-row items-center justify-between gap-4 px-4 text-xs text-[#6C6B84] sm:px-6 lg:px-10 xl:px-12 dark:text-[#9190AB]">
          <div className="flex items-center gap-2.5">
            <span className="font-display text-base font-semibold tracking-[0.04em] text-[#1D1F30] dark:text-[#F4F2FA]">
              BUMB RENTAL
            </span>
            <span aria-hidden="true">·</span>
            <span>Semarang &amp; Sekitarnya</span>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => scrollToSection('cara-sewa-section')}
              className="hover:text-[#1D1F30] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F4F2FA]"
            >
              Cara Sewa
            </button>
            <button
              type="button"
              onClick={() => scrollToSection('faq-section')}
              className="hover:text-[#1D1F30] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F4F2FA]"
            >
              FAQ
            </button>
            <button
              type="button"
              onClick={() => {
                setView('SOP');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="hover:text-[#1D1F30] hover:underline whitespace-nowrap shrink-0 cursor-pointer dark:hover:text-[#F4F2FA]"
            >
              SOP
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
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              BUMB RENTAL / AKSES
            </p>
            <DialogTitle>
              {appUser ? `Halo, ${appUser.fullName}` : 'Masuk atau Ajukan Penyewaan'}
            </DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-3">
            {appUser ? (
              <>
                <div className="rounded-lg border border-[#E5DFF2] bg-[#F6F2FC] p-3.5 text-xs space-y-1 dark:border-[#2D3049] dark:bg-[#212438]">
                  <p className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                    {appUser.email}
                  </p>
                  <p className="text-[#4D4C66] dark:text-[#C2C0D6]">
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
                  <ShieldCheck className="h-4 w-4 text-[#7A639B]" />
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
                <div className="space-y-2 border-t border-[#E5DFF2] pt-3 dark:border-[#2D3049]">
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => {
                      setAuthDialogOpen(false);
                      setView('TRACKER');
                    }}
                  >
                    Lacak &amp; bayar kode penyewaan (BR-XXXXXX)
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

      <Dialog
        open={Boolean(proofPreviewModal)}
        onOpenChange={(open) => {
          if (!open) setProofPreviewModal(null);
        }}
      >
        <DialogContent className="max-w-lg p-5">
          <DialogHeader>
            <DialogTitle>Bukti Pembayaran {proofPreviewModal?.code}</DialogTitle>
          </DialogHeader>
          {proofPreviewModal ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-[#E5DFF2] bg-[#F8F5FC] p-2 dark:border-[#2D3049] dark:bg-[#151726]">
              <img
                src={proofPreviewModal.url}
                alt={`Bukti pembayaran ${proofPreviewModal.code}`}
                className="mx-auto max-h-[70vh] w-auto rounded object-contain"
              />
            </div>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Interactive Keranjang Sewa Drawer Modal */}
      <Dialog open={cartDrawerOpen} onOpenChange={setCartDrawerOpen}>
        <DialogContent className="max-w-lg p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader className="pr-8">
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              KERANJANG SEWA ({cart.reduce((a, b) => a + b.quantity, 0)} UNIT)
            </p>
            <DialogTitle className="mt-0.5">Daftar Perlengkapan Dipilih</DialogTitle>
          </DialogHeader>

          <div className="mt-4 space-y-4">
            <div className="grid grid-cols-2 gap-3 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC] p-3 dark:border-[#2D3049] dark:bg-[#212438]">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#4D4C66] dark:text-[#C2C0D6]">
                  Tanggal Mulai
                </label>
                <Input
                  type="date"
                  value={startDate}
                  min={todayStr}
                  onChange={(e) => handleStartDateChange(e.target.value)}
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-[#4D4C66] dark:text-[#C2C0D6]">
                  Tanggal Kembali
                </label>
                <Input
                  type="date"
                  value={endDate}
                  min={startDate}
                  onChange={(e) => handleEndDateChange(e.target.value)}
                />
              </div>
            </div>

            {cart.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#DCD6EC] p-8 text-center space-y-3 dark:border-[#323654]">
                <ShoppingBag className="mx-auto h-7 w-7 text-[#6C6B84]" />
                <p className="text-sm font-semibold">Keranjang sewa masih kosong</p>
                <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                  Tambahkan kostum, busana, properti, atau lighting dari katalog terlebih dahulu.
                </p>
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    setCartDrawerOpen(false);
                    scrollToSection('katalog-section');
                  }}
                >
                  Lihat Katalog
                </Button>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-[#E5DFF2] rounded-xl border border-[#E5DFF2] px-3.5 dark:divide-[#2D3049] dark:border-[#2D3049]">
                  {cart.map((item) => {
                    const maxStock = item.product.inventory?.availableQuantity ?? item.quantity;
                    return (
                      <li
                        key={item.product.id}
                        className="flex items-center gap-3 py-3 text-xs"
                      >
                        {item.product.imageUrl ? (
                          <img
                            src={item.product.imageUrl}
                            alt={item.product.name}
                            referrerPolicy="no-referrer"
                            className="h-12 w-12 shrink-0 rounded-lg border border-[#E5DFF2] object-cover dark:border-[#2D3049]"
                          />
                        ) : (
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-[#E5DFF2] bg-[#EFE8FB] text-[10px] font-bold text-[#4A497A] dark:border-[#2D3049] dark:bg-[#1F213B] dark:text-[#B9B4F4]">
                            {item.product.sku}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                            {item.product.name}
                          </p>
                          <p className="font-mono-tabular text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                            {formatIDR(item.product.dailyRate)}/hari · Stok {maxStock}
                          </p>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Kurangi"
                            onClick={() => updateCartQty(item.product.id, item.quantity - 1)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#DCD6EC] hover:bg-[#F1ECF9] cursor-pointer dark:border-[#323654] dark:hover:bg-[#212438]"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="w-6 text-center font-mono-tabular font-bold">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            aria-label="Tambah"
                            disabled={item.quantity >= maxStock}
                            onClick={() => updateCartQty(item.product.id, item.quantity + 1)}
                            className="flex h-7 w-7 items-center justify-center rounded border border-[#DCD6EC] hover:bg-[#F1ECF9] disabled:opacity-40 cursor-pointer dark:border-[#323654] dark:hover:bg-[#212438]"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            aria-label="Hapus item"
                            onClick={() => updateCartQty(item.product.id, 0)}
                            className="ml-1 p-1 text-[#8B2B2B] hover:opacity-80 cursor-pointer dark:text-[#F0AAAA]"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="space-y-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="w-full"
                    disabled={checkingFormAvail}
                    onClick={handleCheckFormCartAvailability}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {checkingFormAvail
                      ? 'Memeriksa ketersediaan...'
                      : 'Cek Ketersediaan Tanggal'}
                  </Button>
                  {formAvailNotice ? (
                    <div
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        formAvailNotice.ok
                          ? 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]'
                          : 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                      }`}
                    >
                      {formAvailNotice.message}
                    </div>
                  ) : null}
                </div>

                {/* Coupon / Discount Code in Cart Drawer */}
                <div className="rounded-lg border border-[#E5DFF2] bg-white p-3 space-y-2 dark:border-[#2D3049] dark:bg-[#181A2A]">
                  <label
                    htmlFor="drawer-coupon-input"
                    className="flex items-center gap-1.5 text-[11px] font-semibold text-[#4D4C66] dark:text-[#C2C0D6]"
                  >
                    <TicketPercent className="h-3.5 w-3.5 text-[#4A497A] dark:text-[#B9B4F4]" />
                    Kupon Komunitas / Diskon Sesama Teater
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      id="drawer-coupon-input"
                      value={couponInput}
                      disabled={Boolean(appliedCoupon)}
                      onChange={(e) => {
                        setCouponInput(
                          e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, '')
                        );
                        if (couponError) setCouponError(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          if (!appliedCoupon) void handleApplyCoupon();
                        }
                      }}
                      placeholder="Masukkan kode kupon"
                      className="h-8 text-xs font-mono-tabular uppercase"
                    />
                    {appliedCoupon ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        onClick={handleRemoveCoupon}
                        className="shrink-0"
                      >
                        <X className="h-3.5 w-3.5" />
                        Hapus
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={validatingCoupon || !couponInput.trim()}
                        onClick={() => void handleApplyCoupon()}
                        className="shrink-0"
                      >
                        {validatingCoupon ? 'Cek...' : 'Pakai'}
                      </Button>
                    )}
                  </div>
                  {appliedCoupon ? (
                    <p className="text-[11px] font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                      ✓ {appliedCoupon.code} diterapkan (-{formatIDR(couponDiscount)})
                    </p>
                  ) : (
                    <p className="text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                      Coba:{' '}
                      <button
                        type="button"
                        onClick={() => void handleApplyCoupon('TEATERKAWAN')}
                        className="font-mono-tabular font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                      >
                        TEATERKAWAN
                      </button>
                      {' · '}
                      <button
                        type="button"
                        onClick={() => void handleApplyCoupon('PENTASKAMPUS')}
                        className="font-mono-tabular font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                      >
                        PENTASKAMPUS
                      </button>
                    </p>
                  )}
                  {couponError ? (
                    <p className="text-[11px] font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                      {couponError}
                    </p>
                  ) : null}
                </div>

                <div className="rounded-lg border border-[#E5DFF2] bg-[#F8F5FC] p-3.5 space-y-1.5 text-xs dark:border-[#2D3049] dark:bg-[#212438]">
                  <div className="flex justify-between text-[#4D4C66] dark:text-[#C2C0D6]">
                    <span>Durasi sewa</span>
                    <span className="font-mono-tabular font-semibold">
                      {Math.max(1, draftDays)} hari
                    </span>
                  </div>
                  {couponDiscount > 0 ? (
                    <>
                      <div className="flex justify-between text-[#6C6B84] dark:text-[#9190AB]">
                        <span>Subtotal sewa awal</span>
                        <span className="font-mono-tabular">{formatIDR(draftTotal)}</span>
                      </div>
                      <div className="flex justify-between text-[#1D5C43] dark:text-[#9BE0C2]">
                        <span>Diskon kupon ({appliedCoupon?.code})</span>
                        <span className="font-mono-tabular font-semibold">
                          -{formatIDR(couponDiscount)}
                        </span>
                      </div>
                    </>
                  ) : null}
                  {draftDeposit > 0 ? (
                    <div className="flex justify-between text-[#66457F] dark:text-[#DFBCEF]">
                      <span>Estimasi jaminan (refundable)</span>
                      <span className="font-mono-tabular font-semibold">
                        {formatIDR(draftDeposit)}
                      </span>
                    </div>
                  ) : null}
                  <div className="flex justify-between text-sm font-bold pt-1 border-t border-[#E5DFF2] dark:border-[#2D3049]">
                    <span>Estimasi Total Biaya</span>
                    <span className="font-mono-tabular text-[#4A497A] dark:text-[#B9B4F4]">
                      {formatIDR(draftNetTotal)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => {
                      setCart([]);
                      setFormAvailNotice(null);
                    }}
                  >
                    Kosongkan
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const days = Math.max(1, draftDays);
                      const minDp = Math.ceil(
                        (draftNetTotal * (policy?.minDpPercent ?? 50)) / 100
                      );
                      const lines = [
                        '*ESTIMASI SEWA — BUMB RENTAL*',
                        `Tanggal: ${formatDateID(startDate)} s/d ${formatDateID(endDate)} (${days} hari)`,
                        '',
                        ...cart.map(
                          (c, idx) =>
                            `${idx + 1}. ${c.product.name} (${c.quantity}×) — ${formatIDR(
                              c.product.dailyRate * c.quantity * days
                            )}`
                        ),
                        '',
                        couponDiscount > 0
                          ? `Subtotal Awal: ${formatIDR(draftTotal)}`
                          : null,
                        couponDiscount > 0
                          ? `Diskon Kupon (${appliedCoupon?.code}): -${formatIDR(couponDiscount)}`
                          : null,
                        `Total Biaya Sewa: ${formatIDR(draftNetTotal)}`,
                        `Estimasi DP (${policy?.minDpPercent ?? 50}%): ${formatIDR(minDp)}`,
                        draftDeposit > 0
                          ? `Estimasi Jaminan (Refundable): ${formatIDR(draftDeposit)}`
                          : null,
                      ]
                        .filter((l): l is string => l !== null)
                        .join('\n');
                      void handleCopyText(lines, 'cart-estimate');
                    }}
                  >
                    {copiedToken === 'cart-estimate' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-[#1D5C43]" />
                        Tersalin
                      </>
                    ) : (
                      <>
                        <Share2 className="h-3.5 w-3.5" />
                        Salin Estimasi
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    className="flex-1"
                    onClick={() => {
                      setCartDrawerOpen(false);
                      setView('BOOKING_FORM');
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                  >
                    Lanjut Isi Formulir Sewa →
                  </Button>
                </div>
              </>
            )}
          </div>
        </DialogContent>
      </Dialog>

      <RentalReceiptModal
        open={Boolean(receiptModalData)}
        onClose={() => setReceiptModalData(null)}
        receipt={receiptModalData}
      />
    </div>
  );
}
