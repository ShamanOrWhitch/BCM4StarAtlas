// Owner 24.11.2026: "прорабатывай разные механики на планетах". Each planet plays differently on foot:
// Twinsun — heat under two suns (shade and the oasis cool you, overheating slows you down);
// Ioki — low gravity (high jumps, slow fall); Pearce — you can swim the lakes and to the islets, on a
// breath meter. Fable and the shared desert keep the old rules; Opus keeps its carpet flight.
import { test } from "node:test";
import assert from "node:assert/strict";
import "./lib/first-planet-sim.mjs";

const terrain = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const planets = await import("../mini-sim/first-planet/src/game/island/planet.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");
const { createSim } = await import("../mini-sim/first-planet/src/game/island/sim.ts");
const DT = 1 / 60;

function sim(id) {
  terrain.setRelief(planets.planetLook(id).relief ?? "desert");
  return createSim(0, id);
}
function run(s, keys, seconds, each) {
  input.setForced(keys);
  for (let t = 0; t < seconds; t += DT) { s.step(DT); if (each) each(s); }
  input.setForced(null);
}

test("Twinsun: heat builds in the open sun, the oasis cools it, overheating slows the walk", () => {
  const s = sim("first");
  assert.ok(s.rules && s.rules.heat, "Twinsun has no heat");
  s.x = 30; s.z = 4; s.y = terrain.footY(30, 4, 0);
  run(s, [], 30);
  assert.ok(s.body.heat >= 99, `heat in the open sun after 30 s: ${s.body.heat.toFixed(0)}`);
  assert.equal(s.body.overheated, true);
  s.yaw = 0;
  let hot = 0;
  run(s, ["KeyW"], 1.5, (x) => { hot = Math.max(hot, Math.abs(x.speed)); });
  assert.ok(hot < 4, `an overheated pilot walks slowly: ${hot.toFixed(1)} m/s`);
  s.x = 2.4; s.z = -14; s.y = terrain.footY(2.4, -14, 0); s.vx = 0; s.vz = 0;
  run(s, [], 8);
  assert.ok(s.body.heat < 40, `the oasis cools: ${s.body.heat.toFixed(0)}`);
  assert.equal(s.body.overheated, false);
  assert.ok(s.hud().rules && s.hud().rules.heat !== undefined, "no heat on the HUD");
});

test("Ioki: low gravity — a jump goes far higher and lasts longer than on the desert", () => {
  const apex = (id) => {
    const s = sim(id);
    s.x = terrain.SPAWN.x; s.z = terrain.SPAWN.z; s.y = terrain.footY(s.x, s.z, 0);
    const base = s.y;
    let top = base, air = 0;
    run(s, ["Space"], DT * 2);
    run(s, [], 4, (x) => { top = Math.max(top, x.y); if (x.y > base + 0.05) air += DT; });
    return { h: top - base, air };
  };
  const desert = apex("fable");
  const ioki = apex("ioki");
  assert.ok(ioki.h > desert.h * 1.8, `Ioki jump ${ioki.h.toFixed(2)} m vs ${desert.h.toFixed(2)} m`);
  assert.ok(ioki.air > desert.air * 1.8, `Ioki air time ${ioki.air.toFixed(2)} s vs ${desert.air.toFixed(2)} s`);
});

test("Pearce: the lake is not a wall — the pilot swims on a breath meter and is washed ashore when it runs out", () => {
  const s = sim("pearce");
  assert.ok(s.rules && s.rules.swim, "Pearce has no swimming");
  const lake = terrain.PEARCE_LAKES[0];
  s.x = lake.x + lake.rx + 6; s.z = lake.z; s.y = terrain.footY(s.x, s.z, 0);
  s.yaw = Math.PI / 2; // facing -x, into the lake
  let swam = false;
  run(s, ["KeyW"], 6, (x) => { if (x.body.swimming) swam = true; });
  assert.ok(swam, "the pilot never entered the water");
  assert.ok(s.x < lake.x + lake.rx, `the pilot is in the lake: x ${s.x.toFixed(1)}`);
  assert.ok(s.body.breath < 100, "swimming does not cost breath");
  run(s, [], 20);
  assert.equal(s.body.swimming, false, "out of breath the pilot stays in the water");
  assert.ok(terrain.footY(s.x, s.z, 0) > -0.45, "washed ashore onto dry land");
});

