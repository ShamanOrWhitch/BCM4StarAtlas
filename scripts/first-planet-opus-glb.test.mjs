// Actual Opus scene objects, using GLTFLoader on the committed GLB bytes, not fake models.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createRequire} from "node:module";
import {pathToFileURL} from "node:url";
import "./lib/first-planet-sim.mjs";
const root=new URL("../",import.meta.url);
const requirePlanet=createRequire(new URL("mini-sim/first-planet/package.json",root));
const THREE=await import(pathToFileURL(requirePlanet.resolve("three").replace(/[^\\/]+$/,"three.module.js")).href);
const {GLTFLoader}=await import(new URL("mini-sim/first-planet/node_modules/three/examples/jsm/loaders/GLTFLoader.js",root));
const {createOpusLook}=await import("../mini-sim/first-planet/src/game/island/opus-look.ts");
const {createCarpet}=await import("../mini-sim/first-planet/src/game/island/carpet.ts");
const ground=()=>0;
function fixture(fail=false){
  const scene=new THREE.Scene(),carpet=createCarpet(ground),track={geos:new Set(),mats:new Set()},requests=[];
  let release; const gate=new Promise(resolve=>{release=resolve;});
  const loader=new GLTFLoader();
  const look=createOpusLook(scene,carpet,ground,track,{loadAsync:async url=>{
    const name=url.split("/").pop();requests.push(name);
    await gate;
    if(fail)throw Error("injected missing model");
    const bytes=readFileSync(new URL("mini-sim/first-planet/mesh/library/opus_loop/"+name,root));
    return loader.parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),"");
  }});
  const meshes=()=>{const out=[];scene.traverse(o=>{if(o.isMesh&&o.userData.opusAsset)out.push(o);});return out;};
  const dispose=()=>{look.dispose?.();track.geos.forEach(g=>g.dispose());track.mats.forEach(m=>m.dispose());};
  return {scene,carpet,look,requests,release,meshes,dispose};
}
test("Opus loads four real templates once, keeps all gameplay anchors and visible states",async()=>{
  const f=fixture();try{
    f.look.update(0);
    const red=()=>assert.ok(f.meshes().length>0,"Opus GLB mesh count is 0");
    assert.throws(red,/mesh count is 0/);
    const before=f.look.evidence?.();
    f.release();await f.look.ready;f.look.update(0);
    red(); // Old source reaches this assertion with 0 actual GLB meshes.
    const after=f.look.evidence();
    assert.deepEqual(f.requests.sort(),["module.glb","spark.glb","store.glb","warden.glb"]);
    assert.deepEqual(after.assets.map(a=>[a.kind,a.instances.length]),[["warden",3],["spark",18],["store",1],["module",3]]);
    for(const a of after.assets){
      assert.equal(a.status,"loaded");assert.ok(a.instances.every(v=>v.meshes>0&&v.model&&!v.fallback));
      const triangles={warden:788,spark:12,store:384,module:392};assert.ok(a.instances.every(v=>v.triangles===triangles[a.kind]));
      assert.deepEqual(a.instances.map(v=>v.position),before.assets.find(b=>b.kind===a.kind).instances.map(v=>v.position));
    }
    const sparkMeshes=f.meshes().filter(m=>m.userData.opusAsset==="spark");
    assert.equal(new Set(sparkMeshes.map(m=>m.geometry)).size,1,"spark clones share geometry");
    const w=f.carpet.wardens[0];w.down=20;f.look.update(1);
    const down=f.look.evidence().wardens[0];
    assert.ok(down.visible&&down.down&&down.eyeOff&&down.tilt>.5);
    assert.ok(down.headY<after.wardens[0].headY);
    w.gone=true;f.carpet.nodes[0].owner="ship";f.carpet.nodes[0].bank=4;f.carpet.sparks[0].taken=true;
    f.carpet.store=15;f.look.update(2);
    const captured=f.look.evidence();
    assert.equal(captured.wardens[0].visible,false);
    assert.equal(captured.assets.find(a=>a.kind==="module").instances[0].visible,true);
    assert.equal(captured.assets.find(a=>a.kind==="spark").instances[0].visible,false);
    assert.equal(captured.bank[0],4);assert.equal(captured.storeHeight,6);
  }finally{f.dispose();}
});
test("Opus keeps primitive visuals when GLBs fail and ignores late loads after disposal",async()=>{
  const f=fixture(true);try{f.release();await f.look.ready;f.look.update(0);assert.equal(f.meshes().length,0);
    assert.ok(f.look.evidence().assets.every(a=>a.status==="fallback"&&a.instances.every(v=>v.fallback&&!v.model)));
  }finally{f.dispose();}
  const late=fixture();late.dispose();late.release();await late.look.ready;
  assert.equal(late.scene.getObjectByName("opus-loop"),undefined);assert.equal(late.meshes().length,0);
});

test("island map keeps partial symbols, outlines and subpixel edges on a rectangular canvas",async()=>{
  const {onMap}=await import("../mini-sim/first-planet/src/game/island/map-marks.ts");
  const map={width:180,height:90};
  for(const r of [1.5,3,3.5,7]){
    for(const [x,y] of [[-r,1],[180+r,45],[90,-r-.25],[90,90+r],[90,45]]) assert.ok(onMap(map,x,y,r));
    for(const [x,y] of [[-r-2,1],[182+r,45],[90,-r-2],[90,92+r]]) assert.equal(onMap(map,x,y,r),false);
  }
});

test("Opus minimap skips distant sparks, keeps a clipped spark and drops it when collected",()=>{
  const f=fixture(true);
  try{
    const draws=[];
    const ctx={canvas:{width:180,height:180},fillRect:(...rect)=>draws.push(rect),beginPath(){},arc(){},fill(){},stroke(){}};
    const spark=f.carpet.sparks[0];
    f.carpet.sparks.forEach(s=>{s.taken=false;s.x=200;s.z=20;});
    spark.x=-1;
    f.look.paint(ctx,x=>x,z=>z);
    assert.deepEqual(draws.filter(r=>r[2]===3),[[-2.5,18.5,3,3]]);
    draws.length=0;
    spark.taken=true;
    f.look.paint(ctx,x=>x,z=>z);
    assert.equal(draws.filter(r=>r[2]===3).length,0);
  }finally{f.release();f.dispose();}
});

test("map redraws on player motion, turning, mutable cargo, removal, resize and remount",async()=>{
  const {mapChanged}=await import("../mini-sim/first-planet/src/game/island/map-marks.ts");
  const changed=mapChanged(), map={width:180,height:180}, cargo={x:2,z:4};
  assert.ok(changed(map,0,0,0,null));
  assert.equal(changed(map,0,0,0,null),false);
  assert.ok(changed(map,1,0,0,null));
  assert.ok(changed(map,1,1,0,null));
  assert.ok(changed(map,1,1,.1,null));
  assert.ok(changed(map,1,1,.1,cargo));
  cargo.z++;
  assert.ok(changed(map,1,1,.1,cargo));
  assert.equal(changed(map,1,1,.1,cargo),false);
  assert.ok(changed(map,1,1,.1,null));
  map.width++;
  assert.ok(changed(map,1,1,.1,null));
  assert.ok(changed({...map},1,1,.1,null));
});
