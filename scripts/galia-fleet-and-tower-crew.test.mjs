// Owner's live-site list, 16.11.2026 (Mini-Sim inside Galia):
// BUG-011 the ship chosen in the Galia fleet is not the ship the player flies,
// BUG-012 Tower inside Galia gets no NFT crew (a blue ball instead),
// BUG-017 the mouse does not turn the ship when the browser refuses pointer lock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const mini = read("mini-sim/assets/js/mini-sim.js");
const tower = read("mini-sim/tower/assets/js/tower.js");

/** One named function cut out of a script, run as written. */
function cut(source, name, context = {}) {
  const start = source.indexOf(`function ${name}(`);
  assert.ok(start >= 0, `${name}() is not in the script`);
  let depth = 0;
  let end = -1;
  for (let i = source.indexOf("{", start); i < source.length; i += 1) {
    if (source[i] === "{") depth += 1;
    else if (source[i] === "}") {
      depth -= 1;
      if (depth === 0) { end = i + 1; break; }
    }
  }
  const box = vm.createContext({ ...context });
  vm.runInContext(source.slice(start, end) + `;this.${name} = ${name};`, box);
  return box[name];
}

const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json")).families;
const FLIGHT = catalog.filter((s) => s.id && s.flight).map((s) => ({ id: s.id, name: s.name }));

