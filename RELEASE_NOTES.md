# Release Notes — BUMB RENTAL

**Release Version: `v1.0.0`**

---

## 1. Project Overview

**BUMB RENTAL** (*Integrated Rental Management System*) adalah platform penyewaan berbasis web untuk unit usaha Badan Usaha Milik BUIH (**Teater BUIH FEB Universitas Diponegoro**), melayani kebutuhan penyewaan **kostum, busana formal & kasual, geber/backdrop, lighting, dan properti pementasan** bagi mahasiswa UNDIP, komunitas teater, organisasi kampus, serta masyarakat umum (Semarang & sekitarnya).

Aplikasi ini menggabungkan **Portal Pelanggan** yang responsif dengan **Workspace Admin** terintegrasi yang mencakup modul operasional internal (**ERP**), rantai pasok & perawatan aset (**SCM**), serta hubungan pelanggan & pemasaran (**CRM**), menggunakan React, Vite, Express, Firebase Authentication, dan Cloud Firestore.

---

## 2. Project Objectives

Berdasarkan dokumentasi profil bisnis (`docs/business-profile.md`) dan arsitektur sistem (`docs/system-architecture.md`), tujuan pengembangan BUMB RENTAL adalah:

- Menyediakan katalog barang yang terstruktur dan mudah dijelajahi oleh calon penyewa.
- Menampilkan informasi ketersediaan barang berdasarkan jadwal dan stok aktual untuk mencegah bentrok pesanan.
- Mencatat pengajuan booking secara terpusat menggantikan alur pencatatan manual.
- Membantu pengurus mengelola inventaris, kondisi fisik, perawatan, dan pengadaan barang.
- Mendokumentasikan transaksi penyewaan, pembayaran, pengeluaran, serta arus kas secara terukur.
- Menyimpan data pelanggan, riwayat penyewaan, dan catatan layanan pelanggan secara terpadu.
- Menyediakan informasi operasional dan visualisasi keuangan melalui dashboard admin.

---

## 3. Main Features

### Portal Pelanggan (`CustomerPortal`)
- **Katalog Responsif & Filter Cepat**: Tata letak *full-width* dengan filter kategori, filter ketersediaan (*Hanya Tersedia*), filter **Favorit** (disimpan di `localStorage`), pengurutan produk, dan pencarian nama/SKU.
- **Keranjang Sewa & Paket Acara Cepat**: Penambahan item tunggal maupun paket acara (*bundle*: Paket Pementasan, Paket Wisuda & Foto, Paket Tata Panggung) ke Keranjang Sewa dengan penyesuaian jumlah dan tanggal.
- **Form Pemesanan Terkendali**:
  - Pilihan inventaris dengan pencegahan item tidak aktif, habis stok, atau dalam perawatan.
  - Validasi ketersediaan stok per tanggal sewa serta dukungan penerapan **kode kupon diskon**.
  - Kolom **Nomor HP / WhatsApp wajib isi** dengan validasi dan normalisasi otomatis format Indonesia.
- **Riwayat Sewa & Lacak Status Pesanan**:
  - Pencarian kode pesanan/penyewaan (`/lacak/:code`) dan halaman riwayat (`/riwayat`).
  - Tab filter status pesanan termasuk **Lewat Masa Sewa** (`OVERDUE`) dengan perhitungan estimasi denda keterlambatan harian (`Rp 25.000/hari` bawaan, dapat disesuaikan melalui SOP).
  - Modal tanda terima / nota penyewaan (`RentalReceiptModal`).
- **Pembayaran Fleksibel**: Mendukung rencana pembayaran **DP** (`minDpPercent` bawaan 50%), **Lunas** (`FULL`), dan **COD**, melalui **Transfer Bank**, **QRIS Studio**, atau tunai dengan unggah bukti pembayaran untuk non-COD.
- **Panduan, SOP & Kenyamanan Tampilan**: Halaman cara sewa, ketentuan SOP, FAQ (`/sop`), tautan kontak resmi WhatsApp (`+62 858-4845-4265`), serta dukungan **mode gelap/terang**.

