// IDEA-006: the crystal ridge is the home of a crab.
//
// The three crystal props of the island are not rocks any more: a hermit crab
// carries the ridge on its back. The player has to catch the crab while it is
// above the sand. This test plays the real island sim and reads the real
// glTF files, so a broken asset or a broken state machine fails here.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const SRC = new URL("../mini-sim/first-planet/src/", import.meta.url).href;
const MESH = new URL("../mini-sim/first-planet/mesh/", import.meta.url);
const { createSim } = await import(SRC + "game/island/sim.ts");
const { createCrabHerd, CRAB_RULES } = await import(SRC + "game/island/crab.ts");
const terrain = await import(SRC + "game/island/terrain.ts");
const input = await import(SRC + "game/input.ts");

const CRYSTAL_FILES = ["crystal_amber.glb", "crystal_cyan.glb", "crystal_violet.glb"];
const SHELL_NODES = [
  "Crystal_small", "Crystal_side", "Crystal_main",
  "Pebble_right", "Pebble_left", "Rock_front", "Rock_right", "Rock_left", "Main_rock",
];

/* ---- a small glTF reader, enough for these files --------------------------- */
function readGlb(name) {
  const b = readFileSync(new URL(name, MESH));
  const jsonLen = b.readUInt32LE(12);
  const doc = JSON.parse(b.toString("utf8", 20, 20 + jsonLen));
  const binHeader = 20 + jsonLen;
  const binLen = b.readUInt32LE(binHeader);
  return { doc, bin: b.subarray(binHeader + 8, binHeader + 8 + binLen) };
}

/** The same reader for a file outside the island mesh folder. */
function readGlbAt(url) {
  const b = readFileSync(url);
  const jsonLen = b.readUInt32LE(12);
  const doc = JSON.parse(b.toString("utf8", 20, 20 + jsonLen));
  const binHeader = 20 + jsonLen;
  const binLen = b.readUInt32LE(binHeader);
  return { doc, bin: b.subarray(binHeader + 8, binHeader + 8 + binLen) };
}

function nodeMatrix(node) {
  if (node.matrix) {
    const m = node.matrix;
    return [
      [m[0], m[4], m[8], m[12]],
      [m[1], m[5], m[9], m[13]],
      [m[2], m[6], m[10], m[14]],
      [m[3], m[7], m[11], m[15]],
    ];
  }
  const t = node.translation || [0, 0, 0];
  const q = node.rotation || [0, 0, 0, 1];
  const s = node.scale || [1, 1, 1];
  const [x, y, z, w] = q;
  const r = [
    [1 - 2 * y * y - 2 * z * z, 2 * x * y - 2 * w * z, 2 * x * z + 2 * w * y],
    [2 * x * y + 2 * w * z, 1 - 2 * x * x - 2 * z * z, 2 * y * z - 2 * w * x],
    [2 * x * z - 2 * w * y, 2 * y * z + 2 * w * x, 1 - 2 * x * x - 2 * y * y],
  ];
  return [
    [r[0][0] * s[0], r[0][1] * s[1], r[0][2] * s[2], t[0]],
    [r[1][0] * s[0], r[1][1] * s[1], r[1][2] * s[2], t[1]],
    [r[2][0] * s[0], r[2][1] * s[1], r[2][2] * s[2], t[2]],
    [0, 0, 0, 1],
  ];
}

function accessor(doc, bin, index) {
  const a = doc.accessors[index];
  const view = doc.bufferViews[a.bufferView];
  const comps = { SCALAR: 1, VEC3: 3, VEC4: 4 }[a.type];
  const size = { 5121: 1, 5123: 2, 5125: 4, 5126: 4 }[a.componentType];
  const base = (view.byteOffset || 0) + (a.byteOffset || 0);
  const total = a.count * comps;
  const out = new Float64Array(total);
  for (let i = 0; i < total; i += 1) {
    const at = base + i * size;
    out[i] = a.componentType === 5126 ? bin.readFloatLE(at)
      : a.componentType === 5123 ? bin.readUInt16LE(at)
      : a.componentType === 5125 ? bin.readUInt32LE(at)
      : bin.readUInt8(at);
  }
  return out;
}

