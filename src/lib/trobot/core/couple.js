// @ts-nocheck
// Made by tools/site.mjs of ShamanOrWhitch/TRoBot out of core/couple.mjs: do not edit here.
/* eslint-disable */
import { read } from "./figures.js";
import { WIDE, levelAt, middle, middles, shareAt, stepsOf } from "./wide.js";
/* The purse of the pair: POLIS, ATLAS and USDC, nothing borrowed and nothing stopped. The owner puts in dollars, and it
   is told at once how many tokens that was. Everything has its own name (27.12.2026: "what comes from where and what is it
   called; all the counting means nothing until we sort these numbers out"):
   coins, usd - what lies in the purse now, tokens and USDC; only what lies there changes with the price.
   trips - each stay in the tokens, from the day they were bought for USDC to the day they were sold for USDC: the money at
   its end is the money at the beginning of the next one, so the whole sum can be followed by hand.
   What an exchange takes: cost - the fee of the pool and the way to the next price; and only when it is asked for: pool - how much money stands in the
   pools on each side, a big sum pushes the price away from itself; net - the fee of Solana, in dollars. */
export const COUPLE = { cost: 0.01, band: 0.05, pool: 50000, net: 0.001, least: 0.5 };
export const both = (P, A) => Math.sqrt(P * A);
/** Do both grow, both fall, or neither (then as it was)? last: the last finished day, mean: of the days before. */
export const mood = (last, mean, was) => !(mean > 0) ? was : last < mean * (1 - COUPLE.band) ? false : last > mean * (1 + COUPLE.band) ? true : was;
/** What is left of a sum in dollars after an exchange. */
export const paid = (sum, thin = false, cost = COUPLE.cost) => thin ? Math.max(0, sum * (1 - cost) * COUPLE.pool / (COUPLE.pool + sum) - COUPLE.net) : sum * (1 - cost);
/* The ways of the pair. Each says only what part of the tokens should be POLIS, 0.5 is half and half; whether to sit in
   USDC at all is another question, see mood(). They look at the price of POLIS in ATLAS. There is no volume in this history,
   so the strong buyer cannot be seen in it. k: what is known by now, s: what the way itself remembers. */
/* The owner's observation (27.12.2026): "it goes strictly one way up to its limit, then turns round and goes back". True, but
   who joins on the way loses: a turn is seen too late (docs/LAB.md). At the limit it is known. LIMIT: how many times the
   price must leave the middle of all the years; there all goes into the one left behind, until the middle. */
