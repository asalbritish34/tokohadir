export type UserRole = "owner" | "staff";

export interface Store {
  id: string;
  name: string;
  address: string | null;
  latitude: number;
  longitude: number;
  geofence_radius_m: number;
  theme_preset?: string;
  telegram_bot_token?: string | null;
  telegram_chat_id?: string | null;
  is_active: boolean;
}

export interface Shift {
  id: string;
  store_id: string;
  name: string;
  start_time: string;
  end_time: string;
  late_tolerance_min: number;
}

export interface UserProfile {
  id: string;
  store_id: string;
  shift_id: string | null;
  full_name: string;
  role: UserRole;
  job_title: string | null;
  phone_number: string;
  email: string | null;
  bound_device_id: string | null;
  daily_rate?: number;
  late_penalty?: number;
  is_active: boolean;
}

export interface AttendanceLog {
  id: string;
  store_id: string;
  user_id: string;
  attendance_date: string;
  clock_in_at: string;
  clock_out_at: string | null;
  clock_in_lat: number;
  clock_in_lng: number;
  distance_meters: number;
  worked_minutes?: number;
  overtime_minutes?: number;
  selfie_photo_url: string;
  status: "hadir" | "terlambat";
}

export interface LeaveRequest {
  id: string;
  store_id: string;
  user_id: string;
  leave_type: "sakit" | "izin";
  start_date: string;
  end_date: string;
  reason: string;
  attachment_url: string | null;
  status: "pending" | "approved" | "rejected";
  created_at: string;
}
