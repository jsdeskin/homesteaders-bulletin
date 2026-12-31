import test from "node:test";
import assert from "node:assert/strict";
import {reviewReply} from "../src/lib/ai-reply-review.ts";
test("reply draft is editable and only uses supplied numbers",()=>{
  const source="Advertised price: 25. Pickup Saturday morning.";
  assert.equal(reviewReply("Thanks! The listed price is $25. Saturday morning may work.",source),"Thanks! The listed price is $25. Saturday morning may work.");
  assert.equal(reviewReply("The price is $30.",source),null);
});
test("contact, deposits, legal claims and prohibited items are rejected",()=>{
  for(const text of ["Call 509-555-0101.","Please send a deposit.","This is guaranteed.","Puppies are available.","Our product is certified."])assert.equal(reviewReply(text,text),null,text);
});
