export type Category = {
  key: string;
  label: string;
  img: string;
};

export const categories: Category[] = [
  { key: "produce", label: "Produce", img: "/categories/produce.webp" },
  { key: "eggs", label: "Eggs", img: "/categories/eggs.webp" },
  { key: "dairy", label: "Dairy", img: "/categories/dairy.webp" },
  { key: "meat", label: "Meat Shares", img: "/categories/livestock.webp" },
  { key: "honey", label: "Honey", img: "/categories/honey.webp" },
  { key: "baked", label: "Baked Goods", img: "/categories/baked.webp" },
  { key: "soap", label: "Soap & Body", img: "/categories/soap.webp" },
  { key: "livestock", label: "Livestock", img: "/categories/livestock.webp" },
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
  qty: string;
  grower: string;
  city: string;
  category: string;
  photo_url: string;
};
