"use client";
import {useState} from "react";
import Link from "next/link";
import {usBoundaries} from "@/lib/us-map";
import {distanceLabel,type BrowseFilters} from "@/lib/browse-filters";
import type {Listing} from "@/lib/data";
import type {PublicFeed} from "@/lib/public-feed";

type Point={x:number;y:number};
type Cluster=Point&{items:Listing[];zips:Set<string>;count:number};
const WIDTH=1000,HEIGHT=620;
type Bounds={west:number;east:number;south:number;north:number};
type Panel={name:string;bounds:Bounds;x:number;y:number;width:number;height:number;states?:string[]};
const panels:Panel[]=[
  {name:"Lower 48",bounds:{west:-125,east:-66,south:24,north:50},x:0,y:0,width:1000,height:435},
  {name:"Alaska",bounds:{west:-190,east:-128,south:50,north:72},x:0,y:450,width:250,height:165,states:["Alaska"]},
  {name:"Hawaii",bounds:{west:-161,east:-154,south:18,north:23},x:260,y:450,width:180,height:165,states:["Hawaii"]},
  {name:"PR & USVI",bounds:{west:-68.2,east:-64.2,south:17.3,north:19},x:450,y:450,width:190,height:165,states:["Puerto Rico"]},
  {name:"American Samoa",bounds:{west:-171.5,east:-168,south:-15,north:-10},x:650,y:450,width:170,height:165,states:[]},
  {name:"Guam & N. Mariana",bounds:{west:143,east:147,south:12,north:21},x:830,y:450,width:170,height:165,states:[]}
];
const special=new Set(panels.flatMap(p=>p.states||[]));
const longitudeNear=(lng:number,center:number)=>center+((lng-center+540)%360)-180;
function project(lat:number,lng:number,p:Panel):Point{
  const b=p.bounds;const wrapped=longitudeNear(lng,(b.west+b.east)/2);
  return {x:p.x+(wrapped-b.west)/(b.east-b.west)*p.width,y:p.y+(b.north-lat)/(b.north-b.south)*p.height};
}
const contains=(lat:number,lng:number,p:Panel)=>{const q=project(lat,lng,p);return q.x>=p.x&&q.x<=p.x+p.width&&q.y>=p.y&&q.y<=p.y+p.height;};
function pathFor(panel:Panel){
  const polygons=panel.states===undefined?(panel.name==="Lower 48"?usBoundaries.filter(s=>!special.has(s.name)):usBoundaries):usBoundaries.filter(s=>panel.states?.includes(s.name));
  return polygons.map(({rings})=>rings.map(ring=>ring.map(([lng,lat],i)=>{const p=project(lat,lng,panel);return (i?"L":"M")+p.x.toFixed(1)+" "+p.y.toFixed(1);}).join(" ")+" Z").join(" ")).join(" ");
}
export function ListingAreaMap({items,filters,feedState,origin}:{items:Listing[];filters:BrowseFilters;feedState:PublicFeed["state"];origin?:PublicFeed["origin"]}){
  const [statewide,setStatewide]=useState(false),[selected,setSelected]=useState<string[]>([]);
  const local=!!origin&&!statewide&&filters.radius>0;
  const latRadius=filters.radius/69.1;
  const lngRadius=latRadius/Math.max(.15,Math.cos((origin?.latitude??40)*Math.PI/180));
  const localPanel:Panel={name:"Search area",x:0,y:0,width:WIDTH,height:HEIGHT,bounds:{west:(origin?.longitude??-100)-lngRadius*1.65,east:(origin?.longitude??-100)+lngRadius*1.65,south:(origin?.latitude??40)-latRadius*1.35,north:(origin?.latitude??40)+latRadius*1.35}};
  const activePanels=local?[localPanel]:panels;
  const point=(lat:number,lng:number):Point|null=>{const panel=activePanels.find(p=>contains(lat,lng,p));return panel?project(lat,lng,panel):null;};
  const clusters:Cluster[]=[];
  const unlocated=items.filter(i=>i.approximate_lat==null||i.approximate_lng==null);
  for(const item of items){
    if(item.approximate_lat==null||item.approximate_lng==null||!Number.isFinite(item.approximate_lat)||!Number.isFinite(item.approximate_lng))continue;
    const p=point(item.approximate_lat,item.approximate_lng);
    if(!p)continue;
    const nearby=clusters.find(c=>Math.hypot((c.x-p.x)/85,(c.y-p.y)/70)<1);
    if(nearby){nearby.x=(nearby.x*nearby.count+p.x)/(nearby.count+1);nearby.y=(nearby.y*nearby.count+p.y)/(nearby.count+1);nearby.count++;nearby.items.push(item);if(item.postal_code)nearby.zips.add(item.postal_code);}
    else clusters.push({...p,items:[item],zips:new Set(item.postal_code?[item.postal_code]:[]),count:1});
  }
  const shown=selected.length?items.filter(i=>selected.includes(i.id)):items;
  const originPoint=origin?point(origin.latitude,origin.longitude):null;
  return <section className="rounded-2xl border border-line bg-paper overflow-hidden max-w-[920px] mx-auto" aria-label="Approximate listing map">
    <div className="flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4"><div><h3 className="font-extrabold text-green-d">{local?"Search area":"United States"}</h3><p className="text-xs text-muted">ZIP-area locations only · {items.length} listing{items.length===1?"":"s"} on this page</p></div>{origin&&filters.radius>0&&<button type="button" className="outline-btn" onClick={()=>{setStatewide(v=>!v);setSelected([]);}}>{statewide?"Zoom to search":"Show nationwide"}</button>}</div>
    <div className="relative overflow-hidden border-y border-line bg-[#dce8e7]" style={{aspectRatio:WIDTH+"/"+HEIGHT}}>
      <svg aria-hidden="true" viewBox={"0 0 "+WIDTH+" "+HEIGHT} className="absolute inset-0 h-full w-full">
        {activePanels.map((panel,index)=><g key={panel.name}><defs><clipPath id={"map-region-"+index}><rect x={panel.x} y={panel.y} width={panel.width} height={panel.height}/></clipPath></defs><g clipPath={"url(#map-region-"+index+")"}><rect x={panel.x} y={panel.y} width={panel.width} height={panel.height} fill="#dce8e7"/><path d={pathFor(panel)} fill="#edf0dc" stroke="#a0ad93" strokeWidth="1.4" vectorEffect="non-scaling-stroke" fillRule="evenodd"/></g>{!local&&index>0&&<g><rect x={panel.x+1} y={panel.y+1} width={panel.width-2} height={panel.height-2} fill="none" stroke="#a0ad93"/><text x={panel.x+8} y={panel.y+22} fontSize="17" fontWeight="600" fill="#52694f">{panel.name}</text></g>}</g>)}
        {local&&originPoint&&<ellipse cx={originPoint.x} cy={originPoint.y} rx={lngRadius/(localPanel.bounds.east-localPanel.bounds.west)*WIDTH} ry={latRadius/(localPanel.bounds.north-localPanel.bounds.south)*HEIGHT} fill="#d4af6660" stroke="#ad7b2d" strokeDasharray="6 5" strokeWidth="2" vectorEffect="non-scaling-stroke"/>}
        {originPoint&&<g><circle cx={originPoint.x} cy={originPoint.y} r="10" fill="#fff" stroke="#ba842f" strokeWidth="4"/><circle cx={originPoint.x} cy={originPoint.y} r="4" fill="#ba842f"/></g>}
      </svg>
      {clusters.map(c=>{
        const ids=c.items.map(i=>i.id),active=selected.length>0&&ids.every(id=>selected.includes(id)),label=c.zips.size===1?"ZIP "+[...c.zips][0]:c.zips.size+" nearby ZIP areas";
        return <button key={ids.join(":")} type="button" style={{left:Math.max(5,Math.min(95,c.x/WIDTH*100))+"%",top:Math.max(8,Math.min(92,c.y/HEIGHT*100))+"%"}} className={"absolute -translate-x-1/2 -translate-y-1/2 h-11 min-w-11 rounded-full border-2 border-white px-2 font-extrabold shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-green-d "+(active?"bg-[#c38e3c] text-[#183c35] ring-2 ring-[#183c35]":"bg-[#204d43] text-white")} aria-label={c.count+" listing"+(c.count===1?"":"s")+" near "+label} aria-pressed={active} onClick={()=>setSelected(active?[]:ids)}>{c.count}</button>;
      })}
      <div className="absolute right-2 bottom-2 rounded bg-white/90 px-2 py-1 text-[10px] font-semibold text-muted pointer-events-none">Approximate areas</div>
    </div>
    <div className="p-3 sm:p-4">
      <div className="flex flex-wrap gap-2 items-center justify-between"><p className="text-sm text-muted">{!items.length?(feedState==="unavailable"?"Listings temporarily unavailable.":feedState==="invalid_location"?"Enter a valid five-digit US ZIP code.":feedState==="setup"?"The board is getting ready.":"No matching listings to map."):selected.length?shown.length+" selected listing"+(shown.length===1?"":"s"):"Select a numbered pin to see listings in that area."}</p>{selected.length>0&&<button type="button" className="outline-btn" onClick={()=>setSelected([])}>Show all</button>}</div>
      {!!unlocated.length&&<p className="fine-print mt-2">{unlocated.length} listing{unlocated.length===1?" has":"s have"} no mappable ZIP center; still shown below.</p>}
      <div className="mt-3 divide-y divide-line">{shown.map(item=><Link key={item.id} href={"/listing/"+item.id} className="flex items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="font-bold text-green-d break-words">{item.title}</p><p className="text-xs text-muted">{item.city}{distanceLabel(item.distance_miles)?" · "+distanceLabel(item.distance_miles):""}</p></div><div className="text-right font-bold text-green-d shrink-0 text-sm max-w-[42%]">{item.price}{item.category==="meat"&&item.kind==="sale"&&<p className="font-normal text-xs text-muted">Butcher fees excluded</p>}</div></Link>)}</div>
      <p className="fine-print mt-3">Pins are grouped approximate ZIP-area centers, never exact pickup addresses. Distances are straight-line estimates. Map data: U.S. Census Bureau.</p>
    </div>
  </section>;
}
