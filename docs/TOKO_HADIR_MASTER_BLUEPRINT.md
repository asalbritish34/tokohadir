# Master Blueprint Pengembangan Aplikasi — TokoHadir
**Dokumen Terpadu: Spesifikasi UI/UX, Arsitektur Database, Geofencing & PRD (Siap Eksekusi Agent)**

| Informasi Proyek | Detail |
| :--- | :--- |
| **Nama Aplikasi** | TokoHadir (Aplikasi Absensi Toko Berbasis Lokasi & Pemantauan Realtime) |
| **Struktur Folder Target** | `docs/TOKO_HADIR_MASTER_BLUEPRINT.md` (Master Prompt & Spec) |
| **Platform** | Android App / Mobile Web PWA (Karyawan) & Responsive Web Dashboard (Pemilik Toko) |
| **Stack Rekomendasi** | Next.js / React + Tailwind CSS (Web), Flutter / React Native (Android), Supabase (PostgreSQL + Realtime + Storage) |

---

## Struktur Direktori Proyek yang Direkomendasikan

Gunakan struktur folder berikut sebagai panduan saat mengeksekusi proyek di Antigravity atau Hermes:

```text
tokohadir/
├── docs/
│   └── TOKO_HADIR_MASTER_BLUEPRINT.md   # Dokumen spesifikasi utama ini
├── prototype/
│   └── index.html                       # Referensi visual & interaksi UI/UX
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql       # Skema database PostgreSQL & RLS
├── web-owner/                           # Dashboard Web Pemilik Toko (Next.js / React)
└── mobile-staff/                        # Aplikasi Android Karyawan (Flutter / React Native)
```

---

# BAGIAN 1: SISTEM DESAIN & SPESIFIKASI UI/UX

## 1.1 Palet Warna & Tipografi (Soft Dark Mode — Anti-Silau)
Desain dirancang menggunakan *Soft Dark Mode* agar tidak menyilaukan mata karyawan saat membuka aplikasi di pagi hari maupun di dalam pencahayaan toko, dengan gradasi modern yang elegan:

* **Latar Belakang Utama:** `#070B14` hingga `#0F172A` (*Deep Slate* dengan aksen *mesh gradient* lembut emerald-cyan dan pola grid tipis).
* **Permukaan Kartu (*Glass Card*):** `rgba(30, 41, 59, 0.72)` dengan `backdrop-filter: blur(16px)` dan *border* halus `rgba(148, 163, 184, 0.15)`.
* **Warna Aksen Utama (Hadir / Valid):** Gradasi `#34D399` (*Emerald*) $\rightarrow$ `#14B8A6` (*Teal*) $\rightarrow$ `#22D3EE` (*Cyan*).
* **Warna Aksen Peringatan (Izin / Pemilik Toko):** Gradasi `#FBBF24` (*Amber*) $\rightarrow$ `#F97316` (*Orange*).
* **Tipografi:**
  * *Heading & Angka KPI:* **Plus Jakarta Sans** (`700` / `800` Bold/ExtraBold).
  * *Body & Data Tabel:* **Inter** (`400` / `500` / `600`).

## 1.2 Alur Layar Pengguna (User Flow)

### A. Alur Menu Awal & Otentikasi (Pre-Login)
1. **Splash Screen (1,5 Detik):**
   * Menampilkan logo **TokoHadir** dengan efek pendar cahaya *emerald-cyan*.
   * Siluet gedung bertingkat modern di bagian latar bawah (diposisikan di atas kotak status *frosted glass* agar tidak menutupi teks proses *"Memeriksa sesi & izin lokasi GPS..."*).
   * Mengecek token sesi aktif dan izin GPS secara otomatis.
2. **Gerbang Pemilihan Peran (Role Selection):**
   * Menampilkan identitas toko (*Nama Toko*, *Cabang*, dan *Radius Aktif*).
   * Dua kartu pilihan akses: **Masuk sebagai Karyawan** dan **Masuk sebagai Pemilik Toko**.
3. **Layar Login:**
   * **Karyawan:** Memilih akun / memasukkan Nomor HP + **Keypad PIN 6-Digit** besar dengan indikator **Perangkat Terikat (*Device Binding*)**.
   * **Pemilik Toko:** Input **Email / Nomor HP** + **Kata Sandi** dengan tombol tampilkan/sembunyikan sandi.

