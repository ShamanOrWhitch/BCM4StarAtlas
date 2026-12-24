// IDEA-056 step 5: how the pilot looks at a wall and when kicking off it. The real figure assembly of Crew Core.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const read = (name) => readFileSync(new URL("../mini-sim/assets/js/" + name, import.meta.url), "utf8");
const box = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise });
box.window = box;
for (const name of ["crew-rig.js", "crew-core.js"]) vm.runInContext(read(name), box);
const C = box.BCMCrewCore, DT = 1 / 60;
const profile = C.readCrewProfile({ species: "Human", sex: "Male" });
const air = (over = {}) => ({ profile, facing: 1, moving: false, grounded: false, vy: -3, index: 0, ...over });
const run = (actor, frames, store = {}) => { let p; for (let i = 0; i < frames; i++) p = C.crewSpritePose(actor, DT, store); return p; };
const parts = { splittable: true, shinCenters: [-.1, .1], shinWidths: [.1, .1], shinTop: .75, shinHeight: .25,
  arms: [{ center: -.3, width: .1, top: .4, height: .2 }, { center: .3, width: .1, top: .4, height: .2 }] };

for (const side of [1, -1]) test(`a wall on the ${side > 0 ? "right" : "left"}: body off it, near hand and both soles to it`, () => {
  const pose = run(air({ facing: side, wall: side }), 20);
  assert.equal(pose.state, "wall-slide");
  // A positive turn moves the head left and whatever hangs from a joint right.
  assert.ok(pose.rotation * side > .08, "the head leans into the wall");
  const { arms, shins } = C.crewFigureLayout(parts, pose);
  shins.forEach((shin) => assert.ok(shin.rotation * side > .3, "a sole is not on the wall"));
  assert.notEqual(shins[0].top, shins[1].top, "the knees are level");
  const near = arms.find((a) => a.x * side > 0), far = arms.find((a) => a.x * side < 0);
  assert.ok(near.rotation * side > 1.4, "the near hand is not on the wall");
  assert.ok(far.rotation * side < 0 && Math.abs(far.rotation) < .6, "the far hand does not balance");
});

test("a kick throws the body ahead and leaves the legs behind", () => {
  const store = {};
  run(air({ wall: 1 }), 20, store);
  const pose = run(air({ facing: -1, vy: 8, kick: -1 }), 9, store);   // wallSteer lasts about nine frames
  assert.equal(pose.state, "wall-kick");
  assert.ok(pose.rotation > .1, "the head does not lead to the left");
  C.crewFigureLayout(parts, pose).shins.forEach((s) => assert.ok(s.rotation > .4, "the legs do not trail"));
});

test("the pose comes and goes smoothly, holds in a pause and leaves nothing behind", () => {
  const store = {};
  let last = 0;
  for (let i = 0; i < 40; i++) {
    const r = C.crewSpritePose(air({ wall: i < 20 ? 1 : 0 }), DT, store).rotation;
    assert.ok(Math.abs(r - last) < .05, `frame ${i} jumps by ${Math.abs(r - last)}`);
    last = r;
  }
  assert.equal(last, 0); assert.equal(store.bcmWallLegs, 0);
  const at = run(air({ wall: 1 }), 5, store).rotation;
  assert.equal(C.crewSpritePose(air({ wall: 1 }), 0, store).rotation, at);
});

test("ground, a grip and an attack win over the wall", () => {
  const floor = run(air({ grounded: true, wall: 1 }), 20);
  assert.equal(floor.state, "idle"); assert.equal(floor.wallLegs, 0);
  assert.equal(run(air({ hanging: true, wall: 1 }), 5).state, "hang");
  assert.equal(run(air({ hanging: true, wall: 1 }), 5).rotation, 0);
  assert.equal(run(air({ wall: 1, combatState: "melee-active" }), 5).state, "melee-active");
  assert.equal(run(air(), 5).state, "fall");
});

test("the Ring tells the figure about the wall and the kick", () => {
  const ring = read("ring-platformer.js");
  assert.match(ring, /player\.wallSlide = wall\?\.slide \? feel\.wallSide : 0/);
  assert.match(ring, /wall: player\.wallSlide \|\| 0,\s*kick: /);
});
