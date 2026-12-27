// BUG-004: check the real frame gate from mini-sim.js, and the Warp grid manager with
// real Three.js and synthetic GLB geometry. Browser arrival and rendering are exercised
// separately by scripts/space-tube-birth-probe.mjs and scripts/rock-field-return-probe.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");

async function gate() {
  const src = await read("mini-sim/assets/js/mini-sim.js");
  const m = src.match(/BCMWarpSectorSceneFrame\(\{[\s\S]*?\n\s*active: ([\s\S]*?),\n\s*paused:/);
  assert.ok(m, "field gate expression not found in mini-sim.js");
  // Evaluate the exact expression with the game's own names.
  return new Function(
    "running",
    "exteriorFlight",
    "ship",
    "getSpaceZone",
    "spaceSatellite",
    "simPlace",
    "openSector",
    "rockSector = null",
    "race = { active: false }",
    `return (${m[1]});`
  );
}
const getSpaceZone = (z) => (z >= -10 ? "ROOM1" : z >= -84.5 ? "ROOM2" : "DEEP_SPACE");
const station = { stationMesh: {} };

test("gate: the field is on at the asteroid landing (z = +150) in exterior flight, as in first space", async () => {
  const active = await gate();
  const at = (z, exteriorFlight = true, sat = station) => !!active(true, exteriorFlight, { position: { z } }, getSpaceZone, sat);
  assert.equal(at(-120), true, "first space lost its field");
  assert.equal(at(150), true, "no field at the asteroid landing in exterior flight (BUG-004)");
  assert.equal(at(150, true, {}), true, "field still needs the ONICSS mesh to exist");
  assert.equal(at(-30, false), false, "field must stay off inside the ship");
  assert.equal(!!active(false, true, { position: { z: 150 } }, getSpaceZone, station), false, "field on while the game is stopped");
  assert.equal(
    !!active(true, false, { position: { z: 150 } }, getSpaceZone, station, { id: "asteroid" }),
    true,
    "asteroid arrival leaves exteriorFlight off, so the field stays off (BUG-004)"
  );
  assert.equal(
    !!active(true, false, { position: { z: 2 } }, getSpaceZone, station, null),
    false,
    "field on in Room 1 when the place is not the asteroid"
  );
});


async function sceneManager(noDamage = false) {
  const events = new EventTarget();
  const context = vm.createContext({
    console, setTimeout, URLSearchParams, CustomEvent,
    addEventListener: events.addEventListener.bind(events),
    removeEventListener: events.removeEventListener.bind(events),
    dispatchEvent: events.dispatchEvent.bind(events),
    location: { search: noDamage ? "?bcm_qa_warp_nodamage=1" : "" }
  });
  context.window = context;
  context.self = context;
  for (const file of ["three.min.js", "sector-kinds.js", "memory-guard.js", "warp-sector-core.js", "warp-sector-scene.js"]) {
    vm.runInContext(await read("mini-sim/assets/js/" + file), context, { filename: file });
  }
  const THREE = context.THREE;
  const loads = [];
  THREE.GLTFLoader = class {
    load(url, success) {
      loads.push(url);
      const scene = new THREE.Group();
      scene.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1, 0), new THREE.MeshStandardMaterial()));
      queueMicrotask(() => success({ scene }));
    }
  };
  const scene = new THREE.Scene();
  const manager = context.BCMWarpSectorScene.create({ THREE, scene });
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 0.08, 400);
  const ship = { position: new THREE.Vector3(0, 0, -120), velocity: new THREE.Vector3(), maxSpeed: 18 };
  const frame = { active: true, dt: 1 / 60, ship, camera, sectorId: "-40,30", sectorX: -40, sectorY: 30 };
  const group = scene.getObjectByName("bcm-warp-sector-window");
  const tick = (extra = {}) => {
    camera.position.copy(ship.position);
    return manager.tick({ ...frame, ...extra });
  };
  const settle = async (extra = {}) => {
    tick(extra);
    await new Promise((resolve) => setImmediate(resolve));
    tick(extra);
  };
  const instances = () => {
    const result = new Map();
    const matrix = new THREE.Matrix4();
    const templates = new Map(manager.getTemplates().map((template) => [template.file, template]));
    for (const mesh of group.children) for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, matrix);
      const template = templates.get(mesh.userData.sharedTemplate);
      result.set(mesh.userData.rockKeys[i], {
        file: mesh.userData.sharedTemplate,
        position: new THREE.Vector3().setFromMatrixPosition(matrix),
        matrix: Array.from(matrix.elements),
        radius: matrix.getMaxScaleOnAxis() * template.geometry.boundingSphere.radius
      });
    }
    return result;
  };
  return { context, THREE, manager, ship, group, tick, settle, instances, loads };
}

