// Owner 26.11.2026 (IDEA-033): a whole sphere planet to fly over (Magic Carpet 2 as a genre only), "ресурсы
// вываливаются: доски, ящики, бочки, рюкзаки … из этого будем строить базы … один уровень с несколькими
// точками интереса и улучшением собственной базы … капитан должен разрешить нашему герою взять любой
// корабль". The level Orbis plays on the one ship core (ship-core.js). This test flies it by intents.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";

// The page loads the one ship core before First Planet; so does the test.
await import("../mini-sim/assets/js/ship-core.js");
const orbisMod = await import("../mini-sim/first-planet/src/game/sphere/orbis.ts");
const { createOrbis, FLEET, CASTLE_TIERS, ORBIS, TOWERS, HOME, CAPTAIN } = orbisMod;

const sub = (a, b) => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const len = (a) => Math.hypot(a.x, a.y, a.z);

/** Steer the ship over the sphere towards a point: yaw by which side of the nose the target lies. */
function steer(ship, target) {
  const to = sub(target, ship.position);
  const up = ship.up;
  const flat = sub(to, { x: up.x * dot(to, up), y: up.y * dot(to, up), z: up.z * dot(to, up) });
  const side = dot(cross(ship.forward, flat), up);
  const ahead = dot(ship.forward, flat) / (len(flat) || 1);
  return { yaw: side > 0 ? -Math.min(1, Math.abs(side) / 20 + 0.2) : Math.min(1, Math.abs(side) / 20 + 0.2), ahead, d: len(to) };
}

function flyTo(game, target, { stopAt = 6, low = false, fire = false, seconds = 120 } = {}) {
  for (let i = 0; i < seconds * 60; i += 1) {
    const ship = game.state.ship;
    const s = steer(ship, target);
    if (s.d < stopAt) return true;
    game.step(1 / 60, { thrust: s.ahead > 0.3 ? 1 : 0.3, yaw: s.yaw, lift: low ? -1 : 0, fire: fire && s.ahead > 0.97 && s.d < 26 });
  }
  return false;
}

test("the captain lets the hero take any of the parked ships, and each flies its own way", () => {
  const game = createOrbis(5);
  assert.equal(game.state.phase, "briefing", "the hero takes a ship without the captain's word");
  assert.ok(CAPTAIN.lines.join(" ").match(/корабль/i));
  assert.ok(FLEET.length >= 3);
  const speeds = FLEET.map((make) => {
    const g = createOrbis(5);
    g.takeShip(make.id);
    for (let i = 0; i < 240; i += 1) g.step(1 / 60, { thrust: 1 });
    return g.state.ship.speed;
  });
  assert.ok(new Set(speeds.map((v) => v.toFixed(1))).size === FLEET.length, "the captain's ships all fly the same");
  game.takeShip("lancer");
  assert.equal(game.state.phase, "fly");
});

test("a tower brought down spills boards, crates, barrels and backpacks; the fortress keeps its shield while a tower stands", () => {
  const game = createOrbis(5);
  game.takeShip("lancer");
  const tower = game.state.towers[0];
  assert.ok(flyTo(game, tower.at, { stopAt: 4.5, fire: true, seconds: 200 }) || tower.hp <= 0, "the ship cannot reach the tower");
  for (let i = 0; i < 600 && tower.hp > 0; i += 1) {
    const s = steer(game.state.ship, tower.at);
    game.step(1 / 60, { thrust: s.d > 14 ? 0.6 : 0, yaw: s.yaw, fire: s.ahead > 0.95 });
  }
  assert.ok(tower.hp <= 0, "the tower does not fall to the ship's fire");
  // Flying over the spill already takes some of it (as a carpet does): count everything that fell.
  const drops = game.state.drops;
  assert.ok(drops.length >= 3, "the fallen tower spills no loot");
  for (const d of drops) assert.ok(["board", "crate", "barrel", "backpack"].includes(d.kind));
  assert.equal(game.shieldUp(), true, "the fortress shield falls with one tower down");
});

