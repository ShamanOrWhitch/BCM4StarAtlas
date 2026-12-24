// Owner 09.12.2026 (live): "нужна кнопка взлёта с Orbis в космос иначе мы там застряваем" and "отмена взлома в
// supaflex". Orbis has no Tower door (the island's way back), so a pilot who landed there had no way out.
//
// 1. The real loader.js in a vm with a small fake page: the Tower hands the planet over (bcm:tower:planet-ready),
//    then the planet asks for space (bcm:planet:space-return, which the Orbis takeoff button sends). The loader must
//    take the same road as the Tower's upper exit: save the ship for the return and reload into Space Labyrinth.
// 2. The Orbis screen wires the takeoff button and the SupaFlex cancel button (source check: the buttons and what they
//    call; the click itself is not driven here).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

function fakePage() {
  const listeners = new Map();
  const target = (name) => {
    const own = new Map();
    return {
      name,
      hidden: false,
      style: {},
      dataset: {},
      textContent: "",
      classList: { add() {}, remove() {}, toggle() {} },
      addEventListener(type, fn) { (own.get(type) || own.set(type, []).get(type)).push(fn); },
      dispatchEvent(event) { for (const fn of own.get(event.type) || []) fn(event); return true; },
      querySelector() { return null; },
      querySelectorAll() { return []; },
    };
  };
  const mount = target("mount");
  const status = target("status");
  const host = target("host");
  host.hidden = true;
  host.querySelector = (sel) => (sel === ".bcm-first-planet-root" ? mount : sel === ".bcm-first-planet-load-status" ? status : null);
  const root = target("tower");
  root.parentElement = { querySelector: (sel) => (sel === ".bcm-first-planet-host" ? host : null) };
  const log = { saved: 0, reloads: 0, mounted: [] };
  const window = {
    BCMFirstPlanetConfig: {},
    BCMFirstPlanet: {
      mount: async (_el, context) => { log.mounted.push(context.planet); },
      unmount() {},
      setLive() {},
    },
    BCMMiniSimSession: { currentLocation: "tower" },
    BCMPrepareMiniSimReturn: () => { log.saved += 1; return true; },
    location: { reload: () => { log.reloads += 1; } },
    addEventListener(type, fn) { (listeners.get(type) || listeners.set(type, []).get(type)).push(fn); },
    dispatchEvent(event) { for (const fn of listeners.get(event.type) || []) fn(event); return true; },
  };
  const document = {
    readyState: "complete",
    querySelectorAll: (sel) => (sel === ".bcm-tower" ? [root] : []),
    querySelector: () => null,
    addEventListener() {},
  };
  class CustomEvent { constructor(type, init = {}) { this.type = type; this.detail = init.detail; } }
  return { window, document, CustomEvent, root, host, log };
}

test("Tower fetches First Planet during descent and mounts it once at landing", async () => {
  const page = fakePage();
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {
    window: page.window, document: page.document, CustomEvent: page.CustomEvent, console, Promise, setTimeout,
  });
  const detail = { planet: "first", entryMode: "tower", seed: 7 };
  const dispatch = (type, detail) => page.root.dispatchEvent(new page.CustomEvent(type, { detail }));
  const settle = () => new Promise(resolve => setTimeout(resolve, 0));
  dispatch("bcm:tower:planet-preload", { ...detail, preload: true, assetsOnly: true });
  await settle();
  assert.deepEqual(page.log.mounted, []);
  assert.equal(page.host.hidden, true);

  dispatch("bcm:tower:planet-preload", detail);
  dispatch("bcm:tower:planet-ready", detail);
  await settle();
  assert.deepEqual(page.log.mounted, ["first"]);
  assert.equal(page.host.hidden, false);
  assert.equal(page.root.hidden, true);
});
test("Orbis takes off into space: the planet's space-return takes the Tower's upper-exit road", async () => {
  const page = fakePage();
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {
    window: page.window, document: page.document, CustomEvent: page.CustomEvent, console, Promise, setTimeout,
  });
  page.root.dispatchEvent(new page.CustomEvent("bcm:tower:planet-ready", { detail: { planet: "orbis" } }));
  await new Promise((resolve) => setTimeout(resolve, 0));
  await new Promise((resolve) => setTimeout(resolve, 0));
  assert.deepEqual(page.log.mounted, ["orbis"], "the planet was not mounted");
  assert.equal(page.host.hidden, false, "the planet is not on screen");

  page.window.dispatchEvent(new page.CustomEvent("bcm:planet:space-return", { detail: { planet: "orbis" } }));
  assert.equal(page.log.saved, 1, "the ship was not saved for the return to space");
  assert.equal(page.log.reloads, 1, "the page did not go back to Space Labyrinth");
  assert.equal(page.window.BCMMiniSimSession.currentLocation, "space-labyrinth");
});

