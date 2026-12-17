# Buku Panduan Pemasangan TokoHadir untuk Toko Baru
*(Bahasa Sederhana — Tanpa Coding, Tanpa Beli Server, Cukup HP & Internet)*

---

## Ringkasan Cepat: Apa Saja yang Dibutuhkan?
Untuk memasang **TokoHadir** di toko baru, Anda **tidak perlu instal apa-apa di komputer server**. Cukup siapkan 2 hal ini saja:
1. **Link Website Pemilik Toko:** `https://tokohadir.vercel.app/`
2. **File Aplikasi Android Karyawan:** `tokohadir-staff.apk`

> **Penting:** Link dan file APK di atas **sama untuk semua toko**. Setiap toko yang didaftarkan akan punya akun dan data sendiri-sendiri (tidak tercampur dengan toko lain).

---

## BAGIAN 1: Untuk Pemilik Toko (Daftar & Atur Toko — 2 Menit)
*Lakukan langkah ini **saat Anda sedang berada di dalam toko** agar titik GPS-nya langsung akurat.*

### Langkah 1: Buka Panel Setup Pengembang (Khusus Anda)
1. Buka Google Chrome di **HP** atau **Laptop/PC** Anda.
2. Ketik alamat: **`https://tokohadir.vercel.app/admin`** *(halaman ini khusus pengembang; pemilik toko hanya melihat menu login di halaman utama)*.

### Langkah 2: Daftarkan Toko Baru
1. Masukkan **Kode Akses Pengembang** (default: **`TOKO-ADMIN-2026`**).
2. Isi data toko klien:
   - **Nama Toko:** contoh `Toko Berkah Jaya`
   - **Alamat Toko:** contoh `Jl. Merdeka No. 12`
   - **Koordinat GPS Toko:** klik tulisan hijau **`GPS Saat Ini`** *(izinkan akses lokasi jika browser bertanya)*. Angka Latitude & Longitude akan terisi otomatis!
3. Isi data Pemilik Toko:
   - **Nama Pemilik Toko**
   - **Email Pemilik** *(dipakai pemilik untuk login di `https://tokohadir.vercel.app/`)*
   - **Nomor HP Pemilik** *(harus unik / belum pernah dipakai di toko lain)*
   - **Kata Sandi Pemilik** *(serahkan email & kata sandi ini ke pemilik toko)*
4. Klik tombol **`Aktifkan Toko Baru`**.
5. Setelah aktif, pemilik toko login di **`https://tokohadir.vercel.app/`** $\rightarrow$ **`Masuk sebagai Pemilik Toko`**.

---

## BAGIAN 2: Memasukkan Daftar Karyawan (1 Menit)
Ada 2 cara memasukkan karyawan (pilih yang paling nyaman):

### Cara A: Tambah Satu per Satu (Jika karyawan sedikit)
1. Di pojok kanan atas Dashboard Pemilik, klik **`+ Tambah Karyawan`**.
2. Isi **Nama Lengkap**, **Jabatan** (misal: Kasir), **Nomor HP**, dan **PIN 6 Digit** (misal: `123456`).
3. Klik **`Simpan Karyawan`**.

### Cara B: Import Sekaligus dari Excel / CSV (Jika karyawan banyak)
1. Di panel kanan bagian **Import Karyawan & Export Bulanan**, klik **`Template CSV`**.
2. Buka file `Template_Karyawan_TokoHadir.csv` tersebut di **Microsoft Excel** atau **Google Sheets**.
3. Isi daftar karyawan Anda (Nama, Jabatan, Nomor HP, PIN 6 Digit), lalu **Save**.
4. Kembali ke Dashboard Pemilik, klik **`Import CSV`**, lalu pilih file yang baru Anda simpan.
5. Semua karyawan otomatis masuk sekaligus!

---

## BAGIAN 3: Pasang Aplikasi di HP Karyawan (1 Menit per HP)
1. Kirim file **`tokohadir-staff.apk`** ke HP Android masing-masing karyawan (bisa lewat WhatsApp atau kabel USB).
2. Di HP karyawan, ketuk file `tokohadir-staff.apk` untuk menginstal.
   - *Jika muncul peringatan "Demi keamanan, ponsel tidak diizinkan menginstal aplikasi tidak dikenal", ketuk **Setelan / Izinkan dari sumber ini**, lalu lanjutkan **Instal**.*
3. Buka aplikasi **TokoHadir** yang sudah terinstal di HP karyawan.
4. Pilih **`Masuk sebagai Karyawan`**.
5. Masukkan **Nomor HP** dan **PIN 6 Digit** yang sudah Anda daftarkan di Bagian 2, lalu ketuk **`Masuk Sekarang`**.
6. Izinkan akses **Lokasi (GPS)** dan **Kamera** saat aplikasi meminta izin.

> **Catatan Keamanan (Anti Titip Absen):**  
> Saat karyawan pertama kali absen, akun mereka otomatis **terkunci ke HP tersebut** (*Device Binding*). Jika suatu hari karyawan ganti HP, Pemilik Toko cukup klik ikon **Reset (panah melingkar)** di samping nama karyawan pada Dashboard Pemilik.

---

## BAGIAN 4: Pasang Shortcut di HP Pemilik (Agar Mudah Pantau dari Mana Saja)
Supaya Pemilik Toko bisa memantau kehadiran karyawan langsung dari layar utama HP seperti aplikasi asli:

- **Jika pakai Android (Chrome):**
  1. Buka `https://tokohadir.vercel.app/` di **Google Chrome**.
  2. Ketuk ikon **titik tiga (`⋮`)** di pojok kanan atas.
  3. Pilih **Tambahkan ke Layar utama** (*Add to Home screen*) $\rightarrow$ **Instal / Tambahkan**.
- **Jika pakai iPhone (Safari):**
  1. Buka `https://tokohadir.vercel.app/` di **Safari**.
  2. Ketuk ikon **Bagikan** (kotak dengan panah ke atas) di bawah.
  3. Pilih **Tambah ke Layar Utama** (*Add to Home Screen*) $\rightarrow$ **Tambah**.

---

## BAGIAN 5: Cara Pakai Sehari-Hari untuk Pemilik Toko
- **Pantau Kehadiran:** Buka `https://tokohadir.vercel.app/` dari HP/PC, login sebagai **Pemilik Toko** dengan Email & Kata Sandi Anda. Foto selfie karyawan yang baru absen akan langsung muncul otomatis tanpa perlu refresh.
- **Perbesar Foto Selfie:** Ketuk kotak foto kecil di sebelah nama karyawan untuk melihat foto ukuran penuh beserta jam masuk dan jarak GPS.
- **Atur Batas Jarak Toko:** Geser slider **Radius Toleransi Absen** (`10m` – `100m`) di panel kanan jika jarak absen dirasa terlalu ketat atau terlalu longgar.
- **Setujui Izin / Sakit:** Jika ada karyawan mengajukan izin/sakit, notifikasinya muncul di panel **Pengajuan Izin Masuk** — tinggal klik **Setujui** atau **Tolak**.
- **Ambil Laporan Bulanan (Excel):** Di panel **Import Karyawan & Export Bulanan**, pilih **Bulan & Tahun**, lalu klik **`Export`** untuk mengunduh laporan absensi 1 bulan penuh dalam format `.csv` (langsung rapi dibuka di Excel).
