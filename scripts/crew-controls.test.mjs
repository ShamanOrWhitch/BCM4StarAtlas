import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";
import test from "node:test";

const source = await readFile(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
const context = { window: {}, console, Promise, Map, Set, Math, Number, String, Array, Object };
vm.runInNewContext(source, context, { filename: "crew-core.js" });
const core = context.window.BCMCrewCore;

test("Crew Core exposes one normalized intent for keyboard, touch and gamepad", () => {
  assert.equal(typeof core.createCrewControls, "function");
  const p1 = core.createCrewControls({ playerIndex: 0 });
  p1.key("KeyD", true, false);
  p1.key("ArrowUp", true, false);
  p1.key("Space", true, false);
  p1.key("KeyQ", true, false);
  const intent = p1.intent();
  assert.equal(intent.moveX, 1);
  assert.equal(intent.moveY, -1);
  assert.equal(intent.jump, true);
  assert.equal(intent.jumpEdge, true);
  assert.equal(intent.fire, true);
  assert.deepEqual([intent.dash, intent.activate, intent.floor], [false, false, false]);
  assert.equal(p1.intent().jumpEdge, false, "jump edge is emitted once while the key stays down");
});

test("P2 keyboard bindings normalize to the same action contract", () => {
  const p2 = core.createCrewControls({ playerIndex: 1 });
  p2.key("KeyL", true, false);
  p2.key("KeyT", true, false);
  p2.key("KeyP", true, false);
  p2.key("KeyO", true, false);
  const intent = p2.intent();
  assert.equal(intent.moveX, 1);
  assert.equal(intent.moveY, -1);
  assert.equal(intent.jumpEdge, true);
  assert.equal(intent.activate, true);
});

test("Gamepad axes provide analog moveX/moveY and button actions produce one-shot edges", () => {
  const controls = core.createCrewControls({ playerIndex: 0 });
  const pad = {
    connected: true,
    axes: [0.65, -0.72],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false }))
  };
  pad.buttons[0].pressed = true;
  pad.buttons[3].pressed = true;
  controls.gamepad(pad);
  const first = controls.intent();
  // Default shared dead zone rescales the remaining stick range linearly.
  assert.ok(Math.abs(first.moveX-(.65-.22)/.78)<1e-12);
  assert.ok(Math.abs(first.moveY-(-.72+.22)/.78)<1e-12);
  assert.equal(first.jump, true);
  assert.equal(first.jumpEdge, true);
  assert.equal(first.fire, true);
  assert.equal(controls.intent().jumpEdge, false);
  pad.buttons[2].pressed = true;
  controls.gamepad(pad);
  assert.equal(controls.intent().activate, true);
  controls.gamepad(null);
  const released = controls.intent();
  assert.equal(released.moveX, 0);
  assert.equal(released.moveY, 0);
  assert.equal(released.fire, false);
});

test("Touch actions combine and a fast activation tap remains latched until read", () => {
  const controls = core.createCrewControls({ playerIndex: 0 });
  controls.touch("right", true);
  controls.touch("up", true);
  controls.touch("activate", true);
  controls.touch("activate", false);
  const intent = controls.intent();
  assert.equal(intent.moveX, 1);
  assert.equal(intent.moveY, -1);
  assert.equal(intent.activate, true);
  assert.equal(controls.intent().activate, false);
  controls.clear();
  assert.deepEqual([controls.intent().moveX, controls.intent().moveY], [0, 0]);
});

test("Crew Core reports shared locomotion states using level-supplied motion and dt", () => {
  const store = {};
  const pose = (actor, dt) => core.crewSpritePose(actor, dt, store);
  assert.equal(pose({ moving: false, grounded: true }, 0.016).state, "idle");
  assert.equal(pose({ moving: true, speed: 4, grounded: true }, 0.016).state, "walk");
  assert.equal(pose({ moving: true, speed: 9, grounded: true }, 0.016).state, "run");
  assert.equal(pose({ moving: true, grounded: false, vy: 3 }, 0.016).state, "jump-rise");
  assert.equal(pose({ moving: true, grounded: false, vy: -3 }, 0.016).state, "fall");
  assert.equal(pose({ moving: false, grounded: false, hanging: true }, 0.016).state, "hang");
  assert.equal(pose({ moving: false, grounded: true, climbing: true }, 0.016).state, "climb");
  const landingStore = { bcmWasGrounded: false };
  assert.equal(core.crewSpritePose({ moving: false, grounded: true }, 0.016, landingStore).state, "land");
});


test("Crew Core owns replaceable Tower control schemes and optional actions", () => {
  const towerControls = core.createCrewControls({
    playerIndex: 0,
    replaceBindings: true,
    keyBindings: {
      KeyA: "left", KeyD: "right", KeyW: "up", KeyS: "down",
      Space: "jump", KeyE: "activate"
    },
    extraActions: {
      restart: { keys: ["KeyR"], buttons: [3], output: "restartEdge" }
    },
    axisDeadZone: 0.22,
    axisExponent: 2
  });
  assert.equal(towerControls.key("ArrowLeft", true, false), null, "replaceBindings must remove defaults the level does not use");
  towerControls.key("KeyW", true, false);
  towerControls.key("KeyR", true, false);
  const keys = towerControls.intent();
  assert.equal(keys.moveY, -1);
  assert.equal(keys.restartEdge, true);
  assert.equal(towerControls.intent().restartEdge, false);
  towerControls.key("KeyW", false, false);
  towerControls.key("KeyR", false, false);

  const pad = { connected: true, axes: [0.4, -0.4], buttons: Array.from({ length: 16 }, () => ({ pressed: false })) };
  pad.buttons[3].pressed = true;
  towerControls.gamepad(pad);
  const gamepad = towerControls.intent();
  assert.ok(gamepad.moveX > 0 && gamepad.moveX < 0.1, "the shared squared curve must soften a light stick push");
  assert.ok(gamepad.moveY < 0 && gamepad.moveY > -0.1);
  assert.equal(gamepad.restartEdge, true, "a level-specific gamepad action must use the shared edge latch");
  assert.equal(gamepad.gamepad, true);
  towerControls.gamepad(null);
  assert.equal(towerControls.intent().gamepad, false);
});

