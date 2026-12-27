// Owner 30.11.2026: "трасса должна простраиваться по реальной планете … дома прям в дороге … трассу надо
// качественно длиннее и не обязательно линейную"; "разные трассы на разных частях планеты, как Need for Speed …
// трасса должна быть случайной … я не чувствую себя маленьким в большом мире, весь мир — это 4 домика"; "пространство
// трассы Fable выглядит как внутри вулкана, или Ioki, а не Fable". The Fable race runs on a map of the planet: kilometres
// of its own land and sea, towns joined by a road network with loops, houses off the roads, and each race a random
// circuit over those roads through several towns.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const mapMod = await import(SRC + "game/world-map.ts").catch(() => null);
const sim = await import(SRC + "game/sim.ts");

const distToPolyline = (x, z, pts) => {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i += 1) {
    const a = pts[i], b = pts[i + 1];
    const vx = b.x - a.x, vz = b.z - a.z, l2 = vx * vx + vz * vz || 1;
    const t = Math.max(0, Math.min(1, ((x - a.x) * vx + (z - a.z) * vz) / l2));
    best = Math.min(best, Math.hypot(x - (a.x + vx * t), z - (a.z + vz * t)));
  }
  return best;
};

test("Fable has a map of kilometres: land and sea, towns, a road network with loops", () => {
  assert.ok(mapMod, "no planet map");
  const map = mapMod.createPlanetMap("fable", 7);
  assert.ok(map.size >= 3000, `the map is ${map.size} m across`);
  assert.ok(map.towns.length >= 7, `${map.towns.length} towns`);
  assert.ok(map.roads.length >= map.towns.length, "the roads are a tree: no loop to race round");
  const houses = map.towns.reduce((n, t) => n + t.houses.length, 0);
  assert.ok(houses >= 120, `${houses} houses on the whole map`);
  let seaPts = 0, n = 0;
  for (let x = -1400; x <= 1400; x += 100) for (let z = -1400; z <= 1400; z += 100) { n += 1; if (map.height(x, z) < map.sea) seaPts += 1; }
  assert.ok(seaPts > n * 0.1 && seaPts < n * 0.6, `sea is ${Math.round((100 * seaPts) / n)}% of the map`);
});

// Owner 30.11.2026, second look: "дорога по-прежнему только одна — разве у города не должна быть своя автономия и
// разные дороги". Each town has its own streets: a grid of avenues and side streets, roads come in at its gates, and a
// race crosses a town by its streets, turning at the corners.
test("each town has its own streets, and the roads come in at different gates", () => {
  const map = mapMod.createPlanetMap("fable", 7);
  assert.ok(Array.isArray(map.streets), "towns have no streets: the road just runs through the middle");
  for (const town of map.towns) {
    const own = map.streets.filter((s) => s.a === town.id);
    assert.ok(own.length >= 4, `${town.name} has ${own.length} streets`);
  }
  // A gate takes one road: two roads into one town do not share an entry.
  const used = new Map();
  for (const road of map.roads) for (const [t, g] of [[road.a, road.gateA], [road.b, road.gateB]]) {
    const key = t + ":" + g;
    assert.ok(!used.has(key), `two roads share gate ${g} of town ${t}`);
    used.set(key, true);
  }
});

test("a race crosses a town by its streets: it turns at the corners inside the town", () => {
  globalThis.localStorage.clear();
  let turns = 0;
  for (const seed of [1, 2, 3, 4, 5, 6]) {
    const r = sim.createRace(seed, "fable", 1, "laps");
    const S = r.track.samples;
    for (const id of r.route.towns) {
      const t = r.map.towns[id];
      const inside = S.filter((p) => Math.hypot(p.x - t.x, p.z - t.z) < t.r - 8);
      if (inside.length < 3) continue;
      const a = Math.atan2(inside[0].tz, inside[0].tx), b = Math.atan2(inside[inside.length - 1].tz, inside[inside.length - 1].tx);
      let d = Math.abs(a - b) % (Math.PI * 2); if (d > Math.PI) d = Math.PI * 2 - d;
      let swing = 0;
      for (let i = 1; i < inside.length; i += 1) {
        let q = Math.abs(Math.atan2(inside[i].tz, inside[i].tx) - Math.atan2(inside[i - 1].tz, inside[i - 1].tx)) % (Math.PI * 2);
        if (q > Math.PI) q = Math.PI * 2 - q;
        if (q < 0.5) swing += q;
      }
      if (swing > 2.5) turns += 1;
    }
  }
  assert.ok(turns >= 4, `only ${turns} town crossings turn at street corners: the race runs straight through the towns`);
});

test("no house stands on a road or a street", () => {
  const map = mapMod.createPlanetMap("fable", 7);
  for (const town of map.towns) for (const h of town.houses) {
    for (const road of [...map.roads, ...(map.streets || [])]) {
      const d = distToPolyline(h.x, h.z, road.points);
      assert.ok(d > map.roadHalf + h.r, `a house of ${h.r} m stands ${d.toFixed(1)} m from a road (${town.name})`);
    }
  }
});

test("each race is a random circuit over the roads through several towns, long, on the planet's land", () => {
  globalThis.localStorage.clear();
  const routes = [1, 2, 3, 4, 5].map((seed) => sim.createRace(seed, "fable", 1, "laps"));
  for (const r of routes) {
    assert.ok(r.map, "the Fable race is not on the planet map");
    assert.ok(r.track.length >= 1500, `a route of ${r.track.length.toFixed(0)} m`);
    assert.ok(r.route.towns.length >= 3, `the route passes ${r.route.towns.length} towns`);
  }
  const keys = new Set(routes.map((r) => r.route.towns.join("-")));
  assert.ok(keys.size >= 3, "five races ran the same few routes");
  // The road follows the land: heights along it vary like a real country road.
  const r = routes[0];
  const ys = r.track.samples.map((s) => r.track.heightAt(s.x, s.z));
  assert.ok(Math.max(...ys) - Math.min(...ys) > 4, "the road is flat as a table");
});

