"use client";
import {useEffect,useRef,useState} from "react";
import Link from "next/link";
import {useSearchParams} from "next/navigation";
import {useBulletinAccount} from "@/lib/use-bulletin-account";
import {SellerReplyAssistant} from "@/components/SellerReplyAssistant";
type Thread={id:string;listing_id:string;listing_title:string;buyer_id:string;seller_id:string;unread:number;muted:boolean;blocked_by_me?:boolean;messaging_unavailable?:boolean;last_activity:string};
type Message={id:string;sender_id:string;body:string;created_at:string};
type Saved={listing_id:string;item:{title:string;city:string;category:string}|null};
const displayTime=(value:string)=>new Date(value).toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});

export function SavedPanel(){
  const {client,user,loading}=useBulletinAccount();
  const [result,setResult]=useState<{uid:string;items:Saved[];error:string}|null>(null),[status,setStatus]=useState(""),[revision,setRevision]=useState(0);
  const uid=user?.id;
  useEffect(()=>{
    if(!client||!uid)return;let active=true;
    async function load(){
      const {data,error}=await client!.from("bulletin_saved").select("listing_id").eq("user_id",uid!).order("created_at",{ascending:false});
      if(!active)return;
      if(error){setResult({uid:uid!,items:[],error:"Could not load saved listings."});return;}
      const ids=(data??[]).map(r=>r.listing_id);
      if(!ids.length){setResult({uid:uid!,items:[],error:""});return;}
      const {data:publicRows,error:feedError}=await client!.from("bulletin_public_feed").select("id,title,city,category").in("id",ids);
      if(active)setResult({uid:uid!,items:feedError?[]:ids.map(id=>({listing_id:id,item:publicRows?.find(row=>row.id===id)??null})),error:feedError?"Could not load saved listings.":""});
    }
    void load();return()=>{active=false;};
  },[client,uid,revision]);
  if(loading)return <p>Loading…</p>;
  if(!client||!uid)return <div className="empty-board"><p>{client?"Sign in to save listings.":"Saved listings will work when the account database is enabled."}</p><Link href="/account" className="primary-btn">Your account</Link></div>;
  if(result?.uid!==uid)return <p role="status">Loading saved listings…</p>;
  return <div className="space-y-3"><p role="status">{status||result.error}</p>{result.items.length===0&&!result.error&&<div className="empty-board"><p>No saved listings yet.</p><Link href="/" className="primary-btn">Explore</Link></div>}{result.items.map(row=><article className="calculator-panel flex justify-between gap-3 items-center" key={row.listing_id}><div>{row.item?<Link href={"/listing/"+row.listing_id} className="font-bold text-green-d">{row.item.title}</Link>:<p className="font-bold">Listing no longer available</p>}{row.item&&<p className="text-sm text-muted">{row.item.city}</p>}</div><button className="outline-btn" onClick={async()=>{const {error}=await client.from("bulletin_saved").delete().eq("user_id",uid).eq("listing_id",row.listing_id);if(error)setStatus("Could not remove listing.");else setRevision(n=>n+1);}}>Remove</button></article>)}</div>;
}

