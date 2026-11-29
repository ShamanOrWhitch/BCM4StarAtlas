// Owner 29.11.2026: "главное, чтобы игра следила за памятью RAM; если мало осталось — от самых старых
// потихоньку пусть исчезают из кеша мёртвые GLB". The memory guard reads what the browser tells about memory
// (the JS heap in Chrome/Edge, the device's RAM class) and says how much the game may keep; the faction battle
// fades its oldest wrecks out one by one over that budget and drops wreck models nobody shows any more.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

await import("../mini-sim/assets/js/memory-guard.js").catch(() => null);
const G = globalThis.BCMMemoryGuard;

test("the guard turns low memory into a smaller budget", () => {
  assert.ok(G, "no memory guard on the page");
  const at = (used, limit, deviceMemory) => G.create({ performance: { memory: { usedJSHeapSize: used, jsHeapSizeLimit: limit } }, navigator: { deviceMemory } });
  const roomy = at(200e6, 4000e6, 8);
  const tight = at(3600e6, 4000e6, 8);
  assert.equal(roomy.pressure(), 0, "plenty of memory reads as pressure");
  assert.ok(tight.pressure() > 0.8, `90% of the heap used reads as pressure ${tight.pressure()}`);
  assert.equal(roomy.keep(30), 30);
  assert.ok(tight.keep(30) <= 10 && tight.keep(30) >= 4, `under pressure the guard still keeps ${tight.keep(30)} of 30`);
  // A browser that tells nothing about its heap: a small device is careful anyway.
  const phone = G.create({ performance: {}, navigator: { deviceMemory: 2 } });
  assert.ok(phone.keep(30) < 30, "a 2 GB device keeps as many wrecks as a desktop");
  const unknown = G.create({ performance: {}, navigator: {} });
  assert.equal(unknown.keep(30), 30, "no reading at all must not starve the game");
});

test("the model cache lets the least recently used models go first, never one in use", () => {
  assert.ok(G, "no memory guard on the page");
  const gone = [];
  const cache = G.lru({ dispose: (key) => gone.push(key) });
  cache.set("earp", 1); cache.set("mik", 2); cache.set("feist", 3);
  cache.get("earp"); // used again: now the newest
  cache.evict(1, (key) => key === "mik"); // mik is still shown on screen
  assert.deepEqual(gone, ["feist"], `evicted ${gone}`);
  assert.ok(cache.has("mik") && cache.has("earp"));
});

await import("../mini-sim/assets/js/ship-core.js");
const battle = await import("../mini-sim/first-planet/src/game/battle/battle.ts");

test("over the budget the oldest wrecks fade out one by one, not all at once", () => {
  const b = battle.createBattle(7);
  const s = b.state;
  for (let i = 0; i < 240 * 30 && s.wrecks.length < 12; i += 1) b.step(1 / 30, {});
  assert.ok(s.wrecks.length >= 12, `only ${s.wrecks.length} wrecks after four minutes`);
  const oldest = s.wrecks[0];
  b.setWreckBudget(4);
  b.step(1 / 30, {});
  const fadingNow = s.wrecks.filter((w) => w.fade != null).length;
  assert.equal(fadingNow, 1, `${fadingNow} wrecks started to fade in the same instant`);
  assert.ok(oldest.fade != null, "the first to fade is not the oldest");
  for (let i = 0; i < 20 * 30; i += 1) b.step(1 / 30, {});
  const kept = s.wrecks.filter((w) => w.fade == null).length;
  assert.ok(kept <= 4 + 1, `${kept} wrecks stay over a budget of 4`);
  assert.ok(!s.wrecks.includes(oldest), "the oldest wreck never went");
});

test("every page that runs First Planet loads the guard, and the battle scene listens to it", () => {
  assert.match(read("mini-sim/bcm-mini-sim.php"), /assets\/js\/memory-guard\.js/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /memory-guard\.js/);
  assert.match(read("tools/planet-lab/index.html"), /memory-guard\.js/);
  const scene = read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
  assert.match(scene, /BCMMemoryGuard/);
  assert.match(scene, /setWreckBudget/);
  assert.match(scene, /evict\(/, "wreck models are never let go");
});
