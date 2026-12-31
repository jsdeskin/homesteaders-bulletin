"use client";
import {useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";

export type AccountAction="warn"|"restrict"|"suspend";
export const actionLabels:Record<AccountAction,string>={warn:"Warning",restrict:"Temporary posting restriction",suspend:"Temporary account suspension"};
type Notice={id:string;action:AccountAction;reason:string;created_at:string;ends_at:string|null;lifted_at:string|null;active:boolean;can_appeal:boolean;appeal:string|null;appealed_at:string|null;appeal_decision:"uphold"|"lift"|null;decision_note:string|null};
const date=(value:string)=>new Date(value).toLocaleDateString("en-US",{timeZone:"America/Los_Angeles",month:"short",day:"numeric",year:"numeric"});
export function AccountNotices({client,userId}:{client:SupabaseClient;userId:string}){
  const [state,setState]=useState<{id:string;items:Notice[];error:string}|null>(null),[revision,setRevision]=useState(0),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{
    let active=true;
    client.rpc("bulletin_my_account_actions").then(({data,error})=>{if(active)setState({id:userId,items:(data??[]) as Notice[],error:error?"Could not load account notices.":""});});
    return()=>{active=false;};
  },[client,userId,revision]);
  async function appeal(id:string,text:string){
    setBusy(true);setMessage("");
    const {error}=await client.rpc("bulletin_appeal_action",{p_id:id,p_appeal:text.trim()});
    setBusy(false);if(error)setMessage(error.message);else{setMessage("Appeal submitted for review.");setRevision(n=>n+1);}
  }
  if(state?.id!==userId)return null;
  if(!state.items.length&&!state.error)return null;
  return <section className="calculator-panel space-y-3" aria-label="Private account notices"><h2 className="text-xl font-bold text-green-d">Account notices</h2><p className="text-sm text-muted">Only you and authorized moderators can access these notices. You may appeal within 30 days of an action.</p>
    {state.items.map(item=><NoticeCard key={item.id} item={item} busy={busy} onAppeal={text=>void appeal(item.id,text)}/>)}
    <p role="status" className="text-sm">{state.error||message}</p>
  </section>;
}
function NoticeCard({item,busy,onAppeal}:{item:Notice;busy:boolean;onAppeal:(text:string)=>void}){
  const [text,setText]=useState(""),[open,setOpen]=useState(false);
  const mayAppeal=item.can_appeal;
  return <article className="rounded-xl border border-line p-3 space-y-2"><div className="flex flex-wrap items-start justify-between gap-2"><h3 className="font-bold text-green-d">{actionLabels[item.action]}</h3><span className="text-xs text-muted">{date(item.created_at)}</span></div>
    {item.active&&item.ends_at&&<p className="font-semibold text-[#86551e] text-sm">Active until {date(item.ends_at)} (Pacific time)</p>}
    {item.lifted_at&&<p className="text-sm font-bold text-green-d">Lifted</p>}
    {!item.active&&item.ends_at&&!item.lifted_at&&<p className="text-sm text-muted">Expired</p>}
    <p className="whitespace-pre-wrap break-words text-sm">{item.reason}</p>
    {item.active&&<p className="fine-print">{item.action==="restrict"?"You may browse and coordinate with existing contacts, but cannot publish, edit or renew listings.":item.action==="suspend"?"Your listings and public profile are hidden. You cannot post or send messages. If this action is lifted or expires, publish your profile and resubmit eligible listings for review.":""}</p>}
    {item.appeal&&<div className="border-t border-line pt-2"><p className="font-bold text-sm">{item.appeal_decision?"Appeal reviewed":"Appeal awaiting review"}</p><p className="text-sm whitespace-pre-wrap break-words">{item.appeal}</p>{item.appeal_decision&&<p className="text-sm mt-2"><strong>{item.appeal_decision==="lift"?"Action lifted: ":"Decision upheld: "}</strong>{item.decision_note}</p>}</div>}
    {mayAppeal&&!open&&<button type="button" className="outline-btn" onClick={()=>setOpen(true)}>Appeal this action</button>}
    {mayAppeal&&open&&<form className="space-y-2" onSubmit={e=>{e.preventDefault();onAppeal(text);}}><label className="field">Why should this decision be reviewed?<textarea value={text} onChange={e=>setText(e.target.value)} minLength={20} maxLength={1000} required/></label><p className="fine-print">Do not include private contact, financial or health information.</p><div className="flex flex-wrap gap-2"><button className="primary-btn" disabled={busy||text.trim().length<20}>Submit appeal</button><button className="outline-btn" type="button" onClick={()=>setOpen(false)}>Cancel</button></div></form>}
  </article>;
}
