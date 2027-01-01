"use client";
import {useState} from "react";
import type {Draft} from "@/lib/listing-draft";
import type {Trait} from "@/lib/listing-traits";
import {checkInterviewAnswer,sellerActions,type InterviewQuestion,type InterviewAnswer} from "@/lib/listing-interview";

export function ListingInterview({questions,known,photoSelected,busy,onAnswer,onSkip,onSkipOptional}:{questions:InterviewQuestion[];known:Partial<Draft>;photoSelected:boolean;busy:boolean;onAnswer:(q:InterviewQuestion,value:InterviewAnswer)=>void;onSkip:(q:InterviewQuestion)=>void;onSkipOptional:()=>void}){
  const required=questions.filter(q=>q.required),optional=questions.filter(q=>!q.required);
  const next=required[0]??optional[0];
  return <section aria-label="Guided listing questions" className="rounded-xl bg-paper border border-line p-3 space-y-3">
    <h4 className="font-extrabold text-green-d">Complete your listing</h4>
    {required.length?<p className="text-sm text-muted">{required.length} required {required.length===1?"detail":"details"} left. Answer one at a time, or add several answers in your own words below.</p>:<p className="text-sm font-semibold text-green-d">All essential draft details captured.</p>}
    {next&&<QuestionInput key={next.key} question={next} busy={busy} onAnswer={value=>onAnswer(next,value)} onSkip={()=>onSkip(next)}/>}
    {!required.length&&optional.length>0&&<button type="button" className="back-link text-sm" disabled={busy} onClick={onSkipOptional}>Skip remaining optional questions</button>}
    <div className="border-t border-line pt-3">
      <h5 className="font-bold text-sm">Before you submit</h5>
      <ul className="text-sm text-muted list-disc pl-5 mt-1 space-y-1">{sellerActions(known,photoSelected).map(action=><li key={action}>{action}</li>)}</ul>
    </div>
  </section>;
}
function QuestionInput({question:q,busy,onAnswer,onSkip}:{question:InterviewQuestion;busy:boolean;onAnswer:(value:InterviewAnswer)=>void;onSkip:()=>void}){
  const [answer,setAnswer]=useState(""),[traits,setTraits]=useState<Trait[]>([]),[error,setError]=useState("");
  function save(){
    const value=q.type==="traits"?traits:answer.trim();
    const issue=checkInterviewAnswer(q,value);
    if(issue){setError(issue);return;}
    setError("");onAnswer(value);
  }
  return <div className="space-y-3">
    <label className="field">
      <span className="font-semibold">{q.prompt} <small className="font-normal text-muted">({q.required?"required":"optional"})</small></span>
      {q.type==="select"?<select value={answer} disabled={busy} onChange={e=>setAnswer(e.target.value)}><option value="">Choose an answer</option>{q.options?.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>:
      q.type==="textarea"?<textarea value={answer} rows={3} maxLength={q.maxLength} disabled={busy} onChange={e=>setAnswer(e.target.value)}/>:
      q.type!=="traits"?<input value={answer} disabled={busy} type={q.type==="date"?"date":q.type==="number"?"number":"text"} inputMode={q.key==="postal_code"?"numeric":q.type==="number"?(q.step===1?"numeric":"decimal"):undefined} min={q.type==="date"||q.type==="number"?q.min:undefined} max={q.type==="date"||q.type==="number"?q.max:undefined} step={q.step} maxLength={q.maxLength} onChange={e=>setAnswer(e.target.value)}/>:null}
    </label>
    {q.type==="traits"&&<div className="flex flex-wrap gap-2">{q.options?.map(([key,label])=><label key={key} className="check-pill"><input type="checkbox" disabled={busy} checked={traits.includes(key as Trait)} onChange={e=>setTraits(old=>e.target.checked?[...old,key as Trait]:old.filter(t=>t!==key))}/>{label}</label>)}</div>}
    {error&&<p role="alert" className="text-sm">{error}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" className="primary-btn" disabled={busy||(q.type==="traits"?traits.length===0:!answer.trim())} onClick={save}>Save answer</button>{!q.required&&<button type="button" className="outline-btn" disabled={busy} onClick={onSkip}>Skip</button>}</div>
  </div>;
}