### Workspace Admin (`AdminWorkspace`)
- **Autentikasi & Hak Akses (RBAC)**: Gerbang akses khusus menggunakan Firebase Authentication (Google Sign-In dan Email/Password terverifikasi) yang dibatasi pada akun admin resmi: `atikasarisitinur@gmail.com`, `teaterbuih19802@gmail.com`, dan `aksespaknana@gmail.com`.
- **Dashboard & Pencarian Global**: Ikhtisar KPI operasional, *badge* jumlah antrean pada sidebar (pengajuan menunggu, jadwal pengembalian, keterlambatan, dan keluhan terbuka), serta pencarian cepat berbasis kode (`BR-`, `RN-`, `PAY-`, `EXP-`, nomor HP/email, atau nama barang).
- **Visualisasi Keuangan & Diagram Sankey (`AdminAnalyticsView`)**:
  - **Diagram Sankey SVG interaktif** yang memetakan arus pemasukan (`Transfer Bank`, `QRIS`, `Tunai`) -> `Total Pemasukan` -> alokasi pengeluaran (`Perawatan`, `Pengadaan`, `Operasional`, `Lainnya`) & `Laba/Rugi Bersih`.
  - Tren arus kas, rincian rencana pembayaran (`DP`, `FULL`, `COD`), utilitas aset fisik, peringkat pendapatan per kategori, serta fitur **Ekspor CSV**.
- **Pengelolaan Operasional, Keuangan, Kupon, SCM & CRM**: Rincian pembagian per modul terdapat pada bagian **System Modules** di bawah.

---

## 4. System Modules (ERP, SCM, CRM)

BUMB RENTAL mengintegrasikan tiga modul sistem informasi bisnis dalam satu aplikasi:

### A. ERP — Enterprise Resource Planning
Mengelola operasional harian, transaksi, aset, keuangan, dan regulasi internal:
- **Pengajuan Sewa (`AdminBookingsView`, `/admin/bookings`)**: Review, persetujuan, penolakan, dan konversi booking menjadi transaksi sewa aktif.
- **Rental Aktif & Pengembalian (`AdminRentalsView`, `/admin/rentals`, `/admin/returns`)**: Pemantauan serah terima, masa sewa aktif, status keterlambatan, serta inspeksi & checklist pengembalian barang.
- **Inventaris & Produk (`AdminInventoryProductsView`, `/admin/inventory`)**: CRUD katalog produk, kategori, lokasi penyimpanan, stok (tersedia, disewa, perawatan, rusak, tidak tersedia), kondisi fisik, dan riwayat pergerakan stok (`inventoryMovements`).
- **Keuangan & Kas (`AdminFinanceView`, `/admin/finance`)**: Pencatatan & verifikasi pembayaran (`TRANSFER`, `QRIS`, `CASH`), pencatatan pengeluaran (`OPERATIONAL`, `MAINTENANCE`, `PROCUREMENT`, `OTHER`), dan **Ekspor CSV** (pembayaran, tagihan, pengeluaran).
- **Kupon & Diskon (`AdminCouponsView`, `/admin/coupons`)**: Pengelolaan kode kupon potongan persen/nominal tetap, batas penggunaan, minimum subtotal, dan masa berlaku.
- **Analitik Keuangan (`AdminAnalyticsView`, `/admin/analytics`)**: Dashboard metrik operasional, grafik tren, **Diagram Sankey**, dan ekspor laporan keuangan CSV.
- **SOP & Regulasi (`AdminSopView`, `/admin/sop`)**: Pengaturan kebijakan sewa (batas pengambilan/pengembalian, persentase DP minimum, tarif denda keterlambatan, instruksi pembayaran, info rekening, QRIS, COD, dan daftar aturan SOP).

### B. SCM — Supply Chain Management
Mengelola sumber daya, vendor, pengadaan, dan perawatan aset (`AdminScmView`):
- **Pengadaan (`procurement`, `/admin/procurement`)**: Pencatatan pesanan pengadaan (`PURCHASE`) maupun donasi internal (`DONATION`), item pesanan (`purchaseOrderItems`), serta penerimaan barang gudang (`goodsReceipts`).
- **Pemasok (`suppliers`, `/admin/suppliers`)**: Direktori data vendor/mitra pengadaan barang dan kategori yang dipasok.
- **Perawatan (`maintenance`, `/admin/maintenance`)**: Tiket jadwal dan riwayat perbaikan/laundry aset (`maintenanceRecords`), status pengerjaan, dan biaya perawatan.

