import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// BUG-070: a standing player gave mobs a tick every 150 ms (~7 cells/s) — unplayable for a human, unseen by the
// tick-by-tick critic bot. The idle world tick must leave a human time to think.
const src = readFileSync(new URL("../mini-sim/first-planet/src/game/supaflex/input.ts", import.meta.url), "utf8");
const repeat = Object.fromEntries([...src.match(/export const REPEAT = \{([^}]*)\}/)[1].matchAll(/(\w+):\s*(\d+)/g)].map((m) => [m[1], +m[2]]));

test("mobs move at most ~2 cells a second while the player stands still", () => {
  assert.ok(repeat.wait >= 450, `idle tick ${repeat.wait} ms`);
});

test("a held direction still answers quickly", () => {
  assert.ok(repeat.delay <= 200 && repeat.every <= 130, JSON.stringify(repeat));
});
