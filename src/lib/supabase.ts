import { createClient } from "@supabase/supabase-js";

// Public, browser-safe Supabase config.
// The project URL and the publishable (anon) key are designed to be exposed in
// client code — every visitor's browser already receives them. Data is protected
// by row-level security (public read only; no public writes). The SECRET key is
// never used here and must never be committed.
// Environment variables override these defaults when set.
const url =
  process.env.NEXT_PUBLIC_SUPABASE_URL ??
  "https://oqsykulcavncwkhdruam.supabase.co";
const key =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??
  "sb_publishable_AVQyu7_eZ6HpcGYD_Onu0w_I--UFivb";

export const supabase = createClient(url, key);
