import {guidedDraft,privateDraftText,restrictedDraftText,type Suggestion} from "./guided-draft.ts";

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
  for(const key of ["state","postal_code","price_usd","price_unit","quantity"] as const)Object.assign(result,{[key]:local[key]});
  for(const key of ["city","livestock_breed","livestock_age"] as const){
    result[key]=local[key]??(expressed(notes,model[key])?model[key]:null);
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
  const sourceNumbers=numbers(notes),sourceClaims=claims(notes);
  const unsafeCopy=(value:string|null)=>!value||numbers(value).some(n=>!sourceNumbers.includes(n))||claims(value).some(c=>!sourceClaims.includes(c));
  if(unsafeCopy(result.title))result.title=local.title;
  if(unsafeCopy(result.description))result.description=local.description;
  // Model-generated questions are not copied into descriptions or submitted as facts.
  if(!result.category)result.questions.push("Which category is this?");
  if(!result.kind)result.questions.push("Is it for sale, wanted, free or trade?");
  if((result.category==="meat"||result.category==="livestock")&&!result.species)result.questions.push("What kind of farm animal?");
  if(result.quantity===null)result.questions.push("How many are available or needed?");
  if(result.kind==="sale"&&(result.price_usd===null||!result.price_unit))result.questions.push("What is the price and the unit (each, per dozen, etc.)?");
  if(!result.city||!result.state||!result.postal_code)result.questions.push("What is the pickup city, state and five-digit ZIP?");
  if(result.category==="meat")result.questions.push("Confirm share size, pre-slaughter arrangement and processing date in the listing.");
  if(result.kind==="wanted")result.questions.push("Choose a need-by date in the listing.");
  if(result.category==="livestock"&&!result.livestock_age)result.questions.push("How old are the animals, if known?");
  return result;
}
