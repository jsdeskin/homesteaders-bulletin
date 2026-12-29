import Image from "next/image";
import { categories } from "@/lib/data";

export function CategoryTiles() {
  return (
    <div className="flex gap-3 overflow-x-auto pb-1 no-scrollbar lg:grid lg:grid-cols-9 lg:overflow-visible">
      {categories.map((c) => (
        <a
          key={c.key}
          href={`/c/${c.key}`}
          className="group w-28 shrink-0 overflow-hidden rounded-2xl border border-line bg-paper transition-shadow hover:shadow-card lg:w-auto"
        >
          <div className="relative aspect-[4/3]">
            <Image
              src={c.img}
              alt={c.label}
              fill
              sizes="(max-width: 1024px) 112px, 120px"
              className="object-cover object-center transition-transform group-hover:scale-105"
            />
          </div>
          <div className="px-1 py-2 text-center text-[13px] font-bold leading-tight">
            {c.label}
          </div>
        </a>
      ))}
    </div>
  );
}
