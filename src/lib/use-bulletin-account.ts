"use client";
import {useEffect,useState} from "react";
import type {User} from "@supabase/supabase-js";
import {getBulletinClient} from "./bulletin-client";
export type Profile={id:string;display_name:string;city:string;payment_methods:string[];is_public:boolean};
export function useBulletinAccount() {
  const client=getBulletinClient();
  const [user,setUser]=useState<User|null>(null),[profile,setProfile]=useState<Profile|null>(null),[loading,setLoading]=useState(!!client);
  useEffect(()=>{
    if(!client)return;
    let active=true;
    client.auth.getUser().then(({data})=>{if(active){setUser(data.user);setLoading(false);}});
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{if(active){setUser(session?.user??null);setLoading(false);}});
    return ()=>{active=false;subscription.unsubscribe();};
  },[client]);
  const id=user?.id;
  useEffect(()=>{
    if(!client||!id)return;
    let active=true;
    client.from("bulletin_profiles").select("id,display_name,city,payment_methods,is_public").eq("id",id).maybeSingle().then(({data})=>{if(active)setProfile(data as Profile|null);});
    return ()=>{active=false;};
  },[client,id]);
  return {client,user,profile:profile?.id===id?profile:null,setProfile,loading,verified:!!(user?.email&&user?.email_confirmed_at&&user?.phone&&user?.phone_confirmed_at)};
}
