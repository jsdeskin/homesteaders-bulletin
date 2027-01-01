"use client";
import {useState} from "react";
import {getBulletinClient} from "@/lib/bulletin-client";
import {kindLabels,speciesLabels,unitLabels,livestockSexLabels,livestockPurposeLabels,unitsFor,type Draft} from "@/lib/listing-draft";
import {foodKindLabel,foodKindsFor} from "@/lib/priority-categories";
import {isRegion,regionOptions,validPostalCode} from "@/lib/regions";
import {categoryLabel} from "@/lib/data";
import {guidedDraft,type Suggestion} from "@/lib/guided-draft";
import {refineReviewedDraft} from "@/lib/ai-draft-review";
export function SellerDraftAssistant({enabled,onApply}:{enabled:boolean;onApply:(patch:Partial<Draft>)=>void}){
  const [notes,setNotes]=useState(""),[suggestion,setSuggestion]=useState<Suggestion|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const [details,setDetails]=useState("");
  async function generate(source=notes){
    setBusy(true);setStatus("");
    try{
      const client=getBulletinClient();if(!client)throw new Error("Sign in to use AI drafting.");
      const {data}=await client.auth.getSession();
      const res=await fetch("/api/seller-draft",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data.session?.access_token??"")},body:JSON.stringify({notes:source})});
      const value=await res.json();
      if(!res.ok){
        if(!suggestion&&[429,503].includes(res.status)){
          const local=guidedDraft(source);
          if(local.allowed){setSuggestion(local);setDetails("");setStatus("AI is unavailable or at its daily limit. Your draft was created on this device instead. You can update and use it without another AI request.");return;}
        }
        throw new Error(value.message??"Draft unavailable.");
      }
      setSuggestion(value as Suggestion);setDetails("");setStatus("AI draft ready. Confirm every detail before using it.");
    }catch(e){setStatus((e instanceof Error?e.message:"Draft unavailable.")+(suggestion?" Your current draft is unchanged.":" You can still create a draft on this device."));}finally{setBusy(false);}
  }
  function localDraft(source=notes){
    setSuggestion(null);setDetails("");setStatus("");
    const draft=guidedDraft(source);
    if(!draft.allowed){setStatus(draft.reason);return;}
    setSuggestion(draft);setStatus("Draft created on this device. Verify the details before using it.");
  }
  function refine(additional=details){
    if(!suggestion||!additional.trim()||busy)return;
    const answer=additional.trim();
    const state=regionOptions.find(([key,region])=>[key.toLowerCase(),region.name.toLowerCase()].includes(answer.toLowerCase()));
    const clarified=!suggestion.postal_code&&validPostalCode(answer)?"ZIP: "+answer:
      !suggestion.state&&state?"State: "+state[0]:
      suggestion.quantity===null&&/^(?:[0-9]{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/i.test(answer)?"Quantity: "+answer:answer;
    const source=notes.trim().endsWith("\n"+clarified)?notes.trim():notes.trim()+"\n"+clarified;
    if(source.length>2000){setStatus("Keep your combined notes under 2,000 characters.");return;}
    const updated=refineReviewedDraft(source,suggestion,clarified);
    if(!updated.allowed){setStatus(updated.reason+" Your current draft is unchanged.");return;}
    setNotes(source);setSuggestion(updated);setDetails("");
    setStatus("Updated your draft from the details you provided. No additional AI request needed.");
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
  return <details className="calculator-panel">
    <summary className="cursor-pointer font-extrabold text-green-d">Help me write my listing</summary>
    <div className="space-y-3 mt-3">
      <p className="text-sm text-muted">Tell us what you have in your own words. Type or use your phone keyboard’s microphone. We’ll suggest a listing and ask about missing details.</p>
      <label className="field">Tell us what you are selling or looking for<textarea rows={4} value={notes} maxLength={2000} disabled={busy} onChange={e=>{setNotes(e.target.value);setSuggestion(null);setDetails("");setStatus("");}} placeholder="Describe the animals or goods, quantity, price and pickup area…"/></label>
      <p className="fine-print">Keep contact, exact addresses and payment details out of your notes. {enabled?"Choosing AI sends your typed or dictated notes to the AI provider.":"The on-device helper keeps your notes on this device."} Nothing is published automatically.</p>
      <div className="flex flex-wrap gap-2">
        {enabled&&<button className="primary-btn" type="button" disabled={busy||notes.trim().length<10} onClick={()=>void generate()}>{busy?"Drafting…":"Generate AI draft"}</button>}
        <button className={enabled?"outline-btn":"primary-btn"} type="button" disabled={busy||notes.trim().length<10} onClick={()=>localDraft()}>Create draft on device</button>
      </div>
      {!enabled&&<p className="fine-print">The on-device draft helper is available now. AI drafting requires a verified account and enabled provider.</p>}
      {suggestion&&<section className="rounded-xl bg-[#e7ede2] p-4 space-y-3" aria-label="Draft review">
        <h3 className="font-extrabold">Review this suggestion</h3>
        <p className="font-bold">{suggestion.title||"Title still needed"}</p>
        <p className="text-sm whitespace-pre-wrap">{suggestion.description}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {([
            ["Listing type",suggestion.kind&&kindLabels[suggestion.kind as keyof typeof kindLabels]],
            ["Category",suggestion.category&&categoryLabel[suggestion.category]],
            ["Animal",suggestion.species&&speciesLabels[suggestion.species as keyof typeof speciesLabels]],
            ["Product",foodKindLabel(suggestion.food_kind)],
            ["Breed / age",[suggestion.livestock_breed,suggestion.livestock_age].filter(Boolean).join(" · ")],
            ["Purpose",suggestion.livestock_purpose&&livestockPurposeLabels[suggestion.livestock_purpose as keyof typeof livestockPurposeLabels]],
            ["Sex / class",suggestion.livestock_sex&&livestockSexLabels[suggestion.livestock_sex as keyof typeof livestockSexLabels]],
            ["Share size",suggestion.share_size],
            ["Quantity",suggestion.quantity===null?"Not yet specified":String(suggestion.quantity)],
            ["Price",suggestion.kind==="sale"?(suggestion.price_usd===null?"Not yet specified":"$"+suggestion.price_usd+(suggestion.price_unit?" / "+unitLabels[suggestion.price_unit as keyof typeof unitLabels]:" (confirm unit)")):null],
            ["Pickup area",[suggestion.city,suggestion.state,suggestion.postal_code].filter(Boolean).join(", ")]
          ] as const).filter(([,value])=>!!value).map(([label,value])=><div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>)}
        </dl>
        <div className="space-y-2 border-t border-line pt-3">
          {suggestion.questions.length>0?<><h4 className="font-bold text-sm">A few details to confirm</h4><ul className="text-sm list-disc pl-5">{suggestion.questions.map((q,i)=><li key={i}>{q}</li>)}</ul></>:<p className="text-sm font-bold text-green-d">All essential draft details captured.</p>}
          <label className="field">Add any missing details<textarea rows={3} value={details} maxLength={1000} disabled={busy} onChange={e=>setDetails(e.target.value)} placeholder="For example: Pickup in Entiat, WA 98822. Two available, $120 each." /></label>
          <button className="outline-btn" type="button" disabled={busy||!details.trim()} onClick={()=>refine()}>Update draft</button>
        </div>
        <DraftCorrections key={JSON.stringify([suggestion.quantity,suggestion.price_usd,suggestion.price_unit,suggestion.city,suggestion.state,suggestion.postal_code])} suggestion={suggestion} busy={busy} onSave={refine}/>
        {enabled&&<button type="button" className="outline-btn" disabled={busy||!!details.trim()} onClick={()=>void generate(notes)}>Polish wording with AI</button>}
        <p className="fine-print">These are suggestions, not verified facts. You can correct every field, supply missing details and add your own photo in the form below.</p>
        <button className="primary-btn w-full sm:w-auto" type="button" disabled={busy} onClick={()=>apply(suggestion)}>Use draft and review</button>
      </section>}
      <p role="status" className="text-sm">{status}</p>
    </div>
  </details>;
}


function DraftCorrections({suggestion,busy,onSave}:{suggestion:Suggestion;busy:boolean;onSave:(text:string)=>void}){
  const [quantity,setQuantity]=useState(suggestion.quantity?.toString()??"");
  const [price,setPrice]=useState(suggestion.price_usd?.toString()??""),[unit,setUnit]=useState(suggestion.price_unit??"");
  const [city,setCity]=useState(suggestion.city??""),[state,setState]=useState(suggestion.state??""),[zip,setZip]=useState(suggestion.postal_code??"");
  const [error,setError]=useState("");
  function save(){
    if(quantity&&(!/^\d{1,4}$/.test(quantity)||Number(quantity)<1||Number(quantity)>1000)){setError("Enter a quantity from 1 to 1,000.");return;}
    if(price&&(!/^\d+(?:\.\d{1,2})?$/.test(price)||Number(price)<=0||Number(price)>99999999.99)){setError("Enter a valid positive price.");return;}
    if(zip&&!validPostalCode(zip)){setError("Enter a valid five-digit ZIP.");return;}
    const details=[];
    if(quantity)details.push("Quantity: "+quantity);
    if(suggestion.kind==="sale"&&price)details.push("Price: $"+price+(unit?" per "+(unit==="lb_hanging"?"lb hanging weight":unit==="lb_live"?"lb live weight":unit.replace("_"," ")):""));
    if(city.trim())details.push("City: "+city.trim());
    if(state)details.push("State: "+state);
    if(zip)details.push("ZIP: "+zip);
    if(!details.length){setError("Enter at least one detail.");return;}
    setError("");onSave(details.join("\n"));
  }
  return <details className="rounded-lg border border-line bg-paper p-3">
    <summary className="font-bold text-green-d cursor-pointer text-sm">Edit quantity, price or pickup details directly</summary>
    <div className="space-y-3 mt-3">
      <label className="field">Draft quantity<input inputMode="numeric" value={quantity} maxLength={4} onChange={e=>setQuantity(e.target.value)} /></label>
      {suggestion.kind==="sale"&&<div className="form-grid"><label className="field">Draft price ($)<input inputMode="decimal" value={price} onChange={e=>setPrice(e.target.value)}/></label><label className="field">Draft price unit<select value={unit} onChange={e=>setUnit(e.target.value)}><option value="">Choose unit</option>{unitsFor(suggestion.category??"produce").map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div>}
      <label className="field">Draft pickup city<input value={city} maxLength={60} onChange={e=>setCity(e.target.value)}/></label>
      <div className="form-grid"><label className="field">Draft pickup state<select value={state} onChange={e=>setState(e.target.value)}><option value="">Choose state</option>{regionOptions.map(([key,region])=><option key={key} value={key}>{region.name}</option>)}</select></label><label className="field">Draft pickup ZIP<input inputMode="numeric" value={zip} maxLength={5} onChange={e=>setZip(e.target.value)}/></label></div>
      {error&&<p role="alert" className="text-sm">{error}</p>}
      <button type="button" className="outline-btn" disabled={busy} onClick={save}>Save these details</button>
    </div>
  </details>;
}
