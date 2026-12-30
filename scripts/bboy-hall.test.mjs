// Owner 07.12.2026: "Тренировочные залы для танцев с multi или single по очереди добавить в локации планет".
// Played through the island sim of each planet: the pilot walks in through the hall door with W, stands on the
// floor, presses 1 (solo) or 2 (a battle of two on one keyboard, turn by turn) and dances with the hall keys.
// Nothing about the dance is set by hand: only keys and the frame step.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "./lib/first-planet-sim.mjs";

const terrain = await import("../mini-sim/first-planet/src/game/island/terrain.ts");
const planets = await import("../mini-sim/first-planet/src/game/island/planet.ts");
const input = await import("../mini-sim/first-planet/src/game/input.ts");
const { createSim } = await import("../mini-sim/first-planet/src/game/island/sim.ts");
const DT = 1 / 60;

function sim(id) {
  terrain.setRelief(planets.planetLook(id).relief ?? "desert");
  return createSim(0, id);
}
function run(s, keys, seconds) {
  input.setForced(keys);
  for (let t = 0; t < seconds; t += DT) s.step(DT);
  input.setForced(null);
}
const tap = (s, key) => { run(s, [key], DT * 2); run(s, [], DT * 2); };
const dance = (s) => s.hud().dance ?? null;

/** Stand outside the hall door, walk in with W. */
function walkIn(s) {
  const hall = terrain.HOUSES.find((h) => h.id === "hall");
  assert.ok(hall, "the planet has no training hall");
  assert.ok(hall.door === "w" || hall.door === "e", `the hall door faces ${hall.door}`);
  const side = hall.door === "w" ? -1 : 1;
  s.x = hall.x + side * (hall.w / 2 + 3); s.z = hall.z; s.y = terrain.footY(s.x, s.z, 0);
  // Facing into the door: yaw -π/2 walks +x, +π/2 walks −x.
  s.vx = 0; s.vz = 0; s.yaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
  run(s, ["KeyW"], 1.6);
  run(s, [], 0.3);
  return hall;
}

for (const id of ["fable", "first", "pearce", "ioki", "opus"]) {
  test(`${id}: the hall is a level room the pilot walks into; on its floor 1 and 2 are offered`, () => {
    const s = sim(id);
    const hall = walkIn(s);
    const floor = [[-5, -4], [5, -4], [-5, 4], [5, 4], [0, 0]].map(([dx, dz]) => terrain.groundY(hall.x + dx, hall.z + dz));
    assert.ok(Math.max(...floor) - Math.min(...floor) < 0.05, `the hall floor is not level: ${floor.map((v) => v.toFixed(2)).join(" ")}`);
    assert.ok(floor[4] > 0, "the hall stands under water");
    assert.ok(Math.abs(s.x - hall.x) < hall.w / 2 - 0.5, `the pilot did not get in through the door: x ${s.x.toFixed(1)} of the hall ${hall.x - hall.w / 2}…${hall.x + hall.w / 2}`);
    assert.match(s.hud().prompt, /соло/i, `on the hall floor the prompt is "${s.hud().prompt}"`);
    assert.match(s.hud().prompt, /баттл/i);
  });
}

test("a battle: two players take turns, the moves score, the clock passes the turn, a winner is named", () => {
  const s = sim("fable");
  walkIn(s);
  tap(s, "Digit2");
  assert.equal(dance(s)?.bow,"opening");
  run(s, [], 2);
  const start = dance(s);
  assert.ok(start, "pressing 2 on the hall floor starts no battle");
  assert.equal(start.mode, "battle");
  assert.equal(start.player, 1);
  const x0 = s.x;
  // Player 1: toprock 3 s, then the 99 to its landing, then gives the turn away.
  run(s, ["KeyW"], 3);
  assert.equal(s.x, x0, "W walks the pilot off the floor instead of toprocking");
  assert.equal(dance(s).move, "toprock", "W does not toprock");
  run(s, [], DT * 2);
  assert.equal(dance(s).move, "idle", "the toprock goes on after W is let go");
  const afterTop = dance(s).scores[0];
  assert.ok(afterTop >= 2, `3 s of toprock scored ${afterTop}`);
  tap(s, "Space");
  assert.equal(dance(s).move, "99", "Space does not start the 99");
  run(s, [], 3.5);
  run(s, ["KeyQ"], 2.5);
  assert.equal(dance(s).move, "freeze", "Q in the handstand does not freeze");
  run(s, [], 7);
  const p1 = dance(s).scores[0];
  assert.ok(p1 >= afterTop + 6 + 2, `the landed 99 with a freeze added only ${p1 - afterTop}`);
  tap(s, "KeyE");
  assert.equal(dance(s).player, 2, "E does not give the turn to player 2");
  // Player 2 just toprocks; the clock ends the turn by itself.
  run(s, [], 2.2);
  run(s, ["KeyW"], 20);
  assert.equal(dance(s).player, 1, "the clock does not pass the turn back");
  assert.equal(dance(s).round, 2);
  // Round 2: both pass at once.
  run(s, [], 2.2); tap(s, "KeyE"); run(s, [], 2.2); tap(s, "KeyE");
  assert.equal(dance(s)?.bow,"final");
  run(s,[],2);
  const end = dance(s);
  assert.equal(end.over, true, "the battle does not end after two rounds");
  assert.equal(end.winner, 0, `player 1 (${end.scores[0]}) should beat player 2 (${end.scores[1]})`);
  tap(s, "KeyE");
  assert.equal(dance(s), null, "E after the battle does not let the pilot go");
  run(s, ["KeyW"], 0.5);
  assert.notEqual(s.x, x0, "after the battle the pilot cannot walk");
});