test("loot taken low over the ground goes home in the hold and builds the castle", () => {
  const game = createOrbis(9);
  game.takeShip("barge");
  // Bring two towers down, take all their loot, fly home.
  for (const tower of game.state.towers.slice(0, 3)) {
    for (let i = 0; i < 260 * 60 && tower.hp > 0; i += 1) {
      const s = steer(game.state.ship, tower.at);
      game.step(1 / 60, { thrust: s.d > 14 ? 1 : 0, yaw: s.yaw, fire: s.ahead > 0.95 && s.d < 26 });
    }
    for (const drop of game.state.drops) {
      if (drop.taken || game.state.hold.length >= 8) continue;
      flyTo(game, drop.at, { stopAt: 2.5, low: true, seconds: 60 });
    }
  }
  const carried = game.state.hold.length;
  assert.ok(carried >= 4, `the hold carries ${carried} things: loot is not taken low over the ground`);
  const home = game.state.ground(HOME, 0);
  assert.ok(flyTo(game, home, { stopAt: ORBIS.homeRange * 0.6, seconds: 200 }), "the ship cannot fly home");
  for (let i = 0; i < 30; i += 1) game.step(1 / 60, {});
  assert.equal(game.state.hold.length, 0, "the hold is not unloaded over the base");
  const delivered = Object.values(game.state.materials).reduce((a, b) => a + b, 0)
    + CASTLE_TIERS.slice(0, game.state.castle).reduce((a, t) => a + Object.values(t.cost).reduce((x, y) => x + y, 0), 0);
  assert.ok(delivered >= carried, "the delivered loot is lost");
  // Enough materials build the next tier over the base.
  Object.assign(game.state.materials, { board: 10, crate: 10, barrel: 10, backpack: 10 });
  for (let i = 0; i < 10; i += 1) game.step(1 / 60, {});
  assert.equal(game.state.castle, CASTLE_TIERS.length, "the castle does not grow from the delivered materials");
  assert.equal(TOWERS.length, 6);
});


// PLANET-CORE-1: a normal newly arrived Orbis game can enter orbit from its briefing.
test("PLANET-CORE-1: select visible safe ground, cancel, then land at committed coordinates", () => {
  const game=createOrbis(7);
  assert.equal(game.state.phase,"briefing");
  game.openOrbit?.();
  assert.equal(game.state.orbit?.stage,"select","arrival lacks orbital selection state");
  assert.equal(game.state.ship,null,"selection must not spawn a ship");
  assert.equal(game.selectOrbitPoint({x:0,y:0,z:-1}),false,"far hemisphere selectable");
  assert.equal(game.selectOrbitPoint({x:0,y:0,z:1}),true);
  const candidate=game.state.orbit.candidate;
  assert.ok(candidate.safe);
  assert.equal(game.state.landing,null);
  assert.equal(game.cancelOrbit(),true);
  assert.equal(game.state.phase,"briefing");
  assert.equal(game.state.landing,null);
  assert.equal(game.state.ship,null);
  game.openOrbit();
  assert.equal(game.selectOrbitPoint({x:0,y:0,z:1}),true);
  const before=JSON.stringify(game.state.towers);
  assert.equal(game.confirmOrbit("lancer"),true);
  assert.equal(game.state.orbit.stage,"descent");
  const target=game.state.landing;
  assert.ok(target&&target.safe);
  const start=game.state.ship.position;
  const expected=game.state.ground(target.n,3.2);
  assert.ok(len(sub(start,expected))>30,"instant teleport instead of descent");
  for(let i=0;i<10;i++)game.step(.1,{thrust:1,fire:true});
  assert.equal(game.state.orbit.stage,"descent");
  assert.ok(len(sub(game.state.ship.position,expected))<len(sub(start,expected)));
  for(let i=0;i<10;i++)game.step(.1,{});
  assert.equal(game.state.orbit,null);
  assert.equal(game.state.phase,"fly");
  assert.equal(game.state.fleetId,"lancer");
  assert.ok(len(sub(game.state.ship.position,expected))<.001,"landing missed selected point");
  assert.deepEqual(game.state.bolts,[]);
  assert.equal(JSON.stringify(game.state.towers),before,"descent ran surface combat");
  game.step(.05,{});
  assert.ok(len(sub(game.state.ship.position,expected))<.01,"ship settles at different point");
});

