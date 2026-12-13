// Tower is a 3D consumer of the same Crew Core input and parkour contract as Ring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tower = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const towerPhp = readFileSync(new URL("../mini-sim/tower/bcm-tower.php", import.meta.url), "utf8");

test("Tower takes keyboard, gamepad, touch and analog input from Crew Core", () => {
  assert.match(tower, /window\.BCMCrewCore\?\.createCrewControls/);
  assert.match(tower, /replaceBindings: true/);
  assert.match(tower, /keyBindings: playerIndex === 0/);
  assert.match(tower, /extraActions:[\s\S]{0,260}restart:/);
  assert.match(tower, /axisDeadZone: 0\.22/);
  assert.match(tower, /axisExponent: 2/);
  assert.match(tower, /controls\[i\]\.gamepad\(assignedPads\[i\] \|\| null\)/);
  assert.match(tower, /controls\[mousePlayer\]\?\.analog/);
  assert.match(tower, /adapter\.intent\(\)/);
  assert.doesNotMatch(tower, /const keyMap\s*=/);
  assert.doesNotMatch(tower, /controls\[i\]\.left\s*=/);
});

test("Tower movement, jump, fall and air-jump budget all live in Crew Core state", () => {
  assert.match(tower, /motion\.jumpNow\(p\.parkour/);
  assert.match(tower, /motion\.fall\(p\.parkour/);
  assert.match(tower, /motion\.horizontal\(p\.parkour\.horizontalVelocity/);
  assert.match(tower, /motion\.jumpNow\(p\.parkour, false, true, 0/);
  assert.match(tower, /motion\.airJump\(motionState, 2\)/);
  assert.match(tower, /motion\.land\(p\.parkour\)/);
  assert.equal((tower.match(/parkour: window\.BCMCrewCore\?\.motion\?\.state/g) || []).length, 2,
    "P1 and P2 each get their own shared parkour state");
  assert.doesNotMatch(tower, /p\.jumps|jumpStarted|p\.turnVelocity/,
    "Tower must not store duplicate character jump or movement counters");
  assert.doesNotMatch(tower, /function towerStickCurve/);
});

test("Tower keeps its level geometry and powered jump impulse, with a current cache version", () => {
  assert.match(tower, /function findLanding\(player\)/);
  assert.match(tower, /function triggerDoubleJump\(player\)/);
  assert.match(tower, /springCharges/);
  assert.match(towerPhp, /define\('BCM_TOWER_VERSION', '\d+\.\d+\.\d+'\)/);
  assert.match(towerPhp, /bcm_tower_file_version\('assets\/js\/crew-core\.js'\) \. '-crew-core-player-3'/);
});

test("the control line shows for a few seconds and fades", () => {
  assert.match(tower, /function flashControlHelp\(el\)[\s\S]{0,300}setTimeout\(\(\) => \{ el\.style\.opacity = "0"; \}, 6000\)/);
  assert.match(tower, /gamepadHelp\.textContent = gamepadLine;\s*flashControlHelp\(gamepadHelp\);/);
});
