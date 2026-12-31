import {Suspense} from "react";
import Link from "next/link";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {EditListingPanel} from "@/components/EditListingPanel";
async function Editor({params}:{params:Promise<{id:string}>}){
  const {id}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return <p>Listing not found.</p>;
  return <EditListingPanel id={id}/>;
}
export default function EditPage({params}:{params:Promise<{id:string}>}){
  return <><Header/><main className="page-shell max-w-[900px]"><Link href="/my-listings" className="back-link">← My listings</Link><h1 className="page-title mb-5">Edit listing</h1><Suspense fallback={<p>Opening listing editor…</p>}><Editor params={params}/></Suspense></main><BottomNav active="account"/></>;
}