test("PLANET-CORE-1: an occupied or hostile candidate cannot commit, visible coordinate is normalized",()=>{
  const game=createOrbis(9);
  game.openOrbit();
  game.rotateOrbit(.3,.55);
  assert.equal(game.state.orbit.candidate.safe,false);
  assert.equal(game.confirmOrbit("lancer"),false);
  assert.equal(game.state.ship,null);
  assert.equal(game.state.landing,null);
  game.rotateOrbit(-.3,-.55);
  assert.equal(game.selectOrbitPoint({x:0,y:0,z:4}),true);
  assert.ok(Math.abs(len(game.state.orbit.candidate.n)-1)<1e-9);
  assert.equal(game.selectOrbitPoint({x:0,y:0,z:0}),false);
  assert.equal(game.state.orbit.candidate.longitude,0);
  assert.equal(game.cancelOrbit(),true);
  game.takeShip("lancer");
  assert.equal(game.state.phase,"fly","legacy captain route");
});


test("direct atmospheric arrival preserves the incoming hull, without captain or ground landing",()=>{
  const game=createOrbis(7);
  const arrival={id:"calico-evac",name:"Calico Evac",file:"mesh/ships/calico/flight.glb",length:18,nose:"+z"};
  assert.equal(game.enterAtmosphere(arrival),true);
  assert.equal(game.state.phase,"fly");assert.equal(game.state.orbit,null);assert.equal(game.state.landing,null);
  assert.deepEqual(game.state.arrivalShip,arrival);assert.equal(game.activeMake().name,"Calico Evac");
  assert.equal(game.state.ship.profile,"atmosphere");
  assert.ok(Math.hypot(...Object.values(game.state.ship.position))-game.state.world.radius>50);
  game.takeShip("lancer");assert.equal(game.state.arrivalShip.id,"calico-evac");
  assert.equal(game.hackable(),null);
  const start={...game.state.ship.position};
  assert.ok(Math.abs(dot(game.state.ship.forward,game.state.ship.up))<1e-8,"arrival heading must be tangent");
  for(let i=0;i<60;i++)game.step(1/60,{thrust:1});
  assert.ok(game.state.ship.speed>1,"arrival ship does not respond to thrust");
  assert.ok(len(sub(game.state.ship.position,start))>1,"arrival ship did not move");
});


test("Orbis Maxhog completes a cargo round trip between opposite poles", () => {
  const game = createOrbis(5);
  game.takeShip("skiff");
  for (const tower of game.state.towers) tower.hp = 0;
  const hauler = game.state.haulers.find(h => !h.pirate);
  const drop = { kind: "board", at: game.state.ground(orbisMod.FORTRESS, 0.4), taken: false, ours: true };
  game.state.drops.push(drop);
  const before = game.state.materials.board;
  game.step(0.1, {});
  for (let i = 0; i < 20; i++) game.step(0.1, {});
  assert.ok(hauler.n.y < 0.999, "hauler stalled at north pole");
  for (let i = 0; i < 1700 && game.state.materials.board === before; i++) {
    game.step(0.1, {});
    assert.ok(Math.abs(len(hauler.n) - 1) < 1e-8);
    assert.ok(Number.isFinite(len(hauler.fwd)));
  }
  assert.equal(drop.taken, true);
  assert.equal(game.state.materials.board, before + 1);
  assert.equal(hauler.task, "idle");
  assert.equal(hauler.cargo, null);
  assert.ok(hauler.n.y > 0.999999);
});


