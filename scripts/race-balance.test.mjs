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
  let resolveCount = 0, rejectCount = 0, runtimeCount = 0;
  const onReady = /\bonReady=\{onReady\}/.test(child) ? () => { resolveCount++; } : undefined;
  const onLoadError = /\bonLoadError=\{onLoadError\}/.test(child) ? () => { rejectCount++; } : undefined;
  const onRuntimeError = /\bonRuntimeError=\{onRuntimeError\}/.test(child) ? () => { runtimeCount++; } : undefined;
  const start = component.indexOf("    const loop = (now: number) => {");
  const end = component.indexOf("\n    frame = requestAnimationFrame(loop);", start);
  const code = component.slice(start, end).replace("(now: number)", "(now)");
  const driver = new Function("world", "onReady", "onLoadError", "onRuntimeError", `
    let renderedFrames=0, firstFleetFrame=null, frame=0, last=0, acc=0, hudAt=0, rHeld=false, elapsed=0, stopped=false, readyCalls=0;
    let disposed=0, failed=false, visibleError=null, queued=0;
    const race={time:0,go:0,step(){},hud(){},cars:[{finished:false}]}, phaseRef={current:"gate"},viewRef={current:0},fleetRef={current:false};
    const mapRef={current:null},camHeld={current:false},mutedRef={current:false},step=1/60,audio=null;
    const activeKeys=()=>new Set(),readDrive=()=>({}),setHud=()=>{},setFleet=s=>failed=!!s.failed,setRuntimeError=s=>visibleError=s;
    const raceFailure=(phase,frame)=>({message:"Не удалось продолжить гонку. Вернитесь на остров.",phase,frame});
    const console={error(){}};
    const requestAnimationFrame=()=>++queued,cancelAnimationFrame=()=>{queued=0};
    const cleanup=(error)=>{stopped=true;disposed++;cancelAnimationFrame();world.dispose(error)};
    ${code}
    return { draw(now){try{loop(now)}catch(e){}}, read(){return {renderedFrames,firstFleetFrame,disposed,failed,visibleError,queued}} };
  `);
  let failAt=Infinity, calls=0, worldFailed=false;
  const world = {update(){if(++calls===failAt)throw Error("injected frame failure");},fleetStatus:()=>({ready:false,failed:worldFailed,visibleShips:0,visibleFallback:0}),dispose(failed){worldFailed=failed;}};
  const normal=driver(world,onReady,onLoadError,onRuntimeError);
  normal.draw(17); normal.draw(34);
  const beforeError={resolveCount,rejectCount,...normal.read()};
  failAt=++calls; calls--;
  const broken=driver(world,onReady,onLoadError,onRuntimeError);
  broken.draw(17);
  const rejectedOnFirstRender=rejectCount;
  worldFailed=false;failAt=calls+2;
  const later=driver(world,onReady,onLoadError,onRuntimeError);
  later.draw(17);later.draw(34);later.draw(51);
  const laterResult={...beforeError,rejectedOnFirstRender, later:later.read(),runtimeCount, laterReadyCount:resolveCount-beforeError.resolveCount};
  // A successful render followed by failure in fleetStatus on frame one is
  // a runtime error, not a load failure.
  const beforePost={resolveCount,rejectCount,runtimeCount};
  let statusFailed=false;
  const post=driver({update(){},fleetStatus(){if(!statusFailed){statusFailed=true;throw Error("post-render failure");}return {ready:false,failed:true};},dispose(){}},onReady,onLoadError,onRuntimeError);
  post.draw(17);post.draw(34);
  return {...laterResult,post:{...post.read(),ready:resolveCount-beforePost.resolveCount,load:rejectCount-beforePost.rejectCount,runtime:runtimeCount-beforePost.runtimeCount}};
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
  assert.equal(actual.runtimeCount,1,"second-frame failure must notify runtime error exactly once");
  assert.equal(actual.later.failed,true,"second-frame failure must mark fleet failed");
  assert.equal(actual.later.disposed,1,"second-frame failure must clean up the world exactly once");
  assert.equal(actual.later.visibleError,"Не удалось продолжить гонку. Вернитесь на остров.");
  assert.ok(actual.later.visibleError.length<=200);
  assert.equal(actual.post.ready,1,"first successful render must notify ready before post-render work");
  assert.equal(actual.post.load,0,"post-render failure is not a load failure");
  assert.equal(actual.post.runtime,1,"post-render failure must notify runtime exactly once");
  assert.equal(actual.post.renderedFrames,1);
  assert.equal(actual.later.renderedFrames,1,"rendering must stop after runtime failure");
  assert.equal(actual.laterReadyCount,1,"onReady must fire once for the failing mount");
});

