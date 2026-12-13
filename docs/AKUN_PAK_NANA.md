# Panduan Akun Admin Pak Nana — BUMB RENTAL

Dokumen ini menjelaskan konfigurasi hak akses, prosedur masuk, pengelolaan kata sandi, serta batasan keamanan untuk akun pengelola **Pak Nana** pada sistem **BUMB RENTAL (Integrated Rental Management System)**.

---

## 1. Identitas Akun

- **Nama Pengelola**: Pak Nana
- **Email Resmi Terdaftar**: `aksespaknana@gmail.com`
- **Role Sistem**: `ADMIN` (Pengelola Penuh)
- **Status Whitelist**: Terdaftar secara eksplisit pada:
  - Allowlist frontend (`ALLOWED_ADMIN_EMAILS` di `src/types/bumb.ts`)
  - Logika otorisasi data (`isAdminEmail` / manajemen pengguna di `src/lib/firestoreStore.ts`)
  - Aturan keamanan database (`isAdmin()` dan aturan update role di `firestore.rules`)

---

## 2. Role & Hak Akses

Dengan role `ADMIN`, akun `aksespaknana@gmail.com` memperoleh hak akses penuh terhadap seluruh modul operasional dan manajerial BUMB RENTAL:

- Mengelola dan menyetujui/menolak pengajuan pemesanan pelanggan.
- Mengelola transaksi penyewaan aktif, serah terima (*handover*), dan pengembalian (*return checklist* & denda).
- Mengelola katalog produk, harga sewa harian, uang muka, serta stok inventaris fisik.
- Mengelola data pelanggan (CRM) serta tindak lanjut keluhan.
- Mengelola pengadaan barang (SCM), pemasok, penerimaan barang, dan jadwal perawatan aset.
- Mengakses pencatatan pembayaran, pengeluaran operasional, analitik keuangan, dan diagram Sankey.
- Mengatur SOP penyewaan, informasi rekening/QRIS, dan manajemen pengguna/role.

---

## 3. Cara Login

Akun Admin Pak Nana mendukung dua metode autentikasi melalui Firebase Authentication di halaman **Masuk / Daftar**:

### Opsi A — Google Sign-In (Direkomendasikan)
1. Buka aplikasi BUMB RENTAL, lalu klik tombol **Masuk / Daftar** atau menu **Akun Saya**.
2. Pilih **Masuk dengan Google**.
3. Pilih akun Google dengan alamat **`aksespaknana@gmail.com`**.
4. Karena Google Sign-In otomatis memverifikasi alamat email (`email_verified == true`), sistem langsung memuat profil sebagai `ADMIN` dan menampilkan tombol menuju **Admin Workspace**.

### Opsi B — Email & Kata Sandi Firebase Auth
1. Pada panel login, buka bagian **Masuk dengan Email & Kata Sandi**.
2. Masukkan email **`aksespaknana@gmail.com`** dan kata sandi akun Firebase Auth yang sudah dikonfigurasi oleh administrator di Firebase Console.
3. Klik **Masuk dengan Email**.
4. Jika muncul pemberitahuan bahwa email belum terverifikasi, klik tombol kirim ulang email verifikasi, buka kotak masuk Gmail `aksespaknana@gmail.com`, klik tautan verifikasi, lalu klik muat ulang sesi / masuk kembali.

> **Penting**: Aturan keamanan `firestore.rules` mewajibkan `email_verified == true` pada seluruh operasi baca/tulis berbasis akun demi mencegah eskalasi hak akses tidak sah.

---

## 4. Panduan Aktivasi Email/Password di Firebase Console & Verifikasi Email

Secara bawaan saat provisioning Firebase pertama kali, provider login yang aktif hanya **Google Sign-In**. Apabila Pak Nana ingin menggunakan login **Email & Kata Sandi** (bukan hanya Google Sign-In), administrator proyek Firebase perlu melakukan langkah berikut satu kali di **Firebase Console**:

