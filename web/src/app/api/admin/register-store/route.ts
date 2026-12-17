import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      adminKey,
      storeName,
      address,
      latitude,
      longitude,
      ownerName,
      ownerEmail,
      ownerPhone,
      password,
    } = body as {
      adminKey?: string;
      storeName?: string;
      address?: string;
      latitude?: number;
      longitude?: number;
      ownerName?: string;
      ownerEmail?: string;
      ownerPhone?: string;
      password?: string;
    };

    const expectedKey = process.env.ADMIN_SETUP_KEY || "TOKO-ADMIN-2026";
    if (!adminKey || adminKey !== expectedKey) {
      return NextResponse.json(
        { ok: false, error: "Kode Akses Pengembang tidak valid." },
        { status: 403 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return NextResponse.json(
        { ok: false, error: "Konfigurasi Supabase belum diatur." },
        { status: 500 }
      );
    }

    const sb = createClient(url, key);

    const { data: newStore, error: storeErr } = await sb
      .from("stores")
      .insert({
        name: String(storeName ?? "").trim(),
        address: String(address ?? "").trim() || null,
        latitude: Number(latitude),
        longitude: Number(longitude),
        geofence_radius_m: 30,
        is_active: true,
      })
      .select("*")
      .single();

    if (storeErr || !newStore) {
      return NextResponse.json(
        { ok: false, error: storeErr?.message || "Gagal membuat toko." },
        { status: 400 }
      );
    }

    await sb.from("shifts").insert({
      store_id: newStore.id,
      name: "Shift Pagi",
      start_time: "08:00:00",
      end_time: "17:00:00",
      late_tolerance_min: 15,
    });

    const { data: newOwner, error: ownerErr } = await sb
      .from("users")
      .insert({
        store_id: newStore.id,
        full_name: String(ownerName ?? "").trim(),
        role: "owner",
        job_title: "Pemilik Toko",
        phone_number: String(ownerPhone ?? "").trim(),
        email: String(ownerEmail ?? "").trim(),
        password_hash: String(password ?? ""),
        is_active: true,
      })
      .select("*")
      .single();

    if (ownerErr || !newOwner) {
      return NextResponse.json(
        { ok: false, error: ownerErr?.message || "Gagal membuat akun pemilik." },
        { status: 400 }
      );
    }

    return NextResponse.json({ ok: true, store: newStore, owner: newOwner });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Server error" },
      { status: 500 }
    );
  }
}
