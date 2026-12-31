"use client";
import {foodKindLabel} from "@/lib/priority-categories";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useBulletinAccount} from "@/lib/use-bulletin-account";
import {kindLabels,speciesLabels,unitLabels,livestockSexLabels,livestockPurposeLabels,type Kind,type Species,type Unit} from "@/lib/listing-draft";
import {traitLabels,isTrait} from "@/lib/listing-traits";
import {categories} from "@/lib/data";
import {actionLabels,type AccountAction} from "./AccountNotices";

type QueueItem={id:string;content_revision:string;kind:Kind;category:string;title:string;description:string;city:string;state:string;time_zone:string;quantity:number;price_usd:number|null;price_unit:Unit|null;species:Species|null;share_size:string|null;processing_date:string|null;livestock_breed:string|null;livestock_age:string|null;livestock_sex:keyof typeof livestockSexLabels|null;livestock_purpose:keyof typeof livestockPurposeLabels|null;production_traits?:string[];food_kind?:string|null;food_notes?:string|null;butcher_rate:number|null;butcher_flat_fee:number|null;butcher_fee_scope:string|null;need_by:string|null;status:string;photo_path:string|null;created_at:string;expires_at:string;lawful_attestation:boolean;own_flock_farm_pickup:boolean;pasteurized_dairy:boolean;pre_slaughter_share:boolean;display_name:string;reports:{reason:string;note:string;created_at:string}[]};
type HistoryItem={id:string;title:string|null;action:string;reason:string;before_status:string;after_status:string;created_at:string};
type Appeal={id:string;action:AccountAction;reason:string;created_at:string;ends_at:string|null;appeal:string;appealed_at:string;display_name:string|null};
type Filter="pending"|"reported"|"history"|"appeals";
type Action="approve"|"reject"|"remove"|"dismiss_reports";
type ReviewState={key:string;allowed:boolean;items:QueueItem[];history:HistoryItem[];appeals:Appeal[];photos:Record<string,string>;error:string};
const dollars=(value:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD"}).format(value);
const dateTime=(value:string,zone="America/Los_Angeles")=>new Date(value).toLocaleString("en-US",{timeZone:zone,timeZoneName:"short"});
const actionNames:Record<Action,string>={approve:"Approve listing",reject:"Reject listing",remove:"Remove listing",dismiss_reports:"Dismiss reports"};

export function ModerationPanel(){
  const {client,user,verified,loading}=useBulletinAccount();
  const [filter,setFilter]=useState<Filter>("pending"),[refresh,setRefresh]=useState(0),[state,setState]=useState<ReviewState|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState("");
  const key=user?.id+":"+verified+":"+filter+":"+refresh;
  useEffect(()=>{
    if(!client||!user?.id||!verified)return;
    let active=true;
    const next:ReviewState={key,allowed:false,items:[],history:[],appeals:[],photos:{},error:""};
    async function load(){
      try{
        const {data:allowed,error}=await client!.rpc("bulletin_is_moderator");
        if(error)throw error;
        next.allowed=allowed===true;
        if(next.allowed){
          if(filter==="appeals"){
            const {data,error}=await client!.rpc("bulletin_account_appeals");if(error)throw error;next.appeals=(data??[]) as Appeal[];
          }else if(filter==="history"){
            const {data,error}=await client!.rpc("bulletin_moderation_history");
            if(error)throw error;
            next.history=(data??[]) as HistoryItem[];
          }else{
            const {data,error}=await client!.rpc("bulletin_moderation_queue",{p_filter:filter});
            if(error)throw error;
            next.items=(data??[]) as QueueItem[];
            const paths=next.items.flatMap(item=>item.photo_path?[item.photo_path]:[]);
            if(paths.length){
              const {data:signed,error}=await client!.storage.from("bulletin-photos").createSignedUrls(paths,300);
              if(error)next.error="Some photos could not be loaded. Refresh before approving.";
              for(const entry of signed??[])if(entry.path&&entry.signedUrl)next.photos[entry.path]=entry.signedUrl;
            }
          }
        }
      }catch(e){next.error=e instanceof Error?e.message:"Could not load moderation. Refresh to retry.";}
      if(active)setState(next);
    }
    void load();
    return ()=>{active=false;};
  },[client,user?.id,verified,filter,key]);
  async function moderate(item:QueueItem,action:Action,reason:string){
    if(!client||busy)return;
    setBusy(true);setNotice("");
    try{
      const {error}=await client.rpc("bulletin_moderate_listing_versioned",{p_id:item.id,p_revision:item.content_revision,p_action:action,p_reason:reason});
      if(error)throw error;
      setNotice("Review saved.");setRefresh(v=>v+1);
    }catch(e){setNotice(e instanceof Error?e.message:"Could not save review. Refresh and retry.");}finally{setBusy(false);}
  }
  async function accountAction(item:QueueItem,action:AccountAction,days:number,reason:string){
    if(!client||busy)return;
    setBusy(true);setNotice("");
    try{
      const {error}=await client.rpc("bulletin_account_action",{p_id:item.id,p_revision:item.content_revision,p_action:action,p_days:days,p_reason:reason});
      if(error){setNotice(error.message);return;}
      setNotice("Account action recorded.");setRefresh(n=>n+1);
    }catch{setNotice("Could not record the account action.");}finally{setBusy(false);}
  }
  async function resolveAppeal(item:Appeal,decision:"uphold"|"lift",note:string){
    if(!client||busy)return;
    setBusy(true);setNotice("");
    try{
      const {error}=await client.rpc("bulletin_resolve_appeal",{p_id:item.id,p_decision:decision,p_note:note});
      if(error){setNotice(error.message);return;}
      setNotice("Appeal decision saved.");setRefresh(n=>n+1);
    }catch{setNotice("Could not save the appeal decision.");}finally{setBusy(false);}
  }
  if(loading)return <p role="status">Checking your account…</p>;
  if(!user||!verified)return <section className="calculator-panel"><p>A verified moderator account is required.</p><Link href="/account" className="primary-btn mt-4">Your account</Link></section>;
  const current=state?.key===key?state:null;
  if(!current)return <p role="status">Loading review queue…</p>;
  if(!current.allowed)return <section className="calculator-panel"><p>{current.error||"This account is not authorized to moderate listings."}</p><Link href="/account" className="outline-btn mt-4">Back to account</Link></section>;
  return <div className="space-y-4">
    <p className="text-muted">Review seller-submitted listings and photos before they appear on the public bulletin. Review reported content separately.</p>
    <div className="flex flex-wrap gap-2" role="group" aria-label="Review queue">
      {([["pending","Pending review"],["reported","Reports"],["history","History"],["appeals","Appeals"]] as const).map(([value,label])=><button key={value} aria-pressed={filter===value} className={filter===value?"primary-btn":"outline-btn"} disabled={busy} onClick={()=>{setFilter(value);setNotice("");}}>{label}</button>)}
      <button className="outline-btn" disabled={busy} onClick={()=>setRefresh(v=>v+1)}>Refresh</button>
    </div>
    <p role="status" className="text-sm">{notice||current.error}</p>
    {filter==="appeals"?current.appeals.length?current.appeals.map(item=><AppealCard key={item.id} item={item} busy={busy} onResolve={(decision,note)=>void resolveAppeal(item,decision,note)}/>):<p className="calculator-panel">No pending account appeals.</p>:filter==="history"?current.history.length?current.history.map(item=><article key={item.id} className="calculator-panel"><h2 className="font-bold text-green-d">{item.title??"Deleted listing"}</h2><p>{item.action.replaceAll("_"," ")} · {item.before_status} → {item.after_status}</p><p className="whitespace-pre-wrap">{item.reason}</p><p className="fine-print">{dateTime(item.created_at)}</p></article>):<p className="calculator-panel">No moderation history yet.</p>:
      current.items.length?current.items.map(item=><ReviewCard key={item.id+":"+item.content_revision} item={item} photo={item.photo_path?current.photos[item.photo_path]:undefined} busy={busy} onReview={(action,reason)=>void moderate(item,action,reason)} onAccountAction={(action,days,reason)=>void accountAction(item,action,days,reason)}/>):<p className="calculator-panel">{filter==="pending"?"No listings awaiting review.":"No unresolved reports."}</p>}
    <p className="fine-print">Showing up to 50 records. Do not approve prohibited items, individual meat cuts, raw milk, companion animals, wild game, or unclear share arrangements. Manual approval is not a legal or food-safety certification.</p>
  </div>;
}
function ReviewCard({item,photo,busy,onReview,onAccountAction}:{item:QueueItem;photo?:string;busy:boolean;onReview:(action:Action,reason:string)=>void;onAccountAction:(action:AccountAction,days:number,reason:string)=>void}){
  const [reason,setReason]=useState(""),[checked,setChecked]=useState(false),[loadedPhoto,setLoadedPhoto]=useState("");
  const hasReason=reason.trim().length>=3,photoOK=!item.photo_path||!!photo&&loadedPhoto===photo;
  const category=categories.find(c=>c.key===item.category);
  return <article className="calculator-panel space-y-4">
    <div className="flex flex-wrap justify-between gap-2"><div><p className="text-sm text-muted">{category?.label??item.category} · {kindLabels[item.kind]} · {item.status}</p><h2 className="text-xl font-bold text-green-d break-words">{item.title}</h2><p className="text-sm break-words">{item.display_name} · {item.city}, {item.state}</p></div><p className="fine-print">Expires {dateTime(item.expires_at,item.time_zone)}</p></div>
    {item.photo_path&&(photo?<div className="rounded-xl bg-stone-100 overflow-hidden">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo} alt="Seller-submitted listing photo for review" className="w-full max-h-[450px] object-contain" onLoad={()=>setLoadedPhoto(photo)} onError={()=>setLoadedPhoto("")}/>
    </div>:<p className="text-sm text-muted">Photo unavailable. Refresh to try again.</p>)}
    <p className="whitespace-pre-wrap break-words">{item.description}</p>
    <div className="flex flex-wrap gap-x-5 gap-y-1 text-sm">
      {item.price_usd!==null&&<span>{dollars(item.price_usd)} / {item.price_unit?unitLabels[item.price_unit]:"unit"}</span>}
      <span>Qty: {item.quantity}</span>{item.species&&<span>{speciesLabels[item.species]}</span>}{item.share_size&&<span>{item.share_size} share</span>}
      {item.livestock_breed&&<span>Breed: {item.livestock_breed}</span>}{item.livestock_age&&<span>Age: {item.livestock_age}</span>}{item.livestock_sex&&<span>{livestockSexLabels[item.livestock_sex]}</span>}{item.livestock_purpose&&<span>{livestockPurposeLabels[item.livestock_purpose]}</span>}
      {item.processing_date&&<span>Processing: {item.processing_date}</span>}{item.need_by&&<span>Need by: {item.need_by}</span>}
      {item.butcher_rate!==null&&<span>Separate butcher rate: {dollars(item.butcher_rate)} / lb</span>}
      {item.butcher_flat_fee!==null&&<span>Separate flat fee: {dollars(item.butcher_flat_fee)} per {item.butcher_fee_scope}</span>}
    </div>
    {(foodKindLabel(item.food_kind)||item.food_notes)&&<p className="text-sm">Product details: {foodKindLabel(item.food_kind)} {item.food_notes}</p>}
    {!!item.production_traits?.filter(isTrait).length&&<p className="text-sm">Production details: {item.production_traits.filter(isTrait).map(t=>traitLabels[t]).join(", ")} (self-reported)</p>}
    <p className="fine-print">Seller attestations: {item.lawful_attestation?"listing rules confirmed":"not confirmed"}{item.own_flock_farm_pickup?", own-flock farm pickup":""}{item.pasteurized_dairy?", pasteurized dairy":""}{item.pre_slaughter_share?", pre-slaughter share":""}.</p>
    {!!item.reports.length&&<section className="rounded-xl border border-stone-300 p-3"><h3 className="font-bold">{item.reports.length} unresolved report{item.reports.length===1?"":"s"}</h3>{item.reports.map((r,i)=><div className="mt-2 text-sm break-words" key={i}><b>{r.reason}</b> · {dateTime(r.created_at)}<p className="whitespace-pre-wrap">{r.note}</p></div>)}</section>}
    <label className="field">Review note<textarea maxLength={500} rows={2} value={reason} onChange={e=>setReason(e.target.value)} placeholder="Required for rejection, removal, or dismissal"/></label>
    {item.status==="pending"&&<label className="check-row"><input type="checkbox" checked={checked} onChange={e=>setChecked(e.target.checked)}/>I reviewed the listing, photo (if provided), and restrictions.</label>}
    <div className="flex flex-wrap gap-2">
      {item.status==="pending"&&<><button className="primary-btn" disabled={busy||!checked||!photoOK} onClick={()=>onReview("approve",reason)}>{actionNames.approve}</button><button className="outline-btn" disabled={busy||!hasReason} onClick={()=>onReview("reject",reason)}>{actionNames.reject}</button></>}
      {item.status==="active"&&<button className="outline-btn" disabled={busy||!hasReason} onClick={()=>onReview("remove",reason)}>{actionNames.remove}</button>}
      {!!item.reports.length&&<button className="outline-btn" disabled={busy||!hasReason} onClick={()=>onReview("dismiss_reports",reason)}>{actionNames.dismiss_reports}</button>}
    </div>
    <AccountActionForm busy={busy} onAction={onAccountAction}/>
  </article>;
}