1. Buka [Firebase Console](https://console.firebase.google.com/) dan pilih proyek BUMB RENTAL.
2. Masuk ke menu **Authentication** -> tab **Sign-in method**.
3. Klik **Add new provider** -> pilih **Email/Password**, aktifkan toggle **Enable**, lalu simpan (**Save**).
4. Buka tab **Users**, klik **Add user**:
   - **Email**: `aksespaknana@gmail.com`
   - **Password**: Masukkan kata sandi awal yang diserahkan secara pribadi/luring kepada Pak Nana (jangan pernah dicatat di kode atau GitHub).
5. Pastikan status verifikasi email (`Email verified`) pada akun `aksespaknana@gmail.com` sudah aktif:
   - Jika dibuat melalui Console/Admin SDK, centang/set `emailVerified: true`, **atau**
   - Login pertama kali di aplikasi, lalu gunakan fitur kirim ulang email verifikasi pada panel Auth untuk mengklik tautan verifikasi di Gmail `aksespaknana@gmail.com`.

---

## 5. Panduan Ubah Password & Reset Lupa Password

### A. Mengubah Kata Sandi dari Dalam Aplikasi (Setelah Login)
1. Login menggunakan email & kata sandi `aksespaknana@gmail.com`.
2. Buka portal pelanggan -> menu **Akun Saya**.
3. Gulir ke panel **Keamanan & Ubah Kata Sandi**.
4. Masukkan **Kata Sandi Saat Ini**, **Kata Sandi Baru** (minimal 8 karakter), serta konfirmasinya.
5. Klik **Simpan Kata Sandi Baru**. Aplikasi akan melakukan *re-authentication* otomatis melalui Firebase Auth sebelum memperbarui kata sandi.

*(Catatan: Untuk akun yang masuk murni lewat Google Sign-In tanpa provider kata sandi terhubung, pengelolaan sandi mengikuti pengaturan Keamanan Akun Google).*

### B. Reset Kata Sandi Jika Lupa
1. Pada panel login **Masuk dengan Email & Kata Sandi**, klik **Lupa Kata Sandi?**.
2. Pastikan email terisi `aksespaknana@gmail.com`, lalu kirim tautan reset.
3. Buka kotak masuk `aksespaknana@gmail.com` dan ikuti tautan resmi dari Firebase Auth untuk menyetel kata sandi baru secara aman.

---

## 6. Daftar Menu Admin yang Dapat Diakses

Setelah masuk dengan akun `aksespaknana@gmail.com`, klik tombol **Admin Workspace** untuk membuka seluruh kelompok menu berikut:

- **WORKSPACE**
  - **Dashboard**: Ringkasan KPI harian, grafik tren transaksi & utilitas ringkas, daftar pengajuan baru, dan shortcut menuju analitik penuh.
  - **Pengajuan Sewa**: Review pesanan pelanggan, setujui/tolak, konversi ke penyewaan aktif, serta akses cepat kontak WhatsApp pelanggan.
  - **Rental aktif**: Pemantauan masa sewa aktif, jatuh tempo/keterlambatan, dan proses serah terima (*handover*).
  - **Pengembalian**: Inspeksi kelayakan barang kembali, daftar periksa pengembalian (*return checklist*), dan kalkulasi denda.
- **ASSET MANAGEMENT**
  - **Inventaris**: Tambah/ubah katalog produk, harga harian, deposit, foto, dan manajemen ketersediaan unit inventaris fisik.
  - **Perawatan**: Jadwal dan catatan perbaikan/pemeliharaan unit inventaris.
- **RELATIONSHIP**
  - **Pelanggan**: Basis data pelanggan terhubung nomor HP/WhatsApp, riwayat pesanan, dan penyelesaian keluhan pelanggan.
- **FINANCE**
  - **Keuangan**: Pencatatan pembayaran masuk (Transfer, QRIS, Tunai), daftar tagihan belum lunas, dan pencatatan pengeluaran (maintenance, pengadaan, operasional).
  - **Visualisasi Keuangan**: Halaman analitik khusus berisi **Diagram Sankey arus keuangan**, KPI Laba/Rugi Bersih, tren arus kas 6 bulan, proporsi rencana pembayaran, utilitas aset fisik, dan peringkat kategori produk.
- **SUPPLY CHAIN**
  - **Pengadaan**: Manajemen Purchase Order (PO) dan penerimaan barang (*Goods Receipt*).
  - **Pemasok**: Daftar pemasok (*supplier*) dan histori kerja sama pengadaan.
- **REGULASI**
  - **SOP & Regulasi**: Pengaturan ketentuan sewa (minimal DP, denda keterlambatan, KTP, QRIS/rekening bank, COD) serta daftar akun Admin/Staff.

---

## 7. Panduan Memahami Dashboard & Diagram Sankey

Halaman **Dashboard** menampilkan gambaran operasional harian secara ringkas agar tidak penuh sesak. Untuk analisis mendalam, buka menu **Visualisasi Keuangan**:

1. **4 Kartu KPI Utama**:
   - **Total Pemasukan**: Total dana berstatus `RECORDED` pada koleksi `payments` (tidak termasuk yang dibatalkan/pending).
   - **Total Pengeluaran**: Akumulasi beban dari koleksi `expenses` (Perawatan, Pengadaan, Operasional, Lainnya).
   - **Laba / Rugi Bersih**: Selisih antara Total Pemasukan dan Total Pengeluaran beserta persentase margin bersih.
   - **Piutang / Sisa Tagihan**: Total sisa nominal tagihan dari transaksi penyewaan aktif/selesai yang belum terbayar lunas.
2. **Diagram Sankey Arus Keuangan**:
   - **Kolom Kiri (Sumber Pemasukan)**: Menunjukkan kontribusi pembayaran masuk berdasarkan metode pembayaran (`Transfer Bank`, `QRIS`, `Tunai`).
   - **Kolom Tengah (`Total Pemasukan`)**: Titik pengumpulan seluruh pemasukan tercatat.
   - **Kolom Kanan (Alokasi Arus Kas)**: Menggambarkan penyaluran dana dari total pemasukan menuju tiap kategori pengeluaran (`Perawatan Aset`, `Pengadaan Barang`, `Operasional Studio`, `Pengeluaran Lainnya`) serta simpul **Laba Bersih** (hijau jika surplus) atau peringatan **Defisit / Rugi** jika pengeluaran melebihi pemasukan.
   - Arahkan kursor atau klik pada simpul (*node*) maupun pita aliran (*link*) untuk menyorot nilai rupiah spesifik dan persentasenya.
3. **Grafik Pendukung**:
   - **Arus Kas Bulanan (6 Bulan Terakhir)**, **Distribusi Rencana Bayar (`DP` / `FULL` / `COD`)**, **Status Utilitas Aset Fisik**, dan **Peringkat Pendapatan per Kategori**. Seluruh angka berasal langsung dari query data Firestore aktual.

---

## 8. Catatan Keamanan Tanpa Hardcoded Credential

- Aplikasi ini **tidak menyimpan** kata sandi, kunci rahasia API, maupun token privat di dalam kode sumber (`src/`, `server.ts`), file konfigurasi publik (`firebase-applet-config.json`), dokumentasi (`docs/`, `README.md`), maupun `.env.example`.
- Validasi akses Admin ditegakkan di **dua lapis**: antarmuka aplikasi (`AuthContext` & `firestoreStore`) serta sisi server/database Google melalui `firestore.rules` (`request.auth.token.email_verified == true` + daftar email Admin resmi).
- File `.env` lokal tidak ikut terunggah ke GitHub karena terblokir oleh aturan `.gitignore` (`.env*`).

---

## 9. Checklist Uji Akun oleh Admin / Developer

- [ ] Provider **Email/Password** dan/atau **Google** sudah aktif di Firebase Console.
- [ ] Akun `aksespaknana@gmail.com` terdaftar di Firebase Auth dengan status `email_verified = true` (otomatis jika memakai Google Sign-In).
- [ ] Login berhasil melalui halaman **Masuk / Daftar** dan role pada profil terbaca sebagai **`ADMIN`**.
- [ ] Tombol **Admin Workspace** muncul dan dapat membuka seluruh menu (Dashboard, Pengajuan Sewa, Rental aktif, Pengembalian, Inventaris, Perawatan, Pelanggan, Keuangan, Visualisasi Keuangan, Pengadaan, Pemasok, SOP & Regulasi).
- [ ] Uji buka menu **Visualisasi Keuangan** untuk memastikan KPI dan Diagram Sankey termuat tanpa *permission error*.
- [ ] Uji menu **Akun Saya** -> ganti kata sandi (bila login menggunakan Email & Kata Sandi) dan pastikan login ulang memakai sandi baru berhasil.
