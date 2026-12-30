"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useBulletinAccount,type Profile} from "@/lib/use-bulletin-account";
import {paymentMethods} from "@/lib/listing-draft";
export function AccountPanel(){
  const {client,user,profile,setProfile,loading,verified}=useBulletinAccount();
  const [email,setEmail]=useState(""),[phone,setPhone]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState(false);
  const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false);
  const [moderatorId,setModeratorId]=useState<string|null>(null);
  const userId=user?.id;
  useEffect(()=>{
    if(!client||!userId||!verified)return;
    let active=true;
    client.rpc("bulletin_is_moderator").then(({data})=>{if(active)setModeratorId(data===true?userId:null);});
    return ()=>{active=false;};
  },[client,userId,verified]);
  async function run(operation:()=>Promise<void>){setBusy(true);setNotice("");try{await operation();}catch(e){setNotice(e instanceof Error?e.message:"Please try again.");}finally{setBusy(false);}}
  if(!client)return <div className="calculator-panel"><h2 className="text-xl font-bold text-green-d">Account setup</h2><p className="mt-2 text-muted">This development preview is not connected to an account database. Explore the posting form while secure verification is being configured.</p><Link href="/post" className="primary-btn mt-5">Explore posting</Link></div>;
  if(loading)return <p role="status">Checking your account…</p>;
  if(!user)return <form className="calculator-panel space-y-4" onSubmit={e=>{e.preventDefault();void run(async()=>{const {error}=await client.auth.signInWithOtp({email,options:{emailRedirectTo:window.location.origin+"/account"}});if(error)throw error;setNotice("Check your email for the secure sign-in link.");});}}>
    <h2 className="text-xl font-bold text-green-d">Sign in or create an account</h2><p className="text-muted">Browse without an account. Verify your email and phone before posting.</p><label className="field">Email address<input type="email" autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><button className="primary-btn w-full" disabled={busy}>Send sign-in link</button><p role="status">{notice}</p>
  </form>;
  return <div className="space-y-4">
    <section className="calculator-panel"><h2 className="text-xl font-bold text-green-d">Account verification</h2><p className="mt-3 text-sm">Email: {user.email_confirmed_at?"Verified":"Not verified"}</p><p className="text-sm">Phone: {user.phone_confirmed_at?"Verified":"Not verified"}</p>
    {!user.phone_confirmed_at&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{const normalized=phone.replace(/[\s()-]/g,"");if(!/^\+1\d{10}$/.test(normalized))throw new Error("Enter a US number starting with +1.");const {error}=await client.auth.updateUser({phone:normalized});if(error)throw error;setPhone(normalized);setSent(true);setNotice("Check your phone for a verification code.");});}}><label className="field">Mobile number<input type="tel" autoComplete="tel" placeholder="+15095550123" value={phone} onChange={e=>{setPhone(e.target.value);setSent(false);}} required/></label><button className="outline-btn" disabled={busy}>Send code</button></form>}
    {!user.phone_confirmed_at&&sent&&<form className="mt-3 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{const {error}=await client.auth.verifyOtp({phone,token:code,type:"phone_change"});if(error)throw error;setNotice("Phone verification complete.");});}}><label className="field">Verification code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required/></label><button className="primary-btn" disabled={busy}>Verify phone</button></form>}
    <p className="fine-print mt-3">Contact details remain private. Account verification is not a food-safety certification.</p><p className="mt-2 text-sm" role="status">{notice}</p></section>
    <ProfileEditor key={user.id+":"+(profile?.display_name??"new")} profile={profile} userId={user.id} verified={verified} onSave={async p=>{const {id,...fields}=p;const {error}=profile?await client.from("bulletin_profiles").update(fields).eq("id",id):await client.from("bulletin_profiles").insert(p);if(error)throw error;setProfile(p);}}/>
    <div className="flex flex-wrap gap-2"><Link href="/my-listings" className="outline-btn">My listings</Link>{verified&&moderatorId===user.id&&<Link href="/moderation" className="outline-btn">Moderation</Link>}<button className="outline-btn" disabled={busy} onClick={()=>void run(async()=>{const {error}=await client.auth.signOut();if(error)throw error;})}>Sign out</button></div>
  </div>;
}
function ProfileEditor({profile,userId,verified,onSave}:{profile:Profile|null;userId:string;verified:boolean;onSave:(p:Profile)=>Promise<void>}){
  const [name,setName]=useState(profile?.display_name??""),[city,setCity]=useState(profile?.city??""),[methods,setMethods]=useState<string[]>(profile?.payment_methods??[]),[isPublic,setPublic]=useState(profile?.is_public??false),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  return <form className="calculator-panel space-y-4" onSubmit={async e=>{e.preventDefault();setBusy(true);setStatus("");try{await onSave({id:userId,display_name:name.trim(),city:city.trim(),payment_methods:methods,is_public:isPublic});setStatus("Profile saved.");}catch{setStatus("Could not save your profile. Try again.");}finally{setBusy(false);}}}>
    <h2 className="text-xl font-bold text-green-d">Seller profile</h2><div className="form-grid"><label className="field">Display name<input value={name} minLength={2} maxLength={60} onChange={e=>setName(e.target.value)} required/></label><label className="field">Washington city<input value={city} minLength={2} maxLength={60} onChange={e=>setCity(e.target.value)} required/></label></div>
    <fieldset><legend className="font-bold text-green-d mb-2">Preferred payment methods</legend><div className="flex flex-wrap gap-2">{Object.entries(paymentMethods).map(([key,label])=><label key={key} className="check-pill"><input type="checkbox" checked={methods.includes(key)} onChange={e=>setMethods(old=>e.target.checked?[...old,key]:old.filter(v=>v!==key))}/>{label}</label>)}</div><p className="fine-print mt-2">Informational only. Buyers and sellers arrange payments privately. Never share account handles or financial details here.</p></fieldset>
    <label className="check-row"><input type="checkbox" checked={isPublic} onChange={e=>setPublic(e.target.checked)}/>Publish my seller profile (display name, city and payment preferences).</label>
    <button className="primary-btn" disabled={busy}>Save profile</button><p role="status" className="text-sm">{status}</p>{verified&&isPublic&&profile?.is_public&&<Link href="/post" className="back-link">Create a listing →</Link>}
  </form>;
}
