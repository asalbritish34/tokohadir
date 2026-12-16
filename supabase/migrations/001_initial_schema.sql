-- ============================================================================
-- TokoHadir Production Schema (PostgreSQL / Supabase)
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Tabel Toko & Koordinat Pusat Geofencing
CREATE TABLE IF NOT EXISTS stores (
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
CREATE TABLE IF NOT EXISTS shifts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  store_id UUID NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  name VARCHAR(60) NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  late_tolerance_min INTEGER NOT NULL DEFAULT 15,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Tabel Pengguna (Pemilik Toko & Karyawan)
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  auth_user_id UUID UNIQUE,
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
CREATE TABLE IF NOT EXISTS attendance_logs (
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
CREATE TABLE IF NOT EXISTS leave_requests (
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
CREATE INDEX IF NOT EXISTS idx_attendance_store_date ON attendance_logs(store_id, attendance_date);
CREATE INDEX IF NOT EXISTS idx_leave_store_status ON leave_requests(store_id, status);

-- ============================================================================
-- Fungsi Server-Side Haversine & Validasi Absensi
-- ============================================================================
CREATE OR REPLACE FUNCTION calculate_haversine_meters(
  lat1 DOUBLE PRECISION,
  lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION,
  lon2 DOUBLE PRECISION
)
RETURNS INTEGER
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  r CONSTANT DOUBLE PRECISION := 6371000;
  dlat DOUBLE PRECISION;
  dlon DOUBLE PRECISION;
  a DOUBLE PRECISION;
  c DOUBLE PRECISION;
BEGIN
  dlat := RADIANS(lat2 - lat1);
  dlon := RADIANS(lon2 - lon1);
  a := SIN(dlat / 2) * SIN(dlat / 2) +
       COS(RADIANS(lat1)) * COS(RADIANS(lat2)) *
       SIN(dlon / 2) * SIN(dlon / 2);
  c := 2 * ASIN(SQRT(a));
  RETURN ROUND(r * c)::INTEGER;
END;
$$;

-- RPC untuk Absen Masuk dengan validasi geofencing & device binding di server
CREATE OR REPLACE FUNCTION submit_clock_in(
  p_user_id UUID,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_accuracy DOUBLE PRECISION,
  p_selfie_url TEXT,
  p_device_id TEXT,
  p_device_info JSONB DEFAULT '{}'::JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_user users%ROWTYPE;
  v_store stores%ROWTYPE;
  v_shift shifts%ROWTYPE;
  v_distance INTEGER;
  v_status VARCHAR(20) := 'hadir';
  v_log_id UUID;
BEGIN
  IF p_accuracy > 35 THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Akurasi GPS terlalu rendah (> 35m). Mohon tunggu sinyal GPS stabil.');
  END IF;

  SELECT * INTO v_user FROM users WHERE id = p_user_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Akun karyawan tidak ditemukan atau nonaktif.');
  END IF;

  -- Device Binding check
  IF v_user.bound_device_id IS NOT NULL AND v_user.bound_device_id <> p_device_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Perangkat tidak cocok dengan Device ID yang terdaftar.');
  END IF;

  IF v_user.bound_device_id IS NULL AND p_device_id IS NOT NULL THEN
    UPDATE users SET bound_device_id = p_device_id WHERE id = v_user.id;
  END IF;

  SELECT * INTO v_store FROM stores WHERE id = v_user.store_id AND is_active = TRUE;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Data toko tidak ditemukan.');
  END IF;

  v_distance := calculate_haversine_meters(
    v_store.latitude::DOUBLE PRECISION,
    v_store.longitude::DOUBLE PRECISION,
    p_lat,
    p_lng
  );

  IF v_distance > v_store.geofence_radius_m THEN
    RETURN jsonb_build_object(
      'ok', false,
      'error', format('Di luar radius toko (%sm > batas %sm).', v_distance, v_store.geofence_radius_m),
      'distance_meters', v_distance
    );
  END IF;

  -- Cek keterlambatan berdasarkan shift
  IF v_user.shift_id IS NOT NULL THEN
    SELECT * INTO v_shift FROM shifts WHERE id = v_user.shift_id;
    IF FOUND AND (CURRENT_TIME > (v_shift.start_time + make_interval(mins => v_shift.late_tolerance_min))) THEN
      v_status := 'terlambat';
    END IF;
  END IF;

  INSERT INTO attendance_logs (
    store_id, user_id, attendance_date, clock_in_lat, clock_in_lng,
    distance_meters, selfie_photo_url, status, is_mock_location, device_info
  )
  VALUES (
    v_store.id, v_user.id, CURRENT_DATE, p_lat, p_lng,
    v_distance, p_selfie_url, v_status, FALSE, p_device_info
  )
  RETURNING id INTO v_log_id;

  RETURN jsonb_build_object(
    'ok', true,
    'attendance_id', v_log_id,
    'distance_meters', v_distance,
    'status', v_status
  );
EXCEPTION
  WHEN unique_violation THEN
    RETURN jsonb_build_object('ok', false, 'error', 'Anda sudah melakukan absen masuk hari ini.');
END;
$$;

-- Aktifkan Realtime pada tabel utama
ALTER PUBLICATION supabase_realtime ADD TABLE attendance_logs;
ALTER PUBLICATION supabase_realtime ADD TABLE leave_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE stores;

-- ============================================================================
-- Storage Buckets untuk Foto Selfie & Lampiran Izin
-- ============================================================================
INSERT INTO storage.buckets (id, name, public)
VALUES ('selfies', 'selfies', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('leave-attachments', 'leave-attachments', true)
ON CONFLICT (id) DO NOTHING;

-- ============================================================================
-- Data Awal (Seed) untuk Pengujian TokoHadir
-- ============================================================================
INSERT INTO stores (id, name, address, latitude, longitude, geofence_radius_m)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Toko Maju Jaya',
  'Jl. Sudirman No. 45, Jakarta Pusat',
  -6.20876340,
  106.84559900,
  30
) ON CONFLICT (id) DO NOTHING;

INSERT INTO shifts (id, store_id, name, start_time, end_time, late_tolerance_min)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'Shift Pagi',
  '08:00:00',
  '17:00:00',
  15
) ON CONFLICT (id) DO NOTHING;