/** The world matrix of every node: the crab is a hierarchy, not a flat list. */
function worldMatrices(doc) {
  const parentOf = new Map();
  const walk = (node, parent) => {
    parentOf.set(node, parent);
    for (const child of doc.nodes[node].children ?? []) walk(child, node);
  };
  for (const root of doc.scenes[doc.scene ?? 0].nodes) walk(root, undefined);
  const multiply = (a, b) => a.map((row) => row.map((_, c) => row.reduce((sum, value, k) => sum + value * b[k][c], 0)));
  const world = new Map();
  const solve = (index) => {
    if (world.has(index)) return world.get(index);
    const parent = parentOf.get(index);
    const m = parent === undefined
      ? nodeMatrix(doc.nodes[index])
      : multiply(solve(parent), nodeMatrix(doc.nodes[index]));
    world.set(index, m);
    return m;
  };
  for (let i = 0; i < doc.nodes.length; i += 1) solve(i);
  return world;
}

/** The world bounds of one glTF node, with the whole chain of parents applied. */
function nodeBounds(doc, bin, index, world) {
  const node = doc.nodes[index];
  const m = world.get(index);
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  let triangles = 0;
  let colours = true;
  for (const primitive of doc.meshes[node.mesh].primitives) {
    const P = accessor(doc, bin, primitive.attributes.POSITION);
    if (!primitive.attributes.COLOR_0) colours = false;
    const indices = primitive.indices !== undefined ? accessor(doc, bin, primitive.indices) : null;
    const count = indices ? indices.length : P.length / 3;
    triangles += count / 3;
    for (let i = 0; i < count; i += 1) {
      const p = indices ? indices[i] : i;
      for (let k = 0; k < 3; k += 1) {
        const x = P[p * 3], y = P[p * 3 + 1], z = P[p * 3 + 2];
        const wx = m[0][0] * x + m[0][1] * y + m[0][2] * z + m[0][3];
        const wy = m[1][0] * x + m[1][1] * y + m[1][2] * z + m[1][3];
        const wz = m[2][0] * x + m[2][1] * y + m[2][2] * z + m[2][3];
        if (wx < lo[0]) lo[0] = wx;
        if (wy < lo[1]) lo[1] = wy;
        if (wz < lo[2]) lo[2] = wz;
        if (wx > hi[0]) hi[0] = wx;
        if (wy > hi[1]) hi[1] = wy;
        if (wz > hi[2]) hi[2] = wz;
      }
    }
  }
  return { lo, hi, triangles, colours };
}

/** The world position of the origin of a node. */
function nodeOrigin(world, index) {
  const m = world.get(index);
  return [m[0][3], m[1][3], m[2][3]];
}

/* ---- the assets ------------------------------------------------------------ */
test("the three crystal props are crab houses: the rock keeps its look, the crab stands under it", () => {
  for (const file of CRYSTAL_FILES) {
    const { doc, bin } = readGlb(file);
    const world = worldMatrices(doc);
    const names = doc.nodes.map((node) => node.name);
    for (const shell of SHELL_NODES) assert.ok(names.includes(shell), `${file}: ${shell} is gone`);
    for (const part of ["Crab_root", "Crab_house", "Crab_body", "Crab_eye_L", "Crab_eye_R"]) {
      assert.ok(names.includes(part), `${file}: ${part} is missing`);
    }
    let shell = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], triangles: 0, colours: true };
    let crab = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity], triangles: 0, colours: true };
    let car = { lo: [Infinity, Infinity, Infinity], hi: [-Infinity, -Infinity, -Infinity] };
    doc.nodes.forEach((node, index) => {
      if (node.mesh === undefined) return;
      const box = nodeBounds(doc, bin, index, world);
      const role = node.extras && node.extras.role;
      const target = role ? crab : shell;
      for (let k = 0; k < 3; k += 1) {
        target.lo[k] = Math.min(target.lo[k], box.lo[k]);
        target.hi[k] = Math.max(target.hi[k], box.hi[k]);
      }
      target.triangles += box.triangles;
      target.colours = target.colours && box.colours;
      if (role === "carapace") {
        for (let k = 0; k < 3; k += 1) {
          car.lo[k] = Math.min(car.lo[k], box.lo[k]);
          car.hi[k] = Math.max(car.hi[k], box.hi[k]);
        }
      }
    });
    assert.ok(shell.colours, `${file}: the rock lost its vertex colours`);
    assert.ok(crab.colours, `${file}: the crab has no vertex colours`);
    assert.ok(shell.triangles > 0 && crab.triangles > 0, `${file}: an empty part`);
    // the feet of the crab stand on the sand
    assert.ok(Math.abs(crab.lo[1]) < 0.001, `${file}: the crab does not stand on y=0`);
    // the rock is carried on the back of the crab, with a little air under it
    assert.ok(shell.lo[1] > car.hi[1], `${file}: the rock sinks into the carapace`);
    assert.ok(shell.lo[1] - car.hi[1] < 0.1, `${file}: the rock floats over the crab`);
    // the rock keeps its old size: the ridge is the one the island always had
    assert.ok(shell.hi[1] - shell.lo[1] > 1.5 && shell.hi[1] - shell.lo[1] < 1.9, `${file}: the rock changed its size`);
    // the crab stays inside the triangle budget of an island prop
    const triangles = doc.meshes.flatMap((mesh) => mesh.primitives)
      .reduce((sum, primitive) => sum + doc.accessors[primitive.indices].count / 3, 0);
    assert.ok(triangles <= 1500, `${file}: ${triangles} triangles are over the budget`);
  }
});

