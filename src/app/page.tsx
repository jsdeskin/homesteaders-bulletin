import { Suspense } from "react";
import { connection } from "next/server";
import { Header } from "@/components/Header";
import { CategoryCircles } from "@/components/CategoryCircles";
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
  // Opt this subtree into dynamic (uncached) rendering so new listings show up.
  await connection();
  const listings = await getListings();
  return <ListingGrid items={listings} />;
}

function ListingsSkeleton() {
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
      {Array.from({ length: 10 }).map((_, i) => (
        <div key={i} className="overflow-hidden rounded-2xl border border-line bg-paper">
          <div className="aspect-square animate-pulse bg-line/60" />
          <div className="space-y-2 p-2.5">
            <div className="h-3 w-10 animate-pulse rounded bg-line/60" />
            <div className="h-3 w-20 animate-pulse rounded bg-line/60" />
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
      <main className="mx-auto max-w-6xl px-4 pb-20 sm:px-6">
        {/* HERO */}
        <section className="pt-10 text-center sm:pt-14">
          <h1 className="mx-auto max-w-3xl font-serif text-3xl leading-tight sm:text-5xl">
            Homegrown food, from <span className="text-green">backyards in town</span> to{" "}
            <span className="text-clay">farms in the country</span>.
          </h1>
          <p className="mx-auto mt-4 max-w-xl text-[15px] text-muted sm:text-base">
            Eggs, dairy, honey, meat shares, bread and more, from homesteaders all around
            your area — in the city, the suburbs, and the hills alike.
          </p>

          {/* region + search */}
          <div className="mx-auto mt-7 flex max-w-xl flex-col items-center gap-3">
            <div className="flex items-center gap-1.5 text-sm text-muted">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 21s-7-5.2-7-11a7 7 0 0 1 14 0c0 5.8-7 11-7 11z" />
                <circle cx="12" cy="10" r="2.5" />
              </svg>
              Near <b className="text-ink">&nbsp;Wenatchee, WA</b>&nbsp;·&nbsp;
              <span>40 mi</span>
            </div>
            <div className="flex w-full items-center gap-2 rounded-full border border-line bg-paper px-4 py-3 shadow-sm">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9c927f" strokeWidth="2">
                <circle cx="11" cy="11" r="7" />
                <path d="M21 21l-4-4" />
              </svg>
              <input
                className="w-full bg-transparent text-sm outline-none placeholder:text-muted"
                placeholder="Search eggs, goat milk, honey, a half hog…"
              />
            </div>
            <button className="flex items-center gap-1.5 text-xs font-medium text-green-d hover:underline">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
                <circle cx="12" cy="12" r="5" />
                <circle cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />
              </svg>
              Use my location for exact distances — no sign-in needed
            </button>
          </div>
        </section>

        {/* CATEGORIES */}
        <section className="mt-12 rounded-3xl border border-line bg-panel p-6 sm:p-8">
          <div className="mb-5">
            <h2 className="font-serif text-xl sm:text-2xl">What are you after?</h2>
            <p className="text-sm text-muted">Browse by category to see what&rsquo;s posted around you.</p>
          </div>
          <CategoryCircles />
        </section>

        {/* FRESHLY POSTED */}
        <section className="mt-12">
          <div className="mb-5 flex items-end justify-between">
            <div>
              <h2 className="font-serif text-xl sm:text-2xl">Freshly posted near you</h2>
              <p className="text-sm text-muted">The newest items from homesteaders around Wenatchee.</p>
            </div>
            <a href="/browse" className="hidden text-sm font-semibold text-green-d hover:underline sm:block">
              See all →
            </a>
          </div>
          <Suspense fallback={<ListingsSkeleton />}>
            <FreshListings />
          </Suspense>
        </section>

        {/* SELL BAND */}
        <section className="mt-14 rounded-3xl bg-green-d px-6 py-10 text-center text-white sm:px-10">
          <h2 className="font-serif text-2xl sm:text-3xl">Have something to share?</h2>
          <p className="mx-auto mt-3 max-w-xl text-sm text-white/85 sm:text-base">
            Everyone here can buy <i>and</i> sell. Snap a photo of your surplus eggs, a meat
            share, baby chicks or a bale of hay — set how many you have, and let folks nearby find it.
          </p>
          <a
            href="/post"
            className="mt-6 inline-block rounded-full bg-clay px-6 py-3 text-sm font-bold text-white hover:bg-clay-d"
          >
            + Post an item
          </a>
          <p className="mt-3 text-xs text-white/60">Free to post. Sign in once to keep your listings yours.</p>
        </section>
      </main>

      <footer className="border-t border-line">
        <div className="mx-auto max-w-6xl px-4 py-8 text-center text-xs text-muted sm:px-6">
          The Homesteaders&rsquo; Bulletin · A free local food board · Buy &amp; sell directly, no fees.
        </div>
      </footer>
    </>
  );
}
