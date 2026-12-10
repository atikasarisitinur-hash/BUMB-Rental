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
          'bg-[#F5ECD8] text-[#6B4E1B] border-[#D8C6A2] dark:bg-[#3A2E19] dark:text-[#EAD8B1] dark:border-[#68522B]',
      };
    case 'APPROVED':
      return {
        label: 'Disetujui',
        classes:
          'bg-[#E3EFEA] text-[#1E5643] border-[#B6D7C9] dark:bg-[#163128] dark:text-[#9FD8C0] dark:border-[#295948]',
      };
    case 'CONVERTED':
      return {
        label: 'Diserahterimakan',
        classes:
          'bg-[#DCE7E5] text-[#245253] border-[#B3CECA] dark:bg-[#1B3334] dark:text-[#9AD1CF] dark:border-[#2F5B5D]',
      };
    case 'REJECTED':
      return {
        label: 'Ditolak',
        classes:
          'bg-[#F7E5E5] text-[#8B2B2B] border-[#E4BEBE] dark:bg-[#3A1C1C] dark:text-[#F0AAAA] dark:border-[#693232]',
      };
    case 'CANCELLED':
      return {
        label: 'Dibatalkan',
        classes:
          'bg-[#ECEAE3] text-[#516063] border-[#D6D1C4] dark:bg-[#232D30] dark:text-[#A9B5B7] dark:border-[#39474B]',
      };
    default:
      return {
        label: status,
        classes:
          'bg-[#ECEAE3] text-[#516063] border-[#D6D1C4] dark:bg-[#232D30] dark:text-[#A9B5B7] dark:border-[#39474B]',
      };
  }
}

export function getRentalStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'CONFIRMED':
      return {
        label: 'Terkonfirmasi · Belum keluar',
        classes:
          'bg-[#F5ECD8] text-[#6B4E1B] border-[#D8C6A2] dark:bg-[#3A2E19] dark:text-[#EAD8B1] dark:border-[#68522B]',
      };
    case 'ONGOING':
      return {
        label: 'Sedang disewa',
        classes:
          'bg-[#DCE7E5] text-[#245253] border-[#B3CECA] dark:bg-[#1B3334] dark:text-[#9AD1CF] dark:border-[#2F5B5D]',
      };
    case 'OVERDUE':
      return {
        label: 'Terlambat',
        classes:
          'bg-[#F7E5E5] text-[#8B2B2B] border-[#E4BEBE] dark:bg-[#3A1C1C] dark:text-[#F0AAAA] dark:border-[#693232]',
      };
    case 'COMPLETED':
      return {
        label: 'Selesai',
        classes:
          'bg-[#E3EFEA] text-[#1E5643] border-[#B6D7C9] dark:bg-[#163128] dark:text-[#9FD8C0] dark:border-[#295948]',
      };
    default:
      return {
        label: status,
        classes:
          'bg-[#ECEAE3] text-[#516063] border-[#D6D1C4] dark:bg-[#232D30] dark:text-[#A9B5B7] dark:border-[#39474B]',
      };
  }
}

export function getPaymentStatusPresentation(status: string): StatusPresentation {
  switch (status) {
    case 'PAID':
    case 'RECORDED':
      return {
        label: 'Tercatat',
        classes:
          'bg-[#E3EFEA] text-[#1E5643] border-[#B6D7C9] dark:bg-[#163128] dark:text-[#9FD8C0] dark:border-[#295948]',
      };
    case 'PARTIAL':
      return {
        label: 'Parsial',
        classes:
          'bg-[#E4EDF4] text-[#295375] border-[#BDD3E5] dark:bg-[#1B2D3D] dark:text-[#9EC6E6] dark:border-[#304E69]',
      };
    case 'PENDING':
      return {
        label: 'Menunggu',
        classes:
          'bg-[#F5ECD8] text-[#6B4E1B] border-[#D8C6A2] dark:bg-[#3A2E19] dark:text-[#EAD8B1] dark:border-[#68522B]',
      };
    case 'VOIDED':
      return {
        label: 'Dibatalkan',
        classes:
          'bg-[#F7E5E5] text-[#8B2B2B] border-[#E4BEBE] dark:bg-[#3A1C1C] dark:text-[#F0AAAA] dark:border-[#693232]',
      };
    default:
      return {
        label: 'Belum dicatat',
        classes:
          'bg-[#ECEAE3] text-[#516063] border-[#D6D1C4] dark:bg-[#232D30] dark:text-[#A9B5B7] dark:border-[#39474B]',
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
