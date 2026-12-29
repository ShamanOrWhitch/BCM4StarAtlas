// Owner 19.11.2026: the race scenery per planet from the concept sheets in
// art/race-kits ("Да, делай так"): Twinsun desert, Fable lava, Opus ice, Galia
// without a planet keeps the coast. Until Dr Arena's GLB exist the props are
// simple geometry, placed off the road.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import "./lib/first-planet-sim.mjs"; // "@/..." imports, extensionless imports, localStorage

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const sim = await import(SRC + "game/sim.ts");
const {buildTrack}=await import(SRC + "game/track.ts");
const file = new URL("mini-sim/first-planet/src/game/race-scenery.ts", ROOT);
const scenery = existsSync(file) ? await import(file.href) : null;

const PLANETS = { first: "desert", fable: "lava", opus: "ice", undefined: "coast" };

test("each planet's race has its own scenery, after its concept sheet", () => {
  assert.ok(scenery, "no race scenery: every planet races on the same desert coast");
  const seen = new Map();
  for (const [planet, id] of Object.entries(PLANETS)) {
    const look = scenery.raceSceneryFor(planet === "undefined" ? undefined : planet);
    assert.equal(look.id, id, `${planet} races on ${look.id}`);
    assert.ok(existsSync(new URL(look.sheet, ROOT)), `${look.sheet} is missing`);
    seen.set(id, look);
  }
  const roads = new Set([...seen.values()].map((l) => l.road.surface.join(",")));
  const skies = new Set([...seen.values()].map((l) => l.sky.join(",")));
  assert.equal(roads.size, 4, "two planets share a road colour");
  assert.equal(skies.size, 4, "two planets share a sky");
});

test("the props fit the planet and stand off the road", () => {
  const want = { desert: ["pyramid", "obelisk", "cactus"], lava: ["spire", "vent"], ice: ["pine", "crystal"], coast: ["palm"] };
  for (const [planet, id] of Object.entries(PLANETS)) {
    const p = planet === "undefined" ? undefined : planet;
    const race = sim.createRace(7, p, 1);
    const props = scenery.sceneryProps(race.track, scenery.raceSceneryFor(p), race.seed);
    assert.ok(props.length >= 16, `${id}: only ${props.length} props`);
    const kinds = new Set(props.map((x) => x.kind));
    for (const k of want[id]) assert.ok(kinds.has(k), `${id} has no ${k}`);
    for (const prop of props) {
      let near = Infinity;
      for (const s of race.track.samples) near = Math.min(near, Math.hypot(s.x - prop.x, s.z - prop.z));
      assert.ok(near > race.track.halfWidth + 2 + prop.scale, `${id}: a ${prop.kind} stands on the road (${near.toFixed(1)} m from the centre line)`);
    }
    assert.equal(JSON.stringify(scenery.sceneryProps(race.track, scenery.raceSceneryFor(p), race.seed)), JSON.stringify(props), "the same seed must give the same scenery");
  }
});

test("the race world dresses itself from the planet", () => {
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world, /raceSceneryFor\(race\.planet\)/, "the world never asks which planet the race is on");
  assert.match(world, /sceneryProps\(/, "the props are not placed from the scenery");
  assert.match(world, /decor/, "the track props are not kept in one group: a road rebuild doubles them");
});

test("T14: all 24 actual low-poly lap models use distinct planet plans and safe existing slots",()=>{
  let count=0;
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
    const race=sim.createRace(7,planet,1);
    // Exercise the flat-lap generator, never flatten map-road samples.
    const track=buildTrack(7,planet,1);
    const props=scenery.sceneryProps(track,scenery.raceSceneryFor(planet),race.seed);
    const p=scenery.raceDecorPlan(planet,track,props);
    assert.ok(p);assert.equal(new Set(p.props.map(x=>x.slot)).size,3);
    for(const spec of p.props){
      const prop=props[spec.slot];assert.ok(prop);
      assert.ok(track.samples.every(s=>Math.hypot(s.x-prop.x,s.z-prop.z)>track.halfWidth+2.6+prop.scale-.02));
    }
    for(const file of [p.gate,...p.props.map(x=>x.file)]){
      const glb=readFileSync(new URL("mini-sim/first-planet/mesh/library/"+file,ROOT));
      assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=32000,file);
      const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
      assert.equal(d.images?.length??0,0,file);
      const triangles=d.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
      assert.ok(triangles<=800,file);count++;
    }
    assert.equal(scenery.raceDecorPlan(planet,{...track,heightAt:()=>0},props),null);
  }
  assert.equal(count,24);
});

