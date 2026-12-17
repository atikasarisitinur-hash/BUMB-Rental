import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatIDR(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

export function formatDateID(dateStr?: string | null): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function computeDaysInclusive(start: string, end: string): number {
  const s = new Date(`${start}T00:00:00Z`).getTime();
  const e = new Date(`${end}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function computeOverdueDays(
  deadlineStr?: string | null,
  referenceDateStr: string = getTodayWIB()
): number {
  if (!deadlineStr) return 0;
  const dl = new Date(`${deadlineStr.slice(0, 10)}T00:00:00Z`).getTime();
  const ref = new Date(`${referenceDateStr.slice(0, 10)}T00:00:00Z`).getTime();
  if (Number.isNaN(dl) || Number.isNaN(ref) || ref <= dl) return 0;
  return Math.max(0, Math.round((ref - dl) / 86400000));
}

export function normalizeIndonesianPhone(raw: string): string {
  const cleaned = (raw || '').replace(/[\s\-().]/g, '');
  if (cleaned.startsWith('+62')) {
    return `0${cleaned.slice(3).replace(/\D/g, '')}`;
  }
  if (cleaned.startsWith('62')) {
    return `0${cleaned.slice(2).replace(/\D/g, '')}`;
  }
  return cleaned.replace(/\D/g, '');
}

export function isValidIndonesianPhone(raw: string): boolean {
  const normalized = normalizeIndonesianPhone(raw);
  return /^08[1-9][0-9]{7,11}$/.test(normalized);
}

export function toWhatsAppUrl(raw: string, message?: string): string | null {
  const normalized = normalizeIndonesianPhone(raw);
  if (!/^08[1-9][0-9]{7,11}$/.test(normalized)) return null;
  const intl = `62${normalized.slice(1)}`;
  return message
    ? `https://wa.me/${intl}?text=${encodeURIComponent(message)}`
    : `https://wa.me/${intl}`;
}

export interface StatusPresentation {
  label: string;
  classes: string;
}

export function getBookingStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'PENDING':
      return {
        label: 'Menunggu konfirmasi',
        classes:
          'bg-[#FAF0F6] text-[#7D4265] border-[#E7C6D9] dark:bg-[#2F1F30] dark:text-[#ECC2DA] dark:border-[#5D3754]',
      };
    case 'APPROVED':
      return {
        label: 'Disetujui',
        classes:
          'bg-[#E6F6EE] text-[#1D5C43] border-[#BBE2CE] dark:bg-[#173228] dark:text-[#9BE0C2] dark:border-[#2B5C49]',
      };
    case 'CONVERTED':
      return {
        label: 'Diserahterimakan',
        classes:
          'bg-[#EBE9FA] text-[#3E3D6E] border-[#CBC7EC] dark:bg-[#232242] dark:text-[#C5C2F5] dark:border-[#403E72]',
      };
    case 'REJECTED':
      return {
        label: 'Ditolak',
        classes:
          'bg-[#FCEEF0] text-[#8B2B2B] border-[#EBC4CB] dark:bg-[#3A1C24] dark:text-[#F0AAAA] dark:border-[#69323F]',
      };
    case 'CANCELLED':
      return {
        label: 'Dibatalkan',
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
    default:
      return {
        label: status,
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
  }
}

export function getRentalStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'Siap diambil · Belum keluar',
        classes:
          'bg-[#FAF0F6] text-[#7D4265] border-[#E7C6D9] dark:bg-[#2F1F30] dark:text-[#ECC2DA] dark:border-[#5D3754]',
      };
    case 'ONGOING':
      return {
        label: 'Sedang disewa',
        classes:
          'bg-[#EBE9FA] text-[#3E3D6E] border-[#CBC7EC] dark:bg-[#232242] dark:text-[#C5C2F5] dark:border-[#403E72]',
      };
    case 'OVERDUE':
      return {
        label: 'Lewat masa sewa',
        classes:
          'bg-[#FCEEF0] text-[#8B2B2B] border-[#EBC4CB] dark:bg-[#3A1C24] dark:text-[#F0AAAA] dark:border-[#69323F]',
      };
    case 'COMPLETED':
      return {
        label: 'Selesai',
        classes:
          'bg-[#E6F6EE] text-[#1D5C43] border-[#BBE2CE] dark:bg-[#173228] dark:text-[#9BE0C2] dark:border-[#2B5C49]',
      };
    default:
      return {
        label: status,
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
  }
}