test("planets without these rules keep the old walk: the sea is still a wall on Fable", () => {
  const s = sim("fable");
  assert.ok(!s.rules.swim && !s.rules.heat && s.rules.gravity === 1);
  s.x = 0; s.z = 60; s.y = terrain.footY(0, 60, 0); s.yaw = Math.PI; // facing +z, toward the sea
  let swam = false;
  run(s, ["KeyW"], 8, (x) => { if (x.body.swimming) swam = true; });
  assert.equal(swam, false, "the pilot swims on Fable");
  assert.equal(s.body.breath, 100, "breath is spent on Fable");
  assert.equal(s.body.heat, 0, "heat builds on Fable");
});

// Owner 24.11.2026: "Живая планета Fable". Neuno in the Star Atlas lore is a living sentient planet with
// an "immune system". On Fable the planet notices the pilot: running over wild ground raises its
// attention, a quiet (stealth) step, standing still or the town lower it; at 60 vines tug at the feet;
// at 100 the planet pushes the pilot back to the pad. Six glowing spores calm it when gathered.
test("Fable: running in the wild raises the planet's attention, vines slow you, the immune push sends you to the pad", () => {
  const s = sim("fable");
  assert.ok(s.rules.living, "Fable is not a living planet");
  s.x = -40; s.z = -30; s.y = terrain.footY(-40, -30, 0); s.yaw = 0;
  s.mood = "sport";
  let attention = 0, slowed = false;
  run(s, ["KeyW"], 5, (x) => { attention = Math.max(attention, x.body.attention); if (x.body.vines) slowed = true; });
  assert.ok(attention > 20, `running in the wild raises attention: ${attention.toFixed(0)}`);
  s.body.attention = 70;
  s.mood = "walk";
  run(s, ["KeyW"], 1); // the run’s momentum fades first
  s.body.attention = 70;
  let top = 0;
  run(s, ["KeyW"], 1, (x) => { top = Math.max(top, Math.abs(x.speed)); if (x.body.vines) slowed = true; });
  assert.ok(slowed && top < 4.5, `vines tug at the feet: ${top.toFixed(1)} m/s`);
  s.body.attention = 99.9;
  s.mood = "sport";
  let pushed = false;
  run(s, ["KeyW"], 1, (x) => { if (Math.hypot(x.x - terrain.SPAWN.x, x.z - terrain.SPAWN.z) < 1) pushed = true; });
  assert.ok(pushed, `the immune push sends the pilot to the pad: ${s.x.toFixed(1)}, ${s.z.toFixed(1)}`);
  assert.ok(s.body.attention < 50, "after the push the planet calms down");
});

test("Fable: a stealth step calms the planet, spores calm it and are gathered; other planets do not watch", () => {
  const s = sim("fable");
  s.x = -40; s.z = -30; s.y = terrain.footY(-40, -30, 0);
  s.body.attention = 50; s.mood = "stealth";
  run(s, ["KeyW"], 3);
  assert.ok(s.body.attention < 40, `a stealth step calms it: ${s.body.attention.toFixed(0)}`);
  const spores = s.body.spores;
  assert.equal(spores.length, 6, "six spores on Fable");
  for (const sp of spores) assert.ok(terrain.footY(sp.x, sp.z, 0) > -0.3, `spore at ${sp.x},${sp.z} is in the sea`);
  s.body.attention = 60;
  s.x = spores[0].x; s.z = spores[0].z; s.y = terrain.footY(s.x, s.z, 0); s.mood = "walk";
  run(s, [], 0.2);
  assert.equal(spores[0].taken, true, "the spore was not gathered");
  assert.ok(s.body.attention <= 30, `a spore calms the planet: ${s.body.attention.toFixed(0)}`);
  assert.equal(s.hud().rules.spores, "1/6");
  const t = sim("first");
  t.mood = "sport"; t.x = 30; t.z = 4; t.y = terrain.footY(30, 4, 0);
  run(t, ["KeyW"], 3);
  assert.equal(t.body.attention, 0, "Twinsun watches the pilot too");
});

