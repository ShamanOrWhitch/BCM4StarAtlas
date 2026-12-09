// Owner 30.11.2026 (live): "кораблик в гонках слишком слабый, а у ПК-персонажей слишком силён или даже неуязвим"
// (his screenshot: a race starting at "Корпус 0 · Двигатель 5" after hits in space carried over from the ship core).
// Carmageddon as a genre only: the rivals are dangerous but the player can wreck them, and a race never starts with a
// dead ship.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const sim = await import(new URL("mini-sim/first-planet/src/game/sim.ts", ROOT).href);
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };

function stage(seed = 11) {
  globalThis.localStorage.clear();
  const race = sim.createRace(seed, "first", 1, "derby");
  race.go = 0;
  for (const k of ["boxes", "traps", "mobs", "slicks", "blocks", "ramps"]) race[k] = [];
  return race;
}

test("a race never starts with a dead ship: hull and engine at least half, the damage still carried", () => {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise,
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} } });
  ctx.window = ctx;
  vm.runInContext(readFileSync(new URL("mini-sim/assets/js/ship-damage-core.js", ROOT), "utf8"), ctx);
  const D = ctx.BCMShipDamage;
  for (const p of D.ship().parts) p.condition = p.kind === "plate" ? 5 : 5;
  globalThis.BCMShipDamage = D;
  const you = stage().cars[0];
  delete globalThis.BCMShipDamage;
  assert.ok(you.hull >= 50, `the race starts with hull ${you.hull}`);
  assert.ok(you.engine >= 50, `the race starts with engine ${you.engine}`);
  assert.ok(you.impacts.length > 0, "the ship's damage no longer shows");
});

test("the player can wreck a rival by ramming it a few times", () => {
  const race = stage();
  const you = race.cars[0], r = race.cars[1];
  let rams = 0;
  for (let n = 0; n < 6 && !r.wrecked; n += 1) {
    r.x = you.x - Math.sin(you.yaw) * 2.6; r.z = you.z - Math.cos(you.yaw) * 2.6; r.yaw = you.yaw; r.speed = 2;
    you.speed = 26; you.ramCd = r.ramCd = 0; r.aiBack = 5;
    const before = r.hull;
    for (let i = 0; i < 20 && r.hull === before; i += 1) race.step(1 / 60, { ...IDLE, throttle: 1 }, true);
    if (r.hull < before) rams += 1;
  }
  assert.ok(r.wrecked, `four or five head-on rams at speed left the rival at ${r.hull.toFixed(0)}`);
  assert.ok(rams <= 5, `it took ${rams} rams`);
});

test("standing still for 20 s in a level 1 derby the player is hurt, not wrecked", () => {
  const race = stage();
  for (let i = 0; i < 60 * 20; i += 1) { race.step(1 / 60, IDLE, true); }
  const you = race.cars[0];
  assert.ok(!you.wrecked && you.hull > 25, `20 s of waiting left the player at hull ${you.hull.toFixed(0)}${you.wrecked ? " (wrecked)" : ""}`);
});

