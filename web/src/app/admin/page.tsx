"use client";

import React, { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Crosshair, KeyRound, Store as StoreIcon } from "lucide-react";

export default function AdminStoreSetupPage() {
  const [adminKey, setAdminKey] = useState("");
  const [storeName, setStoreName] = useState("");
  const [address, setAddress] = useState("");
  const [lat, setLat] = useState("-6.20876340");
  const [lng, setLng] = useState("106.84559900");
  const [ownerName, setOwnerName] = useState("");
  const [ownerEmail, setOwnerEmail] = useState("");
  const [ownerPhone, setOwnerPhone] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [created, setCreated] = useState<{ storeName: string; email: string } | null>(
    null
  );

  const fillCurrentGps = () => {
    if (!("geolocation" in navigator)) {
      setError("Browser tidak mendukung GPS.");
      return;
    }
    setError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLat(pos.coords.latitude.toFixed(8));
        setLng(pos.coords.longitude.toFixed(8));
      },
      (err) => setError(`Gagal mengambil GPS: ${err.message || "Aktifkan izin lokasi."}`),
      { enableHighAccuracy: true, timeout: 15000 }
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setCreated(null);
    try {
      const res = await fetch("/api/admin/register-store", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          adminKey,
          storeName,
          address,
          latitude: Number(lat),
          longitude: Number(lng),
          ownerName,
          ownerEmail,
          ownerPhone,
          password,
        }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Gagal mendaftarkan toko.");
      }
      setCreated({ storeName: data.store.name, email: data.owner.email });
      setStoreName("");
      setAddress("");
      setOwnerName("");
      setOwnerEmail("");
      setOwnerPhone("");
      setPassword("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen flex items-center justify-center px-4 py-10">
      <div className="max-w-md w-full space-y-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-10 w-10 rounded-xl bg-cyan-500/20 text-cyan-400 flex items-center justify-center">
              <StoreIcon className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-extrabold text-white">
                Panel Setup Pengembang
              </h1>
              <p className="text-xs text-slate-400">
                Aktivasi Toko Klien Baru (Khusus Admin)
              </p>
            </div>
          </div>
          <Link href="/" className="text-xs text-emerald-400 hover:underline">
            ← Halaman Utama
          </Link>
        </div>

        {created && (
          <div className="rounded-2xl bg-emerald-500/15 border border-emerald-400/40 p-4 flex items-start gap-3">
            <CheckCircle2 className="h-5 w-5 text-emerald-400 shrink-0 mt-0.5" />
            <div className="text-xs text-emerald-200 space-y-1">
              <p className="font-bold">Toko &ldquo;{created.storeName}&rdquo; Aktif!</p>
              <p>
                Pemilik toko sudah bisa login di{" "}
                <code>https://tokohadir.vercel.app/</code> menggunakan email{" "}
                <code>{created.email}</code>.
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="glass-card rounded-2xl p-6 space-y-3">
          <div className="space-y-1">
            <label className="text-xs text-cyan-300 font-semibold flex items-center gap-1.5">
              <KeyRound className="h-3.5 w-3.5" /> Kode Akses Pengembang
            </label>
            <input
              required
              type="password"
              value={adminKey}
              onChange={(e) => setAdminKey(e.target.value)}
              placeholder="Masukkan Kode Akses Pengembang"
              className="w-full rounded-xl bg-slate-900/80 border border-cyan-500/40 px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          <input
            required
            value={storeName}
            onChange={(e) => setStoreName(e.target.value)}
            placeholder="Nama Toko Klien"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Alamat Toko"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <span className="text-xs text-slate-300">Koordinat GPS Toko</span>
              <button
                type="button"
                onClick={fillCurrentGps}
                className="text-xs text-emerald-400 hover:text-emerald-300 inline-flex items-center gap-1 font-semibold"
              >
                <Crosshair className="h-3.5 w-3.5" /> GPS Saat Ini
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                value={lat}
                onChange={(e) => setLat(e.target.value)}
                placeholder="Latitude"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
              <input
                required
                value={lng}
                onChange={(e) => setLng(e.target.value)}
                placeholder="Longitude"
                className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3 py-2 text-xs text-white"
              />
            </div>
          </div>

          <input
            required
            value={ownerName}
            onChange={(e) => setOwnerName(e.target.value)}
            placeholder="Nama Pemilik Toko"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <input
            required
            type="email"
            value={ownerEmail}
            onChange={(e) => setOwnerEmail(e.target.value)}
            placeholder="Email Login Pemilik"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <input
            required
            value={ownerPhone}
            onChange={(e) => setOwnerPhone(e.target.value)}
            placeholder="Nomor HP Pemilik"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />
          <input
            required
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Buat Kata Sandi Pemilik"
            className="w-full rounded-xl bg-slate-900/80 border border-slate-700 px-3.5 py-2.5 text-sm text-white"
          />

          {error && (
            <p className="text-xs text-rose-300 bg-rose-500/15 border border-rose-500/30 rounded-lg p-2.5">
              {error}
            </p>
          )}

          <button
            disabled={loading}
            type="submit"
            className="w-full rounded-xl py-3 font-bold text-slate-950 bg-gradient-to-r from-cyan-400 to-emerald-400 disabled:opacity-40"
          >
            {loading ? "Mengaktifkan Toko..." : "Aktifkan Toko Baru"}
          </button>
        </form>
      </div>
    </main>
  );
}
