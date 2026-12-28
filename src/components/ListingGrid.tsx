"use client";

import { useState } from "react";
import Image from "next/image";
import { categoryImg, categoryLabel, type Listing } from "@/lib/data";

function ListingCard({ item }: { item: Listing }) {
  return (
    <a
      href={`/listing/${item.id}`}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper transition-shadow hover:shadow-card"
    >
      <div className="relative aspect-square">
        <Image
          src={categoryImg[item.category]}
          alt={item.title}
          fill
          sizes="(max-width: 560px) 50vw, (max-width: 900px) 33vw, 20vw"
          className="object-cover object-center"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-[10px] font-semibold text-green-d">
          {categoryLabel[item.category]}
        </span>
        {item.fresh && (
          <span className="absolute right-2 top-2 rounded-full bg-clay px-2 py-0.5 text-[9px] font-extrabold tracking-wide text-white">
            NEW
          </span>
        )}
      </div>
      <div className="flex flex-col gap-0.5 p-2.5">
        <div className="text-[15px] font-extrabold leading-tight">{item.price}</div>
        <div className="text-[13px] font-semibold leading-tight">{item.title}</div>
        <span className="mt-1 self-start rounded-full bg-[#eef3e8] px-2 py-0.5 text-[10px] font-bold text-green-d">
          {item.qty}
        </span>
        <div className="mt-1 text-[11px] text-muted">
          {item.grower} · {item.distance}
        </div>
      </div>
    </a>
  );
}

export function ListingGrid({ items }: { items: Listing[] }) {
  const [open, setOpen] = useState(false);
  const initial = 10;
  const shown = open ? items : items.slice(0, initial);
  const remaining = items.length - initial;

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {shown.map((item) => (
          <ListingCard key={item.id} item={item} />
        ))}
      </div>
      {remaining > 0 && (
        <div className="mt-6 flex justify-center gap-3">
          {!open ? (
            <button
              onClick={() => setOpen(true)}
              className="rounded-full border border-line bg-paper px-5 py-2.5 text-sm font-semibold text-green-d hover:border-muted"
            >
              Show {remaining} more
            </button>
          ) : (
            <a
              href="/browse"
              className="rounded-full border border-line bg-paper px-5 py-2.5 text-sm font-semibold text-green-d hover:border-muted"
            >
              See all listings →
            </a>
          )}
        </div>
      )}
    </div>
  );
}
