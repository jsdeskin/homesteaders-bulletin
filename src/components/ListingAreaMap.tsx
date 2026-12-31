"use client";
import {useState} from "react";
import Link from "next/link";
import {washingtonRings} from "@/lib/washington-map";
import {waZipPoints} from "@/lib/wa-zip-points";
import {distanceLabel,type BrowseFilters} from "@/lib/browse-filters";
import type {Listing} from "@/lib/data";
import type {PublicFeed} from "@/lib/public-feed";

type Point={x:number;y:number};
type Cluster=Point&{items:Listing[];zips:Set<string>;count:number};
const WIDTH=1000,HEIGHT=620;
const stateBounds={west:-124.95,east:-116.65,south:45.40,north:49.15};
const towns=[["Seattle",47.606,-122.332],["Wenatchee",47.424,-120.310],["Spokane",47.658,-117.426],["Yakima",46.602,-120.505],["Bellingham",48.751,-122.478],["Vancouver",45.638,-122.661],["Olympia",47.038,-122.900],["Walla Walla",46.064,-118.343]] as const;

export function ListingAreaMap({items,filters,feedState}:{items:Listing[];filters:BrowseFilters;feedState:PublicFeed["state"]}){
  const origin=filters.zip?waZipPoints[filters.zip]:undefined;
  const [statewide,setStatewide]=useState(false),[selected,setSelected]=useState<string[]>([]);
  const local=!!origin&&!statewide;
  const latRadius=filters.radius/69.1;
  const lngRadius=latRadius/Math.cos((origin?.[0]??47.4)*Math.PI/180);
  const bounds=local&&origin?{west:origin[1]-lngRadius*1.6,east:origin[1]+lngRadius*1.6,south:origin[0]-latRadius*1.32,north:origin[0]+latRadius*1.32}:stateBounds;
  const point=(lat:number,lng:number):Point=>({x:(lng-bounds.west)/(bounds.east-bounds.west)*WIDTH,y:(bounds.north-lat)/(bounds.north-bounds.south)*HEIGHT});
  const inside=(p:Point)=>p.x>=0&&p.x<=WIDTH&&p.y>=0&&p.y<=HEIGHT;
  const path=washingtonRings.map(ring=>ring.map(([lng,lat],i)=>{const p=point(lat,lng);return (i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1);}).join(" ")+" Z").join(" ");
  const clusters:Cluster[]=[];
  const unlocated=items.filter(i=>i.approximate_lat==null||i.approximate_lng==null);
  for(const item of items){
    if(item.approximate_lat==null||item.approximate_lng==null||!Number.isFinite(item.approximate_lat)||!Number.isFinite(item.approximate_lng))continue;
    const p=point(item.approximate_lat,item.approximate_lng);
    if(!inside(p))continue;
    const nearby=clusters.find(c=>Math.hypot((c.x-p.x)/105,(c.y-p.y)/93)<1);
    if(nearby){nearby.x=(nearby.x*nearby.count+p.x)/(nearby.count+1);nearby.y=(nearby.y*nearby.count+p.y)/(nearby.count+1);nearby.count++;nearby.items.push(item);if(item.postal_code)nearby.zips.add(item.postal_code);}
    else clusters.push({...p,items:[item],zips:new Set(item.postal_code?[item.postal_code]:[]),count:1});
  }
  const shown=selected.length?items.filter(i=>selected.includes(i.id)):items;
  const originPoint=origin?point(origin[0],origin[1]):null;
  return <section className="rounded-2xl border border-line bg-paper overflow-hidden max-w-[920px] mx-auto" aria-label="Approximate listing map">
    <div className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4"><div><h3 className="font-extrabold text-green-d">{local?"Search area":"Washington"}</h3><p className="text-xs text-muted">ZIP-area locations only · {items.length} listing{items.length===1?"":"s"} on this page</p></div>{origin&&<button type="button" className="outline-btn" onClick={()=>{setStatewide(v=>!v);setSelected([]);}}>{statewide?"Zoom to search":"Show Washington"}</button>}</div>
    <div className="relative overflow-hidden border-y border-line bg-[#dce8e7]" style={{aspectRatio:WIDTH+"/"+HEIGHT}}>
      <svg aria-hidden="true" viewBox={"0 0 "+WIDTH+" "+HEIGHT} className="absolute inset-0 h-full w-full">
        <path d={path} fill="#edf0dc" stroke="#a0ad93" strokeWidth="2.6" vectorEffect="non-scaling-stroke" fillRule="evenodd"/>
        {originPoint&&<ellipse cx={originPoint.x} cy={originPoint.y} rx={lngRadius/(bounds.east-bounds.west)*WIDTH} ry={latRadius/(bounds.north-bounds.south)*HEIGHT} fill="#d4af6660" stroke="#ad7b2d" strokeDasharray="6 5" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
        {towns.map(([name,lat,lng])=>{const p=point(lat,lng);return inside(p)?<g key={name}><circle cx={p.x} cy={p.y} r="3" fill="#7e8e7a"/><text x={p.x+7} y={p.y-5} className="text-[31px] sm:text-[19px]" fontWeight="600" fill="#52694f" stroke="#edf0dc" strokeWidth="3" paintOrder="stroke">{name}</text></g>:null;})}
        {originPoint&&<g><circle cx={originPoint.x} cy={originPoint.y} r="10" fill="#fff" stroke="#ba842f" strokeWidth="4"/><circle cx={originPoint.x} cy={originPoint.y} r="4" fill="#ba842f"/></g>}
      </svg>
      {clusters.map(c=>{
        const ids=c.items.map(i=>i.id),active=selected.length>0&&ids.every(id=>selected.includes(id)),label=c.zips.size===1?"ZIP "+[...c.zips][0]:c.zips.size+" nearby ZIP areas";
        return <button key={ids.join(":")} type="button" style={{left:Math.max(5,Math.min(95,c.x/WIDTH*100))+"%",top:Math.max(8,Math.min(92,c.y/HEIGHT*100))+"%"}} className={"absolute -translate-x-1/2 -translate-y-1/2 h-11 min-w-11 rounded-full border-2 border-white px-2 font-extrabold shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-d "+(active?"bg-[#c38e3c] text-[#183c35] ring-2 ring-[#183c35]":"bg-[#204d43] text-white")} aria-label={c.count+" listing"+(c.count===1?"":"s")+" near "+label} aria-pressed={active} onClick={()=>setSelected(active?[]:ids)}>{c.count}</button>;
      })}
      <div className="absolute right-2 bottom-2 rounded bg-white/90 px-2 py-1 text-[10px] font-semibold text-muted pointer-events-none">Approximate areas</div>
    </div>
    <div className="p-3 sm:p-4">
      <div className="flex flex-wrap gap-2 items-center justify-between"><p className="text-sm text-muted">{!items.length?(feedState==="unavailable"?"Listings temporarily unavailable.":feedState==="invalid_location"?"Enter a valid Washington ZIP area.":feedState==="setup"?"The board is getting ready.":"No matching listings to map."):selected.length?shown.length+" selected listing"+(shown.length===1?"":"s"):"Select a numbered pin to see listings in that area."}</p>{selected.length>0&&<button type="button" className="outline-btn" onClick={()=>setSelected([])}>Show all</button>}</div>
      {!!unlocated.length&&<p className="fine-print mt-2">{unlocated.length} listing{unlocated.length===1?" has":"s have"} no mappable ZIP center; still shown below.</p>}
      <div className="mt-3 divide-y divide-line">{shown.map(item=><Link key={item.id} href={"/listing/"+item.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-green-d break-words">{item.title}</p><p className="text-xs text-muted">{item.city}{distanceLabel(item.distance_miles)?" · "+distanceLabel(item.distance_miles):""}</p></div><div className="text-right font-bold text-green-d shrink-0 text-sm max-w-[42%]">{item.price}{item.category==="meat"&&item.kind==="sale"&&<p className="font-normal text-xs text-muted">Butcher fees excluded</p>}</div></Link>)}</div>
      <p className="fine-print mt-3">Pins are grouped approximate ZIP-area centers, never exact pickup addresses. Distances are straight-line estimates. Map data: U.S. Census Bureau.</p>
    </div>
  </section>;
}
