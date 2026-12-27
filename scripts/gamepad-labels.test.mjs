// IDEA-151: what the screen says about a gamepad button is what the button does.
// Every label is checked by pressing that button in the game's own input code, not by reading the code's text.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const cut = (src, from, to) => { const a = src.indexOf(from), b = src.indexOf(to, a + 1); assert.ok(a >= 0 && b > a, "not found: " + from); return src.slice(a, b); };
const mini = read("mini-sim/assets/js/mini-sim.js"), hull = read("mini-sim/assets/js/hull-dive.js");
const ring = read("mini-sim/assets/js/ring-platformer.js"), tower = read("mini-sim/tower/assets/js/tower.js");
const INDEX = { A: 0, B: 1, X: 2, Y: 3, LB: 4, RB: 5, LT: 6, RT: 7, Back: 8, Start: 9, L3: 10, R3: 11 };
const press = (...names) => ({ connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => { const on = names.some((n) => INDEX[n] === i); return { pressed: on, value: +on }; }) });

const box = { window: {}, console, Promise, Map, Set, Math, Number, String, Array, Object };
vm.runInNewContext(read("mini-sim/assets/js/crew-core.js"), box);
const core = box.window.BCMCrewCore;
globalThis.BCMCrewCore = core;
const { padKeys } = await import("../mini-sim/first-planet/src/game/gamepad.ts");
const copy = (lang) => new Function("window", "interfaceLanguage", cut(mini, "  function phonePrimaryControls(", "  const CONTROL_INTRO_LEVELS") + ";return controlsCopy;")({ BCMInputDevice: { kind: "pad" } }, lang);

/** "X — дверь; LB / RB — крен" -> { X: "дверь", LB: "крен", RB: "крен" } (Russian copy, the first meaning of a button). */
function labels(text) {
  const out = {};
  for (const part of text.replace(/^[^:]+:/, "").split(/[;,.·]\s*/)) {
    const m = /^(?:[^A-Za-z—]*?)((?:A|B|X|Y|LB|RB|LT|RT|Back|Start|L3|R3)(?:\s*\/\s*(?:A|B|X|Y|LB|RB|LT|RT|Back|Start|L3|R3))*)\s*—\s*(.+)$/.exec(part.trim());
    if (m) for (const b of m[1].split("/")) out[b.trim()] ??= m[2].trim().toLowerCase();
  }
  return out;
}
/** Each label must have a known meaning, and the button must do it; every button that acts must be on the screen. */
function check(name, shown, words, act, all = true) {
  for (const [button, word] of Object.entries(shown)) {
    const known = Object.keys(words).find((w) => word.includes(w));
    assert.ok(known, `${name}: "${button} — ${word}" has no known action`);
    assert.ok(act(button).includes(words[known]), `${name}: the screen says "${button} — ${word}", the button does [${act(button)}]`);
  }
  if (all) for (const button of Object.keys(INDEX)) for (const did of act(button)) if (Object.values(words).includes(did)) assert.ok(shown[button], `${name}: ${button} does "${did}", the screen is silent`);
}
const outputs = (controls) => (button) => {
  controls.clear(); controls.gamepad(press()); controls.intent(); controls.gamepad(press(button));
  const now = controls.intent();
  return Object.keys(now).filter((k) => now[k] === true && k !== "gamepad");
};

test("the hold: X is the post, RT fires, as the screen says", () => {
  for (const cargo of [true, false]) {
    const readGamepad = new Function("sharedCargo", cut(hull, "    function readGamepad(gp) {", "    function playerInput(") + ";return readGamepad;")(cargo);
    const act = (b) => Object.entries(readGamepad(press(b))).filter(([, v]) => v === true).map(([k]) => k);
    const shown = labels(copy("ru")("hull").message.split("Груз:")[0]);
    assert.deepEqual(Object.keys(shown).sort(), ["A", "B", "R3", "RT", "X", "Y"]);
    delete shown.R3; // leaves the hold; it is read apart from the rest
    check("hold", shown, { "пост": "helm", "ремонт": "repair", "насос": "pump", "огонь": "shoot", "перезарядка": "reload" }, act, cargo);
  }
  assert.match(copy("en")("hull").message, /X takes or leaves a post; A repairs; B pumps; RT fires; Y reloads; R3 leaves/);
});

