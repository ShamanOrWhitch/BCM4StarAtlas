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
  for (const f of clip.frames) assert.equal(f.length, 25);
  assert.ok(readFileSync(new URL("mini-sim/assets/breakdance/moves/99.clip.json", ROOT)).length < 100000, "the clip is heavy");
});