test("the rock of every house is the stock rock of the island, vertex for vertex", () => {
  for (const file of CRYSTAL_FILES) {
    const colour = file.replace("crystal_", "").replace(".glb", "");
    const stock = readGlbAt(new URL(
      `../mini-sim/assets/mesh/twinsun_pack01/twinsun_pack01/assembled/crystal_rock_${colour}.glb`,
      import.meta.url,
    ));
    const house = readGlb(file);
    const stockNodes = new Map(stock.doc.nodes.map((node) => [node.name, node]));
    const houseNodes = new Map(house.doc.nodes.map((node) => [node.name, node]));
    // the order of the rock nodes is the order of the accepted file
    const stockOrder = stock.doc.nodes.map((node) => node.name).filter((name) => SHELL_NODES.includes(name));
    const houseOrder = house.doc.nodes.map((node) => node.name).filter((name) => SHELL_NODES.includes(name));
    assert.deepEqual(houseOrder, stockOrder, `${file}: the rock nodes are in another order`);
    for (const name of SHELL_NODES) {
      const a = stockNodes.get(name);
      const b = houseNodes.get(name);
      assert.ok(a && b, `${file}: the node ${name} is missing`);
      // the node itself did not move: the same rotation and scale, and only
      // the little seating offset that puts the rock on the carapace
      const ma = nodeMatrix(a);
      const mb = nodeMatrix(b);
      for (let row = 0; row < 3; row += 1) {
        assert.deepEqual(mb[row].slice(0, 3), ma[row].slice(0, 3), `${file}: the node ${name} was turned or scaled`);
      }
      const seat = Math.hypot(mb[0][3] - ma[0][3], mb[1][3] - ma[1][3], mb[2][3] - ma[2][3]);
      assert.ok(seat < 0.1, `${file}: the node ${name} was moved by ${seat} m`);
      const meshA = stock.doc.meshes[a.mesh];
      const meshB = house.doc.meshes[b.mesh];
      assert.equal(meshB.primitives.length, meshA.primitives.length, `${file}: ${name} has another count of primitives`);
      for (let p = 0; p < meshA.primitives.length; p += 1) {
        const pa = meshA.primitives[p];
        const pb = meshB.primitives[p];
        for (const key of ["POSITION", "NORMAL", "COLOR_0", "TEXCOORD_0"]) {
          if (pa.attributes[key] === undefined && pb.attributes[key] === undefined) continue;
          assert.ok(pa.attributes[key] !== undefined && pb.attributes[key] !== undefined, `${file}: ${name}.${key} is missing`);
          const va = accessor(stock.doc, stock.bin, pa.attributes[key]);
          const vb = accessor(house.doc, house.bin, pb.attributes[key]);
          assert.equal(vb.length, va.length, `${file}: ${name}.${key} has another count of values`);
          for (let i = 0; i < va.length; i += 1) {
            assert.ok(Math.abs(va[i] - vb[i]) <= 1e-6, `${file}: ${name}.${key} differs in the value ${i}`);
          }
        }
        const ia = accessor(stock.doc, stock.bin, pa.indices);
        const ib = accessor(house.doc, house.bin, pb.indices);
        assert.equal(ib.length, ia.length, `${file}: ${name} has another count of triangles`);
        for (let i = 0; i < ia.length; i += 1) {
          assert.equal(ib[i], ia[i], `${file}: ${name} has another triangle order`);
        }
      }
    }
  }
});

