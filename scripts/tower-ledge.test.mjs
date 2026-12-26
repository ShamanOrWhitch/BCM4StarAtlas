// IDEA-152: the Tower pilot takes the edge of a slab with the hands and pulls up.
// Runs Tower's own frame update against Crew Core on real slab geometry; rendering is out of scope.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (path) => readFileSync(new URL("../mini-sim/" + path, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const core = read("assets/js/crew-core.js"), tower = read("tower/assets/js/tower.js");
const cut = (start, end) => {
  const from = tower.indexOf(start), to = tower.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, "Missing Tower section: " + start.trim());
  return tower.slice(from, to);
};
const fixture = new vm.Script(`
  const CONFIG={},status={},doorTransit=[null,null],platformMeshes=[];
  const towerTiltTurn=()=>0;
  ${cut("  function mulberry32(", "  function configAssets(")}
  ${cut("  function angleDelta(", "  // Crew background cutout")}
  ${cut("  function generateTower(", "  function boot(")}
  ${cut("    const radius =", "    const cameras =")}
  ${cut("    function cellBaseY(", "    function cellWorldPosition(")}
  ${cut("    function surfaceCandidates(", "    function resetAfterHazard(")}
  let resets=0;
  function resetAfterHazard(){resets++;players[0].finished=true;}
  ${cut("    function syncLiftRide(", "    function updatePlayerVisual(")}
  const tower=generateTower(1);
  const cell={level:10,sector:5,surface:"platform",...cellOptions};
  tower.cells=new Map([["10:5",cell]]);
  if(neighbour)tower.cells.set("10:"+(5-side),{level:10,sector:5-side,surface:"platform"});
  const playerCrewProfiles=[window.BCMCrewCore.readCrewProfile({species})];
  const scale=window.BCMCrewCore.crewBodyDimensions(window.BCMCrewCore.crewSize(species)*2.15/1.8);
  const p=players[0],control=controls[0];
  const half=Math.atan2(platformWidth/2,radius+1.2);
  const top=cellWorldY(cell)+0.6;
  const edge=cell.sector*sectorWidth()-side*half;
  const away=neighbour?0.05:0.45*scale.scale;
  Object.assign(p,{angle:edge-side*away/playerWallRadius,radial:playerWallRadius,grounded:false,vy:vy,
    y:top-scale.hangDrop+0.12+0.1,fallStartY:top});
  p.parkour.airJumpsUsed=1;p.parkour.sinceGround=1;
  const run=(frames,keys)=>{for(const k of ["KeyA","KeyD","KeyS","Space"])control.key(k,keys.includes(k));
    for(let i=0;i<frames;i++){updatePlayer(0,dt);trace.push({y:p.y,angle:p.angle,hang:!!p.hang,pulling:!!p.hang?.pulling});}};
  const trace=[];
  const toward=side>0?"KeyD":"KeyA",back=side>0?"KeyA":"KeyD";
  const at=()=>({hang:!!p.hang,grounded:p.grounded,cell:p.currentCell===cell,rise:p.y-(cellWorldY(cell)+0.72),
    inside:side*(p.angle-edge)*playerWallRadius,vy:p.vy,resets,regrab:p.ledgeRegrab});
  scenario({run,at,p,cell,tower,toward,back,trace,scale,platformMeshes,edge,playerWallRadius,top});
`, { filename: "tower-ledge-fixture.js" });

function play(scenario, options = {}) {
  const context = vm.createContext({ window: {}, performance, scenario, species: "Human", side: 1, dt: 1 / 60,
    vy: -2, cellOptions: {}, neighbour: false, ...options });
  vm.runInContext(core, context);
  fixture.runInContext(context);
}

