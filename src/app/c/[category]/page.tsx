import { Suspense } from "react";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import Link from "next/link";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { BrowseBoard } from "@/components/BrowseBoard";
import { categories, categoryLabel } from "@/lib/data";
import { getPublicFeed } from "@/lib/public-feed";
import {parseBrowseFilters,browseUrl,type SearchParams} from "@/lib/browse-filters";

export function generateStaticParams() { return categories.map(c => ({ category: c.key })); }

async function CategoryBoard({ params,searchParams }: { params: Promise<{category: string}>;searchParams:Promise<SearchParams> }) {
  const { category } = await params;
  if (!Object.hasOwn(categoryLabel, category)) notFound();
  await connection();
  const filters=parseBrowseFilters(await searchParams);
  return <>
    <Link href={browseUrl("/",{...filters,species:"",traits:[],share:"",purpose:"",food:"",page:1})} className="back-link">← Explore</Link>
    <h1 className="page-title mt-3 mb-5">{categoryLabel[category]}</h1>
    <BrowseBoard key={JSON.stringify(filters)} category={category} feed={await getPublicFeed(undefined,filters,category)} filters={filters} />
  </>;
}

export default function CategoryPage({ params,searchParams }: { params: Promise<{category: string}>;searchParams:Promise<SearchParams> }) {
  return <><Header /><main className="page-shell"><Suspense fallback={<div className="empty-board">Loading category…</div>}><CategoryBoard params={params} searchParams={searchParams}/></Suspense></main><BottomNav /></>;
}
