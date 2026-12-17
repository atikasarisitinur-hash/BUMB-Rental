import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  type AppUser,
  type CatalogCategory,
  type CatalogProduct,
  type CouponDiscountType,
  type DiscountCoupon,
  type InventoryStatusSummary,
  isAuthorizedAdminEmail,
  isAuthorizedAdminUser,
  type RentalPolicy,
  type UserRole,
} from '../types/bumb.ts';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  reconnectFirestore,
} from './firebase.ts';
import {
  addDaysWIB,
  getTodayWIB,
  isValidIndonesianPhone,
  normalizeIndonesianPhone,
} from './utils.ts';

const ORG_ID = 1;

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === 'object' && val !== null && 'toDate' in val) {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string') return val;
  return new Date().toISOString();
}

function normalizeDates<T extends Record<string, any>>(obj: T): T {
  const copy: Record<string, any> = { ...obj };
  for (const key of ['createdAt', 'updatedAt', 'reviewedAt', 'lastInspectedAt']) {
    if (copy[key] !== undefined && copy[key] !== null) {
      copy[key] = toIso(copy[key]);
    }
  }
  return copy as T;
}

function todayStr(): string {
  return getTodayWIB();
}

function shiftDate(dateStr: string, offsetDays: number): string {
  const dt = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(dt.getTime())) return dateStr;
  dt.setUTCDate(dt.getUTCDate() + offsetDays);
  return dt.toISOString().slice(0, 10);
}

function addDaysFromToday(offsetDays: number): string {
  return addDaysWIB(offsetDays);
}

function computeRentalDays(startDate: string, endDate: string): number {
  const s = new Date(`${startDate}T00:00:00Z`).getTime();
  const e = new Date(`${endDate}T00:00:00Z`).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e < s) return 0;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

function datesOverlap(aStart: string, aEnd: string, bStart: string, bEnd: string): boolean {
  return aStart <= bEnd && bStart <= aEnd;
}

function makeCode(prefix: string): string {
  const suffix = Date.now().toString().slice(-4) + Math.floor(10 + Math.random() * 89);
  return `${prefix}-${suffix}`.toUpperCase();
}

function slugify(input: string, fallback = 'item'): string {
  const s = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return s || fallback;
}

function sanitizeSku(input: string, fallback: string): string {
  const s = input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '-')
    .replace(/(^-|-$)/g, '');
  return (s || fallback).slice(0, 40);
}

function sanitizeCouponCode(input: string): string {
  return String(input || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]+/g, '')
    .slice(0, 32);
}

function computeDiscountFromCoupon(
  coupon: Pick<DiscountCoupon, 'discountType' | 'discountValue' | 'maxDiscountAmount'>,
  subtotal: number
): number {
  const base = Math.max(0, Number(subtotal) || 0);
  if (base <= 0) return 0;
  if (coupon.discountType === 'PERCENT') {
    let raw = Math.round((base * Number(coupon.discountValue || 0)) / 100);
    if (coupon.maxDiscountAmount != null && Number(coupon.maxDiscountAmount) > 0) {
      raw = Math.min(raw, Number(coupon.maxDiscountAmount));
    }
    return Math.max(0, Math.min(base, raw));
  }
  return Math.max(0, Math.min(base, Math.round(Number(coupon.discountValue || 0))));
}

function sanitizeImageInput(url?: string | null): string | null {
  if (url === undefined || url === null) return null;
  const trimmed = String(url).trim();
  if (!trimmed) return null;
  if (trimmed.length > 780_000) {
    throw new Error('Ukuran gambar terlalu besar untuk disimpan. Silakan kompres terlebih dahulu.');
  }
  return trimmed;
}

function hashUidToPositiveInt(uid: string): number {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) {
    h ^= uid.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) + 1000;
}

let idSeqCounter = 0;
function generateId(offset = 0): number {
  idSeqCounter = (idSeqCounter + 1) % 100;
  return Date.now() * 100 + ((offset + idSeqCounter) % 100);
}

// ==========================================
// STATIC FALLBACK SEED DATA (UNAUTHENTICATED SAFE)
// ==========================================

const NOW_ISO = new Date().toISOString();

export const DEFAULT_POLICY: RentalPolicy = {
  id: 1,
  organizationId: ORG_ID,
  title: 'SOP & Regulasi Penyewaan BUMB RENTAL',
  summary:
    'Ketentuan resmi penyewaan busana, kostum, pencahayaan, backdrop, dan properti acara untuk masyarakat umum, instansi, komunitas, maupun produksi panggung.',
  pickupLeadDays: 1,
  returnGraceDays: 1,
  identityCardRequired: true,
  identityRuleText:
    'Penyewa wajib membawa dan menunjukkan kartu identitas asli yang masih berlaku (KTP / SIM / KTM) saat pengambilan barang di lokasi sebagai verifikasi serah terima.',
  minDpPercent: 50,
  lateFeePerDay: 25000,
  lateFeeRuleText:
    'Keterlambatan pengembalian melewati batas H+1 setelah hari acara dikenakan denda Rp 25.000 per hari keterlambatan per transaksi.',
  damagePolicyText:
    'Penyewa wajib menjaga kebersihan dan keutuhan barang. Kerusakan ringan/berat, noda permanen, atau kehilangan komponen akan dikenakan biaya perbaikan/penggantian sesuai pemeriksaan pengembalian.',
  paymentInstructions:
    'Transfer Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental / Scan QRIS Resmi di menu Lacak & Bayar / Bayar COD saat pengambilan barang (H-1).',
  qrisImageUrl: null,
  qrisLabel: 'QRIS BUMB RENTAL Studio',
  bankAccountInfo: 'Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental Studio',
  codEnabled: true,
  codRuleText:
    'Pembayaran COD / tunai penuh dibayarkan di lokasi saat pengambilan barang (H-1) dengan verifikasi kartu identitas asli.',
  rulesJson: [
    {
      id: 'sop-1',
      code: 'SOP-01',
      title: 'Alur Waktu Sewa (H-1 Ambil · Hari Acara · H+1 Kembali)',
      description:
        'Barang dapat diambil paling cepat 1 hari sebelum tanggal mulai acara (H-1), digunakan selama jumlah hari acara yang disewa, dan wajib dikembalikan maksimal 1 hari setelah tanggal selesai acara (H+1).',
    },
    {
      id: 'sop-2',
      code: 'SOP-02',
      title: 'Wajib Kartu Identitas Asli Saat Pengambilan',
      description:
        'Penanggung jawab wajib membawa KTP/SIM/KTM asli saat serah terima fisik. Petugas mencatat verifikasi identitas tanpa menyimpan salinan dokumen sensitif secara sembarangan.',
    },
    {
      id: 'sop-3',
      code: 'SOP-03',
      title: 'Pembayaran & Penguncian Jadwal Setelah Disetujui',
      description:
        'Setelah pengajuan penyewaan disetujui Tim BUMB RENTAL, penyewa wajib melakukan pembayaran DP minimal 50% atau pelunasan melalui Transfer/QRIS/Tunai untuk mengunci unit sebelum serah terima.',
    },
    {
      id: 'sop-4',
      code: 'SOP-04',
      title: 'Keterlambatan, Kerusakan & Pemeriksaan Pengembalian',
      description:
        'Keterlambatan melewati H+1 dikenakan denda Rp 25.000/hari. Seluruh barang diperiksa kelengkapan dan kondisi fisiknya saat pengembalian; kerusakan atau barang hilang dikenakan biaya perbaikan/penggantian.',
    },
    {
      id: 'sop-5',
      code: 'SOP-05',
      title: 'Larangan Modifikasi Permanen & Perawatan Mandiri',
      description:
        'Dilarang memotong, mengelem permanen, atau mencuci paksa busana berbahan khusus/bordir dengan mesin cuci. Perawatan khusus ditangani oleh tim gudang setelah pengembalian.',
    },
  ],
  updatedAt: NOW_ISO,
};

const DEFAULT_CATEGORIES: CatalogCategory[] = [
  {
    id: 1,
    organizationId: ORG_ID,
    name: 'Kostum',
    slug: 'kostum-teater',
    description: 'Kostum panggung dramatik, busana sejarah, bangsawan, dan karakter lakon.',
    sortOrder: 1,
  },
  {
    id: 2,
    organizationId: ORG_ID,
    name: 'Pakaian kasual & formal',
    slug: 'pakaian-kasual-formal',
    description: 'Jas, blazer, kemeja panggung, dan busana kontemporer untuk produksi modern.',
    sortOrder: 2,
  },
  {
    id: 3,
    organizationId: ORG_ID,
    name: 'Backdrop / Geber',
    slug: 'backdrop-geber',
    description: 'Layar panggung lukis tangan, kain beludru hitam, dan geber latar adegan.',
    sortOrder: 3,
  },
  {
    id: 4,
    organizationId: ORG_ID,
    name: 'Lighting',
    slug: 'lighting',
    description: 'Lampu PAR LED, Fresnel panggung, dimmer pack, dan perlengkapan tata cahaya.',
    sortOrder: 4,
  },
  {
    id: 5,
    organizationId: ORG_ID,
    name: 'Properti',
    slug: 'properti',
    description: 'Lentera kuningan, koper antik, naskah properti, dan perlengkapan tangan aktor.',
    sortOrder: 5,
  },
];

const DEFAULT_COUPONS: Array<Omit<DiscountCoupon, 'createdAt' | 'updatedAt'>> = [
  {
    id: 1,
    organizationId: ORG_ID,
    code: 'TEATERKAWAN',
    title: 'Diskon Sesama Komunitas Teater (20%)',
    description:
      'Tarif persahabatan khusus sesama sanggar, komunitas teater independen, maupun grup seni pertunjukan.',
    audienceNote: 'Khusus sesama komunitas teater',
    discountType: 'PERCENT',
    discountValue: 20,
    maxDiscountAmount: null,
    minSubtotal: 100000,
    maxUses: null,
    usedCount: 0,
    validFrom: null,
    validUntil: null,
    isActive: true,
  },
  {
    id: 2,
    organizationId: ORG_ID,
    code: 'PENTASKAMPUS',
    title: 'Promo Pementasan Mahasiswa & Pelajar',
    description:
      'Potongan 15% (maksimal Rp 150.000) untuk UKM teater kampus, OSIS, dan produksi drama sekolah.',
    audienceNote: 'Teater kampus & sekolah',
    discountType: 'PERCENT',
    discountValue: 15,
    maxDiscountAmount: 150000,
    minSubtotal: 150000,
    maxUses: null,
    usedCount: 0,
    validFrom: null,
    validUntil: null,
    isActive: true,
  },
];

const DEFAULT_PRODUCTS_RAW = [
  {
    id: 1,
    organizationId: ORG_ID,
    categoryId: 1,
    sku: 'KST-001',
    name: 'Jubah Bangsawan Klasik Bordir Kuningan',
    slug: 'jubah-bangsawan-klasik',
    description:
      'Busana karakter bangsawan berbahan linen tenun gelap dengan sulaman benang kuningan antik dan kancing logam klasik. Cocok untuk naskah drama sejarah dan kolosal.',
    sizeSpec: 'All Size (M–L) · Panjang bahu 46 cm',
    materialNote: 'Linen tenun & benang metalik antik (dry clean only)',
    dailyRate: 65000,
    depositAmount: 100000,
    imageUrl: '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
    isActive: true,
  },
  {
    id: 2,
    organizationId: ORG_ID,
    categoryId: 1,
    sku: 'KST-002',
    name: 'Setelan Beskap Demang & Kain Parang',
    slug: 'setelan-beskap-demang',
    description:
      'Kostum tokoh pejabat era kolonial-nusantara lengkap dengan kain bawahan motif parang klasik serta bros saku kuningan.',
    sizeSpec: 'L (Lingkar dada 108 cm)',
    materialNote: 'Katun tebal & batik tulis arsip',
    dailyRate: 55000,
    depositAmount: 80000,
    imageUrl: '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
    isActive: true,
  },
  {
    id: 3,
    organizationId: ORG_ID,
    categoryId: 2,
    sku: 'PKF-001',
    name: 'Setelan Blazer Wol Arang & Celana Linen Krem',
    slug: 'setelan-blazer-wol-arang',
    description:
      'Potongan tailored rapi untuk karakter eksekutif, mahasiswa, atau adegan drama realis kontemporer.',
    sizeSpec: 'M & L tersedia (2 set)',
    materialNote: 'Wol campuran & linen breathable',
    dailyRate: 50000,
    depositAmount: 75000,
    imageUrl: '/src/assets/images/busana_blazer_studio_1797492042053.jpg',
    isActive: true,
  },
  {
    id: 4,
    organizationId: ORG_ID,
    categoryId: 2,
    sku: 'PKF-002',
    name: 'Mantel Panjang Detektif & Syal Tenun',
    slug: 'mantel-panjang-detektif',
    description:
      'Overcoat bernuansa arsip mineral untuk karakter penyidik, jurnalis, atau lakon noir.',
    sizeSpec: 'L–XL Unisex',
    materialNote: 'Gabardin katun tahan kusut',
    dailyRate: 45000,
    depositAmount: 60000,
    imageUrl: '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
    isActive: true,
  },
  {
    id: 5,
    organizationId: ORG_ID,
    categoryId: 3,
    sku: 'BGP-001',
    name: 'Geber Panggung Hitam 4×6m',
    slug: 'geber-panggung-hitam',
    description:
      'Backdrop panggung kain geber warna hitam pekat doff dengan lipatan jatuh rapi dan lubang tali gantungan di sisi atas.',
    sizeSpec: '400 cm × 600 cm · Berat 9 kg',
    materialNote: 'Katun kanvas & beludru hitam doff anti-silau lampu panggung',
    dailyRate: 120000,
    depositAmount: 150000,
    imageUrl: '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
    isActive: true,
  },
  {
    id: 6,
    organizationId: ORG_ID,
    categoryId: 4,
    sku: 'LGT-001',
    name: 'Lampu Panggung PAR LED 54×3W Warm & RGB',
    slug: 'lampu-par-led-54',
    description:
      'Unit lampu sorot panggung bodi metal hitam doff dengan braket gantung ganda dan dukungan kontrol DMX512.',
    sizeSpec: '180W · DMX 7-Channel + Kabel Power 3m',
    materialNote: 'Die-cast aluminum housing dengan pengait C-clamp',
    dailyRate: 75000,
    depositAmount: 150000,
    imageUrl: '/src/assets/images/lampu_par_studio_1797492044701.jpg',
    isActive: true,
  },
  {
    id: 7,
    organizationId: ORG_ID,
    categoryId: 5,
    sku: 'PRP-001',
    name: 'Set Properti Lentera Kuningan & Koper Kayu',
    slug: 'set-lentera-koper-kayu',
    description:
      'Paket properti tangan aktor era klasik meliputi lentera kuningan LED aman panggung, buku naskah kulit, dan koper kayu berengsel kuningan.',
    sizeSpec: 'Koper 45×30×14 cm · Lentera tinggi 28 cm',
    materialNote: 'Kuningan antik, kayu jati ringan, & kaca aman',
    dailyRate: 40000,
    depositAmount: 50000,
    imageUrl: '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
    isActive: true,
  },
  {
    id: 8,
    organizationId: ORG_ID,
    categoryId: 5,
    sku: 'PRP-002',
    name: 'Meja Tulis Klasik Lipat & Kursi Kayu Adegan',
    slug: 'meja-tulis-klasik-lipat',
    description:
      'Furnitur panggung ringan mudah dibongkar pasang untuk set ruang tamu atau ruang kerja dramatik.',
    sizeSpec: '90×55×75 cm · Dapat dilipat datar',
    materialNote: 'Kayu pinus finishing walnut matte',
    dailyRate: 60000,
    depositAmount: 75000,
    imageUrl: '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
    isActive: true,
  },
];

const DEFAULT_INVENTORY_RAW: InventoryStatusSummary[] = [
  {
    id: 1,
    organizationId: ORG_ID,
    productId: 1,
    assetCode: 'AST-001',
    location: 'Lemari Kostum A-1',
    totalQuantity: 4,
    availableQuantity: 3,
    rentedQuantity: 1,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: '1 unit sedang dipinjam UKM Teater Ruang.',
  },
  {
    id: 2,
    organizationId: ORG_ID,
    productId: 2,
    assetCode: 'AST-002',
    location: 'Lemari Kostum A-2',
    totalQuantity: 3,
    availableQuantity: 2,
    rentedQuantity: 0,
    maintenanceQuantity: 1,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'PERLU_PERBAIKAN',
    availabilityStatus: 'TERSEDIA',
    notes: '1 unit sedang dijahit ulang pada kancing kerah.',
  },
  {
    id: 3,
    organizationId: ORG_ID,
    productId: 3,
    assetCode: 'AST-003',
    location: 'Rak Gantung B-1',
    totalQuantity: 5,
    availableQuantity: 4,
    rentedQuantity: 1,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: null,
  },
  {
    id: 4,
    organizationId: ORG_ID,
    productId: 4,
    assetCode: 'AST-004',
    location: 'Rak Gantung B-3',
    totalQuantity: 2,
    availableQuantity: 1,
    rentedQuantity: 0,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: 'Stok mendekati batas minimum.',
  },
  {
    id: 5,
    organizationId: ORG_ID,
    productId: 5,
    assetCode: 'AST-005',
    location: 'Rak Gulung Geber C-1',
    totalQuantity: 2,
    availableQuantity: 2,
    rentedQuantity: 0,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 1,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: null,
  },
  {
    id: 6,
    organizationId: ORG_ID,
    productId: 6,
    assetCode: 'AST-006',
    location: 'Box Flightcase D-2',
    totalQuantity: 8,
    availableQuantity: 6,
    rentedQuantity: 2,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 3,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: null,
  },
  {
    id: 7,
    organizationId: ORG_ID,
    productId: 7,
    assetCode: 'AST-007',
    location: 'Rak Properti E-1',
    totalQuantity: 4,
    availableQuantity: 4,
    rentedQuantity: 0,
    maintenanceQuantity: 0,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'BAIK',
    availabilityStatus: 'TERSEDIA',
    notes: null,
  },
  {
    id: 8,
    organizationId: ORG_ID,
    productId: 8,
    assetCode: 'AST-008',
    location: 'Gudang Kayu E-4',
    totalQuantity: 2,
    availableQuantity: 1,
    rentedQuantity: 0,
    maintenanceQuantity: 1,
    damagedQuantity: 0,
    unavailableQuantity: 0,
    lowStockThreshold: 2,
    physicalCondition: 'PERLU_PERBAIKAN',
    availabilityStatus: 'PERLU_PERAWATAN',
    notes: 'Engsel lipat 1 unit perlu pengencangan.',
  },
];

// ==========================================
// COLLECTION READ HELPERS
// ==========================================

function isTransientOfflineError(err: unknown): boolean {
  const code = (err as { code?: string })?.code;
  const msg = err instanceof Error ? err.message : String(err || '');
  return (
    code === 'unavailable' ||
    msg.includes('client is offline') ||
    msg.includes('Failed to get document because the client is offline')
  );
}

async function withOfflineRetry<T>(fn: () => Promise<T>, retries = 3): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientOfflineError(err) || attempt === retries) {
        throw err;
      }
      await reconnectFirestore();
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr;
}

