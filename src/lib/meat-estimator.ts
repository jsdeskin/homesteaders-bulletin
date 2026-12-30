export type Species = "beef" | "pork" | "lamb" | "goat";
export type WeightBasis = "live" | "hanging";
export type Share = "whole" | "half" | "quarter";
export const shareFractions: Record<Share, number> = { whole: 1, half: 0.5, quarter: 0.25 };

// Adjustable planning assumptions, not guarantees or actual seller weights.
export const speciesOptions = {
  beef: { label: "Beef", live: 1200, dressing: 60, yieldLow: 55, yieldHigh: 70, shares: ["whole", "half", "quarter"] },
  pork: { label: "Pork", live: 260, dressing: 69.23, yieldLow: 67, yieldHigh: 78, shares: ["whole", "half"] },
  lamb: { label: "Lamb / sheep", live: 140, dressing: 50, yieldLow: 60, yieldHigh: 75, shares: ["whole", "half"] },
  goat: { label: "Goat", live: 80, dressing: 48, yieldLow: 55, yieldHigh: 75, shares: ["whole", "half"] },
} satisfies Record<Species, { label: string; live: number; dressing: number; yieldLow: number; yieldHigh: number; shares: Share[] }>;

export const shareLabels: Record<Share, string> = { whole: "Whole", half: "Half", quarter: "Quarter" };
export type EstimateInput = {
  species: Species;
  share: Share;
  weight: number;
  weightBasis: WeightBasis;
  weightScope: "animal" | "share";
  dressingPercent: number;
  yieldLowPercent: number;
  yieldHighPercent: number;
  pricingBasis: WeightBasis;
  rate: number | null;
  processingRate: number | null;
  flatFee: number | null;
  flatFeeScope: "animal" | "share";
};

export function estimateShare(input: EstimateInput) {
  const option = speciesOptions[input.species];
  const { weight, dressingPercent, yieldLowPercent, yieldHighPercent } = input;
  const validMoney = (value: number | null) =>
    value === null || (Number.isFinite(value) && value >= 0 && value <= 100000);
  if (
    !option || !(option.shares as Share[]).includes(input.share) ||
    !Number.isFinite(weight) || weight <= 0 || weight > 10000 ||
    !Number.isFinite(dressingPercent) || dressingPercent <= 0 || dressingPercent > 100 ||
    !Number.isFinite(yieldLowPercent) || !Number.isFinite(yieldHighPercent) ||
    yieldLowPercent <= 0 || yieldHighPercent > 100 || yieldLowPercent > yieldHighPercent ||
    !validMoney(input.rate) || !validMoney(input.processingRate) || !validMoney(input.flatFee)
  ) return null;
  const fraction = shareFractions[input.share];
  const shareWeight = weight * (input.weightScope === "animal" ? fraction : 1);
  const live = input.weightBasis === "live" ? shareWeight : shareWeight / (dressingPercent / 100);
  const hanging = input.weightBasis === "hanging" ? shareWeight : live * (dressingPercent / 100);
  const takeHomeLow = hanging * yieldLowPercent / 100;
  const takeHomeHigh = hanging * yieldHighPercent / 100;
  const animalCost = input.rate === null ? null : input.rate * (input.pricingBasis === "live" ? live : hanging);
  const processingCost = input.processingRate === null ? null : input.processingRate * hanging;
  const slaughterCost = input.flatFee === null ? null : input.flatFee * (input.flatFeeScope === "animal" ? fraction : 1);
  const chargesComplete = animalCost !== null && processingCost !== null && slaughterCost !== null;
  const subtotal = (animalCost ?? 0) + (processingCost ?? 0) + (slaughterCost ?? 0);
  const total = chargesComplete ? subtotal : null;
  return {
    live, hanging, takeHomeLow, takeHomeHigh, animalCost, processingCost, slaughterCost,
    subtotal, total,
    perPoundLow: total === null ? null : total / takeHomeHigh,
    perPoundHigh: total === null ? null : total / takeHomeLow,
  };
}
