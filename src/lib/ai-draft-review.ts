import {guidedDraft,finishDraft,privateDraftText,restrictedDraftText,type Suggestion} from "./guided-draft.ts";
import {extractDraftFacts} from "./draft-facts.ts";

const normalize=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]+/g," ").trim();
const expressed=(source:string,value:string|null)=>!!value&&(" "+normalize(source)+" ").includes(" "+normalize(value)+" ");
const numbers=(text:string)=>[...text.matchAll(/\b\d+(?:\.\d+)?\b/g)].map(m=>Number(m[0]));
const sensitiveClaims=/\b(?:certified|registered|guaranteed|organic|disease-free|vaccinated|health-tested|fair-eligible|licensed|inspected|approved|legal|vet-checked|purebred)\b/gi;
const claims=(text:string)=>[...(text.match(sensitiveClaims)??[])].map(s=>s.toLowerCase());
/** Independently cross-check model output before putting it into an editable seller draft.
 * The model helps interpret and polish notes. Unsupported numbers, contact info and
 * regulated claims are not carried over. Final seller review is still required. */
export function reviewAiDraft(notes:string,model:Suggestion):Suggestion{
  const local=guidedDraft(notes);
  if(!local.allowed)return local;
  if(!model.allowed)return {...local,allowed:false,reason:"The assistant could not create an eligible draft. Review the listing rules."};
  const modelText=[model.title,model.description,model.city,model.livestock_breed,model.livestock_age].filter(Boolean).join(" ");
  if(privateDraftText.test(modelText)||restrictedDraftText.test(modelText))return {...local,allowed:false,reason:"The assistant returned content that needs manual review. Edit your notes or post manually."};
  const result:Suggestion={...model,allowed:true,reason:"",questions:[]};
  // Preserve explicit local interpretation; model-only classifications stay editable.
  for(const key of ["category","kind","species","share_size","food_kind","livestock_sex","livestock_purpose"] as const){
    if(local[key]!==null)result[key]=local[key];
  }
  // Never infer state, ZIP, price/quantity or price basis where deterministic extraction is uncertain.
  result.livestock_purpose=local.livestock_purpose;
  result.livestock_sex=local.livestock_sex??(model.livestock_sex==="unknown"?"unknown":null);
  const facts=extractDraftFacts(notes,result.category,result.kind);
  for(const key of ["state","postal_code","price_usd","price_unit","quantity"] as const)Object.assign(result,{[key]:facts[key]});
  for(const key of ["city","livestock_breed","livestock_age"] as const){
    result[key]=(key==="city"?facts.city:local[key])??(expressed(notes,model[key])?model[key]:null);
  }
  if(result.category!=="livestock"){
    result.livestock_breed=null;result.livestock_age=null;result.livestock_sex=null;result.livestock_purpose=null;
  }
  if(result.category!=="livestock"&&result.category!=="meat")result.species=null;
  if(result.category!=="meat")result.share_size=null;
  if(result.category==="meat"){
    if(result.species&&!["cattle","pig","sheep","goat"].includes(result.species))return {...local,allowed:false,reason:"Live agricultural poultry may be listed under Livestock; poultry shares are paused."};
    if(result.species!=="cattle"&&result.share_size==="quarter")result.share_size=null;
  }
  if(result.category!=="eggs"&&result.category!=="baked")result.food_kind=null;
  if(result.kind!=="sale"){result.price_usd=null;result.price_unit=null;}
  if(result.species!=="pig"&&["barrow","gilt","boar","sow"].includes(result.livestock_sex??""))result.livestock_sex=null;
  const sourceNumbers=[...numbers(notes),...(result.quantity===null?[]:[result.quantity]),...(result.price_usd===null?[]:[result.price_usd])],sourceClaims=claims(notes);
  const unsafeCopy=(value:string|null)=>{
    if(!value||numbers(value).some(n=>!sourceNumbers.includes(n))||claims(value).some(c=>!sourceClaims.includes(c)))return true;
    const actual=extractDraftFacts(value,result.category,result.kind);
    return (["quantity","price_usd","price_unit","city","state","postal_code"] as const).some(key=>actual[key]!==null&&(typeof actual[key]==="string"?String(actual[key]).toLowerCase()!==String(result[key]).toLowerCase():actual[key]!==result[key]));
  };
  if(unsafeCopy(result.title))result.title=local.title;
  if(unsafeCopy(result.description))result.description=notes.includes("\n")?currentFactsDescription(result):local.description;
  // Questions come from validated fields, never from a model’s stale question list.
  return finishDraft(result);
}


// A correction must not leave an older quantity, price or pickup location in the description.
export function currentFactsDescription(s:Suggestion):string{
  const lines=[s.title??"Farm listing"];
  if(s.quantity!==null)lines.push((s.kind==="wanted"?"Quantity needed: ":"Quantity available: ")+s.quantity+".");
  if(s.kind==="sale"&&s.price_usd!==null)lines.push("Price: $"+s.price_usd+(s.price_unit?" / "+s.price_unit.replace("lb_hanging","lb hanging weight").replace("lb_live","lb live weight").replace("_"," "):"")+".");
  const place=[s.city,s.state,s.postal_code].filter(Boolean).join(", ");if(place)lines.push("Pickup: "+place+".");
  if(s.livestock_age)lines.push("Age: "+s.livestock_age+".");
  if(s.livestock_breed)lines.push("Breed: "+s.livestock_breed+".");
  return lines.join("\n");
}

export function refineReviewedDraft(source:string,previous:Suggestion,additional:string):Suggestion{
  const updated=reviewAiDraft(source,previous);
  if(!updated.allowed)return updated;
  const keys=["quantity","price_usd","price_unit","city","state","postal_code","species","category","kind","livestock_age","livestock_breed"] as const;
  const changed=keys.some(key=>previous[key]!==null&&previous[key]!==updated[key]);
  const filled=keys.some(key=>previous[key]===null&&updated[key]!==null);
  if(changed){updated.title=guidedDraft(source).title;updated.description=currentFactsDescription(updated);
    const ready=[...source.matchAll(/\b(?:ready|available for pickup)\s+(?:in|on|after|around|from)\s+[^.!?\n]{1,80}/gi)].at(-1)?.[0];
    if(ready)updated.description+="\n"+ready[0].toUpperCase()+ready.slice(1)+".";
  }
  else if(!filled&&additional.trim()&&!Object.values(extractDraftFacts(additional,updated.category,updated.kind)).some(v=>v!==null)&&!normalize(previous.description??"").includes(normalize(additional))){
    updated.description=((updated.description??"")+"\n"+additional.trim()).trim().slice(0,1600);
  }
  return finishDraft(updated);
}