### C. CRM — Customer Relationship Management
Mengelola layanan, profil, dan riwayat interaksi pelanggan:
- **Portal Layanan Mandiri (`CustomerPortal`)**: Katalog sewa, keranjang, favorit, pemesanan mandiri, pelacakan status, riwayat sewa, dan informasi kontak.
- **Data Pelanggan & Tiket Keluhan (`AdminCrmView`, `/admin/customers`)**: Manajemen profil pelanggan, riwayat penyewaan, tiket keluhan (`complaints`) dengan prioritas dan status penyelesaian, serta tautan cepat **WhatsApp** (`wa.me`).

---

## 5. Technology Stack

Teknologi yang benar-benar digunakan dalam kode aplikasi:

- **Frontend**:
  - React `19.0.1`
  - TypeScript `7.0.2`
  - Vite `8.3.0` (`@vitejs/plugin-react`, `@tailwindcss/vite`)
  - React Router DOM `7.18.7`
  - Tailwind CSS `4.3.3`
  - Radix UI Primitives (`@radix-ui/react-dialog`, `@radix-ui/react-select`, `@radix-ui/react-tabs`, `@radix-ui/react-checkbox`, `@radix-ui/react-label`, `@radix-ui/react-slot`)
  - Lucide React `0.546.0`
  - `clsx`, `tailwind-merge`, `class-variance-authority`
- **Server / Runtime**:
  - Node.js + Express `4.21.2` (`server.ts`, dijalankan melalui `tsx`)
  - `dotenv` untuk variabel lingkungan
- **Database, Autentikasi & Keamanan**:
  - Firebase JS SDK `13.4.0` (Firebase Authentication & Cloud Firestore)
  - `firebase-applet-config.json` (konfigurasi klien Firebase & `firestoreDatabaseId`)
  - `firestore.rules` (validasi skema & kontrol akses berbasis email terverifikasi dan role)
  - `@firebase/eslint-plugin-security-rules` & ESLint `10.16.0` untuk pemeriksaan aturan keamanan

> **Catatan Arsitektur Data**: Seluruh pemanggilan API internal `/api/*` (selain endpoint kesehatan server `GET /api/health` pada `server.ts`) diarahkan melalui `src/lib/api.ts` ke fungsi operasi Firestore pada `src/lib/firestoreStore.ts`.

---

## 6. Project Structure

Struktur direktori aktual repository BUMB RENTAL:

```text
.
├── .env.example                     # Template variabel lingkungan
├── .github/
│   └── workflows/                   # Direktori workflow GitHub
├── .gitignore
├── README.md                        # Dokumentasi utama proyek
├── RELEASE_NOTES.md                 # Catatan rilis v1.0.0
├── eslint.config.js                 # Konfigurasi ESLint
├── firebase-applet-config.json      # Konfigurasi klien Firebase & Firestore DB
├── firebase-blueprint.json          # Skema blueprint koleksi Firestore
├── firestore.rules                  # Aturan keamanan Cloud Firestore
├── firestore.rules.test.ts          # Pengujian aturan keamanan Firestore
├── index.html                       # Entry HTML aplikasi
├── metadata.json                    # Metadata aplikasi
├── package.json                     # Dependensi & skrip npm
├── security_spec.md                 # Spesifikasi keamanan sistem
├── server.ts                        # Server Express + integrasi Vite middleware
├── tsconfig.json                    # Konfigurasi TypeScript
├── vite.config.ts                   # Konfigurasi build & dev server Vite
├── docs/                            # Dokumentasi bisnis, sistem & operasional
│   ├── AKUN_PAK_NANA.md
│   ├── EVALUASI_WEBSITE.md
│   ├── README.md
│   ├── SELF_REVIEW_BUMB_RENTAL.md
│   ├── business-process-as-is.md
│   ├── business-process-to-be
│   ├── business-profile.md
│   ├── problem-analysis-md
│   ├── rental-sop-draft.md
│   ├── system-architecture.md
│   ├── system-requirements.md
│   └── testing.md
├── public/
│   ├── favicon.ico
│   └── assets/                      # Aset statis publik
└── src/
    ├── App.tsx                      # Konfigurasi routing utama aplikasi
    ├── main.tsx                     # Entry point React
    ├── index.css                    # Stylesheet global Tailwind CSS v4
    ├── assets/
    │   └── images/                  # Aset gambar studio & produk
    ├── context/
    │   └── AuthContext.tsx          # State autentikasi Firebase & tema gelap/terang
    ├── lib/
    │   ├── api.ts                   # Dispatcher /api/* & fetch wrapper
    │   ├── firebase.ts              # Inisialisasi Firebase Auth & Firestore
    │   ├── firestoreStore.ts        # Logika CRUD, query & bisnis Firestore
    │   ├── imageUpload.ts           # Utilitas pengolahan/unggah gambar
    │   └── utils.ts                 # Formatter IDR/tanggal, denda, WA, CSV, label status
    ├── types/
    │   └── bumb.ts                  # Definisi tipe data & helper hak akses admin
    └── components/
        ├── admin/
        │   ├── AdminAnalyticsView.tsx
        │   ├── AdminBookingsView.tsx
        │   ├── AdminCouponsView.tsx
        │   ├── AdminCrmView.tsx
        │   ├── AdminDashboardView.tsx
        │   ├── AdminFinanceView.tsx
        │   ├── AdminInventoryProductsView.tsx
        │   ├── AdminRentalsView.tsx
        │   ├── AdminScmView.tsx
        │   ├── AdminSopView.tsx
        │   └── AdminWorkspace.tsx
        ├── auth/
        │   └── AuthPanel.tsx
        ├── common/
        │   ├── ArchiveImage.tsx
        │   ├── ErrorBoundary.tsx
        │   └── RentalReceiptModal.tsx
        ├── customer/
        │   └── CustomerPortal.tsx
        └── ui/
            ├── button.tsx
            ├── dialog.tsx
            ├── feedback-modal.tsx
            └── input.tsx
```