test("T18: all 24 shore models are lightweight and remain outside the race lane",()=>{
  let count=0;
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
    const track=buildTrack(7,planet,1);
    const p=scenery.raceShorePlan(planet,track);
    assert.equal(p.length,4,planet);
    for(const s of p){
      assert.ok(track.samples.every(t=>Math.hypot(t.x-s.x,t.z-s.z)>track.halfWidth+4+s.clearance));
      const radius=Math.hypot(s.x,s.z);
      if(s.file.includes("pier")){assert.ok(Math.abs(radius-136)<1e-6);assert.equal(s.y,.2);}
      else if(s.file.includes("boat")){assert.ok(radius>140);assert.equal(s.y,.2);}
      else {assert.ok(radius+s.clearance<136);assert.equal(s.y,1.05);}
      const glb=readFileSync(new URL("mini-sim/first-planet/mesh/library/"+s.file,ROOT));
      assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=60000,s.file);
      const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
      assert.equal(d.images?.length??0,0);
      assert.ok(d.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+d.accessors[p.indices??p.attributes.POSITION].count/3,0)<=1200);
      count++;
    }
    for(let i=0;i<p.length;i++)for(let j=i+1;j<p.length;j++)assert.ok(Math.hypot(p[i].x-p[j].x,p[i].z-p[j].z)>p[i].clearance+p[j].clearance);
    assert.deepEqual(scenery.raceShorePlan(planet,{...track,heightAt:()=>0}),[]);
  }
  assert.equal(count,24);
});

test("stock lap variants replace compatible free slots, with bounded texture-free GLBs",()=>{
  const seen=new Set();
  for(const planet of [undefined,"first","akenat","ioki","pearce","fable","opus"]){
    for(let seed=1;seed<=12;seed++){
      const track=buildTrack(seed,planet,1);
      const props=scenery.sceneryProps(track,scenery.raceSceneryFor(planet),seed);
      const plan=scenery.raceLegacyPropPlan(planet,track,props);
      assert.ok(plan.length<=6);
      if (planet === "ioki" && seed === 7) assert.equal(plan.length,6);
      const reserved=new Set(scenery.raceDecorPlan(planet,track,props)?.props.map(p=>p.slot)??[]);
      for(const s of plan){
        assert.ok(!reserved.has(s.slot));reserved.add(s.slot);
        const kind=props[s.slot].kind;
        assert.ok(({palm:["palm_tree"],buoy:["navigation_buoy_red","buoy_green","buoy_yellow"],mesa:["red_rock_spires","sandstone_column"],relay:["ruined_watchtower"],rock:["rock_cluster","shore_rocks","sandstone_boulders","rocks_sandstone","rocks_gray"],cactus:["cactus_barrel_tall","barrel_cactus_flower"],pyramid:["desert_pyramid","stepped_desert_temple"],obelisk:["sandstone_column"],deadtree:["dead_desert_tree"]})[kind].includes(s.file.split("/").pop().replace(".glb","")));
        assert.ok(track.samples.every(t=>Math.hypot(t.x-props[s.slot].x,t.z-props[s.slot].z)>track.halfWidth+2));
        if(seen.has(s.file))continue;seen.add(s.file);
        const glb=readFileSync(new URL("mini-sim/first-planet/mesh/library/"+s.file,ROOT));
        assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=32000,s.file);
        const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
        assert.equal(d.images?.length??0,0,s.file);
        assert.ok(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0)<=800,s.file);
      }
      assert.deepEqual(scenery.raceLegacyPropPlan(planet,{...track,heightAt:()=>0},props),[]);
      assert.deepEqual(scenery.raceLegacyPropPlan(planet,track,props),plan);
    }
  }
  assert.equal(seen.size,16); // Six on Ioki, sandstone_column shared with Twinsun.
});


