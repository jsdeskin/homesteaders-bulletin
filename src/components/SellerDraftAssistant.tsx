"use client";
import {useState} from "react";
import {getBulletinClient} from "@/lib/bulletin-client";
import {kindLabels,speciesLabels,unitLabels,livestockSexLabels,livestockPurposeLabels,unitsFor,type Draft} from "@/lib/listing-draft";
import {foodKindLabel} from "@/lib/priority-categories";
import {regionOptions,validPostalCode} from "@/lib/regions";
import {categoryLabel} from "@/lib/data";
import {guidedDraft,type Suggestion} from "@/lib/guided-draft";
import {refineReviewedDraft} from "@/lib/ai-draft-review";
import {extractDraftFacts} from "@/lib/draft-facts";
import {traitLabels} from "@/lib/listing-traits";
import {ListingInterview} from "./ListingInterview";
import {suggestionPatch,cleanInterviewPatch,supplementalFacts,previewSuggestion,interviewQuestions,answerNote,type InterviewQuestion,type InterviewKey,type InterviewAnswer} from "@/lib/listing-interview";
export function SellerDraftAssistant({enabled,now,photoSelected,onApply}:{enabled:boolean;now:string;photoSelected:boolean;onApply:(patch:Partial<Draft>)=>void}){
  const [notes,setNotes]=useState(""),[suggestion,setSuggestion]=useState<Suggestion|null>(null),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const [details,setDetails]=useState(""),[answers,setAnswers]=useState<Partial<Draft>>({}),[skipped,setSkipped]=useState<InterviewKey[]>([]);
  const suggested=suggestion?suggestionPatch(suggestion):{};
  const known=cleanInterviewPatch({...suggested,...supplementalFacts(notes,{...suggested,...answers}),...answers});
  const shown=suggestion?previewSuggestion(suggestion,known):null;
  const questions=shown?interviewQuestions(known,now,skipped):[];
  const supplementalKeys=["time_zone","need_by","processing_date","butcher_rate","butcher_flat_fee","butcher_fee_scope","production_traits","food_notes"] as const;
  function keepSupplemental(p:Partial<Draft>){
    return Object.fromEntries(supplementalKeys.filter(k=>p[k]!==undefined).map(k=>[k,p[k]])) as Partial<Draft>;
  }
  function saveAnswer(q:InterviewQuestion,value:InterviewAnswer){
    if(!shown||busy)return;
    const next={...known,[q.key]:value} as Partial<Draft>;
    if(q.key==="category"&&value!==known.category){
      for(const key of ["species","share_size","price_unit","livestock_breed","livestock_age","livestock_sex","livestock_purpose","production_traits","food_kind","food_notes","processing_date","butcher_rate","butcher_flat_fee","butcher_fee_scope"] as const)delete next[key];
      setSkipped([]);
    }
    if(q.key==="species"&&value!==known.species){
      for(const key of ["share_size","livestock_breed","livestock_age","livestock_sex","livestock_purpose","production_traits"] as const)delete next[key];
      setSkipped([]);
    }
    if(q.key==="state"&&value!==known.state)delete next.time_zone;
    const clean=cleanInterviewPatch(next);
    setSuggestion(previewSuggestion(shown,clean));
    setAnswers(old=>{
      const explicit={...old,...keepSupplemental(clean),[q.key]:value};
      return Object.fromEntries(Object.entries(explicit).filter(([key])=>Object.hasOwn(clean,key))) as Partial<Draft>;
    });
    const fact=answerNote(q.key,value);
    if(fact&&notes.length+fact.length+1<=2000)setNotes(old=>old.trim()+"\n"+fact);
    setStatus("Answer saved. The posting form will use it when you apply the draft.");
  }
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
      const next=value as Suggestion;
      setSuggestion(shown?previewSuggestion(next,{...known,title:next.title??known.title,description:next.description??known.description}):next);
      setAnswers(old=>{const copy={...old};delete copy.title;delete copy.description;return copy;});
      setDetails("");setStatus("AI draft ready. Confirm every detail before using it.");
    }catch(e){setStatus((e instanceof Error?e.message:"Draft unavailable.")+(suggestion?" Your current draft is unchanged.":" You can still create a draft on this device."));}finally{setBusy(false);}
  }
  function localDraft(source=notes){
    setSuggestion(null);setDetails("");setStatus("");setAnswers({});setSkipped([]);
    const draft=guidedDraft(source);
    if(!draft.allowed){setStatus(draft.reason);return;}
    setSuggestion(draft);setStatus("Draft created on this device. Verify the details before using it.");
  }
  function refine(additional=details){
    if(!shown||!additional.trim()||busy)return;
    const answer=additional.trim();
    const state=regionOptions.find(([key,region])=>[key.toLowerCase(),region.name.toLowerCase()].includes(answer.toLowerCase()));
    const clarified=!shown.postal_code&&validPostalCode(answer)?"ZIP: "+answer:
      !shown.state&&state?"State: "+state[0]:
      shown.quantity===null&&/^(?:[0-9]{1,4}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)$/i.test(answer)?"Quantity: "+answer:answer;
    const source=notes.trim().endsWith("\n"+clarified)?notes.trim():notes.trim()+"\n"+clarified;
    if(source.length>2000){setStatus("Keep your combined notes under 2,000 characters.");return;}
    const updated=refineReviewedDraft(source,shown,clarified);
    if(!updated.allowed){setStatus(updated.reason+" Your current draft is unchanged.");return;}
    setNotes(source);setSuggestion(updated);
    setAnswers(old=>{
      const detected=extractDraftFacts(clarified,updated.category,updated.kind);
      const explicitUpdate=supplementalFacts(clarified,suggestionPatch(updated));
      const changed=new Set([...Object.entries(detected).filter(([,value])=>value!==null).map(([key])=>key),...Object.keys(explicitUpdate)]);
      const preserved=Object.fromEntries(Object.entries(old).filter(([key])=>!changed.has(key))) as Partial<Draft>;
      return {...preserved,...explicitUpdate};
    });setDetails("");
    setStatus("Updated your draft from the details you provided. No additional AI request needed.");
  }
  function apply(){
    onApply(known);setSuggestion(null);setAnswers({});setSkipped([]);setStatus("Draft added. Review every field and add your photo and confirmations before submitting.");
  }
  return <details className="calculator-panel">
    <summary className="cursor-pointer font-extrabold text-green-d">Help me write my listing</summary>
    <div className="space-y-3 mt-3">
      <p className="text-sm text-muted">Tell us what you have in your own words. Type or use your phone keyboard’s microphone. We’ll suggest a listing and ask about missing details.</p>
      <label className="field">Tell us what you are selling or looking for<textarea rows={4} value={notes} maxLength={2000} disabled={busy} onChange={e=>{setNotes(e.target.value);setSuggestion(null);setDetails("");setStatus("");setAnswers({});setSkipped([]);}} placeholder="Describe the animals or goods, quantity, price and pickup area…"/></label>
      <p className="fine-print">Keep contact, exact addresses and payment details out of your notes. {enabled?"Choosing AI sends your typed or dictated notes to the AI provider.":"The on-device helper keeps your notes on this device."} Nothing is published automatically.</p>
      <div className="flex flex-wrap gap-2">
        {enabled&&<button className="primary-btn" type="button" disabled={busy||notes.trim().length<10} onClick={()=>void generate()}>{busy?"Drafting…":"Generate AI draft"}</button>}
        <button className={enabled?"outline-btn":"primary-btn"} type="button" disabled={busy||notes.trim().length<10} onClick={()=>localDraft()}>Create draft on device</button>
      </div>
      {!enabled&&<p className="fine-print">The on-device draft helper is available now. AI drafting requires a verified account and enabled provider.</p>}
      {shown&&<section className="rounded-xl bg-[#e7ede2] p-4 space-y-3" aria-label="Draft review">
        <h3 className="font-extrabold">Review this suggestion</h3>
        <p className="font-bold">{shown.title||"Title still needed"}</p>
        <p className="text-sm whitespace-pre-wrap">{shown.description}</p>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          {([
            ["Listing type",shown.kind&&kindLabels[shown.kind as keyof typeof kindLabels]],
            ["Category",shown.category&&categoryLabel[shown.category]],
            ["Animal",shown.species&&speciesLabels[shown.species as keyof typeof speciesLabels]],
            ["Product",foodKindLabel(shown.food_kind)],
            ["Breed / age",[shown.livestock_breed,shown.livestock_age].filter(Boolean).join(" · ")],
            ["Purpose",shown.livestock_purpose&&livestockPurposeLabels[shown.livestock_purpose as keyof typeof livestockPurposeLabels]],
            ["Sex / class",shown.livestock_sex&&livestockSexLabels[shown.livestock_sex as keyof typeof livestockSexLabels]],
            ["Share size",shown.share_size],
            ["Quantity",shown.quantity===null?"Not yet specified":String(shown.quantity)],
            ["Price",shown.kind==="sale"?(shown.price_usd===null?"Not yet specified":"$"+shown.price_usd+(shown.price_unit?" / "+unitLabels[shown.price_unit as keyof typeof unitLabels]:" (confirm unit)")):null],
            ["Pickup area",[shown.city,shown.state,shown.postal_code].filter(Boolean).join(", ")],
            ["Need by",known.need_by],["Processing date",known.processing_date],["Time zone",known.time_zone],
            ["Butcher fee per lb",known.butcher_rate!==undefined&&known.butcher_rate!==""?"$"+known.butcher_rate:null],
            ["Butcher flat fee",known.butcher_flat_fee!==undefined&&known.butcher_flat_fee!==""?"$"+known.butcher_flat_fee+(known.butcher_fee_scope?" / "+known.butcher_fee_scope:""):null],
            ["Product details",known.food_notes],["Production practices",known.production_traits?.map(t=>traitLabels[t]).join(" · ")]
          ] as const).filter(([,value])=>!!value).map(([label,value])=><div key={label}><dt className="text-xs text-muted">{label}</dt><dd className="font-semibold break-words">{value}</dd></div>)}
        </dl>
        <div className="space-y-2 border-t border-line pt-3">
          <ListingInterview questions={questions} known={known} photoSelected={photoSelected} busy={busy} onAnswer={saveAnswer} onSkip={q=>setSkipped(old=>[...old,q.key])} onSkipOptional={()=>setSkipped(old=>[...old,...questions.filter(q=>!q.required).map(q=>q.key)])}/>
          <label className="field">Add any missing details<textarea rows={3} value={details} maxLength={1000} disabled={busy} onChange={e=>setDetails(e.target.value)} placeholder="For example: Pickup in Entiat, WA 98822. Two available, $120 each." /></label>
          <button className="outline-btn" type="button" disabled={busy||!details.trim()} onClick={()=>refine()}>Update draft</button>
        </div>
        <DraftCorrections key={JSON.stringify([shown.quantity,shown.price_usd,shown.price_unit,shown.city,shown.state,shown.postal_code])} suggestion={shown} busy={busy} onSave={refine}/>
        {enabled&&<button type="button" className="outline-btn" disabled={busy||!!details.trim()} onClick={()=>void generate(notes)}>Polish wording with AI</button>}
        <p className="fine-print">These are suggestions, not verified facts. You can correct every field, supply missing details and add your own photo in the form below.</p>
        <button className="primary-btn w-full sm:w-auto" type="button" disabled={busy} onClick={apply}>Use draft and review</button>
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
