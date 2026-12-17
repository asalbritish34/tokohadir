"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Clock,
  FileText,
  LogOut,
  MapPin,
  ShieldAlert,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getThemePreset } from "@/lib/themes";
import { calculateHaversineMeters, getOrCreateDeviceId } from "@/lib/geofence";
import type { AttendanceLog, Store, UserProfile } from "@/types/database";

interface Props {
  user: UserProfile;
  store: Store;
  onLogout: () => void;
}

export default function StaffAttendanceView({ user, store, onLogout }: Props) {
  const [now, setNow] = useState<Date>(new Date());
  const [coords, setCoords] = useState<{ lat: number; lng: number; accuracy: number } | null>(
    null
  );
  const [gpsError, setGpsError] = useState<string | null>(null);
  const [distanceM, setDistanceM] = useState<number | null>(null);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "ok" | "err"; text: string } | null>(
    null
  );
  const [leaveType, setLeaveType] = useState<"izin" | "sakit">("izin");
  const [leaveReason, setLeaveReason] = useState("");
  const [todayLog, setTodayLog] = useState<AttendanceLog | null>(null);

  const loadTodayLog = async () => {
    if (!supabase) return;
    const today = new Date().toISOString().slice(0, 10);
    const { data } = await supabase
      .from("attendance_logs")
      .select("*")
      .eq("user_id", user.id)
      .eq("attendance_date", today)
      .maybeSingle();
    setTodayLog((data as AttendanceLog) ?? null);
  };

  const notifyOwner = (message: string) => {
    fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ storeId: store.id, message }),
    }).catch(() => {});
  };

  useEffect(() => {
    loadTodayLog();
  }, [user.id]);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!("geolocation" in navigator)) {
      setGpsError("Perangkat/browser tidak mendukung HTML5 Geolocation.");
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        const accuracy = Math.round(pos.coords.accuracy);
        setCoords({ lat, lng, accuracy });
        setGpsError(null);
        setDistanceM(
          calculateHaversineMeters(
            Number(store.latitude),
            Number(store.longitude),
            lat,
            lng
          )
        );
      },
      (err) => {
        setGpsError(`Gagal membaca GPS: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );

    return () => navigator.geolocation.clearWatch(watchId);
  }, [store.latitude, store.longitude]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOpen(false);
  };

  const openCamera = async () => {
    setFeedback(null);
    setCameraOpen(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user", width: { ideal: 720 }, height: { ideal: 960 } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
    } catch {
      setFeedback({
        type: "err",
        text: "Tidak dapat mengakses kamera depan. Pastikan izin kamera aktif.",
      });
      setCameraOpen(false);
    }
  };

  const captureAndSubmit = async () => {
    if (!videoRef.current || !coords || !supabase) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 480;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas context unavailable");

      ctx.drawImage(videoRef.current, 0, 0, canvas.width, canvas.height);

      // Watermark waktu & jarak GPS
      ctx.fillStyle = "rgba(7, 11, 20, 0.72)";
      ctx.fillRect(0, canvas.height - 54, canvas.width, 54);
      ctx.fillStyle = "#34D399";
      ctx.font = "bold 16px sans-serif";
      ctx.fillText(
        `TokoHadir • ${user.full_name} • ${distanceM ?? 0}m dari toko`,
        16,
        canvas.height - 28
      );
      ctx.fillStyle = "#CBD5E1";
      ctx.font = "13px sans-serif";
      ctx.fillText(
        `${new Date().toLocaleString("id-ID")} • Akurasi ±${coords.accuracy}m`,
        16,
        canvas.height - 10
      );

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.8)
      );
      if (!blob) throw new Error("Gagal memproses foto selfie.");

      const filePath = `${store.id}/${user.id}/${Date.now()}.jpg`;
      const { error: uploadErr } = await supabase.storage
        .from("selfies")
        .upload(filePath, blob, { contentType: "image/jpeg", upsert: false });

      if (uploadErr) throw uploadErr;

      const { data: pubData } = supabase.storage.from("selfies").getPublicUrl(filePath);

      const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_in", {
        p_user_id: user.id,
        p_lat: coords.lat,
        p_lng: coords.lng,
        p_accuracy: coords.accuracy,
        p_selfie_url: pubData.publicUrl,
        p_device_id: getOrCreateDeviceId(),
        p_device_info: { userAgent: navigator.userAgent },
      });

      if (rpcErr) throw rpcErr;
      if (!rpcRes?.ok) {
        setFeedback({ type: "err", text: rpcRes?.error || "Absensi ditolak server." });
      } else {
        setFeedback({
          type: "ok",
          text: `Absen berhasil tercatat! Jarak ${rpcRes.distance_meters}m (${rpcRes.status}).`,
        });
        loadTodayLog();
        notifyOwner(
          `📸 <b>Absen Masuk (${store.name})</b>\nNama: ${user.full_name}\nStatus: <b>${rpcRes.status}</b>\nJarak: ${rpcRes.distance_meters}m`
        );
      }
      stopCamera();
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim absen.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const submitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !leaveReason.trim()) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const today = new Date().toISOString().slice(0, 10);
      const { error } = await supabase.from("leave_requests").insert({
        store_id: store.id,
        user_id: user.id,
        leave_type: leaveType,
        start_date: today,
        end_date: today,
        reason: leaveReason.trim(),
      });
      if (error) throw error;
      setFeedback({ type: "ok", text: "Pengajuan izin/sakit berhasil dikirim ke pemilik toko." });
      notifyOwner(
        `📝 <b>Pengajuan ${leaveType.toUpperCase()} (${store.name})</b>\nNama: ${user.full_name}\nAlasan: ${leaveReason.trim()}`
      );
      setLeaveReason("");
      setLeaveOpen(false);
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal mengirim pengajuan izin.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    if (!coords || !supabase) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      const { data: rpcRes, error: rpcErr } = await supabase.rpc("submit_clock_out", {
        p_user_id: user.id,
        p_lat: coords.lat,
        p_lng: coords.lng,
        p_accuracy: coords.accuracy,
        p_device_id: getOrCreateDeviceId(),
      });
      if (rpcErr) throw rpcErr;
      if (!rpcRes?.ok) {
        setFeedback({ type: "err", text: rpcRes?.error || "Absen pulang ditolak." });
      } else {
        const jam = Math.floor((rpcRes.worked_minutes ?? 0) / 60);
        const mnt = (rpcRes.worked_minutes ?? 0) % 60;
        setFeedback({
          type: "ok",
          text: `Absen pulang tercatat! Total kerja: ${jam}j ${mnt}m (Lembur: ${rpcRes.overtime_minutes ?? 0}m).`,
        });
        loadTodayLog();
        notifyOwner(
          `🏠 <b>Absen Pulang (${store.name})</b>\nNama: ${user.full_name}\nTotal Kerja: ${jam}j ${mnt}m\nLembur: ${rpcRes.overtime_minutes ?? 0} menit`
        );
      }
    } catch (err) {
      setFeedback({
        type: "err",
        text: err instanceof Error ? err.message : "Gagal absen pulang.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const inRadius = distanceM !== null && distanceM <= store.geofence_radius_m;
  const activeTheme = getThemePreset(store.theme_preset);

  return (
    <div className="min-h-screen" style={{ background: activeTheme.bgStyle }}>
      <div className="mx-auto max-w-md px-4 py-6 space-y-5">
      <header className="flex items-center justify-between">
        <div>
          <p className="text-xs uppercase tracking-wider text-emerald-400 font-semibold">
            {store.name}
          </p>
          <h1 className="text-xl font-bold text-white">Halo, {user.full_name}</h1>
          <p className="text-xs text-slate-400">{user.job_title || "Karyawan Toko"}</p>
        </div>
        <button
          onClick={onLogout}
          className="glass-card rounded-xl p-2.5 text-slate-300 hover:text-white"
          title="Keluar"
        >
          <LogOut className="h-5 w-5" />
        </button>
      </header>

      <div className="glass-card rounded-2xl p-5 text-center space-y-1">
        <div className="inline-flex items-center gap-1.5 text-xs text-slate-400">
          <Clock className="h-3.5 w-3.5 text-cyan-400" />
          <span>Waktu Realtime</span>
        </div>
        <p className="text-4xl font-extrabold tracking-tight text-white">
          {now.toLocaleTimeString("id-ID", { hour12: false })}
        </p>
        <p className="text-xs text-slate-400">
          {now.toLocaleDateString("id-ID", {
            weekday: "long",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </p>
      </div>

      <div
        className={`rounded-2xl p-4 border transition-colors ${
          inRadius
            ? "bg-emerald-500/10 border-emerald-400/40"
            : "bg-amber-500/10 border-amber-400/30"
        }`}
      >
        <div className="flex items-start gap-3">
          {inRadius ? (
            <CheckCircle2 className="h-6 w-6 text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <ShieldAlert className="h-6 w-6 text-amber-400 shrink-0 mt-0.5" />
          )}
          <div className="space-y-1">
            <p className="font-semibold text-sm text-white">
              {gpsError
                ? "Menunggu Sinyal GPS"
                : inRadius
                ? `Lokasi Terverifikasi — Dalam Area Toko (${distanceM}m)`
                : `Di Luar Jangkauan (${distanceM ?? "-"}m / batas ${store.geofence_radius_m}m)`}
            </p>
            <p className="text-xs text-slate-300">
              {gpsError ||
                (coords
                  ? `Akurasi GPS: ±${coords.accuracy}m • Radius aktif: ${store.geofence_radius_m}m`
                  : "Mengambil koordinat perangkat...")}
            </p>
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-xl p-3 text-sm ${
            feedback.type === "ok"
              ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
              : "bg-rose-500/15 text-rose-300 border border-rose-500/30"
          }`}
        >
          {feedback.text}
        </div>
      )}

      <div className="space-y-3">
        {!todayLog ? (
          <button
            disabled={!inRadius || !supabase || submitting}
            onClick={openCamera}
            className="w-full rounded-2xl py-4 px-5 font-bold text-slate-950 bg-gradient-to-r from-emerald-400 via-teal-400 to-cyan-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 shadow-lg shadow-emerald-500/20"
          >
            <Camera className="h-5 w-5" />
            <span>Absen Masuk — Ketuk & Selfie</span>
          </button>
        ) : !todayLog.clock_out_at ? (
          <button
            disabled={!inRadius || !supabase || submitting}
            onClick={handleClockOut}
            className="w-full rounded-2xl py-4 px-5 font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-orange-400 disabled:opacity-40 disabled:cursor-not-allowed flex items-center justify-center gap-2.5 shadow-lg shadow-amber-500/20"
          >
            <LogOut className="h-5 w-5" />
            <span>Absen Pulang (Clock-Out)</span>
          </button>
        ) : (
          <div className="glass-card rounded-2xl p-4 text-center text-xs text-emerald-300 font-semibold">
            ✓ Absensi Hari Ini Selesai ({Math.floor((todayLog.worked_minutes ?? 0) / 60)}j{" "}
            {(todayLog.worked_minutes ?? 0) % 60}m kerja)
          </div>
        )}

        <button
          onClick={() => setLeaveOpen(true)}
          className="w-full glass-card rounded-2xl py-3.5 px-5 font-semibold text-slate-200 hover:bg-slate-800/80 flex items-center justify-center gap-2"
        >
          <FileText className="h-4 w-4 text-amber-400" />
          <span>Ajukan Izin / Sakit</span>
        </button>
      </div>

      {cameraOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="glass-card rounded-3xl max-w-sm w-full p-4 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white flex items-center gap-2">
                <MapPin className="h-4 w-4 text-emerald-400" />
                Selfie Absen Langsung
              </h2>
              <button onClick={stopCamera} className="text-slate-400 hover:text-white">
                <X className="h-5 w-5" />
              </button>
            </div>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full rounded-2xl bg-slate-900 aspect-[3/4] object-cover"
            />
            <button
              disabled={submitting}
              onClick={captureAndSubmit}
              className="w-full rounded-xl py-3 font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 disabled:opacity-50"
            >
              {submitting ? "Mengunggah & Memvalidasi..." : "Ambil Foto & Kirim Absen"}
            </button>
          </div>
        </div>
      )}

      {leaveOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <form
            onSubmit={submitLeave}
            className="glass-card rounded-3xl max-w-sm w-full p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white">Pengajuan Izin / Sakit</h2>
              <button
                type="button"
                onClick={() => setLeaveOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {(["izin", "sakit"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setLeaveType(t)}
                  className={`py-2 rounded-xl text-sm font-semibold capitalize border ${
                    leaveType === t
                      ? "bg-amber-500/20 border-amber-400 text-amber-300"
                      : "border-slate-700 text-slate-400"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
            <textarea
              required
              rows={3}
              value={leaveReason}
              onChange={(e) => setLeaveReason(e.target.value)}
              placeholder="Tuliskan alasan izin atau keterangan sakit..."
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 p-3 text-sm text-white focus:outline-none focus:border-emerald-400"
            />
            <button
              disabled={submitting}
              type="submit"
              className="w-full rounded-xl py-3 font-bold text-slate-950 bg-gradient-to-r from-amber-400 to-orange-400 disabled:opacity-50"
            >
              {submitting ? "Mengirim..." : "Kirim Pengajuan"}
            </button>
          </form>
        </div>
      )}
      </div>
    </div>
  );
}
