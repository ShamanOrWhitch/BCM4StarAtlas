import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import vm from "node:vm";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const source = read("mini-sim/tower/assets/js/tower.js");
function section(a,b) {
  const start = source.indexOf(a), end = source.indexOf(b,start+a.length);
  assert.ok(start >= 0 && end > start, a);
  return source.slice(start,end);
}
const generate = new Function("CONFIG", section("  function mulberry32(","  function configAssets(") +
  section("  function generateTower(","  function boot(") + ";return generateTower")({});

test("Every default Tower seed in the regression sample has main-route ice", () => {
  const missing=[];
  for (let seed=0; seed<128; seed++) {
    const tower=generate(seed);
    const route=[...tower.cells.values()].filter(c=>c.route);
    if (!route.some(c=>c.surface==="ice")) missing.push(seed);
    for (const c of route) {
      if (c.object==="door" || c.object==="landing" || c.level===1 || c.level===tower.levels-2)
        assert.notEqual(c.surface,"ice", "unsafe approach: "+seed);
    }
  }
  assert.deepEqual(missing,[], "missing main-route ice seeds");
});

test("Real Crew movement retains ice and lift momentum after input release, unlike dry slabs", () => {
  const traction=new Function(section("    function towerTraction(","    function updatePlayer(")+";return towerTraction")();
  const context=vm.createContext({window:{}});
  vm.runInContext(read("mini-sim/assets/js/crew-core.js"),context);
  const horizontal=context.window.BCMCrewCore.motion.horizontal;
  for (const dt of [1/30,1/60]) {
    for (const cell of [{surface:"ice"},{surface:"lift",liftHazard:"ice"}]) {
      const ice=traction(cell,true,2.2), dry=traction({surface:"platform"},true,2.2);
      let v=0;
      for(let i=0;i<Math.round(.5/dt);i++) v=horizontal(v,1,dt,true,ice);
      const initial=v;
      let d=v;
      for(let i=0;i<Math.round(.25/dt);i++) {
        v=horizontal(v,0,dt,true,ice);
        d=horizontal(d,0,dt,true,dry);
      }
      assert.ok(initial>0 && v>initial*.6 && v<initial);
      assert.equal(d,0);
    }
  }
});