test("Orbis raw model lifetime retires cargo and hulls and releases late GLTF", async () => {
  const { createOrbisModelLifetime } = await import("../mini-sim/first-planet/src/game/sphere/model-lifetime.ts");
  const disposed = [], installed = [];
  const lifetime = createOrbisModelLifetime(model => disposed.push(model));
  const cargo = {}, hull = {}, invalid = {}, late = {};
  assert.equal(lifetime.attach(cargo, "crate", () => installed.push("crate")), true);
  lifetime.retire(cargo);
  lifetime.retire(cargo);
  assert.equal(lifetime.attach(cargo, "late crate", () => installed.push("bad")), false);
  assert.equal(lifetime.attach(hull, "old hull", () => installed.push("old")), true);
  assert.equal(lifetime.attach(hull, "new hull", () => installed.push("new")), true);
  assert.equal(lifetime.attach(invalid, "invalid GLTF", () => { throw Error("fit"); }), false);
  lifetime.close();
  lifetime.close();
  assert.equal(lifetime.attach(late, "late hull", () => installed.push("bad")), false);
  assert.deepEqual(installed, ["crate", "old", "new"]);
  assert.deepEqual(disposed, ["crate", "late crate", "old hull", "invalid GLTF", "new hull", "late hull"]);
  assert.equal(lifetime.size(), 0);
});

test("Orbis geographic field, horizon and terrain line visibility stay coherent",()=>{
  const {orbisHeight,orbisVisible,orbisLineClear}=orbisMod;const R=orbisMod.ORBIS.radius;
  const samples=[];
  for(let i=0;i<360;i++){const a=i*Math.PI/180;samples.push(orbisHeight({x:Math.sin(a),y:0,z:Math.cos(a)}));}
  assert.ok(Math.min(...samples)>=0&&Math.max(...samples)-Math.min(...samples)>4);
  assert.equal(orbisHeight(HOME),1.2);
  assert.equal(orbisVisible({x:0,y:R+10,z:0},{x:0,y:-R-5,z:0},15),false);
  assert.equal(orbisVisible({x:0,y:R+10,z:0},{x:0,y:R+5,z:0},15),true);
  assert.equal(orbisLineClear({x:0,y:R+15,z:0},{x:0,y:-R-15,z:0}),false);
  assert.equal(orbisLineClear({x:0,y:R+15,z:0},{x:0,y:R+25,z:0}),true);
});
test("patrols give a warning, pursue locally and return rather than chase across the planet",()=>{
  const game=createOrbis(5);game.takeShip("lancer");game.state.hp=999;
  const mob=game.state.patrols[0],ship=game.state.ship;
  ship.position=game.state.ground(mob.n,12);ship.up=mob.n;ship.forward=mob.fwd;ship.hold=12;ship.velocity={x:0,y:0,z:0};
  game.step(.05,{});assert.equal(mob.mode,"warn");
  for(let i=0;i<27;i++)game.step(.05,{});
  assert.equal(mob.mode,"chase");
  ship.position=game.state.ground(HOME,12);ship.up=HOME;ship.forward={x:0,y:0,z:1};ship.velocity={x:0,y:0,z:0};
  game.step(.05,{});assert.equal(mob.mode,"return");
  assert.equal(game.state.towers.length,TOWERS.length);
});