test("solo: one 30 s set; a 99 done twice scores half the second time; R leaves at once", () => {
  const s = sim("opus");
  walkIn(s);
  tap(s, "Digit1");
  assert.equal(dance(s)?.mode, "solo", "pressing 1 on the hall floor starts no solo");
  tap(s, "Space"); run(s, [], 9.5);
  const one = dance(s).scores[0];
  tap(s, "Space"); run(s, [], 9.5);
  const two = dance(s).scores[0] - one;
  assert.ok(one >= 6 && Math.abs(two - one / 2) < 1, `the first 99 scored ${one}, the second ${two}`);
  run(s, [], 12);
  assert.equal(dance(s).over, true, "the solo does not end after 30 s");
  tap(s, "KeyR");
  assert.equal(dance(s), null, "R does not leave the hall game");
  const hall = terrain.HOUSES.find(h => h.id === "hall");
  assert.ok(Math.abs(s.x - (hall.x + (hall.door === "w" ? -1 : 1)*(hall.w/2+1.3))) < .01 && Math.abs(s.z-hall.z)<.01, "R did not return the pilot to the hall door");
});

test("the scene poses the dancers from the battle: the mocap for the 99 and the freeze, the rig for toprock", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  assert.match(src, /bindCrewDance\(/, "the scene never binds the mocap to a body");
  assert.match(src, /sim\.dance/, "the scene does not read the hall game");
  assert.match(src, /99\.clip\.json/, "the scene does not load the 99 take");
});

// BUG-067: the existing island path, with pad A and independently routed players.
function cleanDanceInput() {
  input.setForced(null);
  input.held.clear();
  input.padKeysHeld.clear();
  input.setDancePads?.(false, null);
}
function tickHall(s, n = 1) { for (let i = 0; i < n; i++) s.step(DT); }
test("A starts solo on the hall floor without starting 99 until released and pressed again", () => {
  cleanDanceInput();
  const s = sim("fable");
  try {
    walkIn(s);
    input.setDancePads?.(true, null);
    input.padKeysHeld.add("Space"); tickHall(s);
    assert.equal(dance(s)?.mode, "solo", "A did not start solo on the hall floor");
    tickHall(s, 3);
    assert.equal(dance(s).move, "idle", "held start A launched a 99");
    input.padKeysHeld.clear(); tickHall(s);
    input.padKeysHeld.add("Space"); tickHall(s);
    assert.equal(dance(s).move, "99");
  } finally { cleanDanceInput(); }
});
test("P1 pad does not drive P2; P2 uses keyboard without a second pad", () => {
  cleanDanceInput();
  const s = sim("fable");
  try {
    walkIn(s);
    input.setDancePads?.(true, null);
    input.held.add("Digit2"); tickHall(s);
    input.held.clear(); tickHall(s,120);
    input.padKeysHeld.add("KeyE"); tickHall(s);
    input.padKeysHeld.clear(); tickHall(s, 150);
    assert.equal(dance(s).player, 2);
    input.padKeysHeld.add("Space"); tickHall(s);
    assert.equal(dance(s).move, "idle", "P1 pad moved P2");
    input.held.add("Space"); tickHall(s);
    assert.equal(dance(s).move, "99", "P2 keyboard did not start 99");
    assert.equal(dance(s).controls, "keyboard");
  } finally { cleanDanceInput(); }
});
test("touch start uses the same hall-floor guard and enters battle", () => {
  cleanDanceInput();
  const s = sim("fable");
  try {
    s.startDance?.("battle");
    assert.equal(dance(s), null, "dance started outside the hall");
    walkIn(s);
    assert.equal(s.hud().hallReady, true);
    s.startDance?.("battle");
    assert.equal(dance(s)?.mode, "battle", "touch start did not enter battle");
    assert.equal(s.hud().hallReady, false);
  } finally { cleanDanceInput(); }
});
const { createBattle, stepBattle, POWER } = await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
const frames = (b, keys, n) => { for (let i = 0; i < n; i++) stepBattle(b, DT, keys); };
test("a queued power press continues the combo at the first landing", () => {
  const b = createBattle("solo");
  frames(b, {power:true}, 1); frames(b, {}, 60);
  frames(b, {power:true}, 1); frames(b, {}, 60);
  frames(b, {}, Math.ceil((POWER.to - b.clipT) / DT) + 1);
  assert.equal(b.move, "99", "power pressed during the 99 was lost at landing");
  assert.ok(b.clipT < POWER.from + 0.1 && b.scores[0] >= 6);
  frames(b, {}, Math.ceil((POWER.to - b.clipT) / DT) + 2);
  assert.equal(b.move, "idle", "one buffered press must not repeat forever");
});
test("an early freeze tap reaches the actual authored capture phase without skipping the entry", () => {
  const b = createBattle("solo");
  frames(b, {power:true}, 1); frames(b, {}, 10); frames(b, {freeze:true}, 1);
  while (b.clipT + DT < POWER.freezeAt) {
    const before=b.clipT; frames(b, {}, 1);
    assert.equal(b.move,"99");
    assert.ok(Math.abs(b.clipT-before-DT)<1e-8,"queued freeze skipped clip time");
  }
  frames(b, {}, 1);
  assert.equal(b.move, "freeze", "freeze request was lost before the authored capture");
  assert.equal(b.clipT,POWER.freezeAt);
  frames(b, {}, 60);
  assert.equal(b.move, "99", "released freeze must resume the take");
});