test("scene: the station requests no rock assets and first space streams fixed batches on exit", async (t) => {
  const { THREE, manager, ship, group, tick, settle, instances, loads } = await sceneManager();
  t.after(() => manager.destroy());
  await settle({ active: false, prewarm: true });
  const first = manager.snapshot();
  assert.ok(!first.active && !first.ready && !group.visible);
  assert.equal(first.loadedCells, 0);
  assert.equal(first.fieldTriangles, 0);
  assert.equal(loads.length, 0);

  await settle();
  const outside = manager.snapshot();
  assert.ok(outside.ready && group.visible);
  const original = instances();
  assert.equal(original.size, outside.instanceCount);
  assert.equal(loads.length, 9);
  assert.equal(manager.getTemplates().length, 9);
  assert.equal(group.children.length, 18);
  assert.ok(group.children.every((mesh) => mesh.isInstancedMesh && mesh.instanceMatrix.count >= mesh.count));
  const geometry = group.children[0].geometry;
  const versions = group.children.map((mesh) => mesh.instanceMatrix.version);

  tick();
  assert.deepEqual(group.children.map((mesh) => mesh.instanceMatrix.version), versions,
    "stationary ticks leave every instance matrix buffer alone");

  ship.position.x += 2000;
  tick();
  const away = instances();
  assert.ok(away.size > 0 && [...original.keys()].every((key) => !away.has(key)));
  ship.position.x -= 2000;
  tick();
  assert.deepEqual(instances(), original);
  assert.equal(group.children[0].geometry, geometry);

  const material = group.children[0].material;
  const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader,
    fragmentShader: THREE.ShaderLib.standard.fragmentShader };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms.bcmWarpRockFar.value, 400);
  assert.match(shader.fragmentShader, /bcmWarpRockFar\) discard/);

  tick({ active: false });
  assert.ok(!manager.snapshot().active && !group.visible);
  assert.equal(manager.snapshot().loadedCells, 0);
  assert.equal(manager.snapshot().instanceCount, 0);
});

test("scene: a Warp arrival uses the committed sector rather than the previous world seed", async (t) => {
  const { manager, ship, settle, tick, instances } = await sceneManager();
  t.after(() => manager.destroy());
  await settle();
  const first = instances();
  const arrival = { sectorId: "-39,30", sectorX: -39, sectorY: 30 };
  ship.position.set(230, 0, 150);
  tick(arrival);
  const after = manager.snapshot();
  assert.ok(after.ready);
  assert.equal(after.sectorId, "-39,30");
  assert.equal(after.sectorKind, "test-asteroid");
  assert.ok(after.cells.some((cell) => cell.key === "1:0:0"));
  assert.ok([...instances().keys()].every((key) => key.startsWith("-39,30:")));
  ship.position.set(0, 0, -120);
  tick();
  assert.deepEqual(instances(), first);
});

test("scene: swept collision and laser use the same loaded rock, and broken rocks stay gone on return", async (t) => {
  const { context, THREE, manager, group, ship, tick, settle, instances } = await sceneManager();
  t.after(() => manager.destroy());
  await settle();
  const [key, target] = [...instances()].sort((a, b) =>
    a[1].position.distanceToSquared(ship.position) - b[1].position.distanceToSquared(ship.position))[0];
  const other = target.position.clone().add(new THREE.Vector3(24, 0, 0));
  ship.position.copy(other);
  tick();
  ship.position.copy(target.position).add(new THREE.Vector3(-20, 0, 0));
  ship.velocity.set(-12, 0, 0);
  let impact;
  const hit = tick({ onCollision: (contact) => { impact = contact; } }).collision;
  assert.equal(hit.rockKey, key);
  assert.equal(impact, hit);

  ship.position.copy(other);
  ship.velocity.set(0, 0, 0);
  tick();
  const notices = [];
  context.addEventListener("bcm:pilot-notice", (event) => notices.push(event.detail.text));
  const need = target.radius <= 3 ? 1 : target.radius <= 4.5 ? 2 : 3;
  for (let i = 0; i < need; i++) {
    context.dispatchEvent(new CustomEvent("bcm:ship-shot", { detail: { from: other, dir: { x: -1, y: 0, z: 0 } } }));
    for (let frame = 0; frame < 4; frame++) tick({ dt: 0.1 });
  }
  assert.equal(notices.length, need);
  assert.equal(manager.snapshot().brokenCount, 1);
  assert.ok(!instances().has(key));
  assert.ok(group.children.filter((mesh) => mesh.isInstancedMesh)
    .every((mesh) => mesh.userData.rockKeys.length === mesh.count));

  ship.position.x += 2000;
  tick();
  assert.ok(!manager.snapshot().cells.some((cell) => cell.key === key.split(":").slice(-4, -1).join(":")));
  ship.position.copy(other);
  tick();
  assert.ok(manager.snapshot().cells.some((cell) => cell.key === key.split(":").slice(-4, -1).join(":")));
  assert.ok(!instances().has(key));
  assert.equal(manager.snapshot().brokenCount, 1);
  ship.position.copy(target.position).add(new THREE.Vector3(-20, 0, 0));
  assert.equal(tick().collision, null);
});

