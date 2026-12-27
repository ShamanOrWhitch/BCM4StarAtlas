// @ts-nocheck
// Made by tools/site.mjs of ShamanOrWhitch/TRoBot out of core/pair.mjs: do not edit here.
/* eslint-disable */
/* ATLAS and POLIS against each other, for the time machine. Bybit does not trade them, so the prices come from the open
   archive of DefiLlama, every four hours since September 2021. The account of this pair is kept in ATLAS. */
export const PAIR = "POLISATLAS", MINTS = { POLIS: "poLisWXnNRwC6oBu1vHiuKQzFjGL4XDSu4g9qjz9qVk", ATLAS: "ATLASXmbPQxBUYbxPsV97usA3fPQYEqzQBUHgiFCUsXx" };
const BASE = 9e5, H4 = 144e5, BORN = Date.UTC(2021, 8, 8);
// toll: what an exchange over the small pools takes on top of the usual fee.
export const RULES = { tick: 0.001, qtyStep: 0.0001, minWorth: 0.1, toll: 0.009 };
export const isPair = (s) => s === PAIR;
/** Prices of one coin: Map(number of the four hours -> dollars). */
export async function prices(mint, from, to, net = globalThis.fetch) {
  const out = new Map(), jobs = []; for (let t = from; t < to; t += 400 * H4) jobs.push(t);
  const one = async () => { for (let t; (t = jobs.shift()) !== undefined;) { const url = `https://coins.llama.fi/chart/solana:${mint}?start=${Math.floor(t / 1000)}&span=${Math.min(400, Math.ceil((to - t) / H4))}&period=4h&searchWidth=2h`; let l; for (let i = 0; ; i += 1) try { const r = await net(url, { signal: AbortSignal.timeout(25000) }); if (!r.ok) throw Error("архив цен не отвечает"); l = Object.values((await r.json()).coins)[0]?.prices || []; break; } catch (e) { if (i >= 3) throw e; await new Promise((ok) => setTimeout(ok, 800 * (i + 1))); } for (const p of l) if (p.price > 0) out.set(Math.round(p.timestamp * 1000 / H4), p.price); } };
  await Promise.all([one(), one(), one()]); return out;
}
/* A price at the moment T is a candle of the quarter that ends at T: so nothing is known before its time. It opens at its
   own price, not at the last one: what was decided at one price is done at the next one, four hours later. A single price
   that leaps away by a third and is back at once is a mistake of the archive, not a trade. */
export function candlesOf(polis, atlas) {
  const l = [...polis].filter(([k]) => atlas.has(k)).map(([k, p]) => [k, p / atlas.get(k)]).sort((a, b) => a[0] - b[0]), far = (x, y) => Math.abs(Math.log(x / y)) > 0.29, clean = l.filter((x, i) => !(i && i < l.length - 1 && far(x[1], l[i - 1][1]) && far(x[1], l[i + 1][1]) && !far(l[i - 1][1], l[i + 1][1])));
  return clean.map(([k, c]) => ({ t: k * H4 - BASE, o: c, h: c, l: c, c, v: atlas.get(k) }));   // v: dollars for one ATLAS then
}
/** For the picture only: each candle begins where the last one ended. */
export const drawn = (l) => l.map((k, i) => { const o = i ? l[i - 1].c : k.o; return { ...k, o, h: Math.max(k.h, o), l: Math.min(k.l, o), v: 0 }; });
export async function pairCandles(old = [], now = Date.now(), net) { if (!(old[0]?.v > 0)) old = []; const from = old.length ? old.at(-1).t + BASE : BORN, [p, a] = await Promise.all([prices(MINTS.POLIS, from, now, net), prices(MINTS.ATLAS, from, now, net)]), last = old.at(-1)?.t || 0; return [...old, ...candlesOf(p, a).filter((k) => k.t > last && k.t + BASE <= now)]; }
export const isSymbol = (s) => typeof s === "string" && (/^[A-Z0-9]{1,20}USDT$/.test(s) || s === PAIR);
