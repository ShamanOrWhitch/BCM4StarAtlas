// Owner 29.11.2026: "трассы гонки всё надо ближе к Кармагеддону на Fable" (genre only, no Carmageddon or Dethrace code
// or data). The derby course is an arena: a wide band, a junkyard of big ship hulks that stand solid, ramps that throw
// a fast car into the air, and derby pickups — repair, armour, a ram nose.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const sim = await import(SRC + "game/sim.ts");
const track = await import(SRC + "game/track.ts");
const IDLE = { throttle: 0, brake: 0, steer: 0, drift: false, use: false };
// The wide arena band is the lap course (on the Fable planet map the derby keeps to the town street, planet-map-race).
const derby = () => { globalThis.localStorage.clear(); const r = sim.createRace(7, "first", 1, "derby"); r.go = 0; return r; };

test("the derby course is a wide arena with a junkyard of hulks and ramps", () => {
  const r = derby();
  const laps = sim.createRace(7, "first", 1, "laps");
  assert.ok(r.track.halfWidth >= laps.track.halfWidth * 2, `the arena is ${r.track.halfWidth} m wide each side`);
  assert.ok((r.blocks || []).filter((b) => b.kind === "hulk").length >= 6, `${(r.blocks || []).filter((b) => b.kind === "hulk").length} hulks in the junkyard`);
  assert.ok((r.ramps || []).length >= 3, `${(r.ramps || []).length} ramps`);
  // 30.11.2026: the arena is also a city (houses, arch columns); the junkyard is its hulks.
  for (const b of r.blocks.filter((x) => x.kind === "hulk")) assert.ok(typeof b.model === "string" && b.r > 1.5, "a hulk without a ship model");
  assert.equal((laps.blocks || []).length, 0, "a laps race got a junkyard");
});

test("a hulk stands solid: a fast car is thrown back, hurt on the side it hit", () => {
  const r = derby();
  const car = r.cars[1];
  const b = r.blocks[0];
  // Put the car 1 m short of the hulk's edge, nose on it, at 28 m/s.
  const yaw = Math.atan2(-(b.x - car.x), -(b.z - car.z));
  car.yaw = yaw;
  car.x = b.x + Math.sin(yaw) * (b.r + 1.6);
  car.z = b.z + Math.cos(yaw) * (b.r + 1.6);
  car.speed = 28;
  const hull = car.hull;
  for (let i = 0; i < 12; i += 1) r.step(1 / 60, IDLE, true);
  const d = Math.hypot(car.x - b.x, car.z - b.z);
  assert.ok(d >= b.r + 1.2, `the car went ${d.toFixed(2)} m into a hulk of ${b.r.toFixed(2)} m`);
  assert.ok(hull - car.hull > 10, `hitting a hulk at 28 m/s cost ${(hull - car.hull).toFixed(1)} hull`);
  assert.ok(car.impacts.some((i) => i.z < -0.5), "the dent is not at the nose");
});

test("a ramp throws a fast car into the air, and in the air it hits nothing", () => {
  const r = derby();
  const car = r.cars[0];
  const ramp = r.ramps[0];
  const at = track.sampleAt(r.track, ramp.s - 3);
  car.x = at.x + at.nx * ramp.lat; car.z = at.z + at.nz * ramp.lat;
  car.s = at.s; car.yaw = Math.atan2(-at.tx, -at.tz); car.speed = 30;
  let top = 0;
  for (let i = 0; i < 90; i += 1) { r.step(1 / 60, { ...IDLE, throttle: 1 }, true); top = Math.max(top, car.y || 0); }
  assert.ok(top > 1.5, `the car rose only ${top.toFixed(2)} m off the ramp`);
});

test("derby pickups: repair mends, armour halves the damage, the ram nose hits harder", () => {
  const r = derby();
  const you = r.cars[0];
  you.hull = 40; you.item = "repair";
  r.step(1 / 60, { ...IDLE, use: true }, true);
  assert.ok(you.hull >= 74, `repair left the hull at ${you.hull}`);
  assert.ok(sim.DERBY_ITEMS.includes("armour") && sim.DERBY_ITEMS.includes("ram"));
  const screen = readFileSync(new URL("mini-sim/first-planet/src/components/shoal-race.tsx", ROOT), "utf8");
  assert.match(screen, /Броня/);
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /race\.blocks/, "the hulks are not drawn");
  assert.match(world, /race\.ramps/, "the ramps are not drawn");
});


test("fixed obstacles have a distinct bounded damage curve, without punishing slow contacts",()=>{
  assert.equal(sim.derbyObstacleCost(6),0);
  assert.ok(sim.derbyObstacleCost(12)>0 && sim.derbyObstacleCost(12)<3);
  assert.ok(sim.derbyObstacleCost(28)>10 && sim.derbyObstacleCost(28)<15);
  assert.equal(sim.derbyObstacleCost(80),20);
  const r=derby(), car=r.cars[0], b=r.blocks.find(b=>b.kind==="hulk");
  r.blocks=[b];r.ramps=[];r.mobs=[];r.traps=[];r.boxes=[];
  for(const rival of r.cars.slice(1)){rival.finished=true;rival.x+=1000;rival.z+=1000;}
  const yaw=Math.atan2(-(b.x-car.x),-(b.z-car.z));
  car.yaw=yaw;car.x=b.x+Math.sin(yaw)*(b.r+1.6);car.z=b.z+Math.cos(yaw)*(b.r+1.6);car.speed=28;
  const hull=car.hull;
  for(let i=0;i<3;i++)r.step(1/60,IDLE,true);
  assert.ok(hull-car.hull>10,"solid hulk must cost more than a gentle ram");
  assert.ok(Math.hypot(car.x-b.x,car.z-b.z)>=b.r+1.2,"hull may not penetrate hulk");
  assert.ok(car.impacts.some(i=>i.z<-.5),"damage remains local to impact");
});


test("a fast ship cannot tunnel through a complete static obstacle between samples",()=>{
 const source=readFileSync(new URL("mini-sim/first-planet/src/game/sim.ts",ROOT),"utf8");
 const bundle=readFileSync(new URL("mini-sim/first-planet/wp-dist/first-planet.js",ROOT),"utf8");
 assert.match(source,/sweptContact\(block,block,previous\[index\],car,block\.r\+1\.3\)/);
 const start=bundle.indexOf("for(const [index,car] of r.entries()){if(car.wrecked"),end=bundle.indexOf("for(let t=0;t<r.length;t+=1)for(let i=t+1;",start);
 assert.ok(start>=0&&end>start);
 const helpers=["Kv","qv","Yv","Zv","rb","derbyImpactCost"].map(name=>{const a=bundle.indexOf("function "+name+"("),b=bundle.indexOf("function ",a+10);assert.ok(a>=0&&b>a);return bundle.slice(a,b);}).join("\n");
 const run=new Function("e","r","n","kb","o","iy",helpers+bundle.slice(start,end));
 const car={x:10,z:0,yaw:-Math.PI/2,speed:28,lat:0,hull:100,armour:0,wreckCd:0,hazardCd:0,airT:0,impacts:[]};
 run({blocks:[{x:4,z:0,r:2,kind:"hulk"},{x:-2,z:0,r:2,kind:"hulk"}],openWorld:null},[car],[{x:-10,z:0}],(c,h)=>c.impacts.push(h),()=>{},()=>true);
 assert.ok(car.x<-5.29&&car.speed<0&&car.hull<90);assert.equal(car.impacts.length,1);assert.ok(car.impacts[0].z<-.99);
});
