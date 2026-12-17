import * as React from 'react';
import {
  BarChart3,
  Check,
  Download,
  Edit3,
  Image as ImageIcon,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  downloadCsv,
  formatDateID,
  formatIDR,
  getExpenseCategoryLabel,
  getPaymentStatusPresentation,
  getTodayWIB,
} from '../../lib/utils.ts';
import {
  RentalReceiptModal,
  type RentalReceiptData,
} from '../common/RentalReceiptModal.tsx';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

export function AdminFinanceView({
  externalSearch,
  onFeedback,
  onOpenAnalytics,
}: {
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
  onOpenAnalytics?: () => void;
}) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [tab, setTab] = React.useState<'payments' | 'invoices' | 'expenses'>('payments');
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [search, setSearch] = React.useState(externalSearch || '');

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);

  // Record Payment modal
  const [payOpen, setPayOpen] = React.useState(false);
  const [payForm, setPayForm] = React.useState({
    rentalTransactionId: '',
    amount: 0,
    paymentMethod: 'TRANSFER',
    paymentPlan: 'FULL',
    status: 'RECORDED',
    paymentDate: getTodayWIB(),
    referenceNote: '',
  });

  // Expense modal (create / edit) + inline delete confirmation
  const [expOpen, setExpOpen] = React.useState(false);
  const [editingExpense, setEditingExpense] = React.useState<any | null>(null);
  const [confirmDeleteExpenseId, setConfirmDeleteExpenseId] = React.useState<number | null>(
    null
  );
  const [receiptModalData, setReceiptModalData] =
    React.useState<RentalReceiptData | null>(null);
  const [proofPreview, setProofPreview] = React.useState<{
    code: string;
    url: string;
    amount: number;
  } | null>(null);
  const [expForm, setExpForm] = React.useState({
    category: 'OPERATIONAL',
    title: '',
    amount: 0,
    expenseDate: getTodayWIB(),
    description: '',
    referenceCode: '',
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

  const openCreateExpense = () => {
    setEditingExpense(null);
    setExpForm({
      category: 'OPERATIONAL',
      title: '',
      amount: 0,
      expenseDate: getTodayWIB(),
      description: '',
      referenceCode: '',
    });
    setExpOpen(true);
  };

  const openEditExpense = (ex: any) => {
    setEditingExpense(ex);
    setExpForm({
      category: ex.category || 'OPERATIONAL',
      title: ex.title || '',
      amount: Number(ex.amount) || 0,
      expenseDate: ex.expenseDate || getTodayWIB(),
      description: ex.description || '',
      referenceCode: ex.referenceCode || '',
    });
    setExpOpen(true);
  };

  const submitExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingExpense) {
        await apiFetch(`/api/admin/expenses/${editingExpense.id}`, {
          method: 'PATCH',
          body: JSON.stringify(expForm),
        });
      } else {
        await apiFetch('/api/admin/expenses', {
          method: 'POST',
          body: JSON.stringify(expForm),
        });
      }
      setExpOpen(false);
      setEditingExpense(null);
      setExpForm({
        category: 'OPERATIONAL',
        title: '',
        amount: 0,
        expenseDate: getTodayWIB(),
        description: '',
        referenceCode: '',
      });
      await loadData();
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / PENGELUARAN',
        title: editingExpense
          ? 'Pengeluaran operasional diperbarui'
          : 'Pengeluaran operasional dicatat',
        description: 'Saldo kas bersih dan grafik bulanan telah diperbarui.',
        tone: 'success',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / GAGAL',
        title: 'Gagal menyimpan pengeluaran',
        description: err.message,
        tone: 'error',
      });
    }
  };

  const deleteExpense = async (expenseId: number) => {
    try {
      await apiFetch(`/api/admin/expenses/${expenseId}`, { method: 'DELETE' });
      setConfirmDeleteExpenseId(null);
      await loadData();
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / DIHAPUS',
        title: 'Catatan pengeluaran dihapus',
        description: 'Ringkasan kas bersih dan arus keluar telah diperbarui.',
        tone: 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'KEUANGAN / GAGAL',
        title: 'Gagal menghapus pengeluaran',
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

  const qLower = search.trim().toLowerCase();

  const paymentsList = (data?.payments || []).filter((p: any) => {
    const matchStatus = statusFilter === 'ALL' || p.status === statusFilter;
    const matchQ =
      !qLower ||
      p.paymentCode.toLowerCase().includes(qLower) ||
      p.rentalCode.toLowerCase().includes(qLower) ||
      p.customerName.toLowerCase().includes(qLower);
    return matchStatus && matchQ;
  });

  const invoicesList = (data?.rentals || []).filter(
    (r: any) =>
      !qLower ||
      r.rentalCode.toLowerCase().includes(qLower) ||
      (r.customerName || '').toLowerCase().includes(qLower)
  );

  const expensesList = (data?.expenses || []).filter(
    (ex: any) =>
      !qLower ||
      ex.expenseCode.toLowerCase().includes(qLower) ||
      (ex.title || '').toLowerCase().includes(qLower) ||
      (ex.description || '').toLowerCase().includes(qLower) ||
      (ex.referenceCode || '').toLowerCase().includes(qLower)
  );

  const handleExportTabCsv = () => {
    if (tab === 'payments') {
      const headers = ['Kode Bayar', 'Kode Rental', 'Pelanggan', 'Skema', 'Metode', 'Tanggal', 'Nominal (IDR)', 'Status', 'Catatan'];
      const rows = paymentsList.map((p: any) => [
        p.paymentCode,
        p.rentalCode,
        p.customerName,
        p.paymentPlan || 'FULL',
        p.paymentMethod,
        p.paymentDate,
        p.amount,
        p.status,
        p.referenceNote || '',
      ]);
      downloadCsv(`pembayaran-bumb-${getTodayWIB()}.csv`, headers, rows);
    } else if (tab === 'invoices') {
      const headers = ['Kode Rental', 'Pelanggan', 'Total Tagihan (IDR)', 'Sudah Dibayar (IDR)', 'Sisa Piutang (IDR)', 'Status Pembayaran'];
      const rows = invoicesList.map((r: any) => [
        r.rentalCode,
        r.customerName,
        r.totalAmount,
        r.paidAmount,
        Math.max(0, r.totalAmount - r.paidAmount),
        r.paymentStatus,
      ]);
      downloadCsv(`tagihan-bumb-${getTodayWIB()}.csv`, headers, rows);
    } else {
      const headers = ['Kode', 'Kategori', 'Judul', 'Keterangan', 'Referensi', 'Tanggal', 'Nominal (IDR)'];
      const rows = expensesList.map((ex: any) => [
        ex.expenseCode,
        getExpenseCategoryLabel(ex.category),
        ex.title,
        ex.description || '',
        ex.referenceCode || '',
        ex.expenseDate,
        ex.amount,
      ]);
      downloadCsv(`pengeluaran-bumb-${getTodayWIB()}.csv`, headers, rows);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            ERP / Keuangan &amp; Pembayaran
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Keuangan</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={loadData} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </Button>
          {onOpenAnalytics ? (
            <Button variant="outline" onClick={onOpenAnalytics}>
              <BarChart3 className="h-4 w-4" />
              Visualisasi &amp; Sankey di Dashboard
            </Button>
          ) : null}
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
                paymentDate: getTodayWIB(),
                referenceNote: '',
              });
              setPayOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Catat Pembayaran
          </Button>
          {isAdmin ? (
            <Button onClick={openCreateExpense}>
              <Plus className="h-4 w-4" />
              Catat Pengeluaran
            </Button>
          ) : null}
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            Pendapatan tercatat
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#4A497A] dark:text-[#B9B4F4]">
            {formatIDR(summary.recordedRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            Menunggu verifikasi
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#7A639B] dark:text-[#DFBCEF]">
            {formatIDR(summary.pendingRevenue)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            Tagihan belum dibayar
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(summary.outstandingBalance)}
          </p>
        </div>
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <p className="text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            Total pengeluaran (Kas bersih: {formatIDR(summary.netBalance)})
          </p>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(summary.totalExpenses)}
          </p>
        </div>
      </div>

      {onOpenAnalytics ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#D5CCF0] bg-gradient-to-r from-[#FAF0F6]/80 via-[#EFE8FB]/75 to-[#EFFBF4]/80 px-5 py-3.5 text-xs dark:border-[#3C4063] dark:bg-none dark:bg-[#1F213B]">
          <div className="flex flex-wrap items-center gap-2.5">
            <BarChart3 className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
            <span className="font-semibold text-[#1D1F30] dark:text-[#F4F2FA]">
              Arus Kas Bersih Saat Ini:{' '}
              <span className="font-mono-tabular font-bold">
                {formatIDR(summary.netBalance)}
              </span>
            </span>
            <span className="text-[#4D4C66] dark:text-[#C2C0D6]">
              · Lihat visualisasi sumber pemasukan, alokasi biaya, tren bulanan &amp; Diagram Sankey.
            </span>
          </div>
          <Button size="sm" variant="primary" onClick={onOpenAnalytics}>
            Lihat Diagram Sankey di Dashboard →
          </Button>
        </div>
      ) : null}

      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white/95 p-1 dark:border-[#2D3049] dark:bg-[#181A2A]">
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
                  ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                  : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {tab === 'payments' ? (
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
            >
              <option value="ALL">Semua status</option>
              <option value="RECORDED">Tercatat</option>
              <option value="PENDING">Menunggu</option>
              <option value="VOIDED">Dibatalkan</option>
            </select>
          ) : null}
          <div className="relative w-56">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari kode, uraian, pelanggan..."
              className="pl-9"
            />
          </div>
          <Button variant="outline" onClick={handleExportTabCsv}>
            <Download className="h-4 w-4" />
            Ekspor CSV
          </Button>
        </div>
      </div>

      {tab === 'payments' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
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
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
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
                      <tr key={p.id} className="hover:bg-[#F6F2FC]/50 dark:hover:bg-[#212438]/50">
                        <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                          {p.paymentCode}
                        </td>
                        <td className="px-5 py-3.5 font-mono-tabular text-xs">
                          {p.rentalCode}
                        </td>
                        <td className="px-5 py-3.5">{p.customerName}</td>
                        <td className="px-5 py-3.5 text-xs">
                          <span className="font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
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
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            {p.proofImageUrl ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() =>
                                  setProofPreview({
                                    code: p.paymentCode,
                                    url: p.proofImageUrl,
                                    amount: p.amount,
                                  })
                                }
                              >
                                <ImageIcon className="h-3.5 w-3.5" />
                                Bukti
                              </Button>
                            ) : null}
                            {isAdmin && p.status === 'PENDING' ? (
                              <>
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
                              </>
                            ) : !p.proofImageUrl ? (
                              <span className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                                {p.referenceNote || '-'}
                              </span>
                            ) : null}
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
      )}

      {tab === 'invoices' && (
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Kode Rental</th>
                  <th className="px-5 py-3">Pelanggan</th>
                  <th className="px-5 py-3 text-right">Total Tagihan</th>
                  <th className="px-5 py-3 text-right">Sudah Dibayar</th>
                  <th className="px-5 py-3 text-right">Sisa Piutang</th>
                  <th className="px-5 py-3">Status Pembayaran</th>
                  <th className="px-5 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {invoicesList.map((r: any) => {
                  const pst = getPaymentStatusPresentation(r.paymentStatus);
                  const remaining = Math.max(0, r.totalAmount - r.paidAmount);
                  const rentalPayments = (data?.payments || []).filter(
                    (p: any) => p.rentalTransactionId === r.id
                  );
                  return (
                    <tr key={r.id} className="hover:bg-[#F6F2FC]/50 dark:hover:bg-[#212438]/50">
                      <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                        {r.rentalCode}
                      </td>
                      <td className="px-5 py-3.5">{r.customerName}</td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular">
                        {formatIDR(r.totalAmount)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular text-[#4A497A] dark:text-[#B9B4F4]">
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
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            setReceiptModalData({
                              rentalCode: r.rentalCode,
                              customerName: r.customerName || 'Pelanggan',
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
                              paidAmount: r.paidAmount,
                              items: [],
                              payments: rentalPayments,
                            })
                          }
                        >
                          <Printer className="h-3.5 w-3.5" />
                          Kwitansi
                        </Button>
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
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                <tr>
                  <th className="px-5 py-3">Kode</th>
                  <th className="px-5 py-3">Kategori</th>
                  <th className="px-5 py-3">Uraian Pengeluaran</th>
                  <th className="px-5 py-3">Tanggal</th>
                  <th className="px-5 py-3 text-right">Nominal</th>
                  {isAdmin ? <th className="px-5 py-3 text-right">Aksi</th> : null}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                {expensesList.map((ex: any) => (
                  <tr key={ex.id} className="hover:bg-[#F6F2FC]/50 dark:hover:bg-[#212438]/50">
                    <td className="px-5 py-3.5 font-mono-tabular font-semibold">
                      {ex.expenseCode}
                    </td>
                    <td className="px-5 py-3.5 text-xs font-semibold">
                      {getExpenseCategoryLabel(ex.category)}
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-medium">{ex.title}</p>
                      {ex.description || ex.referenceCode ? (
                        <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                          {[ex.referenceCode, ex.description].filter(Boolean).join(' · ')}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-5 py-3.5 text-xs tabular-nums">
                      {formatDateID(ex.expenseDate)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold">
                      {formatIDR(ex.amount)}
                    </td>
                    {isAdmin ? (
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {confirmDeleteExpenseId === ex.id ? (
                          <div className="inline-flex items-center gap-1.5">
                            <Button
                              size="sm"
                              variant="danger"
                              onClick={() => deleteExpense(ex.id)}
                            >
                              Yakin Hapus
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDeleteExpenseId(null)}
                            >
                              Batal
                            </Button>
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => openEditExpense(ex)}
                              title="Edit pengeluaran"
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              onClick={() => setConfirmDeleteExpenseId(ex.id)}
                              title="Hapus pengeluaran"
                            >
                              <Trash2 className="h-3.5 w-3.5 text-[#8B2B2B]" />
                            </Button>
                          </div>
                        )}
                      </td>
                    ) : null}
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
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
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
                className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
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
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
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
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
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
                  className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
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

      {/* Expense Modal (Create / Edit) */}
      <Dialog
        open={expOpen}
        onOpenChange={(open) => {
          setExpOpen(open);
          if (!open) setEditingExpense(null);
        }}
      >
        <DialogContent className="max-w-md p-6">
          <DialogHeader>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
              KEUANGAN / PENGELUARAN
            </p>
            <DialogTitle>
              {editingExpense
                ? `Edit Pengeluaran ${editingExpense.expenseCode}`
                : 'Catat Pengeluaran Operasional'}
            </DialogTitle>
          </DialogHeader>
          <form onSubmit={submitExpense} className="mt-4 space-y-3.5">
            <select
              value={expForm.category}
              onChange={(e) => setExpForm({ ...expForm, category: e.target.value })}
              className="h-10 w-full rounded-lg border border-[#DCD6EC] bg-white px-3 text-sm dark:border-[#323654] dark:bg-[#181A2A]"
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
            <Input
              placeholder="Kode Referensi / Nota (opsional)"
              value={expForm.referenceCode}
              onChange={(e) =>
                setExpForm({ ...expForm, referenceCode: e.target.value })
              }
            />
            <Textarea
              placeholder="Keterangan detail pengeluaran (opsional)"
              value={expForm.description}
              onChange={(e) =>
                setExpForm({ ...expForm, description: e.target.value })
              }
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" onClick={() => setExpOpen(false)}>
                Batal
              </Button>
              <Button type="submit">
                {editingExpense ? 'Simpan perubahan' : 'Simpan pengeluaran'}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(proofPreview)}
        onOpenChange={(open) => {
          if (!open) setProofPreview(null);
        }}
      >
        <DialogContent className="max-w-lg p-5">
          <DialogHeader>
            <DialogTitle>
              Bukti Pembayaran {proofPreview?.code} (
              {proofPreview ? formatIDR(proofPreview.amount) : ''})
            </DialogTitle>
          </DialogHeader>
          {proofPreview ? (
            <div className="mt-3 overflow-hidden rounded-lg border border-[#E5DFF2] bg-[#F8F5FC] p-2 dark:border-[#2D3049] dark:bg-[#151726]">
              <img
                src={proofPreview.url}
                alt={`Bukti pembayaran ${proofPreview.code}`}
                className="mx-auto max-h-[70vh] w-auto rounded object-contain"
              />
            </div>
          ) : null}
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
