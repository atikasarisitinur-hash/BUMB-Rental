# System Requirements — Proposed

Dokumen ini berisi kebutuhan sistem yang diturunkan dari temuan wawancara. Kebutuhan berikut merupakan usulan dan perlu dicocokkan dengan fitur yang benar-benar tersedia pada aplikasi.

## 1. Aktor Sistem

### Customer
Pengguna yang mencari informasi barang dan mengajukan penyewaan.

### Admin / Pengurus
Pengguna yang mengelola katalog, inventaris, booking, transaksi, dan data pelanggan.

Pembagian hak akses yang lebih rinci perlu ditentukan oleh tim pengembang dan pengurus BUMB.

## 2. Kebutuhan Fungsional

| ID | Aktor | Kebutuhan |
|---|---|---|
| FR-01 | Customer | Melihat katalog barang rental |
| FR-02 | Customer | Melihat detail barang, termasuk foto, kategori, ukuran atau spesifikasi, dan harga jika tersedia |
| FR-03 | Customer | Mengajukan booking dengan memilih barang dan tanggal |
| FR-04 | Customer | Melihat informasi atau status pengajuan booking |
| FR-05 | Admin | Menambah, mengubah, dan mengelola data barang |
| FR-06 | Admin | Mengelola kategori dan informasi inventaris |
| FR-07 | Admin | Memeriksa ketersediaan barang berdasarkan jadwal |
| FR-08 | Admin | Menyetujui atau menolak pengajuan booking |
| FR-09 | Admin | Memperbarui status penyewaan |
| FR-10 | Admin | Mencatat penyerahan dan pengembalian barang |
| FR-11 | Admin | Mencatat kondisi barang |
| FR-12 | Admin | Mengelola data pelanggan dan riwayat penyewaan |
| FR-13 | Admin | Mencatat transaksi dan pembayaran |
| FR-14 | Admin | Melihat ringkasan pendapatan dan transaksi |
| FR-15 | Admin | Melihat daftar barang yang sedang disewa |

## 3. Kebutuhan Nonfungsional

Kebutuhan berikut merupakan target kualitas yang disarankan:
- **Usability:** antarmuka mudah dipahami oleh pelanggan dan pengurus.
- **Security:** akses ke fungsi administrasi dibatasi untuk pengguna berwenang.
- **Data integrity:** data booking, inventaris, dan transaksi harus konsisten.
- **Availability:** informasi katalog dapat diakses melalui website ketika layanan tersedia.
- **Maintainability:** struktur aplikasi dan dokumentasi memudahkan pemeliharaan.
- **Responsiveness:** tampilan dapat digunakan pada desktop maupun perangkat mobile.

## 4. Kebutuhan Data

Data yang disarankan untuk dikelola sistem:
- Data barang: ID, nama, kategori, deskripsi, foto, ukuran atau spesifikasi, harga, jumlah, dan kondisi.
- Data pelanggan: ID pelanggan, nama, kontak, dan riwayat penyewaan sesuai kebutuhan.
- Data booking: ID booking, pelanggan, barang, tanggal mulai, tanggal kembali, dan status.
- Data transaksi: ID transaksi, booking terkait, nominal, tanggal, dan status pembayaran.
- Data pengembalian: tanggal kembali aktual dan kondisi barang.
- Data perawatan: barang, catatan kondisi, tindakan, dan tanggal perawatan.

Field final harus mengikuti rancangan database dan implementasi aplikasi.

## 5. Status yang Disarankan

### Booking
- `Pending`
- `Approved`
- `Rejected`
- `Cancelled`

### Rental
- `Upcoming`
- `Ongoing`
- `Returned`
- `Overdue`

### Item Condition
- `Available`
- `Rented`
- `Damaged`
- `Maintenance`

Status ini merupakan rekomendasi desain. Gunakan hanya status yang benar-benar didukung oleh aplikasi.

## 6. Catatan Validasi

Sebelum dinyatakan final, setiap kebutuhan harus diperiksa terhadap source code dan antarmuka aplikasi. Jangan mencantumkan fitur sebagai fitur yang sudah berjalan apabila masih berupa rencana.
