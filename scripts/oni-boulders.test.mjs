// Owner 02.12.2026: "Да, глыбы" — the big painted boulders of the owner's ONI sheets (art/oni-asteroids a, c, d) as 3D
// rocks. There are no models for them: tools/oni-asteroids/boulders.mjs cuts each boulder with its outline (64 radii);
// the game raises a sphere to that outline, flattened in depth and roughened, and lays the picture on its face.
//   - graffiti boulders (bears, stars, stripes): next to ONI CSS, fewer farther out, none far away (as the stencils);
//   - growth boulders (crystals, mushrooms, moss) by the field's kind; bare boulders anywhere now and then;
//   - the shape: a point on the boulder's rim lies on the picture's outline, the face's middle is the picture's middle.
// Browser proof: scripts/oni-zones-probe.mjs (boulders near ONI CSS, none graffiti far away).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise, Float32Array });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/sector-kinds.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/oni-zone-atlas.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/oni-boulders-atlas.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/sector-space.js"), ctx);
  return ctx;
}

test("graffiti boulders next to ONI CSS, none far away; growth boulders by kind; bare ones anywhere", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  const n = { near: { graffiti: 0, rocks: 0 }, far: { graffiti: 0, bare: 0, rocks: 0 }, growthKinds: {} };
  for (let x = -50; x <= 50; x += 2) for (let y = -50; y <= 50; y += 2) {
    const info = K.at(x, y);
    if (info.maze) continue;
    const d = Math.hypot(x - K.START.x, y - K.START.y);
    for (const r of S.layout(info).rocks) {
      const set = r.boulder && r.boulder.set;
      if (d <= 9) { n.near.rocks += 1; if (set === "graffiti") n.near.graffiti += 1; }
      if (d >= 45) { n.far.rocks += 1; if (set === "graffiti") n.far.graffiti += 1; if (set === "bare") n.far.bare += 1; }
      if (set === "growth") n.growthKinds[info.kind] = (n.growthKinds[info.kind] || 0) + 1;
      if (r.boulder) assert.equal(r.paint, undefined, "a painted boulder also carries a stencil");
    }
  }
  assert.ok(n.near.graffiti > 0, "no graffiti boulder next to ONI CSS: the owner's painted boulders are not in the game");
  assert.ok(n.near.graffiti / n.near.rocks > 0.08, `next to ONI CSS ${n.near.graffiti} of ${n.near.rocks} rocks are graffiti boulders`);
  assert.equal(n.far.graffiti, 0, "graffiti boulders far from ONI CSS");
  assert.ok(n.far.bare > 0, "no bare boulders far out");
  assert.ok((n.growthKinds.crystal || 0) > 0 && (n.growthKinds.nebula || 0) > 0, "no growth boulders in crystal fields or nebulae");
  assert.ok(!n.growthKinds.ice || n.growthKinds.ice < (n.growthKinds.crystal || 0), "growth boulders as common on ice as in a crystal field");
});

test("a boulder's rim lies on its picture's outline; its face's middle is the picture's middle", () => {
  const w = page();
  const S = w.BCMSectorSpace, A = w.BCMOniBoulderAtlas;
  assert.ok(A && A.graffiti && A.graffiti.items.length >= 12 && A.growth.items.length >= 8 && A.bare.items.length >= 6, "the boulders were not cut");
  const item = A.graffiti.items[0];
  assert.equal(item.outline.length, 64);
  const mid = S.boulderPoint(item, 0, 0, 1);
  assert.ok(Math.abs(mid.u - 0.5) < 1e-6 && Math.abs(mid.v - 0.5) < 1e-6, "the face's middle is not the picture's middle");
  for (let k = 0; k < 64; k += 8) {
    const t = (k / 64) * Math.PI * 2;
    const p = S.boulderPoint(item, Math.cos(t), Math.sin(t), 0);
    const r = Math.hypot(p.ix, p.iy);
    assert.ok(Math.abs(r - item.outline[k]) < 0.02, `at ${k}/64 the rim is ${r.toFixed(3)}, the outline ${item.outline[k]}`);
    assert.ok(Math.abs(p.z) < 1e-6, "the rim is not on the face's plane");
  }
  const back = S.boulderPoint(item, 0, 0, -1);
  assert.ok(back.z < 0 && Math.abs(back.u - 0.5) < 1e-6, "the back is not the same picture");
});

test("the page loads the boulder atlas before the open space", () => {
  assert.match(read("mini-sim/bcm-mini-sim.php"), /'bcm-oni-boulders-atlas', BCM_MINI_SIM_URL \. 'assets\/js\/oni-boulders-atlas\.js'/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /oni-boulders-atlas\.js/);
});
