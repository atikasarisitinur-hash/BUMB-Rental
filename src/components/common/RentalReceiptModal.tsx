import * as React from 'react';
import { Printer } from 'lucide-react';
import {
  computeDaysInclusive,
  formatDateID,
  formatIDR,
  getPaymentStatusPresentation,
  getTodayWIB,
} from '../../lib/utils.ts';
import { Button } from '../ui/button.tsx';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '../ui/dialog.tsx';

export interface ReceiptItem {
  productName: string;
  sku?: string | null;
  quantity: number;
  dailyRate: number;
  subtotal: number;
}

export interface ReceiptPayment {
  paymentCode: string;
  paymentPlan: string;
  paymentMethod: string;
  paymentDate: string;
  amount: number;
  status: string;
}

export interface RentalReceiptData {
  bookingCode?: string | null;
  rentalCode?: string | null;
  customerName: string;
  customerPhone?: string | null;
  organizationName?: string | null;
  startDate: string;
  endDate: string;
  expectedReturnDate?: string | null;
  actualReturnDate?: string | null;
  subtotalAmount: number;
  lateFee?: number;
  lateDays?: number;
  lateRatePerDay?: number;
  damageFee?: number;
  additionalCharges?: number;
  discountAmount?: number;
  estimatedDeposit?: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: string;
  items: ReceiptItem[];
  payments?: ReceiptPayment[];
}