test("no planet on screen: a stray space-return does nothing", () => {
  const page = fakePage();
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {
    window: page.window, document: page.document, CustomEvent: page.CustomEvent, console, Promise, setTimeout,
  });
  page.window.dispatchEvent(new page.CustomEvent("bcm:planet:space-return", {}));
  assert.equal(page.log.reloads, 0, "a space-return with no planet open reloaded the page");
});

test("the Orbis screen has a takeoff button and a SupaFlex cancel button", () => {
  const sphere = read("mini-sim/first-planet/src/components/sphere-world.tsx");
  const embed = read("mini-sim/first-planet/src/first-planet-embed.tsx");
  assert.match(sphere, /data-orbis-takeoff[^>]*onClick=\{takeoff\}/, "no takeoff button");
  assert.match(sphere, /session\.orbisColony=g\.exportColony\(\);\s*onTakeoff\?\.\(g\.state\.arrivalShip \?\? undefined\)/, "colony must be saved before the return event");
  assert.match(sphere, /data-supaflex-leave[^>]*onClick=\{\(\) => gameRef\.current\?\.leaveHack\(\)\}/, "no SupaFlex cancel button calling leaveHack");
  assert.match(embed, /<SphereWorld[^>]*onTakeoff=\{takeOff\}/, "the embed does not hand Orbis a takeoff");
  assert.match(embed, /bcm:planet:space-return/, "the embed takeoff does not ask the loader for space");
});


test("Orbis atmosphere uses the planet host without Tower gameplay and commits only after mount", async () => {
  const page = fakePage();
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {window:page.window,document:page.document,CustomEvent:page.CustomEvent,console,Promise,setTimeout});
  let committed=0;
  const detail={planet:"orbis",entryMode:"atmosphere",arrivalShip:{id:"calico-evac",file:"mesh/ships/example.glb"}};
  assert.equal(await page.window.BCMEnterPlanetDirect(detail,()=>{assert.deepEqual(page.log.mounted,["orbis"]);committed++;return true}),true);
  assert.equal(committed,1);assert.equal(page.root.hidden,true);assert.equal(page.host.hidden,false);
  page.window.dispatchEvent(new page.CustomEvent("bcm:planet:space-return",{}));
  assert.equal(page.log.saved,1);assert.equal(page.log.reloads,1);
});

test("failed atmosphere mount does not commit or leave a stale host", async () => {
  const page=fakePage();page.window.BCMFirstPlanet.mount=async()=>{throw Error("missing bundle")};
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {window:page.window,document:page.document,CustomEvent:page.CustomEvent,console,Promise,setTimeout});
  let committed=0;
  assert.equal(await page.window.BCMEnterPlanetDirect({planet:"orbis",entryMode:"atmosphere",arrivalShip:{id:"calico-evac"}},()=>{committed++;return true}),false);
  assert.equal(committed,0);assert.equal(page.host.hidden,true);assert.equal(page.root.hidden,false);
});