// BUG-082: drive the actual frame clock and actual island sim, without WebGL.
// Extract only the clock block and the exact time expression passed to the dancer.
function frameClock(s) {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  const start = src.indexOf("function frame(now: number, phase: Phase) {");
  const end = src.indexOf("// Same renderer, separate scene", start);
  assert.ok(start >= 0 && end > start);
  const clock = src.slice(start, end).replace("function frame(now: number, phase: Phase)", "function frame(now, phase)");
  const sample = src.match(/poseDancer\(ownDancer, !swap && hall\.player === 0, hall\.move, (.*?),\s*realDt\s*,\s*hall\.tut\);/)?.[1];
  assert.ok(sample, "actual dancer time expression missing");
  const visibility={hidden:false};
  // The real frame clock now also owns the surface-survival lease. Supply only its host boundary,
  // not a substitute clock or dance scoring implementation.
  const frame=new Function("sim","POWER","document","syncSurface","releaseSurface",
    "let last=0, acc=0, surfaceLease=null, surfaceSaveAt=0, teacherDemo=null; "+clock+" const hall=sim.dance; return "+sample+"; } return {frame, setDemo: value => {teacherDemo=value;}};")(s,POWER,visibility,()=>{},()=>{});
  return Object.assign(frame.frame,{visibility,setDemo:frame.setDemo});
}
for (const fps of [45, 144, 15]) {
  test("BUG-082: displayed 99 time follows real " + fps + " fps, fixed-step scoring", () => {
    const s = sim("fable");
    walkIn(s);
    tap(s, "Digit1");
    tap(s, "Space");
    assert.equal(s.dance.move, "99");
    const clock = frameClock(s);
    const initial = s.dance.clipT;
    let previous = initial;
    for (let i = 1; i <= fps * 4; i++) {
      const shown = clock(i * 1000 / fps, "play");
      assert.ok(Math.abs(shown - previous - 1 / fps) <= .001, "displayed delta " + (shown-previous).toFixed(6) + " vs " + (1/fps).toFixed(6));
      previous = shown;
    }
    assert.ok(Math.abs(previous - initial - 4) < .05);
    assert.equal(s.dance.scores[0], 0, "render interpolation must not award points");
    const before = s.dance.clipT;
    clock(5000, "gate");
    assert.equal(s.dance.clipT, before, "paused frame spent clip time");
    clock.visibility.hidden=true;
    clock(6000,"play");
    assert.equal(s.dance.clipT,before,"hidden tab spent clip time");
    clock.visibility.hidden=false;
    clock.setDemo({move:"99"});
    clock(7000,"play");
    assert.equal(s.dance.clipT,before,"lesson spent training clip time");
    clock.setDemo(null);
    clock(7000+1000/fps,"play");
    assert.ok(s.dance.clipT>=before,"normal scoring clock failed to resume");
  });
}


