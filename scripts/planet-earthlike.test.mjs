// Owner 29.11.2026, two pictures: "Опус и Fable вот такие" — living Earth-like worlds. Opus: green and ochre
// continents with snowy ranges, blue seas, city lights, a ringed planet beside it. Fable: a cloudy world with
// cyclone spirals and turquoise shallows. Pearce stays the ocean world with small islands, so the three differ.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const src = readFileSync(new URL("../mini-sim/assets/js/sector-look.js", import.meta.url), "utf8");
const ctx = { console, document: null };
ctx.window = ctx;
vm.createContext(ctx);
vm.runInContext(src, ctx);
const L = ctx.BCMSectorLook;

test("Opus: continents, snowy ranges, city lights, a ringed planet beside it", () => {
  const o = L.lookFor("opus");
  assert.equal(o.surface.kind, "continents", `Opus is ${o.surface.kind}`);
  assert.ok(o.surface.cityLights, "Opus has no city lights");
  assert.ok(o.companion && o.companion.ring, "no ringed planet beside Opus");
});

test("Fable: cyclones over a living world with turquoise shallows", () => {
  const f = L.lookFor("fable");
  assert.equal(f.surface.kind, "cyclones", `Fable is ${f.surface.kind}`);
  assert.ok(f.surface.cyclones >= 2, "Fable has fewer than two cyclones");
});

test("the three Earth-like worlds stay three different planets", () => {
  const kinds = ["opus", "fable", "pearce"].map((id) => L.lookFor(id).surface.kind);
  assert.equal(new Set(kinds).size, 3, kinds.join(","));
  assert.match(src, /emissiveMap/, "city lights do not glow on the dark side");
});
