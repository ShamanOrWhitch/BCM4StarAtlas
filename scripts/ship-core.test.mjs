// Owner 26.11.2026 (IDEA-031): "давай сведём управление кораблями в единый файл, как системный, чтобы не
// изобретать велосипед в каждой игре … давай прорабатывать общую механику управления кораблями". Ship flight
// lived in four places (mini-sim.js, deep-space-warp.js / asteroid-maze-location.js, island/sim.ts with
// carpet.ts, game/sim.ts). ship-core.js is one flight model with profiles; the sphere planet Orbis
// (IDEA-033) flies on it first.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const FILE = new URL("../mini-sim/assets/js/ship-core.js", import.meta.url);

function core() {
  assert.ok(existsSync(FILE), "every game still flies its own copy of the ship: no ship core");
  const c = vm.createContext({ Math, Number, Array, Object, JSON, String });
  c.window = c;
  vm.runInContext(readFileSync(FILE, "utf8"), c);
  return c.BCMShipCore;
}

const len = (v) => Math.hypot(v.x, v.y, v.z);
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;

function fly(S, ship, world, intent, seconds, each) {
  for (let i = 0; i < seconds * 60; i += 1) {
    S.step(ship, typeof intent === "function" ? intent(i) : intent, 1 / 60, world);
    if (each) each(ship, i);
  }
}

test("over a sphere planet the ship holds its height above the ground and flies right round it", () => {
  const S = core();
  const R = 120;
  // Rolling ground: up to 6 m of hills on the sphere.
  const world = S.sphereWorld({ radius: R, height: (n) => 3 + 3 * Math.sin(n.x * 4) * Math.cos(n.z * 3) });
  const ship = S.create("hover", { position: { x: 0, y: R + 10, z: 0 }, forward: { x: 0, y: 0, z: -1 } });
  const start = { ...ship.position };
  let lowest = Infinity, highest = -Infinity, travelled = 0, prev = { ...ship.position }, maxTilt = 0;
  fly(S, ship, world, { thrust: 1 }, 80, (s) => {
    const r = len(s.position);
    const n = { x: s.position.x / r, y: s.position.y / r, z: s.position.z / r };
    const clear = r - (R + world.height(n));
    lowest = Math.min(lowest, clear);
    highest = Math.max(highest, clear);
    travelled += Math.hypot(s.position.x - prev.x, s.position.y - prev.y, s.position.z - prev.z);
    prev = { ...s.position };
    // The nose stays along the ground: tangent to the sphere, not diving into it.
    maxTilt = Math.max(maxTilt, Math.abs(dot(s.forward, n)));
  });
  assert.ok(lowest > 1.0, `the ship scrapes the ground (${lowest.toFixed(2)} m)`);
  assert.ok(highest < 14, `the ship drifts off into space (${highest.toFixed(1)} m)`);
  assert.ok(travelled > 2 * Math.PI * R, `in 80 s the ship covers ${travelled.toFixed(0)} m: not once round the planet`);
  assert.ok(maxTilt < 0.35, `the nose dives or climbs off the surface (${maxTilt.toFixed(2)})`);
  // Turning: yaw changes the heading over the ground.
  const before = { ...ship.forward };
  fly(S, ship, world, { yaw: 1 }, 1);
  assert.ok(dot(before, ship.forward) < 0.8, "yaw does not turn the ship over the sphere");
  assert.ok(Math.hypot(start.x, start.y, start.z) > 0);
});

test("space keeps its drift and has no gravity; the asteroid profile answers the stick sooner", () => {
  const S = core();
  const world = S.openWorld();
  const ship = S.create("space", { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 } });
  fly(S, ship, world, { thrust: 1 }, 3);
  const v = len(ship.velocity);
  assert.ok(v > 5, "the space ship does not speed up");
  fly(S, ship, world, {}, 2);
  assert.ok(len(ship.velocity) > v * 0.6, "the space ship stops dead when the thrust is let go");
  assert.ok(Math.abs(ship.position.y) < 0.01, "space pulls the ship down");

  const turnTime = (profile) => {
    const s = S.create(profile, { position: { x: 0, y: 0, z: 0 }, forward: { x: 0, y: 0, z: -1 } });
    let t = 0;
    for (; t < 600; t += 1) {
      S.step(s, { yaw: 1 }, 1 / 60, world);
      if (Math.abs(s.yawRate) >= S.PROFILES[profile].turnRate * 0.9) break;
    }
    return t;
  };
  assert.ok(turnTime("asteroid") < turnTime("space"), "the asteroid profile is no more responsive than open space");
});