test("BUG-065: island hint copy follows real input kind without changing battle controller ownership",async()=>{
  const {islandInputKind,islandControlText,islandPromptText,islandHallLabel,islandCameraText,islandDanceText}=await import("../mini-sim/first-planet/src/game/island/control-hints.ts");
  // 0.17.107 / f4cede08: real touch on a hybrid screen is touch even
  // when the primary pointer is fine. Do not infer mouse from coarse=false.
  assert.equal(islandInputKind("touch",false),"touch");
  assert.equal(islandInputKind("pointer",true),"pointer");
  assert.equal(islandInputKind("touch",true),"touch");
  assert.equal(islandInputKind("pad",true),"pad");
  assert.match(islandControlText("pad"),/Y — сесть/);
  assert.doesNotMatch(islandControlText("pad"),/W A S D|пробел/);
  assert.match(islandControlText("pointer"),/W A S D/);
  assert.match(islandControlText("touch"),/экранный стик/);
  assert.equal(islandPromptText("E — Сера","pad"),"X — Сера");
  assert.equal(islandPromptText("F — сесть на байк","pad"),"Y — сесть на байк");
  assert.equal(islandPromptText("Space — выше · Q — ниже · X — огонь","pad"),"A — выше · LB — ниже · B — огонь");
  assert.equal(islandPromptText("E — Сера","touch"),"Взять — Сера");
  assert.equal(islandPromptText("E — Сера","pointer"),"E — Сера");
  assert.equal(islandPromptText("Груз найден · +5 монет","pad"),"Груз найден · +5 монет");
  assert.equal(islandHallLabel("battle","pad"),"Баттл (Y)");
  assert.equal(islandHallLabel("battle","pointer"),"Баттл");
  assert.match(islandCameraText("pad"),/правый стик/);
  assert.doesNotMatch(islandCameraText("pad"),/мышь/);
  assert.match(islandDanceText("pad2","pointer",false),/LB — фриз/);
  assert.match(islandDanceText("keyboard","pad",false),/Space — 99/);
  assert.doesNotMatch(islandDanceText("keyboard","touch",false),/Space/);
});

test("IDEA-080: bow pauses the turn and scoring, skip consumes the power edge, final hides winner until ceremony",()=>{
  const b=createBattle("battle");
  frames(b,{toprock:true},60);
  assert.equal(b.bow,"opening");assert.equal(b.timeLeft,20);assert.deepEqual(b.scores,[0,0]);
  frames(b,{power:true},1);assert.equal(b.bow,null);assert.equal(b.move,"idle");
  frames(b,{power:true},1);assert.equal(b.move,"idle");
  frames(b,{},1);frames(b,{power:true},1);assert.equal(b.move,"99");
  frames(b,{pass:true},1);frames(b,{},121);frames(b,{pass:true},1);frames(b,{},121);
  frames(b,{pass:true},1);frames(b,{},121);frames(b,{pass:true},1);
  assert.equal(b.bow,"final");assert.equal(b.over,false);
  const scores=b.scores.slice();const remaining=b.timeLeft;
  frames(b,{toprock:true},120);assert.equal(b.over,true);assert.equal(b.winner,-1);
  assert.deepEqual(b.scores,scores);assert.equal(b.timeLeft,remaining);
});
test("IDEA-080: Escape and tap skip only the ceremony, not the battle",()=>{
  const s=sim("fable");walkIn(s);s.startDance("battle");
  assert.equal(s.dance.bow,"opening");
  s.stepDance(0,new Set(["Escape"]));assert.ok(s.dance);assert.equal(s.dance.bow,null);
  s.stepDance(0,new Set(["Escape"]));assert.ok(s.dance);
  s.stepDance(0,new Set());s.stepDance(0,new Set(["Escape"]));assert.equal(s.dance,null);
  walkIn(s);s.startDance("battle");s.skipDanceBow();assert.equal(s.dance.bow,null);
});


test("JahMan lesson clips have finite duration and freeze includes entry, hold and landing",async()=>{
 const {teacherLessonPose,POWER}=await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
 assert.equal(teacherLessonPose("toprock",0).done,false);
 assert.equal(teacherLessonPose("toprock",4).done,true);
 assert.equal(teacherLessonPose("99",0).clipT,POWER.from);
 assert.equal(teacherLessonPose("99",10).done,true);
 assert.equal(teacherLessonPose("freeze",6).move,"freeze");
 assert.equal(teacherLessonPose("freeze",6).clipT,POWER.freezeAt);
 assert.equal(teacherLessonPose("freeze",8).move,"99");
 assert.equal(teacherLessonPose("freeze",12).done,true);
 const scene=readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts",import.meta.url),"utf8");
 assert.match(scene,/if \(demonstrating\) acc = 0;/);
 assert.match(scene,/moveJahmanToHall\(\);/);
 assert.match(scene,/restoreJahman\(\);/);
 assert.match(scene,/модель JahMan пока без скелета/);
});


