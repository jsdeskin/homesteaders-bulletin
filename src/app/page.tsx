import { Suspense } from "react";
import { connection } from "next/server";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { BrowseBoard } from "@/components/BrowseBoard";
import { getPublicFeed } from "@/lib/public-feed";

async function Board() {
  await connection();
  return <BrowseBoard feed={await getPublicFeed()} />;
}

export default function Home() {
  return <>
    <Header />
    <main className="page-shell">
      <Suspense fallback={<div className="empty-board" role="status">Loading the bulletin…</div>}><Board /></Suspense>
      <footer className="mt-10 pt-5 border-t border-line text-xs text-muted text-center">Connect directly with neighbors. No buyer–seller payments are processed here.</footer>
    </main>
    <BottomNav />
  </>;
}
