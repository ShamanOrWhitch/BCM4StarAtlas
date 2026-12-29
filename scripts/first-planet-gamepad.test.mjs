// Owner 24.11.2026: "в этом меню я gamepad ничего не могу выбрать, и управление на планете gamepad
// отсутствует… гонка на джойстике не работает"; "управление должно быть прописано не для каждой планеты
// отдельно, а для разных игр в crew-core и подгружено нужное по форме уровня". The schemes live in
// crew-core.js by game form; First Planet's gamepad.ts only reads the pad and asks crew-core.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "./lib/first-planet-sim.mjs";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

// crew-core on the page, as on the Tower / Mini-Sim pages.
const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
ctx.window = ctx;
vm.runInContext(read("mini-sim/assets/js/crew-rig.js"), ctx);
vm.runInContext(read("mini-sim/assets/js/crew-core.js"), ctx);
globalThis.BCMCrewCore = ctx.BCMCrewCore;

const pad = await import("../mini-sim/first-planet/src/game/gamepad.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");

function gp({ axes = [0, 0, 0, 0], pressed = [], values = {} } = {}) {
  const buttons = Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: values[i] ?? (pressed.includes(i) ? 1 : 0) }));
  return { axes, buttons, connected: true };
}

test("crew-core holds the schemes by game form; the stick and d-pad walk in every form", () => {
  const C = globalThis.BCMCrewCore;
  for (const form of ["island", "race"]) assert.ok(C.controlScheme(form).hint, `no ${form} scheme`);
  assert.deepEqual([...pad.padKeys(gp({ axes: [0, -0.9] }), "island")], ["KeyW"]);
  assert.deepEqual([...pad.padKeys(gp({ axes: [-0.8, 0] }), "race")], ["KeyA"]);
  assert.deepEqual([...pad.padKeys(gp({ axes: [0.2, 0.2] }), "island")], [], "a resting stick presses nothing");
  assert.ok(pad.padKeys(gp({ pressed: [15] }), "island").has("KeyD"), "d-pad right");
});

test("the island and the race forms map the buttons differently", () => {
  const island = pad.padKeys(gp({ pressed: [0, 2, 3, 5] }), "island");
  for (const code of ["Space", "KeyE", "KeyF", "ShiftLeft"]) assert.ok(island.has(code), `island: ${code} not mapped`);
  const race = pad.padKeys(gp({ values: { 7: 0.8, 6: 0 } }), "race");
  assert.ok(race.has("KeyW"), "race: RT is not the throttle");
  assert.ok(pad.padKeys(gp({ values: { 6: 0.8 } }), "race").has("KeyS"), "race: LT is not the brake");
  assert.ok(!pad.padKeys(gp({ pressed: [3] }), "race").has("KeyF"), "race: Y still boards a bike");
});

test("pad keys reach the game together with the keyboard", () => {
  input.held.clear();
  input.held.add("KeyE");
  pad.padHeld.clear();
  pad.padHeld.add("KeyW");
  const keys = input.activeKeys();
  assert.ok(keys.has("KeyW") && keys.has("KeyE"), "the pad and the keyboard do not add up");
  pad.padHeld.clear();
  input.held.clear();
});

test("menu focus moves to the nearest button in the pushed direction (crew-core's rule)", () => {
  const rects = [
    { x: 100, y: 100, w: 200, h: 40 },
    { x: 100, y: 160, w: 200, h: 40 },
    { x: 100, y: 220, w: 95, h: 60 },
    { x: 205, y: 220, w: 95, h: 60 },
  ];
  assert.equal(pad.nextFocus(rects, 0, "down"), 1);
  assert.equal(pad.nextFocus(rects, 1, "down"), 2);
  assert.equal(pad.nextFocus(rects, 2, "right"), 3);
  assert.equal(pad.nextFocus(rects, 3, "up"), 1);
  assert.equal(pad.nextFocus(rects, 0, "up"), 0, "nothing above: focus stays");
});

