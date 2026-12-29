// BUG-032: a 3D pilot climbs with the arms. The game's own ledge step moves the body, Crew Core sets the joints:
// both wrists stay on the lip, the arms bend, nothing goes through the slab, the pilot ends in the walk without a jump.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "../mini-sim/assets/js/crew-solid.js";

const ctx = vm.createContext({ console, Math, Number });
ctx.window = ctx;
for (const f of ["crew-rig.js", "crew-core.js"]) vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8"), ctx);
const C = ctx.BCMCrewCore, { BODIES } = globalThis.BCMCrewSolid;

class V { constructor(x, y, z) { this.set(x, y, z); } set(x, y, z) { Object.assign(this, { x, y, z }); } clone() { return new V(this.x, this.y, this.z); } }
// The joints of the drawn bodies, where build() puts them (1.8 high, the soles at 0). Crew Solid's own tests check the solids.
function figure(kind) {
  const B = BODIES[kind], J = {}, node = (n, p, up) => { J[n] = { name: n, up, at: p, position: new V(...p.map((v, i) => v - (up ? up.at[i] : 0))), rotation: { x: 0, y: 0, z: 0 } }; return J[n]; };
  const ys = [B.R.toe, B.L.toe, B.R.an, B.L.an].map((p) => p[1]), low = Math.max(...ys) + B.r[3] * .5, top = B.head[1] - B.r[0], k = 1.8 / (low - top), P = (p, z = 0) => [(p[0] - B.head[0]) / 100 * 80 * k, (low - p[1]) * k, z];
  node("torso", [0, (P(B.R.hip)[1] + P(B.L.hip)[1]) / 2, 0]); node("head", P([B.head[0], B.chin]));
  for (const S of ["R", "L"]) {
    const q = B[S], t = node("thigh_" + S, P(q.hip)), s = node("shin_" + S, P(q.kn), t); node("foot_" + S, P(q.an), s);
    const u = node("upper_arm_" + S, P(q.sh)), f = node("forearm_" + S, P(q.el), u); node("hand_" + S, P(q.wr, .04), f);
  }
  return J;
}
// Side-on: (forward, up) of a joint in the figure.
function where(node) {
  let z = 0, y = 0;
  for (let n = node; n; n = n.up) {
    const own = n === node ? 0 : n.rotation.x, a = y * Math.cos(own) - z * Math.sin(own), b = y * Math.sin(own) + z * Math.cos(own);
    y = a + n.position.y; z = b + n.position.z;
  }
  return { z, y };
}

function climb(kind, species, dir, drawn = 1.78) {
  const top = 5, edge = 3, dt = 1 / 60, size = C.crewSize(species), scale = size * drawn / 1.78, d = C.crewBodyDimensions(scale), k = drawn * size / 1.8;
  const joints = figure(kind), body = { model: { position: new V(0, 0, 0), scale: { y: k, z: k } }, joints }, rest = Object.fromEntries(Object.entries(joints).map(([n, j]) => [n, j.position.clone()]));
  const p = { x: edge - dir * d.hangOffset, y: top - d.hangDrop, vy: -2, facing: dir, grounded: false, hang: null, bodyScale: scale }, frames = [];
  for (let n = 0; n < 110; n++) {
    const step = C.crewLedgeStep(p, { dir }, () => ({ top, edgeX: edge }), dt);
    if (step) Object.assign(p, step, { hang: step.hang });
    // The walk of a standing pilot, as the levels set it first.
    for (const [name, j] of Object.entries(joints)) j.rotation.x = /forearm/.test(name) ? -.18 : name === "torso" || name === "head" ? j.rotation.x : 0;
    const m = C.mantleCrewSolid(body, { hang: p.hang, grounded: p.grounded, along: p.x, y: p.y }, dt), y = m ? m.y : p.y;
    const at = (name) => { const q = where(joints[name]); return { along: (p.x + dir * q.z * k - edge) * dir, up: y + q.y * k - top }; };
    frames.push({ n, m, hang: p.hang && { ...p.hang }, y, k, along: (p.x - edge) * dir, hands: ["hand_R", "hand_L"].map(at), knees: ["shin_R", "shin_L"].map(at), ankles: ["foot_R", "foot_L"].map(at), hips: at("thigh_R"),
      bend: joints.forearm_R.rotation.x, turns: Object.values(joints).map((j) => j.rotation.x) });
  }
  return { frames, joints, rest, body, k };
}

for (const [kind, species] of [["human female", "Human"], ["human male", "Human"], ["high male", "High Punaab"], ["profound male", "Profound Punaab"], ["sogmian male", "Sogmian"], ["mierese male", "Mierese"], ["ustur 1", "Ustur"], ["ustur 2", "Ustur"]])
  for (const [dir, drawn] of [[1, 1.78], [-1, 1.78], [1, 2.15]]) test(`${kind}, ${dir > 0 ? "right" : "left"}, ${drawn} m: hands, knees and feet of the pull-up`, () => {
    const { frames, joints, rest, k } = climb(kind, species, dir, drawn), hung = frames.filter((f) => f.hang), done = frames.at(-1);
    assert.ok(hung.length > 40 && !done.hang);
    for (const f of hung.filter((q) => q.n > 6 && q.hang.progress < .34)) for (const h of f.hands) assert.ok(Math.hypot(h.along, h.up) < .05, `${f.n}: the wrist is on the lip: ${h.along.toFixed(2)}, ${h.up.toFixed(2)}`);
    const bends = hung.filter((f) => f.hang.progress < .6).map((f) => f.bend);
    assert.ok(Math.min(...bends) < Math.max(...bends) - .5, "the elbow bends as the body rises");
    for (const f of frames) for (const [what, list, room] of [["knee", f.knees, .02], ["ankle", f.ankles, .02]]) for (const q of list)
      assert.ok(!(q.along > .06 && q.up < room && q.up > -.3), `${f.n}: a ${what} is inside the slab: ${q.along.toFixed(2)}, ${q.up.toFixed(2)}`);
    assert.ok(frames.some((f) => f.hang?.progress > .9 && f.knees.some((q) => q.up < .2 * k) && f.ankles.some((q) => q.along > 0)), "a foot is on the slab and a knee goes down");
    for (let n = 9; n < frames.length; n++) {
      assert.ok(Math.abs(frames[n].hips.up - frames[n - 1].hips.up) < .085 * k, `${n}: the hips do not jump: ${frames[n - 1].hips.up.toFixed(2)} → ${frames[n].hips.up.toFixed(2)}`);
      frames[n].turns.forEach((a, i) => assert.ok(Math.abs(a - frames[n - 1].turns[i]) < .7, `${n}: ${Object.keys(joints)[i]} turns by ${(a - frames[n - 1].turns[i]).toFixed(2)}`));
    }
    assert.equal(done.m, null);
    for (const [name, j] of Object.entries(joints)) for (const a of ["x", "y", "z"]) assert.ok(Math.abs(j.position[a] - rest[name][a]) < 1e-9, name + " is back in its place");
  });

test("a pilot who lets go is in the common pose at once", () => {
  const joints = figure("human male"), body = { model: { position: new V(0, 0, 0), scale: { y: 1, z: 1 } }, joints }, hang = { top: 5, edgeX: 3, dir: 1, scale: 1, pulling: true, progress: .5 };
  assert.ok(C.mantleCrewSolid(body, { hang, grounded: false, along: 2.66, y: 4.4 }, .016));
  assert.equal(C.mantleCrewSolid(body, { hang: null, grounded: false, along: 2.5, y: 4.3 }, .016), null);
  assert.equal(joints.torso.rotation.x, 0);
});
