// BUG-120 (owner 26.12.2026): «Где-то я умудрился застрять в текстуре, не помню где, куда-то прыгал».
// A robot drives the real race sim (sim.ts) off the road in the open world: at houses, water, bypass bridges and ramps.
// Like a player it backs out when the car stops. It reports a car inside a house, a car moved aside in one frame and
// a car that has not left a five-metre spot after eight seconds of trying.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { createRace } = await import("../mini-sim/first-planet/src/game/sim.ts");
const { createOpenRoadWorld, HOUSE_HEIGHT, ROOF_ID } = await import("../mini-sim/first-planet/src/game/race-open-world.ts");
const { stepElevation } = await import("../mini-sim/first-planet/src/game/race-elevation.ts");
const THREE = await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
const DT = 1 / 60, IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, handbrake: false, use: false };

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
// Below the roof only: standing on it or passing over it is not "inside". A bypass deck runs above the houses.
const insideHouse = (race, car) => (car.deck === null || car.deck >= 1000) && race.openWorld.nearbyHouses(car.x, car.z).find((h) => car.altitude < race.openWorld.roof(h).height - 1.2 && Math.hypot(car.x - h.x, car.z - h.z) < h.r + 1.3 - .1);

export function drive(race, starts, seconds, seed) {
  const found = [], random = rng(seed), car = race.cars[0], rival = race.cars[1], seen = { frames: 0, air: 0, deck: 0, roof: 0 };
  race.cars.length = 2; race.mobs.length = 0; // the world, not the rivals: one is left far away, or the derby is already won
  for (const start of starts) {
    Object.assign(car, { x: start.x, z: start.z, yaw: start.yaw, speed: start.speed ?? 0, lat: 0, altitude: start.y ?? null, verticalSpeed: 0, deck: start.deck ?? null, airT: 0,
      hull: 100, engine: 100, left: 100, right: 100, brake: 100, wrecked: false, stuck: 0, wrongT: 0, finished: false, wreckCd: 0, rampCd: 0 });
    let back = 0, turn = 0, until = 0, slow = 0, still = 0, ax = car.x, az = car.z;
    for (let t = 0; t < seconds; t += DT) {
      if (t >= until) { turn = random() < .5 ? 0 : (random() - .5) * 2; until = t + .4 + random(); }
      slow = Math.abs(car.speed) < 1.5 && back <= 0 ? slow + DT : 0;
      if (slow > .8) { back = 1 + random(); turn = random() < .5 ? -1 : 1; until = t + back; slow = 0; }
      back -= DT;
      const x = car.x, z = car.z, away = car.airT > 0;
      Object.assign(car, { hull: 100, wrongT: 0, lapsDone: 0 });
      Object.assign(rival, { x: car.x > 0 ? -900 : 900, z: car.z > 0 ? -900 : 900, speed: 0, hull: 100, stuck: 0, lapsDone: 0 }); race.wrecks.length = 0; race.timeLeft = 999; race.result = null; race.pitting = false;
      race.step(DT, { ...IDLE, throttle: back > 0 ? 0 : 1, brake: back > 0 ? 1 : 0, steer: turn }, true);
      const at = (what) => found.push({ what, from: start.name, x: +car.x.toFixed(1), z: +car.z.toFixed(1), y: +(car.altitude ?? 0).toFixed(1), speed: +car.speed.toFixed(1), deck: car.deck, air: +car.airT.toFixed(2) });
      seen.frames++; if (car.airT > 0) seen.air++; if (car.deck !== null) { if (car.deck < 1000) seen.deck++; else seen.roof++; }
      if (car.finished || car.wrecked) { at("the drive ended"); break; }
      if (!Number.isFinite(car.x + car.z + car.speed)) { at("no position"); break; }
      const step = Math.hypot(car.x - x, car.z - z);
      if (step > 25) break; // carried back to the road by rule
      if (step > 2) at(away ? "thrown aside on landing" : "thrown aside");
      const house = insideHouse(race, car);
      if (house) { at(car.airT > 0 ? "through a house in the air" : "inside a house"); }
      still += DT;
      if (Math.hypot(car.x - ax, car.z - az) > 5) { still = 0; ax = car.x; az = car.z; }
      if (still > 8) { at("held in place"); still = 0; break; }
    }
  }
  return { found, seen };
}

export function places(race, count, seed) {
  const random = rng(seed), list = [], world = race.openWorld, houses = race.map.towns.flatMap((t) => t.houses);
  const pick = (a) => a[Math.floor(random() * a.length)];
  for (let i = 0; i < count; i++) {
    const h = pick(houses), a = random() * Math.PI * 2, d = h.r + 6 + random() * 10, x = h.x + Math.cos(a) * d, z = h.z + Math.sin(a) * d;
    if (!world.surface(x, z).water && !world.nearbyHouses(x, z).some((q) => Math.hypot(q.x - x, q.z - z) < q.r + 1.3)) list.push({ name: "house", x, z, yaw: Math.atan2(x - h.x, z - h.z) });
    const half = race.map.size / 2 - 20;
    for (let k = 0; k < 40; k++) { const wx = (random() - .5) * 2 * half, wz = (random() - .5) * 2 * half; if (world.surface(wx, wz).water) continue;
      const b = random() * Math.PI * 2; if (!world.surface(wx + Math.cos(b) * 12, wz + Math.sin(b) * 12).water) continue;
      list.push({ name: "shore", x: wx, z: wz, yaw: Math.atan2(-Math.cos(b), -Math.sin(b)) }); break; }
    if (world.viaducts.length) { const d2 = pick(world.viaducts), n = 1 + Math.floor(random() * (d2.points.length - 2)), p = d2.points[n]; list.push({ name: "bridge", x: p.x, z: p.z, y: p.y, deck: d2.id, yaw: random() * Math.PI * 2, speed: 20 }); }
    if (race.ramps.length) { const r = pick(race.ramps); list.push({ name: "ramp", x: r.x + Math.sin(r.yaw) * 14, z: r.z + Math.cos(r.yaw) * 14, yaw: r.yaw, speed: 30 }); }
  }
  return list;
}

