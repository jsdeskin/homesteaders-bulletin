import { Suspense } from "react";
import Link from "next/link";
import { connection } from "next/server";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { BrowseBoard } from "@/components/BrowseBoard";
import { getPublicFeed } from "@/lib/public-feed";
import {parseBrowseFilters,type SearchParams} from "@/lib/browse-filters";

async function Board({searchParams}:{searchParams:Promise<SearchParams>}) {
  await connection();
  const filters=parseBrowseFilters(await searchParams);
  return <BrowseBoard key={JSON.stringify(filters)} feed={await getPublicFeed(undefined,filters)} filters={filters} />;
}

export default function Home({searchParams}:{searchParams:Promise<SearchParams>}) {
  return <>
    <Header />
    <main className="page-shell">
      <Suspense fallback={<div className="empty-board" role="status">Loading the bulletin…</div>}><Board searchParams={searchParams}/></Suspense>
      <footer className="mt-10 pt-5 border-t border-line text-xs text-muted text-center">Connect directly with neighbors. No buyer–seller payments are processed here. <Link href="/guidelines" className="underline underline-offset-2 font-semibold text-green-d">Listing guidelines</Link></footer>
    </main>
    <BottomNav />
  </>;
}
