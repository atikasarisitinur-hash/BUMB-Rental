import * as React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  ClipboardCheck,
  Inbox,
  MessageSquare,
  RefreshCw,
  TrendingUp,
  Wallet,
  Wrench,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import {
  formatDateID,
  formatIDR,
  getBookingStatusPresentation,
} from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { AdminAnalyticsView } from './AdminAnalyticsView.tsx';

export type AdminSection =
  | 'dashboard'
  | 'bookings'
  | 'rentals'
  | 'returns'
  | 'inventory'
  | 'maintenance'
  | 'customers'
  | 'finance'
  | 'coupons'
  | 'analytics'
  | 'procurement'
  | 'suppliers'
  | 'sop';

interface AdminDashboardViewProps {
  onNavigate: (section: AdminSection, bookingId?: number) => void;
  scrollToAnalytics?: boolean;
}

export function AdminDashboardView({
  onNavigate,
  scrollToAnalytics = false,
}: AdminDashboardViewProps) {
  const [data, setData] = React.useState<any>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const dashRes = await apiFetch('/api/admin/dashboard');
      setData(dashRes);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat ringkasan dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    if (!loading && scrollToAnalytics) {
      const target = document.getElementById('finance-analytics');
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    }
  }, [loading, scrollToAnalytics]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-[#E5DFF2] bg-white/90 dark:border-[#2D3049] dark:bg-[#181A2A]"
            />
          ))}
        </div>
        <div className="h-96 rounded-xl border border-[#E5DFF2] bg-white/90 dark:border-[#2D3049] dark:bg-[#181A2A]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-[#E4BEBE] bg-[#F7E5E5] p-6 text-sm text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
        <p className="font-semibold">{error || 'Data dashboard tidak tersedia.'}</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={load}>
          Coba lagi
        </Button>
      </div>
    );
  }

  const { kpis, recentBookings, lowStockAlerts, topProducts } = data;

  return (
    <div className="space-y-8">
      <div className="no-print flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            ERP / Ringkasan Operasional &amp; Analitik Keuangan
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Dashboard</h1>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <p className="text-xs text-[#4D4C66] tabular-nums dark:text-[#C2C0D6]">
            {kpis.totalTransactions} transaksi · {kpis.totalProducts} produk aktif ·{' '}
            {kpis.availableUnits} unit siap sewa
          </p>
          <Button size="sm" variant="outline" onClick={load} disabled={loading}>
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Segarkan
          </Button>
          <Button size="sm" variant="secondary" onClick={() => onNavigate('finance')}>
            <Wallet className="h-3.5 w-3.5" />
            Keuangan &amp; Kas
          </Button>
        </div>
      </div>

      {/* 4 Primary Operational KPI Cards */}
      <div className="no-print grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => onNavigate('bookings')}
          className="text-left rounded-xl border border-[#E5DFF2] bg-white/95 p-5 transition-colors hover:border-[#4A497A] cursor-pointer dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#8E89E6]"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            <span>Penyewaan masuk</span>
            <Inbox className="h-4 w-4 text-[#7A639B] dark:text-[#DFBCEF]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {kpis.pendingBookingsCount}
          </p>
          <p className="mt-1 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
            Menunggu verifikasi jadwal
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('rentals')}
          className="text-left rounded-xl border border-[#E5DFF2] bg-white/95 p-5 transition-colors hover:border-[#4A497A] cursor-pointer dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#8E89E6]"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            <span>Rental aktif</span>
            <CalendarClock className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {kpis.activeRentalsCount}
          </p>
          <p className="mt-1 text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
            Sudah diserahterimakan fisik
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('returns')}
          className="text-left rounded-xl border border-[#E5DFF2] bg-white/95 p-5 transition-colors hover:border-[#4A497A] cursor-pointer dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#8E89E6]"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            <span>Pengembalian</span>
            <ClipboardCheck className="h-4 w-4 text-[#8B2B2B] dark:text-[#F0AAAA]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {kpis.returnScheduleCount}
          </p>
          <p className="mt-1 text-xs text-[#8B2B2B] dark:text-[#F0AAAA]">
            {kpis.overdueRentalsCount > 0
              ? `${kpis.overdueRentalsCount} melewati batas kembali`
              : 'Semua sesuai jadwal'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigate('finance')}
          className="text-left rounded-xl border border-[#E5DFF2] bg-white/95 p-5 transition-colors hover:border-[#4A497A] cursor-pointer dark:border-[#2D3049] dark:bg-[#181A2A] dark:hover:border-[#8E89E6]"
        >
          <div className="flex items-center justify-between text-xs font-medium text-[#6C6B84] dark:text-[#9190AB]">
            <span>Pendapatan tercatat</span>
            <TrendingUp className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(kpis.confirmedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#4D4C66] tabular-nums dark:text-[#C2C0D6]">
            Tertunda: {formatIDR(kpis.pendingPaymentsTotal)}
          </p>
        </button>
      </div>

      {/* UNIFIED VISUALISASI KEUANGAN & DIAGRAM SANKEY */}
      <div className="border-t border-[#E5DFF2] pt-6 dark:border-[#2D3049]">
        <AdminAnalyticsView embedded onOpenFinance={() => onNavigate('finance')} />
      </div>

      {/* Main Operational Split: Booking Terbaru + Perlu Perhatian + Top Products */}
      <div className="no-print border-t border-[#E5DFF2] pt-6 space-y-6 dark:border-[#2D3049]">
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
          <div className="xl:col-span-8 rounded-xl border border-[#E5DFF2] bg-white/95 overflow-hidden dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="flex items-center justify-between border-b border-[#E5DFF2] px-5 py-4 dark:border-[#2D3049]">
              <h2 className="text-base font-semibold">Penyewaan terbaru</h2>
              <Button variant="ghost" size="sm" onClick={() => onNavigate('bookings')}>
                Semua penyewaan
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#E5DFF2] bg-[#F6F2FC]/80 text-xs font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6]">
                  <tr>
                    <th className="px-5 py-3">Kode</th>
                    <th className="px-5 py-3">Pelanggan</th>
                    <th className="px-5 py-3">Periode</th>
                    <th className="px-5 py-3 text-right">Estimasi</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
                  {recentBookings.map((b: any) => {
                    const st = getBookingStatusPresentation(b.status);
                    return (
                      <tr
                        key={b.id}
                        className="hover:bg-[#F6F2FC]/60 dark:hover:bg-[#212438]/60"
                      >
                        <td className="px-5 py-3 font-mono-tabular font-semibold whitespace-nowrap">
                          {b.bookingCode}
                        </td>
                        <td className="px-5 py-3">
                          <p className="font-medium">{b.customerName}</p>
                          {b.organizationName ? (
                            <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                              {b.organizationName}
                            </p>
                          ) : null}
                        </td>
                        <td className="px-5 py-3 text-xs tabular-nums whitespace-nowrap">
                          {formatDateID(b.startDate)} – {formatDateID(b.endDate)}
                        </td>
                        <td className="px-5 py-3 text-right font-mono-tabular font-medium whitespace-nowrap">
                          {formatIDR(b.estimatedTotal)}
                        </td>
                        <td className="px-5 py-3">
                          <span
                            className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${st.classes}`}
                          >
                            {st.label}
                          </span>
                        </td>
                        <td className="px-5 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => onNavigate('bookings', b.id)}
                            className="text-xs font-semibold text-[#4A497A] hover:underline cursor-pointer dark:text-[#B9B4F4]"
                          >
                            Tinjau →
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Perlu Perhatian */}
          <div className="xl:col-span-4 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
            <h2 className="text-base font-semibold">Perlu perhatian</h2>
            <div className="space-y-3 text-sm">
              <button
                type="button"
                onClick={() => onNavigate('bookings')}
                className="w-full flex items-center justify-between rounded-lg border border-[#E5DFF2] p-3.5 text-left hover:bg-[#F6F2FC] cursor-pointer dark:border-[#2D3049] dark:hover:bg-[#212438]"
              >
                <div>
                  <p className="font-semibold">Penyewaan baru masuk</p>
                  <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                    {kpis.pendingBookingsCount} permintaan perlu ditinjau
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#6C6B84] dark:text-[#9190AB]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('returns')}
                className="w-full flex items-center justify-between rounded-lg border border-[#E5DFF2] p-3.5 text-left hover:bg-[#F6F2FC] cursor-pointer dark:border-[#2D3049] dark:hover:bg-[#212438]"
              >
                <div>
                  <p className="font-semibold">Jadwal pengembalian</p>
                  <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                    {kpis.overdueRentalsCount} terlambat · {kpis.returnScheduleCount} berjalan
                  </p>
                </div>
                <ArrowRight className="h-4 w-4 text-[#6C6B84] dark:text-[#9190AB]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('maintenance')}
                className="w-full flex items-center justify-between rounded-lg border border-[#E5DFF2] p-3.5 text-left hover:bg-[#F6F2FC] cursor-pointer dark:border-[#2D3049] dark:hover:bg-[#212438]"
              >
                <div className="flex items-start gap-2.5">
                  <Wrench className="mt-0.5 h-4 w-4 text-[#7A639B] dark:text-[#DFBCEF]" />
                  <div>
                    <p className="font-semibold">Perawatan aset</p>
                    <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                      {kpis.maintenanceCount} aset sedang diperbaiki
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#6C6B84] dark:text-[#9190AB]" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('customers')}
                className="w-full flex items-center justify-between rounded-lg border border-[#E5DFF2] p-3.5 text-left hover:bg-[#F6F2FC] cursor-pointer dark:border-[#2D3049] dark:hover:bg-[#212438]"
              >
                <div className="flex items-start gap-2.5">
                  <MessageSquare className="mt-0.5 h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                  <div>
                    <p className="font-semibold">Keluhan &amp; layanan pelanggan</p>
                    <p className="text-xs text-[#4D4C66] dark:text-[#C2C0D6]">
                      {(kpis.openComplaintsCount ?? 0) > 0
                        ? `${kpis.openComplaintsCount} tiket menunggu tindak lanjut`
                        : 'Semua tiket telah ditangani'}
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#6C6B84] dark:text-[#9190AB]" />
              </button>

              {lowStockAlerts.length > 0 ? (
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="w-full flex items-center justify-between rounded-lg border border-[#DFBCEF] bg-[#FAF0F6]/80 p-3.5 text-left hover:bg-[#FAF0F6] cursor-pointer dark:border-[#4B3969] dark:bg-[#281E3B]/70"
                >
                  <div className="flex items-start gap-2.5">
                    <AlertTriangle className="mt-0.5 h-4 w-4 text-[#66457F] dark:text-[#DFBCEF]" />
                    <div>
                      <p className="font-semibold text-[#66457F] dark:text-[#DFBCEF]">
                        Peringatan stok menipis ({lowStockAlerts.length})
                      </p>
                      <p className="text-xs text-[#66457F]/85 dark:text-[#DFBCEF]/85">
                        {lowStockAlerts
                          .slice(0, 2)
                          .map((a: any) => `${a.productName} (${a.availableQuantity})`)
                          .join(', ')}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 text-[#66457F] dark:text-[#DFBCEF]" />
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {/* Top Rented Items Full-Width Strip */}
        <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-semibold">Perlengkapan paling sering disewa</h2>
            <Button variant="ghost" size="sm" onClick={() => onNavigate('inventory')}>
              Kelola inventaris
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
          {topProducts.length === 0 ? (
            <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Belum ada data transaksi sewa.</p>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {topProducts.map((tp: any, idx: number) => (
                <div
                  key={tp.productId}
                  className="rounded-lg border border-[#E5DFF2] px-4 py-3 flex items-center justify-between gap-3 text-sm dark:border-[#2D3049]"
                >
                  <div className="min-w-0 flex items-center gap-3">
                    <span className="font-mono-tabular text-xs font-bold text-[#4A497A] dark:text-[#B9B4F4]">
                      0{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-medium">{tp.name}</p>
                      <p className="font-mono-tabular text-xs text-[#6C6B84] dark:text-[#9190AB]">
                        {tp.sku} · {tp.count} unit disewa
                      </p>
                    </div>
                  </div>
                  <span className="font-mono-tabular text-xs font-semibold whitespace-nowrap">
                    {formatIDR(tp.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
