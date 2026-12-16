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


// Discover the emitted contact loop and its helpers by the physical contract,
// not the minifier's local variable names.
function bundleStaticContact(bundle){
 const id="[\\w$]+";
 const loopRE=new RegExp("for\\((?:let|const)\\s*\\[("+id+"),\\s*("+id+")\\]\\s*of\\s+("+id+")\\.entries\\(\\)\\)\\{","g");
 const blockEnd=(s,open)=>{
   let depth=0;
   for(let i=open;i<s.length;i++){
     if(s[i]==="{")depth++;
     if(s[i]==="}"&&--depth===0)return i+1;
   }
   throw Error("unclosed emitted contact block");
 };
 const pick=(re,s)=>{const m=s.match(re);assert.ok(m,"missing emitted contact contract "+re);return m;};
 const escape=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,"\\$&");
 let selected=null;
 for(const m of bundle.matchAll(loopRE)){
   const nearby=bundle.slice(m.index,m.index+500);
   if(!/\.wrecked\|\|!.*?\.openWorld&&.*?\.airT>0\)continue;/.test(nearby)||!nearby.includes(".blocks)"))continue;
   const end=blockEnd(bundle,m.index+m[0].length-1),body=bundle.slice(m.index,end);
   if(!body.includes(".contact.t")||!body.includes(".r+1.3"))continue;
   assert.equal(selected,null,"exactly one emitted static contact loop");
   selected={body,index:m[1],car:m[2],cars:m[3]};
 }
 assert.ok(selected,"emitted static contact loop not found");
 const {body,index,car,cars}=selected;
 const ce=escape(car),ie=escape(index);
 const race=pick(/of\s+([\w$]+)\.blocks\)/,body)[1];
 const swept=pick(new RegExp("("+id+")\\(("+id+"),\\2,("+id+")\\["+ie+"\\],"+ce+",\\2\\.r\\+1\\.3\\)"),body);
 const previous=swept[3];
 const velocity=pick(new RegExp("("+id+")\\("+ce+"\\),"+id+"=-\\("),body)[1];
 const wall=pick(new RegExp("("+id+")\\("+ce+","+id+","+id+"\\);if\\("+ce+"\\.wreckCd"),body)[1];
 const costs=pick(/\?([\w$]+)\([\w$]+\):0:([\w$]+)\([\w$]+\)\)/,body);
 const damage=pick(new RegExp("("+id+")\\("+ce+",\\{\\.\\.\\.("+id+")\\("+ce+",-"+id+",-"+id+"\\),power:"),body);
 const wreck=pick(new RegExp("&&("+id+")\\("+ce+",null\\)"),body)[1];
 const elevation=pick(new RegExp("!("+id+")\\("+ce+"\\.altitude,"),body)[1];
 const fn=name=>{
   const m=new RegExp("function\\s+"+escape(name)+"\\([^)]*\\)\\{").exec(bundle);
   assert.ok(m,"emitted helper "+name);
   return bundle.slice(m.index,blockEnd(bundle,m.index+m[0].length-1));
 };
 const wallSource=fn(wall),setVelocity=pick(/return ([\w$]+)\(/,wallSource)[1];
 const helpers=[velocity,setVelocity,wall,swept[1],costs[1],costs[2],damage[2]].map(fn).join("\n");
 return new Function(race,cars,previous,damage[1],wreck,elevation,helpers+"\n"+body);
}

test("a fast ship cannot tunnel through a complete static obstacle between samples",()=>{
 const source=readFileSync(new URL("mini-sim/first-planet/src/game/sim.ts",ROOT),"utf8");
 const bundle=readFileSync(new URL("mini-sim/first-planet/wp-dist/first-planet.js",ROOT),"utf8");
 assert.match(source,/sweptContact\(block,block,previous\[index\],car,block\.r\+1\.3\)/);
 const run=bundleStaticContact(bundle);
 const car=()=>({x:10,z:0,yaw:-Math.PI/2,speed:28,lat:0,hull:100,armour:0,wreckCd:0,hazardCd:0,airT:0,altitude:0,you:true,impacts:[]});
 const blocks=()=>[{x:4,z:0,r:2,kind:"hulk"},{x:-2,z:0,r:2,kind:"hulk"}];
 const apply=(c,blocks,openWorld=null)=>{
   const race={blocks,openWorld,timeLeft:20};
   run(race,[c],[{x:-10,z:0}],(c,h)=>c.impacts.push(h),()=>{throw Error("unexpected wreck");},(a,b)=>Math.abs(a-b)<1);
   return race;
 };
 for(const reverse of [false,true]){
   const c=car(),list=blocks();if(reverse)list.reverse();
   apply(c,list);
   assert.ok(c.x<-5.29&&c.speed<0&&c.hull<90);assert.equal(c.impacts.length,1);assert.ok(c.impacts[0].z<-.99);
 }
 const c=car(),crate={x:-2,z:0,r:2,kind:"crate",integrity:1},hulk=blocks()[0];
 const race=apply(c,[hulk,crate]);
 assert.equal(crate.broken,true);assert.ok(c.x<-5.29&&c.speed>0);
 assert.equal(c.hull,100);assert.equal(c.impacts.length,0);assert.equal(race.timeLeft,23);
 const flying=car();flying.airT=.5;apply(flying,blocks());assert.equal(flying.x,10);assert.equal(flying.hull,100);
 const raised=car();raised.altitude=10;apply(raised,blocks(),{height:()=>0});assert.equal(raised.x,10);assert.equal(raised.hull,100);
});
