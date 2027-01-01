import Link from "next/link";

export function PaymentPreferences({methods,editing=false}:{methods:string[];editing?:boolean}){
  return <section aria-label="Preferred payment methods" className="rounded-xl border border-line bg-[#f3f6ef] p-3 space-y-2">
    <h2 className="font-extrabold text-green-d text-sm">Preferred payment methods</h2>
    {methods.length?<ul aria-label="Payment methods" className="flex flex-wrap gap-1.5">{methods.map(method=><li key={method} className="rounded-full border border-line bg-paper px-3 py-1 text-sm font-semibold text-green-d">{method}</li>)}</ul>:<p className="text-sm font-semibold text-green-d">Ask the seller</p>}
    <p className="fine-print">{editing?"From your seller profile. Buyers see your latest saved preferences on every for-sale listing.":"Arrange payment directly with the seller; the Bulletin does not process payments."}</p>
    {editing&&<Link href="/account#payment-methods" target="_blank" rel="noopener noreferrer" className="back-link inline-block text-sm">Edit payment preferences (opens new tab) ↗</Link>}
  </section>;
}
