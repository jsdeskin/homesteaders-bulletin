"use client";

import { useState } from "react";
import { estimateShare, shareLabels, speciesOptions, type Species, type Share, type WeightBasis } from "@/lib/meat-estimator";

const money = (n: number | null) => n === null ? "Not entered" : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const lbs = (n: number) => Math.round(n * 10) / 10;
const parseOptional = (value: string) => value.trim() === "" ? null : Number(value);
const scopeOptions = <><option value="animal">Whole animal</option><option value="share">My share only</option></>;

function NumberField({ label, value, onChange, placeholder, max = 100000, hint }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; max?: number; hint?: string;
}) {
  return <label className="field"><span>{label}</span>
    <input type="number" min="0" max={max} step="any" inputMode="decimal" value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} />
    {hint && <small>{hint}</small>}
  </label>;
}

export function WeightExplainer() {
  return <section className="weight-explainer" aria-labelledby="weights-heading">
    <h2 id="weights-heading">Three weights, three different things</h2>
    <div className="weight-steps">
      <article><div className="weight-art live-art" aria-hidden="true">🐖</div><h3>Live weight</h3><p>The animal’s weight before processing.</p><strong>260 lb</strong></article>
      <article><div className="weight-art hanging-art" aria-hidden="true"><span>lb</span></div><h3>Hanging weight</h3><p>The dressed carcass before cutting and packaging.</p><strong>180 lb</strong></article>
      <article><div className="weight-art packed-art" aria-hidden="true">📦</div><h3>Take-home weight</h3><p>The packaged meat you actually receive.</p><strong>120–140 lb</strong></article>
    </div>
    <p className="fine-print">Illustration only — an example whole hog. Actual weights vary by animal, butcher and processing choices.</p>
  </section>;
}

