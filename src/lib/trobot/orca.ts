import type { DeskCells } from "@/lib/desk-types";

/**
 * The positions of a wallet in the pools of Orca, read by its public address: nothing is signed, no key is asked.
 * Whoever holds the "empty" NFT of a position holds its money. The same reading as TroBot's core/orca.mjs, for a browser.
 */
export type OrcaPosition = {
  mint: string;
  names: [string, string];
  mints: [string, string];
  rate: number;
  lo: number;
  hi: number;
  price: number;
  works: boolean;
  have: [number, number];
  worth: number | null;
  fee: [number, number] | null;
  feeWorth: number | null;
  week: number;
};

const PROGRAM = "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc";
const RPC = "https://solana-rpc.publicnode.com";
const ORCA = "https://api.orca.so/v2/solana";
const LETTERS = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const BIG = 1n << 128n;
type Bytes = Uint8Array<ArrayBuffer>;

export function decode(text: string): Bytes {
  let n = 0n;
  for (const c of text) {
    const i = LETTERS.indexOf(c);
    if (i < 0) throw new Error("Это не адрес");
    n = n * 58n + BigInt(i);
  }
  const out: number[] = [];
  while (n) {
    out.unshift(Number(n & 255n));
    n >>= 8n;
  }
  for (const c of text) {
    if (c !== "1") break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}
export function encode(bytes: Uint8Array): string {
  let n = 0n;
  let s = "";
  for (const b of bytes) n = n * 256n + BigInt(b);
  while (n) {
    s = LETTERS[Number(n % 58n)] + s;
    n /= 58n;
  }
  for (const b of bytes) {
    if (b) break;
    s = `1${s}`;
  }
  return s;
}

// Is it a point of the curve ed25519? A wallet is one, an account made by a program is not.
const P = (1n << 255n) - 19n;
const mod = (x: bigint) => ((x % P) + P) % P;
function power(base: bigint, e: bigint): bigint {
  let r = 1n;
  for (let b = mod(base); e; e >>= 1n) {
    if (e & 1n) r = (r * b) % P;
    b = (b * b) % P;
  }
  return r;
}
const CURVE = mod(-121665n * power(121666n, P - 2n));
function onCurve(bytes: Uint8Array): boolean {
  let y = 0n;
  for (let i = 31; i >= 0; i -= 1) y = y * 256n + BigInt(bytes[i]);
  y &= (1n << 255n) - 1n;
  if (y >= P) return false;
  const x2 = mod((y * y - 1n) * power(CURVE * y * y + 1n, P - 2n));
  return x2 === 0n || power(x2, (P - 1n) / 2n) === 1n;
}
const letters = (text: string) => new TextEncoder().encode(text);
async function derived(seeds: Uint8Array[]): Promise<string> {
  for (let i = 255; i >= 0; i -= 1) {
    const parts = [...seeds, Uint8Array.of(i), decode(PROGRAM), letters("ProgramDerivedAddress")];
    const all = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) {
      all.set(part, at);
      at += part.length;
    }
    const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", all));
    if (!onCurve(hash)) return encode(hash);
  }
  throw new Error("нет такого адреса");
}
export const positionOf = (mint: string) => derived([letters("position"), decode(mint)]);
const first = (tick: number, step: number) => Math.floor(tick / step / 88) * step * 88;
const ticksOf = (pool: string, tick: number, step: number) => derived([letters("tick_array"), decode(pool), letters(String(first(tick, step)))]);

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const u128 = (b: Uint8Array, o: number) => view(b).getBigUint64(o, true) + (view(b).getBigUint64(o + 8, true) << 64n);
type Raw = { pool: string; mint: string; L: bigint; lo: number; hi: number; was: [bigint, bigint]; owed: [bigint, bigint] };
function readPosition(b: Uint8Array): Raw {
  const v = view(b);
  return { pool: encode(b.subarray(8, 40)), mint: encode(b.subarray(40, 72)), L: u128(b, 72), lo: v.getInt32(88, true), hi: v.getInt32(92, true), was: [u128(b, 96), u128(b, 120)], owed: [v.getBigUint64(112, true), v.getBigUint64(136, true)] };
}
/** What the fees were outside of this tick. The table of 88 ticks is either whole, or only the used ones are written out. */
function outside(b: Uint8Array, tick: number, step: number): [bigint, bigint] | null {
  const i = Math.round((tick - first(tick, step)) / step);
  if (b.length === 9988) return [u128(b, 12 + i * 113 + 33), u128(b, 12 + i * 113 + 49)];
  let o = 60;
  for (let k = 0; k < i; k += 1) o += b[o] ? 113 : 1;
  return b[o] === 1 ? [u128(b, o + 33), u128(b, o + 49)] : null;
}
const minus = (x: bigint, y: bigint) => (x - y + 2n * BIG) % BIG;
function gathered(p: Raw, grown: [bigint, bigint], now: number, low: [bigint, bigint] | null, high: [bigint, bigint] | null): [bigint, bigint] | null {
  if (!low || !high) return null;
  const one = (k: 0 | 1) => {
    const below = now >= p.lo ? low[k] : minus(grown[k], low[k]);
    const above = now < p.hi ? high[k] : minus(grown[k], high[k]);
    return p.owed[k] + ((minus(minus(minus(grown[k], below), above), p.was[k]) * p.L) >> 64n);
  };
  return [one(0), one(1)];
}
function inside(p: Raw, sqrt: number): [number, number] {
  const at = (t: number) => 1.0001 ** (t / 2);
  const s = Math.min(at(p.hi), Math.max(at(p.lo), sqrt));
  const L = Number(p.L);
  return [L * (1 / s - 1 / at(p.hi)), L * (s - at(p.lo))];
}

