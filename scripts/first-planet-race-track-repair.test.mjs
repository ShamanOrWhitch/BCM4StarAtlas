// 29.11.2026 (WORK LOCK #183): Dr Grok's race commits of 27.11 (a7cb6ee, ee640da, 621905d) left
// three red race tests and a camera crash. The seeded laps on Fable and Opus had hairpins of
// 2-3 m that no kart takes (18 control points aliased the second harmonic); the hazard colours
// were named `look` and hid the race camera's look vector, so `look.set` threw on every frame;
// rivals without a pit kept every hit and fell behind on the higher levels.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const SRC = new URL("../mini-sim/first-planet/src/", import.meta.url);
const track = await import(new URL("game/track.ts", SRC).href);
const sim = await import(new URL("game/sim.ts", SRC).href);

test("every planet lap on every level bends no tighter than a kart can drive", () => {
  for (const planet of ["first", "fable", "opus", "pearce", undefined]) {
    for (const level of [1, 2, 3]) {
      for (const seed of [1, 7, 42, 991]) {
        const t = track.buildTrack(seed, planet, level);
        const worst = Math.max(...t.samples.map((s) => s.curvature));
        assert.ok(worst < 1 / 12, `${planet} level ${level} seed ${seed}: a bend of ${(1 / worst).toFixed(1)} m`);
      }
    }
  }
});

test("the race camera keeps its own look vector (no hazard tint named look)", () => {
  const world = readFileSync(new URL("game/world.ts", SRC), "utf8");
  const declared = world.match(/\b(?:const|let)\s+look\s*=/g) || [];
  assert.equal(declared.length, 1, `look is declared ${declared.length} times in world.ts`);
  assert.match(world, /look\s*=\s*new THREE\.Vector3\(\)/);
});

test("rivals steer round traps and mobs on their way, and patch up on the move", () => {
  globalThis.localStorage.clear();
  // The slalom on Fable (the derby rivals do not patch up: that is the point of a derby).
  const race = sim.createRace(7, "fable", 3, "slalom");
  const idle = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
  let hits = 0;
  for (let i = 0; i < 20 * 60; i += 1) {
    const before = race.cars.map((c) => c.hit);
    race.step(1 / 60, idle, true);
    race.cars.forEach((c, k) => { if (k > 0 && c.hit && !before[k]) hits += 1; });
  }
  assert.ok(hits <= 6, `three rivals took ${hits} hits in 20 s on level 3`);
  for (const car of race.cars.slice(1)) assert.ok(car.hull > 80, `a rival is left at hull ${car.hull.toFixed(0)}`);
});

// Owner 30.11.2026 (live 0.16.65): "Пит справа всю трассу висит, как будто пит-стоп вообще со мной ездит". The hint
// compared the signed distance to the pit with 90 m, so a pit behind the car (negative distance) also lit it.
test("the pit hint shows only when the pit is ahead, not for the half lap after it", async () => {
  const sim = await import(new URL("../mini-sim/first-planet/src/game/sim.ts", import.meta.url).href);
  globalThis.localStorage.clear();
  const race = sim.createRace(3, "fable", 1, "laps");
  const you = race.cars[0];
  you.hull = 40;
  const L = race.track.length;
  const at = (s) => { const p = race.track.samples[Math.floor((((s % L) + L) % L) / L * race.track.samples.length)]; you.s = p.s; you.x = p.x; you.z = p.z; return race.hud().pitNear; };
  assert.equal(at(race.pit.s0 - 60), true, "no hint 60 m before the pit");
  assert.equal(at(race.pit.s1 + 200), false, "the hint still shows 200 m past the pit");
  assert.equal(at(race.pit.s0 - L / 3), false, "the hint shows a third of a lap away");
});

test("Opus keeps reverse bends on each mountain layout without introducing hairpins", () => {
  const signatures = new Set();
  for (let level=1; level<=3; level++) {
    for (let seed=0; seed<100; seed++) {
      const {samples}=track.buildTrack(seed,"opus",level);
      const reverse=samples.filter((p,i)=>{
        const next=samples[(i+1)%samples.length];
        return p.tx*next.tz-p.tz*next.tx < -0.005;
      });
      assert.ok(reverse.length>5, "lost the switchback on "+seed+"/"+level);
      assert.ok(samples.every(p=>p.curvature<1/15));
      if(seed===11){
        const top=samples[Math.round(samples.length/4)].z;
        const bottom=samples[Math.round(3*samples.length/4)].z;
        const centre=(top+bottom)/2;
        // Distinguish the asymmetric bow, narrow waist and S by geometry.
        signatures.add(Math.abs(centre-samples[0].z)>10 ? "bow" : top-bottom<70 ? "waist" : "S");
        assert.deepEqual(track.buildTrack(seed,"opus",level).samples,samples);
      }
    }
  }
  assert.equal(signatures.size,3);
});

test("BUG-029: Pearce alternates lanes on a longer lap, Ioki guards the inside kerb",()=>{
  for(const seed of [1,7,11,625]) for(const level of [1,2,3]){
    const coast=sim.createRace(seed,"pearce",level,"laps");
    const basin=sim.createRace(seed,"ioki",level,"laps");
    assert.ok(coast.track.length>basin.track.length);
    for(const race of [coast,basin]){
      assert.ok(Math.max(...race.track.samples.map(p=>Math.abs(p.curvature)))<1/12);
      assert.equal(race.traps.length,level+2);
      for(const [i,trap] of race.traps.entries()){
        const p=track.sampleAt(race.track,trap.s);
        const lane=((trap.x-p.x)*p.nx+(trap.z-p.z)*p.nz)/race.track.halfWidth;
        assert.ok(Math.abs(lane)<.6);
        if(race===coast)assert.equal(Math.sign(lane),i%2?-1:1);
        else{
          const a=track.sampleAt(race.track,trap.s-5),b=track.sampleAt(race.track,trap.s+5);
          const turn=a.tx*b.tz-a.tz*b.tx;
          if(Math.abs(turn)>=.015)assert.ok(turn*lane>0);
        }
      }
    }
  }
});

test("Shoal: leaving with brake damage stays out until a new approach", () => {
  const race=sim.createRace(7,"ioki",1,"laps");
  const car=race.cars[0], samples=race.track.samples;
  const idle={throttle:0,brake:0,steer:0,drift:false,handbrake:false,use:false};
  function place(s) {
    const hint=samples.findIndex(p=>p.s>=s), p=samples[hint], d=race.track.halfWidth*.42;
    Object.assign(car,{x:p.x+p.nx*d,z:p.z+p.nz*d,hint,s:p.s,speed:0,yaw:Math.atan2(-p.tx,-p.tz)});
    race.step(1/60,idle,true);
  }
  car.brake=22;
  place(race.pit.s0+4);
  assert.equal(race.pitting,true);
  race.leavePit();
  race.step(1/60,idle,true);
  assert.equal(race.pitting,false,"the pit immediately took control again");
  place(race.pit.s0-15);
  place(race.pit.s0+4);
  assert.equal(race.pitting,true);
  for(const expected of [3,2,1]) {
    const hud=race.hud();
    assert.equal(sim.pitWork(hud).welds,expected);
    assert.equal(sim.pitWork(hud).part,"Тормоза");
    race.patch();
  }
  assert.equal(car.brake,100);
  assert.equal(race.pitting,false);
});