export function MessagesPanel(){
  const {client,user,verified,loading}=useBulletinAccount(),params=useSearchParams();
  const uid=user?.id,initialThread=params.get("thread");
  const [selection,setSelection]=useState<{uid:string;route:string|null;id:string}|null>(null);
  const selected=selection?.uid===uid&&selection?.route===initialThread?selection.id:initialThread;
  const [page,setPage]=useState(0),[revision,setRevision]=useState(0),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  const inboxKey=uid+":"+page+":"+selected,conversationKey=uid+":"+selected;
  const [inbox,setInbox]=useState<{key:string;threads:Thread[];selected:Thread|null;more:boolean;error:string}|null>(null);
  const [limitState,setLimitState]=useState<{key:string;limit:number}>({key:"",limit:100});
  const limit=limitState.key===conversationKey?limitState.limit:100;
  const [loaded,setLoaded]=useState<{key:string;messages:Message[];limit:number;more:boolean;error:string}|null>(null);
  const [draft,setDraft]=useState<{key:string;body:string}>({key:"",body:""});
  const body=draft.key===conversationKey?draft.body:"";
  const messagesBox=useRef<HTMLDivElement>(null),lastMarked=useRef("");
  useEffect(()=>{
    if(!client||!uid||!verified)return;
    let active=true;
    async function read(){
      const {data,error}=await client!.rpc("bulletin_inbox",{p_offset:page*50,p_thread:null});
      if(!active)return;
      if(error){setInbox({key:inboxKey,threads:[],selected:null,more:false,error:"Could not load conversations."});return;}
      const threads=(data??[]) as Thread[];
      let current=threads.find(t=>t.id===selected)??null;
      if(selected&&!current){
        const {data:one}=await client!.rpc("bulletin_inbox",{p_offset:0,p_thread:selected});
        if(!active)return;
        current=(one as Thread[]|null)?.[0]??null;
      }
      if(active)setInbox({key:inboxKey,threads:threads.slice(0,50),selected:current,more:threads.length>50,error:""});
    }
    void read();const timer=setInterval(()=>void read(),12000);
    return()=>{active=false;clearInterval(timer);};
  },[client,uid,verified,page,revision,selected,inboxKey]);
  useEffect(()=>{
    if(!client||!uid||!verified||!selected)return;
    let active=true;
    async function read(){
      const {data,error}=await client!.from("bulletin_messages").select("id,sender_id,body,created_at").eq("thread_id",selected!).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(Math.min(1000,limit+1));
      if(!active)return;
      if(error){setLoaded({key:conversationKey,messages:[],limit,more:false,error:"Could not load messages."});return;}
      const latest=(data??[]).slice(0,limit),newest=latest[0];
      setLoaded({key:conversationKey,messages:latest.reverse(),limit,more:(data??[]).length>limit,error:""});
      if(newest&&document.visibilityState==="visible"&&lastMarked.current!==conversationKey+":"+newest.id){
        const {error:markError}=await client!.rpc("bulletin_mark_thread_read",{p_thread:selected,p_message:newest.id});
        if(active&&!markError){
          lastMarked.current=conversationKey+":"+newest.id;
          setInbox(old=>old?.key===inboxKey?{...old,threads:old.threads.map(t=>t.id===selected?{...t,unread:0}:t),selected:old.selected?.id===selected?{...old.selected,unread:0}:old.selected}:old);
        }
      }
    }
    void read();const timer=setInterval(()=>void read(),12000);
    return()=>{active=false;clearInterval(timer);};
  },[client,uid,verified,selected,limit,revision,conversationKey,inboxKey]);
  const current=inbox?.key===inboxKey?inbox:null;
  const thread=current?.selected??null;
  const messages=loaded?.key===conversationKey?loaded.messages:[];
  const latestId=messages.at(-1)?.id;
  useEffect(()=>{const box=messagesBox.current;if(box)box.scrollTop=box.scrollHeight;},[conversationKey,latestId]);
  if(loading)return <p>Loading…</p>;
  if(!client||!uid||!verified)return <div className="empty-board"><p>{client?"Verify your account to message neighbors.":"Messaging is disabled until the account database is configured."}</p><Link href="/account" className="primary-btn">Your account</Link></div>;
  async function toggleBlock(){
    if(!client||!thread||busy)return;
    setBusy(true);setStatus("");
    try{
      const blocked=!thread.blocked_by_me;
      const {error}=await client.rpc("bulletin_block_thread",{p_thread:thread.id,p_blocked:blocked});
      if(error)throw error;
      if(blocked)setDraft({key:conversationKey,body:""});
      setInbox(old=>old?.key===inboxKey?{...old,threads:old.threads.map(t=>t.id===thread.id?{...t,blocked_by_me:blocked,messaging_unavailable:blocked||t.messaging_unavailable}:t),selected:old.selected?.id===thread.id?{...old.selected,blocked_by_me:blocked,messaging_unavailable:blocked||old.selected.messaging_unavailable}:old.selected}:old);
      setStatus(blocked?"This person is blocked.":"Your block has been removed.");setRevision(n=>n+1);
    }catch(e){setStatus(e instanceof Error?e.message:"Could not update block. Please try again.");}finally{setBusy(false);}
  }
  async function mute(){
    if(!client||!thread||busy)return;
    setBusy(true);setStatus("");
    const {error}=await client.rpc("bulletin_mute_thread",{p_thread:thread.id,p_muted:!thread.muted});
    setBusy(false);if(error)setStatus(error.message);else{setStatus(thread.muted?"Conversation unmuted.":"Conversation muted.");setRevision(n=>n+1);}
  }
  function open(t:Thread){setSelection({uid:uid!,route:initialThread,id:t.id});setDraft({key:uid+":"+t.id,body:""});setStatus("");}
  const threads=current?.threads??[],unread=threads.reduce((n,t)=>n+Number(t.unread),0);
  return <div className="grid gap-4 md:grid-cols-[minmax(250px,1fr)_minmax(0,2fr)]">
    <section className="calculator-panel min-w-0"><div className="flex justify-between gap-2 items-center mb-3"><h2 className="font-extrabold text-green-d">Conversations</h2>{unread>0&&<span className="rounded-full bg-[#e7ede2] text-green-d text-xs font-bold px-2 py-1">{unread} unread</span>}</div>
      {!current?<p role="status" className="text-sm">Loading conversations…</p>:current.error?<p role="alert">{current.error}</p>:!threads.length?<p className="text-sm text-muted">Open a listing to message the seller.</p>:threads.map(t=><button key={t.id} onClick={()=>open(t)} aria-pressed={selected===t.id} className={"block text-left w-full p-3 rounded-lg mb-2 border border-line "+(selected===t.id?"bg-[#e7ede2]":"bg-paper")}><div className="flex justify-between gap-2"><p className="font-bold break-words min-w-0">{t.listing_title}</p>{Number(t.unread)>0&&<span className="rounded-full bg-[#204d43] text-white h-6 min-w-6 px-1 flex items-center justify-center text-xs">{Number(t.unread)}</span>}</div><p className="text-xs text-muted mt-1">{displayTime(t.last_activity)}{t.blocked_by_me?" · Blocked":t.muted?" · Muted":""}</p></button>)}
      {(page>0||current?.more)&&<nav className="flex justify-between items-center" aria-label="Conversation pages"><button className="outline-btn" disabled={page===0} onClick={()=>setPage(n=>Math.max(0,n-1))}>Previous</button><button className="outline-btn" disabled={!current?.more} onClick={()=>setPage(n=>n+1)}>Next</button></nav>}
    </section>
    <section className="calculator-panel min-w-0"><div className="flex flex-wrap gap-2 items-center justify-between"><h2 className="font-extrabold text-green-d break-words">{thread?.listing_title??(selected&&!current?"Loading conversation…":"Choose a conversation")}</h2>{thread&&<button className="outline-btn" disabled={busy} onClick={()=>void mute()} aria-pressed={thread.muted}>{thread.muted?"Unmute":"Mute"}</button>}</div>
      {selected&&current&&!thread&&<p className="text-sm mt-3">Conversation unavailable.</p>}
      {thread&&<>
        <Link href={"/listing/"+thread.listing_id} className="back-link text-sm">View listing →</Link>
        <details className="mt-2 rounded-lg border border-line p-3"><summary className="cursor-pointer text-sm font-bold text-green-d">Conversation safety</summary><p className="fine-print mt-2">Blocking stops both people from sending new messages to each other across every listing. Past messages remain visible. You can undo your block here.</p><button className="outline-btn mt-2" disabled={busy} onClick={()=>void toggleBlock()}>{thread.blocked_by_me?"Unblock this person":"Block this person"}</button></details>
        <p className="fine-print mt-2">{thread.muted?"Muted: no future notification alerts for this conversation.":"Messages stay private between the two participants."}</p>
        {loaded?.key===conversationKey&&loaded.error&&<p role="alert">{loaded.error}</p>}
        <div ref={messagesBox} className="space-y-3 my-4 max-h-[50vh] min-h-[120px] overflow-y-auto">
          {loaded?.key===conversationKey&&loaded.more&&limit<1000&&<button className="outline-btn mx-auto block" disabled={loaded.limit!==limit} onClick={()=>setLimitState({key:conversationKey,limit:Math.min(1000,limit+100)})}>Load older messages</button>}
          {loaded?.key!==conversationKey?<p className="text-sm text-muted">Loading messages…</p>:messages.length===0?<p className="text-sm text-muted">Start the conversation.</p>:messages.map(m=><div key={m.id} className={"rounded-xl p-3 max-w-[88%] whitespace-pre-wrap break-words text-sm "+(m.sender_id===uid?"bg-[#e7ede2] ml-auto":"bg-panel")}><p>{m.body}</p><p className="text-[11px] text-muted mt-1">{displayTime(m.created_at)}</p></div>)}
          {limit>=1000&&<p className="fine-print">Showing up to the latest 1,000 messages.</p>}
        </div>
        {thread.messaging_unavailable?<p className="rounded-xl bg-panel p-3 text-sm" role="status">{thread.blocked_by_me?"You've blocked this person. Unblock them in Conversation safety to send messages.":"Messaging is unavailable for this conversation."}</p>:<form className="space-y-3" onSubmit={async e=>{e.preventDefault();setBusy(true);setStatus("");const {error}=await client.rpc("bulletin_send_message",{p_thread:thread.id,p_body:body.trim()});setBusy(false);if(error)setStatus(error.message);else{setDraft(old=>old.key===conversationKey?{key:conversationKey,body:""}:old);setRevision(n=>n+1);}}}>
          {!body.trim()&&<div className="flex flex-wrap gap-2" aria-label="Quick replies">{(params.get("intent")==="respond"&&initialThread===thread.id?["I may have what you’re looking for.","Are you still looking?","What is your pickup area?"]:["Is this still available?","When is pickup?","Thank you!"]).map(text=><button key={text} type="button" className="outline-btn !text-xs !px-3" onClick={()=>setDraft({key:conversationKey,body:text})}>{text}</button>)}</div>}
          {thread.seller_id===uid&&process.env.NEXT_PUBLIC_BULLETIN_AI_ENABLED==="true"&&!body.trim()&&<SellerReplyAssistant key={conversationKey} thread={thread.id} onApply={reply=>setDraft({key:conversationKey,body:reply})}/>}
          <label className="field">Message<textarea value={body} maxLength={1500} onChange={e=>setDraft({key:conversationKey,body:e.target.value})} required placeholder="Ask about availability or pickup." /></label><button className="primary-btn w-full" disabled={busy||!body.trim()}>Send message</button><p className="fine-print">Arrange details directly. Never send financial credentials or unsolicited promotions.</p>
        </form>}
      </>}<p role="status" className="text-sm">{status}</p></section>
  </div>;
}