test("tutting: orthogonal arm figures and actual capture timing, no hold farming",async()=>{
 const {FIGURES,TUT_PREP,createTut,requestTut,tickTut,tutPose}=await import("../mini-sim/first-planet/src/game/bboy/tutting.ts");
 for(const f of FIGURES)for(const a of [f.left,f.right])assert.equal(a.upper.reduce((sum,v,i)=>sum+v*a.fore[i],0),0);
 const f=createTut();requestTut(f,1);
 assert.equal(tickTut(f,.1,.32),0);assert.ok(tutPose(f).mix>0);
 assert.ok(tickTut(f,.081,.42)>1);assert.equal(f.hits,1);assert.ok(Math.abs(f.last)<1e-6);
 assert.equal(tickTut(f,.1,.501),0);assert.equal(f.attempts,1);
 requestTut(f,-1);requestTut(f,1);
 tickTut(f,.18,.7);assert.equal(f.attempts,2);assert.equal(f.settled,false,"queued next figure should begin only after capture");
});
test("hall keys A/D drive tutting; score follows completed transitions, not held key",async()=>{
 const s=sim("first");walkIn(s);tap(s,"Digit1");
 run(s,["KeyD"],1);
 assert.equal(s.dance.tut.attempts,1);assert.ok(s.dance.scores[0]>0);
 run(s,[],.1);run(s,["KeyA"],.5);
 assert.equal(s.dance.tut.attempts,2);
});


test("Flow: early tutting during 99 survives landing; power waits for tutting capture; totals survive turn",async()=>{
 const {createBattle,stepBattle,POWER}=await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
 const b=createBattle("solo");
 const step=(input={},n=1)=>{for(let i=0;i<n;i++)stepBattle(b,1/60,input);};
 step({power:true});step({},30);step({tutRight:true});step({},1);
 assert.equal(b.move,"99");assert.equal(b.tutPending,1);
 while(b.move==="99")step();
 assert.equal(b.move,"tutting");assert.ok(b.tut.active);
 step({power:true});assert.equal(b.move,"tutting");
 step({},12);assert.equal(b.tutTotals[0].attempts,1);
 assert.equal(b.move,"99");
 step({pass:true});assert.equal(b.over,true);assert.equal(b.tutTotals[0].attempts,1);
});

test("Toprock preparation scores the contact on the beat once, not held input",()=>{
 const b=createBattle("solo");
 stepBattle(b,.38,{});
 stepBattle(b,.06,{toprock:true});assert.equal(b.toprockTiming.attempts,0);
 stepBattle(b,.06,{toprock:true});assert.equal(b.toprockTiming.hits,1);
 for(let i=0;i<60;i++)stepBattle(b,1/60,{toprock:true});
 assert.equal(b.toprockTiming.attempts,1);
 stepBattle(b,.12,{});stepBattle(b,.12,{toprock:true});
 assert.equal(b.toprockTiming.attempts,2);assert.equal(b.toprockTiming.hits,1);
 stepBattle(b,0,{pass:true});assert.equal(b.toprockTotals[0].attempts,2);
 assert.equal(b.toprockTotals[0].hits,1);
});
test("queued tutting consumes remaining contact time rather than dropping it",async()=>{
 const {createTut,requestTut,tickTut}=await import("../mini-sim/first-planet/src/game/bboy/tutting.ts");
 const f=createTut();requestTut(f,1);requestTut(f,-1);
 tickTut(f,.2,.32);assert.equal(f.attempts,1);assert.ok(Math.abs(f.elapsed-.02)<1e-9);
 tickTut(f,.16,.52);assert.equal(f.attempts,2);
});

test("breakbeat chart scores independent off-grid accents and misses",async()=>{
 const {nearestAccent,upcomingAccent}=await import("../mini-sim/first-planet/src/game/bboy/rhythm.ts");
 const chart={name:"irregular fixture",duration:4,lanes:{kick:[{time:.32,strength:1},{time:1.13,strength:1}],percussion:[{time:.48,strength:.8}],melody:[{time:.71,strength:1}]}};
 assert.ok(Math.abs(nearestAccent(chart,"kick",.5).error-.18)<1e-8);
 assert.ok(Math.abs(upcomingAccent(chart,"melody",.5)-.21)<1e-8);
 assert.equal(upcomingAccent(chart,"kick",2),null);
 const {createBattle,stepBattle}=await import("../mini-sim/first-planet/src/game/bboy/battle.ts");
 const b=createBattle("solo",chart);
 stepBattle(b,.2,{});stepBattle(b,.12,{toprock:true});
 assert.equal(b.toprockTiming.hits,1);
 stepBattle(b,.25,{});stepBattle(b,.12,{toprock:true});
 assert.equal(b.toprockTiming.hits,1);assert.equal(b.stumbles[0],1);assert.ok(b.recovery>0);
});
test("PCM analysis detects irregular bass attacks without generating quarter notes",async()=>{
 const {analyzeRhythm}=await import("../mini-sim/first-planet/src/game/bboy/rhythm.ts");
 const rate=8000,pcm=new Float32Array(rate*4),attacks=[.23,.94,2.1,2.79];
 for(const t of attacks)for(let i=0;i<rate*.1;i++)pcm[Math.round(t*rate)+i]+=.8*Math.sin(i/rate*2*Math.PI*65)*Math.exp(-i/(rate*.03));
 const chart=analyzeRhythm(pcm,rate,"synthetic breakbeat");
 assert.equal(chart.lanes.kick.length,attacks.length);
 for(let i=0;i<attacks.length;i++)assert.ok(Math.abs(chart.lanes.kick[i].time-attacks[i])<.08);
 assert.equal(analyzeRhythm(new Float32Array(rate*2),rate,"silence").lanes.kick.length,0);
});