test("planet route distinguishes Orbis aliases from solid ports",()=>{
  const window={};const ctx={window,console,URLSearchParams};
  vm.runInNewContext(read("mini-sim/assets/js/planet-ids.js"),ctx);
  vm.runInNewContext(read("mini-sim/assets/js/planet-landing.js"),ctx);
  const mode=window.BCMPlanetLanding.entryMode;
  assert.equal(mode("orbis"),"atmosphere");assert.equal(mode("sphere"),"atmosphere");
  for(const id of ["first","akenat","fable","pearce","ioki","opus"])assert.equal(mode(id),"tower");
});


function arrivalHullRegression(source) {
  // Execute the real dressWith callback and incoming-hull branch. The
  // normalizers are contract spies: yaw-only aimNose cannot lay a vertical GLB flat.
  const start=source.indexOf("  function dressWith(");
  const end=source.indexOf("  const shipModel",start);
  const a=source.indexOf("      if (s.arrivalShip) {");
  const b=source.indexOf(" else shipMesh.add(shipModel",a);
  if(start<0||end<0||a<0||b<0)throw Error("Orbis hull branches missing");
  const dress=source.slice(start,end).replace(/function dressWith\([^\n]+/,"function dressWith(holder, url, fit, nose = \"\") {");
  class V {constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z})}}
  class Group {
    constructor(){this.children=[];this.scale={setScalar(){}}}
    add(v){this.children.push(v)}
    clear(){this.children=[]}
  }
  class Box3 {
    setFromObject(m){this.m=m;return this}
    getSize(){return this.m.vertical?new V(2,12,2):new V(2,2,12)}
    getCenter(){return new V()}
  }
  const model={vertical:true,rotation:{y:0},position:{sub(){}},updateMatrixWorld(){}};
  const calls=[],shipMesh=new Group();
  const aimNose=(m,n)=>{calls.push(["aim",n]);m.rotation.y=0;};
  const settleNose=(m,n)=>{calls.push(["settle",n]);m.vertical=false;m.rotation.y=0;};
  const loader={load(_url,ready){ready({scene:model})}};
  const lifetime={attach(_holder,_model,apply){apply()}};
  const THREE={Group,Box3,Vector3:V};
  const run=new Function("loader","lifetime","THREE","aimNose","settleNose","shipMesh","makeShip","shipUrl","s","make",dress+"\n"+source.slice(a,b));
  run(loader,lifetime,THREE,aimNose,settleNose,shipMesh,()=>new Group(),x=>x,{arrivalShip:{file:"mesh/ships/vertical.glb",nose:"+z"}},{length:18});
  if(model.vertical)throw Error("arriving GLB remains vertical");
  if(JSON.stringify(calls)!==JSON.stringify([["settle","+z"]]))throw Error("arrival normalizer not called exactly once");
  if(Math.abs(model.rotation.y-Math.PI)>1e-9)throw Error("wrong Orbis forward axis");
  if(shipMesh.children.length!==1||shipMesh.children[0].children[0].children[0]!==model)throw Error("normalized model not attached");
}

test("direct Orbis arrival normalizes a vertical GLB before fitting and attaching it",()=>{
  arrivalHullRegression(read("mini-sim/first-planet/src/game/sphere/sphere-scene.ts"));
});


