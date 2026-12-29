// Owner 30.11.2026 (live): "сколько бы я ни отлетал в сторону, мне всегда даются одни и те же gummy asteroid
// seed-локации … они только вблизи ONI CSS должны встречаться … пиратских секторов я не обнаружил" (BUG-054).
// The sector kinds (sector-kinds.js, IDEA-043) were never wired into the Warp. A far empty sector now opens as open
// space of its kind (sector-space.js): its sky and light, rocks from the repository's GLBs laid out by its layout, its
// features, and pirates «Жанжак» (IDEA-040: Feist Tufa; they attack only armed ships weaker than them) that shoot and
// can be shot down. The test asteroid (maze) stays near ONI CSS only.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/sector-kinds.js"), ctx);
  try { vm.runInContext(read("mini-sim/assets/js/sector-space.js"), ctx); } catch (e) { if (!/ENOENT/.test(String(e))) throw e; }
  return ctx;
}

test("the Warp opens a far empty sector as open space of its kind; the test asteroid only near ONI CSS", () => {
  const warp = read("mini-sim/assets/js/deep-space-warp.js");
  assert.match(warp, /function enterOpenSector\(/, "the Warp has no open sectors: every empty sector is the gummy asteroid");
  const arrival = warp.slice(warp.indexOf("if (isOniCssDestination(state.target)) returnToOniCss();"), warp.indexOf("if (isOniCssDestination(state.target)) returnToOniCss();") + 400);
  assert.match(arrival, /else enterOpenSector\(state\.target\)/, "a Warp arrival still opens the asteroid in every empty sector");
  const fromMap = warp.slice(warp.indexOf("function enterSectorFromMap("), warp.indexOf("function enterSectorFromMap(") + 400);
  assert.match(fromMap, /else enterOpenSector\(sector\)/, "entering a sector from the map still opens the asteroid");
  const K = page().BCMSectorKinds;
  assert.equal(K.at(-41, 31).maze, true, "near ONI CSS is not the test asteroid");
  assert.equal(K.at(-10, 12).maze, false, "far away is still the test asteroid");
});

test("open space lays out its rocks the same each visit, clear of the arrival point", () => {
  const S = page().BCMSectorSpace;
  assert.ok(S, "no open-space builder");
  const K = page().BCMSectorKinds;
  const info = K.at(-10, 12);
  const a = S.layout(info), b = S.layout(info);
  assert.ok(a.rocks.length >= 3, `${info.kind}: ${a.rocks.length} rocks`);
  assert.deepEqual(a.rocks.slice(0, 5), b.rocks.slice(0, 5), "the same sector lays out differently");
  for (const r of a.rocks) assert.ok(Math.hypot(r.x - S.ARRIVAL.x, r.y - S.ARRIVAL.y, r.z - S.ARRIVAL.z) > r.size / 2 + 50, "a rock sits on the arrival point");
  // Every kind lays out.
  for (const kind of ["ice", "dust", "nebula", "crystal", "graveyard", "tufa", "void", "derelict"]) {
    let found = null;
    for (let x = -50; x <= 50 && !found; x += 1) for (let y = -50; y <= 50 && !found; y += 3) { const s = K.at(x, y); if (s.kind === kind) found = s; }
    assert.ok(found, "no sector of kind " + kind);
    const rocks = S.layout(found).rocks;
    assert.ok(rocks.length > 0 || found.features.giant, kind + " lays out nothing");
    // BUG-109: a second constant of the same name put every rock of every sector into one heap.
    const places = new Set(rocks.map((r) => [r.x, r.y, r.z].map(Math.round).join()));
    assert.ok(places.size > rocks.length * 0.9, kind + ": " + rocks.length + " rocks stand in " + places.size + " places");
  }
  const names = [...read("mini-sim/assets/js/sector-space.js").matchAll(/^  (?:var|function) (\w+)/gm)].map((m) => m[1]);
  assert.deepEqual(names.filter((n, i) => names.indexOf(n) !== i), [], "two things of the module share a name");
});

test("pirates (IDEA-040) attack only an armed ship weaker than them; a rescue ship they leave alone", () => {
  const S = page().BCMSectorSpace;
  assert.equal(S.piratesAttack({ category: "Transport / rescue", size: "medium" }, 3), false, "pirates attack an unarmed rescue ship");
  assert.equal(S.piratesAttack({ category: "Fighter", size: "small" }, 3), true, "pirates leave a weak fighter alone");
  assert.equal(S.piratesAttack({ category: "Combat / bounty hunter", size: "medium" }, 1), false, "one pirate attacks a stronger hunter");
});

test("the page loads the builder, runs it every frame, and the ship's shots reach it", () => {
  assert.match(read("mini-sim/bcm-mini-sim.php"), /sector-space\.js/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /sector-space\.js/);
  const sim = read("mini-sim/assets/js/mini-sim.js");
  assert.match(sim, /BCMSectorSpace\.update\(dt, collisionStart, triggerCollisionImpact\)/, "open space never moves (pirates, collisions)");
  assert.match(sim, /bcm:ship-shot/, "the ship's shots never reach the pirates");
});

test("T15: all six low-poly warp props are selected, near mazes and void remain untouched",()=>{
  const w=page(),K=w.BCMSectorKinds,S=w.BCMSectorSpace,seen=new Set();
  for(let x=-50;x<=50;x+=2)for(let y=-50;y<=50;y+=2){
    const info=K.at(x,y),p=S.layout(info);
    const nav=p.features.filter(f=>f.kind==="navigation");
    assert.ok(nav.length<=1);
    if(info.maze||info.kind==="void"||info.kind==="tufa")assert.equal(nav.length,0);
    for(const n of nav){
      assert.ok(Math.hypot(n.x,n.y,n.z-S.ARRIVAL.z)>=140);
      for(const o of [...p.rocks,...p.lurkers,...p.features.filter(f=>f!==n)])assert.ok(Math.hypot(o.x-n.x,o.y-n.y,o.z-n.z)>o.size*.5+18);
      seen.add(n.model);
    }
    for(const f of p.features.filter(f=>f.libraryModel))seen.add(f.libraryModel);
    assert.equal(JSON.stringify(p),JSON.stringify(S.layout(info)));
  }
  assert.equal(seen.size,6);
  for(const f of seen){
    const glb=readFileSync(new URL("mini-sim/assets/mesh/"+f,ROOT));
    assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<80000);
    const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
    assert.equal(d.images?.length??0,0);
    const triangles=d.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
    assert.ok(triangles<=800,f);
  }
});

