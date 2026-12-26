import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [hull, php, qa, uiTests] = await Promise.all([
  read("mini-sim/assets/js/hull-dive.js"),
  read("mini-sim/bcm-mini-sim.php"),
  read("scripts/minisim-local-qa.test.mjs"),
  read("scripts/minisim-ui-dialogue.test.mjs")
]);

test("Hull Dive selects language from the shared RU/EN dialogue API", () => {
  assert.match(hull, /const en = window\.BCMDialogue\?\.language === "en"/);
  assert.match(hull, /const say = \(ru, english\) => en \? english : ru/);
  assert.match(hull, /function makeHullSideTexture\(THREE, english = false\)/);
  assert.match(hull, /makeHullSideTexture\(THREE, en\)/);
});

test("Rendered cabin station labels and controls have English and Russian copy", () => {
  for (const pair of [
    ['say("ОТСЕК · РЕМОНТ", "COMPARTMENT · REPAIR")', "compartment"],
    ['say("ПРОВЕРЬ ВОДУ И КОРПУС", "CHECK WATER AND HULL")', "status"],
    ['say("НАЗАД В ПОЛЁТ · U / R3", "BACK TO FLIGHT · U / R3")', "exit"],
    ['say("Штурвал", "Helm")', "helm"],
    ['say("Орудие", "Gun")', "gun"],
    ['say("Боезапас", "Ammo")', "ammo"],
    ['say("Ремонт", "Repair")', "repair"],
    ['say("Насос", "Pump")', "pump"],
  ]) {
    assert.ok(hull.includes(pair[0]), "missing bilingual " + pair[1] + " copy");
  }
  // 30.11.2026: no captions painted on the hold's walls (owner: "какие ещё надписи"); the posts are pictures.
  assert.doesNotMatch(hull, /PILOT \/ NAVIGATION|ПИЛОТ \/ НАВИГАЦИЯ|BCM ASTEROID RUNNER/, "captions are still painted on the hold walls");
});

test("Cabin runtime feedback also follows the selected language", () => {
  for (const phrase of [
    "Could not prepare the selected Crew portrait",
    "Out of ammo. Hold the ammo control at the rack to reload",
    "Shot fired · ammo ",
    "Helm released. Crew can pump water and repair the hull.",
    // 30.11.2026 (IDEA-045): the ship's own damage is repaired at the part, with toolkits.
    "Nothing to repair here: go to a hull plate or a system",
    "Closing the breach: ",
    "No toolkits: a temporary patch on ",
    "Welding: ",
    "Repairing: ",
    "A toolkit is needed: ",
    "The ship is whole. Toolkits in the hold: ",
    "Oxygen depleted. Get to a compartment with air and close the breach."
  ]) assert.ok(hull.includes(phrase), "missing English runtime feedback: " + phrase);
  assert.match(hull, /say\("КОРПУС ", "HULL "\)/);
  assert.match(hull, /say\("ТЯГА ", "THRUST "\)/);
  assert.match(hull, /say\("КУРС ", "HEADING "\)/);
  assert.doesNotMatch(hull, /Out of ammo\. Hold R at the rack to reload|Helm: W\/S controls thrust, A\/D heading|Oxygen depleted\. Use E \(or gamepad B\)|Repair: F \/ Enter or gamepad A/);
});

test("The cabin remains compact and sci-fi visuals use cool energy colors", () => {
  // Keep the hold kit pictures and the pilot's corner inset after compacting the panel.
  assert.match(hull, /width:min\(720px,58vw\)/);
  // BUG-071: preserve room for the pilot; live bounds checked in scripts/hold-repair-probe.mjs.
  assert.match(hull, /height:min\(365px,56vh\)/);
  assert.match(hull, /const TOP_PX = Math\.max\(24, header\.bottom - bounds\.top \+ 4\)/);
  assert.match(hull, /const puffCount = 54/);
  assert.match(hull, /const bubbleCount = 96/);
  assert.match(hull, /new THREE\.MeshBasicMaterial\(\{ color: 0x72dcf7 \}\)/);
  assert.match(hull, /color: 0x68bfff, transparent: true, opacity: 0\.9/);
  assert.doesNotMatch(hull, /0xffb15a|0xff6b55/);
});

test("Mini-Sim cache and source-contract tests share the PHP version", () => {
  const miniVersion = php.match(/Version:\s+([0-9.]+)/)?.[1];
  assert.ok(miniVersion, "Mini-Sim PHP header exposes a version");
  assert.ok(php.includes(`BCM_MINI_SIM_VERSION', '${miniVersion}'`));
  assert.ok(php.includes(`SPACE LABYRINTH — ${miniVersion}`));
  assert.ok(qa.includes("const miniVersion = miniPhp.match"));
  assert.ok(uiTests.includes("const miniVersion = php.match"));
});
