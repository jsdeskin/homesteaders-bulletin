"use client";
import {useState} from "react";
import {getBulletinClient} from "@/lib/bulletin-client";
export function SellerReplyAssistant({thread,onApply}:{thread:string;onApply:(reply:string)=>void}){
  const [notes,setNotes]=useState(""),[reply,setReply]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
  async function generate(){
    setBusy(true);setReply("");setStatus("");
    try{
      const client=getBulletinClient();if(!client)throw new Error("Sign in first.");
      const {data}=await client.auth.getSession();
      const result=await fetch("/api/seller-reply",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+(data.session?.access_token??"")},body:JSON.stringify({thread,notes})});
      const body=await result.json();if(!result.ok)throw new Error(body.message??"Reply unavailable.");
      setReply(body.reply);setStatus("Review this draft before using it.");
    }catch(e){setStatus(e instanceof Error?e.message:"Reply unavailable. You can reply manually.");}finally{setBusy(false);}
  }
  return <details className="rounded-xl bg-[#e7ede2] p-3">
    <summary className="cursor-pointer font-bold text-green-d">Help me reply with AI</summary>
    <div className="space-y-3 mt-3">
      <label className="field">What would you like to tell the buyer?<textarea value={notes} rows={3} maxLength={1000} disabled={busy} onChange={e=>{setNotes(e.target.value);setReply("");setStatus("");}} placeholder="They asked about pickup. I am available Saturday morning."/></label>
      <p className="fine-print">Only your notes and a summary of your listing go to the AI provider. Do not include names, private messages, exact addresses, phone numbers, or payment details. Nothing is sent to the buyer automatically.</p>
      <button className="outline-btn" type="button" disabled={busy||notes.trim().length<10} onClick={()=>void generate()}>{busy?"Drafting…":"Draft reply"}</button>
      {reply&&<div className="rounded-lg bg-paper border border-line p-3 space-y-2"><p className="text-sm whitespace-pre-wrap">{reply}</p><button type="button" className="primary-btn" onClick={()=>{onApply(reply);setReply("");setStatus("Reply added. Edit it and press Send message when ready.");}}>Use this reply</button></div>}
      <p role="status" className="text-sm">{status}</p>
    </div>
  </details>;
}
