// Owner 30.11.2026 (live): "долетел до Twinsun, сел — джойстик и управление с клавиатуры сломано в башне: нажимаю в
// сторону — вместо хода одно движение и остановка". Tower drops its controls while the hold's window is on the page
// (towerInputSuppressed). The Warp closed the hold before a map or a landing through BCMHullDive.close(), which never
// existed — the hold could only open — so the window stayed and Tower kept clearing every key and the pad.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("the hold can be closed from outside, and Tower closes a hold left open when it starts", () => {
  const hold = read("mini-sim/assets/js/hull-dive.js");
  assert.match(hold, /window\.BCMHullDive = \{ open: open, close: close/, "the hold cannot be closed from outside");
  const tower = read("mini-sim/tower/assets/js/tower.js");
  const enter = tower.slice(tower.indexOf("window.BCMTowerAPI.enter = "), tower.indexOf("window.BCMTowerAPI.enter = ") + 600);
  assert.match(enter, /BCMHullDive\.close\(\)/, "Tower starts under a hold left open and drops its own controls");
});

// Owner 30.11.2026: "урон ни разу не был зафиксирован … фиксируется удар только об астероиды": a bolt into the player in
// the faction battle is the ship's own damage too.
test("a hit on the player in the faction battle reaches the ship's own damage", () => {
  const battle = read("mini-sim/first-planet/src/game/battle/battle.ts");
  const hit = battle.slice(battle.indexOf("function hitPlayer("), battle.indexOf("function hitPlayer(") + 900);
  assert.match(hit, /BCMShipDamage/, "a bolt into the player never reaches the ship");
});