test("a village accepts hacked OR destroyed towers and grants real marked cargo once, only on low arrival",()=>{
  const game=createOrbis(8);game.takeShip("lancer");game.state.hp=999;
  const v=orbisMod.VILLAGES[0],ship=game.state.ship;
  const place=(height)=>{ship.position=game.state.ground(v.n,height);ship.up=v.n;ship.hold=height;ship.velocity={x:0,y:0,z:0};};
  place(3.2);game.step(.05,{});assert.equal(game.state.villages[0].rewarded,false);
  game.state.towers[v.threats[0]].captured=true;
  place(14);game.step(.05,{});assert.equal(game.state.villages[0].rewarded,false);
  place(3.2);game.step(.05,{});assert.equal(game.state.villages[0].rewarded,true);
  const drops=game.state.drops.filter(d=>d.ours);assert.equal(drops.length,v.reward.length);
  for(let i=0;i<20;i++)game.step(.05,{});assert.equal(game.state.drops.filter(d=>d.ours).length,drops.length);
});


test("Orbis rival pays for repairs and freight from physically delivered cargo, survives colony return",()=>{
  const g=createOrbis(42);g.takeShip("lancer");const s=g.state;
  const pirate=s.haulers.find(h=>h.pirate);
  const deliver=kind=>{
    pirate.n={...orbisMod.FORTRESS};pirate.at=s.ground(pirate.n,orbisMod.HAULER.lift);
    pirate.task="back";pirate.cargo=kind;
    g.step(.05,{});
  };
  s.towers[0].hp=2;s.towers[1].hp=0;s.towers[2].captured=true;s.towers[2].hp=1;
  deliver("board");deliver("crate");assert.equal(s.stolen,2);
  assert.equal(s.rival.stock.board+s.rival.stock.crate,2);
  s.rival.cool=0;g.step(.05,{});
  assert.equal(s.towers[0].hp,3);assert.equal(s.towers[1].hp,0);assert.equal(s.towers[2].hp,1);
  assert.equal(s.rival.stock.board+s.rival.stock.crate,0);
  g.step(.05,{});assert.equal(s.towers[0].hp,3);
  for(let i=0;i<5;i++)deliver("barrel");
  s.rival.cool=0;g.step(.05,{});
  assert.equal(s.rival.tier,1);assert.equal(s.haulers.filter(h=>h.pirate).length,2);
  assert.equal(s.rival.stock.barrel,0);assert.equal(s.stolen,7);
  const save=g.exportColony(),fresh=createOrbis(42);
  assert.ok(fresh.importColony(save));assert.deepEqual(fresh.exportColony(),save);
  for(const tower of s.towers)tower.captured=true;
  for(let i=0;i<5;i++)deliver("backpack");
  s.rival.cool=0;g.step(.05,{});assert.equal(s.rival.tier,1);
  assert.equal(g.shieldUp(),false);
});
test("Orbis legacy colony import does not turn historic theft into new cargo",()=>{
  const g=createOrbis(43),save=g.exportColony();save.stolen=99;delete save.rival;
  assert.ok(g.importColony(save));assert.equal(g.state.stolen,99);
  assert.equal(Object.values(g.state.rival.stock).reduce((a,b)=>a+b,0),0);
});


