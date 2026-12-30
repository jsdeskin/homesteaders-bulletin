"use client";
import {useState} from "react";
import {getBulletinClient} from "@/lib/bulletin-client";
import {kindLabels,speciesLabels,unitLabels,type Draft} from "@/lib/listing-draft";
import {categoryLabel} from "@/lib/data";
type Suggestion={title:string|null;description:string|null;category:string|null;kind:string|null;species:string|null;share_size:string|null;quantity:number|null;price_usd:number|null;price_unit:string|null;city:string|null;questions:string[]};
export function SellerDraftAssistant({enabled,onApply}:{enabled:boolean;onApply:(patch:Partial<Draft>)=>void}){
  const [notes,setNotes]=useState(""),[suggestion,setSuggestion]=useState<Suggestion|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  async function generate(){setBusy(true);setStatus("");setSuggestion(null);try{const {data}=await getBulletinClient()!.auth.getSession();const res=await fetch("/api/seller-draft",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data.session?.access_token??"")},body:JSON.stringify({notes})});const value=await res.json();if(!res.ok)throw new Error(value.message??"Draft unavailable.");setSuggestion(value as Suggestion);}catch(e){setStatus(e instanceof Error?e.message:"Draft unavailable.");}finally{setBusy(false);}}
  function apply(s:Suggestion){
    const patch:Partial<Draft>={};
    if(s.category&&Object.hasOwn(categoryLabel,s.category))patch.category=s.category;
    if(s.kind&&Object.hasOwn(kindLabels,s.kind))patch.kind=s.kind as Draft["kind"];
    if(s.species&&Object.hasOwn(speciesLabels,s.species))patch.species=s.species as Draft["species"];
    if(s.share_size&&["whole","half","quarter"].includes(s.share_size))patch.share_size=s.share_size as Draft["share_size"];
    if(s.price_unit&&Object.hasOwn(unitLabels,s.price_unit))patch.price_unit=s.price_unit as Draft["price_unit"];
    if(s.title)patch.title=s.title;if(s.description)patch.description=s.description;if(s.city)patch.city=s.city;
    if(s.quantity!==null)patch.quantity=String(s.quantity);if(s.price_usd!==null)patch.price_usd=String(s.price_usd);
    onApply(patch);setSuggestion(null);setStatus("Draft added. Review every field and add your photo and confirmations before submitting.");
  }
  return <details className="calculator-panel"><summary className="cursor-pointer font-extrabold text-green-d">Help me write my listing</summary><div className="space-y-3 mt-3"><p className="text-sm text-muted">Describe what you have in your own words. Use your phone’s keyboard microphone to dictate. No automatic publication.</p><label className="field">Tell us what you are selling or looking for<textarea value={notes} maxLength={2000} onChange={e=>{setNotes(e.target.value);setSuggestion(null);}} placeholder="I have six 8-week-old piglets in Entiat, $150 each…"/></label><p className="fine-print">Do not enter personal contact information, payment details, or exact pickup addresses. If you request a draft, these notes are sent to the configured AI provider.</p><button className="outline-btn" type="button" disabled={!enabled||busy||notes.trim().length<10} onClick={()=>void generate()}>{busy?"Drafting…":"Generate draft"}</button>{!enabled&&<p className="fine-print">AI drafting is not enabled in this preview, or your account still needs verification.</p>}
  {suggestion&&<section className="rounded-xl bg-[#e7ede2] p-4 space-y-2"><h3 className="font-extrabold">Review this suggestion</h3><p className="font-bold">{suggestion.title}</p><p className="text-sm whitespace-pre-wrap">{suggestion.description}</p><p className="text-sm">{[suggestion.category&&categoryLabel[suggestion.category],suggestion.species,suggestion.quantity!==null?suggestion.quantity+" available":"",suggestion.price_usd!==null?"$"+suggestion.price_usd:""].filter(Boolean).join(" · ")}</p>{suggestion.questions.length>0&&<ul className="text-sm list-disc pl-5">{suggestion.questions.map((q,i)=><li key={i}>{q}</li>)}</ul>}<button className="primary-btn" type="button" onClick={()=>apply(suggestion)}>Use draft and review</button></section>}<p role="status" className="text-sm">{status}</p></div></details>;
}
