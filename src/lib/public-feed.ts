// Public read is separately gated, uses only approved seller-created items,
// and never falls back to the prototype table or its pictures.
import {createClient} from "@supabase/supabase-js";
import {categoryLabel,type Listing} from "@/lib/data";
import {unitLabels,paymentMethods} from "@/lib/listing-draft";

export type PublicFeed={items:Listing[];state:"ready"|"setup"|"unavailable"};
type FeedRow={
  id:string;seller_id:string;title:string;description:string;kind:Listing["kind"];category:string;city:string;state:string;quantity:number;
  price_usd:number|null;price_unit:keyof typeof unitLabels|null;species:string|null;share_size:string|null;processing_date:string|null;
  butcher_rate:number|null;butcher_flat_fee:number|null;butcher_fee_scope:string|null;need_by:string|null;photo_path:string|null;
  created_at:string;expires_at:string;grower:string;payment_methods:(keyof typeof paymentMethods)[];
};
function readClient(){
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(process.env.BULLETIN_PUBLIC_FEED_ENABLED!=="true"||!url||!key)return null;
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
const usd=(value:number)=>value.toLocaleString("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2,minimumFractionDigits:2});
export async function getPublicFeed(id?:string):Promise<PublicFeed>{
  const client=readClient();if(!client)return {items:[],state:"setup"};
  try{
    let query=client.from("bulletin_public_feed").select("*").order("created_at",{ascending:false}).limit(100);
    if(id)query=query.eq("id",id);
    const {data,error}=await query;
    if(error||!data)return {items:[],state:"unavailable"};
    const rows=(data as FeedRow[]).filter(r=>Object.hasOwn(categoryLabel,r.category)&&r.id&&r.title&&(r.photo_path||r.kind==="wanted"));
    const paths=rows.flatMap(r=>r.photo_path?[r.photo_path]:[]);
    const photos=new Map<string,string>();
    if(paths.length){
      const {data:signed,error:storageError}=await client.storage.from("bulletin-photos").createSignedUrls(paths,600);
      if(storageError||!signed)return {items:[],state:"unavailable"};
      for(const result of signed)if(result.path&&result.signedUrl&&!result.error)photos.set(result.path,result.signedUrl);
    }
    const items:Listing[]=rows.filter(r=>r.kind==="wanted"||r.photo_path&&photos.has(r.photo_path)).map(r=>({
      id:r.id,seller_id:r.seller_id,title:r.title,description:r.description,kind:r.kind,category:r.category,city:r.city+", "+r.state,
      grower:r.grower,rate:r.price_usd,price_unit:r.price_unit,price:r.kind==="sale"&&r.price_usd&&r.price_unit?usd(r.price_usd)+" / "+unitLabels[r.price_unit]:r.kind==="wanted"?"Wanted":r.kind==="free"?"Free":"Trade",
      qty:r.quantity+(r.kind==="wanted"?" needed":r.category==="meat"?" share(s) available":" available"),photo_url:r.photo_path?photos.get(r.photo_path)??null:null,
      share_size:r.share_size,species:r.species,processing_date:r.processing_date,butcher_rate:r.butcher_rate,butcher_fee_scope:r.butcher_fee_scope,butcher_flat_fee:r.butcher_flat_fee,
      need_by:r.need_by,expires_at:r.expires_at,payment_methods:r.payment_methods.map(m=>paymentMethods[m]).filter(Boolean)
    }));
    return {items,state:"ready"};
  }catch{return {items:[],state:"unavailable"};}
}
export async function getPublicProfile(id:string){
  const client=readClient();if(!client)return null;
  const {data,error}=await client.from("bulletin_profiles").select("id,display_name,city,state,payment_methods").eq("id",id).eq("is_public",true).maybeSingle();
  if(error||!data)return null;
  return {id:data.id,display_name:data.display_name,city:data.city+", "+data.state,payment_methods:(data.payment_methods as (keyof typeof paymentMethods)[]).map(m=>paymentMethods[m]).filter(Boolean)};
}
