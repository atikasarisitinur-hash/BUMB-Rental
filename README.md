# BUMB RENTAL — Integrated Rental Management System

Platform penyewaan **kostum, busana formal & kasual, properti acara, lighting, dan geber** untuk masyarakat umum (Semarang & sekitarnya). Aplikasi ini menggabungkan portal pemesanan pelanggan berbasis web responsif dengan workspace operasional admin, kontrol inventaris, CRM, pengadaan (SCM), serta analitik keuangan interaktif (termasuk **Diagram Sankey**).

---

## Fitur Utama

### Portal Pelanggan (`CustomerPortal`)
- **Katalog Responsif Penuh**: Tata letak *full-width* (`max-w-[1600px]`), filter kategori cepat, pencarian kata kunci, dan grid produk adaptif (hingga 5 kolom di desktop) lengkap dengan indikator stok tersedia / `Habis`.
- **Form Pemesanan Terkendali**:
  - Dropdown inventaris berfitur pencarian yang otomatis menonaktifkan item tidak aktif, habis stok, atau dalam perawatan.
  - Kolom **Nomor HP wajib isi** dengan validasi format Indonesia dan normalisasi otomatis ke profil pelanggan serta data pesanan.
- **Lacak Status Pesanan & Pembayaran**: Pencarian kode penyewaan/pesanan untuk memantau status persetujuan, serah terima, rincian tagihan, serta konfirmasi pembayaran melalui **Transfer Bank**, **QRIS Studio**, atau **COD**.
- **Tutorial Sewa, SOP, & FAQ**: Panduan langkah sewa, ketentuan jaminan identitas, DP/pelunasan, dan kontak resmi WhatsApp (`+62 858-4845-4265`).

### Workspace Admin (`AdminWorkspace`)
- **Dashboard Ringkas**: Ikhtisar KPI operasional harian dan akses cepat ke pengajuan masuk.
- **Visualisasi Keuangan (`AdminAnalyticsView`)**:
  - **Diagram Sankey SVG Interaktif**: Memetakan arus uang nyata dari sumber pemasukan (`Transfer Bank`, `QRIS`, `Tunai`) -> `Total Pemasukan` -> alokasi kategori pengeluaran (`Perawatan`, `Pengadaan`, `Operasional`, `Lainnya`) & `Laba/Rugi Bersih`.
  - Tren arus kas 6 bulan, breakdown rencana pembayaran (`DP`, `FULL`, `COD`), utilitas aset fisik, dan peringkat pendapatan per kategori — dihitung dari transaksi Firestore aktual.
- **Operasional, Keuangan, SCM & CRM**: Review booking, konversi sewa, inspeksi pengembalian, CRUD katalog & stok, pencatatan pembayaran & beban, pengadaan (PO/Goods Receipt/Maintenance), CRM + tautan cepat WhatsApp pelanggan, serta pengaturan SOP & peran pengguna.

---

## Arsitektur & Stack Teknologi

- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Lucide Icons
- **Backend / API Server**: Node.js + Express (`server.ts`) untuk serving SPA & endpoint kesehatan (`/api/health`)
- **Database & Autentikasi**: Firebase Authentication (Google Sign-In & Email/Password terverifikasi) dan Cloud Firestore dengan aturan keamanan ketat (`firestore.rules`)

---

## Menjalankan Proyek Secara Lokal

1. **Instalasi dependensi**:
   ```bash
   npm install
   ```
2. **Salin template variabel lingkungan**:
   ```bash
   cp .env.example .env
   ```
3. **Jalankan server pengembangan** (Express + Vite pada port `3000`):
   ```bash
   npm run dev
   ```
4. **Verifikasi tipe & build produksi**:
   ```bash
   npm run lint
   npm run build
   ```

---

## Akun Pengelola & Dokumentasi Tambahan

- **Panduan Akun Admin Pak Nana (`aksespaknana@gmail.com`)**: Lihat [`./docs/AKUN_PAK_NANA.md`](./docs/AKUN_PAK_NANA.md) untuk rincian hak akses, tata cara login Google maupun Email/Password, aktivasi Firebase Console, serta panduan membaca Diagram Sankey.
- **Hasil Evaluasi & Audit Sistem**: Lihat [`./docs/EVALUASI_WEBSITE.md`](./docs/EVALUASI_WEBSITE.md).

---

## Keamanan & Kebersihan Repositori

- **Tidak ada kata sandi atau API key rahasia** yang disimpan dalam file repositori. File `.env*` (kecuali `.env.example`) dikecualikan melalui `.gitignore`.
- Seluruh akses baca/tulis Firestore dilindungi oleh `firestore.rules` dengan kewajiban email terverifikasi (`email_verified == true`) dan validasi skema dokumen per koleksi.
