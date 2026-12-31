import {Suspense} from "react";
import {connection} from "next/server";
import {notFound} from "next/navigation";
import Link from "next/link";
import {Header} from "@/components/Header";
import {BottomNav} from "@/components/BottomNav";
import {getPublicFeed} from "@/lib/public-feed";
import {MeatCalculator,WeightExplainer,type CalculatorPrefill} from "@/components/MeatCalculator";
import {ListingActions} from "@/components/ListingActions";
import {isTrait,traitLabels} from "@/lib/listing-traits";
import {foodKindLabel} from "@/lib/priority-categories";
import {categoryLabel} from "@/lib/data";
import {livestockSexLabels,livestockPurposeLabels,speciesLabels} from "@/lib/listing-draft";
const amount=(value:number)=>value.toLocaleString("en-US",{style:"currency",currency:"USD"});
async function ListingDetail({params}:{params:Promise<{id:string}>}){
  const {id}=await params;if(!/^[0-9a-f-]{36}$/i.test(id))notFound();await connection();
  const feed=await getPublicFeed(id),item=feed.items[0];
  if(!item)return <div className="empty-board"><h1 className="page-title">Listing unavailable</h1><p>{feed.state==="ready"?"This listing may have expired or been removed.":"The public feed is not connected or is temporarily unavailable."}</p><Link href="/" className="primary-btn">Explore the bulletin</Link></div>;
  const groups={cattle:"beef",pig:"pork",sheep:"lamb",goat:"goat"} as const;
  const calculator:CalculatorPrefill|undefined=item.kind==="sale"&&item.category==="meat"&&item.species&&Object.hasOwn(groups,item.species)&&["whole","half","quarter"].includes(item.share_size??"")?{species:groups[item.species as keyof typeof groups],share:item.share_size as CalculatorPrefill["share"],priceBasis:item.price_unit==="lb_live"?"live":"hanging",rate:item.rate,processingRate:item.butcher_rate,flatFee:item.butcher_flat_fee,feeScope:item.butcher_fee_scope==="animal"?"animal":"share"}:undefined;
  return <><Link href={"/c/"+item.category} className="back-link">← {categoryLabel[item.category]}</Link><div className="grid md:grid-cols-2 gap-6 mt-4">
    {item.photo_url?<>
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img src={item.photo_url} alt={item.title} className="w-full max-h-[520px] object-contain rounded-2xl bg-paper"/></>:<div className="rounded-2xl bg-panel grid place-items-center min-h-48 font-bold text-green-d">Wanted / ISO</div>}
    <article className="calculator-panel"><p className="text-sm text-muted">{categoryLabel[item.category]} · {item.city}</p><h1 className="page-title mt-2">{item.title}</h1><p className="text-xl font-extrabold text-green-d mt-3">{item.price}</p><p className="text-sm text-muted">{item.qty}</p>{item.need_by&&<p className="mt-3 font-bold">Need by {item.need_by}</p>}<p className="mt-5 whitespace-pre-wrap break-words">{item.description}</p>
    {item.category==="livestock"&&<section className="mt-5 border-t border-line pt-4 space-y-2"><h2 className="font-extrabold text-green-d">Animal details</h2><dl className="grid grid-cols-2 gap-3 text-sm">{[["Animal",item.species?speciesLabels[item.species as keyof typeof speciesLabels]:null],["Breed",item.livestock_breed],["Age",item.livestock_age],["Sex",item.livestock_sex?livestockSexLabels[item.livestock_sex as keyof typeof livestockSexLabels]:null],["Purpose",item.livestock_purpose?livestockPurposeLabels[item.livestock_purpose as keyof typeof livestockPurposeLabels]:null]].filter(([,value])=>value).map(([label,value])=><div key={label}><dt className="text-muted">{label}</dt><dd className="font-bold break-words">{value}</dd></div>)}</dl><p className="fine-print">Seller-provided details. Event or fair eligibility is not verified.</p></section>}
    {(item.category==="eggs"||item.category==="baked")&&(foodKindLabel(item.food_kind)||item.food_notes)&&<section className="mt-5 border-t border-line pt-4 space-y-2"><h2 className="font-extrabold text-green-d">{item.category==="eggs"?"Egg details":"Baked goods details"}</h2>{foodKindLabel(item.food_kind)&&<p className="text-sm font-bold">{foodKindLabel(item.food_kind)}</p>}{item.food_notes&&<p className="text-sm whitespace-pre-wrap break-words">{item.food_notes}</p>}<p className="fine-print">Seller-provided information. Ask the seller directly about any specific requirements.</p></section>}
    {!!item.production_traits?.filter(isTrait).length&&<section className="mt-5 border-t border-line pt-4"><h2 className="font-bold text-green-d">{item.kind==="wanted"?"Production preferences":"Production details"}</h2><p className="mt-2 text-sm">{item.production_traits.filter(isTrait).map(t=>traitLabels[t]).join(" · ")}</p><p className="fine-print mt-2">{item.kind==="wanted"?"Requested preferences.":"Seller-stated practices, not independently verified."}</p></section>}
    {item.category==="meat"&&item.kind==="sale"&&<section className="mt-5 border-t border-line pt-4 space-y-2"><h2 className="font-extrabold text-green-d">Share details</h2><p className="capitalize">{item.share_size} {item.species} · Expected processing: {item.processing_date}</p><p>Butcher fees, separate from the share price:</p><p className="font-bold">{item.butcher_rate===null?"Per-pound fee not specified":amount(item.butcher_rate)+" / lb hanging"}</p><p className="font-bold">{item.butcher_flat_fee===null?"Flat fee not specified":amount(item.butcher_flat_fee)+" per "+item.butcher_fee_scope}</p><a href="#estimate" className="outline-btn">Estimate total share cost</a><p className="fine-print">Final weights, rates and fees are arranged off-platform.</p></section>}
    <section className="mt-5 border-t border-line pt-4"><h2 className="font-extrabold text-green-d"><Link href={"/seller/"+item.seller_id} className="underline underline-offset-2">{item.grower}</Link></h2><p className="text-sm text-muted">{item.city}</p><p className="mt-3 text-sm">Preferred payment methods: {item.payment_methods.length?item.payment_methods.join(", "):"Ask the seller"}</p><p className="fine-print mt-2">Payments are arranged directly, never through the Bulletin.</p><ListingActions id={item.id} sellerId={item.seller_id} wanted={item.kind==="wanted"}/></section>
    </article></div>{calculator&&<section id="estimate" className="mt-8 scroll-mt-24"><WeightExplainer/><MeatCalculator prefill={calculator}/></section>}</>;
}
export default function DetailPage({params}:{params:Promise<{id:string}>}){return <><Header/><main className="page-shell"><Suspense fallback={<p>Loading listing…</p>}><ListingDetail params={params}/></Suspense></main><BottomNav/></>;}