### B. Layar Aplikasi Karyawan (Mobile Android / PWA)
1. **Tab Absen (Halaman Utama):**
   * Sapaan personal nama karyawan, jabatan, dan jam *shift*.
   * **Kartu Jam Digital Realtime** (`HH:MM:SS`) beserta nama cabang toko.
   * **Kartu Radar Geofencing:**
     * *Dalam Radius Toko:* Bingkai hijau menyala, animasi gelombang radar ganda, status **"Lokasi Terverifikasi — Dalam Area Toko (Xm)"**.
     * *Di Luar Radius Toko:* Bingkai amber redup, status **"Di Luar Jangkauan — Di Luar Area Toko (Xm)"**, dan tombol absen otomatis terkunci.
   * **Tombol Hero CTA:** Tombol bulat besar bergradasi **"Absen Masuk — Ketuk & Selfie"**.
   * **Modal Kamera Selfie Langsung:** Membuka kamera depan (*live capture* tanpa galeri) dengan panduan oval wajah, *watermark* jarak GPS & waktu server, serta tombol **"Ambil Foto & Kirim Absen"** di bagian bawah layar.
   * **Tombol Sekunder:** **"Ajukan Izin / Sakit"** yang membuka *bottom sheet* pilihan kategori (*Sakit* / *Izin Keperluan*), alasan, dan lampiran foto surat dokter.
2. **Tab Riwayat:**
   * Ringkasan bulanan (*Hadir*, *Izin/Sakit*, *Alpa*) dan daftar riwayat kehadiran harian.

### C. Layar Dashboard Web Pemilik Toko (Live Monitoring)
1. **Header & Waktu Server:** Judul dashboard, tanggal hari ini, dan jam server *realtime*.
2. **4 Kartu KPI Realtime:** **Total Karyawan**, **Sudah Hadir**, **Izin / Sakit** (dengan jumlah menunggu persetujuan), dan **Belum Absen**.
3. **Daftar Status Kehadiran Karyawan:**
   * Filter cepat: `Semua` | `Hadir` | `Izin` | `Belum`.
   * Setiap baris karyawan yang berstatus **Hadir** menampilkan **thumbnail foto selfie absensi asli** langsung di kotak sebelah kiri nama (dengan tanda centang hijau), yang dapat diklik untuk membuka modal foto ukuran penuh beserta detail waktu dan jarak GPS.
4. **Panel Kanan:**
   * **Pengajuan Izin Masuk:** Kartu notifikasi izin/sakit lengkap dengan tombol **"Setujui"** dan **"Tolak"**.
   * **Pengaturan Radius Geofencing Toko:** Pratinjau peta mini dengan lingkaran radius dinamis dan *slider* pengatur jarak (`10m` – `100m`).
   * **Grafik Tren Kehadiran Mingguan:** Grafik batang 7 hari terakhir yang diperbarui otomatis saat kehadiran hari ini bertambah.

---

# BAGIAN 2: ARSITEKTUR DATABASE & TEKNIS GEOFENCING

## 2.1 Skema SQL Lengkap (PostgreSQL / Supabase)

```sql
-- Aktifkan ekstensi UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabel Toko & Koordinat Pusat Geofencing
CREATE TABLE stores (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name VARCHAR(120) NOT NULL,
  address TEXT,
  latitude DECIMAL(10, 8) NOT NULL,
  longitude DECIMAL(11, 8) NOT NULL,
  geofence_radius_m INTEGER NOT NULL DEFAULT 30 CHECK (geofence_radius_m BETWEEN 10 AND 500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Tabel Jadwal Shift
CREATE TABLE shifts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  late_tolerance_min INTEGER NOT NULL DEFAULT 15,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Pengguna (Pemilik Toko & Karyawan)
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  shift_id UUID REFERENCES shifts(id) ON DELETE SET NULL,
  full_name VARCHAR(100) NOT NULL,
  role VARCHAR(20) NOT NULL CHECK (role IN ('owner', 'staff')),
  job_title VARCHAR(60),
  phone_number VARCHAR(20) UNIQUE NOT NULL,
  email VARCHAR(120) UNIQUE,
  pin_hash TEXT,
  password_hash TEXT,
  bound_device_id VARCHAR(255),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 4. Tabel Log Kehadiran Harian
CREATE TABLE attendance_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  attendance_date DATE NOT NULL DEFAULT CURRENT_DATE,
  clock_in_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  clock_out_at TIMESTAMPTZ,
  clock_in_lat DECIMAL(10, 8) NOT NULL,
  clock_in_lng DECIMAL(11, 8) NOT NULL,
  distance_meters INTEGER NOT NULL,
  selfie_photo_url TEXT NOT NULL,
  status VARCHAR(20) NOT NULL CHECK (status IN ('hadir', 'terlambat')),
  is_mock_location BOOLEAN NOT NULL DEFAULT FALSE,
  device_info JSONB,
  UNIQUE (user_id, attendance_date)
);

-- 5. Tabel Pengajuan Izin & Sakit
CREATE TABLE leave_requests (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  leave_type VARCHAR(30) NOT NULL CHECK (leave_type IN ('sakit', 'izin')),
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  reason TEXT NOT NULL,
  attachment_url TEXT,
  status VARCHAR(20) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  reviewed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Indeks untuk mempercepat query dashboard realtime
CREATE INDEX idx_attendance_store_date ON attendance_logs(store_id, attendance_date);
CREATE INDEX idx_leave_store_status ON leave_requests(store_id, status);
```

