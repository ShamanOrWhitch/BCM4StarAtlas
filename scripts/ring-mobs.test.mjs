// Owner 24.11.2026 (BUG-028): "мобы не проработаны". The Ring cells held 0.7 x 0.9 m boxes that all
// walked the same way (browser probe scripts/ring-mobs-probe.mjs before: 25 mobs, 25 boxes, no art,
// one gait). Now the owner's nine pig mobs (art/ring-bosses/pig-mobs-sheet.png -> assets/ring-bosses/
// mobs.webp), each kind with its own gait and toughness (ring-mobs.js), drawn by ring-platformer.js.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function mobs() {
  assert.ok(existsSync(new URL("mini-sim/assets/js/ring-mobs.js", ROOT)), "the Ring cells still hold boxes: no mob kinds");
  const c = vm.createContext({ Math, Number, Array, Object, JSON, String });
  c.window = c;
  vm.runInContext(read("mini-sim/assets/js/ring-mobs.js"), c);
  return c.BCMRingMobs;
}

function run(M, kind, opts, input, seconds = 12) {
  const mob = M.create(kind, { offset: -2, dir: 1, limit: 2.15, chargeLimit: 6.5, ...opts });
  const frames = [];
  for (let i = 0; i < seconds * 60; i += 1) frames.push(JSON.parse(JSON.stringify(mob.step(1 / 60, typeof input === "function" ? input(i) : input))));
  return { mob, frames };
}

test("nine kinds from the owner's sheet, each with its own picture in the atlas", () => {
  const M = mobs();
  assert.deepEqual([...M.KINDS], ["base", "spiky", "ice", "toxic", "drill", "tank", "spider", "angel", "amethyst"]);
  assert.equal(M.ART.length, 9);
  for (const r of M.ART) assert.ok(r[2] > r[0] && r[3] > r[1] && r[0] >= 0 && r[3] <= 1, "an atlas window is off the picture");
  const atlas = new URL("mini-sim/assets/ring-bosses/mobs.webp", ROOT);
  assert.ok(existsSync(atlas) && statSync(atlas).size < 400000, "the mob atlas is missing or heavy");
  const head = readFileSync(atlas).subarray(0, 30);
  assert.equal(head.toString("ascii", 8, 12), "WEBP");
  assert.equal(head.toString("ascii", 12, 16), "VP8X", "the atlas has no alpha (not an extended WebP)");
  assert.equal(head.readUIntLE(24, 3) + 1, 1024, "the atlas is not 1024 px wide");
});

test("each kind moves its own way", () => {
  const M = mobs();
  const idle = { near: false };
  const floor = (fr) => fr.every((f) => Math.abs(f.y) < 0.06);
  assert.ok(floor(run(M, "base", {}, idle).frames), "the base pig leaves the floor");
  // The angel flies in waves.
  const angel = run(M, "angel", {}, idle).frames.map((f) => f.y);
  assert.ok(Math.min(...angel) > 0.2 && Math.max(...angel) - Math.min(...angel) > 1.2, "the angel does not fly");
  // The spider hangs under the ceiling out of harm's way, drops on a pilot below and climbs back.
  const spider = run(M, "spider", {}, (i) => (i > 120 ? { near: true, targetOffset: 0, targetY: 0 } : idle)).frames;
  assert.ok(spider.slice(0, 100).every((f) => f.y > 3 && !f.hurts), "the spider does not hang harmless under the ceiling");
  assert.ok(spider.some((f) => f.state === "ground" && f.y === 0 && f.hurts), "the spider never drops on the pilot");
  assert.ok(spider.some((f) => f.state === "climb"), "the spider does not climb back");
  // The drill revs (the tell) when the pilot is ahead, then charges past its patrol and sticks.
  const drill = run(M, "drill", {}, { near: true, targetOffset: 3, targetY: 0 }).frames;
  const firstRev = drill.findIndex((f) => f.state === "rev");
  const firstCharge = drill.findIndex((f) => f.state === "charge");
  assert.ok(firstRev >= 0 && firstCharge - firstRev >= 30, "the drill charges without a half-second tell");
  assert.ok(Math.max(...drill.map((f) => Math.abs(f.offset))) > 6, "the drill charge stays inside the patrol");
  assert.ok(drill.some((f) => f.state === "stuck"), "the drill does not stick after its charge");
  // The ice pig is the fastest walker and glides past its turn.
  const ice = run(M, "ice", {}, idle).frames.map((f) => f.offset);
  assert.ok(Math.max(...ice) > 2.4, "the ice pig does not glide past the turn");
  const speed = (kind) => { const fr = run(M, kind, {}, idle, 3).frames; return Math.abs(fr[60].offset - fr[30].offset) * 2; };
  assert.ok(speed("tank") < speed("base") && speed("base") < speed("ice"), "the tank, base and ice pigs walk at one speed");
});