function freezeScoreAtRates(createBattle,stepBattle){
 const result=[];
 for(const fps of [30,60,120]){
  const dt=1/fps,b=createBattle("solo");
  const runFreeze=()=>{
   const before=b.scores[0];
   stepBattle(b,dt,{power:true});
   for(let i=0;i<fps*12;i++){
    stepBattle(b,dt,{freeze:true});
    if(b.freezeHeld>=3-1e-9)break;
   }
   const earned=b.scores[0]-before;
   for(let i=0;i<fps*8&&b.move!=="idle";i++)stepBattle(b,dt,{});
   return earned;
  };
  result.push([runFreeze(),runFreeze()]);
 }
 return result;
}
test("Freeze scores full value on the first hold and half on a repeated hold, independent of FPS",()=>{for(const [first,repeat] of freezeScoreAtRates(createBattle,stepBattle)){assert.ok(Math.abs(first-6)<1e-7,"first hold "+first);assert.ok(Math.abs(repeat-3)<1e-7,"repeat hold "+repeat);}});

test("owner 17.12: solo opens with the goal, not a keyboard-only key list; island status and quests hide in the hall", () => {
  const s = sim("fable");
  walkIn(s);
  tap(s, "Digit1");
  const note = dance(s)?.note ?? "";
  assert.match(note, /повторяй за JahMan/, "solo note states no goal: " + note);
  assert.doesNotMatch(note, /\bW\b|Space|\bQ\b/, "solo note lists keyboard keys for every device: " + note);
  const ui = readFileSync(new URL("../mini-sim/first-planet/src/components/desert-island.tsx", import.meta.url), "utf8");
  for (const tag of ["data-island-status", "data-island-quests"])
    assert.match(ui, new RegExp(tag + ' className=\\{`[^`]*\\$\\{hud\\.dance \\? " invisible" : ""\\}`\\}'), tag + " stays drawn over the dance room");
});

