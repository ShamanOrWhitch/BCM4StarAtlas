// Owner 17.12 (P3): the hall/island body must follow the NFT's race. "High Punaab" carries "punaab" too.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../src/game/ships.ts", import.meta.url), "utf8");
const body = src.slice(src.indexOf("export function characterPath"), src.indexOf("}", src.indexOf("export function characterPath")));
const at = (s) => body.indexOf(s);
test("High Punaab is matched before the plain punaab/profound branch", () => {
  assert.ok(at('includes("high")') > 0, "high branch present");
  assert.ok(at('includes("high")') < at('includes("punaab")'), "high must come first");
  assert.match(body, /high\/high_prototype\.glb/);
  assert.match(body, /profound\/profound_prototype\.glb/);
});
