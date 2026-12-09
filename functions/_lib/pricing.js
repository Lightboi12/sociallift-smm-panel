// Customer price = provider rate (per 1000) x PRICE_MULTIPLIER, in kobo.
// PRICE_MULTIPLIER folds currency conversion and your margin into one number,
// e.g. provider rates in USD, 1 USD = 1500 NGN, 30% margin => 1500 * 1.3 = 1950.
// If it is not set, pricing (and therefore ordering) is switched off instead of guessing.

export function multiplier(env) {
  const m = Number(env.PRICE_MULTIPLIER);
  return Number.isFinite(m) && m > 0 ? m : null;
}
export const perThousandKobo = (env, rate) => Math.ceil(Number(rate) * multiplier(env) * 100);
export const chargeKobo = (perThousand, quantity) => Math.ceil(perThousand * quantity / 1000);
