"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useBulletinAccount} from "@/lib/use-bulletin-account";
import {initialDraft,type Draft} from "@/lib/listing-draft";
import {PostListingForm,type EditListing} from "./PostListingForm";

export function EditListingPanel({id}:{id:string}){
  const {client,user,loading,verified}=useBulletinAccount();
  const [result,setResult]=useState<{key:string;edit:EditListing|null;error:string;now:string}|null>(null);
  const key=user?.id+":"+id;
  useEffect(()=>{
    if(!client||!user?.id||!verified)return;
    let active=true;
    const now=new Date().toISOString();
    async function load(){
      const {data,error}=await client!.from("bulletin_listings").select("id,content_revision,title,description,city,state,time_zone,postal_code,quantity,price_usd,price_unit,species,share_size,processing_date,butcher_rate,butcher_flat_fee,butcher_fee_scope,need_by,photo_path,status,expires_at,kind,category,livestock_breed,livestock_age,livestock_sex,livestock_purpose,production_traits,food_kind,food_notes").eq("id",id).eq("seller_id",user!.id).maybeSingle();
      if(!active)return;
      if(error||!data){setResult({key,edit:null,error:"Listing not found or no longer available for editing.",now});return;}
      if(data.category==="dairy"){setResult({key,edit:null,error:"Dairy listings are paused for now.",now});return;}
      if(!["active","pending","rejected"].includes(data.status)||new Date(data.expires_at)<=new Date()||data.quantity<=0){
        setResult({key,edit:null,error:"This listing is closed or expired. Renew an eligible listing before editing.",now});return;
      }
      const draft:Draft={...initialDraft,kind:data.kind,category:data.category,title:data.title,description:data.description,city:data.city,state:data.state,time_zone:data.time_zone,postal_code:data.postal_code,quantity:String(data.quantity),price_usd:String(data.price_usd??""),price_unit:data.price_unit??initialDraft.price_unit,species:data.species??initialDraft.species,share_size:data.share_size??initialDraft.share_size,processing_date:data.processing_date??"",butcher_rate:String(data.butcher_rate??""),butcher_flat_fee:String(data.butcher_flat_fee??""),butcher_fee_scope:data.butcher_fee_scope??"share",need_by:data.need_by??"",livestock_breed:data.livestock_breed??"",livestock_age:data.livestock_age??"",livestock_sex:data.livestock_sex??"",livestock_purpose:data.livestock_purpose??"",production_traits:data.production_traits??[],food_kind:data.food_kind??"",food_notes:data.food_notes??""};
      setResult({key,edit:{id:data.id,revision:data.content_revision,photo:data.photo_path,draft},error:"",now});
    }
    void load();return()=>{active=false;};
  },[client,user?.id,verified,id,key,user]);
  if(loading)return <p role="status">Checking your account…</p>;
  if(!client||!user||!verified)return <div className="empty-board"><p>Verify your email and phone before editing your listings.</p><Link href="/account" className="primary-btn">Your account</Link></div>;
  if(result?.key!==key)return <p role="status">Opening listing editor…</p>;
  if(!result.edit)return <div className="empty-board"><p role="alert">{result.error}</p><Link href="/my-listings" className="primary-btn">My listings</Link></div>;
  return <PostListingForm key={result.edit.id+":"+result.edit.revision} editing={result.edit} now={result.now}/>;
}
