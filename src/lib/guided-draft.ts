import {extractDraftFacts} from "./draft-facts.ts";
/** A conservative on-device draft helper. No model or external API is called. */
export type Suggestion={
  allowed:boolean;reason:string;title:string|null;description:string|null;category:string|null;kind:string|null;
  species:string|null;share_size:string|null;quantity:number|null;price_usd:number|null;price_unit:string|null;
  city:string|null;state:string|null;postal_code:string|null;livestock_breed:string|null;livestock_age:string|null;livestock_sex:string|null;livestock_purpose:string|null;food_kind:string|null;questions:string[];
};
export const restrictedDraftText=/raw[\s_-]*(?:(?:goat|cow|sheep|ewe)[\s_-]*)?milk|unpasteuri[sz]ed|already[\s-]+(?:butchered|slaughtered)|packaged[\s-]+meat|processed[\s-]+meat|venison|wild[\s-]+game|\b(deer|elk|puppy|puppies|kitten|kittens|dogs?|cats?|goldendoodles?|labradoodles?|frenchies|chihuahuas?|pomeranians?|yorkies|shih[\s-]+tzu|steaks?|ribeye|sirloin|roasts?|ribs?|chops?|ground\s+beef|ground\s+pork|brisket|bacon|filet)\b/i;
export const privateDraftText=/https?:\/\/|www\.|[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|\+?1?[\s.-]?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}|\b\d{1,6}\s+[a-z][a-z .'-]{0,50}\s(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|court|ct|boulevard|blvd)\b/i;
const blank:Suggestion={allowed:true,reason:"",title:null,description:null,category:null,kind:null,species:null,share_size:null,quantity:null,price_usd:null,price_unit:null,city:null,state:null,postal_code:null,livestock_breed:null,livestock_age:null,livestock_sex:null,livestock_purpose:null,food_kind:null,questions:[]};
const animals:Record<string,RegExp>={cattle:/\b(cows?|cattle|calf|calves|heifers?|steers?|bulls?|beef)\b/i,pig:/\b(pigs?|piglets?|hogs?|sows?|gilts?|barrows?|boars?|pork)\b/i,sheep:/\b(sheep|lambs?|ewes?|rams?)\b/i,goat:/\b(goats?|kids|doelings?|bucklings?|does|bucks)\b/i,chicken:/\b(chickens?|chicks?|hens?|pullets?|roosters?|cockerels?)\b/i,duck:/\b(ducks?|ducklings?)\b/i,goose:/\b(geese|goose|goslings?)\b/i,turkey:/\b(turkeys?|poults)\b/i};
const names:Record<string,string>={cattle:"Cattle",pig:"Pigs",sheep:"Sheep",goat:"Goats",chicken:"Chickens",duck:"Ducks",goose:"Geese",turkey:"Turkeys",produce:"Produce",eggs:"Eggs",honey:"Honey",baked:"Baked goods",soap:"Soap & body",feed:"Feed & supplies",dairy:"Dairy"};
const unique=<T>(a:T[]):T|null=>a.length===1?a[0]:null;

export function guidedDraft(input:string):Suggestion{
  const notes=input.trim();
  if(notes.length<10||notes.length>2000)return {...blank,allowed:false,reason:"Enter 10–2,000 characters describing your listing."};
  if(restrictedDraftText.test(notes))return {...blank,allowed:false,reason:"This may describe a restricted product. Only eligible agricultural livestock, animal shares and other approved goods are allowed."};
  if(privateDraftText.test(notes))return {...blank,allowed:false,reason:"Remove contact details, exact addresses and links before drafting."};
  const result:Suggestion={...blank,description:notes.slice(0,1600),questions:[]};
  const species=unique(Object.entries(animals).filter(([,regex])=>regex.test(notes)).map(([key])=>key));
  if(/\b(?:poultry|chickens?|ducks?|geese|turkeys?)\s+shares?\b/i.test(notes))return {...blank,allowed:false,reason:"Poultry shares are not currently accepted."};
  const share=/\b(?:animal|meat|beef|pork|cow|pig|hog|lamb|goat|cattle|poultry|chicken|duck|goose|turkey)\s+shares?\b|\b(?:whole|half|quarter)\s+(?:cow|pig|hog|beef|pork|lamb|goat|animal|share|chicken|duck|goose|turkey)\b|\b(?:hanging|live)\s+weight\b/i.test(notes);
  if(share&&species&&!["cattle","pig","sheep","goat"].includes(species))return {...blank,allowed:false,reason:"Poultry shares are not currently accepted. Live agricultural poultry may be listed under Livestock."};
  if(/\b(?:beef|pork)\b/i.test(notes)&&!share&&!/\b(?:calves|cattle|cows?|pigs?|piglets?|hogs?)\b/i.test(notes))return {...blank,allowed:false,reason:"Use the Meat Shares category for eligible pre-slaughter ownership shares, not packaged meat."};
  const products=[
    ["eggs",/\b(?:eggs?|dozens? of eggs)\b/i],["produce",/\b(?:carrots?|tomatoes?|potatoes?|lettuce|apples?|berries|vegetables?|produce|seedlings|squash|zucchini|cucumbers?)\b/i],
    ["honey",/\b(?:honey|beeswax)\b/i],["baked",/\b(?:bread|sourdough|loaves|loaf|cookies|muffins|baked goods|rolls|buns|cakes?|cupcakes?|brownies|pies?|tarts?|pastries|croissants?)\b/i],
    ["soap",/\b(?:soap|lotion|balm|body butter)\b/i],["feed",/\b(?:hay|feed|straw|bales?|fencing|supplies)\b/i],
  ] as const;
  const matched=products.filter(([,regex])=>regex.test(notes)).map(([key])=>key);
  if(!matched.length&&!species&&/\b(?:pasteurized|cheese|yogurt|butter|milk|cream)\b/i.test(notes))return {...blank,allowed:false,reason:"Dairy listings are paused for now."};
  result.category=share&&species?"meat":species&&!matched.length?"livestock":!species?unique(matched):matched.length===1&&matched[0]==="eggs"?"eggs":null;
  if(result.category==="livestock"||result.category==="meat")result.species=species;
  if(result.category==="eggs"){
    result.food_kind=unique([[/\bchicken\b|\bhens?\b/i,"chicken_eggs"],[/\bducks?\b/i,"duck_eggs"],[/\bquail\b/i,"quail_eggs"],[/\bgeese|goose\b/i,"goose_eggs"],[/\bturkeys?\b/i,"turkey_eggs"]].filter(([rx])=>(rx as RegExp).test(notes)).map(([,v])=>v as string));
  }
  if(result.category==="baked"){
    result.food_kind=unique([[/\b(?:bread|sourdough|loaf|loaves)\b/i,"bread"],[/\b(?:rolls|buns)\b/i,"rolls"],[/\b(?:cookies|brownies|bars)\b/i,"cookies"],[/\b(?:cakes?|cupcakes?)\b/i,"cakes"],[/\b(?:pies?|tarts?)\b/i,"pies"],[/\b(?:pastries|muffins|croissants?)\b/i,"pastries"]].filter(([rx])=>(rx as RegExp).test(notes)).map(([,v])=>v as string));
  }
  result.kind=/\b(?:iso|in search of|looking for|wanted|seeking)\b/i.test(notes)?"wanted":/(?<![\w-])free(?![\w-]|\s+range)|\b(?:give away|no charge)\b/i.test(notes)?"free":/\b(?:trade|swap)\b/i.test(notes)?"trade":/\$\s*\d|\b(?:selling|for sale|available)\b/i.test(notes)?"sale":null;
  if(result.category==="meat"){
    result.share_size=unique(["whole","half","quarter"].filter(v=>new RegExp("\\b"+v+"\\b","i").test(notes)));
    if(result.share_size==="quarter"&&result.species!=="cattle")result.share_size=null;
    if(result.kind==="free"||result.kind==="trade")result.kind=null;
  }
  Object.assign(result,extractDraftFacts(notes,result.category,result.kind));
  if(result.category==="livestock"){
    result.livestock_age=notes.match(/\b(?:\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[ -]*(?:days?|weeks?|months?|years?)[ -]+old\b|\bnewborn\b/i)?.[0]??null;
    const breeds=[...notes.matchAll(/\b(Idaho Pasture Pig|IPP|KuneKune|American Guinea Hog|AGH|Hereford|Angus|Jersey|Suffolk|Dorper|Katahdin|Nubian|Nigerian Dwarf|Berkshire|Hampshire|Rhode Island Red|Silkie)\b/gi)].map(m=>m[0]);
    result.livestock_breed=unique([...new Set(breeds)]);
    const female=/\b(female|females|gilts?|sows?|heifers?|ewes?|doelings?|pullets?|hens?)\b/i.test(notes),male=/\b(male|males|boars?|barrows?|bulls?|steers?|rams?|bucklings?|roosters?|cockerels?)\b/i.test(notes);
    const pigClass=species==="pig"?unique([[/\bbarrows?\b/i,"barrow"],[/\bgilts?\b/i,"gilt"],[/\bboars?\b/i,"boar"],[/\bsows?\b/i,"sow"]].filter(([rx])=>(rx as RegExp).test(notes)).map(([,v])=>v as string)):null;
    result.livestock_sex=female&&male?"mixed":pigClass??(female?"female":male?"male":null);
    const purposes=[[/\b(?:fair|4-h|ffa|youth project)\b/i,"fair_project"],[/\b(?:breeding|breeders?)\b/i,"breeding"],[/\b(?:feeders?|meat animal)\b/i,"feeder"]] as const;
    result.livestock_purpose=unique(purposes.filter(([regex])=>regex.test(notes)).map(([,v])=>v));
  }
  const product=result.category==="meat"&&species?names[species]+" shares":result.category==="livestock"&&species?notes.match(/\b(piglets?|calves|heifers?|lambs?|doelings?|bucklings?|chicks?|pullets?|ducklings?|goslings?|poults)\b/i)?.[0]??notes.match(animals[species])?.[0]??names[species]:result.category?names[result.category]:null;
  result.title=product?(result.kind==="wanted"?"Wanted: ":"")+product[0].toUpperCase()+product.slice(1)+(result.kind==="sale"?" available":""):null;
  return finishDraft(result);
}
export function finishDraft(result:Suggestion):Suggestion{
  const questions:string[]=[];
  if(!result.category)questions.push("Which category is this?");
  if(!result.kind)questions.push("Is it for sale, wanted, free or trade?");
  if((result.category==="meat"||result.category==="livestock")&&!result.species)questions.push("What kind of farm animal?");
  if(result.quantity===null)questions.push("How many are available or needed?");
  if(result.kind==="sale"&&result.price_usd===null)questions.push("What is the price?");
  if(result.kind==="sale"&&!result.price_unit)questions.push("What is the price unit (each, per dozen, etc.)?");
  if(!result.city)questions.push("What is the pickup city?");
  if(!result.state)questions.push("What is the pickup state?");
  if(!result.postal_code)questions.push("What is the five-digit ZIP code?");
  if(result.category==="meat")questions.push("Confirm share size, pre-slaughter arrangement and future processing date in the listing.");
  if(result.kind==="wanted")questions.push("Choose a need-by date in the listing.");
  return {...result,questions};
}
