// BUG-052 (owner 03.12.2026): "карта сделана плохо, она должна быть самостоятельной на основе предложенной, с отдельной
// возможностью заглянуть в разные сектора, как у нас было организовано ранее, — сферами и летающими корабликами … ещё
// хотелось бы видеть все корабли". Galia's own map: any SAGE sector opens in 3D — its star, its planets as spheres,
// ships flying (the repository's ship models); on its own address, so the site's "#/map" hook does not hide it.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = (p: string) => readFileSync(new URL("../../" + p, import.meta.url), "utf8");

test("every SAGE sector has its own 3D plan: a star of its kind, planets as spheres, ships flying", async () => {
  const mod = await import("./sector-plan.ts").catch(() => null);
  assert.ok(mod && typeof mod.sectorPlan === "function", "a sector cannot be looked into: the map opens only the three CSS");
  const { SAGE_STARS } = await import("./sage-plane.ts");
  const seen = new Set<string>();
  for (const star of SAGE_STARS) {
    const plan = mod.sectorPlan(star);
    assert.ok(plan.star.radius > 0 && plan.star.color.startsWith("#"));
    assert.ok(plan.planets.length >= 1 && plan.planets.length <= 6, `${star.name} [${star.x}, ${star.y}]: ${plan.planets.length} planets`);
    assert.ok(plan.ships.length >= 3 && plan.ships.length <= 8, `${star.name}: ${plan.ships.length} ships`);
    for (const p of plan.planets) assert.ok(p.orbit > plan.star.radius * 1.5, "a planet inside its star");
    for (const s of plan.ships) assert.ok(mod.SECTOR_SHIPS.some((m) => m.id === s.model), `unknown ship model ${s.model}`);
    assert.deepEqual(mod.sectorPlan(star), plan, "a sector looks different on every visit");
    seen.add(JSON.stringify(plan.planets.map((p) => [p.color, Math.round(p.orbit * 10)])));
  }
  assert.ok(seen.size >= SAGE_STARS.length * 0.8, "the sectors all look the same");
  // The star's look follows its kind: a giant is bigger than a dwarf.
  const giant = SAGE_STARS.find((s) => s.kind === 4)!, dwarf = SAGE_STARS.find((s) => s.kind === 0)!;
  assert.ok(mod.sectorPlan(giant).star.radius > mod.sectorPlan(dwarf).star.radius);
  // Ships come from the repository's models (mini-sim/assets/mesh/ships), noses on +z.
  const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json")).families as Array<{ id: string; flight: string; nose?: string }>;
  for (const m of mod.SECTOR_SHIPS) {
    const fam = catalog.find((f) => f.id === m.id);
    assert.ok(fam && fam.flight === m.file && fam.nose === "+z", `${m.id} is not a +z flight model of the catalogue`);
  }
});

test("the map has its own address in the WordPress desk; the menu goes there", () => {
  const nav = read("src/components/app-nav.tsx");
  assert.match(nav, /#\/sectors/, "the desk menu still opens #/map, which the site's script turns into the Mini-Sim Warp map");
  const main = read("src/wp/main.tsx");
  assert.match(main, /startsWith\("\/sectors"\)/, "the desk does not open its map on #/sectors");
});

test("all ships: every ship bubble on the market, an 'all' list in the fleet", () => {
  const market = read("src/routes/market.tsx");
  assert.match(market, /title="Корабли"[\s\S]{0,200}limit=\{0\}/, "the market still shows only the first 42 ships");
  const ships = read("src/routes/ships.tsx");
  assert.match(ships, /"all"/, "the fleet has no list of all ships");
});
