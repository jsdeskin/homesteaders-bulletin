import test from "node:test";
import assert from "node:assert/strict";
import {guidedDraft} from "../src/lib/guided-draft.ts";
import {reviewAiDraft,refineReviewedDraft} from "../src/lib/ai-draft-review.ts";

test("model cannot silently invent price, quantity, ZIP or certification",()=>{
  const notes="Angus calves for sale in Entiat.";
  const local=guidedDraft(notes);
  const r=reviewAiDraft(notes,{...local,title:"5 registered Angus calves",description:"Certified calves, $150 each",price_usd:150,price_unit:"each",quantity:5,postal_code:"98822",state:"WA"});
  assert.equal(r.price_usd,null);assert.equal(r.quantity,null);assert.equal(r.postal_code,null);assert.equal(r.state,null);
  assert.doesNotMatch(r.title+" "+r.description,/registered|certified|150/i);
  assert.ok(r.questions.some(q=>q.includes("price")));
});
test("preserves explicitly stated price, purpose and interstate location",()=>{
  const notes="Six 8-week-old piglets for sale, $150 each. Pickup in Boise, ID 83702. Feeder pigs.";
  const local=guidedDraft(notes);
  const r=reviewAiDraft(notes,{...local,title:"Young feeder piglets",description:"Six young feeder piglets for sale. Pickup in Boise.",price_usd:200,quantity:8,state:"WA",species:"cattle",livestock_purpose:"fair_project"});
  assert.equal(r.price_usd,150);assert.equal(r.quantity,6);assert.equal(r.state,"ID");assert.equal(r.species,"pig");assert.equal(r.livestock_purpose,"feeder");
  assert.equal(r.title,"Young feeder piglets");
});
test("restricted input, private output and model refusals fail closed",()=>{
  const notes="Fresh eggs available.";
  const local=guidedDraft(notes);
  assert.equal(reviewAiDraft("Goldendoodle puppies for sale",local).allowed,false);
  assert.equal(reviewAiDraft(notes,{...local,description:"Call 509-555-0101."}).allowed,false);
  assert.equal(reviewAiDraft(notes,{...local,allowed:false}).allowed,false);
});
test("model may identify unfamiliar explicit breed while never inventing one",()=>{
  const notes="Dexter cattle available, pickup in Entiat.";
  const local=guidedDraft(notes);
  assert.equal(reviewAiDraft(notes,{...local,livestock_breed:"Dexter"}).livestock_breed,"Dexter");
  assert.equal(reviewAiDraft(notes,{...local,livestock_breed:"Angus"}).livestock_breed,null);
});

test("the model cannot discard plainly stated piglet count, state or ZIP",()=>{
  const notes="Five newborn piglets available. Ready in two months. $100 each.\nFive available pick up city is Entiat, Washington. ZIP Code is 98822.";
  const local=guidedDraft(notes);
  const r=reviewAiDraft(notes,{...local,quantity:null,state:null,postal_code:null,questions:["How many are available?","Where is pickup?"],description:"Five newborn piglets available. Ready in two months."});
  assert.equal(r.quantity,5);assert.equal(r.state,"WA");assert.equal(r.postal_code,"98822");assert.equal(r.city,"Entiat");
  assert.deepEqual(r.questions,[]);
  assert.match(r.description,/Ready in two months/);
});

test("local refinement retains polished listing and clears only the missing facts",()=>{
  const initial="Five newborn piglets available. Ready in two months. $100 each.";
  const previous={...guidedDraft(initial),title:"Piglets for Sale",description:"Five newborn piglets available. Ready in two months."};
  const answer="Five available pick up city is Entiat, Washington. ZIP Code is 98822.";
  const refined=refineReviewedDraft(initial+"\n"+answer,previous,answer);
  assert.deepEqual([refined.quantity,refined.price_usd,refined.city,refined.state,refined.postal_code],[5,100,"Entiat","WA","98822"]);
  assert.deepEqual(refined.questions,[]);assert.equal(refined.description,previous.description);
  const latest=refineReviewedDraft(initial+"\n"+answer+"\nQuantity: 6",refined,"Quantity: 6");
  assert.equal(latest.quantity,6);assert.doesNotMatch(latest.description,/Five newborn piglets/i);
  assert.equal(latest.postal_code,"98822");assert.deepEqual(latest.questions,[]);
});
