// BUG-105: what the pilot reads in a small Ring room: the caption, the pendulum blade, the jump button, the message.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (p) => readFileSync(new URL("../mini-sim/assets/" + p, import.meta.url), "utf8");
const ring = read("js/ring-platformer.js");
const cut = (from, to) => { const a = ring.indexOf(from), b = ring.indexOf(to, a); assert.ok(a >= 0 && b > a, from); return ring.slice(a, b); };

test("a room caption always fits its box and uses the largest letters that do", () => {
  const fit = new Function(cut("function fitRingCaption(", "// Comic sound words") + "; return fitRingCaption;")();
  for (const wide of [0.45, 0.62, 0.8]) for (const text of ["МОСТ", "МЕЛЬНИЦА · РЕШЁТКА · ЯЩИКИ", "ПРОПАСТЬ · ТОЛЬКО ДЖЕТПАК"]) {
    const ctx = { font: "", measureText(t) { return { width: t.length * wide * Number(/(\d+)px/.exec(this.font)[1]) }; } };
    const size = fit(ctx, text, 464);
    assert.ok(ctx.measureText(text).width <= 464, text + " is cut at " + size);
    assert.ok(size === 44 || text.length * wide * (size + 2) > 464, text + " is smaller than it needs to be");
  }
  assert.match(cut("// Comic caption", "function fitRingCaption("), /fitRingCaption\(ctx, text, 464\)/);
});

test("the pendulum blade needs no lamp to be seen and its teeth end at the hit radius", () => {
  const look = cut("// Pendulum: a round blade", "// Gate: bars");
  assert.doesNotMatch(look, /jawMat/, "the pendulum still takes the jaws' lit metal");
  assert.equal((look.match(/new THREE\.MeshBasicMaterial/g) || []).length, 4);
  assert.match(look, /t\.radius \* \(i % 2 \? 0\.8 : 1\)/);
  for (const key of ["pendulumRodMat", "pendulumEdgeMat", "pendulumSteelMat", "pendulumWarnMat"])
    assert.match(ring, new RegExp('for\\(const key of \\[[^\\]]*"' + key + '"'), key + " is never disposed");
});

test("the asteroid's exit button is hidden while the Ring or its entry is on the screen", () => {
  const css = read("css/mini-sim.css");
  for (const id of ["platformer", "transition"])
    assert.match(css, new RegExp("body:has\\(#bcm-ring-" + id + "\\) \\.bcm-mini-sim \\.bcm-warp-exit[^{}]*\\{ display: none !important; \\}"));
});

test("the ship's gear, its panel and the crystal are hidden in the Ring and marked for it by the host", () => {
  const css = read("css/mini-sim.css");
  for (const id of ["platformer", "transition"])
    assert.match(css, new RegExp("body:has\\(#bcm-ring-" + id + "\\) :is\\(\\[data-ship-panel-toggle\\],\\[data-ship-panel\\],\\.bcm-mini-sim-crystal-main\\)[^{}]*\\{ display: none !important; \\}"));
  const host = read("js/mini-sim.js");
  assert.match(host, /toggle\.setAttribute\("data-ship-panel-toggle", ""\)/);
  assert.match(host, /element\.setAttribute\("data-ship-panel", ""\)/);
  assert.match(readFileSync(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8"), /class="bcm-mini-sim-crystal bcm-mini-sim-crystal-main"/);
});

test("the jump button has a wider column than the arrows; a wide screen keeps the message off the room", () => {
  assert.match(ring, /grid-template-columns:46px 58px 46px/);
  assert.match(read("css/mini-sim.css"), /@media \(min-width:900px\)\{\s*body:has\(#bcm-ring-platformer\) \.bcm-comic-dialog-operator\{left:184px;right:322px/);
});

test("the pilot has a light rim that follows every part of the figure", () => {
  const drawn = [];
  const canvas = () => ({ width: 0, height: 0, getContext() {
    return { drawImage: (...a) => drawn.push(a), fillRect() {}, putImageData() {},
      getImageData: (x, y, w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) };
  } });
  const vec = () => ({ x: 0, y: 0, z: 0, set(x, y, z) { Object.assign(this, { x, y, z }); } });
  let disposed = 0;
  const THREE = {
    CanvasTexture: function (image) { Object.assign(this, { image, repeat: { x: 1 }, offset: { x: 0 }, dispose() { disposed += 1; } }); },
    SpriteMaterial: function (o) { Object.assign(this, o, { rotation: 0, dispose() {} }); },
    Sprite: function (material) { Object.assign(this, { material, center: vec(), scale: vec(), position: vec(), visible: true }); }
  };
  const inScene = new Set(), scene = { add: (o) => inScene.add(o), remove: (o) => inScene.delete(o) };
  const { update, dispose } = new Function("THREE", "scene", "document",
    cut("const RIM_FIGURE=", "function makePlayerSprite(") + "; return { update: updatePlayerRims, dispose: disposePlayerRims };")(THREE, scene, { createElement: canvas });
  const part = (w, h, cx, cy) => {
    const s = new THREE.Sprite({ map: { image: { width: w, height: h }, repeat: { x: -1 }, offset: { x: 1 } }, rotation: 0.3 });
    s.center.set(cx, cy); s.scale.set(w / 100, h / 100, 1); s.position.set(5, 2, 0.45);
    return s;
  };
  const player = { index: 0, rims: [], sprite: part(200, 384, 0.5, 0), legs: [part(80, 100, 0.5, 1), part(80, 100, 0.2, 1)], crewTexture: { image: { height: 384 } } };
  update(player);
  assert.equal(player.rims.length, 3);
  [player.sprite, ...player.legs].forEach((p, i) => {
    const rim = player.rims[i], margin = p.scale.y / (p.material.map.image.height / 2) * 5;
    assert.ok(rim.visible && rim.renderOrder < 8 && rim.position.z < p.position.z);
    assert.equal(rim.material.rotation, 0.3);
    assert.equal(rim.material.map.repeat.x, -1, "the rim is mirrored with the part");
    // The same margin on all four sides, measured from the shared pivot.
    const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, a + " vs " + b);
    near(rim.center.y * rim.scale.y - p.center.y * p.scale.y, margin);
    near((1 - rim.center.y) * rim.scale.y - (1 - p.center.y) * p.scale.y, margin);
    near(rim.center.x * rim.scale.x - p.center.x * p.scale.x, margin);
    near((1 - rim.center.x) * rim.scale.x - (1 - p.center.x) * p.scale.x, margin);
  });
  const work = drawn.length;
  player.sprite.visible = player.legs[0].visible = player.legs[1].visible = false;
  update(player);
  assert.ok(player.rims.every((rim) => !rim.visible), "the rim blinks with the pilot");
  assert.equal(drawn.length, work, "a rim is drawn once for a part, not every frame");
  dispose(player, true);
  assert.equal(disposed, 3); assert.equal(inScene.size, 0);
  assert.match(ring, /updatePlayerRims\(player\);\s*updateHeldWeapon\(player\);/);
  assert.match(ring, /visibleParts=players\.map\(player=>\[\.\.\.\(player\.rims\|\|\[\]\)/, "a pilot in another room keeps the rim on screen");
});