test("T16: four bounded low-poly sky bodies are cosmetic only",()=>{
  const w=page(),K=w.BCMSectorKinds,S=w.BCMSectorSpace,seen=new Set();
  for(let x=-50;x<=50;x+=3)for(let y=-50;y<=50;y+=3){
    const info=K.at(x,y),p=S.layout(info),b=p.skyBody;
    if(info.maze||["void","tufa","asteroid-field"].includes(info.kind))assert.equal(b,null);
    if(!b)continue;
    assert.ok(b.size>=120&&b.size<=180);
    assert.ok(Math.abs(Math.hypot(...b.dir)-1)<1e-8);
    assert.ok(b.dir[2]<0);
    assert.ok(!p.rocks.some(r=>r.model===b.model)&&!p.features.some(f=>f.model===b.model));
    assert.equal(JSON.stringify(b),JSON.stringify(S.layout(info).skyBody));
    seen.add(b.model);
  }
  assert.equal(seen.size,4);
  for(const f of seen){
    const glb=readFileSync(new URL("mini-sim/assets/mesh/"+f,ROOT));
    assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=100000);
    const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
    assert.equal(d.images?.length??0,0);
    const prim=d.meshes.flatMap(m=>m.primitives);
    assert.ok(prim.length<=7);
    assert.ok(prim.reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0)<=1500);
  }
});

test("T17: all six actual lightweight atmosphere PNGs are selected by sector",()=>{
  const w=page(),K=w.BCMSectorKinds,S=w.BCMSectorSpace,seen=new Set();
  for(let x=-50;x<=50;x+=3)for(let y=-50;y<=50;y+=3){
    const info=K.at(x,y),p=S.layout(info);
    if(info.maze||["void","tufa"].includes(info.kind))assert.equal(p.atmosphere,null);
    if(p.atmosphere){seen.add(p.atmosphere);assert.equal(S.layout(info).atmosphere,p.atmosphere);}
  }
  assert.equal(seen.size,6);
  for(const f of seen){const png=readFileSync(new URL("mini-sim/assets/"+f,ROOT));assert.equal(png.readUInt32BE(0),0x89504e47);assert.equal(png.readUInt32BE(16),256);assert.equal(png.readUInt32BE(20),256);assert.ok(png.length<=20000);}
});

