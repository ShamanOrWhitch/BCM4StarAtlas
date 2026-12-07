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

test("the Tower page loads planet-ids.js before planet-landing.js", () => {
  const php = read("mini-sim/tower/bcm-tower.php");
  assert.match(php, /'bcm-planet-ids',\s*plugins_url\('assets\/js\/planet-ids\.js'/, "bcm-tower.php does not enqueue planet-ids.js");
  assert.match(php, /'bcm-planet-landing',\s*plugins_url\('assets\/js\/planet-landing\.js'[^;]*array\('bcm-planet-ids'\)/,
    "planet-landing.js does not depend on bcm-planet-ids");
  const shell = read("tools/minisim-qa/standalone-shell.html");
  assert.ok(shell.indexOf("planet-ids.js") > 0 && shell.indexOf("planet-ids.js") < shell.indexOf("planet-landing.js"),
    "the standalone page does not load planet-ids.js before planet-landing.js");
});
