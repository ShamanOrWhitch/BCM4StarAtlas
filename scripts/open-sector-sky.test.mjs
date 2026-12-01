// After BUG-054/055 (1 December 2026): every open sector was dressed with the "asteroid" sector look, whose grey-blue
// nebula shell (900 m) covers the sky of the sector's own kind (sector-space.js). Ice, dust, a nebula and the void all
// looked the same. Each open sector now wears a look made from its kind's palette (sector-kinds.js): its nebula, light
// and stars, no planet, no station, no landing.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
  ctx.window = ctx;
  vm.runInContext(read("mini-sim/assets/js/sector-kinds.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/sector-look.js"), ctx);
  return ctx;
}

test("each open kind has its own sky look, from its palette: no planet, no station, no landing", () => {
  const w = page();
  const kinds = w.BCMSectorKinds.KINDS;
  const open = Object.keys(kinds).filter((k) => !kinds[k].maze);
  assert.ok(open.length >= 6);
  const nebulas = new Set();
  for (const kind of open) {
    const look = w.BCMSectorLook.lookFor("open-" + kind);
    assert.ok(look, `there is no sky look for the open kind "${kind}": it wears the asteroid's grey nebula`);
    const P = kinds[kind].palette;
    assert.equal(look.nebula, P.nebula, `${kind}: the nebula is not the kind's own`);
    assert.equal(look.light, P.light, `${kind}: the light is not the kind's own`);
    assert.equal(look.planet, null, `${kind}: an open sector shows a planet`);
    assert.equal(look.keepStation, false, `${kind}: the ONI station stays in an open sector`);
    assert.ok(!look.landing, `${kind}: an open sector offers a landing`);
    nebulas.add(look.nebula);
  }
  assert.ok(nebulas.size >= open.length - 1, "the open kinds share one sky");
  assert.equal(w.BCMSectorLook.lookFor("open-no-such-kind"), null, "an unknown kind must not make up a sky");
});

test("the Warp dresses an open sector with its kind's look, not the asteroid's", () => {
  const warp = read("mini-sim/assets/js/deep-space-warp.js");
  const body = warp.slice(warp.indexOf("function enterOpenSector("), warp.indexOf("function arriveAtLoreSector("));
  assert.ok(body.length > 100);
  assert.doesNotMatch(body, /dressSector\("asteroid"/, "an open sector is still dressed as the asteroid (grey nebula over every kind)");
  assert.match(body, /dressSector\("open-" \+ info\.kind, sector\)/, "an open sector is not dressed with its kind's look");
});