---

## 7. Installation & Setup Instructions

### Prasyarat
- **Node.js** dan **npm** terpasang di komputer lokal.
- Koneksi internet untuk mengakses **Firebase Authentication** dan **Cloud Firestore** sesuai konfigurasi pada `firebase-applet-config.json`.

### Langkah Instalasi & Konfigurasi
1. **Clone repository** (jika mengambil dari GitHub):
   ```bash
   git clone <URL_REPOSITORY_GITHUB>
   cd <NAMA_FOLDER_REPOSITORY>
   ```
2. **Instal seluruh dependensi**:
   ```bash
   npm install
   ```
3. **Salin template variabel lingkungan**:
   ```bash
   cp .env.example .env
   ```
   Variabel yang tersedia pada `.env.example`:
   - `PORT=3000`
   - `FIREBASE_API_KEY=`
   - `ADMIN_PASSCODE=`
   - `SESSION_SECRET=`
4. **Pastikan konfigurasi Firebase valid**:
   - File `firebase-applet-config.json` memuat konfigurasi proyek Firebase klien (`projectId`, `authDomain`, `firestoreDatabaseId`, dan lainnya).
   - Pastikan domain tempat aplikasi dijalankan telah terdaftar pada **Authorized Domains** di Firebase Authentication agar login Google berjalan normal.

---

## 8. How to Run the Application

1. **Menjalankan server pengembangan** (Express + Vite pada `http://localhost:3000`):
   ```bash
   npm run dev
   ```
2. **Memeriksa tipe TypeScript**:
   ```bash
   npm run lint
   ```
3. **Membangun bundel produksi**:
   ```bash
   npm run build
   ```
4. **Menjalankan server dari skrip `start`**:
   ```bash
   npm start
   ```
5. **Memeriksa aturan keamanan Firestore** (opsional dengan ESLint):
   ```bash
   npx eslint firestore.rules
   ```

> Endpoint pemeriksaan kesehatan server tersedia di `GET /api/health`.

---

## 9. Project Team & Individual Contributions

**PROJECT TEAM — BUMB RENTAL**

### 1. Dela Yemima Marpaung
- **NIM**: 120225130040
- **Peran**: Technical Development & Deployment
- **Tanggung jawab**:
  - Source Code Management.
  - Project File Organization.
  - System Implementation.
  - Technical Integration.
  - Website Deployment.

### 2. Siti Nur Atikasari
- **NIM**: 12010225130035
- **Peran**: Product Planning, UI/UX & System Development
- **Tanggung jawab**:
  - Website Concept & Feature Planning.
  - User Research.
  - Requirements Analysis.
  - UI/UX Design.
  - Prototyping.
  - System Development.
  - System Integration.
  - Interface Evaluation.
  - Testing.
  - Quality Control.

---

## 10. Release Version

- **Versi**: `v1.0.0`
- **Status**: Siap dirilis (*Documentation Finalized for GitHub Release*)
- **Catatan Persiapan**: Pastikan seluruh perubahan terbaru sudah di-commit & push ke branch utama GitHub, lalu buat annotated tag `v1.0.0` tanpa menimpa commit atau tag yang sudah ada.
