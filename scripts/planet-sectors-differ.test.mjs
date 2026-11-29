// Owner 29.11.2026 (live screenshot of Twinsun): "Twinsun почему также выглядит как ONI CSS до сих пор … сектора с
// планетами опять одинаковые, пожалуйста, ну просто всё другое нужно делать у каждой планеты". Twinsun: two suns
// (owner 26.11.2026, IDEA-034; LBA's Twinsun as a genre reference only).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const warp = read("mini-sim/assets/js/deep-space-warp.js");

test("a Warp arrival at Twinsun is not taken for a return to ONI CSS", () => {
  const start = warp.indexOf("function isOniCssDestination(sector)");
  assert.ok(start > 0);
  let depth = 0, end = warp.indexOf("{", start);
  for (let i = end; i < warp.length; i += 1) {
    if (warp[i] === "{") depth += 1;
    if (warp[i] === "}") { depth -= 1; if (depth === 0) { end = i + 1; break; } }
  }
  const isOni = new Function(warp.slice(start, end) + "; return isOniCssDestination;")();
  assert.equal(isOni({ x: -40, y: 30, name: "ONI Central Space Station" }), true);
  assert.equal(isOni({ x: -40, y: 31, id: "twinsun", name: "Twinsun · пустыня, ушедшая с ONI" }), false, "Twinsun [-40, 31] is taken for ONI CSS");
  assert.equal(isOni({ id: "oni", name: "ONI CSS" }), true, "a record without coordinates is still known by its name");
});

const ctx = { console, document: null };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(read("mini-sim/assets/js/sector-look.js"), ctx);
const L = ctx.BCMSectorLook;

test("Twinsun has two suns over its poles and its own two-halved surface", () => {
  const t = L.lookFor("first");
  assert.equal(t.suns, "poles", `Twinsun's suns: ${t.suns}`);
  assert.equal(t.surface.kind, "twinsun");
  assert.equal(t.keepStation, false);
});

test("MUD and Ustur planets show their own faction bases, not the ONI CSS sphere", () => {
  for (const [id, faction] of [["pearce", "MUD"], ["ioki", "Ustur"]]) {
    const look = L.lookFor(id);
    assert.equal(look.keepStation, false, `${id} keeps the ONI CSS station`);
    assert.equal(look.base && look.base.faction, faction, `${id} has no ${faction} base`);
  }
});

test("each planet sector differs in more than colour: size and place in the sky", () => {
  const ids = ["fable", "first", "opus", "orbis", "pearce", "ioki"];
  const looks = ids.map((id) => L.lookFor(id));
  for (let i = 0; i < looks.length; i += 1) for (let j = i + 1; j < looks.length; j += 1) {
    const a = looks[i].planet, b = looks[j].planet;
    const sizeGap = Math.abs(a.radius - b.radius);
    const placeGap = Math.hypot(a.at[0] - b.at[0], a.at[1] - b.at[1], a.at[2] - b.at[2]);
    assert.ok(sizeGap >= 5 || placeGap >= 60, `${ids[i]} and ${ids[j]} stand alike: radius ${a.radius}/${b.radius}, ${placeGap.toFixed(0)} m apart`);
  }
  const kinds = new Set(looks.map((l) => l.surface.kind));
  assert.equal(kinds.size, looks.length, "two planets share a surface");
});
