// Only classify callback parameters. Never return or log credentials or server-supplied descriptions.
export type AuthCallbackKind="none"|"session"|"used-link"|"error"|"incomplete";
const callbackKeys=["access_token","refresh_token","expires_in","expires_at","token_type","type","provider_token","provider_refresh_token","error","error_code","error_description","code","flow_id"];
export function classifyAuthCallback(href:string):AuthCallbackKind {
  const url=new URL(href);
  const fragment=new URLSearchParams(url.hash.slice(1));
  const get=(key:string)=>url.searchParams.get(key)??fragment.get(key);
  if(get("error_code")==="otp_expired")return "used-link";
  if(get("error")||get("error_code")||get("error_description"))return "error";
  if(get("access_token")&&get("refresh_token")&&get("expires_in")&&get("token_type"))return "session";
  if(get("access_token")||get("refresh_token")||get("code")||get("type")==="magiclink"||get("type")==="signup")return "incomplete";
  return "none";
}
export function callbackMessage(kind:AuthCallbackKind,failed:boolean):string {
  if(kind==="used-link")return "This sign-in link has already been used or has expired. If you signed in in another tab, return to that tab. Otherwise, request a fresh email and open its link only once.";
  if(kind==="incomplete"||kind==="error"||kind==="session"&&failed)return "We could not finish signing you in from this email link. Open your latest sign-in email once in your usual browser, or request a fresh email if the link is no longer valid.";
  return "";
}
// Preserve unrelated parameters; remove auth data after SDK initialization succeeds or fails.
export function cleanAuthCallback(href:string):string {
  const url=new URL(href), fragment=new URLSearchParams(url.hash.slice(1));
  for(const key of callbackKeys){url.searchParams.delete(key);fragment.delete(key);}
  url.hash=fragment.toString();
  return url.toString();
}
