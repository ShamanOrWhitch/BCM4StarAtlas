// Tower is a 3D consumer of the same Crew Core input and parkour contract as Ring.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const tower = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const towerPhp = readFileSync(new URL("../mini-sim/tower/bcm-tower.php", import.meta.url), "utf8");

test("Tower takes keyboard, gamepad, touch, and analog input from Crew Core", () => {
  assert.match(tower, /window\.BCMCrewCore\?\.createCrewControls/);
  assert.match(tower, /replaceBindings: true/);
  assert.match(tower, /keyBindings: playerIndex === 0/);
  assert.match(tower, /extraActions:[\s\S]{0,260}restart:/);
  assert.match(tower, /axisDeadZone: 0\.22/);
  assert.match(tower, /axisExponent: 2/);
  assert.match(tower, /controls\[i\]\.gamepad\(assignedPads\[i\] \|\| null\)/);
  assert.match(tower, /controls\[mousePlayer\]\?\.analog\(dx \* 0\.0065, dy \* 0\.015\)/);
  assert.match(tower, /adapter\.intent\(\)/);
  assert.doesNotMatch(tower, /const keyMap\s*=/, "Tower must not own a duplicate keyboard map");
  assert.doesNotMatch(tower, /controls\[i\]\.left\s*=/, "Tower must not remap gamepad directions");
});

test("Tower jump, fall and turning call the shared Crew Core parkour model", () => {
  assert.match(tower, /motion\.jumpNow\(p\.parkour/);
  assert.match(tower, /motion\.fall\(p\.parkour/);
  assert.match(tower, /if \(p\.grounded\) p\.vy = 0;\s*else p\.vy = motion\.fall/);
  assert.match(tower, /motion\.horizontal\(p\.turnVelocity/);
  assert.match(tower, /motion\.jumpNow\(p\.parkour, false, true, 0/, "buffered jumps must fire on landing");
  assert.match(tower, /motion\.airJump\(motionState, 2\)/, "the shared air-jump gate owns the extra jump");
  assert.doesNotMatch(tower, /p\.jumps|jumpStarted/, "Tower must not store a second air-jump counter");
  assert.match(tower, /parkour: window\.BCMCrewCore\?\.motion\?\.state/, "both Tower players must receive a shared parkour state");
  assert.match(tower, /motion\.airJump\(p\.parkour, 2\)/, "special Tower knockback still consumes the Core jump budget");
  assert.match(tower, /motion\.land\(p\.parkour\)/, "landing resets shared parkour state");
  assert.doesNotMatch(tower, /function towerStickCurve/);
});

test("Tower keeps level-only geometry and powered double-jump settings, with a new cache version", () => {
  assert.match(tower, /function findLanding\(player\)/);
  assert.match(tower, /function triggerDoubleJump\(player\)/);
  assert.match(tower, /springCharges/);
  assert.match(towerPhp, /define\('BCM_TOWER_VERSION', '0\.2\.93'\)/);
  assert.match(towerPhp, /BCM_TOWER_VERSION \. '-crew-core-player-2'/);
});

test("the control line shows for a few seconds and fades", () => {
  assert.match(tower, /function flashControlHelp\(el\)[\s\S]{0,300}setTimeout\(\(\) => \{ el\.style\.opacity = "0"; \}, 6000\)/);
  assert.match(tower, /gamepadHelp\.textContent = gamepadLine;\s*flashControlHelp\(gamepadHelp\);/);
});