export function RentalReceiptModal({
  open,
  onClose,
  receipt,
}: {
  open: boolean;
  onClose: () => void;
  receipt: RentalReceiptData | null;
}) {
  const handlePrint = () => {
    if (typeof window === 'undefined') return;
    document.body.classList.add('printing-receipt');
    const cleanup = () => {
      document.body.classList.remove('printing-receipt');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
    window.setTimeout(cleanup, 1500);
  };

  if (!receipt) return null;

  const days = computeDaysInclusive(receipt.startDate, receipt.endDate);
  const remaining = Math.max(0, receipt.totalAmount - receipt.paidAmount);
  const pst = getPaymentStatusPresentation(receipt.paymentStatus);
  const extraCharges = (receipt.damageFee || 0) + (receipt.additionalCharges || 0);

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="print-receipt-dialog max-w-2xl p-6 sm:p-8">
        <DialogHeader className="no-print">
          <DialogTitle className="sr-only">
            Kwitansi Penyewaan {receipt.rentalCode || receipt.bookingCode}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-6 text-[#131F22] dark:text-[#F2F0EA] print:text-[#131F22]">
          {/* Studio Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E2DDD1] pb-4 dark:border-[#243438] print:border-[#D6D1C4]">
            <div>
              <p className="font-display text-2xl font-bold tracking-[0.04em] text-[#1E5657] dark:text-[#7BC0C2] print:text-[#1E5657]">
                BUMB RENTAL
              </p>
              <p className="text-xs text-[#667578] dark:text-[#8B9A9D] print:text-[#516063]">
                Sewa Kostum, Properti, Lighting, Geber &amp; Busana Acara
              </p>
              <p className="mt-1 font-mono-tabular text-xs text-[#485659] dark:text-[#BCC7C9] print:text-[#485659]">
                WhatsApp Layanan: +62 858-4845-4265
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-[#A87B3E] uppercase">
                BUKTI TAGIHAN &amp; KWITANSI SEWA
              </p>
              <p className="mt-1 font-mono-tabular text-base font-bold">
                {receipt.rentalCode || receipt.bookingCode}
              </p>
              {receipt.bookingCode && receipt.rentalCode ? (
                <p className="font-mono-tabular text-[11px] text-[#667578] dark:text-[#8B9A9D]">
                  Kode Booking: {receipt.bookingCode}
                </p>
              ) : null}
              <p className="mt-1 text-[11px] text-[#667578] dark:text-[#8B9A9D]">
                Dicetak: {formatDateID(getTodayWIB())}
              </p>
            </div>
          </div>

          {/* Customer & Rental Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-[#E2DDD1] bg-[#F7F5EF]/80 p-4 text-xs dark:border-[#243438] dark:bg-[#1C2A2D] print:bg-[#F7F5EF] print:border-[#D6D1C4]">
            <div className="space-y-1">
              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667578] uppercase">
                Data Penyewa
              </p>
              <p className="text-sm font-semibold">{receipt.customerName}</p>
              {receipt.customerPhone ? (
                <p className="font-mono-tabular">{receipt.customerPhone}</p>
              ) : null}
              {receipt.organizationName ? (
                <p className="text-[#485659] dark:text-[#BCC7C9] print:text-[#485659]">
                  {receipt.organizationName}
                </p>
              ) : null}
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#667578] uppercase">
                Jadwal &amp; Status Pembayaran
              </p>
              <p className="font-semibold tabular-nums">
                {formatDateID(receipt.startDate)} – {formatDateID(receipt.endDate)} ({days}{' '}
                hari)
              </p>
              {receipt.expectedReturnDate ? (
                <p className="text-[#485659] dark:text-[#BCC7C9] print:text-[#485659]">
                  Batas kembali: {formatDateID(receipt.expectedReturnDate)}
                </p>
              ) : null}
              <span
                className={`mt-1 inline-flex rounded border px-2 py-0.5 text-[11px] font-semibold ${pst.classes}`}
              >
                {pst.label}
              </span>
            </div>
          </div>

          {/* Items Table */}
          <div className="overflow-hidden rounded-lg border border-[#E2DDD1] dark:border-[#243438] print:border-[#D6D1C4]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E2DDD1] bg-[#F4F2EC] text-[11px] font-semibold text-[#516063] dark:border-[#243438] dark:bg-[#1C2A2D] dark:text-[#BCC7C9] print:bg-[#F4F2EC] print:text-[#516063]">
                <tr>
                  <th className="px-3.5 py-2.5">Barang / Perlengkapan</th>
                  <th className="px-3.5 py-2.5 text-center">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Tarif/hari</th>
                  <th className="px-3.5 py-2.5 text-right">Subtotal ({days} hr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2DDD1] dark:divide-[#243438] print:divide-[#E2DDD1]">
                {receipt.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-medium">{item.productName}</p>
                      {item.sku ? (
                        <p className="font-mono-tabular text-[10px] text-[#667578]">
                          {item.sku}
                        </p>
                      ) : null}
                    </td>
                    <td className="px-3.5 py-2.5 text-center font-mono-tabular">
                      {item.quantity}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular">
                      {formatIDR(item.dailyRate)}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-mono-tabular font-semibold">
                      {formatIDR(item.subtotal)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Financial Totals */}
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-5">
            {receipt.payments && receipt.payments.length > 0 ? (
              <div className="flex-1 space-y-1.5 text-xs">
                <p className="font-semibold text-[#485659] dark:text-[#BCC7C9] print:text-[#485659]">
                  Rincian Pembayaran Diajukan
                </p>
                <div className="space-y-1 rounded-lg border border-[#E2DDD1] p-3 dark:border-[#243438]">
                  {receipt.payments.map((p, i) => (
                    <div key={i} className="flex items-center justify-between gap-2">
                      <span className="font-mono-tabular">
                        {p.paymentCode} · {p.paymentPlan} ({p.paymentMethod})
                      </span>
                      <span className="font-mono-tabular font-semibold">
                        {formatIDR(p.amount)} ·{' '}
                        {p.status === 'RECORDED'
                          ? 'Sah'
                          : p.status === 'PENDING'
                          ? 'Menunggu'
                          : 'Batal'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="flex-1 text-[11px] leading-relaxed text-[#667578]">
                Harap tunjukkan kode transaksi beserta kartu identitas asli (KTP/SIM/KTM)
                saat pengambilan barang di studio BUMB RENTAL.
              </div>
            )}

            <div className="w-full sm:w-64 space-y-1.5 text-xs border-t sm:border-t-0 pt-3 sm:pt-0 border-[#E2DDD1]">
              <div className="flex justify-between">
                <span className="text-[#667578]">Subtotal sewa</span>
                <span className="font-mono-tabular">{formatIDR(receipt.subtotalAmount)}</span>
              </div>
              {(receipt.lateFee || 0) > 0 ? (
                <div className="flex justify-between gap-2 text-[#8B2B2B] dark:text-[#F0AAAA]">
                  <span>
                    Denda keterlambatan
                    {(receipt.lateDays || 0) > 0
                      ? ` (${receipt.lateDays} hr × ${formatIDR(receipt.lateRatePerDay ?? 25000)})`
                      : ''}
                  </span>
                  <span className="font-mono-tabular shrink-0">{formatIDR(receipt.lateFee || 0)}</span>
                </div>
              ) : null}
              {extraCharges > 0 ? (
                <div className="flex justify-between text-[#8B2B2B] dark:text-[#F0AAAA]">
                  <span>Biaya rusak / tambahan</span>
                  <span className="font-mono-tabular">{formatIDR(extraCharges)}</span>
                </div>
              ) : null}
              {(receipt.discountAmount || 0) > 0 ? (
                <div className="flex justify-between text-[#1E5643] dark:text-[#9FD8C0]">
                  <span>Diskon</span>
                  <span className="font-mono-tabular">
                    -{formatIDR(receipt.discountAmount || 0)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[#E2DDD1] pt-1.5 text-sm font-bold dark:border-[#243438]">
                <span>Total Tagihan</span>
                <span className="font-mono-tabular">{formatIDR(receipt.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#1E5657] dark:text-[#7BC0C2] print:text-[#1E5657]">
                <span>Sudah dibayar</span>
                <span className="font-mono-tabular font-semibold">
                  {formatIDR(receipt.paidAmount)}
                </span>
              </div>
              <div className="flex justify-between font-semibold">
                <span>Sisa tagihan</span>
                <span className="font-mono-tabular">{formatIDR(remaining)}</span>
              </div>
              {(receipt.estimatedDeposit || 0) > 0 ? (
                <div className="flex justify-between border-t border-dashed border-[#E2DDD1] pt-1.5 text-[11px] text-[#6B4E1B] dark:border-[#243438] dark:text-[#D8C6A2]">
                  <span>Estimasi jaminan (refundable)</span>
                  <span className="font-mono-tabular font-semibold">
                    {formatIDR(receipt.estimatedDeposit || 0)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-[#E2DDD1] pt-4 dark:border-[#243438]">
            <Button type="button" variant="secondary" onClick={onClose}>
              Tutup
            </Button>
            <Button type="button" onClick={handlePrint}>
              <Printer className="h-4 w-4" />
              Cetak / Simpan PDF
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