test("derby hunter holds a fair assignment, switches on invalid elevation and excludes wrecks",()=>{
 const race=stage(),you=race.cars[0];
 const source=readFileSync(new URL("mini-sim/first-planet/src/game/sim.ts",ROOT),"utf8");
 const code=source.slice(source.indexOf("function updateDerbyHunter("),source.indexOf("function derbyHunt("))
   .replace("race: Race","race").replace("dt: number","dt").replace("c:Car","c");
 const update=new Function("sameElevation",code+";return updateDerbyHunter")((a,b,t)=>a===null||b===null||Math.abs(a-b)<t);
 Object.assign(you,{x:0,z:0,altitude:0});
 for(let i=1;i<4;i++)Object.assign(race.cars[i],{x:i*10,z:0,altitude:0});
 update(race,1/60);assert.equal(race.hunter,1);
 race.cars[2].x=2;
 update(race,1);assert.equal(race.hunter,1);
 update(race,1.5);assert.equal(race.hunter,2);
 race.cars[2].wrecked=true;update(race,.01);assert.equal(race.hunter,1);
 race.openWorld={};race.cars[1].altitude=20;update(race,.01);assert.equal(race.hunter,3);
 you.finished=true;update(race,.01);assert.equal(race.hunter,-1);
});

test("derby continuous contacts catch pass-through, separating overlaps and head-on vs side rams",async()=>{
 const {sweptContact,ramContactScale,restoreSystems}=await import("../mini-sim/first-planet/src/game/race-contact.ts");
 const a={x:-5,z:0},b={x:5,z:0};
 const hit=sweptContact(a,b,b,a,3);
 assert.ok(hit);assert.ok(Math.abs(hit.t-.35)<1e-8);assert.equal(hit.nx,1);
 assert.equal(sweptContact({x:0,z:0},{x:-4,z:0},{x:1,z:0},{x:5,z:0},3),null);
 assert.equal(sweptContact(a,{x:5,z:0},{x:0,z:4},{x:0,z:4},3),null);
 assert.ok(ramContactScale(-1)>ramContactScale(0));assert.equal(ramContactScale(-1),1);
 const systems={engine:8,left:22,right:95,brake:0};restoreSystems(systems,35);
 assert.deepEqual(systems,{engine:43,left:57,right:100,brake:35});
});
test("derby wreck cannot drift, boost, be repaired in place or be moved by the pilot",()=>{
 const race=stage(),you=race.cars[0],r=race.cars[1];r.hull=0;
 race.step(1/60,IDLE,true);assert.ok(r.wrecked);
 const pose={x:r.x,z:r.z,yaw:r.yaw,altitude:r.altitude};
 Object.assign(r,{speed:40,lat:15,boost:2});
 for(let i=0;i<180;i++)race.step(1/60,IDLE,true);
 assert.deepEqual({x:r.x,z:r.z,yaw:r.yaw,altitude:r.altitude},pose);
 assert.equal(r.speed,0);assert.equal(r.lat,0);
 you.hull=0;race.step(1/60,IDLE,true);assert.ok(you.wrecked);
 const dead={x:you.x,z:you.z,yaw:you.yaw};
 race.pitting=true;race.patch();assert.equal(you.hull,0);
 race.respawnYou();race.leavePit();
 assert.deepEqual({x:you.x,z:you.z,yaw:you.yaw},dead);
 assert.equal(you.speed,0);assert.equal(you.boost,0);assert.equal(race.pitting,false);
});