// BUG-068: one measured complete lap of the real generated course, with the same steering controller for each hull.
const { sampleAt, forwardDelta } = await import(new URL("mini-sim/first-planet/src/game/track.ts", ROOT).href);
function cruiseLap(hull, engine) {
  globalThis.localStorage.clear();
  const race = sim.createRace(11, "first", 1, "laps");
  race.go = 0;
  for (const k of ["boxes", "traps", "mobs", "slicks", "blocks", "ramps"]) race[k] = [];
  const car = race.cars[0]; car.hull = hull; car.engine = engine;
  let traveled = 0;
  for (let i = 0; i < 60 * 90; i++) {
    const ahead = sampleAt(race.track, car.s + Math.max(10, car.speed * .37));
    let error = Math.atan2(-(ahead.x-car.x), -(ahead.z-car.z)) - car.yaw;
    error = Math.atan2(Math.sin(error), Math.cos(error));
    const before = car.s, x = car.x, z = car.z;
    race.step(1/60, {...IDLE, throttle: 1, steer: Math.max(-1, Math.min(1, error/.32))}, true);
    const delta = forwardDelta(before, car.s, race.track.length);
    // Projection can skip a 2.4 m sample at a bend. Test actual movement and respawnCar\'s gateNext reset instead.
    assert.notEqual(car.gateNext, -1, "controller respawned rather than driving the lap");
    assert.ok(Math.hypot(car.x-x, car.z-z) < 3, "controller teleported rather than driving the lap");
    traveled += delta;
    if (traveled >= race.track.length) return traveled / race.time;
  }
  assert.fail("ship did not drive a full lap in 90 seconds");
}
test("BUG-068 road race is fast and half-worn ships retain useful cruise speed", () => {
  const fresh = cruiseLap(100,100), hull = cruiseLap(50,100), worn = cruiseLap(50,50);
  console.log("BUG-068 mean lap speeds m/s:", {fresh,hull,worn});
  assert.ok(fresh > 45, `new ship averaged ${fresh.toFixed(2)} m/s, need >45`);
  assert.ok(hull >= .85 * fresh, `half hull averaged ${hull.toFixed(2)}, need >=85% of ${fresh.toFixed(2)}`);
  assert.ok(worn >= .75 * fresh, `half hull and engine averaged ${worn.toFixed(2)}, need >=75% of ${fresh.toFixed(2)}`);
});

// CI-RACE-LOAD: direct startMode=race used to leave the mount Promise pending forever.
// Execute the actual component's rendered-frame state transition with an unsettled fleet.
function directRaceReadiness(embed, component) {
  const child = embed.match(/<ShoalRace[^\n]*\/>/)?.[0] || "";
  let resolveCount = 0, rejectCount = 0, renderedFrames = 0, firstFleetFrame = null;
  const onReady = /\bonReady=\{onReady\}/.test(child) ? () => { resolveCount++; } : undefined;
  const onLoadError = /\bonLoadError=\{onLoadError\}/.test(child) ? () => { rejectCount++; } : undefined;
  const start = component.indexOf("      world.update(race, phaseRef.current, viewRef.current, dt, elapsed);");
  const tryStart = component.lastIndexOf("      try {", start);
  const begin = component.slice(tryStart, start).trim() === "try {" ? tryStart : start;
  const end = component.indexOf("      const map = mapRef.current;", start);
  const code = component.slice(begin, end);
  const driver = new Function("world", "onReady", "onLoadError", `
    let renderedFrames=0, firstFleetFrame=null, frame=1;
    const race={time:0,go:0}, phaseRef={current:"gate"},viewRef={current:0},fleetRef={current:false};
    const dt=1/60,elapsed=0,now=150,hudAt=0,setFleet=()=>{},cancelAnimationFrame=()=>{};
    return { draw(){ ${code} }, read(){return {renderedFrames,firstFleetFrame}} };
  `);
  const pending = {ready:false,visibleShips:0,visibleFallback:0};
  let fail = false;
  const world = {update(){if(fail)throw Error("first render failed");},fleetStatus:()=>pending};
  const normal=driver(world,onReady,onLoadError);
  normal.draw(); normal.draw();
  const beforeError={resolveCount,rejectCount,...normal.read()};
  fail=true;
  const broken=driver(world,onReady,onLoadError);
  try { broken.draw(); } catch {}
  return {...beforeError,rejectedOnFirstRender:rejectCount};
}
test("direct race resolves mount on its first rendered frame even while GLBs are pending",()=>{
  const component=readFileSync(new URL("mini-sim/first-planet/src/components/shoal-race.tsx",ROOT),"utf8");
  const embed=readFileSync(new URL("mini-sim/first-planet/src/first-planet-embed.tsx",ROOT),"utf8");
  const actual=directRaceReadiness(embed,component);
  assert.equal(actual.resolveCount,1,"direct race mount never resolved, or resolved repeatedly");
  assert.equal(actual.firstFleetFrame?.ready,false,"mount readiness must not require fleet readiness");
  assert.equal(actual.firstFleetFrame?.visibleFallback,0);
  assert.equal(actual.firstFleetFrame?.time,0);
  assert.equal(actual.rejectedOnFirstRender,1,"failed first render never rejected direct mount");
});
