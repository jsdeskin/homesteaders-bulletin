import test from "node:test";
import assert from "node:assert/strict";
import { estimateShare } from "../src/lib/meat-estimator.ts";
const sample = {species:"pork", share:"half", weight:180, weightBasis:"hanging", weightScope:"animal", dressingPercent:69.23, yieldLowPercent:67, yieldHighPercent:78, pricingBasis:"hanging", rate:5, processingRate:0.9, flatFee:40, flatFeeScope:"share"};
test("half-hog example and correctly allocated charges", () => {
  const r = estimateShare(sample);
  assert.equal(r.hanging,90);
  assert.equal(r.animalCost,450);
  assert.equal(r.processingCost,81);
  assert.equal(r.total,571);
  assert.ok(r.perPoundLow < r.perPoundHigh);
});
test("share-only input is not divided again", () => assert.equal(estimateShare({...sample, weight:90,weightScope:"share"}).total,571));
test("whole animal flat fee is allocated", () => assert.equal(estimateShare({...sample,flatFee:80,flatFeeScope:"animal"}).total,571));
test("unknown processing fees prevent complete cost", () => {
  const r=estimateShare({...sample,processingRate:null});
  assert.equal(r.total,null); assert.equal(r.perPoundLow,null);
});
test("live-weight price uses live share weight", () => {
  const r=estimateShare({...sample,weight:260,weightBasis:"live",pricingBasis:"live"});
  assert.equal(r.animalCost,650);
});
test("invalid inputs cannot yield a quote", () => {
  for(const invalid of [{weight:-1},{share:"quarter"},{dressingPercent:0},{yieldLowPercent:90},{processingRate:-1}]) assert.equal(estimateShare({...sample,...invalid}),null);
});
