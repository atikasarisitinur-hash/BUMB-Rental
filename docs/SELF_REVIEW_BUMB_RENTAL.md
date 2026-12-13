# Self-Review & Evaluasi Menyeluruh Website BUMB RENTAL

**Tanggal Evaluasi:** 13 Desember 2026  
**Ruang Lingkup:** Audit objektif kode aktual (`src/`, `server.ts`, `firestore.rules`, `package.json`, `vite.config.ts`) dari dua perspektif: **Developer Senior** dan **Pengguna Baru (Pelanggan & Manajemen)**.  
**Catatan Prinsip Evaluasi:** Seluruh temuan di bawah disusun murni berdasarkan kondisi kode dan fitur yang benar-benar berjalan saat ini—tanpa mengubah kode aplikasi, tanpa mengarang fitur yang belum ada, dan tanpa mengulang fitur yang sudah berjalan baik sebagai rekomendasi baru.

---

## Ringkasan Eksekutif & Penilaian Keseluruhan

**Skor Keseluruhan: 7,3 / 10**

**Alasan Penilaian:**
- **Nilai Plus yang Kuat (Fungsionalitas Bisnis End-to-End):** BUMB RENTAL bukan sekadar tampilan katalog statis. Sistem sudah mencakup alur lengkap mulai dari katalog publik responsif, cek bentrok jadwal per rentang tanggal, pengajuan penyewaan multi-item dengan validasi nomor WhatsApp, pelacakan status & unggah foto/screenshot bukti bayar, riwayat sewa dengan fitur *Sewa Lagi*, hingga workspace admin ERP/CRM/SCM/Keuangan lengkap dengan diagram Sankey berbasis data Firestore aktual dan aturan keamanan `firestore.rules`.
- **Alasan Belum Mencapai 8,5–9+ (Kendala Kesiapan Produksi & Poles UX):** Masih terdapat gesekan penting bagi pengguna baru (tidak ada registrasi mandiri email/password, pelacakan kode `BR-XXXXXX` wajib login, keranjang & dark mode hilang saat refresh, tidak ada URL routing sehingga tombol *Back* browser keluar dari halaman, serta keluhan pelanggan tidak menampilkan riwayat/balasan di portal pelanggan). Di sisi teknis, arsitektur frontend masih bertumpu pada dua file raksasa (`firestoreStore.ts` 4.644 baris dan `CustomerPortal.tsx` 4.221 baris), penyimpanan gambar base64 langsung di dokumen Firestore, pemindaian koleksi hingga 600 dokumen di memori browser, kolom global search admin yang belum meneruskan kata kunci, serta ketiadaan cetak kwitansi/invoice dan ekspor laporan keuangan.

**Status Kesiapan Saat Ini:**
- **Presentasi ke Pihak Manajemen / Dosen / Stakeholder:** **Sudah layak (dengan catatan demo dipandu)**. Visual editorial, alur end-to-end, pembatasan akses Pak Nana, serta visualisasi Sankey & ERP sudah cukup kuat untuk dipresentasikan, selama demo tidak menguji skenario cetak invoice, ekspor CSV, atau tombol *Back* browser antar-subhalaman.
- **Penggunaan Operasional Publik Skala Nyata:** **Layak untuk uji coba terbatas (pilot / soft launch)**, namun **disarankan menyelesaikan perbaikan P0 & P1** terlebih dahulu (terutama URL routing, ketahanan refresh keranjang, pelacakan pesanan tanpa hambatan onboarding, pencegahan duplikasi bukti bayar, cetak bukti/kwitansi, dan pemisahan data demo dari data operasional).

---

## Jawaban Evaluasi Kritis (10 Pertanyaan Kunci)

