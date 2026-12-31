"use client";
import {useState,useRef,useEffect} from "react";
import Link from "next/link";
import {regionOptions,regionZones,effectiveZone,zoneLabels,localDay} from "@/lib/regions";
import {categories} from "@/lib/data";
import {initialDraft,kindLabels,speciesLabels,unitLabels,livestockSexLabels,livestockPurposeLabels,sharesFor,validDraft,listingPayload,plusDays,type Draft,type Kind,type Species,type Unit} from "@/lib/listing-draft";
import {SellerDraftAssistant} from "@/components/SellerDraftAssistant";
import {useBulletinAccount} from "@/lib/use-bulletin-account";

async function preparePhoto(file:File){
  if(!file.type.startsWith("image/")||file.size>20*1024*1024)throw new Error("Choose an image smaller than 20 MB.");
  const image=await createImageBitmap(file);
  try{
    const canvas=document.createElement("canvas"),scale=Math.min(1,1600/Math.max(image.width,image.height));
    canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
    const context=canvas.getContext("2d");if(!context)throw new Error("Could not prepare photo.");
    context.drawImage(image,0,0,canvas.width,canvas.height);
    for(const quality of [.84,.65,.45]){
      const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,"image/webp",quality));
      if(blob?.type==="image/webp"&&blob.size<=2097152)return blob;
    }
    throw new Error("Image could not be compressed. Choose a smaller image.");
  }finally{image.close();}
}
export type EditListing={id:string;revision:string;photo:string|null;draft:Draft};
export function PostListingForm({now,editing}:{now:string;editing?:EditListing}){
  const {client,user,profile,verified,loading}=useBulletinAccount();
  const [draft,setDraft]=useState<Draft>(editing?.draft??initialDraft),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[submitted,setSubmitted]=useState(false);
  const message=useRef<HTMLParagraphElement>(null);
  const [preview,setPreview]=useState<{file:File;url:string}|null>(null);
  useEffect(()=>{if(!file)return;const url=URL.createObjectURL(file);const start=setTimeout(()=>setPreview({file,url}),0);return()=>{clearTimeout(start);URL.revokeObjectURL(url);};},[file]);
  const meat=draft.category==="meat",livestock=draft.category==="livestock",wanted=draft.kind==="wanted",sale=draft.kind==="sale";
  const state=draft.state||profile?.state||"",zone=effectiveZone(state,draft.time_zone),today=localDay(zone,new Date(now));
  const effectiveDraft={...draft,state,time_zone:zone};
  const ready=!!(client&&user&&verified&&profile?.is_public&&!loading);
  function set<K extends keyof Draft>(key:K,value:Draft[K]){setDraft(old=>({...old,[key]:value}));setNotice("");}
  function category(next:string){setDraft(old=>({...old,category:next,kind:next==="meat"&&!["sale","wanted"].includes(old.kind)?"sale":old.kind,price_unit:next==="meat"?"lb_hanging":next==="eggs"?"dozen":"each",species:"cattle",share_size:"whole",livestock_breed:"",livestock_age:"",livestock_sex:"",livestock_purpose:""}));setNotice("");}
  function alert(text:string){setNotice(text);requestAnimationFrame(()=>message.current?.focus());}
  if(submitted)return <div className="empty-board"><h2 className="text-xl font-extrabold text-green-d">{editing?"Changes submitted for review":"Submitted for review"}</h2><p>Your listing is private until approved. You can track its status from My listings.</p><Link href="/my-listings" className="primary-btn">My listings</Link></div>;
  return <form className="space-y-4" onSubmit={async e=>{
    e.preventDefault();const error=validDraft(effectiveDraft,!!(file||editing?.photo),today);if(error){alert(error);return;}
    if(!client||!user||!ready){alert("Your draft looks ready. Posting requires a verified account and a public seller profile; no data has been sent.");return;}
    setBusy(true);let path:string|null=null;
    try{
      const id=editing?.id??crypto.randomUUID();
      if(file){const blob=await preparePhoto(file);path=user.id+"/"+id+"/"+crypto.randomUUID()+".webp";const {error}=await client.storage.from("bulletin-photos").upload(path,blob,{contentType:"image/webp",upsert:false});if(error)throw new Error("Could not upload your photo. Please try again.");}
      const payload=listingPayload(effectiveDraft,id,user.id,path??editing?.photo??null);
      let error;
      if(editing){
        const changes:Record<string,unknown>={...payload};
        for(const key of ["id","seller_id","kind","category","need_by"])delete changes[key];
        const result=await client.rpc("bulletin_edit_listing",{p_id:id,p_revision:editing.revision,p_changes:changes});error=result.error;
      }else{const result=await client.from("bulletin_listings").insert(payload);error=result.error;}
      if(error)throw new Error("Could not submit: "+error.message);
      setSubmitted(true);
    }catch(e){if(path)await client.storage.from("bulletin-photos").remove([path]);alert(e instanceof Error?e.message:"Could not submit. Please try again.");}finally{setBusy(false);}
  }}>
    {!ready&&<div className="rounded-xl bg-[#e7ede2] p-4 text-sm text-green-d"><strong>{client?"Verified seller account required":"Draft preview"}</strong><p className="mt-1">{client?"Sign in, verify your email and phone, and publish your seller profile before submitting.":"Try the form freely. No photos or listings are uploaded in this preview."}</p>{client&&<Link className="back-link mt-2 inline-block" href="/account">Set up account →</Link>}</div>}
    {!editing&&<SellerDraftAssistant enabled={ready && process.env.NEXT_PUBLIC_BULLETIN_AI_ENABLED==="true"} onApply={patch=>setDraft(old=>({...old,...patch,lawful_attestation:false,own_flock_farm_pickup:false,pasteurized_dairy:false,pre_slaughter_share:false}))}/>}
    {editing&&<div className="rounded-xl bg-[#e7ede2] p-4 text-sm text-green-d"><strong>Edit your listing</strong><p className="mt-1">Your changes require another review. The listing will temporarily be hidden. Editing does not extend its expiry date or change its category or listing type.</p></div>}
    <section className="calculator-panel space-y-4">
      <h2 className="text-lg font-extrabold text-green-d">What are you posting?</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">{Object.entries(kindLabels).filter(([k])=>!meat||k==="sale"||k==="wanted").map(([key,label])=><button key={key} type="button" aria-pressed={draft.kind===key} className={draft.kind===key?"primary-btn":"outline-btn"} disabled={!!editing} onClick={()=>set("kind",key as Kind)}>{label}</button>)}</div>
      <label className="field">Category<select value={draft.category} disabled={!!editing} onChange={e=>category(e.target.value)}>{categories.map(c=><option key={c.key} value={c.key}>{c.label}</option>)}</select></label>
      {(meat||livestock)&&<div className="form-grid"><label className="field">Farm animal<select value={draft.species} onChange={e=>setDraft(old=>({...old,species:e.target.value as Species,share_size:"whole",livestock_breed:"",livestock_age:"",livestock_sex:"",livestock_purpose:""}))}>{Object.entries(speciesLabels).filter(([key])=>!meat||["cattle","pig","sheep","goat"].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>{meat?<label className="field">Share size<select value={draft.share_size} onChange={e=>set("share_size",e.target.value as Draft["share_size"])}>{sharesFor(draft.species).map(s=><option key={s} value={s}>{s[0].toUpperCase()+s.slice(1)}</option>)}</select></label>:<p className="fine-print self-center">Agricultural livestock only. No companion animals or wild game.</p>}</div>}
      <section className="rounded-xl border border-line p-3 space-y-3"><h3 className="font-bold text-green-d">Add your listing photo</h3><label className="field">Your photo {editing?.photo?"(replace optional)":wanted?"(optional)":"(required)"}<input className="!h-auto" type="file" accept="image/*" onChange={e=>setFile(e.target.files?.[0]??null)} required={!wanted&&!editing?.photo}/><small>{file?file.name:editing?.photo?"Your existing photo will be kept unless you choose a replacement.":"Use your own authentic photo, not a stock or category image."}</small></label>{preview?.file===file&&file&&<div className="overflow-hidden rounded-lg bg-panel">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={preview.url} alt="Preview of your selected listing photo" className="w-full max-h-[240px] object-contain"/>
      </div>}<p className="fine-print">Photos stay on your device until you submit for review. Use an actual photo of the item or live animal.</p></section>
      {livestock&&<fieldset className="space-y-3 border-t border-line pt-3"><legend className="font-bold text-green-d">Animal details (optional)</legend><div className="form-grid"><label className="field">Breed<input value={draft.livestock_breed} maxLength={80} placeholder="e.g. Hereford, Idaho Pasture Pig" onChange={e=>set("livestock_breed",e.target.value)}/></label><label className="field">Age<input value={draft.livestock_age} maxLength={60} placeholder="e.g. 8 weeks" onChange={e=>set("livestock_age",e.target.value)}/></label><label className="field">Sex<select value={draft.livestock_sex} onChange={e=>set("livestock_sex",e.target.value as Draft["livestock_sex"])}><option value="">Not specified</option>{Object.entries(livestockSexLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><label className="field">Purpose<select value={draft.livestock_purpose} onChange={e=>set("livestock_purpose",e.target.value as Draft["livestock_purpose"])}><option value="">Not specified</option>{Object.entries(livestockPurposeLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label></div><p className="fine-print">Only provide details you know. Fair/project listings are not verified for eligibility.</p></fieldset>}
      <label className="field">Title<input placeholder={wanted?"What are you looking for?":"What do you have available?"} maxLength={100} value={draft.title} onChange={e=>set("title",e.target.value)} required/></label>
      <label className="field">Description<textarea placeholder="Include helpful details, availability, and pickup arrangements." maxLength={1600} value={draft.description} onChange={e=>set("description",e.target.value)} required/></label>
      <div className="form-grid"><label className="field">{wanted?"Quantity needed":meat?"Shares available":"Quantity available"}<input type="number" min="1" max="1000" step="1" value={draft.quantity} onChange={e=>set("quantity",e.target.value)} required/></label>{wanted&&<label className="field">Need by<input type="date" min={today} max={plusDays(today,14)} disabled={!!editing} value={draft.need_by} onChange={e=>set("need_by",e.target.value)} required/><small>Automatically expires after this date.</small></label>}</div>
    </section>
    {sale&&<section className="calculator-panel space-y-4">
      <h2 className="text-lg font-extrabold text-green-d">{meat?"Share price":"Price"}</h2><div className="form-grid"><label className="field">Price ($)<input type="number" min="0.01" max="99999999.99" step="0.01" inputMode="decimal" placeholder="0.00" value={draft.price_usd} onChange={e=>set("price_usd",e.target.value)} required/></label><label className="field">{meat?"Per lb of":"Per"}<select value={draft.price_unit} onChange={e=>set("price_unit",e.target.value as Unit)}>{Object.entries(unitLabels).filter(([k])=>meat?k.startsWith("lb_"):!k.startsWith("lb_")).map(([key,label])=><option key={key} value={key}>{meat?(key==="lb_live"?"Live weight":"Hanging weight"):label}</option>)}</select></label></div>
      {meat&&<><p className="fine-print">Share price excludes processing fees. No exact animal or hanging weight is collected. <Link href="/meat-shares/calculator" target="_blank">How live and hanging weights work</Link>.</p><label className="field">Expected processing date<input type="date" min={plusDays(today,1)} value={draft.processing_date} onChange={e=>set("processing_date",e.target.value)} required/><small>Listing closes at the processing date or after 30 days, whichever comes first.</small></label>
      <fieldset className="border-t border-line pt-4"><legend className="font-bold text-green-d">Estimated butcher fees (optional)</legend><div className="form-grid mt-3"><label className="field">Per lb hanging ($)<input type="number" min="0" max="999999.99" step=".01" inputMode="decimal" value={draft.butcher_rate} onChange={e=>set("butcher_rate",e.target.value)}/></label><label className="field">Flat fee ($)<input type="number" min="0" max="999999.99" step=".01" inputMode="decimal" value={draft.butcher_flat_fee} onChange={e=>set("butcher_flat_fee",e.target.value)}/></label><label className="field">Flat fee applies to<select value={draft.butcher_fee_scope} onChange={e=>set("butcher_fee_scope",e.target.value as Draft["butcher_fee_scope"])}><option value="share">This share</option><option value="animal">Whole animal</option></select></label></div><p className="fine-print mt-2">Displayed separately on the listing detail. Final fees are agreed directly with the seller and processor.</p></fieldset>
      <label className="check-row"><input type="checkbox" checked={draft.pre_slaughter_share} onChange={e=>set("pre_slaughter_share",e.target.checked)} required/>This is an ownership share arranged before slaughter, not a sale of packaged meat or individual cuts.</label></>}
    </section>}
    <section className="calculator-panel space-y-4"><h2 className="text-lg font-extrabold text-green-d">Pickup area</h2><div className="form-grid"><label className="field">City<input value={draft.city} onChange={e=>set("city",e.target.value)} placeholder={profile?.city||"e.g. Wenatchee"} required/></label><label className="field">ZIP code<input value={draft.postal_code} inputMode="numeric" maxLength={5} onChange={e=>set("postal_code",e.target.value)} placeholder="5-digit ZIP" autoComplete="postal-code" required/></label><label className="field">State<select value={state} onChange={e=>setDraft(old=>({...old,state:e.target.value,time_zone:""}))} required><option value="">Choose state or territory</option>{regionOptions.map(([code,region])=><option key={code} value={code}>{region.name}</option>)}</select></label>{(wanted||meat)&&regionZones(state).length>1&&<label className="field">Pickup time zone<select value={zone} onChange={e=>set("time_zone",e.target.value)}>{regionZones(state).map(z=><option key={z} value={z}>{zoneLabels[z]}</option>)}</select><small>Used for date-based expiration.</small></label>}</div><p className="fine-print">Only approximate location is shared. Do not include your home address.</p></section>
    <section className="calculator-panel space-y-4"><h2 className="text-lg font-extrabold text-green-d">Listing rules</h2>{!wanted&&draft.category==="eggs"&&<label className="check-row"><input type="checkbox" checked={draft.own_flock_farm_pickup} onChange={e=>set("own_flock_farm_pickup",e.target.checked)} required/>These are my own flock’s eggs, offered for lawful pickup at the farm.</label>}{!wanted&&draft.category==="dairy"&&<label className="check-row"><input type="checkbox" checked={draft.pasteurized_dairy} onChange={e=>set("pasteurized_dairy",e.target.checked)} required/>These are permitted pasteurized dairy products. No raw milk.</label>}<label className="check-row"><input type="checkbox" checked={draft.lawful_attestation} onChange={e=>set("lawful_attestation",e.target.checked)} required/>I am responsible for my listing, have the right to offer the item, and will follow applicable laws and bulletin rules. No companion animals, wild game, raw milk or individual meat cuts.</label><p className="fine-print"><Link href="/guidelines" target="_blank" className="back-link">Read listing guidelines ↗</Link></p><p className="fine-print">The Bulletin is for discovery and coordination only. We do not collect or process buyer–seller payments.</p><button className="primary-btn w-full" type="submit" disabled={busy}>{busy?"Submitting…":ready?(editing?"Submit changes for review":"Submit for review"):"Check my draft"}</button><p tabIndex={-1} ref={message} role="status" className="text-sm font-semibold text-green-d">{notice}</p></section>
  </form>;
}
