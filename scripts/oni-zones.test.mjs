// Owner 01.12.2026: "туманность сама по себе интересная идея, что-то не хватает в этом и нужно больше разновидностей.
// G:\BCM4StarAtlas\art\oni-asteroids — чем дальше от onicss, тем меньше медведей и звёзд должно быть, но в целом тут
// много деталей именно для построения тех зон". The owner's sheets are cut into one atlas (tools/oni-asteroids/cut.mjs):
// the ONI stencils (bears, stars, stripes, claws) and the growths (crystal druses, glowing mushrooms, moss).
//   - the big rocks of an open sector carry ONI stencils, often next to ONI CSS and fewer the farther out, none far away;
//   - growths sit on rocks by the sector's kind (a crystal field grows crystals, a nebula and the Tufa glow with mushrooms);
//   - the nebula is clouds of several shapes and colours, each sector its own.
// Browser proof: scripts/oni-zones-probe.mjs.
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
  vm.runInContext(read("mini-sim/assets/js/sector-space.js"), ctx);
  return ctx;
}
const painted = (plan) => plan.rocks.filter((r) => r.paint != null).length;

// Owner 02.12.2026: "астероиды с медведями … подходят к ближайшим локациям … а вот в дальние локации это не к месту,
// скажем от 3 секций в любую сторону уже нет таких астероидов". Bears and stars only within 3 sectors of ONI CSS (the
// test asteroids there); every open sector (4 and more) has none.
test("ONI stencils only within 3 sectors of ONI CSS: no bear or star on any open sector's rock", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  assert.equal(typeof S.stencilChance, "function");
  for (let d = 0; d <= 3; d += 1) assert.ok(S.stencilChance(K.START.x + d, K.START.y - d) >= 0.5, `${d} sectors from ONI CSS the rocks are not painted`);
  for (const [dx, dy] of [[4, 0], [0, -4], [4, 4], [-6, 2], [12, 0]]) assert.equal(S.stencilChance(K.START.x + dx, K.START.y + dy), 0, `[${dx}, ${dy}] from ONI CSS still carries bears and stars`);
  let painted = 0, rocks = 0;
  for (let x = -50; x <= 50; x += 2) for (let y = -50; y <= 50; y += 2) {
    const info = K.at(x, y);
    if (info.maze) continue;
    for (const r of S.layout(info).rocks) { rocks += 1; if (r.paint != null) painted += 1; }
  }
  assert.ok(rocks > 1000);
  assert.equal(painted, 0, `${painted} rocks of open sectors carry ONI stencils`);
  const atlas = w.BCMOniZoneAtlas;
  assert.ok(atlas && atlas.decals.length >= 12, "the stencils were not cut from the owner's sheets");
});

test("growths by the kind of the field: crystals in a crystal field, glowing mushrooms in a nebula", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  const tally = {};
  for (let x = -40; x <= 40; x += 1) for (let y = -40; y <= 40; y += 3) {
    const info = K.at(x, y);
    if (info.maze) continue;
    const t = tally[info.kind] || (tally[info.kind] = { rocks: 0, crystal: 0, mushroom: 0, moss: 0 });
    for (const r of S.layout(info).rocks) { t.rocks += 1; if (r.growth) t[r.growth.kind] += 1; }
  }
  const share = (kind, g) => tally[kind] ? tally[kind][g] / tally[kind].rocks : 0;
  assert.ok(share("crystal", "crystal") > 0.25, `a crystal field grows crystals on ${share("crystal", "crystal")}`);
  assert.ok(share("nebula", "mushroom") > 0.15, `a nebula glows with mushrooms on ${share("nebula", "mushroom")}`);
  assert.ok(share("ice", "mushroom") < share("nebula", "mushroom"), "mushrooms grow on ice as on a nebula");
  const atlas = w.BCMOniZoneAtlas;
  for (const g of ["crystal", "mushroom", "moss"]) assert.ok(atlas.growths.some((it) => it[6] === g), `no ${g} cut from the sheets`);
});

test("the nebula is clouds of its own in every sector: shapes and colours differ, not one tint", () => {
  const w = page();
  const K = w.BCMSectorKinds, S = w.BCMSectorSpace;
  const sig = (plan) => JSON.stringify((plan.clouds || []).map((c) => [c.shape, c.color, Math.round(c.size)]));
  const seen = new Set(), shapes = new Set();
  let sectors = 0;
  for (let x = -30; x <= 30; x += 3) for (let y = -30; y <= 30; y += 3) {
    const info = K.at(x, y);
    if (info.maze) continue;
    const plan = S.layout(info);
    assert.ok(plan.clouds && plan.clouds.length >= 3 && plan.clouds.length <= 8, `[${x},${y}] has ${plan.clouds ? plan.clouds.length : 0} nebula clouds`);
    for (const c of plan.clouds) shapes.add(c.shape);
    seen.add(sig(plan));
    sectors += 1;
  }
  assert.ok(shapes.size >= 3, "the nebula clouds have one shape");
  assert.ok(seen.size >= sectors * 0.9, `only ${seen.size} different skies in ${sectors} sectors`);
});

test("the page loads the cut atlas before the open space", () => {
  const php = read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /'bcm-oni-zone-atlas', BCM_MINI_SIM_URL \. 'assets\/js\/oni-zone-atlas\.js'/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /oni-zone-atlas\.js/);
});