test("the crab is a rig: eight legs with a hip and a knee, two arms with an elbow, two eyes", () => {
  for (const file of CRYSTAL_FILES) {
    const { doc, bin } = readGlb(file);
    const world = worldMatrices(doc);
    const index = new Map(doc.nodes.map((node, at) => [node.name, at]));
    const parentOf = new Map();
    const walk = (node, parent) => {
      parentOf.set(node, parent);
      for (const child of doc.nodes[node].children ?? []) walk(child, node);
    };
    for (const root of doc.scenes[doc.scene ?? 0].nodes) walk(root, undefined);
    for (let row = 1; row <= 4; row += 1) {
      for (const side of ["L", "R"]) {
        const hip = `Crab_leg_${row}_${side}`;
        const knee = `${hip}_lower`;
        assert.ok(index.has(hip) && index.has(knee), `${file}: ${hip} is missing`);
        assert.equal(doc.nodes[index.get(hip)].extras.joint, "hip", `${file}: ${hip} is not a hip`);
        assert.equal(doc.nodes[index.get(knee)].extras.joint, "knee", `${file}: ${knee} is not a knee`);
        assert.equal(parentOf.get(index.get(knee)), index.get(hip), `${file}: the knee does not hang under the hip`);
        // the knee sits on the far end of the upper leg: the rig turns there
        const upper = nodeBounds(doc, bin, index.get(hip), world);
        const at = nodeOrigin(world, index.get(knee));
        const inside = at.every((value, k) => value >= upper.lo[k] - 0.02 && value <= upper.hi[k] + 0.02);
        assert.ok(inside, `${file}: the knee of ${hip} is not on the leg`);
      }
    }
    for (const side of ["L", "R"]) {
      assert.ok(index.has(`Crab_arm_${side}`) && index.has(`Crab_pincer_${side}`), `${file}: the claw ${side} is missing`);
      assert.equal(doc.nodes[index.get(`Crab_pincer_${side}`)].extras.joint, "elbow");
      assert.equal(parentOf.get(index.get(`Crab_pincer_${side}`)), index.get(`Crab_arm_${side}`));
      assert.ok(index.has(`Crab_eye_${side}`), `${file}: the eye ${side} is missing`);
    }
    // the rock swings on its own carrier, the crab stands under it
    const house = doc.nodes[index.get("Crab_house")];
    assert.equal(house.extras.role, "house");
    for (const shell of SHELL_NODES) {
      assert.ok(house.children.includes(index.get(shell)), `${file}: ${shell} does not hang on the carrier`);
    }
    // the crab hangs under its own root
    const root = doc.nodes[index.get("Crab_root")];
    assert.ok(root.children.includes(index.get("Crab_body")), `${file}: the carapace does not hang on the crab`);
  }
});

/* ---- the state machine ----------------------------------------------------- */
test("the crab sleeps, runs, hides, comes up and waits to be caught", () => {
  const herd = createCrabHerd(11, []);
  const crab = herd.crabs[0];
  assert.equal(crab.phase, "home", "the crab does not start at its home");
  assert.equal(Math.round(crab.x * 100) / 100, Math.round(terrain.CRYSTALS[0].x * 100) / 100);

  // far away: nothing happens
  for (let i = 0; i < 120; i += 1) herd.step(1 / 60, crab.x + 40, crab.z + 40);
  assert.equal(crab.phase, "home", "the crab woke up without the player");

  // the player comes close: the crab bolts
  const playerX = crab.x + CRAB_RULES.wakeRadius - 2;
  herd.step(1 / 60, playerX, crab.z);
  assert.equal(crab.phase, "running", "the crab did not run");
  assert.ok(crab.awake);

  const seen = new Set();
  for (let i = 0; i < 60 * 40; i += 1) {
    herd.step(1 / 60, playerX, crab.z);
    seen.add(crab.phase);
  }
  assert.ok(seen.has("burrowing"), "the crab never hid");
  assert.ok(seen.has("buried"), "the crab never went under the sand");
  assert.ok(seen.has("surfacing"), "the crab never came up");
  assert.ok(seen.has("exposed"), "the crab never waited above the sand");
});

