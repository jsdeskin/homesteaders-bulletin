import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { BrowseBoard } from "@/components/BrowseBoard";
import { categories, categoryLabel } from "@/lib/data";
import { getPublicFeed } from "@/lib/public-feed";

export function generateStaticParams() { return categories.map(c => ({ category: c.key })); }

async function CategoryBoard({ params }: { params: Promise<{category: string}> }) {
  const { category } = await params;
  if (!Object.hasOwn(categoryLabel, category)) notFound();
  await connection();
  return <>
    <Link href="/" className="back-link">← Explore</Link>
    <h1 className="page-title mt-3 mb-5">{categoryLabel[category]}</h1>
    <BrowseBoard category={category} feed={await getPublicFeed()} />
  </>;
}

export default function CategoryPage({ params }: { params: Promise<{category: string}> }) {
  return <><Header /><main className="page-shell"><Suspense fallback={<div className="empty-board">Loading category…</div>}><CategoryBoard params={params}/></Suspense></main><BottomNav /></>;
}