// Owner 14.12: a full hull survives ~20–25 ordinary nose rams, and a boost never amplifies recoil.
test("derby recoil budget and armour are independent of victim damage",()=>{
  const pilot={you:true,armour:0,ramBoost:0}, rival={you:false,armour:0,ramBoost:0};
  const ordinary=sim.derbyRamCosts(25,1,-1,pilot,rival);
  assert.ok(Math.ceil(100/ordinary.recoil)>=20 && Math.ceil(100/ordinary.recoil)<=25);
  assert.ok(ordinary.damage>=20);
  assert.equal(sim.derbyRamCosts(25,1,-1,{...pilot,ramBoost:10},rival).recoil,ordinary.recoil);
  assert.equal(sim.derbyRamCosts(25,1,-1,pilot,{...rival,armour:10}).recoil,ordinary.recoil);
  assert.equal(sim.derbyRamCosts(25,1,-1,{...pilot,armour:10},rival).recoil,ordinary.recoil/2);
  assert.ok(sim.derbyRamCosts(25,1,0,pilot,rival).recoil>ordinary.recoil);
  assert.ok(sim.derbyRamCosts(80,1.3,-1,{...rival,ramBoost:10},pilot).damage<=20);
  assert.ok(sim.derbyRamCosts(80,1.3,-1,pilot,rival).recoil<=20);
});

test("derby catalogue hull mass changes impulse and recoil without altering equal-mass budget",()=>{
 const small=sim.derbyMass(6.5),heavy=sim.derbyMass(12);
 assert.ok(small<1&&heavy>1);assert.equal(sim.derbyMass(9),1);
 const p={you:true,armour:0,ramBoost:0},r={you:false,armour:0,ramBoost:0};
 const a=sim.derbyRamCosts(25,1,-1,{...p,raceMass:small},{...r,raceMass:heavy});
 const b=sim.derbyRamCosts(25,1,-1,{...p,raceMass:heavy},{...r,raceMass:small});
 assert.ok(a.recoil>b.recoil);assert.ok(a.damage<b.damage);
 assert.equal(Math.ceil(100/sim.derbyRamCosts(25,1,-1,p,r).recoil),24);
});

test("BUG-021 road racers exchange momentum without derby damage or trap immunity", () => {
  for (const mode of ["laps","slalom","elimination"]) {
    const race = sim.createRace(11,mode==="elimination"?"opus":"first",1,mode);
    for (const k of ["boxes","traps","mobs","slicks","blocks","ramps"]) race[k] = [];
    const [a,b] = race.cars;
    race.cars.length = 2;
    const hulls = [a.hull,b.hull];
    Object.assign(b,{x:a.x-3.15*Math.sin(a.yaw),z:a.z-3.15*Math.cos(a.yaw),yaw:a.yaw,speed:0,lat:0});
    a.speed = 40;
    for (let i=0;i<5;i++) race.step(1/60,IDLE,true);
    assert.ok(Math.hypot(a.x-b.x,a.z-b.z)>=3,mode);
    assert.ok(a.speed<30 && b.speed>12,mode);
    assert.equal(race.hud().hazard,"ram");
    const burst=a.roadSpark;
    assert.ok(burst && burst.speed>20 && burst.time<=race.time);
    assert.ok(Math.abs(Math.hypot(burst.nx,burst.nz)-1)<1e-6);
    assert.equal(b.roadSpark,undefined,"one burst per contact");
    assert.deepEqual([a.hull,b.hull],hulls);
    assert.equal(a.hazardCd,0);
    assert.equal(race.timeLeft,0);
    b.finished=true;
    for (let i=0;i<40;i++) race.step(1/60,IDLE,true);
    assert.equal(race.hud().hazard,null);
    assert.equal(a.roadSpark,undefined);
  }
});

test("Opus ships lean into the bend, level out and reset on respawn", () => {
  for (const steer of [-1,1]) {
    const r=sim.createRace(11,"opus",1,"elimination"), car=r.cars[0];
    r.cars.length=1;
    car.speed=25;
    for(let i=0;i<10;i++) r.step(1/60,{...IDLE,steer,drift:true},true);
    assert.ok(car.bank*steer>0.15 && Math.abs(car.bank)<=0.32);
    for(let i=0;i<35;i++) r.step(1/60,IDLE,true);
    assert.ok(Math.abs(car.bank)<0.01);
    car.bank=0.25;
    r.respawnYou();
    assert.equal(car.bank,0);
  }
});
