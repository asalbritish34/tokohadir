"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  Check,
  Clock,
  Crosshair,
  Download,
  LogOut,
  MapPin,
  Plus,
  Radio,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Users,
  X,
} from "lucide-react";
import { supabase } from "@/lib/supabase";
import { getThemePreset, STORE_THEMES, type ThemePresetId } from "@/lib/themes";
import { downloadCsvFile, parseStaffCsv } from "@/lib/csv";
import type {
  AttendanceLog,
  LeaveRequest,
  Shift,
  Store,
  UserProfile,
} from "@/types/database";

interface Props {
  owner: UserProfile;
  store: Store;
  onLogout: () => void;
}

export default function OwnerDashboardView({ owner, store, onLogout }: Props) {
  const [staffList, setStaffList] = useState<UserProfile[]>([]);
  const [shifts, setShifts] = useState<Shift[]>([]);
  const [logs, setLogs] = useState<AttendanceLog[]>([]);
  const [leaves, setLeaves] = useState<LeaveRequest[]>([]);
  const [radius, setRadius] = useState<number>(store.geofence_radius_m);
  const [themeId, setThemeId] = useState<ThemePresetId>(
    getThemePreset(store.theme_preset).id
  );
  const [filter, setFilter] = useState<"all" | "hadir" | "izin" | "belum">("all");
  const [previewPhoto, setPreviewPhoto] = useState<{
    name: string;
    url: string;
    detail: string;
  } | null>(null);

  // Pengaturan Lokasi Toko Asli (Poin 1)
  const [storeName, setStoreName] = useState(store.name);
  const [storeAddress, setStoreAddress] = useState(store.address ?? "");
  const [storeLat, setStoreLat] = useState(String(store.latitude));
  const [storeLng, setStoreLng] = useState(String(store.longitude));
  const [storeMsg, setStoreMsg] = useState<string | null>(null);
  const [savingStore, setSavingStore] = useState(false);

  // Kelola Karyawan Asli (Poin 2)
  const [addStaffOpen, setAddStaffOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newJob, setNewJob] = useState("");
  const [newPhone, setNewPhone] = useState("");
  const [newPin, setNewPin] = useState("");
  const [newShiftId, setNewShiftId] = useState("");
  const [newDailyRate, setNewDailyRate] = useState("100000");
  const [newLatePenalty, setNewLatePenalty] = useState("15000");
  const [staffError, setStaffError] = useState<string | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  // Kelola Shift (Poin 2)
  const [shiftName, setShiftName] = useState("");
  const [shiftStart, setShiftStart] = useState("08:00");
  const [shiftEnd, setShiftEnd] = useState("17:00");
  const [shiftTol, setShiftTol] = useState("15");

  // Notifikasi Telegram (Poin 4)
  const [tgToken, setTgToken] = useState(store.telegram_bot_token ?? "");
  const [tgChatId, setTgChatId] = useState(store.telegram_chat_id ?? "");
  const [tgMsg, setTgMsg] = useState<string | null>(null);

  // Import Karyawan & Export Absensi Bulanan (CSV)
  const [exportMonth, setExportMonth] = useState(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [csvMsg, setCsvMsg] = useState<string | null>(null);
  const [csvBusy, setCsvBusy] = useState(false);

  const loadData = useCallback(async () => {
    if (!supabase) return;
    const today = new Date().toISOString().slice(0, 10);

    const [{ data: usersData }, { data: logsData }, { data: leavesData }, { data: shiftsData }] =
      await Promise.all([
        supabase
          .from("users")
          .select("*")
          .eq("store_id", store.id)
          .eq("role", "staff")
          .eq("is_active", true)
          .order("full_name", { ascending: true }),
        supabase
          .from("attendance_logs")
          .select("*")
          .eq("store_id", store.id)
          .eq("attendance_date", today),
        supabase
          .from("leave_requests")
          .select("*")
          .eq("store_id", store.id)
          .order("created_at", { ascending: false })
          .limit(20),
        supabase
          .from("shifts")
          .select("*")
          .eq("store_id", store.id)
          .order("start_time", { ascending: true }),
      ]);

    if (usersData) setStaffList(usersData as UserProfile[]);
    if (logsData) setLogs(logsData as AttendanceLog[]);
    if (leavesData) setLeaves(leavesData as LeaveRequest[]);
    if (shiftsData) {
      setShifts(shiftsData as Shift[]);
      if (!newShiftId && shiftsData[0]) setNewShiftId(shiftsData[0].id);
    }
  }, [store.id]);

  useEffect(() => {
    loadData();
    if (!supabase) return;

    const channel = supabase
      .channel(`owner-live-${store.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "attendance_logs", filter: `store_id=eq.${store.id}` },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "leave_requests", filter: `store_id=eq.${store.id}` },
        () => loadData()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "users", filter: `store_id=eq.${store.id}` },
        () => loadData()
      )
      .subscribe();

    return () => {
      supabase?.removeChannel(channel);
    };
  }, [loadData, store.id]);

  const updateRadius = async (nextRadius: number) => {
    setRadius(nextRadius);
    if (!supabase) return;
    await supabase
      .from("stores")
      .update({ geofence_radius_m: nextRadius })
      .eq("id", store.id);
  };

  const updateTheme = async (nextTheme: ThemePresetId) => {
    setThemeId(nextTheme);
    if (!supabase) return;
    await supabase
      .from("stores")
      .update({ theme_preset: nextTheme })
      .eq("id", store.id);
  };

  const useCurrentGpsForStore = () => {
    if (!("geolocation" in navigator)) {
      setStoreMsg("Browser tidak mendukung GPS.");
      return;
    }
    setStoreMsg("Mengambil koordinat GPS saat ini...");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setStoreLat(pos.coords.latitude.toFixed(8));
        setStoreLng(pos.coords.longitude.toFixed(8));
        setStoreMsg(`Koordinat diambil (akurasi ±${Math.round(pos.coords.accuracy)}m). Klik Simpan untuk menerapkan.`);
      },
      (err) => {
        setStoreMsg(`Gagal mengambil GPS: ${err.message || "Pastikan izin lokasi aktif."}`);
      },
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const saveStoreLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const latNum = Number(storeLat);
    const lngNum = Number(storeLng);
    if (Number.isNaN(latNum) || Number.isNaN(lngNum)) {
      setStoreMsg("Latitude / Longitude harus berupa angka desimal yang valid.");
      return;
    }
    setSavingStore(true);
    setStoreMsg(null);
    const { error } = await supabase
      .from("stores")
      .update({
        name: storeName.trim() || store.name,
        address: storeAddress.trim() || null,
        latitude: latNum,
        longitude: lngNum,
      })
      .eq("id", store.id);

    setSavingStore(false);
    setStoreMsg(error ? `Gagal menyimpan: ${error.message}` : "Lokasi & profil toko berhasil disimpan ke Supabase.");
  };

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (newPin.trim().length !== 6 || !/^\d{6}$/.test(newPin.trim())) {
      setStaffError("PIN wajib berupa 6 digit angka.");
      return;
    }
    setSavingStaff(true);
    setStaffError(null);
    const { error } = await supabase.from("users").insert({
      store_id: store.id,
      shift_id: newShiftId || null,
      full_name: newName.trim(),
      job_title: newJob.trim() || "Staf Toko",
      phone_number: newPhone.trim(),
      pin_hash: newPin.trim(),
      daily_rate: Number(newDailyRate) || 0,
      late_penalty: Number(newLatePenalty) || 0,
      role: "staff",
      is_active: true,
    });
    setSavingStaff(false);
    if (error) {
      setStaffError(error.message);
      return;
    }
    setNewName("");
    setNewJob("");
    setNewPhone("");
    setNewPin("");
    setAddStaffOpen(false);
    loadData();
  };

  const resetDeviceBinding = async (staffId: string) => {
    if (!supabase) return;
    await supabase.from("users").update({ bound_device_id: null }).eq("id", staffId);
    loadData();
  };

  const deactivateStaff = async (staffId: string) => {
    if (!supabase) return;
    await supabase.from("users").update({ is_active: false }).eq("id", staffId);
    loadData();
  };

  const downloadStaffTemplate = () => {
    downloadCsvFile(
      "Template_Karyawan_TokoHadir.csv",
      ["Nama Lengkap", "Jabatan", "Nomor HP", "PIN 6 Digit"],
      [
        ["Andi Wijaya", "Kasir", "08123450001", "123456"],
        ["Rina Sari", "Pramuniaga", "08123450002", "654321"],
      ]
    );
  };

  const handleImportStaffCsv = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file || !supabase) return;
    setCsvBusy(true);
    setCsvMsg(null);
    try {
      const text = await file.text();
      const { rows, errors } = parseStaffCsv(text);
      if (errors.length > 0) {
        setCsvMsg(`Gagal import: ${errors[0]}`);
        return;
      }
      if (rows.length === 0) {
        setCsvMsg("Tidak ada baris karyawan valid pada file CSV.");
        return;
      }

      const payload = rows.map((r) => ({
        store_id: store.id,
        full_name: r.full_name,
        job_title: r.job_title,
        phone_number: r.phone_number,
        pin_hash: r.pin_hash,
        role: "staff",
        is_active: true,
      }));

      const { error } = await supabase
        .from("users")
        .upsert(payload, { onConflict: "phone_number" });
      if (error) throw error;

      setCsvMsg(`Berhasil mengimpor ${rows.length} data karyawan ke database.`);
      loadData();
    } catch (err) {
      setCsvMsg(
        err instanceof Error ? `Gagal import: ${err.message}` : "Gagal import CSV."
      );
    } finally {
      setCsvBusy(false);
    }
  };

  const handleExportMonthlyCsv = async () => {
    if (!supabase || !exportMonth) return;
    setCsvBusy(true);
    setCsvMsg(null);
    try {
      const [yearStr, monthStr] = exportMonth.split("-");
      const year = Number(yearStr);
      const month = Number(monthStr);
      const lastDay = new Date(year, month, 0).getDate();
      const startDate = `${exportMonth}-01`;
      const endDate = `${exportMonth}-${String(lastDay).padStart(2, "0")}`;

      const [{ data: monthLogs, error: logErr }, { data: allUsers }] =
        await Promise.all([
          supabase
            .from("attendance_logs")
            .select("*")
            .eq("store_id", store.id)
            .gte("attendance_date", startDate)
            .lte("attendance_date", endDate)
            .order("attendance_date", { ascending: true }),
          supabase.from("users").select("*").eq("store_id", store.id),
        ]);

      if (logErr) throw logErr;

      const userMap = new Map(
        ((allUsers as UserProfile[]) ?? []).map((u) => [u.id, u])
      );

      const rows = ((monthLogs as AttendanceLog[]) ?? []).map((l) => {
        const u = userMap.get(l.user_id);
        return [
          l.attendance_date,
          u?.full_name ?? "Karyawan",
          u?.job_title ?? "-",
          u?.phone_number ?? "-",
          new Date(l.clock_in_at).toLocaleTimeString("id-ID", {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          }),
          l.clock_out_at
            ? new Date(l.clock_out_at).toLocaleTimeString("id-ID", {
                hour: "2-digit",
                minute: "2-digit",
              })
            : "-",
          l.distance_meters,
          l.status,
          l.selfie_photo_url,
        ];
      });

      if (rows.length === 0) {
        setCsvMsg(`Belum ada data absensi pada bulan ${exportMonth}.`);
        return;
      }

      downloadCsvFile(
        `Laporan_Absensi_${store.name.replace(/\s+/g, "_")}_${exportMonth}.csv`,
        [
          "Tanggal",
          "Nama Karyawan",
          "Jabatan",
          "Nomor HP",
          "Jam Masuk",
          "Jam Pulang",
          "Jarak GPS (m)",
          "Status",
          "Link Foto Selfie",
        ],
        rows
      );
      setCsvMsg(`Berhasil mengekspor ${rows.length} baris absensi (${exportMonth}).`);
    } catch (err) {
      setCsvMsg(
        err instanceof Error ? `Gagal export: ${err.message}` : "Gagal export CSV."
      );
    } finally {
      setCsvBusy(false);
    }
  };

  const handleExportPayrollCsv = async () => {
    if (!supabase || !exportMonth) return;
    setCsvBusy(true);
    setCsvMsg(null);
    try {
      const [yearStr, monthStr] = exportMonth.split("-");
      const lastDay = new Date(Number(yearStr), Number(monthStr), 0).getDate();
      const startDate = `${exportMonth}-01`;
      const endDate = `${exportMonth}-${String(lastDay).padStart(2, "0")}`;

      const { data: monthLogs, error } = await supabase
        .from("attendance_logs")
        .select("*")
        .eq("store_id", store.id)
        .gte("attendance_date", startDate)
        .lte("attendance_date", endDate);

      if (error) throw error;

      const rows = staffList.map((u) => {
        const uLogs = ((monthLogs as AttendanceLog[]) ?? []).filter(
          (l) => l.user_id === u.id
        );
        const totalHadir = uLogs.length;
        const totalTelat = uLogs.filter((l) => l.status === "terlambat").length;
        const totalWorkedMin = uLogs.reduce(
          (acc, l) => acc + (l.worked_minutes ?? 0),
          0
        );
        const totalOvertimeMin = uLogs.reduce(
          (acc, l) => acc + (l.overtime_minutes ?? 0),
          0
        );
        const dailyRate = u.daily_rate ?? 0;
        const latePenalty = u.late_penalty ?? 0;
        const grossPay = totalHadir * dailyRate;
        const totalPenalty = totalTelat * latePenalty;
        const netPay = Math.max(0, grossPay - totalPenalty);

        return [
          u.full_name,
          u.job_title ?? "-",
          totalHadir,
          totalTelat,
          (totalWorkedMin / 60).toFixed(1),
          totalOvertimeMin,
          dailyRate,
          totalPenalty,
          netPay,
        ];
      });

      downloadCsvFile(
        `Rekap_Gaji_${store.name.replace(/\s+/g, "_")}_${exportMonth}.csv`,
        [
          "Nama Karyawan",
          "Jabatan",
          "Total Hadir (Hari)",
          "Total Terlambat",
          "Total Jam Kerja",
          "Total Lembur (Menit)",
          "Gaji Harian (Rp)",
          "Potongan Telat (Rp)",
          "Estimasi Gaji Bersih (Rp)",
        ],
        rows
      );
      setCsvMsg(`Berhasil mengekspor Rekap Gaji (${exportMonth}).`);
    } catch (err) {
      setCsvMsg(err instanceof Error ? err.message : "Gagal export rekap gaji.");
    } finally {
      setCsvBusy(false);
    }
  };

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !shiftName.trim()) return;
    await supabase.from("shifts").insert({
      store_id: store.id,
      name: shiftName.trim(),
      start_time: `${shiftStart}:00`,
      end_time: `${shiftEnd}:00`,
      late_tolerance_min: Number(shiftTol) || 15,
    });
    setShiftName("");
    loadData();
  };

  const deleteShift = async (shiftId: string) => {
    if (!supabase) return;
    await supabase.from("shifts").delete().eq("id", shiftId);
    loadData();
  };

  const saveTelegramSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    const { error } = await supabase
      .from("stores")
      .update({
        telegram_bot_token: tgToken.trim() || null,
        telegram_chat_id: tgChatId.trim() || null,
      })
      .eq("id", store.id);
    setTgMsg(
      error ? `Gagal: ${error.message}` : "Pengaturan Telegram berhasil disimpan."
    );
  };

  const testTelegramNotify = async () => {
    setTgMsg("Mengirim pesan tes...");
    const res = await fetch("/api/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        storeId: store.id,
        message: `✅ <b>Tes Notifikasi TokoHadir</b>\nToko: ${storeName}\nKoneksi notifikasi Telegram aktif!`,
      }),
    });
    const data = await res.json();
    setTgMsg(
      data.ok && !data.skipped
        ? "Pesan tes berhasil terkirim ke Telegram!"
        : "Simpan Bot Token & Chat ID terlebih dahulu atau cek token."
    );
  };

  const reviewLeave = async (leaveId: string, decision: "approved" | "rejected") => {
    if (!supabase) return;
    await supabase
      .from("leave_requests")
      .update({
        status: decision,
        reviewed_by: owner.id,
        reviewed_at: new Date().toISOString(),
      })
      .eq("id", leaveId);
    loadData();
  };

  const todayStr = new Date().toISOString().slice(0, 10);
  const presentIds = new Set(logs.map((l) => l.user_id));
  const approvedLeaveIds = new Set(
    leaves
      .filter(
        (l) =>
          l.status === "approved" &&
          l.start_date <= todayStr &&
          l.end_date >= todayStr &&
          !presentIds.has(l.user_id)
      )
      .map((l) => l.user_id)
  );
  const pendingLeaves = leaves.filter((l) => l.status === "pending");

  const filteredStaff = staffList.filter((s) => {
    if (filter === "hadir") return presentIds.has(s.id);
    if (filter === "izin") return approvedLeaveIds.has(s.id);
    if (filter === "belum") return !presentIds.has(s.id) && !approvedLeaveIds.has(s.id);
    return true;
  });

  const activeTheme = getThemePreset(themeId);

  return (
    <div
      className="min-h-screen transition-all duration-300"
      style={{ background: activeTheme.bgStyle }}
    >
      <div className="mx-auto max-w-6xl px-4 py-6 space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-emerald-400">
            <Radio className="h-3.5 w-3.5 animate-pulse" />
            <span>LIVE MONITORING • {storeName}</span>
          </div>
          <h1 className="text-2xl font-extrabold text-white">
            Dashboard Pemilik Toko
          </h1>
          <p className="text-xs text-slate-400">
            Pemantau: {owner.full_name} • Radius Aktif: {radius}m
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setAddStaffOpen(true)}
            className="rounded-xl px-4 py-2 text-sm font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 inline-flex items-center gap-1.5"
          >
            <Plus className="h-4 w-4" />
            Tambah Karyawan
          </button>
          <button
            onClick={onLogout}
            className="glass-card rounded-xl px-4 py-2 text-sm text-slate-300 hover:text-white inline-flex items-center gap-2"
          >
            <LogOut className="h-4 w-4" />
            Keluar
          </button>
        </div>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs text-slate-400">Total Karyawan</p>
          <p className="text-3xl font-extrabold text-white mt-1">{staffList.length}</p>
        </div>
        <div className="glass-card rounded-2xl p-4 border-emerald-500/30">
          <p className="text-xs text-emerald-300">Sudah Hadir</p>
          <p className="text-3xl font-extrabold text-emerald-400 mt-1">{logs.length}</p>
        </div>
        <div className="glass-card rounded-2xl p-4 border-amber-500/30">
          <p className="text-xs text-amber-300">Izin / Sakit</p>
          <p className="text-3xl font-extrabold text-amber-400 mt-1">
            {approvedLeaveIds.size}
          </p>
        </div>
        <div className="glass-card rounded-2xl p-4">
          <p className="text-xs text-slate-400">Belum Absen</p>
          <p className="text-3xl font-extrabold text-slate-200 mt-1">
            {Math.max(0, staffList.length - logs.length - approvedLeaveIds.size)}
          </p>
        </div>
      </section>

      <div className="grid lg:grid-cols-3 gap-6">
        <section className="lg:col-span-2 glass-card rounded-2xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Users className="h-4 w-4 text-emerald-400" />
              Daftar Kehadiran & Karyawan
            </h2>
            <div className="flex gap-1.5">
              {(["all", "hadir", "izin", "belum"] as const).map((tab) => (
                <button
                  key={tab}
                  onClick={() => setFilter(tab)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize ${
                    filter === tab
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/40"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {tab === "all" ? "Semua" : tab}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            {filteredStaff.length === 0 && (
              <p className="text-sm text-slate-400 py-6 text-center">
                Belum ada data karyawan pada filter ini.
              </p>
            )}
            {filteredStaff.map((staff) => {
              const log = logs.find((l) => l.user_id === staff.id);
              const isLeave = approvedLeaveIds.has(staff.id);
              return (
                <div
                  key={staff.id}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/60 border border-slate-800 p-3"
                >
                  <div className="flex items-center gap-3">
                    {log ? (
                      <button
                        onClick={() =>
                          setPreviewPhoto({
                            name: staff.full_name,
                            url: log.selfie_photo_url,
                            detail: `${new Date(log.clock_in_at).toLocaleTimeString(
                              "id-ID"
                            )} • Jarak ${log.distance_meters}m`,
                          })
                        }
                        className="relative h-12 w-12 rounded-xl overflow-hidden border border-emerald-400/60 shrink-0"
                      >
                        <img
                          src={log.selfie_photo_url}
                          alt={staff.full_name}
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ) : (
                      <div className="h-12 w-12 rounded-xl bg-slate-800 flex items-center justify-center text-slate-400 font-bold">
                        {staff.full_name.slice(0, 2).toUpperCase()}
                      </div>
                    )}
                    <div>
                      <p className="font-semibold text-sm text-white">
                        {staff.full_name}
                      </p>
                      <p className="text-xs text-slate-400">
                        {staff.job_title || "Staf"} • {staff.phone_number} •{" "}
                        {log
                          ? `Masuk ${new Date(log.clock_in_at).toLocaleTimeString("id-ID", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })} (${log.distance_meters}m)`
                          : isLeave
                          ? "Izin / Sakit Disetujui"
                          : "Belum Absen"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-semibold ${
                        log
                          ? "bg-emerald-500/15 text-emerald-300"
                          : isLeave
                          ? "bg-amber-500/15 text-amber-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {log ? log.status : isLeave ? "izin" : "belum"}
                    </span>
                    {staff.bound_device_id && (
                      <button
                        onClick={() => resetDeviceBinding(staff.id)}
                        title="Reset Device ID (jika karyawan ganti HP)"
                        className="p-1.5 rounded-lg bg-slate-800 text-slate-300 hover:text-cyan-300"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      onClick={() => deactivateStaff(staff.id)}
                      title="Nonaktifkan Karyawan"
                      className="p-1.5 rounded-lg bg-slate-800 text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        <aside className="space-y-6">
          <form onSubmit={saveStoreLocation} className="glass-card rounded-2xl p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white flex items-center gap-2">
                <MapPin className="h-4 w-4 text-cyan-400" />
                Lokasi Toko & Geofencing
              </h2>
              <button
                type="button"
                onClick={useCurrentGpsForStore}
                className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 font-semibold"
              >
                <Crosshair className="h-3.5 w-3.5" />
                GPS Saat Ini
              </button>
            </div>

            <input
              value={storeName}
              onChange={(e) => setStoreName(e.target.value)}
              placeholder="Nama Toko"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <input
              value={storeAddress}
              onChange={(e) => setStoreAddress(e.target.value)}
              placeholder="Alamat Toko"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                value={storeLat}
                onChange={(e) => setStoreLat(e.target.value)}
                placeholder="Latitude"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                value={storeLng}
                onChange={(e) => setStoreLng(e.target.value)}
                placeholder="Longitude"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>

            <button
              type="submit"
              disabled={savingStore}
              className="w-full rounded-xl py-2 text-xs font-bold text-slate-950 bg-cyan-400 hover:bg-cyan-300 inline-flex items-center justify-center gap-1.5"
            >
              <Save className="h-3.5 w-3.5" />
              {savingStore ? "Menyimpan..." : "Simpan Lokasi Toko"}
            </button>
            {storeMsg && <p className="text-xs text-emerald-300">{storeMsg}</p>}

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <p className="text-xs text-slate-400">
                Radius Toleransi Absen (10m – 100m):
              </p>
              <input
                type="range"
                min={10}
                max={100}
                step={5}
                value={radius}
                onChange={(e) => updateRadius(Number(e.target.value))}
                className="w-full accent-emerald-400"
              />
              <div className="flex justify-between text-xs font-semibold text-emerald-300">
                <span>10m</span>
                <span>Aktif: {radius} Meter</span>
                <span>100m</span>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-800 space-y-2">
              <p className="text-xs text-slate-400">
                Tema &amp; Background Toko (Web &amp; APK):
              </p>
              <div className="grid grid-cols-5 gap-2">
                {STORE_THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateTheme(t.id)}
                    title={t.label}
                    className={`rounded-xl p-2 flex flex-col items-center gap-1 border text-[10px] ${
                      themeId === t.id
                        ? "border-emerald-400 bg-emerald-500/15 text-white font-bold"
                        : "border-slate-700 text-slate-400 hover:border-slate-500"
                    }`}
                  >
                    <span
                      className="h-4 w-4 rounded-full border border-white/30"
                      style={{ backgroundColor: t.swatch }}
                    />
                    <span className="truncate w-full text-center">
                      {t.label.split(" ")[0]}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </form>

          <div className="glass-card rounded-2xl p-5 space-y-4">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Download className="h-4 w-4 text-emerald-400" />
              Import Karyawan & Export Bulanan
            </h2>

            <div className="space-y-2">
              <p className="text-xs text-slate-400">
                Import massal karyawan dari file CSV (Excel):
              </p>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={downloadStaffTemplate}
                  className="flex-1 rounded-xl border border-slate-700 py-2 px-3 text-xs font-semibold text-slate-200 hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
                >
                  <Download className="h-3.5 w-3.5" />
                  Template CSV
                </button>
                <label className="flex-1 rounded-xl bg-emerald-500/20 border border-emerald-500/40 py-2 px-3 text-xs font-semibold text-emerald-300 hover:bg-emerald-500/30 inline-flex items-center justify-center gap-1.5 cursor-pointer">
                  <Upload className="h-3.5 w-3.5" />
                  Import CSV
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    disabled={csvBusy}
                    onChange={handleImportStaffCsv}
                    className="hidden"
                  />
                </label>
              </div>
            </div>

            <div className="pt-3 border-t border-slate-800 space-y-2">
              <p className="text-xs text-slate-400">
                Export laporan absensi 1 bulan (.csv / Excel):
              </p>
              <div className="flex gap-2">
                <input
                  type="month"
                  value={exportMonth}
                  onChange={(e) => setExportMonth(e.target.value)}
                  className="flex-1 rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
                <button
                  type="button"
                  disabled={csvBusy}
                  onClick={handleExportMonthlyCsv}
                  className="rounded-xl bg-cyan-400 hover:bg-cyan-300 px-3 py-2 text-xs font-bold text-slate-950 inline-flex items-center gap-1"
                >
                  <Download className="h-3.5 w-3.5" />
                  Absensi
                </button>
                <button
                  type="button"
                  disabled={csvBusy}
                  onClick={handleExportPayrollCsv}
                  className="rounded-xl bg-emerald-400 hover:bg-emerald-300 px-3 py-2 text-xs font-bold text-slate-950 inline-flex items-center gap-1"
                >
                  <Download className="h-3.5 w-3.5" />
                  Gaji
                </button>
              </div>
            </div>

            {csvMsg && <p className="text-xs text-emerald-300">{csvMsg}</p>}
          </div>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-cyan-400" />
              Kelola Shift ({shifts.length})
            </h2>
            <div className="space-y-1.5">
              {shifts.map((sh) => (
                <div
                  key={sh.id}
                  className="flex items-center justify-between rounded-xl bg-slate-900/60 border border-slate-800 px-3 py-2 text-xs"
                >
                  <div>
                    <span className="font-semibold text-white">{sh.name}</span>
                    <span className="text-slate-400 ml-2">
                      {sh.start_time.slice(0, 5)}–{sh.end_time.slice(0, 5)} (telat {sh.late_tolerance_min}m)
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => deleteShift(sh.id)}
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <form onSubmit={handleAddShift} className="space-y-2 pt-2 border-t border-slate-800">
              <input
                value={shiftName}
                onChange={(e) => setShiftName(e.target.value)}
                placeholder="Nama Shift (cth: Shift Siang)"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <div className="grid grid-cols-3 gap-1.5">
                <input
                  type="time"
                  value={shiftStart}
                  onChange={(e) => setShiftStart(e.target.value)}
                  className="rounded-xl bg-slate-900/80 border border-slate-700 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="time"
                  value={shiftEnd}
                  onChange={(e) => setShiftEnd(e.target.value)}
                  className="rounded-xl bg-slate-900/80 border border-slate-700 px-2 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  value={shiftTol}
                  onChange={(e) => setShiftTol(e.target.value)}
                  placeholder="Tol (m)"
                  className="rounded-xl bg-slate-900/80 border border-slate-700 px-2 py-1.5 text-xs text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl py-2 text-xs font-bold bg-slate-800 hover:bg-slate-700 text-emerald-300"
              >
                + Tambah Shift
              </button>
            </form>
          </div>

          <form onSubmit={saveTelegramSettings} className="glass-card rounded-2xl p-5 space-y-2.5">
            <h2 className="font-bold text-white text-sm">
              Notifikasi Telegram Pemilik
            </h2>
            <input
              value={tgToken}
              onChange={(e) => setTgToken(e.target.value)}
              placeholder="Telegram Bot Token"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <input
              value={tgChatId}
              onChange={(e) => setTgChatId(e.target.value)}
              placeholder="Telegram Chat ID Pemilik"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
            />
            <div className="flex gap-2">
              <button
                type="submit"
                className="flex-1 rounded-xl py-2 text-xs font-bold bg-cyan-400 text-slate-950"
              >
                Simpan
              </button>
              <button
                type="button"
                onClick={testTelegramNotify}
                className="flex-1 rounded-xl py-2 text-xs font-semibold border border-slate-700 text-slate-200"
              >
                Test Kirim
              </button>
            </div>
            {tgMsg && <p className="text-xs text-emerald-300">{tgMsg}</p>}
          </form>

          <div className="glass-card rounded-2xl p-5 space-y-3">
            <h2 className="font-bold text-white flex items-center gap-2">
              <Clock className="h-4 w-4 text-amber-400" />
              Pengajuan Izin Masuk ({pendingLeaves.length})
            </h2>
            {pendingLeaves.length === 0 ? (
              <p className="text-xs text-slate-400">
                Tidak ada pengajuan izin yang menunggu persetujuan.
              </p>
            ) : (
              <div className="space-y-3">
                {pendingLeaves.map((req) => {
                  const requester = staffList.find((s) => s.id === req.user_id);
                  return (
                    <div
                      key={req.id}
                      className="rounded-xl bg-slate-900/70 border border-slate-800 p-3 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-white">
                          {requester?.full_name || "Karyawan"}
                        </span>
                        <span className="text-xs uppercase font-bold text-amber-300">
                          {req.leave_type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300">{req.reason}</p>
                      <div className="flex gap-2">
                        <button
                          onClick={() => reviewLeave(req.id, "approved")}
                          className="flex-1 rounded-lg bg-emerald-500/20 text-emerald-300 py-1.5 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <Check className="h-3.5 w-3.5" /> Setujui
                        </button>
                        <button
                          onClick={() => reviewLeave(req.id, "rejected")}
                          className="flex-1 rounded-lg bg-rose-500/20 text-rose-300 py-1.5 text-xs font-semibold inline-flex items-center justify-center gap-1"
                        >
                          <X className="h-3.5 w-3.5" /> Tolak
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </aside>
      </div>

      {addStaffOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <form
            onSubmit={handleAddStaff}
            className="glass-card rounded-3xl max-w-sm w-full p-5 space-y-3"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white">Tambah Karyawan Baru</h2>
              <button
                type="button"
                onClick={() => setAddStaffOpen(false)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <input
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Nama Lengkap"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
            <input
              value={newJob}
              onChange={(e) => setNewJob(e.target.value)}
              placeholder="Jabatan (cth: Kasir / Gudang)"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
            <input
              required
              value={newPhone}
              onChange={(e) => setNewPhone(e.target.value)}
              placeholder="Nomor HP (cth: 08123456780)"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
            <input
              required
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value)}
              placeholder="PIN 6 Digit (cth: 123456)"
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            />
            <select
              value={newShiftId}
              onChange={(e) => setNewShiftId(e.target.value)}
              className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
            >
              <option value="">Pilih Shift Kerja</option>
              {shifts.map((sh) => (
                <option key={sh.id} value={sh.id}>
                  {sh.name} ({sh.start_time.slice(0, 5)}–{sh.end_time.slice(0, 5)})
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">
                  Gaji Harian (Rp)
                </label>
                <input
                  type="number"
                  value={newDailyRate}
                  onChange={(e) => setNewDailyRate(e.target.value)}
                  placeholder="100000"
                  className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-slate-400">
                  Potongan Telat (Rp)
                </label>
                <input
                  type="number"
                  value={newLatePenalty}
                  onChange={(e) => setNewLatePenalty(e.target.value)}
                  placeholder="15000"
                  className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
                />
              </div>
            </div>
            {staffError && <p className="text-xs text-rose-300">{staffError}</p>}
            <button
              type="submit"
              disabled={savingStaff}
              className="w-full rounded-xl py-3 font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400"
            >
              {savingStaff ? "Menyimpan..." : "Simpan Karyawan"}
            </button>
          </form>
        </div>
      )}

      {previewPhoto && (
        <div className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4">
          <div className="glass-card rounded-3xl max-w-md w-full p-4 space-y-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="font-bold text-white">{previewPhoto.name}</p>
                <p className="text-xs text-slate-400">{previewPhoto.detail}</p>
              </div>
              <button
                onClick={() => setPreviewPhoto(null)}
                className="text-slate-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <img
              src={previewPhoto.url}
              alt={previewPhoto.name}
              className="w-full rounded-2xl object-cover"
            />
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
