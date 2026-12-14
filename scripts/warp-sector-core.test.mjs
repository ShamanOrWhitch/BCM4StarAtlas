import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

await import("../mini-sim/assets/js/warp-sector-core.js");
await import("../mini-sim/assets/js/sector-kinds.js");
await import("../mini-sim/assets/js/memory-guard.js");
const Core = globalThis.BCMWarpSectorCore;
const Kinds = globalThis.BCMSectorKinds;
const Guard = globalThis.BCMMemoryGuard;
const home = Kinds.KINDS["test-asteroid"].warpRocks;
const far = Core.DEFAULT_CAMERA_FAR;
const point = (x, y = 0, z = 0) => ({ x, y, z });

function applyPlan(resident, position) {
  const plan = Core.planCells(resident, position, far);
  for (const key of plan.unload) resident.delete(key);
  for (const cell of plan.load) resident.set(cell.key, cell);
  return plan;
}

test("180 m world cells use signed floor on every axis", () => {
  assert.equal(Core.CELL_SIZE, 180);
  assert.deepEqual(Core.cellAt(point(-0.01, 180, -180)), point(-1, 1, -1));
  assert.deepEqual(Core.cellAt(point(179.999, -180.01, 540)), point(0, -2, 3));
});

test("a rock's position, rotation, size and model repeat by sector ID, cell and index", () => {
  const cell = point(-5, 2, 3);
  const seed = Core.hashSeed("sector-A");
  const rock = Core.rockForCell(seed, cell, 3, home);
  assert.deepEqual(rock, Core.rockForCell(Core.hashSeed("sector-A"), { ...cell }, 3, home));
  assert.notDeepEqual(rock, Core.rockForCell(Core.hashSeed("sector-B"), cell, 3, home));
  assert.notDeepEqual(rock, Core.rockForCell(seed, cell, 2, home));
  assert.notDeepEqual(rock, Core.rockForCell(seed, point(-5, 3, 3), 3, home));
  for (const axis of ["x", "y", "z"]) assert.ok(rock[axis] >= cell[axis] * 180 && rock[axis] < (cell[axis] + 1) * 180);
  for (const axis of ["rotationX", "rotationY", "rotationZ"]) assert.ok(rock[axis] >= 0 && rock[axis] < 2 * Math.PI);
  assert.ok(rock.radius >= home.size[0] && rock.radius <= home.size[1]);
  assert.ok(home.models.includes(rock.model));
});

test("admission uses the nearest point of the cube and retains it through the 60 m hysteresis band", () => {
  const cells = new Map();
  const key = "3:0:0";
  assert.equal(Core.cellDistanceSquared(point(80), 3, 0, 0), 460 ** 2);
  assert.equal(Core.cellDistanceSquared(point(80, -30, -40), 3, 0, 0), 460 ** 2 + 30 ** 2 + 40 ** 2);
  applyPlan(cells, point(80));
  assert.ok(!cells.has(key), "exactly far + 60 must wait");
  applyPlan(cells, point(80.001));
  assert.ok(cells.has(key));
  for (const x of [78, 82, 78, 82, 20]) applyPlan(cells, point(x));
  assert.ok(cells.has(key), "exactly far + 120 must stay");
  applyPlan(cells, point(19.999));
  assert.ok(!cells.has(key));
});

test("normal flight admits rocks beyond the radial draw cutoff in every direction", () => {
  const cells = new Map();
  const pos = point(-99, 17, 119);
  applyPlan(cells, pos);
  let births = 0;
  const travel = 2;
  const maxExtent = Math.max(...Object.values(Kinds.KINDS).map((kind) => kind.warpRocks.size[1]));
  for (let step = 0; step < 180; step += 1) {
    pos.x += travel;
    const plan = applyPlan(cells, pos);
    for (const cell of plan.load) {
      births += 1;
      const gap = Math.sqrt(Core.cellDistanceSquared(pos, cell.x, cell.y, cell.z));
      assert.ok(gap >= far + Core.LOAD_MARGIN - travel - 1e-9);
      assert.ok(gap - maxExtent > far, "no geometry from a new cell can be within the radial cutoff");
    }
  }
  assert.ok(births > 50, "the path must admit fresh cells");
});

test("the complete retention sphere fits the sector instance budgets for every camera position", () => {
  // Bound all camera positions in each 10 m box by the distance from the box to each cell.
  // World translation, reflection and axis permutation reduce the camera phase to 0 <= x <= y <= z <= 90.
  const extent = far + Core.UNLOAD_MARGIN;
  const extentInCells = Math.ceil(extent / Core.CELL_SIZE);
  const bin = 10;
  const halfCell = Core.CELL_SIZE / 2;
  const gap = (start, cell) => Math.max(cell * Core.CELL_SIZE - (start + bin), start - (cell + 1) * Core.CELL_SIZE, 0);
  let maxCells = 0;
  for (let x = 0; x < halfCell; x += bin) for (let y = x; y < halfCell; y += bin) for (let z = y; z < halfCell; z += bin) {
    let cells = 0;
    for (let a = -extentInCells; a <= extentInCells; a += 1)
      for (let b = -extentInCells; b <= extentInCells; b += 1)
        for (let c = -extentInCells; c <= extentInCells; c += 1)
          if (gap(x, a) ** 2 + gap(y, b) ** 2 + gap(z, c) ** 2 <= extent ** 2) cells += 1;
    maxCells = Math.max(cells, maxCells);
  }
  assert.ok(maxCells >= 211, "the upper bound must cover known camera positions");
  for (const [id, kind] of Object.entries(Kinds.KINDS)) {
    const budget = id === "asteroid-field" ? 2125 : 765;
    assert.ok(kind.warpRocks.count * maxCells <= budget, id + " exceeds " + budget);
  }
  assert.equal(home.count, 1);
  assert.ok(Kinds.KINDS["asteroid-field"].warpRocks.count > Math.max(...Object.entries(Kinds.KINDS)
    .filter(([id]) => id !== "asteroid-field").map(([, kind]) => kind.warpRocks.count)));
});