## 2.2 Logika Validasi Geofencing (Rumus Haversine)
Validasi lokasi wajib dilakukan di **Backend (Server-Side)** sebelum menyimpan log kehadiran menggunakan rumus Haversine:

$$
d = 2R \cdot \arcsin\left(\sqrt{\sin^2\left(\frac{\Delta\phi}{2}\right) + \cos(\phi_1)\cos(\phi_2)\sin^2\left(\frac{\Delta\lambda}{2}\right)}\right)
$$

* $R = 6.371.000\text{ meter}$ (jari-jari bumi).
* $(\phi_1, \lambda_1)$ = koordinat titik pusat toko (`stores.latitude`, `stores.longitude`).
* $(\phi_2, \lambda_2)$ = koordinat perangkat karyawan (`clock_in_lat`, `clock_in_lng`).
* **Syarat Sah:** $d \le \text{stores.geofence\_radius\_m}$.

## 2.3 Keamanan 4 Lapis Anti-Kecurangan
1. **Deteksi Mock Location (Android Native):** Memeriksa `location.isFromMockProvider()` / `location.isMock()`. Jika `true`, blokir absensi.
2. **Validasi Akurasi GPS:** Tolak pengiriman koordinat jika akurasi GPS lebih buruk dari `35 meter` (`accuracy > 35`).
3. **Kamera Langsung (*Live Capture Only*):** Nonaktifkan pemilihan foto dari galeri HP; foto langsung dikompresi ($\le 300\text{ KB}$) dan diunggah ke Storage dengan stempel waktu server.
4. **Device Binding:** Mengunci `bound_device_id` saat login pertama karyawan agar akun tidak bisa digunakan di HP rekan kerja.

---

# BAGIAN 3: PRODUCT REQUIREMENTS DOCUMENT (PRD) & KRITERIA PENERIMAAN

## 3.1 Ringkasan User Stories (MVP)
* **US-01 & US-02 (Otentikasi Karyawan):** Karyawan membuka aplikasi $\rightarrow$ *Splash Screen* $\rightarrow$ pilih peran Karyawan $\rightarrow$ login cepat dengan Nomor HP + PIN 6-digit (*Device Binding*).
* **US-03 (Otentikasi Pemilik):** Pemilik toko masuk via web/mobile menggunakan Email/No. HP + Kata Sandi.
* **US-04 s/d US-06 (Absen Geofencing & Selfie):** Karyawan melihat status radar lokasi secara *realtime*. Jika berada di dalam radius toko, tombol **Absen Masuk** aktif dan membuka kamera depan untuk mengambil *selfie* sebelum mengirim absensi.
* **US-07 & US-08 (Alur Izin & Persetujuan):** Karyawan mengajukan izin/sakit beserta bukti foto dari HP; pengajuan langsung muncul di panel pemilik toko untuk disetujui atau ditolak.
* **US-09 s/d US-11 (Dashboard Pemilik Realtime):** Pemilik toko memantau 4 kartu KPI, melihat daftar status karyawan beserta *thumbnail* foto *selfie* yang dapat diperbesar, dan mengatur batas radius toko (`10m`–`100m`) lewat *slider*.

## 3.2 Kriteria Penerimaan Teknis (Acceptance Criteria)
1. **Latensi Realtime $\le 2$ Detik:** Setiap event `INSERT` pada `attendance_logs` maupun `leave_requests` otomatis memperbarui tampilan Dashboard Pemilik Toko melalui WebSocket tanpa *reload* halaman.
2. **Keamanan Server-Side:** Perhitungan jarak Haversine dan pengecekan `bound_device_id` dieksekusi di *backend* (Edge Function / API Route).
3. **Kepatuhan Desain:** Seluruh komponen web dan mobile menerapkan tema *Soft Dark Mode* sesuai spesifikasi pada Bagian 1.

## 3.3 Roadmap Eksekusi
* **Minggu 1–2:** Setup database PostgreSQL, autentikasi PIN (*Device Binding*), dan login pemilik toko.
* **Minggu 3–4:** Implementasi GPS *geofencing* (Haversine), deteksi *Fake GPS*, dan modul kamera *selfie* langsung.
* **Minggu 5:** Dashboard Web Pemilik Toko dengan WebSocket *realtime*, tampilan foto kehadiran, persetujuan izin, dan *slider* radius toko.
* **Minggu 6:** Uji coba akurasi GPS langsung di lokasi toko fisik dan rilis produksi.