// IDEA-156 (owner 26.12.2026: «у нас 135 bpm примерно… но всё сыро»). The hall scored a constant 120 BPM grid from
// the start of the turn, whatever was playing. SupaFlex, the hall's first track, is 122.
function breakbeat(bpm, seconds, offset = .31) {
  const beat = 60 / bpm, lanes = { kick: [], percussion: [], melody: [] };
  // A broken pattern of two bars: kicks off the quarters too, an empty strong beat, ghost notes.
  for (let bar = 0; offset + bar * 8 * beat < seconds; bar++) {
    const at = (b) => offset + (bar * 8 + b) * beat;
    for (const [b, s] of [[0, 1], [1.5, .35], [2.5, .5], [4, .9], [5.75, .3], [7, .6]]) lanes.kick.push({ time: at(b), strength: s });
    for (const [b, s] of [[1, .9], [2.75, .2], [3, .9], [5, .9], [6.25, .2], [7.5, .4]]) lanes.percussion.push({ time: at(b), strength: s });
    for (const [b, s] of [[0, .6], [3, .5], [3.5, .4], [6, .7]]) lanes.melody.push({ time: at(b), strength: s });
  }
  return { name: "breakbeat " + bpm, duration: seconds, lanes };
}
test("IDEA-156: the tempo comes from the track, and only its own accents become steps", async () => {
  const { followChart } = await import("../mini-sim/first-planet/src/game/bboy/track-rhythm.ts");
  for (const bpm of [96, 122, 135, 142, 174]) {
    const raw = breakbeat(bpm, 180), chart = followChart(raw);
    assert.ok(Math.abs(chart.bpm - bpm) <= .3, bpm + " heard as " + chart.bpm);
    const real = new Set(raw.lanes.kick.map((e) => e.time));
    assert.ok(chart.lanes.kick.length && chart.lanes.kick.every((e) => real.has(e.time)), "a step was invented");
    for (let i = 1; i < chart.lanes.kick.length; i++)
      assert.ok(chart.lanes.kick[i].time - chart.lanes.kick[i - 1].time > .79 * 60 / bpm, "steps closer than a dancer's step");
  }
  assert.equal(followChart({ name: "silence", duration: 60, lanes: { kick: [], percussion: [], melody: [] } }), null);
});
test("IDEA-156: steps are read by the place in the track, through the loop and a stop", async () => {
  const { followChart } = await import("../mini-sim/first-planet/src/game/bboy/track-rhythm.ts");
  const chart = followChart(breakbeat(135, 180));
  const s = sim("fable");
  walkIn(s);
  let at = 57.3, playing = true;
  s.readMusic = () => playing ? { chart, time: at } : null;
  tap(s, "Digit1");
  // A dancer who hears the track: presses so that the foot lands on the next accent of the track.
  const run = (seconds) => {
    for (let t = 0; t < seconds; t += DT) {
      const next = chart.lanes.kick.find((e) => e.time > at);
      const press = next && next.time - at <= .12 && next.time - at > .06;
      input.setForced(press ? ["KeyW"] : []);
      s.step(DT); at += DT; if (at >= chart.duration) at -= chart.duration;
    }
    input.setForced(null);
  };
  run(8);
  assert.ok(dance(s).chart.live && Math.abs(dance(s).chart.bpm - 135) <= .3);
  const first = { ...dance(s).toprock };
  assert.ok(first.attempts >= 8 && first.hits === first.attempts, JSON.stringify(first));
  at = chart.duration - 1.5; run(4);
  const looped = dance(s).toprock;
  assert.ok(looped.hits >= first.hits + 3 && looped.attempts - looped.hits <= 1, JSON.stringify(looped));
  // Off the accents: the series ends, but the dancer is not frozen for it.
  s.dance.recovery = 0;
  const free = chart.lanes.kick.find((e, i, all) => i > 8 && all[i + 1] && all[i + 1].time - e.time > .5);
  at = free.time + .13; input.setForced([]); s.step(DT); at += DT;
  input.setForced(["KeyW"]); for (let i = 0; i < 9; i++) { s.step(DT); at += DT; } input.setForced(null);
  assert.equal(dance(s).toprock.combo, 0); assert.equal(s.dance.recovery, 0);
  playing = false; s.step(DT);
  assert.equal(dance(s).chart, null, "a stopped track must give the practice grid back");
});
test("IDEA-156: slow frames keep the place in the track and do not lose steps", async () => {
  const { followChart } = await import("../mini-sim/first-planet/src/game/bboy/track-rhythm.ts");
  const chart = followChart(breakbeat(122, 180));
  for (const fps of [60, 20, 8]) {
    const s = sim("fable"); walkIn(s);
    let at = 40; s.readMusic = () => ({ chart, time: at });
    tap(s, "Digit1");
    let worst = 0, left = 0, pressed = -1;
    for (let frame = 0; frame < 12 * fps; frame++) {
      const b = s.dance, next = chart.lanes.kick.find((e) => e.time > at);
      // The key goes down for the frame in which the foot has to start.
      const start = next.time - .12, press = next.time !== pressed && start >= at && start < at + 1 / fps;
      if (press) pressed = next.time;
      input.setForced(press ? ["KeyW"] : []);
      at += 1 / fps; left += 1 / fps;
      while (left >= DT) { s.step(DT); left -= DT; }
      if (frame > fps) worst = Math.max(worst, Math.abs(b.musicTime + DT - at));
    }
    input.setForced(null);
    const t = dance(s).toprock;
    assert.ok(worst < .04, fps + " fps: the place is off by " + worst);
    assert.ok(t.attempts >= 12, fps + " fps: steps were lost " + JSON.stringify(t));
    if (fps >= 20) assert.ok(t.hits >= t.attempts - 1, fps + " fps " + JSON.stringify(t));
  }
});
test("IDEA-156: every charted track has its file, and another recording under the same name is refused", async () => {
  const { CHARTED, chartName, createTrackRhythm } = await import("../mini-sim/first-planet/src/game/bboy/track-rhythm.ts");
  const file = (name) => JSON.parse(readFileSync(new URL(`../mini-sim/first-planet/beats/${name}.json`, import.meta.url), "utf8"));
  const rhythm = createTrackRhythm(async (name) => file(name));
  for (const name of CHARTED) {
    const url = `/x/${name.toUpperCase()}.mp3?v=2`, { duration, bpm } = file(name);
    await rhythm.request(url);
    const chart = rhythm.chart(url, duration);
    assert.equal(chart.bpm, bpm);
    assert.ok(chart.lanes.kick.length > 100 && chart.lanes.melody.length > 100, name);
    assert.ok(chart.lanes.kick.every((e, i, all) => !i || e.time > all[i - 1].time) && chart.lanes.kick.at(-1).time <= duration, name);
    assert.equal(rhythm.chart(url, duration + 20), null);
  }
  assert.equal(file("supaflex").bpm, 122);
  assert.equal(chartName("/audio/some%20song.mp3"), null);
});