async function arrivalReturnRegression(sources, page, assert) {
  const arrival={id:"calico-evac",name:"Calico Evac",file:"mesh/ships/calico/variant.glb",length:18,nose:"+z"};
  const chosenFlight={...arrival,parkedFile:"mesh/ships/calico/parked.glb",category:"Transport"};
  const surfaceFlight={id:"skiff",file:"mesh/ships/skiff/flight.glb",parkedFile:"mesh/ships/skiff/off.glb"};
  let payload;
  const storage={setItem(_key,value){payload=JSON.parse(value)}};
  const w=page.window;
  w.BCMMiniCrewSelection={shipId:"skiff",players:[{id:"pilot"}]};
  const start=sources.main.indexOf("  window.BCMPrepareMiniSimReturn =");
  const end=sources.main.indexOf("  function restoreShipFromLocalReturn",start);
  new Function("window","surfaceFlight","chosenFlight","labyrinthSeed","worldMission","sessionStorage","LOCAL_RETURN_STORAGE_KEY",sources.main.slice(start,end))(w,surfaceFlight,chosenFlight,7,{},storage,"return");
  const save=w.BCMPrepareMiniSimReturn;
  w.BCMPrepareMiniSimReturn=(hull)=>{page.log.saved++;return save(hull)};
  new Function("window","document","CustomEvent","console","Promise","setTimeout",sources.loader)(w,page.document,page.CustomEvent,{error(){}},Promise,()=>{});
  assert.equal(await w.BCMEnterPlanetDirect({planet:"orbis",entryMode:"atmosphere",arrivalShip:arrival},()=>true),true);
  const es=sources.embed.indexOf("    const takeOff =");
  const ee=sources.embed.indexOf("    return <SphereWorld",es);
  const embed=sources.embed.slice(es,ee).replace(/const takeOff = \([^\n]*\) => \{/,"const takeOff = (arrivalShip) => {");
  const onTakeoff=new Function("window","CustomEvent","planetMusicRef","hackMusicRef",embed+"\nreturn takeOff;")(w,page.CustomEvent,{current:null},{current:null});
  const ss=sources.sphere.indexOf("  const takeoff =");
  const se=sources.sphere.indexOf("  const touchSpell",ss);
  assert.match(sources.sphere,/data-orbis-takeoff[^>]*onClick=\{takeoff\}/);
  assert.match(sources.embed,/<SphereWorld[^>]*onTakeoff=\{takeOff\}/);
  const game={state:{phase:"fly",ship:{},arrivalShip:arrival,hack:null,orbit:null},exportColony:()=>({seed:7})};
  const takeoff=new Function("window","gameRef","liveRef","onTakeoff","takeoffArmed","takeoffRef",sources.sphere.slice(ss,se)+"\nreturn takeoff;")(w,{current:game},{current:true},onTakeoff,{current:false},{current:null});
  takeoff();
  assert.equal(page.log.saved,1);
  assert.equal(page.log.reloads,1);
  assert.equal(payload.crewSelection.shipId,arrival.id,"return must keep actual arrival hull, not stale surface hull");
  assert.equal(payload.crewSelection.shipFile,arrival.file);
  assert.equal(payload.crewSelection.shipParkedFile,chosenFlight.parkedFile);
  assert.equal(payload.session.currentLocation,"space-labyrinth");
  assert.deepEqual(payload.session.orbisColony,{seed:7});
  assert.equal(payload.crewSelection.players[0].id,"pilot");
  takeoff();
  assert.equal(page.log.reloads,1,"duplicate click must not reload twice");
}

test("arrival takeoff callback returns the same hull even with a stale surface selection",async()=>{
  await arrivalReturnRegression({sphere:read("mini-sim/first-planet/src/components/sphere-world.tsx"),embed:read("mini-sim/first-planet/src/first-planet-embed.tsx"),loader:read("mini-sim/first-planet/loader.js"),main:read("mini-sim/assets/js/mini-sim.js")},fakePage(),assert);
});


function takeoffMinimum(source, rootPx) {
  // Read the live JSX button sizing. Tailwind spacing is .25rem; the host
  // sets html font-size 14px, so min-h-11 is only 38.5 CSS px.
  const button=source.match(/<button\b[^>]*data-orbis-takeoff[^>]*>/)?.[0];
  if(!button)throw Error("takeoff button missing");
  const explicit=button.match(/minHeight:\s*(\d+)/);
  const spacing=button.match(/\bmin-h-(\d+)\b/);
  const minimum=explicit?Number(explicit[1]):spacing?Number(spacing[1])*rootPx/4:0;
  return {minimum,explicit:!!explicit};
}

test("Orbis takeoff keeps a 44 CSS pixel minimum under the phone host root font",()=>{
  const source=read("mini-sim/first-planet/src/components/sphere-world.tsx");
  for(const rootPx of [12,14,16]){
    const size=takeoffMinimum(source,rootPx);
    assert.ok(size.minimum>=44, `takeoff minimum ${size.minimum}px at root ${rootPx}px`);
    assert.equal(size.explicit,true,"minimum must not depend on rem");
  }
});


async function checkTowerRollback(source) {
 const page=fakePage();
 let live=0;page.window.BCMFirstPlanet.setLive=()=>live++;
 page.window.BCMTowerAPI={beginAscent:()=>false};
 new Function("window","document","CustomEvent",source)(page.window,page.document,page.CustomEvent);
 page.root.dispatchEvent(new page.CustomEvent("bcm:tower:planet-ready",{detail:{planet:"first",seed:7}}));
 for(let i=0;i<20;i++)await Promise.resolve();
 page.window.dispatchEvent(new page.CustomEvent("bcm:planet:tower-enter",{detail:{planet:"first",seed:7}}));
 for(let i=0;i<40;i++)await Promise.resolve();
 return [page.log.mounted.length===2,page.root.hidden&&!page.host.hidden,page.window.BCMMiniSimSession.currentLocation==="first-planet",live>=2];
}
test("Failed Tower ascent restores the live planet and its session location",async()=>{assert.deepEqual(await checkTowerRollback(read("mini-sim/first-planet/loader.js")),[true,true,true,true]);});

async function checkTwinsunLandingParty(source) {
  const page=fakePage(),mounted=[],unmounted=[];
  page.window.BCMFirstPlanet.mount=async(_el,c)=>mounted.push({crew:c.crew[0].id,ship:c.arrivalShip.file});
  page.window.BCMFirstPlanet.unmount=()=>unmounted.push(true);
  new Function("window","document","CustomEvent",source)(page.window,page.document,page.CustomEvent);
  const land={planet:"first",entryMode:"tower",seed:7,sessionId:"same-session",crew:[{id:"pilot-a"}],arrivalShip:{id:"calico",file:"A.glb"}};
  const dispatch=(type,detail)=>page.root.dispatchEvent(new page.CustomEvent(type,{detail}));
  const settle=async()=>{for(let i=0;i<40;i++)await Promise.resolve();};
  dispatch("bcm:tower:planet-preload",{...land,preload:true});await settle();
  const final={...land,crew:[{id:"pilot-b"}],arrivalShip:{id:"calico",file:"B.glb"}};
  dispatch("bcm:tower:planet-ready",final);await settle();
  // Duplicate notification with the same actual party must not remount.
  dispatch("bcm:tower:planet-ready",final);await settle();
  return {mounted,unmounted:unmounted.length,live:page.root.hidden&&!page.host.hidden,location:page.window.BCMMiniSimSession.currentLocation};
}
test("Twinsun remounts a same-seed landing if the actual crew or hull variant changed",async()=>{
  const result=await checkTwinsunLandingParty(read("mini-sim/first-planet/loader.js"));
  assert.deepEqual(result,{mounted:[{crew:"pilot-a",ship:"A.glb"},{crew:"pilot-b",ship:"B.glb"}],unmounted:1,live:true,location:"first-planet"});
});


test("Orbis takeoff label uses the canonical pad input kind in source and served bundle",()=>{
 const root=new URL("../",import.meta.url);
 const component=readFileSync(new URL("mini-sim/first-planet/src/components/sphere-world.tsx",root),"utf8");
 const code=readFileSync(new URL("mini-sim/first-planet/src/game/island/control-hints.ts",root),"utf8");
 assert.match(code,/IslandInputKind\s*=\s*"pointer"\s*\|\s*"pad"\s*\|\s*"touch"/);
 const expr=component.match(/Взлёт в космос\{(inputKind[^}]+)\}/)?.[1];assert.ok(expr);
 const hint=new Function("inputKind","return "+expr);
 assert.equal(hint("pad")," · Start, A");assert.equal(hint("touch"),"");assert.equal(hint("pointer"),"");
});

