// Ask only about fields on the actual posting form. Use its shared options/date rules.
import {categories} from "./data.ts";
import {kindLabels,speciesLabels,unitsFor,sharesFor,sexOptionsFor,livestockPurposeLabels,unitLabels,plusDays,type Draft,type Species,type Unit} from "./listing-draft.ts";
import {foodKindsFor} from "./priority-categories.ts";
import {allowedTraits,traitLabels,type Trait} from "./listing-traits.ts";
import {regionOptions,regionZones,zoneLabels,localDay,effectiveZone,isRegion,validPostalCode} from "./regions.ts";
import {privateDraftText,restrictedDraftText,type Suggestion,finishDraft} from "./guided-draft.ts";

export type InterviewKey=Exclude<keyof Draft,"lawful_attestation"|"own_flock_farm_pickup"|"pasteurized_dairy"|"pre_slaughter_share">;
export type InterviewQuestion={key:InterviewKey;prompt:string;required:boolean;type:"text"|"textarea"|"number"|"select"|"date"|"traits";options?:[string,string][];min?:number|string;max?:number|string;maxLength?:number;step?:number};
export type InterviewAnswer=string|Trait[];
export function suggestionPatch(s:Suggestion):Partial<Draft>{
  const p:Partial<Draft>={};
  if(s.category&&categories.some(c=>c.key===s.category))p.category=s.category;
  if(s.kind&&Object.hasOwn(kindLabels,s.kind))p.kind=s.kind as Draft["kind"];
  if(s.species&&Object.hasOwn(speciesLabels,s.species))p.species=s.species as Species;
  if(s.share_size&&p.species&&sharesFor(p.species).includes(s.share_size as never))p.share_size=s.share_size as Draft["share_size"];
  if(s.price_unit&&p.category&&unitsFor(p.category).some(([key])=>key===s.price_unit))p.price_unit=s.price_unit as Unit;
  if(s.postal_code&&validPostalCode(s.postal_code))p.postal_code=s.postal_code;
  if(s.state&&isRegion(s.state))p.state=s.state;
  if(s.category==="livestock"){
    if(s.livestock_breed)p.livestock_breed=s.livestock_breed;
    if(s.livestock_age)p.livestock_age=s.livestock_age;
    if(s.livestock_sex&&p.species&&sexOptionsFor(p.species).some(([key])=>key===s.livestock_sex))p.livestock_sex=s.livestock_sex as Draft["livestock_sex"];
    if(s.livestock_purpose&&Object.hasOwn(livestockPurposeLabels,s.livestock_purpose))p.livestock_purpose=s.livestock_purpose as Draft["livestock_purpose"];
  }
  if(s.food_kind&&p.category&&Object.hasOwn(foodKindsFor(p.category),s.food_kind))p.food_kind=s.food_kind;
  if(s.title)p.title=s.title;if(s.description)p.description=s.description;if(s.city)p.city=s.city;
  if(s.quantity!==null)p.quantity=String(s.quantity);if(s.price_usd!==null)p.price_usd=String(s.price_usd);
  return p;
}
const meatSpecies=["cattle","pig","sheep","goat"];
const has=(value:unknown)=>typeof value==="string"?!!value.trim():Array.isArray(value)?value.length>0:value!==undefined&&value!==null;
const validDate=(value:string|undefined,min:string,max?:string)=>!!value&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&value>=min&&(!max||value<=max);
const numeric=(value:string|undefined,min:number,max:number,integer=false)=>!!value&&Number.isFinite(Number(value))&&Number(value)>=min&&Number(value)<=max&&(!integer||Number.isInteger(Number(value)));
export function interviewQuestions(p:Partial<Draft>,now:string,skipped:readonly InterviewKey[]=[]):InterviewQuestion[]{
  const out:InterviewQuestion[]=[];
  const add=(key:InterviewKey,prompt:string,required:boolean,type:InterviewQuestion["type"],meta:Partial<InterviewQuestion>={},missing=!has(p[key]))=>{
    if(missing&&(required||!skipped.includes(key)))out.push({key,prompt,required,type,...meta});
  };
  const category=p.category??"",meat=category==="meat",livestock=category==="livestock",wanted=p.kind==="wanted",sale=p.kind==="sale";
  add("kind","Are you selling, looking for something, trading, or giving it away?",true,"select",{options:Object.entries(kindLabels).filter(([key])=>!meat||["sale","wanted"].includes(key))},!p.kind||meat&&(!["sale","wanted"].includes(p.kind)));
  add("category","What are you listing?",true,"select",{options:categories.map(c=>[c.key,c.label])},!categories.some(c=>c.key===category));
  if(meat||livestock){
    add("species","What kind of farm animal is it?",true,"select",{options:Object.entries(speciesLabels).filter(([key])=>!meat||meatSpecies.includes(key))},!p.species||meat&&!meatSpecies.includes(p.species));
    if(meat&&p.species&&meatSpecies.includes(p.species))add("share_size","What size of animal share?",true,"select",{options:sharesFor(p.species).map(x=>[x,x[0].toUpperCase()+x.slice(1)])},!p.share_size||!sharesFor(p.species).includes(p.share_size as never));
  }
  add("title","What should the listing title say?",true,"text",{maxLength:100,min:5},!p.title||p.title.trim().length<5||p.title.length>100);
  add("description","What would you like buyers to know? Include availability and other important details.",true,"textarea",{maxLength:1600,min:10},!p.description||p.description.trim().length<10||p.description.length>1600);
  add("quantity",wanted?"How many do you need?":meat?"How many shares are available?":livestock?"How many animals are available?":"How many units are available?",true,"number",{min:1,max:1000,step:1},!numeric(p.quantity,1,1000,true));
  if(sale){
    add("price_usd",meat?"What is your share price per pound, excluding butcher fees?":"What is your asking price?",true,"number",{min:.01,max:99999999.99,step:.01},!numeric(p.price_usd,.01,99999999.99));
    add("price_unit",meat?"Is that per pound of hanging weight or live weight?":"What does that price cover?",true,"select",{options:unitsFor(category)},!p.price_unit||!unitsFor(category).some(([key])=>key===p.price_unit));
  }
  add("city","Which city should buyers search for pickup?",true,"text",{maxLength:60,min:2},!p.city||p.city.trim().length<2||p.city.length>60);
  add("state","Which US state or territory?",true,"select",{options:regionOptions.map(([key,r])=>[key,r.name])},!p.state||!isRegion(p.state));
  add("postal_code","What is the five-digit pickup-area ZIP code?",true,"text",{maxLength:5},!p.postal_code||!validPostalCode(p.postal_code));
  const zones=regionZones(p.state??"");
  if((wanted||meat)&&zones.length>1)add("time_zone","Which local time zone is the pickup location in?",true,"select",{options:zones.map(z=>[z,zoneLabels[z]??z])},!p.time_zone||!zones.includes(p.time_zone));
  const today=localDay(effectiveZone(p.state??"",p.time_zone),new Date(now));
  if(wanted)add("need_by","What date do you need it by? The listing will expire on that date.",true,"date",{min:today,max:plusDays(today,14)},!validDate(p.need_by,today,plusDays(today,14)));
  if(meat&&sale)add("processing_date","What is the expected processing date?",true,"date",{min:plusDays(today,1)},!validDate(p.processing_date,plusDays(today,1)));
  if(livestock){
    add("livestock_breed","What breed or cross are the animals, if known?",false,"text",{maxLength:80});
    add("livestock_age","How old are they, if known?",false,"text",{maxLength:60});
    add("livestock_sex","What sex or class are they?",false,"select",{options:sexOptionsFor(p.species??"")},!p.livestock_sex||!sexOptionsFor(p.species??"").some(([key])=>key===p.livestock_sex));
    add("livestock_purpose","What is their intended agricultural purpose?",false,"select",{options:Object.entries(livestockPurposeLabels)});
  }
  const foods=foodKindsFor(category);
  if(Object.keys(foods).length){
    add("food_kind",category==="eggs"?"What type of eggs?":"What kind of baked goods?",false,"select",{options:Object.entries(foods)},!p.food_kind||!Object.hasOwn(foods,p.food_kind));
    add("food_notes",category==="eggs"?"Any helpful egg details, such as size, color or carton arrangements?":"Any buyer-relevant ingredients, allergens, sizes or flavors?",false,"textarea",{maxLength:300});
  }
  const traits=allowedTraits(category,p.species);
  if(traits.length)add("production_traits",wanted?"Which production practices are you looking for?":"Which production practices accurately describe this listing?",false,"traits",{options:traits.map(t=>[t,traitLabels[t]])});
  if(meat&&sale){
    add("butcher_rate","If known, what is the estimated butcher fee per pound of hanging weight?",false,"number",{min:0,max:999999.99,step:.01});
    add("butcher_flat_fee","If known, what separate flat butcher fee applies?",false,"number",{min:0,max:999999.99,step:.01});
    if(p.butcher_flat_fee!==undefined&&p.butcher_flat_fee!=="")add("butcher_fee_scope","Does the flat butcher fee apply to this share or the whole animal?",true,"select",{options:[["share","This share"],["animal","Whole animal"]]});
  }
  return out.sort((a,b)=>Number(b.required)-Number(a.required));
}
export function sellerActions(p:Partial<Draft>,photoSelected:boolean):string[]{
  const actions:string[]=[];
  if(p.kind&&p.kind!=="wanted"&&!photoSelected)actions.push("Add your own authentic photo in the listing form.");
  if(p.kind&&p.kind!=="wanted"&&p.category==="eggs")actions.push("Personally confirm the own-flock and lawful farm-pickup statement.");
  if(p.kind==="sale"&&p.category==="meat")actions.push("Personally confirm this is a pre-slaughter ownership share.");
  if(p.category==="baked"&&p.kind!=="wanted")actions.push("Review the applicable food-business and labeling rules.");
  actions.push("Review and confirm the listing rules yourself, then submit for review.");
  return actions;
}
export function checkInterviewAnswer(q:InterviewQuestion,value:InterviewAnswer):string|null{
  if(q.type==="traits")return Array.isArray(value)&&value.every(v=>q.options?.some(([key])=>v===key))?null:"Choose applicable practices.";
  if(typeof value!=="string"||!value.trim())return "Enter an answer or skip if optional.";
  if(q.type==="select")return q.options?.some(([key])=>key===value)?null:"Choose one of the available options.";
  if(q.type==="date")return validDate(value,String(q.min??""),q.max===undefined?undefined:String(q.max))?null:"Choose a date in the allowed range.";
  if(q.type==="number")return numeric(value,Number(q.min??0),Number(q.max??Infinity),q.step===1)&&(/^\d+(?:\.\d{1,2})?$/.test(value))?null:"Enter a valid number in the allowed range.";
  if(q.key==="postal_code")return validPostalCode(value)?null:"Enter a five-digit ZIP.";
  if(value.trim().length<Number(q.min??1)||value.length>(q.maxLength??1600))return "Check the answer length.";
  if(privateDraftText.test(value)||restrictedDraftText.test(value))return "Keep private contact information and restricted products out of the listing.";
  return null;
}
export function cleanInterviewPatch(p:Partial<Draft>):Partial<Draft>{
  const result={...p},category=result.category??"",meat=category==="meat",livestock=category==="livestock";
  if(!meat&&!livestock){delete result.species;delete result.share_size;}
  if(meat&&result.species&&!meatSpecies.includes(result.species)){delete result.species;delete result.share_size;}
  if(meat&&result.species&&result.share_size&&!sharesFor(result.species).includes(result.share_size as never))delete result.share_size;
  if(!meat){delete result.share_size;delete result.processing_date;delete result.butcher_rate;delete result.butcher_flat_fee;delete result.butcher_fee_scope;}
  if(!livestock){delete result.livestock_breed;delete result.livestock_age;delete result.livestock_sex;delete result.livestock_purpose;}
  if(result.livestock_sex&&!sexOptionsFor(result.species??"").some(([key])=>key===result.livestock_sex))delete result.livestock_sex;
  if(!["eggs","baked"].includes(category)){delete result.food_kind;delete result.food_notes;}
  if(result.food_kind&&!Object.hasOwn(foodKindsFor(category),result.food_kind))delete result.food_kind;
  if(result.price_unit&&!unitsFor(category).some(([key])=>key===result.price_unit))delete result.price_unit;
  if(result.kind!=="sale"){delete result.price_usd;delete result.price_unit;delete result.processing_date;delete result.butcher_rate;delete result.butcher_flat_fee;delete result.butcher_fee_scope;}
  if(result.kind!=="wanted")delete result.need_by;
  if(result.production_traits)result.production_traits=result.production_traits.filter(t=>allowedTraits(category,result.species).includes(t));
  if(result.time_zone&&!regionZones(result.state??"").includes(result.time_zone))delete result.time_zone;
  return result;
}
// Keep explicit UI answers in the review as well as in the actual form.
export function previewSuggestion(s:Suggestion,p:Partial<Draft>):Suggestion{
  return finishDraft({...s,category:p.category??null,kind:p.kind??null,species:p.species??null,share_size:p.share_size??null,title:p.title??null,description:p.description??null,city:p.city??null,state:p.state??null,postal_code:p.postal_code??null,quantity:p.quantity?Number(p.quantity):null,price_usd:p.price_usd?Number(p.price_usd):null,price_unit:p.price_unit??null,livestock_breed:p.livestock_breed??null,livestock_age:p.livestock_age??null,livestock_sex:p.livestock_sex||null,livestock_purpose:p.livestock_purpose||null,food_kind:p.food_kind??null});
}
export function answerNote(key:InterviewKey,value:InterviewAnswer):string{
  if(Array.isArray(value))return value.length?"Production practices: "+value.map(v=>traitLabels[v]).join(", "):"";
  if(key==="quantity")return "Quantity: "+value;
  if(key==="postal_code")return "ZIP: "+value;
  if(key==="price_usd")return "Price: $"+value;
  if(key==="price_unit")return "Price unit: "+(value==="lb_hanging"?"per lb hanging weight":value==="lb_live"?"per lb live weight":"per "+(unitLabels[value as Unit]??value));
  if(key==="species")return "Farm animal: "+(speciesLabels[value as Species]??value);
  if(key==="kind")return kindLabels[value as Draft["kind"]]??value;
  if(key==="category")return "Category: "+(categories.find(c=>c.key===value)?.label??value);
  if(key==="livestock_purpose")return "Agricultural purpose: "+(livestockPurposeLabels[value as keyof typeof livestockPurposeLabels]??value);
  if(key==="livestock_sex")return "Sex: "+(value==="mixed"?"mixed male and female":value);
  if(key==="food_kind")return "Product: "+(Object.values([foodKindsFor("eggs"),foodKindsFor("baked")]).map(options=>options[value]).find(Boolean)??value);
  return key.replaceAll("_"," ")+": "+value;
}

