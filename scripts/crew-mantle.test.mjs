// BUG-118 (owner 26.12.2026): "Видел подтягивание… но анимации к нему нету".
// The game's own ledge step and figure code: the hands stay on the lip, the elbows bend, a knee goes onto
// the slab, the pilot stands up, and nothing of it is left afterwards.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../mini-sim/assets/js/" + p, import.meta.url), "utf8");
const context2d = new Proxy({}, { get: (o, k) => k in o ? o[k] : k === "createLinearGradient" ? () => ({ addColorStop() {} }) : k === "getImageData" ? () => { throw new Error("no pixels"); } : () => {}, set: (o, k, v) => (o[k] = v, true) });
const canvas = () => ({ width: 1, height: 1, getContext: () => context2d });
const ctx = vm.createContext({ console, Math, Number, document: { createElement: canvas } });
ctx.window = ctx;
vm.runInContext(read("crew-rig.js"), ctx);
vm.runInContext(read("crew-core.js"), ctx);
const C = ctx.BCMCrewCore;

class V { set(x, y, z) { Object.assign(this, { x, y, z }); } }
class Color { setStyle() {} multiplyScalar() {} }
const THREE = {
  SpriteMaterial: class { constructor(o) { Object.assign(this, { map: null, rotation: 0, color: new Color() }, o); } },
  Sprite: class { constructor(m) { Object.assign(this, { material: m, position: new V(), scale: new V(), center: new V(), visible: true, renderOrder: 0, userData: {} }); } },
  CanvasTexture: class { constructor(image) { Object.assign(this, { image, userData: {}, repeat: {}, offset: {} }); } }
};
const tex = () => ({ image: { width: 200, height: 400, getContext: () => context2d }, repeat: {}, offset: {}, userData: {} });
function art(split) {
  const t = tex();
  t.userData = { bcmCutoutReady: true, bcmLegParts: split
    ? { image: t.image, splittable: true, shinTop: .7, bodyTexture: tex(), shinTextures: [tex(), tex()], shinWidths: [.5, .5], shinCenters: [-.25, .25], shinHeight: .3, arms: null }
    : { image: t.image, splittable: false, arms: null } };
  return t;
}
const tip = (l) => ({ x: l.position.x + Math.sin(l.material.rotation) * l.scale.y, y: l.position.y - Math.cos(l.material.rotation) * l.scale.y });

// round: the wall of Tower, where x is not the coordinate along the wall.
function climb({ dir = 1, split = true, round = false, species = "Human", seconds = 1.6 } = {}) {
  const top = 5, edge = 3, scale = C.crewSize(species), d = C.crewBodyDimensions(scale), dt = 1 / 60;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial()), legs = C.createCrewLegs(THREE, null, 5), texture = art(split);
  const p = { x: edge - dir * d.hangOffset, y: top - d.hangDrop, vy: -2, facing: dir, grounded: false, hang: null, bodyScale: scale };
  const frames = [];
  for (let t = 0; t < seconds; t += dt) {
    const step = C.crewLedgeStep(p, { dir }, () => ({ top, edgeX: edge }), dt);
    if (step) Object.assign(p, step, { hang: step.hang });
    const shift = round ? 100 : 0;
    const pose = C.applyCrewFigure(THREE, sprite, legs, { crew: { species }, facing: dir, hanging: !!p.hang, grip: p.hang, climbing: !!p.hang?.pulling, moving: false, grounded: p.grounded, vy: p.vy, index: 0 }, dt,
      { texture, height: 1.78, feetY: p.y, place: (along, y) => ({ x: p.x + along + shift, y, z: 0, ...(round ? { along: p.x + along } : {}) }) });
    const arms = legs.filter((l) => l.userData.bcmMantle);
    frames.push({ t, hang: p.hang, pose, arms: arms.map((l) => ({ visible: l.visible, rotation: l.material.rotation })), hands: [arms[1], arms[3]].map((l) => { const h = tip(l); return { x: h.x - shift, y: h.y }; }),
      feet: sprite.position.y, feetGoal: p.y, lean: sprite.material.rotation, shins: legs.slice(0, 2).map((l) => ({ visible: l.visible, ...tip(l) })) });
  }
  return { frames, legs, top, edge, sprite };
}

