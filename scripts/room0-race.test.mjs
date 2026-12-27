// Owner 19.11.2026: "в room 0 нужно более трудную систему трассы и также
// другие корабли, которые стараются летать по кругу". The Room 0 race gets a
// seeded course with more turns, narrow sections and pylons (always with a way
// through), three rival ships that fly the loop at their own pace and dodge the
// pylons, and a race position for the player.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const FILE = "mini-sim/assets/js/room0-race.js";

function api() {
  assert.ok(existsSync(new URL(FILE, ROOT)), "Room 0 has no race module: the old five-corridor loop, no rivals");
  const c = vm.createContext({ Math, Number, Array, Object, JSON });
  c.window = c;
  vm.runInContext(read(FILE), c);
  return c.BCMRoom0Race;
}

test("the course is harder than the old five-corridor loop, and the same seed gives the same course", () => {
  const race = api();
  for (const seed of [1, 7, 42, 9001, 123456]) {
    const course = race.buildCourse(seed);
    assert.ok(course.corners.length >= 8 && course.corners.length <= 11, `seed ${seed}: ${course.corners.length} corners`);
    const widths = course.segments.map((s) => s.halfW);
    assert.ok(Math.min(...widths) <= 7.5, `seed ${seed}: no narrow section (narrowest half-width ${Math.min(...widths).toFixed(1)})`);
    const heights = course.corners.map((p) => p.y);
    assert.ok(Math.max(...heights) - Math.min(...heights) >= 10, `seed ${seed}: the course is flat`);
    assert.ok(course.pylons.length >= 5, `seed ${seed}: only ${course.pylons.length} pylons`);
    // Every pylon leaves a way through of at least 4 m on one side.
    for (const p of course.pylons) {
      const seg = course.segments[p.segment];
      const left = seg.halfW + p.offset - p.radius;
      const right = seg.halfW - p.offset - p.radius;
      assert.ok(Math.max(left, right) >= 4, `seed ${seed}: pylon in segment ${p.segment} closes the corridor`);
    }
    assert.deepEqual(JSON.stringify(race.buildCourse(seed)), JSON.stringify(course), "the same seed must give the same course");
  }
  assert.notDeepEqual(JSON.stringify(race.buildCourse(1).corners), JSON.stringify(race.buildCourse(2).corners));
});

test("three rivals fly the loop at their own pace, dodge pylons and count laps", () => {
  const race = api();
  const course = race.buildCourse(7);
  const rivals = race.createRivals(course, 3, 7);
  assert.equal(rivals.length, 3);
  const maxSpeed = 30;
  let hits = 0;
  for (let i = 0; i < 60 * 60; i += 1) {
    race.stepRivals(rivals, course, 1 / 60, maxSpeed);
    for (const r of rivals) {
      const pos = race.positionOf(course, r);
      for (const p of course.pylons) if (Math.hypot(pos.x - p.x, pos.z - p.z) < p.radius && Math.abs(pos.y - p.y) < 4) hits += 1;
      const seg = course.segments[r.segment];
      assert.ok(Math.abs(r.lane) <= seg.halfW - 0.5, "a rival flew through the corridor wall");
    }
  }
  const laps = rivals.map((r) => r.laps);
  assert.ok(laps.every((n) => n >= 2), `rivals do not get round the loop in a minute: laps ${laps.join(", ")}`);
  assert.ok(new Set(rivals.map((r) => r.distance.toFixed(0))).size === 3, "the rivals fly in lockstep");
  assert.ok(hits < 60 * 3, `rivals keep flying into pylons (${hits} frames inside a pylon)`);
});

test("the player's race position counts laps and distance", () => {
  const race = api();
  const course = race.buildCourse(7);
  const rivals = race.createRivals(course, 3, 7);
  rivals.forEach((r, i) => { r.laps = 1; r.distance = (i + 1) * 30; });
  assert.equal(race.placeOf({ laps: 1, distance: 200 }, rivals), 1);
  assert.equal(race.placeOf({ laps: 1, distance: 45 }, rivals), 3);
  assert.equal(race.placeOf({ laps: 0, distance: 500 }, rivals), 4);
  assert.ok(race.progressOn(course, course.corners[0]).distance < 1);
});

