"use client";
import {useState} from "react";
import {getBulletinClient} from "@/lib/bulletin-client";
import {kindLabels,speciesLabels,unitLabels,livestockSexLabels,livestockPurposeLabels,type Draft} from "@/lib/listing-draft";
import {foodKindLabel,foodKindsFor} from "@/lib/priority-categories";
import {isRegion} from "@/lib/regions";
import {categoryLabel} from "@/lib/data";
import {guidedDraft,type Suggestion} from "@/lib/guided-draft";
export function SellerDraftAssistant({enabled,onApply}:{enabled:boolean;onApply:(patch:Partial<Draft>)=>void}){
  const [notes,setNotes]=useState(""),[suggestion,setSuggestion]=useState<Suggestion|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  async function generate(){setBusy(true);setStatus("");setSuggestion(null);try{const {data}=await getBulletinClient()!.auth.getSession();const res=await fetch("/api/seller-draft",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data.session?.access_token??"")},body:JSON.stringify({notes})});const value=await res.json();if(!res.ok)throw new Error(value.message??"Draft unavailable.");setSuggestion(value as Suggestion);}catch(e){setStatus(e instanceof Error?e.message:"Draft unavailable.");}finally{setBusy(false);}}
  function localDraft(){
    setSuggestion(null);setStatus("");
    const draft=guidedDraft(notes);
    if(!draft.allowed){setStatus(draft.reason);return;}
    setSuggestion(draft);setStatus("Draft created on this device. Verify the details before using it.");
  }
  function apply(s:Suggestion){
    const patch:Partial<Draft>={};
    if(s.category&&Object.hasOwn(categoryLabel,s.category))patch.category=s.category;
    if(s.kind&&Object.hasOwn(kindLabels,s.kind))patch.kind=s.kind as Draft["kind"];
    if(s.species&&Object.hasOwn(speciesLabels,s.species))patch.species=s.species as Draft["species"];
    if(s.share_size&&["whole","half","quarter"].includes(s.share_size))patch.share_size=s.share_size as Draft["share_size"];
    if(s.price_unit&&Object.hasOwn(unitLabels,s.price_unit))patch.price_unit=s.price_unit as Draft["price_unit"];
    if(s.postal_code)patch.postal_code=s.postal_code;
    if(s.state&&isRegion(s.state)){patch.state=s.state;patch.time_zone="";}
    if(s.category==="livestock"){
      if(s.livestock_breed)patch.livestock_breed=s.livestock_breed;
      if(s.livestock_age)patch.livestock_age=s.livestock_age;
      if(s.livestock_sex&&Object.hasOwn(livestockSexLabels,s.livestock_sex))patch.livestock_sex=s.livestock_sex as Draft["livestock_sex"];
      if(s.livestock_purpose&&Object.hasOwn(livestockPurposeLabels,s.livestock_purpose))patch.livestock_purpose=s.livestock_purpose as Draft["livestock_purpose"];
    }
    if(s.food_kind&&s.category&&Object.hasOwn(foodKindsFor(s.category),s.food_kind))patch.food_kind=s.food_kind;
    if(s.title)patch.title=s.title;if(s.description)patch.description=s.description;if(s.city)patch.city=s.city;
    if(s.quantity!==null)patch.quantity=String(s.quantity);if(s.price_usd!==null)patch.price_usd=String(s.price_usd);
    onApply(patch);setSuggestion(null);setStatus("Draft added. Review every field and add your photo and confirmations before submitting.");
  }
  return <details className="calculator-panel"><summary className="cursor-pointer font-extrabold text-green-d">Help me write my listing</summary><div className="space-y-3 mt-3"><p className="text-sm text-muted">Describe what you have in your own words. Use your phone’s keyboard microphone to dictate. No automatic publication.</p><label className="field">Tell us what you are selling or looking for<textarea value={notes} maxLength={2000} onChange={e=>{setNotes(e.target.value);setSuggestion(null);}} placeholder="Describe the animals or goods, quantity, price and pickup area…"/></label><p className="fine-print">Do not enter personal contact information, payment details, or exact pickup addresses. The on-device helper does not send your notes anywhere. AI drafting, when enabled, sends only your typed or dictated notes to the configured AI provider.</p><div className="flex flex-wrap gap-2"><button className="outline-btn" type="button" disabled={busy||notes.trim().length<10} onClick={localDraft}>Create draft on device</button>{enabled&&<button className="primary-btn" type="button" disabled={busy||notes.trim().length<10} onClick={()=>void generate()}>{busy?"Drafting…":"Generate AI draft"}</button>}</div>{!enabled&&<p className="fine-print">The on-device draft helper is available now. AI drafting requires a verified account and enabled provider.</p>}
  {suggestion&&<section className="rounded-xl bg-[#e7ede2] p-4 space-y-2"><h3 className="font-extrabold">Review this suggestion</h3><p className="font-bold">{suggestion.title}</p><p className="text-sm whitespace-pre-wrap">{suggestion.description}</p><p className="text-sm">{[suggestion.category&&categoryLabel[suggestion.category],suggestion.species,foodKindLabel(suggestion.food_kind),suggestion.livestock_breed,suggestion.livestock_age,suggestion.livestock_sex,suggestion.livestock_purpose?.replaceAll("_"," "),[suggestion.city,suggestion.state,suggestion.postal_code].filter(Boolean).join(" "),suggestion.quantity!==null?suggestion.quantity+" available":"",suggestion.price_usd!==null?"$"+suggestion.price_usd:""].filter(Boolean).join(" · ")}</p>{suggestion.questions.length>0&&<ul className="text-sm list-disc pl-5">{suggestion.questions.map((q,i)=><li key={i}>{q}</li>)}</ul>}<button className="primary-btn" type="button" onClick={()=>apply(suggestion)}>Use draft and review</button></section>}<p role="status" className="text-sm">{status}</p></div></details>;
}