test("stock coast finish gate has its own checker, clears the lane and never replaces planet/map gates",()=>{
 const track=buildTrack(7,undefined,1),p=scenery.coastFinishPlan(undefined,track);
 assert.ok(p);assert.ok(p.scaleX*1.725*p.height/3.36>=track.halfWidth+.49);
 assert.equal(scenery.coastFinishPlan(undefined,{...track,heightAt:()=>0}),null);
 for(const id of ["first","akenat","ioki","pearce","fable","opus"])assert.equal(scenery.coastFinishPlan(id,track),null);
 const buf=readFileSync(new URL("mini-sim/first-planet/mesh/library/"+p.file,ROOT));
 const d=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString());
 assert.equal(d.images?.length??0,0);assert.ok(d.nodes.some(n=>n.name.startsWith("checker_")));
 assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),388);
 assert.match(read("mini-sim/first-planet/src/game/world.ts"),/if\(coastGate\)void attach\(coastGate.file[\s\S]*?const old=gantry.children.slice\(\);[\s\S]*?retireMany\(old\)/);
});


test("stock coast lighthouse and dock stay on safe land/water, with the authored budgets",()=>{
  let count=0;
  for(let seed=1;seed<=12;seed++){
    const track=buildTrack(seed,undefined,1), plan=scenery.raceShorePlan(undefined,track);
    assert.equal(plan.length,4);
    const [p,dock,platform,boat]=plan;count++;
    assert.deepEqual(plan.slice(1).map(x=>x.file.split('/').pop()),['dock_straight.glb','dock_platform.glb','wooden_boat.glb']);
    assert.ok(Math.abs(Math.hypot(dock.x,dock.z)-scenery.LAP_SHORE.radius)<1e-6);
    assert.ok(Math.hypot(platform.x,platform.z)-platform.clearance>scenery.LAP_SHORE.radius);
    assert.ok(Math.hypot(boat.x,boat.z)-boat.clearance>scenery.LAP_SHORE.radius);
    assert.ok(plan.slice(1).every(v=>v.y===scenery.LAP_SHORE.water));
    assert.ok(plan.every(v=>track.samples.every(s=>Math.hypot(s.x-v.x,s.z-v.z)>track.halfWidth+4+v.clearance)));
    assert.equal(p.file,"coastal_environment/coastal_environment/lighthouse.glb");
    assert.equal(p.y,scenery.LAP_SHORE.ground);
    assert.ok(Math.hypot(p.x,p.z)+p.clearance<scenery.LAP_SHORE.radius);
    assert.ok(track.samples.every(s=>Math.hypot(s.x-p.x,s.z-p.z)>track.halfWidth+4+p.clearance));
    assert.deepEqual(scenery.raceShorePlan(undefined,track),plan);
    assert.deepEqual(scenery.raceShorePlan(undefined,{...track,heightAt:()=>0}),[]);
  }
  assert.equal(count,12);
  const b=readFileSync(new URL("mini-sim/first-planet/mesh/library/coastal_environment/coastal_environment/lighthouse.glb",ROOT));
  const d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  assert.equal(b.length,59188);assert.equal(d.images?.length??0,0);
  assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),864);
});
test("late road skin refresh does not retire or recreate the decoration generation",()=>{
  const world=read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world,/trackSkinDirty = true; \/\/ only the road geometry/);
  const body=world.slice(world.indexOf("function ensureTrack("),world.indexOf("// Owner 30.11.2026: \"я не чувствую"));
  assert.ok(body.includes("const roadOnly = trackRef.current === track && !!road && !!decor;"));
  assert.ok(body.indexOf("if (roadOnly) return;")>body.indexOf("scene.add(road, curb)"));
  assert.ok(body.indexOf("if (roadOnly) return;")<body.indexOf("if (decor) retire(decor);"));
  assert.match(world,/trackRef.current = null; \/\/ rebuild road and props in the planet/);
});