export function getPaymentStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'PAID':
      return {
        label: 'Lunas',
        classes:
          'bg-[#E6F6EE] text-[#1D5C43] border-[#BBE2CE] dark:bg-[#173228] dark:text-[#9BE0C2] dark:border-[#2B5C49]',
      };
    case 'RECORDED':
      return {
        label: 'Tercatat',
        classes:
          'bg-[#E6F6EE] text-[#1D5C43] border-[#BBE2CE] dark:bg-[#173228] dark:text-[#9BE0C2] dark:border-[#2B5C49]',
      };
    case 'PARTIAL':
      return {
        label: 'Dibayar Sebagian (DP)',
        classes:
          'bg-[#EAF1FC] text-[#324D82] border-[#C5D5F2] dark:bg-[#1D2842] dark:text-[#B4C8F5] dark:border-[#334670]',
      };
    case 'PENDING':
      return {
        label: 'Menunggu Verifikasi',
        classes:
          'bg-[#FAF0F6] text-[#7D4265] border-[#E7C6D9] dark:bg-[#2F1F30] dark:text-[#ECC2DA] dark:border-[#5D3754]',
      };
    case 'PENDING_BOOKING':
      return {
        label: 'Menunggu Persetujuan',
        classes:
          'bg-[#FAF0F6] text-[#7D4265] border-[#E7C6D9] dark:bg-[#2F1F30] dark:text-[#ECC2DA] dark:border-[#5D3754]',
      };
    case 'VOIDED':
      return {
        label: 'Dibatalkan',
        classes:
          'bg-[#FCEEF0] text-[#8B2B2B] border-[#EBC4CB] dark:bg-[#3A1C24] dark:text-[#F0AAAA] dark:border-[#69323F]',
      };
    default:
      return {
        label: 'Belum Dibayar',
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
  }
}

export function getConditionLabel(cond: string): string {
  switch (cond) {
    case 'BAIK':
      return 'Baik';
    case 'PERLU_PERBAIKAN':
      return 'Perlu perbaikan';
    case 'BELUM_DIPERIKSA':
      return 'Belum diperiksa';
    default:
      return cond;
  }
}

export function getAvailabilityLabel(avail: string): string {
  switch (avail) {
    case 'TERSEDIA':
      return 'Tersedia';
    case 'SEDANG_DISEWA':
      return 'Sedang disewa';
    case 'PERLU_PERAWATAN':
      return 'Perlu perawatan';
    case 'TIDAK_TERSEDIA':
      return 'Tidak tersedia';
    default:
      return avail;
  }
}

export function getTodayWIB(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function addDaysWIB(offsetDays: number): string {
  const base = getTodayWIB();
  const dt = new Date(`${base}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return base;
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

export function getComplaintStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'OPEN':
      return {
        label: 'Menunggu',
        classes:
          'bg-[#FAF0F6] text-[#7D4265] border-[#E7C6D9] dark:bg-[#2F1F30] dark:text-[#ECC2DA] dark:border-[#5D3754]',
      };
    case 'IN_PROGRESS':
      return {
        label: 'Diproses',
        classes:
          'bg-[#EAF1FC] text-[#324D82] border-[#C5D5F2] dark:bg-[#1D2842] dark:text-[#B4C8F5] dark:border-[#334670]',
      };
    case 'RESOLVED':
      return {
        label: 'Selesai',
        classes:
          'bg-[#E6F6EE] text-[#1D5C43] border-[#BBE2CE] dark:bg-[#173228] dark:text-[#9BE0C2] dark:border-[#2B5C49]',
      };
    case 'CLOSED':
      return {
        label: 'Ditutup',
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
    default:
      return {
        label: status,
        classes:
          'bg-[#F1ECF9] text-[#4D4C66] border-[#DCD6EC] dark:bg-[#232539] dark:text-[#B9B7CE] dark:border-[#393C59]',
      };
  }
}

export function getComplaintPriorityLabel(priority: string): string {
  switch (priority) {
    case 'HIGH':
      return 'Prioritas Tinggi';
    case 'MEDIUM':
      return 'Prioritas Sedang';
    case 'LOW':
      return 'Prioritas Rendah';
    default:
      return priority;
  }
}

export function getExpenseCategoryLabel(category: string): string {
  switch (category) {
    case 'OPERATIONAL':
      return 'Operasional Studio';
    case 'MAINTENANCE':
      return 'Perawatan & Laundry';
    case 'PROCUREMENT':
      return 'Pengadaan Aset';
    case 'OTHER':
      return 'Lainnya';
    default:
      return category;
  }
}

export function downloadCsv(
  filename: string,
  headers: string[],
  rows: Array<Array<string | number | null | undefined>>
): void {
  const escapeCell = (val: string | number | null | undefined) => {
    const rawStr = val === null || val === undefined ? '' : String(val);
    const safeStr =
      typeof val !== 'number' && /^[=+\-@\t\r]/.test(rawStr) ? `'${rawStr}` : rawStr;
    if (/[",\n\r]/.test(safeStr)) {
      return `"${safeStr.replace(/"/g, '""')}"`;
    }
    return safeStr;
  };
  const csvBody = [
    headers.map(escapeCell).join(','),
    ...rows.map((r) => r.map(escapeCell).join(',')),
  ].join('\r\n');
  const blob = new Blob([`\uFEFF${csvBody}`], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

