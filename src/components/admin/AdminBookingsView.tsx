import * as React from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  CreditCard,
  Download,
  Image as ImageIcon,
  Printer,
  RefreshCw,
  Search,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext.tsx';
import { apiFetch } from '../../lib/api.ts';
import {
  downloadCsv,
  formatDateID,
  formatIDR,
  getBookingStatusPresentation,
  getPaymentStatusPresentation,
  getTodayWIB,
  toWhatsAppUrl,
} from '../../lib/utils.ts';
import {
  RentalReceiptModal,
  type RentalReceiptData,
} from '../common/RentalReceiptModal.tsx';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';
import { type FeedbackModalState } from '../ui/feedback-modal.tsx';
import { Input, Textarea } from '../ui/input.tsx';

interface AdminBookingsViewProps {
  initialBookingId?: number;
  externalSearch?: string;
  onFeedback: (fb: FeedbackModalState) => void;
  onOpenRentals: () => void;
}

export function AdminBookingsView({
  initialBookingId,
  externalSearch,
  onFeedback,
  onOpenRentals,
}: AdminBookingsViewProps) {
  const { appUser } = useAuth();
  const isAdmin = appUser?.role === 'ADMIN';

  const [bookings, setBookings] = React.useState<any[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [statusFilter, setStatusFilter] = React.useState('ALL');
  const [search, setSearch] = React.useState(externalSearch || '');

  const [selectedId, setSelectedId] = React.useState<number | null>(
    initialBookingId ?? null
  );
  const [receiptModalData, setReceiptModalData] =
    React.useState<RentalReceiptData | null>(null);

  React.useEffect(() => {
    if (initialBookingId !== undefined) {
      setSelectedId(initialBookingId);
    }
  }, [initialBookingId]);

  React.useEffect(() => {
    if (externalSearch !== undefined) {
      setSearch(externalSearch);
    }
  }, [externalSearch]);

  const [detail, setDetail] = React.useState<any>(null);
  const [loadingDetail, setLoadingDetail] = React.useState(false);
  const [adminNotes, setAdminNotes] = React.useState('');
  const [submitting, setSubmitting] = React.useState(false);
  const [proofPreview, setProofPreview] = React.useState<{
    code: string;
    url: string;
    amount: number;
  } | null>(null);

  const loadBookings = React.useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ bookings: any[] }>('/api/admin/bookings');
      setBookings(res.bookings);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  const loadDetail = React.useCallback(async (id: number) => {
    setLoadingDetail(true);
    try {
      const res = await apiFetch<any>(`/api/admin/bookings/${id}`);
      setDetail(res);
      setAdminNotes(res.booking.adminNotes || '');
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'PENYEWAAN / GAGAL',
        title: 'Gagal memuat detail penyewaan',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setLoadingDetail(false);
    }
  }, [onFeedback]);

  React.useEffect(() => {
    if (selectedId) loadDetail(selectedId);
  }, [selectedId, loadDetail]);

  const handleDecision = async (decision: 'APPROVE' | 'REJECT' | 'CANCEL') => {
    if (!selectedId) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/bookings/${selectedId}/decision`, {
        method: 'POST',
        body: JSON.stringify({ decision, adminNotes }),
      });
      await loadDetail(selectedId);
      await loadBookings();
      onFeedback({
        open: true,
        kicker: 'PENYEWAAN / DIPERBARUI',
        title:
          decision === 'APPROVE'
            ? 'Penyewaan disetujui'
            : decision === 'REJECT'
            ? 'Pengajuan penyewaan ditolak'
            : 'Penyewaan dibatalkan',
        description:
          decision === 'APPROVE'
            ? 'Jadwal terkunci dan transaksi rental berstatus Terkonfirmasi telah dibuat menunggu serah terima fisik.'
            : 'Status permintaan telah diperbarui dan dicatat pada riwayat pelanggan.',
        tone: decision === 'APPROVE' ? 'success' : 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'PENYEWAAN / KONFLIK JADWAL',
        title: 'Tidak dapat menyetujui penyewaan',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async (
    paymentId: number,
    status: 'RECORDED' | 'VOIDED' = 'RECORDED'
  ) => {
    if (!selectedId) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/admin/payments/${paymentId}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadDetail(selectedId);
      onFeedback({
        open: true,
        kicker: status === 'RECORDED' ? 'PEMBAYARAN / DIVERIFIKASI' : 'PEMBAYARAN / DIBATALKAN',
        title:
          status === 'RECORDED'
            ? 'Pembayaran pelanggan tercatat sebagai pendapatan'
            : 'Konfirmasi pembayaran dibatalkan',
        description:
          status === 'RECORDED'
            ? 'Status tagihan telah diperbarui. Lanjutkan ke serah terima fisik saat pengambilan.'
            : 'Tagihan tetap terbuka agar pelanggan dapat mengirim ulang bukti pembayaran yang benar.',
        tone: status === 'RECORDED' ? 'success' : 'info',
      });
    } catch (err: any) {
      onFeedback({
        open: true,
        kicker: 'PEMBAYARAN / GAGAL',
        title: 'Gagal memproses status pembayaran',
        description: err.message,
        tone: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const filtered = React.useMemo(() => {
    return bookings.filter((b) => {
      const matchStatus = statusFilter === 'ALL' || b.status === statusFilter;
      const q = search.trim().toLowerCase();
      const matchSearch =
        !q ||
        b.bookingCode.toLowerCase().includes(q) ||
        (b.customer?.fullName || '').toLowerCase().includes(q) ||
        (b.customer?.organizationName || '').toLowerCase().includes(q);
      return matchStatus && matchSearch;
    });
  }, [bookings, statusFilter, search]);

  const handleExportCsv = () => {
    const headers = [
      'Kode Booking',
      'Pelanggan',
      'No HP',
      'Organisasi',
      'Perlengkapan',
      'Tanggal Mulai',
      'Tanggal Selesai',
      'Kupon',
      'Diskon (IDR)',
      'Estimasi Total (IDR)',
      'Rencana Bayar',
      'Status',
    ];
    const rows = filtered.map((b) => [
      b.bookingCode,
      b.customer?.fullName || '',
      b.customer?.phone || '',
      b.customer?.organizationName || '',
      (b.items || []).map((i: any) => `${i.productName} (x${i.quantity})`).join('; '),
      b.startDate,
      b.endDate,
      b.couponCode || '',
      b.discountAmount || 0,
      b.estimatedTotal || 0,
      b.preferredPaymentPlan || 'DP',
      getBookingStatusPresentation(b.status).label,
    ]);
    downloadCsv(`pengajuan-sewa-bumb-${getTodayWIB()}.csv`, headers, rows);
  };

  // PAGE 17 — DETAIL BOOKING VIEW
  if (selectedId && detail) {
    const b = detail.booking;
    const st = getBookingStatusPresentation(b.status);
    const hasConflict = detail.availability?.some((a: any) => !a.isAvailable);

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
              CRM / Detail Penyewaan
            </p>
            <h1 className="mt-1 font-display text-3xl font-semibold">
              Detail penyewaan{' '}
              <span className="font-mono-tabular text-2xl">{b.bookingCode}</span>
            </h1>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setSelectedId(null);
              setDetail(null);
            }}
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke daftar penyewaan
          </Button>
        </div>

        {/* Status Alert Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5DFF2] bg-white/95 px-5 py-3.5 dark:border-[#2D3049] dark:bg-[#181A2A]">
          <div className="flex items-center gap-3 text-sm">
            <span
              className={`inline-flex rounded-md border px-2.5 py-1 text-xs font-semibold ${st.classes}`}
            >
              {st.label}
            </span>
            <span className="text-[#4D4C66] dark:text-[#C2C0D6]">
              Diajukan pada {formatDateID(b.createdAt)}
            </span>
          </div>
          {detail.linkedRental ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() =>
                  setReceiptModalData({
                    bookingCode: b.bookingCode,
                    rentalCode: detail.linkedRental.rentalCode,
                    customerName: detail.customer?.fullName || 'Pelanggan',
                    customerPhone: detail.customer?.phone || undefined,
                    organizationName: detail.customer?.organizationName || undefined,
                    startDate: detail.linkedRental.startDate || b.startDate,
                    endDate: detail.linkedRental.endDate || b.endDate,
                    expectedReturnDate:
                      detail.linkedRental.expectedReturnDate || b.returnDeadline,
                    actualReturnDate: detail.linkedRental.actualReturnDate,
                    paymentStatus: detail.linkedRental.paymentStatus,
                    subtotalAmount:
                      detail.linkedRental.subtotalAmount ??
                      b.subtotalAmount ??
                      b.estimatedTotal,
                    lateFee: detail.linkedRental.lateFee ?? 0,
                    damageFee: detail.linkedRental.damageFee ?? 0,
                    additionalCharges: detail.linkedRental.additionalCharges ?? 0,
                    discountAmount:
                      detail.linkedRental.discountAmount ?? b.discountAmount ?? 0,
                    couponCode:
                      detail.linkedRental.couponCode ?? b.couponCode ?? undefined,
                    totalAmount: detail.linkedRental.totalAmount,
                    paidAmount: detail.linkedRental.paidAmount,
                    items: (b.items || []).map((it: any) => ({
                      productName: it.productName,
                      sku: it.sku,
                      quantity: it.quantity,
                      dailyRate: it.dailyRate,
                      subtotal: it.subtotal,
                    })),
                    payments: detail.linkedPayments || [],
                  })
                }
              >
                <Printer className="h-3.5 w-3.5" />
                Cetak Kwitansi
              </Button>
              <Button size="sm" variant="outline" onClick={onOpenRentals}>
                Buka Transaksi {detail.linkedRental.rentalCode} →
              </Button>
            </div>
          ) : null}
        </div>

        {loadingDetail ? (
          <p className="text-sm text-[#6C6B84] dark:text-[#9190AB]">Memeriksa bentrok jadwal...</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Column 1: Pelanggan */}
            <div className="lg:col-span-4 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
              <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                Pelanggan
              </p>
              <div className="space-y-2.5 text-sm">
                <div>
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Nama</p>
                  <p className="font-semibold">{detail.customer?.fullName}</p>
                </div>
                <div>
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">WhatsApp</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-mono-tabular">{detail.customer?.phone || '-'}</p>
                    {toWhatsAppUrl(
                      detail.customer?.phone,
                      `Halo ${detail.customer?.fullName || ''}, kami dari Tim BUMB RENTAL terkait pengajuan sewa ${b.bookingCode}.`
                    ) ? (
                      <a
                        href={
                          toWhatsAppUrl(
                            detail.customer?.phone,
                            `Halo ${detail.customer?.fullName || ''}, kami dari Tim BUMB RENTAL terkait pengajuan sewa ${b.bookingCode}.`
                          ) ?? undefined
                        }
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-xs font-semibold text-[#4A497A] hover:underline dark:text-[#B9B4F4]"
                      >
                        Chat WhatsApp ↗
                      </a>
                    ) : null}
                  </div>
                </div>
                <div>
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Organisasi / Keperluan
                  </p>
                  <p>
                    {detail.customer?.organizationName || '-'}
                    {b.purpose ? ` · ${b.purpose}` : ''}
                  </p>
                </div>
                {b.customerNotes ? (
                  <div className="rounded-lg bg-[#F6F2FC] p-3 text-xs dark:bg-[#212438]">
                    <span className="font-semibold">Catatan pelanggan: </span>
                    {b.customerNotes}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Column 2: Item & Periode + Stock Verification */}
            <div className="lg:col-span-4 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
              <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
                Item &amp; Periode
              </p>
              <div className="rounded-lg bg-[#F8F5FC] p-3.5 text-sm dark:bg-[#212438]">
                <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">Periode sewa</p>
                <p className="font-semibold tabular-nums">
                  {formatDateID(b.startDate)} – {formatDateID(b.endDate)}
                </p>
                <p className="mt-1 font-mono-tabular text-xs font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                  Estimasi: {formatIDR(b.estimatedTotal)} · Rencana:{' '}
                  {b.preferredPaymentPlan === 'COD'
                    ? 'COD Lokasi'
                    : b.preferredPaymentPlan === 'FULL'
                    ? 'Bayar Penuh'
                    : 'DP'}
                </p>
                {(b.discountAmount || 0) > 0 ? (
                  <p className="mt-1 font-mono-tabular text-[11px] font-semibold text-[#1D5C43] dark:text-[#9BE0C2]">
                    Kupon {b.couponCode || 'Diskon'}: -{formatIDR(b.discountAmount)} (dari{' '}
                    {formatIDR(b.subtotalAmount ?? b.estimatedTotal + b.discountAmount)})
                  </p>
                ) : null}
              </div>

              <div className="space-y-2.5">
                {detail.availability?.map((av: any) => (
                  <div
                    key={av.productId}
                    className={`rounded-lg border p-3 text-xs ${
                      av.isAvailable
                        ? 'border-[#BBE2CE] bg-[#E6F6EE]/70 text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228]/70 dark:text-[#9BE0C2]'
                        : 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-semibold">{av.productName}</span>
                      <span className="font-mono-tabular font-bold">
                        Minta {av.requestedQty}
                      </span>
                    </div>
                    <p className="mt-1 opacity-90">
                      {av.isAvailable
                        ? `Bebas bentrok (${av.availableForDates} unit tersedia pada tanggal ini)`
                        : av.conflictReason}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            {/* Column 3: Keputusan */}
            <div className="lg:col-span-4 rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 flex flex-col justify-between dark:border-[#2D3049] dark:bg-[#181A2A]">
              <div className="space-y-4">
                <p className="text-xs font-semibold tracking-[0.12em] text-[#7A639B] uppercase dark:text-[#DFBCEF]">
                  Keputusan Admin
                </p>

                <div
                  className={`flex items-start gap-2 rounded-lg p-3 text-xs ${
                    hasConflict
                      ? 'bg-[#F7E5E5] text-[#8B2B2B] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                      : 'bg-[#FAF0F6] text-[#66457F] dark:bg-[#281E3B] dark:text-[#DFBCEF]'
                  }`}
                >
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    {hasConflict
                      ? 'Terdeteksi konflik stok pada rentang tanggal yang diminta.'
                      : 'Perlu verifikasi admin. Persetujuan akan membuat transaksi Terkonfirmasi sebelum serah terima fisik.'}
                  </span>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold">
                    Catatan admin
                  </label>
                  <Textarea
                    value={adminNotes}
                    onChange={(e) => setAdminNotes(e.target.value)}
                    placeholder="Tambahkan catatan jadwal pengambilan atau alasan penolakan..."
                  />
                </div>
              </div>

              {b.status === 'PENDING' ? (
                <div className="space-y-2.5 pt-2">
                  <Button
                    className="w-full"
                    disabled={submitting || hasConflict}
                    onClick={() => handleDecision('APPROVE')}
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Setujui penyewaan
                  </Button>
                  <Button
                    variant="danger"
                    className="w-full"
                    disabled={submitting}
                    onClick={() => handleDecision('REJECT')}
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak permintaan
                  </Button>
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    {b.status === 'APPROVED'
                      ? 'Penyewaan disetujui. Pelanggan dapat membayar DP/Lunas melalui Lacak & Bayar, lalu staf melakukan serah terima fisik di Rental aktif.'
                      : 'Keputusan telah dicatat untuk permintaan ini.'}
                  </p>
                  {detail.linkedRental ? (
                    <Button
                      size="sm"
                      variant="secondary"
                      className="w-full"
                      onClick={onOpenRentals}
                    >
                      Buka Rental aktif ({detail.linkedRental.rentalCode}) →
                    </Button>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Linked Payment & Invoice Verification Panel */}
        {!loadingDetail && detail.linkedRental ? (
          <div className="rounded-xl border border-[#E5DFF2] bg-white/95 p-5 space-y-4 dark:border-[#2D3049] dark:bg-[#181A2A]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-[#4A497A] dark:text-[#B9B4F4]" />
                <h2 className="text-sm font-semibold">
                  Tagihan &amp; Pembayaran Terkait ({detail.linkedRental.rentalCode})
                </h2>
              </div>
              {(() => {
                const pst = getPaymentStatusPresentation(detail.linkedRental.paymentStatus);
                return (
                  <span
                    className={`inline-flex rounded-md border px-2.5 py-0.5 text-xs font-semibold ${pst.classes}`}
                  >
                    {pst.label} · Terbayar {formatIDR(detail.linkedRental.paidAmount)} /{' '}
                    {formatIDR(detail.linkedRental.totalAmount)}
                  </span>
                );
              })()}
            </div>

            {detail.linkedPayments?.length ? (
              <div className="divide-y divide-[#E5DFF2] rounded-lg border border-[#E5DFF2] dark:divide-[#2D3049] dark:border-[#2D3049]">
                {detail.linkedPayments.map((p: any) => (
                  <div
                    key={p.id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                  >
                    <div>
                      <span className="font-mono-tabular font-semibold">{p.paymentCode}</span> ·{' '}
                      <span className="font-semibold text-[#4A497A] dark:text-[#B9B4F4]">
                        {p.paymentPlan === 'COD'
                          ? 'COD'
                          : p.paymentPlan === 'DP'
                          ? 'DP'
                          : 'Penuh'}
                      </span>{' '}
                      · {p.paymentMethod} · {formatDateID(p.paymentDate)}
                      {p.referenceNote ? (
                        <p className="text-[#4D4C66] dark:text-[#C2C0D6]">
                          {p.referenceNote}
                        </p>
                      ) : null}
                      {p.proofImageUrl ? (
                        <button
                          type="button"
                          onClick={() =>
                            setProofPreview({
                              code: p.paymentCode,
                              url: p.proofImageUrl,
                              amount: p.amount,
                            })
                          }
                          className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-[#D5CCF0] bg-[#EFE8FB]/75 px-2.5 py-1 text-[11px] font-semibold text-[#4A497A] hover:bg-[#EFE8FB] cursor-pointer dark:border-[#3C4063] dark:bg-[#1F213B] dark:text-[#B9B4F4]"
                        >
                          <ImageIcon className="h-3.5 w-3.5" />
                          Lihat Bukti Foto
                        </button>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono-tabular text-sm font-bold">
                        {formatIDR(p.amount)}
                      </span>
                      {p.status === 'PENDING' ? (
                        isAdmin ? (
                          <div className="flex items-center gap-1.5">
                            <Button
                              size="sm"
                              disabled={submitting}
                              onClick={() => handleVerifyPayment(p.id, 'RECORDED')}
                            >
                              Verifikasi tercatat
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={submitting}
                              onClick={() => handleVerifyPayment(p.id, 'VOIDED')}
                            >
                              Tolak
                            </Button>
                          </div>
                        ) : (
                          <span className="rounded-md border border-[#DFBCEF] bg-[#FAF0F6] px-2 py-0.5 font-semibold text-[#66457F] dark:border-[#4B3969] dark:bg-[#281E3B] dark:text-[#DFBCEF]">
                            Menunggu verifikasi Admin
                          </span>
                        )
                      ) : (
                        <span
                          className={`rounded-md border px-2 py-0.5 font-semibold ${
                            p.status === 'VOIDED'
                              ? 'border-[#E4BEBE] bg-[#F7E5E5] text-[#8B2B2B] dark:border-[#693232] dark:bg-[#3A1C1C] dark:text-[#F0AAAA]'
                              : 'border-[#BBE2CE] bg-[#E6F6EE] text-[#1D5C43] dark:border-[#2B5C49] dark:bg-[#173228] dark:text-[#9BE0C2]'
                          }`}
                        >
                          {p.status === 'RECORDED'
                            ? 'Tercatat'
                            : p.status === 'VOIDED'
                            ? 'Dibatalkan'
                            : p.status}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                Belum ada konfirmasi pembayaran dari pelanggan untuk transaksi ini.
              </p>
            )}
          </div>
        ) : null}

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

  // PAGE 15 — BOOKING INBOX LIST
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-[#4A497A] uppercase dark:text-[#B9B4F4]">
            CRM / Kotak Masuk Permintaan
          </p>
          <h1 className="mt-1 font-display text-3xl font-semibold">Pengajuan penyewaan masuk</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={loadBookings} disabled={loading}>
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
        </div>
      </div>

      {/* Filters & Segmented Status Tabs */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#E5DFF2] bg-white/95 p-1 dark:border-[#2D3049] dark:bg-[#181A2A]">
          {[
            { key: 'ALL', label: 'Semua' },
            { key: 'PENDING', label: 'Menunggu' },
            { key: 'APPROVED', label: 'Disetujui' },
            { key: 'CONVERTED', label: 'Diserahterimakan' },
            { key: 'REJECTED', label: 'Ditolak' },
            { key: 'CANCELLED', label: 'Dibatalkan' },
          ].map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === tab.key
                  ? 'bg-[#4A497A] text-white dark:bg-[#8E89E6] dark:text-[#11121D]'
                  : 'text-[#4D4C66] hover:text-[#1D1F30] dark:text-[#C2C0D6] dark:hover:text-[#F4F2FA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C6B84] dark:text-[#9190AB]" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari kode penyewaan atau pelanggan..."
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
                <th className="px-5 py-3">Perlengkapan</th>
                <th className="px-5 py-3">Periode</th>
                <th className="px-5 py-3 text-right">Estimasi</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049]">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Memuat pengajuan penyewaan...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-xs text-[#6C6B84] dark:text-[#9190AB]">
                    Tidak ada pengajuan penyewaan pada filter ini.
                  </td>
                </tr>
              ) : (
                filtered.map((b) => {
                  const st = getBookingStatusPresentation(b.status);
                  return (
                    <tr
                      key={b.id}
                      className="hover:bg-[#F6F2FC]/60 dark:hover:bg-[#212438]/60"
                    >
                      <td className="px-5 py-3.5 font-mono-tabular font-semibold whitespace-nowrap">
                        {b.bookingCode}
                      </td>
                      <td className="px-5 py-3.5">
                        <p className="font-medium">{b.customer?.fullName}</p>
                        <p className="text-xs text-[#6C6B84] dark:text-[#9190AB]">
                          {b.customer?.phone ? (
                            <span className="font-mono-tabular">{b.customer.phone}</span>
                          ) : null}
                          {b.customer?.organizationName
                            ? `${b.customer?.phone ? ' · ' : ''}${b.customer.organizationName}`
                            : ''}
                        </p>
                      </td>
                      <td className="px-5 py-3.5 text-xs">
                        {b.items?.map((i: any) => `${i.productName} (×${i.quantity})`).join(', ')}
                      </td>
                      <td className="px-5 py-3.5 text-xs tabular-nums whitespace-nowrap">
                        {formatDateID(b.startDate)} – {formatDateID(b.endDate)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono-tabular font-semibold whitespace-nowrap">
                        {formatIDR(b.estimatedTotal)}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${st.classes}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setSelectedId(b.id)}
                        >
                          Detail
                        </Button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