test("four stock asteroid silhouettes replace at most two existing far-sector visual slots",()=>{
  const w=page(),S=w.BCMSectorSpace,K=w.BCMSectorKinds,seen=new Set();
  for(let x=-50;x<=50;x+=3)for(let y=-50;y<=50;y+=3){
    const info=K.at(x,y),plan=S.layout(info),variants=plan.rocks.filter(r=>r.stockModel);
    assert.ok(variants.length<=2);
    if(info.maze||info.kind==="void")assert.equal(variants.length,0);
    for(const r of variants){assert.match(r.model,/^asteroid_variety\//);assert.ok(!r.boulder);seen.add(r.stockModel);}
    assert.equal(JSON.stringify(plan),JSON.stringify(S.layout(info)));
  }
  assert.equal(seen.size,4);
  for(const path of seen){
    const b=readFileSync(new URL("mini-sim/assets/mesh/"+path,ROOT));
    const len=b.readUInt32LE(12),g=JSON.parse(b.toString("utf8",20,20+len));
    const ps=g.meshes.flatMap(m=>m.primitives);
    assert.equal(ps.length,1);assert.equal(g.accessors[ps[0].indices].count/3,5120);
    const im=g.images[0],view=g.bufferViews[im.bufferView],offset=28+len+(view.byteOffset||0);
    assert.equal(im.mimeType,"image/png");assert.equal(b.readUInt32BE(offset+16),256);assert.equal(b.readUInt32BE(offset+20),256);
  }
  const src=read("mini-sim/assets/js/sector-space.js");
  assert.match(src,/var requested=r\.stockModel\|\|r\.model/);
  assert.match(src,/r\.stockModel\?loadGlb\(THREE,r\.model\):null/);
});

test("T06: the static Warp gate replaces only selected derelict navigation beacons",()=>{
  const w=page(),K=w.BCMSectorKinds,S=w.BCMSectorSpace;
  let found=0;
  for(let x=-50;x<=50;x+=3)for(let y=-50;y<=50;y+=3){
    const info=K.at(x,y),plan=S.layout(info),relays=plan.features.filter(f=>f.relayModel);
    assert.ok(relays.length<=1);
    for(const f of relays){
      found++;assert.equal(info.kind,"derelict");assert.equal(f.kind,"navigation");
      assert.equal(info.seed%3,0);assert.equal(f.size,9);
      assert.equal(f.relayModel,"warp_gate/warp_gate.glb");
      assert.match(f.model,/^warp_props\/navigation_beacon_/);
      assert.ok(Math.hypot(f.x,f.y,f.z-S.ARRIVAL.z)>=140);
    }
  }
  assert.ok(found>0);
  const b=readFileSync(new URL("mini-sim/assets/mesh/warp_gate/warp_gate.glb",ROOT));
  const len=b.readUInt32LE(12),g=JSON.parse(b.toString("utf8",20,20+len));
  assert.equal(g.images?.length||0,0);
  const ps=g.meshes.flatMap(m=>m.primitives);
  assert.equal(ps.length,18);
  assert.equal(ps.reduce((n,p)=>n+g.accessors[p.indices??p.attributes.POSITION].count/3,0),2048);
  const src=read("mini-sim/assets/js/sector-space.js");
  assert.match(src,/bakeAbandonedRelay\(THREE,src\)/);
  assert.match(src,/mesh\.userData\.own=true/);
  assert.match(src,/if\(baked\)return \{obj:baked,file:relay,baked:true\}/);
  assert.match(src,/loadGlb\(THREE,f\.model\)\.then\(function\(fallback\)/);
});

test("sector GLB resources dispose once, clone material is separate from shared source geometry",()=>{
  const src=read("mini-sim/assets/js/sector-space.js");
  const code=src.slice(src.indexOf("  function releaseSectorTree("),src.indexOf("  function fit("));
  const api=Function("var live=null;var assetUrl=x=>x;"+code+";return {releaseSectorTree,loadGlb,setLive:x=>live=x}")();
  const resource=(isTexture=false)=>({isTexture,n:0,dispose(){this.n++;}});
  const geo=resource(),tex=resource(true),mat={...resource(),map:tex},clone={...resource(),map:tex};
  const source={traverse(fn){fn({geometry:geo,material:mat,userData:{}});fn({geometry:geo,material:mat,userData:{}});}};
  const instance={traverse(fn){fn({geometry:geo,material:clone,userData:{ownMaterial:true}});}};
  const seen=api.releaseSectorTree(instance,false);assert.equal(clone.n,1);assert.equal(geo.n,0);assert.equal(tex.n,0);
  api.releaseSectorTree(source,true,seen);assert.equal(geo.n,1);assert.equal(mat.n,1);assert.equal(tex.n,1);
  api.releaseSectorTree(source,true,seen);assert.equal(geo.n,1);assert.equal(mat.n,1);assert.equal(tex.n,1);
});
test("sector source cache deduplicates loads only in its generation and releases late GLBs",async()=>{
  const src=read("mini-sim/assets/js/sector-space.js");
  const code=src.slice(src.indexOf("  function releaseSectorTree("),src.indexOf("  function fit("));
  const api=Function("var live=null;var assetUrl=x=>x;"+code+";return {releaseSectorTree,loadGlb,setLive:x=>live=x}")();
  const requests=[];class Loader{load(url,ok){requests.push({url,ok});}}
  const THREE={GLTFLoader:Loader},a={},b={};api.setLive(a);
  const first=api.loadGlb(THREE,"rock"),again=api.loadGlb(THREE,"rock");assert.equal(first,again);assert.equal(requests.length,1);
  api.setLive(b);const next=api.loadGlb(THREE,"rock");assert.equal(requests.length,2);
  let disposed=0;const stale={traverse(fn){fn({geometry:{dispose(){disposed++;}},userData:{}});}};
  requests[0].ok({scene:stale});assert.equal(await first,null);assert.equal(disposed,1);
  const fresh={traverse(){}};requests[1].ok({scene:fresh});assert.equal(await next,fresh);assert.equal(b.glbSources.size,1);
});
test("all 19 existing asteroid cluster/giant/strange GLBs are in actual seeded plans",()=>{
  const w=page(),K=w.BCMSectorKinds,S=w.BCMSectorSpace,seen=new Set();
  const all=["clusters","giants","strange","strange2"].flatMap(k=>Array.from(K.ROCKS[k]));
  assert.equal(all.length,19);
  for(let x=-50;x<=50;x+=3)for(let y=-50;y<=50;y+=3){
    const plan=S.layout(K.at(x,y));
    for(const r of [...plan.rocks,...plan.features])if(all.includes(r.model)&&!r.boulder)seen.add(r.model);
  }
  assert.equal(seen.size,19);
  for(const file of all)assert.equal(readFileSync(new URL("mini-sim/assets/mesh/"+file,ROOT)).readUInt32LE(0),0x46546c67);
});

test("a destroyed or detached hidden Tufa cannot attach a late GLB",()=>{
  const src=read("mini-sim/assets/js/sector-space.js");
  const block=src.slice(src.indexOf("Promise.all([loadGlb(THREE, LURKER_ROCK)"),src.indexOf("function dressLurker("));
  assert.match(block,/live !== mine \|\| lk\.hp <= 0 \|\| lk\.obj\.parent !== mine\.group/);
  assert.match(block,/dressLurker\(THREE, lk, res\[0\], res\[1\], L\)/);
});


test("Dec09 ONI atlas ownership shares a source per sector and retires stale loads",async()=>{
 const src=read("mini-sim/assets/js/sector-space.js");
 const code=src.slice(src.indexOf("  function loadOniAtlas("),src.indexOf("  /** A boulder mesh:"));
 const api=Function("var live=null;var fileUrl=x=>x;var root={BCMOniBoulderAtlas:{bare:{file:'bare.webp'}}};"+code+";return {loadBoulderTex,loadOniAtlas,releaseOniAtlases,setLive:x=>live=x}")();
 let callbacks=[],count=0;
 const THREE={TextureLoader:class{load(url,ok,_,bad){count++;callbacks.push({ok,bad});}},sRGBEncoding:3001};
 const tex=()=>({closed:0,dispose(){this.closed++}});
 const a={runtime:{renderer:{capabilities:{getMaxAnisotropy:()=>2}}}};api.setLive(a);
 const one=api.loadBoulderTex(THREE,"bare"),two=api.loadBoulderTex(THREE,"bare");
 assert.equal(one,two);assert.equal(count,1);
 const t=tex();callbacks.shift().ok(t);assert.equal(await one,t);assert.equal(t.anisotropy,2);
 const late=api.loadOniAtlas(THREE,"late.webp",0);api.setLive(null);api.releaseOniAtlases(a);
 const l=tex();callbacks.shift().ok(l);assert.equal(await late,null);assert.equal(l.closed,1);assert.equal(t.closed,1);
 api.setLive({});const fail=api.loadBoulderTex(THREE,"bare");callbacks.shift().bad();assert.equal(await fail,null);
 api.setLive({});const retry=api.loadBoulderTex(THREE,"bare");const next=tex();callbacks.shift().ok(next);assert.equal(await retry,next);
});

test("space flight damping is independent of frame subdivision below speed cap", () => {
  const sim=read("mini-sim/assets/js/mini-sim.js");
  const begin=sim.indexOf("  function flightCoefficients(");
  const end=sim.indexOf("  const tactics = {",begin);
  assert.ok(begin>0&&end>begin);
  const C=vm.runInNewContext(sim.slice(begin,end)+"\nflightCoefficients");
  const advance=(v,x,dt,drag)=>{const c=C(drag,dt);return [v*c.decay+4*c.impulse,x+v*c.impulse+4*c.distance];};
  for(const drag of [0,0.1,2]){
    const one=advance(3,0,0.3,drag);
    let many=[3,0];for(let i=0;i<30;i++)many=advance(...many,0.01,drag);
    assert.ok(Math.abs(one[0]-many[0])<1e-8);
    assert.ok(Math.abs(one[1]-many[1])<1e-8);
  }
});
test("fast swept hull finds first rock, near misses stay clear and glancing blows preserve tangent",()=>{
  const S=page().BCMSectorSpace;
  const v={x:20,y:4,z:0}, from={x:-10,y:0,z:0}, to={x:10,y:0,z:0};
  const rocks=[{x:5,y:0,z:0,r:1},{x:0,y:0,z:0,r:1}];
  const hit=S.firstRockContact(from,to,rocks,1,v);
  assert.equal(hit.rock,rocks[1]);assert.ok(Math.abs(hit.time-0.4)<1e-8);
  const out=S.rockResponse(v,hit);
  assert.ok(Math.abs(out.x+6)<1e-8);assert.equal(out.y,4);assert.equal(out.speed,20);
  assert.equal(S.firstRockContact({x:-10,y:3,z:0},{x:10,y:3,z:0},rocks,1,v),null);
  assert.equal(S.firstRockContact({x:-2,y:0,z:0},{x:-4,y:0,z:0},rocks,1,{x:-2,y:0,z:0}),null);
  const embedded=S.firstRockContact({x:0,y:0,z:0},{x:0,y:0,z:0},rocks,1,{x:0,y:0,z:0});
  assert.ok(Number.isFinite(embedded.x));assert.ok(Math.abs(embedded.x)>2);
});

test("rock burst uses real r128 instancing, moves/shrinks fragments and releases buffers",()=>{
  const ctx=vm.createContext({console,Math});
  vm.runInContext(read("mini-sim/assets/js/three.min.js"),ctx);
  const T=ctx.THREE;
  assert.equal(T.REVISION,"128");
  const code=read("mini-sim/assets/js/sector-space.js");
  const functions=code.slice(code.indexOf("  function createRockBurst("),code.indexOf("  function updateRockShots("));
  const F=vm.runInContext(functions+"\n({createRockBurst,updateDebrisBurst,disposeRockBurst})",ctx);
  const b=F.createRockBurst(T,{x:10,y:20,z:30,tint:"#656565"},8,9);
  assert.equal(b.mesh.isInstancedMesh,true);
  assert.equal(b.mesh.count,9);
  assert.equal(b.mesh.children.length,0);
  assert.equal(b.mesh.frustumCulled,true);
  const before=new T.Matrix4(),after=new T.Matrix4();
  b.mesh.getMatrixAt(0,before);
  assert.equal(F.updateDebrisBurst(b,0.9),true);
  b.mesh.getMatrixAt(0,after);
  assert.notDeepEqual(before.elements,after.elements);
  assert.ok(after.getMaxScaleOnAxis()<before.getMaxScaleOnAxis());
  assert.ok(b.material.emissiveIntensity<0.35);
  assert.equal(F.updateDebrisBurst(b,0.8),false);
  let disposed=0;
  [b.mesh,b.geometry,b.material].forEach(o=>o.addEventListener("dispose",()=>disposed++));
  const group=new T.Group();group.add(b.mesh);
  F.disposeRockBurst(b);
  assert.equal(group.children.length,0);
  assert.equal(disposed,3);
});


function checkPirateCover(src){
 const sec=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
 const run=new Function("live","root","say",sec("  function firstRockContact(","  // Only the inward")+sec("  function onShot(event)","  function onShotLurkers(")+";return onShot");
 const pirate={x:40,y:0,z:0,hp:3};
 const live={pirates:[pirate],rocks:[{x:20,y:0,z:0,r:5}]};
 const fire=run(live,{},()=>{});
 const event={detail:{from:{x:0,y:0,z:0},dir:{x:1,y:0,z:0}}};
 fire(event);const cover=pirate.hp===3;
 live.rocks[0].broken=true;fire(event);const open=pirate.hp===2;
 return [cover,open];
}
test("Solid asteroid shields a pirate from the ship beam",()=>{assert.deepEqual(checkPirateCover(readFileSync(new URL("../mini-sim/assets/js/sector-space.js",import.meta.url),"utf8")),[true,true]);});

function checkRockShotSurface(src){
 const sec=(a,b)=>src.slice(src.indexOf(a),src.indexOf(b,src.indexOf(a)+a.length));
 const run=new Function("live","SHOT_REACH","SHOT_SPEED",sec("  function firstRockContact(","  // Only the inward")+sec("  function onShotRocks(event)","  function strikeRock(")+";return onShotRocks");
 const small={x:20,y:0,z:0,r:1},large={x:25,y:0,z:0,r:10};
 const live={rocks:[small,large,{x:5,y:0,z:0,r:2,lurker:true}],shots:[]};
 const fire=run(live,260,170);
 const event={detail:{from:{x:0,y:0,z:0},dir:{x:1,y:0,z:0}}};
 fire(event);const first=live.shots[0];
 live.shots=[];large.broken=true;fire(event);const second=live.shots[0];
 live.shots=[];fire({detail:{from:event.detail.from,dir:{x:0,y:0,z:0}}});
 return [first.rock===large,Math.abs(first.wait-15/170)<1e-9,second.rock===small,Math.abs(second.wait-19/170)<1e-9,live.shots.length===0];
}
test("Laser reaches the nearest rock surface first, not the nearest center",()=>{assert.deepEqual(checkRockShotSurface(readFileSync(new URL("../mini-sim/assets/js/sector-space.js",import.meta.url),"utf8")),[true,true,true,true,true]);});

test("Wreck salvage requires slow physical approach, sustained pickup and does not respawn on sector return",()=>{
 const S=page().BCMSectorSpace,info={seed:81};
 const wreck={kind:"wreck",x:0,y:0,z:0,size:30},blocker={x:24.5,y:0,z:0,size:8};
 const plan={rocks:[blocker],features:[wreck],lurkers:[]},claimed={};
 const [c]=S.planSalvage(info,plan,claimed);assert.ok(c);assert.ok(c.x<0);
 const ship={position:{x:c.x,y:c.y,z:c.z},velocity:{x:8,y:0,z:0}};
 for(let i=0;i<20;i++)assert.equal(S.salvageStep(c,ship,.1),false);
 ship.velocity.x=0;for(let i=0;i<10;i++)assert.equal(S.salvageStep(c,ship,.1),false);
 ship.position.x+=20;assert.equal(S.salvageStep(c,ship,.1),false);assert.equal(c.progress,0);
 ship.position.x=c.x;let ready=false;for(let i=0;i<16;i++)ready=S.salvageStep(c,ship,.1);
 assert.equal(ready,true);claimed[c.id]=true;assert.equal(S.planSalvage(info,plan,claimed).length,0);
 assert.equal(S.planSalvage({seed:82},plan,claimed).length,1);
});

test("Pirate bolts are dodgeable, swept against a moving hull, and stop at closer cover",()=>{
 const S=page().BCMSectorSpace,from={x:0,y:0,z:0},target={x:100,y:0,z:0};
 const shot=S.createPirateShot(from,target);assert.ok(shot);
 assert.equal(S.advancePirateShot(shot,.5,target,target,[]),"flying");assert.equal(shot.x,50);
 assert.equal(S.advancePirateShot(shot,.5,target,target,[]),"hit");
 const dodge=S.createPirateShot(from,target),away={...target,y:12};
 assert.equal(S.advancePirateShot(dodge,1,target,away,[]),"flying");
 const crossing=S.createPirateShot(from,target);
 assert.equal(S.advancePirateShot(crossing,1,{...target,y:20},{...target,y:-1},[]),"hit");
 const blocked=S.createPirateShot(from,target);
 assert.equal(S.advancePirateShot(blocked,1,target,target,[{x:60,y:0,z:0,r:5}]),"cover");
 const behind=S.createPirateShot(from,target);
 assert.equal(S.advancePirateShot(behind,1,target,target,[{x:130,y:0,z:0,r:5}]),"hit");
 assert.equal(S.createPirateShot(from,from),null);
 const expired=S.createPirateShot(from,target);
 assert.equal(S.advancePirateShot(expired,4,away,away,[]),"expired");
});

test("pirates physically route around asteroid cover instead of flying through the hull",()=>{
 const S=page().BCMSectorSpace,p={x:-50,y:0,z:0},target={x:80,y:0,z:0},rocks=[{x:0,y:0,z:0,r:15}];
 let maxSide=0;for(let i=0;i<600;i++){S.steerPirate(p,target,1/60,rocks);assert.ok(Math.hypot(p.x,p.y,p.z)>=22-1e-6);maxSide=Math.max(maxSide,Math.hypot(p.y,p.z));}
 assert.ok(maxSide>=15);assert.ok(Math.hypot(p.x-target.x,p.y-target.y,p.z-target.z)<3);
});

test("pirate squad avoids live allies and pilot hull, but ignores destroyed ships",()=>{
 const S=page().BCMSectorSpace,a={x:-50,y:0,z:0,hp:3},b={x:50,y:0,z:0,hp:3};
 const squad=[a,b],left={x:-50,y:0,z:0},right={x:50,y:0,z:0};
 for(let i=0;i<600;i++){
  S.steerPirateSquad(a,right,1/60,[],squad,null);S.steerPirateSquad(b,left,1/60,[],squad,null);
  assert.ok(Math.hypot(a.x-b.x,a.y-b.y,a.z-b.z)>=14-1e-6);
 }
 assert.ok(Math.hypot(a.x-right.x,a.y,a.z)<3&&Math.hypot(b.x-left.x,b.y,b.z)<3);
 const p={x:-30,y:0,z:0,hp:3},dead={x:0,y:0,z:0,hp:0};
 for(let i=0;i<240;i++){S.steerPirateSquad(p,{x:30,y:0,z:0},1/60,[],[p,dead],{x:0,y:0,z:0});assert.ok(Math.hypot(p.x,p.y,p.z)>=10-1e-6);}
 assert.ok(p.x>28);
});

test("station frame LOD admission keeps near hulls and prevents asynchronous far GLB spikes", () => {
  const src=read("mini-sim/assets/js/mini-sim.js");
  const a=src.indexOf("function planStationHullDraw("), b=src.indexOf("function renderStationFlight()",a);
  assert.ok(a>=0&&b>a);
  const api=new Function(src.slice(a,b)+"return {planStationHullDraw,stationHullDrawCost}")();
  const near={distance:20,near:true,options:[{level:0,cost:3000}]};
  const far={distance:180,near:false,options:[{level:0,cost:24000},{level:1,cost:2500},{level:2,cost:700}]};
  const huge={distance:270,near:false,options:[{level:0,cost:16000}]};
  const plan=api.planStationHullDraw(21156,[huge,far,near]);
  assert.deepEqual(plan.map(x=>x.entry),[near,far,huge]);
  assert.deepEqual(plan.map(x=>x.selected?.level),[0,1,undefined]);
  assert.equal(21156+plan.reduce((n,x)=>n+(x.selected?.cost||0),0),26656);
  assert.equal(api.planStationHullDraw(21156,[far])[0].selected.level,1);
  assert.equal(api.planStationHullDraw(37500,[far])[0].selected,null);
  assert.equal(api.planStationHullDraw(37000,[near])[0].selected.level,0,"near interactable hull is protected");
  const mesh=(count,extra={})=>({visible:true,isMesh:true,geometry:{index:{count:count*3},groups:[]},material:{visible:true},children:[],frustumCulled:true,...extra});
  const hidden=mesh(999,{visible:false}), outside=mesh(888,{outside:true});
  const instances=mesh(100,{isInstancedMesh:true,count:4});
  const excluded=mesh(5000);
  const grouped=mesh(99,{geometry:{index:{count:297},groups:[{count:30,materialIndex:0},{count:60,materialIndex:1}]},material:[{visible:true},{visible:false}]});
  const root={visible:true,children:[mesh(20),hidden,outside,instances,excluded,grouped]};
  assert.equal(api.stationHullDrawCost(root,{intersectsObject:o=>!o.outside},new Set([excluded])),430);
  assert.match(src,/else renderStationFlight\(\)/);
  assert.match(src,/finally \{\s*for \(let i=saved\.length-1;i>=0;i--\) saved\[i\]\[0\]\.visible=saved\[i\]\[1\]/);
});

test("station draw wrapper restores original GLB visibility even if renderer throws", () => {
  const src=read("mini-sim/assets/js/mini-sim.js");
  const a=src.indexOf("function planStationHullDraw("),b=src.indexOf("function render(now)",a);
  assert.ok(a>=0&&b>a);
  const build=new Function("exteriorFlight","race","isInsideCorridor","ship","renderer","scene","camera","dockedShips","spaceTraffic","THREE",src.slice(a,b)+"return renderStationFlight;");
  const node=(name,children=[],visible=true)=>{const n={name,children,visible,userData:{}};children.forEach(c=>c.parent=n);return n};
  const mesh=(name,cost,visible=true)=>Object.assign(node(name,[],visible),{isMesh:true,geometry:{index:{count:cost*3},groups:[]},material:{visible:true},frustumCulled:true});
  const pivot=(name,distance,children)=>Object.assign(node(name,children),{getWorldPosition:()=>({sub(){return this},length:()=>distance,dot:()=>0})});
  const original=mesh("authored-full",27000),lower=mesh("authored-lod1",1000,false);
  const near=pivot("near",10,[mesh("near-hull",4000)]);
  const distant=pivot("far",180,[original,lower]);
  const huge=pivot("late-large",270,[mesh("large-hull",16000)]);
  const transferred=pivot("boarded",15,[mesh("boarded-hull",4000)]);transferred.visible=false;
  const parked=pivot("player-parked",200,[mesh("player-parked-hull",1000)]);parked.userData.playerParked=true;
  const traffic=pivot("traffic",300,[mesh("traffic-hull",9000)]);
  const scene=node("scene",[mesh("station",20000),near,distant,huge,transferred,parked,traffic]);
  scene.updateMatrixWorld=()=>{};
  const camera={position:{},projectionMatrix:{},matrixWorldInverse:{},updateMatrixWorld(){},getWorldDirection(){return {}}};
  const THREE={Vector3:class{},Matrix4:class{multiplyMatrices(){return this}},Frustum:class{setFromProjectionMatrix(){return this}intersectsObject(){return true}}};
  const docks=[{pivot:near,length:8},{pivot:distant,length:8,yardLod:{levels:[original,lower]}},{pivot:huge,length:8},{pivot:transferred,length:8},{pivot:parked,length:8}];
  const state=()=>[near.visible,distant.visible,original.visible,lower.visible,huge.visible,transferred.visible,parked.visible,traffic.visible];
  const before=state();
  let seen=[],fail=false;
  const renderer={render(s,c){assert.equal(s,scene);assert.equal(c,camera);seen.push(state());if(fail)throw new Error("test renderer failure")}};
  const run=exterior=>build(exterior,{active:false},()=>true,{position:{}},renderer,scene,camera,docks,{pivots:[traffic]},THREE);
  const draw=run(false);
  draw();
  assert.deepEqual(seen[0],[true,true,false,true,false,false,true,true]);
  assert.deepEqual(state(),before,"only the draw pass may change model visibility");
  fail=true;
  assert.throws(()=>draw(),/test renderer failure/);
  assert.deepEqual(state(),before,"failed render must not leave a ship hidden or alter LOD");
  fail=false;run(true)();
  assert.deepEqual(seen.at(-1),before,"open-space rendering remains unchanged");
});

test("heavy parked hulls settle genuine LOD before scene admission and retain original transform", () => {
  const src=read("mini-sim/assets/js/mini-sim.js");
  const a=src.indexOf("function singleYardLod("),b=src.indexOf("function updateYardLods(",a);
  assert.ok(a>=0&&b>a);
  const state={released:false},disposed=[],timers=new Map(),requests=[];
  let seq=0;
  const window={setTimeout(fn){timers.set(++seq,fn);return seq},clearTimeout(id){timers.delete(id)}};
  class Loader {load(url,ok,p,fail){requests.push({url,ok,fail})}}
  const make=new Function("window","assetUrl","disposeYardLod","yardModelCost","showYardLod","state",
    src.slice(a,b).replaceAll("miniSimReleased","state.released")+"return {preloadHeavyYardLod,attachYardLod}");
  const api=make(window,p=>p,m=>disposed.push(m),m=>m.cost,e=>{e.shown=true},state);
  const completed=[];
  api.preloadHeavyYardLod(Loader,"fimbul_mamba",m=>completed.push(m));
  assert.deepEqual(completed,[null]);assert.equal(requests.length,0);
  api.preloadHeavyYardLod(Loader,"mik_emerald_off",m=>completed.push(m));
  assert.equal(requests.length,1);assert.match(requests[0].url,/mik_emerald_off_sweep_candidate\.glb$/);
  requests[0].fail();assert.deepEqual(completed,[null,null]);requests.length=0;
  api.preloadHeavyYardLod(Loader,"unibomba_blue_off",m=>completed.push(m));
  assert.equal(completed.length,2);assert.match(requests[0].url,/unibomba_blue_off_lod1\.glb$/);
  const values={},copy=k=>({copy(x){values[k]=x}});
  const low={cost:{triangles:2165,calls:29},position:copy("p"),quaternion:copy("q"),scale:copy("s")};
  requests[0].ok({scene:low});assert.equal(completed[2],low);assert.equal(timers.size,0);
  const original={position:1,quaternion:2,scale:3};
  const entry={cost:{triangles:28874,calls:29},levels:[original,null,null],pivot:{add(m){assert.equal(m,low)}}};
  assert.equal(api.attachYardLod(entry,low,1),true);assert.equal(entry.levels[1],low);
  assert.deepEqual(values,{p:1,q:2,s:3});assert.equal(entry.shown,true);
  api.preloadHeavyYardLod(Loader,"unibomba_blue_off",m=>completed.push(m));
  [...timers.values()][0]();assert.equal(completed.at(-1),null);
  const late={};requests[1].ok({scene:late});assert.ok(disposed.includes(late));
  assert.equal(completed.length,4);
  assert.match(src,/preloadHeavyYardLod\(Loader, matchedStem, preloaded =>/);
  assert.match(src,/if \(preloaded && yardLod\) attachYardLod\(yardLod, preloaded, 1\)/);
});

test("coloured station LODs retain source parts, vertex palettes and bounds within 3000 triangles", () => {
  const root="mini-sim/assets/mesh/ships/";
  const parse=bytes=>{
    const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    assert.equal(v.getUint32(0,true),0x46546c67);assert.equal(v.getUint32(4,true),2);assert.equal(v.getUint32(8,true),bytes.length);
    const len=v.getUint32(12,true);let json="";
    for(let i=20;i<20+len;i+=4096)json+=String.fromCharCode(...bytes.subarray(i,Math.min(i+4096,20+len)));
    const j=JSON.parse(json),bin=28+len;
    assert.equal(v.getUint32(16,true),0x4e4f534a);assert.equal(v.getUint32(24+len,true),0x004e4942);
    assert.equal(bin+v.getUint32(20+len,true),bytes.length);
    const read=(index,n)=>{
      const a=j.accessors[index],b=j.bufferViews[a.bufferView],size=a.componentType===5121?1:a.componentType===5123?2:4;
      const stride=b.byteStride||n*size,base=bin+(b.byteOffset||0)+(a.byteOffset||0);
      assert.ok(base+(a.count-1)*stride+n*size<=bin+(b.byteOffset||0)+b.byteLength);
      return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{
        const o=base+i*stride+k*size;
        return a.componentType===5126?v.getFloat32(o,true):a.componentType===5125?v.getUint32(o,true):a.componentType===5123?v.getUint16(o,true):v.getUint8(o);
      }));
    };
    const mesh=j.meshes.map(m=>({name:m.name,parts:m.primitives.map(p=>{
      const pos=read(p.attributes.POSITION,3),col=read(p.attributes.COLOR_0,4),idx=read(p.indices,1).flat();
      assert.equal(pos.length,col.length);assert.equal(idx.length%3,0);assert.ok(idx.length>0);
      assert.ok(idx.every(i=>Number.isInteger(i)&&i>=0&&i<pos.length));
      return {pos,col,idx,normalized:j.accessors[p.attributes.COLOR_0].normalized,material:p.material};
    })}));
    return {j,mesh,triangles:mesh.flatMap(m=>m.parts).reduce((n,p)=>n+p.idx.length/3,0)};
  };
  const bounds=rows=>[0,1,2].map(k=>[Math.min(...rows.map(x=>x[k])),Math.max(...rows.map(x=>x[k]))]);
  for(const [path,stem,original,expected] of [
    ["xxsmall/unibomba/unibomba_blue_off.glb","unibomba_blue_off",28874,2165],
    ["small/mik/mik_emerald_off.glb","mik_emerald_off",27208,2547]
  ]){
    const source=parse(readFileSync(new URL(root+path,ROOT)));
    const file=stem==="mik_emerald_off"?"art/qa/station-lod/mik_emerald_off_rejected.glb":root+"lod/"+stem+"_lod1.glb";
    const bytes=readFileSync(new URL(file,ROOT)),lod=parse(bytes);
    assert.equal(source.triangles,original);assert.equal(lod.triangles,expected);
    assert.ok(lod.triangles<=3000&&bytes.length<=150000);
    assert.deepEqual(lod.j.nodes,source.j.nodes,"same raw node transforms");
    assert.deepEqual(lod.j.scenes,source.j.scenes);
    assert.deepEqual(lod.mesh.map(m=>m.name),source.mesh.map(m=>m.name),"no removed hull parts");
    lod.mesh.forEach((mesh,mi)=>{
      assert.equal(mesh.parts.length,source.mesh[mi].parts.length);
      mesh.parts.forEach((p,pi)=>{
        const q=source.mesh[mi].parts[pi];
        assert.equal(p.normalized,true);assert.equal(p.material,q.material);
        assert.deepEqual(bounds(p.pos),bounds(q.pos),"part bounds must not drift");
        const vertices=new Set(q.pos.map((v,i)=>v.join(",")+"|"+q.col[i].join(",")));
        const colors=new Set(q.idx.map(i=>q.col[i].join(",")));
        assert.ok(p.pos.every((v,i)=>vertices.has(v.join(",")+"|"+p.col[i].join(","))),"not a source position/colour");
        assert.deepEqual([...new Set(p.idx.map(i=>p.col[i].join(",")))].sort(),[...colors].sort(),"source palette retained");
        for(let i=0;i<p.idx.length;i+=3){
          const [a,b,c]=p.idx.slice(i,i+3).map(j=>p.pos[j]);
          const u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]);
          assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-10,"degenerate output face");
        }
      });
    });
  }
});