test("Mini-Sim builds Room 0 from the race module, draws pylons and rivals, and shows the place", () => {
  const sim = read("mini-sim/assets/js/mini-sim.js");
  const build = sim.slice(sim.indexOf("function buildRoom0Labyrinth("), sim.indexOf("function updateRoom0Labyrinth("));
  assert.match(build, /BCMRoom0Race\.buildCourse\(/, "Room 0 still builds the old five-corridor loop");
  assert.match(build, /course\.pylons/);
  assert.match(sim, /BCMRoom0Race\.stepRivals\(/, "rival ships never move");
  assert.match(sim, /BCMRoom0Race\.placeOf\(/, "the race never tells the player their place");
  assert.match(sim, /МЕСТО /);
  const php = read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /'bcm-room0-race'[\s\S]{0,120}room0-race\.js/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /room0-race\.js[\s\S]*bcm-mini-sim-js|room0-race\.js/);
});


test("Room 0 uses three distinct actual lightweight catalogue racers, never cargo Maxhog",()=>{
 const race=api();const catalog=JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json")).families;
 for(const seed of [0,1,2,123]){
  const fleet=race.racerFleet(catalog,seed);
  assert.equal(fleet.length,3);assert.deepEqual(Array.from(fleet.map(s=>s.id)).sort(),["jetjet","opal","solos"]);
  for(const s of fleet)assert.ok(existsSync(new URL("mini-sim/assets/mesh/ships/"+s.flight,ROOT)));
 }
 assert.equal(race.racerFleet([{id:"maxhog",category:"Racer",planetRace:true,flight:"fake.glb"}],0).length,0);
 const sim=read("mini-sim/assets/js/mini-sim.js");assert.match(sim,/loadRoom0Racers\(\);\s*showMission/);assert.match(sim,/race\.group !== group \|\| craft\.parent !== group/);
});


function highSpeedDodge(src) {
 const w={};new Function("window",src)(w);const race=w.BCMRoom0Race;
 const course=race.buildCourse(7),p=course.pylons[4],seg=course.segments[p.segment];
 const r=race.createRivals(course,1,7)[0];
 r.distance=seg.start+p.t*seg.len-17;r.lane=0;r.pace=.8;
 race.stepRivals([r],course,1/60,75);
 const early=r.wantLane*p.offset<0;
 r.distance=seg.start+p.t*seg.len-17;r.lane=0;
 race.stepRivals([r],course,1/60,24);
 return [early,r.wantLane===0];
}
test("Fast rivals anticipate pylons further ahead than slow rivals",()=>{assert.deepEqual(highSpeedDodge(read(FILE)),[true,true]);});

test("Room 0 first finish requires both laps and an active race",()=>{
  const src=read("mini-sim/assets/js/mini-sim.js");
  const body=src.slice(src.indexOf("  function finishRace()"),src.indexOf("  function collideRoom0Labyrinth()"));
  const finish=Function("window","race","playRaceCutscene",body+";finishRace();");
  const wins=[],clips=[];
  const run=patch=>finish({BCMCalicoVoyageCore:{recordFirstWin:id=>wins.push(id)}},
    {active:true,busy:false,laps:2,needed:2,...patch},clip=>clips.push(clip));
  run({active:false});run({busy:true});
  assert.deepEqual(clips,[]);
  run({laps:1});
  assert.deepEqual(wins,[]);
  run({});
  assert.deepEqual(wins,["room0"]);
  assert.equal(clips.at(-1),"return");
});

test("the rocks of the sector stay out of the Room 0 course and come back in open flight", () => {
  const sim = read("mini-sim/assets/js/mini-sim.js");
  const found = sim.match(/active: (!!\(running && ship\.position && [^\n]*!openSector\)),/);
  assert.ok(found, "the rock field has no switch");
  const rocks = (racing, exteriorFlight = true) => vm.runInNewContext(found[1], {
    running: true, ship: { position: {} }, race: { active: racing }, exteriorFlight, rockSector: null, simPlace: null, openSector: false
  });
  assert.equal(rocks(true), false, "a rock can throw the ship off the track");
  assert.equal(rocks(false), true, "open flight lost its rocks");
  assert.equal(rocks(false, false), false);
});
