import type { MarketSnap } from "./desk-types";

/**
 * The last picture of the market kept in this browser. Prices of ships and resources move rarely (owner 28.12.2026: "один раз за запуск снять
 * параметры, постоянно чекать не нужно"): it is shown at once, one fresh picture is taken when the page opens, and later only by the button.
 */
const KEY = "galia-market-snap:v1";

export function keptMarket(): MarketSnap | null {
  try {
    const snap = JSON.parse(localStorage.getItem(KEY) ?? "null") as MarketSnap | null;
    return snap && Array.isArray(snap.resources) && snap.resources.length && Array.isArray(snap.ships) ? { ...snap, marketShips: snap.marketShips ?? [], tape: snap.tape ?? [] } : null;
  } catch {
    return null;
  }
}

export function keepMarket(snap: MarketSnap): void {
  if (!snap.resources.length) return;
  try {
    // The candles are asked for apart and would only fill the memory.
    localStorage.setItem(KEY, JSON.stringify({ ...snap, candles: [], pairCandles: [], polisUsdcCandles: [], solAtlasCandles: [], solPolisCandles: [] }));
  } catch {
    /* no room: the next visit asks again */
  }
}
