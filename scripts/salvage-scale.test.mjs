// Owner 29.11.2026:
//   "ещё вариант разбирать их" — a wreck can be taken apart for salvage (and then it is gone from memory);
//   "отлёт далее чем на 3 сектора пусть тоже чистит кеш, не нужно хранить в памяти дальние сектора";
//   "ощущения мегалофобии … класс кораблей Titan, … Large — они правда большие".
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

await import("../mini-sim/assets/js/memory-guard.js");
await import("../mini-sim/assets/js/ship-core.js");
const battle = await import("../mini-sim/first-planet/src/game/battle/battle.ts");
const ships = await import("../mini-sim/first-planet/src/game/ships.ts");
const G = globalThis.BCMMemoryGuard;

test("hovering by a wreck with the salvage key takes it apart for metal and parts", () => {
  const b = battle.createBattle(7);
  const s = b.state;
  b.launch();
  for (let i = 0; i < 90 * 30 && !s.wrecks.length; i += 1) b.step(1 / 30, {});
  assert.ok(s.wrecks.length, "no wreck to take apart");
  const w = s.wrecks[0];
  const before = { ...(s.salvage || {}) };
  for (let i = 0; i < 8 * 30 && s.wrecks.includes(w); i += 1) {
    s.player.position = { x: w.at.x + 9, y: w.at.y, z: w.at.z };
    s.player.velocity = { ...w.vel };
    b.step(1 / 30, { salvage: true });
  }
  assert.ok(!s.wrecks.includes(w), "the wreck is still there after eight seconds of salvage");
  assert.ok((s.salvage?.metal ?? 0) > (before.metal ?? 0), "no metal from the wreck");
  // Far away the key does nothing.
  const far = s.wrecks[0];
  if (far) {
    s.player.position = { x: far.at.x + 200, y: far.at.y, z: far.at.z };
    for (let i = 0; i < 6 * 30; i += 1) b.step(1 / 30, { salvage: true });
    assert.ok(s.wrecks.includes(far) || far.fade != null, "a wreck 200 m away was taken apart");
  }
});

test("sectors more than 3 away from the ship are let go from memory", () => {
  assert.ok(G && G.sectorsToDrop, "the memory guard has no rule for far sectors");
  const cached = ["-40,30", "-41,30", "-37,30", "-36,30", "-40,34", "0,0", "-43,27"];
  const drop = G.sectorsToDrop({ x: -40, y: 30 }, cached).sort();
  assert.deepEqual(drop, ["-36,30", "-40,34", "0,0"].sort(), `dropped ${drop}`);
  assert.deepEqual(G.sectorsToDrop({ x: 0, y: 0 }, ["1,1", "3,-3"]), [], "a sector 3 away is still near");
});

test("ship classes have their real size in space: Large and Titan are truly big", () => {
  const len = (id) => ships.classLength(id);
  assert.ok(len("pearce-x6") < 25, `a small fighter is ${len("pearce-x6")} m`);
  assert.ok(len("mamba") > len("pearce-x6") * 2, "medium is not much bigger than small");
  assert.ok(len("armstrong") >= 100, `Large Armstrong is ${len("armstrong")} m`);
  assert.ok(len("rainbow-phi") >= 1000, `Titan Rainbow Phi is ${len("rainbow-phi")} m`);
  // The battle shows a Titan over the fight, far out and huge.
  assert.ok(battle.TITAN && battle.TITAN.model === "rainbow-phi");
  const d = Math.hypot(battle.TITAN.at.x, battle.TITAN.at.y, battle.TITAN.at.z);
  assert.ok(d > battle.BATTLE.arena * 3 && len(battle.TITAN.model) > d * 0.3, "the Titan is not a looming giant over the battle");
});
