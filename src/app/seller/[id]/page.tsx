import {Suspense} from "react";
import {connection} from "next/server";
import {notFound} from "next/navigation";
import Link from "next/link";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {getPublicProfile} from "@/lib/public-feed";
async function Seller({params}:{params:Promise<{id:string}>}){
  const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))notFound();await connection();const profile=await getPublicProfile(id);
  if(!profile)return <div className="empty-board"><h1 className="page-title">Seller unavailable</h1><Link href="/" className="primary-btn mt-4">Explore</Link></div>;
  return <article className="calculator-panel"><h1 className="page-title">{profile.display_name}</h1><p className="page-description">{profile.city}</p><section className="border-t border-line mt-5 pt-5"><h2 className="font-bold text-green-d">Preferred payment methods</h2><p className="mt-2">{profile.payment_methods.length?profile.payment_methods.join(", "):"Ask the seller"}</p><p className="fine-print mt-3">Payment preferences only. All transactions are arranged directly outside the Bulletin.</p></section></article>;
}
export default function SellerPage({params}:{params:Promise<{id:string}>}){return <><Header/><main className="page-shell max-w-[800px]"><Link href="/" className="back-link mb-4 inline-block">← Explore</Link><Suspense fallback={<p>Loading seller…</p>}><Seller params={params}/></Suspense></main><BottomNav/></>;}
