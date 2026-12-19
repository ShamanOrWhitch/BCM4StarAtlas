// Owner 17.12 «стыки дороги … у арки»; 19.12 Planet Lab: on Fable and Opus a teal plate
// with a yellow oval hangs in the air behind the arch. Arena's lap_gate.glb (all planets)
// has a sign plate ("wet") that stops 0.5 m under the beam strip, and an emblem ("trim")
// authored lying flat. race-gate-sign.ts fixes both before the gate is baked.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const SRC = new URL("mini-sim/first-planet/src/", ROOT).href;
const { seatGatePlate, standGateEmblem } = await import(SRC + "game/race-gate-sign.ts");
const PLANETS = ["first", "fable", "opus", "akenat", "ioki", "pearce"];

/** POSITION and NORMAL of each material's primitive in the real file. */
function gate(planet) {
  const buf = readFileSync(new URL(`mini-sim/first-planet/mesh/library/race_deco/${planet}/lap_gate.glb`, ROOT));
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString("utf8"));
  const bin = buf.subarray(20 + jsonLength + 8);
  const read = (index) => {
    const acc = json.accessors[index], view = json.bufferViews[acc.bufferView];
    const stride = view.byteStride || 12, base = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new Float32Array(acc.count * 3);
    for (let i = 0; i < acc.count; i++) for (let k = 0; k < 3; k++) out[i * 3 + k] = bin.readFloatLE(base + i * stride + k * 4);
    return out;
  };
  const parts = {};
  for (const p of json.meshes[0].primitives) {
    parts[json.materials[p.material].name] = { position: read(p.attributes.POSITION), normal: p.attributes.NORMAL === undefined ? null : read(p.attributes.NORMAL) };
  }
  return parts;
}
const range = (a, k) => { let lo = Infinity, hi = -Infinity; for (let i = k; i < a.length; i += 3) { lo = Math.min(lo, a[i]); hi = Math.max(hi, a[i]); } return [lo, hi]; };
const plateOf = (pos) => { const ys = []; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) < 0.95) ys.push(pos[i + 1]); return [Math.min(...ys), Math.max(...ys)]; };
const stripOf = (pos) => { let lo = Infinity; for (let i = 0; i < pos.length; i += 3) if (Math.abs(pos[i]) > 1) lo = Math.min(lo, pos[i + 1]); return lo; };

test("the file as Arena made it: the sign plate floats below the beam, the emblem lies flat (the red state)", () => {
  const { wet, trim } = gate("fable");
  assert.ok(stripOf(wet.position) - plateOf(wet.position)[1] > 0.4, "plate top well under the beam strip");
  const [y0, y1] = range(trim.position, 1);
  assert.ok(y1 - y0 < 0.1, "emblem thin in y: lying flat");
});

for (const planet of PLANETS) {
  test(`${planet}: the plate hangs from the beam and the emblem stands on its face`, () => {
    const { wet, trim } = gate(planet);
    const before = plateOf(wet.position);
    const plate = seatGatePlate(wet.position);
    assert.ok(plate, "plate found");
    const [bottom, top] = plateOf(wet.position);
    assert.ok(Math.abs(top - stripOf(wet.position)) < 1e-4, `plate top ${top} meets the beam strip`);
    assert.ok(Math.abs(bottom - before[0]) < 1e-4, "plate bottom stays");
    // Only the plate moved; the strip under the beam keeps its place.
    assert.deepEqual(range(wet.position, 0), range(gate(planet).wet.position, 0));

    const faces = (k) => { let n = 0; for (let i = k; i < trim.normal.length; i += 3) if (Math.abs(trim.normal[i]) > 0.99) n++; return n; };
    const flatFaces = faces(1);
    assert.equal(standGateEmblem(trim.position, trim.normal, plate), true);
    const [ey0, ey1] = range(trim.position, 1), [ez0, ez1] = range(trim.position, 2);
    assert.ok(ey1 - ey0 > 0.4, `emblem upright: ${ (ey1 - ey0).toFixed(2) } m tall`);
    assert.ok(ez1 - ez0 < 0.1, "emblem thin in depth");
    assert.ok(ey0 > bottom && ey1 < top, "emblem within the plate");
    assert.ok(ez1 <= plate.back + 1e-4, "emblem on the back face, not inside the plate");
    // Normals turned with it: the broad faces that looked up and down now look along the road.
    assert.ok(flatFaces > 0);
    assert.equal(faces(2), flatFaces, "broad faces of the emblem face ±z");
    // A second pass changes nothing.
    const snap = Float32Array.from(trim.position);
    assert.equal(standGateEmblem(trim.position, trim.normal, plate), false);
    assert.deepEqual(trim.position, snap);
  });
}