test("the island and the race bind the pad by their form; menus are marked; no per-game key table", () => {
  assert.match(read("mini-sim/first-planet/src/components/desert-island.tsx"), /bindGamepad\(window, "island", \(\) => !!world\.sim\.dance, /);
  assert.match(read("mini-sim/first-planet/src/components/shoal-race.tsx"), /bindGamepad\(window, "race"\)/);
  for (const file of ["desert-island.tsx", "shoal-race.tsx"]) assert.match(read("mini-sim/first-planet/src/components/" + file), /data-gamepad-menu/);
  const own = read("mini-sim/first-planet/src/game/gamepad.ts");
  assert.doesNotMatch(own, /\[\s*\d+\s*,\s*"Key[A-Z]"\s*\]/, "gamepad.ts keeps its own key table instead of crew-core's");
});

// BUG-069: run the real pad poller with a DOM double of the captain's briefing.
test("A selects the focused ship in the captain briefing", () => {
  const opening = read("mini-sim/first-planet/src/components/sphere-world.tsx").match(/<div[^>]*\bdata-orbis-briefing\b[^>]*>/)?.[0] ?? "";
  const descriptors = Object.fromEntries(["document", "navigator"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  let chosen = null, frame, unbind;
  const button = { offsetParent: {}, setAttribute() {}, removeAttribute() {}, focus() {}, click() { chosen = "captain-ship"; } };
  const menu = { offsetParent: {}, closest:()=>null, querySelectorAll: () => [button] };
  const doc = { querySelectorAll: (selector) => selector === "[data-gamepad-menu]" && /\bdata-gamepad-menu\b/.test(opening) ? [menu] : [], createElement: () => ({}), head: { appendChild() {} } };
  try {
    Object.defineProperty(globalThis, "document", { configurable: true, value: doc });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: { getGamepads: () => [gp({ pressed: [0] })] } });
    unbind = pad.bindGamepad({ requestAnimationFrame(fn) { frame = fn; return 1; }, cancelAnimationFrame() {} }, "island");
    frame(1000);
    assert.equal(chosen, "captain-ship", "A did not select the captain's ship");
  } finally {
    unbind?.();
    for (const [k, d] of Object.entries(descriptors)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
});

// BUG-067: the second connected pad is polled but never merged into island movement.
test("two pads route to separate dancers and disconnect clears P2", () => {
  const descriptors = Object.fromEntries(["document", "navigator"].map(k => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  let frame, unbind;
  let pads = [gp({pressed:[0]}), gp({pressed:[4]})];
  try {
    Object.defineProperty(globalThis, "document", { configurable: true, value: {querySelectorAll: () => []} });
    Object.defineProperty(globalThis, "navigator", { configurable: true, value: {getGamepads: () => pads} });
    unbind = pad.bindGamepad({requestAnimationFrame(fn) { frame = fn; return 1; }, cancelAnimationFrame() {}}, "island");
    frame(1000);
    const p2 = input.danceKeys?.(1) ?? input.activeKeys();
    assert.ok(p2.has("KeyQ") && !p2.has("Space"), "second pad did not exclusively control P2");
    assert.ok(input.activeKeys().has("Space") && !input.activeKeys().has("KeyQ"), "second pad leaked into island movement");
    pads = [pads[0]];
    frame(1020);
    assert.equal(input.danceControlSource(1), "keyboard");
    assert.equal(input.danceKeys(1).size, 0);
  } finally {
    unbind?.();
    for (const [k, d] of Object.entries(descriptors)) if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k];
  }
});


test("Orbis flight reserves the d-pad for spells, not thrust or yaw; A fires without lift", () => {
  for (const i of [12,13,14,15]) assert.equal(pad.padKeys(gp({pressed:[i]}),"orbis").size,0,"spell direction must not produce flight movement");
  assert.deepEqual([...pad.padKeys(gp({pressed:[0]}),"orbis")],["Space"]);
  assert.deepEqual([...pad.padKeys(gp({axes:[0,0,0,-.8]}),"orbis")],["KeyR"]);
  assert.deepEqual([...pad.padKeys(gp({axes:[0,0,0,.8]}),"orbis")],["KeyF"]);
  assert.deepEqual([...pad.padKeys(gp({pressed:[8]}),"orbis")],[],"Back must not select a spell");
  assert.ok(pad.padKeys(gp({pressed:[14]}),"island").has("KeyA"),"briefing/hack d-pad remains");
  assert.ok(pad.padKeys(gp({pressed:[14]}),"race").has("KeyA"),"race unchanged");
});

// O1 (owner 19.12.2026): "то же управление". The expected sides come from the space flight itself, not from Orbis.
test("Orbis pad flies like the ship in space: left stick thrust and slip, right stick turn, RT fire, LT down", () => {
  const space = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
  assert.match(space, /strafe:[^\n]*\+ pad\.lx,/);
  assert.match(space, /yaw:[^\n]*pad\.rx \*/);
  assert.match(space, /pad\.vert = [^\n]*btn\(6\)/);
  assert.match(space, /const fire = \(btn\(7\) \|\|[^\n]*\n\s*if \(fire\) \(pad\.fire \? pilotShot : pilotTrigger\)\(\)/);
  const keys = (state) => [...pad.padKeys(gp(state), "orbis")];
  assert.deepEqual(keys({axes:[-.8,0,0,0]}), ["KeyQ"], "left stick left slips");
  assert.deepEqual(keys({axes:[.8,0,0,0]}), ["KeyE"], "left stick right slips");
  assert.deepEqual(keys({axes:[0,-.8,0,0]}), ["KeyW"]);
  assert.deepEqual(keys({axes:[0,.8,0,0]}), ["KeyS"]);
  assert.deepEqual(keys({axes:[0,0,-.8,0]}), ["KeyA"], "right stick left turns");
  assert.deepEqual(keys({axes:[0,0,.8,0]}), ["KeyD"], "right stick right turns");
  assert.deepEqual(keys({pressed:[7]}), ["Space"], "RT fires, not thrust");
  assert.deepEqual(keys({pressed:[6]}), ["KeyF"], "LT goes down, not back");
  assert.ok(pad.padKeys(gp({axes:[-.8,0,0,0]}), "island").has("KeyA"), "walking keeps the left stick");
  assert.ok(pad.padKeys(gp({axes:[-.8,0,0,0]}), "race").has("KeyA"), "race keeps the left stick");
});

test("Orbis sticks keep their strength: half a push is slower than a full one, with space's dead zones", async () => {
  const space = read("mini-sim/assets/js/mini-sim.js");
  assert.match(space, /pad\.lx = dz\(ax\[0\] \|\| 0, 0\.16\)/);
  assert.match(space, /pad\.rx = dz\(ax\[2\] \|\| 0, 0\.14\)/);
  const { flightIntent } = await import("../mini-sim/first-planet/src/game/sphere/flight-intent.ts");
  const none = new Set();
  const fly = (axes, keys = none, pressed = []) => flightIntent(keys, gp({ axes, pressed }), false);
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  near(fly([.58, 0, 0, 0]).strafe, .5);
  near(fly([0, -.58, 0, 0]).thrust, .5);
  near(fly([0, .58, 0, 0]).thrust, -.3); // reverse keeps its 0.6 share
  near(fly([0, 0, .57, 0]).yaw, .5);
  near(fly([0, 0, 0, .57]).pitch, .5); // pulled back raises the nose, as in space (settings.invertPitch)
  assert.deepEqual({ ...fly([1, -1, 1, 1]) }, { thrust: 1, yaw: 1, lift: 0, pitch: 1, strafe: 1, boost: 0, fire: false });
  const rest = fly([.15, -.15, .13, .13]);
  assert.ok(!rest.thrust && !rest.yaw && !rest.pitch && !rest.strafe, "a resting stick drifts");
  assert.equal(fly([0, -1, 0, 0], new Set(["KeyW"])).thrust, 1, "keys and stick together do not exceed full thrust");
  assert.equal(fly([0, 0, 0, 0], none, [6]).lift, -1, "LT still goes down");
  assert.equal(fly([0, 0, 0, 0], none, [5]).boost, 1);
  assert.equal(fly([0, 0, 0, 0], none, [12]).thrust, 0, "the d-pad stays with the spells");
  const keyboard = flightIntent(new Set(["KeyS", "KeyQ", "KeyD", "KeyR", "Space"]), null, false);
  assert.deepEqual({ ...keyboard }, { thrust: -.6, yaw: -1, lift: 1, pitch: 0, strafe: 1, boost: 0, fire: true });
});

test("the phone's Orbis stick keeps its strength too, and lets go when the finger or the context does", async () => {
  const { flightIntent } = await import("../mini-sim/first-planet/src/game/sphere/flight-intent.ts");
  const finger = {}, other = {};
  const fly = (keys = new Set()) => flightIntent(keys, null, false, input.readTouchStick());
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`);
  try {
    input.setTouchStick(.58, -.58, finger);
    near(fly().yaw, .5); near(fly().thrust, .5);
    assert.equal(input.activeKeys().size, 0, "an analog stick must not press keys as well");
    input.setTouchStick(0, 1, finger); near(fly().thrust, -.6);
    input.setTouchStick(.15, .15, finger); assert.ok(!fly().yaw && !fly().thrust, "a resting finger drifts");
    input.setTouchStick(1, -1, finger);
    assert.equal(fly(new Set(["KeyW"])).thrust, 1);
    input.releaseTouchStick(other); assert.equal(fly().yaw, 1, "another stick released this one");
    input.releaseTouchStick(finger); assert.equal(input.readTouchStick(), null);
    input.setTouchStick(1, 0, finger); input.clearTouchInput(); assert.ok(!fly().yaw, "leaving the flight keeps turning");
  } finally { input.clearTouchInput(); }
  const pads = read("mini-sim/first-planet/src/components/sphere-world.tsx").match(/<TouchPad inline[^\n]*/g);
  assert.deepEqual(pads.map((p) => /\banalog\b/.test(p)), [false, true], "flight is analog, the SupaFlex board keeps steps");
});

test("actual poller switches flight and hack pad schemes without leaking d-pad movement", () => {
  const descriptors=Object.fromEntries(["document","navigator"].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  let frame,unbind,form="orbis";
  try {
    Object.defineProperty(globalThis,"document",{configurable:true,value:{querySelectorAll:()=>[]}});
    Object.defineProperty(globalThis,"navigator",{configurable:true,value:{getGamepads:()=>[gp({pressed:[12]})]}});
    unbind=pad.bindGamepad({requestAnimationFrame(fn){frame=fn;return 1},cancelAnimationFrame(){}},()=>form);
    frame(1000);assert.equal(pad.padHeld.size,0);
    form="island";frame(1020);assert.ok(pad.padHeld.has("KeyW"));
    form="orbis";frame(1040);assert.equal(pad.padHeld.size,0);
  }finally{unbind?.();for(const [k,d] of Object.entries(descriptors))if(d)Object.defineProperty(globalThis,k,d);else delete globalThis[k]}
});


test("touch release preserves physical key and other touch owners; forced and dancer routing stay separate",()=>{
 const a={},b={};
 input.held.clear();input.clearTouchInput();input.padKeysHeld.clear();input.setDancePads(false,null);
 try{
  input.held.add("KeyW");input.pressTouch("KeyW",a);input.releaseTouch("KeyW",a);
  assert.ok(input.activeKeys(false).has("KeyW"));
  input.held.clear();
  input.pressTouch("Space",a);input.pressTouch("Space",b);input.pressTouch("Space",a);
  input.releaseTouch("Space",a);assert.ok(input.activeKeys(false).has("Space"));
  input.releaseTouch("Space",a);assert.ok(input.activeKeys(false).has("Space"));
  input.releaseTouch("Space",b);assert.ok(!input.activeKeys(false).has("Space"));
  input.pressTouch("KeyE",a);input.padKeysHeld.add("KeyW");
  assert.ok(input.activeKeys().has("KeyE")&&input.activeKeys().has("KeyW"));
  assert.deepEqual([...input.activeKeys(false)],["KeyE"]);
  input.setDancePads(true,new Set(["KeyQ"]));
  assert.deepEqual([...input.danceKeys(0)],["KeyW"]);
  assert.deepEqual([...input.danceKeys(1)],["KeyQ"]);
  input.setDancePads(false,null);input.padKeysHeld.clear();
  assert.deepEqual([...input.danceKeys(0)],["KeyE"]);
  input.setForced(["KeyR"]);assert.deepEqual([...input.activeKeys()],["KeyR"]);input.setForced(null);
  input.clearTouchInput();input.pressTouch("KeyE",b);input.releaseTouch("KeyE",a);
  assert.ok(input.activeKeys().has("KeyE"),"stale owner cannot release a new gesture");
  input.clearTouchInput();assert.equal(input.activeKeys().size,0);
 }finally{input.held.clear();input.clearTouchInput();input.padKeysHeld.clear();input.setDancePads(false,null);input.setForced(null)}
 const touch=read("mini-sim/first-planet/src/components/touch-pad.tsx");
 assert.match(touch,/releaseTouch\(code, mine.current\)/);
 assert.doesNotMatch(touch,/held\.(?:add|delete)\(/);
});


test("IDEA-064 lesson and music stick-clicks are edge-triggered, scoped to hall",()=>{
 const gamepad=read("mini-sim/first-planet/src/game/gamepad.ts");
 const island=read("mini-sim/first-planet/src/components/desert-island.tsx");
 assert.match(gamepad,/c\.padButtonDown\(p, 10\) && !prev\.has\("pad:L3"\)/);
 assert.match(gamepad,/inRoom && c\.padButtonDown\(p, 11\) && !prev\.has\("pad:R3"\)/);
 assert.match(island,/world\.sim\.dance \|\| world\.sim\.onHallFloor\(\)/);
 assert.match(island,/world\.sim\.dance\?\.mode !== "solo"/);
});

test("BUG-065 battle keeps the original controls and adds pitch and salvage without changing island",()=>{
  const up=gp({axes:[1,-1,0,-1],pressed:[0,2,5,11]});
  const keys=pad.padKeys(up,"battle");
  for(const code of ["KeyD","KeyW","Space","KeyE","ShiftLeft","KeyR","KeyG"]) assert.ok(keys.has(code),code);
  assert.equal(pad.padKeys(up,"island").has("KeyG"),false);
  assert.equal(pad.padKeys(up,"island").has("KeyR"),false);
  assert.ok(pad.padKeys(gp({axes:[0,0,0,1]}),"battle").has("KeyF"));
  assert.equal(pad.padKeys(gp({pressed:[6]}),"battle").has("KeyF"),false);
  assert.equal(pad.padKeys(gp(),"battle").size,0);
});

test("BUG-065 sector keeps lateral controls and both pitch directions without battle salvage",()=>{
  const keys=pad.padKeys(gp({axes:[-1,-1,0,-1],pressed:[4,5,11]}),"sector");
  for(const code of ["KeyA","KeyW","KeyR","KeyQ","ShiftLeft"]) assert.ok(keys.has(code),code);
  assert.equal(keys.has("KeyG"),false);
  assert.ok(pad.padKeys(gp({axes:[0,0,0,1]}),"sector").has("KeyF"));
  assert.ok(pad.padKeys(gp({pressed:[2]}),"sector").has("KeyE"));
  assert.equal(pad.padKeys(gp(),"sector").size,0);
});

test("BUG-065 race handbrake releases independently of touch throttle; R3 only recovers in race",()=>{
  const finger={}, brake={};
  try {
    input.pressTouch("KeyW",finger);
    input.pressTouch("KeyZ",brake);
    assert.equal(input.readDrive().handbrake,true);
    input.releaseTouch("KeyZ",brake);
    assert.equal(input.readDrive().handbrake,false);
    assert.ok(input.readDrive().throttle>0);
  } finally { input.clearTouchInput(); }
  assert.deepEqual([...pad.padKeys(gp({pressed:[11]}),"race")],["KeyR"]);
  assert.deepEqual([...pad.padKeys(gp({pressed:[11]}),"island")],["KeyT"]);
});

test("BUG-065 Shoal touch brake, drift and item each trigger only their own drive action",()=>{
  const race=read("mini-sim/first-planet/src/components/shoal-race.tsx");
  assert.match(race,/<TouchPad\b[^]*?spacedActions/);
  const finger={};
  for (const [i,label] of ["Тормоз","Дрифт","Предмет"].entries()) {
    const code=race.match(new RegExp('code: "([^"]+)", label: "'+label+'"'))[1];
    try {
      input.pressTouch(code,finger);
      const d=input.readDrive();
      assert.deepEqual([!!d.brake,d.drift,d.use],[0,1,2].map(j=>i===j),label);
    } finally { input.releaseTouch(code,finger); }
  }
});
