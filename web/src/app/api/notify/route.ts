import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

export async function POST(req: NextRequest) {
  try {
    const { storeId, message } = (await req.json()) as {
      storeId?: string;
      message?: string;
    };

    if (!storeId || !message) {
      return NextResponse.json(
        { ok: false, error: "storeId and message are required" },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    if (!url || !key) {
      return NextResponse.json({ ok: false, skipped: true });
    }

    const sb = createClient(url, key);
    const { data: store } = await sb
      .from("stores")
      .select("telegram_bot_token, telegram_chat_id")
      .eq("id", storeId)
      .single();

    if (!store?.telegram_bot_token || !store?.telegram_chat_id) {
      return NextResponse.json({ ok: true, skipped: true });
    }

    const tgRes = await fetch(
      `https://api.telegram.org/bot${store.telegram_bot_token}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: store.telegram_chat_id,
          text: message,
          parse_mode: "HTML",
        }),
      }
    );

    const tgData = await tgRes.json();
    return NextResponse.json({ ok: tgRes.ok, telegram: tgData });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Notify error" },
      { status: 500 }
    );
  }
}