test("track skin changes select an authored tile before the road-only refresh",()=>{
 const world=read("mini-sim/first-planet/src/game/world.ts");
 const body=world.slice(world.indexOf("function ensureTrack("),world.indexOf("// Owner 30.11.2026: \"я не чувствую"));
 assert.ok(body.indexOf("requestTrackSkin(file)")<body.indexOf("if (roadOnly && !trackSkinDirty) return"));
 assert.match(world,/if \(trackSkinRequests.has\(file\) \|\| disposed\) return/);
 assert.match(world,/if \(activeTrackSkinFile === file\) trackSkinDirty = true/);
});


test("Dec09 coastal dock assets: correct authored up axis, low geometry and no images",()=>{
 const specs=[["dock_straight",29532,320],["dock_platform",14524,132],["wooden_boat",4288,40]];
 for(const [name,bytes,triangles] of specs){
  const b=readFileSync(new URL("mini-sim/first-planet/mesh/library/coastal_pack02/coastal_pack02/"+name+".glb",ROOT));
  assert.equal(b.readUInt32LE(0),0x46546c67);assert.equal(b.length,bytes);
  const d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);
  assert.ok(d.nodes.filter(n=>n.mesh!==undefined).every(n=>n.matrix?.[9]===1&&n.matrix?.[6]===-1));
  assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),triangles);
 }
});

async function checkHomeCourse(id, name, signature) {
  const {planetLook}=await import(SRC+"game/island/planet.ts");
  const home=planetLook(id), look=scenery.raceSceneryFor(id);
  assert.equal(look.id,id);
  assert.deepEqual(look.sky,[home.sky.top,home.sky.mid,home.sky.low]);
  assert.equal(look.fog,home.fog.color);
  assert.equal(look.water,home.sea.color);
  assert.equal(look.barriers,false);
  assert.ok(!look.props.some(p=>p.kind==="palm" || p.kind==="buoy"));
  for(const kind of ["laps","derby","elimination","slalom"]){
    const race=sim.createRace(11,id,1,kind);
    assert.equal(race.hud().map,name);
    assert.equal(race.mode.kind,kind);
    assert.match(race.mode.kicker,new RegExp(id,"i"));
    assert.doesNotMatch(race.mode.blurb,/Цитадели|Башн|Fable|Opus|ONI/);
    const props=scenery.sceneryProps(race.track,look,race.seed);
    assert.ok(props.some(p=>p.kind===signature));
    assert.ok(props.every(p=>race.track.samples.every(s=>Math.hypot(p.x-s.x,p.z-s.z)>race.track.halfWidth+2+p.scale)));
  }
}

test("Pearce races under the island sky on grass beside blue water",async()=>{
  await checkHomeCourse("pearce","Зелёный мыс Pearce","oak");
  const {planetLook}=await import(SRC+"game/island/planet.ts");
  assert.equal(scenery.raceSceneryFor("pearce").ground,planetLook("pearce").ground.grass);
});

test("Ioki's rust basin uses the island soil and dry industrial landmarks",async()=>{
  await checkHomeCourse("ioki","Ржавая чаша Ioki","mesa");
  const {planetLook}=await import(SRC+"game/island/planet.ts");
  const look=scenery.raceSceneryFor("ioki");
  assert.equal(look.ground,planetLook("ioki").ground.sand);
  assert.deepEqual(look.props.map(p=>p.kind),["mesa","relay","rock"]);
  assert.notDeepEqual(look.road,scenery.raceSceneryFor("pearce").road);
  assert.notDeepEqual(look.rails,scenery.raceSceneryFor("pearce").rails);
});

test("Ioki landmarks use their authored height and clear the road even between samples", () => {
  const track={halfWidth:4,samples:[{x:0,z:0},{x:40,z:0},{x:40,z:40}]};
  assert.equal(scenery.basinScale(track,{x:20,z:-13},6,8),1);
  assert.equal(scenery.basinScale(track,{x:20,z:-9},6,8),0.6);
  assert.equal(scenery.basinScale(track,{x:20,z:22},6,8),0);
  const t=buildTrack(7,"ioki",1);
  const props=scenery.sceneryProps(t,scenery.raceSceneryFor("ioki"),7);
  assert.deepEqual(scenery.raceLegacyPropPlan("ioki",t,props).map(p=>p.height),[10,8,3.4,7,3.3,3.2]);
});
