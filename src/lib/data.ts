export type Category = {
  key: string;
  label: string;
  img: string;
};

export const categories: Category[] = [
  { key: "produce", label: "Produce", img: "/categories/produce.webp" },
  { key: "eggs", label: "Eggs", img: "/categories/eggs.webp" },
  { key: "dairy", label: "Dairy", img: "/categories/dairy.webp" },
  { key: "meat", label: "Meat Shares", img: "/categories/meat.webp" },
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
  distance: string;
  category: string; // category key
  fresh?: boolean;
};

// Sample seed data. In the real app these come from the database,
// and each listing shows the seller's own uploaded photo.
export const listings: Listing[] = [
  { id: "1", title: "Pasture Eggs (dozen)", price: "$7", qty: "4 dozen left", grower: "Maple St. Coop (in town)", distance: "3 mi", category: "eggs", fresh: true },
  { id: "2", title: "Fresh Goat Milk", price: "$9 / gal", qty: "2 gal/wk", grower: "Two Oaks Farm", distance: "12 mi", category: "dairy" },
  { id: "3", title: "Rendered Tallow (grass-fed)", price: "$9", qty: "6 jars", grower: "Red Barn Pastures", distance: "22 mi", category: "soap" },
  { id: "4", title: "Raw Wildflower Honey", price: "$12", qty: "9 jars", grower: "Blue Ridge Apiary", distance: "18 mi", category: "honey" },
  { id: "5", title: "Half Hog Share", price: "~$4.25/lb hanging", qty: "3 shares left", grower: "Red Barn Pastures", distance: "22 mi", category: "meat", fresh: true },
  { id: "6", title: "Heirloom Tomatoes", price: "$4", qty: "plenty", grower: "Backyard Garden", distance: "2 mi", category: "produce" },
  { id: "7", title: "Weekend Sourdough", price: "$8", qty: "8 of 12", grower: "Stormy Creek Farm Stand", distance: "in town", category: "baked" },
  { id: "8", title: "Goat-Milk Soap", price: "$6", qty: "plenty", grower: "Still Meadow", distance: "16 mi", category: "soap" },
  { id: "9", title: "Zucchini — big box", price: "$5", qty: "6 boxes", grower: "Hillside Garden", distance: "7 mi", category: "produce" },
  { id: "10", title: "Raw Goat Cheese", price: "$11", qty: "4 wheels", grower: "Two Oaks Farm", distance: "12 mi", category: "dairy" },
  { id: "11", title: "Started Pullets", price: "$8", qty: "12 available", grower: "Red Barn Pastures", distance: "22 mi", category: "livestock" },
  { id: "12", title: "Alfalfa Hay — bale", price: "$14", qty: "20 bales", grower: "Valley Feed", distance: "25 mi", category: "feed" },
];