test("Orbis terrain stops shots before they enter the globe",()=>{
 const g=createOrbis(51);g.takeShip("lancer");const s=g.state;
 const n=orbisMod.HOME,p=s.ground(n,.4);
 assert.equal(orbisMod.orbisProjectileClear(p),true);
 assert.equal(orbisMod.orbisProjectileClear(s.ground(n,-.5)),false);
 for(const enemy of [false,true]){
   s.bolts=[{at:{...p},vel:{x:0,y:-46,z:0},life:1,enemy}];
   g.step(.1,{});
   assert.equal(s.bolts.length,0);
 }
});
test("destroyed patrols and tower cooldowns remain in the colony after a new landing",()=>{
 const g=createOrbis(52),s=g.state;
 Object.assign(s.patrols[0],{hp:0,mode:"down"});
 Object.assign(s.patrols[1],{hp:1,mode:"return",timer:2,cool:1.1});
 s.towers[0].cool=.35;
 const save=g.exportColony(),fresh=createOrbis(52);
 assert.ok(fresh.importColony(save));
 assert.deepEqual(fresh.state.patrols,s.patrols);
 assert.equal(fresh.state.towers[0].cool,.35);
 assert.deepEqual(fresh.exportColony(),save);
 const bad=JSON.parse(JSON.stringify(save));bad.patrols[0].hp=3;
 assert.equal(fresh.importColony(bad),false);
 assert.equal(fresh.state.patrols[0].hp,0);
 delete save.patrols;assert.ok(createOrbis(52).importColony(save));
});
test("a newly marked drop is released by the pirate and reserved by the own fleet in one tick",()=>{
 const g=createOrbis(53);g.takeShip("lancer");const s=g.state;
 const own=s.haulers.find(h=>!h.pirate),pirate=s.haulers.find(h=>h.pirate);
 const drop={kind:"crate",at:s.ground({x:1,y:0,z:0},.4),taken:false,ours:false};
 s.drops.push(drop);g.step(.05,{});
 assert.equal(pirate.target,drop);assert.equal(own.target,null);
 drop.ours=true;g.step(.05,{});
 assert.equal(pirate.target,null);assert.equal(own.target,drop);
 assert.equal(own.task,"out");
});

test("Orbis allied villages produce real freight, pause in danger or with a full depot, preserve clocks across landing",()=>{
 const g=createOrbis(81);g.takeShip("lancer");const s=g.state,v=orbisMod.VILLAGES[0],e=s.villages[0];
 s.hp=999;v.threats.forEach(i=>{s.towers[i].captured=true;});
 s.patrols.forEach(m=>{m.hp=0;m.mode="down";});
 e.rewarded=true;e.production=.04;
 g.step(.05,{});
 assert.equal(e.cycle,1);assert.equal(g.villagePending(0),1);
 assert.ok(s.drops.some(d=>d.village===0&&d.ours&&d.kind===v.reward[0]));
 for(let i=0;i<2;i++){e.production=.01;g.step(.05,{});}
 assert.equal(g.villagePending(0),3);
 e.production=.01;g.step(.05,{});assert.equal(e.cycle,3);assert.equal(e.production,.01);
 s.drops.find(d=>d.village===0).taken=true;
 const guard=s.patrols[0];Object.assign(guard,{hp:1,mode:"patrol",n:v.n,at:s.ground(v.n,orbisMod.PATROL.altitude),home:v.n});
 g.step(.05,{});assert.equal(e.cycle,3);
 guard.hp=0;guard.mode="down";guard.home=orbisMod.createOrbis(81).state.patrols[0].home;
 g.step(.05,{});assert.equal(e.cycle,4);
 const save=g.exportColony(),fresh=createOrbis(81);
 assert.ok(fresh.importColony(save));assert.deepEqual(fresh.exportColony(),save);
 const legacy=JSON.parse(JSON.stringify(save));legacy.villages=legacy.villages.map(x=>({rewarded:x.rewarded}));
 assert.ok(createOrbis(81).importColony(legacy));
});
test("Orbis village production uses an elapsed active clock, no overflow on full depots",()=>{
 const e={rewarded:true,production:1,cycle:0};
 const step=orbisMod.villageProductionStep;
 assert.equal(step(e,.4,false,0),false);assert.equal(e.production,1);
 assert.equal(step(e,.4,true,3),false);assert.equal(e.production,1);
 assert.equal(step(e,.4,true,0),false);assert.ok(Math.abs(e.production-.6)<1e-8);
 assert.equal(step(e,.6,true,0),true);assert.equal(e.production,orbisMod.VILLAGE_ECONOMY.period);
});

