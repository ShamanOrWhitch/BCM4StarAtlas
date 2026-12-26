// IDEA-157, step 5: the works of the hold are poses with a tool; the hand reaches the place, the sitter's shins stay on the floor.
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
vm.runInContext(read("hold-life.js"), ctx);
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

const L = ctx.BCMHoldLife, KINDS = ["food", "cook", "water", "plant", "harvest", "clean", "mend", "unclog", "heal"];
function draw(work, { species = "Human", split = true, facing = 1 } = {}) {
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial()), legs = C.createCrewLegs(THREE, null, 17), texture = art(split);
  const show = (w) => C.applyCrewFigure(THREE, sprite, legs, { crew: { species }, facing, moving: false, grounded: true, speed: 0, vy: 0, work: w }, 0,
    { texture, height: 1.42, feetY: w?.raise || 0, floorY: 0, place: (x, y) => ({ x, y, z: 0 }) });
  show(work); return { sprite, legs, show, hand: sprite.userData.bcmWorkHand };
}

test("every work has a pose; walking, resting and idling have none", () => {
  for (const doing of KINDS) for (const high of [true, false]) { const p = L.pose({ doing, high, moving: false }, 0.1, 1.42); assert.ok(p?.hand, doing); }
  for (const doing of ["walk", "idle", "rest", "toilet", "wait"]) assert.equal(L.pose({ doing, moving: false }, 1, 1.42), null);
  assert.equal(L.pose({ doing: "food", moving: true }, 1, 1.42), null);
});

test("tall and short, the hand comes to the work: at most 12 cm short of it", () => {
  for (const species of ["Human", "Profound Punaab", "Sogmian"]) for (const doing of ["food", "cook", "water", "plant", "harvest", "clean"]) for (let t = 0; t < 3; t += 0.1) {
    const p = L.pose({ doing, moving: false }, t, 1.42 * C.crewSize(species)), { hand } = draw(p, { species });
    assert.ok(Math.hypot(hand.x - p.hand.x, hand.y - p.hand.y) < 0.12, `${species} ${doing} ${t.toFixed(1)}: ${hand.x.toFixed(2)}, ${hand.y.toFixed(2)} for ${p.hand.x.toFixed(2)}, ${p.hand.y.toFixed(2)}`);
  }
});

test("sitting lowers the body and leaves the shins on the floor; to the left everything is mirrored", () => {
  const up = draw(null), down = draw({ sit: 1, lean: 0, hand: { x: 0.3, y: 0.7 } });
  assert.ok(up.sprite.position.y - down.sprite.position.y > 0.2);
  up.legs.slice(0, 2).forEach((l, i) => assert.ok(Math.abs(l.position.y - down.legs[i].position.y) < 1e-6));
  const left = draw({ sit: 1, lean: 0.1, hand: { x: 0.3, y: 0.7 } }, { facing: -1 }), right = draw({ sit: 1, lean: 0.1, hand: { x: 0.3, y: 0.7 } });
  assert.ok(Math.abs(left.hand.x + right.hand.x) < 1e-6 && Math.abs(left.hand.y - right.hand.y) < 1e-6 && Math.abs(left.sprite.material.rotation + right.sprite.material.rotation) < 1e-6);
});

test("when the work is over the drawn arms are gone and the figure stands as before", () => {
  const before = draw(null), after = draw(L.pose({ doing: "food", moving: false }, 0, 1.42)); after.show(null);
  assert.ok(after.legs.filter((l) => l.userData.bcmMantle).every((l) => !l.visible)); assert.equal(after.sprite.userData.bcmWorkHand, null);
  assert.equal(after.sprite.position.y, before.sprite.position.y);
  let now = L.ease(null, L.pose({ doing: "food", moving: false }, 0, 0.68), 1); assert.ok(now.sit > 0.99 && now.raise > 0.2);
  assert.equal(L.ease(now, null, 0.02).hand, null); for (let i = 0; i < 40; i += 1) now = L.ease(now, null, 0.02); assert.equal(now, null);
});
