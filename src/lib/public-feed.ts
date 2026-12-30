// The legacy listings table contains prototype rows. Never use it as a public
// fallback. A separately reviewed, seller-owned public view will be enabled
// after the production schema, photo storage and row policies are verified.
import { supabase } from "@/lib/supabase";
import { categoryLabel, type Listing } from "@/lib/data";

export type PublicFeed = { items: Listing[]; state: "ready" | "setup" | "unavailable" };

export async function getPublicFeed(): Promise<PublicFeed> {
  if (process.env.BULLETIN_PUBLIC_FEED_ENABLED !== "true") return { items: [], state: "setup" };
  const { data, error } = await supabase.from("bulletin_public_feed")
    .select("id,title,price,qty,grower,city,category,photo_url")
    .limit(100);
  if (error || !data) return { items: [], state: "unavailable" };
  const items = (data as Listing[]).filter(item => {
    if (!Object.hasOwn(categoryLabel, item.category) || !item.photo_url || !item.id || !item.title) return false;
    try {
      const photo = new URL(item.photo_url);
      return photo.protocol === "https:" && photo.hostname.endsWith(".supabase.co") && photo.pathname.includes("/storage/v1/object/public/");
    } catch { return false; }
  });
  return { items, state: "ready" };
}