test("collision candidates are only the loaded cells in the ship's 3 x 3 x 3 neighbourhood", () => {
  const resident = new Map();
  for (let x = -4; x <= 2; x++) for (let y = -3; y <= 3; y++) for (let z = -3; z <= 3; z++) {
    const key = Core.cellKey(x, y, z);
    resident.set(key, { x, y, z, key });
  }
  const missing = "-1:0:0";
  resident.delete(missing);
  const cells = Core.nearbyCells(resident, point(-0.01, 179, 0));
  assert.equal(cells.length, 26);
  assert.ok(cells.every((cell) => cell.key !== missing && Math.abs(cell.x + 1) <= 1 && Math.abs(cell.y) <= 1 && Math.abs(cell.z) <= 1));
});

test("component sphere extraction separates disconnected GLB rock meshes", () => {
  const positions = [
    0, 0, 0,  1, 0, 0,  0, 1, 0,
    0, 0, 0,  0, 1, 0,  0, 0, 1,
    10, 0, 0,  11, 0, 0,  10, 1, 0,
    10, 0, 0,  10, 1, 0,  10, 0, 1
  ];
  const spheres = Core.componentSpheresFromGeometry(positions, null, 1e-5);
  assert.equal(spheres.length, 2);
  assert.ok(spheres.every((sphere) => sphere.radius > 0));
  assert.ok(Core.templateExtentFromSpheres(spheres) > 10);
});

test("swept collision detects a sphere crossed between frames and rejects axial and radial misses", () => {
  const hit = Core.sweepSphere(point(0, 0, -4), point(0, 0, 4), point(0), 1);
  assert.ok(hit.hit && hit.t > 0 && hit.t < 1);
  const axial = Core.sweepSphere(point(0), point(0, 0, 1), point(0, 0, 8), 2);
  assert.ok(!axial.hit && !axial.broadphase);
  const radial = Core.sweepSphere(point(0), point(0), point(2.5, 2.5), 3);
  assert.ok(!radial.hit && radial.broadphase);
});

test("rock keys include the sector, signed cell coordinates and original index", () => {
  const cell = point(-4, 3, 0);
  assert.equal(Core.rockKey("sector-A", cell, 8), "sector-A:-4:3:0:8");
  assert.notEqual(Core.rockKey("sector-A", cell, 8), Core.rockKey("sector-B", cell, 8));
  assert.notEqual(Core.rockKey("sector-A", cell, 8), Core.rockKey("sector-A", cell, 9));
});

test("broken rocks have an independent 5,000-key LRU and count per sector", () => {
  const store = Guard.warpBrokenRocks();
  const sector = "sector-A", other = "sector-B", cell = point(0);
  const key = (index) => Core.rockKey(sector, cell, index);
  const otherKey = Core.rockKey(other, cell, 0);
  assert.equal(Guard.WARP_BROKEN_ROCK_LIMIT, 5000);
  for (let i = 0; i < 5000; i++) store.add(sector, key(i));
  store.add(other, otherKey);
  assert.ok(store.has(sector, key(0)));
  store.add(sector, key(5000));
  assert.equal(store.size(sector), 5000);
  assert.equal(store.size(other), 1);
  assert.ok(store.has(sector, key(0)) && !store.has(sector, key(1)) && store.has(sector, key(5000)));
  assert.ok(store.has(other, otherKey) && !store.has(other, key(0)));
});

test("Mini-Sim samples the committed Warp sector after physics and preserves the impact callback", async () => {
  const host = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
  const nav = await readFile(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");
  const physics = host.indexOf("try { updatePhysics(dt); }");
  const grid = host.indexOf("window.BCMWarpSectorSceneFrame({");
  const warp = host.indexOf("window.BCMDeepSpaceWarpFrame({");
  assert.ok(physics >= 0 && grid > physics && warp > grid);
  const call = host.slice(grid, host.indexOf("});", grid) + 3);
  assert.match(call, /sectorId: rockSector\?\.id/);
  assert.doesNotMatch(call, /runSeed|locationSeeds/);
  assert.match(call, /applyTubeCollisionDamage\(contact, positionBeforeSectorCollision\)/);
  assert.match(nav, /BCMDeepSpaceWarpGetRockSector = \(\) => \{[\s\S]*?location\?\.galaxyNode[\s\S]*?\.current/);
});


function checkFirstContact(core) {
 const a={x:0,y:0,z:-10},b={x:0,y:0,z:10},c={x:0,y:0,z:0};
 const hit=core.sweepSphere(a,b,c,2);
 const large=core.sweepSphere(a,b,{x:0,y:0,z:3},7);
 const small=core.sweepSphere(a,b,{x:0,y:0,z:0},1);
 const inside=core.sweepSphere(c,b,c,2);
 return [Math.abs(hit.t-.4)<1e-9,hit.normal.z<-.99,large.t<small.t,inside.t===0&&inside.normal.z<-.99];
}
test("Swept rock collision selects first surface and rebounds head-on along the incoming axis",()=>{assert.deepEqual(checkFirstContact(Core),[true,true,true,true]);});