test("Orbis freight chooses a safer spherical route without inventing a blockade",()=>{
 const {freightDetour,freightLegCost}=orbisMod;
 const n=a=>({x:Math.sin(a),y:0,z:Math.cos(a)});
 const a=n(-.7),b=n(.7),threats=[{n:n(0),range:54}];
 const via=freightDetour(a,b,threats);assert.ok(via);
 assert.ok(Math.abs(len(via)-1)<1e-9);
 assert.ok(freightLegCost(a,via,threats)+freightLegCost(via,b,threats)<freightLegCost(a,b,threats));
 assert.equal(freightDetour(a,b,[]),null);
 assert.ok(Number.isFinite(freightLegCost(a,{x:-a.x,y:-a.y,z:-a.z},threats)));
});
test("Orbis transport replacement costs structural cargo; a sole emergency reserve cannot deadlock the colony",()=>{
 const {freightReplacement,FREIGHT}=orbisMod;
 const stock={board:1,crate:1,barrel:8,backpack:4};
 assert.equal(freightReplacement(stock,1,false),false);
 assert.equal(freightReplacement(stock,0,false),true);
 assert.deepEqual(stock,{board:0,crate:0,barrel:8,backpack:4});
 assert.equal(freightReplacement(stock,-100,false),false);
 assert.equal(freightReplacement(stock,-FREIGHT.emergencyWait+1,true),false);
 assert.equal(freightReplacement(stock,-FREIGHT.emergencyWait,true),true);
});
test("Orbis wrecked freight uses delivered materials before construction and persists its waypoint",()=>{
 const g=createOrbis(93);g.takeShip("lancer");const s=g.state;
 s.towers.forEach(t=>t.hp=0);s.patrols.forEach(m=>{m.hp=0;m.mode="down";});
 const h=s.haulers.find(h=>!h.pirate);
 Object.assign(h,{hp:0,task:"down",wait:0,via:null});
 s.materials.board=1;s.materials.crate=1;
 g.step(.05,{});
 assert.equal(h.task,"idle");assert.equal(s.materials.board,0);assert.equal(s.materials.crate,0);
 h.via={x:1,y:0,z:0};h.task="back";
 const save=g.exportColony(),fresh=createOrbis(93);
 assert.ok(fresh.importColony(save));assert.deepEqual(fresh.exportColony(),save);
});

test("Orbis commissioning supplies count toward depot capacity until collected",()=>{
 const g=createOrbis(81);g.takeShip("lancer");const s=g.state,v=orbisMod.VILLAGES[0],e=s.villages[0];
 v.threats.forEach(i=>{s.towers[i].captured=true;});
 s.patrols.forEach(m=>{m.hp=0;m.mode="down";});
 s.ship.position=s.ground(v.n,3);s.ship.hold=3;s.ship.velocity={x:0,y:0,z:0};
 g.step(.01,{});
 assert.equal(e.rewarded,true);
 assert.equal(g.villagePending(0),v.reward.length);
 e.production=.001;
 g.step(.01,{});
 assert.equal(e.cycle,0,"initial freight must occupy the depot");
 assert.equal(e.production,.001);
});

