// Owner 06.12.2026: "Да, переноси" — the DeepMotion take of the owner's 99 (assets/breakdance/moves/99.clip.json, made
// by tools/breakdance-lab/shoot.mjs from 99.glb) moved onto the Crew bodies. The bodies are the real race models of
// First Planet's characterPath(), rebuilt from their GLB node boxes as in first-planet-crew-walk.test.mjs, with the
// real island rig. Asserted on the body in the scene: in the 99 the dancer stands on one hand, feet up, head down;
// at the end of the take he stands on his feet again. The dance module is imported with a fallback, so before it
// exists the body stands still and the assertions fail on the pose, not on a missing import.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { pathToFileURL } from "node:url";
// The real battle imports extensionless Vite modules; use the same resolver as island integration tests.
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const fromPlanet = createRequire(new URL("mini-sim/first-planet/package.json", ROOT));
const THREE = await import(pathToFileURL(fromPlanet.resolve("three").replace(/[^\\/]+$/, "") + "three.module.js").href);
const shipsSource = readFileSync(new URL("mini-sim/first-planet/src/game/ships.ts", ROOT), "utf8");
const characterBody = shipsSource.slice(shipsSource.indexOf("export function characterPath"));
const MODELS = [...new Set([...characterBody.matchAll(/return "(characters 3d\/[^"]+\.glb)"/g)].map((m) => m[1]))];

function buildBody(path) {
  const buf = readFileSync(new URL("mini-sim/assets/mesh/" + path, ROOT));
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  const root = new THREE.Group();
  for (const node of json.nodes.filter((n) => n.mesh != null)) {
    const acc = json.accessors[json.meshes[node.mesh].primitives[0].attributes.POSITION];
    const size = acc.max.map((v, i) => Math.max(0.001, v - acc.min[i]));
    const geo = new THREE.BoxGeometry(...size);
    geo.translate(...acc.min.map((v, i) => (v + acc.max[i]) / 2));
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial());
    mesh.name = node.name;
    root.add(mesh);
  }
  root.rotation.y = Math.PI; // as wearCrew() does
  return root;
}

createRequire(import.meta.url)("../mini-sim/assets/js/crew-rig.js");
const { bindCrewRig } = await import("../mini-sim/first-planet/src/game/island/rig.ts");
const mocap = await import("../mini-sim/first-planet/src/game/bboy/mocap.ts").catch(() => ({}));
const clip = JSON.parse(readFileSync(new URL("mini-sim/assets/breakdance/moves/99.clip.json", ROOT), "utf8"));

/** Heights of the body's parts in the scene: feet, hands, the head, the lowest point. */
function heights(root) {
  root.updateMatrixWorld(true);
  const ys = { feet: [], hands: [], head: [], low: Infinity };
  root.traverse((o) => {
    if (!o.isMesh) return;
    const box = new THREE.Box3().setFromObject(o);
    const y = box.getCenter(new THREE.Vector3()).y;
    ys.low = Math.min(ys.low, box.min.y);
    if (/(^|_)(boot|paw|foot|shin|lower_leg|trouser)(_|$)/.test(o.name)) ys.feet.push(y);
    else if (/(^|_)(glove|hand|fist|wrist)(_|$)/.test(o.name)) ys.hands.push(y);
    else if (/(^|_)(head|helmet|face|hood)(_|$)/.test(o.name)) ys.head.push(y);
  });
  const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length;
  return { feet: mean(ys.feet), hand: Math.min(...ys.hands), head: mean(ys.head), low: ys.low };
}

/** World y of the middle of the hip pivots (the pelvis). */
function hipCentre(root) {
  root.updateMatrixWorld(true);
  const ys = [];
  root.traverse((o) => { if (o.name === "bcm_rig_pivot" && o.parent === root && o.children.some((c) => c.name === "bcm_rig_pivot")) ys.push(o.getWorldPosition(new THREE.Vector3()).y); });
  return ys.reduce((a, b) => a + b, 0) / ys.length;
}
/** The highest top among the parts `keep` accepts by name. */
function tallest(root, keep) {
  let best = { name: "", y: -Infinity };
  root.traverse((o) => {
    if (!o.isMesh || !keep(o.name)) return;
    // A part riding a leg pivot (a pocket on a thigh) is a leg: with the legs up it is rightly over the hips.
    for (let p = o.parent; p && p !== root; p = p.parent) if (p.name === "bcm_rig_pivot") return;
    const y = new THREE.Box3().setFromObject(o).max.y;
    if (y > best.y) best = { name: o.name, y };
  });
  return best;
}

for (const path of MODELS) {
  const name = path.split("/").pop();
  test(`${name}: in the 99 the body stands on a hand, feet up; at the end of the take it stands on its feet`, () => {
    const body = buildBody(path);
    const rig = bindCrewRig(body, name);
    const dance = mocap.bindCrewDance?.(body, rig.joints ?? [], clip);
    const stand = heights(body);
    assert.ok(stand.feet < stand.head, "the control fails: the model does not stand upright at rest");

    dance?.setTime(5.7);
    const inverted = heights(body);
    assert.ok(inverted.feet > inverted.head + 0.5, `at 5.7 s of the 99 the feet are not over the head: feet ${inverted.feet.toFixed(2)} m, head ${inverted.head.toFixed(2)} m`);
    assert.ok(inverted.hand < 0.35, `at 5.7 s no hand holds the floor: the lowest hand is at ${inverted.hand.toFixed(2)} m`);
    assert.ok(inverted.low > -0.3, `the body sinks into the floor: lowest point ${inverted.low.toFixed(2)} m`);

    // Owner 06.12.2026 on the bear (Profound): "голова на жопе вторая появилась". A skirt is one rigid block from the
    // waist to the knees; upside down it stood up between the spread legs like a second body. Cloth below the waist
    // falls to the waist when the body is upside down: no part that is not a leg may rise far over the hips.
    const hipsY = hipCentre(body);
    const over = tallest(body, (n) => !/(^|_)(leg|thigh|shin|knee|boot|paw|foot|trouser|lower_leg)(_|$)/.test(n));
    assert.ok(over.y < hipsY + 0.25, `at 5.7 s ${over.name} stands ${(over.y - hipsY).toFixed(2)} m over the hips of an upside-down body`);

    dance?.setTime(9.6);
    const end = heights(body);
    assert.ok(end.feet < end.head - 0.5, `at the end of the take the body does not stand: feet ${end.feet.toFixed(2)} m, head ${end.head.toFixed(2)} m`);

    dance?.stop();
    const back = heights(body);
    assert.ok(Math.abs(back.head - stand.head) < 0.01, "stop() does not give the body back to its rest pose");
  });
}

test("the clip is light and in the layout bboy/mocap.ts reads", () => {
  assert.equal(clip.fps, 30);
  assert.ok(clip.frames.length >= 290, `the clip holds ${clip.frames.length} frames, not the 10 s take`);
  assert.equal(clip.version, 3);
  for (const f of clip.frames) assert.equal(f.length, 37);
  assert.ok(readFileSync(new URL("mini-sim/assets/breakdance/moves/99.clip.json", ROOT)).length < 100000, "the clip is heavy");
});


// BUG-082: compare normalized directions, treating q and -q as the same rotation.
function angle(a, b, quaternion = false) {
  const dot = a.reduce((s, x, i) => s + x * b[i], 0) / Math.hypot(...a) / Math.hypot(...b);
  return Math.acos(Math.min(1, Math.max(-1, quaternion ? Math.abs(dot) : dot))) * 180 / Math.PI * (quaternion ? 2 : 1);
}
const slots = [3, 7, 10, 13, 16, 19, 22, 25, 28, 31, 34];
const sample = (frame, slot) => frame.slice(slot, slot + (slot === 3 ? 4 : 3));
test("BUG-082: no isolated angular jump over 60 degrees with neighbours under 30", () => {
  const bad = [];
  for (let i = 1; i < clip.frames.length - 1; i++) for (const slot of slots) {
    const a = sample(clip.frames[i-1], slot), b = sample(clip.frames[i], slot), c = sample(clip.frames[i+1], slot);
    if (Math.max(angle(a,b,slot===3),angle(b,c,slot===3)) > 60 && angle(a,c,slot===3) < 30) bad.push([i,slot]);
  }
  assert.deepEqual(bad, []);
});
test("BUG-082: no half-turn discontinuity of the torso at 1.97 s or elsewhere", () => {
  const bodySteps = clip.frames.slice(1).map((f,i) => angle(sample(clip.frames[i],3),sample(f,3),true));
  assert.ok(Math.max(...bodySteps) <= 60, "max torso step " + Math.max(...bodySteps).toFixed(2));
  assert.equal(clip.frames.length,302); assert.equal(clip.fps,30);
});
test("BUG-082: knee flexion distribution stays within five degrees of the source", () => {
  for (const [slot, expected] of [[13,[40.32,90.17,135.76]],[16,[39.77,96.03,131.75]]]) {
    const values = clip.frames.map(f => angle(sample(f,slot),sample(f,slot+6))).sort((a,b)=>a-b);
    const stats = [values[Math.floor(values.length*.5)],values[Math.floor(values.length*.9)],values.at(-1)];
    stats.forEach((v,i)=>assert.ok(Math.abs(v-expected[i])<=5, "knee slot "+slot+" "+stats.join(",")));
  }
});

test("BUG-082: repaired 99 has no >60 degree step, unchanged timebase and unit directions", () => {
  assert.equal(clip.version,3);
  assert.equal(clip.frames.length,302);
  assert.equal(clip.fps,30);
  const angles=[];
  for(let i=1;i<clip.frames.length;i++) for(const slot of slots) {
    const v=sample(clip.frames[i],slot);
    assert.ok(Math.abs(Math.hypot(...v)-1)<.001);
    angles.push(angle(sample(clip.frames[i-1],slot),v,slot===3));
  }
  assert.ok(Math.max(...angles)<=60,"max step "+Math.max(...angles));
});


// IDEA-080 step 2: real GLB hierarchy and actual geometry, not a synthetic rig.
const { GLTFLoader } = await import(pathToFileURL(fromPlanet.resolve("three/addons/loaders/GLTFLoader.js")).href);
async function loadJointed(path) {
  const bytes = readFileSync(new URL("mini-sim/assets/mesh/" + path.replace("_prototype.glb","_prototype_jointed.glb"), ROOT));
  const ab = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const body = (await new GLTFLoader().parseAsync(ab, "")).scene;
  body.rotation.y = Math.PI;
  body.updateMatrixWorld(true);
  return body;
}
const worldPoint = joint => joint.pivot.getWorldPosition(new THREE.Vector3());
const segmentAngle = (a,b,c) => worldPoint(b).sub(worldPoint(a)).angleTo(worldPoint(c).sub(worldPoint(b))) * 180 / Math.PI;
const byKind = (rig,kind,side) => rig.joints.find(j=>j.kind===kind&&j.side===side);
for (const model of MODELS) {
  test("IDEA-080: actual jointed "+model+" bends elbow and knee, preserving rest geometry", async () => {
    const body = await loadJointed(model);
    const old = new Map();
    body.traverse(o=>{if(o.isMesh)old.set(o,o.matrixWorld.clone());});
    const rawShoulder = body.getObjectByName("upper_arm_R").getWorldPosition(new THREE.Vector3());
    const rig = bindCrewRig(body, model);
    body.updateMatrixWorld(true);
    for (const [mesh, mat] of old) assert.ok(mesh.matrixWorld.elements.every((v,i)=>Math.abs(v-mat.elements[i])<1e-5), "rest geometry moved: "+mesh.name);
    for (const side of [-1,1]) {
      for (const kind of ["hip","knee","foot","arm","elbow","wrist"]) assert.ok(byKind(rig,kind,side),"missing actual "+kind+" "+side);
    }
    const shoulder = byKind(rig,"arm",-1);
    assert.ok(worldPoint(shoulder).y < rawShoulder.y-.001, "shoulder remains at top edge");
    const dance = mocap.bindCrewDance(body,rig.joints,clip);
    let bent=0,maxKnee=0;
    for(let i=0;i<clip.frames.length;i++){
      dance.setTime(i/clip.fps);body.updateMatrixWorld(true);
      if(segmentAngle(shoulder,byKind(rig,"elbow",-1),byKind(rig,"wrist",-1))>45)bent++;
      maxKnee=Math.max(maxKnee,segmentAngle(byKind(rig,"hip",-1),byKind(rig,"knee",-1),byKind(rig,"foot",-1)));
    }
    assert.ok(bent>=150,"right elbow >45 degrees in "+bent+"/302 frames");
    assert.ok(maxKnee>90,"maximum actual knee flexion "+maxKnee);
  });
}

test("IDEA-080: extended clip reproduces actual BVH arm directions, keeps old fields", async () => {
  const {withArmDirections} = await import("../tools/breakdance-lab/arm-directions.mjs");
  const {cleanClip} = await import("../tools/breakdance-lab/clean-clip.mjs");
  const raw = readFileSync(new URL("mini-sim/assets/breakdance/moves/99.bvh", ROOT), "utf8");
  const derived = withArmDirections(clip,raw);
  const right = derived.frames.filter(f=>angle(f.slice(28,31),f.slice(34,37))>45).length;
  assert.equal(right,159,"source right elbow count");
  const reproduced = cleanClip(derived).clip;
  assert.deepEqual(reproduced.frames,clip.frames);
  assert.ok(clip.frames.filter(f=>angle(f.slice(28,31),f.slice(34,37))>45).length>=150);
});

test("IDEA-080: legacy 25-field clips still pose legacy Crew identically", () => {
  const original = buildBody(MODELS[0]), extended = buildBody(MODELS[0]);
  const a = bindCrewRig(original, MODELS[0]), b = bindCrewRig(extended, MODELS[0]);
  const v1 = {...clip,version:1,frames:clip.frames.map(f=>f.slice(0,25))};
  const d1 = mocap.bindCrewDance(original,a.joints,v1), d3 = mocap.bindCrewDance(extended,b.joints,clip);
  for(const t of [.4,1.97,5.7,9.6]){
    d1.setTime(t);d3.setTime(t);
    assert.ok(original.position.distanceTo(extended.position)<1e-8);
    assert.ok(original.quaternion.angleTo(extended.quaternion)<1e-6);
    a.joints.forEach((j,i)=>assert.ok(j.pivot.quaternion.angleTo(b.joints[i].pivot.quaternion)<1e-6));
  }
});

test("IDEA-080: bow flexes actual jointed upper body, feet stay in place and 99 remains compatible",async()=>{
  const {bowFlex,BOW_SECONDS}=await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
  assert.equal(bowFlex(0),0);assert.equal(bowFlex(BOW_SECONDS),0);
  assert.ok(bowFlex(.725)>.45);
  for(const model of MODELS){
    const body=await loadJointed(model);body.rotation.y=0;
    const rig=bindCrewRig(body,model);body.updateMatrixWorld(true);
    const foot=byKind(rig,"foot",-1), shoulder=byKind(rig,"arm",-1);
    const feet=worldPoint(foot), arm=worldPoint(shoulder);
    rig.setBow(bowFlex(.725));body.updateMatrixWorld(true);
    assert.ok(Math.abs(rig.bowAngle())>.45,model);
    assert.ok(worldPoint(foot).distanceTo(feet)<1e-6,model+" foot moved");
    assert.ok(worldPoint(shoulder).distanceTo(arm)>.02,model+" shoulder did not bow");
    rig.setBow(0);body.updateMatrixWorld(true);
    assert.ok(worldPoint(shoulder).distanceTo(arm)<1e-5,model+" shoulder failed to restore");
    const dance=mocap.bindCrewDance(body,rig.joints,clip);dance.setTime(5.7);
    assert.ok(segmentAngle(shoulder,byKind(rig,"elbow",-1),byKind(rig,"wrist",-1))>0);
  }
});