test("station admits only the visually accepted Mik sweep while retaining the Unibomba LOD", () => {
  const src=read("mini-sim/assets/js/mini-sim.js");
  const a=src.indexOf("const YARD_LOD_MODELS = Object.freeze("),b=src.indexOf("let yardLodPending",a);
  assert.ok(a>=0&&b>a);
  const map=new Function(src.slice(a,b)+"return YARD_LOD_MODELS")();
  assert.equal(map.unibomba,"unibomba_blue_off");
  assert.equal(map.mik,"mik_emerald_off");
  const a2=src.indexOf("function singleYardLod("),b2=src.indexOf("function attachYardLod(",a2);
  const choose=new Function(src.slice(a2,b2)+"return {singleYardLod,yardMikLodFile}")();
  assert.equal(choose.singleYardLod(map.mik),true);
  assert.equal(choose.yardMikLodFile(map.mik,1),"mesh/ships/lod/mik_emerald_off_sweep_candidate.glb");
  assert.equal(choose.yardMikLodFile(map.mik,2),"");
  const accepted=JSON.parse(read("art/qa/station-lod/mik-sweep-report.json"));
  assert.equal(accepted.runtimeAdmission,true);assert.equal(accepted.chromiumAcceptance.candidateBlob,accepted.candidateBlob);
  assert.equal(accepted.chromiumAcceptance.frames,36);
  assert.ok(accepted.chromiumAcceptance.distant.every(r=>r.iou>=.94&&r.interiorMissing<=.01&&r.meanRGBError<=18));
  const audit=JSON.parse(read("art/qa/station-lod/reference-report.json"));
  assert.ok(audit.ships.mik.metrics.some(m=>m.distance.iou<.93));
  assert.ok(audit.ships.unibomba.metrics.every(m=>m.distance.iou>.95&&m.distance.interiorMissing===0));
});

