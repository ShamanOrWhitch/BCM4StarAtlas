// Owner 16.12.2026: «на некоторых планетах слишком жарко… мы всё время погибаем, и нам приходится сначала начинать…
// можно шляпу-зонтик какой-нибудь приспособить в каком-нибудь первом квесте… выживалка — ищем рецепт, чтобы было
// легче выжить, приспосабливаемся».
// A playthrough bot on the real island sim (sim.ts) and the real crew survival (ship-damage-core.js): it walks Twinsun
// by the same forced input the keyboard and the pad feed, with a real health lease, and counts deaths.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const terrain = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");
const rules = await import("../mini-sim/first-planet/src/game/island/planet-rules.ts");
const { createSim } = await import("../mini-sim/first-planet/src/game/island/sim.ts");
const DT = 1 / 60;

function crewHealth() {
  const store = new Map();
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: k => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) } });
  ctx.window = ctx;
  vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/ship-damage-core.js", import.meta.url), "utf8"), ctx);
  const D = ctx.BCMShipDamage;
  D.setShip({ id: "twinsun-bot" });
  const lease = D.claimCrewSurvival("pilot");
  assert.ok(lease, "no crew survival lease");
  return lease;
}

function twinsun(questSera) {
  terrain.setRelief("desert");
  const s = createSim(0, "first");
  if (questSera) s.quests.sera = questSera;
  const lease = crewHealth();
  s.setSurvival(lease);
  return { s, lease };
}

// The bot walks the open dunes east of the town in a long loop (no shade), as an escort through the sun would.
function walkTheSun(s, seconds) {
  let deaths = 0, was = false, minHealth = 100;
  input.setForced(["KeyW"]);
  for (let t = 0; t < seconds; t += DT) {
    if (Math.abs(s.x - 30) > 6 || Math.abs(s.z - 4) > 6) { s.x = 30; s.z = 4; s.y = terrain.footY(30, 4, 0); }
    s.step(DT);
    const h = s.survival.read();
    if (h) minHealth = Math.min(minHealth, h.health);
    if (s.crewRecovering && !was) deaths += 1;
    was = s.crewRecovering;
  }
  input.setForced(null);
  return { deaths, minHealth };
}

test("Twinsun without the sun hat: two minutes of open sun knocks the pilot down (the old hard loop)", () => {
  assert.ok(!rules.inShade(30, 4), "the bot's dunes are not in the open sun");
  const { s } = twinsun("new");
  const run = walkTheSun(s, 120);
  assert.ok(run.deaths >= 1, "without the hat the sun should still be dangerous: " + JSON.stringify(run));
});

test("Twinsun with Sera's leaf sun hat: the same two minutes of sun are survivable", () => {
  const { s } = twinsun("go");
  const run = walkTheSun(s, 120);
  assert.equal(run.deaths, 0, "the hat does not make the sun survivable: " + JSON.stringify(run));
  assert.ok(run.minHealth > 40, "the hat leaves the pilot too weak: " + JSON.stringify(run));
});

test("Shade gives strength back: after a hot walk, resting at the oasis restores health to full", () => {
  const { s, lease } = twinsun("new");
  walkTheSun(s, 40);
  const hurt = lease.read().health;
  assert.ok(hurt < 100, "the walk did not hurt at all: " + hurt);
  s.mode = "foot"; s.x = 2.4; s.z = -14; s.y = terrain.footY(2.4, -14, 0); s.vx = 0; s.vz = 0;
  input.setForced([]);
  for (let t = 0; t < 120; t += DT) s.step(DT);
  input.setForced(null);
  assert.ok(lease.read().health >= 99, "the oasis shade does not restore strength: " + lease.read().health);
});

test("Sera's offer hands over the sun hat in words the player reads", async () => {
  const { planetContent } = await import("../mini-sim/first-planet/src/game/island/content.ts");
  const offer = planetContent("first").residents.sera.offer.join(" ");
  assert.match(offer, /шляп/i);
});

test("No rendered shadows yet (owner 16.12): the HUD names the cool spot the pilot can see, never 'shade'", () => {
  const { s } = twinsun("go");
  s.mode = "foot"; s.x = 2.4; s.z = -14; s.y = terrain.footY(2.4, -14, 0);
  s.step(DT);
  assert.equal(s.hud().rules.cool, "у оазиса");
  s.x = 30; s.z = 4; s.y = terrain.footY(30, 4, 0); s.step(DT);
  assert.equal(s.hud().rules.cool, "");
  assert.doesNotMatch(rules.rulesFor("first").hint, /тен/i);
});