test("after a return the entry gate re-arms only once the ship has left it (owner 19.12 live loop)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
  assert.match(src, /function pushShipOffTowerGate\(\) \{\n\s+returnGateNeedsExit = true;/);
  assert.match(src, /if \(returnGateNeedsExit && gate && gateDistance > 30\) returnGateNeedsExit = false;/);
  assert.match(src, /gateDistance <= 14 && !returnGateNeedsExit &&/);
});

test("restored sector after a return is dressed like an arrival, not left with the ONI CSS look", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");
  const restore = src.slice(src.indexOf("window.BCMDeepSpaceWarpRestoreReturnSnapshot = "), src.indexOf("function restoreSectorDress"));
  assert.match(restore, /restoreSectorDress\(current\);\n\s+return true;/);
  const dress = src.slice(src.indexOf("function restoreSectorDress"), src.indexOf("function restoreSectorDress") + 900);
  assert.match(dress, /const mark = planetLandmarkFor\(sector\);\n\s+if \(mark\) \{ dressSector\(mark\.planet, sector\);/);
});

// Queue O1: landing and takeoff without a page reload.
async function landOnOrbis(page) {
  const ship = { id: "calico-evac", file: "mesh/ships/example.glb" };
  const ok = await page.window.BCMEnterPlanetDirect({ planet: "orbis", entryMode: "atmosphere", arrivalShip: ship }, () => true);
  assert.equal(ok, true);
  return ship;
}
function loadedPage() {
  const page = fakePage();
  page.log.unmounted = 0;
  page.window.BCMFirstPlanet.unmount = () => { page.log.unmounted += 1; };
  vm.runInNewContext(read("mini-sim/first-planet/loader.js"), {
    window: page.window, document: page.document, CustomEvent: page.CustomEvent, console, Promise, setTimeout,
  });
  return page;
}

