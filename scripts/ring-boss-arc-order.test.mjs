// Owner 23.11.2026: the Ring boss arc.
// - Only the last (farthest) Pig turns into the six forms; the first two Pigs are plain fights.
// - After the Pig is beaten its whole body leaves the stage: armour, horns, eyes, core and
//   halo were left standing behind every later form (screenshots of the forms show it).
// - The form GLBs read too dark: their painted art must show as drawn.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const ring = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");

test("only the last Pig carries the six forms", () => {
  assert.match(ring, /hasPhases:\s*index === bosses\.length - 1/, "every Pig turns into all six forms");
  assert.match(ring, /boss\.hasPhases && boss\.phaseIndex < 6/, "a Pig without forms still starts the form chain");
  assert.match(ring, /if \(!boss\.hasPhases\) return;/, "form models are loaded for every Pig");
});

test("the Pig's whole body leaves the stage after its defeat", () => {
  assert.match(ring, /pigShell:/, "only the pig face/body group is hidden; armour, eyes, core and halo stay");
  assert.match(ring, /boss\.pigShell\.forEach\(\(part\) => \{ part\.visible = false; \}\)/, "the Pig shell is never hidden after the transition");
  assert.doesNotMatch(ring, /if \(boss\.ring\) boss\.ring\.visible = true;/, "the Pig halo comes back over every form");
});

test("form models show their painted art as drawn", () => {
  assert.match(ring, /emissiveMap = material\.map/, "form GLBs are lit only by the arena lights and read dark");
});


test("Ring phase GLTF cache belongs to one world and releases resources even on a late callback",async()=>{
  const from=ring.indexOf("    function disposeRingBossGltf("),to=ring.indexOf("    function playRingBossAnimation(",from);
  assert.ok(from>=0&&to>from);
  const loads=[];
  class Loader{load(url,ok){loads.push({url,ok});}}
  const {loadRingBossGltf,disposeRingBossModels}=new Function("ringBossAssetUrl","ensureRingBossLoader",ring.slice(from,to)+";return {loadRingBossGltf,disposeRingBossModels};")(s=>s,()=>Promise.resolve(Loader));
  const make=()=>{let disposed=0;const res={dispose:()=>disposed++},tex={isTexture:true,dispose:()=>disposed++},mat={map:tex,emissiveMap:tex,dispose:()=>disposed++};
    const node={isMesh:true,geometry:res,material:mat};
    return {gltf:{scene:{traverse:fn=>{fn(node);fn(node);}}},count:()=>disposed};};
  const a={bosses:[]},b={bosses:[]};
  const p=loadRingBossGltf(a,"roller"),duplicate=loadRingBossGltf(a,"roller"),other=loadRingBossGltf(b,"roller");
  assert.equal(p,duplicate);assert.notEqual(p,other);
  await Promise.resolve();assert.equal(loads.length,2);
  const x=make();loads[0].ok(x.gltf);assert.equal(await p,x.gltf);
  disposeRingBossModels(a);assert.equal(x.count(),3);disposeRingBossModels(a);assert.equal(x.count(),3);
  const y=make();const rejected=assert.rejects(other,/Ring world closed/);
  disposeRingBossModels(b);loads[1].ok(y.gltf);await rejected;assert.equal(y.count(),3);
  await assert.rejects(loadRingBossGltf(a,"roller"),/Ring world closed/);
});

test("Ring exit stops phase mixers before releasing shared sources and cleans active chase",()=>{
  assert.match(ring,/record\.mixer\?\.stopAllAction\(\)/);
  assert.match(ring,/record\.mixer\?\.uncacheRoot\?\.\(record\.model\)/);
  assert.match(ring,/if\(worldState\.chase\)endRunnerChase\(\);[\s\S]{0,160}disposeRingBossModels\(worldState\)/);
});
