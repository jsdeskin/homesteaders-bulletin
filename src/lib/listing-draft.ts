import {allowedTraits,type Trait} from "./listing-traits.ts";
import {foodKindsFor} from "./priority-categories.ts";
import {categories} from "./data.ts";
import {effectiveZone,isRegion,localDay,validPostalCode} from "./regions.ts";

export const paymentMethods = {cash:"Cash", check:"Check", venmo:"Venmo", zelle:"Zelle", paypal:"PayPal", arrange:"Arrange directly"} as const;
export function paymentMethodLabels(methods:readonly string[]|null|undefined):string[]{
  return [...new Set((methods??[]).filter(m=>Object.hasOwn(paymentMethods,m)).map(m=>paymentMethods[m as keyof typeof paymentMethods]))];
}
export const speciesLabels = {cattle:"Cattle",pig:"Pigs",sheep:"Sheep",goat:"Goats",chicken:"Chickens",duck:"Ducks",goose:"Geese",turkey:"Turkeys"} as const;
export const kindLabels = {sale:"For sale",wanted:"Wanted / ISO",trade:"Trade",free:"Free"} as const;
export const unitLabels = {each:"each",dozen:"dozen",lb:"lb",jar:"jar",bale:"bale",bag:"bag",bunch:"bunch",flat:"flat",gallon:"gallon",half_dozen:"half dozen",loaf:"loaf",pack:"pack",head:"head",lb_live:"lb live weight",lb_hanging:"lb hanging weight"} as const;
export const livestockSexLabels={male:"Male",female:"Female",mixed:"Mixed",unknown:"Unknown",barrow:"Barrow (castrated male)",gilt:"Gilt (young female)",boar:"Boar",sow:"Sow"} as const;
export const livestockPurposeLabels={breeding:"Breeding",feeder:"Feeder / meat animal",fair_project:"Fair / youth project",other:"Other agricultural purpose"} as const;
export function sexOptionsFor(species:string){return Object.entries(livestockSexLabels).filter(([key])=>species==="pig"||!["barrow","gilt","boar","sow"].includes(key));}
export function defaultUnit(category:string):Unit{return category==="meat"?"lb_hanging":category==="eggs"?"dozen":category==="livestock"?"head":"each";}
export function unitsFor(category:string):[string,string][]{return Object.entries(unitLabels).filter(([key])=>category==="meat"?key.startsWith("lb_"):category==="eggs"?["dozen","half_dozen","each","flat"].includes(key):category==="baked"?["each","loaf","dozen","half_dozen","pack","lb","flat"].includes(key):category==="livestock"?["head","each","flat","lb"].includes(key):!key.startsWith("lb_")&&!["head","loaf","half_dozen"].includes(key));}
export type Kind = keyof typeof kindLabels;
export type Species = keyof typeof speciesLabels;
export type Unit = keyof typeof unitLabels;
export type Draft = {
  kind:Kind; category:string; title:string; description:string; city:string; state:string; time_zone:string; postal_code:string; quantity:string;
  price_usd:string; price_unit:Unit; species:Species; share_size:"whole"|"half"|"quarter"; processing_date:string;
  livestock_breed:string; livestock_age:string; livestock_sex:""|keyof typeof livestockSexLabels; livestock_purpose:""|keyof typeof livestockPurposeLabels;
  production_traits:Trait[]; food_kind:string; food_notes:string;
  butcher_rate:string; butcher_flat_fee:string; butcher_fee_scope:"animal"|"share"; need_by:string;
  lawful_attestation:boolean; own_flock_farm_pickup:boolean; pasteurized_dairy:boolean; pre_slaughter_share:boolean;
};
export const initialDraft:Draft={kind:"sale",category:"produce",title:"",description:"",city:"",state:"",time_zone:"",postal_code:"",quantity:"1",price_usd:"",price_unit:"each",species:"cattle",share_size:"whole",processing_date:"",livestock_breed:"",livestock_age:"",livestock_sex:"",livestock_purpose:"",production_traits:[],food_kind:"",food_notes:"",butcher_rate:"",butcher_flat_fee:"",butcher_fee_scope:"share",need_by:"",lawful_attestation:false,own_flock_farm_pickup:false,pasteurized_dairy:false,pre_slaughter_share:false};
export function pacificDay(date = new Date()) {
  return new Intl.DateTimeFormat("en-CA",{timeZone:"America/Los_Angeles",year:"numeric",month:"2-digit",day:"2-digit"}).format(date);
}
export function plusDays(day:string,days:number) {const value=new Date(day+"T12:00:00Z");value.setUTCDate(value.getUTCDate()+days);return value.toISOString().slice(0,10);}
export function sharesFor(species:Species) {return species==="cattle"?["whole","half","quarter"] as const:["whole","half"] as const;}
export function validDraft(d:Draft,photo:boolean,today=localDay(effectiveZone(d.state,d.time_zone))):string|null {
  const meat=d.category==="meat", wanted=d.kind==="wanted";
  const content=d.title+" "+d.description+(d.category==="livestock"?" "+d.livestock_breed+" "+d.livestock_age:"")+" "+d.food_notes;
  if(d.category==="dairy")return "Dairy listings are paused for now.";
  if(!categories.some(c=>c.key===d.category)) return "Choose a category.";
  if(d.title.trim().length<5 || d.title.trim().length>100) return "Enter a title between 5 and 100 characters.";
  if(d.description.trim().length<10 || d.description.trim().length>1600) return "Enter a description between 10 and 1,600 characters.";
  if(d.city.trim().length<2 || d.city.trim().length>60 || !isRegion(d.state) || !validPostalCode(d.postal_code)) return "Enter a city, US state or territory, and five-digit pickup-area ZIP code.";
  if(!Number.isInteger(Number(d.quantity)) || Number(d.quantity)<1 || Number(d.quantity)>1000) return "Enter an available quantity between 1 and 1,000.";
  if(d.kind==="sale" && (!d.price_usd || !Number.isFinite(Number(d.price_usd)) || Number(d.price_usd)<=0 || Number(d.price_usd)>99999999.99)) return "Enter a positive price.";
  if(wanted && (!d.need_by || d.need_by<today || d.need_by>plusDays(today,14))) return "Choose a need-by date within the next 14 days.";
  if(!wanted && !photo) return "Please add your own photo.";
  if(meat && (!["cattle","pig","sheep","goat"].includes(d.species) || !sharesFor(d.species).includes(d.share_size as never) || (!wanted && d.kind!=="sale"))) return "Choose an eligible farm animal share.";
  if(meat && !wanted && (!["lb_live","lb_hanging"].includes(d.price_unit) || !d.processing_date || d.processing_date<=today || !d.pre_slaughter_share)) return "Choose live or hanging weight pricing, a future processing date, and confirm the pre-slaughter share arrangement.";
  if(meat && !wanted && [d.butcher_rate,d.butcher_flat_fee].some(v=>v!=="" && (!Number.isFinite(Number(v)) || Number(v)<0 || Number(v)>999999.99))) return "Enter valid butcher fee estimates, or leave them blank.";
  if(!wanted && d.category==="eggs" && !d.own_flock_farm_pickup) return "Confirm that these are eggs from your flock for lawful farm pickup.";
  if(!wanted && d.category==="dairy" && !d.pasteurized_dairy) return "Confirm these are permitted pasteurized dairy products.";
  if(/raw[\s-]+milk|unpasteuri[sz]ed|venison|wild[\s-]+game|\b(deer|elk|puppy|puppies|kitten|kittens|dog|dogs|cat|cats)\b|https?:\/\/|www\./i.test(content)) return "Remove restricted products or promotional links.";
  if(meat && /\b(steaks?|roasts?|ribs?|chops?|ground\s+beef|ground\s+pork|brisket|bacon|filet)\b/i.test(content)) return "List animal shares, not individual meat cuts.";
  if(/raw[\s_-]*(?:(?:goat|cow|sheep|ewe)[\s_-]*)?milk|already[\s-]+(?:slaughtered|butchered)|packaged[\s-]+meat|processed[\s-]+meat|\b(?:poultry|chickens?|ducks?|geese|turkeys?)[\s-]+shares?\b|\b(goldendoodles?|labradoodles?|frenchies|chihuahuas?|pomeranians?|yorkies|shih[\s-]+tzu|steaks?|ribeye|sirloin|ground[\s]+(?:beef|pork)|pork[\s]+chops?|beef[\s]+brisket)\b/i.test(content)) return "Restricted products cannot be listed under any category.";
  if(/[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}|\b\d{3}[ .()-]*\d{3}[ .-]*\d{4}\b/i.test(content+" "+d.city))return "Keep phone numbers and email addresses out of public listings. Coordinate privately.";
  if(d.category==="livestock"&&(d.livestock_breed.length>80||d.livestock_age.length>60))return "Keep optional breed and age details brief.";
  if(d.food_kind&&!Object.hasOwn(foodKindsFor(d.category),d.food_kind))return "Choose a product type for this category.";
  if(d.food_notes.length>300||(!["eggs","baked"].includes(d.category)&&d.food_notes))return "Keep optional product details under 300 characters.";
  if(d.livestock_sex&&!sexOptionsFor(d.species).some(([key])=>key===d.livestock_sex))return "Choose a sex or class for the selected animal.";
  if(d.production_traits.some(t=>!allowedTraits(d.category,d.species).includes(t)))return "Select only applicable production details.";
  if(!d.lawful_attestation) return "Please confirm the listing rules.";
  return null;
}
export function listingPayload(d:Draft,id:string,seller_id:string,photo_path:string|null){
  const meat=d.category==="meat", wanted=d.kind==="wanted", sale=d.kind==="sale";
  return {id,seller_id,kind:d.kind,category:d.category,title:d.title.trim(),description:d.description.trim(),
    city:d.city.trim(),state:d.state,time_zone:effectiveZone(d.state,d.time_zone),postal_code:d.postal_code,quantity:Number(d.quantity),price_usd:sale?Number(d.price_usd):null,
    price_unit:sale?d.price_unit:null,species:meat||d.category==="livestock"?d.species:null,share_size:meat?d.share_size:null,
    processing_date:meat&&sale?d.processing_date:null,butcher_rate:meat&&sale&&d.butcher_rate!==""?Number(d.butcher_rate):null,
    butcher_flat_fee:meat&&sale&&d.butcher_flat_fee!==""?Number(d.butcher_flat_fee):null,
    butcher_fee_scope:meat&&sale&&d.butcher_flat_fee!==""?d.butcher_fee_scope:null,need_by:wanted?d.need_by:null,
    livestock_breed:d.category==="livestock"?d.livestock_breed.trim()||null:null,livestock_age:d.category==="livestock"?d.livestock_age.trim()||null:null,livestock_sex:d.category==="livestock"?d.livestock_sex||null:null,livestock_purpose:d.category==="livestock"?d.livestock_purpose||null:null,
    food_kind:d.food_kind||null,food_notes:d.food_notes.trim()||null,
    production_traits:[...new Set(d.production_traits)].filter(t=>allowedTraits(d.category,d.species).includes(t)),
    photo_path,lawful_attestation:d.lawful_attestation,own_flock_farm_pickup:!wanted&&d.category==="eggs"&&d.own_flock_farm_pickup,
    pasteurized_dairy:!wanted&&d.category==="dairy"&&d.pasteurized_dairy,pre_slaughter_share:meat&&sale&&d.pre_slaughter_share};
}