test("scene: Warp QA no-damage keeps the physical collision but suppresses impact feedback", async (t) => {
  const { manager, ship, tick, settle, instances } = await sceneManager(true);
  t.after(() => manager.destroy());
  await settle();
  const target = [...instances().values()][0].position;
  ship.position.copy(target);
  let called = false;
  const result = tick({ onCollision: () => { called = true; } });
  assert.ok(result.collision);
  assert.ok(!called);
});

// Open sectors provide their own rocks. See scripts/space-rocks-shots-probe.mjs.
test("gate: the rock grid is off in an open sector of its own kind", async () => {
  const active = await gate();
  const ship = { position: { z: -140 } };
  assert.equal(!!active(true, true, ship, getSpaceZone, station, null, false), true, "first space lost its field");
  assert.equal(!!active(true, true, ship, getSpaceZone, station, null, true), false, "the Warp grid runs in an open sector in exterior flight");
  assert.equal(!!active(true, false, ship, getSpaceZone, station, { id: "asteroid" }, true), false, "the Warp grid runs in an open sector at the asteroid place");
});

test("the new asteroid field activates the dense grid on arrival, including from inside ONI CSS", async (t) => {
  const active = await gate();
  const { context, manager, settle, ship, group } = await sceneManager();
  t.after(() => manager.destroy());
  let sector;
  for (let x = -50; x <= 50 && !sector; x++) for (let y = -50; y <= 50 && !sector; y++) {
    if (context.BCMSectorKinds.kindAt(x, y) === "asteroid-field") sector = { sectorId: x + "," + y, sectorX: x, sectorY: y };
  }
  assert.ok(sector);
  const exterior = active(true, false, ship, getSpaceZone, station, null, false, { exterior: true });
  assert.equal(exterior, true);
  await settle({ ...sector, active: exterior });
  const snapshot = manager.snapshot();
  assert.ok(snapshot.ready);
  assert.equal(snapshot.sectorKind, "asteroid-field");
  assert.equal(group.children.length, 46);
  assert.ok(snapshot.lodInstances > 0 && snapshot.detailInstances > 0);
  assert.equal(snapshot.instanceCount, snapshot.lodInstances + snapshot.detailInstances);
  assert.ok(snapshot.instanceCount <= Math.min(9 * snapshot.loadedCells, snapshot.instanceBudget));
  const submitted = group.children.reduce((sum, mesh) => {
    const vertices = mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count;
    return sum + vertices / 3 * mesh.count;
  }, 0);
  assert.equal(snapshot.fieldTriangles, submitted);
  assert.ok(submitted > 0 && submitted <= 120000);
  const warp = await read("mini-sim/assets/js/deep-space-warp.js");
  assert.match(warp, /state\.warpGridExterior = planetId === "open-asteroid-field"/);
  assert.match(warp, /runtime && !state\.warpGridExterior \? space\.build\(runtime, /);
});

test("BUG-127: the same exterior field stops for the Room 0 race and returns at finish", async () => {
  const active = await gate();
  const race = { active: false };
  const ship = { position: { z: -120 } };
  const field = () => active(true, true, ship, getSpaceZone, station, null, false, null, race);
  assert.equal(field(), true);
  race.active = true;
  assert.equal(field(), false);
  race.active = false;
  assert.equal(field(), true);
});
