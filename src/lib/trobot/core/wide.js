// @ts-nocheck
// Made by tools/site.mjs of ShamanOrWhitch/TRoBot out of core/wide.mjs: do not edit here.
/* eslint-disable */
/* The owner's grid for a wide sideways market (27.12.2026: "ATLAS and POLIS have one strict line in the middle, and it flies
   up and down a very long way; near it small sums on a small per cent, further bigger ones, and at the very limit the
   biggest reserve; we play without stops, it is spot"). Half and half at the middle. Every `step` away from it a part of the
   dear one is given for the cheap one, and at the middle all is taken back. In 2021-2026 one POLIS went between 40 and 160
   ATLAS around 74; docs/LAB.md. shapes: how the parts grow with the distance: "edge" the further the bigger, "even" all the
   same. edge: how many times the price must go from the middle to give all away. cost: what an exchange takes. */
export const WIDE = { edge: 2, steps: [0.03, 0.05, 0.1], shapes: { edge: 1, even: 0 }, cost: 0.01, least: 40, days: 90 };
export const middle = (l) => { const s = [...l].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : null; };
/** The usual price of a coin that may go away for good: the middle of the last 90 finished days, or null while they are few. */
export const usualOf = (days) => days?.length >= WIDE.least ? middle(days.slice(-WIDE.days).map((k) => k.c)) : null;
/** For the pair, that always comes back: the middle of all the days gone, for each day only what was known by then. */
export function middles(prices) { const s = []; return prices.map((c) => { let lo = 0, hi = s.length; while (lo < hi) { const m = lo + hi >> 1; if (s[m] < c) lo = m + 1; else hi = m; } s.splice(lo, 0, c); return s.length >= WIDE.least ? s[s.length >> 1] : null; }); }
export const stepsOf = (step) => count(step);
const count = (step) => Math.max(1, Math.round(Math.log(WIDE.edge) / Math.log(1 + step)));
/** The part of all that is POLIS when `level` steps are taken: above the middle less than a half, below more. */
export function shareAt(level, step = 0.05, shape = "edge") { const n = count(step), steep = WIDE.shapes[shape] ?? 1; let sum = 0, part = 0; for (let k = 1; k <= n; k += 1) { sum += k ** steep; if (k <= Math.abs(level)) part += k ** steep; } return 0.5 - Math.sign(level) * 0.5 * part / sum; }
/** Where the grid stands now, when it stood at `level`: a part is given at each line on the way out, and all of it is taken
    back only at the middle. The nearer to the middle it was taken back, the more came of it, in every layout tried. */
export function levelAt(price, mid, level = 0, step = 0.05) {
  const n = count(step), x = Math.log(price / mid) / Math.log(1 + step), lines = Math.min(n, Math.floor(Math.abs(x) + 1e-9)); if (!x) return 0;
  return x > 0 ? Math.max(level, 0, lines) : -Math.max(-level, 0, lines) || 0;
}
/** The whole ladder for the picture: price of each line, its part of all the money, and whether it is taken. */
export function ladderOf(mid, level = 0, step = 0.05, shape = "edge") { const n = count(step), out = []; for (let k = n; k >= -n; k -= 1) out.push({ k, price: mid * (1 + step) ** k, part: k ? Math.abs(shareAt(k, step, shape) - shareAt(k - Math.sign(k), step, shape)) : 0, taken: k > 0 ? level >= k : k < 0 && level <= k }); return out; }
