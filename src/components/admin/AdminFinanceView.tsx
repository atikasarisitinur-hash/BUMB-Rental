import * as React from 'react';
import { Check, Plus, Search } from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  formatDateID,
  formatIDR,
  getPaymentStatusPresentation,
} from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input } from '../ui/input.tsx';

export function AdminFinanceView({
  onFeedback,
}: {
  onFeedback: (fb: FeedbackModalState) => void;
}) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'payments' | 'invoices' | 'expenses'>('payments');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [search, setSearch] = React.useState('');

  // Record Payment modal
  const [payOpen, setPayOpen] = React.useState(false);
  const [payForm, setPayForm] = React.useState({
    rentalTransactionId: '',
    amount: 0,
    paymentMethod: 'TRANSFER',
    paymentPlan: 'FULL',
    status: 'RECORDED',
    paymentDate: new Date().toISOString().slice(0, 10),
    referenceNote: '',
  });

  // Expense modal
  const [expOpen, setExpOpen] = React.useState(false);
  const [expForm, setExpForm] = React.useState({
    category: 'OPERATIONAL',
    title: '',
    amount: 0,
    expenseDate: new Date().toISOString().slice(0, 10),
    description: '',
  });

  const loadData = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch('/api/admin/finance');
      setData(res);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadData();
  }, [loadData]);

  const submitPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/payments', {
        method: 'POST',
        body: JSON.stringify(payForm),
      });
      setPayOpen(false);
      await loadData();
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / TERSIMPAN',
        title: 'Pembayaran dicatat',
        description:
          payForm.status === 'RECORDED'
            ? 'Pembayaran berstatus Tercatat dan langsung masuk ke ringkasan pendapatan.'
            : 'Pembayaran dicatat sebagai Menunggu verifikasi mutasi.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / GAGAL',
        title: 'Gagal mencatat pembayaran',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const verifyPayment = async (paymentId: number, status: 'RECORDED' | 'VOIDED') => {
    try {
      await apiFetch(`/api/admin/payments/${paymentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / DIPERBARUI',
        title:
          status === 'RECORDED'
            ? 'Pembayaran diverifikasi tercatat'
            : 'Pembayaran dibatalkan',
        description: 'Saldo tagihan transaksi penyewaan telah diperbarui otomatis.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / GAGAL',
        title: 'Gagal memperbarui pembayaran',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/expenses', {
        method: 'POST',
        body: JSON.stringify(expForm),
      });
      setExpOpen(false);
      setExpForm({
        category: 'OPERATIONAL',
        title: '',
        amount: 0,
        expenseDate: new Date().toISOString().slice(0, 10),
        description: '',
      });
      await loadData();
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / PENGELUARAN',
        title: 'Pengeluaran operasional dicatat',
        description: 'Saldo kas bersih dan grafik bulanan telah diperbarui.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / GAGAL',
        title: 'Gagal mencatat pengeluaran',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const summary = data?.summary || {
    recordedRevenue: 0,
    pendingRevenue: 0,
    outstandingBalance: 0,
    totalExpenses: 0,
    netBalance: 0,
  };

  const paymentsList = (data?.payments || []).filter((p: any) => {
    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
    const q = search.trim().toLowerCase();
    const matchQ =
      !q ||
      p.paymentCode.toLowerCase().includes(q) ||
      p.rentalCode.toLowerCase().includes(q) ||
      p.customerName.toLowerCase().includes(q);
    return matchStatus && matchQ;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase dark:text-[#7BC0C2]">
            ERP / Keuangan &amp; Pembayaran
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Keuangan</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            onClick={() => {
              const firstRental = data?.rentals?.[0];
              setPayForm({
                rentalTransactionId: firstRental ? String(firstRental.id) : '',
                amount: firstRental
                  ? Math.max(0, firstRental.totalAmount - firstRental.paidAmount)
                  : 0,
                paymentMethod: 'TRANSFER',
                paymentPlan: 'FULL',
                status: 'RECORDED',
                paymentDate: new Date().toISOString().slice(0, 10),
                referenceNote: '',
              });
              setPayOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Catat Pembayaran
          </Button>
          {isAdmin ? (
            <Button onClick={() => setExpOpen(true)}>
              <Plus className="h-4 w-4" />
              Catat Pengeluaran
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4 KPI Cards — Figma Page 13 */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#263539] dark:bg-[#162124]">
          <p className="text-xs font-medium text-[#6C7B7E] dark:text-[#8B9A9D]">
            Pendapatan tercatat
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#356F70] dark:text-[#7BC0C2]">
            {formatIDR(summary.recordedRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#263539] dark:bg-[#162124]">
          <p className="text-xs font-medium text-[#6C7B7E] dark:text-[#8B9A9D]">
            Menunggu verifikasi
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#9B7542] dark:text-[#D8C6A2]">
            {formatIDR(summary.pendingRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#263539] dark:bg-[#162124]">
          <p className="text-xs font-medium text-[#6C7B7E] dark:text-[#8B9A9D]">
            Tagihan belum dibayar
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(summary.outstandingBalance)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#263539] dark:bg-[#162124]">
          <p className="text-xs font-medium text-[#6C7B7E] dark:text-[#8B9A9D]">
            Total pengeluaran (Kas bersih: {formatIDR(summary.netBalance)})
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(summary.totalExpenses)}
          </p>
        </div>
      </div>

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg border border-[#E2DDD1] bg-white p-1 dark:border-[#263539] dark:bg-[#162124]">
          {[
            { key: 'payments', label: 'Riwayat pembayaran' },
            { key: 'invoices', label: 'Tagihan transaksi sewa' },
            { key: 'expenses', label: 'Pengeluaran' },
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

        {tab === 'payments' ? (
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
            >
              <option value="ALL">Semua status</option>
              <option value="RECORDED">Tercatat</option>
              <option value="PENDING">Menunggu</option>
              <option value="VOIDED">Dibatalkan</option>
            </select>
            <div className="relative w-60">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C7B7E]" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kode atau pelanggan..."
                className="pl-9"
              />
            </div>
          </div>
        ) : null}
      </div>

      {tab === 'payments' && (
        <div className="rounded-xl border border-[#E2DDD1] bg-white overflow-hidden dark:border-[#263539] dark:bg-[#162124]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD1] bg-[#F4F2EC]/60 text-xs font-semibold text-[#516063] dark:border-[#263539] dark:bg-[#1D2B2E] dark:text-[#B8C3C5]">
                <tr>
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-5 py-3">Transaksi</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3">Metode &amp; Tanggal</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                  <th className="px-5 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                {loading ? (
                  <tr>
                    <td colSpan={7} className="px-5 py-8 text-center text-xs">
                      Memuat transaksi keuangan...
                    </td>
                  </tr>
                ) : (
                  paymentsList.map((p: any) => {
                    const st = getPaymentStatusPresentation(p.status);
                    return (
                      <tr key={p.id}>
                        <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                          {p.paymentCode}
                        </td>
                        <td className="px-5 py-3.5 font-mono-tabular text-xs">
                          {p.rentalCode}
                        </td>
                        <td className="px-5 py-3.5">{p.customerName}</td>
                        <td className="px-5 py-3.5 text-xs">
                          <span className="font-semibold text-[#1E5657] dark:text-[#7BC0C2]">
                            {p.paymentPlan === 'COD'
                              ? 'COD'
                              : p.paymentPlan === 'DP'
                              ? 'DP'
                              : 'Penuh'}
                          </span>{' '}
                          · {p.paymentMethod} · {formatDateID(p.paymentDate)}
                        </td>
                        <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                          {formatIDR(p.amount)}
                        </td>
                        <td className="px-5 py-3.5">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${st.classes}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          {isAdmin && p.status === 'PENDING' ? (
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => verifyPayment(p.id, 'RECORDED')}
                              >
                                <Check className="h-3.5 w-3.5" />
                                Verifikasi
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => verifyPayment(p.id, 'VOIDED')}
                              >
                                Batalkan
                              </Button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#667578]">
                              {p.referenceNote || '-'}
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
      )}

      {tab === 'invoices' && (
        <div className="rounded-xl border border-[#E2DDD1] bg-white overflow-hidden dark:border-[#263539] dark:bg-[#162124]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD1] bg-[#F4F2EC]/60 text-xs font-semibold text-[#516063] dark:border-[#263539] dark:bg-[#1D2B2E] dark:text-[#B8C3C5]">
                <tr>
                  <th className="px-5 py-3">Kode Rental</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3 text-right">Total Tagihan</th>
                  <th className="px-5 py-3 text-right">Sudah Dibayar</th>
                  <th className="px-5 py-3 text-right">Sisa Piutang</th>
                  <th className="px-5 py-3">Status Pembayaran</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                {(data?.rentals || []).map((r: any) => {
                  const pst = getPaymentStatusPresentation(r.paymentStatus);
                  const remaining = Math.max(0, r.totalAmount - r.paidAmount);
                  return (
                    <tr key={r.id}>
                      <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                        {r.rentalCode}
                      </td>
                      <td className="px-5 py-3.5">{r.customerName}</td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular">
                        {formatIDR(r.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular text-[#356F70] dark:text-[#7BC0C2]">
                        {formatIDR(r.paidAmount)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                        {formatIDR(remaining)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold ${pst.classes}`}
                        >
                          {pst.label}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'expenses' && (
        <div className="rounded-xl border border-[#E2DDD1] bg-white overflow-hidden dark:border-[#263539] dark:bg-[#162124]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E2DDD1] bg-[#F4F2EC]/60 text-xs font-semibold text-[#516063] dark:border-[#263539] dark:bg-[#1D2B2E] dark:text-[#B8C3C5]">
                <tr>
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-5 py-3">Kategori</th>
                  <th className="px-5 py-3">Uraian Pengeluaran</th>
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD1] dark:divide-[#263539]">
                {(data?.expenses || []).map((ex: any) => (
                  <tr key={ex.id}>
                    <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                      {ex.expenseCode}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold">{ex.category}</td>
                    <td className="px-5 py-3.5">{ex.title}</td>
                    <td className="px-5 py-3.5 text-xs tabular-nums">
                      {formatDateID(ex.expenseDate)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                      {formatIDR(ex.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payment Modal */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#356F70] uppercase">
              KEUANGAN / PEMBAYARAN
            </p>
            <DialogTitle>Catat Pembayaran Sewa</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitPayment} className="mt-4 space-y-3.5">
            <div>
              <label className="mb-1 block text-xs font-semibold">Transaksi Rental</label>
              <select
                required
                value={payForm.rentalTransactionId}
                onChange={(e) =>
                  setPayForm({ ...payForm, rentalTransactionId: e.target.value })
                }
                className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
              >
                {(data?.rentals || []).map((r: any) => (
                  <option key={r.id} value={r.id}>
                    {r.rentalCode} · {r.customerName} (Sisa:{' '}
                    {formatIDR(Math.max(0, r.totalAmount - r.paidAmount))})
                  </option>
                ))}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Nominal (Rp)</label>
                <Input
                  type="number"
                  min={1}
                  required
                  value={payForm.amount}
                  onChange={(e) =>
                    setPayForm({ ...payForm, amount: Number(e.target.value) })
                  }
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Metode</label>
                <select
                  value={payForm.paymentMethod}
                  onChange={(e) =>
                    setPayForm({ ...payForm, paymentMethod: e.target.value })
                  }
                  className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
                >
                  <option value="TRANSFER">Transfer Bank</option>
                  <option value="QRIS">QRIS</option>
                  <option value="CASH">Tunai</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-semibold">Skema Pembayaran</label>
                <select
                  value={payForm.paymentPlan}
                  onChange={(e) =>
                    setPayForm({
                      ...payForm,
                      paymentPlan: e.target.value,
                      paymentMethod:
                        e.target.value === 'COD' ? 'CASH' : payForm.paymentMethod,
                    })
                  }
                  className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#152124]"
                >
                  <option value="FULL">Pelunasan (Full)</option>
                  <option value="DP">Uang Muka (DP)</option>
                  <option value="COD">COD / Tunai Lokasi</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-semibold">Status</label>
                <select
                  value={payForm.status}
                  onChange={(e) => setPayForm({ ...payForm, status: e.target.value })}
                  className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#152124]"
                >
                  <option value="RECORDED">Tercatat (Lunas/DP valid)</option>
                  <option value="PENDING">Menunggu konfirmasi</option>
                </select>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Tanggal bayar</label>
              <Input
                type="date"
                value={payForm.paymentDate}
                onChange={(e) =>
                  setPayForm({ ...payForm, paymentDate: e.target.value })
                }
              />
            </div>
            <Input
              placeholder="Catatan referensi transfer..."
              value={payForm.referenceNote}
              onChange={(e) =>
                setPayForm({ ...payForm, referenceNote: e.target.value })
              }
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setPayOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan pembayaran</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Expense Modal */}
      <Dialog open={expOpen} onOpenChange={setExpOpen}>
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#9B7542] uppercase">
              KEUANGAN / PENGELUARAN
            </p>
            <DialogTitle>Catat Pengeluaran Operasional</DialogTitle>
          </DialogHeader>
          <form onSubmit={submitExpense} className="mt-4 space-y-3.5">
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="h-10 w-full rounded-lg border border-[#D8D3C7] bg-white px-3 text-sm dark:border-[#2C3C40] dark:bg-[#162124]"
            >
              <option value="OPERATIONAL">Operasional Gudang</option>
              <option value="MAINTENANCE">Perawatan &amp; Laundry</option>
              <option value="PROCUREMENT">Pengadaan Aset</option>
              <option value="OTHER">Lainnya</option>
            </select>
            <Input
              required
              placeholder="Judul pengeluaran (mis. Dry clean 5 kostum)"
              value={expForm.title}
              onChange={(e) => setExpForm({ ...expForm, title: e.target.value })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Input
                type="number"
                required
                min={1}
                placeholder="Nominal (Rp)"
                value={expForm.amount || ''}
                onChange={(e) =>
                  setExpForm({ ...expForm, amount: Number(e.target.value) })
                }
              />
              <Input
                type="date"
                value={expForm.expenseDate}
                onChange={(e) =>
                  setExpForm({ ...expForm, expenseDate: e.target.value })
                }
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setExpOpen(false)}>
                Batal
              </Button>
              <Button type="submit">Simpan pengeluaran</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