test("takeoff wakes the sleeping space scene without a reload, and Orbis can be entered again", async () => {
  const page = loadedPage();
  const woken = [];
  page.window.BCMSpaceFlightSleep = { canResume: () => true, resume: (ship) => { woken.push([ship.id, page.log.unmounted]); return true; } };
  for (let trip = 1; trip <= 2; trip++) {
    await landOnOrbis(page);
    assert.equal(page.host.hidden, false);
    page.window.dispatchEvent(new page.CustomEvent("bcm:planet:space-return", {}));
    assert.equal(page.host.hidden, true, "the planet stays over space");
    assert.equal(page.window.BCMMiniSimSession.currentLocation, "space-labyrinth");
    assert.equal(page.log.mounted.length, trip);
  }
  assert.deepEqual(woken, [["calico-evac", 1], ["calico-evac", 2]], "the planet must close before space wakes");
  assert.equal(page.log.reloads, 0);
});

test("a scene that cannot wake falls back to the saved reload", async () => {
  for (const sleep of [
    { canResume: () => false, resume: () => { throw Error("must not be called"); } },
    { canResume: () => true, resume: () => false },
    { canResume: () => true, resume: () => { throw Error("context lost"); } },
  ]) {
    const page = loadedPage();
    page.window.BCMSpaceFlightSleep = sleep;
    await landOnOrbis(page);
    page.window.dispatchEvent(new page.CustomEvent("bcm:planet:space-return", {}));
    assert.equal(page.log.saved, 1);
    assert.equal(page.log.reloads, 1);
  }
});

