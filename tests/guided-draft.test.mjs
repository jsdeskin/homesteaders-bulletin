import test from "node:test";
import assert from "node:assert/strict";
import {guidedDraft} from "../src/lib/guided-draft.ts";

test("spring piglets: extracts explicit facts and asks about missing ZIP",()=>{
  const r=guidedDraft("I have six 8-week-old Idaho Pasture Pig piglets in Entiat, $150 each. Feeder pigs.");
  assert.ok(r.allowed);
  assert.equal(r.category,"livestock");assert.equal(r.kind,"sale");assert.equal(r.species,"pig");
  assert.equal(r.quantity,6);assert.equal(r.price_usd,150);assert.equal(r.price_unit,"each");
  assert.equal(r.livestock_age,"8-week-old");assert.equal(r.livestock_breed,"Idaho Pasture Pig");assert.equal(r.livestock_purpose,"feeder");
  assert.equal(r.city,"Entiat");assert.equal(r.postal_code,null);assert.equal(r.livestock_sex,null);
});
test("fair livestock does not imply registration, health or verified eligibility",()=>{
  const r=guidedDraft("Looking for two 4-month-old Suffolk ewe lambs for a fair project. Pickup in Wenatchee, ZIP 98801.");
  assert.ok(r.allowed);assert.equal(r.kind,"wanted");assert.equal(r.quantity,2);assert.equal(r.species,"sheep");assert.equal(r.livestock_breed,"Suffolk");assert.equal(r.livestock_purpose,"fair_project");assert.equal(r.livestock_age,"4-month-old");assert.equal(r.postal_code,"98801");
  assert.ok(r.questions.some(q=>q.includes("need-by")));
  assert.doesNotMatch(r.title+" "+r.description,/approved|registered|guaranteed/i);
});
test("share pricing extracts basis, never processing fees or actual weight",()=>{
  const r=guidedDraft("Half pig shares available, $5 per lb hanging weight. Pickup in Entiat.");
  assert.ok(r.allowed);assert.equal(r.category,"meat");assert.equal(r.share_size,"half");assert.equal(r.price_unit,"lb_hanging");assert.equal(r.price_usd,5);
  assert.ok(r.questions.some(q=>q.includes("pre-slaughter")));
});
test("blocked products, scam-breed wording and private details fail closed",()=>{
  for(const notes of [
    "Goldendoodle litters available, $800 each","Puppies for sale in Washington","Raw milk available for pickup",
    "Raw goat milk pickup in Entiat","Looking for ribeye steaks","Already packaged ground beef for sale",
    "Venison share available","Chicken shares available","Poultry shares available","Already butchered half pig available","Piglets available, contact me at 509-555-0101","Eggs available at seller@example.test",
    "Piglets available at 123 Main Street","Available pigs visit https://example.test",
  ])assert.equal(guidedDraft(notes).allowed,false,notes);
});
test("missing or mixed facts are not invented",()=>{
  const r=guidedDraft("Selling assorted farm goods next spring");
  assert.ok(r.allowed);assert.equal(r.quantity,null);assert.equal(r.price_usd,null);assert.equal(r.category,null);assert.equal(r.species,null);assert.equal(r.livestock_breed,null);
  const mixed=guidedDraft("Pigs and calves available this spring, contact through the bulletin");
  assert.equal(mixed.species,null);assert.equal(mixed.category,null);
  const prices=guidedDraft("Piglets available for $150 or $175 each");
  assert.equal(prices.price_usd,null);
});

test("explicit interstate location, leading zero ZIP, no state inferred from breed",()=>{
  const out=guidedDraft("Six Idaho Pasture Pig piglets for sale, $150 each. Pickup in Boise, ID 83702.");
  assert.ok(out.allowed);assert.equal(out.city,"Boise");assert.equal(out.state,"ID");assert.equal(out.postal_code,"83702");
  const east=guidedDraft("Eggs available, $5 per dozen. Pickup in Boston, Massachusetts 02108.");
  assert.equal(east.state,"MA");assert.equal(east.postal_code,"02108");
  const unknown=guidedDraft("Soy-free Idaho Pasture Pig piglets for sale, $120 each.");
  assert.equal(unknown.state,null);assert.equal(unknown.kind,"sale");
});

test("priority category details and paused Dairy",()=>{
  const pigs=guidedDraft("Six fair pig barrows for sale, $150 per head. Pickup in Entiat, WA 98822.");
  assert.equal(pigs.category,"livestock");assert.equal(pigs.livestock_sex,"barrow");assert.equal(pigs.livestock_purpose,"fair_project");assert.equal(pigs.price_unit,"head");
  const eggs=guidedDraft("Four dozen duck eggs available at $6 per dozen. Pickup in Entiat, WA 98822.");
  assert.equal(eggs.category,"eggs");assert.equal(eggs.food_kind,"duck_eggs");assert.equal(eggs.price_unit,"dozen");assert.equal(eggs.quantity,4);
  const baked=guidedDraft("Six sourdough loaves available, $12 per loaf. Pickup in Entiat, WA 98822.");
  assert.equal(baked.category,"baked");assert.equal(baked.food_kind,"bread");assert.equal(baked.quantity,6);assert.equal(baked.price_unit,"loaf");
  assert.equal(guidedDraft("Pasteurized cheese available for pickup.").allowed,false);
});

test("dictated piglet details from the pilot are understood without repeating answers",()=>{
  const notes="Five newborn piglets available. Ready in two months. $100 each.\nFive available pick up city is Entiat, Washington. ZIP Code is 98822.";
  const r=guidedDraft(notes);
  assert.deepEqual([r.quantity,r.city,r.state,r.postal_code,r.price_usd,r.price_unit,r.livestock_age],[5,"Entiat","WA","98822",100,"each","newborn"]);
  assert.deepEqual(r.questions,[]);
});
test("natural quantities: spoken counts, availability, and ages are not confused",()=>{
  const more=guidedDraft("Twenty-five young lambs available, $100 each. Pickup in entiat washington 98822.");
  assert.equal(more.quantity,25);
  assert.equal(more.state,"WA");assert.equal(more.postal_code,"98822");
  assert.equal(guidedDraft("Young piglets ready in two months. $100 each.").quantity,null);
  assert.equal(guidedDraft("8-week-old lambs available for $100 each.").quantity,null);
  assert.equal(guidedDraft("Five piglets or six piglets for sale.").quantity,null);
  assert.equal(guidedDraft("Five newborn piglets available.\nFive available.\nFive available.").quantity,5);
});
test("latest explicit clarification wins; do not reuse stale ZIP when city changes",()=>{
  const base="Six lambs available, $150 each. Pickup in Entiat, WA 98822.";
  const update=guidedDraft(base+"\nQuantity is five. Price is 100 each. Pickup city is Boise, Idaho. ZIP code is 83702.");
  assert.deepEqual([update.quantity,update.price_usd,update.city,update.state,update.postal_code],[5,100,"Boise","ID","83702"]);
  const incomplete=guidedDraft(base+"\nPickup city is Boise.");
  assert.equal(incomplete.city,"Boise");assert.equal(incomplete.state,null);assert.equal(incomplete.postal_code,null);
  assert.ok(incomplete.questions.some(q=>q.includes("ZIP")));assert.ok(!incomplete.questions.some(q=>q.includes("pickup city")));
});