export const LIMIT = 1.3;
export function atLimit(price, mid, s) { if (!price || !mid) return s.side || 0; if (price >= mid * LIMIT) s.side = -1; else if (price <= mid / LIMIT) s.side = 1; else if (s.side > 0 && price >= mid || s.side < 0 && price <= mid) s.side = 0; return s.side || 0; }
export const WAYS = {
  // null: nothing is changed.
  hold: () => null, limit: (k, s) => 0.5 + 0.5 * atLimit(k.day, k.mid, s),
  // The autopilot: the grid inside, everything at the limit.
  auto: (k, s, c) => { const side = atLimit(k.day, k.mid, s), grid = WAYS.wide(k, s.grid ||= {}, c); return side ? 0.5 + 0.5 * side : grid; },
  // The one middle of all the years; what was given is taken back only there.
  wide: (k, s, c) => { if (!k.mid) return 0.5; s.level = levelAt(k.ratio, k.mid, s.level || 0, c.step); return shareAt(s.level, c.step, c.shape); },
  // The middle of the last 90 days, there and back at every line.
  range: (k, s, c) => { if (!k.near) return 0.5; const n = stepsOf(c.step), x = Math.log(k.ratio / k.near) / Math.log(1 + c.step); if (Math.abs(x - (s.level || 0)) >= 1) s.level = Math.max(-n, Math.min(n, Math.trunc(x))); return shareAt(s.level || 0, c.step, c.shape); },
  // The small swings: the middle of the last forty days, five lines to each side, there and back.
  swing: (k, s, c) => { if (!k.close) return 0.5; const x = Math.log(k.ratio / k.close) / Math.log(1 + c.step); if (Math.abs(x - (s.level || 0)) >= 1) s.level = Math.max(-5, Math.min(5, Math.trunc(x))); return 0.5 - 0.1 * (s.level || 0); },
  // POLIS grows against ATLAS: all in POLIS. It falls: all in ATLAS.
  up: (k, s) => { if (k.slow) s.side = k.day > k.slow * 1.02 ? 1 : k.day < k.slow * 0.98 ? 0 : s.side || 0; return s.side ? 1 : 0.5; },
  down: (k, s) => { if (k.slow) s.side = k.day < k.slow * 0.98 ? 1 : k.day > k.slow * 1.02 ? 0 : s.side || 0; return s.side ? 0 : 0.5; },
  contra: (k, s) => { if (k.rsi !== null) { if (k.rsi > 70) s.side = -1; else if (k.rsi < 30) s.side = 1; else if (s.side > 0 && k.rsi >= 50 || s.side < 0 && k.rsi <= 50) s.side = 0; } return 0.5 + 0.5 * (s.side || 0); },
  break: (k, s) => { if (k.high) { if (k.day > k.high) s.side = 1; else if (k.day < k.low) s.side = -1; else if (s.side > 0 && k.day < k.floor || s.side < 0 && k.day > k.roof) s.side = 0; } return 0.5 + 0.5 * (s.side || 0); },
  // A figure on the days of the pair: twenty days with it.
  figure: (k, s) => { if (k.figure && s.seen !== k.n) { s.seen = k.n; s.side = k.figure; } if (s.side && k.n - s.seen > 20) s.side = 0; return 0.5 + 0.5 * (s.side || 0); },
  // One of them leaps away by 15% in a day: the beaten one is taken, until half of the way is back or three days are over.
  knife: (k, s) => { const x = k.before ? Math.log(k.ratio / k.before) : 0; if (!s.side && Math.abs(x) > 0.15) Object.assign(s, { side: -Math.sign(x), goal: Math.sqrt(k.ratio * k.before), until: k.n + 3 }); else if (s.side && (s.side > 0 ? k.ratio >= s.goal : k.ratio <= s.goal) || s.side && k.n > s.until) s.side = 0; return 0.5 + 0.5 * (s.side || 0); }
};
/** The least exchange, as a part of all the tokens, that goes with the step of the grid. */
export const leastPart = (step) => step >= 0.08 ? 0.08 : step >= 0.04 ? 0.02 : 0.01;
/* The channel (the owner, 28.12.2026: "the four-hour candles show how wide our channel is, and by them one can trade for the next day
   with some part of the money"). It lies over any way: a part of the purse goes by the channel of the last `bars` four-hour candles,
   POLIS is taken at its floor and given at its roof, the rest goes as before. Four candles are too narrow: the price stays in them for
   a whole day 9 times of a hundred, in a week's channel 65 (docs/LAB.md). A channel that does not pay for the exchanges is passed over. */
