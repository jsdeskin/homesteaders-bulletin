import Image from "next/image";
import { categories } from "@/lib/data";

export function CategoryCircles() {
  return (
    <div className="grid grid-cols-3 gap-x-3 gap-y-5 sm:grid-cols-5 md:grid-cols-9">
      {categories.map((c) => (
        <a key={c.key} href={`/c/${c.key}`} className="group text-center">
          <div className="relative mx-auto aspect-square overflow-hidden rounded-full border border-line shadow-card transition-transform group-hover:-translate-y-1">
            <Image
              src={c.img}
              alt={c.label}
              fill
              sizes="(max-width: 640px) 30vw, (max-width: 768px) 18vw, 90px"
              className="object-cover object-center"
            />
          </div>
          <div className="mt-2 text-xs font-semibold leading-tight">{c.label}</div>
        </a>
      ))}
    </div>
  );
}
