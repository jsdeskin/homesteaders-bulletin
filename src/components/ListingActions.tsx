"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {useBulletinAccount} from "@/lib/use-bulletin-account";
export function ListingActions({id,sellerId,wanted=false}:{id:string;sellerId:string;wanted?:boolean}){
  const {client,user,verified}=useBulletinAccount(),router=useRouter();
  const [savedState,setSaved]=useState<{key:string;saved:boolean}|null>(null),[report,setReport]=useState(false),[reason,setReason]=useState("spam"),[note,setNote]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const uid=user?.id,key=uid+":"+id;
  const saved=savedState?.key===key?savedState.saved:false;
  useEffect(()=>{if(!client||!uid)return;let active=true;client.from("bulletin_saved").select("listing_id").eq("user_id",uid).eq("listing_id",id).maybeSingle().then(({data})=>{if(active)setSaved({key,saved:!!data});});return()=>{active=false;};},[client,uid,id,key]);
  if(!client)return null;
  if(!uid)return <Link href="/account" className="primary-btn mt-4">{wanted?"Sign in to respond":"Sign in to contact seller"}</Link>;
  if(uid===sellerId)return <Link href="/my-listings" className="outline-btn mt-4">Manage your listing</Link>;
  async function run(fn:()=>Promise<void>){setStatus("");setBusy(true);try{await fn();}catch(e){setStatus(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
  return <div className="mt-5 space-y-3">
    {verified?<button className="primary-btn w-full" disabled={busy} onClick={()=>void run(async()=>{const {data,error}=await client!.rpc("bulletin_start_thread",{p_listing:id});if(error)throw error;router.push("/messages?thread="+data+(wanted?"&intent=respond":""));})}>{wanted?"I have this":"Message seller"}</button>:<Link href="/account" className="primary-btn w-full">Verify account to message</Link>}
    <div className="flex flex-wrap gap-2"><button className="outline-btn" aria-pressed={saved} disabled={busy} onClick={()=>void run(async()=>{const result=saved?await client!.from("bulletin_saved").delete().eq("user_id",uid).eq("listing_id",id):await client!.from("bulletin_saved").insert({user_id:uid,listing_id:id});if(result.error)throw result.error;setSaved({key,saved:!saved});})}>{saved?"Saved ✓":"Save listing"}</button>{verified&&<button className="outline-btn" onClick={()=>setReport(!report)}>Report listing</button>}</div>
    {report&&<form className="space-y-3 rounded-xl bg-panel p-3" onSubmit={e=>{e.preventDefault();void run(async()=>{const {error}=await client!.rpc("bulletin_report_listing",{p_listing:id,p_reason:reason,p_note:note});if(error)throw error;setReport(false);setStatus("Report received for review.");});}}><label className="field">Reason<select value={reason} onChange={e=>setReason(e.target.value)}><option value="spam">Spam or duplicate</option><option value="prohibited">Restricted item</option><option value="misleading">Misleading listing</option><option value="other">Other</option></select></label><label className="field">Details (optional)<textarea value={note} maxLength={500} onChange={e=>setNote(e.target.value)}/></label><button className="primary-btn" disabled={busy}>Submit report</button></form>}
    <p role="status" className="text-sm">{status}</p>
  </div>;
}
