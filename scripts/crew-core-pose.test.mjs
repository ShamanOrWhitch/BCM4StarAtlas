// WORK LOCK #117: crew-core assembles the Crew — facing (BUG-001) and the walking
// rig. Levels pass direction and dt only.
// CREW_CORE_SOURCE=<file> runs the behaviour tests against another crew-core
// (used to show the red state on the previous commit).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import vm from "node:vm";

const read = (p) => readFile(new URL(`../${p}`, import.meta.url), "utf8");
const coreSource = () => (process.env.CREW_CORE_SOURCE ? readFile(process.env.CREW_CORE_SOURCE, "utf8") : read("mini-sim/assets/js/crew-core.js"));

async function loadCore({ clock = { now: 0 } } = {}) {
  const window = {};
  const context = vm.createContext({ window, console, Math, Number, String, Array, Map, Set, Promise, Error, Object, JSON, performance: { now: () => clock.now } });
  window.globalThis = window;
  // crew-rig attaches to globalThis; crew-core reads window.BCMCrewRig.
  vm.runInContext(await read("mini-sim/assets/js/crew-rig.js"), context);
  window.BCMCrewRig = context.BCMCrewRig;
  vm.runInContext(await coreSource(), context);
  return { core: window.BCMCrewCore, clock };
}

function sprite() {
  return { scale: { x: 1.2, y: 1.8 }, position: { y: 0 }, material: { rotation: 0, map: { repeat: { x: 1 }, offset: { x: 0 } } }, userData: {} };
}

const crew = (species, sex = "Male") => ({ species, sex, image: "" });

test("crew-rig.js: valid poses for every race and sex (Dr Fable selfTest)", async () => {
  const context = vm.createContext({});
  vm.runInContext(await read("mini-sim/assets/js/crew-rig.js"), context);
  assert.equal(JSON.stringify(context.BCMCrewRig.selfTest()), "[]");
});

// Owner, live 0.15.0 (15.11.2026): "Mierese перепутанно влево/вправо". Every race,
// Mierese included, faces where it moves — the behaviour the owner confirmed
// in 0.11.3 (D-027). Moving right draws the art as is; moving left mirrors it.
test("BUG-001 (reopened): every race, Mierese included, faces where it moves, in every level", async () => {
  const { core } = await loadCore();
  const flip = (species, facing) => {
    const s = sprite();
    core.applyPlatformSprite(s, { crew: crew(species), facing, moving: true, grounded: true, vy: 0, index: 0, y: 0 }, 1 / 60);
    return s.material.map.repeat.x;
  };
  for (const species of ["Mierese", "Profound Punaab", "High Punaab", "Sogmian", "Ustur", "Human"]) {
    assert.equal(flip(species, 1), 1, `${species} moving right is mirrored`);
    assert.equal(flip(species, -1), -1, `${species} moving left is not mirrored`);
    assert.equal(core.crewFace(1, species), 1, `${species}: crewFace (used by Tower) disagrees`);
  }
});

test("walk phase comes from dt: a paused frame holds the pose whatever the clock says", async () => {
  const { core, clock } = await loadCore();
  const s = sprite();
  const actor = { crew: crew("Ustur"), facing: 1, moving: true, grounded: true, vy: 0, index: 0, y: 0 };
  core.applyPlatformSprite(s, actor, 0.1);
  const before = [s.material.rotation, s.scale.x, s.scale.y, s.position.y];
  clock.now += 777;
  core.applyPlatformSprite(s, actor, 0);
  assert.deepEqual([s.material.rotation, s.scale.x, s.scale.y, s.position.y], before, "pose moved with performance.now() while dt = 0");
  core.applyPlatformSprite(s, actor, 0.12);
  assert.notDeepEqual([s.material.rotation, s.scale.x, s.scale.y, s.position.y], before, "pose did not advance with dt");
});

test("walk cadence is the rig's: idle breathes slower than walking, races differ", async () => {
  const { core } = await loadCore();
  const phaseAfter = (species, moving) => {
    const state = {};
    core.crewSpritePose({ crew: crew(species), facing: 1, moving, grounded: true, vy: 0, index: 0 }, 0.5, state);
    return state.bcmWalkPhase;
  };
  assert.ok(phaseAfter("Ustur", false) < phaseAfter("Ustur", true), "idle advances as fast as walking");
  assert.notEqual(phaseAfter("Profound Punaab", true), phaseAfter("Human", true), "Punaab and Human walk at the same cadence");
  const pose = core.crewSpritePose({ crew: crew("Human"), facing: 1, moving: true, index: 0 }, 0.01, {}).pose;
  assert.ok(pose && Number.isFinite(pose.spreadL), "rig pose (legs) is exposed for the leg split");
});