test("Mik sweep candidate is reproducible, retains source bounds/colours and passes CPU visual gate", async () => {
  const {buildMikSweep}=await import("../tools/ship-lod/mik-sweep.mjs");
  const {decodeShip,review}=await import("../tools/ship-lod/reference-render.mjs");
  const root="mini-sim/assets/mesh/ships/";
  const raw=readFileSync(new URL(root+"small/mik/mik_emerald_off.glb",ROOT));
  const saved=readFileSync(new URL(root+"lod/mik_emerald_off_sweep_candidate.glb",ROOT));
  const actual=buildMikSweep(raw);
  assert.equal(actual.coverage.samples,81);assert.ok(actual.coverage.missingBefore>0);assert.equal(actual.coverage.missingAfter,0);assert.ok(actual.coverage.restored.length>0);
  assert.equal(actual.triangles,2965);assert.ok(actual.triangles<=3000&&saved.length<=150000);
  assert.deepEqual(Buffer.from(actual.bytes),saved,"committed candidate must be reproducible byte for byte");
  const original=decodeShip(raw),candidate=decodeShip(saved);
  assert.equal(candidate.parts.length,6);assert.equal(candidate.triangles,2965);
  assert.deepEqual(candidate.min,original.min);assert.deepEqual(candidate.max,original.max);
  const bounds=pos=>[0,1,2].map(k=>[Math.min(...pos.map(v=>v[k])),Math.max(...pos.map(v=>v[k]))]);
  for(let i=0;i<6;i++){
    const a=original.parts[i],b=candidate.parts[i];
    assert.deepEqual(bounds(b.pos),bounds(a.pos));
    const source=new Set(a.pos.map((v,i)=>v.join(",")+"|"+a.col[i].join(",")));
    assert.ok(b.pos.every((v,j)=>source.has(v.join(",")+"|"+b.col[j].join(","))));
    assert.deepEqual([...new Set(b.idx.map(j=>b.col[j].join(",")))],[...new Set(a.idx.map(j=>a.col[j].join(",")))]);
    const seen=new Set();
    for(let j=0;j<b.idx.length;j+=3){
      const f=b.idx.slice(j,j+3),key=f.slice().sort((a,b)=>a-b).join(":");
      assert.ok(f.every(k=>Number.isInteger(k)&&k>=0&&k<b.pos.length)&&new Set(f).size===3&&!seen.has(key));seen.add(key);
      const [p,q,r]=f.map(k=>b.pos[k]),u=q.map((x,k)=>x-p[k]),v=r.map((x,k)=>x-p[k]);
      assert.ok(Math.hypot(u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0])>1e-10);
    }
  }
  const metrics=review(original,candidate).metrics;
  assert.deepEqual(metrics,actual.metrics);
  assert.ok(metrics.every(m=>m.distance.iou>=.95&&m.distance.interiorMissing<=.01&&m.distance.meanRGBError<=16));
});

