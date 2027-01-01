"use client";
import {useEffect,useState} from "react";
import type {SupabaseClient} from "@supabase/supabase-js";
import Link from "next/link";
import {useBulletinAccount,type Profile} from "@/lib/use-bulletin-account";
import {copiedEmailToken} from "@/lib/auth-callback";
import {AccountNotices} from "./AccountNotices";
import {regionOptions} from "@/lib/regions";
import {paymentMethods} from "@/lib/listing-draft";
export function AccountPanel(){
  const {client,user,profile,setProfile,loading,authIssue,verified}=useBulletinAccount();
  const [phone,setPhone]=useState(""),[code,setCode]=useState(""),[sent,setSent]=useState(false);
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
  if(!user)return <AccountSignIn client={client} authIssue={authIssue}/>;
  return <div className="space-y-4">
    <section className="calculator-panel"><h2 className="text-xl font-bold text-green-d">Account verification</h2><p className="mt-3 text-sm">Email: {user.email_confirmed_at?"Verified":"Not verified"}</p><p className="text-sm">Phone: {user.phone_confirmed_at?"Verified":"Not verified"}</p>
    {!user.phone_confirmed_at&&<form className="mt-4 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{const digits=phone.trim().replace(/[\s().-]/g,"");const normalized=/^\d{10}$/.test(digits)?"+1"+digits:/^1\d{10}$/.test(digits)?"+"+digits:digits;if(!/^\+1\d{10}$/.test(normalized))throw new Error("Enter a valid 10-digit US mobile number.");const {error}=await client.auth.updateUser({phone:normalized});if(error)throw error;setPhone(normalized);setSent(true);setNotice("Check your phone for a verification code. This is for account verification only.");});}}><label className="field">Mobile number<input type="tel" autoComplete="tel" placeholder="(509) 555-0123" maxLength={26} value={phone} onChange={e=>{setPhone(e.target.value);setSent(false);}} required/></label><button className="outline-btn" disabled={busy}>Send code</button></form>}
    {!user.phone_confirmed_at&&sent&&<form className="mt-3 space-y-3" onSubmit={e=>{e.preventDefault();void run(async()=>{const {error}=await client.auth.verifyOtp({phone,token:code,type:"phone_change"});if(error)throw error;setNotice("Phone verification complete.");});}}><label className="field">Verification code<input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required/></label><button className="primary-btn" disabled={busy}>Verify phone</button></form>}
    <p className="fine-print mt-3">Contact details remain private. Account verification is not a food-safety certification. <Link href="/guidelines" className="back-link">Listing guidelines</Link></p><p className="mt-2 text-sm" role="status">{notice}</p></section>
    <AccountNotices client={client} userId={user.id}/>
    <ProfileEditor key={user.id+":"+(profile?"saved":"new")} profile={profile} userId={user.id} verified={verified} onSave={async p=>{const {id,state,display_name,city,payment_methods,is_public}=p;const fields={display_name,city,state,payment_methods,is_public};const {error}=profile?await client.from("bulletin_profiles").update(fields).eq("id",id):await client.from("bulletin_profiles").insert({id,...fields});if(error)throw error;setProfile(p);}}/>
    <div className="flex flex-wrap gap-2"><Link href="/my-listings" className="outline-btn">My listings</Link>{verified&&moderatorId===user.id&&<Link href="/moderation" className="outline-btn">Moderation</Link>}<button className="outline-btn" disabled={busy} onClick={()=>void run(async()=>{const {error}=await client.auth.signOut();if(error)throw error;})}>Sign out</button></div>
  </div>;
}
/** Link mode is compatible with default SMTP; enable codes only with matching mail templates. */
const emailCodeEnabled=process.env.NEXT_PUBLIC_BULLETIN_EMAIL_CODE_ENABLED==="true";
function AccountSignIn({client,authIssue}:{client:SupabaseClient;authIssue:string}){
  const [mode,setMode]=useState<"email"|"phone">("email");
  return <div className="space-y-3">
    {authIssue&&<p role="alert" className="rounded-xl border border-gold bg-paper p-3 text-sm">{authIssue}</p>}
    <section className="calculator-panel space-y-3" aria-label="Sign-in method">
      <h2 className="text-sm font-extrabold text-green-d">Choose how to sign in</h2>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" aria-pressed={mode==="email"} className={mode==="email"?"primary-btn":"outline-btn"} onClick={()=>setMode("email")}>Email</button>
        <button type="button" aria-pressed={mode==="phone"} className={mode==="phone"?"primary-btn":"outline-btn"} onClick={()=>setMode("phone")}>Text me a code</button>
      </div>
      <p className="text-sm text-muted">Already verified your mobile number? Choose text message to sign in without opening an email link. New users start with email.</p>
    </section>
    {mode==="phone"?<PhoneSignIn client={client} onBack={()=>setMode("email")}/>:<EmailSignIn client={client}/>}
  </div>;
}
function PhoneSignIn({client,onBack}:{client:SupabaseClient;onBack:()=>void}){
  const [phone,setPhone]=useState(""),[sentTo,setSentTo]=useState(""),[code,setCode]=useState("");
  const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[resendAt,setResendAt]=useState(0),[clock,setClock]=useState(0);
  useEffect(()=>{
    if(!resendAt)return;
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[resendAt]);
  const waitSeconds=Math.max(0,Math.ceil((resendAt-clock)/1000));
  async function sendText(address:string){
    const digits=address.trim().replace(/[\s().-]/g,"");
    const normalized=/^\d{10}$/.test(digits)?"+1"+digits:/^1\d{10}$/.test(digits)?"+"+digits:digits;
    if(!/^\+1\d{10}$/.test(normalized)){setNotice("Enter a valid 10-digit US mobile number.");return;}
    setBusy(true);setNotice("");
    try{
      // A phone sign-in may only access an existing linked account; never create phone-only accounts.
      const {error}=await client.auth.signInWithOtp({phone:normalized,options:{shouldCreateUser:false,channel:"sms"}});
      if(error)throw error;
      const now=Date.now();setClock(now);setResendAt(now+60_000);setSentTo(normalized);setCode("");
      setNotice("Check your text messages for the sign-in code.");
    }catch{setNotice("We couldn't send a code. Use the mobile number already verified on your account, wait a minute if you've requested a code recently, or sign in with email.");}
    finally{setBusy(false);}
  }
  async function verifyText(){
    setBusy(true);setNotice("");
    try{
      const {data,error}=await client.auth.verifyOtp({phone:sentTo,token:code,type:"sms"});
      if(error||!data.session)throw new Error();
      setCode("");setNotice("Signed in. Opening your account…");
    }catch{setNotice("That code could not be verified. Check it or request a new code.");}finally{setBusy(false);}
  }
  return <section className="calculator-panel space-y-4">
    <h2 className="text-xl font-bold text-green-d">{sentTo?"Enter your text code":"Sign in with your mobile number"}</h2>
    {!sentTo?<form className="space-y-4" onSubmit={e=>{e.preventDefault();void sendText(phone);}}>
      <p className="text-muted">Enter the mobile number already verified on your Bulletin account. This does not create a new account.</p>
      <label className="field">Verified mobile number<input type="tel" autoComplete="tel" placeholder="(509) 555-0123" maxLength={26} value={phone} onChange={e=>setPhone(e.target.value)} required/></label>
      <button className="primary-btn w-full" disabled={busy}>{busy?"Sending…":"Send text code"}</button>
    </form>:<form className="space-y-4" onSubmit={e=>{e.preventDefault();void verifyText();}}>
      <p className="text-muted">Enter the six-digit code sent to your mobile number without leaving this page.</p>
      <label className="field">Text sign-in code<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} required/></label>
      <button className="primary-btn w-full" disabled={busy||code.length!==6}>{busy?"Verifying…":"Sign in"}</button>
      <div className="flex flex-wrap gap-2"><button type="button" className="outline-btn" disabled={busy||waitSeconds>0} onClick={()=>void sendText(sentTo)}>{waitSeconds>0?`Resend in ${waitSeconds}s`:"Resend text code"}</button><button type="button" className="outline-btn" disabled={busy} onClick={()=>{setSentTo("");setCode("");setNotice("");}}>Change number</button></div>
    </form>}
    <button type="button" className="back-link text-sm" disabled={busy} onClick={onBack}>New to the Bulletin? Continue with email</button>
    <p role="status" aria-live="polite" className="text-sm">{notice}</p>
  </section>;
}
function EmailSignIn({client}:{client:SupabaseClient}){
  const [email,setEmail]=useState(""),[sentTo,setSentTo]=useState(""),[code,setCode]=useState(""),[copiedLink,setCopiedLink]=useState("");
  const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[resendAt,setResendAt]=useState(0),[clock,setClock]=useState(0);
  useEffect(()=>{
    if(!resendAt)return;
    const timer=window.setInterval(()=>setClock(Date.now()),1000);
    return ()=>window.clearInterval(timer);
  },[resendAt]);
  const waitSeconds=Math.max(0,Math.ceil((resendAt-clock)/1000));
  async function sendCode(address:string){
    setBusy(true);setNotice("");
    try{
      const normalized=address.trim();
      const {error}=await client.auth.signInWithOtp({email:normalized,options:{emailRedirectTo:window.location.origin+"/account"}});
      if(error)throw error;
      const now=Date.now();setClock(now);setResendAt(now+60_000);setSentTo(normalized);setCode("");
      setNotice(emailCodeEnabled?"Code sent. Check your inbox and spam folder.":"Sign-in email sent. Check your inbox and spam folder.");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not send a sign-in email. Try again.");}finally{setBusy(false);}
  }
  async function verifyCode(){
    setBusy(true);setNotice("");
    try{
      const {error}=await client.auth.verifyOtp({email:sentTo,token:code,type:"email"});
      if(error)throw error;
      setCode("");setNotice("Email verified. Opening your account…");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not verify the code. Try again.");}finally{setBusy(false);}
  }
  async function verifyCopiedLink(){
    const token=copiedEmailToken(copiedLink,process.env.NEXT_PUBLIC_SUPABASE_URL??"",window.location.origin+"/account");
    setCopiedLink("");setNotice("");
    if(!token){setNotice("Use the original, unused Bulletin sign-in link from the latest email, not the page it opens.");return;}
    setBusy(true);
    try{
      const {data,error}=await client.auth.verifyOtp({token_hash:token,type:"email"});
      if(error||!data.session)throw new Error("This link could not be verified. It may already be used or expired. Request a fresh email and copy its link without opening it.");
      if(sentTo&&data.user?.email?.toLowerCase()!==sentTo.toLowerCase()){
        await client.auth.signOut();throw new Error("That email link belongs to a different address. Request a fresh email for your intended account.");
      }
      setNotice("Signed in. Opening your account…");
    }catch(e){setNotice(e instanceof Error?e.message:"Could not use this sign-in link.");}finally{setBusy(false);}
  }
  return <section className="calculator-panel space-y-4">
    <h2 className="text-xl font-bold text-green-d">{sentTo?(emailCodeEnabled?"Enter your email code":"Check your email"):"Sign in or create an account"}</h2>
    {!sentTo?<form className="space-y-4" onSubmit={e=>{e.preventDefault();void sendCode(email);}}>
      <p className="text-muted">Browse without an account. Verify your email and phone before posting.</p>
      <label className="field">Email address<input type="email" autoComplete="email" autoCapitalize="none" value={email} onChange={e=>setEmail(e.target.value)} required/></label>
      <button className="primary-btn w-full" disabled={busy}>{busy?"Sending…":emailCodeEnabled?"Send email code":"Send sign-in email"}</button>
    </form>:emailCodeEnabled?<form className="space-y-4" onSubmit={e=>{e.preventDefault();void verifyCode();}}>
      <p className="text-muted">We sent a one-time code to <strong className="break-all">{sentTo}</strong>. Enter it here without leaving the Bulletin.</p>
      <label className="field">Email verification code<input type="text" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} value={code} onChange={e=>setCode(e.target.value.replace(/\D/g,"").slice(0,6))} required/></label>
      <button className="primary-btn w-full" disabled={busy||code.length!==6}>{busy?"Please wait…":"Verify email"}</button>
      <div className="flex flex-wrap gap-2"><button type="button" className="outline-btn" disabled={busy||waitSeconds>0} onClick={()=>void sendCode(sentTo)}>{waitSeconds>0?`Resend in ${waitSeconds}s`:"Resend code"}</button><button type="button" className="outline-btn" disabled={busy} onClick={()=>{setSentTo("");setCode("");setNotice("");}}>Use a different email</button></div>
    </form>:<div className="space-y-4">
      <p className="text-muted">Check the latest sign-in email sent to <strong className="break-all">{sentTo}</strong>. On a phone, use the option below to copy and paste the unused link here, so you can finish signing in without switching browsers. You can also tap the link and continue in the Bulletin page it opens.</p>
      <p className="text-sm text-muted">If you already opened the link, do not request another email. Return to the page opened by that link to finish verification.</p>
      <div className="flex flex-wrap gap-2"><button type="button" className="outline-btn" disabled={busy||waitSeconds>0} onClick={()=>void sendCode(sentTo)}>{waitSeconds>0?`Resend in ${waitSeconds}s`:"Resend email"}</button><button type="button" className="outline-btn" disabled={busy} onClick={()=>{setSentTo("");setCode("");setNotice("");}}>Use a different email</button></div>
    </div>}
    {!emailCodeEnabled&&<details open={!!sentTo} className="border-t border-line pt-3"><summary className="font-bold text-green-d cursor-pointer">Sign-in link keeps returning here?</summary>
      <p className="text-sm mt-2">If your mail app opens another browser, use the newest, unused email link directly here. On your phone, press and hold <strong>Sign in</strong> in the email, choose <strong>Copy Link</strong> (do not open the link), and return to this Bulletin tab.</p>
      <form className="mt-3 space-y-3" onSubmit={e=>{e.preventDefault();void verifyCopiedLink();}}>
        <label className="field">Paste your copied sign-in link<input type="password" autoComplete="off" spellCheck={false} value={copiedLink} onChange={e=>setCopiedLink(e.target.value)} required maxLength={2000}/></label>
        <button className="primary-btn" disabled={busy||!copiedLink.trim()}>Finish sign-in here</button>
        <p className="fine-print">This is a private, one-time credential. Paste it only in this Bulletin field. Do not share it with anyone, including by chat.</p>
      </form>
    </details>}
    <p role="status" aria-live="polite" className="text-sm">{notice}</p>
  </section>;
}
function ProfileEditor({profile,userId,verified,onSave}:{profile:Profile|null;userId:string;verified:boolean;onSave:(p:Profile)=>Promise<void>}){
  const [name,setName]=useState(profile?.display_name??""),[city,setCity]=useState(profile?.city??""),[methods,setMethods]=useState<string[]>(profile?.payment_methods??[]),[isPublic,setPublic]=useState(profile?.is_public??false),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const [state,setState]=useState(profile?.state??"");
  const savedPublic=profile?.is_public===true;
  const buttonLabel=isPublic?(savedPublic?"Save profile changes":"Save & publish profile"):(savedPublic?"Save & make profile private":"Save private profile");
  return <form className="calculator-panel space-y-4" onSubmit={async e=>{
    e.preventDefault();setBusy(true);setStatus("");
    try{
      await onSave({id:userId,display_name:name.trim(),city:city.trim(),state,payment_methods:methods,is_public:isPublic});
      setStatus(isPublic?"Your public seller profile has been saved.":"Your private seller profile has been saved.");
    }catch{setStatus("Could not save your profile. Check your details and try again.");}finally{setBusy(false);}
  }}>
    <h2 className="text-xl font-bold text-green-d">Seller profile</h2>
    <div className="field"><label htmlFor="seller-display-name">Display name or farm name</label><input id="seller-display-name" aria-describedby="seller-name-help" value={name} placeholder="e.g. Cedar Creek Farm" minLength={2} maxLength={60} onChange={e=>setName(e.target.value)} required/><small id="seller-name-help">Use a farm, ranch, business or personal name. Spaces and capital letters are welcome (2–60 characters). No username format or contact details needed.</small></div>
    <div className="form-grid">
      <div className="field"><label htmlFor="seller-city">City</label><input id="seller-city" autoComplete="address-level2" placeholder="e.g. Entiat" value={city} minLength={2} maxLength={60} onChange={e=>setCity(e.target.value)} required/></div>
      <div className="field"><label htmlFor="seller-state">State</label><select id="seller-state" autoComplete="address-level1" value={state} onChange={e=>setState(e.target.value)} required><option value="">Choose state or territory</option>{regionOptions.map(([code,region])=><option key={code} value={code}>{region.name}</option>)}</select></div>
    </div>
    <fieldset id="payment-methods" className="scroll-mt-24"><legend className="font-bold text-green-d mb-2">Preferred payment methods</legend><div className="flex flex-wrap gap-2">{Object.entries(paymentMethods).map(([key,label])=><label key={key} className="check-pill"><input type="checkbox" checked={methods.includes(key)} onChange={e=>setMethods(old=>e.target.checked?[...old,key]:old.filter(v=>v!==key))}/>{label}</label>)}</div><p className="fine-print mt-2">Shown on your public seller profile and all for-sale listings. Buyers and sellers arrange payments privately. Never share account handles or financial details here.</p></fieldset>
    <section className="rounded-xl border border-line p-4 space-y-3" aria-labelledby="profile-visibility-title">
      <div className="flex flex-wrap items-center justify-between gap-2"><h3 id="profile-visibility-title" className="font-bold text-green-d">Profile visibility</h3><span className="text-sm font-semibold text-green-d">{savedPublic?"Currently public":"Currently private"}</span></div>
      <p className="text-sm text-muted">A public profile lets buyers recognize you and is required before posting a listing. Your display name, city, state and payment preferences are visible. Your email and phone number stay private.</p>
      <label className="check-row"><input type="checkbox" checked={isPublic} disabled={!verified||busy} onChange={e=>setPublic(e.target.checked)}/><span><strong>Publish my seller profile</strong><span className="block text-muted">Checking this does not create a listing. Save to apply your choice.</span></span></label>
      {!verified&&<p className="fine-print">Verify your email and phone before publishing. You can still save a private profile.</p>}
      {savedPublic&&!isPublic&&<p className="fine-print">Making your profile private hides your public listings.</p>}
    </section>
    <button className="primary-btn w-full sm:w-auto" disabled={busy}>{busy?"Saving…":buttonLabel}</button>
    <p role="status" aria-live="polite" className="text-sm font-semibold text-green-d">{status}</p>
    {verified&&isPublic&&savedPublic&&<div className="flex flex-wrap gap-3 items-center"><Link href="/post" className="primary-btn">Create a listing →</Link><Link href={"/seller/"+userId} className="outline-btn">View public profile</Link></div>}
  </form>;
}
