import { Suspense } from "react";
import { connection } from "next/server";
import { Header } from "@/components/Header";
import { BottomNav } from "@/components/BottomNav";
import { CategoryTiles } from "@/components/CategoryTiles";
import { ListingGrid } from "@/components/ListingGrid";
import { listings as seedListings, type Listing } from "@/lib/data";
import { supabase } from "@/lib/supabase";

async function getListings(): Promise<Listing[]> {
  const { data, error } = await supabase
    .from("listings")
    .select("id,title,price,qty,grower,distance,category,fresh,sort_order")
    .order("sort_order", { ascending: true });
  if (error || !data || data.length === 0) return seedListings;
  return data as Listing[];
}

async function FreshListings() {
  await connection();
  const listings = await getListings();
  return <ListingGrid items={listings} />;
}

function ListingsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-line bg-paper">
          <div className="aspect-[4/3] animate-pulse bg-line/60" />
          <div className="space-y-2 p-3">
            <div className="h-3.5 w-24 animate-pulse rounded bg-line/60" />
            <div className="h-3 w-16 animate-pulse rounded bg-line/60" />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Home() {
  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 pb-28 sm:px-6 lg:pb-16">
        {/* SEARCH */}
        <section className="pt-5 sm:pt-7">
          <p className="mb-3 text-center text-sm text-muted sm:text-left">
            Homegrown food from growers near you — browse without an account.
          </p>
          <div className="flex items-center gap-2.5 rounded-full border border-line bg-paper px-4 py-3.5 shadow-sm">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#9c927f" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4-4" />
            </svg>
            <input
              className="w-full bg-transparent text-[15px] outline-none placeholder:text-muted"
              placeholder="Find local goods"
            />
          </div>
        </section>

        {/* CATEGORIES */}
        <section className="mt-6">
          <CategoryTiles />
        </section>

        {/* LISTINGS */}
        <section className="mt-8">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-xl font-extrabold text-green-d sm:text-2xl">
              Fresh listings near you
            </h2>
            <button className="flex items-center gap-1.5 rounded-full border border-line bg-paper px-3.5 py-2 text-sm font-semibold text-green-d">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M3 5h18M6 12h12M10 19h4" />
              </svg>
              Filter
            </button>
          </div>
          <Suspense fallback={<ListingsSkeleton />}>
            <FreshListings />
          </Suspense>
        </section>

        <footer className="mt-14 border-t border-line pt-6 text-center text-xs text-muted">
          The Homesteaders&rsquo; Bulletin · A free local food board · Buy &amp; sell directly, no fees.
        </footer>
      </main>

      <BottomNav />
    </>
  );
}
