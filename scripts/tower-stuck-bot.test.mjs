// BUG-120 (owner 26.12.2026): «Где-то я умудрился застрять в текстуре, не помню где, куда-то прыгал».
// A robot plays whole generated towers through Tower's own frame update (moving lifts included, rendering is not) with
// the keys a player presses. It reports a pilot thrown aside in one frame, a pilot whose drawn body stays in a slab,
// and a pilot who keeps trying to move for three seconds and stays where they were.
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
  const CONFIG={},status={},doorTransit=[null,null],platformMeshes=[],objectMeshes=[];
  const towerTiltTurn=()=>0;
  let ascentMode=ascent,mode="single",resets=0,ended=false;
  const showEndLevelMarker=()=>{ended=true;},startNewTower=()=>{},interact=()=>{};
  ${cut("  function mulberry32(", "  function configAssets(")}
  ${cut("  function angleDelta(", "  // Crew background cutout")}
  ${cut("  function crewShieldSize(", "  // A separate shield oval")}
  ${cut("  function generateTower(", "  function boot(")}
  ${cut("    const radius =", "    const cameras =")}
  ${cut("    function cellBaseY(", "    function cellWorldPosition(")}
  ${cut("    function surfaceCandidates(", "    function resetAfterHazard(")}
  function resetAfterHazard(){resets++;}
  ${cut("    function liftHazardFor(", "    function liftModelName(")}
  ${cut("    function collectObject(", "    function interact(")}
  ${cut("    function updateLiftMotion(", "    function syncLiftRide(")}
  ${cut("    function syncLiftRide(", "    function updatePlayerVisual(")}
  const shieldActive=()=>false,breakShield=()=>{};
  const tower=generateTower(seed);
  tower.meshByCell=new Map();
  for(const cell of tower.cells.values()){
    const a=cell.sector*sectorWidth(),r=radius+1.2;
    const mesh={userData:{cell},position:{x:Math.sin(a)*r,y:cellWorldY(cell),z:Math.cos(a)*r},rotation:{}};
    if(cell.surface==="lift"){
      ${cut('        cell.motion = cell.route ?', "        attachLiftModel(mesh, cell")}
    }
    platformMeshes.push(mesh);tower.meshByCell.set(cell,mesh);
  }
  const playerCrewProfiles=[window.BCMCrewCore.readCrewProfile({species})];
  drive({p:players[0],control:controls[0],tower,cellWorldY,sectorWidth,angleDelta,playerWallRadius,platformWidth,rockPlatformWidth,
    frame:(time)=>{const before=resets;updateLiftMotion(time);updatePlayer(0,dt);return {reset:resets>before,ended};}});
