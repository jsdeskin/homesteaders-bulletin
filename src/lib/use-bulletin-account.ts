"use client";
import {useEffect,useState} from "react";
import type {User} from "@supabase/supabase-js";
import {getBulletinClient,getInitialBulletinCallback} from "./bulletin-client";
import {callbackMessage,classifyAuthCallback,cleanAuthCallback} from "./auth-callback";
export type Profile={id:string;display_name:string;city:string;state:string;payment_methods:string[];is_public:boolean};
export function useBulletinAccount() {
  const client=getBulletinClient();
  const [user,setUser]=useState<User|null>(null),[profile,setProfile]=useState<Profile|null>(null),[loading,setLoading]=useState(!!client);
  const [authIssue,setAuthIssue]=useState("");
  useEffect(()=>{
    if(!client)return;
    let active=true,revision=0,initialized=false;
    const callback=getInitialBulletinCallback();
    const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
      if(!active||event==="INITIAL_SESSION")return;
      revision++;setUser(session?.user??null);
      if(session)setAuthIssue("");
      if(initialized)setLoading(false);
    });
    void (async()=>{
      const startingRevision=revision;
      try{
        const initialization=await client.auth.initialize();
        const {data,error}=await client.auth.getUser();
        if(!active)return;
        // Do not replace a newer auth event with an earlier asynchronous request.
        if(revision===startingRevision)setUser(data.user??null);
        if(!data.user&&revision===startingRevision){
          setAuthIssue(callbackMessage(callback,true)||((initialization.error||error&&error.name!=="AuthSessionMissingError")?"Could not check your sign-in. Please refresh or try again.":""));
        }
      }catch{
        if(active&&revision===startingRevision){setUser(null);setAuthIssue(callbackMessage(callback,true)||"Could not check your sign-in. Please refresh or try again.");}
      }finally{
        if(active){
          initialized=true;setLoading(false);
          if(classifyAuthCallback(window.location.href)!=="none")window.history.replaceState(window.history.state,"",cleanAuthCallback(window.location.href));
        }
      }
    })();
    return ()=>{active=false;subscription.unsubscribe();};
  },[client]);
  const id=user?.id;
  useEffect(()=>{
    if(!client||!id)return;
    let active=true;
    client.from("bulletin_profiles").select("id,display_name,city,state,payment_methods,is_public").eq("id",id).maybeSingle().then(({data})=>{if(active)setProfile(data as Profile|null);});
    return ()=>{active=false;};
  },[client,id]);
  return {client,user,profile:profile?.id===id?profile:null,setProfile,loading,authIssue,verified:!!(user?.email&&user?.email_confirmed_at&&user?.phone&&user?.phone_confirmed_at)};
}