test("the crab can only be caught in its window, and only once", () => {
  const herd = createCrabHerd(11, []);
  const crab = herd.crabs[0];
  const playerX = crab.x + CRAB_RULES.wakeRadius - 2;
  let exposed = false;
  for (let i = 0; i < 60 * 40 && !exposed; i += 1) {
    herd.step(1 / 60, playerX, crab.z);
    if (crab.phase === "exposed") exposed = true;
  }
  assert.ok(exposed, "the crab never showed itself");
  // far away it cannot be caught
  assert.equal(herd.catchable(playerX + 40, crab.z + 40), -1);
  // on top of it, while it waits
  assert.equal(herd.catchable(crab.x, crab.z), crab.id);
  assert.equal(herd.take(crab.id), true);
  assert.equal(herd.take(crab.id), false, "the same crab was taken twice");
  assert.equal(herd.catchable(crab.x, crab.z), -1, "a caught crab can still be caught");
  assert.equal(crab.phase, "caught");
  assert.deepEqual(herd.taken, [true, false, false]);
});

test("a hidden crab cannot be caught, however close the player is", () => {
  const herd = createCrabHerd(11, []);
  const crab = herd.crabs[0];
  const playerX = crab.x + CRAB_RULES.wakeRadius - 2;
  let hidden = false;
  for (let i = 0; i < 60 * 40 && !hidden; i += 1) {
    herd.step(1 / 60, playerX, crab.z);
    if (crab.phase === "buried") hidden = true;
  }
  assert.ok(hidden, "the crab never hid");
  assert.equal(herd.catchable(crab.x, crab.z), -1, "a crab under the sand was caught");
});

test("the crab always surfaces on ground the player can walk to", () => {
  const herd = createCrabHerd(5, []);
  const player = { x: 0, z: 30 };
  for (let i = 0; i < 60 * 200; i += 1) {
    herd.step(1 / 60, player.x, player.z);
    for (const crab of herd.crabs) {
      if (crab.phase === "caught" || crab.phase === "buried" || crab.phase === "burrowing") continue;
      const ground = terrain.surfaceY(crab.x, crab.z);
      assert.ok(ground > CRAB_RULES.seaLevel, "the crab is in the sea");
      assert.ok(Math.abs(crab.x) <= CRAB_RULES.worldLimit && Math.abs(crab.z) <= CRAB_RULES.worldLimit, "the crab left the island");
      for (const house of terrain.HOUSES) {
        const inside = Math.abs(crab.x - house.x) < house.w / 2 + 1 && Math.abs(crab.z - house.z) < house.d / 2 + 1;
        assert.ok(!inside, "the crab is inside a house");
      }
    }
    player.x = herd.crabs[0].x;
    player.z = herd.crabs[0].z;
  }
});

test("the same seed gives the same crab", () => {
  const first = createCrabHerd(99, []);
  const second = createCrabHerd(99, []);
  for (let i = 0; i < 60 * 30; i += 1) {
    first.step(1 / 60, 0, 30);
    second.step(1 / 60, 0, 30);
  }
  for (let i = 0; i < first.crabs.length; i += 1) {
    assert.equal(first.crabs[i].x, second.crabs[i].x);
    assert.equal(first.crabs[i].z, second.crabs[i].z);
    assert.equal(first.crabs[i].phase, second.crabs[i].phase);
  }
});

/* ---- the island sim -------------------------------------------------------- */
function freshSim(seed = 7, planet = undefined) {
  globalThis.localStorage.clear?.();
  return createSim(seed, planet);
}

