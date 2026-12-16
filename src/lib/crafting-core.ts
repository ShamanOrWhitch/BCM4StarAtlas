import { createHash } from "node:crypto";

export const CRAFTING_PROGRAM = "CRAFT2RPXPJWCEix4WpJST3E7NLf79GTqZUL75wngXo5";
export const SAGE_GAME = "GAMEzqJehF8yAnKiTARUuhZMvLvkZVAsCVri5vSfemLr";
export const SAGE_PROGRAM = "SAGE2HAwep459SNq61LHvjxPk4pLPEJLoMETef7f7EE";
export const discriminator = (name: string) => createHash("sha256").update("account:" + name).digest().subarray(0, 8);
export type Ingredient = { mint: string; amount: string };
export type CraftRecipe = {
  address: string; name: string; domain: string; category: string;
  duration: string; minDuration: string; feeAmount: string; feeRecipient: string | null;
  usageCount: string; usageLimit: string;
  inputs: Ingredient[]; tools: Ingredient[]; outputs: Ingredient[];
};
export type CraftSnapshot = {
  at: number; slot: number; domain: string; stale: boolean;
  recipes: CraftRecipe[]; decimals: Record<string, number>;
  feeMints: Record<string, string>; warning?: string;
};
const key = (b: Buffer, offset: number, encode: (b: Buffer) => string) => encode(b.subarray(offset, offset + 32));
export function readRecipe(address: string, b: Buffer, domain: string, encode: (b: Buffer) => string): CraftRecipe | null {
  // Packed Borsh IDL: Recipe fixed header (including discriminator) 223 bytes;
  // trailing RecipeInputsOutputs entries: u64 amount, 32-byte mint.
  if (b.length < 223 || !b.subarray(0, 8).equals(discriminator("Recipe"))) throw new Error("Invalid Recipe header: " + address);
  if (key(b, 9, encode) !== domain || b[153] !== 2) return null;
  const consumables = b[218], tools = b[219], outputs = b[220], total = b.readUInt16LE(221);
  if (total !== consumables + tools + outputs || b.length !== 223 + total * 40) throw new Error("Invalid Recipe length/count: " + address);
  const entries = Array.from({ length: total }, (_, i) => {
    const offset = 223 + i * 40;
    return { amount: b.readBigUInt64LE(offset).toString(), mint: key(b, offset + 8, encode) };
  });
  const feeRecipient = b.subarray(162, 194).every(x => x === 0) ? null : key(b, 162, encode);
  return {
    address, name: b.subarray(121, 153).toString("utf8").replace(/\0+$/, ""),
    domain, category: key(b, 41, encode), duration: b.readBigInt64LE(105).toString(),
    minDuration: b.readBigInt64LE(113).toString(), feeAmount: b.readBigUInt64LE(154).toString(),
    feeRecipient, usageCount: b.readBigUInt64LE(194).toString(), usageLimit: b.readBigUInt64LE(202).toString(),
    inputs: entries.slice(0, consumables), tools: entries.slice(consumables, consumables + tools),
    outputs: entries.slice(consumables + tools),
  };
}
export function gameCraftingDomain(b: Buffer, encode: (b: Buffer) => string) {
  // Game discriminator + version + updateId + profile + gameState +
  // six Points categories (65 bytes each) + Cargo statsDefinition.
  if (b.length < 535 || !b.subarray(0, 8).equals(discriminator("Game"))) throw new Error("Invalid SAGE Game account");
  return key(b, 503, encode);
}
export function displayAmount(raw: string, decimals: number | undefined): string {
  if (decimals === undefined) return raw + " (raw)";
  const digits = BigInt(raw).toString().padStart(decimals + 1, "0");
  if (!decimals) return digits;
  return digits.slice(0, -decimals) + (("." + digits.slice(-decimals)).replace(/0+$/, "").replace(/\.$/, ""));
}