export const CANAL = { parts: [0, 0.1, 0.2, 0.3, 0.5], bars: [4, 12, 24, 42, 84], edge: 0.1 };
export function canalAt(k, s, c) {
  const line = k.canal?.(c.bars || 42); if (!line || !(k.ratio > 0)) return s.canal ?? 0.5; const [low, high] = line, fee = c.fee ?? 0.003;
  if (high / low - 1 > 4 * fee + 0.01) { const at = (k.ratio - low) / (high - low); if (at <= CANAL.edge) s.canal = 1; else if (at >= 1 - CANAL.edge) s.canal = 0; } return s.canal ?? 0.5;
}
/** What part of the tokens should be POLIS: by the way, and by the channel when a part of the purse is given to it. null: nothing is changed. */
export function shareOf(k, own, c) { const main = (WAYS[c.mode] || WAYS.hold)(k, own, c), part = c.canal || 0; return part > 0 ? (main ?? 0.5) * (1 - part) + canalAt(k, own, c) * part : main; }
/** How wide the channel of so many candles usually is, and how often of a hundred the price stayed in it the whole day after, or was in it a day later. */
export function canalOdds(C, bars, days = 365) {
  if (!C.length) return null;
  const from = C.at(-1).t - days * 864e5, wide = []; let all = 0, stay = 0, inside = 0; for (let i = bars; i + 6 <= C.length; i += 1) { if (C[i].t < from) continue; let low = Infinity, high = 0; for (let j = i - bars; j < i; j += 1) { const x = C[j].c; if (x < low) low = x; if (x > high) high = x; } const next = C.slice(i, i + 6).map((k) => k.c); all += 1; wide.push(high / low - 1); if (next.every((x) => x >= low && x <= high)) stay += 1; if (next[5] >= low && next[5] <= high) inside += 1; }
  return all ? { wide: wide.sort((a, b) => a - b)[wide.length >> 1], stay: stay / all, inside: inside / all, all } : null;
}
/** The two lines beyond which the store is used: from the middle, or the owner's own. */
export const linesOf = (mid, c) => c.line > 1 ? mid ? [mid / c.line, mid * c.line] : [0, 0] : [c.low, c.high];
export class Couple {
  constructor(saved) { Object.assign(this, { dollars: 0, from: null, coins: [0, 0], usd: 0, own: {}, share: 0.5, inside: true, day: 0, spent: 0, swaps: 0, exits: 0, deals: [], trips: [], track: [], price: null, box: 0, pays: [], base: null, store: [0, 0], puts: [], out: null }, saved); }
  get begun() { return !!this.from; }
  // Both tokens are put in. even: what is more of one is exchanged at once for the other, so that they are equal in dollars.
  begin(t, P, A, { atlas = 0, polis = 0, even = true, thin = false, fee }) {
    this.thin = thin; this.fee = fee ?? COUPLE.cost; const least = thin ? COUPLE.least : 0;
    const dollars = atlas * A + polis * P, more = (polis * P - atlas * A) / 2, sum = Math.abs(more); this.dollars = dollars; this.price = [P, A]; this.coins = [polis, atlas];
    if (even && sum > least) this.coins = more > 0 ? [polis - sum / P, atlas + paid(sum, thin, this.fee) / A] : [polis + paid(sum, thin, this.fee) / P, atlas - sum / A];
    this.share = this.coins[0] * P / this.worth(); if (even) this.share = 0.5; this.spent = dollars - this.worth(); this.from = { t, P, A, atlas, polis, even, coins: [...this.coins] };
    this.trips.push({ t, P, A, money: dollars, coins: [...this.coins], swaps: 0 }); this.mark(t);
  }
  worth(P = this.price?.[0], A = this.price?.[1]) { return this.coins[0] * P + this.coins[1] * A + this.usd; }
  /** The store of the harvest, and all that is still in tokens or works. */
  get kept() { return this.price ? this.store[0] * this.price[0] + this.store[1] * this.price[1] : 0; }
  get total() { return this.worth() + this.kept; }
  // What would be if the tokens that were put in had not been touched at all.
  hold(P = this.price[0], A = this.price[1]) { return this.from.polis * P + this.from.atlas * A; }
  mark(t) { this.track.push([t, this.total, this.hold(), this.usd > this.worth() / 2 ? 1 : 0, this.from.coins[0] * this.price[0] + this.from.coins[1] * this.price[1], this.box]); if (this.track.length > 2600) this.track = this.track.filter((_, i) => i % 2 === 0); }
  /** What the exchanges have brought: what it is worth now against the tokens it began with, at the prices of now. So a fall
      of the dollar price is not a loss here, and a rise of it is not a gain. */
  get farmed() { const b = this.base || this.from.coins; return this.worth() - b[0] * this.price[0] - b[1] * this.price[1]; }
  /** So many dollars leave the work for the savings box: the same part of everything that lies in the purse. */
  pay(t, sum, thin = false) {
    const [P, A] = this.price, all = this.worth(), f = Math.min(1, sum / all); if (!(f > 0)) return 0; const usd = this.usd * f, coins = this.coins.map((x) => x * f), got = usd + [coins[0] * P, coins[1] * A].filter((x) => x > 0).reduce((a, x) => a + paid(x, thin, this.fee), 0);
    this.usd -= usd; this.coins = this.coins.map((x, i) => x - coins[i]); this.box += got; this.spent += all * f - got; const trip = this.trips.at(-1); trip.taken = (trip.taken || 0) + all * f; this.pays.push({ t, sum: got, at: all }); this.note({ t, kind: "pay", sum: got, coins, price: P / A }); return got;
  }
  /** So many dollars of the tokens go into the store as they are: no exchange, no fee. */
  lay(sum) { const [P, A] = this.price, have = this.coins[0] * P + this.coins[1] * A, f = have > 0 ? Math.min(1, sum / have) : 0; if (!(f > 0)) return; this.store = this.store.map((x, i) => x + this.coins[i] * f); this.coins = this.coins.map((x) => x * (1 - f)); const trip = this.trips.at(-1); trip.taken = (trip.taken || 0) + have * f; }
  /** The store is thrown into the trading. side: 1 - POLIS is dear and ATLAS cheap, -1 the other way round. */
  put(t, side, swap, thin = false) {
    const cheap = side > 0 ? 1 : 0, dear = 1 - cheap, price = this.price, was = [...this.store]; if (swap && was[dear] > 0) { const sum = was[dear] * price[dear], got = paid(sum, thin, this.fee); this.store[cheap] += got / price[cheap]; this.store[dear] = 0; this.spent += sum - got; }
    const add = this.store[cheap], sum = add * price[cheap]; if (!(sum > 0)) return 0; const empty = !(this.coins[0] + this.coins[1] > 0); this.coins = this.coins.map((x, i) => i === cheap ? x + add : x); this.store[cheap] = 0; if (this.usd || empty) this.base = null; this.rebase();
    this.share = this.coins[0] * price[0] / (this.coins[0] * price[0] + this.coins[1] * price[1]); const trip = this.trips.at(-1); trip.taken = (trip.taken || 0) - sum; const d = { t, side, sum, coins: cheap ? [0, add] : [add, 0], price: price[0] / price[1] }; this.puts.push(d); this.note({ ...d, kind: "put" }); return sum;
  }
  // What was not taken is work now: the next harvest is counted from here.
  rebase() { const now = this.worth(), b = this.base || this.from.coins, was = b[0] * this.price[0] + b[1] * this.price[1]; if (now > 0 && was > 0) this.base = b.map((x) => x * now / was); }
  note(d) { this.deals.push(d); if (this.deals.length > 400) this.deals.shift(); }
  /* One price of the market. k: only what was known before it, see knowledge(). c: { mode, cash, shape, step }. */
  step(t, P, A, k, c) {
    this.price = [P, A]; const thin = this.thin = c.thin === true; this.fee = c.fee ?? COUPLE.cost; const day = Math.floor(t / 864e5), r = P / A, asked = shareOf(k, this.own, c); let share = asked ?? this.share, come = false;
    if (c.cash && c.mode !== "hold" && day !== this.day) {
      const inside = mood(k.last, k.mean, this.inside);
      if (inside !== this.inside) {
        if (!inside) {
          // Only a part is sold: what is left stays in the tokens, so a sudden rise is never missed with everything.
          const away = c.away ?? 1, sold = this.coins.map((x) => x * away), got = sold[0] * P + sold[1] * A, sum = [sold[0] * P, sold[1] * A].filter((x) => x > 0).reduce((a, x) => a + paid(x, thin, this.fee), 0); this.note({ t, kind: "out", sum, coins: sold, price: r });
          this.usd += sum; this.spent += got - sum; this.coins = away === 1 ? [0, 0] : this.coins.map((x) => x * (1 - away)); Object.assign(this.trips.at(-1), { end: t, P2: P, A2: A, sold, result: this.worth() });
        } else {
          const all = this.usd, money = this.worth(), kept = this.coins[0] + this.coins[1] > 0; if (kept) share = this.share; const part = [all * share, all * (1 - share)], got = part.map((x) => x > 0 ? paid(x, thin, this.fee) : 0); this.coins = [this.coins[0] + got[0] / P, this.coins[1] + got[1] / A]; this.spent += all - got[0] - got[1]; this.usd = 0; this.share = share; come = !kept; share = asked ?? share;
          this.trips.push({ t, P, A, money, coins: [...this.coins], swaps: 0 }); this.note({ t, kind: "in", sum: all, coins: [...this.coins], price: r });
        }
        this.inside = inside; this.exits += 1;
      }
    }
    if (this.coins[0] + this.coins[1] > 0 && !come && (c.least ? Math.abs(share - this.coins[0] * P / (this.coins[0] * P + this.coins[1] * A)) >= c.least : Math.abs(share - this.share) > 0.004)) {
      const has = this.coins[0] * P, all = has + this.coins[1] * A, move = share * all - has, sum = Math.min(Math.abs(move), move > 0 ? this.coins[1] * A : has);
      // An exchange that is smaller than what it costs is not made.
      if (sum > (thin ? COUPLE.least : 0)) {
        const got = paid(sum, thin, this.fee), was = this.coins; this.coins = move > 0 ? [was[0] + got / P, Math.max(0, was[1] - sum / A)] : [Math.max(0, was[0] - sum / P), was[1] + got / A];
        this.spent += sum - got; this.swaps += 1; this.trips.at(-1).swaps += 1; this.share = share; this.note({ t, kind: move > 0 ? "buy" : "sell", sum, coins: move > 0 ? [got / P, sum / A] : [sum / P, got / A], price: r });
      }
    }
    // The control sum is reached: it is done at this very price, or at the first one after a jump.
    if (c.take === "coins") {
      // Beyond its line, by the price known before this one; near the middle it is forgotten.
      if (c.mark > 0 && this.farmed >= c.mark) { this.lay(this.farmed * c.spit); this.rebase(); }
      const [low, high] = linesOf(k.mid, c), beyond = !low ? 0 : k.ratio >= high ? 1 : k.ratio <= low ? -1 : 0, move = Math.log(k.ratio / (k.three || k.ratio)), peak = Math.abs(move) > 0.2, side = beyond || (c.when === "both" && peak && k.mid && Math.sign(move) === Math.sign(k.ratio - k.mid) ? Math.sign(move) : 0); if (!side) this.out = null; else { if (this.out?.side !== side) this.out = { side, ready: false }; if (c.when !== "wait" || peak) this.out.ready = true; const cheap = side > 0 ? 1 : 0; if (this.out.ready && (this.store[cheap] > 0 || c.swap && this.store[1 - cheap] > 0)) this.put(t, side, c.swap, thin); }
    } else if (c.mark > 0 && (!(c.jump > 0) || k.mean > 0 && k.index >= k.mean * (1 + c.jump))) {
      if (c.take === "farm") { const got = this.farmed; if (got >= c.mark) { this.pay(t, got * c.spit, thin); this.rebase(); } } else if (this.worth() >= c.mark) this.pay(t, Math.min(c.give, this.worth()), thin);
    }
    if (day !== this.day) { this.day = day; this.mark(t); }
  }
  save() { const { store, puts, out, fee, base, box, pays, dollars, from, coins, usd, own, share, inside, day, spent, swaps, exits, deals, trips, track, price } = this; return { store, puts, out, fee, base, box, pays, dollars, from, coins, usd, own, share, inside, day, spent, swaps, exits, deals, trips, track, price }; }
  view() {
    if (!this.from) return { dollars: null }; const [P, A] = this.price, now = this.total, hold = this.hold();
    // equal: how many tokens this money would buy now, half and half: they are not in the purse while it waits in USDC.
    return { work: this.worth(), store: this.store, kept: this.kept, puts: this.puts.slice(-200), stored: this.puts.length, farmed: this.farmed, box: this.box, pays: this.pays.slice(-200), paid: this.pays.length, dollars: this.dollars, from: this.from, coins: this.coins, usd: this.usd, inside: this.inside, now, hold, times: now / hold, grown: now / (this.from.coins[0] * P + this.from.coins[1] * A), equal: [now / 2 / P, now / 2 / A], prices: [P, A], spent: this.spent, swaps: this.swaps, exits: this.exits, trips: this.trips, deals: this.deals.slice(-60).reverse() };
  }
}
/** What was known on each day of the pair's candles: c is ATLAS for one POLIS, v is dollars for one ATLAS. */
export function knowledge(candles) {
  const days = [], ratio = [], index = [], began = []; for (const k of candles) { const d = Math.floor((k.t + 9e5) / 864e5), x = both(k.c * k.v, k.v); if (days.at(-1) !== d) { days.push(d); ratio.push(k.c); index.push(x); began.push(k.t); } else { ratio[ratio.length - 1] = k.c; index[index.length - 1] = x; } }
  const add = (l) => { const s = [0]; for (const x of l) s.push(s.at(-1) + x); return (i, n) => i + 1 >= n ? (s[i + 1] - s[i + 1 - n]) / n : null; }, mean = add(index), slow = add(ratio), mids = middles(ratio), at = new Map(days.map((d, i) => [d, i]));
  const near = ratio.map((_, i) => i + 1 >= WIDE.least ? middle(ratio.slice(Math.max(0, i - 89), i + 1)) : null), close = ratio.map((_, i) => i + 1 >= WIDE.least ? middle(ratio.slice(i - 39, i + 1)) : null), edge = (i, n, f) => i >= n ? f(...ratio.slice(i - n, i)) : null;
  const rsi = [null]; let up = 0, down = 0; for (let i = 1; i < ratio.length; i += 1) { const d = ratio[i] - ratio[i - 1], u = Math.max(d, 0), w = Math.max(-d, 0), n = Math.min(i, 14); up = i <= 14 ? up + u / 14 : (up * 13 + u) / 14; down = i <= 14 ? down + w / 14 : (down * 13 + w) / 14; rsi.push(n < 14 ? null : down ? 100 - 100 / (1 + up / down) : 100); }
  // A figure is known on the day it is finished, not before.
  const figures = new Map(); for (const f of read(ratio.map((c, i) => { const o = i ? ratio[i - 1] : c; return { t: days[i], o, h: Math.max(o, c), l: Math.min(o, c), c, v: 0 }; })).figures) if (f.side && f.kind !== "doji") figures.set(f.t, f.side);
  const know = (t, n, i4 = null) => {
    const d = Math.floor(t / 864e5); let i = at.get(d); if (i === undefined) { i = days.length; while (i && days[i - 1] >= d) i -= 1; } i -= 1; const z = i4 === null ? null : candles[i4 - 1], four = i4 === null ? {} : { ratio: z?.c, before: candles[i4 - 7]?.c, three: candles[i4 - 19]?.c,
      // The floor and the roof of the candles before this price; now: the price is of this very minute, so the last candle counts too.
      canal: (n, now = false) => { const end = now ? i4 : i4 - 1; if (end < n) return null; let low = Infinity, high = 0; for (let j = end - n; j < end; j += 1) { const x = candles[j].c; if (x < low) low = x; if (x > high) high = x; } return [low, high]; }, index: z ? both(z.c * z.v, z.v) : null };
    if (i < 0) return { n: 0, mid: null, near: null, close: null, last: null, mean: null, slow: null, rsi: null, high: null, ...four };
    return { n: days[i], mid: mids[i], near: near[i], close: close[i], last: index[i], mean: mean(i, n), day: ratio[i], slow: slow(i, n), rsi: rsi[i], high: edge(i, 20, Math.max), low: edge(i, 20, Math.min), roof: edge(i, 10, Math.max), floor: edge(i, 10, Math.min), figure: figures.get(days[i]) || 0, ...four };
  };
  return Object.assign(know, { days, ratio, mids });
}
/* For the picture, and only from the days that are over by the moment `now`. runs: the straight ways from one turn to the
   next (a turn is seen when the price has gone back by a fifth); signs: the days when a limit was reached. */
