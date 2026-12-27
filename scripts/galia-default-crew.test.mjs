// Owner 27.12.2026: a guest without a wallet sees the real Crew NFTs of the game, not drawn pictures of the races; every one has a light card.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8"), nft = JSON.parse(read("src/data/crew-nft.json")), roster = JSON.parse(read("mini-sim/assets/crew-roster.json"));
test("the desk and the game have one default Crew, and each has a card under 40 KB in both places", () => {
  assert.deepEqual(nft.map((c) => c.image).sort(), roster.map((c) => c.image).sort(), "run tools/crew-roster/desk.mjs"); assert.equal(new Set(nft.map((c) => c.id)).size, nft.length);
  for (const c of nft) { const n = /\/(\d+)_full/.exec(c.image)[1], r = roster.find((x) => x.image === c.image); assert.deepEqual([c.o, c.c, c.e, c.a, c.n, c.species], [r.o, r.c, r.e, r.a, r.n, r.species]); for (const p of ["public/crew/", "wordpress/galia-desk/app/crew/"]) { const f = new URL("../" + p + n + ".webp", import.meta.url); assert.ok(existsSync(f), p + n); assert.ok(statSync(f).size < 40000); } }
});
test("no part of the built desk asks for app.js: without its version the cache gives the desk of yesterday", () => {
  const dir = new URL("../wordpress/galia-desk/app/", import.meta.url); for (const f of readdirSync(dir).filter((x) => x.endsWith(".js"))) assert.doesNotMatch(readFileSync(new URL(f, dir), "utf8"), /["'`]\.\/app\.js/, f);
});
