import Link from "next/link";
import {categoryLabel,type Listing} from "@/lib/data";
import {foodKindLabel} from "@/lib/priority-categories";
import {livestockSexLabels,livestockPurposeLabels} from "@/lib/listing-draft";
import {distanceLabel} from "@/lib/browse-filters";
export function ListingCard({item,list}:{item:Listing;list:boolean}){
  return <Link href={"/listing/"+item.id} className={"overflow-hidden rounded-xl border border-line bg-paper hover:shadow-card "+(list?"flex":"block")}>
    <div className={list?"w-[116px] sm:w-[155px] shrink-0":"w-full"}>
    {/* Seller-uploaded photo, not a category image. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    {item.photo_url?<img src={item.photo_url} alt={item.title} loading="lazy" className="aspect-[4/3] h-full w-full object-cover"/>:<div className="aspect-[4/3] h-full grid place-items-center bg-panel text-green-d font-bold text-center text-xs p-1">Wanted / ISO</div>}</div>
    <div className="p-3 min-w-0"><p className="text-xs text-muted">{categoryLabel[item.category]}</p><h3 className="font-bold leading-snug break-words">{item.title}</h3><p className="font-extrabold text-green-d mt-2">{item.price}</p>{item.category==="meat"&&item.kind==="sale"&&<p className="text-xs text-muted">Butcher fees excluded</p>}<p className="text-xs text-muted mt-1">{item.grower} · {item.city}</p>{item.kind==="sale"&&<p className="text-xs text-muted mt-1 break-words"><span className="font-semibold text-green-d">Payment:</span> {item.payment_methods.length?item.payment_methods.slice(0,2).join(", ")+(item.payment_methods.length>2?" +"+(item.payment_methods.length-2):""):"Ask seller"}</p>}{distanceLabel(item.distance_miles)&&<p className="text-xs font-bold text-green-d mt-1">{distanceLabel(item.distance_miles)}</p>}<p className="text-xs text-muted">{item.qty}</p>{item.category==="livestock"&&(item.livestock_breed||item.livestock_age||item.livestock_sex||item.livestock_purpose)&&<p className="text-xs text-muted mt-1 break-words">{[item.livestock_breed,item.livestock_age,item.livestock_sex?livestockSexLabels[item.livestock_sex as keyof typeof livestockSexLabels]:null,item.livestock_purpose?livestockPurposeLabels[item.livestock_purpose as keyof typeof livestockPurposeLabels]:null].filter(Boolean).join(" · ")}</p>}{foodKindLabel(item.food_kind)&&<p className="text-xs text-muted mt-1">{foodKindLabel(item.food_kind)}</p>}{item.need_by&&<p className="text-xs font-bold mt-1">Need by {item.need_by}</p>}</div>
  </Link>;
}
