import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// BUG-070: a standing player gave mobs a tick every 150 ms (~7 cells/s) — unplayable for a human, unseen by the
// tick-by-tick critic bot. The idle world tick must leave a human time to think.
const src = readFileSync(new URL("../mini-sim/first-planet/src/game/supaflex/input.ts", import.meta.url), "utf8");
const repeat = Object.fromEntries([...src.match(/export const REPEAT = \{([^}]*)\}/)[1].matchAll(/(\w+):\s*(\d+)/g)].map((m) => [m[1], +m[2]]));

test("mobs move at most ~2 cells a second while the player stands still", () => {
  assert.ok(repeat.wait >= 450, `idle tick ${repeat.wait} ms`);
});

test("a held direction still answers quickly", () => {
  assert.ok(repeat.delay <= 200 && repeat.every <= 130, JSON.stringify(repeat));
});

test("SupaFlex ignores stick noise on two weak axes and contradictory D-pad directions",()=>{
  const fn=src.slice(src.indexOf("export function padDir("),src.indexOf("export type Stepper"))
    .replace("export function padDir(pad: PadLike | null | undefined): Dir | null","function padDir(pad)")
    .replace("(i: number)","(i)");
  const padDir=new Function("const DEAD=.35;"+fn+";return padDir")();
  const pad=(x,y,pressed=[])=>({axes:[x,y],buttons:Array.from({length:17},(_,i)=>({pressed:pressed.includes(i),value:0}))});
  assert.equal(padDir(pad(.28,.28)),null);
  assert.equal(padDir(pad(.6,.4)),"R");
  assert.equal(padDir(pad(-.4,-.6)),"U");
  assert.equal(padDir(pad(.8,0,[12,13])),null);
  assert.equal(padDir(pad(.8,0,[12,13,14])),"L");
  assert.equal(padDir(pad(Infinity,0)),null);
  assert.equal(padDir(pad(0,0,[15])),"R");
});