test("levels only pass direction and dt; crew-rig loads before crew-core everywhere", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const visual = tower.slice(tower.indexOf("function updatePlayerVisual("), tower.indexOf("function updateCamera("));
  assert.match(visual, /function updatePlayerVisual\(index, dt\)/);
  assert.match(visual, /window\.BCMCrewCore\.crewSpritePose\(/);
  assert.doesNotMatch(visual, /performance\.now\(\) \* motion\.speed/, "Tower still drives the walk from the wall clock");
  assert.doesNotMatch(tower, /updatePlayerVisual\(1\);\s*\}/, "player 2 is posed twice per frame");
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  assert.match(warp, /function updatePlayerSprite\(player, dt\)/);
  // 24.11.2026: the Ring draws through crew-core.applyCrewFigure (body + stepping shins).
  assert.match(warp, /applyCrewFigure\(THREE, player\.sprite, player\.legs, \{[\s\S]{0,900}combatState: player\.combat \? player\.combat\.state : "idle"[\s\S]{0,500}\}, dt, \{/);
  const hull = await read("mini-sim/assets/js/hull-dive.js");
  assert.match(hull, /crewCore\.applyCrewFigure\(THREE,player\.sprite,player\.legs,/);
  const core = await read("mini-sim/assets/js/crew-core.js");
  assert.doesNotMatch(core, /performance\.now\(\)/, "crew-core still reads the wall clock");

  const miniPhp = await read("mini-sim/bcm-mini-sim.php");
  assert.match(miniPhp, /wp_enqueue_script\('bcm-crew-rig', BCM_MINI_SIM_URL \. 'assets\/js\/crew-rig\.js'/);
  assert.match(miniPhp, /wp_enqueue_script\('bcm-crew-core', [^;]*array\('bcm-crew-rig'\)/);
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  assert.match(towerPhp, /'bcm-crew-rig',\s*plugins_url\('assets\/js\/crew-rig\.js'/, "Tower plugin does not enqueue crew-rig");
  assert.match(towerPhp, /'bcm-crew-core',\s*plugins_url\('assets\/js\/crew-core\.js'[^;]*array\('bcm-crew-rig'\)/, "Tower plugin: crew-core does not depend on crew-rig");
  assert.match(towerPhp, /BCM_TOWER_URL \. 'assets\/js\/tower\.js',\s*array\('bcm-crew-core'[^)]*\)/, "tower.js does not depend on crew-core");
  const shell = await read("tools/minisim-qa/standalone-shell.html");
  assert.ok(shell.indexOf("crew-rig.js") > 0 && shell.indexOf("crew-rig.js") < shell.indexOf("crew-core.js"), "standalone shell does not load crew-rig before crew-core");
});

// ---------- 0.15.0: legs (BUG-003) — crew-core assembles body + two shins ----------

function figurePixels(w, h, { gap = 10, shadow = false, robeSlit = 0 } = {}) {
  const px = new Uint8ClampedArray(w * h * 4);
  const mid = Math.floor(w / 2);
  for (let y = 0; y < h; y++) for (let x = 8; x < w - 8; x++) {
    const legs = y > h * 0.5;
    const slit = robeSlit ? Math.abs(x - mid) < robeSlit / 2 : Math.abs(x - mid) < gap / 2;
    const between = legs && slit;
    const floor = shadow && y > h * 0.95;
    if (!between || floor) px[(y * w + x) * 4 + 3] = 255;
  }
  return px;
}

test("measureLegGap: separate legs split, robe and touching legs do not, floor shadow does not hide the gap", async () => {
  const { core } = await loadCore();
  const open = core.measureLegGap(figurePixels(60, 120, { gap: 12 }), 60, 120, "Human");
  assert.equal(open.splittable, true, JSON.stringify(open));
  assert.ok(Math.abs(open.gapCenter - 0.5) < 0.05, "gap centre between the legs");
  const shadowed = core.measureLegGap(figurePixels(60, 120, { gap: 12, shadow: true }), 60, 120, "Human");
  assert.equal(shadowed.splittable, true, "floor shadow under the feet closed the gap");
  const robe = core.measureLegGap(figurePixels(60, 120, { robeSlit: 4 }), 60, 120, "High Punaab");
  assert.equal(robe.splittable, false, "a narrow robe slit must not cut the hem in two");
  const touching = core.measureLegGap(figurePixels(60, 120, { gap: 0 }), 60, 120, "Human");
  assert.equal(touching.splittable, false);
});

test("crewFigureLayout: shins step in opposite phases, swing from the knee and swap sides when mirrored", async () => {
  const { core } = await loadCore();
  const parts = { splittable: true, shinCenters: [-0.2, 0.2], shinWidths: [0.5, 0.5], shinTop: 0.7, shinHeight: 0.3 };
  const at = (phase, direction) => {
    const state = { bcmWalkPhase: phase };
    const pose = core.crewSpritePose({ crew: crew("Human"), direction, moving: true, grounded: true, vy: 0, index: 0 }, 0, state);
    return core.crewFigureLayout(parts, pose);
  };
  const a = at(0, 1), b = at(0.5, 1);
  assert.ok(a.shins[0].top > a.shins[1].top, "left foot lifted at phase 0");
  assert.ok(b.shins[1].top > b.shins[0].top, "right foot lifted half a stride later");
  assert.notEqual(at(0.25, 1).shins[0].rotation, 0, "shin does not swing");
  assert.equal(Math.sign(at(0.25, 1).shins[0].rotation), -Math.sign(at(0.75, 1).shins[0].rotation), "swing does not reverse");
  const mirrored = at(0.25, -1 * (core.facingFactor("Human") < 0 ? -1 : 1));
  const plain = at(0.25, core.facingFactor("Human") < 0 ? -1 : 1);
  assert.equal(mirrored.shins[0].x, -plain.shins[0].x, "mirroring must swap shin sides");
  assert.equal(core.crewFigureLayout({ splittable: false }, at(0, 1) && core.crewSpritePose({ crew: crew("Human"), direction: 1, moving: true }, 0, {})), null);
});

test("Tower shows two crew-core shins instead of a hidden leg slot (BUG-003)", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  assert.match(tower, /const legs = \[0, 1\]\.map\(\(\) => \{/);
  // 24.11.2026: crew-core assembles the figure (crewLegParts + crewFigureLayout inside applyCrewFigure).
  assert.match(tower, /window\.BCMCrewCore\.applyCrewFigure\(THREE, sprite, playerLegSprites\[index\]/);
  assert.doesNotMatch(tower, /if \(legs\) legs\.visible = false;/, "legs are still hidden every frame");
  assert.doesNotMatch(tower, /splitCrewLegs/, "the empty Tower leg stub is still there");
});


test("Dec09 IDEA-079 actual beam fire gives a bounded, mirrored, clock-driven body recoil",async()=>{
 const {core:C}=await loadCore();
 const sample=(facing,kind)=>{
  const p=C.createCrewPlayer({x:2,y:0});p.facing=facing;C.crewSetBeamWeapon(p,kind,1);
  const pose=()=>C.crewSpritePose({crew:crew("Human"),facing,grounded:true,beamCombat:p},0,{}).rotation;
  const baseline=pose();C.crewStepCombat(p,{fire:true},1/60);
  assert.equal(p.events.filter(e=>e.type==="beam-fired").length,1);assert.equal(pose(),baseline);
  const ammo=C.crewBeamWeaponState(p).ammo;
  for(let i=0;i<3;i++)C.crewStepCombat(p,{},1/60);
  const roll=pose()-baseline;assert.ok(Math.abs(roll)>0.01&&Math.abs(roll)<=.16);
  const frozen=pose();C.crewStepCombat(p,{},0);assert.equal(pose(),frozen);
  for(let i=0;i<20;i++)C.crewStepCombat(p,{},1/60);
  assert.equal(pose(),baseline);assert.equal(C.crewBeamWeaponState(p).ammo,ammo);
  C.crewSetBeamWeapon(p,kind,1);C.crewStepCombat(p,{fire:true},1/60);C.crewStepCombat(p,{},1/20);
  assert.notEqual(pose(),baseline);C.crewRespawnPlayer(p,2,0,1);assert.equal(pose(),baseline);
  return roll;
 };
 const light=sample(1,"pointer"),heavy=sample(1,"pulse"),left=sample(-1,"pulse");
 assert.ok(Math.abs(heavy)>Math.abs(light));assert.ok(Math.abs(heavy+left)<1e-10);
});


test("IDEA-079 shared damped impulse preserves the Ring formula and settles exactly", async () => {
  const { core } = await loadCore();
  const samples = [];
  for (let i = 0; i <= 26; i++) {
    const age = i / 100, duration = .26, velocity = 20, w = 2*Math.PI*5;
    const expected = age <= 0 || age >= duration ? 0 : velocity/w*Math.sin(w*age)*Math.exp(-9*age)*Math.min(1,(duration-age)/(duration*.2));
    const actual = core.dampedImpulse(age, velocity, 5, 9, duration);
    assert.equal(actual, expected);
    samples.push(actual);
  }
  assert.ok(samples.some(v => v > 0) && samples.some(v => v < 0));
  assert.equal(core.dampedImpulse(NaN,20,5,9,.26), 0);
  assert.equal(core.dampedImpulse(.1,20,0,9,.26), 0);
});

function exerciseGait(R,C,assert){
  for(const species of ["Human","High Punaab","Ustur","Mierese","Sogmian"]){
    const rp=R.rigProfile(species);let double=0;
    for(let i=0;i<200;i++){
      const p=R.walkPose(i/200,rp);
      assert.ok(p.plantedL||p.plantedR);
      if(p.plantedL&&p.plantedR)double++;
      if(p.plantedL){assert.equal(p.liftL,0);assert.equal(Math.abs(p.kneeL),0);}
      if(p.plantedR){assert.equal(p.liftR,0);assert.equal(Math.abs(p.kneeR),0);}
      const rest=R.walkPose(i/200,rp,0);
      assert.equal(Math.abs(rest.hipL)+Math.abs(rest.hipR)+rest.liftL+rest.liftR,0);
    }
    assert.ok(double>30&&double<50);
    const actor={crew:{species},facing:1,grounded:true,moving:true,speed:3.2};
    const state={};let pose=C.crewSpritePose(actor,1/60,state);
    actor.moving=false;actor.speed=0;
    C.crewSpritePose(actor,1/60,state);assert.ok(state.bcmStride>.5);
    for(let i=0;i<60;i++)pose=C.crewSpritePose(actor,1/60,state);
    assert.equal(state.bcmStride,0);assert.equal(Math.abs(pose.pose.hipL)+pose.pose.liftR,0);
    actor.moving=true;actor.speed=3.2;actor.grounded=false;
    pose=C.crewSpritePose(actor,1/60,state);assert.equal(pose.pose.liftL+pose.pose.liftR,0);
  }
}

test("Crew gait has planted support, matched knee/lift, gradual stop and no walking in air",async()=>{
 const {core:C}=await loadCore();
 const ctx=vm.createContext({});vm.runInContext(await read("mini-sim/assets/js/crew-rig.js"),ctx);
 exerciseGait(ctx.BCMCrewRig,C,assert);
});

function exerciseHoldVisual(H,C,assert){
 const p={x:2,y:-1.43,facing:1,vy:0,climbing:false};
 assert.equal(H(p,p,.05,0).moving,false);
 assert.equal(H(p,{x:1.9,y:p.y},.05,0).moving,true);
 assert.equal(H(p,p,.05,0,"repair").action,"repair");
 assert.equal(H(p,p,.05,0,"pump").action,"pump");
 assert.equal(H(p,{x:2,y:-1.5},.05,.8).action,"swim");
 assert.equal(H(p,p,.05,0,undefined,true).action,"carry");
 let state={},pose=C.crewSpritePose({...H(p,p,.05,0,"repair"),crew:{species:"Human"}},.05,state);
 assert.equal(pose.state,"repair");assert.ok(pose.actionPhase>0);
 const phase=pose.actionPhase;
 pose=C.crewSpritePose({...H(p,p,.05,0,"repair"),crew:{species:"Human"}},0,state);
 assert.equal(pose.actionPhase,phase);
 pose=C.crewSpritePose({...H(p,p,.05,0),crew:{species:"Human"}},.05,state);
 assert.equal(pose.state,"idle");assert.equal(pose.actionPhase,0);
}

test("Hull Dive uses achieved motion and actual work for its shared rig",async()=>{
 const {core:C}=await loadCore();const hull=await read("mini-sim/assets/js/hull-dive.js");
 const H=Function("const floor=-1.85;"+hull.slice(hull.indexOf("  function holdCrewVisualState("),hull.indexOf("  function holdHeadSubmerged("))+";return holdCrewVisualState;")();
 exerciseHoldVisual(H,C,assert);
});
