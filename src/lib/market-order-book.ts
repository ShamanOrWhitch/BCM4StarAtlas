import type { BookLevel } from "./desk-types";

export type BookSide = { ask: number | null; bid: number | null; askQty: number; asks: BookLevel[]; bids: BookLevel[] };
type RawLevel = { price: bigint; qty: bigint };

// Keep order comparison exact until the existing numeric display boundary.
export function readMarketOrderBook(
  rows: ReadonlyArray<{ account: { data: Uint8Array } }>,
  mintHex: string,
  decimals: number,
  assetKey: (bytes: Uint8Array) => string,
): Map<string, BookSide> {
  const bags = new Map<string, { asks: RawLevel[]; bids: RawLevel[] }>();
  const scale = 10 ** decimals;
  for (const row of rows) {
    const raw = Buffer.from(row.account.data);
    if (raw.length !== 201 || raw.subarray(0, 32).toString("hex") !== mintHex) continue;
    const side = raw[128];
    if (side !== 0 && side !== 1) continue;
    const price = raw.readBigUInt64LE(129);
    const qty = raw.readBigUInt64LE(145);
    if (price === 0n || qty === 0n) continue;
    const asset = assetKey(raw.subarray(32, 64));
    let bag = bags.get(asset);
    if (!bag) {
      bag = { asks: [], bids: [] };
      bags.set(asset, bag);
    }
    (side === 1 ? bag.asks : bag.bids).push({ price, qty });
  }
  const compare = (a: RawLevel, b: RawLevel) => a.price < b.price ? -1 : a.price > b.price ? 1 : 0;
  const display = (level: RawLevel): BookLevel => ({ price: Number(level.price) / scale, qty: Number(level.qty) });
  const book = new Map<string, BookSide>();
  for (const [asset, bag] of bags) {
    const asks = bag.asks.sort(compare).slice(0, 8).map(display);
    const bids = bag.bids.sort((a, b) => compare(b, a)).slice(0, 8).map(display);
    book.set(asset, { ask: asks[0]?.price ?? null, bid: bids[0]?.price ?? null, askQty: asks[0]?.qty ?? 0, asks, bids });
  }
  return book;
}
