// Public read is separately gated, uses only approved seller-created items,
// and never falls back to the prototype table or its pictures.
import {createClient} from "@supabase/supabase-js";
import {isTrait} from "@/lib/listing-traits";
import {categoryLabel,type Listing} from "@/lib/data";
import {unitLabels,paymentMethods} from "@/lib/listing-draft";
import {defaultFilters,pageSize,validSearchZip,type BrowseFilters} from "@/lib/browse-filters";

export type PublicFeed={items:Listing[];state:"ready"|"setup"|"unavailable"|"invalid_location";hasMore?:boolean;origin?:{latitude:number;longitude:number}|null};
type FeedRow={
  id:string;seller_id:string;title:string;description:string;kind:Listing["kind"];category:string;city:string;state:string;quantity:number;
  price_usd:number|null;price_unit:keyof typeof unitLabels|null;species:string|null;share_size:string|null;processing_date:string|null;livestock_breed?:string|null;livestock_age?:string|null;livestock_sex?:string|null;livestock_purpose?:string|null;
  production_traits?:string[];food_kind?:string|null;food_notes?:string|null;butcher_rate:number|null;butcher_flat_fee:number|null;butcher_fee_scope:string|null;need_by:string|null;photo_path:string|null;
  created_at:string;expires_at:string;grower:string;postal_code:string;approximate_lat?:number|null;approximate_lng?:number|null;distance_miles?:number|null;payment_methods:(keyof typeof paymentMethods)[];
};
function readClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(process.env.BULLETIN_PUBLIC_FEED_ENABLED!=="true"||!url||!key)return null;
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
const usd=(value:number)=>value.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2,minimumFractionDigits:2});
export async function getPublicFeed(id?:string,filters:BrowseFilters=defaultFilters,category?:string,sellerId?:string):Promise<PublicFeed>{
  if(!validSearchZip(filters.zip))return {items:[],state:"invalid_location"};
  const client=readClient();if(!client)return {items:[],state:"setup"};
  try{
    const {data,error}=id?await client.from("bulletin_public_feed").select("*").eq("id",id).limit(1):sellerId?await client.from("bulletin_public_feed").select("*").eq("seller_id",sellerId).order("created_at",{ascending:false}).order("id",{ascending:true}).range((filters.page-1)*pageSize,filters.page*pageSize):await client.rpc("bulletin_search_feed_v4",{
      p_zip:filters.zip||null,p_radius:filters.radius,p_category:category||null,p_kind:filters.kind||null,
      p_query:filters.query||null,p_city:filters.city||null,p_species:filters.species||null,
      p_traits:filters.traits.length?filters.traits:null,p_share_size:filters.share||null,p_purpose:filters.purpose||null,p_food_kind:filters.food||null,
      p_sort:filters.sort,p_state:filters.state||null,p_offset:(filters.page-1)*pageSize
    });
    if(error||!data)return {items:[],state:"unavailable"};
    const hasMore=!id&&data.length>pageSize;
    const rows=(data as FeedRow[]).slice(0,id?1:pageSize).filter(r=>Object.hasOwn(categoryLabel,r.category)&&r.id&&r.title&&(r.photo_path||r.kind==="wanted"));
    const paths=rows.flatMap(r=>r.photo_path?[r.photo_path]:[]);
    const photos=new Map<string,string>();
    if(paths.length){
      const {data:signed,error:storageError}=await client.storage.from("bulletin-photos").createSignedUrls(paths,600);
      if(storageError||!signed)return {items:[],state:"unavailable"};
      for(const result of signed)if(result.path&&result.signedUrl&&!result.error)photos.set(result.path,result.signedUrl);
    }
    const items:Listing[]=rows.filter(r=>r.kind==="wanted"||r.photo_path&&photos.has(r.photo_path)).map(r=>({
      id:r.id,seller_id:r.seller_id,title:r.title,description:r.description,kind:r.kind,category:r.category,city:r.city+", "+r.state,
      grower:r.grower,postal_code:r.postal_code,approximate_lat:r.approximate_lat??null,approximate_lng:r.approximate_lng??null,distance_miles:r.distance_miles??null,rate:r.price_usd,price_unit:r.price_unit,price:r.kind==="sale"&&r.price_usd&&r.price_unit?usd(r.price_usd)+" / "+unitLabels[r.price_unit]:r.kind==="wanted"?"Wanted":r.kind==="free"?"Free":"Trade",
      qty:r.quantity+(r.kind==="wanted"?" needed":r.category==="meat"?" share(s) available":r.category==="livestock"?" animal(s) available":r.kind==="sale"&&r.price_unit&&["dozen","half_dozen","loaf","pack"].includes(r.price_unit)?" "+({dozen:"dozen",half_dozen:"half-dozen pack(s)",loaf:r.quantity===1?"loaf":"loaves",pack:r.quantity===1?"pack":"packs"} as Record<string,string>)[r.price_unit]+" available":" available"),photo_url:r.photo_path?photos.get(r.photo_path)??null:null,
      share_size:r.share_size,species:r.species,processing_date:r.processing_date,livestock_breed:r.livestock_breed??null,livestock_age:r.livestock_age??null,livestock_sex:r.livestock_sex??null,livestock_purpose:r.livestock_purpose??null,butcher_rate:r.butcher_rate,butcher_fee_scope:r.butcher_fee_scope,butcher_flat_fee:r.butcher_flat_fee,
      food_kind:r.food_kind??null,food_notes:r.food_notes??null,production_traits:(r.production_traits??[]).filter(isTrait),need_by:r.need_by,expires_at:r.expires_at,payment_methods:r.payment_methods.map(m=>paymentMethods[m]).filter(Boolean)
    }));
    const origin=filters.zip?await client.from("bulletin_zip_centroids").select("latitude,longitude").eq("postal_code",filters.zip).maybeSingle():null;
    return {items,state:"ready",hasMore,origin:origin?.data??null};
  }catch{return {items:[],state:"unavailable"};}
}
export async function getPublicProfile(id:string){
  const client=readClient();if(!client)return null;
  const {data,error}=await client.from("bulletin_profiles").select("id,display_name,city,state,payment_methods").eq("id",id).eq("is_public",true).maybeSingle();
  if(error||!data)return null;
  return {id:data.id,display_name:data.display_name,city:data.city+", "+data.state,payment_methods:(data.payment_methods as (keyof typeof paymentMethods)[]).map(m=>paymentMethods[m]).filter(Boolean)};
}
