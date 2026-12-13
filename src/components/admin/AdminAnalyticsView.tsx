import * as React from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Boxes,
  Download,
  Printer,
  RefreshCw,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { apiFetch } from '../../lib/api.ts';
import { addDaysWIB, downloadCsv, formatIDR, getTodayWIB } from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { Input } from '../ui/input.tsx';

interface SankeySourceItem {
  key: string;
  label: string;
  amount: number;
}

export interface AnalyticsPayload {
  summary: {
    recordedRevenue: number;
    pendingRevenue: number;
    outstandingReceivables: number;
    totalExpenses: number;
    netProfit: number;
    profitStatus: 'LABA' | 'RUGI' | 'IMPAS';
    marginPercent: number;
    totalRentals: number;
    totalBookings: number;
    recordedPaymentsCount: number;
    expensesCount: number;
  };
  sankey: {
    totalInflow: number;
    totalOutflow: number;
    netResult: number;
    profitStatus: 'LABA' | 'RUGI' | 'IMPAS';
    incomeSources: SankeySourceItem[];
    expenseBreakdown: SankeySourceItem[];
  };
  paymentPlans: SankeySourceItem[];
  monthlyCashflow: Array<{
    month: string;
    revenue: number;
    expense: number;
    net: number;
    rentalsCount: number;
  }>;
  categoryPerformance: Array<{
    categoryId: number;
    name: string;
    revenue: number;
    units: number;
  }>;
  utilization: {
    totalUnits: number;
    availableUnits: number;
    rentedUnits: number;
    maintenanceUnits: number;
    damagedUnits: number;
    utilizationRate: number;
  };
}

interface SankeyFlowHover {
  id: string;
  label: string;
  amount: number;
  sharePct: number;
  direction: 'INFLOW' | 'OUTFLOW' | 'NET';
}

const INFLOW_COLORS: Record<string, string> = {
  TRANSFER: '#1E5657',
  QRIS: '#2F7B7C',
  CASH: '#A87B3E',
  NET_LOSS: '#B33B3B',
};

const OUTFLOW_COLORS: Record<string, string> = {
  MAINTENANCE: '#C17A3A',
  PROCUREMENT: '#8B5A2B',
  OPERATIONAL: '#9B4D4D',
  OTHER: '#6C7B7E',
  NET_PROFIT: '#21785B',
  NET_LOSS: '#B33B3B',
};

