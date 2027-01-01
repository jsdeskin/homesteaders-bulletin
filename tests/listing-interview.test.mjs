import test from 'node:test';
import assert from 'node:assert/strict';
import {guidedDraft} from '../src/lib/guided-draft.ts';
import {initialDraft,validDraft,listingPayload} from '../src/lib/listing-draft.ts';
import {interviewQuestions,suggestionPatch,cleanInterviewPatch,supplementalFacts,sellerActions,checkInterviewAnswer} from '../src/lib/listing-interview.ts';
const now='2026-12-31T20:00:00Z';
const questions=(p,skip=[])=>interviewQuestions(p,now,skip);
const keys=list=>list.map(q=>q.key);
const from=notes=>{const p=suggestionPatch(guidedDraft(notes));return cleanInterviewPatch({...p,...supplementalFacts(notes,p)})};
test('complete fair pig draft asks optional breed, sex, purpose and production only',()=>{
 const p=from('Five newborn piglets available. $100 each. Pickup in Entiat, WA 98822.');
 assert.deepEqual(keys(questions(p).filter(q=>q.required)),[]);
 assert.deepEqual(keys(questions(p)),['livestock_breed','livestock_sex','livestock_purpose','production_traits']);
 const complete={...p,livestock_breed:'KuneKune',livestock_sex:'mixed',livestock_purpose:'fair_project',production_traits:['pasture_raised']};
 assert.deepEqual(questions(complete),[]);
 assert.deepEqual(questions(p,['livestock_breed','livestock_sex','livestock_purpose','production_traits']),[]);
 assert.equal(validDraft({...initialDraft,...complete,lawful_attestation:true},true,'2026-12-31'),null);
 assert.deepEqual(listingPayload({...initialDraft,...complete,lawful_attestation:true},'mock','seller','photo').production_traits,['pasture_raised']);
});
test('meat shares ask exact date and optional fees; fee scope required only when a flat fee is given',()=>{
 const p=from('Two half pig shares available, $5 per lb hanging weight. Pickup in Entiat, WA 98822.');
 assert.deepEqual(keys(questions(p).filter(q=>q.required)),['processing_date']);
 assert.ok(keys(questions(p)).includes('butcher_rate'));
 const next={...p,processing_date:'2027-02-01',butcher_rate:'0.95',butcher_flat_fee:'100'};
 assert.deepEqual(keys(questions(next).filter(q=>q.required)),['butcher_fee_scope']);
 assert.equal(questions({...next,butcher_fee_scope:'animal'}).some(q=>q.required),false);
 assert.ok(sellerActions(next,false).some(a=>a.includes('pre-slaughter')));
 assert.ok(!Object.hasOwn(next,'pre_slaughter_share'));
 assert.equal(questions({...p,share_size:'quarter'}).find(q=>q.key==='share_size').options.length,2);
});
test('wanted asks date, not price or photo, and requires timezone for multi-zone pickup',()=>{
 const p=from('Looking for two lambs. Pickup in Boise, ID 83702.');
 const req=questions(p).filter(q=>q.required);
 assert.deepEqual(keys(req),['time_zone','need_by']);
 const date=req.find(q=>q.key==='need_by');
 assert.equal(date.min,'2026-12-31');assert.equal(date.max,'2027-01-14');
 assert.ok(checkInterviewAnswer(date,'2027-01-15'));
 assert.equal(checkInterviewAnswer(date,'2027-01-10'),null);
 assert.ok(!sellerActions(p,false).some(a=>a.includes('photo')));
 assert.ok(!keys(questions(p)).includes('price_usd'));
});
test('eggs and bakery use their own options, no irrelevant animal questions, no legal auto-confirmation',()=>{
 for(const note of ['Four dozen chicken eggs available $6 per dozen. Pickup in Entiat, WA 98822.','Six sourdough loaves available $12 per loaf. Pickup in Entiat, WA 98822.']){
  const p=from(note);
  assert.ok(keys(questions(p)).includes('food_notes'));
  assert.ok(!keys(questions(p)).includes('livestock_breed'));
  assert.ok(sellerActions(p,false).some(a=>a.includes('photo')));
  assert.equal(p.own_flock_farm_pickup,undefined);
  assert.equal(p.lawful_attestation,undefined);
 }
});
test('explicit seller facts are recognized, negated traits not silently added',()=>{
 const p=from('Four dozen chicken eggs available $6 per dozen from pasture-raised chickens, not soy-free. Pickup in Entiat, WA 98822.');
 assert.deepEqual(p.production_traits,['pasture_raised']);
 const wanted=from('Looking for two lambs. Need by: 2027-01-08. Pickup in Entiat, WA 98822.');
 assert.equal(wanted.need_by,'2027-01-08');
 assert.ok(!keys(questions(wanted)).includes('need_by'));
});
test('invalid or incompatible answers rejected and legal actions are not delegated to assistant',()=>{
 const p=from('Piglets for sale. Pickup in Entiat, WA 98822.');
 const q=questions(p).find(q=>q.key==='quantity');
 assert.ok(checkInterviewAnswer(q,'0'));assert.ok(checkInterviewAnswer(q,'1.5'));assert.equal(checkInterviewAnswer(q,'5'),null);
 assert.ok(!keys(questions(p)).includes('lawful_attestation'));
 assert.ok(!keys(questions(p)).includes('pre_slaughter_share'));
});
test('share price stays separate from explicit butcher fee answers',()=>{
 const p=from('Two half pig shares available, $5 per lb live weight. Butcher fee is $0.95 per lb hanging. Flat fee is $100 for whole animal. Pickup in Entiat, WA 98822.');
 assert.equal(p.price_usd,'5');assert.equal(p.price_unit,'lb_live');
 assert.equal(p.butcher_rate,'0.95');assert.equal(p.butcher_flat_fee,'100');assert.equal(p.butcher_fee_scope,'animal');
 const noPrice=from('Half pig share available. Butcher fee is $0.95 per lb hanging. Pickup in Entiat, WA 98822.');
 assert.equal(noPrice.price_usd,undefined);
 assert.ok(keys(questions(noPrice)).includes('price_usd'));
});
