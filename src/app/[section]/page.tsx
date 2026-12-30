import { Suspense } from "react";
import { notFound } from "next/navigation";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import Link from "next/link";

const sections: Record<string, {title:string; text:string}> = {
  post: {title:"Post a listing", text:"Verified seller accounts and photo uploads are being prepared. Posting is not available in this development preview."},
  saved: {title:"Saved listings", text:"You’ll be able to save real listings here when the public bulletin is connected."},
  messages: {title:"Messages", text:"Buyer–seller messaging is being built. No messages can be sent in this development preview."},
  signin: {title:"Sign in", text:"Account verification and seller profiles are being prepared."},
};
export function generateStaticParams(){return Object.keys(sections).map(section=>({section}));}
async function Section({params}:{params:Promise<{section:string}>}) {
  const {section}=await params; if (!Object.hasOwn(sections,section)) notFound();
  const entry=sections[section];
  return <><h1 className="page-title mb-5">{entry.title}</h1><div className="empty-board"><p>{entry.text}</p><Link className="primary-btn" href="/">Explore the bulletin</Link></div></>;
}
export default function SectionPage({params}:{params:Promise<{section:string}>}) {
  return <><Header/><main className="page-shell"><Suspense fallback={<p>Loading…</p>}><Section params={params}/></Suspense></main><BottomNav/></>;
}