test("the Fable race world shows the planet's own land and sky, not the lava scenery", () => {
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /race\.map/, "the race world never draws the planet map");
  assert.match(world, /heightAt/, "the road and the cars ignore the land's height");
});

// Owner 30.11.2026 (live 0.16.65, screenshot): "текстуры в воздухе" — the lap's orange and black rail blocks, set on
// the land beside the map road, hung over slopes and the sea. On a planet map they are not placed.
test("on the planet map no rail blocks stand beside the road", () => {
  const world = readFileSync(new URL("mini-sim/first-planet/src/game/world.ts", ROOT), "utf8");
  assert.match(world, /if \(!track\.heightAt\) here\.add\(rails\[0\], rails\[1\]\)/, "the rail blocks are added on the map road too");
});

const {mapRaceStockPlan,mapMeshGroundAt}=await import(SRC+"game/race-map-stock.ts");
const {ROAD_Y}=await import(SRC+"game/track.ts");
test("T14/T18 map races retain the route and use terrain-seated stock",()=>{
  for(const planet of ["fable","akenat"]){
    const r=sim.createRace(7,planet,1,"laps"),map=r.map,track=r.track;
    assert.ok(map&&track.heightAt);
    const n=240,half=map.size/2,step=map.size/n,points=[...map.roads,...map.streets].flatMap(r=>r.points);
    const grid=new Map(),cell=40;
    for(const p of points){const k=Math.floor(p.x/cell)+","+Math.floor(p.z/cell);const b=grid.get(k)||[];b.push(p);grid.set(k,b);}
    const pos=new Float32Array((n+1)*(n+1)*3);
    for(let j=0;j<=n;j++)for(let i=0;i<=n;i++){
      const x=-half+i*step,z=-half+j*step,cx=Math.floor(x/cell),cz=Math.floor(z/cell);
      let near=Infinity;
      for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)for(const q of grid.get((cx+a)+","+(cz+b))||[])near=Math.min(near,Math.hypot(q.x-x,q.z-z));
      let y=map.height(x,z);if(near<map.roadHalf+step)y=Math.min(y,map.roadHeight(x,z)-.9);
      pos[(j*(n+1)+i)*3+1]=ROAD_Y+y;
    }
    const ground=(x,z)=>mapMeshGroundAt(pos,map.size,n,x,z),before=JSON.stringify(track.samples);
    const p=mapRaceStockPlan(map,track,ground);
    assert.equal(p.markers.length,3,planet+" markers");
    assert.equal(p.shore.length,4,planet+" shore");
    assert.equal(JSON.stringify(track.samples),before);
    for(const a of [...p.markers,...p.shore]){
      assert.ok(a.file.includes("/"+planet+"/"));
      assert.ok(track.samples.every(q=>Math.hypot(q.x-a.x,q.z-a.z)>track.halfWidth+a.clearance+6));
      assert.ok(map.towns.every(t=>t.houses.every(q=>Math.hypot(q.x-a.x,q.z-a.z)>q.r+a.clearance)));
      assert.ok(Number.isFinite(a.y));
      if(/boat|pier/.test(a.file))assert.ok(Math.abs(a.y-(ROAD_Y+map.sea-.2))<.2);
      else assert.ok(Math.abs(a.y-ground(a.x,a.z))<=1.1);
    }
  }
});

test("Twinsun expedition generates its own connected desert country, real routes and separate classic option",()=>{
  const map=mapMod.createPlanetMap("first",1);
  assert.ok(map.towns.length>=5);
  assert.ok(map.roads.length>=map.towns.length);
  const routes=[1,2,3,4,5].map(seed=>sim.createRace(seed,"first",1,"laps","world"));
  assert.ok(new Set(routes.map(r=>r.route.towns.join("-"))).size>=3);
  for(const r of routes){assert.equal(r.map,map);assert.ok(r.track.length>=1500);assert.ok(r.route.towns.length>=3);
    const ys=r.track.samples.map(p=>r.track.heightAt(p.x,p.z));assert.ok(Math.max(...ys)-Math.min(...ys)>4);}
  const short=sim.createRace(1,"first",1,"laps","classic");assert.equal(short.map,null);assert.equal(short.laps,3);
  short.reset("laps","world");assert.equal(short.map,map);
  assert.notDeepEqual(map.sky,mapMod.createPlanetMap("fable",1).sky);
});

test("Shoal software resolution ignores pauses and restores detail without upscaling small screens",async()=>{
  const {racePixels}=await import(SRC+"game/world.ts");
  const b=racePixels();
  let now=1000;
  const step=(ms,play=true)=>b.sample(now+=ms,play);
  const run=(n,ms)=>Array.from({length:n},()=>step(ms)).filter(Boolean).length;
  assert.equal(run(8,120),0);
  assert.equal(step(3000,false),false);
  assert.equal(run(8,120),0);
  assert.equal(b.ratio(960,540,2),1);
  assert.ok(step(120));
  assert.equal(b.ratio(960,540,1),2/3);
  assert.equal(b.ratio(320,180,2),1);
  assert.equal(b.ratio(320,180,.8),.8);
  assert.equal(run(89,20),0);
  assert.equal(step(60),false);
  assert.equal(run(90,20),1);
  assert.equal(b.ratio(960,540,1),1);
});
