// BUG-086: Rainbow Om carried eight armour plates in one spot, so tools/ship-surfaces could not part them by lifting.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { open, survey, copies, repair, pack } from "../tools/ship-surfaces/fix.mjs";

const ship = (f) => readFileSync(new URL("../mini-sim/assets/mesh/ships/" + f, import.meta.url));

/** One triangle per part, all parts sharing one index list; each part has its own colour and its own place. */
function glb(parts) {
  const chunks = [Buffer.from(new Uint16Array([0, 1, 2, 0]).buffer)], bufferViews = [{ buffer: 0, byteOffset: 0, byteLength: 8 }];
  const accessors = [{ bufferView: 0, componentType: 5123, count: 3, type: "SCALAR" }], meshes = [], nodes = [];
  let at = 8;
  const add = (values) => { const b = Buffer.from(new Float32Array(values).buffer); bufferViews.push({ buffer: 0, byteOffset: at, byteLength: b.length }); chunks.push(b); at += b.length; return accessors.push({ bufferView: bufferViews.length - 1, componentType: 5126, count: 3, type: "VEC3" }) - 1; };
  parts.forEach(({ x, color }, i) => {
    const POSITION = add([0, 0, 0, 4, 0, 0, 0, 4, 0]), COLOR_0 = add([...color, ...color, ...color]);
    meshes.push({ primitives: [{ attributes: { POSITION, COLOR_0 }, indices: 0 }] });
    nodes.push({ name: "part_" + i, mesh: i, translation: [x, 0, 0] });
  });
  let text = Buffer.from(JSON.stringify({ asset: { version: "2.0" }, scene: 0, scenes: [{ nodes: nodes.map((_, i) => i) }], nodes, meshes, accessors, bufferViews, buffers: [{ byteLength: at }] }));
  text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), tail = Buffer.alloc(8);
  head.write("glTF"); head.writeUInt32LE(2, 4); head.writeUInt32LE(28 + text.length + at, 8); head.writeUInt32LE(text.length, 12); head.write("JSON", 16);
  tail.writeUInt32LE(at, 0); tail.write("BIN\0", 4);
  return Buffer.concat([head, text, tail, ...chunks]);
}

test("a part lying exactly on another goes, the first one and a part elsewhere stay", () => {
  const bytes = glb([{ x: 0, color: [1, 0, 0] }, { x: 0, color: [0, 1, 0] }, { x: 9, color: [0, 0, 1] }]);
  assert.equal(survey(open(bytes)).pairs.length, 1, "the two parts do fight before the repair");
  const r = repair(bytes), done = open(pack(bytes, r.model));
  assert.deepEqual(r.spare, ["part_1"]);
  assert.deepEqual(done.prims.map((p) => p.name), ["part_0", "part_2"]);
  assert.equal(survey(done).pairs.length, 0);
  assert.equal(survey(done).tris.length, 2, "the shared index list still draws the parts that stay");
});

test("the Rainbow Om has no fighting surfaces and keeps its hull, trim, engines and one of each inner part", () => {
  const model = open(ship("medium/rainbow_om/rainbow_om.glb")), s = survey(model);
  assert.equal(s.pairs.length, 0);
  assert.equal(copies(model, s).length, 0);
  assert.deepEqual(model.prims.map((p) => p.name), ["hull", "trim", "engine_glow", "armor_0", "armor_6", "rib_0"]);
  assert.ok(Math.abs(s.size - 38.62) < .05, `the ship is ${s.size} long`);
});

test("the wreck of the Rainbow Om is clean to the eye", () => {
  const s = survey(open(ship("wrecks/rainbow-om.glb")));
  assert.ok(s.area / s.size ** 2 < 1e-4, `fighting area ${(100 * s.area / s.size ** 2).toFixed(4)} %`);
});
