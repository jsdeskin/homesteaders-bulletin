"use client";

import {createClient, type SupabaseClient} from "@supabase/supabase-js";
let client: SupabaseClient | undefined;
export function getBulletinClient() {
  if (process.env.NEXT_PUBLIC_BULLETIN_ACCOUNTS_ENABLED !== "true" ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  return client ??= createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}
