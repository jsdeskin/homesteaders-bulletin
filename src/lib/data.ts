export type Category = {
  key: string;
  label: string;
  img: string;
};

export const categories: Category[] = [
  { key: "produce", label: "Produce", img: "/categories/produce.webp" },
  { key: "eggs", label: "Eggs", img: "/categories/eggs.webp" },
  { key: "dairy", label: "Dairy", img: "/categories/dairy.webp" },
  { key: "meat", label: "Meat Shares", img: "/categories/meat-shares.webp" },
  { key: "honey", label: "Honey", img: "/categories/honey.webp" },
  { key: "baked", label: "Baked Goods", img: "/categories/baked.webp" },
  { key: "soap", label: "Soap & Body", img: "/categories/soap.webp" },
  { key: "livestock", label: "Livestock", img: "/categories/livestock-new.webp" },
  { key: "feed", label: "Feed & Supply", img: "/categories/feed.webp" },
];

export const categoryLabel: Record<string, string> = Object.fromEntries(
  categories.map((c) => [c.key, c.label]),
);
export const categoryImg: Record<string, string> = Object.fromEntries(
  categories.map((c) => [c.key, c.img]),
);

export type Listing = {
  id: string;
  title: string;
  price: string;
  rate: number | null;
  price_unit: string | null;
  qty: string;
  grower: string;
  city: string;
  postal_code?: string;
  approximate_lat?: number|null;
  approximate_lng?: number|null;
  distance_miles?: number|null;
  category: string;
  photo_url: string | null;
  seller_id: string;
  description: string;
  kind: "sale" | "wanted" | "trade" | "free";
  share_size: string | null;
  species: string | null;
  processing_date: string | null;
  livestock_breed?: string|null; livestock_age?:string|null; livestock_sex?:string|null; livestock_purpose?:string|null;
  production_traits?:string[];
  butcher_rate: number | null;
  butcher_flat_fee: number | null;
  butcher_fee_scope: string | null;
  need_by: string | null;
  expires_at: string;
  payment_methods: string[];
};
