// Which planet a name or a station stands for lives in one data file, planet-ids.js (window.BCMPlanetIds), not inside
// the landing module (Dr Fable's review of 07.12.2026: "выносить надо данные, а не модуль"). planet-landing.js keeps the
// landing behaviour and reads the ids from it; the Mini-Sim page and the Tower page both load the data file before
// the scripts that need it (WordPress dependencies, not luck).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page(files) {
  const ctx = { console, URLSearchParams };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}

test("planet-ids.js is the one table, and planet-landing.js answers from it", () => {
  const landing = read("mini-sim/assets/js/planet-landing.js");
  assert.doesNotMatch(landing, /oni:\s*"akenat"/, "planet-landing.js still holds a station → planet table of its own");
  assert.ok(existsSync(new URL("mini-sim/assets/js/planet-ids.js", ROOT)), "mini-sim/assets/js/planet-ids.js does not exist");
  const w = page(["mini-sim/assets/js/planet-ids.js", "mini-sim/assets/js/planet-landing.js"]);
  assert.equal(typeof w.BCMPlanetIds?.idFrom, "function");
  for (const [name, id] of [["oni", "akenat"], ["ONI", "akenat"], ["mud", "pearce"], ["ustur", "ioki"], ["twinsun", "first"],
    ["fable", "fable"], ["focus", "opus"], ["sphere", "orbis"], ["centre", "battle"], ["nowhere", null], ["", null]]) {
    assert.equal(w.BCMPlanetIds.idFrom(name), id, `BCMPlanetIds.idFrom(${JSON.stringify(name)})`);
    assert.equal(w.BCMPlanetLanding.idFrom(name), id, `BCMPlanetLanding.idFrom(${JSON.stringify(name)})`);
  }
  assert.deepEqual([...w.BCMPlanetIds.ids].sort(), ["akenat", "battle", "fable", "first", "ioki", "opus", "orbis", "pearce"]);
});

test("the Mini-Sim page loads planet-ids.js itself, before the map and the sector looks", () => {
  // Not through the Tower: bcm-mini-sim.php loads the Tower files only when tower/ is there (a partial upload).
  const php = read("mini-sim/bcm-mini-sim.php");
  const enqueue = php.match(/wp_enqueue_script\('bcm-planet-ids',\s*BCM_MINI_SIM_URL \. 'assets\/js\/planet-ids\.js',\s*array\(\),\s*BCM_MINI_SIM_VERSION,\s*(\w+)\)/);
  assert.ok(enqueue, "bcm-mini-sim.php does not enqueue planet-ids.js");
  assert.equal(enqueue[1], "false", "planet-ids.js must load in the head: sector-look.js runs there");
  for (const handle of ["bcm-sector-look", "bcm-sage-map-core"]) {
    const line = php.match(new RegExp("wp_enqueue_script\\('" + handle + "'[^;]*;"));
    assert.ok(line, handle + " is not enqueued");
    assert.match(line[0], /'bcm-planet-ids'/, handle + " does not depend on bcm-planet-ids");
  }
  assert.ok(php.indexOf("'bcm-planet-ids'") < php.indexOf("wp_enqueue_script('bcm-sector-look'"), "planet-ids.js is enqueued after sector-look.js");
  const shell = read("tools/minisim-qa/standalone-shell.html");
  assert.ok(shell.indexOf("planet-ids.js") < shell.indexOf("sector-look.js"), "the standalone page loads planet-ids.js after sector-look.js");
});

test("the Tower page loads planet-ids.js before planet-landing.js", () => {
  const php = read("mini-sim/tower/bcm-tower.php");
  assert.match(php, /'bcm-planet-ids',\s*plugins_url\('assets\/js\/planet-ids\.js'/, "bcm-tower.php does not enqueue planet-ids.js");
  assert.match(php, /'bcm-planet-landing',\s*plugins_url\('assets\/js\/planet-landing\.js'[^;]*array\('bcm-planet-ids'\)/,
    "planet-landing.js does not depend on bcm-planet-ids");
  const shell = read("tools/minisim-qa/standalone-shell.html");
  assert.ok(shell.indexOf("planet-ids.js") > 0 && shell.indexOf("planet-ids.js") < shell.indexOf("planet-landing.js"),
    "the standalone page does not load planet-ids.js before planet-landing.js");
});

// D-185 stages 3–4: the Warp map's station title and the radar's station colour follow BCMPlanetIds, not a table of
// their own. A catalogue where ONI CSS stands on Fable must show Fable on both; the real one shows Akenat.
function mapPage(catalogue) {
  const ctx = { console, URLSearchParams, document: { createElement: () => ({ getContext: () => null }) } };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ["star-base.js", "planet-ids.js"]) vm.runInContext(read("mini-sim/assets/js/" + f), ctx, { filename: f });
  if (catalogue) {
    const real = ctx.BCMPlanetIds;
    ctx.BCMPlanetIds = { idFrom: (name) => (Object.prototype.hasOwnProperty.call(catalogue, name) ? catalogue[name] : real.idFrom(name)), ids: real.ids, aliases: real.aliases };
  }
  for (const f of ["sector-look.js", "sage-map.js", "galia-lore.js", "sage-map-core.js"]) vm.runInContext(read("mini-sim/assets/js/" + f), ctx, { filename: f });
  return ctx;
}
const oniNeighbour = (w) => w.BCMSectorLook.neighboursOf(-41, 30).find((n) => n.kind === "station" && n.x === -40 && n.y === 30);

test("the Warp map names a station's planet from BCMPlanetIds", () => {
  assert.equal(mapPage(null).BCMSageMapCore.sectorTitle(-40, 30), "Akenat · ONI Central Space Station");
  assert.equal(mapPage({ oni: "fable" }).BCMSageMapCore.sectorTitle(-40, 30), "Fable · ONI Central Space Station",
    "sage-map-core.js does not take the station's planet from BCMPlanetIds");
});


test("the radar colours a station by its planet's look from BCMPlanetIds", () => {
  const real = mapPage(null), swapped = mapPage({ oni: "fable" });
  const fable = real.BCMSectorLook.lookFor("fable"), akenat = real.BCMSectorLook.lookFor("akenat");
  assert.equal(oniNeighbour(real).glow, akenat.light);
  assert.notEqual(akenat.light, fable.light, "the two looks must differ for this check to mean anything");
  assert.equal(oniNeighbour(swapped).glow, fable.light, "sector-look.js does not take the station's planet from BCMPlanetIds");
});
