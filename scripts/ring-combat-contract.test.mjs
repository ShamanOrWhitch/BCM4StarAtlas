import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const source = readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");

function functionSource(name) {
  const start = source.indexOf("function " + name + "(");
  assert.notEqual(start, -1, name + " must exist");
  const next = source.indexOf("\n      function ", start + 1);
  return source.slice(start, next < 0 ? source.length : next);
}

test("Ring exposes a separate melee button without repurposing the door action", () => {
  assert.match(source, /data-ring-action="melee"/);
  assert.match(source, /function resolveCrewMeleeHitbox\(/);
  assert.match(source, /crewStepCombat\(combat/);
  assert.doesNotMatch(source, /function performMeleeAttack\(/);
  assert.doesNotMatch(functionSource("triggerAction"), /action === "melee"/);
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(source, /extraActions:\s*\{[\s\S]{0,180}melee:/);
  assert.match(source, /keys:\s*\[playerIndex === 0 \? "KeyF" : "KeyH"\]/);
  assert.match(source, /buttons:\s*\[7\]/);
  assert.match(source, /touch:\s*\["melee"\]/);
  assert.match(functionSource("updatePlayers"), /playerInput\.meleeEdge/);
  assert.doesNotMatch(functionSource("keyboardMove"), /KeyF|KeyH/);
  assert.doesNotMatch(functionSource("pollGamepads"), /buttons\[7\]/);
  assert.match(core, /extraActions/);
  assert.match(source, /if \(action === "activate"\)/);
});

test("Ring weapon has a finite magazine and timed automatic reload per pilot", () => {
  assert.match(source, /const WEAPON_MAGAZINE = 10/);
  assert.match(source, /const WEAPON_RELOAD_MS = 1400/);
  assert.match(source, /weaponAmmo: WEAPON_MAGAZINE/);
  assert.match(source, /weaponReloadUntil/);
  assert.match(functionSource("firePlayerWeapon"), /player\.weaponAmmo = Math\.max\(0, player\.weaponAmmo - 1\)/);
  assert.match(functionSource("updateWeaponAmmoHud"), /weaponReloadUntil/);
  assert.match(source, /data-ring-ammo/);
});

test("Ring weapon profiles deliver stronger damage while preserving weapon tiers", () => {
  const profile = functionSource("currentWeaponProfile");
  assert.match(profile, /damage: 2 \+ Math\.floor/);
  assert.match(profile, /damage: 4 \+ Math\.floor/);
  assert.match(profile, /damage: 3 \+ Math\.floor/);
  assert.match(functionSource("firePlayerWeapon"), /profile\.damage/);
  assert.match(functionSource("damageCellMob"), /damage/);
});

test("Ring shots originate from the Crew hand or the displayed race-scaled body height", () => {
  const muzzle = functionSource("playerWeaponMuzzle");
  assert.match(muzzle, /player\.legs/);
  assert.match(muzzle, /arm\.position/);
  assert.match(muzzle, /player\.sprite\.scale\.y/);
  assert.match(functionSource("firePlayerWeapon"), /playerWeaponMuzzle\(player\)/);
  assert.doesNotMatch(functionSource("firePlayerWeapon"), /player\.worldY \+ 0\.9/);
});

test("Ring downward strike starts only while airborne and descending, then resolves on landing", () => {
  assert.match(functionSource("updatePlayers"), /input\.moveY > 0\.55/);
  assert.match(functionSource("updatePlayers"), /player\.vy < -0\.35/);
  assert.match(functionSource("updatePlayers"), /performDownwardSlam\(player, landing, now\)/);
  assert.match(functionSource("performDownwardSlam"), /damageCellMob/);
  assert.match(functionSource("performDownwardSlam"), /damageBoss/);
});

test("Ring uses Crew Core's existing input contract and leaves shared movement files out of the combat module", () => {
  assert.match(source, /BCMCrewCore\.createCrewControls\(\{/);
  assert.match(source, /extraActions:\s*\{/);
  assert.match(source, /output:\s*"meleeEdge"/);
  assert.match(source, /data-ring-action="down"/);
  assert.match(source, /crewControls\[i\]\.gamepad\(pad\)/);
  assert.match(source, /crewControls\[index\]\.touch\(action, down\)/);
  assert.match(source, /window\.BCMCrewCore\?\.crewStepCombat/);
  assert.match(source, /window\.BCMCrewCore\.crewReportMeleeHit\(combat, targetId\)/);
  assert.doesNotMatch(source, /function keyboardMove[\s\S]{0,900}KeyH/);
});
