import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

// BUG-083: a solo pilot with one pad opened the hold of a two-berth ship and the pad jumped to the second crew member.
const src = readFileSync(new URL("../mini-sim/assets/js/hull-dive.js", import.meta.url), "utf8");
const start = src.indexOf("function readAssignedGamepads(");
let depth = 0, end = src.indexOf("{", start);
for (let i = end; i < src.length; i++) { if (src[i] === "{") depth++; else if (src[i] === "}" && --depth === 0) { end = i + 1; break; } }
const fn = src.slice(start, end);

function assign({ pads, players, mode, padIndex }) {
  const ctx = { navigator: { getGamepads: () => pads.map((id, index) => ({ id, index, connected: true })) },
    window: { BCMMiniSimSession: { mode } }, players: Array.from({ length: players }) };
  vm.createContext(ctx);
  return JSON.parse(vm.runInContext(`${fn}; JSON.stringify(readAssignedGamepads(${JSON.stringify(padIndex)}).map((p) => p && p.id))`, ctx));
}

test("solo session, one pad, two-berth ship: the pad stays with the pilot", () => {
  assert.deepEqual(assign({ pads: ["pad"], players: 2, mode: "single" }), ["pad", null]);
});

test("local two-player keeps keyboard P1 + pad P2", () => {
  assert.deepEqual(assign({ pads: ["pad"], players: 2, mode: "local" }), [null, "pad"]);
});

test("two pads still go to P1 and P2", () => {
  assert.deepEqual(assign({ pads: ["a", "b"], players: 2, mode: "single" }), ["a", "b"]);
});

test("Calico's single hold occupant retains the gamepad that boarded", () => {
  assert.deepEqual(assign({ pads: ["P1", "P2"], players: 1, mode: "multi", padIndex: 1 }), ["P2", null]);
  assert.deepEqual(assign({ pads: ["P1"], players: 1, mode: "multi", padIndex: 1 }), [null, null]);
});

test("BUG-083 disconnect leaves pilot vacant and preserves P2 during a hold visit",()=>{
  let pads=[];
  const read=vm.runInNewContext(fn+";readAssignedGamepads",{
    players:[{},{}],window:{BCMMiniSimSession:{mode:"local"}},navigator:{getGamepads:()=>pads}
  });
  const p1={index:0,id:"pilot",connected:true},p2={index:1,id:"engineer",connected:true};
  const ids=()=>Array.from(read(),p=>p?.id??null);
  pads=[p1,p2];assert.deepEqual(ids(),["pilot","engineer"]);
  pads=[p2];assert.deepEqual(ids(),[null,"engineer"]);
  pads=[{...p1,id:"visitor"},p2];assert.deepEqual(ids(),[null,"engineer"]);
  pads=[p1,p2];assert.deepEqual(ids(),["pilot","engineer"]);
});
