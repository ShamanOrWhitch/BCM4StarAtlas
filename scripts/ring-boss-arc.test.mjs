import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const warp = await readFile(new URL("../mini-sim/assets/js/ring-platformer.js", import.meta.url), "utf8");
const core = await readFile(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
const sim = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");

test("The existing Pig remains phase one; new Ring forms follow the agreed order", () => {
  const start = warp.indexOf("const phaseSpecs = [");
  const end = warp.indexOf("const phaseGroups = phaseSpecs.map", start);
  const source = warp.slice(start, end);
  const names = ["КАТОК", "ШАГОХОД", "ОРБИТА", "БОЕЦ", "ГОНЩИК", "ТЕНЬ"];
  let previous = -1;
  for (const name of names) {
    const index = source.indexOf('name: "' + name + '"');
    assert.ok(index > previous, "phase order must include " + name);
    previous = index;
  }
  assert.match(warp, /phaseIndex: 0, phaseState: "pig", vulnerable: true/);
  assert.match(warp, /if \(!boss\.phaseIndex\)\s*\{\s*\/\/ Preserve the existing Pig's attack timing and ordinary first defeat/);
});

test("Every new form locks damage outside recovery and the arena clears only after Stalker", () => {
  assert.match(warp, /const openToShot = boss\.moves && boss\.phaseState === "moves"\s*\? boss\.moves\.canBeHit\(Number\.isFinite\(fromX\) \? fromX : boss\.x\)\s*: boss\.vulnerable;\s*if \(boss\.phaseIndex > 0 && !openToShot\)/);
  assert.match(warp, /if \(boss\.hasPhases && boss\.phaseIndex < 6\)\s*\{/);
  assert.match(warp, /finishBossArena\(boss\)/);
  assert.match(warp, /phaseState = "recovery";[\s\S]*?boss\.vulnerable = true/);
  assert.match(warp, /boss\.phaseState === "telegraph"/);
  assert.match(warp, /worldState\.defeatedBosses = Math\.min\(3, worldState\.defeatedBosses \+ 1\)/);
});

test("Purple fields provide low-gravity lift/resources; blue fields use short high-gravity jumps", () => {
  assert.match(warp, /const lowGravity = astralMode === "drift" \|\| astralMode === "flux"/);
  assert.match(warp, /const highGravity = astralMode === "dense"/);
  assert.match(warp, /player\.jetFuel = Math\.max\(0, player\.jetFuel - burn \* motionDt\)/);
  assert.match(warp, /player\.breathReserve = Math\.max\(0, player\.breathReserve - burn \* 0\.5 \* motionDt\)/);
  assert.match(warp, /player\.jetFlameRemaining = 0\.08/);
  assert.match(warp, /player\.jetFuel = Math\.min\(100, player\.jetFuel \+ 34\)/);
  assert.match(warp, /player\.breathReserve = Math\.min\(100, player\.breathReserve \+ 34\)/);
  assert.match(warp, /highGravity\) \{ gravity = 27\.0; jumpVelocity = 8\.2; \}/);
});

test("Ring consumes Crew Core's shared intent and Crew Core returns shared locomotion states", () => {
  assert.match(core, /function createCrewControls\(options\)/);
  assert.match(warp, /window\.BCMCrewCore\.createCrewControls\(\{\s*playerIndex,\s*extraActions:/);
  assert.match(warp, /const input = getInput\(player\)/);
  assert.match(warp, /const direction = Math\.sign\(moveX\)/);
  assert.match(core, /state: motionState/);
});

test("Panda objective hint is concise and has a short local timeout", () => {
  assert.match(warp, /Мы почти у цели! Осталось победить свиней!/);
  assert.match(warp, /"panda\.mp4", 4500/);
  assert.match(sim, /function showOperatorDialog\(speaker, message, choices, avatarAsset, durationMs\)/);
});

test("Ring held jet consumes time-based fuel and breath, caps upward speed and cannot fire while empty",()=>{
  const start=warp.indexOf("} else if (playerInput.jump && lowGravity && player.jetFuel > 0 && player.breathReserve > 0)");
  const end=warp.indexOf("} else if (jumpPressed)",start);
  assert.ok(start>=0&&end>start);
  const run=new Function("player","playerInput","lowGravity","flightPanel","path","motionDt","if(false) {"+warp.slice(start,end)+"}");
  for(const hz of [30,60,120]){
    const p={jetFuel:100,breathReserve:100,vy:0,grounded:false};
    for(let i=0;i<hz;i++)run(p,{jump:true},true,false,null,1/hz);
    assert.ok(Math.abs(p.jetFuel-78)<1e-8);
    assert.ok(Math.abs(p.breathReserve-89)<1e-8);
    assert.equal(p.vy,6.2);
    assert.equal(p.jetFlameRemaining,.08);
    for(const empty of ["jetFuel","breathReserve"]){
      const q={...p,vy:0,[empty]:0};
      run(q,{jump:true},true,false,null,1/hz);
      assert.equal(q.vy,0);
    }
  }
});
