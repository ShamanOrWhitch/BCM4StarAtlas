// Which planet stands at a station (owner 30.11.2026: ONI CSS → Akenat; Fable is its own planet). 0.17.7 shipped
// with the Warp map still saying "Fable" for ONI CSS while the landing said Akenat: the swap of 30.11 touched four
// copies of the table and missed one. Since D-185 the page scripts read one table, planet-ids.js (BCMPlanetIds).
// This test checks by behaviour where it can (Dr Fable's review of 07.12.2026: "для станции X карта называет ту же
// планету, что и посадка"), and by the table's text only where nothing else can be run:
//   - the Warp map's title, the radar's colour and the landing all name the same planet for every station on the map;
//   - First Planet (planet.ts, a separate build with its own copy) answers like BCMPlanetIds for every name;
//   - the Warp mirror (deep-space-warp.js, the fallback when planet-ids.js did not load; it lives inside the module's
//     closure, so its table is read as text) never contradicts BCMPlanetIds.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const norm = (s) => String(s ?? "").trim().toLowerCase();

function page() {
  const ctx = { console, URLSearchParams, document: { createElement: () => ({ getContext: () => null }) } };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ["star-base.js", "planet-ids.js", "sector-look.js", "sage-map.js", "galia-lore.js", "sage-map-core.js", "planet-landing.js"]) {
    vm.runInContext(read("mini-sim/assets/js/" + f), ctx, { filename: f });
  }
  assert.equal(typeof ctx.BCMPlanetIds?.idFrom, "function", "planet-ids.js did not load");
  return ctx;
}

/** Every key of the copy is known to the canon and names the same planet. Returns the disagreements. */
function disagreements(canon, table) {
  const out = [];
  for (const [key, value] of Object.entries(table)) {
    const want = norm(canon(key));
    if (!want) out.push(`"${key}" is not in the canon`);
    else if (norm(value) !== want) out.push(`"${key}" → "${value}", the canon says "${want}"`);
  }
  return out;
}

const w = page();
const canon = (k) => w.BCMPlanetIds.idFrom(k);

test("the canon knows each station and each planet, and the stations land on their planets", () => {
  assert.equal(canon("oni"), "akenat");
  assert.equal(canon("mud"), "pearce");
  assert.equal(canon("ustur"), "ioki");
  for (const id of ["first", "akenat", "pearce", "ioki", "fable", "opus", "orbis", "battle"]) assert.equal(canon(id), id);
});

test("for every station on the map, the Warp map, the radar and the landing name the same planet", () => {
  const core = w.BCMSageMapCore, look = w.BCMSectorLook;
  assert.ok(core.css.length >= 3, "the map lists no stations");
  for (const css of core.css) {
    const landing = w.BCMPlanetLanding.planetId({ search: "", sessionPlanet: null, sector: { x: css.x, y: css.y }, core });
    const title = core.sectorTitle(css.x, css.y);
    assert.equal(norm(title.split(" · ")[0]), landing, `${css.name}: the map says "${title}", the landing goes to "${landing}"`);
    const near = look.neighboursOf(css.x + 1, css.y).find((n) => n.kind === "station" && n.x === css.x && n.y === css.y);
    assert.ok(near, `${css.name} is not seen from the next sector`);
    assert.equal(near.glow, look.lookFor(landing).light, `${css.name}: the radar colours it as another planet`);
  }
});

test("First Planet (planet.ts) answers like BCMPlanetIds for every name", async () => {
  const fp = await import("../mini-sim/first-planet/src/game/island/planet.ts");
  const names = Object.keys(w.BCMPlanetIds.aliases()).concat(["ONI", " Mud ", "nowhere", ""]);
  for (const name of names) assert.equal(fp.planetIdFrom(name), canon(name), `planet.ts planetIdFrom(${JSON.stringify(name)})`);
});

test("the Warp mirror never contradicts BCMPlanetIds", () => {
  const src = read("mini-sim/assets/js/deep-space-warp.js");
  const m = src.match(/var WARP_NEARBY_LANDING_ALIASES = (\{[\s\S]*?\});/);
  assert.ok(m, "deep-space-warp.js: the mirror table was not found — the test must fail, not skip");
  const table = vm.runInNewContext("(" + m[1] + ")");
  assert.ok(Object.keys(table).length >= 10, "the mirror table is nearly empty");
  assert.deepEqual(disagreements(canon, table), []);
});

test("the check itself catches the 0.17.7 table (ONI CSS → Fable)", () => {
  assert.deepEqual(disagreements(canon, { oni: "Fable", mud: "Pearce", ustur: "Ioki" }), ['"oni" → "Fable", the canon says "akenat"']);
});