if (process.env.STUCK_REPORT) {
  const [planet, kind, seed, count] = process.env.STUCK_REPORT.split(",");
  let t0 = Date.now(); const race = createRace(Number(seed), planet, 1, kind, "world");
  if (!race.openWorld) console.log(planet, kind, "has no open world");
  else {
    const r = drive(race, places(race, Number(count), Number(seed) + 3), 14, 5), sum = {};
    for (const f of r.found) { const k = f.what + " · " + f.from; (sum[k] ??= { n: 0, e: [] }).n++; if (sum[k].e.length < 3) sum[k].e.push(f); }
    console.log("==", planet, kind, seed, JSON.stringify(r.seen), Date.now() - t0 + "ms"); for (const [k, v] of Object.entries(sum)) console.log("  ", k, v.n, JSON.stringify(v.e));
  }
}

else {
  for (const [planet, seed] of [["first", 7], ["fable", 7], ["akenat", 7]]) test(planet + ": the robot is never inside a house, never thrown aside, never held in place", () => {
    const race = createRace(seed, planet, 1, "derby", "world"), run = drive(race, places(race, 6, seed + 3), 7, 5);
    assert.ok(run.seen.air > 100, "the robot never jumped");
    assert.deepEqual(run.found.slice(0, 5), []);
  });

  // One car, two houses with a gap narrower than the car, flat ground.
  const world = (houses) => createOpenRoadWorld({ roads: [], streets: [], towns: [{ houses }], roadHalf: 9, sea: -10, height: () => 0, roadHeight: () => 0 });
  const DOME = "desert_next_stage/models/desert_dome_house.glb", near = { x: 0, z: 0, r: 3, yaw: 0, model: DOME }, far = { ...near, x: 8 };

  test("a gap narrower than the car between two houses does not let it in", () => {
    const w = world([near, far]);
    const out = w.pushOut(4, 0, 0);
    assert.equal(out.blocked, true); assert.ok(out.hits.length > 0);
    const side = w.pushOut(3.5, 6, 0); assert.equal(side.hits.length, 0);
    const one = world([near]).pushOut(2, 0, 0);
    assert.ok(!one.blocked && Math.abs(one.x - 4.3) < 1e-9);
  });

  test("a car in the air meets the wall below the roof, lands on the roof and drives off it to the ground", () => {
    const w = world([near]), top = w.roof(near).height;
    assert.ok(Math.abs(top - (3 * 1.5 - .2)) < 1e-9);
    assert.equal(w.pushOut(2, 0, top - 1).hits.length, 1); assert.equal(w.pushOut(2, 0, top + 1).hits.length, 0);
    const c = { altitude: top + 3, verticalSpeed: 0, deck: null, airT: .1 };
    for (let i = 0; i < 90; i++) stepElevation(c, w.surfaces(0, 0), DT);
    assert.ok(c.altitude === top && c.deck >= ROOF_ID && c.airT === 0, "not on the roof: " + JSON.stringify(c));
    for (let i = 0; i < 90; i++) stepElevation(c, w.surfaces(9, 0), DT);
    assert.ok(c.altitude === 0 && c.deck === null);
    const under = { altitude: 0, verticalSpeed: 0, deck: null, airT: 0 };
    stepElevation(under, w.surfaces(4.2, 0), DT); assert.equal(under.altitude, 0, "lifted to the roof from the ground");
  });

  test("the roof height of every town house is the height of its mesh", () => {
    const used = new Set(["first", "fable", "akenat"].flatMap((p) => createRace(7, p, 1, "derby", "world").map.towns.flatMap((t) => t.houses.map((h) => h.model))));
    for (const model of used) {
      const b = readFileSync(new URL("../mini-sim/first-planet/mesh/library/" + model, import.meta.url)), n = b.readUInt32LE(12), j = JSON.parse(b.subarray(20, 20 + n)), bin = b.subarray(28 + n);
      const box = new THREE.Box3(), v = new THREE.Vector3();
      const walk = (i, parent) => {
        const q = j.nodes[i], m = new THREE.Matrix4();
        if (q.matrix) m.fromArray(q.matrix); else m.compose(new THREE.Vector3(...(q.translation || [0, 0, 0])), new THREE.Quaternion(...(q.rotation || [0, 0, 0, 1])), new THREE.Vector3(...(q.scale || [1, 1, 1])));
        m.premultiply(parent);
        for (const p of q.mesh == null ? [] : j.meshes[q.mesh].primitives) {
          const a = j.accessors[p.attributes.POSITION], view = j.bufferViews[a.bufferView], stride = view.byteStride || 12, at = (view.byteOffset || 0) + (a.byteOffset || 0);
          for (let k = 0; k < a.count; k++) box.expandByPoint(v.set(bin.readFloatLE(at + k * stride), bin.readFloatLE(at + k * stride + 4), bin.readFloatLE(at + k * stride + 8)).applyMatrix4(m));
        }
        for (const c of q.children || []) walk(c, m);
      };
      for (const r of j.scenes[0].nodes) walk(r, new THREE.Matrix4());
      const s = box.getSize(v), height = s.y / Math.max(s.x, s.z) * 2.1;
      assert.ok(Math.abs(height - HOUSE_HEIGHT[model]) < .02, `${model}: ${height}`);
    }
    assert.equal(used.size, 4);
  });
}
