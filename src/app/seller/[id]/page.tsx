import {Suspense} from "react";
import {connection} from "next/server";
import {notFound} from "next/navigation";
import Link from "next/link";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {ListingCard} from "@/components/ListingCard";
import {getPublicProfile,getPublicFeed} from "@/lib/public-feed";
import {parseBrowseFilters,defaultFilters,type SearchParams} from "@/lib/browse-filters";

async function Seller({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<SearchParams>}){
  const {id}=await params;if(!/^[0-9a-f-]{8}-[0-9a-f-]{4}-[0-9a-f-]{4}-[0-9a-f-]{4}-[0-9a-f-]{12}$/i.test(id))notFound();await connection();
  const {page}=parseBrowseFilters(await searchParams);
  const profile=await getPublicProfile(id);
  if(!profile)return <div className="empty-board"><h1 className="page-title">Seller unavailable</h1><Link href="/" className="primary-btn mt-4">Explore</Link></div>;
  const feed=await getPublicFeed(undefined,{...defaultFilters,page},undefined,id);
  return <><article className="calculator-panel"><div><h1 className="page-title">{profile.display_name}</h1><p className="page-description">{profile.city}</p></div>
    <section className="border-t border-line mt-5 pt-5"><h2 className="font-bold text-green-d">Preferred payment methods</h2><p className="mt-2">{profile.payment_methods.length?profile.payment_methods.join(", "):"Ask the seller"}</p><p className="fine-print mt-3">Payment preferences only. Buyers and sellers arrange transactions directly. Account verification is not a license or compliance certification.</p></section></article>
    <section className="mt-6"><h2 className="text-xl font-extrabold text-green-d mb-3">Current listings</h2>{feed.items.length?<div className="grid grid-cols-2 sm:grid-cols-3 gap-3">{feed.items.map(item=><ListingCard key={item.id} item={item} list={false}/>)}</div>:<div className="empty-board"><p>{feed.state==="ready"?"This seller has no current listings.":"Listings are temporarily unavailable."}</p></div>}
      {(page>1||feed.hasMore)&&<nav aria-label="Seller listing pages" className="flex items-center justify-between mt-4 gap-2">{page>1?<Link className="outline-btn" href={"/seller/"+id+"?page="+(page-1)}>Previous</Link>:<span/>}<span className="text-sm text-muted">Page {page}</span>{feed.hasMore?<Link className="outline-btn" href={"/seller/"+id+"?page="+(page+1)}>Next</Link>:<span/>}</nav>}
    </section></>;
}
export default function SellerPage({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<SearchParams>}){return <><Header/><main className="page-shell max-w-[800px]"><Link href="/" className="back-link mb-4 inline-block">← Explore</Link><Suspense fallback={<p>Loading seller…</p>}><Seller params={params} searchParams={searchParams}/></Suspense></main><BottomNav/></>;}
