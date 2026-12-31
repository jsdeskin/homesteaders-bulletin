"use client";
import { useState,useTransition } from "react";
import {useRouter} from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import {ListingAreaMap} from "./ListingAreaMap";
import {ListingCard} from "./ListingCard";
import {EmbeddedMeatCalculator} from "./MeatCalculator";
import {categories,categoryLabel} from "@/lib/data";
import {foodKindsFor} from "@/lib/priority-categories";
import {regionOptions} from "@/lib/regions";
import {allTraits,allowedTraits,traitLabels} from "@/lib/listing-traits";
import {speciesLabels,livestockPurposeLabels} from "@/lib/listing-draft";
import type {PublicFeed} from "@/lib/public-feed";
import {browseUrl,defaultFilters,radii,validSearchZip,type BrowseFilters,type BrowseView,type Radius} from "@/lib/browse-filters";

function SearchIcon(){return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>;}
export function BrowseBoard({feed,category,filters}:{feed:PublicFeed;category?:string;filters:BrowseFilters}){
  const router=useRouter(),[pending,startTransition]=useTransition();
  const [draft,setDraft]=useState(filters),[notice,setNotice]=useState(""),[filtersOpen,setFiltersOpen]=useState(!!(filters.city||filters.state||filters.kind||filters.species||filters.traits.length||filters.share||filters.purpose||filters.food)),[view,setView]=useState<BrowseView>(filters.view);
  const path=category?"/c/"+category:"/";
  const hasFilters=!!(filters.query||filters.city||filters.state||filters.zip||filters.kind||filters.species||filters.traits.length||filters.share||filters.purpose||filters.food);
  function change<K extends keyof BrowseFilters>(key:K,value:BrowseFilters[K]){setDraft(old=>({...old,[key]:value}));setNotice("");}
  function apply(next:BrowseFilters=draft){
    const zip=next.zip.trim();if(!validSearchZip(zip)){setNotice("Enter a five-digit US ZIP code.");return;}
    setNotice("");
    const applied={...next,view,zip,query:next.query.trim(),city:next.city.trim(),sort:zip?next.sort:"newest" as const,page:1};
    startTransition(()=>router.push(browseUrl(path,applied),{scroll:false}));
  }
  const items=feed.items;
  const traits=category?allowedTraits(category,draft.species):allTraits;
  const requestParams=new URLSearchParams({kind:"wanted"});
  if(category)requestParams.set("category",category);
  if(filters.city)requestParams.set("city",filters.city);
  if(filters.state)requestParams.set("state",filters.state);
  if(filters.zip&&validSearchZip(filters.zip))requestParams.set("zip",filters.zip);
  if(filters.species)requestParams.set("species",filters.species);
  if(filters.purpose)requestParams.set("purpose",filters.purpose);
  if(filters.food)requestParams.set("food",filters.food);
  const requestHref="/post?"+requestParams;
  const sellerParams=new URLSearchParams(requestParams);sellerParams.delete("kind");
  const postHref="/post"+(sellerParams.size?"?"+sellerParams:"");
  const foodKinds=foodKindsFor(category??"");
  const quickLink=(changes:Partial<BrowseFilters>)=>browseUrl(path,{...filters,...changes,...(changes.species!==undefined&&category?{traits:filters.traits.filter(t=>allowedTraits(category,changes.species).includes(t))}:{}),view,page:1});
  const quickClass=(active:boolean)=>"shrink-0 rounded-full px-3 py-2 text-sm font-bold border "+(active?"bg-green-d text-white border-green-d":"bg-paper border-line text-green-d");
  return <>
    {!category&&<div className="hidden md:block mb-5"><h1 className="page-title">Good things grow close to home.</h1><p className="page-description">Find fresh food, handmade goods, livestock and neighbors worth knowing.</p></div>}
    <form className="mb-6 space-y-2" onSubmit={e=>{e.preventDefault();apply();}} aria-label="Search the bulletin">
      <div className="board-search"><span className="ml-2 text-green"><SearchIcon/></span><input aria-label="Find local goods" placeholder="Find local goods" maxLength={100} value={draft.query} onChange={e=>change("query",e.target.value)}/><button className="primary-btn" type="submit" disabled={pending}>{pending?"Searching…":"Search"}</button></div>
      <div className="flex flex-wrap items-end gap-2 rounded-xl border border-line bg-paper p-3">
        <label className="field flex-[1] min-w-[115px]">ZIP code<input aria-label="Search ZIP code" inputMode="numeric" autoComplete="postal-code" maxLength={5} placeholder="5-digit ZIP" value={draft.zip} onChange={e=>{setNotice("");setDraft(old=>({...old,zip:e.target.value.replace(/\D/g,"").slice(0,5),sort:"nearest"}));}}/></label>
        <label className="field flex-[1] min-w-[95px]">Within<select value={draft.radius} onChange={e=>change("radius",Number(e.target.value) as Radius)}>{radii.map(r=><option value={r} key={r}>{r===0?"Any distance":r+" miles"}</option>)}</select></label>
        <button type="submit" className="outline-btn min-h-[46px]" disabled={pending}>Apply</button>
        <p className="w-full text-xs text-muted">{filters.zip&&validSearchZip(filters.zip)?filters.radius===0?"Showing listings at any distance.":feed.state==="ready"&&!feed.origin?"No map center for this ZIP; showing exact ZIP matches. Choose any distance to broaden your search.":`Showing about ${filters.radius} miles from ${filters.zip}. Distances are approximate, not driving distances.`:"Browse nationwide or enter a ZIP to find nearby listings. No exact address needed."}</p>
        {notice&&<p role="alert" className="text-sm text-green-d w-full">{notice}</p>}
      </div>
    </form>
    <section className="mb-7">
      <div className="flex items-center justify-between gap-3 mb-3"><h2 className="text-[19px] sm:text-2xl font-extrabold text-green-d">Explore by category</h2>{category&&<Link href={browseUrl("/",{...filters,view,species:"",traits:[],share:"",purpose:"",food:"",page:1})} className="text-sm font-bold text-green">All categories</Link>}</div>
      <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar lg:grid lg:grid-cols-8 lg:overflow-visible" aria-label="Categories">
        {categories.map(c=><Link key={c.key} href={browseUrl("/c/"+c.key,{...filters,view,species:"",traits:[],share:"",purpose:"",food:"",page:1})} aria-current={c.key===category?"page":undefined} className={"group w-[100px] shrink-0 overflow-hidden rounded-xl border bg-paper hover:shadow-card lg:w-auto "+(c.key===category?"category-selected":"border-line")}><div className="relative aspect-[4/3]"><Image src={c.img} alt="" fill sizes="(max-width: 1024px) 100px, 135px" className="object-cover"/></div><span className="block px-1 py-2 text-center text-xs sm:text-[13px] font-bold leading-tight">{c.label}</span></Link>)}
      </div>
    </section>
    {category==="meat"&&<EmbeddedMeatCalculator/>}
    {category==="livestock"&&<section className="mb-5 space-y-2" aria-label="Quick livestock filters">
      <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-extrabold text-green-d">Find farm animals</h2><Link href={postHref} className="back-link">+ Post livestock</Link></div>
      <div className="space-y-1">
        <p className="text-xs font-semibold text-muted">Animal</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Animal">
          <Link href={quickLink({species:""})} aria-current={!filters.species?"true":undefined} className={quickClass(!filters.species)}>All animals</Link>
          {Object.entries(speciesLabels).map(([key,label])=><Link key={key} href={quickLink({species:key})} aria-current={filters.species===key?"true":undefined} className={quickClass(filters.species===key)}>{label}</Link>)}
        </div>
      </div>
      <div className="space-y-1">
        <p className="text-xs font-semibold text-muted">Purpose</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Purpose">
          <Link href={quickLink({purpose:""})} aria-current={!filters.purpose?"true":undefined} className={quickClass(!filters.purpose)}>All purposes</Link>
          {Object.entries(livestockPurposeLabels).map(([key,label])=><Link key={key} href={quickLink({purpose:key})} aria-current={filters.purpose===key?"true":undefined} className={quickClass(filters.purpose===key)}>{label}</Link>)}
        </div>
      </div>
    </section>}
    {!!Object.keys(foodKinds).length&&<section className="mb-5 space-y-2" aria-label="Quick product filters"><div className="flex flex-wrap items-center justify-between gap-2"><h2 className="font-extrabold text-green-d">{category==="eggs"?"Find farm eggs":"Find local baked goods"}</h2><Link href={postHref} className="back-link">+ Post {category==="eggs"?"eggs":"baked goods"}</Link></div><div className="flex gap-2 overflow-x-auto no-scrollbar pb-1"><Link href={quickLink({food:""})} className={quickClass(!filters.food)}>All {category==="eggs"?"eggs":"baked goods"}</Link>{Object.entries(foodKinds).map(([key,label])=><Link key={key} href={quickLink({food:key})} className={quickClass(filters.food===key)}>{label}</Link>)}</div></section>}
    <section aria-busy={pending}>
      <div className="flex flex-wrap items-center gap-2 mb-4" aria-label="Bulletin views">
        <Link className={(filters.kind==="wanted"?"outline-btn":"primary-btn")+" !text-sm"} aria-current={filters.kind!=="wanted"?"page":undefined} href={browseUrl(path,{...filters,view,kind:"",page:1})}>All listings</Link>
        <Link className={(filters.kind==="wanted"?"primary-btn":"outline-btn")+" !text-sm"} aria-current={filters.kind==="wanted"?"page":undefined} href={browseUrl(path,{...filters,view,kind:"wanted",page:1})}>Wanted / ISO</Link>
        <Link href={requestHref} className="text-sm font-bold text-green-d ml-auto underline underline-offset-2">+ Post a request</Link>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3"><div><h2 className="text-xl sm:text-2xl font-extrabold text-green-d">{filters.kind==="wanted"?"Wanted requests":category?categoryLabel[category]+" listings":filters.zip&&filters.radius!==0&&validSearchZip(filters.zip)?"Fresh listings near you":"Fresh listings"}</h2>{filters.query&&<p className="text-sm text-muted">Search: {filters.query}</p>}</div><div className="flex gap-2"><button type="button" className="outline-btn" aria-expanded={filtersOpen} onClick={()=>setFiltersOpen(v=>!v)}>≡ Filter</button><div className="flex gap-1" role="group" aria-label="Listing view">{(["grid","list","map"] as const).map(mode=><button key={mode} type="button" aria-pressed={view===mode} className={(view===mode?"primary-btn":"outline-btn")+" !px-3"} onClick={()=>setView(mode)}>{mode[0].toUpperCase()+mode.slice(1)}</button>)}</div></div></div>
      {filtersOpen&&<form className="mb-4 rounded-xl border border-line bg-paper p-4 space-y-3" onSubmit={e=>{e.preventDefault();apply();}}>
        <div className="form-grid"><label className="field">City (optional)<input placeholder="Enter city" maxLength={60} value={draft.city} onChange={e=>change("city",e.target.value)}/></label>
          <label className="field">State (optional)<select value={draft.state} onChange={e=>change("state",e.target.value)}><option value="">All states and territories</option>{regionOptions.map(([code,region])=><option key={code} value={code}>{region.name}</option>)}</select></label><label className="field">Listing type<select value={draft.kind} onChange={e=>change("kind",e.target.value)}><option value="">All types</option><option value="sale">For sale</option><option value="wanted">Wanted / ISO</option><option value="trade">Trade</option><option value="free">Free</option></select></label>
          {(category==="livestock"||category==="meat")&&<label className="field">Animal<select value={draft.species} onChange={e=>setDraft(old=>({...old,species:e.target.value,traits:category?old.traits.filter(t=>allowedTraits(category,e.target.value).includes(t)):old.traits,share:e.target.value&&e.target.value!=="cattle"&&old.share==="quarter"?"":old.share}))}><option value="">All farm animals</option>{Object.entries(speciesLabels).filter(([key])=>category!=="meat"||["cattle","pig","sheep","goat"].includes(key)).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
          {!!Object.keys(foodKinds).length&&<label className="field">Product type<select value={draft.food} onChange={e=>change("food",e.target.value)}><option value="">All types</option>{Object.entries(foodKinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>}
          {(!category||category==="livestock")&&<label className="field">Livestock purpose<select value={draft.purpose} onChange={e=>change("purpose",e.target.value)}><option value="">Any purpose</option>{Object.entries(livestockPurposeLabels).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>}
          {(!category||category==="meat")&&<label className="field">Share size<select value={draft.share} onChange={e=>change("share",e.target.value)}><option value="">Any share size</option>{["whole","half","quarter"].filter(v=>v!=="quarter"||!draft.species||draft.species==="cattle").map(v=><option key={v} value={v}>{v[0].toUpperCase()+v.slice(1)}</option>)}</select></label>}
          <label className="field">Sort by<select value={draft.zip?draft.sort:"newest"} onChange={e=>change("sort",e.target.value as BrowseFilters["sort"])}><option value="newest">Newest first</option><option value="nearest" disabled={!draft.zip}>Nearest first</option></select></label></div>
        {!!traits.length&&<fieldset><legend className="font-bold text-sm text-green-d mb-2">Production practices</legend><div className="flex flex-wrap gap-2">{traits.map(t=><label key={t} className="check-pill"><input type="checkbox" checked={draft.traits.includes(t)} onChange={e=>change("traits",e.target.checked?[...draft.traits,t]:draft.traits.filter(x=>x!==t))}/>{traitLabels[t]}</label>)}</div><p className="fine-print mt-2">Match all selected practices. Listing details are self-reported.</p></fieldset>}
        <div className="flex flex-wrap gap-2"><button className="primary-btn" disabled={pending}>Apply filters</button><button type="button" className="outline-btn" onClick={()=>{setDraft(defaultFilters);apply(defaultFilters);}}>Clear filters</button></div>
      </form>}
      {view==="map"?<ListingAreaMap items={items} filters={filters} feedState={feed.state} origin={feed.origin}/>:items.length===0?<div className="empty-board"><div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e7ede2] text-green"><SearchIcon/></div><h3>{feed.state==="setup"?"The board is getting ready":feed.state==="unavailable"?"Listings are temporarily unavailable":feed.state==="invalid_location"?"ZIP area not found":hasFilters?"No matching listings":"No listings yet"}</h3><p>{feed.state==="setup"?"Real listings will appear here when local sellers can publish.":feed.state==="unavailable"?"Please check back shortly.":feed.state==="invalid_location"?"Enter a five-digit US ZIP code.":hasFilters?"Try another ZIP, a wider radius, or clear your filters.":"Have something homegrown to share? Be the first to post."}</p>{hasFilters?<button className="outline-btn" onClick={()=>{setDraft(defaultFilters);apply(defaultFilters);}}>Clear filters</button>:<Link className="primary-btn" href={filters.kind==="wanted"?requestHref:postHref}>{filters.kind==="wanted"?"Post a wanted request":"Post a listing"}</Link>}</div>:<div className={view==="grid"?"grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4":"space-y-3"}>
        {items.map(item=><ListingCard key={item.id} item={item} list={view==="list"}/>)}
      </div>}
      {(feed.hasMore||filters.page>1)&&<nav aria-label="Listing pages" className="mt-5 flex items-center justify-between gap-2">{filters.page>1?<Link className="outline-btn" href={browseUrl(path,{...filters,view,page:filters.page-1})}>← Previous</Link>:<span/>}<span className="text-sm text-muted">Page {filters.page}</span>{feed.hasMore?<Link className="outline-btn" href={browseUrl(path,{...filters,view,page:filters.page+1})}>Next →</Link>:<span/>}</nav>}

    </section>
  </>;
}
