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
  couponCode?: string | null;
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

        <div className="space-y-6 text-[#1D1F30] dark:text-[#F4F2FA] print:text-[#1D1F30]">
          {/* Studio Header */}
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#E5DFF2] pb-4 dark:border-[#2D3049] print:border-[#DCD6EC]">
            <div>
              <p className="font-display text-2xl font-bold tracking-[0.04em] text-[#4A497A] dark:text-[#B9B4F4] print:text-[#4A497A]">
                BUMB RENTAL
              </p>
              <p className="text-xs text-[#6C6B84] dark:text-[#9190AB] print:text-[#4D4C66]">
                Sewa Kostum, Properti, Lighting, Geber &amp; Busana Acara
              </p>
              <p className="mt-1 font-mono-tabular text-xs text-[#4D4C66] dark:text-[#C2C0D6] print:text-[#4D4C66]">
                WhatsApp Layanan: +62 858-4845-4265
              </p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-[11px] font-semibold tracking-[0.12em] text-[#82629C] uppercase dark:text-[#DFBCEF]">
                BUKTI TAGIHAN &amp; KWITANSI SEWA
              </p>
              <p className="mt-1 font-mono-tabular text-base font-bold">
                {receipt.rentalCode || receipt.bookingCode}
              </p>
              {receipt.bookingCode && receipt.rentalCode ? (
                <p className="font-mono-tabular text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                  Kode Booking: {receipt.bookingCode}
                </p>
              ) : null}
              <p className="mt-1 text-[11px] text-[#6C6B84] dark:text-[#9190AB]">
                Dicetak: {formatDateID(getTodayWIB())}
              </p>
            </div>
          </div>

          {/* Customer & Rental Period */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-lg border border-[#E5DFF2] bg-[#F8F5FC]/90 p-4 text-xs dark:border-[#2D3049] dark:bg-[#212438] print:bg-[#F8F5FC] print:border-[#DCD6EC]">
            <div className="space-y-1">
              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#6C6B84] uppercase dark:text-[#9190AB]">
                Data Penyewa
              </p>
              <p className="text-sm font-semibold">{receipt.customerName}</p>
              {receipt.customerPhone ? (
                <p className="font-mono-tabular">{receipt.customerPhone}</p>
              ) : null}
              {receipt.organizationName ? (
                <p className="text-[#4D4C66] dark:text-[#C2C0D6] print:text-[#4D4C66]">
                  {receipt.organizationName}
                </p>
              ) : null}
            </div>
            <div className="space-y-1 sm:text-right">
              <p className="text-[10px] font-semibold tracking-[0.1em] text-[#6C6B84] uppercase dark:text-[#9190AB]">
                Jadwal &amp; Status Pembayaran
              </p>
              <p className="font-semibold tabular-nums">
                {formatDateID(receipt.startDate)} – {formatDateID(receipt.endDate)} ({days}{' '}
                hari)
              </p>
              {receipt.expectedReturnDate ? (
                <p className="text-[#4D4C66] dark:text-[#C2C0D6] print:text-[#4D4C66]">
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
          <div className="overflow-hidden rounded-lg border border-[#E5DFF2] dark:border-[#2D3049] print:border-[#DCD6EC]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#E5DFF2] bg-[#F5F1FB] text-[11px] font-semibold text-[#4D4C66] dark:border-[#2D3049] dark:bg-[#212438] dark:text-[#C2C0D6] print:bg-[#F5F1FB] print:text-[#4D4C66]">
                <tr>
                  <th className="px-3.5 py-2.5">Barang / Perlengkapan</th>
                  <th className="px-3.5 py-2.5 text-center">Qty</th>
                  <th className="px-3.5 py-2.5 text-right">Tarif/hari</th>
                  <th className="px-3.5 py-2.5 text-right">Subtotal ({days} hr)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E5DFF2] dark:divide-[#2D3049] print:divide-[#E5DFF2]">
                {receipt.items.map((item, idx) => (
                  <tr key={idx}>
                    <td className="px-3.5 py-2.5">
                      <p className="font-medium">{item.productName}</p>
                      {item.sku ? (
                        <p className="font-mono-tabular text-[10px] text-[#6C6B84] dark:text-[#9190AB]">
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
                <p className="font-semibold text-[#4D4C66] dark:text-[#C2C0D6] print:text-[#4D4C66]">
                  Rincian Pembayaran Diajukan
                </p>
                <div className="space-y-1 rounded-lg border border-[#E5DFF2] p-3 dark:border-[#2D3049]">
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
              <div className="flex-1 text-[11px] leading-relaxed text-[#6C6B84] dark:text-[#9190AB]">
                Harap tunjukkan kode transaksi beserta kartu identitas asli (KTP/SIM/KTM)
                saat pengambilan barang di studio BUMB RENTAL.
              </div>
            )}

            <div className="w-full sm:w-64 space-y-1.5 text-xs border-t sm:border-t-0 pt-3 sm:pt-0 border-[#E5DFF2] dark:border-[#2D3049]">
              <div className="flex justify-between">
                <span className="text-[#6C6B84] dark:text-[#9190AB]">Subtotal sewa</span>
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
                <div className="flex justify-between gap-2 text-[#1E5643] dark:text-[#9FD8C0]">
                  <span>
                    Diskon{receipt.couponCode ? ` (${receipt.couponCode})` : ''}
                  </span>
                  <span className="font-mono-tabular shrink-0">
                    -{formatIDR(receipt.discountAmount || 0)}
                  </span>
                </div>
              ) : null}
              <div className="flex justify-between border-t border-[#E5DFF2] pt-1.5 text-sm font-bold dark:border-[#2D3049]">
                <span>Total Tagihan</span>
                <span className="font-mono-tabular">{formatIDR(receipt.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[#4A497A] dark:text-[#B9B4F4] print:text-[#4A497A]">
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
                <div className="flex justify-between border-t border-dashed border-[#E5DFF2] pt-1.5 text-[11px] text-[#66457F] dark:border-[#2D3049] dark:text-[#DFBCEF]">
                  <span>Estimasi jaminan (refundable)</span>
                  <span className="font-mono-tabular font-semibold">
                    {formatIDR(receipt.estimatedDeposit || 0)}
                  </span>
                </div>
              ) : null}
            </div>
          </div>

          <div className="no-print flex flex-wrap items-center justify-end gap-2 border-t border-[#E5DFF2] pt-4 dark:border-[#2D3049]">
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