// Recognize only explicit additional facts; legal checkboxes are deliberately excluded.
export function supplementalFacts(notes:string,p:Partial<Draft>):Partial<Draft>{
  const extra:Partial<Draft>={},category=p.category??"";
  const patterns:Record<Trait,RegExp>={pasture_raised:/\bpasture[ -]raised\b/i,non_gmo_feed:/\bnon[ -]gmo(?:[ -]feed)?\b/i,soy_free_feed:/\bsoy[ -]free(?:[ -]feed)?\b/i,grass_fed:/\bgrass[ -]fed\b/i,grass_finished:/\bgrass[ -]finished\b/i};
  const traits=allowedTraits(category,p.species).filter(t=>{
    const m=notes.match(patterns[t]);if(!m||m.index===undefined)return false;
    const preceding=notes.slice(Math.max(0,m.index-35),m.index);
    return !/\b(?:not|never|no|aren't|isn't|without|unsure|maybe)\b[^.!?]*$/i.test(preceding);
  });
  if(traits.length)extra.production_traits=traits;
  const turns=notes.split(/\r?\n/);
  for(const turn of turns){
    if(p.kind==="wanted"){const date=turn.match(/\b(?:need(?:ed)?[ -]by)\s*(?:is|:)?\s*(\d{4}-\d{2}-\d{2})\b/i)?.[1];if(date)extra.need_by=date;}
    if(category==="meat"&&p.kind==="sale"){
      const date=turn.match(/\b(?:expected )?processing date\s*(?:is|:)?\s*(\d{4}-\d{2}-\d{2})\b/i)?.[1];if(date)extra.processing_date=date;
      const rate=turn.match(/\b(?:estimated )?butcher (?:fee|rate)\s*(?:is|:)?\s*\$?(\d+(?:\.\d{1,2})?)\s*(?:per|\/)\s*(?:lb|pound)\s+hanging\b/i)?.[1];if(rate&&numeric(rate,0,999999.99))extra.butcher_rate=rate;
      const fee=turn.match(/\b(?:butcher )?flat fee\s*(?:is|:)?\s*\$?(\d+(?:\.\d{1,2})?)\b/i)?.[1];if(fee&&numeric(fee,0,999999.99)){extra.butcher_flat_fee=fee;if(/\b(?:per|for|applies to)\s+(?:the )?whole animal\b/i.test(turn))extra.butcher_fee_scope="animal";else if(/\b(?:per|for|applies to)\s+(?:this )?share\b/i.test(turn))extra.butcher_fee_scope="share";}
    }
    if(["eggs","baked"].includes(category)){
      const value=turn.match(/\b(?:product details|food notes)\s*:\s*(.{1,300})$/i)?.[1];if(value&&!privateDraftText.test(value)&&!restrictedDraftText.test(value))extra.food_notes=value;
    }
  }
  return extra;
}
