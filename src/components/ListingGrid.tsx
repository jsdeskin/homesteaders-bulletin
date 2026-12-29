"use client";

import { useState } from "react";
import Image from "next/image";
import { categoryImg, categoryLabel, type Listing } from "@/lib/data";

function Heart({ saved, onClick }: { saved: boolean; onClick: () => void }) {
  return (
    <button
      onClick={(e) => {
        e.preventDefault();
        onClick();
      }}
      aria-label={saved ? "Remove from saved" : "Save"}
      className="absolute right-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white/95 shadow-sm"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill={saved ? "var(--color-clay)" : "none"}
        stroke={saved ? "var(--color-clay)" : "var(--color-muted)"}
        strokeWidth="2"
      >
        <path d="M12 21C5 14 3 10 5 7a4 4 0 0 1 7 0 4 4 0 0 1 7 0c2 3 0 7-7 14z" />
      </svg>
    </button>
  );
}

function ListingCard({ item }: { item: Listing }) {
  const [saved, setSaved] = useState(false);
  return (
    <a
      href={`/listing/${item.id}`}
      className="flex flex-col overflow-hidden rounded-2xl border border-line bg-paper transition-shadow hover:shadow-card"
    >
      <div className="relative aspect-[4/3]">
        <Image
          src={categoryImg[item.category]}
          alt={item.title}
          fill
          sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, 25vw"
          className="object-cover object-center"
        />
        <span className="absolute left-2 top-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-semibold text-green-d">
          {categoryLabel[item.category]}
        </span>
        <Heart saved={saved} onClick={() => setSaved((s) => !s)} />
      </div>
      <div className="flex flex-1 flex-col p-3">
        <div className="text-[15px] font-bold leading-snug">{item.title}</div>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-[15px] font-extrabold text-green-d">{item.price}</span>
          <span className="flex items-center gap-0.5 text-xs text-muted">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2">
              <path d="M12 21s-7-5.2-7-11a7 7 0 0 1 14 0c0 5.8-7 11-7 11z" />
              <circle cx="12" cy="10" r="2.5" />
            </svg>
            {item.distance}
          </span>
        </div>
      </div>
    </a>
  );
}

export function ListingGrid({ items }: { items: Listing[] }) {
  const [open, setOpen] = useState(false);
  const initial = 8;
  const shown = open ? items : items.slice(0, initial);
  const remaining = items.length - initial;

  return (
    <div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {shown.map((item) => (
          <ListingCard key={item.id} item={item} />
        ))}
      </div>
      {remaining > 0 && (
        <div className="mt-6 flex justify-center">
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
