import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const source = readFileSync(new URL("../src/lib/market-order-book.ts", import.meta.url), "utf8");
const { readMarketOrderBook } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(source)).toString("base64"));

const mint = Buffer.alloc(32, 1);
const asset = Buffer.alloc(32, 2);
const key = asset.toString("hex");
const book = (rows, decimals = 0) => readMarketOrderBook(rows, mint.toString("hex"), decimals, bytes => Buffer.from(bytes).toString("hex"));
function row(price, qty, side = 1, length = 201, quote = mint, token = asset) {
  const data = Buffer.alloc(201);
  quote.copy(data, 0); token.copy(data, 32); data[128] = side;
  data.writeBigUInt64LE(price, 129); data.writeBigUInt64LE(qty, 145);
  return { account: { data: length > 201 ? Buffer.concat([data, Buffer.alloc(length - 201)]) : data.subarray(0, length) } };
}
test("exact u64 ask/bid ranking even when Number prices collapse", () => {
  const high = (1n << 64n) - 1n;
  const result = book([row(high, 11n), row(high - 1n, 22n), row(high - 1n, 33n, 0), row(high, 44n, 0)]).get(key);
  assert.deepEqual(result.asks.map(x => x.qty), [22, 11]);
  assert.deepEqual(result.bids.map(x => x.qty), [44, 33]);
  assert.equal(result.askQty, 22);
  assert.ok(Number.isFinite(result.ask));
});
test("reject malformed sizes, wrong quote, invalid side and zero values", () => {
  const result = book([row(1n, 1n, 1, 152), row(1n, 1n, 1, 153), row(1n, 1n, 1, 200), row(1n, 1n, 1, 202), row(1n, 1n, 1, 201, asset), row(1n, 1n, 2), row(0n, 1n), row(1n, 0n)]);
  assert.equal(result.size, 0);
});
test("normal decimals, two assets, stable ties and eight levels per side", () => {
  const other = Buffer.alloc(32, 3);
  const result = book([row(200n, 3n), row(200n, 4n), ...Array.from({ length: 10 }, (_, i) => row(BigInt(300 + i), 1n)), ...Array.from({ length: 10 }, (_, i) => row(BigInt(100 + i), 2n, 0)), row(500n, 1n, 1, 201, mint, other)], 2);
  const first = result.get(key);
  assert.equal(first.ask, 2); assert.equal(first.bid, 1.09); assert.equal(first.askQty, 3);
  assert.deepEqual(first.asks.slice(0, 2).map(x => x.qty), [3, 4]);
  assert.equal(first.asks.length, 8); assert.equal(first.bids.length, 8);
  assert.equal(result.get(other.toString("hex")).ask, 5);
});
