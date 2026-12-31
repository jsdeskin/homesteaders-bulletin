import {isFoodKind} from "./priority-categories";
import {isTrait,type Trait} from "./listing-traits";
import {isRegion,validPostalCode} from "./regions";
export type SearchParams=Record<string,string|string[]|undefined>;
export const radii=[5,10,25,40,100,250,500,1000,0] as const;
export type Radius=typeof radii[number];
export type BrowseView="grid"|"list"|"map";
export type BrowseFilters={view:BrowseView;query:string;city:string;state:string;zip:string;radius:Radius;kind:string;species:string;traits:Trait[];share:string;purpose:string;food:string;sort:"nearest"|"newest";page:number};
export const defaultFilters:BrowseFilters={view:"grid",query:"",city:"",state:"",zip:"",radius:25,kind:"",species:"",traits:[],share:"",purpose:"",food:"",sort:"newest",page:1};
const one=(v:string|string[]|undefined,max:number)=>typeof v==="string"?v.trim().slice(0,max):"";
export function parseBrowseFilters(p:SearchParams):BrowseFilters{
  const zip=one(p.zip,12),radius=p.radius===undefined?25:Number(one(p.radius,4)),state=one(p.state,2).toUpperCase(),kind=one(p.kind,20),species=one(p.species,20),page=Number(one(p.page,4)),share=one(p.share,12),purpose=one(p.purpose,20),food=one(p.food,32);
  return {view:p.view==="list"||p.view==="map"?p.view:"grid",query:one(p.q,100),city:one(p.city,60),state:isRegion(state)?state:"",zip,
    radius:radii.includes(radius as Radius)?radius as Radius:25,
    kind:["sale","wanted","trade","free"].includes(kind)?kind:"",
    species:["cattle","pig","sheep","goat","chicken","duck","goose","turkey"].includes(species)?species:"",
    traits:[...new Set(one(p.traits,150).split(",").filter(isTrait))],share:["whole","half","quarter"].includes(share)?share:"",purpose:["breeding","feeder","fair_project","other"].includes(purpose)?purpose:"",
    food:isFoodKind(food)?food:"",
    sort:zip&&p.sort!=="newest"?"nearest":"newest",
    page:Number.isInteger(page)&&page>=1&&page<=400?page:1};
}
export const validSearchZip=(zip:string)=>!zip||validPostalCode(zip);
export function browseUrl(path:string,f:BrowseFilters){
  const p=new URLSearchParams();
  if(f.query)p.set("q",f.query);if(f.city)p.set("city",f.city);if(f.state)p.set("state",f.state);
  if(f.zip){p.set("zip",f.zip);p.set("radius",String(f.radius));p.set("sort",f.sort);}
  if(f.kind)p.set("kind",f.kind);if(f.species)p.set("species",f.species);if(f.traits.length)p.set("traits",f.traits.join(","));if(f.share)p.set("share",f.share);if(f.purpose)p.set("purpose",f.purpose);if(f.food)p.set("food",f.food);
  if(f.view!=="grid")p.set("view",f.view);
  if(f.page>1)p.set("page",String(f.page));
  return path+(p.size?"?"+p.toString():"");
}
export const pageSize=24;
export function distanceLabel(miles:number|null|undefined){return miles==null?"":miles<0.5?"Same ZIP area":`About ${Math.round(miles)} mi`;}