test("BUG-011: the first chosen fleet ship that has a model becomes the ship of the flight", () => {
  assert.match(mini, /addEventListener\("galia-fleet-config"/, "Mini-Sim does not listen to the fleet chosen in Galia Desk: the player keeps Opal Jet");
  const shipKey = cut(mini, "shipKey");
  const pickFleetFlight = cut(mini, "pickFleetFlight", { shipKey });
  // The owner's fleet from the screenshot: Opal Jetjet 0, Rainbow Om 1.
  const fleet = [
    { name: "Fimbul Airbike", quantity: 0 },
    { name: "Opal Jetjet", quantity: 0 },
    { name: "Rainbow Om", quantity: 1 },
  ];
  assert.equal(pickFleetFlight(fleet, FLIGHT)?.id, "rainbow-om");
  // Order is the priority.
  assert.equal(pickFleetFlight([{ name: "Opal Jetjet", quantity: 2 }, { name: "Rainbow Om", quantity: 1 }], FLIGHT)?.id, "jetjet");
  // "Opal Jetjet" must not fall onto "Opal Jet".
  assert.equal(pickFleetFlight([{ name: "Opal Jet", quantity: 1 }], FLIGHT)?.id, "opal");
  // A ship without a model, or an empty fleet, changes nothing.
  assert.equal(pickFleetFlight([{ name: "Pearce C9", quantity: 1 }], FLIGHT), null);
  assert.equal(pickFleetFlight([], FLIGHT), null);
  assert.equal(pickFleetFlight(null, FLIGHT), null);
  // Galia "Играть" sends the whole wallet without quantities: the first owned ship with a model.
  assert.equal(pickFleetFlight([{ name: "Unknown Hull" }, { name: "Ogrika Ruch" }], FLIGHT)?.id, "ruch");
  // The Galia launch and the Desk fleet both go through it.
  const handler = mini.slice(mini.indexOf("function handleGaliaPlayRequest("), mini.indexOf("async function connectCrewWallet("));
  assert.match(handler, /applyFleetShip\(/, "a Galia launch still ignores the fleet ships for the hull");
});

test("BUG-012: Tower takes one crew member, and the crew Galia launched with", () => {
  const body = tower.slice(tower.indexOf("function syncCrewSelectionFromMiniSim("), tower.indexOf("const renderer = new THREE.WebGLRenderer("));
  assert.doesNotMatch(body, /selected\.length < 2/, "Tower drops the crew when only one is chosen: the player is a blue ball");
  const nft = { id: "m1", given: "Aanothin", family: "Thalaramgroo", species: "Profound Punaab", image: "https://cdn.staratlas.com/crew/v1/1010495_full.jpeg" };
  const source = (window) => cut(tower, "towerCrewSource", { window })();
  assert.equal(source({}), null);
  assert.deepEqual(source({ BCMMiniCrewSelection: { players: [nft] } }), [nft], "one crew chosen in Mini-Sim is ignored");
  assert.deepEqual(source({ GALIA_PLAY_STATE: { crew: [nft, { id: "m2" }] } })?.[0], nft, "the crew Galia launched with is ignored");
  // Mini-Sim's own committed selection wins over the Galia launch state.
  assert.equal(source({ BCMMiniCrewSelection: { players: [{ id: "a" }] }, GALIA_PLAY_STATE: { crew: [nft] } })[0].id, "a");
  assert.match(body, /towerCrewSource\(\)/);
});

test("BUG-017: without pointer lock the mouse still turns the ship while the button is held", () => {
  const start = mini.indexOf('document.addEventListener("mousemove", (e) => {', mini.indexOf('document.addEventListener("pointerlockerror"'));
  const handler = mini.slice(start, mini.indexOf("const helmPanel = document.createElement", start));
  assert.ok(start >= 0 && handler.includes('document.addEventListener("mousemove"'), "actual mouse handler must be extracted");
  // Execute the production listener, not a second implementation of steering.
  const drive = ({ locked = false, blocked = false, armed = false, buttons = 0,
    overGame = true, running = true, settingsOpen = false, warpOpen = false,
    externalPause = false, transitionBusy = false, tactical = false, overlay = "", dx = 40, dy = 20 } = {}) => {
    const canvas = {}, ship = { angularVelocity: { x: 0, y: 0 } };
    let listener;
    const document = {
      getElementById: id => id === overlay ? {} : null,
      addEventListener: (type, fn) => { if (type === "mousemove") listener = fn; },
    };
    const holdSource = mini.slice(mini.indexOf("  function holdHasFlight() {"), mini.indexOf("  function readPad() {"));
    vm.runInContext(holdSource + handler, vm.createContext({
      canvas, ship, document, window: {}, running, externalPause, transitionBusy,
      settings: { open: settingsOpen }, tactics:{active:tactical}, pointerLocked: locked,
      pointerLockBlocked: blocked, pointerFallbackArmed: armed,
      root: { classList: { contains: id => warpOpen && id === "bcm-warp-open" } },
      mouseSteers: cut(mini, "mouseSteers"),
    }));
    assert.equal(typeof listener, "function");
    listener({ target: overGame ? canvas : {}, buttons, movementX: dx, movementY: dy });
    return ship.angularVelocity;
  };
  const normal = { x: -0.072, y: -0.128 }, still = { x: 0, y: 0 };
  assert.deepEqual(drive({ buttons: 1 }), normal, "held LMB over canvas still steers without pointer lock");
  assert.deepEqual(drive({ locked: true }), normal, "native pointer lock still steers");
  assert.deepEqual(drive(), still, "bare move without fallback cannot steer");
  assert.deepEqual(drive({ buttons: 1, overGame: false }), still, "drag outside canvas cannot steer");
  assert.deepEqual(drive({ blocked: true, armed: true }), normal, "denied lock with armed fallback steers without buttons");
  assert.deepEqual(drive({ blocked: true, armed: true, buttons: 1 }), normal, "held button also steers in denied-lock mode");
  assert.deepEqual(drive({ blocked: true, armed: true, dx: 400, dy: -400 }),
    { x: 80 * 0.0036, y: -80 * 0.0032 }, "fallback clamps both axes to ±80");
  assert.deepEqual(drive({ blocked: true, armed: true, dx: -400, dy: 400 }),
    { x: -80 * 0.0036, y: 80 * 0.0032 }, "fallback clamps opposite directions");
  assert.deepEqual(drive({ locked: true, dx: 400, dy: -400 }),
    { x: 400 * 0.0036, y: -400 * 0.0032 }, "native lock is not clamped");
  assert.deepEqual(drive({ blocked: true, armed: false }), still, "released fallback cannot steer");
  assert.deepEqual(drive({ blocked: true, armed: false, buttons: 1 }), still, "explicit release remains effective until canvas click");
  assert.deepEqual(drive({ blocked: false, armed: true }), still, "arming alone does not enable hover steering");
  for (const options of [
    { overGame: false }, { running: false }, { settingsOpen: true }, { warpOpen: true },
    { externalPause: true }, { transitionBusy: true }, { tactical: true }, { overlay: "bcm-hull-dive" },
    { overlay: "bcm-ring-platformer" }, { overlay: "bcm-ring-transition" },
  ]) assert.deepEqual(drive({ blocked: true, armed: true, ...options }), still,
    "fallback cannot steer in inactive flight/UI: " + JSON.stringify(options));
  assert.doesNotMatch(handler, /if \(!pointerLocked\) return;/, "mouse look needs pointer lock: a browser that refuses it leaves the ship without a mouse");
  assert.match(handler, /e\.buttons & 1/);
  const steer = cut(mini, "mouseSteers");
  assert.equal(steer(true, 0, true), true, "locked pointer steers");
  assert.equal(steer(false, 1, true), true, "held button steers without the lock");
  assert.equal(steer(false, 0, true), false, "a bare mouse move over the page must not steer");
  assert.equal(steer(false, 1, false), false, "dragging outside the flight must not steer");
  assert.equal(steer(false, 0, true, true), true, "armed fallback enables button-free canvas look");
  assert.equal(steer(false, 0, false, true), false, "armed fallback cannot steer outside canvas");
});

// Owner 04.12.2026: "уменьшить щит ещё немного для Пунааб рас в Tower". The shield oval was one size for every race
// (1.72 × 2.42 round a 2.15 figure) while a Punaab is drawn at 0.48 of a human: the shield must follow the figure.
test("Tower: the crew shield follows the race's stature; a Punaab's is about half a human's", () => {
  const sizes = { punaab: 0.48, human: 1 };
  const shield = cut(tower, "crewShieldSize", {
    window: { BCMCrewCore: { crewSize: (s) => (/punaab/i.test(s) ? sizes.punaab : sizes.human) } },
  });
  const human = shield({ species: "Human" });
  const punaab = shield({ species: "High Punaab" });
  assert.ok(human.h > 2.3 && human.h < 2.5, `the human's shield is ${human.h} high`);
  assert.ok(punaab.h <= human.h * 0.55, `the Punaab's shield is ${punaab.h} high, the human's ${human.h}`);
  assert.ok(punaab.h > 2.15 * 0.48, "the Punaab's shield no longer covers the figure");
  assert.ok(punaab.mid < human.mid, "the Punaab's shield hangs at a human's chest");
  assert.equal((tower.match(/halo\.scale\.set\(1\.72, 2\.42, 1\)/g) || []).length, 0, "a shield is still drawn at one size for every race");
});