async function listOrgCollection<T extends Record<string, any>>(
  collectionName: string,
  maxItems = 300
): Promise<T[]> {
  try {
    const q = query(
      collection(db, collectionName),
      where('organizationId', '==', ORG_ID),
      limit(maxItems)
    );
    const snap = await withOfflineRetry(() => getDocs(q));
    return snap.docs.map((d) => normalizeDates(d.data()) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

async function listAllScoped<T extends Record<string, any>>(
  collectionName: string,
  field: string,
  value: unknown,
  maxItems = 300
): Promise<T[]> {
  try {
    const q = query(collection(db, collectionName), where(field, '==', value), limit(maxItems));
    const snap = await withOfflineRetry(() => getDocs(q));
    return snap.docs.map((d) => normalizeDates(d.data()) as T);
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, collectionName);
  }
}

// ==========================================
// AUTH & PROFILE SYNC + ONE-TIME ADMIN SEED
// ==========================================

let adminSeedPromise: Promise<void> | null = null;

export async function ensureAdminSeeded(adminUid: string): Promise<void> {
  if (adminSeedPromise) return adminSeedPromise;
  adminSeedPromise = (async () => {
    try {
      const orgRef = doc(db, 'organizations', String(ORG_ID));
      const orgSnap = await withOfflineRetry(() => getDoc(orgRef));
      if (orgSnap.exists()) {
        try {
          if (orgSnap.data()?.contactPhone === '+62 812-2880-4120') {
            await withOfflineRetry(() =>
              updateDoc(orgRef, {
                contactPhone: '+62 858-4845-4265',
                updatedAt: serverTimestamp(),
              })
            );
          }
          const cat1Ref = doc(db, 'categories', '1');
          const cat1Snap = await withOfflineRetry(() => getDoc(cat1Ref));
          if (cat1Snap.exists() && cat1Snap.data()?.name === 'Kostum teater') {
            await withOfflineRetry(() =>
              updateDoc(cat1Ref, {
                name: 'Kostum',
                updatedAt: serverTimestamp(),
              })
            );
          }
          const legacyImageUpgrades: Array<{
            id: string;
            legacyUrls: string[];
            nextUrl: string;
            extraFields?: Record<string, string>;
          }> = [
            {
              id: '1',
              legacyUrls: [
                '/src/assets/images/kostum_bangsawan_teater_1796568572887.jpg',
                '/src/assets/images/kostum_bangsawan_pastel_1797489894931.jpg',
                '/src/assets/images/kostum_bangsawan_v2_1797490451357.jpg',
              ],
              nextUrl: '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
            },
            {
              id: '2',
              legacyUrls: [
                '/src/assets/images/kostum_bangsawan_teater_1796568572887.jpg',
                '/src/assets/images/kostum_beskap_demang_1797150482831.jpg',
                '/src/assets/images/beskap_demang_v2_1797490450652.jpg',
                '/assets/pastel/beskap_demang_pastel.svg',
              ],
              nextUrl: '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
            },
            {
              id: '3',
              legacyUrls: [
                '/src/assets/images/setelan_formal_kasual_1796568572722.jpg',
                '/src/assets/images/busana_blazer_pastel_1797489896975.jpg',
              ],
              nextUrl: '/src/assets/images/busana_blazer_studio_1797492042053.jpg',
            },
            {
              id: '4',
              legacyUrls: [
                '/src/assets/images/setelan_formal_kasual_1796568572722.jpg',
                '/src/assets/images/mantel_detektif_trench_1797150485016.jpg',
                '/src/assets/images/mantel_detektif_v2_1797490452728.jpg',
                '/assets/pastel/mantel_detektif_pastel.svg',
              ],
              nextUrl: '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
            },
            {
              id: '5',
              legacyUrls: [
                '/src/assets/images/backdrop_geber_panggung_1796568573302.jpg',
                '/src/assets/images/geber_kanvas_pastel_1797489898953.jpg',
                '/src/assets/images/geber_hitam_v2_1797490454304.jpg',
              ],
              nextUrl: '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
              extraFields: {
                name: 'Geber Panggung Hitam 4×6m',
                description:
                  'Backdrop panggung kain geber warna hitam pekat doff dengan lipatan jatuh rapi dan lubang tali gantungan di sisi atas.',
                materialNote: 'Katun kanvas & beludru hitam doff anti-silau lampu panggung',
              },
            },
            {
              id: '6',
              legacyUrls: [
                '/src/assets/images/lampu_par_panggung_1796568571749.jpg',
                '/src/assets/images/lampu_par_pastel_1797489897717.jpg',
              ],
              nextUrl: '/src/assets/images/lampu_par_studio_1797492044701.jpg',
            },
            {
              id: '7',
              legacyUrls: [
                '/src/assets/images/properti_panggung_arsip_1796568592378.jpg',
                '/src/assets/images/properti_lentera_pastel_1797489899473.jpg',
                '/src/assets/images/properti_lentera_v2_1797490454121.jpg',
              ],
              nextUrl: '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
            },
            {
              id: '8',
              legacyUrls: [
                '/src/assets/images/properti_panggung_arsip_1796568592378.jpg',
                '/src/assets/images/meja_kursi_lipat_klasik_1797150484675.jpg',
                '/src/assets/images/meja_kursi_v2_1797490456638.jpg',
                '/assets/pastel/meja_kursi_pastel.svg',
              ],
              nextUrl: '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
            },
          ];
          for (const upg of legacyImageUpgrades) {
            const pRef = doc(db, 'products', upg.id);
            const pSnap = await withOfflineRetry(() => getDoc(pRef));
            if (pSnap.exists() && upg.legacyUrls.includes(pSnap.data()?.imageUrl)) {
              await withOfflineRetry(() =>
                updateDoc(pRef, {
                  imageUrl: upg.nextUrl,
                  ...(upg.extraFields && pSnap.data()?.name === 'Geber Kanvas Lukis Tangan 4×6m'
                    ? upg.extraFields
                    : {}),
                  updatedAt: serverTimestamp(),
                })
              );
            }
          }
          const existingCouponsSnap = await withOfflineRetry(() =>
            getDocs(query(collection(db, 'coupons'), limit(1)))
          );
          if (existingCouponsSnap.empty) {
            const couponTs = serverTimestamp();
            const couponBatch = writeBatch(db);
            for (const cp of DEFAULT_COUPONS) {
              couponBatch.set(doc(db, 'coupons', cp.code), {
                ...cp,
                createdByUid: adminUid,
                createdAt: couponTs,
                updatedAt: couponTs,
              });
            }
            await withOfflineRetry(() => couponBatch.commit());
          }
        } catch {
          // ignore transient sync failure
        }
        return;
      }

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      batch.set(orgRef, {
        id: ORG_ID,
        name: 'BUMB RENTAL',
        slug: 'bumb-rental-teater-buih',
        tagline: 'Teater Buih FEB UNDIP',
        contactEmail: 'bumbrental@teaterbuih.id',
        contactPhone: '+62 858-4845-4265',
        address: 'Gedung PKM FEB Universitas Diponegoro, Tembalang, Semarang',
        seeded: true,
        createdAt: ts,
        updatedAt: ts,
      });

      batch.set(doc(db, 'rentalPolicies', '1'), {
        ...DEFAULT_POLICY,
        updatedByUid: adminUid,
        createdAt: ts,
        updatedAt: ts,
      });

      for (const c of DEFAULT_CATEGORIES) {
        batch.set(doc(db, 'categories', String(c.id)), {
          ...c,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      for (const p of DEFAULT_PRODUCTS_RAW) {
        batch.set(doc(db, 'products', String(p.id)), {
          ...p,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      for (const inv of DEFAULT_INVENTORY_RAW) {
        batch.set(doc(db, 'inventory', String(inv.id)), {
          ...inv,
          lastInspectedAt: null,
          createdAt: ts,
          updatedAt: ts,
        });
        batch.set(doc(db, 'inventoryMovements', String(inv.id)), {
          id: inv.id,
          organizationId: ORG_ID,
          productId: inv.productId,
          inventoryId: inv.id,
          movementType: 'INITIAL',
          quantityDelta: inv.totalQuantity,
          referenceCode: inv.assetCode,
          notes: 'Pencatatan stok awal arsip BUMB RENTAL.',
          performedByUid: adminUid,
          createdAt: ts,
        });
      }

      const seedCustomers = [
        {
          id: 1,
          organizationId: ORG_ID,
          ownerUid: adminUid,
          userId: null,
          fullName: 'Nadia Kusuma',
          phone: '081234560111',
          email: 'nadia.kusuma@undip.ac.id',
          organizationName: 'Teater Ruang FIB UNDIP',
          address: 'Jl. Prof. Soedarto SH, Tembalang, Semarang',
          notes: 'Pelanggan tetap produksi tahunan.',
        },
        {
          id: 2,
          organizationId: ORG_ID,
          ownerUid: adminUid,
          userId: null,
          fullName: 'Raka Pratama',
          phone: '081398760222',
          email: 'raka.pratama@komunitaskata.id',
          organizationName: 'Komunitas Seni Kata Semarang',
          address: 'Jl. Menteri Supeno No. 14, Semarang',
          notes: null,
        },
        {
          id: 3,
          organizationId: ORG_ID,
          ownerUid: adminUid,
          userId: null,
          fullName: 'Siti Rahmawati',
          phone: '085640010333',
          email: 'siti.rahma@bemfeb.undip.ac.id',
          organizationName: 'BEM FEB UNDIP · Malam Budaya',
          address: 'Komplek PKM FEB UNDIP, Tembalang',
          notes: null,
        },
        {
          id: 4,
          organizationId: ORG_ID,
          ownerUid: adminUid,
          userId: null,
          fullName: 'Dimas Wijaya',
          phone: '082133440444',
          email: 'dimas@sanggarwayang.id',
          organizationName: 'Sanggar Seni Wiyaga',
          address: 'Jl. Pemuda No. 88, Semarang Tengah',
          notes: null,
        },
      ];
      for (const cust of seedCustomers) {
        batch.set(doc(db, 'customers', String(cust.id)), {
          ...cust,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedBookings = [
        {
          id: 1,
          organizationId: ORG_ID,
          bookingCode: 'BR-240901',
          customerId: 2,
          ownerUid: adminUid,
          userId: null,
          startDate: addDaysFromToday(3),
          endDate: addDaysFromToday(6),
          status: 'PENDING',
          purpose: 'Pementasan Monolog Malam di Taman Budaya Raden Saleh',
          preferredPaymentPlan: 'DP',
          customerNotes: 'Mohon konfirmasi ukuran blazer L jika tersedia.',
          adminNotes: null,
          estimatedTotal: 460000,
          reviewedByUid: null,
          reviewedAt: null,
        },
        {
          id: 2,
          organizationId: ORG_ID,
          bookingCode: 'BR-240902',
          customerId: 3,
          ownerUid: adminUid,
          userId: null,
          startDate: addDaysFromToday(5),
          endDate: addDaysFromToday(7),
          status: 'PENDING',
          purpose: 'Opening Ceremony Ekonomi Kreatif FEB UNDIP',
          preferredPaymentPlan: 'DP',
          customerNotes: 'Perlu 2 unit lampu PAR dan geber kanvas.',
          adminNotes: null,
          estimatedTotal: 810000,
          reviewedByUid: null,
          reviewedAt: null,
        },
        {
          id: 3,
          organizationId: ORG_ID,
          bookingCode: 'BR-240888',
          customerId: 1,
          ownerUid: adminUid,
          userId: null,
          startDate: addDaysFromToday(-2),
          endDate: addDaysFromToday(2),
          status: 'CONVERTED',
          purpose: 'Pentas Studi Lakon Klasik Teater Ruang',
          preferredPaymentPlan: 'DP',
          customerNotes: null,
          adminNotes: 'Disetujui & sudah serah terima di gudang.',
          estimatedTotal: 1075000,
          reviewedByUid: adminUid,
          reviewedAt: addDaysFromToday(-3),
        },
      ];
      for (const b of seedBookings) {
        batch.set(doc(db, 'rentalBookings', String(b.id)), {
          ...b,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedBookingItems = [
        { id: 1, bookingId: 1, bookingDocId: '1', ownerUid: adminUid, productId: 1, quantity: 1, dailyRate: 65000, subtotal: 260000 },
        { id: 2, bookingId: 1, bookingDocId: '1', ownerUid: adminUid, productId: 3, quantity: 1, dailyRate: 50000, subtotal: 200000 },
        { id: 3, bookingId: 2, bookingDocId: '2', ownerUid: adminUid, productId: 5, quantity: 1, dailyRate: 120000, subtotal: 360000 },
        { id: 4, bookingId: 2, bookingDocId: '2', ownerUid: adminUid, productId: 6, quantity: 2, dailyRate: 75000, subtotal: 450000 },
        { id: 5, bookingId: 3, bookingDocId: '3', ownerUid: adminUid, productId: 1, quantity: 1, dailyRate: 65000, subtotal: 325000 },
        { id: 6, bookingId: 3, bookingDocId: '3', ownerUid: adminUid, productId: 6, quantity: 2, dailyRate: 75000, subtotal: 750000 },
      ];
      for (const bi of seedBookingItems) {
        batch.set(doc(db, 'rentalBookingItems', String(bi.id)), {
          ...bi,
          createdAt: ts,
        });
      }

      const seedRentals = [
        {
          id: 1,
          organizationId: ORG_ID,
          rentalCode: 'RN-0412',
          bookingId: 3,
          customerId: 1,
          ownerUid: adminUid,
          startDate: addDaysFromToday(-2),
          endDate: addDaysFromToday(2),
          handoverDate: addDaysFromToday(-2),
          expectedReturnDate: addDaysFromToday(2),
          actualReturnDate: null,
          status: 'ONGOING',
          handoverNotes: 'Diserahkan lengkap beserta flightcase PAR LED dan gantungan kayu.',
          returnNotes: null,
          returnChecklist: null,
          subtotalAmount: 1075000,
          lateFee: 0,
          damageFee: 0,
          additionalCharges: 0,
          discountAmount: 0,
          totalAmount: 1075000,
          paidAmount: 600000,
          paymentStatus: 'PARTIAL',
          createdByUid: adminUid,
          inspectedByUid: null,
        },
        {
          id: 2,
          organizationId: ORG_ID,
          rentalCode: 'RN-0409',
          bookingId: null,
          customerId: 4,
          ownerUid: adminUid,
          startDate: addDaysFromToday(-6),
          endDate: addDaysFromToday(-1),
          handoverDate: addDaysFromToday(-6),
          expectedReturnDate: addDaysFromToday(-1),
          actualReturnDate: null,
          status: 'OVERDUE',
          handoverNotes: '1 set blazer arang untuk sesi foto panggung.',
          returnNotes: null,
          returnChecklist: null,
          subtotalAmount: 300000,
          lateFee: 0,
          damageFee: 0,
          additionalCharges: 0,
          discountAmount: 0,
          totalAmount: 300000,
          paidAmount: 0,
          paymentStatus: 'UNRECORDED',
          createdByUid: adminUid,
          inspectedByUid: null,
        },
        {
          id: 3,
          organizationId: ORG_ID,
          rentalCode: 'RN-0398',
          bookingId: null,
          customerId: 3,
          ownerUid: adminUid,
          startDate: addDaysFromToday(-35),
          endDate: addDaysFromToday(-32),
          handoverDate: addDaysFromToday(-35),
          expectedReturnDate: addDaysFromToday(-32),
          actualReturnDate: addDaysFromToday(-32),
          status: 'COMPLETED',
          handoverNotes: 'Pemakaian acara festival kampus.',
          returnNotes: 'Semua unit kembali lengkap & bersih.',
          returnChecklist: null,
          subtotalAmount: 760000,
          lateFee: 0,
          damageFee: 0,
          additionalCharges: 0,
          discountAmount: 0,
          totalAmount: 760000,
          paidAmount: 760000,
          paymentStatus: 'PAID',
          createdByUid: adminUid,
          inspectedByUid: adminUid,
        },
        {
          id: 4,
          organizationId: ORG_ID,
          rentalCode: 'RN-0385',
          bookingId: null,
          customerId: 2,
          ownerUid: adminUid,
          startDate: addDaysFromToday(-62),
          endDate: addDaysFromToday(-59),
          handoverDate: addDaysFromToday(-62),
          expectedReturnDate: addDaysFromToday(-59),
          actualReturnDate: addDaysFromToday(-59),
          status: 'COMPLETED',
          handoverNotes: 'Produksi pentas akhir semester.',
          returnNotes: 'Kondisi baik, lentera dicek menyala normal.',
          returnChecklist: null,
          subtotalAmount: 640000,
          lateFee: 0,
          damageFee: 0,
          additionalCharges: 0,
          discountAmount: 0,
          totalAmount: 640000,
          paidAmount: 640000,
          paymentStatus: 'PAID',
          createdByUid: adminUid,
          inspectedByUid: adminUid,
        },
      ];
      for (const r of seedRentals) {
        batch.set(doc(db, 'rentalTransactions', String(r.id)), {
          ...r,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedRentalItems = [
        { id: 1, rentalTransactionId: 1, ownerUid: adminUid, productId: 1, quantity: 1, dailyRate: 65000, subtotal: 325000, returnedQuantity: 0, conditionOnReturn: null },
        { id: 2, rentalTransactionId: 1, ownerUid: adminUid, productId: 6, quantity: 2, dailyRate: 75000, subtotal: 750000, returnedQuantity: 0, conditionOnReturn: null },
        { id: 3, rentalTransactionId: 2, ownerUid: adminUid, productId: 3, quantity: 1, dailyRate: 50000, subtotal: 300000, returnedQuantity: 0, conditionOnReturn: null },
        { id: 4, rentalTransactionId: 3, ownerUid: adminUid, productId: 5, quantity: 1, dailyRate: 120000, subtotal: 480000, returnedQuantity: 1, conditionOnReturn: 'BAIK' },
        { id: 5, rentalTransactionId: 3, ownerUid: adminUid, productId: 7, quantity: 2, dailyRate: 40000, subtotal: 280000, returnedQuantity: 2, conditionOnReturn: 'BAIK' },
        { id: 6, rentalTransactionId: 4, ownerUid: adminUid, productId: 1, quantity: 2, dailyRate: 65000, subtotal: 520000, returnedQuantity: 2, conditionOnReturn: 'BAIK' },
        { id: 7, rentalTransactionId: 4, ownerUid: adminUid, productId: 7, quantity: 1, dailyRate: 40000, subtotal: 120000, returnedQuantity: 1, conditionOnReturn: 'BAIK' },
      ];
      for (const ri of seedRentalItems) {
        batch.set(doc(db, 'rentalTransactionItems', String(ri.id)), {
          ...ri,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      // Seed non-PII availability locks for pending bookings + active rentals
      const seedLocks = [
        {
          id: 'B-1-1',
          organizationId: ORG_ID,
          productId: 1,
          kind: 'PENDING_BOOKING',
          sourceType: 'BOOKING',
          sourceId: 1,
          sourceDocId: '1',
          startDate: seedBookings[0].startDate,
          endDate: seedBookings[0].endDate,
          quantity: 1,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'B-1-3',
          organizationId: ORG_ID,
          productId: 3,
          kind: 'PENDING_BOOKING',
          sourceType: 'BOOKING',
          sourceId: 1,
          sourceDocId: '1',
          startDate: seedBookings[0].startDate,
          endDate: seedBookings[0].endDate,
          quantity: 1,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'B-2-5',
          organizationId: ORG_ID,
          productId: 5,
          kind: 'PENDING_BOOKING',
          sourceType: 'BOOKING',
          sourceId: 2,
          sourceDocId: '2',
          startDate: seedBookings[1].startDate,
          endDate: seedBookings[1].endDate,
          quantity: 1,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'B-2-6',
          organizationId: ORG_ID,
          productId: 6,
          kind: 'PENDING_BOOKING',
          sourceType: 'BOOKING',
          sourceId: 2,
          sourceDocId: '2',
          startDate: seedBookings[1].startDate,
          endDate: seedBookings[1].endDate,
          quantity: 2,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'R-1-1',
          organizationId: ORG_ID,
          productId: 1,
          kind: 'RENTAL',
          sourceType: 'RENTAL',
          sourceId: 1,
          sourceDocId: '1',
          startDate: seedRentals[0].startDate,
          endDate: seedRentals[0].expectedReturnDate,
          quantity: 1,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'R-1-6',
          organizationId: ORG_ID,
          productId: 6,
          kind: 'RENTAL',
          sourceType: 'RENTAL',
          sourceId: 1,
          sourceDocId: '1',
          startDate: seedRentals[0].startDate,
          endDate: seedRentals[0].expectedReturnDate,
          quantity: 2,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
        {
          id: 'R-2-3',
          organizationId: ORG_ID,
          productId: 3,
          kind: 'RENTAL',
          sourceType: 'RENTAL',
          sourceId: 2,
          sourceDocId: '2',
          startDate: seedRentals[1].startDate,
          endDate: seedRentals[1].expectedReturnDate,
          quantity: 1,
          status: 'ACTIVE',
          createdByUid: adminUid,
        },
      ];
      for (const lk of seedLocks) {
        batch.set(doc(db, 'availabilityLocks', lk.id), {
          ...lk,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedPayments = [
        {
          id: 1,
          organizationId: ORG_ID,
          paymentCode: 'PAY-0901',
          rentalTransactionId: 1,
          customerId: 1,
          ownerUid: adminUid,
          amount: 600000,
          paymentMethod: 'TRANSFER',
          paymentPlan: 'DP',
          status: 'RECORDED',
          paymentDate: addDaysFromToday(-2),
          referenceNote: 'DP transfer Bank Mandiri a.n. Nadia Kusuma',
          recordedByUid: adminUid,
        },
        {
          id: 2,
          organizationId: ORG_ID,
          paymentCode: 'PAY-0902',
          rentalTransactionId: 1,
          customerId: 1,
          ownerUid: adminUid,
          amount: 475000,
          paymentMethod: 'QRIS',
          paymentPlan: 'FULL',
          status: 'PENDING',
          paymentDate: todayStr(),
          referenceNote: 'Menunggu verifikasi mutasi pelunasan.',
          recordedByUid: adminUid,
        },
        {
          id: 3,
          organizationId: ORG_ID,
          paymentCode: 'PAY-0880',
          rentalTransactionId: 3,
          customerId: 3,
          ownerUid: adminUid,
          amount: 760000,
          paymentMethod: 'TRANSFER',
          paymentPlan: 'FULL',
          status: 'RECORDED',
          paymentDate: addDaysFromToday(-32),
          referenceNote: 'Pelunasan panitia BEM FEB UNDIP.',
          recordedByUid: adminUid,
        },
        {
          id: 4,
          organizationId: ORG_ID,
          paymentCode: 'PAY-0851',
          rentalTransactionId: 4,
          customerId: 2,
          ownerUid: adminUid,
          amount: 640000,
          paymentMethod: 'CASH',
          paymentPlan: 'COD',
          status: 'RECORDED',
          paymentDate: addDaysFromToday(-59),
          referenceNote: 'Tunai saat pengambilan di PKM.',
          recordedByUid: adminUid,
        },
      ];
      for (const py of seedPayments) {
        batch.set(doc(db, 'payments', String(py.id)), {
          ...py,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedExpenses = [
        {
          id: 1,
          organizationId: ORG_ID,
          expenseCode: 'EXP-0101',
          category: 'MAINTENANCE',
          title: 'Laundry & Perawatan Dry Clean Kostum Batch Maret',
          description: 'Perawatan 4 jubah bangsawan dan 3 beskap.',
          amount: 185000,
          expenseDate: addDaysFromToday(-14),
          referenceCode: 'MNT-0011',
          recordedByUid: adminUid,
        },
        {
          id: 2,
          organizationId: ORG_ID,
          expenseCode: 'EXP-0102',
          category: 'PROCUREMENT',
          title: 'Pengadaan Lampu PAR LED & Kabel DMX Tambahan',
          description: 'Penambahan stok pencahayaan panggung.',
          amount: 950000,
          expenseDate: addDaysFromToday(-40),
          referenceCode: 'PO-0014',
          recordedByUid: adminUid,
        },
      ];
      for (const ex of seedExpenses) {
        batch.set(doc(db, 'expenses', String(ex.id)), {
          ...ex,
          createdAt: ts,
        });
      }

      const seedSuppliers = [
        {
          id: 1,
          organizationId: ORG_ID,
          name: 'Konveksi Busana Pusaka Solo',
          contactPerson: 'Bapak Haryanto',
          phone: '081229901122',
          email: 'pusaka.solo@konveksi.id',
          address: 'Jl. Slamet Riyadi No. 210, Surakarta',
          suppliedCategories: 'Kostum teater, Pakaian tradisional & formal',
          notes: 'Pemasok utama bordir kuningan dan beskap panggung.',
        },
        {
          id: 2,
          organizationId: ORG_ID,
          name: 'Cahaya Panggung Nusantara',
          contactPerson: 'Ibu Melati',
          phone: '081127783344',
          email: 'sales@cahayapanggung.co.id',
          address: 'Kawasan Industri Candi Blok B-7, Semarang',
          suppliedCategories: 'Lighting, Kabel DMX, Geber panggung',
          notes: 'Garansi servis unit lampu 1 tahun.',
        },
        {
          id: 3,
          organizationId: ORG_ID,
          name: 'Bengkel Kayu & Properti Arsip',
          contactPerson: 'Mas Bagus',
          phone: '085712349900',
          email: 'bengkelarsip@gmail.com',
          address: 'Banyumanik, Semarang Selatan',
          suppliedCategories: 'Properti panggung, Meja lipat, Perbaikan furnitur',
          notes: null,
        },
      ];
      for (const sup of seedSuppliers) {
        batch.set(doc(db, 'suppliers', String(sup.id)), {
          ...sup,
          createdAt: ts,
        });
      }

      const seedPOs = [
        {
          id: 1,
          organizationId: ORG_ID,
          poCode: 'PO-0015',
          supplierId: 1,
          requestType: 'PURCHASE',
          title: 'Penambahan Stok Mantel Panjang Detektif',
          reason: 'Stok mantel menipis di bawah ambang batas minimum (sisa 1 tersedia).',
          status: 'ORDERED',
          totalCost: 700000,
          requestedByUid: adminUid,
          approvedByUid: adminUid,
          expectedDate: addDaysFromToday(4),
          notes: 'Ukuran M dan L masing-masing 1 potong.',
        },
        {
          id: 2,
          organizationId: ORG_ID,
          poCode: 'PO-0014',
          supplierId: 2,
          requestType: 'PURCHASE',
          title: 'Pengadaan 2 Unit Lampu PAR LED 54×3W',
          reason: 'Persiapan puncak festival teater mahasiswa.',
          status: 'RECEIVED',
          totalCost: 950000,
          requestedByUid: adminUid,
          approvedByUid: adminUid,
          expectedDate: addDaysFromToday(-40),
          notes: null,
        },
      ];
      for (const po of seedPOs) {
        batch.set(doc(db, 'purchaseOrders', String(po.id)), {
          ...po,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const seedPOItems = [
        {
          id: 1,
          purchaseOrderId: 1,
          productId: 4,
          itemName: 'Mantel Panjang Detektif & Syal Tenun',
          quantity: 2,
          unitCost: 350000,
          subtotal: 700000,
          receivedQuantity: 0,
        },
        {
          id: 2,
          purchaseOrderId: 2,
          productId: 6,
          itemName: 'Lampu Panggung PAR LED 54×3W Warm & RGB',
          quantity: 2,
          unitCost: 475000,
          subtotal: 950000,
          receivedQuantity: 2,
        },
      ];
      for (const poi of seedPOItems) {
        batch.set(doc(db, 'purchaseOrderItems', String(poi.id)), {
          ...poi,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      batch.set(doc(db, 'goodsReceipts', '1'), {
        id: 1,
        organizationId: ORG_ID,
        receiptCode: 'GR-0014',
        purchaseOrderId: 2,
        receivedByUid: adminUid,
        receivedDate: addDaysFromToday(-40),
        conditionSummary: 'BAIK',
        notes: '2 unit PAR LED diuji DMX normal dan masuk Box Flightcase D-2.',
        createdAt: ts,
      });

      const seedMaint = [
        {
          id: 1,
          organizationId: ORG_ID,
          maintenanceCode: 'MNT-0012',
          productId: 2,
          inventoryId: 2,
          issueDescription: '2 kancing kerah beskap longgar setelah pementasan minggu lalu.',
          actionTaken: 'Penguatan jahitan benang nilon & pembersihan uap.',
          cost: 35000,
          status: 'IN_PROGRESS',
          reportedDate: addDaysFromToday(-2),
          completedDate: null,
          performedBy: 'Tim BUMB RENTAL',
        },
        {
          id: 2,
          organizationId: ORG_ID,
          maintenanceCode: 'MNT-0013',
          productId: 8,
          inventoryId: 8,
          issueDescription: 'Engsel lipat kaki kanan sedikit goyang.',
          actionTaken: 'Menunggu penggantian sekrup kuningan baru.',
          cost: 25000,
          status: 'SCHEDULED',
          reportedDate: addDaysFromToday(-1),
          completedDate: null,
          performedBy: 'Bengkel Kayu & Properti Arsip',
        },
      ];
      for (const m of seedMaint) {
        batch.set(doc(db, 'maintenanceRecords', String(m.id)), {
          ...m,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      batch.set(doc(db, 'complaints', '1'), {
        id: 1,
        organizationId: ORG_ID,
        complaintCode: 'CMP-0004',
        customerId: 1,
        ownerUid: adminUid,
        rentalTransactionId: 1,
        subject: 'Kabel DMX cadangan kurang 1 meter untuk tata letak panggung',
        description: 'Saat setting panggung di auditorium, kabel DMX 3m agak mepet ke mixer.',
        priority: 'LOW',
        status: 'RESOLVED',
        resolutionNotes: 'Staf telah mengantar kabel ekstensi DMX 5m tanpa biaya tambahan.',
        handledByUid: adminUid,
        createdAt: ts,
        updatedAt: ts,
      });

      for (const cp of DEFAULT_COUPONS) {
        batch.set(doc(db, 'coupons', cp.code), {
          ...cp,
          createdByUid: adminUid,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      await withOfflineRetry(() => batch.commit());
    } catch (err) {
      adminSeedPromise = null;
      handleFirestoreError(err, OperationType.WRITE, 'organizations/1');
    }
  })();

  return adminSeedPromise;
}

let activeSyncPromise: { uid: string; promise: Promise<AppUser | null> } | null = null;

export async function syncFirebaseUserProfile(
  explicitUser?: User | null
): Promise<AppUser | null> {
  const fbUser = explicitUser ?? auth.currentUser;
  if (!fbUser || !fbUser.email) return null;

  const uid = fbUser.uid;
  if (activeSyncPromise && activeSyncPromise.uid === uid) {
    return activeSyncPromise.promise;
  }

  const runSync = async (): Promise<AppUser | null> => {
    const email = fbUser.email!.trim().toLowerCase().slice(0, 160);
    const userRef = doc(db, 'users', uid);

    try {
      await fbUser.getIdToken();
    } catch {
      // ignore token preflight error; Firestore SDK will still attach current token
    }

    const resolvedRole: UserRole = isAuthorizedAdminEmail(email) ? 'ADMIN' : 'CUSTOMER';
    try {
      const snap = await withOfflineRetry(() => getDoc(userRef));
      if (!snap.exists()) {
        const profile = {
          id: hashUidToPositiveInt(uid),
          uid,
          email,
          fullName: (fbUser.displayName?.trim() || email.split('@')[0] || 'Pengguna').slice(0, 120),
          phone: null,
          organizationName: null,
          avatarUrl: fbUser.photoURL ? fbUser.photoURL.slice(0, 1024) : null,
          role: resolvedRole,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await withOfflineRetry(() => setDoc(userRef, profile));
        if (resolvedRole === 'ADMIN') {
          try {
            const adminMarkerRef = doc(db, 'admins', uid);
            const adminMarkerSnap = await withOfflineRetry(() => getDoc(adminMarkerRef));
            if (!adminMarkerSnap.exists()) {
              await withOfflineRetry(() =>
                setDoc(adminMarkerRef, {
                  uid,
                  email,
                  grantedByUid: uid,
                  createdAt: serverTimestamp(),
                })
              );
            }
          } catch {
            // authorized admins remain verified by email in firestore.rules
          }
          try {
            await ensureAdminSeeded(uid);
          } catch (seedErr) {
            console.warn('Sinkronisasi seed admin tertunda:', seedErr);
          }
        }
        return {
          id: profile.id,
          uid: profile.uid,
          email: profile.email,
          fullName: profile.fullName,
          phone: null,
          organizationName: null,
          avatarUrl: profile.avatarUrl,
          role: profile.role,
        };
      }

      const existingData = normalizeDates(snap.data());
      const finalRole: UserRole = resolvedRole;

      if (finalRole === 'ADMIN') {
        if (existingData.role !== 'ADMIN') {
          await withOfflineRetry(() =>
            updateDoc(userRef, {
              role: 'ADMIN',
              updatedAt: serverTimestamp(),
            })
          );
        }
        try {
          const adminMarkerRef = doc(db, 'admins', uid);
          const adminMarkerSnap = await withOfflineRetry(() => getDoc(adminMarkerRef));
          if (!adminMarkerSnap.exists()) {
            await withOfflineRetry(() =>
              setDoc(adminMarkerRef, {
                uid,
                email,
                grantedByUid: uid,
                createdAt: serverTimestamp(),
              })
            );
          }
        } catch {
          // bootstrap admins remain authorized by email even if marker write fails transiently
        }
        try {
          await ensureAdminSeeded(uid);
        } catch (seedErr) {
          console.warn('Sinkronisasi seed admin tertunda:', seedErr);
        }
      }

      return {
        id: existingData.id,
        uid: existingData.uid,
        email: existingData.email,
        fullName: existingData.fullName,
        phone: existingData.phone ?? null,
        organizationName: existingData.organizationName ?? null,
        avatarUrl: existingData.avatarUrl ?? fbUser.photoURL ?? null,
        role: finalRole,
      };
    } catch (err) {
      if (err instanceof Error && err.message.startsWith('{') && err.message.includes('"operationType"')) {
        throw err;
      }
      handleFirestoreError(err, OperationType.GET, `users/${uid}`);
    }
  };

  const promise = runSync().finally(() => {
    if (activeSyncPromise?.promise === promise) {
      activeSyncPromise = null;
    }
  });
  activeSyncPromise = { uid, promise };
  return promise;
}

async function requireAppUser(): Promise<AppUser> {
  const user = await syncFirebaseUserProfile();
  if (!user) {
    throw new Error('Silakan masuk ke akun Anda terlebih dahulu.');
  }
  return user;
}

async function requireStaffOrAdmin(): Promise<AppUser> {
  const user = await requireAppUser();
  if (!isAuthorizedAdminUser(user)) {
    throw new Error(
      'Akses Workspace Admin hanya diizinkan untuk atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, dan aksespaknana@gmail.com.'
    );
  }
  return user;
}

async function requireAdmin(): Promise<AppUser> {
  const user = await requireAppUser();
  if (!isAuthorizedAdminUser(user)) {
    throw new Error(
      'Akses Workspace Admin hanya diizinkan untuk atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, dan aksespaknana@gmail.com.'
    );
  }
  return user;
}

// ==========================================
// PUBLIC CATALOG & AVAILABILITY HELPERS
// ==========================================

async function loadCatalogEntities(): Promise<{
  cats: CatalogCategory[];
  prods: any[];
  invs: InventoryStatusSummary[];
}> {
  try {
    const [cats, prods, invs] = await Promise.all([
      listOrgCollection<CatalogCategory>('categories', 100),
      listOrgCollection<any>('products', 200),
      listOrgCollection<InventoryStatusSummary>('inventory', 200),
    ]);

    if (cats.length === 0 && prods.length === 0) {
      return {
        cats: DEFAULT_CATEGORIES,
        prods: DEFAULT_PRODUCTS_RAW,
        invs: DEFAULT_INVENTORY_RAW,
      };
    }

    const legacyUrlMap: Record<string, string> = {
      '/src/assets/images/kostum_bangsawan_teater_1796568572887.jpg':
        '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
      '/src/assets/images/kostum_bangsawan_pastel_1797489894931.jpg':
        '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
      '/src/assets/images/kostum_bangsawan_v2_1797490451357.jpg':
        '/src/assets/images/kostum_bangsawan_studio_1797492041184.jpg',
      '/src/assets/images/kostum_beskap_demang_1797150482831.jpg':
        '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
      '/src/assets/images/beskap_demang_v2_1797490450652.jpg':
        '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
      '/assets/pastel/beskap_demang_pastel.svg':
        '/src/assets/images/beskap_demang_studio_1797491489039.jpg',
      '/src/assets/images/setelan_formal_kasual_1796568572722.jpg':
        '/src/assets/images/busana_blazer_studio_1797492042053.jpg',
      '/src/assets/images/busana_blazer_pastel_1797489896975.jpg':
        '/src/assets/images/busana_blazer_studio_1797492042053.jpg',
      '/src/assets/images/mantel_detektif_trench_1797150485016.jpg':
        '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
      '/src/assets/images/mantel_detektif_v2_1797490452728.jpg':
        '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
      '/assets/pastel/mantel_detektif_pastel.svg':
        '/src/assets/images/mantel_detektif_studio_1797491490469.jpg',
      '/src/assets/images/backdrop_geber_panggung_1796568573302.jpg':
        '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
      '/src/assets/images/geber_kanvas_pastel_1797489898953.jpg':
        '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
      '/src/assets/images/geber_hitam_v2_1797490454304.jpg':
        '/src/assets/images/geber_hitam_studio_1797491489785.jpg',
      '/src/assets/images/lampu_par_panggung_1796568571749.jpg':
        '/src/assets/images/lampu_par_studio_1797492044701.jpg',
      '/src/assets/images/lampu_par_pastel_1797489897717.jpg':
        '/src/assets/images/lampu_par_studio_1797492044701.jpg',
      '/src/assets/images/properti_panggung_arsip_1796568592378.jpg':
        '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
      '/src/assets/images/properti_lentera_pastel_1797489899473.jpg':
        '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
      '/src/assets/images/properti_lentera_v2_1797490454121.jpg':
        '/src/assets/images/properti_lentera_studio_1797491491390.jpg',
      '/src/assets/images/meja_kursi_lipat_klasik_1797150484675.jpg':
        '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
      '/src/assets/images/meja_kursi_v2_1797490456638.jpg':
        '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
      '/assets/pastel/meja_kursi_pastel.svg':
        '/src/assets/images/meja_kursi_studio_1797491489170.jpg',
    };

    const upgradedProds = prods.map((p) => {
      if (
        p.id === 2 &&
        p.imageUrl === '/src/assets/images/kostum_bangsawan_teater_1796568572887.jpg'
      ) {
        return { ...p, imageUrl: '/src/assets/images/beskap_demang_studio_1797491489039.jpg' };
      }
      if (
        p.id === 4 &&
        p.imageUrl === '/src/assets/images/setelan_formal_kasual_1796568572722.jpg'
      ) {
        return { ...p, imageUrl: '/src/assets/images/mantel_detektif_studio_1797491490469.jpg' };
      }
      if (
        p.id === 8 &&
        p.imageUrl === '/src/assets/images/properti_panggung_arsip_1796568592378.jpg'
      ) {
        return { ...p, imageUrl: '/src/assets/images/meja_kursi_studio_1797491489170.jpg' };
      }
      const nextImg = p.imageUrl && legacyUrlMap[p.imageUrl] ? legacyUrlMap[p.imageUrl] : p.imageUrl;
      if (p.id === 5 && p.name === 'Geber Kanvas Lukis Tangan 4×6m') {
        return {
          ...p,
          name: 'Geber Panggung Hitam 4×6m',
          description:
            'Backdrop panggung kain geber warna hitam pekat doff dengan lipatan jatuh rapi dan lubang tali gantungan di sisi atas.',
          materialNote: 'Katun kanvas & beludru hitam doff anti-silau lampu panggung',
          imageUrl: nextImg,
        };
      }
      if (nextImg !== p.imageUrl) {
        return { ...p, imageUrl: nextImg };
      }
      return p;
    });

    return {
      cats: [...cats]
        .map((c) =>
          c.id === 1 && c.slug === 'kostum-teater' && c.name === 'Kostum teater'
            ? { ...c, name: 'Kostum' }
            : c
        )
        .sort((a, b) => a.sortOrder - b.sortOrder || a.id - b.id),
      prods: upgradedProds,
      invs,
    };
  } catch (err) {
    if (isTransientOfflineError(err)) {
      return {
        cats: DEFAULT_CATEGORIES,
        prods: DEFAULT_PRODUCTS_RAW,
        invs: DEFAULT_INVENTORY_RAW,
      };
    }
    throw err;
  }
}

async function checkProductsAvailability(params: {
  items: Array<{ productId: number; quantity: number }>;
  startDate: string;
  endDate: string;
  excludeBookingId?: number;
  excludeRentalId?: number;
}) {
  const { items, startDate, endDate, excludeBookingId, excludeRentalId } = params;
  if (!items.length) return [];

  const [{ prods, invs }, locks] = await Promise.all([
    loadCatalogEntities(),
    listOrgCollection<any>('availabilityLocks', 500),
  ]);

  const activeOverlappingLocks = locks.filter(
    (lk) =>
      lk.status === 'ACTIVE' &&
      datesOverlap(startDate, endDate, lk.startDate, lk.endDate) &&
      !(excludeBookingId && lk.sourceType === 'BOOKING' && lk.sourceId === excludeBookingId) &&
      !(excludeRentalId && lk.sourceType === 'RENTAL' && lk.sourceId === excludeRentalId)
  );

  return items.map((item) => {
    const product = prods.find((p) => p.id === item.productId);
    const inv = invs.find((iv) => iv.productId === item.productId);

    const totalQuantity = inv?.totalQuantity ?? 0;
    const blockedByCondition =
      (inv?.maintenanceQuantity ?? 0) +
      (inv?.damagedQuantity ?? 0) +
      (inv?.unavailableQuantity ?? 0);

    const usableStock =
      inv?.availabilityStatus === 'TIDAK_TERSEDIA'
        ? 0
        : Math.max(0, totalQuantity - blockedByCondition);

    const reservedByRentals = activeOverlappingLocks
      .filter((lk) => lk.productId === item.productId && lk.kind === 'RENTAL')
      .reduce((acc, lk) => acc + lk.quantity, 0);

    const reservedByApprovedBookings = activeOverlappingLocks
      .filter((lk) => lk.productId === item.productId && lk.kind === 'APPROVED_BOOKING')
      .reduce((acc, lk) => acc + lk.quantity, 0);

    const pendingBookingRequested = activeOverlappingLocks
      .filter((lk) => lk.productId === item.productId && lk.kind === 'PENDING_BOOKING')
      .reduce((acc, lk) => acc + lk.quantity, 0);

    const availableForDates = Math.max(
      0,
      usableStock - reservedByRentals - reservedByApprovedBookings
    );

    const isAvailable =
      Boolean(product?.isActive) && item.quantity > 0 && availableForDates >= item.quantity;

    let conflictReason: string | undefined;
    if (!product || !product.isActive) {
      conflictReason = 'Produk tidak aktif atau tidak ditemukan.';
    } else if (usableStock === 0) {
      conflictReason = 'Seluruh unit sedang dalam perawatan atau tidak tersedia.';
    } else if (availableForDates < item.quantity) {
      conflictReason = `Hanya tersisa ${availableForDates} unit pada rentang tanggal ini (dibutuhkan ${item.quantity}).`;
    }

    return {
      productId: item.productId,
      sku: product?.sku ?? '-',
      productName: product?.name ?? 'Produk',
      requestedQty: item.quantity,
      totalQuantity,
      usableStock,
      reservedByApprovedBookings,
      reservedByRentals,
      pendingBookingRequested,
      availableForDates,
      isAvailable,
      conflictReason,
    };
  });
}

async function evaluateCouponForSubtotal(
  rawCode: string,
  subtotal: number
): Promise<{
  coupon: DiscountCoupon;
  discountAmount: number;
  finalTotal: number;
}> {
  const code = sanitizeCouponCode(rawCode);
  if (code.length < 3) {
    throw new Error('Kode kupon minimal 3 karakter (huruf/angka).');
  }
  const snap = await withOfflineRetry(() => getDoc(doc(db, 'coupons', code)));
  if (!snap.exists()) {
    throw new Error(`Kode kupon "${code}" tidak ditemukan.`);
  }
  const coupon = normalizeDates(snap.data()) as DiscountCoupon;
  if (!coupon.isActive) {
    throw new Error(`Kupon "${code}" sedang nonaktif.`);
  }
  const today = todayStr();
  if (coupon.validFrom && today < coupon.validFrom) {
    throw new Error(`Kupon "${code}" baru berlaku mulai ${coupon.validFrom}.`);
  }
  if (coupon.validUntil && today > coupon.validUntil) {
    throw new Error(`Kupon "${code}" telah melewati masa berlaku (${coupon.validUntil}).`);
  }
  if (coupon.maxUses != null && Number(coupon.usedCount || 0) >= Number(coupon.maxUses)) {
    throw new Error(`Kuota pemakaian kupon "${code}" sudah habis.`);
  }
  const minSub = Math.max(0, Number(coupon.minSubtotal || 0));
  if (subtotal < minSub) {
    throw new Error(
      `Minimal subtotal sewa untuk kupon "${code}" adalah Rp ${minSub.toLocaleString('id-ID')}.`
    );
  }
  const discountAmount = computeDiscountFromCoupon(coupon, subtotal);
  return {
    coupon,
    discountAmount,
    finalTotal: Math.max(0, subtotal - discountAmount),
  };
}

// ==========================================
// MAIN REQUEST DISPATCHER (/api/* -> FIRESTORE)
// ==========================================

export async function dispatchApiRequest<T>(
  url: string,
  options: RequestInit = {}
): Promise<T> {
  const method = (options.method || 'GET').toUpperCase();
  const parsedUrl = new URL(url, 'http://localhost');
  const path = parsedUrl.pathname.replace(/\/+$/, '');
  const searchParams = parsedUrl.searchParams;
  const body: any =
    options.body && typeof options.body === 'string' ? JSON.parse(options.body) : {};

  // ---- ME & PROFILE ----
  if (path === '/api/me' && method === 'GET') {
    const user = await syncFirebaseUserProfile();
    return { user } as T;
  }

  if (path === '/api/me' && method === 'PATCH') {
    const user = await requireAppUser();
    const fullName = body.fullName?.trim();
    if (!fullName) throw new Error('Nama lengkap tidak boleh kosong.');
    const rawPhone = body.phone?.trim() || '';
    if (rawPhone && !isValidIndonesianPhone(rawPhone)) {
      throw new Error('Format nomor HP/WhatsApp tidak valid. Gunakan awalan 08 atau +62 (10–14 digit).');
    }
    const normalizedPhone = rawPhone ? normalizeIndonesianPhone(rawPhone) : null;
    const updates = {
      fullName,
      phone: normalizedPhone,
      organizationName: body.organizationName?.trim() || null,
      updatedAt: serverTimestamp(),
    };
    try {
      await updateDoc(doc(db, 'users', user.uid), updates);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}`);
    }
    return {
      user: {
        ...user,
        fullName: updates.fullName,
        phone: updates.phone,
        organizationName: updates.organizationName,
      },
    } as T;
  }

  // ---- ADMIN USERS & ROLES ----
  if (path === '/api/admin/users' && method === 'GET') {
    await requireAdmin();
    try {
      const snap = await getDocs(query(collection(db, 'users'), limit(300)));
      const users = snap.docs
        .map((d) => normalizeDates(d.data()))
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return { users } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.LIST, 'users');
    }
  }

  const userRoleMatch = path.match(/^\/api\/admin\/users\/([^/]+)\/role$/);
  if (userRoleMatch && method === 'PATCH') {
    const admin = await requireAdmin();
    const idParam = userRoleMatch[1];
    const role: UserRole = body.role;
    if (!['ADMIN', 'STAFF', 'CUSTOMER'].includes(role)) {
      throw new Error('Peran pengguna tidak valid.');
    }
    try {
      const usersSnap = await getDocs(query(collection(db, 'users'), limit(300)));
      const targetDoc = usersSnap.docs.find(
        (d) => d.id === idParam || String(d.data().id) === idParam
      );
      if (!targetDoc) throw new Error('Pengguna tidak ditemukan.');
      const targetData = targetDoc.data();
      const targetUid = targetData.uid || targetDoc.id;

      const targetEmail = String(targetData.email || '').toLowerCase();
      if (role !== 'ADMIN' && (targetUid === admin.uid || isAuthorizedAdminEmail(targetEmail))) {
        throw new Error('Admin utama tidak dapat diturunkan hak aksesnya.');
      }
      if (role !== 'CUSTOMER' && !isAuthorizedAdminEmail(targetEmail)) {
        throw new Error(
          'Workspace Admin dikunci hanya untuk atikasarisitinur@gmail.com, teaterbuih19802@gmail.com, dan aksespaknana@gmail.com.'
        );
      }

      await updateDoc(doc(db, 'users', targetUid), {
        role,
        updatedAt: serverTimestamp(),
      });

      const admRef = doc(db, 'admins', targetUid);
      const staffRef = doc(db, 'staff', targetUid);
      if (role === 'ADMIN') {
        await setDoc(admRef, {
          uid: targetUid,
          email: targetData.email || null,
          grantedByUid: admin.uid,
          createdAt: serverTimestamp(),
        });
        await deleteDoc(staffRef).catch(() => undefined);
      } else if (role === 'STAFF') {
        await setDoc(staffRef, {
          uid: targetUid,
          email: targetData.email || null,
          grantedByUid: admin.uid,
          createdAt: serverTimestamp(),
        });
        await deleteDoc(admRef).catch(() => undefined);
      } else {
        await Promise.all([
          deleteDoc(admRef).catch(() => undefined),
          deleteDoc(staffRef).catch(() => undefined),
        ]);
      }

      const updatedSnap = await getDoc(doc(db, 'users', targetUid));
      return { user: normalizeDates(updatedSnap.data()!) } as T;
    } catch (err) {
      if (err instanceof Error && !err.message.includes('permission')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `users/${idParam}`);
    }
  }

  // ---- PUBLIC CATALOG ----
  if (path === '/api/catalog' && method === 'GET') {
    const categorySlug = String(searchParams.get('category') || '').trim();
    const search = String(searchParams.get('search') || '').trim().toLowerCase();
    const { cats, prods, invs } = await loadCatalogEntities();
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));
    const invMap = Object.fromEntries(invs.map((i) => [i.productId, i]));

    let items: CatalogProduct[] = prods
      .filter((p) => p.isActive)
      .sort((a, b) => a.id - b.id)
      .map((p) => {
        const cat = catMap[p.categoryId];
        return {
          ...p,
          categoryName: cat?.name ?? 'Umum',
          categorySlug: cat?.slug ?? 'umum',
          inventory: invMap[p.id] ?? null,
        };
      });

    if (categorySlug && categorySlug !== 'semua') {
      items = items.filter((i) => i.categorySlug === categorySlug);
    }
    if (search) {
      items = items.filter(
        (i) =>
          i.name.toLowerCase().includes(search) ||
          i.description.toLowerCase().includes(search) ||
          i.sku.toLowerCase().includes(search) ||
          i.categoryName.toLowerCase().includes(search)
      );
    }
    return { categories: cats, products: items } as T;
  }

  const catalogDetailMatch = path.match(/^\/api\/catalog\/(\d+)$/);
  if (catalogDetailMatch && method === 'GET') {
    const id = Number(catalogDetailMatch[1]);
    const { cats, prods, invs } = await loadCatalogEntities();
    const product = prods.find((p) => p.id === id);
    if (!product) throw new Error('Produk tidak ditemukan.');
    const cat = cats.find((c) => c.id === product.categoryId);
    const inv = invs.find((i) => i.productId === product.id) ?? null;
    return {
      product: {
        ...product,
        categoryName: cat?.name ?? 'Umum',
        categorySlug: cat?.slug ?? 'umum',
        inventory: inv,
      },
    } as T;
  }

  const catalogScheduleMatch = path.match(/^\/api\/catalog\/(\d+)\/schedule$/);
  if (catalogScheduleMatch && method === 'GET') {
    const id = Number(catalogScheduleMatch[1]);
    const daysCount = Math.min(30, Math.max(7, Number(searchParams.get('days') || 14)));
    const [{ prods, invs }, locks] = await Promise.all([
      loadCatalogEntities(),
      listOrgCollection<any>('availabilityLocks', 500).catch(() => []),
    ]);
    const product = prods.find((p) => p.id === id);
    if (!product) throw new Error('Produk tidak ditemukan.');
    const inv = invs.find((i) => i.productId === id);
    const totalQuantity = inv?.totalQuantity ?? 0;
    const blocked =
      (inv?.maintenanceQuantity ?? 0) +
      (inv?.damagedQuantity ?? 0) +
      (inv?.unavailableQuantity ?? 0);
    const usableStock =
      !product.isActive || inv?.availabilityStatus === 'TIDAK_TERSEDIA'
        ? 0
        : Math.max(0, totalQuantity - blocked);

    const productLocks = locks.filter(
      (lk) => lk.status === 'ACTIVE' && lk.productId === id
    );
    const baseToday = todayStr();
    const days = Array.from({ length: daysCount }, (_, offset) => {
      const date = shiftDate(baseToday, offset);
      const reservedQty = productLocks
        .filter(
          (lk) =>
            (lk.kind === 'RENTAL' || lk.kind === 'APPROVED_BOOKING') &&
            lk.startDate <= date &&
            lk.endDate >= date
        )
        .reduce((acc, lk) => acc + lk.quantity, 0);
      const pendingQty = productLocks
        .filter(
          (lk) =>
            lk.kind === 'PENDING_BOOKING' &&
            lk.startDate <= date &&
            lk.endDate >= date
        )
        .reduce((acc, lk) => acc + lk.quantity, 0);
      return {
        date,
        usableStock,
        reservedQty,
        pendingQty,
        availableQty: Math.max(0, usableStock - reservedQty),
      };
    });
    return { productId: id, usableStock, days } as T;
  }

  // ---- AVAILABILITY CHECK ----
  if (path === '/api/availability/check' && method === 'POST') {
    const { items, startDate, endDate } = body;
    if (!startDate || !endDate || !Array.isArray(items) || items.length === 0) {
      throw new Error('Tanggal dan daftar item wajib diisi.');
    }
    const days = computeRentalDays(startDate, endDate);
    if (days <= 0) {
      throw new Error('Tanggal kembali harus sama atau setelah tanggal mulai.');
    }
    const results = await checkProductsAvailability({ items, startDate, endDate });
    const { prods } = await loadCatalogEntities();
    let estimatedTotal = 0;
    for (const item of items) {
      const prod = prods.find((p) => p.id === Number(item.productId));
      if (prod) estimatedTotal += prod.dailyRate * Number(item.quantity) * days;
    }
    return {
      days,
      allAvailable: results.every((r) => r.isAvailable),
      estimatedTotal,
      items: results,
    } as T;
  }

  // ---- COUPONS & DISCOUNTS ----
  if (path === '/api/coupons/validate' && method === 'POST') {
    const rawCode = String(body.code || '');
    const subtotal = Math.max(0, Number(body.subtotal || 0));
    const result = await evaluateCouponForSubtotal(rawCode, subtotal);
    return {
      valid: true,
      coupon: result.coupon,
      discountAmount: result.discountAmount,
      finalTotal: result.finalTotal,
    } as T;
  }

  if (path === '/api/admin/coupons' && method === 'GET') {
    await requireStaffOrAdmin();
    const list = await listOrgCollection<DiscountCoupon>('coupons', 200);
    const coupons = [...list].sort((a, b) => {
      if (Boolean(b.isActive) !== Boolean(a.isActive)) {
        return Number(Boolean(b.isActive)) - Number(Boolean(a.isActive));
      }
      return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
    });
    return { coupons } as T;
  }

  if (path === '/api/admin/coupons' && method === 'POST') {
    const admin = await requireAdmin();
    const code = sanitizeCouponCode(body.code);
    if (code.length < 3 || code.length > 32) {
      throw new Error('Kode kupon wajib 3–32 karakter (huruf kapital, angka, - atau _).');
    }
    const title = String(body.title || '').trim();
    if (!title) throw new Error('Nama / judul promo kupon wajib diisi.');

    const discountType: CouponDiscountType =
      body.discountType === 'FIXED' ? 'FIXED' : 'PERCENT';
    const discountValue = Number(body.discountValue || 0);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      throw new Error('Nilai diskon harus lebih besar dari 0.');
    }
    if (discountType === 'PERCENT' && discountValue > 100) {
      throw new Error('Persentase diskon maksimal 100%.');
    }

    const maxDiscountAmount =
      body.maxDiscountAmount !== undefined &&
      body.maxDiscountAmount !== null &&
      body.maxDiscountAmount !== ''
        ? Math.max(0, Number(body.maxDiscountAmount))
        : null;
    const minSubtotal = Math.max(0, Number(body.minSubtotal || 0));
    const maxUses =
      body.maxUses !== undefined && body.maxUses !== null && body.maxUses !== ''
        ? Math.max(1, Math.round(Number(body.maxUses)))
        : null;
    const validFrom = body.validFrom?.trim() || null;
    const validUntil = body.validUntil?.trim() || null;
    if (validFrom && validUntil && validUntil < validFrom) {
      throw new Error('Tanggal berakhir kupon tidak boleh mendahului tanggal mulai.');
    }

    try {
      const ref = doc(db, 'coupons', code);
      const existing = await getDoc(ref);
      if (existing.exists()) {
        throw new Error(`Kode kupon "${code}" sudah ada. Gunakan kode lain.`);
      }
      const newCoupon = {
        id: generateId(1),
        organizationId: ORG_ID,
        code,
        title: title.slice(0, 120),
        description: body.description?.trim().slice(0, 500) || null,
        audienceNote: body.audienceNote?.trim().slice(0, 160) || null,
        discountType,
        discountValue,
        maxDiscountAmount,
        minSubtotal,
        maxUses,
        usedCount: 0,
        validFrom,
        validUntil,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
        createdByUid: admin.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(ref, newCoupon);
      const fresh = await getDoc(ref);
      return { coupon: normalizeDates(fresh.data()!) } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('sudah ada')) throw err;
      handleFirestoreError(err, OperationType.CREATE, `coupons/${code}`);
    }
  }

  const adminCouponMatch = path.match(/^\/api\/admin\/coupons\/([^/]+)$/);
  if (adminCouponMatch && method === 'PATCH') {
    await requireAdmin();
    const code = sanitizeCouponCode(decodeURIComponent(adminCouponMatch[1]));
    try {
      const ref = doc(db, 'coupons', code);
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Kupon tidak ditemukan.');
      const existing = normalizeDates(snap.data()) as DiscountCoupon;

      const nextType: CouponDiscountType =
        body.discountType !== undefined
          ? body.discountType === 'FIXED'
            ? 'FIXED'
            : 'PERCENT'
          : existing.discountType;
      const nextVal =
        body.discountValue !== undefined
          ? Number(body.discountValue)
          : existing.discountValue;
      if (!Number.isFinite(nextVal) || nextVal <= 0) {
        throw new Error('Nilai diskon harus lebih besar dari 0.');
      }
      if (nextType === 'PERCENT' && nextVal > 100) {
        throw new Error('Persentase diskon maksimal 100%.');
      }

      const nextValidFrom =
        body.validFrom !== undefined
          ? body.validFrom?.trim() || null
          : existing.validFrom ?? null;
      const nextValidUntil =
        body.validUntil !== undefined
          ? body.validUntil?.trim() || null
          : existing.validUntil ?? null;
      if (nextValidFrom && nextValidUntil && nextValidUntil < nextValidFrom) {
        throw new Error('Tanggal berakhir kupon tidak boleh mendahului tanggal mulai.');
      }

      const updates = {
        title:
          body.title !== undefined
            ? String(body.title).trim().slice(0, 120) || existing.title
            : existing.title,
        description:
          body.description !== undefined
            ? body.description?.trim().slice(0, 500) || null
            : existing.description ?? null,
        audienceNote:
          body.audienceNote !== undefined
            ? body.audienceNote?.trim().slice(0, 160) || null
            : existing.audienceNote ?? null,
        discountType: nextType,
        discountValue: nextVal,
        maxDiscountAmount:
          body.maxDiscountAmount !== undefined
            ? body.maxDiscountAmount === null || body.maxDiscountAmount === ''
              ? null
              : Math.max(0, Number(body.maxDiscountAmount))
            : existing.maxDiscountAmount ?? null,
        minSubtotal:
          body.minSubtotal !== undefined
            ? Math.max(0, Number(body.minSubtotal))
            : existing.minSubtotal ?? 0,
        maxUses:
          body.maxUses !== undefined
            ? body.maxUses === null || body.maxUses === ''
              ? null
              : Math.max(1, Math.round(Number(body.maxUses)))
            : existing.maxUses ?? null,
        validFrom: nextValidFrom,
        validUntil: nextValidUntil,
        isActive:
          body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, updates);
      const fresh = await getDoc(ref);
      return { coupon: normalizeDates(fresh.data()!) } as T;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('Kupon') ||
          err.message.includes('diskon') ||
          err.message.includes('Tanggal'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `coupons/${code}`);
    }
  }

  if (adminCouponMatch && method === 'DELETE') {
    await requireAdmin();
    const code = sanitizeCouponCode(decodeURIComponent(adminCouponMatch[1]));
    try {
      await deleteDoc(doc(db, 'coupons', code));
      return { deleted: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `coupons/${code}`);
    }
  }

  // ---- PUBLIC & ADMIN SOP ----
  if (path === '/api/sop' && method === 'GET') {
    try {
      const snap = await withOfflineRetry(() => getDoc(doc(db, 'rentalPolicies', '1')));
      if (!snap.exists()) {
        return { policy: DEFAULT_POLICY } as T;
      }
      return { policy: normalizeDates(snap.data()) } as T;
    } catch (err) {
      if (isTransientOfflineError(err)) {
        return { policy: DEFAULT_POLICY } as T;
      }
      handleFirestoreError(err, OperationType.GET, 'rentalPolicies/1');
    }
  }

  if (path === '/api/admin/sop' && method === 'PUT') {
    const admin = await requireAdmin();
    const safeQrisUrl =
      body.qrisImageUrl !== undefined ? sanitizeImageInput(body.qrisImageUrl) : null;
    try {
      const ref = doc(db, 'rentalPolicies', '1');
      const existingSnap = await getDoc(ref);
      const payload = {
        id: 1,
        organizationId: ORG_ID,
        title: body.title?.trim() || 'SOP & Regulasi Penyewaan BUMB RENTAL',
        summary: body.summary?.trim() || '',
        pickupLeadDays: Math.max(0, Number(body.pickupLeadDays ?? 1)),
        returnGraceDays: Math.max(0, Number(body.returnGraceDays ?? 1)),
        identityCardRequired: Boolean(body.identityCardRequired),
        identityRuleText: body.identityRuleText?.trim() || '',
        minDpPercent: Math.min(100, Math.max(0, Number(body.minDpPercent ?? 50))),
        lateFeePerDay: Math.max(0, Number(body.lateFeePerDay ?? 0)),
        lateFeeRuleText: body.lateFeeRuleText?.trim() || '',
        damagePolicyText: body.damagePolicyText?.trim() || '',
        paymentInstructions: body.paymentInstructions?.trim() || '',
        qrisImageUrl: safeQrisUrl,
        qrisLabel: body.qrisLabel?.trim() || 'QRIS BUMB RENTAL Studio',
        bankAccountInfo:
          body.bankAccountInfo?.trim() || 'Bank Mandiri 135-00-1928374-5 a.n. BUMB Rental Studio',
        codEnabled: body.codEnabled !== undefined ? Boolean(body.codEnabled) : true,
        codRuleText:
          body.codRuleText?.trim() ||
          'Pembayaran COD / tunai di lokasi saat pengambilan barang (H-1) dengan membawa kartu identitas asli.',
        rulesJson: Array.isArray(body.rulesJson) ? body.rulesJson.slice(0, 30) : [],
        updatedByUid: admin.uid,
        updatedAt: serverTimestamp(),
      };

      if (existingSnap.exists()) {
        await updateDoc(ref, payload);
      } else {
        await setDoc(ref, { ...payload, createdAt: serverTimestamp() });
      }
      const fresh = await getDoc(ref);
      return { policy: normalizeDates(fresh.data()!) } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Ukuran gambar')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, 'rentalPolicies/1');
    }
  }

  // ---- CUSTOMER BOOKINGS ----
  if (path === '/api/bookings' && method === 'POST') {
    const user = await requireAppUser();
    const {
      fullName,
      phone,
      email,
      organizationName,
      purpose,
      preferredPaymentPlan,
      customerNotes,
      startDate,
      endDate,
      items,
      couponCode: rawCouponCode,
    } = body;

    if (!fullName?.trim() || !phone?.trim()) {
      throw new Error('Nama lengkap dan nomor HP / WhatsApp wajib diisi.');
    }
    if (!isValidIndonesianPhone(phone)) {
      throw new Error('Format nomor HP / WhatsApp tidak valid. Gunakan format Indonesia yang aktif (contoh: 081234567890 atau +6281234567890).');
    }
    const cleanPhone = normalizeIndonesianPhone(phone);
    if (!startDate || !endDate || !Array.isArray(items) || items.length === 0) {
      throw new Error('Tanggal penyewaan dan minimal 1 item wajib dipilih.');
    }
    if (startDate < todayStr()) {
      throw new Error('Tanggal mulai penyewaan tidak boleh di masa lalu.');
    }
    const days = computeRentalDays(startDate, endDate);
    if (days <= 0) {
      throw new Error('Tanggal kembali tidak boleh mendahului tanggal mulai.');
    }

    const availability = await checkProductsAvailability({ items, startDate, endDate });
    const unavailableItem = availability.find((a) => !a.isAvailable);
    if (unavailableItem) {
      throw new Error(
        unavailableItem.conflictReason ||
          `Stok ${unavailableItem.productName} tidak mencukupi pada tanggal tersebut.`
      );
    }

    const { prods } = await loadCatalogEntities();
    let subtotalAmount = 0;
    let estimatedDeposit = 0;
    const receiptItems: Array<{
      productName: string;
      sku: string;
      quantity: number;
      dailyRate: number;
      subtotal: number;
    }> = [];
    const itemRows = items.map((item: { productId: number; quantity: number }) => {
      const prod = prods.find((p) => p.id === Number(item.productId));
      if (!prod) throw new Error('Produk tidak ditemukan.');
      const qty = Math.max(1, Number(item.quantity));
      const subtotal = prod.dailyRate * qty * days;
      subtotalAmount += subtotal;
      estimatedDeposit += (prod.depositAmount || 0) * qty;
      receiptItems.push({
        productName: prod.name,
        sku: prod.sku,
        quantity: qty,
        dailyRate: prod.dailyRate,
        subtotal,
      });
      return {
        productId: prod.id,
        quantity: qty,
        dailyRate: prod.dailyRate,
        subtotal,
      };
    });

    let appliedCoupon: DiscountCoupon | null = null;
    let discountAmount = 0;
    if (rawCouponCode && String(rawCouponCode).trim()) {
      const evalRes = await evaluateCouponForSubtotal(String(rawCouponCode), subtotalAmount);
      appliedCoupon = evalRes.coupon;
      discountAmount = evalRes.discountAmount;
    }
    const estimatedTotal = Math.max(0, subtotalAmount - discountAmount);

    try {
      const myCusts = await listAllScoped<any>('customers', 'ownerUid', user.uid, 20);
      const batch = writeBatch(db);
      const ts = serverTimestamp();

      // Sinkronkan nomor HP & organisasi ke profil akun pengguna agar riwayat terhubung
      batch.update(doc(db, 'users', user.uid), {
        fullName: fullName.trim(),
        phone: cleanPhone,
        organizationName: organizationName?.trim() || user.organizationName || null,
        updatedAt: ts,
      });

      let customerId: number;
      if (myCusts.length > 0) {
        customerId = myCusts[0].id;
        batch.update(doc(db, 'customers', String(customerId)), {
          fullName: fullName.trim(),
          phone: cleanPhone,
          email: email?.trim() || myCusts[0].email || user.email,
          organizationName: organizationName?.trim() || myCusts[0].organizationName || null,
          updatedAt: ts,
        });
      } else {
        customerId = generateId(1);
        batch.set(doc(db, 'customers', String(customerId)), {
          id: customerId,
          organizationId: ORG_ID,
          ownerUid: user.uid,
          userId: user.id,
          fullName: fullName.trim(),
          phone: cleanPhone,
          email: email?.trim() || user.email,
          organizationName: organizationName?.trim() || null,
          address: null,
          notes: null,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const bookingId = generateId(2);
      const bookingCode = makeCode('BR');
      const plan = ['FULL', 'DP', 'COD'].includes(preferredPaymentPlan)
        ? preferredPaymentPlan
        : 'DP';

      const bookingPayload = {
        id: bookingId,
        organizationId: ORG_ID,
        bookingCode,
        customerId,
        ownerUid: user.uid,
        userId: user.id,
        startDate,
        endDate,
        status: 'PENDING',
        purpose: purpose?.trim() || organizationName?.trim() || null,
        preferredPaymentPlan: plan,
        customerNotes: customerNotes?.trim() || null,
        adminNotes: null,
        subtotalAmount,
        discountAmount,
        couponCode: appliedCoupon?.code ?? null,
        estimatedTotal,
        reviewedByUid: null,
        reviewedAt: null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'rentalBookings', String(bookingId)), bookingPayload);

      if (appliedCoupon) {
        batch.update(doc(db, 'coupons', appliedCoupon.code), {
          usedCount: (appliedCoupon.usedCount || 0) + 1,
          updatedAt: ts,
        });
      }

      itemRows.forEach((row, idx) => {
        const itemId = generateId(10 + idx);
        batch.set(doc(db, 'rentalBookingItems', String(itemId)), {
          id: itemId,
          bookingId,
          bookingDocId: String(bookingId),
          ownerUid: user.uid,
          ...row,
          createdAt: ts,
        });

        const lockId = `B-${bookingId}-${row.productId}-${idx}`;
        batch.set(doc(db, 'availabilityLocks', lockId), {
          id: lockId,
          organizationId: ORG_ID,
          productId: row.productId,
          kind: 'PENDING_BOOKING',
          sourceType: 'BOOKING',
          sourceId: bookingId,
          sourceDocId: String(bookingId),
          startDate,
          endDate,
          quantity: row.quantity,
          status: 'ACTIVE',
          createdByUid: user.uid,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      await batch.commit();
      return {
        booking: {
          ...bookingPayload,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
          customerName: fullName.trim(),
          customerPhone: cleanPhone,
          organizationName: organizationName?.trim() || null,
          estimatedDeposit,
          items: receiptItems,
          days,
        },
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'rentalBookings');
    }
  }

  const trackMatch = path.match(/^\/api\/bookings\/track\/([^/]+)$/);
  if (trackMatch && method === 'GET') {
    const user = await requireAppUser();
    const code = decodeURIComponent(trackMatch[1]).trim().toUpperCase();
    const isStaff = isAuthorizedAdminUser(user);

    try {
      const bookingsList = isStaff
        ? await listOrgCollection<any>('rentalBookings', 500)
        : await listAllScoped<any>('rentalBookings', 'ownerUid', user.uid, 200);

      const booking = bookingsList.find((b) => b.bookingCode === code);
      if (!booking) throw new Error('Kode penyewaan tidak ditemukan.');

      const custSnap = await getDoc(doc(db, 'customers', String(booking.customerId)));
      const customer = custSnap.exists() ? normalizeDates(custSnap.data()) : null;

      const [bItemsRaw, { prods }, rentalsList, paymentsList, policySnap] = await Promise.all([
        isStaff
          ? listAllScoped<any>('rentalBookingItems', 'bookingId', booking.id, 50)
          : listAllScoped<any>('rentalBookingItems', 'ownerUid', user.uid, 200),
        loadCatalogEntities(),
        isStaff
          ? listOrgCollection<any>('rentalTransactions', 500)
          : listAllScoped<any>('rentalTransactions', 'ownerUid', user.uid, 200),
        isStaff
          ? listOrgCollection<any>('payments', 500)
          : listAllScoped<any>('payments', 'ownerUid', user.uid, 200),
        getDoc(doc(db, 'rentalPolicies', '1')),
      ]);

      const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));
      const bItems = bItemsRaw
        .filter((i) => i.bookingId === booking.id)
        .map((i) => ({
          productId: i.productId,
          quantity: i.quantity,
          dailyRate: i.dailyRate,
          subtotal: i.subtotal,
          depositAmount: prodMap[i.productId]?.depositAmount ?? 0,
          productName: prodMap[i.productId]?.name ?? 'Produk',
          sku: prodMap[i.productId]?.sku ?? '-',
        }));

      const estimatedDeposit = bItems.reduce(
        (sum, it) => sum + (it.depositAmount || 0) * it.quantity,
        0
      );

      const linkedRental = rentalsList.find((r) => r.bookingId === booking.id) ?? null;
      const rentalPayments = linkedRental
        ? paymentsList
            .filter((p) => p.rentalTransactionId === linkedRental.id)
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        : [];

      const policy = policySnap.exists() ? normalizeDates(policySnap.data()) : DEFAULT_POLICY;
      const pickupDate = shiftDate(booking.startDate, -(policy.pickupLeadDays ?? 1));
      const returnDeadline = shiftDate(booking.endDate, policy.returnGraceDays ?? 1);

      return {
        booking: {
          bookingCode: booking.bookingCode,
          status: booking.status,
          startDate: booking.startDate,
          endDate: booking.endDate,
          pickupDate,
          returnDeadline,
          purpose: booking.purpose,
          preferredPaymentPlan: booking.preferredPaymentPlan,
          subtotalAmount: booking.subtotalAmount ?? booking.estimatedTotal,
          discountAmount: booking.discountAmount ?? 0,
          couponCode: booking.couponCode ?? null,
          estimatedTotal: booking.estimatedTotal,
          estimatedDeposit,
          adminNotes: booking.adminNotes,
          createdAt: booking.createdAt,
          customerName: customer?.fullName ?? 'Pelanggan',
          customerPhone: customer?.phone ?? null,
          organizationName: customer?.organizationName ?? null,
          items: bItems,
          rental: linkedRental
            ? {
                id: linkedRental.id,
                rentalCode: linkedRental.rentalCode,
                status: linkedRental.status,
                paymentStatus: linkedRental.paymentStatus,
                subtotalAmount: linkedRental.subtotalAmount ?? booking.subtotalAmount ?? booking.estimatedTotal,
                lateFee: linkedRental.lateFee ?? 0,
                damageFee: linkedRental.damageFee ?? 0,
                additionalCharges: linkedRental.additionalCharges ?? 0,
                discountAmount: linkedRental.discountAmount ?? 0,
                couponCode: linkedRental.couponCode ?? booking.couponCode ?? null,
                totalAmount: linkedRental.totalAmount,
                paidAmount: linkedRental.paidAmount,
                expectedReturnDate: linkedRental.expectedReturnDate,
                actualReturnDate: linkedRental.actualReturnDate ?? null,
              }
            : null,
          payments: rentalPayments,
          policy: {
            pickupLeadDays: policy.pickupLeadDays,
            returnGraceDays: policy.returnGraceDays,
            minDpPercent: policy.minDpPercent,
            lateFeePerDay: policy.lateFeePerDay,
            identityCardRequired: policy.identityCardRequired,
            identityRuleText: policy.identityRuleText,
            paymentInstructions: policy.paymentInstructions,
            qrisImageUrl: policy.qrisImageUrl ?? null,
            qrisLabel: policy.qrisLabel,
            bankAccountInfo: policy.bankAccountInfo,
            codEnabled: policy.codEnabled,
            codRuleText: policy.codRuleText,
          },
        },
      } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Kode penyewaan tidak ditemukan')) throw err;
      handleFirestoreError(err, OperationType.GET, `rentalBookings/${code}`);
    }
  }

  const payBookingMatch = path.match(/^\/api\/bookings\/([^/]+)\/pay$/);
  if (payBookingMatch && method === 'POST') {
    const user = await requireAppUser();
    const code = decodeURIComponent(payBookingMatch[1]).trim().toUpperCase();
    const isStaff = isAuthorizedAdminUser(user);
    const { amount, paymentMethod, paymentPlan, referenceNote, proofImageUrl } = body;

    try {
      const bookingsList = isStaff
        ? await listOrgCollection<any>('rentalBookings', 500)
        : await listAllScoped<any>('rentalBookings', 'ownerUid', user.uid, 200);
      const booking = bookingsList.find((b) => b.bookingCode === code);
      if (!booking) throw new Error('Kode penyewaan tidak ditemukan.');
      if (booking.status !== 'APPROVED' && booking.status !== 'CONVERTED') {
        throw new Error('Pembayaran hanya dapat diajukan setelah penyewaan disetujui oleh Tim BUMB RENTAL.');
      }

      const rentalsList = isStaff
        ? await listOrgCollection<any>('rentalTransactions', 500)
        : await listAllScoped<any>('rentalTransactions', 'ownerUid', user.uid, 200);
      const rental = rentalsList.find((r) => r.bookingId === booking.id);
      if (!rental) throw new Error('Transaksi tagihan untuk penyewaan ini belum tersedia.');

      const policySnap = await getDoc(doc(db, 'rentalPolicies', '1'));
      const policy = policySnap.exists() ? normalizeDates(policySnap.data()) : DEFAULT_POLICY;

      const existingPayments = isStaff
        ? await listAllScoped<any>('payments', 'rentalTransactionId', rental.id, 50)
        : await listAllScoped<any>('payments', 'ownerUid', user.uid, 100);
      const existingPending = existingPayments.find(
        (p) => p.rentalTransactionId === rental.id && p.status === 'PENDING'
      );
      if (existingPending) {
        throw new Error(
          `Pembayaran ${existingPending.paymentCode} sedang menunggu verifikasi admin. Tunggu hingga diproses sebelum mengirim ulang bukti baru.`
        );
      }

      const remaining = Math.max(0, rental.totalAmount - rental.paidAmount);
      if (remaining <= 0) throw new Error('Tagihan transaksi ini sudah lunas.');

      const plan: 'FULL' | 'DP' | 'COD' = ['FULL', 'DP', 'COD'].includes(paymentPlan)
        ? paymentPlan
        : paymentMethod === 'CASH'
        ? 'COD'
        : 'FULL';

      if (plan === 'COD' && !policy.codEnabled) {
        throw new Error('Opsi pembayaran COD sedang dinonaktifkan oleh admin.');
      }

      let safeProofImage: string | null = null;
      if (plan !== 'COD') {
        safeProofImage = sanitizeImageInput(proofImageUrl);
        if (
          !safeProofImage ||
          !/^data:image\/(png|jpeg|jpg|webp);base64,/i.test(safeProofImage)
        ) {
          throw new Error(
            'Bukti pembayaran wajib diunggah dalam bentuk foto atau screenshot (PNG, JPG, WEBP), kecuali untuk metode COD.'
          );
        }
      }

      const amt =
        plan === 'COD'
          ? Math.min(remaining, Math.max(remaining, Number(amount ?? remaining)))
          : Math.min(remaining, Math.max(0, Number(amount ?? 0)));
      if (amt <= 0) throw new Error('Nominal pembayaran harus lebih dari 0.');

      if (plan === 'DP' && rental.paidAmount === 0) {
        const minDp = Math.floor(rental.totalAmount * ((policy.minDpPercent ?? 50) / 100));
        if (amt < minDp) {
          throw new Error(
            `Nominal DP minimal ${policy.minDpPercent ?? 50}% (Rp ${minDp.toLocaleString('id-ID')}).`
          );
        }
      }

      const payMethod =
        plan === 'COD'
          ? 'CASH'
          : ['TRANSFER', 'QRIS', 'CASH'].includes(paymentMethod)
          ? paymentMethod
          : 'TRANSFER';

      const defaultNote =
        plan === 'COD'
          ? `Konfirmasi COD tunai di lokasi saat pengambilan (${booking.bookingCode})`
          : `Bukti foto ${plan === 'DP' ? 'DP' : 'Pelunasan'} ${payMethod} (${booking.bookingCode})`;

      const batch = writeBatch(db);
      const ts = serverTimestamp();
      const paymentId = generateId(1);
      const paymentPayload = {
        id: paymentId,
        organizationId: ORG_ID,
        paymentCode: makeCode('PAY'),
        rentalTransactionId: rental.id,
        customerId: rental.customerId,
        ownerUid: rental.ownerUid,
        amount: amt,
        paymentMethod: payMethod,
        paymentPlan: plan,
        status: 'PENDING',
        paymentDate: todayStr(),
        referenceNote: referenceNote?.trim() || defaultNote,
        proofImageUrl: safeProofImage,
        recordedByUid: user.uid,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'payments', String(paymentId)), paymentPayload);

      if (rental.paymentStatus === 'UNRECORDED') {
        batch.update(doc(db, 'rentalTransactions', String(rental.id)), {
          paymentStatus: 'PENDING',
          updatedAt: ts,
        });
      }

      await batch.commit();
      return {
        payment: {
          ...paymentPayload,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      } as T;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('Kode penyewaan') ||
          err.message.includes('Pembayaran') ||
          err.message.includes('Bukti pembayaran') ||
          err.message.includes('Ukuran gambar') ||
          err.message.includes('Tagihan') ||
          err.message.includes('Opsi') ||
          err.message.includes('Nominal'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, 'payments');
    }
  }

  const cancelBookingMatch = path.match(/^\/api\/bookings\/([^/]+)\/cancel$/);
  if (cancelBookingMatch && method === 'POST') {
    const user = await requireAppUser();
    const code = decodeURIComponent(cancelBookingMatch[1]).trim().toUpperCase();
    const isAdmin = user.role === 'ADMIN';

    try {
      const list = isAdmin
        ? await listOrgCollection<any>('rentalBookings', 500)
        : await listAllScoped<any>('rentalBookings', 'ownerUid', user.uid, 200);
      const booking = list.find((b) => b.bookingCode === code);
      if (!booking) throw new Error('Kode penyewaan tidak ditemukan.');
      if (booking.ownerUid !== user.uid && !isAdmin) {
        throw new Error('Anda tidak memiliki izin membatalkan penyewaan ini.');
      }
      if (booking.status !== 'PENDING') {
        throw new Error('Hanya penyewaan berstatus Menunggu konfirmasi yang dapat dibatalkan.');
      }

      const locks = isAdmin
        ? await listOrgCollection<any>('availabilityLocks', 500)
        : await listAllScoped<any>('availabilityLocks', 'createdByUid', user.uid, 200);
      const bookingLocks = locks.filter(
        (lk) => lk.sourceType === 'BOOKING' && lk.sourceId === booking.id && lk.status === 'ACTIVE'
      );

      const batch = writeBatch(db);
      const ts = serverTimestamp();
      batch.update(doc(db, 'rentalBookings', String(booking.id)), {
        status: 'CANCELLED',
        updatedAt: ts,
      });
      for (const lk of bookingLocks) {
        batch.update(doc(db, 'availabilityLocks', String(lk.id)), {
          status: 'RELEASED',
          updatedAt: ts,
        });
      }
      await batch.commit();

      return { booking: { ...booking, status: 'CANCELLED' } } as T;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('Kode penyewaan') ||
          err.message.includes('izin') ||
          err.message.includes('Menunggu'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, 'rentalBookings');
    }
  }

  // ---- CUSTOMER PORTAL HISTORY & COMPLAINTS ----
  if (path === '/api/my/rentals' && method === 'GET') {
    const user = await requireAppUser();
    const [
      myCusts,
      myBookings,
      myBookingItems,
      myRentals,
      myRentalItems,
      myPayments,
      myComplaints,
      { prods },
      policySnap,
    ] = await Promise.all([
      listAllScoped<any>('customers', 'ownerUid', user.uid, 50),
      listAllScoped<any>('rentalBookings', 'ownerUid', user.uid, 100),
      listAllScoped<any>('rentalBookingItems', 'ownerUid', user.uid, 300),
      listAllScoped<any>('rentalTransactions', 'ownerUid', user.uid, 100),
      listAllScoped<any>('rentalTransactionItems', 'ownerUid', user.uid, 300),
      listAllScoped<any>('payments', 'ownerUid', user.uid, 200),
      listAllScoped<any>('complaints', 'ownerUid', user.uid, 100),
      loadCatalogEntities(),
      getDoc(doc(db, 'rentalPolicies', '1')),
    ]);

    const policy = policySnap.exists() ? normalizeDates(policySnap.data()) : DEFAULT_POLICY;
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));
    const sortDesc = <U extends { createdAt?: string }>(arr: U[]) =>
      [...arr].sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));

    const sortedPayments = sortDesc(myPayments);
    const rentalByBookingId = Object.fromEntries(
      myRentals.filter((r) => r.bookingId).map((r) => [r.bookingId, r])
    );

    const primaryCustomer = myCusts[0] ?? null;

    const enrichedBookings = sortDesc(myBookings).map((b) => {
      const linkedRental = rentalByBookingId[b.id] ?? null;
      const items = myBookingItems
        .filter((it) => it.bookingId === b.id)
        .map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: prodMap[it.productId]?.name ?? 'Perlengkapan',
          sku: prodMap[it.productId]?.sku ?? '-',
          imageUrl: prodMap[it.productId]?.imageUrl ?? null,
          quantity: it.quantity,
          dailyRate: it.dailyRate,
          subtotal: it.subtotal,
        }));
      const payments = linkedRental
        ? sortedPayments.filter((p) => p.rentalTransactionId === linkedRental.id)
        : [];
      return {
        ...b,
        customerName: primaryCustomer?.fullName ?? user.fullName,
        customerPhone: primaryCustomer?.phone ?? user.phone ?? null,
        organizationName: primaryCustomer?.organizationName ?? user.organizationName ?? null,
        pickupDate: shiftDate(b.startDate, -(policy.pickupLeadDays ?? 1)),
        returnDeadline: shiftDate(b.endDate, policy.returnGraceDays ?? 1),
        items,
        rental: linkedRental,
        payments,
      };
    });

    const enrichedRentals = sortDesc(myRentals).map((r) => ({
      ...r,
      customerName: primaryCustomer?.fullName ?? user.fullName,
      customerPhone: primaryCustomer?.phone ?? user.phone ?? null,
      organizationName: primaryCustomer?.organizationName ?? user.organizationName ?? null,
      items: myRentalItems
        .filter((it) => it.rentalTransactionId === r.id)
        .map((it) => ({
          id: it.id,
          productId: it.productId,
          productName: prodMap[it.productId]?.name ?? 'Perlengkapan',
          sku: prodMap[it.productId]?.sku ?? '-',
          imageUrl: prodMap[it.productId]?.imageUrl ?? null,
          quantity: it.quantity,
          dailyRate: it.dailyRate,
          subtotal: it.subtotal,
          returnedQuantity: it.returnedQuantity,
        })),
      payments: sortedPayments.filter((p) => p.rentalTransactionId === r.id),
    }));

    return {
      customerProfile: myCusts[0] ?? null,
      bookings: enrichedBookings,
      rentals: enrichedRentals,
      complaints: sortDesc(myComplaints),
    } as T;
  }

  if (path === '/api/my/complaints' && method === 'POST') {
    const user = await requireAppUser();
    const { subject, description, rentalTransactionId, priority } = body;
    if (!subject?.trim() || !description?.trim()) {
      throw new Error('Judul dan detail keluhan wajib diisi.');
    }

    try {
      const myCusts = await listAllScoped<any>('customers', 'ownerUid', user.uid, 10);
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      let customerId: number;

      if (myCusts.length > 0) {
        customerId = myCusts[0].id;
      } else {
        customerId = generateId(1);
        batch.set(doc(db, 'customers', String(customerId)), {
          id: customerId,
          organizationId: ORG_ID,
          ownerUid: user.uid,
          userId: user.id,
          fullName: user.fullName,
          phone: user.phone || '-',
          email: user.email,
          organizationName: user.organizationName || null,
          address: null,
          notes: null,
          createdAt: ts,
          updatedAt: ts,
        });
      }

      const compId = generateId(2);
      const payload = {
        id: compId,
        organizationId: ORG_ID,
        complaintCode: makeCode('CMP'),
        customerId,
        ownerUid: user.uid,
        rentalTransactionId: rentalTransactionId ? Number(rentalTransactionId) : null,
        subject: subject.trim(),
        description: description.trim(),
        priority: ['LOW', 'MEDIUM', 'HIGH'].includes(priority) ? priority : 'MEDIUM',
        status: 'OPEN',
        resolutionNotes: null,
        handledByUid: null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'complaints', String(compId)), payload);
      await batch.commit();

      return {
        complaint: {
          ...payload,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        },
      } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'complaints');
    }
  }

  // ---- ADMIN SIDEBAR BADGE COUNTS ----
  if (path === '/api/admin/sidebar-counts' && method === 'GET') {
    await requireStaffOrAdmin();
    const today = todayStr();
    const [allBookings, allRentals, allComplaints] = await Promise.all([
      listOrgCollection<any>('rentalBookings', 400),
      listOrgCollection<any>('rentalTransactions', 400),
      listOrgCollection<any>('complaints', 200),
    ]);
    return {
      pendingBookingsCount: allBookings.filter((b) => b.status === 'PENDING').length,
      returnScheduleCount: allRentals.filter(
        (r) => r.status === 'ONGOING' || r.status === 'OVERDUE'
      ).length,
      overdueRentalsCount: allRentals.filter(
        (r) => r.status === 'OVERDUE' || (r.status === 'ONGOING' && r.expectedReturnDate < today)
      ).length,
      openComplaintsCount: allComplaints.filter(
        (c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS'
      ).length,
    } as T;
  }

  // ---- ADMIN DASHBOARD ----
  if (path === '/api/admin/dashboard' && method === 'GET') {
    await requireStaffOrAdmin();
    const today = todayStr();

    const [
      allBookings,
      allRentals,
      { prods: allProducts, invs: allInv },
      allPayments,
      allExpenses,
      allMaint,
      allCustomers,
      allRentalItemsSnap,
      allComplaints,
    ] = await Promise.all([
      listOrgCollection<any>('rentalBookings', 400),
      listOrgCollection<any>('rentalTransactions', 400),
      loadCatalogEntities(),
      listOrgCollection<any>('payments', 400),
      listOrgCollection<any>('expenses', 400),
      listOrgCollection<any>('maintenanceRecords', 200),
      listOrgCollection<any>('customers', 400),
      getDocs(query(collection(db, 'rentalTransactionItems'), limit(500))),
      listOrgCollection<any>('complaints', 200),
    ]);

    const allRentalItems = allRentalItemsSnap.docs.map((d) => normalizeDates(d.data()));
    const custMap = Object.fromEntries(allCustomers.map((c) => [c.id, c]));
    const prodMap = Object.fromEntries(allProducts.map((p) => [p.id, p]));

    const pendingBookings = allBookings.filter((b) => b.status === 'PENDING');
    const activeRentals = allRentals.filter((r) => r.status === 'ONGOING');
    const overdueRentals = allRentals.filter(
      (r) => r.status === 'OVERDUE' || (r.status === 'ONGOING' && r.expectedReturnDate < today)
    );
    const returnScheduleCount = allRentals.filter(
      (r) => r.status === 'ONGOING' || r.status === 'OVERDUE'
    ).length;

    const confirmedRevenue = allPayments
      .filter((p) => p.status === 'RECORDED')
      .reduce((sum, p) => sum + p.amount, 0);
    const pendingPaymentsTotal = allPayments
      .filter((p) => p.status === 'PENDING')
      .reduce((sum, p) => sum + p.amount, 0);
    const totalExpenses = allExpenses.reduce((sum, e) => sum + e.amount, 0);
    const openComplaintsCount = allComplaints.filter(
      (c) => c.status === 'OPEN' || c.status === 'IN_PROGRESS'
    ).length;

    const lowStockAlerts = allInv
      .filter((iv) => iv.availableQuantity <= iv.lowStockThreshold)
      .map((iv) => ({
        inventoryId: iv.id,
        assetCode: iv.assetCode,
        productId: iv.productId,
        productName: prodMap[iv.productId]?.name ?? 'Aset',
        availableQuantity: iv.availableQuantity,
        totalQuantity: iv.totalQuantity,
        lowStockThreshold: iv.lowStockThreshold,
      }));

    const activeMaint = allMaint.filter((m) => m.status !== 'COMPLETED');
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    const monthlyMap: Record<string, { month: string; revenue: number; expense: number }> = {};
    const [baseY, baseM] = today.split('-').map(Number);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(Date.UTC(baseY, baseM - 1 - i, 1));
      const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
      monthlyMap[key] = {
        month: `${monthNames[d.getUTCMonth()]} '${String(d.getUTCFullYear()).slice(2)}`,
        revenue: 0,
        expense: 0,
      };
    }
    for (const p of allPayments) {
      if (p.status === 'RECORDED') {
        const key = String(p.paymentDate).slice(0, 7);
        if (monthlyMap[key]) monthlyMap[key].revenue += p.amount;
      }
    }
    for (const e of allExpenses) {
      const key = String(e.expenseDate).slice(0, 7);
      if (monthlyMap[key]) monthlyMap[key].expense += e.amount;
    }

    const rentalIdSet = new Set(allRentals.map((r) => r.id));
    const freqMap: Record<number, { productId: number; count: number; revenue: number }> = {};
    for (const item of allRentalItems) {
      if (!rentalIdSet.has(item.rentalTransactionId)) continue;
      if (!freqMap[item.productId]) {
        freqMap[item.productId] = { productId: item.productId, count: 0, revenue: 0 };
      }
      freqMap[item.productId].count += item.quantity;
      freqMap[item.productId].revenue += item.subtotal;
    }
    const topProducts = Object.values(freqMap)
      .sort((a, b) => b.count - a.count)
      .slice(0, 5)
      .map((entry) => ({
        ...entry,
        name: prodMap[entry.productId]?.name ?? 'Produk',
        sku: prodMap[entry.productId]?.sku ?? '-',
      }));

    const recentBookings = [...allBookings]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 6)
      .map((b) => ({
        ...b,
        customerName: custMap[b.customerId]?.fullName ?? 'Pelanggan',
        organizationName: custMap[b.customerId]?.organizationName ?? null,
      }));

    return {
      kpis: {
        pendingBookingsCount: pendingBookings.length,
        activeRentalsCount: activeRentals.length,
        overdueRentalsCount: overdueRentals.length,
        returnScheduleCount,
        confirmedRevenue,
        pendingPaymentsTotal,
        totalExpenses,
        totalTransactions: allRentals.length,
        totalProducts: allProducts.filter((p) => p.isActive).length,
        availableUnits: allInv.reduce((acc, iv) => acc + iv.availableQuantity, 0),
        lowStockCount: lowStockAlerts.length,
        maintenanceCount: activeMaint.length,
        openComplaintsCount,
      },
      recentBookings,
      lowStockAlerts,
      monthlyChart: Object.values(monthlyMap),
      topProducts,
    } as T;
  }

  // ---- ADMIN FINANCIAL ANALYTICS & SANKEY DATA ----
  if (path === '/api/admin/analytics' && method === 'GET') {
    await requireStaffOrAdmin();
    const filterStart = String(searchParams.get('startDate') || '').trim();
    const filterEnd = String(searchParams.get('endDate') || '').trim();
    const inRange = (d?: string | null) => {
      if (!filterStart && !filterEnd) return true;
      const val = String(d || '').slice(0, 10);
      if (!val) return false;
      if (filterStart && val < filterStart) return false;
      if (filterEnd && val > filterEnd) return false;
      return true;
    };

    const [
      { cats, prods, invs },
      allRentalsRaw,
      allRentalItemsSnap,
      allPaymentsRaw,
      allExpensesRaw,
      allBookingsRaw,
    ] = await Promise.all([
      loadCatalogEntities(),
      listOrgCollection<any>('rentalTransactions', 400),
      getDocs(query(collection(db, 'rentalTransactionItems'), limit(600))),
      listOrgCollection<any>('payments', 400),
      listOrgCollection<any>('expenses', 400),
      listOrgCollection<any>('rentalBookings', 400),
    ]);

    const allRentals = allRentalsRaw.filter((r) => inRange(r.startDate));
    const allPayments = allPaymentsRaw.filter((p) => inRange(p.paymentDate));
    const allExpenses = allExpensesRaw.filter((e) => inRange(e.expenseDate));
    const allBookings = allBookingsRaw.filter((b) => inRange(b.startDate));

    const allRentalItems = allRentalItemsSnap.docs.map((d) => normalizeDates(d.data()));
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));

    const recordedPayments = allPayments.filter((p) => p.status === 'RECORDED');
    const pendingPayments = allPayments.filter((p) => p.status === 'PENDING');

    const recordedRevenue = recordedPayments.reduce((s, p) => s + p.amount, 0);
    const pendingRevenue = pendingPayments.reduce((s, p) => s + p.amount, 0);
    const totalExpenses = allExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = recordedRevenue - totalExpenses;
    const profitStatus: 'LABA' | 'RUGI' | 'IMPAS' =
      netProfit > 0 ? 'LABA' : netProfit < 0 ? 'RUGI' : 'IMPAS';
    const marginPercent =
      recordedRevenue > 0 ? Math.round((netProfit / recordedRevenue) * 100) : 0;

    const outstandingReceivables = allRentals
      .filter((r) => r.status !== 'CANCELLED')
      .reduce((s, r) => s + Math.max(0, r.totalAmount - r.paidAmount), 0);

    // Income sources by paymentMethod (TRANSFER, QRIS, CASH)
    const methodLabelMap: Record<string, string> = {
      TRANSFER: 'Transfer Bank',
      QRIS: 'QRIS',
      CASH: 'Tunai / COD',
    };
    const incomeByMethodMap: Record<string, number> = {
      TRANSFER: 0,
      QRIS: 0,
      CASH: 0,
    };
    const incomeByPlanMap: Record<string, number> = {
      DP: 0,
      FULL: 0,
      COD: 0,
    };
    for (const p of recordedPayments) {
      const m = ['TRANSFER', 'QRIS', 'CASH'].includes(p.paymentMethod)
        ? p.paymentMethod
        : 'TRANSFER';
      incomeByMethodMap[m] += p.amount;
      const pl = ['DP', 'FULL', 'COD'].includes(p.paymentPlan) ? p.paymentPlan : 'FULL';
      incomeByPlanMap[pl] += p.amount;
    }

    const incomeSources = Object.entries(incomeByMethodMap)
      .map(([key, amount]) => ({
        key,
        label: methodLabelMap[key] || key,
        amount,
      }))
      .filter((item) => item.amount > 0);

    // Expense breakdown by category
    const expenseLabelMap: Record<string, string> = {
      MAINTENANCE: 'Perawatan & Laundry',
      PROCUREMENT: 'Pengadaan Aset',
      OPERATIONAL: 'Operasional Studio',
      OTHER: 'Pengeluaran Lainnya',
    };
    const expenseByCatMap: Record<string, number> = {
      MAINTENANCE: 0,
      PROCUREMENT: 0,
      OPERATIONAL: 0,
      OTHER: 0,
    };
    for (const ex of allExpenses) {
      const cat = ['MAINTENANCE', 'PROCUREMENT', 'OPERATIONAL', 'OTHER'].includes(ex.category)
        ? ex.category
        : 'OTHER';
      expenseByCatMap[cat] += ex.amount;
    }
    const expenseBreakdown = Object.entries(expenseByCatMap)
      .map(([key, amount]) => ({
        key,
        label: expenseLabelMap[key] || key,
        amount,
      }))
      .filter((item) => item.amount > 0);

    // Monthly 6-month cashflow trend anchored to filterEnd or WIB today
    const anchorDate = filterEnd || todayStr();
    const [aY, aM] = anchorDate.split('-').map(Number);
    const monthlyMap: Record<
      string,
      { month: string; revenue: number; expense: number; net: number; rentalsCount: number }
    > = {};
    for (let i = 5; i >= 0; i--) {
      const dt = new Date(Date.UTC(aY, aM - 1 - i, 1));
      const key = dt.toISOString().slice(0, 7);
      const label = new Intl.DateTimeFormat('id-ID', {
        month: 'short',
        year: '2-digit',
        timeZone: 'UTC',
      }).format(dt);
      monthlyMap[key] = { month: label, revenue: 0, expense: 0, net: 0, rentalsCount: 0 };
    }
    for (const p of recordedPayments) {
      const key = String(p.paymentDate).slice(0, 7);
      if (monthlyMap[key]) monthlyMap[key].revenue += p.amount;
    }
    for (const ex of allExpenses) {
      const key = String(ex.expenseDate).slice(0, 7);
      if (monthlyMap[key]) monthlyMap[key].expense += ex.amount;
    }
    for (const r of allRentals) {
      const key = String(r.startDate).slice(0, 7);
      if (monthlyMap[key]) monthlyMap[key].rentalsCount += 1;
    }
    const monthlyCashflow = Object.values(monthlyMap).map((m) => ({
      ...m,
      net: m.revenue - m.expense,
    }));

    // Product Category Performance from RentalTransactionItems
    const validRentalIds = new Set(
      allRentals.filter((r) => r.status !== 'CANCELLED').map((r) => r.id)
    );
    const catPerfMap: Record<number, { categoryId: number; name: string; revenue: number; units: number }> = {};
    for (const item of allRentalItems) {
      if (!validRentalIds.has(item.rentalTransactionId)) continue;
      const prod = prodMap[item.productId];
      if (!prod) continue;
      const cat = catMap[prod.categoryId];
      if (!catPerfMap[prod.categoryId]) {
        catPerfMap[prod.categoryId] = {
          categoryId: prod.categoryId,
          name: cat?.name || 'Lainnya',
          revenue: 0,
          units: 0,
        };
      }
      catPerfMap[prod.categoryId].revenue += item.subtotal;
      catPerfMap[prod.categoryId].units += item.quantity;
    }
    const categoryPerformance = Object.values(catPerfMap).sort((a, b) => b.revenue - a.revenue);

    // Inventory utilization
    const totalUnits = invs.reduce((s, iv) => s + iv.totalQuantity, 0);
    const availableUnits = invs.reduce((s, iv) => s + iv.availableQuantity, 0);
    const rentedUnits = invs.reduce((s, iv) => s + iv.rentedQuantity, 0);
    const maintenanceUnits = invs.reduce((s, iv) => s + iv.maintenanceQuantity, 0);
    const damagedUnits = invs.reduce((s, iv) => s + iv.damagedQuantity, 0);
    const utilizationRate = totalUnits > 0 ? Math.round((rentedUnits / totalUnits) * 100) : 0;

    return {
      summary: {
        recordedRevenue,
        pendingRevenue,
        outstandingReceivables,
        totalExpenses,
        netProfit,
        profitStatus,
        marginPercent,
        totalRentals: allRentals.length,
        totalBookings: allBookings.length,
        recordedPaymentsCount: recordedPayments.length,
        expensesCount: allExpenses.length,
      },
      sankey: {
        totalInflow: recordedRevenue,
        totalOutflow: totalExpenses,
        netResult: netProfit,
        profitStatus,
        incomeSources,
        expenseBreakdown,
      },
      paymentPlans: [
        { key: 'DP', label: 'Uang Muka (DP)', amount: incomeByPlanMap.DP },
        { key: 'FULL', label: 'Bayar Penuh', amount: incomeByPlanMap.FULL },
        { key: 'COD', label: 'COD di Lokasi', amount: incomeByPlanMap.COD },
      ].filter((p) => p.amount > 0),
      monthlyCashflow,
      categoryPerformance,
      utilization: {
        totalUnits,
        availableUnits,
        rentedUnits,
        maintenanceUnits,
        damagedUnits,
        utilizationRate,
      },
    } as T;
  }

  // ---- ADMIN PRODUCTS & CATEGORIES & INVENTORY ----
  if (path === '/api/admin/products' && method === 'GET') {
    await requireStaffOrAdmin();
    const { cats, prods, invs } = await loadCatalogEntities();
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));
    const invMap = Object.fromEntries(invs.map((i) => [i.productId, i]));
    return {
      categories: cats,
      products: [...prods]
        .sort((a, b) => b.id - a.id)
        .map((p) => ({
          ...p,
          categoryName: catMap[p.categoryId]?.name ?? 'Umum',
          inventory: invMap[p.id] ?? null,
        })),
    } as T;
  }

  if (path === '/api/admin/products' && method === 'POST') {
    const admin = await requireAdmin();
    if (!body.name?.trim() || !body.sku?.trim() || !body.categoryId) {
      throw new Error('Nama produk, SKU, dan kategori wajib diisi.');
    }
    const safeImageUrl = sanitizeImageInput(body.imageUrl);
    const newProdId = generateId(1);
    const newInvId = generateId(2);
    const qty = Math.max(0, Number(body.totalQuantity ?? 1));
    const slug = `${slugify(body.name)}-${Date.now().toString().slice(-4)}`;
    const assetCode = `AST-${String(newProdId).slice(-5)}`;

    try {
      const batch = writeBatch(db);
      const ts = serverTimestamp();

      const prodData = {
        id: newProdId,
        organizationId: ORG_ID,
        categoryId: Number(body.categoryId),
        sku: sanitizeSku(body.sku, `SKU-${newProdId}`),
        name: body.name.trim(),
        slug,
        description: body.description?.trim() || 'Perlengkapan arsip BUMB RENTAL.',
        sizeSpec: body.sizeSpec?.trim() || null,
        materialNote: body.materialNote?.trim() || null,
        dailyRate: Math.max(0, Number(body.dailyRate ?? 0)),
        depositAmount: Math.max(0, Number(body.depositAmount ?? 0)),
        imageUrl: safeImageUrl,
        isActive: true,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'products', String(newProdId)), prodData);

      const invData = {
        id: newInvId,
        organizationId: ORG_ID,
        productId: newProdId,
        assetCode,
        location: body.location?.trim() || 'Gudang Utama A-1',
        totalQuantity: qty,
        availableQuantity: qty,
        rentedQuantity: 0,
        maintenanceQuantity: 0,
        damagedQuantity: 0,
        unavailableQuantity: 0,
        lowStockThreshold: Math.max(1, Number(body.lowStockThreshold ?? 2)),
        physicalCondition: 'BAIK',
        availabilityStatus: qty > 0 ? 'TERSEDIA' : 'TIDAK_TERSEDIA',
        notes: null,
        lastInspectedAt: null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'inventory', String(newInvId)), invData);

      if (qty > 0) {
        const movId = generateId(1);
        batch.set(doc(db, 'inventoryMovements', String(movId)), {
          id: movId,
          organizationId: ORG_ID,
          productId: newProdId,
          inventoryId: newInvId,
          movementType: 'INITIAL',
          quantityDelta: qty,
          referenceCode: assetCode,
          notes: 'Stok awal saat produk ditambahkan.',
          performedByUid: admin.uid,
          createdAt: ts,
        });
      }

      await batch.commit();
      return { product: prodData, inventory: invData } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'products');
    }
  }

  const adminProdMatch = path.match(/^\/api\/admin\/products\/(\d+)$/);
  if (adminProdMatch && method === 'PATCH') {
    const admin = await requireAdmin();
    const id = Number(adminProdMatch[1]);
    try {
      const prodRef = doc(db, 'products', String(id));
      const prodSnap = await getDoc(prodRef);
      if (!prodSnap.exists()) throw new Error('Produk tidak ditemukan.');
      const existing = prodSnap.data();

      const safeImageUrl =
        body.imageUrl !== undefined ? sanitizeImageInput(body.imageUrl) : existing.imageUrl;

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      const prodUpdates: Record<string, any> = {
        name: body.name !== undefined ? body.name.trim() : existing.name,
        sku: body.sku !== undefined ? sanitizeSku(body.sku, existing.sku) : existing.sku,
        categoryId: body.categoryId ? Number(body.categoryId) : existing.categoryId,
        description: body.description !== undefined ? body.description.trim() : existing.description,
        sizeSpec: body.sizeSpec !== undefined ? body.sizeSpec?.trim() || null : existing.sizeSpec,
        materialNote:
          body.materialNote !== undefined ? body.materialNote?.trim() || null : existing.materialNote,
        dailyRate:
          body.dailyRate !== undefined ? Math.max(0, Number(body.dailyRate)) : existing.dailyRate,
        depositAmount:
          body.depositAmount !== undefined
            ? Math.max(0, Number(body.depositAmount))
            : existing.depositAmount,
        imageUrl: safeImageUrl,
        isActive: body.isActive !== undefined ? Boolean(body.isActive) : existing.isActive,
        updatedAt: ts,
      };
      batch.update(prodRef, prodUpdates);

      if (
        body.totalQuantity !== undefined ||
        body.location !== undefined ||
        body.lowStockThreshold !== undefined
      ) {
        const invs = await listAllScoped<any>('inventory', 'productId', id, 5);
        const inv = invs[0];
        if (inv) {
          const requestedTotal =
            body.totalQuantity !== undefined
              ? Math.max(
                  inv.rentedQuantity + inv.maintenanceQuantity + inv.damagedQuantity,
                  Number(body.totalQuantity)
                )
              : inv.totalQuantity;
          const delta = requestedTotal - inv.totalQuantity;
          const nextAvailable = Math.max(0, inv.availableQuantity + delta);

          batch.update(doc(db, 'inventory', String(inv.id)), {
            totalQuantity: requestedTotal,
            availableQuantity: nextAvailable,
            location: body.location?.trim() || inv.location,
            lowStockThreshold:
              body.lowStockThreshold !== undefined
                ? Math.max(1, Number(body.lowStockThreshold))
                : inv.lowStockThreshold,
            availabilityStatus:
              nextAvailable > 0
                ? 'TERSEDIA'
                : inv.rentedQuantity > 0
                ? 'SEDANG_DISEWA'
                : inv.availabilityStatus,
            updatedAt: ts,
          });

          if (delta !== 0) {
            const movId = generateId(2);
            batch.set(doc(db, 'inventoryMovements', String(movId)), {
              id: movId,
              organizationId: ORG_ID,
              productId: id,
              inventoryId: inv.id,
              movementType: 'ADJUSTMENT',
              quantityDelta: delta,
              referenceCode: inv.assetCode,
              notes: 'Pembaruan total stok dari halaman edit produk.',
              performedByUid: admin.uid,
              createdAt: ts,
            });
          }
        }
      }

      await batch.commit();
      return { product: { ...existing, ...prodUpdates } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Produk tidak ditemukan')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
    }
  }

  if (adminProdMatch && method === 'DELETE') {
    await requireAdmin();
    const id = Number(adminProdMatch[1]);
    try {
      const ref = doc(db, 'products', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Produk tidak ditemukan.');
      await updateDoc(ref, { isActive: false, updatedAt: serverTimestamp() });
      return { archived: true, product: { ...snap.data(), isActive: false } } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${id}`);
    }
  }

  if (path === '/api/admin/inventory' && method === 'GET') {
    await requireStaffOrAdmin();
    const [{ cats, prods, invs }, movementsRaw] = await Promise.all([
      loadCatalogEntities(),
      listOrgCollection<any>('inventoryMovements', 200),
    ]);
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));

    const assets = [...invs]
      .sort((a, b) => a.assetCode.localeCompare(b.assetCode))
      .map((iv) => {
        const prod = prodMap[iv.productId];
        const cat = prod ? catMap[prod.categoryId] : null;
        return {
          ...iv,
          sku: prod?.sku ?? '-',
          productName: prod?.name ?? 'Produk',
          categoryName: cat?.name ?? 'Umum',
          categorySlug: cat?.slug ?? 'umum',
          dailyRate: prod?.dailyRate ?? 0,
          isLowStock: iv.availableQuantity <= iv.lowStockThreshold,
        };
      });

    const movements = [...movementsRaw]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .slice(0, 30)
      .map((m) => ({
        ...m,
        productName: prodMap[m.productId]?.name ?? 'Produk',
        sku: prodMap[m.productId]?.sku ?? '-',
      }));

    return {
      summary: {
        totalUnits: invs.reduce((a, b) => a + b.totalQuantity, 0),
        availableUnits: invs.reduce((a, b) => a + b.availableQuantity, 0),
        rentedUnits: invs.reduce((a, b) => a + b.rentedQuantity, 0),
        maintenanceOrDamagedUnits: invs.reduce(
          (a, b) => a + b.maintenanceQuantity + b.damagedQuantity,
          0
        ),
        lowStockCount: assets.filter((a) => a.isLowStock).length,
      },
      assets,
      categories: cats,
      movements,
    } as T;
  }

  if (path === '/api/admin/inventory/adjust' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const invId = Number(body.inventoryId);
    try {
      const invRef = doc(db, 'inventory', String(invId));
      const invSnap = await getDoc(invRef);
      if (!invSnap.exists()) throw new Error('Aset inventaris tidak ditemukan.');
      const inv = invSnap.data();

      const deltaAvail = Number(body.availableDelta ?? 0);
      const deltaDamaged = Number(body.damagedDelta ?? 0);
      const newAvailable = Math.max(0, inv.availableQuantity + deltaAvail);
      const newDamaged = Math.max(0, inv.damagedQuantity + deltaDamaged);
      const newTotal = Math.max(
        newAvailable + inv.rentedQuantity + inv.maintenanceQuantity + newDamaged,
        inv.totalQuantity + deltaAvail + deltaDamaged
      );

      const batch = writeBatch(db);
      const ts = serverTimestamp();
      const updated = {
        totalQuantity: newTotal,
        availableQuantity: newAvailable,
        damagedQuantity: newDamaged,
        physicalCondition: body.physicalCondition || inv.physicalCondition,
        availabilityStatus: body.availabilityStatus || inv.availabilityStatus,
        location: body.location?.trim() || inv.location,
        notes: body.notes?.trim() || inv.notes || null,
        lastInspectedAt: new Date().toISOString(),
        updatedAt: ts,
      };
      batch.update(invRef, updated);

      const movId = generateId(1);
      batch.set(doc(db, 'inventoryMovements', String(movId)), {
        id: movId,
        organizationId: ORG_ID,
        productId: inv.productId,
        inventoryId: inv.id,
        movementType: deltaDamaged > 0 ? 'DAMAGED' : 'ADJUSTMENT',
        quantityDelta: deltaAvail !== 0 ? deltaAvail : deltaDamaged,
        referenceCode: inv.assetCode,
        notes:
          body.notes?.trim() ||
          `Penyesuaian aset (${updated.physicalCondition} / ${updated.availabilityStatus}).`,
        performedByUid: staff.uid,
        createdAt: ts,
      });

      await batch.commit();
      return { inventory: { ...inv, ...updated } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Aset')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `inventory/${invId}`);
    }
  }

  // ---- ADMIN CATEGORIES ----
  if (path === '/api/admin/categories' && method === 'GET') {
    await requireStaffOrAdmin();
    const { cats, prods } = await loadCatalogEntities();
    return {
      categories: cats.map((c) => ({
        ...c,
        productCount: prods.filter((p) => p.categoryId === c.id).length,
      })),
    } as T;
  }

  if (path === '/api/admin/categories' && method === 'POST') {
    await requireAdmin();
    if (!body.name?.trim()) throw new Error('Nama kategori wajib diisi.');
    const newId = generateId(1);
    const catData = {
      id: newId,
      organizationId: ORG_ID,
      name: body.name.trim(),
      slug: slugify(body.name, `cat-${newId}`),
      description: body.description?.trim() || null,
      sortOrder: Number(body.sortOrder ?? 10),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'categories', String(newId)), catData);
      return { category: catData } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `categories/${newId}`);
    }
  }

  const adminCatMatch = path.match(/^\/api\/admin\/categories\/(\d+)$/);
  if (adminCatMatch && method === 'PATCH') {
    await requireAdmin();
    const id = Number(adminCatMatch[1]);
    if (!body.name?.trim()) throw new Error('Nama kategori tidak boleh kosong.');
    try {
      const ref = doc(db, 'categories', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Kategori tidak ditemukan.');
      const updates = {
        name: body.name.trim(),
        slug: slugify(body.name, `cat-${id}`),
        description: body.description?.trim() || null,
        sortOrder: body.sortOrder !== undefined ? Number(body.sortOrder) : snap.data().sortOrder,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, updates);
      return { category: { ...snap.data(), ...updates } } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `categories/${id}`);
    }
  }

  if (adminCatMatch && method === 'DELETE') {
    await requireAdmin();
    const id = Number(adminCatMatch[1]);
    const { prods } = await loadCatalogEntities();
    if (prods.some((p) => p.categoryId === id)) {
      throw new Error(
        'Kategori tidak dapat dihapus karena masih digunakan oleh produk di katalog. Pindahkan atau ubah produk terlebih dahulu.'
      );
    }
    try {
      await deleteDoc(doc(db, 'categories', String(id)));
      return { deleted: true } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `categories/${id}`);
    }
  }

  // ---- ADMIN CRM: BOOKINGS, CUSTOMERS, COMPLAINTS ----
  if (path === '/api/admin/bookings' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allBookings, allCusts, allItemsSnap, { cats, prods }] = await Promise.all([
      listOrgCollection<any>('rentalBookings', 400),
      listOrgCollection<any>('customers', 400),
      getDocs(query(collection(db, 'rentalBookingItems'), limit(600))),
      loadCatalogEntities(),
    ]);

    const allItems = allItemsSnap.docs.map((d) => normalizeDates(d.data()));
    const custMap = Object.fromEntries(allCusts.map((c) => [c.id, c]));
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));
    const catMap = Object.fromEntries(cats.map((c) => [c.id, c]));

    const bookings = [...allBookings]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((b) => ({
        ...b,
        customer: custMap[b.customerId] ?? null,
        items: allItems
          .filter((i) => i.bookingId === b.id)
          .map((i) => {
            const p = prodMap[i.productId];
            return {
              ...i,
              productName: p?.name ?? 'Produk',
              sku: p?.sku ?? '-',
              categoryName: p ? catMap[p.categoryId]?.name ?? 'Umum' : 'Umum',
            };
          }),
      }));

    return { bookings } as T;
  }

  const bookingDetailMatch = path.match(/^\/api\/admin\/bookings\/(\d+)$/);
  if (bookingDetailMatch && method === 'GET') {
    await requireStaffOrAdmin();
    const id = Number(bookingDetailMatch[1]);
    try {
      const bSnap = await getDoc(doc(db, 'rentalBookings', String(id)));
      if (!bSnap.exists()) throw new Error('Penyewaan tidak ditemukan.');
      const booking = normalizeDates(bSnap.data());

      const [custSnap, items, rentalsList, paymentsList] = await Promise.all([
        getDoc(doc(db, 'customers', String(booking.customerId))),
        listAllScoped<any>('rentalBookingItems', 'bookingId', booking.id, 50),
        listOrgCollection<any>('rentalTransactions', 400),
        listOrgCollection<any>('payments', 400),
      ]);

      const availability = await checkProductsAvailability({
        items: items.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        startDate: booking.startDate,
        endDate: booking.endDate,
        excludeBookingId: booking.id,
      });

      const linkedRental = rentalsList.find((r) => r.bookingId === booking.id) ?? null;
      const linkedPayments = linkedRental
        ? paymentsList
            .filter((p) => p.rentalTransactionId === linkedRental.id)
            .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        : [];

      return {
        booking,
        customer: custSnap.exists() ? normalizeDates(custSnap.data()) : null,
        items,
        availability,
        linkedRental,
        linkedPayments,
      } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Penyewaan tidak ditemukan')) throw err;
      handleFirestoreError(err, OperationType.GET, `rentalBookings/${id}`);
    }
  }

  const bookingDecisionMatch = path.match(/^\/api\/admin\/bookings\/(\d+)\/decision$/);
  if (bookingDecisionMatch && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const id = Number(bookingDecisionMatch[1]);
    const { decision, adminNotes } = body;
    if (!['APPROVE', 'REJECT', 'CANCEL'].includes(decision)) {
      throw new Error('Keputusan tidak valid.');
    }

    try {
      const bRef = doc(db, 'rentalBookings', String(id));
      const bSnap = await getDoc(bRef);
      if (!bSnap.exists()) throw new Error('Penyewaan tidak ditemukan.');
      const booking = normalizeDates(bSnap.data());

      const [bItems, locks] = await Promise.all([
        listAllScoped<any>('rentalBookingItems', 'bookingId', booking.id, 50),
        listOrgCollection<any>('availabilityLocks', 500),
      ]);
      const bookingLocks = locks.filter(
        (lk) => lk.sourceType === 'BOOKING' && lk.sourceId === booking.id && lk.status === 'ACTIVE'
      );

      if (decision === 'APPROVE') {
        const availability = await checkProductsAvailability({
          items: bItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          startDate: booking.startDate,
          endDate: booking.endDate,
          excludeBookingId: booking.id,
        });
        const blocked = availability.find((a) => !a.isAvailable);
        if (blocked) {
          throw new Error(
            blocked.conflictReason ||
              `Tidak dapat menyetujui penyewaan: konflik jadwal untuk ${blocked.productName}.`
          );
        }

        const batch = writeBatch(db);
        const ts = serverTimestamp();

        batch.update(bRef, {
          status: 'APPROVED',
          adminNotes: adminNotes?.trim() || null,
          reviewedByUid: staff.uid,
          reviewedAt: new Date().toISOString(),
          updatedAt: ts,
        });

        for (const lk of bookingLocks) {
          batch.update(doc(db, 'availabilityLocks', String(lk.id)), {
            status: 'RELEASED',
            updatedAt: ts,
          });
        }

        const rentalId = generateId(15);
        const rentalCode = makeCode('RN');
        const subtotal = bItems.reduce((sum, i) => sum + i.subtotal, 0);
        const discountAmt = Math.min(
          subtotal,
          Math.max(0, Number(booking.discountAmount ?? Math.max(0, subtotal - (booking.estimatedTotal ?? subtotal))))
        );
        const netTotal = Math.max(0, subtotal - discountAmt);

        const createdRental = {
          id: rentalId,
          organizationId: ORG_ID,
          rentalCode,
          bookingId: booking.id,
          customerId: booking.customerId,
          ownerUid: booking.ownerUid,
          startDate: booking.startDate,
          endDate: booking.endDate,
          handoverDate: null,
          expectedReturnDate: booking.endDate,
          actualReturnDate: null,
          status: 'CONFIRMED',
          handoverNotes: adminNotes?.trim() || 'Menunggu serah terima fisik oleh staf.',
          returnNotes: null,
          returnChecklist: null,
          subtotalAmount: subtotal,
          lateFee: 0,
          damageFee: 0,
          additionalCharges: 0,
          discountAmount: discountAmt,
          couponCode: booking.couponCode ?? null,
          totalAmount: netTotal,
          paidAmount: 0,
          paymentStatus: 'UNRECORDED',
          createdByUid: staff.uid,
          inspectedByUid: null,
          createdAt: ts,
          updatedAt: ts,
        };
        batch.set(doc(db, 'rentalTransactions', String(rentalId)), createdRental);

        bItems.forEach((bi, idx) => {
          const rItemId = generateId(20 + idx);
          batch.set(doc(db, 'rentalTransactionItems', String(rItemId)), {
            id: rItemId,
            rentalTransactionId: rentalId,
            ownerUid: booking.ownerUid,
            productId: bi.productId,
            quantity: bi.quantity,
            dailyRate: bi.dailyRate,
            subtotal: bi.subtotal,
            returnedQuantity: 0,
            conditionOnReturn: null,
            createdAt: ts,
            updatedAt: ts,
          });

          const rLockId = `R-${rentalId}-${bi.productId}-${idx}`;
          batch.set(doc(db, 'availabilityLocks', rLockId), {
            id: rLockId,
            organizationId: ORG_ID,
            productId: bi.productId,
            kind: 'RENTAL',
            sourceType: 'RENTAL',
            sourceId: rentalId,
            sourceDocId: String(rentalId),
            startDate: booking.startDate,
            endDate: booking.endDate,
            quantity: bi.quantity,
            status: 'ACTIVE',
            createdByUid: staff.uid,
            createdAt: ts,
            updatedAt: ts,
          });
        });

        await batch.commit();
        return {
          booking: { ...booking, status: 'APPROVED' },
          rentalTransaction: createdRental,
          message:
            'Penyewaan disetujui dan transaksi rental CONFIRMED dibuat (menunggu serah terima fisik).',
        } as T;
      }

      const newStatus = decision === 'REJECT' ? 'REJECTED' : 'CANCELLED';
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      batch.update(bRef, {
        status: newStatus,
        adminNotes: adminNotes?.trim() || null,
        reviewedByUid: staff.uid,
        reviewedAt: new Date().toISOString(),
        updatedAt: ts,
      });
      for (const lk of bookingLocks) {
        batch.update(doc(db, 'availabilityLocks', String(lk.id)), {
          status: 'RELEASED',
          updatedAt: ts,
        });
      }
      await batch.commit();
      return { booking: { ...booking, status: newStatus } } as T;
    } catch (err) {
      if (err instanceof Error && (err.message.includes('konflik') || err.message.includes('Stok'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `rentalBookings/${id}`);
    }
  }

  if (path === '/api/admin/customers' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allCusts, allBookings, allRentals, allComplaints] = await Promise.all([
      listOrgCollection<any>('customers', 400),
      listOrgCollection<any>('rentalBookings', 400),
      listOrgCollection<any>('rentalTransactions', 400),
      listOrgCollection<any>('complaints', 400),
    ]);

    const enriched = [...allCusts]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((c) => {
        const custBookings = allBookings.filter((b) => b.customerId === c.id);
        const custRentals = allRentals.filter((r) => r.customerId === c.id);
        const totalPaid = custRentals.reduce((s, r) => s + r.paidAmount, 0);
        const totalBilled = custRentals.reduce((s, r) => s + r.totalAmount, 0);
        const lastRental = [...custRentals].sort((a, b) =>
          b.startDate.localeCompare(a.startDate)
        )[0];

        return {
          ...c,
          totalBookings: custBookings.length,
          totalRentals: custRentals.length,
          totalSpent: totalPaid,
          outstandingAmount: Math.max(0, totalBilled - totalPaid),
          lastRentalDate: lastRental?.startDate ?? null,
          openComplaints: allComplaints.filter(
            (cp) => cp.customerId === c.id && cp.status !== 'RESOLVED' && cp.status !== 'CLOSED'
          ).length,
        };
      });
    return { customers: enriched } as T;
  }

  if (path === '/api/admin/customers' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    if (!body.fullName?.trim() || !body.phone?.trim()) {
      throw new Error('Nama lengkap dan nomor HP / WhatsApp wajib diisi.');
    }
    if (!isValidIndonesianPhone(body.phone)) {
      throw new Error('Format nomor HP / WhatsApp tidak valid (gunakan awalan 08 atau +62, 10–14 digit).');
    }
    const cleanPhone = normalizeIndonesianPhone(body.phone);
    const newId = generateId(1);
    const created = {
      id: newId,
      organizationId: ORG_ID,
      ownerUid: staff.uid,
      userId: null,
      fullName: body.fullName.trim(),
      phone: cleanPhone,
      email: body.email?.trim() || null,
      organizationName: body.organizationName?.trim() || null,
      address: body.address?.trim() || null,
      notes: body.notes?.trim() || null,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'customers', String(newId)), created);
      return { customer: created } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `customers/${newId}`);
    }
  }

  const custDetailMatch = path.match(/^\/api\/admin\/customers\/(\d+)$/);
  if (custDetailMatch && method === 'GET') {
    await requireStaffOrAdmin();
    const id = Number(custDetailMatch[1]);
    try {
      const custSnap = await getDoc(doc(db, 'customers', String(id)));
      if (!custSnap.exists()) throw new Error('Pelanggan tidak ditemukan.');
      const [custBookings, custRentals, custComplaints] = await Promise.all([
        listAllScoped<any>('rentalBookings', 'customerId', id, 200),
        listAllScoped<any>('rentalTransactions', 'customerId', id, 200),
        listAllScoped<any>('complaints', 'customerId', id, 200),
      ]);
      const sortDesc = (arr: any[]) =>
        [...arr].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
      return {
        customer: normalizeDates(custSnap.data()),
        bookings: sortDesc(custBookings),
        rentals: sortDesc(custRentals),
        complaints: sortDesc(custComplaints),
      } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Pelanggan tidak ditemukan')) throw err;
      handleFirestoreError(err, OperationType.GET, `customers/${id}`);
    }
  }

  if (custDetailMatch && method === 'PATCH') {
    await requireStaffOrAdmin();
    const id = Number(custDetailMatch[1]);
    if (!body.fullName?.trim() || !body.phone?.trim()) {
      throw new Error('Nama lengkap dan nomor HP / WhatsApp wajib diisi.');
    }
    if (!isValidIndonesianPhone(body.phone)) {
      throw new Error('Format nomor HP / WhatsApp tidak valid (gunakan awalan 08 atau +62, 10–14 digit).');
    }
    try {
      const cRef = doc(db, 'customers', String(id));
      const cSnap = await getDoc(cRef);
      if (!cSnap.exists()) throw new Error('Pelanggan tidak ditemukan.');
      const existing = normalizeDates(cSnap.data());
      const updates = {
        fullName: body.fullName.trim(),
        phone: normalizeIndonesianPhone(body.phone),
        email: body.email !== undefined ? body.email?.trim() || null : existing.email ?? null,
        organizationName:
          body.organizationName !== undefined
            ? body.organizationName?.trim() || null
            : existing.organizationName ?? null,
        address:
          body.address !== undefined ? body.address?.trim() || null : existing.address ?? null,
        notes: body.notes !== undefined ? body.notes?.trim() || null : existing.notes ?? null,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(cRef, updates);
      return { customer: { ...existing, ...updates } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Pelanggan')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `customers/${id}`);
    }
  }

  if (path === '/api/admin/complaints' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allComplaints, allCusts] = await Promise.all([
      listOrgCollection<any>('complaints', 300),
      listOrgCollection<any>('customers', 400),
    ]);
    const custMap = Object.fromEntries(allCusts.map((c) => [c.id, c]));
    const complaints = [...allComplaints]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((c) => ({
        ...c,
        customerName: custMap[c.customerId]?.fullName ?? 'Pelanggan',
        customerPhone: custMap[c.customerId]?.phone ?? '-',
      }));
    return { complaints } as T;
  }

  const complaintPatchMatch = path.match(/^\/api\/admin\/complaints\/(\d+)$/);
  if (complaintPatchMatch && method === 'PATCH') {
    const staff = await requireStaffOrAdmin();
    const id = Number(complaintPatchMatch[1]);
    try {
      const ref = doc(db, 'complaints', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Keluhan tidak ditemukan.');
      const existing = snap.data();
      const updates = {
        status: body.status || existing.status,
        resolutionNotes:
          body.resolutionNotes !== undefined
            ? body.resolutionNotes?.trim() || null
            : existing.resolutionNotes ?? null,
        handledByUid: staff.uid,
        updatedAt: serverTimestamp(),
      };
      await updateDoc(ref, updates);
      return { complaint: { ...existing, ...updates } } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `complaints/${id}`);
    }
  }

  // ---- ADMIN RENTALS, HANDOVER & RETURN ----
  if (path === '/api/admin/rentals' && method === 'GET') {
    await requireStaffOrAdmin();
    const today = todayStr();
    const [allRentals, allCusts, allItemsSnap, { prods }] = await Promise.all([
      listOrgCollection<any>('rentalTransactions', 400),
      listOrgCollection<any>('customers', 400),
      getDocs(query(collection(db, 'rentalTransactionItems'), limit(600))),
      loadCatalogEntities(),
    ]);
    const allItems = allItemsSnap.docs.map((d) => normalizeDates(d.data()));
    const custMap = Object.fromEntries(allCusts.map((c) => [c.id, c]));
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));

    const list = [...allRentals]
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
      .map((r) => ({
        ...r,
        effectiveStatus:
          r.status === 'ONGOING' && r.expectedReturnDate < today ? 'OVERDUE' : r.status,
        customer: custMap[r.customerId] ?? null,
        items: allItems
          .filter((i) => i.rentalTransactionId === r.id)
          .map((i) => ({
            ...i,
            productName: prodMap[i.productId]?.name ?? 'Produk',
            sku: prodMap[i.productId]?.sku ?? '-',
          })),
      }));
    return { rentals: list } as T;
  }

  if (path === '/api/admin/rentals' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const {
      customerId,
      startDate,
      endDate,
      items,
      handoverImmediately,
      notes,
      couponCode: rawCouponCode,
      manualDiscountAmount,
    } = body;
    if (!customerId || !startDate || !endDate || !Array.isArray(items) || !items.length) {
      throw new Error('Pelanggan, tanggal sewa, dan item wajib diisi.');
    }
    const days = computeRentalDays(startDate, endDate);
    if (days <= 0) throw new Error('Rentang tanggal tidak valid.');

    const availability = await checkProductsAvailability({ items, startDate, endDate });
    const blocked = availability.find((a) => !a.isAvailable);
    if (blocked) {
      throw new Error(
        blocked.conflictReason ||
          `Stok ${blocked.productName} tidak tersedia pada rentang tanggal tersebut.`
      );
    }

    const [{ prods, invs }, custSnap] = await Promise.all([
      loadCatalogEntities(),
      getDoc(doc(db, 'customers', String(Number(customerId)))),
    ]);
    const custOwnerUid = custSnap.exists() ? custSnap.data().ownerUid || staff.uid : staff.uid;
    const rentalId = generateId(15);
    const rentalCode = makeCode('RN');

    let subtotal = 0;
    const itemData = items.map((i: { productId: number; quantity: number }) => {
      const prod = prods.find((p) => p.id === Number(i.productId));
      if (!prod) throw new Error('Produk tidak ditemukan.');
      const qty = Math.max(1, Number(i.quantity));
      const sub = prod.dailyRate * qty * days;
      subtotal += sub;
      return { productId: prod.id, quantity: qty, dailyRate: prod.dailyRate, subtotal: sub };
    });

    let appliedCoupon: DiscountCoupon | null = null;
    let discountAmount = 0;
    if (rawCouponCode && String(rawCouponCode).trim()) {
      const evalRes = await evaluateCouponForSubtotal(String(rawCouponCode), subtotal);
      appliedCoupon = evalRes.coupon;
      discountAmount = evalRes.discountAmount;
    } else if (Number(manualDiscountAmount) > 0) {
      discountAmount = Math.min(subtotal, Math.round(Number(manualDiscountAmount)));
    }
    const netTotal = Math.max(0, subtotal - discountAmount);

    try {
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      const rentalData = {
        id: rentalId,
        organizationId: ORG_ID,
        rentalCode,
        bookingId: null,
        customerId: Number(customerId),
        ownerUid: custOwnerUid,
        startDate,
        endDate,
        handoverDate: handoverImmediately ? todayStr() : null,
        expectedReturnDate: endDate,
        actualReturnDate: null,
        status: handoverImmediately ? 'ONGOING' : 'CONFIRMED',
        handoverNotes: notes?.trim() || null,
        returnNotes: null,
        returnChecklist: null,
        subtotalAmount: subtotal,
        lateFee: 0,
        damageFee: 0,
        additionalCharges: 0,
        discountAmount,
        couponCode: appliedCoupon?.code ?? null,
        totalAmount: netTotal,
        paidAmount: 0,
        paymentStatus: 'UNRECORDED',
        createdByUid: staff.uid,
        inspectedByUid: null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'rentalTransactions', String(rentalId)), rentalData);

      if (appliedCoupon) {
        batch.update(doc(db, 'coupons', appliedCoupon.code), {
          usedCount: (appliedCoupon.usedCount || 0) + 1,
          updatedAt: ts,
        });
      }

      itemData.forEach((d, idx) => {
        const rItemId = generateId(30 + idx);
        batch.set(doc(db, 'rentalTransactionItems', String(rItemId)), {
          id: rItemId,
          rentalTransactionId: rentalId,
          ownerUid: custOwnerUid,
          ...d,
          returnedQuantity: 0,
          conditionOnReturn: null,
          createdAt: ts,
          updatedAt: ts,
        });

        const lkId = `R-${rentalId}-${d.productId}-${idx}`;
        batch.set(doc(db, 'availabilityLocks', lkId), {
          id: lkId,
          organizationId: ORG_ID,
          productId: d.productId,
          kind: 'RENTAL',
          sourceType: 'RENTAL',
          sourceId: rentalId,
          sourceDocId: String(rentalId),
          startDate,
          endDate,
          quantity: d.quantity,
          status: 'ACTIVE',
          createdByUid: staff.uid,
          createdAt: ts,
          updatedAt: ts,
        });

        if (handoverImmediately) {
          const inv = invs.find((iv) => iv.productId === d.productId);
          if (inv) {
            const newAvail = Math.max(0, inv.availableQuantity - d.quantity);
            const newRented = inv.rentedQuantity + d.quantity;
            batch.update(doc(db, 'inventory', String(inv.id)), {
              availableQuantity: newAvail,
              rentedQuantity: newRented,
              availabilityStatus: newAvail === 0 ? 'SEDANG_DISEWA' : inv.availabilityStatus,
              updatedAt: ts,
            });
            const movId = generateId(50 + idx);
            batch.set(doc(db, 'inventoryMovements', String(movId)), {
              id: movId,
              organizationId: ORG_ID,
              productId: d.productId,
              inventoryId: inv.id,
              movementType: 'RENTAL_OUT',
              quantityDelta: -d.quantity,
              referenceCode: rentalCode,
              notes: 'Serah terima fisik langsung oleh staf.',
              performedByUid: staff.uid,
              createdAt: ts,
            });
          }
        }
      });

      await batch.commit();
      return { rental: rentalData } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'rentalTransactions');
    }
  }

  const handoverMatch = path.match(/^\/api\/admin\/rentals\/(\d+)\/handover$/);
  if (handoverMatch && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const id = Number(handoverMatch[1]);
    try {
      const rRef = doc(db, 'rentalTransactions', String(id));
      const rSnap = await getDoc(rRef);
      if (!rSnap.exists()) throw new Error('Transaksi rental tidak ditemukan.');
      const rental = normalizeDates(rSnap.data());
      if (rental.status !== 'CONFIRMED') {
        throw new Error('Hanya transaksi CONFIRMED yang dapat diserahterimakan.');
      }

      const [items, { invs }] = await Promise.all([
        listAllScoped<any>('rentalTransactionItems', 'rentalTransactionId', rental.id, 50),
        loadCatalogEntities(),
      ]);

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      items.forEach((item, idx) => {
        const inv = invs.find((iv) => iv.productId === item.productId);
        if (inv) {
          const newAvail = Math.max(0, inv.availableQuantity - item.quantity);
          const newRented = inv.rentedQuantity + item.quantity;
          batch.update(doc(db, 'inventory', String(inv.id)), {
            availableQuantity: newAvail,
            rentedQuantity: newRented,
            availabilityStatus: newAvail === 0 ? 'SEDANG_DISEWA' : 'TERSEDIA',
            updatedAt: ts,
          });
          const movId = generateId(60 + idx);
          batch.set(doc(db, 'inventoryMovements', String(movId)), {
            id: movId,
            organizationId: ORG_ID,
            productId: item.productId,
            inventoryId: inv.id,
            movementType: 'RENTAL_OUT',
            quantityDelta: -item.quantity,
            referenceCode: rental.rentalCode,
            notes: body.handoverNotes?.trim() || 'Serah terima fisik dimulai.',
            performedByUid: staff.uid,
            createdAt: ts,
          });
        }
      });

      if (rental.bookingId) {
        batch.update(doc(db, 'rentalBookings', String(rental.bookingId)), {
          status: 'CONVERTED',
          updatedAt: ts,
        });
      }

      const updates = {
        status: 'ONGOING',
        handoverDate: todayStr(),
        handoverNotes: body.handoverNotes?.trim() || rental.handoverNotes || null,
        updatedAt: ts,
      };
      batch.update(rRef, updates);
      await batch.commit();
      return { rental: { ...rental, ...updates } } as T;
    } catch (err) {
      if (
        err instanceof Error &&
        (err.message.includes('Transaksi') || err.message.includes('CONFIRMED'))
      ) {
        throw err;
      }
      handleFirestoreError(err, OperationType.UPDATE, `rentalTransactions/${id}`);
    }
  }

  const returnMatch = path.match(/^\/api\/admin\/rentals\/(\d+)\/return$/);
  if (returnMatch && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const id = Number(returnMatch[1]);
    try {
      const rRef = doc(db, 'rentalTransactions', String(id));
      const rSnap = await getDoc(rRef);
      if (!rSnap.exists()) throw new Error('Transaksi rental tidak ditemukan.');
      const rental = normalizeDates(rSnap.data());
      if (rental.status === 'COMPLETED' || rental.status === 'CANCELLED') {
        throw new Error('Transaksi ini sudah selesai atau dibatalkan.');
      }

      const [items, { invs }, locks] = await Promise.all([
        listAllScoped<any>('rentalTransactionItems', 'rentalTransactionId', rental.id, 50),
        loadCatalogEntities(),
        listOrgCollection<any>('availabilityLocks', 500),
      ]);

      const cond = body.physicalCondition || 'BAIK';
      const avail = body.availabilityStatus || 'TERSEDIA';
      const needsRepair =
        cond === 'PERLU_PERBAIKAN' ||
        avail === 'PERLU_PERAWATAN' ||
        Boolean(body.checklist?.hasDamage);

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      items.forEach((item, idx) => {
        batch.update(doc(db, 'rentalTransactionItems', String(item.id)), {
          returnedQuantity: item.quantity,
          conditionOnReturn: cond,
          updatedAt: ts,
        });

        const inv = invs.find((iv) => iv.productId === item.productId);
        if (inv) {
          const newRented = Math.max(0, inv.rentedQuantity - item.quantity);
          const newMaint = needsRepair
            ? inv.maintenanceQuantity + item.quantity
            : inv.maintenanceQuantity;
          const newAvail = needsRepair
            ? inv.availableQuantity
            : inv.availableQuantity + item.quantity;

          batch.update(doc(db, 'inventory', String(inv.id)), {
            rentedQuantity: newRented,
            availableQuantity: newAvail,
            maintenanceQuantity: newMaint,
            physicalCondition: cond,
            availabilityStatus: avail,
            lastInspectedAt: new Date().toISOString(),
            notes: body.returnNotes?.trim() || inv.notes || null,
            updatedAt: ts,
          });

          const movId = generateId(70 + idx);
          batch.set(doc(db, 'inventoryMovements', String(movId)), {
            id: movId,
            organizationId: ORG_ID,
            productId: item.productId,
            inventoryId: inv.id,
            movementType: needsRepair ? 'MAINTENANCE_OUT' : 'RETURN_IN',
            quantityDelta: needsRepair ? 0 : item.quantity,
            referenceCode: rental.rentalCode,
            notes: `Pemeriksaan pengembalian: kondisi ${cond}, status ${avail}.`,
            performedByUid: staff.uid,
            createdAt: ts,
          });

          if (needsRepair) {
            const mId = generateId(80 + idx);
            batch.set(doc(db, 'maintenanceRecords', String(mId)), {
              id: mId,
              organizationId: ORG_ID,
              maintenanceCode: makeCode('MNT'),
              productId: item.productId,
              inventoryId: inv.id,
              issueDescription:
                body.returnNotes?.trim() ||
                `Kerusakan/kebutuhan perawatan terdeteksi saat pengembalian ${rental.rentalCode}.`,
              actionTaken: null,
              cost: 0,
              status: 'SCHEDULED',
              reportedDate: body.receivedDate || todayStr(),
              completedDate: null,
              performedBy: null,
              createdAt: ts,
              updatedAt: ts,
            });
          }
        }
      });

      const rentalLocks = locks.filter(
        (lk) => lk.sourceType === 'RENTAL' && lk.sourceId === rental.id && lk.status === 'ACTIVE'
      );
      for (const lk of rentalLocks) {
        batch.update(doc(db, 'availabilityLocks', String(lk.id)), {
          status: 'RELEASED',
          updatedAt: ts,
        });
      }

      const lFee = Math.max(0, Number(body.lateFee ?? 0));
      const dFee = Math.max(0, Number(body.damageFee ?? 0));
      const addFee = Math.max(0, Number(body.additionalCharges ?? 0));
      const updatedTotal = Math.max(
        0,
        rental.subtotalAmount + lFee + dFee + addFee - (rental.discountAmount || 0)
      );
      const newPayStatus =
        rental.paidAmount >= updatedTotal && updatedTotal > 0
          ? 'PAID'
          : rental.paidAmount > 0
          ? 'PARTIAL'
          : rental.paymentStatus;

      const rentalUpdates = {
        status: 'COMPLETED',
        actualReturnDate: body.receivedDate || todayStr(),
        returnChecklist: body.checklist ?? null,
        returnNotes: body.returnNotes?.trim() || null,
        lateFee: lFee,
        damageFee: dFee,
        additionalCharges: addFee,
        totalAmount: updatedTotal,
        paymentStatus: newPayStatus,
        inspectedByUid: staff.uid,
        updatedAt: ts,
      };
      batch.update(rRef, rentalUpdates);

      await batch.commit();
      return { rental: { ...rental, ...rentalUpdates } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Transaksi')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `rentalTransactions/${id}`);
    }
  }

  // ---- ADMIN FINANCE ----
  if (path === '/api/admin/finance' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allPayments, allExpenses, allRentals, allCusts] = await Promise.all([
      listOrgCollection<any>('payments', 400),
      listOrgCollection<any>('expenses', 400),
      listOrgCollection<any>('rentalTransactions', 400),
      listOrgCollection<any>('customers', 400),
    ]);

    const custMap = Object.fromEntries(allCusts.map((c) => [c.id, c]));
    const rentalMap = Object.fromEntries(allRentals.map((r) => [r.id, r]));

    const recordedRevenue = allPayments
      .filter((p) => p.status === 'RECORDED')
      .reduce((s, p) => s + p.amount, 0);
    const pendingRevenue = allPayments
      .filter((p) => p.status === 'PENDING')
      .reduce((s, p) => s + p.amount, 0);
    const outstandingBalance = allRentals
      .filter((r) => r.status !== 'CANCELLED')
      .reduce((s, r) => s + Math.max(0, r.totalAmount - r.paidAmount), 0);
    const totalExpenses = allExpenses.reduce((s, e) => s + e.amount, 0);

    const sortDesc = (arr: any[]) =>
      [...arr].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));

    return {
      summary: {
        recordedRevenue,
        pendingRevenue,
        outstandingBalance,
        totalExpenses,
        netBalance: recordedRevenue - totalExpenses,
      },
      payments: sortDesc(allPayments).map((p) => ({
        ...p,
        customerName: custMap[p.customerId]?.fullName ?? 'Pelanggan',
        rentalCode: rentalMap[p.rentalTransactionId]?.rentalCode ?? '-',
      })),
      expenses: sortDesc(allExpenses),
      rentals: sortDesc(allRentals).map((r) => ({
        ...r,
        customerName: custMap[r.customerId]?.fullName ?? 'Pelanggan',
      })),
    } as T;
  }

  if (path === '/api/admin/payments' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const rId = Number(body.rentalTransactionId);
    try {
      const rRef = doc(db, 'rentalTransactions', String(rId));
      const rSnap = await getDoc(rRef);
      if (!rSnap.exists()) throw new Error('Transaksi rental tidak ditemukan.');
      const rental = normalizeDates(rSnap.data());

      const amt = Math.max(0, Number(body.amount ?? 0));
      if (amt <= 0) throw new Error('Nominal harus lebih dari 0.');
      const payStatus = ['PENDING', 'RECORDED'].includes(body.status) ? body.status : 'RECORDED';
      const plan = ['FULL', 'DP', 'COD'].includes(body.paymentPlan) ? body.paymentPlan : 'FULL';

      const existingPayments = await listAllScoped<any>('payments', 'rentalTransactionId', rental.id, 100);
      const payId = generateId(1);
      const created = {
        id: payId,
        organizationId: ORG_ID,
        paymentCode: makeCode('PAY'),
        rentalTransactionId: rental.id,
        customerId: rental.customerId,
        ownerUid: rental.ownerUid,
        amount: amt,
        paymentMethod: body.paymentMethod || 'TRANSFER',
        paymentPlan: plan,
        status: payStatus,
        paymentDate: body.paymentDate || todayStr(),
        referenceNote: body.referenceNote?.trim() || null,
        proofImageUrl: body.proofImageUrl ? sanitizeImageInput(body.proofImageUrl) : null,
        recordedByUid: staff.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      const simulated = [...existingPayments, created];
      const newPaid = simulated
        .filter((p) => p.status === 'RECORDED')
        .reduce((s, p) => s + p.amount, 0);
      const hasPending = simulated.some((p) => p.status === 'PENDING');
      const newPayStatus =
        newPaid >= rental.totalAmount && rental.totalAmount > 0
          ? 'PAID'
          : newPaid > 0
          ? 'PARTIAL'
          : hasPending
          ? 'PENDING'
          : 'UNRECORDED';

      const batch = writeBatch(db);
      batch.set(doc(db, 'payments', String(payId)), created);
      batch.update(rRef, {
        paidAmount: newPaid,
        paymentStatus: newPayStatus,
        updatedAt: serverTimestamp(),
      });
      await batch.commit();
      return { payment: created } as T;
    } catch (err) {
      if (err instanceof Error && (err.message.includes('Transaksi') || err.message.includes('Nominal'))) {
        throw err;
      }
      handleFirestoreError(err, OperationType.WRITE, 'payments');
    }
  }

  const paymentPatchMatch = path.match(/^\/api\/admin\/payments\/(\d+)$/);
  if (paymentPatchMatch && method === 'PATCH') {
    await requireAdmin();
    const id = Number(paymentPatchMatch[1]);
    if (!['RECORDED', 'VOIDED', 'PENDING'].includes(body.status)) {
      throw new Error('Status pembayaran tidak valid.');
    }
    try {
      const pRef = doc(db, 'payments', String(id));
      const pSnap = await getDoc(pRef);
      if (!pSnap.exists()) throw new Error('Pembayaran tidak ditemukan.');
      const existing = normalizeDates(pSnap.data());

      const rRef = doc(db, 'rentalTransactions', String(existing.rentalTransactionId));
      const rSnap = await getDoc(rRef);

      const batch = writeBatch(db);
      const ts = serverTimestamp();
      batch.update(pRef, { status: body.status, updatedAt: ts });

      if (rSnap.exists()) {
        const rental = normalizeDates(rSnap.data());
        const txPayments = await listAllScoped<any>('payments', 'rentalTransactionId', rental.id, 100);
        const simulated = txPayments.map((p) => (p.id === id ? { ...p, status: body.status } : p));
        const newPaid = simulated
          .filter((p) => p.status === 'RECORDED')
          .reduce((s, p) => s + p.amount, 0);
        const hasPending = simulated.some((p) => p.status === 'PENDING');
        const newPayStatus =
          newPaid >= rental.totalAmount && rental.totalAmount > 0
            ? 'PAID'
            : newPaid > 0
            ? 'PARTIAL'
            : hasPending
            ? 'PENDING'
            : 'UNRECORDED';
        batch.update(rRef, {
          paidAmount: newPaid,
          paymentStatus: newPayStatus,
          updatedAt: ts,
        });
      }

      await batch.commit();
      return { payment: { ...existing, status: body.status } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Pembayaran')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `payments/${id}`);
    }
  }

  if (path === '/api/admin/expenses' && method === 'POST') {
    const admin = await requireAdmin();
    if (!body.title?.trim() || Number(body.amount) <= 0) {
      throw new Error('Judul pengeluaran dan nominal wajib diisi.');
    }
    const expId = generateId(1);
    const created = {
      id: expId,
      organizationId: ORG_ID,
      expenseCode: makeCode('EXP'),
      category: body.category || 'OPERATIONAL',
      title: body.title.trim(),
      description: body.description?.trim() || null,
      amount: Math.max(0, Number(body.amount)),
      expenseDate: body.expenseDate || todayStr(),
      referenceCode: body.referenceCode?.trim() || null,
      recordedByUid: admin.uid,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'expenses', String(expId)), created);
      return { expense: created } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `expenses/${expId}`);
    }
  }

  const expensePatchMatch = path.match(/^\/api\/admin\/expenses\/(\d+)$/);
  if (expensePatchMatch && method === 'PATCH') {
    await requireAdmin();
    const id = Number(expensePatchMatch[1]);
    if (!body.title?.trim() || Number(body.amount) <= 0) {
      throw new Error('Judul pengeluaran dan nominal lebih dari 0 wajib diisi.');
    }
    try {
      const ref = doc(db, 'expenses', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catatan pengeluaran tidak ditemukan.');
      const existing = normalizeDates(snap.data());
      const updates = {
        category: body.category || existing.category,
        title: body.title.trim(),
        description:
          body.description !== undefined
            ? body.description?.trim() || null
            : existing.description ?? null,
        amount: Math.max(0, Number(body.amount)),
        expenseDate: body.expenseDate || existing.expenseDate,
        referenceCode:
          body.referenceCode !== undefined
            ? body.referenceCode?.trim() || null
            : existing.referenceCode ?? null,
      };
      await updateDoc(ref, updates);
      return { expense: { ...existing, ...updates } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('pengeluaran')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `expenses/${id}`);
    }
  }

  if (expensePatchMatch && method === 'DELETE') {
    await requireAdmin();
    const id = Number(expensePatchMatch[1]);
    try {
      const ref = doc(db, 'expenses', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('Catatan pengeluaran tidak ditemukan.');
      await deleteDoc(ref);
      return { deleted: true } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('pengeluaran')) throw err;
      handleFirestoreError(err, OperationType.DELETE, `expenses/${id}`);
    }
  }

  // ---- ADMIN SCM ----
  if (path === '/api/admin/suppliers' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allSup, allPOs] = await Promise.all([
      listOrgCollection<any>('suppliers', 200),
      listOrgCollection<any>('purchaseOrders', 300),
    ]);
    return {
      suppliers: [...allSup]
        .sort((a, b) => a.name.localeCompare(b.name))
        .map((s) => {
          const orders = allPOs.filter((po) => po.supplierId === s.id);
          return {
            ...s,
            orderCount: orders.length,
            totalSpend: orders
              .filter((o) => o.status === 'RECEIVED')
              .reduce((sum, o) => sum + o.totalCost, 0),
          };
        }),
    } as T;
  }

  if (path === '/api/admin/suppliers' && method === 'POST') {
    await requireAdmin();
    if (!body.name?.trim() || !body.phone?.trim()) {
      throw new Error('Nama pemasok dan nomor telepon wajib diisi.');
    }
    const newId = generateId(1);
    const created = {
      id: newId,
      organizationId: ORG_ID,
      name: body.name.trim(),
      contactPerson: body.contactPerson?.trim() || null,
      phone: body.phone.trim(),
      email: body.email?.trim() || null,
      address: body.address?.trim() || null,
      suppliedCategories: body.suppliedCategories?.trim() || null,
      notes: body.notes?.trim() || null,
      createdAt: serverTimestamp(),
    };
    try {
      await setDoc(doc(db, 'suppliers', String(newId)), created);
      return { supplier: created } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `suppliers/${newId}`);
    }
  }

  if (path === '/api/admin/procurement' && method === 'GET') {
    await requireStaffOrAdmin();
    const [allPOs, allItemsSnap, allSup, allReceipts, { prods, invs }] = await Promise.all([
      listOrgCollection<any>('purchaseOrders', 300),
      getDocs(query(collection(db, 'purchaseOrderItems'), limit(500))),
      listOrgCollection<any>('suppliers', 200),
      listOrgCollection<any>('goodsReceipts', 300),
      loadCatalogEntities(),
    ]);

    const allItems = allItemsSnap.docs.map((d) => normalizeDates(d.data()));
    const supMap = Object.fromEntries(allSup.map((s) => [s.id, s]));
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));

    const lowStockProducts = invs
      .filter((iv) => iv.availableQuantity <= iv.lowStockThreshold)
      .map((iv) => ({
        productId: iv.productId,
        assetCode: iv.assetCode,
        productName: prodMap[iv.productId]?.name ?? 'Produk',
        availableQuantity: iv.availableQuantity,
        lowStockThreshold: iv.lowStockThreshold,
      }));

    return {
      orders: [...allPOs]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((po) => ({
          ...po,
          supplierName: po.supplierId ? supMap[po.supplierId]?.name ?? '-' : 'Hibah / Internal',
          items: allItems.filter((i) => i.purchaseOrderId === po.id),
          receipts: allReceipts.filter((r) => r.purchaseOrderId === po.id),
        })),
      lowStockProducts,
    } as T;
  }

  if (path === '/api/admin/procurement' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    if (!body.title?.trim() || !Array.isArray(body.items) || body.items.length === 0) {
      throw new Error('Judul pengadaan dan minimal 1 item wajib diisi.');
    }

    let totalCost = 0;
    const lineItems = body.items.map((i: any) => {
      const qty = Math.max(1, Number(i.quantity));
      const cost = body.requestType === 'DONATION' ? 0 : Math.max(0, Number(i.unitCost || 0));
      const sub = qty * cost;
      totalCost += sub;
      return {
        productId: i.productId ? Number(i.productId) : null,
        itemName: String(i.itemName || body.title).trim(),
        quantity: qty,
        unitCost: cost,
        subtotal: sub,
      };
    });

    const poId = generateId(1);

    try {
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      const poData = {
        id: poId,
        organizationId: ORG_ID,
        poCode: makeCode('PO'),
        supplierId: body.supplierId ? Number(body.supplierId) : null,
        requestType: body.requestType === 'DONATION' ? 'DONATION' : 'PURCHASE',
        title: body.title.trim(),
        reason: body.reason?.trim() || null,
        status: 'REQUESTED',
        totalCost,
        requestedByUid: staff.uid,
        approvedByUid: null,
        expectedDate: body.expectedDate || null,
        notes: body.notes?.trim() || null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'purchaseOrders', String(poId)), poData);

      lineItems.forEach((li: any, idx: number) => {
        const poiId = generateId(10 + idx);
        batch.set(doc(db, 'purchaseOrderItems', String(poiId)), {
          id: poiId,
          purchaseOrderId: poId,
          ...li,
          receivedQuantity: 0,
          createdAt: ts,
          updatedAt: ts,
        });
      });

      await batch.commit();
      return { order: poData } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'purchaseOrders');
    }
  }

  const poStatusMatch = path.match(/^\/api\/admin\/procurement\/(\d+)\/status$/);
  if (poStatusMatch && method === 'PATCH') {
    const admin = await requireAdmin();
    const id = Number(poStatusMatch[1]);
    if (!['APPROVED', 'ORDERED', 'CANCELLED'].includes(body.status)) {
      throw new Error('Status pengadaan tidak valid.');
    }
    try {
      const ref = doc(db, 'purchaseOrders', String(id));
      const snap = await getDoc(ref);
      if (!snap.exists()) throw new Error('PO tidak ditemukan.');
      const updates: Record<string, any> = {
        status: body.status,
        updatedAt: serverTimestamp(),
      };
      if (body.status === 'APPROVED') updates.approvedByUid = admin.uid;
      await updateDoc(ref, updates);
      return { order: { ...snap.data(), ...updates } } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `purchaseOrders/${id}`);
    }
  }

  const poReceiveMatch = path.match(/^\/api\/admin\/procurement\/(\d+)\/receive$/);
  if (poReceiveMatch && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    const id = Number(poReceiveMatch[1]);
    try {
      const poRef = doc(db, 'purchaseOrders', String(id));
      const poSnap = await getDoc(poRef);
      if (!poSnap.exists()) throw new Error('Pesanan pengadaan tidak ditemukan.');
      const po = normalizeDates(poSnap.data());
      if (po.status === 'RECEIVED' || po.status === 'CANCELLED') {
        throw new Error('Pesanan pengadaan ini sudah diterima atau dibatalkan.');
      }

      const [poItems, { invs }] = await Promise.all([
        listAllScoped<any>('purchaseOrderItems', 'purchaseOrderId', po.id, 50),
        loadCatalogEntities(),
      ]);

      const batch = writeBatch(db);
      const ts = serverTimestamp();

      poItems.forEach((item, idx) => {
        batch.update(doc(db, 'purchaseOrderItems', String(item.id)), {
          receivedQuantity: item.quantity,
          updatedAt: ts,
        });

        if (item.productId) {
          const inv = invs.find((iv) => iv.productId === item.productId);
          if (inv) {
            batch.update(doc(db, 'inventory', String(inv.id)), {
              totalQuantity: inv.totalQuantity + item.quantity,
              availableQuantity: inv.availableQuantity + item.quantity,
              availabilityStatus: 'TERSEDIA',
              updatedAt: ts,
            });
            const movId = generateId(20 + idx);
            batch.set(doc(db, 'inventoryMovements', String(movId)), {
              id: movId,
              organizationId: ORG_ID,
              productId: item.productId,
              inventoryId: inv.id,
              movementType: 'PROCUREMENT_IN',
              quantityDelta: item.quantity,
              referenceCode: po.poCode,
              notes: `Penerimaan barang dari ${po.poCode} (${body.conditionSummary || 'BAIK'}).`,
              performedByUid: staff.uid,
              createdAt: ts,
            });
          }
        }
      });

      const receiptId = generateId(1);
      const receipt = {
        id: receiptId,
        organizationId: ORG_ID,
        receiptCode: makeCode('GR'),
        purchaseOrderId: po.id,
        receivedByUid: staff.uid,
        receivedDate: body.receivedDate || todayStr(),
        conditionSummary: body.conditionSummary || 'BAIK',
        notes: body.notes?.trim() || null,
        createdAt: ts,
      };
      batch.set(doc(db, 'goodsReceipts', String(receiptId)), receipt);
      batch.update(poRef, { status: 'RECEIVED', updatedAt: ts });

      if (po.requestType === 'PURCHASE' && po.totalCost > 0) {
        const expId = generateId(2);
        batch.set(doc(db, 'expenses', String(expId)), {
          id: expId,
          organizationId: ORG_ID,
          expenseCode: makeCode('EXP'),
          category: 'PROCUREMENT',
          title: `Pembayaran Pengadaan ${po.poCode}: ${po.title}`,
          description: null,
          amount: po.totalCost,
          expenseDate: body.receivedDate || todayStr(),
          referenceCode: po.poCode,
          recordedByUid: staff.uid,
          createdAt: ts,
        });
      }

      await batch.commit();
      return { receipt } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Pesanan')) throw err;
      handleFirestoreError(err, OperationType.WRITE, `purchaseOrders/${id}`);
    }
  }

  if (path === '/api/admin/maintenance' && method === 'GET') {
    await requireStaffOrAdmin();
    const [records, { prods, invs }] = await Promise.all([
      listOrgCollection<any>('maintenanceRecords', 300),
      loadCatalogEntities(),
    ]);
    const prodMap = Object.fromEntries(prods.map((p) => [p.id, p]));
    const invMap = Object.fromEntries(invs.map((i) => [i.id, i]));
    return {
      records: [...records]
        .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)))
        .map((r) => ({
          ...r,
          productName: prodMap[r.productId]?.name ?? 'Produk',
          sku: prodMap[r.productId]?.sku ?? '-',
          assetCode: r.inventoryId ? invMap[r.inventoryId]?.assetCode ?? '-' : '-',
        })),
    } as T;
  }

  if (path === '/api/admin/maintenance' && method === 'POST') {
    const staff = await requireStaffOrAdmin();
    if (!body.productId || !body.issueDescription?.trim()) {
      throw new Error('Aset dan deskripsi kendala wajib diisi.');
    }
    const { invs } = await loadCatalogEntities();
    const inv = invs.find((i) => i.productId === Number(body.productId));
    const mId = generateId(1);

    try {
      const batch = writeBatch(db);
      const ts = serverTimestamp();
      if (inv && inv.availableQuantity > 0) {
        batch.update(doc(db, 'inventory', String(inv.id)), {
          availableQuantity: inv.availableQuantity - 1,
          maintenanceQuantity: inv.maintenanceQuantity + 1,
          physicalCondition: 'PERLU_PERBAIKAN',
          availabilityStatus:
            inv.availableQuantity - 1 === 0 ? 'PERLU_PERAWATAN' : inv.availabilityStatus,
          updatedAt: ts,
        });
        const movId = generateId(2);
        batch.set(doc(db, 'inventoryMovements', String(movId)), {
          id: movId,
          organizationId: ORG_ID,
          productId: Number(body.productId),
          inventoryId: inv.id,
          movementType: 'MAINTENANCE_OUT',
          quantityDelta: -1,
          referenceCode: inv.assetCode,
          notes: body.issueDescription.trim(),
          performedByUid: staff.uid,
          createdAt: ts,
        });
      }

      const record = {
        id: mId,
        organizationId: ORG_ID,
        maintenanceCode: makeCode('MNT'),
        productId: Number(body.productId),
        inventoryId: inv?.id ?? null,
        issueDescription: body.issueDescription.trim(),
        actionTaken: body.actionTaken?.trim() || null,
        cost: Math.max(0, Number(body.cost ?? 0)),
        status: 'IN_PROGRESS',
        reportedDate: todayStr(),
        completedDate: null,
        performedBy: body.performedBy?.trim() || null,
        createdAt: ts,
        updatedAt: ts,
      };
      batch.set(doc(db, 'maintenanceRecords', String(mId)), record);
      await batch.commit();
      return { record } as T;
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'maintenanceRecords');
    }
  }

  const maintPatchMatch = path.match(/^\/api\/admin\/maintenance\/(\d+)$/);
  if (maintPatchMatch && method === 'PATCH') {
    const staff = await requireStaffOrAdmin();
    const id = Number(maintPatchMatch[1]);
    try {
      const mRef = doc(db, 'maintenanceRecords', String(id));
      const mSnap = await getDoc(mRef);
      if (!mSnap.exists()) throw new Error('Catatan perawatan tidak ditemukan.');
      const existing = normalizeDates(mSnap.data());
      const newCost = body.cost !== undefined ? Math.max(0, Number(body.cost)) : existing.cost;

      const batch = writeBatch(db);
      const ts = serverTimestamp();
      const updates = {
        status: body.status || existing.status,
        actionTaken: body.actionTaken?.trim() || existing.actionTaken || null,
        cost: newCost,
        completedDate:
          body.status === 'COMPLETED' ? todayStr() : existing.completedDate ?? null,
        updatedAt: ts,
      };
      batch.update(mRef, updates);

      if (
        body.status === 'COMPLETED' &&
        existing.status !== 'COMPLETED' &&
        existing.inventoryId
      ) {
        const invSnap = await getDoc(doc(db, 'inventory', String(existing.inventoryId)));
        if (invSnap.exists()) {
          const inv = invSnap.data();
          if (inv.maintenanceQuantity > 0) {
            batch.update(doc(db, 'inventory', String(inv.id)), {
              availableQuantity: inv.availableQuantity + 1,
              maintenanceQuantity: inv.maintenanceQuantity - 1,
              physicalCondition: 'BAIK',
              availabilityStatus: 'TERSEDIA',
              lastInspectedAt: new Date().toISOString(),
              updatedAt: ts,
            });
            const movId = generateId(2);
            batch.set(doc(db, 'inventoryMovements', String(movId)), {
              id: movId,
              organizationId: ORG_ID,
              productId: existing.productId,
              inventoryId: inv.id,
              movementType: 'MAINTENANCE_DONE',
              quantityDelta: 1,
              referenceCode: existing.maintenanceCode,
              notes: body.actionTaken?.trim() || 'Perawatan selesai, aset kembali tersedia.',
              performedByUid: staff.uid,
              createdAt: ts,
            });
          }
        }

        if (newCost > 0) {
          const expId = generateId(3);
          batch.set(doc(db, 'expenses', String(expId)), {
            id: expId,
            organizationId: ORG_ID,
            expenseCode: makeCode('EXP'),
            category: 'MAINTENANCE',
            title: `Biaya Perawatan ${existing.maintenanceCode}`,
            description: null,
            amount: newCost,
            expenseDate: todayStr(),
            referenceCode: existing.maintenanceCode,
            recordedByUid: staff.uid,
            createdAt: ts,
          });
        }
      }

      await batch.commit();
      return { record: { ...existing, ...updates } } as T;
    } catch (err) {
      if (err instanceof Error && err.message.includes('Catatan')) throw err;
      handleFirestoreError(err, OperationType.UPDATE, `maintenanceRecords/${id}`);
    }
  }

  throw new Error(`Endpoint tidak didukung: ${method} ${path}`);
}