test("BUG-065 island labels and unique actions follow walking, driving and flying", async()=>{
  const {islandTouchActions: actions,islandPromptText: prompt}=await import("../mini-sim/first-planet/src/game/island/control-hints.ts");
  for(const [bike,flight,carpet] of [[false,false,false],[true,false,false],[true,true,false],[true,true,true]]) {
    const {buttons,extras}=actions(bike,flight,carpet);
    const all=[...buttons,...extras], map=new Map(all.map(b=>[b.code,b.label]));
    assert.equal(map.size,all.length);
    assert.equal(map.has("KeyC"),!bike);
    assert.equal(map.has("ShiftLeft"),bike);
    assert.equal(map.has("KeyQ"),flight);
    assert.equal(map.has("KeyX"),carpet);
    assert.equal(map.get("KeyF"),bike?"Выйти":"Сесть");
    for(const code of ["Space","KeyF","KeyE","KeyQ"]) if(map.has(code)){
      const key=code.replace("Key","");
      assert.equal(prompt(key+" — действие","touch",bike,flight,carpet),map.get(code)+" — действие");
    }
  }
  assert.match(prompt("T — земля","touch",true,true),/«Земля» — посадка/);
  assert.match(prompt("T — полёт · F — спешиться","touch",true,false),/«Полёт» — взлететь/);
});

test("BUG-065 hall touch offers handoff only during a live battle", async () => {
  const { danceTouchButtons } = await import("../mini-sim/first-planet/src/game/island/control-hints.ts");
  for (const solo of [true, false]) {
    const buttons = danceTouchButtons(solo, false);
    assert.equal(new Set(buttons.map(b => b.code)).size, buttons.length);
    assert.equal(buttons.find(b => b.code === "KeyR")?.label, "Выход");
    assert.equal(buttons.find(b => b.code === "KeyE")?.label, solo ? undefined : "Ход");
    assert.deepEqual(danceTouchButtons(solo, true), [{code:"KeyE", label:"Готово", primary:true}]);
  }
});

test("hall instructions follow the assigned dancer and replace automatic Panda without dismissing story dialogue",async()=>{
  const {hallActions,requestPandaControls}=await import("../mini-sim/first-planet/src/game/island/control-hints.ts");
  assert.match(hallActions("keyboard","touch",true,false),/Касание.*стик/);
  assert.doesNotMatch(hallActions("keyboard","touch",false,false),/Space|LB|A\/D/);
  assert.match(hallActions("pad1","touch",true,false),/LB.*R3.*B выход/);
  assert.match(hallActions("pad2","pointer",false,false),/X ход/);
  assert.match(hallActions("keyboard","pad",false,false),/Space.*E ход/);
  const old=globalThis.window, calls=[];
  try{
    globalThis.window={BCMDialogue:{showControls:id=>calls.push("show "+id),hideControlsFor:id=>calls.push("hide "+id)}};
    requestPandaControls("dance","touch");
    assert.deepEqual(calls,["hide island","hide bike"]);
    requestPandaControls("race","pad");
    assert.equal(calls.at(-1),"show race");
  }finally{if(old===undefined)delete globalThis.window;else globalThis.window=old;}
});

test("Б6: one island prize after the final bow, including skip, never for practice, a draw or a replay", () => {
  const open = seed => {
    const s = createSim(seed, "fable");
    const hall = terrain.HOUSES.find(h => h.id === "hall");
    s.x = hall.x; s.z = hall.z;
    return s;
  };
  const play = (s, winner, skip=false, mode="battle") => {
    const before=s.coins;
    assert.ok(s.startDance(mode));
    const game=s.dance;
    const idle=new Set(), steps=new Set(["KeyW"]);
    for(let i=0;i<9000 && !game.over && game.bow!=="final";i++)
      s.stepDance(DT,game.player===winner?steps:idle);
    if(mode==="battle"){
      assert.equal(game.bow,"final");
      assert.equal(game.over,false);
      assert.equal(s.coins,before);
      if(skip)s.skipDanceBow();
      else for(let i=0;i<180&&!game.over;i++)s.stepDance(DT,idle);
    }
    assert.ok(game.over);
    assert.equal(game.winner,winner);
    for(let i=0;i<10;i++)s.stepDance(DT,idle);
    return game.note;
  };
  const seed=920;
  const first=open(seed);
  first.coins=12;
  first.persist();
  const original=JSON.parse(localStorage.getItem(first.journeyKey));
  delete original.hallPrizePaid;
  localStorage.setItem(first.journeyKey,JSON.stringify(original));
  const solo=open(seed);
  play(solo,0,false,"solo");
  assert.equal(solo.coins,12);
  const draw=open(seed);
  play(draw,-1);
  assert.equal(draw.coins,12);
  const left=open(seed);
  left.startDance("battle"); left.skipDanceBow(); left.stepDance(DT,new Set(["KeyR"]));
  assert.equal(left.dance,null);
  assert.equal(left.coins,12);
  const win=open(seed);
  assert.match(play(win,1,true),/игрок 2.*\+5 монет/);
  assert.equal(win.coins,17);
  const replay=open(seed);
  assert.equal(replay.coins,17);
  assert.doesNotMatch(play(replay,0),/\+5 монет/);
  assert.equal(replay.coins,17);
  const other=open(seed+1);
  assert.match(play(other,0),/игрок 1.*\+5 монет/);
  assert.equal(other.coins,5);
});
