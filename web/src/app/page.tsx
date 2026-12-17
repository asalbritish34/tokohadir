"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Building2,
  Lock,
  ShieldCheck,
  Smartphone,
  UserCheck,
} from "lucide-react";
import { isSupabaseConfigured, supabase } from "@/lib/supabase";
import StaffAttendanceView from "@/components/StaffAttendanceView";
import OwnerDashboardView from "@/components/OwnerDashboardView";
import type { Store, UserProfile, UserRole } from "@/types/database";

export default function HomePage() {
  const [roleGate, setRoleGate] = useState<UserRole | null>(null);
  const [phoneOrEmail, setPhoneOrEmail] = useState("");
  const [secret, setSecret] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [session, setSession] = useState<{ user: UserProfile; store: Store } | null>(
    null
  );

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase || !roleGate) return;
    setLoading(true);
    setError(null);

    try {
      const query = supabase
        .from("users")
        .select("*")
        .eq("role", roleGate)
        .eq("is_active", true);

      const { data: userRows, error: userErr } =
        roleGate === "staff"
          ? await query.eq("phone_number", phoneOrEmail.trim()).limit(1)
          : await query
              .or(`email.eq.${phoneOrEmail.trim()},phone_number.eq.${phoneOrEmail.trim()}`)
              .limit(1);

      if (userErr) throw userErr;
      const matchedUser = userRows?.[0] as
        | (UserProfile & { pin_hash?: string; password_hash?: string })
        | undefined;

      if (!matchedUser) {
        throw new Error("Akun tidak ditemukan untuk peran yang dipilih.");
      }

      if (roleGate === "staff" && matchedUser.pin_hash && matchedUser.pin_hash !== secret) {
        throw new Error("PIN 6-digit tidak sesuai.");
      }
      if (
        roleGate === "owner" &&
        matchedUser.password_hash &&
        matchedUser.password_hash !== secret
      ) {
        throw new Error("Kata sandi tidak sesuai.");
      }

      const { data: storeData, error: storeErr } = await supabase
        .from("stores")
        .select("*")
        .eq("id", matchedUser.store_id)
        .single();

      if (storeErr || !storeData) {
        throw new Error("Data toko tidak ditemukan.");
      }

      setSession({ user: matchedUser, store: storeData as Store });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal masuk.");
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setSession(null);
    setRoleGate(null);
    setPhoneOrEmail("");
    setSecret("");
    setError(null);
  };

  if (session) {
    if (session.user.role === "owner") {
      return (
        <OwnerDashboardView
          owner={session.user}
          store={session.store}
          onLogout={handleLogout}
        />
      );
    }
    return (
      <StaffAttendanceView
        user={session.user}
        store={session.store}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-6">
        <div className="text-center space-y-2">
          <div className="mx-auto h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-400 to-cyan-400 flex items-center justify-center text-slate-950 shadow-lg shadow-emerald-500/25">
            <ShieldCheck className="h-8 w-8" />
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-white">
            TokoHadir
          </h1>
          <p className="text-sm text-slate-400">
            Sistem Absensi Geofencing & Pemantauan Realtime
          </p>
        </div>

        {!isSupabaseConfigured && (
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/40 p-4 flex items-start gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
            <div className="text-xs text-amber-200 space-y-1">
              <p className="font-bold">Konfigurasi Supabase Diperlukan</p>
              <p>
                Salin <code>.env.example</code> menjadi <code>.env.local</code> dan isi{" "}
                <code>NEXT_PUBLIC_SUPABASE_URL</code> serta{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.
              </p>
            </div>
          </div>
        )}

        {!roleGate ? (
          <div className="grid gap-3">
            <button
              onClick={() => setRoleGate("staff")}
              className="glass-card rounded-2xl p-5 text-left hover:border-emerald-400/50 transition flex items-center gap-4"
            >
              <div className="h-12 w-12 rounded-xl bg-emerald-500/15 text-emerald-400 flex items-center justify-center">
                <Smartphone className="h-6 w-6" />
              </div>
              <div>
                <p className="font-bold text-white">Masuk sebagai Karyawan</p>
                <p className="text-xs text-slate-400">
                  Absen masuk GPS, selfie langsung & pengajuan izin
                </p>
              </div>
            </button>

            <button
              onClick={() => setRoleGate("owner")}
              className="glass-card rounded-2xl p-5 text-left hover:border-amber-400/50 transition flex items-center gap-4"
            >
              <div className="h-12 w-12 rounded-xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                <Building2 className="h-6 w-6" />
              </div>
              <div>
                <p className="font-bold text-white">Masuk sebagai Pemilik Toko</p>
                <p className="text-xs text-slate-400">
                  Dashboard realtime, foto absensi & atur radius toko
                </p>
              </div>
            </button>
          </div>
        ) : (
          <form onSubmit={handleLogin} className="glass-card rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-white flex items-center gap-2">
                {roleGate === "staff" ? (
                  <UserCheck className="h-4 w-4 text-emerald-400" />
                ) : (
                  <Lock className="h-4 w-4 text-amber-400" />
                )}
                {roleGate === "staff" ? "Login Karyawan" : "Login Pemilik Toko"}
              </h2>
              <button
                type="button"
                onClick={() => {
                  setRoleGate(null);
                  setPhoneOrEmail("");
                  setSecret("");
                  setError(null);
                }}
                className="text-xs text-slate-400 hover:text-white"
              >
                Ganti Peran
              </button>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">
                {roleGate === "staff" ? "Nomor HP" : "Email / Nomor HP"}
              </label>
              <input
                required
                value={phoneOrEmail}
                onChange={(e) => setPhoneOrEmail(e.target.value)}
                placeholder={roleGate === "staff" ? "08123456789" : "owner@tokomaju.id"}
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-slate-300">
                {roleGate === "staff" ? "PIN 6-Digit" : "Kata Sandi"}
              </label>
              <input
                required
                type="password"
                value={secret}
                onChange={(e) => setSecret(e.target.value)}
                placeholder={roleGate === "staff" ? "••••••" : "••••••••"}
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-emerald-400"
              />
            </div>

            {error && (
              <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg p-2.5">
                {error}
              </p>
            )}

            <button
              disabled={loading || !isSupabaseConfigured}
              type="submit"
              className="w-full rounded-xl py-3 font-bold text-slate-950 bg-gradient-to-r from-emerald-400 to-cyan-400 disabled:opacity-40"
            >
              {loading ? "Memverifikasi..." : "Masuk"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