function AccountActionForm({busy,onAction}:{busy:boolean;onAction:(action:AccountAction,days:number,reason:string)=>void}){
  const [action,setAction]=useState<AccountAction>("warn"),[days,setDays]=useState(7),[reason,setReason]=useState(""),[confirmed,setConfirmed]=useState(false);
  return <details className="border-t border-line pt-3"><summary className="font-bold text-green-d cursor-pointer">Account action</summary><form className="mt-3 space-y-3" onSubmit={e=>{e.preventDefault();if(confirmed)onAction(action,days,reason.trim());}}>
    <label className="field">Action<select value={action} onChange={e=>{setAction(e.target.value as AccountAction);setConfirmed(false);}}>{Object.entries(actionLabels).map(([value,label])=><option key={value} value={value}>{label}</option>)}</select></label>
    {action!=="warn"&&<label className="field">Duration<select value={days} onChange={e=>{setDays(Number(e.target.value));setConfirmed(false);}}>{[1,7,30].map(d=><option key={d} value={d}>{d} day{d===1?"":"s"}</option>)}</select></label>}
    <p className="fine-print">{action==="warn"?"A private notice only; no account privileges change.":action==="restrict"?"Prevents new listings, edits, renewals and photo uploads. Existing approved listings remain unless separately removed.":"Hides the seller’s public profile and active/pending listings, and blocks new posting and messaging. Listings do not automatically return after expiration or appeal."}</p>
    <label className="field">Reason shown to account holder<textarea value={reason} onChange={e=>{setReason(e.target.value);setConfirmed(false);}} minLength={5} maxLength={500} required/></label>
    <label className="check-row"><input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} required/>I reviewed the evidence and understand this action affects the account. Do not include reporter identity or private information.</label>
    <button className="outline-btn" disabled={busy||!confirmed||reason.trim().length<5}>Record account action</button>
  </form></details>;
}
function AppealCard({item,busy,onResolve}:{item:Appeal;busy:boolean;onResolve:(decision:"uphold"|"lift",note:string)=>void}){
  const [note,setNote]=useState("");
  return <article className="calculator-panel space-y-3"><h2 className="font-bold text-green-d">{actionLabels[item.action]} · {item.display_name??"Account"}</h2><p className="text-sm"><b>Original reason:</b> {item.reason}</p><p className="text-sm whitespace-pre-wrap break-words"><b>Appeal:</b> {item.appeal}</p><p className="fine-print">Submitted {dateTime(item.appealed_at)}</p>
    <label className="field">Decision explanation (visible to account holder)<textarea minLength={5} maxLength={500} value={note} onChange={e=>setNote(e.target.value)}/></label>
    <div className="flex flex-wrap gap-2"><button className="primary-btn" disabled={busy||note.trim().length<5} onClick={()=>onResolve("lift",note.trim())}>Lift action</button><button className="outline-btn" disabled={busy||note.trim().length<5} onClick={()=>onResolve("uphold",note.trim())}>Uphold action</button></div>
    <p className="fine-print">Lifting a suspension does not automatically republish listings.</p></article>;
}