`, { filename: "tower-stuck-fixture.js" });

function rng(seed) { let s = seed >>> 0; return () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

export function play({ seed, species = "Human", ascent = false, seconds = 4, starts = 60, dt = 1 / 60, on = null }) {
  const found = [], seen = { landed: 0, hung: 0, lifts: 0, moved: 0 }, random = rng(seed * 97 + (ascent ? 1 : 0));
  const clock = { now: () => 1e6 };
  const context = vm.createContext({ window: {}, performance: clock, seed, species, ascent, dt, drive(g) {
    const { p, control } = g, cells = [...g.tower.cells.values()], from = on ? cells.filter((c) => c.surface === on) : cells;
    let time = 0;
    for (let start = 0; start < starts; start++) {
      const cell = from[Math.floor(random() * from.length)];
      const place = () => Object.assign(p, { y: g.cellWorldY(cell) + .72, vy: 0, radial: g.playerWallRadius, grounded: true, currentCell: cell,
        angle: (cell.sector + (random() - .5) * .3) * g.sectorWidth(), hang: null, liftRide: null, finished: false, fallStartY: null, maxFallSpeed: 0, hazard: 0, lavaGrace: 5, ledgeRegrab: 0,
        parkour: context.window.BCMCrewCore.motion.state() });
      place();
      let dir = random() < .5 ? -1 : 1, until = 0, held = false, still = 0, sunk = 0, crushed = 0, ax = p.angle, ay = p.y;
      for (let t = 0; t < seconds; t += dt) {
        time += dt * 1000; clock.now = () => 1e6 + time;
        if (t >= until) { dir = random() < .5 ? -1 : 1; until = t + .4 + random() * 1.2; }
        const press = random() < .06; held = press || held && random() > .08;
        control.key("KeyA", dir < 0); control.key("KeyD", dir > 0); control.key("Space", held);
        const x = p.angle, y = p.y, hung = p.hang, ride = p.currentCell?.surface === "lift";
        const step = g.frame(time);
        assert.ok(Number.isFinite(p.angle + p.y + p.radial), "the pilot has no position");
        if (step.reset || p.finished) break;
        const side = Math.abs(p.angle - x) * g.playerWallRadius, rise = Math.abs(p.y - y);
        const at = (what) => found.push({ what, seed, species, ascent, on: cell.level + ":" + cell.sector, surface: p.currentCell?.surface || null, hang: !!p.hang, side: +side.toFixed(2), rise: +rise.toFixed(2) });
        if (p.grounded) seen.landed++; if (p.hang) seen.hung++; if (ride) seen.lifts++; if (side > .01) seen.moved++;
        if (!p.hang && !hung && side > 36 * dt) at("thrown aside");
        if (!p.hang && !hung && rise > Math.max(.45, 26 * dt)) at("thrown up or down");
        // Feet inside a slab: under its walking surface and over its underside, within its width.
        const feet = p.y - .12, slab = p.grounded || p.hang || Math.abs(p.vy) >= 4 ? null : cells.find((c) => {
          const m = g.tower.meshByCell.get(c), top = m.position.y + .6;
          if (feet > top - .15 || feet < top - 1.05) return false;
          const wall = Math.hypot(m.position.x, m.position.z), half = (c.surface === "rock" ? g.rockPlatformWidth : g.platformWidth) / 2 - .1;
          return wall + .65 > g.playerWallRadius - .08 && Math.abs(g.angleDelta(p.angle, Math.atan2(m.position.x, m.position.z))) * wall < half;
        });
        sunk = slab ? sunk + dt : 0;
        if (sunk > .25) { at("stays inside a slab"); sunk = 0; }
        // Standing with the head in the slab above: a lift that rises under a slab does this.
        const head = p.grounded && cells.find((c) => {
          const m = g.tower.meshByCell.get(c), under = m.position.y - .6 - feet;
          if (under < .4 || under > 1.9) return false;
          const wall = Math.hypot(m.position.x, m.position.z), half = (c.surface === "rock" ? g.rockPlatformWidth : g.platformWidth) / 2 - .1;
          return wall + .65 > g.playerWallRadius - .08 && Math.abs(g.angleDelta(p.angle, Math.atan2(m.position.x, m.position.z))) * wall < half;
        });
        crushed = head ? crushed + dt : 0;
        if (crushed > .25) { at("head in a slab, " + (head.surface === "lift" ? head.motion + " lift above" : "slab above") + ", on " + (p.currentCell?.motion || "still")); crushed = 0; }
        still += dt;
        if (Math.abs(p.angle - ax) * g.playerWallRadius > .5 || Math.abs(p.y - ay) > .5) { still = 0; ax = p.angle; ay = p.y; }
        if (still > 3) { at("stands still"); still = 0; }
      }
    }
  } });
  vm.runInContext(core, context);
  fixture.runInContext(context);
  return { found, seen };
}

if (process.env.STUCK_REPORT) {
  for (const ascent of [process.env.STUCK_REPORT === "up"]) for (const species of [process.env.STUCK_CREW || "Human"]) {
    const sum = {}, total = {};
    for (let seed = 1; seed <= 2; seed++) {
      const r = play({ seed, species, ascent, seconds: 6, starts: 60, on: process.env.STUCK_ON || null, dt: Number(process.env.STUCK_DT) || 1 / 60 });
      for (const [k, v] of Object.entries(r.seen)) total[k] = (total[k] || 0) + v;
      for (const f of r.found) { const k = f.what + " · " + f.surface + " · hang " + f.hang; (sum[k] ??= { n: 0, e: f }).n++; }
    }
    console.log("==", species, ascent ? "up" : "down", JSON.stringify(total)); for (const [k, v] of Object.entries(sum)) console.log("  ", k, v.n, JSON.stringify(v.e));
  }
}

else {
  for (const [name, options] of [["down", {}], ["up, from the lifts", { ascent: true, on: "lift" }], ["up, a small Crew in slow frames", { ascent: true, species: "Photoli", dt: .034 }]])
    test(`Tower ${name}: the robot is never thrown aside, never left in a slab, never held in place`, () => {
      const run = play({ seed: 2, seconds: 5, starts: 30, ...options });
      assert.ok(run.seen.landed > 100 && run.seen.hung > 50 && run.seen.moved > 1000, "the robot did not play: " + JSON.stringify(run.seen));
      assert.deepEqual(run.found.slice(0, 5), []);
    });
}