function flightSleep({ memory = 8, coarse = false, lost = false } = {}) {
  const main = read("mini-sim/assets/js/mini-sim.js").replace(/\r\n/g, "\n");
  const start = main.indexOf("  function canKeepFlightAsleep()");
  const end = main.indexOf("  function handoffToAtmosphere(", start);
  assert.ok(start > 0 && end > start);
  const calls = [];
  const spy = (name) => () => { calls.push(name); };
  const classes = new Set(["game-active"]);
  const root = { style: {}, classList: { add: (c) => classes.add(c), remove: (c) => classes.delete(c) } };
  const context = {
    window: { matchMedia: () => ({ matches: coarse }), BCMWorldMission: { returnShipAvailable: true } },
    navigator: { deviceMemory: memory }, document: {}, sessionStorage: { removeItem: spy("clear-return") },
    performance: { now: () => 5 }, requestAnimationFrame: spy("frame"), LOCAL_RETURN_STORAGE_KEY: "k",
    renderer: { getContext: () => ({ isContextLost: () => lost }) }, scene: {}, THREE: {}, root, worldMission: {},
    chosenFlight: { id: "jetjet", file: "a.glb" }, musicAudio: { pause: spy("music-pause") }, musicAllowed: true,
    miniSimReleased: false, flightSuspended: false, flightLoopParked: false, running: true, transitionBusy: false, transitionLoading: false, last: 0,
    render() {}, tacticalClose() {}, hideControlsDialog() {}, clearStoredInputState: spy("input-clear"), resize: spy("resize"),
    pushShipOffTowerGate: spy("push"), startMusic: spy("music"), setStatus() {},
  };
  context.resetPendingTowerHandoff = () => { context.transitionBusy = false; };
  vm.runInNewContext(main.slice(start, end), context);
  return { context, calls, classes, root };
}

test("space sleeps only on machines that can hold two scenes", () => {
  assert.equal(flightSleep().context.canKeepFlightAsleep(), true);
  assert.equal(flightSleep({ memory: undefined }).context.canKeepFlightAsleep(), true);
  assert.equal(flightSleep({ memory: 4 }).context.canKeepFlightAsleep(), false);
  assert.equal(flightSleep({ coarse: true }).context.canKeepFlightAsleep(), false);
});

test("the sleeping flight stops, then resumes the same hull clear of the gate with one frame loop", () => {
  const { context, calls, classes, root } = flightSleep();
  context.suspendFlight();
  assert.equal(context.running, false);
  assert.equal(root.style.display, "none");
  assert.equal(classes.has("game-active"), false);
  context.flightLoopParked = true;
  assert.equal(context.window.BCMSpaceFlightSleep.resume({ id: "other", file: "a.glb" }), false);
  assert.equal(context.window.BCMSpaceFlightSleep.resume({ id: "jetjet", file: "a.glb" }), true);
  assert.equal(context.running, true);
  assert.equal(context.transitionBusy, false);
  assert.equal(root.style.display, "");
  assert.equal(classes.has("game-active"), true);
  assert.equal(calls.filter((c) => c === "frame").length, 1);
  assert.ok(calls.includes("push") && calls.includes("clear-return") && calls.includes("music"));
  assert.equal(context.window.BCMSpaceFlightSleep.resume(), false, "an awake flight cannot be resumed twice");
});

test("a phone's fullscreen flight lets go of the screen, or the next place gets no touches", () => {
  const { context, root } = flightSleep();
  let exits = 0;
  context.document.exitFullscreen = () => { exits += 1; return Promise.resolve(); };
  context.document.fullscreenElement = {};
  context.leaveFlightFullscreen();
  assert.equal(exits, 0, "someone else's fullscreen stays");
  context.document.fullscreenElement = root;
  context.suspendFlight();
  assert.equal(exits, 1);
  const main = read("mini-sim/assets/js/mini-sim.js");
  const dispose = main.slice(main.indexOf("function disposeMiniSimResources()"), main.indexOf("function registerGameOst("));
  assert.match(dispose, /leaveFlightFullscreen\(\);\s*root\.style\.display = "none"/, "the released flight must let go too");
});

test("a lost GPU context is not resumed", () => {
  const { context } = flightSleep({ lost: true });
  context.suspendFlight();
  assert.equal(context.window.BCMSpaceFlightSleep.canResume(), false);
});