test("mouse/tilt analog input enters the same normalized Crew Core intent", () => {
  const controls = core.createCrewControls({ playerIndex: 0, replaceBindings: true });
  controls.analog(0.35, -0.4);
  const first = controls.intent();
  assert.equal(first.moveX, 0.35);
  assert.equal(first.moveY, -0.4);
  assert.equal(first.stickX, 0.35);
  assert.equal(first.stickY, 0.4);
  controls.analog(0, 0);
  assert.deepEqual([controls.intent().moveX, controls.intent().moveY], [0, 0]);
});

test("Crew Core held pad does not regenerate jump, dash or activate edges at poll rate",()=>{
  const c=core.createCrewControls({playerIndex:0});
  const pad={connected:true,axes:[.65,-.72],buttons:Array.from({length:16},()=>({pressed:false}))};
  for(const i of [0,1,2,3,4])pad.buttons[i].pressed=true;
  c.gamepad(pad);let v=c.intent();assert.ok(v.jumpEdge&&v.dash&&v.activate&&v.floor&&v.fire);
  for(let i=0;i<10;i++){c.gamepad(pad);v=c.intent();assert.ok(v.jump&&v.fire);assert.ok(!v.jumpEdge&&!v.dash&&!v.activate&&!v.floor);}
  pad.buttons[2].pressed=false;c.gamepad(pad);pad.buttons[2].pressed=true;c.gamepad(pad);
  assert.equal(c.intent().activate,true);
  c.gamepad(null);assert.equal(c.intent().fire,false);
});
test("Crew Core hint follows shared input without changing physical pad movement or assignment",()=>{
  const c=core.createCrewControls({playerIndex:0});
  const pad={connected:true,axes:[.65,0],buttons:[]};
  c.gamepad(pad);
  context.window.BCMInputDevice={kind:"pad"};
  const a=c.intent();assert.equal(a.hintKind,"pad");assert.equal(a.gamepad,true);
  context.window.BCMInputDevice.kind="pointer";
  const b=c.intent();assert.equal(b.hintKind,"pointer");assert.equal(b.gamepad,true);assert.equal(b.moveX,a.moveX);
  context.window.BCMInputDevice.kind="touch";
  // A real touch selects the touch hint on hybrid laptops too; pointer media
  // describes a device capability, not the most recent intentional input.
  for(const coarse of [false,true]){
    context.window.matchMedia=()=>({matches:coarse});
    const t=c.intent();assert.equal(t.hintKind,"touch");assert.equal(t.gamepad,true);assert.equal(t.moveX,a.moveX);
  }
  context.window.BCMInputDevice.kind="pointer";
  assert.equal(c.intent().hintKind,"pointer","keyboard/mouse wins even on a coarse device");
  delete context.window.BCMInputDevice;delete context.window.matchMedia;
});

test("Crew Core follows actual touch and keyboard events on a fine-pointer hybrid without remapping the pad", async()=>{
  const inputSource=await readFile(new URL("../mini-sim/assets/js/input-device.js",import.meta.url),"utf8");
  const events=new Map();let now=1000;
  const win={matchMedia:()=>({matches:false}),addEventListener:(type,fn)=>events.set(type,fn),dispatchEvent(){},setTimeout(){throw Error("unexpected pending intent");}};
  vm.runInNewContext(inputSource,{window:win,navigator:{getGamepads:()=>[]},document:{},performance:{now:()=>now},CustomEvent:class{constructor(type,opts){this.type=type;this.detail=opts.detail;}}});
  const old=context.window.BCMInputDevice;
  try {
    context.window.BCMInputDevice=win.BCMInputDevice;
    const c=core.createCrewControls({playerIndex:0});
    c.gamepad({connected:true,axes:[.65,0],buttons:[]});
    const baseline=c.intent();assert.equal(baseline.hintKind,"pointer");
    now+=300;events.get("pointerdown")({pointerType:"touch"});
    assert.equal(win.BCMInputDevice.current,"touch");
    const touched=c.intent();assert.equal(touched.hintKind,"touch");assert.equal(touched.gamepad,true);assert.equal(touched.moveX,baseline.moveX);
    now+=300;events.get("keydown")({key:"w",repeat:false});
    assert.equal(win.BCMInputDevice.current,"keyboard");
    const keyed=c.intent();assert.equal(keyed.hintKind,"pointer");assert.equal(keyed.gamepad,true);assert.equal(keyed.moveX,baseline.moveX);
  } finally {if(old===undefined)delete context.window.BCMInputDevice;else context.window.BCMInputDevice=old;}
});