test("the island sim: the prompt calls it a crab and the catch counts once", () => {
  const sim = freshSim(7);
  const crab = sim.herd.crabs[0];
  // the player stands close enough to wake it
  sim.x = crab.x + CRAB_RULES.wakeRadius - 2;
  sim.z = crab.z;
  sim.step(1 / 60);
  assert.equal(crab.phase, "running", "the crab did not run from the player");
  // the prompt calls it a crab only when the crab is in front of the player
  sim.x = crab.x;
  sim.z = crab.z;
  sim.step(1 / 60);
  assert.match(sim.prompt, /Краб/, "the prompt does not mention the crab");

  // it cannot be taken while it runs
  sim.x = crab.x;
  sim.z = crab.z;
  sim.step(1 / 60);
  assert.equal(sim.crystals[0], false, "a running crab was collected");
  input.setForced(["KeyE"]);
  sim.step(1 / 60);
  input.setForced(null);
  assert.equal(sim.crystals[0], false, "the running crab was taken");

  // wait for the window
  let exposed = false;
  for (let i = 0; i < 60 * 40 && !exposed; i += 1) {
    sim.step(1 / 60);
    if (crab.phase === "exposed") exposed = true;
  }
  assert.ok(exposed, "the crab never waited above the sand");
  sim.x = crab.x;
  sim.z = crab.z;
  sim.step(1 / 60);
  assert.equal(sim.prompt, "E — поймать краба");

  input.setForced(["KeyE"]);
  sim.step(1 / 60);
  input.setForced(null);
  assert.equal(sim.crystals[0], true, "the crab in its window was not caught");
  assert.equal(sim.crystalCount(), 1);
  assert.equal(sim.herd.crabs[0].phase, "caught");
});

test("the save of an old journey keeps its crystals and its collected crabs", () => {
  globalThis.localStorage.clear?.();
  globalThis.localStorage.setItem("desert-island-v1", JSON.stringify({
    v: 2,
    crystals: [true, false, false],
    key: true,
    fires: [true, false],
    quests: { sera: "go", orr: "go", bulb: "new" },
    coins: 7,
    chest: false,
    tapes: [],
    selectedTape: "",
  }));
  const sim = createSim(0);
  assert.equal(sim.crystalCount(), 1, "the old progress was lost");
  assert.equal(sim.herd.crabs[0].phase, "caught", "a collected crab came back");
  assert.equal(sim.herd.crabs[1].phase, "home", "a free crab was taken");
  // and the save still has the old shape
  const raw = JSON.parse(globalThis.localStorage.getItem("desert-island-v1"));
  assert.equal(raw.v, 2);
  assert.deepEqual(raw.crystals, [true, false, false]);
});

test("the crab never gets the quest done on its own: the player has to catch it", () => {
  const sim = freshSim(3);
  const crab = sim.herd.crabs[0];
  sim.x = crab.x + CRAB_RULES.wakeRadius - 2;
  sim.z = crab.z;
  for (let i = 0; i < 60 * 60; i += 1) sim.step(1 / 60);
  assert.equal(sim.crystalCount(), 0, "a crab collected itself");
  assert.ok(sim.crystalCount() < 3, "the quest is ready without the player");
});

test("crab snapshot resumes the exact live phase and random stream after JSON roundtrip",()=>{
 const a=createCrabHerd(93,[]);
 const p={x:a.crabs[0].x+4,z:a.crabs[0].z};
 for(let i=0;i<330;i++)a.step(1/60,p.x,p.z);
 const snapshot=JSON.parse(JSON.stringify(a.snapshot()));
 const b=createCrabHerd(93,[],snapshot);
 assert.deepEqual(b.snapshot(),snapshot);
 for(let i=0;i<60*90;i++){
   a.step(1/60,p.x,p.z);b.step(1/60,p.x,p.z);
 }
 assert.deepEqual(b.snapshot(),a.snapshot());
 const collected=createCrabHerd(93,[true,false,false],snapshot);
 assert.equal(collected.crabs[0].phase,"caught");
 const bad=JSON.parse(JSON.stringify(snapshot));bad.crabs[0].homeX+=10;
 assert.equal(createCrabHerd(93,[],bad).crabs[0].phase,"home");
});
test("island save and race return preserve live crab state and reject a different planet with the same content",async()=>{
 const {captureIslandReturn,restoreIslandReturn}=await import(SRC+"game/island/race-return.ts");
 const a=freshSim(930,"first");
 const crab=a.herd.crabs[0];
 for(let i=0;i<330;i++)a.herd.step(1/60,crab.homeX+4,crab.homeZ);
 a.escort.phase="escort";a.escort.distance=3;
 const snapshot=captureIslandReturn(a);
 const b=createSim(930,"first");
 assert.deepEqual(b.herd.snapshot(),snapshot.herd);
 assert.equal(restoreIslandReturn(b,snapshot),true);
 assert.deepEqual(b.herd.snapshot(),snapshot.herd);
 assert.equal(b.escort.distance,3);
 assert.equal(restoreIslandReturn(createSim(930,"akenat"),snapshot),false);
});

