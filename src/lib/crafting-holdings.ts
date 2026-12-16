import type { CraftRecipe, CraftSnapshot } from "./crafting-core";

export type CraftHoldings = { owner: string; at: number; amounts: Record<string, string> };
export function accumulateHoldings(rows: {mint: string; amount: string}[]): Record<string, string> {
  const totals = new Map<string,bigint>();
  for (const row of rows) {
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(row.mint) || !/^\d+$/.test(row.amount)) throw new Error("Invalid token balance");
    totals.set(row.mint,(totals.get(row.mint) ?? 0n)+BigInt(row.amount));
  }
  return Object.fromEntries([...totals].map(([mint,n])=>[mint,n.toString()]));
}
export function craftNeeds(recipe: CraftRecipe, data: CraftSnapshot, holdings: CraftHoldings | null) {
  const totals = new Map<string,bigint>();
  const add = (mint: string, amount: string) => totals.set(mint,(totals.get(mint) ?? 0n)+BigInt(amount));
  for (const i of [...recipe.inputs,...recipe.tools]) add(i.mint,i.amount);
  let feeUnknown = false;
  if (recipe.feeRecipient && BigInt(recipe.feeAmount)>0n) {
    const mint = data.feeMints[recipe.feeRecipient];
    if (mint) add(mint,recipe.feeAmount); else feeUnknown = true;
  }
  const rows = [...totals].map(([mint,required])=>{
    const owned = holdings ? BigInt(holdings.amounts[mint] ?? "0") : null;
    return {mint, required:required.toString(), owned:owned?.toString() ?? null, deficit:owned===null?null:(required>owned?required-owned:0n).toString()};
  });
  return {rows, feeUnknown, ready:holdings===null || feeUnknown ? null : rows.every(r=>r.deficit==="0")};
}
