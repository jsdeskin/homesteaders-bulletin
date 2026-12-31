"use client";
import { useState,useTransition } from "react";
import {useRouter} from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {ListingAreaMap} from "./ListingAreaMap";
import {categories,categoryLabel,type Listing} from "@/lib/data";
import {speciesLabels} from "@/lib/listing-draft";
import type {PublicFeed} from "@/lib/public-feed";
import {browseUrl,defaultFilters,distanceLabel,radii,validSearchZip,type BrowseFilters,type BrowseView,type Radius} from "@/lib/browse-filters";

function SearchIcon(){return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>;}
export function BrowseBoard({feed,category,filters}:{feed:PublicFeed;category?:string;filters:BrowseFilters}){
  const router=useRouter(),[pending,startTransition]=useTransition();
  const [draft,setDraft]=useState(filters),[notice,setNotice]=useState(""),[filtersOpen,setFiltersOpen]=useState(!!(filters.city||filters.kind||filters.species)),[view,setView]=useState<BrowseView>(filters.view);
  const path=category?"/c/"+category:"/";
  const hasFilters=!!(filters.query||filters.city||filters.zip||filters.kind||filters.species);
  function change<K extends keyof BrowseFilters>(key:K,value:BrowseFilters[K]){setDraft(old=>({...old,[key]:value}));setNotice("");}
  function apply(next:BrowseFilters=draft){
    const zip=next.zip.trim();if(!validSearchZip(zip)){setNotice("Enter a Washington ZIP area (5 digits). For a PO box, use the nearby pickup ZIP.");return;}
    setNotice("");
    const applied={...next,view,zip,query:next.query.trim(),city:next.city.trim(),sort:zip?next.sort:"newest" as const,page:1};
    startTransition(()=>router.push(browseUrl(path,applied),{scroll:false}));
  }
  const items=feed.items;
  return <>
    {!category&&<div className="hidden md:block mb-5"><h1 className="page-title">Good things grow close to home.</h1><p className="page-description">Find fresh food, handmade goods, livestock and neighbors worth knowing.</p></div>}
    <form className="mb-6 space-y-2" onSubmit={e=>{e.preventDefault();apply();}} aria-label="Search the bulletin">
      <div className="board-search"><span className="ml-2 text-green"><SearchIcon/></span><input aria-label="Find local goods" placeholder="Find local goods" maxLength={100} value={draft.query} onChange={e=>change("query",e.target.value)}/><button className="primary-btn" type="submit" disabled={pending}>{pending?"Searching…":"Search"}</button></div>
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-paper p-3">
        <label className="field flex-[1] min-w-[115px]">ZIP code<input aria-label="Search ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="Washington ZIP" value={draft.zip} onChange={e=>{setNotice("");setDraft(old=>({...old,zip:e.target.value.replace(/\D/g,"").slice(0,5),sort:"nearest"}));}}/></label>
        <label className="field flex-[1] min-w-[95px]">Within<select value={draft.radius} onChange={e=>change("radius",Number(e.target.value) as Radius)}>{radii.map(r=><option value={r} key={r}>{r} miles</option>)}</select></label>
        <button type="submit" className="outline-btn min-h-[46px]" disabled={pending}>Apply</button>
        <p className="w-full text-xs text-muted">{filters.zip&&validSearchZip(filters.zip)?`Showing about ${filters.radius} miles from ${filters.zip}. Distances are approximate, not driving distances.`:"Browse Washington or enter a ZIP to find nearby listings. No exact address needed."}</p>
        {notice&&<p role="alert" className="text-sm text-green-d w-full">{notice}</p>}
      </div>
    </form>
    <section className="mb-7">
      <div className="flex items-center justify-between gap-3 mb-3"><h2 className="text-[19px] sm:text-2xl font-extrabold text-green-d">Explore by category</h2>{category&&<Link href={browseUrl("/",{...filters,view,species:"",page:1})} className="text-sm font-bold text-green">All categories</Link>}</div>
      <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar lg:grid lg:grid-cols-9 lg:overflow-visible" aria-label="Categories">
        {categories.map(c=><Link key={c.key} href={browseUrl("/c/"+c.key,{...filters,view,species:"",page:1})} aria-current={c.key===category?"page":undefined} className={"group w-[100px] shrink-0 overflow-hidden rounded-xl border bg-paper hover:shadow-card lg:w-auto "+(c.key===category?"category-selected":"border-line")}><div className="relative aspect-[4/3]"><Image src={c.img} alt="" fill sizes="(max-width: 1024px) 100px, 135px" className="object-cover"/></div><span className="block px-1 py-2 text-center text-xs sm:text-[13px] font-bold leading-tight">{c.label}</span></Link>)}
      </div>
    </section>
    {category==="meat"&&<section className="mb-6 flex flex-wrap items-center gap-4 justify-between rounded-2xl bg-[#e7ede2] p-4 sm:p-5"><div><h2 className="text-lg font-extrabold text-green-d">Understand your meat share</h2><p className="text-sm text-muted mt-1">Compare live weight, hanging weight and estimated butcher costs.</p></div><Link href="/meat-shares/calculator" className="primary-btn">Estimate share cost →</Link></section>}
    {category==="dairy"&&<p className="mb-5 text-sm text-muted">Permitted dairy products only. Raw milk is not allowed.</p>}
    <section aria-busy={pending}>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><div><h2 className="text-xl sm:text-2xl font-extrabold text-green-d">{category?categoryLabel[category]+" listings":filters.zip&&validSearchZip(filters.zip)?"Fresh listings near you":"Fresh listings"}</h2>{filters.query&&<p className="text-sm text-muted">Search: {filters.query}</p>}</div><div className="flex gap-2"><button type="button" className="outline-btn" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}>≡ Filter</button><div className="flex gap-1" role="group" aria-label="Listing view">{(["grid","list","map"] as const).map(mode=><button key={mode} type="button" aria-pressed={view===mode} className={(view===mode?"primary-btn":"outline-btn")+" !px-3"} onClick={()=>setView(mode)}>{mode[0].toUpperCase()+mode.slice(1)}</button>)}</div></div></div>
      {filtersOpen&&<form className="mb-4 rounded-xl border border-line bg-paper p-4 space-y-3" onSubmit={e=>{e.preventDefault();apply();}}>
        <div className="form-grid"><label className="field">City (optional)<input placeholder="Enter city" maxLength={60} value={draft.city} onChange={e=>change("city",e.target.value)}/></label>
          <label className="field">Listing type<select value={draft.kind} onChange={e=>change("kind",e.target.value)}><option value="">All types</option><option value="sale">For sale</option><option value="wanted">Wanted / ISO</option><option value="trade">Trade</option><option value="free">Free</option></select></label>
          {(category==="livestock"||category==="meat")&&<label className="field">Animal<select value={draft.species} onChange={e=>change("species",e.target.value)}><option value="">All farm animals</option>{Object.entries(speciesLabels).filter(([key])=>category!=="meat"||["cattle","pig","sheep","goat"].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
          <label className="field">Sort by<select value={draft.zip?draft.sort:"newest"} onChange={e=>change("sort",e.target.value as BrowseFilters["sort"])}><option value="newest">Newest first</option><option value="nearest" disabled={!draft.zip}>Nearest first</option></select></label></div>
        <div className="flex flex-wrap gap-2"><button className="primary-btn" disabled={pending}>Apply filters</button><button type="button" className="outline-btn" onClick={()=>{setDraft(defaultFilters);apply(defaultFilters);}}>Clear filters</button></div>
      </form>}
      {view==="map"?<ListingAreaMap items={items} filters={filters} feedState={feed.state}/>:items.length===0?<div className="empty-board"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e7ede2] text-green"><SearchIcon/></div><h3>{feed.state==="setup"?"The board is getting ready":feed.state==="unavailable"?"Listings are temporarily unavailable":feed.state==="invalid_location"?"ZIP area not found":hasFilters?"No matching listings":"No listings yet"}</h3><p>{feed.state==="setup"?"Real listings will appear here when local sellers can publish.":feed.state==="unavailable"?"Please check back shortly.":feed.state==="invalid_location"?"Enter a Washington pickup-area ZIP code.":hasFilters?"Try another ZIP, a wider radius, or clear your filters.":"Have something homegrown to share? Be the first when listing opens."}</p>{hasFilters?<button className="outline-btn" onClick={()=>{setDraft(defaultFilters);apply(defaultFilters);}}>Clear filters</button>:<Link className="primary-btn" href={category==="meat"?"/meat-shares/calculator":"/post"}>{category==="meat"?"Try the share calculator":"Post a listing"}</Link>}</div>:<div className={view==="grid"?"grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4":"space-y-3"}>
        {items.map(item=><ListingCard key={item.id} item={item} list={view==="list"}/>)}
      </div>}
      {(feed.hasMore||filters.page>1)&&<nav aria-label="Listing pages" className="mt-5 flex items-center justify-between gap-2">{filters.page>1?<Link className="outline-btn" href={browseUrl(path,{...filters,view,page:filters.page-1})}>← Previous</Link>:<span/>}<span className="text-sm text-muted">Page {filters.page}</span>{feed.hasMore?<Link className="outline-btn" href={browseUrl(path,{...filters,view,page:filters.page+1})}>Next →</Link>:<span/>}</nav>}
      {!category&&<div className="mt-5 flex flex-wrap justify-between items-center gap-3 rounded-xl border border-line bg-paper p-4"><div><h3 className="font-extrabold text-green-d">Buying an animal share?</h3><p className="text-sm text-muted">Get familiar with weights and estimated costs before contacting a seller.</p></div><Link href="/meat-shares/calculator" className="outline-btn">Meat share calculator →</Link></div>}
    </section>
  </>;
}
function ListingCard({item,list}:{item:Listing;list:boolean}){
  return <Link href={"/listing/"+item.id} className={"overflow-hidden rounded-xl border border-line bg-paper hover:shadow-card "+(list?"flex":"block")}>
    <div className={list?"w-[116px] sm:w-[155px] shrink-0":"w-full"}>
    {/* Seller-uploaded photo, not a category image. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {item.photo_url?<img src={item.photo_url} alt={item.title} loading="lazy" className="aspect-[4/3] h-full w-full object-cover"/>:<div className="aspect-[4/3] h-full grid place-items-center bg-panel text-green-d font-bold text-center text-xs p-1">Wanted / ISO</div>}</div>
    <div className="p-3 min-w-0"><p className="text-xs text-muted">{categoryLabel[item.category]}</p><h3 className="font-bold leading-snug break-words">{item.title}</h3><p className="font-extrabold text-green-d mt-2">{item.price}</p>{item.category==="meat"&&item.kind==="sale"&&<p className="text-xs text-muted">Butcher fees excluded</p>}<p className="text-xs text-muted mt-1">{item.grower} · {item.city}</p>{distanceLabel(item.distance_miles)&&<p className="text-xs font-bold text-green-d mt-1">{distanceLabel(item.distance_miles)}</p>}<p className="text-xs text-muted">{item.qty}</p>{item.category==="livestock"&&(item.livestock_breed||item.livestock_age)&&<p className="text-xs text-muted mt-1 break-words">{[item.livestock_breed,item.livestock_age].filter(Boolean).join(" · ")}</p>}{item.need_by&&<p className="text-xs font-bold mt-1">Need by {item.need_by}</p>}</div>
  </Link>;
}
