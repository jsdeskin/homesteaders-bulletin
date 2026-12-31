// Optional, seller-stated discovery details. Never infer a certification or eligibility.
export const eggKinds = {chicken_eggs:"Chicken eggs",duck_eggs:"Duck eggs",quail_eggs:"Quail eggs",goose_eggs:"Goose eggs",turkey_eggs:"Turkey eggs",mixed_eggs:"Mixed flock",other_eggs:"Other farm eggs"} as const;
export const bakedKinds = {bread:"Bread & sourdough",rolls:"Rolls & buns",cookies:"Cookies & bars",cakes:"Cakes & cupcakes",pies:"Pies & tarts",pastries:"Pastries & muffins",other_baked:"Other baked goods"} as const;
export const foodKindLabels={...eggKinds,...bakedKinds};
export function foodKindsFor(category:string):Record<string,string>{return category==="eggs"?eggKinds:category==="baked"?bakedKinds:{};}
export const foodKindLabel=(kind:string|null|undefined)=>kind&&Object.hasOwn(foodKindLabels,kind)?foodKindLabels[kind as keyof typeof foodKindLabels]:"";
export const isFoodKind=(v:string)=>Object.hasOwn(foodKindLabels,v);