export function runsOf({ days, ratio, mids }, now, turn = 0.2) {
  const n = days.findLastIndex((d) => (d + 1) * 864e5 <= now) + 1, runs = [], signs = [], s = {}; let way = 0, from = 0, end = 0, lo = 0, hi = 0, was = 0; const add = (a, b, w, over) => runs.push({ a: days[a] * 864e5, b: days[b] * 864e5, p: ratio[a], q: ratio[b], way: w, over });
  for (let i = 0; i < n; i += 1) {
    const x = ratio[i], side = atLimit(x, mids[i], s); if (side && side !== was) signs.push({ t: (days[i] + 1) * 864e5, side }); was = side;
    if (!way) { if (x < ratio[lo]) lo = i; if (x > ratio[hi]) hi = i; if (x > ratio[lo] * (1 + turn)) [way, from, end] = [1, lo, i]; else if (x < ratio[hi] / (1 + turn)) [way, from, end] = [-1, hi, i]; continue; }
    if (way > 0 ? x >= ratio[end] : x <= ratio[end]) end = i; else if (way > 0 ? x < ratio[end] / (1 + turn) : x > ratio[end] * (1 + turn)) { add(from, end, way, true); from = end; end = i; way = -way; }
  }
  if (way) add(from, end, way, false); const mid = n ? mids[n - 1] : null; return { runs: runs.slice(-60), signs: signs.slice(-60), lines: mid && { mid, high: mid * LIMIT, low: mid / LIMIT } };
}
export const daysOf = (sense) => Math.round(200 * 0.1 ** sense);
/** One candle of the history for the purse: what was decided at the last price is done at this one. */
export function live(w, C, i, knows, c) { const k = C[i], t = k.t + 9e5, A = k.v, P = k.c * A; if (!w.begun) w.begin(t, P, A, c); else w.step(t, P, A, knows(t, daysOf(c.sense), i), c); }
/** All the ways from the same day with the same money, in tokens only and with USDC. */
export function compare(C, knows, from, c) {
  return Object.keys(WAYS).flatMap((mode) => (mode === "hold" ? [false] : [false, true]).map((cash) => { const w = new Couple(); for (let i = 1; i < C.length; i += 1) if (C[i].t + 9e5 > from) live(w, C, i, knows, { ...c, mode, cash, canal: mode === "hold" ? 0 : c.canal }); if (!w.begun) return null; const best = [...w.trips].sort((a, b) => (b.result ?? w.worth()) / b.money - (a.result ?? w.worth()) / a.money)[0], gain = (best.result ?? w.worth()) / best.money; return { mode, cash, start: w.dollars, end: w.total + w.box, stored: w.puts.length, box: w.box, paid: w.pays.length, grown: w.view().grown, times: w.worth() / w.hold(), swaps: w.swaps, trips: w.trips.length, spent: w.spent, best: { t: best.t, end: best.end || null, gain }, rest: w.worth() / Math.max(1, gain) }; })).filter(Boolean);
}
export { WIDE };
