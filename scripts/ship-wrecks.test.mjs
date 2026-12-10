// Owner 29.11.2026: "исчезает — это плохо, пусть будет разбитый кусок металла, раскурёженный; надо
// спроектировать для каждого корабля его дохлый вариант GLB". And D-129: no fire in open space.
// Every family of the ship catalogue has a baked wreck GLB (mini-sim/assets/js/ship-wreck.js via
// tools/ship-wrecks), and a fighter downed in the faction battle leaves its wreck instead of vanishing.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json"));

/** The JSON chunk of a GLB. */
function glbJson(file) {
  const buf = readFileSync(file);
  assert.equal(buf.readUInt32LE(0), 0x46546c67, "not a GLB");
  const len = buf.readUInt32LE(12);
  return JSON.parse(buf.slice(20, 20 + len).toString("utf8"));
}

test("every ship of the catalogue has its own wreck: torn pieces of its hull, light, no textures", () => {
  let total = 0;
  for (const fam of catalog.families) {
    assert.ok(fam.wreck, `${fam.id} has no wreck in the catalogue`);
    const file = new URL("mini-sim/assets/mesh/ships/" + fam.wreck, ROOT);
    assert.ok(existsSync(file), `${fam.id}: ${fam.wreck} is missing`);
    const size = statSync(file).size;
    total += size;
    assert.ok(size < 1_300_000, `${fam.id} wreck is ${(size / 1e6).toFixed(2)} MB`);
    const json = glbJson(file);
    const chunks = (json.nodes || []).filter((n) => /^wreck_chunk_/.test(n.name || ""));
    assert.ok(chunks.length >= 2, `${fam.id} wreck is in ${chunks.length} piece(s), not torn`);
    assert.equal((json.images || []).length, 0, `${fam.id} wreck carries textures`);
    const pos = (json.meshes || []).flatMap((m) => m.primitives.map((p) => json.accessors[p.attributes.POSITION]));
    const span = Math.max(...pos.map((a) => Math.max(...a.max.map((v, i) => v - a.min[i]))));
    assert.ok(span > 0.01, `${fam.id} wreck has no size`);
  }
  assert.ok(total < 14_000_000, `all wrecks weigh ${(total / 1e6).toFixed(1)} MB`);
});

await import("../mini-sim/assets/js/ship-core.js");
const battle = await import("../mini-sim/first-planet/src/game/battle/battle.ts");

test("a fighter downed in the battle leaves its wreck drifting, it does not vanish", () => {
  const b = battle.createBattle(7);
  const s = b.state;
  for (let i = 0; i < 60 * 30 && !(s.wrecks || []).length; i += 1) b.step(1 / 30, {});
  assert.ok((s.wrecks || []).length > 0, "a minute of battle left no wreck");
  const w = s.wrecks[0];
  assert.ok(battle.FACTIONS[w.faction].fighters.includes(w.model), "the wreck is not the model of the downed ship");
  const at0 = { ...w.at };
  for (let i = 0; i < 30 * 30; i += 1) b.step(1 / 30, {});
  assert.ok(s.wrecks.includes(w), "the wreck was gone within 30 s");
  assert.ok(Math.hypot(w.at.x - at0.x, w.at.y - at0.y, w.at.z - at0.z) > 1, "the wreck hangs still instead of drifting on");
  assert.ok(s.wrecks.length <= battle.BATTLE.maxWrecks, "wrecks pile up without a limit");
  const scene = read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
  assert.match(scene, /wreckFile|\.wreck\b/, "the battle scene does not draw the catalogue's wreck GLB");
  assert.doesNotMatch(scene, /fire|flame|smoke/i, "fire or smoke in open space (D-129)");
});