test("Pearce night cold follows the existing solar clock; warmth returns in a house or daylight",()=>{
  const s=sim("pearce");
  const rules= s.rules;
  assert.equal(rules.cold,true);
  // Find dry open ground so swimming and shelter cannot hide the result.
  const point=[[-30,5],[30,5],[-25,24],[25,24],[0,-35]].find(([x,z])=>terrain.footY(x,z,0)>-.4&&!terrain.HOUSES.some(h=>Math.abs(x-h.x)<h.w/2&&Math.abs(z-h.z)<h.d/2));
  assert.ok(point);
  [s.x,s.z]=point;s.y=terrain.footY(s.x,s.z,0);
  run(s,[],5);assert.equal(s.body.warmth,100);
  s.daySeconds=360;
  run(s,[],21);assert.ok(s.body.warmth<25);
  assert.equal(s.hud().rules.warmth,s.body.warmth);
  s.daySeconds=0;
  run(s,[],10);assert.equal(s.body.warmth,100);
  assert.equal(sim("first").hud().rules.warmth,null);
});
test("Cold exposure uses finite active time, wets faster and recovers under shelter",async()=>{
  const {createBody,stepCold,inWarmShelter}=await import("../mini-sim/first-planet/src/game/island/planet-rules.ts");
  const dry=createBody(0,0),wet=createBody(0,0);wet.swimming=true;
  stepCold(dry,100,100,true,-1,10);stepCold(wet,100,100,true,-1,10);
  assert.equal(dry.warmth,60);assert.equal(wet.warmth,30);
  stepCold(dry,100,100,true,-1,NaN);assert.equal(dry.warmth,60);
  const house=terrain.HOUSES[0];assert.ok(inWarmShelter(house.x,house.z));
  stepCold(dry,house.x,house.z,true,-1,4);assert.equal(dry.warmth,100);
  stepCold(wet,100,100,false,-1,7);assert.equal(wet.warmth,100);
});

test("Pearce thermal damage uses the injected shared health and recovers at the pad without resetting HP",()=>{
  const s=sim("pearce");
  let health=2,unsafeMs=0;
  s.setSurvival({read:()=>({health,incapacitated:health===0}),surface:(ms,unsafe,recovery)=>{
    if(unsafe){unsafeMs+=ms;health=Math.max(0,health-ms*.002);}
    else if(recovery)health=Math.min(25,health+ms*.005);
    return true;
  }});
  s.x=30;s.z=4;s.y=terrain.footY(s.x,s.z,0);s.body.warmth=0;s.daySeconds=360;
  run(s,[],1.2);assert.ok(unsafeMs>=1000);
  assert.ok(s.hud().crewRecovering);assert.equal(s.x,terrain.SPAWN.x);
  run(s,[],5.2);assert.ok(!s.hud().crewRecovering);
  assert.ok(health>=24&&health<=25);s.setSurvival(null);assert.equal(s.hud().crewHealth,null);
});


test("Dec09 IDEA-077: real Opus canyon and base feed the existing crew lease",async()=>{
 const {opusAirMode}=await import("../mini-sim/first-planet/src/game/island/planet-rules.ts");
 const s=sim("opus"),z=-15,x=terrain.OPUS_CANYON.x(z),y=terrain.surfaceY(x,z);
 assert.equal(opusAirMode(x,y,z,true),"vacuum");assert.equal(opusAirMode(x,y,z,false),undefined);
 assert.equal(opusAirMode(x,y+3,z,true),undefined);assert.equal(opusAirMode(x+10,y,z,true),undefined);
 let air=60,ms=0,refill=0;
 s.setSurvival({read:()=>({health:100,incapacitated:false,airSeconds:air}),surface:(n,unsafe,recovery,mode)=>{
  if(mode==="vacuum"){ms+=n;air-=n/1000;}
  if(mode==="refill"){refill+=n;air=Math.min(60,air+n/1000);}
  return true;
 }});
 Object.assign(s,{mode:"foot",x,y:terrain.footY(x,z,0),z,vx:0,vy:0,vz:0});run(s,[],1);
 assert.ok(ms>=999&&ms<=1001);assert.ok(s.hud().crewAir<60);assert.equal(s.hud().airMode,"vacuum");
 Object.assign(s,{x:terrain.OPUS_BASE.x,z:terrain.OPUS_BASE.z,y:terrain.footY(terrain.OPUS_BASE.x,terrain.OPUS_BASE.z,0),vx:0,vy:0,vz:0});run(s,[],.5);
 assert.ok(refill>=499);assert.equal(s.hud().airMode,"refill");assert.equal(sim("pearce").hud().crewAir,null);
});

test("Twinsun cockpit stops heat injury immediately while the pilot is still hot", () => {
  const s = sim("first");
  let unsafeMs = 0;
  s.setSurvival({
    read: () => ({ health: 100, incapacitated: false }),
    surface: (ms, unsafe) => { if (unsafe) unsafeMs += ms; return true; },
  });
  s.x = 30;
  s.z = 4;
  s.y = terrain.footY(s.x, s.z, 0);
  s.body.heat = 100;
  run(s, [], 0.5);
  assert.ok(unsafeMs >= 499, "a pilot in the open still takes heat damage");
  s.mode = "bike";
  s.flightMode = true;
  unsafeMs = 0;
  run(s, [], 0.5);
  assert.ok(s.body.heat > 75 && s.body.heat < 100, "stored heat decays in the cockpit");
  assert.equal(unsafeMs, 0, "boarding must stop shared health damage without waiting for cooldown");
});
