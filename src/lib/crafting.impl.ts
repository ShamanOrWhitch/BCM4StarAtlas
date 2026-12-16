import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { Connection, PublicKey } from "@solana/web3.js";
import { CRAFTING_PROGRAM, SAGE_GAME, SAGE_PROGRAM, discriminator, gameCraftingDomain, readRecipe, completeCraftSnapshot, type CraftSnapshot } from "./crafting-core";
const endpoints = ["https://solana-rpc.publicnode.com", "https://api.mainnet-beta.solana.com"];
const program = new PublicKey(CRAFTING_PROGRAM);
const tokenPrograms = new Set(["TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"]);
const encode = (b: Buffer) => new PublicKey(b).toBase58();
let cache: CraftSnapshot | undefined;
let pending: Promise<CraftSnapshot> | undefined;
const TTL = 10 * 60_000;
const diskDir = join(process.cwd(), "data");
const diskPath = join(diskDir, "starbased-recipes-cache.json");
let diskRead=false;
function restoreCache(){
  if(diskRead)return;diskRead=true;
  try{const value:unknown=JSON.parse(readFileSync(diskPath,"utf8"));if(completeCraftSnapshot(value))cache={...value,stale:true};}catch{/* no valid cache */}
}
function persistCache(value:CraftSnapshot){
  try{mkdirSync(diskDir,{recursive:true});const tmp=diskPath+"."+process.pid+".tmp";writeFileSync(tmp,JSON.stringify(value));renameSync(tmp,diskPath);}catch{/* memory cache remains */}
}
async function readSnapshot(endpoint: string): Promise<CraftSnapshot> {
  const rpc = new Connection(endpoint, { commitment: "confirmed", disableRetryOnRateLimit: true, fetch: (url, init) => fetch(url, { ...init, signal: AbortSignal.timeout(20000) }) });
  const game = await rpc.getAccountInfo(new PublicKey(SAGE_GAME));
  if (!game || game.owner.toBase58() !== SAGE_PROGRAM) throw new Error("SAGE Game unavailable");
  const domain = gameCraftingDomain(game.data, encode);
  const result = await rpc.getProgramAccounts(program, { commitment: "confirmed", withContext: true, filters: [
    { memcmp: { offset: 0, bytes: encodeDisc(discriminator("Recipe")) } },
    { memcmp: { offset: 9, bytes: domain } },
    { memcmp: { offset: 153, bytes: "3" } },
  ] });
  const recipes = result.value.map(row => {
    if (!row.account.owner.equals(program)) throw new Error("Unexpected owner");
    return readRecipe(row.pubkey.toBase58(), row.account.data, domain, encode);
  }).filter((r): r is NonNullable<typeof r> => r !== null);
  if (!recipes.length || recipes.length !== result.value.length) throw new Error("Empty or inconsistent Starbased recipe response");
  const decimals: Record<string, number> = {};
  const feeMints: Record<string, string> = {};
  const mints = new Set(recipes.flatMap(r => [...r.inputs, ...r.tools, ...r.outputs].map(i => i.mint)));
  const fees = [...new Set(recipes.flatMap(r => r.feeRecipient ? [r.feeRecipient] : []))];
  async function batches(keys: string[], visit: (key: string, data: Buffer) => void) {
    for (let i = 0; i < keys.length; i += 100) {
      const part = keys.slice(i, i + 100);
      const accounts = await rpc.getMultipleAccountsInfo(part.map(k => new PublicKey(k)));
      accounts.forEach((a, j) => { if (a && tokenPrograms.has(a.owner.toBase58())) visit(part[j], a.data); });
    }
  }
  await batches(fees, (key, b) => { if (b.length >= 165) { const mint = encode(b.subarray(0, 32)); feeMints[key] = mint; mints.add(mint); } });
  await batches([...mints], (key, b) => { if (b.length >= 82 && b[45] === 1) decimals[key] = b[44]; });
  recipes.sort((a,b) => a.name.localeCompare(b.name) || a.address.localeCompare(b.address));
  return { at: Date.now(), slot: result.context.slot, domain, stale: false, recipes, decimals, feeMints };
}
// Base58 for 8-byte account discriminator (PublicKey requires 32 bytes).
function encodeDisc(bytes: Buffer): string {
  const alphabet = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  let n = BigInt("0x" + bytes.toString("hex")), out = "";
  while (n > 0n) { out = alphabet[Number(n % 58n)] + out; n /= 58n; }
  for (const b of bytes) { if (b !== 0) break; out = "1" + out; }
  return out;
}
export async function loadCraftingSnapshot(): Promise<CraftSnapshot> {
  restoreCache();
  if (cache && !cache.stale && Date.now() - cache.at < TTL) return cache;
  if (pending) return pending;
  pending = (async () => {
    for (const endpoint of endpoints) {
      try { const next=await readSnapshot(endpoint); if(!completeCraftSnapshot(next))throw new Error("Incomplete recipe metadata"); cache=next; persistCache(next); return cache; } catch { /* try alternate read-only RPC */ }
    }
    if (cache) return { ...cache, stale: true, warning: "RPC недоступен; показан предыдущий снимок" };
    throw new Error("Не удалось прочитать рецепты SAGE Mainnet. Данные не подменены.");
  })();
  try { return await pending; } finally { pending = undefined; }
}

export async function loadCraftHoldings(owner: string): Promise<import("./crafting-holdings").CraftHoldings> {
  const { accumulateHoldings } = await import("./crafting-holdings");
  const publicKey = new PublicKey(owner);
  for (const endpoint of endpoints) {
    try {
      const rpc = new Connection(endpoint, {commitment:"confirmed", disableRetryOnRateLimit:true, fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(20000)})});
      const replies = await Promise.all([...tokenPrograms].map(id=>rpc.getParsedTokenAccountsByOwner(publicKey,{programId:new PublicKey(id)})));
      const rows = replies.flatMap(reply=>reply.value.map(row=>{
        const data = row.account.data;
        if (!("parsed" in data) || !tokenPrograms.has(row.account.owner.toBase58())) throw new Error("Unparsed token account");
        const info = data.parsed?.info;
        if (typeof info?.mint !== "string" || typeof info?.tokenAmount?.amount !== "string" || info.owner !== owner) throw new Error("Incomplete token account");
        return {mint:info.mint,amount:info.tokenAmount.amount};
      }));
      return {owner,at:Date.now(),amounts:accumulateHoldings(rows)};
    } catch { /* both token program queries must succeed; try alternate RPC */ }
  }
  throw new Error("Баланс SPL / Token-2022 недоступен; остатки неизвестны.");
}
