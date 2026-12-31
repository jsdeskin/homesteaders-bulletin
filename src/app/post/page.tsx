import {Suspense} from "react";
import {connection} from "next/server";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {categoryLabel} from "@/lib/data";
import {isRegion,validPostalCode} from "@/lib/regions";
import {foodKindsFor} from "@/lib/priority-categories";
import {defaultUnit,speciesLabels,livestockPurposeLabels,type Draft,type Species} from "@/lib/listing-draft";
import type {SearchParams} from "@/lib/browse-filters";
import {PostListingForm} from "@/components/PostListingForm";
async function PostForm({searchParams}:{searchParams:Promise<SearchParams>}){
  await connection();const params=await searchParams,one=(v:unknown)=>typeof v==="string"?v:"";
  const category=one(params.category),state=one(params.state),zip=one(params.zip),species=one(params.species);
  const initial:Partial<Draft>={kind:params.kind==="wanted"?"wanted":"sale"};
  if(Object.hasOwn(categoryLabel,category)){initial.category=category;initial.price_unit=defaultUnit(category);}
  if(isRegion(state))initial.state=state;
  if(validPostalCode(zip))initial.postal_code=zip;
  if(Object.hasOwn(speciesLabels,species)&&(category==="livestock"||category==="meat"&&["cattle","pig","sheep","goat"].includes(species)))initial.species=species as Species;
  if(category==="livestock"&&Object.hasOwn(livestockPurposeLabels,one(params.purpose)))initial.livestock_purpose=one(params.purpose) as Draft["livestock_purpose"];
  if(Object.hasOwn(foodKindsFor(category),one(params.food)))initial.food_kind=one(params.food);
  if(one(params.city).length<=60)initial.city=one(params.city);
  return <PostListingForm now={new Date().toISOString()} initial={initial}/>;
}
export default function PostPage({searchParams}:{searchParams:Promise<SearchParams>}){return <><Header/><main className="page-shell max-w-[900px]"><h1 className="page-title">Post a listing</h1><p className="page-description mb-6">Share what you have, or let neighbors know what you need.</p><Suspense fallback={<p>Opening listing form…</p>}><PostForm searchParams={searchParams}/></Suspense></main><BottomNav active="post"/></>;}
