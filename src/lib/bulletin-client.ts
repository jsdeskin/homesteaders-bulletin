"use client";

import {createClient, type SupabaseClient} from "@supabase/supabase-js";
import {classifyAuthCallback,type AuthCallbackKind} from "./auth-callback";
let client: SupabaseClient | undefined;
let initialCallback:AuthCallbackKind="none";
export function getInitialBulletinCallback(){return initialCallback;}
export function getBulletinClient() {
  if (process.env.NEXT_PUBLIC_BULLETIN_ACCOUNTS_ENABLED !== "true" ||
      !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) return null;
  if(!client){
    if(typeof window!=="undefined")initialCallback=classifyAuthCallback(window.location.href);
    client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,{auth:{flowType:"implicit",detectSessionInUrl:true,persistSession:true,autoRefreshToken:true}});
  }
  return client;
}
