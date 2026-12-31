// Optional seller-stated practices. They are not certifications or listing eligibility requirements.
export const traitLabels={
  pasture_raised:"Pasture-raised",
  non_gmo_feed:"Non-GMO feed",
  soy_free_feed:"Soy-free feed",
  grass_fed:"Grass-fed",
  grass_finished:"Grass-finished",
} as const;
export type Trait=keyof typeof traitLabels;
export const allTraits=Object.keys(traitLabels) as Trait[];
export const isTrait=(value:string):value is Trait=>Object.hasOwn(traitLabels,value);
export function allowedTraits(category:string,species?:string|null):Trait[]{
  if(!["eggs","dairy","meat","livestock"].includes(category))return [];
  const base:Trait[]=["pasture_raised","non_gmo_feed","soy_free_feed"];
  if((category==="meat"||category==="livestock")&&(!species||["cattle","sheep","goat"].includes(species)))return [...base,"grass_fed","grass_finished"];
  if(category==="dairy")return [...base,"grass_fed"]; // seller-stated milk source, not a regulatory claim
  return base;
}
