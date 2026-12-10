// BUG-006: First Planet scene called hoverFloor() without importing it, so the
// bundle CI ships threw "hoverFloor is not defined" on boarding the bike (F).
// Every terrain helper the scene calls must be imported from ./terrain.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

test("scene imports every terrain helper it calls", () => {
  const terrain = read("mini-sim/first-planet/src/game/island/terrain.ts");
  const scene = read("mini-sim/first-planet/src/game/island/scene.ts");
  const exported = [...terrain.matchAll(/export function (\w+)/g)].map((m) => m[1]);
  const block = scene.match(/import \{([^}]*)\} from "\.\/terrain";/);
  assert.ok(block, "scene has no terrain import");
  const imported = new Set(block[1].split(",").map((s) => s.replace(/^\s*type\s+/, "").trim()).filter(Boolean));
  const local = new Set([...scene.matchAll(/function (\w+)\s*\(/g)].map((m) => m[1]));
  const calls = (name) => new RegExp(`(^|[^.\\w])${name}\\(`).test(scene);
  const missing = exported.filter((name) => !local.has(name) && calls(name) && !imported.has(name));
  assert.deepEqual(missing, [], "called but not imported: " + missing.join(", "));
});

test("stock NPC aliases remain byte-identical to actual island models; no duplicate vehicle loads",()=>{
  const root="mini-sim/";
  for(const [a,b] of [["hooded_traveller_blockout","hooded"],["one_eye_robot_blockout","one_eye"],["spherical_robot_blockout","sphere_bot"]]){
    const raw=readFileSync(new URL("../"+root+"assets/mesh/twinsun_characters_test/"+a+".glb",import.meta.url));
    const used=readFileSync(new URL("../"+root+"first-planet/mesh/"+b+".glb",import.meta.url));
    assert.deepEqual(raw,used);
  }
  const scene=read(root+"first-planet/src/game/island/scene.ts");
  const entries=scene.slice(scene.indexOf("const entries = await Promise.all(["),scene.indexOf("const [violetShroom"));
  assert.equal((entries.match(/loadMesh\(meshUrl\(/g)||[]).length,25);
  for(const file of ["airbike_off","airbike_full","hovercar","spacebike"])assert.ok(!entries.includes(file+".glb"));
  const load=scene.slice(scene.indexOf("const loadMesh ="),scene.indexOf("// These GLBs have vertex colours"));
  assert.match(load,/if\(!alive\)throw Error/);
  assert.match(load,/finally\{releaseBakedSource\(source\);\}/);
});

test("releaseBakedSource releases shared raw resources once while baked attributes remain usable",async()=>{
  const {createRequire}=await import("node:module");
  const {pathToFileURL}=await import("node:url");
  const req=createRequire(new URL("../mini-sim/first-planet/package.json",import.meta.url));
  const THREE=await import(pathToFileURL(req.resolve("three").replace(/[^\\/]+$/,"three.module.js")).href);
  const {bake,releaseBakedSource}=await import("../mini-sim/first-planet/src/game/island/bake.ts");
  const geo=new THREE.BoxGeometry(),tex=new THREE.Texture(),mat=new THREE.MeshStandardMaterial({map:tex});
  const root=new THREE.Group();
  root.add(new THREE.Mesh(geo,mat),new THREE.Mesh(geo,mat));
  let g=0,m=0,t=0;
  geo.addEventListener("dispose",()=>g++);mat.addEventListener("dispose",()=>m++);tex.addEventListener("dispose",()=>t++);
  const baked=bake(root,2,"y");
  let bakedDisposed=0;baked.material.addEventListener("dispose",()=>bakedDisposed++);
  releaseBakedSource(root);
  assert.deepEqual([g,m,t,bakedDisposed],[1,1,1,0]);
  assert.ok(baked.geometry.getAttribute("position").count>0);
  baked.geometry.dispose();
});