test("First Planet surveyor takes a physical detour, waits for the pilot and persists mid-detour",async()=>{
 const {createEscort,escortPosition,stepEscort,ESCORT_LENGTH}=await import(SRC+"game/island/escort.ts");
 const ground=()=>1;
 const clear=(x,z)=>!(x>-3&&x<-.6&&z>-.5&&z<2);
 let e=createEscort({phase:"escort",distance:3});
 const leader=()=>{const q=escortPosition(e);return {x:q.x,z:q.z+2,y:1,mode:"foot"};};
 let detour=false,reloaded=false,complete=false;
 for(let i=0;i<600;i++){
   const prev=escortPosition(e);
   complete=stepEscort(e,leader(),.05,ground,clear);
   const q=escortPosition(e);
   assert.ok(clear(q.x,q.z));assert.ok(Math.hypot(q.x-prev.x,q.z-prev.z)<.09);
   if(e.detour){detour=true;if(!reloaded){e=createEscort(JSON.parse(JSON.stringify(e)));reloaded=true;}}
   if(complete)break;
 }
 assert.ok(detour&&reloaded&&complete);assert.equal(e.distance,ESCORT_LENGTH);
 assert.equal(stepEscort(e,leader(),.05,ground,clear),false);
});
test("First Planet escort cannot walk through an impassable wall or over a cliff, cannot follow a bike",async()=>{
 const {createEscort,escortPosition,stepEscort,escortWalkClear}=await import(SRC+"game/island/escort.ts");
 const e=createEscort({phase:"escort",distance:0}),p=escortPosition(e);
 const ground=()=>1,clear=()=>true;
 assert.equal(escortWalkClear(p,{x:p.x,z:p.z+2},(x,z)=>z>p.z+1?-1:1,clear),false);
 const bike={x:p.x,z:p.z+2,y:1,mode:"bike"};
 for(let i=0;i<20;i++)stepEscort(e,bike,.1,ground,clear);
 assert.equal(e.distance,0);
 const foot={...bike,mode:"foot"};
 for(let i=0;i<50;i++)stepEscort(e,foot,.1,ground,(x,z)=>z<p.z+.1);
 assert.ok(e.distance<.11);assert.equal(e.detour,undefined);
});

// BUG-117 (owner 26.12.2026): "he dug himself out next to me and just stood there".
const { crabAct } = await import(SRC + "game/island/crab.ts");
const { animateCrabHouse } = await import(SRC + "game/island/crab-rig.ts");

test("BUG-117: a crab above the sand always does something and never leaves walkable ground", () => {
  for (const reach of [2, 8, 20]) {
    const herd = createCrabHerd(7);
    const crab = herd.crabs[0];
    let px = crab.x + CRAB_RULES.wakeRadius - 2, pz = crab.z;
    const acts = new Set();
    let went = 0, ticks = 0;
    for (let i = 0; i < 60 * 40; i += 1) {
      const was = crab.phase, x = crab.x, z = crab.z;
      if (crab.phase === "surfacing") { px = crab.x + reach; pz = crab.z; }
      herd.step(1 / 60, px, pz);
      if (was !== "exposed") { if (ticks) break; continue; }
      if (crab.phase !== "exposed") break;
      ticks += 1;
      went += Math.hypot(crab.x - x, crab.z - z);
      const now = crabAct(crab, Math.hypot(px - crab.x, pz - crab.z));
      assert.ok(now && now.u >= 0 && now.u < 1 + 1e-9, "an exposed crab has no action");
      acts.add(now.act);
      assert.ok(terrain.surfaceY(crab.x, crab.z) > CRAB_RULES.seaLevel);
    }
    assert.ok(ticks > 300, "the catch window became shorter");
    assert.ok(went > 0.5 && went < 6, `the crab stood or ran away: ${went}`);
    assert.ok(acts.has("shake") && acts.has("sidle"));
    assert.ok(acts.has(reach < 3.8 ? "strike" : reach < 12 ? "threat" : "feed"), [...acts].join());
  }
});

