"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { categories, categoryLabel, type Listing } from "@/lib/data";
import type { PublicFeed } from "@/lib/public-feed";

function SearchIcon() {
  return <svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg>;
}

export function BrowseBoard({ feed, category }: { feed: PublicFeed; category?: string }) {
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [city, setCity] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [kind,setKind]=useState("");
  const matched = useMemo(() => {
    const term = search.trim().toLowerCase();
    const local = city.trim().toLowerCase();
    return feed.items.filter(i => (!category || i.category === category)
      && (!kind || i.kind===kind)
      && (!term || [i.title, i.grower, i.qty, categoryLabel[i.category]].join(" ").toLowerCase().includes(term))
      && (!local || i.city.toLowerCase().includes(local)));
  }, [feed.items, category, search, city, kind]);

  return <>
    {!category && <section className="mb-6 md:mb-8">
      <div className="hidden md:block mb-5">
        <h1 className="page-title">Good things grow close to home.</h1>
        <p className="page-description">Find fresh food, handmade goods, livestock and neighbors worth knowing.</p>
      </div>
      <form className="board-search" role="search" onSubmit={e => { e.preventDefault(); setSearch(query); }}>
        <span className="ml-2 text-green"><SearchIcon /></span>
        <input aria-label="Find local goods" placeholder="Find local goods" value={query} onChange={e => { setQuery(e.target.value); if (e.target.value === "") setSearch(""); }} />
        <button className="primary-btn" type="submit">Search</button>
      </form>
    </section>}
    <section className="mb-7">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="text-[19px] sm:text-2xl font-extrabold text-green-d">Explore by category</h2>
        {category && <Link href="/" className="text-sm font-bold text-green">All categories</Link>}
      </div>
      <div className="flex gap-2.5 overflow-x-auto pb-2 no-scrollbar lg:grid lg:grid-cols-9 lg:overflow-visible" aria-label="Categories">
        {categories.map(c => <Link key={c.key} href={"/c/" + c.key} aria-current={c.key === category ? "page" : undefined}
          className={"group w-[100px] shrink-0 overflow-hidden rounded-xl border bg-paper hover:shadow-card lg:w-auto " + (c.key === category ? "category-selected" : "border-line")}>
          <div className="relative aspect-[4/3]">
            <Image src={c.img} alt="" fill sizes="(max-width: 1024px) 100px, 135px" className="object-cover" />
          </div>
          <span className="block px-1 py-2 text-center text-xs sm:text-[13px] font-bold leading-tight">{c.label}</span>
        </Link>)}
      </div>
    </section>
    {category === "meat" && <section className="mb-6 flex flex-wrap items-center gap-4 justify-between rounded-2xl bg-[#e7ede2] p-4 sm:p-5">
      <div><h2 className="text-lg font-extrabold text-green-d">Understand your meat share</h2><p className="text-sm text-muted mt-1">Compare live weight, hanging weight and estimated butcher costs.</p></div>
      <Link href="/meat-shares/calculator" className="primary-btn">Estimate share cost →</Link>
    </section>}
    {category === "dairy" && <p className="mb-5 text-sm text-muted">Permitted dairy products only. Raw milk is not allowed.</p>}
    <section>
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div>
          <h2 className="text-xl sm:text-2xl font-extrabold text-green-d">{category ? categoryLabel[category] + " listings" : "Fresh listings near you"}</h2>
          {search && <p className="text-sm text-muted">Search: {search}</p>}
        </div>
        <button type="button" className="outline-btn" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(v => !v)}><span aria-hidden="true">≡</span> Filter</button>
      </div>
      {filtersOpen && <div className="mb-4 rounded-xl border border-line bg-paper p-4">
        <div className="form-grid">
          <label className="field">City (optional)<input placeholder="Enter city" value={city} onChange={e => setCity(e.target.value)} /></label>
          <label className="field">Listing type<select value={kind} onChange={e=>setKind(e.target.value)}><option value="">All types</option><option value="sale">For sale</option><option value="wanted">Wanted / ISO</option><option value="trade">Trade</option><option value="free">Free</option></select></label><label className="field">Search terms<input placeholder="What are you looking for?" value={search} onChange={e => { setSearch(e.target.value); setQuery(e.target.value); }} /></label>
        </div>
        <button className="mt-3 text-sm font-bold text-green" onClick={() => { setQuery(""); setSearch(""); setCity(""); setKind(""); }}>Clear filters</button>
      </div>}
      {matched.length === 0 ? <div className="empty-board">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#e7ede2] text-green"><SearchIcon /></div>
        <h3>{feed.state === "setup" ? "The board is getting ready" : feed.state === "unavailable" ? "Listings are temporarily unavailable" : search || city || kind ? "No matching listings" : "No listings yet"}</h3>
        <p>{feed.state === "setup" ? "Real listings will appear here when local sellers can publish. We won’t show sample listings as real offers." : feed.state === "unavailable" ? "Please check back shortly." : search || city || kind ? "Try a different search or clear your filters." : "Have something homegrown to share? Be the first when listing opens."}</p>
        {search || city || kind ? <button className="outline-btn" onClick={() => { setSearch(""); setQuery(""); setCity(""); setKind(""); }}>Clear filters</button> : <Link className="primary-btn" href={category === "meat" ? "/meat-shares/calculator" : "/post"}>{category === "meat" ? "Try the share calculator" : "Post a listing"}</Link>}
      </div> : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {matched.map((item: Listing) => <Link href={"/listing/"+item.id} key={item.id} className="overflow-hidden rounded-xl border border-line bg-paper hover:shadow-card">
          {/* Seller-owned storage photo only. Never substitute category imagery. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {item.photo_url?<img src={item.photo_url} alt={item.title} loading="lazy" className="aspect-[4/3] w-full object-cover" />:<div className="aspect-[4/3] grid place-items-center bg-panel text-green-d font-bold">Wanted / ISO</div>}
          <div className="p-3"><p className="text-xs text-muted">{categoryLabel[item.category]}</p><h3 className="font-bold leading-snug">{item.title}</h3><p className="font-extrabold text-green-d mt-2">{item.price}</p>{item.category==="meat"&&item.kind==="sale"&&<p className="text-xs text-muted">Butcher fees excluded</p>}<p className="text-xs text-muted mt-1">{item.grower} · {item.city}</p><p className="text-xs text-muted">{item.qty}</p>{item.need_by&&<p className="text-xs font-bold mt-1">Need by {item.need_by}</p>}</div>
        </Link>)}
      </div>}
      {!category && <div className="mt-5 flex flex-wrap justify-between items-center gap-3 rounded-xl border border-line bg-paper p-4">
        <div><h3 className="font-extrabold text-green-d">Buying an animal share?</h3><p className="text-sm text-muted">Get familiar with weights and estimated costs before contacting a seller.</p></div>
        <Link href="/meat-shares/calculator" className="outline-btn">Meat share calculator →</Link>
      </div>}
    </section>
  </>;
}