export function FinancialSankeyChart({
  sankey,
}: {
  sankey: AnalyticsPayload['sankey'];
}) {
  const [hoveredFlow, setHoveredFlow] = React.useState<SankeyFlowHover | null>(null);
  const [pinnedFlow, setPinnedFlow] = React.useState<SankeyFlowHover | null>(null);
  const activeFlow = hoveredFlow || pinnedFlow;

  const totalIn = Math.max(0, sankey.totalInflow);
  const totalOut = Math.max(0, sankey.totalOutflow);
  const scaleBase = Math.max(1, totalIn, totalOut);

  const leftItems: Array<SankeySourceItem & { isNet?: boolean }> =
    sankey.incomeSources.length > 0
      ? [...sankey.incomeSources]
      : [{ key: 'TRANSFER', label: 'Belum Ada Pemasukan', amount: 0 }];

  const rightItems: Array<SankeySourceItem & { isNet?: boolean }> = [
    ...sankey.expenseBreakdown,
  ];

  // Conservation of flow:
  // If profit (netResult > 0): Inflow (left) = Expenses + Laba Bersih (right)
  // If deficit (netResult < 0): Inflow + Defisit/Kas (left) = Expenses (right)
  if (sankey.netResult > 0) {
    rightItems.push({
      key: 'NET_PROFIT',
      label: 'Laba Bersih',
      amount: sankey.netResult,
      isNet: true,
    });
  } else if (sankey.netResult < 0) {
    leftItems.push({
      key: 'NET_LOSS',
      label: 'Defisit / Ditanggung Kas',
      amount: Math.abs(sankey.netResult),
      isNet: true,
    });
  }

  if (rightItems.length === 0) {
    rightItems.push({
      key: 'NET_PROFIT',
      label: 'Belum Ada Arus Keluar',
      amount: 0,
      isNet: true,
    });
  }

  const width = 980;
  const height = 400;
  const nodeWidth = 22;
  const leftX = 210;
  const centerX = 480;
  const rightX = 740;
  const topPad = 42;
  const usableHeight = 296;

  // Compute node stacks proportionally with clean minimum visual thickness & gaps
  const computeStack = (
    items: Array<{ key: string; label: string; amount: number; isNet?: boolean }>,
    denom: number,
    gapPx: number
  ) => {
    const count = items.length;
    const totalGaps = Math.max(0, count - 1) * gapPx;
    const available = Math.max(80, usableHeight - totalGaps);
    const rawHeights = items.map((it) => {
      if (it.amount <= 0) return 26;
      return Math.max(22, (it.amount / Math.max(1, denom)) * available);
    });
    const rawSum = rawHeights.reduce((s, h) => s + h, 0);
    const factor = rawSum > available ? available / rawSum : 1;
    const heights = rawHeights.map((h) => h * factor);

    const totalUsed = heights.reduce((s, h) => s + h, 0) + totalGaps;
    let cursorY = topPad + Math.max(0, (usableHeight - totalUsed) / 2);

    return items.map((it, idx) => {
      const h = heights[idx];
      const y = cursorY;
      cursorY += h + gapPx;
      return { ...it, y, h };
    });
  };

  const leftNodes = computeStack(leftItems, scaleBase, 14);
  const rightDenom = rightItems.reduce((s, r) => s + r.amount, 0) || scaleBase;
  const rightNodes = computeStack(rightItems, rightDenom, 12);

  const centerHeight = Math.max(
    64,
    Math.min(
      usableHeight,
      Math.max(
        leftNodes.reduce((s, n) => s + n.h, 0),
        rightNodes.reduce((s, n) => s + n.h, 0)
      )
    )
  );
  const centerY = topPad + Math.max(0, (usableHeight - centerHeight) / 2);

  const leftTotalAmount = leftNodes.reduce((s, n) => s + n.amount, 0);
  const rightTotalAmount = rightNodes.reduce((s, n) => s + n.amount, 0);
  const balancedTotal = Math.max(1, leftTotalAmount, rightTotalAmount);

  // Ribbon vertical offsets along center node
  let centerInCursor = centerY;
  const leftRibbons = leftNodes.map((n) => {
    const centerSliceH =
      leftTotalAmount > 0
        ? (n.amount / leftTotalAmount) * centerHeight
        : centerHeight / leftNodes.length;
    const y0 = n.y;
    const y1 = n.y + n.h;
    const cy0 = centerInCursor;
    const cy1 = centerInCursor + centerSliceH;
    centerInCursor += centerSliceH;
    const midX = (leftX + nodeWidth + centerX) / 2;
    const pathD = [
      `M ${leftX + nodeWidth} ${y0}`,
      `C ${midX} ${y0}, ${midX} ${cy0}, ${centerX} ${cy0}`,
      `L ${centerX} ${cy1}`,
      `C ${midX} ${cy1}, ${midX} ${y1}, ${leftX + nodeWidth} ${y1}`,
      'Z',
    ].join(' ');
    return {
      ...n,
      pathD,
      color: INFLOW_COLORS[n.key] || '#1E5657',
      sharePct: balancedTotal > 0 ? Math.round((n.amount / balancedTotal) * 100) : 0,
    };
  });

  let centerOutCursor = centerY;
  const rightRibbons = rightNodes.map((n) => {
    const centerSliceH =
      rightTotalAmount > 0
        ? (n.amount / rightTotalAmount) * centerHeight
        : centerHeight / rightNodes.length;
    const cy0 = centerOutCursor;
    const cy1 = centerOutCursor + centerSliceH;
    centerOutCursor += centerSliceH;
    const ry0 = n.y;
    const ry1 = n.y + n.h;
    const midX = (centerX + nodeWidth + rightX) / 2;
    const pathD = [
      `M ${centerX + nodeWidth} ${cy0}`,
      `C ${midX} ${cy0}, ${midX} ${ry0}, ${rightX} ${ry0}`,
      `L ${rightX} ${ry1}`,
      `C ${midX} ${ry1}, ${midX} ${cy1}, ${centerX + nodeWidth} ${cy1}`,
      'Z',
    ].join(' ');
    const shareBase = Math.max(1, totalIn || totalOut);
    return {
      ...n,
      pathD,
      color: OUTFLOW_COLORS[n.key] || '#6C7B7E',
      sharePct: balancedTotal > 0 ? Math.round((n.amount / balancedTotal) * 100) : 0,
    };
  });

  return (
    <div className="space-y-4">
      {/* Live Hover / Tap Info Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#E2DDD1] bg-[#F7F5EF] px-4 py-2.5 text-xs dark:border-[#243438] dark:bg-[#1C2A2D]">
        {activeFlow ? (
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
              {activeFlow.label}
            </span>
            <span className="font-mono-tabular font-bold text-[#1E5657] dark:text-[#7BC0C2]">
              {formatIDR(activeFlow.amount)}
            </span>
            <span className="text-[#485659] tabular-nums dark:text-[#BCC7C9]">
              ({activeFlow.sharePct}% dari total arus keuangan)
            </span>
            {pinnedFlow ? (
              <button
                type="button"
                onClick={() => setPinnedFlow(null)}
                className="text-[11px] font-semibold text-[#1E5657] underline cursor-pointer dark:text-[#7BC0C2]"
              >
                Reset
              </button>
            ) : null}
          </div>
        ) : (
          <span className="text-[#485659] dark:text-[#BCC7C9]">
            Arahkan kursor atau ketuk salah satu jalur aliran dana untuk melihat nominal dan porsinya.
          </span>
        )}
        <span className="font-mono-tabular font-semibold text-[#131F22] dark:text-[#F2F0EA]">
          Status: {sankey.profitStatus} ({formatIDR(sankey.netResult)})
        </span>
      </div>

      <div className="w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="w-full min-w-[740px] h-auto select-none"
          role="img"
          aria-label="Diagram Sankey arus pemasukan, pengeluaran, dan laba rugi BUMB RENTAL"
        >
          {/* Column Headers */}
          <text
            x={leftX + nodeWidth}
            y={20}
            textAnchor="end"
            className="fill-[#667578] dark:fill-[#8B9A9D] text-[11px] font-semibold uppercase tracking-wider"
          >
            Sumber Pemasukan
          </text>
          <text
            x={centerX + nodeWidth / 2}
            y={20}
            textAnchor="middle"
            className="fill-[#1E5657] dark:fill-[#7BC0C2] text-[11px] font-semibold uppercase tracking-wider"
          >
            Total Pemasukan Sewa
          </text>
          <text
            x={rightX}
            y={20}
            textAnchor="start"
            className="fill-[#667578] dark:fill-[#8B9A9D] text-[11px] font-semibold uppercase tracking-wider"
          >
            Alokasi Biaya &amp; Hasil Bersih
          </text>

          {/* Left -> Center Ribbons */}
          {leftRibbons.map((r) => {
            const isDim = activeFlow && activeFlow.id !== `in-${r.key}`;
            const flowObj: SankeyFlowHover = {
              id: `in-${r.key}`,
              label: `Masuk: ${r.label}`,
              amount: r.amount,
              sharePct: r.sharePct,
              direction: 'INFLOW',
            };
            return (
              <path
                key={`flow-in-${r.key}`}
                d={r.pathD}
                fill={r.color}
                fillOpacity={isDim ? 0.16 : 0.36}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredFlow(flowObj)}
                onMouseLeave={() => setHoveredFlow(null)}
                onClick={() =>
                  setPinnedFlow((prev) => (prev?.id === flowObj.id ? null : flowObj))
                }
              />
            );
          })}

          {/* Center -> Right Ribbons */}
          {rightRibbons.map((r) => {
            const isDim = activeFlow && activeFlow.id !== `out-${r.key}`;
            const flowObj: SankeyFlowHover = {
              id: `out-${r.key}`,
              label: r.isNet ? r.label : `Keluar: ${r.label}`,
              amount: r.amount,
              sharePct: r.sharePct,
              direction: r.isNet ? 'NET' : 'OUTFLOW',
            };
            return (
              <path
                key={`flow-out-${r.key}`}
                d={r.pathD}
                fill={r.color}
                fillOpacity={isDim ? 0.16 : 0.38}
                className="transition-opacity duration-150 cursor-pointer"
                onMouseEnter={() => setHoveredFlow(flowObj)}
                onMouseLeave={() => setHoveredFlow(null)}
                onClick={() =>
                  setPinnedFlow((prev) => (prev?.id === flowObj.id ? null : flowObj))
                }
              />
            );
          })}

          {/* Left Nodes & Labels */}
          {leftRibbons.map((r) => {
            const flowObj: SankeyFlowHover = {
              id: `in-${r.key}`,
              label: `Masuk: ${r.label}`,
              amount: r.amount,
              sharePct: r.sharePct,
              direction: 'INFLOW',
            };
            return (
            <g
              key={`node-in-${r.key}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredFlow(flowObj)}
              onMouseLeave={() => setHoveredFlow(null)}
              onClick={() =>
                setPinnedFlow((prev) => (prev?.id === flowObj.id ? null : flowObj))
              }
            >
              <rect
                x={leftX}
                y={r.y}
                width={nodeWidth}
                height={r.h}
                rx={4}
                fill={r.color}
              />
              <text
                x={leftX - 10}
                y={r.y + r.h / 2 - 4}
                textAnchor="end"
                className="fill-[#131F22] dark:fill-[#F2F0EA] text-[12px] font-semibold"
              >
                {r.label}
              </text>
              <text
                x={leftX - 10}
                y={r.y + r.h / 2 + 12}
                textAnchor="end"
                className="fill-[#485659] dark:fill-[#BCC7C9] text-[11px] font-mono"
              >
                {formatIDR(r.amount)} ({r.sharePct}%)
              </text>
            </g>
            );
          })}

          {/* Center Collector Node */}
          <g>
            <rect
              x={centerX}
              y={centerY}
              width={nodeWidth}
              height={centerHeight}
              rx={5}
              fill="#1E5657"
            />
            <text
              x={centerX + nodeWidth / 2}
              y={centerY + centerHeight + 22}
              textAnchor="middle"
              className="fill-[#131F22] dark:fill-[#F2F0EA] text-[12px] font-bold"
            >
              {formatIDR(totalIn)}
            </text>
            <text
              x={centerX + nodeWidth / 2}
              y={centerY + centerHeight + 37}
              textAnchor="middle"
              className="fill-[#667578] dark:fill-[#8B9A9D] text-[10px]"
            >
              Kas Masuk Tercatat
            </text>
          </g>

          {/* Right Nodes & Labels */}
          {rightRibbons.map((r) => {
            const flowObj: SankeyFlowHover = {
              id: `out-${r.key}`,
              label: r.isNet ? r.label : `Keluar: ${r.label}`,
              amount: r.amount,
              sharePct: r.sharePct,
              direction: r.isNet ? 'NET' : 'OUTFLOW',
            };
            return (
            <g
              key={`node-out-${r.key}`}
              className="cursor-pointer"
              onMouseEnter={() => setHoveredFlow(flowObj)}
              onMouseLeave={() => setHoveredFlow(null)}
              onClick={() =>
                setPinnedFlow((prev) => (prev?.id === flowObj.id ? null : flowObj))
              }
            >
              <rect
                x={rightX}
                y={r.y}
                width={nodeWidth}
                height={r.h}
                rx={4}
                fill={r.color}
              />
              <text
                x={rightX + nodeWidth + 10}
                y={r.y + r.h / 2 - 4}
                textAnchor="start"
                className="fill-[#131F22] dark:fill-[#F2F0EA] text-[12px] font-semibold"
              >
                {r.label}
              </text>
              <text
                x={rightX + nodeWidth + 10}
                y={r.y + r.h / 2 + 12}
                textAnchor="start"
                className="fill-[#485659] dark:fill-[#BCC7C9] text-[11px] font-mono"
              >
                {formatIDR(r.amount)} ({r.sharePct}%)
              </text>
            </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

export function AdminAnalyticsView({
  onOpenFinance,
  embedded = false,
}: {
  onOpenFinance: () => void;
  embedded?: boolean;
}) {
  const [data, setData] = React.useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [periodPreset, setPeriodPreset] = React.useState<
    'ALL' | '30D' | '90D' | 'YEAR' | 'CUSTOM'
  >('ALL');
  const [startDate, setStartDate] = React.useState('');
  const [endDate, setEndDate] = React.useState('');

  const applyPreset = (preset: 'ALL' | '30D' | '90D' | 'YEAR' | 'CUSTOM') => {
    setPeriodPreset(preset);
    const today = getTodayWIB();
    if (preset === 'ALL') {
      setStartDate('');
      setEndDate('');
    } else if (preset === '30D') {
      setStartDate(addDaysWIB(-30));
      setEndDate(today);
    } else if (preset === '90D') {
      setStartDate(addDaysWIB(-90));
      setEndDate(today);
    } else if (preset === 'YEAR') {
      setStartDate(`${today.slice(0, 4)}-01-01`);
      setEndDate(today);
    }
  };

  const loadAnalytics = React.useCallback(async () => {
    setError(null);
    setRefreshing(true);
    try {
      const qs = new URLSearchParams();
      if (startDate) qs.set('startDate', startDate);
      if (endDate) qs.set('endDate', endDate);
      const url = `/api/admin/analytics${qs.toString() ? `?${qs.toString()}` : ''}`;
      const res = await apiFetch<AnalyticsPayload>(url);
      setData(res);
    } catch (err: any) {
      setError(err.message || 'Gagal memuat laporan analitik keuangan.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [startDate, endDate]);

  React.useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = ['LAPORAN KEUANGAN BUMB RENTAL', 'Nilai / Detail', 'Keterangan'];
    const rows: Array<Array<string | number>> = [];
    rows.push([
      'Periode',
      startDate || 'Awal Operasi',
      endDate || getTodayWIB(),
    ]);
    rows.push(['Pemasukan Tercatat (IDR)', data.summary.recordedRevenue, '']);
    rows.push(['Menunggu Verifikasi (IDR)', data.summary.pendingRevenue, '']);
    rows.push(['Total Pengeluaran (IDR)', data.summary.totalExpenses, '']);
    rows.push([
      `Hasil Bersih - ${data.summary.profitStatus} (IDR)`,
      data.summary.netProfit,
      `${data.summary.marginPercent}%`,
    ]);
    rows.push(['Piutang Belum Terbayar (IDR)', data.summary.outstandingReceivables, '']);
    rows.push([]);
    rows.push(['ARUS MASUK SANKEY', 'Nominal (IDR)', '']);
    data.sankey.incomeSources.forEach((s) => rows.push([s.label, s.amount, '']));
    rows.push([]);
    rows.push(['ALOKASI PENGELUARAN', 'Nominal (IDR)', '']);
    data.sankey.expenseBreakdown.forEach((e) => rows.push([e.label, e.amount, '']));
    rows.push([]);
    rows.push(['TREN BULANAN', 'Pemasukan (IDR)', 'Pengeluaran (IDR)']);
    data.monthlyCashflow.forEach((m) => rows.push([m.month, m.revenue, m.expense]));

    downloadCsv(`laporan-keuangan-bumb-${getTodayWIB()}.csv`, headers, rows);
  };

  const handlePrintReport = () => {
    const cleanup = () => {
      document.body.classList.remove('printing-analytics');
      window.removeEventListener('afterprint', cleanup);
    };
    document.body.classList.add('printing-analytics');
    window.addEventListener('afterprint', cleanup);
    window.print();
    setTimeout(cleanup, 1200);
  };

  if (loading && !data) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-xl border border-[#E2DDD1] bg-white dark:border-[#243438] dark:bg-[#152124]"
            />
          ))}
        </div>
        <div className="h-96 rounded-xl border border-[#E2DDD1] bg-white dark:border-[#243438] dark:bg-[#152124]" />
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="rounded-xl border border-[#E4BEBE] bg-[#F7E5E5] p-6 text-sm text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]">
        <p className="font-semibold">{error || 'Data analitik tidak tersedia.'}</p>
        <Button size="sm" variant="secondary" className="mt-3" onClick={loadAnalytics}>
          Muat ulang
        </Button>
      </div>
    );
  }

  const { summary, sankey, paymentPlans, monthlyCashflow, categoryPerformance, utilization } = data;
  const maxMonthVal = Math.max(
    1,
    ...monthlyCashflow.map((m) => Math.max(m.revenue, m.expense))
  );
  const maxCatRevenue = Math.max(1, ...categoryPerformance.map((c) => c.revenue));

  return (
    <section id="finance-analytics" className="space-y-6 scroll-mt-24">
      {/* Header + Period Filter */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#1E5657] uppercase dark:text-[#7BC0C2]">
              Finance Analytics · Arus Keuangan &amp; Laba Rugi Real-Time
            </p>
            {embedded ? (
              <h2 className="mt-1 font-display text-2xl sm:text-3xl font-semibold">
                Visualisasi Keuangan &amp; Diagram Sankey
              </h2>
            ) : (
              <h1 className="mt-1 font-display text-3xl font-semibold">
                Visualisasi Keuangan &amp; Diagram Sankey
              </h1>
            )}
            <p className="mt-1 text-xs text-[#485659] dark:text-[#BCC7C9]">
              Dihitung langsung dari {summary.recordedPaymentsCount} pembayaran tercatat,{' '}
              {summary.expensesCount} catatan pengeluaran, dan {summary.totalRentals} transaksi
              rental aktual di database.
            </p>
            <p className="hidden print:block mt-1 text-xs font-semibold text-[#1E5657]">
              Periode Laporan: {startDate || 'Awal Operasi'} s/d {endDate || getTodayWIB()}
            </p>
          </div>
          <div className="no-print flex flex-wrap items-center gap-2">
            <Button size="sm" variant="secondary" onClick={handlePrintReport}>
              <Printer className="h-3.5 w-3.5" />
              Cetak Laporan PDF
            </Button>
            <Button size="sm" variant="secondary" onClick={handleExportCsv}>
              <Download className="h-3.5 w-3.5" />
              Ekspor CSV
            </Button>
            <Button size="sm" variant="secondary" onClick={loadAnalytics} disabled={refreshing}>
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan Analitik
            </Button>
            <Button size="sm" variant="primary" onClick={onOpenFinance}>
              <Wallet className="h-3.5 w-3.5" />
              Buku Kas &amp; Tagihan
            </Button>
          </div>
        </div>

        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E2DDD1] bg-white p-3 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex flex-wrap items-center gap-1">
            {[
              { key: 'ALL' as const, label: 'Semua Waktu' },
              { key: '30D' as const, label: '30 Hari Terakhir' },
              { key: '90D' as const, label: '90 Hari Terakhir' },
              { key: 'YEAR' as const, label: 'Tahun Berjalan' },
              { key: 'CUSTOM' as const, label: 'Kustom' },
            ].map((p) => (
              <button
                key={p.key}
                type="button"
                onClick={() => applyPreset(p.key)}
                className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  periodPreset === p.key
                    ? 'bg-[#1E5657] text-white dark:bg-[#4BA0A2] dark:text-[#0E1618]'
                    : 'text-[#485659] hover:text-[#131F22] dark:text-[#BCC7C9]'
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-[#667578] dark:text-[#8B9A9D]">Rentang:</span>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPeriodPreset('CUSTOM');
                setStartDate(e.target.value);
              }}
              className="h-8 w-36 text-xs"
            />
            <span>–</span>
            <Input
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => {
                setPeriodPreset('CUSTOM');
                setEndDate(e.target.value);
              }}
              className="h-8 w-36 text-xs"
            />
          </div>
        </div>
      </div>

      {/* 4 Financial Headline Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex items-center justify-between text-xs text-[#667578] dark:text-[#8B9A9D]">
            <span>Total Pemasukan Tercatat</span>
            <ArrowUpRight className="h-4 w-4 text-[#1E5657] dark:text-[#7BC0C2]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#1E5657] dark:text-[#7BC0C2]">
            {formatIDR(summary.recordedRevenue)}
          </p>
          <p className="mt-1 text-xs text-[#485659] tabular-nums dark:text-[#BCC7C9]">
            Menunggu verifikasi: {formatIDR(summary.pendingRevenue)}
          </p>
        </div>

        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex items-center justify-between text-xs text-[#667578] dark:text-[#8B9A9D]">
            <span>Total Pengeluaran</span>
            <ArrowDownRight className="h-4 w-4 text-[#A87B3E]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold">
            {formatIDR(summary.totalExpenses)}
          </p>
          <p className="mt-1 text-xs text-[#485659] tabular-nums dark:text-[#BCC7C9]">
            {summary.expensesCount} entri biaya perawatan, aset &amp; studio
          </p>
        </div>

        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex items-center justify-between text-xs text-[#667578] dark:text-[#8B9A9D]">
            <span>Hasil Bersih ({summary.profitStatus})</span>
            <TrendingUp className="h-4 w-4 text-[#21785B]" />
          </div>
          <p
            className={`mt-2 font-mono-tabular text-2xl font-bold ${
              summary.netProfit >= 0
                ? 'text-[#1E5643] dark:text-[#9FD8C0]'
                : 'text-[#8B2B2B] dark:text-[#F0AAAA]'
            }`}
          >
            {formatIDR(summary.netProfit)}
          </p>
          <p className="mt-1 text-xs text-[#485659] tabular-nums dark:text-[#BCC7C9]">
            Margin kas bersih: {summary.marginPercent}%
          </p>
        </div>

        <div className="rounded-xl border border-[#E2DDD1] bg-white p-5 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex items-center justify-between text-xs text-[#667578] dark:text-[#8B9A9D]">
            <span>Piutang Belum Terbayar</span>
            <Boxes className="h-4 w-4 text-[#1E5657] dark:text-[#7BC0C2]" />
          </div>
          <p className="mt-2 font-mono-tabular text-2xl font-bold text-[#9B7542] dark:text-[#D8C6A2]">
            {formatIDR(summary.outstandingReceivables)}
          </p>
          <p className="mt-1 text-xs text-[#485659] tabular-nums dark:text-[#BCC7C9]">
            Utilisasi stok aktif: {utilization.utilizationRate}% ({utilization.rentedUnits}/
            {utilization.totalUnits} unit)
          </p>
        </div>
      </div>

      {/* SECTION 1: SANKEY DIAGRAM */}
      <section className="rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 dark:border-[#243438] dark:bg-[#152124]">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.1em] text-[#A87B3E] uppercase dark:text-[#D8C39E]">
              Aliran Dana End-to-End
            </p>
            <h2 className="mt-0.5 text-lg font-semibold">
              Diagram Sankey: Sumber Pemasukan → Pengeluaran &amp; Laba/Rugi
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#1E5657]" />
              Masuk (Transfer/QRIS/Tunai)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#C17A3A]" />
              Biaya Operasional &amp; Aset
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className={`h-2.5 w-2.5 rounded-sm ${
                  sankey.netResult >= 0 ? 'bg-[#21785B]' : 'bg-[#B33B3B]'
                }`}
              />
              {sankey.netResult >= 0 ? 'Laba Bersih' : 'Defisit Bersih'}
            </span>
          </div>
        </div>

        <FinancialSankeyChart sankey={sankey} />
      </section>

      {/* SECTION 2: MONTHLY CASHFLOW + PAYMENT PLANS */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-8 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 dark:border-[#243438] dark:bg-[#152124]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">
                Tren Arus Kas 6 Bulan Terakhir
              </h2>
              <p className="text-xs text-[#667578] dark:text-[#8B9A9D]">
                Perbandingan kas masuk terverifikasi, pengeluaran, dan selisih bersih tiap bulan.
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#1E5657]" />
                Pemasukan
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-sm bg-[#D8C39E]" />
                Pengeluaran
              </span>
            </div>
          </div>

          <div className="grid grid-cols-6 gap-3 pt-4 items-end h-56 border-b border-[#E2DDD1] pb-3 dark:border-[#243438]">
            {monthlyCashflow.map((m) => {
              const revPct = Math.round((m.revenue / maxMonthVal) * 100);
              const expPct = Math.round((m.expense / maxMonthVal) * 100);
              return (
                <div
                  key={m.month}
                  className="flex flex-col items-center gap-2 h-full justify-end"
                >
                  <span
                    className={`font-mono-tabular text-[10px] font-semibold ${
                      m.net >= 0
                        ? 'text-[#1E5643] dark:text-[#9FD8C0]'
                        : 'text-[#8B2B2B] dark:text-[#F0AAAA]'
                    }`}
                  >
                    {m.net !== 0 ? formatIDR(m.net) : '-'}
                  </span>
                  <div className="flex items-end gap-1.5 h-36 w-full justify-center">
                    <div
                      title={`Pemasukan ${m.month}: ${formatIDR(m.revenue)}`}
                      style={{ height: m.revenue > 0 ? `${Math.max(6, revPct)}%` : '2px' }}
                      className={`w-5 sm:w-6 rounded-t ${
                        m.revenue > 0
                          ? 'bg-[#1E5657] dark:bg-[#4BA0A2]'
                          : 'bg-[#E2DDD1] dark:bg-[#263539]'
                      }`}
                    />
                    <div
                      title={`Pengeluaran ${m.month}: ${formatIDR(m.expense)}`}
                      style={{ height: m.expense > 0 ? `${Math.max(6, expPct)}%` : '2px' }}
                      className={`w-5 sm:w-6 rounded-t ${
                        m.expense > 0
                          ? 'bg-[#D8C39E]'
                          : 'bg-[#E2DDD1] dark:bg-[#263539]'
                      }`}
                    />
                  </div>
                  <div className="text-center">
                    <p className="text-[11px] font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                      {m.month}
                    </p>
                    <p className="text-[10px] text-[#667578] tabular-nums dark:text-[#8B9A9D]">
                      {m.rentalsCount} sewa
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="xl:col-span-4 rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-5 dark:border-[#243438] dark:bg-[#152124]">
          <div>
            <h2 className="text-base font-semibold">Komposisi Skema Pembayaran</h2>
            <p className="text-xs text-[#667578] dark:text-[#8B9A9D]">
              Berdasarkan pembayaran berstatus Tercatat.
            </p>
          </div>

          {paymentPlans.length === 0 ? (
            <p className="text-xs text-[#667578]">Belum ada pembayaran tercatat.</p>
          ) : (
            <div className="space-y-4">
              {paymentPlans.map((pl) => {
                const share =
                  summary.recordedRevenue > 0
                    ? Math.round((pl.amount / summary.recordedRevenue) * 100)
                    : 0;
                return (
                  <div key={pl.key} className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#131F22] dark:text-[#F2F0EA]">
                        {pl.label}
                      </span>
                      <span className="font-mono-tabular font-semibold">
                        {formatIDR(pl.amount)} ({share}%)
                      </span>
                    </div>
                    <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#EFECE4] dark:bg-[#1C2A2D]">
                      <div
                        style={{ width: `${Math.max(4, share)}%` }}
                        className="h-full rounded-full bg-[#1E5657] dark:bg-[#4BA0A2]"
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Utilization Breakdown */}
          <div className="border-t border-[#E2DDD1] pt-4 space-y-3 dark:border-[#243438]">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold">Distribusi Fisik Aset ({utilization.totalUnits} unit)</span>
              <BarChart3 className="h-3.5 w-3.5 text-[#1E5657] dark:text-[#7BC0C2]" />
            </div>
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-lg bg-[#F7F5EF] p-2.5 dark:bg-[#1C2A2D]">
                <p className="text-[#667578] dark:text-[#8B9A9D]">Siap Disewa</p>
                <p className="font-mono-tabular font-bold text-[#1E5643] dark:text-[#9FD8C0]">
                  {utilization.availableUnits} unit
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5EF] p-2.5 dark:bg-[#1C2A2D]">
                <p className="text-[#667578] dark:text-[#8B9A9D]">Sedang Disewa</p>
                <p className="font-mono-tabular font-bold text-[#1E5657] dark:text-[#7BC0C2]">
                  {utilization.rentedUnits} unit
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5EF] p-2.5 dark:bg-[#1C2A2D]">
                <p className="text-[#667578] dark:text-[#8B9A9D]">Perawatan</p>
                <p className="font-mono-tabular font-bold text-[#A87B3E]">
                  {utilization.maintenanceUnits} unit
                </p>
              </div>
              <div className="rounded-lg bg-[#F7F5EF] p-2.5 dark:bg-[#1C2A2D]">
                <p className="text-[#667578] dark:text-[#8B9A9D]">Rusak</p>
                <p className="font-mono-tabular font-bold text-[#8B2B2B]">
                  {utilization.damagedUnits} unit
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION 3: CATEGORY PERFORMANCE */}
      <section className="rounded-xl border border-[#E2DDD1] bg-white p-6 space-y-4 dark:border-[#243438] dark:bg-[#152124]">
        <div>
          <h2 className="text-base font-semibold">
            Kontribusi Nilai Transaksi per Kategori Perlengkapan
          </h2>
          <p className="text-xs text-[#667578] dark:text-[#8B9A9D]">
            Mengukur nilai transaksi sewa aktual berdasarkan kategori kostum, busana, properti,
            lighting, dan geber.
          </p>
        </div>

        {categoryPerformance.length === 0 ? (
          <p className="text-xs text-[#667578]">Belum ada data transaksi item kategori.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {categoryPerformance.map((cat) => {
              const pct = Math.round((cat.revenue / maxCatRevenue) * 100);
              return (
                <div
                  key={cat.categoryId}
                  className="rounded-lg border border-[#E2DDD1] p-4 space-y-2 dark:border-[#243438]"
                >
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold">{cat.name}</span>
                    <span className="font-mono-tabular font-bold text-[#1E5657] dark:text-[#7BC0C2]">
                      {formatIDR(cat.revenue)}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[#EFECE4] dark:bg-[#1C2A2D]">
                    <div
                      style={{ width: `${Math.max(5, pct)}%` }}
                      className="h-full rounded-full bg-[#A87B3E]"
                    />
                  </div>
                  <p className="text-xs text-[#667578] tabular-nums dark:text-[#8B9A9D]">
                    {cat.units} unit disewa sepanjang riwayat transaksi
                  </p>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </section>
  );
}