// Owner 24.12.2026: "с большим миром".
test("the bigger planet: 600 m radius, hills with the same slopes, a colony saved on the small one moves over",()=>{
 const {ORBIS,orbisHeight}=orbisMod;assert.equal(ORBIS.radius,600);
 let steep=0,high=0;
 for(let i=0;i<4000;i++){const a=i*2*Math.PI/4000,b=a+1/ORBIS.radius,h=orbisHeight({x:Math.sin(a),y:0,z:Math.cos(a)});
  high=Math.max(high,h);steep=Math.max(steep,Math.abs(orbisHeight({x:Math.sin(b),y:0,z:Math.cos(b)})-h));}
 assert.ok(high>9&&steep<.9,`hills ${high} m, slope ${steep}`);
 const g=createOrbis(61);g.takeShip("skiff");g.state.drops.push({kind:"crate",at:g.state.ground(TOWERS[0],.4),taken:false,ours:true});
 const old=g.exportColony();delete old.radius;
 for(const x of [...old.drops,...old.orbs,...old.haulers,...old.patrols]){const k=143/len(x.at);x.at={x:x.at.x*k,y:x.at.y*k,z:x.at.z*k};}
 const next=createOrbis(61);assert.ok(next.importColony(old),"a colony of the smaller planet is lost");
 assert.ok(len(sub(next.state.drops[0].at,next.state.ground(TOWERS[0],.4)))<1e-6);
 assert.ok(next.state.haulers.every(h=>len(h.at)>ORBIS.radius)&&next.state.patrols.every(p=>len(p.at)>ORBIS.radius));
 const alien=g.exportColony();alien.radius=99;assert.equal(createOrbis(61).importColony(alien),false);
});
test("the guide points to the base, the nearest tower and the village in need, and leads there",()=>{
 const g=createOrbis(5);assert.deepEqual(g.guide(),[]);g.takeShip("lancer");g.state.hp=999;
 assert.deepEqual(g.guide().map(m=>m.id),["home","enemy","village"]);
 const s=g.state.ship;let best=Infinity;
 for(let i=0;i<60*60&&best>25;i++){const m=g.guide()[1];g.step(1/60,{thrust:1,yaw:Math.max(-1,Math.min(1,m.turn/25))});g.state.hp=999;best=Math.min(best,m.metres);}
 assert.ok(best<=25,"following the arrow does not reach the tower: "+best);
 for(const t of g.state.towers)t.hp=0;assert.equal(g.guide()[1].name,"Крепость");
 g.state.fortress.open=true;assert.ok(!g.guide().some(m=>m.id==="enemy"));assert.ok(s);
});

test("a 280 m colony keeps its cargo and relocates to the 600 m surface", () => {
  const game = createOrbis(93);
  game.takeShip("skiff");
  game.state.drops.push({kind:"crate",at:game.state.ground(TOWERS[0],.4),taken:false,ours:true});
  const save = game.exportColony();
  save.radius = 280;
  for (const item of [...save.drops,...save.haulers,...save.patrols]) {
    const {x,y,z} = item.at, k = 285 / len(item.at);
    item.at = {x:x*k,y:y*k,z:z*k};
  }
  const fresh = createOrbis(93);
  assert.ok(fresh.importColony(save));
  assert.equal(fresh.state.drops[0].kind,"crate");
  assert.ok(len(sub(fresh.state.drops[0].at,fresh.state.ground(TOWERS[0],.4)))<1e-6);
  assert.ok([...fresh.state.haulers,...fresh.state.patrols].every(h=>len(h.at)>600));
});

test("Orbis cube tiles share closed, outward edges even at face boundaries", async () => {
  const {cubeSphere} = await import("../mini-sim/first-planet/src/game/sphere/cube-sphere.ts");
  for (const f of [[0,1,0],[1,0,-1],[-1,-1,-1],[1,.94,-.97]]) {
    const [x,y,z] = f.map(v=>v/Math.hypot(...f));
    const {vertices,indices} = cubeSphere({x,y,z});
    assert.ok(indices.length/3 < 47600);
    const edges = new Set();
    let near = 0, far = 0;
    for (let i=0;i<indices.length;i+=3) {
      const [a,b,c] = indices.slice(i,i+3).map(j=>vertices[j]);
      assert.ok(a.x*(b.y*c.z-b.z*c.y)+a.y*(b.z*c.x-b.x*c.z)+a.z*(b.x*c.y-b.y*c.x)>0);
      const cos = a.x*x+a.y*y+a.z*z;
      if (cos>.995) near++;
      if (cos<-.995) far++;
      for (let j=0;j<3;j++) {
        const u=indices[i+j], v=indices[i+(j+1)%3];
        assert.ok(!edges.has(u*vertices.length+v));
        edges.add(u*vertices.length+v);
      }
    }
    assert.ok(near > 5*far && far>0);
    for(const e of edges) assert.ok(edges.has(e%vertices.length*vertices.length+Math.floor(e/vertices.length)));
  }
});
