// Which planet stands at a station is written in five places (owner 30.11.2026: ONI CSS → Akenat; Fable is its own
// planet). 0.17.7 shipped with one of them still saying "Fable" for ONI CSS while the other four said Akenat: the
// swap of 30.11 touched four copies and missed sage-map-core.js. The copies need not be the full list — the Warp
// mirror leaves out orbis/battle on purpose, the two faction tables carry one key per faction — but no copy may
// contradict the canon on a key both have. Canon: planet-landing.js ALIASES, read through BCMPlanetLanding.idFrom.
// (Dr Fable's review of 07.12.2026: agreement on the intersection, case folded, a table that does not load fails.)
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const norm = (s) => String(s ?? "").trim().toLowerCase();

/** The canon, as the game itself answers it. */
function loadCanon() {
  const ctx = { console };
  ctx.window = ctx;
  vm.createContext(ctx);
  vm.runInContext(read("mini-sim/assets/js/planet-ids.js"), ctx, { filename: "planet-ids.js" });
  vm.runInContext(read("mini-sim/assets/js/planet-landing.js"), ctx, { filename: "planet-landing.js" });
  const idFrom = ctx.BCMPlanetLanding && ctx.BCMPlanetLanding.idFrom;
  assert.equal(typeof idFrom, "function", "BCMPlanetLanding.idFrom did not load");
  return (key) => norm(idFrom(key));
}

/** A copy lives inside a closure (or a TS module), so it is read as the object literal the file holds. */
function tableIn(file, pattern) {
  const src = read(file);
  const m = src.match(pattern);
  assert.ok(m, `${file}: the table was not found — the test must fail, not skip`);
  const table = vm.runInNewContext("(" + m[1] + ")");
  assert.ok(table && typeof table === "object" && Object.keys(table).length, `${file}: the table is empty`);
  return table;
}

const COPIES = {
  "deep-space-warp.js WARP_NEARBY_LANDING_ALIASES": ["mini-sim/assets/js/deep-space-warp.js", /var WARP_NEARBY_LANDING_ALIASES = (\{[\s\S]*?\});/],
  "sector-look.js CSS_PLANET_LOOK": ["mini-sim/assets/js/sector-look.js", /var CSS_PLANET_LOOK = (\{[^}]*\});/],
  "sage-map-core.js CSS_PLANET": ["mini-sim/assets/js/sage-map-core.js", /const CSS_PLANET = (\{[^}]*\});/],
  "first-planet planet.ts ALIASES": ["mini-sim/first-planet/src/game/island/planet.ts", /const ALIASES: Record<string, PlanetId> = (\{[\s\S]*?\});/],
};

/** Every key of the copy is known to the canon and names the same planet. Returns the disagreements. */
function disagreements(canon, table) {
  const out = [];
  for (const [key, value] of Object.entries(table)) {
    const want = canon(key);
    if (!want) out.push(`"${key}" is not in the canon`);
    else if (norm(value) !== want) out.push(`"${key}" → "${value}", the canon says "${want}"`);
  }
  return out;
}

const canon = loadCanon();

test("the canon knows each station and each planet, and the stations land on their planets", () => {
  assert.equal(canon("oni"), "akenat");
  assert.equal(canon("mud"), "pearce");
  assert.equal(canon("ustur"), "ioki");
  const PLANETS = new Set(["first", "akenat", "pearce", "ioki", "fable", "opus", "orbis", "battle"]);
  for (const id of PLANETS) assert.equal(canon(id), id, `the canon does not land on "${id}"`);
});

test("the check itself catches the 0.17.7 table (ONI CSS → Fable)", () => {
  assert.deepEqual(disagreements(canon, { oni: "Fable", mud: "Pearce", ustur: "Ioki" }), ['"oni" → "Fable", the canon says "akenat"']);
});

for (const [name, [file, pattern]] of Object.entries(COPIES)) {
  test(`${name} agrees with planet-landing.js on every key it has`, () => {
    assert.deepEqual(disagreements(canon, tableIn(file, pattern)), [], `${name} contradicts the canon`);
  });
}
