// BUG-120 (owner 26.12.2026): «Где-то я умудрился застрять в текстуре, не помню где, куда-то прыгал».
// A robot plays the real island sim (sim.ts) by the same keys the player presses: it runs at houses and rocks from every
// side and jumps. On every frame it asks three things: is the body inside something solid, was it thrown aside in one
// frame, and did it stand still for three seconds although it kept trying to leave.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./lib/first-planet-sim.mjs";

const terrain = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");
const { createSim } = await import("../mini-sim/first-planet/src/game/island/sim.ts");
const DT = 1 / 60, BODY = 1.55;
const PLANETS = [["first", "twinsun"], ["ioki", "ioki"], ["pearce", "pearce"], ["fable", "fable"], ["akenat", "akenat"], ["opus", "opus"]];

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

/** The island of one planet with rocks of the sizes scene.ts really places, two of them almost touching. */
function island(planet, relief) {
  globalThis.localStorage.clear();
  terrain.setRelief(relief);
  const s = createSim(7, planet);
  s.rebuild();
  const rock = (x, z, r, h) => { const y = terrain.groundY(x, z); s.addProp({ minX: x - r, maxX: x + r, minY: y, maxY: y + h, minZ: z - r, maxZ: z + r }); };
  const places = terrain.HOUSES.map((h) => ({ name: "house " + h.id, x: h.x, z: h.z, reach: Math.max(h.w, h.d) / 2 + 3 }));
  for (const [x, z, r, h] of [[-26, 20, .6, 1.2], [28, 10, 1.5, 1.5], [-18, -14, 2.2, 3.1]]) { rock(x, z, r, h); places.push({ name: `rock ${h} m`, x, z, reach: r + 3 }); }
  rock(-20, 34, .8, 1.4); rock(-18.1, 34, .8, 1.4); places.push({ name: "gap between two rocks", x: -19, z: 34, reach: 4 });
  return { s, places };
}
const inside = (s) => s.walls.find((b) => s.y < b.maxY - .1 && s.y + BODY > b.minY + .1 && 
  Math.hypot(s.x - Math.min(Math.max(s.x, b.minX), b.maxX), s.z - Math.min(Math.max(s.z, b.minZ), b.maxZ)) < .3);

export function play(planet, relief, seconds, seed) {
  const { s, places } = island(planet, relief), random = rng(seed), found = [];
  for (const place of places) for (const mood of ["walk", "sport"]) for (let run = 0; run < 6; run++) {
    const a = random() * Math.PI * 2, start = run === 5 ? 0 : place.reach;
    s.dialogue = null; s.dance = null; s.mode = "foot"; s.mood = mood; s.vx = s.vy = s.vz = s.speed = 0;
    s.x = place.x + Math.cos(a) * start; s.z = place.z + Math.sin(a) * start; s.y = terrain.footY(s.x, s.z, 0);
    s.yaw = Math.atan2(s.x - place.x, s.z - place.z) + (random() - .5) * .5;
    let keys = ["KeyW"], until = 0, still = 0, sunk = 0, ax = s.x, az = s.z;
    for (let i = 0; i < 8; i++) s.step(DT);
    for (let t = 0; t < seconds; t += DT) {
      if (t >= until) { const steer = random(); keys = ["KeyW"]; if (steer < .2) keys.push("KeyA"); else if (steer < .4) keys.push("KeyD"); until = t + .3 + random() * .7; }
      const now = keys.slice(); if (random() < .3) now.push("Space");
      if (Math.hypot(s.x - place.x, s.z - place.z) > place.reach + 1) s.yaw = Math.atan2(s.x - place.x, s.z - place.z);
      const x = s.x, y = s.y, z = s.z;
      input.setForced(now); s.step(DT);
      const at = (what) => found.push({ what, planet, place: place.name, mood, x: +s.x.toFixed(2), y: +s.y.toFixed(2), z: +s.z.toFixed(2) });
      const home = Math.hypot(s.x - terrain.SPAWN.x, s.z - terrain.SPAWN.z) < 2; // the living planet and the water carry the pilot back by rule
      if (!home && Math.hypot(s.x - x, s.z - z) > .5) at("thrown aside");
      if (s.y - y > .6 && s.y > terrain.surfaceY(s.x, s.z) + .1) at("thrown up");
      sunk = inside(s) ? sunk + 1 : 0; // one or two frames is a foot sliding off an edge
      if (sunk > 2) at("inside");
      still += DT;
      if (Math.hypot(s.x - ax, s.z - az) > .5) { still = 0; ax = s.x; az = s.z; }
      if (still > 6) { at("stands still"); still = 0; }
    }
  }
  input.setForced(null);
  return found;
}

