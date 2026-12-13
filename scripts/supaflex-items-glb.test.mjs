// SupaFlex item models from Dr Arena (rock, exit, chip, diskette, pill, button).
// The committed GLBs must be exactly what tools/supaflex/generate-items.mjs builds, and stay in budget.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const library = join(root, "mini-sim/first-planet/mesh/library/supaflex");
const names = ["rock", "exit", "chip", "diskette", "pill", "button"].map((n) => `supaflex_item_${n}.glb`);

function triangles(buf) {
  assert.equal(buf.readUInt32LE(0), 0x46546c67, "glTF magic");
  const json = JSON.parse(buf.subarray(20, 20 + buf.readUInt32LE(12)).toString("utf8"));
  let n = 0;
  for (const mesh of json.meshes) for (const p of mesh.primitives) n += json.accessors[p.indices].count / 3;
  return n;
}

test("the generator rebuilds the committed item GLBs byte for byte", () => {
  const out = mkdtempSync(join(tmpdir(), "supaflex-items-"));
  try {
    execFileSync(process.execPath, [join(root, "tools/supaflex/generate-items.mjs"), out], { stdio: "pipe" });
    for (const name of names) {
      assert.ok(readdirSync(out).includes(name), `${name} generated`);
      assert.deepEqual(readFileSync(join(out, name)), readFileSync(join(library, name)), `${name} matches the generator`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("each item stays within 1500 triangles and 100 KiB", () => {
  for (const name of names) {
    const buf = readFileSync(join(library, name));
    assert.ok(buf.length <= 100 * 1024, `${name}: ${buf.length} bytes`);
    assert.ok(triangles(buf) <= 1500, `${name}: ${triangles(buf)} triangles`);
  }
});

test("the six item GLBs are consumed by existing cell meshes and exit states remain separate", () => {
  const src = readFileSync(join(root, "mini-sim/first-planet/src/game/supaflex/view.ts"), "utf8");
  assert.match(src, /const ITEM_FILES = \["rock", "chip", "exit", "pill", "diskette", "button"\]/);
  assert.match(src, /libraryUrl\("supaflex\/supaflex_item_" \+ file \+ "\.glb"\)/);
  assert.match(src, /mesh\.geometry = item\.geometry/);
  assert.match(src, /itemExtraTriangles \+ extra <= ITEM_EXTRA_TRIANGLE_BUDGET/);
  assert.match(src, /hidden\.parent\.remove\(hidden\)/);
  const exit = readFileSync(join(library, "supaflex_item_exit.glb"));
  const json = JSON.parse(exit.toString("utf8", 20, 20 + exit.readUInt32LE(12)));
  assert.ok(json.nodes.some(n => n.name === "closed_state"));
  assert.ok(json.nodes.some(n => n.name === "open_state"));
  for (const name of names) {
    const bytes = readFileSync(join(library,name));
    const gltf = JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
    assert.equal(gltf.images?.length || 0, 0, name);
  }
  const selector = src.slice(src.indexOf("export function stockItemKey("),src.indexOf("const ITEM_WIDTH:"));
  const executable = selector.replace("export function","function").replace("cell: string, exitOpen: boolean): ItemKey | null","cell, exitOpen)");
  const pick = Function(executable + "; return stockItemKey")();
  for(const [cell, expected] of [["o","rock"],["*","chip"],["p","pill"],["f","diskette"],["_","button"]]) assert.equal(pick(cell,false),expected);
  assert.equal(pick("E",false),"exitShut"); assert.equal(pick("E",true),"exitOpen");
  for(const cell of ["G","D","O","#","."," "]) assert.equal(pick(cell,true),null);
});

test("V2 mobs retain v1 budgets and animation nodes; two hole rings are consumed", () => {
  const src = readFileSync(join(root,"mini-sim/first-planet/src/game/supaflex/view.ts"),"utf8");
  const get = file => { const bytes=readFileSync(join(library,file)); return JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12))); };
  const cost = j => {const p=j.meshes.flatMap(m=>m.primitives);return [p.reduce((n,x)=>n+j.accessors[x.indices].count/3,0),p.length];};
  for(const kind of ["b","d","s","k","r","w"]){
    const old=get("supaflex_mob_"+kind+".glb"), v2=get("mobs-v2/supaflex_mob_"+kind+".glb");
    assert.deepEqual(cost(v2),cost(old)); assert.equal(v2.images?.length||0,0);
  }
  const names = new Set(get("mobs-v2/supaflex_mob_b.glb").nodes.map(n=>n.name));
  for(const n of ["leg_L1","leg_L2","leg_L3","leg_R1","leg_R2","leg_R3"]) assert.ok(names.has(n));
  assert.match(src,/parts\.leg_L1 \? V2_BEETLE_LEGS/);
  assert.match(src,/parts\.body_rise\.visible = mb\.mode === "up"/);
  assert.ok(src.includes("supaflex/mobs-v2/supaflex_mob_"));
  assert.ok(src.includes("supaflex/mobs-v2/supaflex_hole_"));
  for(const color of ["green","yellow"]) assert.deepEqual(cost(get("mobs-v2/supaflex_hole_"+color+".glb")),[320,2]);
  assert.match(src,/mesh\.geometry = hole/);
  assert.match(src,/const MOB_KINDS = \["b", "d", "s", "k", "r", "w"\]/);
});
