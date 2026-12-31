import {privateDraftText,restrictedDraftText} from "./guided-draft.ts";
// Only allow reply drafting using seller-entered facts and public listing summary.
export const replyRestricted=/\b(?:wire transfer|routing number|bank account|deposit|down payment|reserve for you|hold for you|I accept your offer|deal confirmed|payment link|checkout|guaranteed|fair.eligible|certified|licensed|inspected|legal|health.certified|disease.free)\b/i;
export function reviewReply(text:string,source:string):string|null{
  const cleaned=text.trim();
  if(!cleaned||cleaned.length>600||privateDraftText.test(cleaned)||restrictedDraftText.test(cleaned)||replyRestricted.test(cleaned))return null;
  const supplied=new Set([...source.matchAll(/\b\d+(?:\.\d+)?\b/g)].map(m=>Number(m[0])));
  if([...cleaned.matchAll(/\b\d+(?:\.\d+)?\b/g)].some(m=>!supplied.has(Number(m[0]))))return null;
  return cleaned;
}