### 1. Apa saja kekurangan website saat ini?
1. **Tidak ada URL Routing (Single-State Navigation):** Seluruh 8 tampilan pelanggan (`HOME`, `DETAIL`, `BOOKING_FORM`, `TRACKER`, `HISTORY`, `ACCOUNT`, `SOP`, `BOOKING_SUCCESS`) dan 12 menu admin dikendalikan oleh state React & `sessionStorage` tanpa `react-router` atau hash/path URL. Menekan tombol **Back/Forward** pada browser atau menyegarkan (*refresh*) halaman di tengah formulir/detail produk mengembalikan pengguna ke halaman awal.
2. **Keranjang Sewa (`cart`) & Preferensi Tema (`darkMode`) Hilang Saat Refresh:** Keduanya hanya disimpan di React state (`CustomerPortal.tsx` & `AuthContext.tsx`), bukan di `localStorage`. Pengguna yang mengisi daftar sewa lalu me-refresh tab harus memilih barang ulang dari nol.
3. **Pelanggan Non-Google Tidak Bisa Daftar Mandiri:** `AuthPanel.tsx` hanya menyediakan login Google dan login Email/Password, tanpa tab/form **Daftar Akun Baru (Sign Up)** untuk pengguna umum yang tidak memakai atau gagal popup Google di perangkat tertentu.
4. **Lacak Pesanan (`TRACKER`) Terkunci di Balik Login:** Meski memiliki kode `BR-240901`, `handleTrackBooking` dan endpoint `/api/bookings/track/:code` di `firestoreStore.ts` memanggil `requireAppUser()`, sehingga pengunjung baru tidak dapat langsung mengecek status ringkas sebelum masuk akun.
5. **Fitur Keluhan Pelanggan Sepihak:** Pelanggan bisa mengirim keluhan lewat form di tab `Profil & Bantuan` (`ACCOUNT`), dan backend sebenarnya mengembalikan `complaints` pada `/api/my/rentals`, tetapi `CustomerPortal.tsx` **tidak pernah merender daftar keluhan maupun balasan (`resolutionNote`)** dari admin.
6. **Redundansi Halaman `Riwayat Sewa` vs `Profil & Bantuan`:** Setelah halaman khusus `HISTORY` (`Riwayat Sewa`) ditambahkan, bagian kanan halaman `ACCOUNT` masih ikut menampilkan daftar `Pengajuan Penyewaan Anda` dan `Riwayat Penyewaan & Pembayaran` dalam format lebih sederhana sehingga membingungkan pengguna baru.
7. **Pencarian Global Admin Tidak Memfilter Target Halaman:** Kolom cari di header `AdminWorkspace.tsx` hanya mengalihkan tab (`bookings`, `rentals`, `inventory`) berdasarkan kata kunci tanpa meneruskan teks pencarian tersebut ke input filter di halaman tujuan.
8. **Fitur Terdaftar di Model/Admin Namun Tidak Aktif di Alur Nyata:**
   - `depositAmount` (uang jaminan) diisi per produk di Inventaris Admin, tetapi **tidak pernah dihitung, ditampilkan, ditagihkan, maupun dicatat pengembaliannya** di formulir sewa, checkout, atau transaksi rental.
   - Role `STAFF` tercantum di tipe data `UserRole` dan UI `AdminCrmView`, namun dikunci mati di `firestore.rules` (`function isStaff() { return false; }`) sehingga manajemen staf operasional selain 3 email admin belum berjalan.

### 2. Bagian mana yang masih kurang optimal atau terlihat belum selesai?
1. **Modul Keuangan & Laporan (`AdminFinanceView` & `AdminAnalyticsView`):**
   - Tidak ada **cetak kwitansi/invoice sewa** (`window.print`/PDF) untuk pelanggan saat pengambilan barang maupun **ekspor CSV/Excel** laporan arus kas bagi manajemen.
   - Form tambah pengeluaran (`AdminFinanceView`) tidak menyediakan input `description` (padahal backend mendukungnya), tidak ada upload foto struk/nota pengeluaran, serta tidak bisa mengedit/menghapus pengeluaran yang salah input.
   - Halaman `AdminAnalyticsView` belum memiliki filter rentang tanggal (hanya agregasi keseluruhan & tren tetap 6 bulan terakhir), grafik tren bulanan memaksa tinggi minimal `4%` (`Math.max(4, pct)`) sehingga bulan bernilai `Rp 0` tetap menggambar batang berwarna, dan diagram Sankey mengasumsikan kondisi surplus (belum memodelkan aliran defisit secara visual jika `totalOutflow > totalInflow`).
