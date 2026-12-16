import type { CraftRecipe, CraftSnapshot } from "./crafting-core";
import type { MarketSnap, ResourceRow } from "./desk-types";

export const ATLAS_MINT = "ATLASXmbPQxBUYbxPsV97usA3fPQYEqzQBUHgiFCUsXx";
export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const positive = (x: number | null | undefined): x is number => typeof x === "number" && Number.isFinite(x) && x > 0;
function quantity(raw: string, decimals: number | undefined): number | null {
  if (decimals === undefined || !Number.isInteger(decimals) || decimals < 0 || decimals > 255 || !/^\d+$/.test(raw)) return null;
  const n = Number(BigInt(raw)) / 10 ** decimals;
  return Number.isFinite(n) ? n : null;
}
function bookPrice(row: ResourceRow | undefined, rate: number | null, side: "ask" | "bid"): number | null {
  if (!row) return null;
  const usd = side === "ask" ? row.usdcAsks : row.usdcBids;
  const atlas = side === "ask" ? row.atlasAsks : row.atlasBids;
  const usdSummary = side === "ask" ? row.usdcAsk : row.usdcBid;
  const atlasSummary = side === "ask" ? row.atlasAsk : row.atlasBid;
  const u = usd === undefined ? (row.usdcDerived ? null : usdSummary) : usd[0]?.price;
  const a = atlas === undefined ? atlasSummary : atlas[0]?.price;
  const candidates = [positive(u) && positive(rate) ? u / rate : null, positive(a) ? a : null].filter(positive);
  return candidates.length ? (side === "ask" ? Math.min(...candidates) : Math.max(...candidates)) : null;
}
export function estimateCraft(recipe: CraftRecipe, data: CraftSnapshot, market: MarketSnap | null, networkAtlas: number | null = null) {
  const rate = market?.pairQuotes?.atlasUsdc ?? market?.atlas?.usd ?? null;
  const byMint = new Map([...(market?.resources ?? []), ...(market?.ships ?? [])].map(r => [r.mint, r]));
  const missing = new Set<string>();
  function sum(items: CraftRecipe["inputs"], side: "ask" | "bid") {
    let total = 0; let known = true;
    for (const i of items) {
      const amount = quantity(i.amount, data.decimals[i.mint]);
      const price = bookPrice(byMint.get(i.mint), rate, side);
      if (amount === null || price === null) { missing.add(i.mint); known = false; } else total += amount * price;
    }
    return known && Number.isFinite(total) ? total : null;
  }
  const materials = sum(recipe.inputs, "ask");
  const tools = sum(recipe.tools, "ask");
  const buyOutput = recipe.outputs.length ? sum(recipe.outputs, "ask") : null;
  const sellOutput = recipe.outputs.length ? sum(recipe.outputs, "bid") : null;
  let fee: number | null = null;
  if (!recipe.feeRecipient || recipe.feeAmount === "0") fee = 0;
  else {
    const mint = data.feeMints[recipe.feeRecipient];
    const amount = mint ? quantity(recipe.feeAmount, data.decimals[mint]) : null;
    const price = mint === ATLAS_MINT ? 1 : mint === USDC_MINT ? (positive(rate) ? 1 / rate : null) : bookPrice(byMint.get(mint), rate, "ask");
    if (amount !== null && price !== null) fee = amount * price;
    else missing.add(mint ?? recipe.feeRecipient);
  }
  const subtotal = materials !== null && fee !== null ? materials + fee : null;
  const total = subtotal !== null && networkAtlas !== null && Number.isFinite(networkAtlas) && networkAtlas >= 0 ? subtotal + networkAtlas : null;
  const outputUnits = recipe.outputs.length === 1 ? quantity(recipe.outputs[0].amount, data.decimals[recipe.outputs[0].mint]) : null;
  return { materials, tools, fee, subtotal, total, unit: total !== null && positive(outputUnits) ? total / outputUnits : null, buyOutput, sellOutput, missing: [...missing] };
}