test("in a purple cell the walkers float a little and stay there, even while the drill revs", () => {
  const M = mobs();
  for (const kind of ["base", "drill", "tank"]) {
    const fr = run(M, kind, { astral: true }, { near: true, targetOffset: 3, targetY: 0 }, 10).frames;
    const top = Math.max(...fr.map((f) => f.y));
    assert.ok(top < 1.0, `${kind} drifts up to ${top.toFixed(1)} m in a purple cell`);
    assert.ok(Math.min(...fr.map((f) => f.y)) > 0.4, `${kind} does not float in a purple cell`);
  }
});

test("toughness: the tank and amethyst take three hits, the spiky two, the base one", () => {
  const M = mobs();
  const hits = (kind) => { const m = M.create(kind, {}); let n = 1; while (!m.hit()) n += 1; return n; };
  assert.equal(hits("base"), 1);
  assert.equal(hits("spiky"), 2);
  assert.equal(hits("tank"), 3);
  assert.equal(hits("amethyst"), 3);
  const m = M.create("tank", {});
  m.hit();
  assert.ok(m.step(1 / 60, { near: false }).flash > 0, "a hit does not flash the mob");
});

test("the Ring draws the mobs from the atlas, not boxes, and the beam and contact use each mob's box", () => {
  const src = read("mini-sim/assets/js/ring-platformer.js");
  assert.doesNotMatch(src, /const mobGeo = new THREE\.BoxGeometry\(0\.7, 0\.9, 0\.5\)/, "the mobs are still boxes");
  assert.match(src, /ringBossAssetUrl\("ring-bosses\/mobs\.webp"\)/);
  assert.match(src, /window\.BCMRingMobs\.create\(mob\.kind,/);
  assert.match(src, /function damageCellMob\(mob, fromX, damage, now, knockback = 0, hitY = NaN\)/, "the mob damage helper is missing");
  assert.match(src, /mob\.ai\.hit\(fromX - path\.homeX\)/, "the shot no longer tells the mob where it came from");
  assert.match(src, /damageCellMob\(hit\.mob,\s*player\.worldX,\s*shot\.damage,\s*now,\s*0,\s*end\.y\)/, "weapon damage is not applied through the mob hit helper");
  assert.match(src, /for\(const material of mobArt\.materials\)\{material\.map=tex;material\.needsUpdate=true;\}/, "all existing materials must receive the same loaded atlas");
  const php = read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /wp_enqueue_script\('bcm-ring-mobs'/);
  assert.match(php, /'bcm-ring-platformer'[^;]*'bcm-ring-mobs'/, "ring-platformer.js does not wait for ring-mobs.js");
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /ring-mobs\.js/);
});