async function accounts(keys: string[]): Promise<Array<Bytes | null>> {
  if (!keys.length) return [];
  let why = "сеть Solana молчит";
  for (let i = 0; i < 4; i += 1) {
    try {
      const response = await fetch(RPC, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getMultipleAccounts", params: [keys, { encoding: "base64" }] }), signal: AbortSignal.timeout(15_000) });
      const json = (await response.json()) as { result?: { value: Array<{ data: [string, string] } | null> }; error?: { message?: string } };
      if (json.result) return json.result.value.map((x) => (x ? Uint8Array.from(atob(x.data[0]), (c) => c.charCodeAt(0)) : null));
      why = json.error?.message ?? why;
    } catch {
      /* once more */
    }
    await new Promise((ok) => window.setTimeout(ok, 900 * (i + 1)));
  }
  throw new Error(why);
}
type Token = { address: string; symbol: string; decimals: number };
type Pool = { tickSpacing: number; tickCurrentIndex: number; feeGrowthGlobalA: string; feeGrowthGlobalB: string; tokenA: Token; tokenB: Token; sqrtPrice: string; price: string; liquidity: string; feeRate: number; protocolFeeRate: number; stats?: Record<string, { fees?: string } | undefined> };
async function ask<T>(path: string): Promise<T> {
  const response = await fetch(ORCA + path, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error("Orca не отвечает");
  return ((await response.json()) as { data: T }).data;
}

export async function orcaPositions({ cells }: DeskCells): Promise<OrcaPosition[]> {
  const nfts = cells.filter((cell) => cell.decimals === 0 && cell.amount === 1).map((cell) => cell.mint);
  const found: Raw[] = [];
  for (let k = 0; k < nfts.length; k += 100) {
    const places: string[] = [];
    for (const mint of nfts.slice(k, k + 100)) places.push(await positionOf(mint));
    for (const b of await accounts(places)) if (b && b.length >= 216) found.push(readPosition(b));
  }
  const pools = new Map<string, Pool>();
  for (const p of found) if (!pools.has(p.pool)) pools.set(p.pool, await ask<Pool>(`/pools/${p.pool}`));
  const prices = new Map<string, number | null>();
  for (const q of pools.values()) {
    for (const t of [q.tokenA.address, q.tokenB.address]) {
      if (!prices.has(t)) prices.set(t, Number((await ask<{ priceUsdc?: string }>(`/tokens/${t}`).catch(() => null))?.priceUsdc) || null);
    }
  }
  const out: OrcaPosition[] = [];
  for (const p of found) {
    const q = pools.get(p.pool);
    if (!q) continue;
    const step = q.tickSpacing;
    const now = q.tickCurrentIndex;
    const t = await accounts([await ticksOf(p.pool, p.lo, step), await ticksOf(p.pool, p.hi, step)]);
    const fee = gathered(p, [BigInt(q.feeGrowthGlobalA), BigInt(q.feeGrowthGlobalB)], now, t[0] && outside(t[0], p.lo, step), t[1] && outside(t[1], p.hi, step));
    const dec = [10 ** q.tokenA.decimals, 10 ** q.tokenB.decimals];
    const unit = dec[0] / dec[1];
    const own = [prices.get(q.tokenA.address) ?? null, prices.get(q.tokenB.address) ?? null];
    const usd = [own[0] ?? (own[1] === null ? null : own[1] * Number(q.price)), own[1] ?? (own[0] === null ? null : own[0] / Number(q.price))];
    const worth = (x: [number, number]) => (usd[0] === null || usd[1] === null ? null : x[0] * usd[0] + x[1] * usd[1]);
    const raw = inside(p, Number(BigInt(q.sqrtPrice)) / 2 ** 64);
    const have: [number, number] = [raw[0] / dec[0], raw[1] / dec[1]];
    const got: [number, number] | null = fee && [Number(fee[0]) / dec[0], Number(fee[1]) / dec[1]];
    const works = now >= p.lo && now < p.hi;
    const share = works && Number(q.liquidity) ? Math.min(1, Number(p.L) / Number(q.liquidity)) : 0;
    const feeWorth = got && worth(got);
    if (p.L === 0n && !(feeWorth && feeWorth > 0)) continue;
    out.push({ mint: p.mint, names: [q.tokenA.symbol, q.tokenB.symbol], mints: [q.tokenA.address, q.tokenB.address], rate: q.feeRate / 1e4, lo: 1.0001 ** p.lo * unit, hi: 1.0001 ** p.hi * unit, price: Number(q.price), works, have, worth: worth(have), fee: got, feeWorth, week: Number(q.stats?.["7d"]?.fees ?? 0) * (1 - q.protocolFeeRate / 1e4) * share });
  }
  return out.sort((a, b) => (b.worth ?? 0) - (a.worth ?? 0));
}