test("the Ring: the help line and the menu name every button", () => {
  const options = new Function("playerIndex", "return " + cut(ring, "{\n            playerIndex,\n            extraActions:", ")\n        : null);"))(0);
  const act = outputs(core.createCrewControls(options));
  const words = { "прыжок": "jump", "дверь": "activate", "этаж": "floor", "лазер": "fire", "перезарядка": "reloadEdge", "удар": "meleeEdge", "рывок": "dash" };
  check("Ring help", labels(copy("ru")("ring").message), words, act);
  check("Ring menu", labels(/Геймпад: ([^"]+)"/.exec(ring)[0].replace(/"$/, "")), words, act);
  assert.match(copy("en")("ring").message, /RB reload; RT melee/);
});

test("the Tower: the help line and the menu", () => {
  const options = new Function("playerIndex", "return " + cut(tower, "{\n          playerIndex,\n          replaceBindings:", ")\n      : null);"))(0);
  const act = outputs(core.createCrewControls(options));
  const words = { "прыжок": "jump", "действие": "activate", "новый спуск": "restartEdge" };
  check("Tower help", labels(copy("ru")("tower").message), words, act);
  check("Tower menu", labels(/menuGamepadHelp\.textContent = "(Геймпад: [^"]+)"/.exec(tower)[1]), words, act);
});

test("planets: walk, bike, dance, race and Orbis press the keys their help names", () => {
  const act = (form) => (b) => [...core.padKeysFor(form, press(b))];
  const line = (level) => labels(copy("ru")(level).message);
  const some = (level, form, words) => { const shown = line(level); delete shown.Start; check(level, shown, words, act(form), false); };
  some("island", "island", { "прыжок": "Space", "настроение": "KeyC", "взаимодействие": "KeyE", "сесть": "KeyF" });
  some("bike", "island", { "полёт": "KeyT", "вверх": "Space", "вниз": "KeyQ", "форсаж": "ShiftLeft", "спешиться": "KeyF" });
  some("dance", "island", { "99": "Space", "фриз": "KeyQ", "передать ход": "KeyE", "выход": "KeyX" });
  const race = line("race"); delete race.Start;
  assert.deepEqual(act("race")("A"), ["Space"]); assert.equal(race.A, "дрифт"); delete race.A; // Space and Shift both drift
  const raceActions = { "газ": "KeyW", "тормоз": "KeyS", "дрифт": "ShiftLeft", "ручник": "KeyZ", "предмет": "KeyE", "камера": "KeyV" };
  assert.equal(race.R3, "на трассу");
  check("race adapter", race, { ...raceActions, "на трассу": "KeyR" }, b => [...padKeys(press(b), "race")], false);
  const { R3, ...coreRace } = race;
  check("race", coreRace, raceActions, act("race"), false);
  assert.match(copy("ru")("orbis").message, /A или RT — огонь, LT — вниз, B — взлом, RB — форсаж/);
  assert.deepEqual(["A", "RT", "LT", "B", "RB"].map((b) => act("orbis")(b).join()), ["Space", "Space", "KeyF", "KeyX", "ShiftLeft"]);
});

test("flight: the settings line and the poll agree", () => {
  const fly = new Function("pressed", `
    const did = [], say = (x) => () => { did.push(x); return true; };
    const pad = {index:-1, prev:[]}, running = true, tactics = {active:false,padBlocked:false}, dz = (x) => x;
    const navigator = {getGamepads:() => [pressed]}, document = {getElementById:() => null}, root = {classList:{contains:() => false}};
    const window = {BCMDeepSpaceWarpToggle:say("warp")};
    const openDoor=say("door"),toggleCinemaFocus=say("screen"),tryTransferDock=say("swap"),tryPortal=say("portal"),pilotShot=say("fire"),toggleSettings=say("menu"),resetCurrentRoom=say("again");
    ${cut(mini, "  function holdHasFlight() {", "  function tiltLook()")}
    readPad(); if (pad.roll) did.push("roll"); if (pad.vert > 0) did.push("up"); if (pad.vert < 0) did.push("down"); return did;`);
  const shown = labels(/controlsGamepad: "(Геймпад:[^"]+)"/.exec(mini)[1]);
  assert.equal(shown.R3, "трюм"); delete shown.R3; // deep-space-warp.js polls R3
  assert.match(read("mini-sim/assets/js/deep-space-warp.js"), /const down = !!pad\.buttons\?\.\[11\]\?\.pressed;[\s\S]{0,120}hullEntryPadWasDown/);
  if (shown.LT) { assert.deepEqual(fly(press("LT")), ["down"]); delete shown.LT; } // "up / LT — up / down" is one label
  check("flight", shown, { "лазер": "fire", "крен": "roll", "пересесть": "swap", "экран": "screen", "warp": "warp", "заново": "again", "меню": "menu" }, (b) => fly(press(b)));
});

test("the Calico deck: the help names every button, for the hero and for the colony", () => {
  const deck = read("mini-sim/assets/js/calico-voyage.js");
  const write = (kind, direct) => new Function("window", "direct", "const hint={};" + cut(deck, "      let hintPad=null;", "      setDirect(true);") + ";writeHint();return hint.textContent;")({ BCMInputDevice: { kind } }, direct);
  const poll = cut(deck, "        const buildDown=!!pad?.buttons[3]?.pressed", "        const buildPad=") +
    cut(deck, "        const repair=!!pad?.buttons[2]?.pressed;", "        if(direct&&buildMenu.hidden){") +
    cut(deck, "          const start=!!pad.buttons[9]?.pressed;", "        }else{pressed=false;backPressed=false;");
  const run = (direct, building = false) => (button) => new Function("pad", "direct", "building", `
    const did=[],say=x=>()=>{did.push(x);return true;},crew={id:"a"},dt=.1,rect={left:0,top:0,width:1,height:1};
    let yPressed,partnerBuildPressed,repairPressed,partnerRepairPressed,modePressed,startPressed,turnPressed,viewPressed,backPressed,pressed,userZoom=1;
    let buildType=null,planCell=null,evaFocusSlot=0,cx=.5,cy=.5;const partnerPad=null,partnerX=0,partnerY=0,primarySlot=0,eva=false,selected=["a"],actors=[crew],buildIndex=0;
    const document={activeElement:null},buildMenu={hidden:!building},buildOptions=[{click:say("pick")}],buildButton={},evaButton={hidden:true},status={},canvas={};
    const menu={focus:say("menu"),blur(){},click(){}},hooks={close:say("exit")},confirmPlan={click:say("plan")};
    const toggleBuild=say("build"),closeBuild=say("close"),requestPadHold=say("hold"),setDirect=on=>did.push(on?"hero":"colony"),axis=()=>0,panBy=()=>{},clampView=say("zoom");
    const turnView=say("turn"),cancelCrewOrder=say("cancel"),ownsBuild=()=>building,canEva=()=>false,assignPadCrew=()=>crew,requestEva=()=>{},heroAct=say("act"),padPick=say("order");
    (()=>{${poll}})();return did;`)(press(button), direct, building);
  const common = { "трюм": "hold", "разрез корабля": "hold", "строить": "build", "отмена": "cancel", "повернуть": "turn", "зум": "zoom", "меню": "menu", "выход": "exit" };
  check("Calico hero", labels(write("pad", true)), { ...common, "колония": "colony", "действие": "act" }, run(true));
  assert.deepEqual(run(true)("B"), ["cancel", "colony"]);
  assert.match(write("pad", true), /B — отмена и колония/);
  check("Calico colony", labels(write("pad", false)), { ...common, "герой": "hero", "приказ": "order" }, run(false));
  assert.deepEqual(run(true, true)("X"), [], "the open build menu keeps X to itself");
  for (const direct of [true, false]) assert.doesNotMatch(write("pointer", direct), /R3|LB|стик/, "no gamepad words for the keyboard");
});

test("strategy: the help names every button, and only the device in hand", () => {
  const write = (kind) => { const t = { help: {} }; new Function("window", "tactics", cut(mini, "  function tacticalHelp() {", "  function bindTactics() {") + ";tacticalHelp();")({ BCMInputDevice: { kind } }, t); return t.help.textContent; };
  const act = (button) => new Function("pad0", `
    const did=[],say=x=>()=>{did.push(x);return true;},object={id:"a",kind:"player"},snap={id:"s",objects:[object]};
    const navigator={getGamepads:()=>[pad0]},document={querySelector:()=>null},keys={},pad={prev:[]},THREE=null;
    const tactics={active:true,snapshot:snap,sampled:0,span:150,focus:{x:0,z:0},panel:{querySelector:()=>({click:say("board")})}};
    const ship={position:{x:0,z:0}},canvas={getBoundingClientRect:()=>({left:0,top:0,width:2,height:2})};
    const tacticalAvailable=()=>true,tacticalSnapshotNow=()=>snap,tacticalTrackMotion=(a,b)=>b,tacticalToggle=say("pilot"),tacticalClose=say("closed");
    const tacticalClick=say("order"),tacticalFocusShip=say("own"),tacticalStop=say("stop"),tacticalContextAction=say("target");
    ${cut(mini, "  function tacticalPoll(", "  function tacticalRender(")}
    tacticalPoll(.1,0);if(tactics.span!==150)did.push("zoom");return did;`)(press(button));
  const shown = labels(write("pad"));
  assert.equal(shown.R3, "трюм"); delete shown.R3; // deep-space-warp.js polls R3
  check("strategy", shown, { "выбор": "order", "к цели": "target", "на борт": "board", "свой корабль": "own", "стоп": "stop", "масштаб": "zoom", "пилот": "pilot" }, act);
  for (const kind of ["pointer", "touch"]) assert.doesNotMatch(write(kind), /стик|LB|RT|R3|L3|\b[ABXY] —/, kind + " has no gamepad words");
  assert.doesNotMatch(write("pointer"), /\bB\b/, "B is no key of strategy");
});

test("the Warp map: the gamepad line names every button", () => {
  const act = (button) => new Function("pad0", `
    const did=[],node=(x)=>({click(){did.push(x);},getBoundingClientRect:()=>({width:9,height:9}),closest:()=>null,matches:()=>false,classList:{contains:()=>false}});
    const nodes={"[data-warp-start]":node("start"),"[data-warp-cancel], [data-warp-close]":node("cancel"),'[data-calico-entry="warp"]':node("board")};
    const menu={getBoundingClientRect:()=>({width:9,height:9}),querySelectorAll:()=>[node("a"),node("b")],querySelector:s=>nodes[s]||null,closest:()=>null,classList:{contains:c=>c==="bcm-warp-map-view"}};
    const document={querySelector:()=>null,activeElement:null},root={querySelector:()=>menu},navigator={getGamepads:()=>[pad0]};
    const window={getComputedStyle:()=>({}),BCMDeepSpaceWarpPadStep:()=>did.push("sector")},modeMenu=null,performance={now:()=>9999};
    const gamepadMenuNav={container:menu,previous:{},index:0,lastMove:0},focusGamepadMenuChoice=()=>did.push("walk");
    ${cut(mini, "  function pollGamepadMenu() {", "    // Left / right on a focused list")}}
    pollGamepadMenu();return did;`)(press(button));
  const line = /data-warp-pad-hint>ГЕЙМПАД · ([^<]+)</.exec(read("mini-sim/assets/js/deep-space-warp.js"))[1];
  check("Warp map", labels(line), { "start warp": "start", "на борт": "board", "отмена": "cancel", "другие кнопки": "walk" }, act);
});

test("the way aboard from Warp and strategy names X and Y only to a gamepad", () => {
  const label = (kind, name) => new Function("window", "name", "const text={en:{}},ru={},labels=()=>ru;" + cut(read("mini-sim/assets/js/calico-deck.js"), "  function entryLabel(name) {", "  function addEntry(") + ";return entryLabel(name);")({ BCMInputDevice: { kind } }, name);
  assert.match(label("pad", "warp"), / · X$/);
  assert.match(label("pad", "strategy"), / · Y$/);
  for (const kind of ["pointer", "touch"]) for (const name of ["warp", "strategy"]) assert.equal(label(kind, name), "На борт своего корабля");
});

test("SupaFlex: the help line and the buttons of the board", async () => {
  const { hackPadEdges } = await import("../mini-sim/first-planet/src/game/supaflex/input.ts");
  const orbis = read("mini-sim/first-planet/src/components/sphere-world.tsx");
  const act = (button) => new Function("physical", `
    const did=[],say=x=>()=>did.push(x),pressed=()=>false,hackStartEdge=physical.start,rulesRef={current:{set open(v){did.push("rules");},get open(){return false;}}};
    const hack={waveEnabled:true,board:{state:"play",disks:1}},warning={deadlock:false},touchDiskEdge=false,stepper={},now=0,dir="W",rebaseStepper=()=>{},stepHack=()=>false;
    const game={leaveHack:say("leave"),setHackPaused:say("pause"),hackResetBoard:say("reset"),hackRestart:say("room"),hackMove:say("disk")};
    ${cut(orbis, '        if (hackStartEdge || pressed("Escape")) game.leaveHack();', "        }\n        }\n        wasDown")}
    return did;`)(hackPadEdges(press(button), [], true));
  const words = { "дискета": "disk", "комната заново": "room", "плата сначала": "reset", "выйти": "leave", "правила": "rules" };
  check("SupaFlex help", labels(copy("ru")("supaflex").message), words, act);
  const { orbisHints } = await import("../mini-sim/first-planet/src/game/sphere/control-hints.ts");
  const h = orbisHints("pad");
  assert.deepEqual([h.disk, h.restart, h.reset, h.leave].map((b) => act(b).join()), ["disk", "room", "reset", "leave"]);
});