for (const species of ["Human", "Profound Punaab", "Sogmian", "Mierese"]) for (const dir of [1, -1]) {
  test(`${species}, ${dir > 0 ? "right" : "left"}: both hands hold the lip from the grip until the chest is over it`, () => {
    const { frames, top, edge } = climb({ dir, species });
    const held = frames.filter((f) => f.t > .1 && f.hang && !(f.hang.progress > .5));
    assert.ok(held.length > 20);
    for (const f of held) for (const h of f.hands) {
      assert.ok(Math.abs(h.y - top) < .06 && (h.x - edge) * dir > -.02 && (h.x - edge) * dir < .3, `hand at ${h.x.toFixed(2)}, ${h.y.toFixed(2)} at ${f.t.toFixed(2)} s`);
    }
  });
}

test("the elbows bend as the body rises, and the body tips over the edge", () => {
  const { frames } = climb();
  const bend = (f) => Math.abs(f.arms[1].rotation - f.arms[0].rotation);
  const pulled = frames.filter((f) => f.hang?.pulling).map(bend);
  assert.ok(Math.max(...pulled) - Math.min(...pulled) > .5, "the elbow does not move");
  assert.ok(Math.min(...frames.map((f) => f.lean)) < -.35, "the body stays upright like a man in a lift");
});

test("one knee goes onto the slab first, then the pilot stands with nothing left over", () => {
  const { frames, legs, top } = climb();
  const over = frames.filter((f) => f.hang?.progress > .9);
  assert.ok(over.length && over.every((f) => Math.abs(f.shins[0].y - f.shins[1].y) > .1 || Math.abs(f.shins[0].x - f.shins[1].x) > .4), "the legs stay together");
  const last = frames.at(-1);
  assert.equal(last.pose.mantle, null);
  assert.ok(legs.filter((l) => l.userData.bcmMantle).every((l) => !l.visible), "extra arms remain on a standing pilot");
  assert.ok(Math.abs(last.feet - top) < .05, "the drawn feet are not on the slab");
});

test("the picture never jumps: no frame moves the feet more than 0.2 m", () => {
  for (const split of [true, false]) {
    const { frames } = climb({ split });
    for (let i = 1; i < frames.length; i++) assert.ok(Math.abs(frames[i].feet - frames[i - 1].feet) < .2, `split=${split}, ${frames[i].t.toFixed(2)} s: ${(frames[i].feet - frames[i - 1].feet).toFixed(2)}`);
  }
});

test("on the round wall of Tower the hands aim along the wall, not at the world x", () => {
  const flat = climb().frames, round = climb({ round: true }).frames;
  flat.forEach((f, i) => f.hands.forEach((h, k) => assert.ok(Math.abs(h.x - round[i].hands[k].x) < 1e-6 && Math.abs(h.y - round[i].hands[k].y) < 1e-6)));
});

test("letting go ends the pose at once; an arm never stretches", () => {
  const store = {}, actor = (hang, grounded) => ({ crew: { species: "Human" }, hanging: !!hang, grip: hang, grounded, vy: -1 });
  const hang = { top: 2, edgeX: 1, dir: 1, scale: 1, progress: 0 };
  assert.ok(C.crewSpritePose(actor(hang, false), 1 / 60, store).mantle);
  assert.equal(C.crewSpritePose(actor(null, false), 1 / 60, store).mantle, null);
  const far = C.crewArmBones({ x: 0, y: 0 }, { x: 9, y: 0 }, .3, .4, 1);
  assert.ok(Math.hypot(far.hand.x, far.hand.y) <= .7);
});

test("the stand-in figure of a guest without a Crew has hands on the lip too", () => {
  const plain = tex(), sprite = new THREE.Sprite(new THREE.SpriteMaterial()), legs = C.createCrewLegs(THREE, null, 5);
  const hang = { top: 5, edgeX: 3, dir: 1, scale: 1, progress: 0 };
  for (let i = 0; i < 12; i++) C.applyCrewFigure(THREE, sprite, legs, { crew: {}, hanging: true, grip: hang, grounded: false, vy: 0 }, 1 / 60,
    { texture: plain, height: 1.78, feetY: 3.76, place: (along, y) => ({ x: 2.66 + along, y, z: 0 }) });
  const arms = legs.filter((l) => l.userData.bcmMantle);
  assert.equal(arms.filter((l) => l.visible).length, 4);
  for (const l of [arms[1], arms[3]]) assert.ok(Math.abs(tip(l).y - 5) < .06, "the hand misses the lip");
});