test("all nine pigs share one bounded atlas with exact per-kind UV windows",()=>{
  const M=mobs();
  assert.deepEqual(Array.from(M.artSize(1024,1024)),[512,512]);
  assert.deepEqual(Array.from(M.artSize(256,128)),[256,128]);
  assert.equal(M.artSize(2048,1024),null);
  for(let i=0;i<M.ART.length;i++){
    const r=M.ART[i],a=M.artUV(i,0,0),b=M.artUV(i,1,1);
    assert.ok(Math.abs(a[0]-r[0])<1e-9&&Math.abs(a[1]-(1-r[3]))<1e-9);
    assert.ok(Math.abs(b[0]-r[2])<1e-9&&Math.abs(b[1]-(1-r[1]))<1e-9);
  }
  const src=read("mini-sim/assets/js/ring-platformer.js");
  const block=src.slice(src.indexOf("const mobArt ="),src.indexOf("const mobThreadGeo"));
  assert.doesNotMatch(block,/texture\.clone\(|loaded\.clone\(/);
  assert.match(block,/mobArt\.geometries\.get\(kindIndex\)/);
  assert.match(block,/if\(world\.disposed\)return/);
  assert.match(block,/finally\{loaded\.dispose\(\);\}/);
  assert.match(src,/new THREE\.Mesh\(mobGeometry\(kindIndex\), material\)/);
});

test("Ring mob bodies and fast drill charges respect the actual panel walls",()=>{
 const M=mobs(),wall=(x,y0,y1)=>x>=0&&x<1&&y0<2&&y1>0;
 const drill=M.create("drill",{offset:-2,dir:1,limit:2.15,chargeLimit:6.5});
 let charged=false,stuck=false;
 for(let i=0;i<180;i++){
   const f=drill.step(1/60,{near:true,targetOffset:-.15,targetY:0,solidAt:wall});
   charged||=f.state==="charge";stuck||=f.state==="stuck";
   assert.ok(f.box.x1<=.00001,"drill body crossed a solid wall");
 }
 assert.ok(charged&&stuck);
 const swept=M.sweepBody(wall,-2,0,3,0,.35,1);
 assert.ok(swept.blocked);assert.ok(swept.x<-.34);
});
test("Ring tank shells are swept, stop at cover and can be consumed once",()=>{
 const M=mobs(),tank=M.create("tank",{offset:-2,dir:1,limit:2.15});
 let wall=false,seen=false;
 for(let i=0;i<240;i++){
   const f=tank.step(1/60,{near:true,targetOffset:3,targetY:0,solidAt:(x,y0,y1)=>wall&&x>=0&&x<1&&y0<2&&y1>0});
   if(f.state==="aim")wall=true;
   for(const h of f.hazards){
     if(h.kind!=="shell")continue;
     seen=true;assert.ok(h.x1<=.00001);
     if(h.x>-.9)tank.consumeShell(h.id);
   }
 }
 assert.ok(seen);
 const t=M.create("tank",{offset:0,dir:1});let id=null;
 for(let i=0;i<180;i++){
   const f=t.step(1/60,{near:true,targetOffset:4,targetY:0,solidAt:()=>false});
   const sh=f.hazards.find(h=>h.kind==="shell");
   if(sh){id=sh.id;t.consumeShell(id);break;}
 }
 assert.ok(id!==null);
 assert.ok(!t.step(.05,{near:false,solidAt:()=>false}).hazards.some(h=>h.id===id));
});
test("Ring infantry has finite pursuit and returns even when the player stays visible",()=>{
 const M=mobs(),m=M.create("base",{offset:-2,dir:1,limit:2.15,chargeLimit:6.5});
 let pursued=false,returned=false,peak=-Infinity;
 for(let i=0;i<900;i++){
   const f=m.step(1/60,{near:true,targetOffset:2,targetY:0,solidAt:()=>false});
   pursued||=f.state==="pursue";returned||=f.state==="return";peak=Math.max(peak,f.offset);
 }
 assert.ok(pursued&&returned,"pursuit must expire");assert.ok(peak<3,"pursuit leash");
 const blocked=M.create("base",{offset:-1,dir:1});
 for(let i=0;i<180;i++){const f=blocked.step(1/60,{near:true,targetOffset:2,targetY:0,solidAt:(x,y0,y1)=>x>=0&&x<1&&y0<2&&y1>0});assert.notEqual(f.state,"pursue");}
});

function exerciseLastSighting(M,assert){
 const make=()=>M.create("base",{offset:-2,dir:1,limit:2.15,chargeLimit:6.5});
 const left=make(),right=make(),solidAt=()=>false;
 for(let n=0;n<10;n++){
   const f=left.step(.05,{near:true,targetOffset:-.4,targetY:0,solidAt});
   right.step(.05,{near:true,targetOffset:-.4,targetY:0,solidAt});
   assert.equal(f.state,"pursue");
 }
 let searched=false,returned=false,peak=-Infinity;
 for(let n=0;n<80;n++){
   const a=left.step(.05,{near:false,targetOffset:-8,targetY:0,solidAt});
   const b=right.step(.05,{near:false,targetOffset:8,targetY:0,solidAt});
   assert.equal(a.offset,b.offset);assert.equal(a.state,b.state);
   if(a.state==="pursue"||a.state==="search")peak=Math.max(peak,a.offset);
   searched||=a.state==="search";returned||=a.state==="return";
 }
 assert.ok(searched&&returned);assert.ok(peak<-.39);
 const m=make();let returning=false;
 for(let n=0;n<100;n++){
   const f=m.step(.05,{near:n%8!==0,targetOffset:1.5,targetY:0,solidAt});
   returning||=f.state==="return";
 }
 assert.ok(returning);
}

test("Ring infantry searches its last sighting, ignores hidden coordinates and cannot renew a pursuit forever",()=>exerciseLastSighting(mobs(),assert));

test("T34 fits authored 3D fauna uniformly inside the actual Ring body and only ground variants",()=>{
  const M=mobs();
  const box={x0:-.42,x1:.42,y0:0,y1:.85};
  const fit=M.crabFit({x:1.2,y:1.7385,z:1.34},box);
  assert.ok(fit>0&&fit*1.2<=.84&&fit*1.7385<=.85&&fit*1.34<=.8);
  assert.equal(M.crabFit({x:0,y:1,z:1},box),null);
  assert.deepEqual([0,2,4].map(n=>M.crabVariant("base",false,n)),["teal","blue","violet"]);
  assert.equal(M.crabVariant("base",false,1),null);
  assert.equal(M.crabVariant("base",true,0),null);
  assert.equal(M.crabVariant("spider",false,0),null);
});

test("T34 packaged GLBs retain their authored joint names, bytes and triangle budgets",()=>{
  for(const [color,bytes,triangles] of [["blue",46444,658],["teal",49324,683],["violet",49704,686]]){
    const b=readFileSync(new URL("mini-sim/assets/mesh/oni_asteroids/crystal_crab_"+color+".glb",ROOT));
    assert.equal(b.length,bytes);assert.equal(b.toString("ascii",0,4),"glTF");assert.equal(b.readUInt32LE(8),bytes);
    const j=JSON.parse(b.toString("utf8",20,20+b.readUInt32LE(12)));
    const names=new Set(j.nodes.map(n=>n.name));
    for(const name of ["shell","body","claw_l","claw_r",...Array.from({length:8},(_,i)=>"leg_"+(i+1))])assert.ok(names.has(name));
    assert.equal(j.meshes.flatMap(m=>m.primitives).reduce((sum,p)=>sum+j.accessors[p.indices].count/3,0),triangles);
  }
});

test("toxic puddles visibly arm before damage and cannot spread through solid bulkheads",()=>{
 const M=mobs(),m=M.create("toxic",{offset:-1.3,dir:1,limit:2.15});
 const solidAt=(x,y0,y1)=>x>=0&&x<.5&&y0<2&&y1>0;
 let warning=false,armed=false,nearWall=false;
 for(let i=0;i<600;i++){
  const f=m.step(1/60,{near:false,solidAt});
  for(const p of f.hazards.filter(h=>h.kind==="puddle")){
   assert.ok(p.x1<=0&&p.x1>p.x0);assert.equal(p.armed,p.age>=.55);
   warning||=!p.armed;armed||=p.armed;nearWall||=p.x1>-.3;
  }
 }
 assert.ok(warning&&armed&&nearWall);
});

test("green slime variant and poison shoe contacts are deterministic and bounded",()=>{
 const M=mobs(),p=[{kind:"puddle",x0:-1,x1:1}];
 assert.equal(M.slimeVariant("toxic",false,0),true);assert.equal(M.slimeVariant("toxic",false,1),false);assert.equal(M.slimeVariant("toxic",true,0),false);
 let f=M.poisonFootstep(null,0,1,false,p,.016);assert.equal(f.splash,false);
 f=M.poisonFootstep(f,0,0,true,p,.016);assert.equal(f.splash,true);
 f=M.poisonFootstep(f,.1,0,true,p,.016);assert.equal(f.splash,false);
 f=M.poisonFootstep(f,.6,0,true,p,.016);assert.equal(f.splash,true);
 f=M.poisonFootstep(f,.7,.2,false,p,.016);assert.equal(f.splash,true);assert.equal(f.strength,1.4);
 f=M.poisonFootstep(f,2,0,true,p,.016);assert.equal(f.print,true);
 for(let i=0;i<60;i++)f=M.poisonFootstep(f,2,0,true,p,.016);
 assert.equal(f.trail,0);assert.equal(f.print,false);
});
