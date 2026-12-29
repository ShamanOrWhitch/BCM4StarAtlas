// Owner 24.12.2026: the small hold window over the flight is the same Calico; one player flies while the other repairs;
// "нажал X, я за штурвалом, не отошёл от него и прилип".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = (n) => readFileSync(new URL("../mini-sim/assets/js/" + n, import.meta.url), "utf8");
const sim = read("mini-sim.js"), hold = read("hull-dive.js"), deck = read("calico-voyage.js"), warp = read("deep-space-warp.js"), shell = read("calico-deck.js");
const cut = (s, a, b) => { const i = s.indexOf(a), j = s.indexOf(b, i); assert.ok(i >= 0 && j > i, a); return s.slice(i, j); };

test("in a game for two the window leaves the ship to the first player and takes only the second pad", () => {
  const pads = [{ axes: [.9, 0, 0, 0], buttons: [] }, { axes: [0, -.9, 0, 0], buttons: [] }];
  const poll = (seat, el, start = -1) => new Function("navigator", "window", "document", `
    let shots=0;const pad={index:${start},prev:[]},running=true,tactics={active:false},root={classList:{contains:()=>false}};
    const openDoor=()=>{},toggleCinemaFocus=openDoor,tryPortal=openDoor,tryTransferDock=openDoor,toggleSettings=openDoor,resetCurrentRoom=openDoor,pilotShot=()=>shots++,pilotTrigger=pilotShot;
    ${cut(sim, "  function dz(v, d) {", "  /** The open hold")}${cut(sim, "  function holdHasFlight() {", "  function tiltLook()")}
    readPad();return {pad,flight:!!holdHasFlight()};`)({ getGamepads: () => pads }, { BCMHoldSeat: seat }, { getElementById: () => el });
  assert.equal(poll(null, null).pad.index, 0);
  const two = poll({ padIndex: 1 }, { dataset: { hullSeat: "companion" } });
  assert.equal(two.pad.index, 0); assert.equal(two.flight, false, "the window takes the ship from the pilot");
  const lent = poll({ padIndex: 0 }, { dataset: { hullSeat: "companion" } }, 0);
  assert.equal(lent.pad.index, 1, "the pilot reads the pad of the one below"); assert.ok(lent.pad.ly < -.8);
  assert.equal(poll(null, { dataset: {} }).flight, true, "a plain hold still owns the helm");
});

test("the second player's keys never reach the ship, the pilot's keys never reach the hero", () => {
  const input = (companion, keys, pad = null) => new Function("companion", "sharedCargo", "keys", cut(hold, "    function readGamepad(gp) {", "    function makeHullSideTexture") + ";return playerInput(0,arguments[3]);")(companion, {}, keys, pad);
  assert.deepEqual([input(true, { w: true, d: true, f: true, space: true }).dx, input(true, { f: true }).repair], [0, false]);
  assert.equal(input(true, { arrowright: true }).dx, 1); assert.equal(input(true, { period: true }).repair, true);
  assert.equal(input(false, { d: true }).dx, 1);
  const x = { axes: [0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: i === 2, value: 0 })) };
  assert.equal(input(true, {}, x).helm, true); assert.equal(input(true, {}, x).shoot, false);
  const own = cut(hold, "    if(companion){handledCodes.clear();", "}");
  for (const code of ["KeyW", "KeyA", "KeyS", "KeyD", "Space", "KeyX"]) assert.ok(!own.includes('"' + code + '"'), code);
});

