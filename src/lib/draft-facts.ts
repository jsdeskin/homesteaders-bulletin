// Conservative, deterministic evidence extraction for spelled-out and dictated listing facts.
// A later explicit correction supersedes earlier notes; ambiguous same-turn values remain unknown.
import {regionOptions,isRegion,validPostalCode} from "./regions.ts";

const units:Record<string,number>={one:1,two:2,three:3,four:4,five:5,six:6,seven:7,eight:8,nine:9,ten:10,eleven:11,twelve:12,thirteen:13,fourteen:14,fifteen:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,thirty:30,forty:40,fifty:50,sixty:60,seventy:70,eighty:80,ninety:90};
const countWord="(?:one thousand|(?:one|two|three|four|five|six|seven|eight|nine) hundred(?:[ -]+(?:and[ -]+)?(?:[a-z]+)(?:[ -]+[a-z]+)?)?|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -]+(?:one|two|three|four|five|six|seven|eight|nine))?|"+Object.keys(units).sort((a,b)=>b.length-a.length).join("|")+")";
const count="(\\d{1,4}|"+countWord+")";
function numberValue(value:string):number|null{
  const parts=value.toLowerCase().split(/[ -]+/).filter(w=>w!=="and");
  let n=0;
  if(/^\d+$/.test(value))n=Number(value);
  else for(const w of parts){if(w==="hundred"||w==="thousand"){if(!n)return null;n*=w==="hundred"?100:1000;}else if(Object.hasOwn(units,w))n+=units[w];else return null;}
  return Number.isInteger(n)&&n>=1&&n<=1000?n:null;
}
const products="(?:piglets?|pigs?|hogs?|barrows?|gilts?|calves|cows?|heifers?|steers?|lambs?|sheep|ewes?|rams?|goats?|kids|doelings?|bucklings?|chicks?|chickens?|hens?|ducklings?|ducks?|geese|turkeys?|dozens?|bales?|jars?|bags?|shares?|loaves|loaf|cookies|packs?|rolls|cakes?|muffins|pies|eggs?|plants?|seedlings?)";
const breed="(?:Idaho Pasture Pig|IPP|KuneKune|American Guinea Hog|AGH|Hereford|Angus|Jersey|Suffolk|Dorper|Katahdin|Nubian|Nigerian Dwarf|Berkshire|Hampshire|Rhode Island Red|Silkie)";
const qualifiers="(?:(?:\\d+(?:\\.\\d+)?[ -]*(?:days?|weeks?|months?|years?)[ -]+old|"+breed+"|whole|half|quarter|newborn|newly born|young|weaned|unweaned|healthy|adorable|male|female|fair|sourdough|chicken|duck|mixed|small|large|fresh|farm-fresh)\\s+){0,5}";
const quantityPatterns=[
  new RegExp("\\b(?:qty|quantity|number(?: available| needed)?)\\s*(?:[:=]|is|are)?\\s*"+count+"\\b","gi"),
  new RegExp("(?<![\\w.$-])"+count+"\\s+"+qualifiers+products+"\\b","gi"),
  new RegExp("(?<![\\w.$-])"+count+"\\s+(?:currently\\s+)?(?:available|needed|left|of them)\\b","gi"),
  new RegExp("\\b(?:available|needed)\\s*(?:[:=]|is|are)\\s*"+count+"\\b","gi"),
];
function quantityOf(text:string):number|null|undefined{
  const candidates:number[]=[];
  for(const re of quantityPatterns)for(const m of text.matchAll(re)){
    if(/\$\s*$/.test(text.slice(0,m.index)))continue;
    const n=numberValue(m[1]);if(n!==null)candidates.push(n);
  }
  const unique=[...new Set(candidates)];
  return unique.length===1?unique[0]:unique.length?null:undefined;
}
const stateNames=regionOptions.map(([,region])=>region.name).sort((a,b)=>b.length-a.length).join("|");
const statePattern="(?:"+stateNames+"|"+regionOptions.map(([code])=>code).join("|")+")";
const stateCode=(value:string|undefined)=>{
  if(!value)return null;const normalized=value.trim().toLowerCase();
  return regionOptions.find(([code,region])=>code.toLowerCase()===normalized||region.name.toLowerCase()===normalized)?.[0]??null;
};
type LocationPatch={city?:string;state?:string;postal_code?:string};
function locationOf(text:string):LocationPatch{
  const out:LocationPatch={};
  const labeled=text.match(new RegExp("\\b(?:state)\\s*(?:[:=]|is)\\s*("+statePattern+")\\b","i"));
  const zip=text.match(/\b(?:zip(?:\s*code)?|postal\s*code)\s*(?:[:=]|is)?\s*(\d{5})\b/i);
  const prefix="(?:\\b(?:pick\\s*up\\s+)?city\\s*(?:[:=]|is)\\s*|\\b(?:pick\\s*up(?:\\s+location)?|located|based)\\s*(?:in|at|is|:)\\s*)";
  const cityPattern="([A-Za-z][A-Za-z'.-]*(?: [A-Za-z][A-Za-z'.-]*){0,3})";
  const suffix=cityPattern+"\\s*,\\s*("+statePattern+")\\b(?:\\s+(\\d{5})\\b)?";
  const location=text.match(new RegExp("(?:"+prefix+"|\\bin\\s+)"+suffix,"i"))??text.match(new RegExp("(?:^|[.;]\\s*)"+suffix,"i"))??text.match(new RegExp(prefix+cityPattern+"\\s+("+statePattern+")\\b(?:\\s+(\\d{5})\\b)?(?=\\s*(?:[.;,]|zip\\b|$))","i"));
  const explicitlyNamed=text.match(new RegExp(prefix+cityPattern+"(?=,|[.;]|\\s+zip\\b|\\s*\\$|$)","i"));
  const generic=text.match(/\bin\s+([A-Z][A-Za-z'-]+(?: [A-Z][A-Za-z'-]+){0,3})(?=[,.;]|\s*\$|\s*$)/);
  const city=(location?.[1]??explicitlyNamed?.[1]??generic?.[1])?.trim().replace(/[.;]+$/,"");
  if(city)out.city=city;
  const state=stateCode(labeled?.[1]??location?.[2]);
  if(state&&isRegion(state))out.state=state;
  const postal=zip?.[1]??location?.[3];
  if(postal&&validPostalCode(postal))out.postal_code=postal;
  return out;
}
function priceUnitOf(text:string,category:string|null):string|null{
  const perPound=/(?:\bper\s+(?:lb|pound)|\/\s*(?:lb|pound))/i.test(text);
  let price_unit:string|null=null;
  if(category==="meat")price_unit=perPound&&/\bhanging(?:\s+weight)?\b/i.test(text)?"lb_hanging":perPound&&/\blive(?:\s+weight)?\b/i.test(text)?"lb_live":null;
  else price_unit=/\bper head\b|\/\s*head/i.test(text)?"head":/\b(?:each|apiece)\b/i.test(text)?"each":/\b(?:per|a) half[ -]dozen\b|\/\s*half[ -]doz/i.test(text)?"half_dozen":/\b(?:per|a) dozen\b|\/\s*doz/i.test(text)?"dozen":/\b(?:per|a) loaf\b|\/\s*loaf/i.test(text)?"loaf":/\bper pack\b|\/\s*pack/i.test(text)?"pack":perPound?"lb":/\bper bale\b|\/\s*bale/i.test(text)?"bale":/\bper jar\b|\/\s*jar/i.test(text)?"jar":/\bper bag\b/i.test(text)?"bag":/\bper bunch\b/i.test(text)?"bunch":/\bper flat\b/i.test(text)?"flat":/\bper gallon\b/i.test(text)?"gallon":null;
  return price_unit;
}
function priceOf(text:string,category:string|null):{price_usd:number|null;price_unit:string|null}|undefined{
  // A butcher fee is separate from the share price. Never use it as the sale price or weight basis.
  if(category==="meat")text=text.split(/;|\.(?=\s|$)/).map(part=>part.replace(/\b(?:(?:estimated\s+)?(?:butcher(?:ing)?|processing|slaughter|cut and wrap)\s+(?:flat\s+)?(?:fees?|rate|costs?)|flat fee)\b.*$/i,"")).join("; ");
  const amounts=[...text.matchAll(/\$\s*(\d+(?:\.\d{1,2})?)(?!\d|\.\d)|\b(\d+(?:\.\d{1,2})?)\s+dollars?\b|\bprice\s*(?:[:=]|is)\s*(\d+(?:\.\d{1,2})?)\b/gi)].map(m=>Number(m[1]??m[2]??m[3])).filter(v=>v>0&&v<=99999999.99);
  const values=[...new Set(amounts)];if(!values.length)return undefined;
  if(values.length!==1)return {price_usd:null,price_unit:null};
  return {price_usd:values[0],price_unit:priceUnitOf(text,category)};
}
export function extractDraftFacts(notes:string,category:string|null,kind:string|null){
  let quantity:number|null=null,price_usd:number|null=null,price_unit:string|null=null,city:string|null=null,state:string|null=null,postal_code:string|null=null;
  for(const turn of notes.split(/\r?\n/).filter(Boolean)){
    const q=quantityOf(turn);if(q!==undefined)quantity=q;
    const price=kind==="sale"?priceOf(turn,category):undefined;
    if(price){price_usd=price.price_usd;price_unit=price.price_unit??(price.price_usd!==null?price_unit:null);}
    else if(kind==="sale"&&price_usd!==null&&/^(?:price unit\s*(?:is|:)?\s*|price\s+|priced\s+)?(?:each|apiece|per\s+|\/)/i.test(turn.trim()))price_unit=priceUnitOf(turn,category)??price_unit;
    const loc=locationOf(turn);
    if(loc.city&&city&&loc.city.toLowerCase()!==city.toLowerCase()){state=null;postal_code=null;}
    if(loc.state&&state&&loc.state!==state)postal_code=null;
    city=loc.city??city;state=loc.state??state;postal_code=loc.postal_code??postal_code;
  }
  return {quantity,price_usd,price_unit,city,state,postal_code};
}
