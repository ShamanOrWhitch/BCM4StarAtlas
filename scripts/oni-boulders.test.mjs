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

// Owner 02.12.2026: "ты навырезал астероидов с медведями, они подходят к ближайшим локациям, можешь их туда добавить, а вот
// в дальние локации это не к месту … от 3 секций в любую сторону уже нет таких астероидов … простая текстура камня
// серого, к примеру, посмотри на тех листах — полно вариантов". The near locations are the test asteroids within 3
// sectors of ONI CSS: their graffiti boulders stand around the maze (nearLayout). Open sectors: no graffiti boulder;
// grey stone boulders (stone tiles of the sheets) and bare ones far out; growth boulders by kind.
test("graffiti boulders around the near asteroids, none in open sectors; grey stone far out", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  assert.equal(typeof S.nearLayout, "function", "the near asteroids have no graffiti boulders around them");
  let mazes = 0;
  for (let dx = -3; dx <= 3; dx += 1) for (let dy = -3; dy <= 3; dy += 1) {
    if (!dx && !dy) continue;
    const info = K.at(K.START.x + dx, K.START.y + dy);
    if (!info.maze) continue;
    mazes += 1;
    const near = S.nearLayout(info);
    const graffiti = near.filter((b) => b.boulder.set === "graffiti").length;
    assert.ok(graffiti >= 5, `[${dx}, ${dy}] from ONI CSS: ${graffiti} graffiti boulders around the asteroid`);
    for (const b of near) assert.ok(b.r >= 1.15 && b.r <= 2.2, "a boulder stands inside the maze or too far from it");
  }
  assert.ok(mazes >= 40, "the near ring has no test asteroids");
  const n = { graffiti: 0, stone: 0, bare: 0, far: 0, growthKinds: {} };
  for (let x = -50; x <= 50; x += 2) for (let y = -50; y <= 50; y += 2) {
    const info = K.at(x, y);
    if (info.maze) continue;
    const d = Math.max(Math.abs(x - K.START.x), Math.abs(y - K.START.y));
    for (const r of S.layout(info).rocks) {
      const set = r.boulder && r.boulder.set;
      if (set === "graffiti") n.graffiti += 1;
      if (d >= 10 && r.size >= 10) { n.far += 1; if (set === "stone") n.stone += 1; if (set === "bare") n.bare += 1; }
      if (set === "growth") n.growthKinds[info.kind] = (n.growthKinds[info.kind] || 0) + 1;
      if (r.boulder) assert.equal(r.paint, undefined, "a boulder also carries a stencil");
    }
  }
  assert.equal(n.graffiti, 0, `${n.graffiti} graffiti boulders in open sectors (4 and more sectors from ONI CSS)`);
  assert.ok(n.stone / n.far > 0.18, `far out only ${n.stone} of ${n.far} big rocks are grey stone boulders`);
  assert.ok(n.bare > 0, "no bare boulders far out");
  assert.ok((n.growthKinds.crystal || 0) > 0 && (n.growthKinds.nebula || 0) > 0, "no growth boulders in crystal fields or nebulae");
});

test("a boulder's rim lies on its picture's outline; its face's middle is the picture's middle", () => {
  const w = page();
  const S = w.BCMSectorSpace, A = w.BCMOniBoulderAtlas;
  assert.ok(A && A.graffiti && A.graffiti.items.length >= 12 && A.growth.items.length >= 8 && A.bare.items.length >= 6, "the boulders were not cut");
  assert.ok(A.stone && A.stone.items.length >= 6, "no grey stone tiles cut from the sheets");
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

test("T05: all nine library variants appear in real ONI maze seeds, but most original boulders remain", () => {
  const w=page(), K=w.BCMSectorKinds, S=w.BCMSectorSpace;
  const seen=new Set();
  for(let x=-3;x<=3;x++) for(let y=-3;y<=3;y++){
    const info=K.at(K.START.x+x,K.START.y+y);
    if(!info.maze)continue;
    const near=S.nearLayout(info), variants=near.filter(b=>b.libraryModel);
    assert.equal(variants.length,3);
    assert.ok(near.length-variants.length>=7);
    assert.equal(JSON.stringify(near),JSON.stringify(S.nearLayout(info)));
    for(const b of variants){
      assert.ok(b.libraryModel.startsWith("oni_asteroids/"));
      assert.equal(b.libraryModel.includes("boulder_"), b.boulder.set==="graffiti");
      seen.add(b.libraryModel);
      assert.ok(readFileSync(new URL("mini-sim/assets/mesh/"+b.libraryModel,ROOT)).length>0);
    }
  }
  assert.equal(seen.size,9);
  for(const r of S.layout(K.at(25,25)).rocks) assert.equal(r.libraryModel,undefined);
});