test("BUG-100: a hold that breaks while it is built leaves the screen, and the flight is not told it was closed", async () => {
  const open = (HullDive, page) => {
    const window = { BCMHullDive: HullDive }, calls = { returned: 0, closed: 0 };
    const document = { getElementById: () => page.root };
    const living = { cockpitEntry: async () => ({ shipId: "calico-evac" }), returnFromHold: () => calls.returned++ };
    new Function("window", "document", "living", "network", "dialog", cut(shell, "  window.BCMCalicoCockpitHold=", "  function syncShip()"))(window, document, living, false, { open: false });
    return { calls, run: () => window.BCMCalicoCockpitHold.open(() => calls.closed++, {}) };
  };
  for (const closeWorks of [true, false]) {
    const page = { root: null }; let done;
    const h = open({ open(cb) { done = cb; page.root = { remove: () => { page.root = null; } }; throw Error("pump"); },
      close() { if (!closeWorks) throw Error("half built"); done({ shipId: "calico-evac" }); page.root = null; } }, page);
    await assert.rejects(h.run(), /pump/);
    assert.equal(page.root, null, "a dead hold stays on the screen"); assert.equal(h.calls.closed, 0, "the plain hold would not open");
    assert.equal(h.calls.returned, closeWorks ? 1 : 0);
  }
  const page = { root: null }; let done;
  const h = open({ open(cb) { done = cb; page.root = { remove() {} }; } }, page);
  assert.equal(await h.run(), true); done({ shipId: "calico-evac" });
  assert.deepEqual(h.calls, { returned: 1, closed: 1 });
});

test("the cockpit asks for the Calico of the deck, and falls back to the plain hold only when it cannot", () => {
  assert.match(shell, /window\.BCMCalicoCockpitHold=\{async open\(onClose,options\)/);
  assert.match(warp, /calico\.open\(closed,\{slot:companion\?1:0,padIndex,companion,cancelled:/); assert.match(warp, /if\(up\|\|!state\.hullOpen/);
  const entry = cut(deck, "    async function cockpitEntry(", "    function show(on){");
  assert.match(entry, /\(visible&&!parked\)\)return null;/, "a deck visited before the flight sends the player to the old hold");
  assert.match(entry, /post!=="pilot"/); assert.match(entry, /world:holdWorld\(actor\),inset:true,companion/);
  assert.equal(deck.match(/function holdWorld\(/g).length, 1, "two copies of the hold's world would drift apart");
  assert.match(hold, /helmOwner=-1;/); assert.match(hold, /data-hull-inset="full"\]\{inset:0!important/);
  assert.match(hold, /if\(companion\)window\.BCMHoldSeat=null;/);
});

// BUG-103: BACK in the hold resized the window and also sent the ship back to its start.
test("a pad button pressed in the open hold is spent there and does not work the cockpit", () => {
  const did = (hold, n) => new Function("hold", "n", `
    const did=[],say=x=>()=>{did.push(x);return true;},pad={index:0,prev:[]},running=true,tactics={active:false},root={classList:{contains:()=>false}};
    const buttons=Array.from({length:17},()=>({pressed:false,value:0})),window={BCMDeepSpaceWarpToggle:say("warp")};
    const navigator={getGamepads:()=>[{axes:[0,0,0,0],buttons}]},page={hold},document={getElementById:()=>page.hold};
    const openDoor=say("door"),toggleCinemaFocus=say("screen"),tryPortal=say("portal"),tryTransferDock=say("swap"),toggleSettings=say("menu"),resetCurrentRoom=say("again"),pilotShot=say("fire"),pilotTrigger=pilotShot;
    ${cut(sim, "  function dz(v, d) {", "  /** The open hold")}${cut(sim, "  function holdHasFlight() {", "  function tiltLook()")}
    buttons[n]={pressed:true,value:1};readPad();page.hold=null;if(n&&n!==7)readPad();return did;`)(hold, n);
  const plain = { dataset: { hullInset: "" } }, calico = { dataset: { hullInset: "", calicoRepair: "" } }, second = { dataset: { hullSeat: "companion" } };
  // The hold closes with the button still down: that press must not reach the ship either.
  for (const n of [0, 2, 3, 7, 8, 10, 13]) { assert.deepEqual(did(plain, n), [], "button " + n); assert.equal(did(null, n).length, 1, "button " + n + " in flight"); }
  assert.deepEqual(did(calico, 3), ["warp"]); assert.deepEqual(did(calico, 8), []);
  assert.deepEqual(did(plain, 9), ["menu"]);
  assert.deepEqual(did(second, 8), ["again"], "the first player's own pad still flies");
});
