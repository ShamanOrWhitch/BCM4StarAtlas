import type { PairCandle } from "./couple.js";
export const MINTS: { POLIS: string; ATLAS: string };
export function pairCandles(old?: PairCandle[], now?: number): Promise<PairCandle[]>;