2. **Transaksi Sewa Langsung di Admin (`AdminRentalsView`):** Modal *Catat Sewa Langsung* masih memakai `<select>` standar yang hanya mengizinkan **1 jenis produk per transaksi**, tertinggal jauh dibanding formulir pelanggan yang sudah mendukung multi-barang.
3. **CRM Admin (`AdminCrmView`):** Belum mendukung edit data pelanggan (koreksi nomor HP/instansi pelanggan walk-in) maupun penggabungan duplikat pelanggan; label status keluhan masih berbahasa Inggris mentah (`OPEN`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`).
4. **Ketahanan Alur Pembayaran:** Pelanggan tidak dicegah mengirim beberapa konfirmasi pembayaran `PENDING` berulang kali pada tagihan yang sama sebelum admin memverifikasi kiriman sebelumnya.
5. **Skala Kode Monolitik & Dependensi Sisa:** `firestoreStore.ts` (4.644 baris) dan `CustomerPortal.tsx` (4.221 baris) terlalu gemuk sehingga sulit dirawat. Selain itu, `package.json` masih menyertakan dependensi yang tidak terpakai (`drizzle-orm`, `drizzle-kit`, `pg`, `@types/pg`, `@google/genai`, `motion`).

### 3. Apakah tampilan website sudah modern, profesional, dan menarik?
**Ya, secara visual fondasinya sudah sangat kuat dan berkelas.** Palet warna hangat *archive paper* (`#F7F5EF`), *deep teal* (`#1E5657`), dan aksen kuningan/pasir (`#A87B3E`/`#D8C39E`), dipadukan tipografi `Cormorant Garamond` (display), `Plus Jakarta Sans` (UI), dan `JetBrains Mono` (`tabular-nums` untuk angka/kode) memberikan identitas visual yang rapi, kontras, dan jauh dari kesan template generik. Grid katalog responsif 5 kolom di desktop (`max-w-[1600px]`), mode gelap (*dark mode*), dan diagram Sankey interaktif juga tampil profesional.  
Catatan minor tampilan: di layar dengan data kosong (`Rp 0`) pada grafik bulanan, batang `4%` berpotensi menyesatkan secara visual; serta konsistensi bahasa label di tab keluhan CRM dan pesan error tracker perlu diseragamkan ke bahasa Indonesia.

### 4. Apakah website mudah dipahami dan digunakan oleh pengguna baru?
**Cukup mudah pada bagian katalog dan formulir, tetapi masih membingungkan pada fase autentikasi, pelacakan, dan pasca-keluhan:**
- **Yang sudah intuitif:** Filter kategori ala e-commerce, badge `Habis`/`Tersedia`, pengecekan bentrok tanggal di detail produk, searchable dropdown pada form sewa, tombol *Ajukan penyewaan* sticky di bawah layar saat keranjang terisi, serta validasi upload foto/screenshot bukti transfer.
- **Yang membingungkan pengguna baru:**
  1. Pesan error `TRACKER` dan placeholder masih menyebut *"Silakan masuk dengan akun Google Anda..."* padahal login email/password sudah ada.
  2. Pengguna baru yang tidak punya/tidak ingin memakai akun Google tidak menemukan tombol **Daftar Akun**.
  3. Di halaman `Profil & Bantuan` (`ACCOUNT`), pengguna disajikan dua kolom yang terasa tumpang-tindih dengan menu `Riwayat Sewa`, serta tidak melihat status balasan keluhan yang baru saja dikirim.
  4. Bagian `SOP & Regulasi` serta footer `Tutorial Sewa` & `FAQ` menggunakan label yang cukup banyak di beranda; penyewa cepat mungkin hanya ingin melihat ringkasan syarat utama (DP, jadwal H-1/H+1, denda, dan kontak WhatsApp) tanpa harus menggulir panjang.

### 5. Apakah seluruh fitur sudah berfungsi sebagaimana mestinya?
Sebagian besar fitur inti berjalan baik di lingkungan uji, **tetapi ditemukan beberapa celah fungsional terverifikasi:**
- **Berfungsi baik:** Katalog, filter/sort, cek jadwal per rentang tanggal, validasi & normalisasi nomor HP Indonesia (`08xx` / `+628xx`), dropdown inventaris anti-stok-kosong, pengajuan sewa, verifikasi persetujuan admin, konfirmasi pembayaran DP/Lunas/COD dengan wajib foto kecuali COD, riwayat sewa + *Sewa Lagi*, dashboard, diagram Sankey berbasis transaksi Firestore aktual, CRUD produk/kategori/supplier/pengadaan/maintenance/SOP, serta isolasi hak akses Pak Nana (`aksespaknana@gmail.com`) di UI dan `firestore.rules`.
- **Belum berfungsi sempurna / mengandung bug halus:**
  - **Bug Zona Waktu UTC pada `todayStr()`:** `firestoreStore.ts` dan `CustomerPortal.tsx` memakai `new Date().toISOString().slice(0, 10)` (UTC). Antara pukul **00:00–06:59 WIB**, tanggal default sewa mundur 1 hari ke hari kemarin.
  - **Risiko Tabrakan ID (`Math.max(...ids) + 1`):** Pembuatan ID numerik berurutan di beberapa koleksi berisiko menimpa dokumen jika dua admin menambahkan data secara bersamaan.
  - **Kebergantungan Seeding Awal ke Login Admin:** Jika proyek baru dijalankan sebelum salah satu dari 3 email admin masuk pertama kali (`ensureAdminSeeded`), katalog awal untuk pengunjung publik tidak terisi otomatis (atau sebaliknya, data demo seperti `BR-240901`, `RN-0412`, dan pengeluaran contoh tercampur langsung di statistik produksi hingga dihapus manual).
  - **Batas Baca Memori (`limit(200..600)`):** Seluruh query admin menarik koleksi ke memori browser lalu melakukan *join/filter* di klien. Jika transaksi melewati 400–600 baris, data lama diam-diam terpotong dari analitik dan daftar admin tanpa peringatan pagination.

### 6. Apakah ada informasi atau elemen yang terlalu banyak, tidak diperlukan, atau justru masih kurang?
- **Terlalu banyak / redundan:**
  - Daftar riwayat di halaman `ACCOUNT` menjadi duplikat setelah adanya halaman khusus `HISTORY` (`Riwayat Sewa`).
  - Sejumlah teks penjelas/subjudul pada `SOP` dan form `TRACKER`/bantuan masih bisa diringkas lagi agar lebih ringkas di layar mobile.
  - Dependensi tak terpakai di `package.json` (`drizzle-orm`, `pg`, `@google/genai`, `motion`) serta file server minimal `server.ts` memberi kesan seolah backend SQL/API nyata digunakan, padahal seluruh rute `/api/*` dijalankan di klien (`firestoreStore.ts`).
- **Masih kurang:**
  - **Umpan balik keluhan pelanggan:** Daftar status keluhan & catatan penyelesaian admin di sisi pelanggan.
  - **Informasi uang jaminan (`depositAmount`):** Sudah diisi di data produk, belum pernah tampil ke pelanggan.
  - **Bukti transaksi formal:** Tidak ada tombol cetak struk/invoice sewa bagi pelanggan maupun admin.
  - **Identitas visual produk:** Saat ini katalog hanya memakai 5 gambar lokal statis (1 gambar per kategori) sebagai default jika admin belum mengunggah foto khusus per item, sehingga beberapa produk dalam kategori yang sama terlihat serupa.

### 7. Apakah ada fitur penting yang seharusnya ditambahkan?
1. **URL Routing Nyata & Deep Link** (mis. `/katalog`, `/produk/:id`, `/lacak/:code`, `/riwayat`, `/admin/keuangan`) agar browser history dan berbagi tautan pesanan berfungsi normal.
2. **Cetak Invoice / Kwitansi Sewa & Ekspor Laporan (CSV/PDF)** untuk kebutuhan bukti transaksi pelanggan saat serah-terima serta rekap pembukuan manajemen.
3. **Alur Registrasi Mandiri Email/Password** di `AuthPanel` (selain Google Sign-In) + opsi **Cek Status Ringkas Publik** via Kode Pesanan + 4 digit terakhir nomor HP.
4. **Panel Status Keluhan di Portal Pelanggan** agar komunikasi pasca-pengajuan laporan transparan dua arah.
5. **Pengelolaan Multi-Item pada Sewa Langsung Admin** dan **Aktivasi Peran `STAFF`** secara nyata apabila tim operasional bertambah.
6. **Penyimpanan Media ke Firebase Storage** alih-alih string base64 besar di dokumen Firestore (`products`, `payments`, `rentalPolicies`).

### 8. Apakah terdapat bagian yang perlu disederhanakan, diperbaiki, atau didesain ulang?
- **Perlu Disederhanakan:**
  - Bersihkan duplikasi riwayat transaksi di halaman `ACCOUNT` (arahkan langsung ke halaman `HISTORY` dengan satu kartu ringkasan).
  - Pecah `CustomerPortal.tsx` (4.221 baris) dan `firestoreStore.ts` (4.644 baris) menjadi modul per domain agar pemeliharaan tidak rentan regresi.
- **Perlu Diperbaiki Segera:**
  - Perbaikan zona waktu `todayStr()` ke WIB (`Asia/Jakarta`), persistensi `cart` dan `darkMode` ke `localStorage`, sinkronisasi `globalQuery` admin ke tab tujuan, pencegahan dobel submit bukti bayar `PENDING`, dan perbaikan skala grafik batang `0` + kasus defisit Sankey.
- **Perlu Didesain Ulang Sebagian:**
  - Modal *Catat Sewa Langsung* di `AdminRentalsView` agar mendukung multi-item keranjang seperti sisi pelanggan.
  - Alur *Onboarding* autentikasi (`AuthPanel`) dengan tab **Masuk** dan **Daftar Akun** yang jelas.

### 9. Apakah website sudah layak digunakan oleh pelanggan dan dipresentasikan kepada pihak manajemen?
- **Presentasi ke Pihak Manajemen / Penguji:** **Layak (Skor Kesiapan Presentasi: 8/10).** Fitur inti bisnis sudah terintegrasi rapi dari hulu ke hilir, peran Pak Nana sebagai Admin sudah terkonfigurasi hingga level aturan keamanan Firestore, dan visualisasi keuangan Sankey menyajikan alur pemasukan-pengeluaran-laba secara jelas dari data nyata.
- **Penggunaan Pelanggan Nyata (Produksi Harian):** **Belum sepenuhnya matang (Skor Kesiapan Produksi: 6,5/10).** Pengguna umum masih mudah terdampak oleh hilangnya keranjang saat refresh, tombol *Back* browser yang keluar dari aplikasi, belum adanya pendaftaran akun non-Google, tidak adanya kwitansi/invoice cetak, dan belum adanya pemisahan antara data sampel/demo dengan data operasional riil.

### 10. Apa saja yang bisa ditingkatkan agar kualitas website menjadi lebih baik?
Ringkasannya mencakup tiga lapis: (1) **Keandalan UX Pelanggan** (routing URL, persistensi `localStorage`, registrasi mandiri, status keluhan pelanggan, cetak kwitansi, penghilangan teks duplikat/WIB fix); (2) **Kematangan Operasional Admin** (multi-item sewa langsung, edit/hapus pengeluaran + lampiran struk, filter periode analitik + ekspor CSV, global search aktif, pemanfaatan `depositAmount`); dan (3) **Kualitas Arsitektur & Skalabilitas** (Firebase Storage untuk gambar, pemecahan modul kode, pagination server-side/query terindeks, ID dokumen atomik Firestore, serta pembersihan dependensi npm sisa).

---

## Kelebihan

Bagian-bagian berikut sudah berjalan baik dan **harus dipertahankan**:
1. **Alur Sewa & Operasional End-to-End Terintegrasi:** Katalog -> Cek bentrok jadwal per tanggal -> Pengajuan sewa (multi-item + validasi & normalisasi nomor HP Indonesia) -> Persetujuan admin -> Konfirmasi pembayaran (DP/Lunas/COD dengan wajib unggah foto/screenshot untuk non-COD) -> Serah terima & checklist pengembalian/denda.
2. **Keamanan & Otorisasi Berlapis (`firestore.rules` + Allowlist):** Aturan keamanan Firestore sudah memvalidasi kepemilikan dokumen pelanggan, membatasi akses admin hanya kepada email terotorisasi (termasuk Pak Nana `aksespaknana@gmail.com`), dan menguji skenario izin via `firestore.rules.test.ts`.
3. **Visualisasi Keuangan Aktual (Sankey & Tren):** Halaman `AdminAnalyticsView` menghitung arus pemasukan per kategori, komposisi biaya operasional/pengadaan/perawatan, laba/rugi bersih, dan utilitas aset langsung dari koleksi Firestore aktual tanpa data dummy statis pada kalkulasinya.
4. **Kualitas Desain Visual & Responsivitas:** Penggunaan kontainer penuh `max-w-[1600px]`, grid katalog hingga 5 kolom, tipografi editorial yang konsisten, dukungan *dark mode* lengkap, dan tata letak adaptif di desktop maupun mobile.
5. **Fitur Praktis Ramah Pengguna:** Pencarian barang pada formulir sewa yang otomatis menonaktifkan stok kosong/perawatan, tombol cepat WhatsApp pada modul admin, halaman khusus `Riwayat Sewa` dengan tombol **Sewa Lagi**, serta konfigurasi dinamis SOP & QRIS dari dashboard admin.

---

## Kekurangan

Daftar kekurangan nyata yang ditemukan pada codebase saat ini:
1. **Tidak Ada URL Routing (`react-router`):** Seluruh perpindahan halaman tidak mengubah URL browser; tombol *Back* browser, bookmark subhalaman, dan refresh halaman di detail produk/form/tracker memecah navigasi pengguna.
2. **Data Sementara Mudah Hilang:** `cart` dan `darkMode` hanya hidup di React state—hilang begitu halaman di-refresh atau tab ditutup.
3. **Hambatan Masuk bagi Pengguna Non-Google:** `AuthPanel` tidak memiliki form pendaftaran akun Email/Password baru, dan pesan di halaman lacak pesanan masih bias menyebut akun Google.
4. **Lacak Pesanan Wajib Login & Rawan Duplikasi Bayar:** Pelanggan tidak dapat mengecek ringkasan kode `BR-XXXXXX` tanpa login terlebih dahulu, dan saat sudah masuk, pelanggan tidak dicegah mengirim konfirmasi pembayaran `PENDING` ganda pada tagihan yang sama.
5. **Visibilitas Keluhan Pelanggan Terputus:** Data `complaints` sudah ditarik oleh API `/api/my/rentals`, tetapi tidak ditampilkan di UI pelanggan sehingga pelanggan tidak tahu progres/tanggapan admin.
6. **Duplikasi Riwayat di Halaman `ACCOUNT`:** Ringkasan pengajuan dan riwayat penyewaan masih tampil di `Profil & Bantuan` padahal menu `Riwayat Sewa` (`HISTORY`) sudah dibuat terpisah.
7. **Pencarian Global Admin Belum Meneruskan Query:** Input cari di header admin memindahkan tab tanpa mengisi filter pencarian di halaman tujuan.
8. **Fitur Tidak Konsisten / Terhenti di Tengah Jalan:**
   - `depositAmount` dikelola di Inventaris Admin namun tidak pernah diterapkan dalam transaksi sewa.
   - `STAFF` ada di UI CRM tetapi diblokir permanen (`false`) di `firestore.rules`.
   - *Catat Sewa Langsung* di `AdminRentalsView` hanya mendukung 1 barang per transaksi.
9. **Keterbatasan Pembukuan & Laporan Admin:** Pengeluaran belum mendukung field deskripsi di form modal, edit/hapus catatan, ataupun unggah foto nota; analitik belum mendukung filter rentang tanggal; grafik tren bulanan menggambar batang minimal `4%` untuk nilai `Rp 0`; dan belum ada cetak kwitansi/invoice maupun ekspor CSV/Excel.
10. **Risiko Teknis Skalabilitas & Waktu:**
    - `todayStr()` memakai UTC sehingga meleset 1 hari pada pukul 00:00–06:59 WIB.
    - Foto produk, QRIS, dan bukti bayar disimpan sebagai string base64 di dokumen Firestore (maks. ~780KB per file), memperberat payload pembacaan koleksi (`limit(200..600)` di memori klien).
    - Pembuatan ID numerik memakai `Math.max(...) + 1` (rawan konflik tulis serentak).
    - Data demo/seed otomatis tersimpan pada koleksi yang sama saat admin pertama kali masuk, serta masih ada file/modul monolitik (>4.200 baris) dan paket npm tak terpakai di `package.json`.

---

## Peluang Pengembangan

Inovasi dan nilai tambah yang belum tersedia dan realistis dikembangkan pada tahap berikutnya:
1. **Cetak Invoice / Kwitansi Digital & Ekspor Laporan (CSV/PDF):** Memberi nota resmi dengan rincian item, DP, sisa bayar, dan denda keterlambatan untuk pelanggan serta rekap bulanan siap audit untuk manajemen.
2. **Lacak Pesanan Publik Terbatas (Kode + 4 Digit Akhir No. HP):** Memudahkan pelanggan melihat status persetujuan dan jadwal pengambilan dengan cepat tanpa memaksa login penuh, sementara aksi sensitif (unggah bukti bayar/riwayat lengkap) tetap dilindungi autentikasi.
3. **Kalender Ketersediaan Visual (Timeline Jadwal per Item):** Menampilkan tanggal-tanggal yang sudah terisi pada halaman detail barang atau kalender admin agar penyewa tidak perlu menebak tanggal dengan klik cek berkali-kali.
4. **Aktivasi Sistem Deposit & Denda Otomatis Saat Pengembalian:** Memanfaatkan field `depositAmount` yang sudah ada di skema produk untuk jaminan pengembalian kostum/properti bernilai tinggi.
5. **Pengingat Jadwal H-1 Pengambilan & H+0 Jatuh Tempo (WhatsApp Template/Notifikasi):** Mempermudah admin mengirim pengingat otomatis dengan teks terisi kode sewa, daftar barang, dan sisa pelunasan.
6. **Multi-Staf Operasional (`STAFF` Role Terkelola):** Memungkinkan akun kasir/kru gudang mengelola operasional harian (cek stok, serah-terima) tanpa akses penuh menghapus pengaturan keuangan atau SOP.

---

## Rekomendasi

Solusi konkret untuk setiap kekurangan di atas:
1. **Tambahkan `react-router-dom`:** Petakan seluruh view pelanggan dan tab admin ke rute URL nyata (mis. `/produk/:id`, `/sewa`, `/lacak/:code?`, `/riwayat`, `/akun`, `/sop`, `/admin/:section`) serta kelola fallback 404 pada `vite`/hosting.
2. **Persistensi `localStorage` & Sinkronisasi WIB:** Simpan `cart` dan `darkMode` ke `localStorage` (dengan validasi item aktif saat muat ulang) dan ubah helper tanggal default menjadi zona waktu `Asia/Jakarta` (`Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jakarta' })`).
3. **Lengkapi `AuthPanel` dengan Tab "Daftar Akun":** Gunakan `createUserWithEmailAndPassword` Firebase yang sudah tersedia pada SDK untuk registrasi mandiri pelanggan baru, dan perbarui teks pesan tracker agar netral (*"Masuk ke akun Anda"*).
4. **Tampilkan Riwayat Keluhan Pelanggan & Bersihkan Duplikasi `ACCOUNT`:** Render `myData.complaints` beserta status terjemahan (`Menunggu`, `Diproses`, `Selesai`) dan `resolutionNote` di halaman `Profil & Bantuan`, lalu ganti daftar riwayat duplikat di `ACCOUNT` dengan ringkasan jumlah pesanan + tombol ke halaman `Riwayat Sewa`.
5. **Kunci Duplikasi Konfirmasi Bayar `PENDING`:** Nonaktifkan tombol kirim pembayaran (atau tampilkan banner informasi) apabila pada rental terkait masih terdapat pembayaran berstatus `PENDING` yang belum diverifikasi admin, kecuali pelanggan memilih membatalkan/mengganti bukti tersebut.
6. **Perbaiki Modul Admin Keuangan, Analitik, Rental & Pencarian Global:**
   - Teruskan state `globalQuery` dari `AdminWorkspace` sebagai prop/context ke tab tujuan.
   - Ganti pemilih 1-item pada modal *Catat Sewa Langsung* menjadi keranjang multi-item.
   - Tambahkan filter rentang tanggal, ekspor CSV, dan tombol `Cetak Kwitansi` (`window.print` dengan CSS `@media print`) di `AdminRentalsView` & `AdminFinanceView`.
   - Pada `AdminAnalyticsView`, tampilkan tinggi `0%` jika nominal bulan adalah `Rp 0`, dan tambahkan cabang visual **Defisit / Tambahan Modal** di diagram Sankey saat `totalOutflow > totalInflow`.
   - Tambahkan field `description`, lampiran nota, dan aksi edit/hapus pada pengeluaran di `AdminFinanceView`, serta edit pelanggan & label status berbahasa Indonesia di `AdminCrmView`.
7. **Migrasi Media & Perapihan Teknis Bertahap:** Pindahkan unggahan gambar (produk, QRIS, bukti bayar) ke **Firebase Storage** (simpan URL-nya saja di Firestore), gunakan `doc(collection(...))` atau transaksi/counter untuk ID unik bebas tabrakan, pisahkan `firestoreStore.ts` & `CustomerPortal.tsx` menjadi modul per fitur, dan hapus dependensi tak terpakai (`drizzle-orm`, `drizzle-kit`, `pg`, `@types/pg`, `@google/genai`, `motion`) serta tambahkan tombol/prosedur bersih data demo sebelum *go-live*.

---

## Prioritas Perbaikan

Diurutkan berdasarkan dampak langsung terhadap kenyamanan pengguna, akurasi bisnis, dan kesiapan presentasi/produksi:

| Prioritas | Fokus Perbaikan | Alasan & Dampak |
| --- | --- | --- |
| **P0 — Kritis** | 1. Implementasi URL Routing (`react-router-dom`)<br>2. Persistensi `cart` & `darkMode` di `localStorage`<br>3. Perbaikan zona waktu WIB pada tanggal default (`todayStr`)<br>4. Pencegahan duplikasi submit pembayaran `PENDING` | Menghilangkan bug hilangnya keranjang saat refresh, mencegah tombol *Back* browser melempar pengguna keluar, memperbaiki tanggal mundur 1 hari di dini hari WIB, dan mencegah antrean bukti bayar ganda di admin. |
| **P1 — Tinggi** | 5. Tambah alur Daftar Akun Email/Password di `AuthPanel` & lacak kode publik terbatas<br>6. Render status & balasan keluhan di portal pelanggan; hapus duplikasi riwayat di `ACCOUNT`<br>7. Tambah Cetak Invoice/Kwitansi & Ekspor CSV laporan keuangan<br>8. Perbaiki grafik `Rp 0` & kasus defisit pada Sankey + filter tanggal di Analitik<br>9. Teruskan `globalQuery` Admin ke halaman target & dukungan multi-item di *Catat Sewa Langsung* | Menutup celah terbesar bagi pengguna baru dan kebutuhan presentasi manajemen (bukti cetak transaksi, laporan terfilter, komunikasi keluhan dua arah, dan kelancaran operasional admin). |
| **P2 — Menengah** | 10. Lengkapi edit/hapus & lampiran nota pengeluaran + edit data pelanggan & terjemahan status CRM<br>11. Terapkan atau sembunyikan sementara `depositAmount` agar tidak membingungkan<br>12. Opsi bersihkan data sampel/demo sebelum operasional penuh | Meningkatkan kerapian pembukuan dan konsistensi data antara inventaris, transaksi, dan CRM. |
| **P3 — Lanjutan (Skalabilitas)** | 13. Migrasi gambar base64 ke Firebase Storage<br>14. Pemecahan modul `firestoreStore.ts` & `CustomerPortal.tsx` + ID dokumen atomik & pagination query<br>15. Aktivasi role `STAFF` di `firestore.rules` & pembersihan dependensi npm (`drizzle`, `pg`, dll.) | Menjaga performa aplikasi tetap cepat saat transaksi tumbuh di atas ratusan/ribuan data dan mempermudah tim developer merawat kode dalam jangka panjang. |