export type CalculatorPrefill={species:Species;share:Share;priceBasis:WeightBasis;rate:number|null;processingRate:number|null;flatFee:number|null;feeScope:"animal"|"share"};
export function MeatCalculator({prefill}: {prefill?:CalculatorPrefill}={}) {
  const startingSpecies=prefill?.species??"pork";
  const defaults=speciesOptions[startingSpecies];
  const [species, setSpecies] = useState<Species>(startingSpecies);
  const [share, setShare] = useState<Share>(prefill?.share??"half");
  const [weight, setWeight] = useState(String(defaults.live));
  const [weightBasis, setWeightBasis] = useState<WeightBasis>("live");
  const [weightScope, setWeightScope] = useState<"animal" | "share">("animal");
  const [dressing, setDressing] = useState(String(defaults.dressing));
  const [yieldLow, setYieldLow] = useState(String(defaults.yieldLow));
  const [yieldHigh, setYieldHigh] = useState(String(defaults.yieldHigh));
  const [priceBasis, setPriceBasis] = useState<WeightBasis>(prefill?.priceBasis??"hanging");
  const [rate, setRate] = useState(prefill?.rate?.toString()??"");
  const [processingRate, setProcessingRate] = useState(prefill?.processingRate?.toString()??"");
  const [flatFee, setFlatFee] = useState(prefill?.flatFee?.toString()??"");
  const [feeScope, setFeeScope] = useState<"animal" | "share">(prefill?.feeScope??"share");

  function changeSpecies(value: Species) {
    const option = speciesOptions[value];
    setSpecies(value); setShare("half"); setWeight(String(option.live)); setWeightBasis("live"); setWeightScope("animal");
    setDressing(String(option.dressing)); setYieldLow(String(option.yieldLow)); setYieldHigh(String(option.yieldHigh));
  }

  function loadExample() {
    changeSpecies("pork"); setWeight("180"); setWeightBasis("hanging"); setPriceBasis("hanging");
    setRate("5"); setProcessingRate("0.90"); setFlatFee("40"); setFeeScope("share");
  }

  const result = estimateShare({ species, share, weight: Number(weight), weightBasis, weightScope,
    dressingPercent: Number(dressing), yieldLowPercent: Number(yieldLow), yieldHighPercent: Number(yieldHigh),
    pricingBasis: priceBasis, rate: parseOptional(rate), processingRate: parseOptional(processingRate),
    flatFee: parseOptional(flatFee), flatFeeScope: feeScope });

  return <div className="calculator-layout">
    <section className="calculator-panel" aria-labelledby="estimator-title">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="estimator-title" className="text-xl font-extrabold text-green-d">Your share</h2>
        <button className="outline-btn" type="button" onClick={loadExample}>Try an example</button>
      </div>
      <div className="form-grid mt-4">
        <label className="field">Animal<select value={species} onChange={e => changeSpecies(e.target.value as Species)}>
          {Object.entries(speciesOptions).map(([key, value]) => <option key={key} value={key}>{value.label}</option>)}
        </select></label>
        <label className="field">Share size<select value={share} onChange={e => setShare(e.target.value as Share)}>
          {(speciesOptions[species].shares as Share[]).map(key => <option key={key} value={key}>{shareLabels[key]}</option>)}
        </select></label>
        <label className="field">Weight is for<select value={weightScope} onChange={e => setWeightScope(e.target.value as "animal" | "share")}>{scopeOptions}</select></label>
        <label className="field">Estimated weight type<select value={weightBasis} onChange={e => setWeightBasis(e.target.value as WeightBasis)}><option value="live">Live weight</option><option value="hanging">Hanging weight</option></select></label>
        <NumberField label="Estimated weight (lb)" value={weight} onChange={setWeight} max={10000} hint="Use an assumed weight for planning only." />
        <label className="field">Seller prices by<select value={priceBasis} onChange={e => setPriceBasis(e.target.value as WeightBasis)}><option value="hanging">Hanging weight</option><option value="live">Live weight</option></select></label>
        <NumberField label="Animal share price ($/lb)" value={rate} onChange={setRate} placeholder="e.g. 5.00" />
        <NumberField label="Processing fee ($/lb hanging)" value={processingRate} onChange={setProcessingRate} placeholder="Enter fee or 0" />
        <NumberField label="Flat slaughter / other fee ($)" value={flatFee} onChange={setFlatFee} placeholder="Enter fee or 0" />
        <label className="field">Flat fee applies to<select value={feeScope} onChange={e => setFeeScope(e.target.value as "animal" | "share")}>{scopeOptions}</select></label>
      </div>
      <details className="advanced">
        <summary>Adjust weight and yield assumptions</summary>
        <div className="form-grid mt-3">
          <NumberField label="Hanging ÷ live weight (%)" value={dressing} onChange={setDressing} max={100} />
          <NumberField label="Low packaged yield (% hanging)" value={yieldLow} onChange={setYieldLow} max={100} />
          <NumberField label="High packaged yield (% hanging)" value={yieldHigh} onChange={setYieldHigh} max={100} />
        </div>
        <p className="fine-print mt-3">These are editable planning assumptions, not fixed averages. Ask your butcher about likely yield. <a href="https://extension.umn.edu/food/preparing/cooking-at-home/buying-animals-for-meat-processing" target="_blank" rel="noreferrer">Extension buying guide</a>.</p>
      </details>
    </section>
    <aside className="calculator-panel estimate-panel" aria-live="polite">
      <h2 className="text-xl font-extrabold text-green-d">Estimated cost</h2>
      {result ? <>
        <div className="estimate-highlight"><span>{result.total === null ? "Known costs only" : "Estimated total"}</span><strong>{money(result.total ?? result.subtotal)}</strong><small>{result.total === null ? "Enter the remaining prices and fees for a full estimate." : "Animal share and butcher costs combined."}</small></div>
        <dl className="estimate-breakdown">
          <div><dt>Animal share</dt><dd>{money(result.animalCost)}</dd></div>
          <div><dt>Processing</dt><dd>{money(result.processingCost)}</dd></div>
          <div><dt>Slaughter / flat fee</dt><dd>{money(result.slaughterCost)}</dd></div>
          <div><dt>Estimated share live weight</dt><dd>{lbs(result.live)} lb</dd></div>
          <div><dt>Estimated share hanging weight</dt><dd>{lbs(result.hanging)} lb</dd></div>
          <div><dt>Estimated take-home weight</dt><dd>{lbs(result.takeHomeLow)}–{lbs(result.takeHomeHigh)} lb</dd></div>
          <div className="estimate-effective"><dt>Effective cost per packaged lb</dt><dd>{result.perPoundLow === null ? "Awaiting fees" : money(result.perPoundLow) + "–" + money(result.perPoundHigh)}</dd></div>
        </dl>
      </> : <p className="mt-5 rounded-xl bg-panel p-4 text-sm" role="status">Please enter a positive weight, valid percentages, a supported share and nonnegative prices.</p>}
      <p className="fine-print mt-4">Planning estimate, not a quote. Confirm actual weights, fees and arrangements directly with the seller and butcher. No payments or orders are processed here.</p>
    </aside>
  </div>;
}

/** Keep listings visible until the buyer chooses to expand the embedded estimator. */
export function EmbeddedMeatCalculator(){
  return <details id="share-calculator" className="group mb-6 rounded-2xl border border-line bg-[#e7ede2] overflow-hidden scroll-mt-24">
    <summary className="cursor-pointer list-none p-4 sm:p-5 flex items-center justify-between gap-3 [&::-webkit-details-marker]:hidden">
      <div className="min-w-0"><h2 className="text-lg font-extrabold text-green-d">Meat share calculator</h2><p className="text-sm text-muted mt-1">Estimate total cost, butcher fees and take-home weight.</p></div>
      <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green text-white group-open:rotate-180"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="m6 9 6 6 6-6"/></svg></span>
    </summary>
    <div className="px-3 pb-4 sm:px-5 sm:pb-5">
      <WeightExplainer/>
      <MeatCalculator/>
    </div>
  </details>;
}