test("station preserves a deliberately viewed distant hull before peripheral ships within the same budget",()=>{
  const src=read("mini-sim/assets/js/mini-sim.js");
  const a=src.indexOf("function planStationHullDraw("),b=src.indexOf("function stationHullDrawCost(",a);
  const plan=new Function(src.slice(a,b)+"return planStationHullDraw")();
  const near={near:true,distance:18,options:[{level:0,cost:4000}]};
  const peripheral={near:false,focused:false,distance:100,options:[{level:0,cost:8000}]};
  const viewed={near:false,focused:true,distance:253,options:[{level:1,cost:2965}]};
  const result=plan(29000,[peripheral,viewed,near]);
  assert.deepEqual(result.map(r=>r.entry),[near,viewed,peripheral]);
  assert.equal(result[0].selected.level,0);assert.equal(result[1].selected.level,1);
  assert.equal(result[2].selected,null);
  assert.ok(29000+result.reduce((sum,r)=>sum+(r.selected?.cost||0),0)<=38000);
  assert.match(src,/offset\.dot\(forward\)\/distance>=0\.9986/);
});

test("pirate hull follows actual travel, turns smoothly at reversal, and holds heading while stationary",()=>{const S=page().BCMSectorSpace;const origin={x:0,y:0,z:0},right={x:1,y:.5,z:0};let h=S.pirateHeading(origin,right,null,1/60);assert.ok(Math.abs(h.yaw-Math.PI/2)<1e-8);assert.ok(h.pitch<0);assert.equal(S.pirateHeading(origin,origin,h,1/60),h);let before=h;for(let i=0;i<80;i++){h=S.pirateHeading(right,origin,h,1/60);assert.ok(Math.abs(h.yaw-before.yaw)<=3.4/60+1e-8);before=h;}const dx=Math.sin(h.yaw)*Math.cos(h.pitch),dy=-Math.sin(h.pitch),dz=Math.cos(h.yaw)*Math.cos(h.pitch);assert.ok((-dx-.5*dy)/Math.hypot(1,.5)>.99);const src=read("mini-sim/assets/js/sector-space.js");assert.match(src,/p\.heading = pirateHeading\(before, p, p\.heading, dt\)/);assert.doesNotMatch(src,/p\.obj\.lookAt\(attack/);});

test("awakened Tufa keeps its unfolding attitude and turns along its flight path, not its firing target",()=>{const src=read("mini-sim/assets/js/sector-space.js");const block=src.slice(src.indexOf("function updateLurkers("),src.indexOf("function shipInfo("));assert.ok(block.includes('setFromQuaternion(lk.obj.quaternion,"YXZ")'));assert.match(block,/lk\.heading=pirateHeading\(before,lk,lk\.heading,dt\)/);assert.match(block,/lk\.obj\.rotation\.set\(lk\.heading\.pitch,lk\.heading\.yaw,0,"YXZ"\)/);assert.ok(block.indexOf('lk.tmp.lookAt(ship.position)')<block.indexOf('// Awake:'));assert.match(block,/bolt\(THREE, lk\.obj\.position\.clone\(\), ship\.position\.clone\(\)/);const S=page().BCMSectorSpace;const heading=S.pirateHeading({x:0,y:0,z:0},{x:5,y:0,z:0},{yaw:0,pitch:0},1/60);assert.ok(heading.yaw>0&&heading.yaw<.06);});

test("distant Feist wrecks reuse exact parent faces, restore near geometry and leave the GLB untouched",async()=>{
  const THREE=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const src=read("mini-sim/assets/js/sector-space.js");
  const detail=Function(src.slice(src.indexOf("  function parentFaces("),src.indexOf("  function addFade("))+";return wreckDetail")();
  const bytes=readFileSync(new URL("mini-sim/assets/mesh/ships/small/feist_darker_gray/feist_gray_flight.glb",ROOT));
  const end=20+bytes.readUInt32LE(12), doc=JSON.parse(bytes.subarray(20,end));
  const faces=doc.accessors[0], offset=end+8+(doc.bufferViews[faces.bufferView].byteOffset||0);
  const indices=Array.from({length:faces.count},(_,i)=>bytes.readUInt32LE(offset+4*i));
  const full=new THREE.BufferGeometry();
  full.setAttribute("position",new THREE.Float32BufferAttribute(new Float32Array(2562*3),3));
  full.setIndex(indices);
  const cache=new Map(), a=new THREE.Mesh(full), b=new THREE.Mesh(full);
  const move=detail(a,20,cache), other=detail(b,20,cache);
  move(165);
  const low=a.geometry;
  assert.equal(low.index.count,320*3);
  assert.equal(new Set(low.index.array).size,162);
  assert.equal(b.geometry,full);
  other(200);assert.equal(b.geometry,low);
  move(140);assert.equal(a.geometry,low);
  move(119);assert.equal(a.geometry,full);
  move(140);assert.equal(a.geometry,full);
  assert.deepEqual([...full.index.array],indices);
  const damaged=full.clone();damaged.index.setX(1,999);
  assert.equal(detail(new THREE.Mesh(damaged),20,cache),null);
});

test("BUG-051: the incoming shot names the damaged plate and current repair controls", () => {
  const notice = page().BCMSectorSpace.hitNotice;
  assert.equal(notice("ЖАНЖАК", { room: 0, plate: "nose-low" }, 96.7, "pointer", false),
    "ЖАНЖАК · Корпус 97% · нос, низ · U трюм → F чинить");
  assert.match(notice("TUFA", { room: 2, plate: "stern-high" }, 88, "touch", false),
    /88% · корма, верх · Внутрь корабля → ✚ чинить/);
  assert.match(notice("TUFA", { room: 1, plate: "hold-low" }, 65, "pad", true),
    /Hull 65% · midship, bottom · R3 hold → A repair/);
});