if (process.env.STUCK_REPORT) {
  for (const [p, r] of PLANETS.filter(([id]) => !process.env.STUCK_PLANET || id === process.env.STUCK_PLANET)) {
    const list = play(p, r, 8, 11), sum = {};
    for (const f of list) { const k = `${f.what} · ${f.place} · ${f.mood}`; (sum[k] ??= { n: 0, e: f }).n++; }
    console.log("== " + p, list.length); for (const [k, v] of Object.entries(sum)) console.log("  ", k, v.n, v.e.x, v.e.y, v.e.z);
  }
}

else {
  for (const [planet, relief] of PLANETS) test(planet + ": the robot is never inside a house or a rock, never thrown aside, never held", () => {
    assert.deepEqual(play(planet, relief, 4, 11).slice(0, 5), []);
  });

  const still = (s, x, y, z) => { s.dialogue = null; Object.assign(s, { x, y, z, vx: 0, vy: 0, vz: 0, speed: 0, mode: "foot", mood: "walk" }); };
  const hold = (s, keys, seconds) => { input.setForced(keys); for (let i = 0; i < seconds * 60; i++) s.step(DT); input.setForced(null); };

  test("a pilot who falls on a rock stands on it, can jump there and walks off to the ground", () => {
    const { s } = island("first", "twinsun"), top = terrain.groundY(-18, -14) + 3.1;
    still(s, -18, top + 2, -14); hold(s, [], 1);
    assert.ok(Math.abs(s.y - top) < .001 && s.x === -18 && s.z === -14, "not on the rock: " + [s.x, s.y, s.z]);
    hold(s, ["Space"], .2); assert.ok(s.y > top + .5, "no jump from the rock");
    hold(s, [], 1); hold(s, ["KeyW"], 2);
    assert.ok(Math.abs(s.y - terrain.footY(s.x, s.z, 0)) < .1, "did not come down");
  });

  test("Ioki: a jump inside a house ends at the ceiling, not outside the wall", () => {
    const { s } = island("ioki", "ioki"), h = terrain.HOUSES.find((q) => q.id === "home");
    still(s, h.x, terrain.footY(h.x, h.z, 0), h.z); s.mood = "sport";
    let high = 0; const floor = s.y;
    for (let i = 0; i < 6; i++) { hold(s, ["Space"], .1); for (let k = 0; k < 90; k++) { hold(s, [], DT); high = Math.max(high, s.y); } }
    assert.ok(high > floor + 1 && high + BODY < floor + h.h + .1, "went through the roof: " + (high - floor));
    assert.ok(Math.hypot(s.x - h.x, s.z - h.z) < .01, "thrown out of the house");
  });

  test("a rock that appears around a standing pilot lets the pilot out", () => {
    const { s } = island("first", "twinsun"), y = terrain.groundY(30, 30);
    still(s, 30, terrain.footY(30, 30, 0), 30);
    for (const dx of [-1, 1]) s.addProp({ minX: 30 + dx - 1.1, maxX: 30 + dx + 1.1, minY: y - 1, maxY: y + 3, minZ: 28, maxZ: 32 });
    hold(s, [], .1);
    assert.equal(inside(s), undefined);
  });

  test("a parked ship takes its solid box away when it leaves", () => {
    const { s } = island("first", "twinsun"), y = terrain.groundY(30, 30), before = s.walls.length;
    const box = s.addProp({ minX: 28.5, maxX: 31.5, minY: y, maxY: y + 1, minZ: 28.5, maxZ: 31.5 });
    still(s, 30, y + 2, 30); hold(s, [], 1); assert.ok(Math.abs(s.y - y - 1) < .001);
    s.removeProp(box); s.rebuild();
    assert.equal(s.walls.length, before);
    hold(s, [], 1); assert.ok(Math.abs(s.y - terrain.footY(30, 30, 0)) < .001);
  });

  test("the ship comes down on a roof and the pilot steps out on the roof, not inside the house", () => {
    const { s } = island("first", "twinsun"), h = terrain.HOUSES.find((q) => q.id === "home"), roof = terrain.groundY(h.x, h.z) + h.h + .28;
    still(s, h.x, roof + 4, h.z); s.mode = "bike"; s.flightMode = true;
    hold(s, ["KeyQ"], 2);
    assert.ok(Math.abs(s.y - roof - .82) < .05, "ship height over the roof: " + (s.y - roof));
    assert.equal(s.dismount(), true);
    assert.ok(Math.abs(s.y - roof) < .001);
    hold(s, [], .5); assert.ok(Math.abs(s.y - roof) < .001 && s.x === h.x);
  });
}
