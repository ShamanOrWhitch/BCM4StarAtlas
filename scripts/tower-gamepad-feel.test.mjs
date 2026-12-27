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
  assert.match(tower, /motion\.airJump\(motionState,\s*Math\.max\(2, Number\(motionState\?\.airJumpsUsed\) \|\| 0\) \+ \(jetJumps > 0 \? 1 : 0\)\)/);
  assert.match(tower, /motion\.land\(p\.parkour\)/);
  assert.equal((tower.match(/parkour: window\.BCMCrewCore\?\.motion\?\.state/g) || []).length, 2,
    "P1 and P2 each get their own shared parkour state");
  assert.doesNotMatch(tower, /p\.jumps|jumpStarted|p\.turnVelocity/,
    "Tower must not store duplicate character jump or movement counters");
  assert.doesNotMatch(tower, /function towerStickCurve/);
});

test("Tower keeps its level geometry and powered jump impulse, with a current cache version", () => {
  assert.match(tower, /function findLanding\(player, previousY = player\.y, previousPose = null\)/);
  assert.match(tower, /function triggerDoubleJump\(player, powered = false\)/);
  assert.match(tower, /springCharges/);
  assert.match(towerPhp, /define\('BCM_TOWER_VERSION', '\d+\.\d+\.\d+'\)/);
  assert.match(towerPhp, /bcm_tower_file_version\('assets\/js\/crew-core\.js'\) \. '-crew-core-player-3'/);
});

test("the control line shows for a few seconds and fades", () => {
  assert.match(tower, /function flashControlHelp\(el\)[\s\S]{0,300}setTimeout\(\(\) => \{ el\.style\.opacity = "0"; \}, 6000\)/);
  assert.match(tower, /gamepadHelp\.textContent = gamepadLine;\s*if\(activeKind==="pad"\)flashControlHelp\(gamepadHelp\);/);
});

test("actual Tower jump consumes precisely two jet charges, denies a third and resets fall budget only on accepted jumps", () => {
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  const take = (source, start, end) => {
    const a = source.indexOf(start), b = source.indexOf(end, a + start.length);
    assert.ok(a >= 0 && b > a, start);
    return source.slice(a, b);
  };
  const airJump = Function("CREW_MOTION", take(core, "function crewMotionAirJump(", "function crewMotionFall(") + ";return crewMotionAirJump")({coyote: .1});
  const p = {parkour:{airJumpsUsed:1}, y:10, grounded:false, jetCharges:2, vy:-9};
  const jump = Function("window","players","doorTransit","performance", "let ascentMode=false, ascentDoubleJumpVelocity=5, doubleJumpVelocity=4, ascentJumpVelocity=6, jumpVelocity=6, fallResetLevels=5;const status={};" +
    take(tower, "function beginFallBudget(", "function resetAfterHazard(") + ";return doJump")({BCMCrewCore:{motion:{airJump}}},[p],[false],{now:()=>100});
  assert.equal(jump(0),true);assert.equal(p.parkour.airJumpsUsed,2);assert.equal(p.jetCharges,2);assert.equal(p.vy,4);assert.equal(p.fallStartY,10);
  p.y=8;assert.equal(jump(0),true);assert.equal(p.parkour.airJumpsUsed,3);assert.equal(p.jetCharges,1);assert.equal(p.vy,4*1.42);assert.equal(p.fallStartY,8);
  p.y=7;assert.equal(jump(0),true);assert.equal(p.parkour.airJumpsUsed,4);assert.equal(p.jetCharges,0);assert.equal(p.fallStartY,7);
  p.y=3;p.vy=-8;assert.equal(jump(0),false);assert.equal(p.parkour.airJumpsUsed,4);assert.equal(p.fallStartY,7);assert.equal(p.vy,-8);
});
test("control hint really fades at six seconds and replaces the preceding timer", () => {
  const a=tower.indexOf("function flashControlHelp("), b=tower.indexOf("function pollGamepads(",a);
  assert.ok(a>=0&&b>a);
  let timer,cleared,delay;
  const flash=Function("window",tower.slice(a,b)+";return flashControlHelp")({clearTimeout:id=>{cleared=id;},setTimeout:(cb,ms)=>{timer=cb;delay=ms;return 17;}});
  const el={style:{},__bcmHelpTimer:11};flash(el);
  assert.equal(cleared,11);assert.equal(el.style.opacity,"1");assert.equal(delay,6000);assert.equal(el.__bcmHelpTimer,17);
  timer();assert.equal(el.style.opacity,"0");
});

test("Tower hides the duplicate objective but keeps routes, jet charges and named crew", () => {
  const body = tower.slice(tower.indexOf("    function updateHud()"),tower.indexOf("    function renderViews()"));
  const draw = new Function("mode","players","status","modeEl","crewEl","inlineConfig", `
    const tower = {seed:1}, gameStarted = true, ascentMode = false, levelEl = {};
    const currentLevelText = () => "0/45", wrapSector = () => 0, sectorWidth = () => 1;
    function updateCrewMatrix() {}
    function exposeCrewMatrix() {}
    ${body}
    updateHud();
  `);
  const modeEl = {}, crewEl = {textContent:"old"}, player = {angle:0};
  const status = {textContent:"ПОРА СПУСТИТЬСЯ ВНИЗ"};
  const single = config => draw("single",[player],status,modeEl,crewEl,config);
  single({});
  assert.equal(modeEl.textContent, "");
  assert.equal(crewEl.textContent, "");
  player.firstLanding = true;
  player.jetCharges = 3;
  single({crewName:"Mira"});
  assert.match(modeEl.textContent,/ОГНЁМ: 3/);
  assert.equal(crewEl.textContent,"CREW: Mira");
  player.currentCell = {serviceRoute:true};
  single({});
  assert.match(modeEl.textContent,/СЕРВИСНЫЙ МАРШРУТ/);
  status.textContent = "КТО ПЕРВЫМ СПУСТИТСЯ ВНИЗ?";
  draw("multi",[player,player],status,modeEl,crewEl,{});
  assert.equal(modeEl.textContent,"");
});
