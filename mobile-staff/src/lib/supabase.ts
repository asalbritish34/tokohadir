import { createClient } from "@supabase/supabase-js";

const supabaseUrl =
  process.env.EXPO_PUBLIC_SUPABASE_URL ||
  "https://esmsuhodfosmpyvursje.supabase.co";
const supabaseKey =
  process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY ||
  "sb_publishable_7LyAjfHpR-rQSrzOeZkzdA_btfGGOUy";

export const supabase = createClient(supabaseUrl, supabaseKey);
