import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const coreSource = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
const towerSource = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const clearance = 0.30;

function towerSection(start, end) {
  const from = towerSource.indexOf(start);
  const to = towerSource.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `Missing Tower source section: ${start.trim()}`);
  return towerSource.slice(from, to);
}

// Run Tower's controls, frame update and landing against Crew Core, with two
// static platforms in the same sector. Rendering, media and hazards are out of scope.
const towerPhysics = new vm.Script(`
  const CONFIG = {};
  const status = {};
  const doorTransit = [null, null];
  const platformMeshes = [];
  const towerTiltTurn = () => 0;
  ${towerSection("  function mulberry32(", "  function configAssets(")}
  ${towerSection("  function angleDelta(", "  // Crew background cutout")}
  ${towerSection("  function crewShieldSize(", "  // A separate shield oval")}
  ${towerSection("  function generateTower(", "  function boot(")}
  ${towerSection("    const radius =", "    const cameras =")}
  ${towerSection("    function cellBaseY(", "    function cellWorldPosition(")}
  ${towerSection("    function surfaceCandidates(", "    function collectObject(")}
  ${towerSection("    function syncLiftRide(", "    function updatePlayerVisual(")}

  const tower = generateTower(1);
  const start = { level: 1, sector: 0, surface: "platform" };
  const next = { ...start, level: start.level + 1 };
  tower.cells = new Map([["1:0", start], ["2:0", next]]);

  const profile = window.BCMCrewCore.readCrewProfile({ species });
  const playerCrewProfiles = [profile];
  const player = players[0];
  Object.assign(player, {
    y: cellWorldY(start) + 0.72,
    radial: playerWallRadius,
    currentCell: start,
    grounded: true,
  });
  const control = controls[0];
  const startY = player.y;
  let peak = 0;
  let landed = null;
  let jumps = 0;
  let nextPoll = 0;

  for (let frame = 0; frame * dt < 2; frame++) {
    const elapsed = firstFrameAt + frame * dt;
    if (input === "Space") control.key("Space", elapsed < holdSeconds);
    else {
      while (elapsed >= nextPoll) {
        control.gamepad({ connected: true, axes: [0, 0], buttons: [{ pressed: nextPoll < holdSeconds }] });
        nextPoll += 0.06;
      }
    }
    updatePlayer(0, dt);
    if (player.grounded) {
      landed = player.currentCell.level;
      break;
    }
    peak = Math.max(peak, player.y - startY);
    jumps = Math.max(jumps, player.parkour.airJumpsUsed);
  }
  ({ peak, landed, jumps, stepY: tower.stepY, nextLevel: next.level, shieldHeight: crewShieldSize(profile).h });
`, { filename: "tower-jump-fixture.js" });

function measureJump(species, ascentMode, holdSeconds, input, dt, firstFrameAt = 0) {
  const context = vm.createContext({ window: {}, performance, species, ascentMode, holdSeconds, input, dt, firstFrameAt });
  vm.runInContext(coreSource, context, { filename: "crew-core.js" });
  return towerPhysics.runInContext(context);
}

test("Tower keeps a 90 ms gamepad tap when both press and release are polled before the first physics frame", (t) => {
  const { peak, landed, jumps, stepY, nextLevel } = measureJump("Profound Punaab", false, 0.09, "gamepad A", 0.034, 0.12);
  const minimum = stepY + clearance;
  const result = `gamepad tap between physics frames: peak ${peak.toFixed(2)}, required >= ${minimum.toFixed(2)}`;
  assert.ok(peak >= minimum, result);
  assert.equal(jumps, 1, "the buffered tap must use one jump");
  assert.equal(landed, nextLevel, "the buffered tap must land on the next platform");
  t.diagnostic(result);
});

for (const species of ["Profound Punaab", "High Punaab", "Human"]) {
  for (const ascentMode of [false, true]) {
    for (const [hold, holdSeconds] of [["90 ms tap", 0.09], ["hold", Infinity]]) {
      for (const input of ["Space", "gamepad A"]) {
        const scenario = `${species}, ${ascentMode ? "ascent" : "descent"}, ${hold}, ${input}`;
        test(scenario, (t) => {
          for (const dt of [1 / 60, 0.034]) {
            const { peak, landed, jumps, stepY, nextLevel, shieldHeight } = measureJump(species, ascentMode, holdSeconds, input, dt);
            assert.equal(shieldHeight, species === "Human" ? 2.42 : 2.42 * 0.48);
            const minimum = stepY + clearance;
            const result = `${scenario}, ${(dt * 1000).toFixed(2)} ms frame: peak ${peak.toFixed(2)}, required >= ${minimum.toFixed(2)}`;
            t.diagnostic(result);
            assert.ok(peak >= minimum, result);
            assert.equal(jumps, 1, `${scenario}: one press must use one jump`);
            assert.equal(landed, nextLevel, `${scenario}: must land on the next platform`);
          }
        });
      }
    }
  }
}

test("swept Tower contact catches a fast fall without snapping through a platform underside",()=>{
  const source=towerSection("    function landingContact(","    function findLanding(");
  const land=new Function(source+";return landingContact")();
  const low={y:0,cell:{id:"low"}}, high={y:4,cell:{id:"high"}};
  assert.equal(land([low,high],6,-1,false,null),high);
  assert.equal(land([high],4.5,4.1,false,null),null);
  assert.equal(land([low],1.0,.5,false,null),low);
  assert.equal(land([low],.9,.9,true,low.cell),low);
  assert.equal(land([],2,-3,false,null),null);
});