for (const species of ["Human", "Sogmian", "Ustur", "Mierese", "Photoli", "High Punaab", "Profound Punaab"])
  test(`${species}: holding towards the edge grips it and pulls up onto the slab, both sides`, () => {
    for (const side of [1, -1]) for (const dt of [1 / 60, 0.034]) play(({ run, at, toward, trace }) => {
      run(3, [toward]);
      assert.ok(at().hang, "gripped");
      for (let i = 0; i < 1.3 / dt && !at().grounded; i++) run(1, [toward]);
      assert.ok(trace.some((f) => f.pulling), "the pull-up is a visible phase, not a jump in place");
      const end = at();
      assert.equal(end.grounded, true); assert.equal(end.cell, true); assert.equal(end.resets, 0);
      assert.ok(Math.abs(end.rise) < 1e-6, "stands on the slab");
      for (let i = 1; i < trace.length; i++) assert.ok(trace[i].y - trace[i - 1].y < 0.45, "no teleport up");
    }, { species, side, dt });
  });

test("released stick keeps hanging; jump pulls up; pressing back lets go", () => {
  play(({ run, at, toward }) => {
    run(3, [toward]); run(90, []);
    assert.ok(at().hang);
    run(1, ["Space"]); run(60, []);
    assert.ok(at().grounded && at().cell);
  });
  play(({ run, at, toward, back }) => {
    run(3, [toward]); run(2, [back]);
    assert.equal(at().hang, false); assert.ok(at().vy < 0); assert.ok(at().regrab > 0);
  });
});

test("no grip without a held direction, while rising fast, or in a fast fall", () => {
  play(({ run, at }) => { run(10, []); assert.equal(at().hang, false); });
  play(({ run, at, toward }) => { run(1, [toward]); assert.equal(at().hang, false); }, { vy: 9 });
  play(({ run, trace, toward }) => { run(8, [toward]); assert.ok(!trace.some((f) => f.hang)); }, { vy: -20 });
});

test("hands never pull onto lava, fire or a danger box, nor into the seam between two slabs", () => {
  for (const cellOptions of [{ surface: "lava" }, { surface: "lift", liftHazard: "lava" }, { object: "fire" }, { object: "dangerbox" }])
    play(({ run, trace, toward }) => { run(10, [toward]); assert.ok(!trace.some((f) => f.hang)); }, { cellOptions });
  play(({ run, trace, toward }) => { run(10, [toward]); assert.ok(!trace.some((f) => f.hang)); }, { neighbour: true });
});

test("a hanging pilot follows a moving lift, and lets go when it retracts into the wall", () => {
  play(({ run, at, p, cell, platformMeshes, toward }) => {
    const angle = Math.PI * 2 * 5 / 18, r = 9.6;
    const mesh = { userData: { cell }, position: { x: Math.sin(angle) * r, y: 0, z: Math.cos(angle) * r } };
    platformMeshes.push(mesh);
    mesh.position.y = p.y - 0.22 - 0.6 + 1.24 * 1.2; // the edge is within reach of the hands
    run(3, [toward]);
    assert.ok(at().hang);
    const y = p.y;
    mesh.position.y += 0.2; run(1, []);
    assert.ok(Math.abs(p.y - y - 0.2) < 1e-6, "carried up");
    mesh.position.x *= 0.7; mesh.position.z *= 0.7; run(1, []);
    assert.equal(at().hang, false);
  }, { cellOptions: { surface: "lift", motion: "vertical" } });
});

test("a bird knock or a reset ends the grip and is not undone by it", () => {
  play(({ run, at, p, toward }) => {
    run(3, [toward]); assert.ok(at().hang);
    p.vy = -6; p.angle += 0.4; p.knockUntil = performance.now() + 500;
    const angle = p.angle;
    run(1, []);
    assert.equal(at().hang, false); assert.ok(Math.abs(p.angle - angle) < 0.05); assert.ok(p.vy < -5);
  });
});

test("the figure draws the grip and the wall coordinate the hands aim at", () => {
  const visual = cut("    function updatePlayerVisual(", "    function updateCamera(");
  assert.match(visual, /hanging: !!p\.hang/);
  assert.match(visual, /grip: p\.hang/);
  assert.match(visual, /along: a \* playerWallRadius \+ along/);
  // How the hands use it is measured in scripts/crew-mantle.test.mjs.
});
