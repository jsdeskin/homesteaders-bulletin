"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useBulletinAccount} from "@/lib/use-bulletin-account";
import {localDay} from "@/lib/regions";
import {PaymentPreferences} from "@/components/PaymentPreferences";
import {paymentMethodLabels,plusDays} from "@/lib/listing-draft";
type OwnListing={id:string;title:string;kind:string;status:string;quantity:number;expires_at:string;last_refreshed_at:string;need_by:string|null;time_zone:string};

export function MyListings(){
  const {client,user,profile,loading,verified}=useBulletinAccount();
  const uid=user?.id;
  const [result,setResult]=useState<{key:string;items:OwnListing[];error:string}|null>(null),[error,setError]=useState(""),[busy,setBusy]=useState(""),[revision,setRevision]=useState(0);
  const [clock,setClock]=useState(0),[edit,setEdit]=useState<{id:string;date:string}|null>(null),[notice,setNotice]=useState("");
  const key=uid+":"+revision;
  useEffect(()=>{const first=setTimeout(()=>setClock(Date.now()),0);const timer=setInterval(()=>setClock(Date.now()),60000);return()=>{clearTimeout(first);clearInterval(timer);};},[]);
  useEffect(()=>{
    if(!client||!uid)return;
    let active=true;
    client.from("bulletin_listings").select("id,title,kind,status,quantity,expires_at,last_refreshed_at,need_by,time_zone").eq("seller_id",uid).order("created_at",{ascending:false}).then(({data,error})=>{
      if(active)setResult({key,items:data??[],error:error?"Could not load your listings.":""});
    });
    return()=>{active=false;};
  },[client,uid,key]);
  if(loading)return <p role="status">Loading your listings…</p>;
  if(!client||!uid)return <div className="empty-board"><p>{client?"Sign in to manage your listings.":"Account management is disabled in this preview."}</p><Link href="/account" className="primary-btn">Your account</Link></div>;
  async function action(id:string,command:string,quantity:number|null=null){
    if(!client)return;
    setBusy(id);setError("");setNotice("");
    const {error}=await client.rpc("bulletin_manage_listing",{p_id:id,p_action:command,p_quantity:quantity});
    setBusy("");
    if(error)setError(error.message);else{setNotice("Listing updated.");setRevision(n=>n+1);}
  }
  async function updateNeedBy(id:string,date:string){
    if(!client)return;
    setBusy(id);setError("");setNotice("");
    const {error}=await client.rpc("bulletin_change_need_by",{p_id:id,p_need_by:date});
    setBusy("");
    if(error)setError(error.message);else{setEdit(null);setNotice("Need-by date updated.");setRevision(n=>n+1);}
  }
  const current=result?.key===key?result:null;
  const attention=clock?(current?.items??[]).filter(item=>["active","pending"].includes(item.status)&&item.quantity>0&&new Date(item.expires_at).getTime()-clock<=7*86400000):[];
  const alreadyExpired=attention.filter(item=>new Date(item.expires_at).getTime()<=clock).length;
  const dueSoon=attention.length-alreadyExpired;
  return <div className="space-y-3">
    <Link href="/post" className="primary-btn">+ New listing</Link>
    {profile&&<PaymentPreferences methods={paymentMethodLabels(profile.payment_methods)} editing={true}/>} 
    {(error||current?.error)&&<p role="alert">{error||current?.error}</p>}
    {notice&&<p role="status">{notice}</p>}
    {!!attention.length&&<section className="rounded-xl border border-[#d8c7a3] bg-[#fbf4e5] p-4" aria-label="Listing reminders"><h2 className="font-extrabold text-green-d">Listing reminders</h2><p className="text-sm mt-1">{dueSoon>0&&<>{dueSoon} listing{dueSoon===1?"":"s"} expiring within 7 days. </>}{alreadyExpired>0&&<>{alreadyExpired} expired listing{alreadyExpired===1?"":"s"}.</>}</p><p className="fine-print mt-1">Renew eligible listings or mark them fulfilled to keep the board current.</p><ul className="mt-3 space-y-1">{attention.slice(0,8).map(item=><li key={item.id}><a className="back-link" href={"#listing-"+item.id}>{item.title}</a></li>)}</ul>{attention.length>8&&<p className="text-xs text-muted mt-1">See all your listings below.</p>}</section>}
    {!current?<p role="status">Loading your listings…</p>:current.items.length===0&&!current.error?<div className="empty-board"><p>No listings yet.</p></div>:current.items.map(item=>{
      const today=clock?localDay(item.time_zone||"America/Los_Angeles",new Date(clock)):null;
      const remaining=clock?new Date(item.expires_at).getTime()-clock:Infinity;
      const expired=remaining<=0;
      const manageable=["active","pending"].includes(item.status);
      const wanted=item.kind==="wanted";
      const refreshable=verified&&item.status==="active"&&!wanted&&(expired||clock>0&&new Date(item.last_refreshed_at).getTime()<=clock-7*86400000);
      const endLabel=wanted?"Mark fulfilled":"Mark sold";
      const status=wanted&&item.status==="sold"?"Fulfilled":manageable&&expired?"Expired":item.status;
      return <article key={item.id} id={"listing-"+item.id} className="calculator-panel scroll-mt-24">
        <div className="flex justify-between gap-3"><h2 className="font-extrabold text-lg break-words">{item.title}</h2><span className="text-sm font-bold text-green-d capitalize">{status}</span></div>
        <p className="text-sm text-muted mt-1">{wanted?item.quantity+" needed":item.quantity+" available"} · {manageable?(wanted?"Need by "+item.need_by:"Expires "+new Date(item.expires_at).toLocaleDateString("en-US",{timeZone:item.time_zone||"America/Los_Angeles"})):"Not public"}</p>
        {manageable&&!expired&&remaining<=7*86400000&&<p className="mt-2 text-sm font-bold text-[#8a5c21]">{remaining<=86400000?"Expires within 24 hours":"Expires within "+Math.ceil(remaining/86400000)+" days"}</p>}
        {item.status==="active"&&!expired&&item.quantity>0&&<Link href={"/listing/"+item.id} className="outline-btn mt-3 mr-2">View public listing</Link>}
        {verified&&!expired&&["active","pending","rejected"].includes(item.status)&&item.quantity>0&&<Link href={"/edit/"+item.id} className="outline-btn mt-3">Edit listing</Link>}
        {manageable&&<div className="flex flex-wrap gap-2 mt-3">
          {!wanted&&<button disabled={!!busy} className="outline-btn" onClick={()=>void action(item.id,"quantity",Math.max(0,item.quantity-1))}>One less</button>}
          <button disabled={!!busy} className="outline-btn" onClick={()=>void action(item.id,"sold")}>{endLabel}</button>
          {refreshable&&<button disabled={!!busy} className="primary-btn" onClick={()=>void action(item.id,"refresh")}>Refresh listing</button>}
          {wanted&&verified&&today&&<button disabled={!!busy} className="primary-btn" onClick={()=>{setError("");setEdit({id:item.id,date:expired?today:item.need_by??today});}}>{expired?"Renew request":"Change need-by date"}</button>}
          <button disabled={!!busy} className="outline-btn" onClick={()=>void action(item.id,"remove")}>Remove</button>
        </div>}
        {wanted&&manageable&&today&&edit?.id===item.id&&<form className="mt-4 border-t border-line pt-4 space-y-3" onSubmit={e=>{e.preventDefault();void updateNeedBy(item.id,edit.date);}}>
          <label className="field">New need-by date<input type="date" min={today} max={plusDays(today,14)} required value={edit.date} onChange={e=>setEdit({id:item.id,date:e.target.value})}/></label>
          <p className="fine-print">Requests expire automatically at the end of this date, pickup-area local time. Extend once a week or after expiration.</p>
          <div className="flex flex-wrap gap-2"><button className="primary-btn" disabled={!!busy}>Save date</button><button className="outline-btn" type="button" disabled={!!busy} onClick={()=>setEdit(null)}>Cancel</button></div>
        </form>}
      </article>;
    })}
  </div>;
}
