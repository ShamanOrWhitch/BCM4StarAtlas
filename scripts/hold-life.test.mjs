// IDEA-157, step 1. Owner 26.12.2026: "у нас никто не ходит по кораблю … нам нужно какие-то грядки, чтобы они рабочими были … куда в туалет ходят".
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const box = vm.createContext({ Math, Number, Object, Array, WeakMap });
vm.runInContext(readFileSync(new URL("../mini-sim/assets/js/hold-life.js", import.meta.url), "utf8"), box);
const L = box.BCMHoldLife, stations = { toilet: 5.4, table: -3.4, bed: 4.4, garden: 0.4, filter: 1.9 };
const crew = [{ id: "navigator", x: -4.4 }, { id: "medical", x: -1 }, { id: "rig", x: 2.6 }];
const make = (o = {}) => L.create({ crew, stations, ...o, hooks: { random: () => 0.37, ...o.hooks } });
const run = (life, s, each) => { for (let i = 0; i < s * 20; i += 1) { life.step(0.05); each?.(life.people(), i / 20); } };

test("in five quiet minutes everybody eats, sleeps and goes to the toilet, and does it at the right place", () => {
  const life = make(), did = {}, place = { toilet: "toilet", food: "table", rest: "bed", plant: "garden", water: "garden", harvest: "garden", clean: "filter", unclog: "toilet" };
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

// Step 2: the water goes round.
const sum = (w) => w.clean + w.dirty + w.bed;
test("no water is made or lost in an hour, the filter gets washed and nobody is left without a flush", () => {
  const life = make(), did = new Set(); let low = Infinity, dry = 0;
  run(life, 3600, (people) => { const w = life.water(); assert.ok(Math.abs(sum(w) - L.WATER) < 1e-6 && w.clean > -1e-6 && w.dirty > -1e-6, JSON.stringify(w)); low = Math.min(low, w.filter); if (w.clean < L.FLUSH) dry += 0.05; people.forEach((p) => did.add(p.doing)); });
  assert.ok(did.has("clean") && low < 40, "the filter never got dirty: " + low); assert.ok(dry < 60, "dry for " + dry.toFixed(0) + " s");
});

test("the toilet turns clean water into dirty, and the reclaimer turns it back", () => {
  const needs = { rig: { toilet: 5, food: 100, rest: 100 } }, one = [{ id: "rig", x: 5 }]; let on = false;
  const life = make({ crew: one, saved: { needs, garden: { stage: "ripe" } }, hooks: { power: () => on } });
  run(life, 9); assert.equal(life.water().dirty, L.FLUSH); assert.equal(life.water().running, false);
  on = true; run(life, 1); assert.equal(life.water().running, true); run(life, L.FLUSH * L.RECLAIM); assert.ok(life.water().dirty < 0.01);
});

test("without power the water runs out: the toilet and the bed stop and the ship says why; power brings them back", () => {
  let on = false; const life = make({ hooks: { power: () => on } });
  run(life, 900); assert.ok(life.water().clean < L.FLUSH); assert.ok(life.alerts().some((a) => a.code === "water")); assert.ok(life.people().some((p) => p.needs.toilet <= 0));
  on = true; run(life, 200); assert.ok(!life.alerts().some((a) => a.code === "water" || a.code === "toilet"), JSON.stringify(life.alerts()));
});

test("the water is saved; an old save starts with full tanks and a broken one keeps the total", () => {
  const life = make(); run(life, 100); const again = make({ saved: JSON.parse(JSON.stringify(life.snapshot())) }).water(), was = life.water();
  for (const k of ["clean", "dirty", "bed", "filter"]) assert.ok(Math.abs(again[k] - was[k]) < 1e-9, k);
  assert.equal(make({ saved: { meals: 3 } }).water().clean, L.WATER);
  for (const water of [{ dirty: 999, filter: "x" }, { clean: NaN, dirty: -4, bed: 50 }]) assert.ok(Math.abs(sum(make({ saved: { water } }).water()) - L.WATER) < 1e-9);
});

// Step 3: the pipes. A hole in the hull over a pipe breaks it; the water is on the floor, not gone.
const all = (life) => sum(life.water()) + life.pipes().reduce((n, q) => n + q.spill, 0), hole = (id, x, breach = 1) => ({ id, x, breach });
const broken = (life) => [...life.pipes()].filter((q) => q.broken !== null).map((q) => q.id);
test("a hole breaks one pipe over it, once; the Crew mends it and mops the water up", () => {
  const life = make(); run(life, 5); life.hull([hole("stern-low", 4.1)]); life.hull([hole("stern-low", 4.1)]); assert.deepEqual(broken(life), ["clean-toilet"]);
  assert.ok(life.alerts().some((a) => a.code === "leak" && a.x === 4.1)); let spilt = 0, by = new Set();
  run(life, 60, (people) => { spilt = Math.max(spilt, life.pipes()[0].spill); assert.ok(Math.abs(all(life) - L.WATER) < 1e-6); for (const p of people) if (p.doing === "mend") { by.add(p.id); assert.ok(Math.abs(p.x - 4.1) < 0.05); } });
  assert.ok(spilt > 0.3, "nothing ran out: " + spilt); assert.equal(by.size, 1); assert.equal(broken(life).length, 0); assert.equal(life.pipes()[0].spill, 0);
  life.hull([hole("stern-low", 4.1)]); assert.equal(broken(life).length, 0, "the same hole broke the pipe twice"); life.hull([hole("stern-low", 4.1, 0)]); life.hull([hole("stern-low", 4.1)]); assert.equal(broken(life).length, 1);
});

test("the nose has no water pipe; two holes over one place break the clean and the dirty one", () => {
  const life = make(); life.hull([hole("nose-low", -4.1)]); assert.equal(broken(life).length, 0);
  life.hull([hole("stern-low", 4.1), hole("stern-high", 4.1)]); assert.deepEqual(broken(life), ["clean-toilet", "waste-toilet"]);
});

test("while nobody can come, a broken pipe leaves the toilet without water and empties the clean tank; the player mends it", () => {
  const life = make({ hooks: { busy: () => ({ x: -5 }) } }); life.hull([hole("stern-low", 4.1)]); run(life, 200);
  assert.ok(life.water().clean < 0.01 && Math.abs(all(life) - L.WATER) < 1e-6); assert.equal(life.mendAt(-3, 1), null);
  let done = 0; for (let i = 0; i < 200 && done < 1; i += 1) done = life.mendAt(4.4, 0.05); assert.equal(done, 1); assert.equal(broken(life).length, 0); assert.ok(Math.abs(sum(life.water()) - L.WATER) < 1e-6);
});

test("a broken pipe is saved with the water under it, and broken data keeps the total", () => {
  const life = make({ hooks: { busy: () => ({ x: -5 }) } }); life.hull([hole("stern-low", 4.1)]); run(life, 20); const was = life.pipes()[0];
  const again = make({ saved: JSON.parse(JSON.stringify(life.snapshot())) }); assert.equal(again.pipes()[0].broken, 4.1); assert.ok(Math.abs(again.pipes()[0].spill - was.spill) < 1e-9); assert.ok(Math.abs(all(again) - L.WATER) < 1e-9);
  again.hull([hole("stern-low", 4.1)]); assert.equal(broken(again).length, 1, "the old hole broke a second pipe");
  const odd = make({ saved: { water: { dirty: 9, bed: 2 }, holes: "x", pipes: { "clean-toilet": { broken: 99, spill: 50 }, "waste-garden": { broken: "x" }, "waste-toilet": { broken: 0, spill: NaN } } } }); assert.ok(Math.abs(all(odd) - L.WATER) < 1e-9); run(odd, 60); assert.ok(Math.abs(all(odd) - L.WATER) < 1e-6);
});

test("every unit that is used goes through its pipe", () => {
  const life = make(); run(life, 300); const sent = Object.fromEntries(life.pipes().map((q) => [q.id, q.sent])); for (const id in sent) assert.ok(sent[id] > 1, id + " " + sent[id]);
  assert.ok(Math.abs(sent["clean-toilet"] - sent["waste-toilet"]) < 1e-9); assert.ok(sent["waste-garden"] <= sent["clean-garden"] + 1e-9);
});

// Step 4: the toilet clogs, and every trouble has its words.
test("the toilet clogs after so many flushes; nobody uses it until the Crew has cleared it", () => {
  const life = make({ saved: { toilet: { uses: L.CLOG_AT } } }); let cleared = 0; assert.equal(life.toilet().clogged, true); assert.ok(life.alerts().some((a) => a.code === "clog" && a.x === stations.toilet));
  run(life, 60, (people) => { if (life.toilet().clogged) assert.ok(people.every((p) => p.doing !== "toilet")); cleared += people.some((p) => p.doing === "unclog") ? 0.05 : 0; });
  assert.ok(Math.abs(cleared - L.WORK.unclog) < 0.3, "cleared for " + cleared); assert.equal(life.toilet().clogged, false); assert.ok(!life.alerts().some((a) => a.code === "clog"));
  const long = make(); let clogs = 0, was = false; run(long, 3600, () => { const now = long.toilet().clogged; if (now && !was) clogs += 1; was = now; }); assert.ok(clogs >= 2 && clogs < 15, "clogs in an hour: " + clogs);
});

test("the player clears it by hand, and the count is saved", () => {
  const life = make({ saved: { toilet: { uses: L.CLOG_AT } }, hooks: { busy: () => ({ x: -5 }) } }); assert.equal(life.unclogAt(0, 1), null);
  assert.equal(make({ saved: JSON.parse(JSON.stringify(life.snapshot())) }).toilet().clogged, true);
  let done = 0; for (let i = 0; i < 200 && done < 1; i += 1) done = life.unclogAt(stations.toilet, 0.05); assert.equal(done, 1); assert.equal(life.toilet().uses, 0); assert.equal(life.unclogAt(stations.toilet, 1), null);
  assert.equal(make({ saved: { toilet: { uses: "x" } } }).toilet().uses, 0);
});

test("one list of alarms: the ship first, then the life, each with words and a place", () => {
  const life = make({ hooks: { busy: () => ({ x: -5 }) }, saved: { toilet: { uses: L.CLOG_AT }, meals: 0, garden: { stage: "ripe" }, needs: { rig: { food: 0, toilet: 0, rest: 0 } } } });
  life.hull([hole("stern-low", 4.1), hole("stern-high", 4.1)]); run(life, 200);
  const rows = L.alarms({ life: life.alerts(), ship: [{ code: "breach", room: 2, part: "stern-low", x: 4.1 }, { code: "go", room: 0, x: 0 }, { code: "ok", room: 1, x: 0 }, { code: "water", room: 1, x: 0 }] });
  assert.deepEqual([...rows].map((r) => r.code), ["breach", "flood", "leak", "leak", "clog", "hunger", "water", "toilet", "tired"]); assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  assert.equal(rows.find((r) => r.code === "hunger").why, "урожай пора собрать"); assert.equal(rows.find((r) => r.code === "water").why, "уходит через трубу");
  for (const english of [false, true]) for (const r of L.alarms({ life: life.alerts(), english })) { assert.ok(Number.isFinite(r.x)); assert.equal(/[а-яё]/i.test(r.title + r.why), !english, r.title); }
});

// Owner 27.12.2026: "персонажи все начали двигаться, они просто упираются в одно и то же дело … эта точка их просто не отпускает на следующие точки".
const six = [0, 1, 2, 3, 4, 5].map((i) => ({ id: "c" + i, x: -5 + i * 2 })), ship = { ...stations, ...L.dutyPlaces((id) => ({ engine: 4.45, gun: 0.15, radar: -2.9, shields: 1.35, life: 2.9 })[id]) };
const dice = (seed = 7) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const minds = (o) => ({ characteristics: { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, neuroticism: 50, ...o } });
const share = (life, s) => { const n = {}; run(life, s, (people) => { for (const p of people) { (n[p.id] ||= {})[p.doing] = (n[p.id][p.doing] || 0) + 0.05; } }); return n; };

test("a queue that cannot move does not hold the Crew: the filter is washed, nobody stands three in one point", () => {
  for (const saved of [{ water: { clean: 0, dirty: 14, bed: 0, filter: 0 } }, { toilet: { uses: L.CLOG_AT } }, null]) {
    const needs = Object.fromEntries(six.map((c) => [c.id, { toilet: 15, food: 80, rest: 80 }])), life = make({ crew: six, stations: ship, saved: { needs, ...saved }, hooks: { random: dice() } }); let pile = 0, cleared = false;
    run(life, 600, (people) => { cleared ||= !life.toilet().clogged; const still = people.filter((p) => !p.moving); if (still.some((p) => still.filter((o) => Math.abs(o.x - p.x) < 0.25).length > 2)) pile += 0.05; });
    assert.ok(pile < 15, "a pile for " + pile.toFixed(0) + " s"); assert.ok(life.water().filter > 0); assert.ok(cleared);
  }
});
test("the round of the ship: every machine is looked after again and again, by one at a time, and most of the Crew has work", () => {
  const done = {}, life = make({ crew: six, stations: ship, hooks: { random: dice(), onDuty: (kind) => { done[kind] = (done[kind] || 0) + 1; } } }); let idle = 0, all = 0;
  run(life, 900, (people) => { for (const k of Object.keys(L.DUTIES)) assert.ok(people.filter((p) => p.doing === k).length <= 1, k); idle += people.filter((p) => p.doing === "idle").length; all += people.length; });
  for (const k of Object.keys(L.DUTIES)) assert.ok(done[k] >= 5, k + " " + done[k]); assert.ok(idle / all < 0.3, "idle " + idle / all); assert.ok(life.duties().every((q) => q.left > 0));
});
test("the work teaches: the one who does it gets faster, and the experience is saved", () => {
  const life = make({ crew: six, stations: ship, hooks: { random: dice() } }); run(life, 1500); const saved = JSON.parse(JSON.stringify(life.snapshot())), sum = Object.values(saved.xp.c0).reduce((a, b) => a + b, 0); assert.ok(sum > 5);
  const next = make({ crew: six, stations: ship, saved, hooks: { random: dice() } }); assert.deepEqual(JSON.parse(JSON.stringify(next.snapshot().xp)), saved.xp); let best = 1; run(next, 300, (people) => { for (const p of people) best = Math.max(best, p.faster); }); assert.ok(best > 1.1 && best <= 3, best);
  assert.doesNotThrow(() => run(make({ crew: six, stations: ship, saved: { xp: { c0: { Medical: "x", Science: -5 }, c1: 7 }, duties: { fuel: "x" } } }), 5));
});
test("the character of the NFT decides what they do: all five of OCEAN", () => {
  const day = (o, s = 1800) => { const life = make({ crew: six.map((c, i) => ({ ...c, profile: minds(i ? {} : o) })), stations: ship, hooks: { random: dice(11) } }), n = share(life, s).c0; return { ...n, works: Object.values(life.snapshot().xp.c0 || {}).reduce((a, b) => a + b, 0) }; };
  assert.ok(day({ conscientiousness: 95 }).works > day({ conscientiousness: 5 }).works * 2, "the dutiful one does more");
  assert.ok(day({ extraversion: 95 }).chat > 30); assert.equal(day({ extraversion: 5 }).chat, undefined);
  assert.ok(day({ agreeableness: 95 }).help > 30); assert.equal(day({ agreeableness: 5 }).help, undefined);
  assert.ok(day({ neuroticism: 95 }).check > 30); assert.equal(day({ neuroticism: 5 }).check, undefined);
  const spread = (o) => { const n = day(o, 2400), t = Object.keys(L.DUTIES).map((k) => n[k] || 0).sort((a, b) => b - a); return (t[0] + t[1] + t[2]) / t.reduce((a, b) => a + b, 0); };
  assert.ok(spread({ openness: 5 }) > spread({ openness: 95 }) + 0.05, "the curious one tries everything");
});