test("the race profile is the fastest; every profile is one model with numbers, not its own code", () => {
  const S = core();
  const P = S.PROFILES;
  for (const id of ["space", "asteroid", "hover", "race"]) {
    for (const k of ["maxSpeed", "accel", "turnRate", "turnLag", "drag"]) assert.ok(Number.isFinite(P[id][k]), `${id}.${k} is missing`);
  }
  assert.ok(P.race.maxSpeed > P.hover.maxSpeed && P.race.maxSpeed > P.asteroid.maxSpeed);
  // One step function serves every profile.
  const src = readFileSync(FILE, "utf8");
  assert.equal((src.match(/function step\(/g) || []).length, 1);
});

test("Mini-Sim and First Planet load the one ship core", () => {
  const php = readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8");
  assert.match(php, /wp_enqueue_script\('bcm-ship-core'/);
  assert.match(readFileSync(new URL("../tools/minisim-qa/standalone-shell.html", import.meta.url), "utf8"), /ship-core\.js/);
});


test("atmospheric ship climbs beyond the old hover ceiling without changing hover or race",()=>{
  const S=core(),world=S.sphereWorld({radius:140});
  const ship=S.create("atmosphere",{position:{x:0,y:200,z:0},forward:{x:0,y:0,z:1}});
  fly(S,ship,world,{lift:1,thrust:1},4);
  assert.ok(S.clearance(ship,world)>100);
  fly(S,ship,world,{lift:-1},8);
  assert.ok(S.clearance(ship,world)<10);
  assert.ok(S.clearance(ship,world)>0);
  assert.equal(S.PROFILES.hover.maxClear,16);
  assert.equal(S.PROFILES.race.maxClear,2.5);
});


function radialArrival(S) {
 const results=[];
 for(const position of [{x:0,y:200,z:0},{x:0,y:0,z:200},{x:200,y:0,z:0}]){
  const world=S.sphereWorld({radius:140});
  const ship=S.create("atmosphere",{position,forward:position});
  for(let i=0;i<60;i++)S.step(ship,{thrust:1},1/60,world);
  const up=world.up(ship.position);
  results.push(Math.abs(S.vec.dot(ship.forward,up))<1e-8 && ship.speed>5);
 }
 return results;
}
test("Atmospheric arrivals with a radial nose recover a tangent heading and thrust",()=>{assert.deepEqual(radialArrival(core()),[true,true,true]);});

test("shared operating matrix changes acceleration, turning, drag and fuel demand independently per hull",()=>{
 const S=core(), world=S.openWorld(), clean=S.create("space"), loaded=S.create("space",{operating:{cargoLoad:1,engineHealth:.5,hullHealth:.6,crewEfficiency:.5,atmosphereDensity:1}});
 const neutral=S.operatingFactors();
 for(const k of Object.keys(neutral))assert.equal(neutral[k],1);
 const f=S.operatingFactors(loaded.operating);
 assert.ok(f.acceleration<.5&&f.turn<1&&f.drag>1&&f.fuelMultiplier>1);
 fly(S,clean,world,{thrust:1,yaw:.5},1);fly(S,loaded,world,{thrust:1,yaw:.5},1);
 assert.ok(loaded.speed<clean.speed);assert.ok(loaded.yawRate<clean.yawRate);
 const before=clean.speed;S.setOperating(clean,{fuelFraction:0});S.step(clean,{thrust:1},1/60,world);
 assert.ok(clean.speed>before*.95&&clean.speed<=before);
 assert.equal(loaded.operating.fuelFraction,undefined);
 assert.equal(S.operatingFactors({engineHealth:NaN,cargoLoad:-2}).acceleration,1);
});

// Owner 24.12.2026: Orbis flies like Magic Carpet 2 / Descent 3 and like our space: the ship goes where the nose points.
test("a nosed ship climbs and dives where it points, goes round the sphere, and levels at the ground and the ceiling", () => {
  const S = core(), R = 140, world = S.sphereWorld({ radius: R });
  const make = (o) => S.create("atmosphere", { position: { x: 0, y: R + 60, z: 0 }, forward: { x: 0, y: 0, z: -1 }, up: { x: 0, y: 1, z: 0 }, ...o });
  const height = (s) => len(s.position) - R;
  const up = make({ nose: true });
  fly(S, up, world, (i) => ({ thrust: 1, pitch: i < 30 ? 1 : 0 }), 2.5);
  assert.ok(up.nose > 0.3 && height(up) > 75, `nose ${up.nose}, height ${height(up)}`);
  assert.ok(dot(S.noseDir(up), up.up) > 0.3 && Math.abs(dot(up.forward, up.up)) < 1e-6, "forward stays the heading along the ground");
  fly(S, up, world, { thrust: 1 }, 20);
  assert.ok(height(up) <= 120.5 && Math.abs(up.nose) < 0.05, "the ceiling does not level the nose");
  fly(S, up, world, (i) => ({ thrust: 1, pitch: i < 60 ? -1 : 0 }), 25);
  assert.ok(height(up) > 0.8 && height(up) < 4 && Math.abs(up.nose) < 0.05, `the dive ends ${height(up)} m up, nose ${up.nose}`);

  const still = make({ nose: true });
  fly(S, still, world, { pitch: 1 }, 1);
  assert.ok(still.nose > 0.5 && Math.abs(height(still) - 60) < 0.5, "a standing ship aims without rising");

  const round = make({ nose: true }); let turned = 0, last = { ...round.position };
  fly(S, round, world, { thrust: 1 }, 50, (s) => { turned += Math.acos(Math.min(1, dot(last, s.position) / len(last) / len(s.position))); last = { ...s.position }; });
  assert.ok(turned > 2 * Math.PI, "no full circle round the planet");

  const plain = make(), old = make();
  fly(S, plain, world, { thrust: 1, pitch: 1 }, 2); fly(S, old, world, { thrust: 1 }, 2);
  assert.deepEqual({ ...plain.position }, { ...old.position }, "a ship without a nose must fly as before");
});
