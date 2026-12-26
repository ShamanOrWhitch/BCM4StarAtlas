// IDEA-157, step 1. Owner 26.12.2026: "у нас никто не ходит по кораблю … нам нужно какие-то грядки, чтобы они рабочими были … куда в туалет ходят".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const box = vm.createContext({ Math, Number, Object, Array });
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/hold-life.js", import.meta.url), "utf8"), box);
const L = box.BCMHoldLife, stations = { toilet: 5.4, table: -3.4, bed: 4.4, garden: 0.4 };
const crew = [{ id: "navigator", x: -4.4 }, { id: "medical", x: -1 }, { id: "rig", x: 2.6 }];
const make = (o = {}) => L.create({ crew, stations, ...o, hooks: { random: () => 0.37, ...o.hooks } });
const run = (life, s, each) => { for (let i = 0; i < s * 20; i += 1) { life.step(0.05); each?.(life.people(), i / 20); } };

test("in five quiet minutes everybody eats, sleeps and goes to the toilet, and does it at the right place", () => {
  const life = make(), did = {}, place = { toilet: "toilet", food: "table", rest: "bed", plant: "garden", water: "garden", harvest: "garden" };
  run(life, 300, (people) => { for (const p of people) if (place[p.doing]) { (did[p.id] ||= new Set()).add(p.doing); assert.ok(Math.abs(p.x - stations[place[p.doing]]) < 0.05, p.doing + " at " + p.x); } });
  for (const c of crew) for (const k of ["toilet", "food", "rest"]) assert.ok(did[c.id]?.has(k), c.id + " never did " + k);
});

test("nobody jumps: every step is a walk", () => {
  const life = make(); let last = life.people();
  run(life, 200, (people) => { people.forEach((p, i) => assert.ok(Math.abs(p.x - last[i].x) <= L.WALK * 0.05 + 1e-9)); last = people; });
});

test("one toilet, one person; the next one waits beside it", () => {
  const needs = Object.fromEntries(crew.map((c) => [c.id, { toilet: 5, food: 100, rest: 100 }])), life = make({ saved: { needs, meals: 5 } }); let waited = false;
  run(life, 40, (people) => { assert.ok(people.filter((p) => p.doing === "toilet").length <= 1); waited ||= people.some((p) => p.doing === "wait"); });
  assert.ok(waited); assert.ok(life.people().every((p) => p.needs.toilet > 50));
});

test("the garden goes round: sown, watered, grown, picked, and the harvest is food", () => {
  const life = make({ saved: { meals: 0, needs: Object.fromEntries(crew.map((c) => [c.id, { toilet: 100, food: 100, rest: 100 }])) } }), stages = [];
  run(life, 110, () => { const s = life.garden().stage; if (stages.at(-1) !== s) stages.push(s); });
  assert.deepEqual(stages.slice(0, 5), ["empty", "sown", "growing", "ripe", "empty"]); assert.equal(life.meals(), L.PICK);
});

test("the crew lives on its own garden: an hour later nobody starves", () => {
  const life = make(); let hungry = 0; run(life, 3600, (people, t) => { if (people.some((p) => p.needs.food <= 0)) hungry += 0.05; });
  assert.ok(hungry < 60, "starving for " + hungry.toFixed(0) + " s"); assert.ok(life.meals() >= 0);
});

test("the alarm comes first, and afterwards life goes on from where the alarm left them", () => {
  let alarm = false; const life = make({ hooks: { busy: (id) => (alarm && id === "rig" ? { x: -5 } : null) } });
  run(life, 10); alarm = true; run(life, 1); let rig = life.people()[2]; assert.equal(rig.doing, "alarm"); assert.equal(rig.x, -5);
  alarm = false; run(life, 30); rig = life.people()[2]; assert.notEqual(rig.doing, "alarm"); assert.ok(rig.x !== -5);
});

test("a shut bulkhead or bad air stops the errand, nobody walks through", () => {
  const life = make({ hooks: { reach: (from, to) => (from < 2) === (to < 2) } });
  run(life, 200, (people) => { assert.ok(people[0].x < 2 && people[1].x < 2 && people[2].x >= 2); });
  assert.ok(life.alerts().some((a) => a.code === "toilet"), "the toilet is behind the door and nobody says so");
});

test("what was saved comes back, and broken data does not break the hold", () => {
  const life = make(); run(life, 90); const again = make({ saved: JSON.parse(JSON.stringify(life.snapshot())) });
  assert.equal(again.meals(), life.meals()); assert.equal(again.garden().stage, life.garden().stage);
  const odd = make({ saved: { meals: "x", garden: { stage: "?", t: NaN }, needs: { rig: { food: null } } } }); run(odd, 5); assert.ok(odd.people().every((p) => Number.isFinite(p.x) && Number.isFinite(p.needs.food)));
});