test("BUG-117: the gait follows the ground, both sides step forward, the strike raises and throws the pincers", () => {
  const joint = () => ({ position: { x: 0, y: 0, z: 0 }, rotation: { x: 0, y: 0, z: 0 } });
  const house = {
    root: joint(), house: joint(), rig: joint(), body: joint(), bodyBase: 0, depth: 1,
    legs: [0, 1, 2, 3].flatMap((row) => [1, -1].map((side) => ({ hip: joint(), knee: joint(), side, row, hipY: 0 }))),
    eyes: [joint(), joint()], arms: [joint(), joint()], claws: [joint(), joint()],
  };
  let time = 0, z = 0;
  const go = (seconds, speed, phase, act = null) => {
    let swing = 0, armLow = 0, lunge = 0;
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i += 1) {
      const before = house.legs.map((leg) => leg.hip.rotation.y);
      time += 1 / 60; z += speed / 60;
      animateCrabHouse(house, { phase, time, x: 0, z, heading: 0, sink: 0, alert: 1, act: act && { act, u: i / steps } });
      house.legs.forEach((leg, n) => {
        swing = Math.max(swing, Math.abs(leg.hip.rotation.y - before[n]));
        // a lifted foot goes up on both sides, and it travels to the front (+Z)
        assert.ok(leg.side * leg.hip.rotation.z >= -1e-9, "a foot is pushed under the sand");
        if (speed > 0 && i > 30 && leg.side * leg.hip.rotation.z > 0.1) {
          assert.ok(-leg.side * (leg.hip.rotation.y - before[n]) > 0, "a lifted foot goes backwards");
        }
      });
      armLow = Math.min(armLow, house.arms[0].rotation.x);
      lunge = Math.max(lunge, house.root.position.z);
    }
    return { swing, armLow, lunge };
  };
  assert.ok(go(1, 3, "running").swing > 0.03, "the legs of a running crab stand still");
  go(1, 0, "exposed");
  assert.ok(go(0.5, 0, "exposed").swing < 1e-3, "the legs run on the spot");
  const strike = go(CRAB_RULES.actSeconds, 0, "exposed", "strike");
  assert.ok(strike.armLow < -0.7, "the pincers are not raised");
  assert.ok(strike.lunge > 0.3, "the crab does not lunge");
});

test("all three loaded crystal ridges batch only the rigid shell and preserve the walking joints",async()=>{
  const {GLTFLoader}=await import("../mini-sim/first-planet/node_modules/three/examples/jsm/loaders/GLTFLoader.js");
  const {Vector3}=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const {fitCrabHouse,batchCrabShell}=await import(SRC+"game/island/bake.ts");
  for(const file of CRYSTAL_FILES){
    const input=Uint8Array.from(readFileSync(new URL(file,MESH)));
    const {scene}=await new GLTFLoader().parseAsync(input.buffer,"");
    const house=fitCrabHouse(scene,1.2);
    const carrier=house.house;
    assert.equal(carrier.children.length,9);
    const joints=house.legs.map(l=>l.hip.parent);
    const material=carrier.children[0].material;
    const vertices=()=>{
      scene.updateMatrixWorld(true);
      return carrier.children.flatMap(m=>{
        const {attributes:a,index}=m.geometry;
        return Array.from(index.array,i=>{
          const p=new Vector3().fromBufferAttribute(a.position,i).applyMatrix4(m.matrixWorld);
          return [p,a.color.getX(i),a.color.getY(i),a.color.getZ(i)];
        });
      });
    };
    carrier.rotation.z=.17;
    const original=vertices();
    assert.equal(batchCrabShell(carrier),true);
    assert.equal(carrier.children.length,1);
    assert.equal(carrier.children[0].material,material);
    const actual=vertices();
    assert.equal(actual.length,original.length);
    original.forEach(([pos,...color],i)=>{
      assert.ok(pos.distanceTo(actual[i][0])<1e-5);
      assert.deepEqual(actual[i].slice(1),color);
    });
    assert.equal(house.legs.length,8);
    house.legs.forEach((leg,i)=>assert.equal(leg.hip.parent,joints[i]));
    assert.equal(batchCrabShell(house.rig),false);
    assert.ok(house.shellOnly().getObjectByName("crystal-ridge"));
  }
});
