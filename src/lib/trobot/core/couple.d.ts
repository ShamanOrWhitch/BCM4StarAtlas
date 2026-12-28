/* The core of TroBot is made in ShamanOrWhitch/TRoBot and put here by its tools/site.mjs: do not edit the .js by hand. */
export type PairCandle = { t: number; o: number; h: number; l: number; c: number; v: number };
export type Knows = ((t: number, n: number, i?: number | null) => unknown) & { days: number[]; ratio: number[]; mids: Array<number | null> };
export type Deal = { t: number; kind: string; sum: number; coins: [number, number]; price: number };
export const LIMIT: number;
export class Couple {
  coins: [number, number];
  deals: Deal[];
  swaps: number;
  spent: number;
  dollars: number;
  price: [number, number];
  from: { t: number; coins: [number, number] } | null;
  get begun(): boolean;
}
export type Conf = Record<string, unknown>;
export function knowledge(candles: PairCandle[]): Knows;
export function live(w: Couple, C: PairCandle[], i: number, knows: Knows, c: Conf): void;
export function compare(C: PairCandle[], knows: Knows, from: number, c: Conf): Array<{ mode: string; cash: boolean; times: number; swaps: number }>;
export const CANAL: { parts: number[]; bars: number[]; edge: number };
export function leastPart(step: number): number;
export type Chance = { wide: number; stay: number; inside: number; all: number };
export function canalOdds(C: PairCandle[], bars: number, days?: number): Chance | null;
export function linesOf(mid: number | null, c: Conf): [number, number];
export function runsOf(knows: Knows, now: number): { lines: { mid: number; high: number; low: number } | null };
