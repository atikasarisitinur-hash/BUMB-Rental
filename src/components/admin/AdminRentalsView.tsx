import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckSquare,
  PackageCheck,
  Plus,
  Search,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  formatDateID,
  formatIDR,
  getPaymentStatusPresentation,
  getRentalStatusPresentation,
} from '../../lib/utils.ts';
import type { RentalPolicy } from '../../types/bumb.ts';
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
  onFeedback: (fb: FeedbackModalState) => void;
}

export function AdminRentalsView({
  defaultTab = 'active',
  onFeedback,
}: AdminRentalsViewProps) {
  const [rentals, setRentals] = React.useState<any[]>([]);
  const [customers, setCustomers] = React.useState<any[]>([]);
  const [products, setProducts] = React.useState<any[]>([]);
  const [policy, setPolicy] = React.useState<RentalPolicy | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'active' | 'returns' | 'history'>(defaultTab);
  const [search, setSearch] = React.useState('');

  React.useEffect(() => {
    setTab(defaultTab);
  }, [defaultTab]);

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
  const [receivedDate, setReceivedDate] = React.useState(
    new Date().toISOString().slice(0, 10)
  );
  const [lateFee, setLateFee] = React.useState(0);
  const [damageFee, setDamageFee] = React.useState(0);
  const [returnNotes, setReturnNotes] = React.useState('');
  const [savingReturn, setSavingReturn] = React.useState(false);

  // Direct Rental Modal
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newRental, setNewRental] = React.useState({
    customerId: '',
    productId: '',
    quantity: 1,
    startDate: new Date().toISOString().slice(0, 10),
    endDate: new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10),
    handoverImmediately: true,
    notes: '',
  });
  const [creatingRental, setCreatingRental] = React.useState(false);

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const [rRes, cRes, pRes, sRes] = await Promise.all([
        apiFetch<{ rentals: any[] }>('/api/admin/rentals'),
        apiFetch<{ customers: any[] }>('/api/admin/customers'),
        apiFetch<{ products: any[] }>('/api/admin/products'),
        apiFetch<{ policy: RentalPolicy | null }>('/api/sop').catch(() => ({ policy: null })),
      ]);
      setRentals(rRes.rentals);
      setCustomers(cRes.customers);
      setProducts(pRes.products);
      if (sRes.policy) setPolicy(sRes.policy);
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
    const today = new Date().toISOString().slice(0, 10);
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

  const submitCreateRental = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRental.customerId || !newRental.productId) return;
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
          items: [
            {
              productId: Number(newRental.productId),
              quantity: Math.max(1, Number(newRental.quantity)),
            },
          ],
        }),
      });
      setCreateOpen(false);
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
            <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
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
          <div className="lg:col-span-6 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 dark:border-[#263539] dark:bg-[#162124]">
            <div className="flex items-center gap-2">
              <CheckSquare className="h-4 w-4 text-[#356F70] dark:text-[#7BC0C2]" />
              <h2 className="text-base font-semibold">Kelengkapan &amp; kondisi</h2>
            </div>

            <div className="rounded-lg bg-[#F4F2EC] p-3.5 text-xs space-y-1 dark:bg-[#1D2B2E]">
              <p className="font-semibold">
                Pelanggan: {inspectingRental.customer?.fullName}
              </p>
              <p className="text-[#516063] dark:text-[#B8C3C5]">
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
                  className="flex items-center gap-3 rounded-lg border border-[#E2DDD1] p-3 cursor-pointer hover:bg-[#F4F2EC]/50 dark:border-[#263539] dark:hover:bg-[#1D2B2E]/50"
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
                    className="h-4 w-4 accent-[#356F70]"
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
          <div className="lg:col-span-6 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 flex flex-col justify-between dark:border-[#263539] dark:bg-[#162124]">
            <div className="space-y-5">
              <div className="flex items-center gap-2">
                <PackageCheck className="h-4 w-4 text-[#9B7542] dark:text-[#D8C6A2]" />
                <h2 className="text-base font-semibold">Update inventaris &amp; denda</h2>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-[#516063] uppercase dark:text-[#B8C3C5]">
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
                          ? 'border-[#356F70] bg-[#DCE7E5] text-[#182326] dark:border-[#4A8E90] dark:bg-[#1B3334] dark:text-[#F2F0EA]'
                          : 'border-[#E2DDD1] hover:bg-[#F4F2EC] dark:border-[#263539] dark:hover:bg-[#1D2B2E]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-semibold tracking-[0.08em] text-[#516063] uppercase dark:text-[#B8C3C5]">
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
                          ? 'border-[#356F70] bg-[#DCE7E5] text-[#182326] dark:border-[#4A8E90] dark:bg-[#1B3334] dark:text-[#F2F0EA]'
                          : 'border-[#E2DDD1] hover:bg-[#F4F2EC] dark:border-[#263539] dark:hover:bg-[#1D2B2E]'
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

              <div className="rounded-lg bg-[#EFECE3] p-3 text-xs text-[#516063] space-y-1 dark:bg-[#1D2B2E] dark:text-[#B8C3C5]">
                <p className="font-semibold text-[#182326] dark:text-[#F2F0EA]">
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

            <div className="space-y-2.5 border-t border-[#E2DDD1] pt-4 dark:border-[#263539]">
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

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
            ERP / Rental &amp; Pengembalian
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">
            {tab === 'returns' ? 'Jadwal & Pemeriksaan Kembali' : 'Rental aktif & riwayat'}
          </h1>
        </div>
        <Button onClick={() => setCreateOpen(true)}>
          <Plus className="h-4 w-4" />
          Transaksi Sewa Baru
        </Button>
      </div>

      {/* Explicit Business Rule Banner per Figma Page 10 */}
      <div className="flex items-start gap-3 rounded-xl border border-[#C6D6D3] bg-[#DCE7E5]/60 px-4 py-3 text-xs text-[#182326] dark:border-[#2A4244] dark:bg-[#1B2D2E] dark:text-[#F2F0EA]">
        <AlertCircle className="h-4 w-4 shrink-0 text-[#356F70] dark:text-[#7BC0C2]" />
        <span>
          <span className="font-semibold">Aturan alur status:</span> Booking yang disetujui
          berstatus <span className="font-semibold">Terkonfirmasi</span> dan belum dihitung
          sebagai sewa aktif sampai staf mencatat{' '}
          <span className="font-semibold">serah terima fisik</span>.
        </span>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg border border-[#E2DDD1] bg-white p-1 dark:border-[#263539] dark:bg-[#162124]">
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
                  ? 'bg-[#356F70] text-white dark:bg-[#4A8E90]'
                  : 'text-[#516063] hover:text-[#182326] dark:text-[#B8C3C5] dark:hover:text-[#F2F0EA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C7B7E]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari RN-XXXX atau pelanggan..."
            className="pl-9"
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#E2DDD1] bg-white overflow-hidden dark:border-[#263539] dark:bg-[#162124]">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#E2DDD1] bg-[#F4F2EC]/60 text-xs font-semibold text-[#516063] dark:border-[#263539] dark:bg-[#1D2B2E] dark:text-[#B8C3C5]">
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
            <tbody className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C7B7E]">
                    Memuat transaksi rental...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C7B7E]">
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
                      className="hover:bg-[#F4F2EC]/50 dark:hover:bg-[#1D2B2E]/60"
                    >
                      <td className="px-5 py-3.5 font-mono-tabular font-semibold whitespace-nowrap">
                        {r.rentalCode}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{r.customer?.fullName}</p>
                        <p className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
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
                        {formatIDR(r.totalAmount)}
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
                        <p className="mt-1 font-mono-tabular text-[11px] text-[#667578] dark:text-[#8B9A9D]">
                          Terbayar {formatIDR(r.paidAmount ?? 0)} / {formatIDR(r.totalAmount)}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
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
                          <span className="text-xs text-[#6C7B7E] dark:text-[#8B9A9D]">
                            Kembali {formatDateID(r.actualReturnDate)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create Rental Modal */}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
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
                className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
              >
                <option value="">-- Pilih pelanggan --</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.fullName} ({c.organizationName || c.phone})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="mb-1 block text-xs font-semibold">Pilih produk *</label>
                <select
                  required
                  value={newRental.productId}
                  onChange={(e) =>
                    setNewRental({ ...newRental, productId: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
                >
                  <option value="">-- Pilih produk --</option>
                  {products
                    .filter((p) => p.isActive)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({formatIDR(p.dailyRate)}/hari)
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Jumlah</label>
                <Input
                  type="number"
                  min={1}
                  value={newRental.quantity}
                  onChange={(e) =>
                    setNewRental({
                      ...newRental,
                      quantity: Math.max(1, Number(e.target.value)),
                    })
                  }
                />
              </div>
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

            <label className="flex items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                checked={newRental.handoverImmediately}
                onChange={(e) =>
                  setNewRental({ ...newRental, handoverImmediately: e.target.checked })
                }
                className="h-4 w-4 accent-[#356F70]"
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
              <Button type="submit" disabled={creatingRental}>
                {creatingRental ? 'Menyimpan...' : 'Simpan transaksi'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
