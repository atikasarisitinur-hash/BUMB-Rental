import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckSquare,
  ChevronDown,
  Download,
  MessageCircle,
  PackageCheck,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  addDaysWIB,
  computeDaysInclusive,
  downloadCsv,
  formatDateID,
  formatIDR,
  getPaymentStatusPresentation,
  getRentalStatusPresentation,
  getTodayWIB,
  toWhatsAppUrl,
} from '../../lib/utils.ts';
import type { DiscountCoupon, RentalPolicy } from '../../types/bumb.ts';
import {
  RentalReceiptModal,
  type RentalReceiptData,
} from '../common/RentalReceiptModal.tsx';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

function diffDaysOverdue(expectedReturnDate: string, receivedDate: string): number {
  const exp = new Date(`${expectedReturnDate.slice(0, 10)}T00:00:00Z`);
  const rec = new Date(`${receivedDate.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(exp.getTime()) || Number.isNaN(rec.getTime())) return 0;
  return Math.max(0, Math.round((rec.getTime() - exp.getTime()) / 86400000));
}

interface AdminRentalsViewProps {
  defaultTab?: 'active' | 'returns' | 'history';
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
}

export function AdminRentalsView({
  defaultTab = 'active',
  externalSearch,
  onFeedback,
}: AdminRentalsViewProps) {
  const [rentals, setRentals] = React.useState<any[]>([]);
  const [customers, setCustomers] = React.useState<any[]>([]);
  const [products, setProducts] = React.useState<any[]>([]);
  const [policy, setPolicy] = React.useState<RentalPolicy | null>(null);
  const [coupons, setCoupons] = React.useState<DiscountCoupon[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'active' | 'returns' | 'history'>(defaultTab);
  const [search, setSearch] = React.useState(externalSearch || '');

  React.useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);

  // Return Inspection View (Figma Page 9)
  const [inspectingRental, setInspectingRental] = React.useState<any | null>(null);
  const [checklist, setChecklist] = React.useState({
    qtyMatchesHandover: true,
    accessoriesComplete: true,
    goodPhysicalCondition: true,
    hasDamage: false,
    hasMissingItems: false,
  });
  const [physicalCondition, setPhysicalCondition] = React.useState('BAIK');
  const [availabilityStatus, setAvailabilityStatus] = React.useState('TERSEDIA');
  const [receivedDate, setReceivedDate] = React.useState(getTodayWIB());
  const [lateFee, setLateFee] = React.useState(0);
  const [damageFee, setDamageFee] = React.useState(0);
  const [returnNotes, setReturnNotes] = React.useState('');
  const [savingReturn, setSavingReturn] = React.useState(false);

  // Receipt modal
  const [receiptModalData, setReceiptModalData] =
    React.useState<RentalReceiptData | null>(null);

  // Direct Rental Modal (multi-item searchable cart)
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newRental, setNewRental] = React.useState({
    customerId: '',
    startDate: getTodayWIB(),
    endDate: addDaysWIB(2),
    handoverImmediately: true,
    notes: '',
    couponCode: '',
    manualDiscountAmount: '',
  });
  const [rentalCart, setRentalCart] = React.useState<
    Array<{ product: any; quantity: number }>
  >([]);
  const [pickerOpen, setPickerOpen] = React.useState(false);
  const [pickerQuery, setPickerQuery] = React.useState('');
  const [creatingRental, setCreatingRental] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, cRes, pRes, sRes, cpRes] = await Promise.all([
        apiFetch<{ rentals: any[] }>('/api/admin/rentals'),
        apiFetch<{ customers: any[] }>('/api/admin/customers'),
        apiFetch<{ products: any[] }>('/api/admin/products'),
        apiFetch<{ policy: RentalPolicy | null }>('/api/sop').catch(() => ({ policy: null })),
        apiFetch<{ coupons: DiscountCoupon[] }>('/api/admin/coupons').catch(() => ({ coupons: [] })),
      ]);
      setRentals(rRes.rentals);
      setCustomers(cRes.customers);
      setProducts(pRes.products);
      if (sRes.policy) setPolicy(sRes.policy);
      setCoupons(cpRes.coupons || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const handleHandover = async (rental: any) => {
    try {
      await apiFetch(`/api/admin/rentals/${rental.id}/handover`, {
        method: 'POST',
        body: JSON.stringify({
          handoverNotes: 'Serah terima fisik diverifikasi oleh petugas.',
        }),
      });
      await loadData();
      onFeedback({
        open: true,
        kicker: 'RENTAL / SERAH TERIMA',
        title: `Rental ${rental.rentalCode} kini aktif`,
        description:
          'Stok tersedia telah dikurangi dan tercatat sebagai Sedang disewa.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'RENTAL / GAGAL',
        title: 'Serah terima gagal',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const openInspection = (rental: any) => {
    const today = getTodayWIB();
    const lateDays = diffDaysOverdue(rental.expectedReturnDate, today);
    const rate = policy?.lateFeePerDay ?? 25000;
    setInspectingRental(rental);
    setChecklist({
      qtyMatchesHandover: true,
      accessoriesComplete: true,
      goodPhysicalCondition: true,
      hasDamage: false,
      hasMissingItems: false,
    });
    setPhysicalCondition('BAIK');
    setAvailabilityStatus('TERSEDIA');
    setReceivedDate(today);
    setLateFee(lateDays * rate);
    setDamageFee(0);
    setReturnNotes('');
  };

  const submitInspection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inspectingRental) return;
    setSavingReturn(true);
    try {
      await apiFetch(`/api/admin/rentals/${inspectingRental.id}/return`, {
        method: 'POST',
        body: JSON.stringify({
          checklist,
          physicalCondition,
          availabilityStatus,
          receivedDate,
          lateFee,
          damageFee,
          returnNotes,
        }),
      });
      setInspectingRental(null);
      await loadData();
      onFeedback({
        open: true,
        kicker: 'PENGEMBALIAN / TERSIMPAN',
        title: 'Pemeriksaan pengembalian disimpan',
        description:
          'Kondisi fisik, status ketersediaan inventaris, dan rincian transaksi telah diperbarui.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'PENGEMBALIAN / GAGAL',
        title: 'Gagal menyimpan pemeriksaan',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setSavingReturn(false);
    }
  };

  const isProductAvailableForDirectRental = (p: any) => {
    const avail = p.inventory?.availableQuantity ?? 0;
    const status = p.inventory?.availabilityStatus;
    return (
      p.isActive &&
      avail > 0 &&
      status !== 'TIDAK_TERSEDIA' &&
      status !== 'PERLU_PERAWATAN'
    );
  };

  const addProductToRentalCart = (p: any) => {
    const maxAvail = Math.max(0, p.inventory?.availableQuantity ?? 0);
    if (!isProductAvailableForDirectRental(p) || maxAvail <= 0) return;
    setRentalCart((prev) => {
      const idx = prev.findIndex((item) => item.product.id === p.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = {
          ...next[idx],
          quantity: Math.min(maxAvail, next[idx].quantity + 1),
        };
        return next;
      }
      return [...prev, { product: p, quantity: 1 }];
    });
  };

  const updateRentalCartQty = (productId: number, qty: number) => {
    if (qty <= 0) {
      setRentalCart((prev) => prev.filter((item) => item.product.id !== productId));
      return;
    }
    setRentalCart((prev) =>
      prev.map((item) => {
        if (item.product.id !== productId) return item;
        const maxAvail = Math.max(1, item.product.inventory?.availableQuantity ?? 1);
        return { ...item, quantity: Math.min(maxAvail, qty) };
      })
    );
  };

  const submitCreateRental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRental.customerId || rentalCart.length === 0) return;
    setCreatingRental(true);
    try {
      await apiFetch('/api/admin/rentals', {
        method: 'POST',
        body: JSON.stringify({
          customerId: Number(newRental.customerId),
          startDate: newRental.startDate,
          endDate: newRental.endDate,
          handoverImmediately: newRental.handoverImmediately,
          notes: newRental.notes,
          couponCode: newRental.couponCode.trim() || undefined,
          manualDiscountAmount:
            !newRental.couponCode.trim() && Number(newRental.manualDiscountAmount) > 0
              ? Number(newRental.manualDiscountAmount)
              : undefined,
          items: rentalCart.map((item) => ({
            productId: Number(item.product.id),
            quantity: Math.max(1, Number(item.quantity)),
          })),
        }),
      });
      setCreateOpen(false);
      setRentalCart([]);
      setNewRental({
        customerId: '',
        startDate: getTodayWIB(),
        endDate: addDaysWIB(2),
        handoverImmediately: true,
        notes: '',
        couponCode: '',
        manualDiscountAmount: '',
      });
      setPickerQuery('');
      setPickerOpen(false);
      await loadData();
      onFeedback({
        open: true,
        kicker: 'RENTAL / TERSIMPAN',
        title: 'Transaksi penyewaan dibuat',
        description:
          'Transaksi penyewaan baru berhasil dicatat dan lolos validasi bentrok tanggal.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'RENTAL / KONFLIK',
        title: 'Gagal membuat transaksi rental',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setCreatingRental(false);
    }
  };

  // PAGE 9 — RETURN INSPECTION VIEW
  if (inspectingRental) {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              ERP / Pemeriksaan Pengembalian
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Inspeksi aset{' '}
              <span className="font-mono-tabular text-2xl">
                {inspectingRental.rentalCode}
              </span>
            </h1>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => setInspectingRental(null)}
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke daftar rental
          </Button>
        </div>

        <form onSubmit={submitInspection} className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: Kelengkapan & Kondisi */}
          <div className="lg:col-span-6 rounded-xl border border-[#E5DFF2] bg-white/95 p-6 space-y-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
              <h2 className="text-base font-semibold">Kelengkapan &amp; kondisi</h2>
            </div>

            <div className="rounded-lg bg-[#F6F2FC] p-3.5 text-xs space-y-1 dark:bg-[#212438]">
              <p className="font-semibold">
                Pelanggan: {inspectingRental.customer?.fullName}
              </p>
              <p className="text-[#4D4C66] dark:text-[#C2C0D6]">
                Item:{' '}
                {inspectingRental.items
                  ?.map((i: any) => `${i.productName} (×${i.quantity})`)
                  .join(', ')}
              </p>
            </div>

            <div className="space-y-3 text-sm">
              {[
                {
                  key: 'qtyMatchesHandover',
                  label: 'Jumlah sesuai catatan serah terima',
                },
                {
                  key: 'accessoriesComplete',
                  label: 'Seluruh kelengkapan & aksesori kembali',
                },
                { key: 'goodPhysicalCondition', label: 'Kondisi fisik baik & layak' },
                { key: 'hasDamage', label: 'Ada kerusakan memerlukan perbaikan' },
                { key: 'hasMissingItems', label: 'Ada item atau komponen hilang' },
              ].map((item) => (
                <label
                  key={item.key}
                  className="flex items-center gap-3 rounded-lg border border-[#E5DFF2] p-3 cursor-pointer hover:bg-[#F6F2FC]/60 dark:border-[#2D3049] dark:hover:bg-[#212438]/60"
                >
                  <input
                    type="checkbox"
                    checked={(checklist as any)[item.key]}
                    onChange={(e) => {
                      const val = e.target.checked;
                      setChecklist((prev) => ({ ...prev, [item.key]: val }));
                      if (item.key === 'hasDamage' && val) {
                        setPhysicalCondition('PERLU_PERBAIKAN');
                        setAvailabilityStatus('PERLU_PERAWATAN');
                      }
                    }}
                    className="h-4 w-4 accent-[#4A497A] dark:accent-[#8E89E6]"
                  />
                  <span>{item.label}</span>
                </label>
              ))}
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-semibold">
                Catatan pemeriksaan
              </label>
              <Textarea
                value={returnNotes}
                onChange={(e) => setReturnNotes(e.target.value)}
                placeholder="Catat detail keausan, noda kostum, atau komponen yang perlu diganti..."
              />
            </div>
          </div>

          {/* Right: Update Inventaris (Separated Condition vs Availability) */}
          <div className="lg:col-span-6 rounded-xl border border-[#E5DFF2] bg-white/95 p-6 space-y-5 flex flex-col justify-between dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="space-y-5">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-[#7A639B] dark:text-[#DFBCEF]" />
                <h2 className="text-base font-semibold">Update inventaris &amp; denda</h2>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-[#4D4C66] uppercase dark:text-[#C2C0D6]">
                  Kondisi Fisik (Terpisah dari Ketersediaan)
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'BAIK', label: 'Baik' },
                    { val: 'PERLU_PERBAIKAN', label: 'Perlu perbaikan' },
                    { val: 'BELUM_DIPERIKSA', label: 'Belum diperiksa' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setPhysicalCondition(opt.val)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        physicalCondition === opt.val
                          ? 'border-[#4A497A] bg-[#EFE8FB] text-[#1D1F30] dark:border-[#8E89E6] dark:bg-[#1F213B] dark:text-[#F4F2FA]'
                          : 'border-[#E5DFF2] hover:bg-[#F6F2FC] dark:border-[#2D3049] dark:hover:bg-[#212438]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-[#4D4C66] uppercase dark:text-[#C2C0D6]">
                  Ketersediaan Aset
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { val: 'TERSEDIA', label: 'Tersedia' },
                    { val: 'PERLU_PERAWATAN', label: 'Perlu perawatan' },
                    { val: 'TIDAK_TERSEDIA', label: 'Tidak tersedia' },
                  ].map((opt) => (
                    <button
                      key={opt.val}
                      type="button"
                      onClick={() => setAvailabilityStatus(opt.val)}
                      className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                        availabilityStatus === opt.val
                          ? 'border-[#4A497A] bg-[#EFE8FB] text-[#1D1F30] dark:border-[#8E89E6] dark:bg-[#1F213B] dark:text-[#F4F2FA]'
                          : 'border-[#E5DFF2] hover:bg-[#F6F2FC] dark:border-[#2D3049] dark:hover:bg-[#212438]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Tanggal diterima
                  </label>
                  <Input
                    type="date"
                    value={receivedDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setReceivedDate(val);
                      const lateDays = diffDaysOverdue(
                        inspectingRental.expectedReturnDate,
                        val
                      );
                      setLateFee(lateDays * (policy?.lateFeePerDay ?? 25000));
                    }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Denda telat (Rp)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={lateFee}
                    onChange={(e) => setLateFee(Math.max(0, Number(e.target.value)))}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-semibold">
                    Biaya rusak (Rp)
                  </label>
                  <Input
                    type="number"
                    min={0}
                    value={damageFee}
                    onChange={(e) => setDamageFee(Math.max(0, Number(e.target.value)))}
                  />
                </div>
              </div>

              <div className="rounded-lg bg-[#F1ECF9] p-3 text-xs text-[#4D4C66] space-y-1 dark:bg-[#212438] dark:text-[#C2C0D6]">
                <p className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
                  Acuan SOP Aktif ({formatIDR(policy?.lateFeePerDay ?? 25000)}/hari telat)
                </p>
                <p>
                  Batas kembali jadwal: {formatDateID(inspectingRental.expectedReturnDate)} ·{' '}
                  {diffDaysOverdue(inspectingRental.expectedReturnDate, receivedDate) > 0
                    ? `Terlambat ${diffDaysOverdue(
                        inspectingRental.expectedReturnDate,
                        receivedDate
                      )} hari (saran denda otomatis terisi).`
                    : 'Tepat waktu (0 hari keterlambatan).'}
                </p>
                {policy?.damagePolicyText ? <p>{policy.damagePolicyText}</p> : null}
              </div>
            </div>

            <div className="space-y-2.5 border-t border-[#E5DFF2] pt-4 dark:border-[#2D3049]">
              <Button type="submit" className="w-full" size="lg" disabled={savingReturn}>
                {savingReturn ? 'Menyimpan pemeriksaan...' : 'Simpan hasil pemeriksaan'}
              </Button>
            </div>
          </div>
        </form>
      </div>
    );
  }

  const filtered = rentals.filter((r) => {
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      r.rentalCode.toLowerCase().includes(q) ||
      (r.customer?.fullName || '').toLowerCase().includes(q);
    if (!matchSearch) return false;

    if (tab === 'active') {
      return r.effectiveStatus === 'CONFIRMED' || r.effectiveStatus === 'ONGOING' || r.effectiveStatus === 'OVERDUE';
    }
    if (tab === 'returns') {
      return r.effectiveStatus === 'ONGOING' || r.effectiveStatus === 'OVERDUE';
    }
    return r.effectiveStatus === 'COMPLETED' || r.effectiveStatus === 'CANCELLED';
  });

  const handleExportCsv = () => {
    const headers = [
      'Kode Rental',
      'Pelanggan',
      'No HP',
      'Organisasi',
      'Perlengkapan',
      'Tanggal Mulai',
      'Batas Kembali',
      'Kembali Aktual',
      'Status Rental',
      'Status Bayar',
      'Total Tagihan (IDR)',
      'Terbayar (IDR)',
      'Sisa Tagihan (IDR)',
    ];
    const rows = filtered.map((r) => [
      r.rentalCode,
      r.customer?.fullName || '',
      r.customer?.phone || '',
      r.customer?.organizationName || '',
      (r.items || []).map((i: any) => `${i.productName} (x${i.quantity})`).join('; '),
      r.startDate,
      r.expectedReturnDate,
      r.actualReturnDate || '',
      getRentalStatusPresentation(r.effectiveStatus).label,
      getPaymentStatusPresentation(r.paymentStatus).label,
      r.totalAmount || 0,
      r.paidAmount || 0,
      Math.max(0, (r.totalAmount || 0) - (r.paidAmount || 0)),
    ]);
    downloadCsv(`transaksi-rental-bumb-${getTodayWIB()}.csv`, headers, rows);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            ERP / Rental &amp; Pengembalian
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            {tab === 'returns' ? 'Jadwal & Pemeriksaan Kembali' : 'Rental aktif & riwayat'}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportCsv}
            disabled={filtered.length === 0}
          >
            <Download className="h-3.5 w-3.5" />
            Ekspor CSV
          </Button>
          <Button onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" />
            Transaksi Sewa Baru
          </Button>
        </div>
      </div>

      {/* Explicit Business Rule Banner */}
      <div className="flex items-start gap-3 rounded-xl border border-[#D5CCF0] bg-[#EFE8FB]/70 px-4 py-3 text-xs text-[#1D1F30] dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#F4F2FA]">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#4A497A] dark:text-[#B9B4F4]" />
        <span>
          <span className="font-semibold">Aturan alur status:</span> Penyewaan yang disetujui
          berstatus <span className="font-semibold">Terkonfirmasi</span> dan belum dihitung
          sebagai sewa aktif sampai staf mencatat{' '}
          <span className="font-semibold">serah terima fisik</span>.
        </span>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white/95 p-1 dark:border-[#2D3049] dark:bg-[#181A2A]">
          {[
            { key: 'active', label: 'Rental aktif & serah terima' },
            { key: 'returns', label: 'Jadwal kembali' },
            { key: 'history', label: 'Riwayat selesai' },
          ].map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key as any)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.key
                  ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                  : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari RN-XXXX atau pelanggan..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
              <tr>
                <th className="px-5 py-3">Kode</th>
                <th className="px-5 py-3">Pelanggan</th>
                <th className="px-5 py-3">Barang</th>
                <th className="px-5 py-3">Batas kembali</th>
                <th className="px-5 py-3 text-right">Total</th>
                <th className="px-5 py-3">Status &amp; Bayar</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Memuat transaksi rental...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Tidak ada data rental pada kategori ini.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => {
                  const rst = getRentalStatusPresentation(r.effectiveStatus);
                  const pst = getPaymentStatusPresentation(r.paymentStatus);
                  return (
                    <tr
                      key={r.id}
                      className="hover:bg-[#F6F2FC]/60 dark:hover:bg-[#212438]/60"
                    >
                      <td className="px-5 py-3.5 font-mono-tabular font-semibold whitespace-nowrap">
                        {r.rentalCode}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{r.customer?.fullName}</p>
                        <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                          {r.customer?.organizationName || r.customer?.phone}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {r.items?.map((i: any) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums whitespace-nowrap">
                        {formatDateID(r.expectedReturnDate)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold whitespace-nowrap">
                        <p>{formatIDR(r.totalAmount)}</p>
                        {(r.discountAmount || 0) > 0 ? (
                          <p className="text-[11px] font-medium text-[#1D5C43] dark:text-[#9BE0C2]">
                            {r.couponCode ? `Kupon ${r.couponCode}` : 'Diskon'}: -
                            {formatIDR(r.discountAmount)}
                          </p>
                        ) : null}
                      </td>
                      <td className="px-5 py-3.5">
                        <div className="flex flex-wrap gap-1.5">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${rst.classes}`}
                          >
                            {rst.label}
                          </span>
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${pst.classes}`}
                          >
                            {pst.label}
                          </span>
                        </div>
                        <p className="mt-1 font-mono-tabular text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          Terbayar {formatIDR(r.paidAmount ?? 0)} / {formatIDR(r.totalAmount)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                              setReceiptModalData({
                                rentalCode: r.rentalCode,
                                customerName: r.customer?.fullName || 'Pelanggan',
                                customerPhone: r.customer?.phone || undefined,
                                organizationName: r.customer?.organizationName || undefined,
                                startDate: r.startDate,
                                endDate: r.endDate,
                                expectedReturnDate: r.expectedReturnDate,
                                actualReturnDate: r.actualReturnDate,
                                paymentStatus: r.paymentStatus,
                                subtotalAmount: r.subtotalAmount ?? r.totalAmount,
                                lateFee: r.lateFee ?? 0,
                                damageFee: r.damageFee ?? 0,
                                additionalCharges: r.additionalCharges ?? 0,
                                discountAmount: r.discountAmount ?? 0,
                                couponCode: r.couponCode || undefined,
                                totalAmount: r.totalAmount,
                                paidAmount: r.paidAmount ?? 0,
                                items: (r.items || []).map((i: any) => ({
                                  productName: i.productName,
                                  sku: i.sku,
                                  quantity: i.quantity,
                                  dailyRate: i.dailyRate,
                                  subtotal: i.subtotal,
                                })),
                              })
                            }
                          >
                            <Printer className="h-3.5 w-3.5" />
                            Kwitansi
                          </Button>
                          {(() => {
                            if (
                              r.effectiveStatus !== 'CONFIRMED' &&
                              r.effectiveStatus !== 'ONGOING' &&
                              r.effectiveStatus !== 'OVERDUE'
                            ) {
                              return null;
                            }
                            const remaining = Math.max(0, (r.totalAmount ?? 0) - (r.paidAmount ?? 0));
                            const msg =
                              r.effectiveStatus === 'CONFIRMED'
                                ? `Halo ${r.customer?.fullName || ''}, pengajuan sewa ${r.rentalCode} di BUMB RENTAL sudah siap diambil mulai ${formatDateID(r.startDate)}.${remaining > 0 ? ` Sisa tagihan: ${formatIDR(remaining)}.` : ''} Jangan lupa bawa identitas asli.`
                                : r.effectiveStatus === 'OVERDUE'
                                ? `Halo ${r.customer?.fullName || ''}, pengingat pengembalian BUMB RENTAL untuk transaksi ${r.rentalCode} telah melewati batas kembali (${formatDateID(r.expectedReturnDate)}). Mohon segera konfirmasi jadwal pengembalian.${remaining > 0 ? ` Sisa tagihan: ${formatIDR(remaining)}.` : ''}`
                                : `Halo ${r.customer?.fullName || ''}, pengingat jadwal kembali BUMB RENTAL untuk transaksi ${r.rentalCode} maksimal ${formatDateID(r.expectedReturnDate)}.${remaining > 0 ? ` Sisa tagihan: ${formatIDR(remaining)}.` : ''} Terima kasih.`;
                            const waHref = toWhatsAppUrl(r.customer?.phone || '', msg);
                            if (!waHref) return null;
                            return (
                              <a
                                href={waHref}
                                target="_blank"
                                rel="noopener noreferrer"
                                title="Kirim pengingat WhatsApp ke penyewa"
                                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#BBE2CE] bg-[#E6F6EE] px-2.5 text-xs font-semibold text-[#1D5C43] hover:bg-[#D5EFE2] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]"
                              >
                                <MessageCircle className="h-3.5 w-3.5" />
                                WA
                              </a>
                            );
                          })()}
                          {r.effectiveStatus === 'CONFIRMED' ? (
                            <Button
                              size="sm"
                              variant="primary"
                              onClick={() => handleHandover(r)}
                            >
                              Serah terima fisik
                            </Button>
                          ) : r.effectiveStatus === 'ONGOING' ||
                            r.effectiveStatus === 'OVERDUE' ? (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => openInspection(r)}
                            >
                              Proses kembali →
                            </Button>
                          ) : (
                            <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                              Kembali {formatDateID(r.actualReturnDate)}
                            </span>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Rental Modal (Multi-item Searchable Cart) */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => {
          setCreateOpen(open);
          if (!open) setPickerOpen(false);
        }}
      >
        <DialogContent className="max-w-xl p-6 max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              ERP / TRANSAKSI LANGSUNG
            </p>
            <DialogTitle>Buat Transaksi Penyewaan Baru</DialogTitle>
          </DialogHeader>

          <form onSubmit={submitCreateRental} className="mt-4 space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Pilih pelanggan *</label>
              <select
                required
                value={newRental.customerId}
                onChange={(e) =>
                  setNewRental({ ...newRental, customerId: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
              >
                <option value="">-- Pilih pelanggan --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.organizationName || c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold">
                <span>Perlengkapan yang Disewa *</span>
                <button
                  type="button"
                  onClick={() => setPickerOpen((o) => !o)}
                  className="text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                >
                  {pickerOpen ? 'Tutup pilihan' : '+ Tambah barang'}
                </button>
              </div>

              <button
                type="button"
                onClick={() => setPickerOpen((o) => !o)}
                className="flex h-10 w-full items-center justify-between rounded-lg border border-[#DCD6EC] bg-[#F8F5FC]/80 px-3 text-xs font-medium dark:border-[#323654] dark:bg-[#212438]"
              >
                <span>
                  Pilih beberapa barang dari inventaris ({products.filter(isProductAvailableForDirectRental).length} siap sewa)
                </span>
                <ChevronDown
                  className={`h-4 w-4 transition-transform ${pickerOpen ? 'rotate-180' : ''}`}
                />
              </button>

              {pickerOpen ? (
                <div className="overflow-hidden rounded-lg border border-[#DCD6EC] bg-white shadow-sm dark:border-[#323654] dark:bg-[#181A2A]">
                  <div className="border-b border-[#E5DFF2] p-2 dark:border-[#2D3049]">
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6C6B84]" />
                      <input
                        type="text"
                        value={pickerQuery}
                        onChange={(e) => setPickerQuery(e.target.value)}
                        placeholder="Cari nama produk atau SKU..."
                        className="h-8 w-full rounded border border-[#E5DFF2] bg-[#F8F5FC] pl-8 pr-2.5 text-xs focus:outline-none dark:border-[#2D3049] dark:bg-[#212438]"
                      />
                    </div>
                  </div>
                  <div className="max-h-48 overflow-y-auto divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                    {products
                      .filter((p) => {
                        const q = pickerQuery.trim().toLowerCase();
                        return (
                          !q ||
                          p.name.toLowerCase().includes(q) ||
                          p.sku.toLowerCase().includes(q)
                        );
                      })
                      .sort(
                        (a, b) =>
                          Number(isProductAvailableForDirectRental(b)) -
                          Number(isProductAvailableForDirectRental(a))
                      )
                      .map((p) => {
                        const ok = isProductAvailableForDirectRental(p);
                        const avail = p.inventory?.availableQuantity ?? 0;
                        return (
                          <button
                            key={p.id}
                            type="button"
                            disabled={!ok}
                            onClick={() => addProductToRentalCart(p)}
                            className={`flex w-full items-center justify-between px-3 py-2 text-left text-xs ${
                              ok
                                ? 'hover:bg-[#EFE8FB]/60 cursor-pointer dark:hover:bg-[#212438]'
                                : 'opacity-45 cursor-not-allowed'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate font-semibold">{p.name}</p>
                              <p className="font-mono-tabular text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                                {p.sku} · {formatIDR(p.dailyRate)}/hari
                              </p>
                            </div>
                            <span className="shrink-0 font-mono-tabular text-[11px] font-semibold">
                              {ok ? `Stok ${avail}` : 'Tidak tersedia'}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              ) : null}

              {rentalCart.length === 0 ? (
                <p className="rounded-lg border border-dashed border-[#DCD6EC] p-3 text-center text-xs text-[#6C6B84] dark:border-[#323654] dark:text-[#9190AB]">
                  Belum ada perlengkapan dipilih.
                </p>
              ) : (
                <ul className="divide-y divide-[#E5DFF2] rounded-lg border border-[#E5DFF2] px-3 dark:divide-[#2D3049] dark:border-[#2D3049]">
                  {rentalCart.map((c) => (
                    <li
                      key={c.product.id}
                      className="flex items-center justify-between gap-2 py-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-semibold">{c.product.name}</p>
                        <p className="font-mono-tabular text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                          {formatIDR(c.product.dailyRate)}/hari · Maks{' '}
                          {c.product.inventory?.availableQuantity ?? 0}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => updateRentalCartQty(c.product.id, c.quantity - 1)}
                          className="h-6 w-6 rounded border border-[#DCD6EC] font-bold cursor-pointer dark:border-[#323654]"
                        >
                          -
                        </button>
                        <span className="w-5 text-center font-mono-tabular font-semibold">
                          {c.quantity}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateRentalCartQty(c.product.id, c.quantity + 1)}
                          className="h-6 w-6 rounded border border-[#DCD6EC] font-bold cursor-pointer dark:border-[#323654]"
                        >
                          +
                        </button>
                        <button
                          type="button"
                          onClick={() => updateRentalCartQty(c.product.id, 0)}
                          className="ml-1 text-[#8B2B2B] cursor-pointer dark:text-[#F0AAAA]"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Tanggal mulai</label>
                <Input
                  type="date"
                  value={newRental.startDate}
                  onChange={(e) =>
                    setNewRental({ ...newRental, startDate: e.target.value })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Tanggal kembali</label>
                <Input
                  type="date"
                  value={newRental.endDate}
                  min={newRental.startDate}
                  onChange={(e) =>
                    setNewRental({ ...newRental, endDate: e.target.value })
                  }
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Kupon Komunitas / Promo
                </label>
                <select
                  value={newRental.couponCode}
                  onChange={(e) =>
                    setNewRental({
                      ...newRental,
                      couponCode: e.target.value,
                      manualDiscountAmount: e.target.value ? '' : newRental.manualDiscountAmount,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-xs dark:border-[#323654] dark:bg-[#181A2A]"
                >
                  <option value="">-- Tanpa kupon --</option>
                  {coupons
                    .filter((c) => c.isActive)
                    .map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.code} (
                        {c.discountType === 'PERCENT'
                          ? `${c.discountValue}%`
                          : formatIDR(c.discountValue)}
                        )
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">
                  Atau Diskon Khusus (Rp)
                </label>
                <Input
                  type="number"
                  min={0}
                  disabled={Boolean(newRental.couponCode)}
                  placeholder="cth: 50000"
                  value={newRental.manualDiscountAmount}
                  onChange={(e) =>
                    setNewRental({ ...newRental, manualDiscountAmount: e.target.value })
                  }
                  className="font-mono-tabular text-xs"
                />
              </div>
            </div>

            {rentalCart.length > 0
              ? (() => {
                  const days = Math.max(
                    1,
                    computeDaysInclusive(newRental.startDate, newRental.endDate)
                  );
                  const subtotal = rentalCart.reduce(
                    (s, c) => s + c.product.dailyRate * c.quantity * days,
                    0
                  );
                  const selectedCoupon = newRental.couponCode
                    ? coupons.find((c) => c.code === newRental.couponCode)
                    : null;
                  let discount = 0;
                  let couponWarning: string | null = null;
                  if (selectedCoupon) {
                    if (subtotal < (selectedCoupon.minSubtotal || 0)) {
                      couponWarning = `Minimal subtotal untuk ${selectedCoupon.code} adalah ${formatIDR(
                        selectedCoupon.minSubtotal
                      )}.`;
                    } else if (selectedCoupon.discountType === 'PERCENT') {
                      const raw = Math.round(
                        (subtotal * selectedCoupon.discountValue) / 100
                      );
                      discount =
                        selectedCoupon.maxDiscountAmount && selectedCoupon.maxDiscountAmount > 0
                          ? Math.min(subtotal, raw, selectedCoupon.maxDiscountAmount)
                          : Math.min(subtotal, raw);
                    } else {
                      discount = Math.min(subtotal, Math.round(selectedCoupon.discountValue));
                    }
                  } else if (Number(newRental.manualDiscountAmount) > 0) {
                    discount = Math.min(subtotal, Math.round(Number(newRental.manualDiscountAmount)));
                  }
                  const finalTotal = Math.max(0, subtotal - discount);

                  return (
                    <div className="rounded-lg bg-[#F6F2FC] px-3.5 py-2.5 text-xs space-y-1 dark:bg-[#212438]">
                      <div className="flex items-center justify-between">
                        <span>
                          Subtotal {days} hari ({rentalCart.reduce((s, c) => s + c.quantity, 0)}{' '}
                          unit)
                        </span>
                        <span className="font-mono-tabular font-semibold">
                          {formatIDR(subtotal)}
                        </span>
                      </div>
                      {discount > 0 ? (
                        <div className="flex items-center justify-between text-[#1D5C43] dark:text-[#9BE0C2]">
                          <span>
                            Potongan {selectedCoupon ? `(${selectedCoupon.code})` : 'Khusus'}
                          </span>
                          <span className="font-mono-tabular font-semibold">
                            -{formatIDR(discount)}
                          </span>
                        </div>
                      ) : null}
                      {couponWarning ? (
                        <p className="text-[11px] font-medium text-[#8B2B2B] dark:text-[#F0AAAA]">
                          {couponWarning}
                        </p>
                      ) : null}
                      <div className="flex items-center justify-between border-t border-[#E5DFF2] pt-1 text-sm font-bold dark:border-[#2D3049]">
                        <span>Total Akhir</span>
                        <span className="font-mono-tabular text-[#4A497A] dark:text-[#B9B4F4]">
                          {formatIDR(finalTotal)}
                        </span>
                      </div>
                    </div>
                  );
                })()
              : null}

            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={newRental.handoverImmediately}
                onChange={(e) =>
                  setNewRental({ ...newRental, handoverImmediately: e.target.checked })
                }
                className="h-4 w-4 accent-[#4A497A] dark:accent-[#8E89E6]"
              />
              <span>Barang langsung diserahkan ke pelanggan sekarang</span>
            </label>

            <Textarea
              placeholder="Catatan serah terima..."
              value={newRental.notes}
              onChange={(e) => setNewRental({ ...newRental, notes: e.target.value })}
            />

            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
                Batal
              </Button>
              <Button
                type="submit"
                disabled={creatingRental || rentalCart.length === 0 || !newRental.customerId}
              >
                {creatingRental ? 'Menyimpan...' : 'Simpan transaksi'}
              </Button>
            </div>
          </form>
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
