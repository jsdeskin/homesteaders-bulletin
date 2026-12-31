import test from "node:test";
import assert from "node:assert/strict";
import { classifyAuthCallback, callbackMessage, cleanAuthCallback } from "../src/lib/auth-callback.ts";
const base="https://example.test/account";
test("used email link is surfaced rather than silently returning to sign-in",()=>{
  for(const url of [base+"#error=access_denied&error_code=otp_expired&error_description=Email+link+invalid",base+"?error_code=otp_expired"]){
    assert.equal(classifyAuthCallback(url),"used-link");
    assert.match(callbackMessage(classifyAuthCallback(url),true),/already been used or has expired/);
    assert.equal(cleanAuthCallback(url),base);
  }
});
test("complete implicit callback detected without exposing any credential",()=>{
  const url=base+"?keep=1#access_token=fake-access&refresh_token=fake-refresh&expires_in=3600&token_type=bearer&type=magiclink";
  assert.equal(classifyAuthCallback(url),"session");
  assert.equal(callbackMessage("session",false),"");
  assert.match(callbackMessage("session",true),/could not finish/);
  assert.equal(cleanAuthCallback(url),base+"?keep=1");
});
test("normal account navigation is not an authentication error",()=>{
  assert.equal(classifyAuthCallback(base),"none");
  assert.equal(callbackMessage("none",true),"");
});
test("incomplete callback and unknown error are safe, generic messages",()=>{
  assert.equal(classifyAuthCallback(base+"#access_token=fake"),"incomplete");
  assert.equal(classifyAuthCallback(base+"#error_description=untrusted+description"),"error");
  assert.doesNotMatch(callbackMessage("error",true),/untrusted/);
});