test("battle wreck views release only owned effects/faded materials; cache owns shared geometry",()=>{
  const src=read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
  const body=src.slice(src.indexOf("  function retireWreckView("),src.indexOf("  const spinQ"));
  const js=body.replace("view: WreckView","view").replaceAll(" as THREE.Material","").replace("new Set<THREE.Material>()","new Set()").replace("node as THREE.Mesh","node");
  const removed=[];
  const retire=Function("scene",js+";return retireWreckView;")({remove:(...items)=>removed.push(...items)});
  const resource=()=>({count:0,dispose(){this.count++;}});
  for(const faded of [false,true]){
    const g=resource(),m=resource(),flash=resource(),spark=resource(),sparkGeo=resource(),shared=resource();
    const view={faded,root:{traverse(fn){fn({isMesh:true,geometry:g,material:[m,shared]});fn({isMesh:true,geometry:g,material:m});},clear(){this.cleared=true;}},flash:{material:flash},sparks:{geometry:sparkGeo,material:spark},chunks:[1]};
    retire(view);
    assert.equal(g.count,0);assert.equal(flash.count,1);assert.equal(spark.count,1);assert.equal(sparkGeo.count,1);
    assert.equal(m.count,faded?1:0);assert.equal(shared.count,faded?1:0);assert.equal(view.chunks.length,0);
  }
  assert.equal(removed.length,6);
  assert.match(src,/wreckViews\.get\(id\) !== made/);
  assert.match(src,/wreckViews\.forEach\(retireWreckView\);\s*wreckViews\.clear\(\);\s*wreckTemplates\.evict/);
});


test("battle damage reset restores immutable originals and disposes only working geometry exactly once",()=>{
 const src=read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
 const body=src.slice(src.indexOf("  function resetDamage("),src.indexOf("  function showDamage("))
  .replace("holder: THREE.Object3D","holder").replace("new Set<THREE.BufferGeometry>()","new Set()");
 const hurts=new Map(),reset=Function("hurts",body+";return resetDamage")(hurts);
 const resource=()=>({count:0,dispose(){this.count++}});
 const original=resource(),working=resource(),holder={};
 const a={geometry:working},b={geometry:working},c={geometry:original};
 const hurt={seen:4,torn:2,whole:new Map([[a,original],[b,original],[c,original]])};
 hurts.set(holder,hurt);reset(holder);reset(holder);
 assert.equal(a.geometry,original);assert.equal(b.geometry,original);
 assert.equal(c.geometry,original);assert.equal(working.count,1);assert.equal(original.count,0);
 assert.equal(hurt.seen,0);assert.equal(hurt.torn,0);assert.equal(hurt.whole.size,0);
 assert.match(src,/mesh.geometry = original.index \? original.toNonIndexed\(\) : original.clone\(\)/);
 assert.match(src,/if \(!alive\) \{ disposeWreckTemplate\(model\); return; \}/);
 assert.match(src,/resetDamage\(holder\);\s*holder.clear\(\)/);
 assert.match(src,/p.life <= 0\) \{ scene.remove\(p.mesh\); p.mesh.geometry.dispose\(\)/);
 assert.match(src,/textures.forEach\(t => t.dispose\(\)\)/);
});
test("late model disposal deduplicates shared geometry, material and textures",()=>{
 const src=read("mini-sim/first-planet/src/game/battle/battle-scene.ts");
 const body=src.slice(src.indexOf("  function disposeWreckTemplate("),src.indexOf("  const freeModel"))
  .replace("root: THREE.Object3D","root").replaceAll("node as THREE.Mesh","node").replace(/new Set<THREE\.\w+>\(\)/g,"new Set()");
 const resource=()=>({count:0,dispose(){this.count++}});
 class Texture {count=0;dispose(){this.count++}}
 const g=resource(),m=resource(),t=new Texture();m.map=t;m.normalMap=t;
 const other=resource();other.map=t;
 const dispose=Function("THREE",body+";return disposeWreckTemplate")({Texture});
 dispose({traverse(fn){fn({isMesh:true,geometry:g,material:[m,other]});fn({isMesh:true,geometry:g,material:m})}});
 assert.equal(g.count,1);assert.equal(m.count,1);assert.equal(other.count,1);assert.equal(t.count,1);
});
