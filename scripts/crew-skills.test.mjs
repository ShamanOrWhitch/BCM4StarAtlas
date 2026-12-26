// IDEA-160, step D4: the aptitudes and the character of the Crew NFT change the life in the hold and the work of the alarm party.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
const source = (f) => readFileSync(new URL("../mini-sim/assets/" + f, import.meta.url), "utf8");
const box = vm.createContext({ Math, Number, Object, Array, WeakMap });
vm.runInContext(source("js/hold-life.js"), box);
const L = box.BCMHoldLife, stations = { toilet: 5.4, table: -3.4, bed: 4.4, garden: 0.4, filter: 1.9 };
const plain = (v) => JSON.parse(JSON.stringify(v)), nft = (aptitudes, mind = {}) => ({ aptitudes, characteristics: mind });
const FULL = { toilet: 100, food: 100, rest: 100 };
const make = (crew, saved = {}, hooks = {}) => L.create({ crew, stations, saved: { needs: Object.fromEntries(crew.map((c) => [c.id, FULL])), garden: { stage: "growing" }, meals: 5, ...saved }, hooks: { random: () => 0.37, ...hooks } });
const until = (life, test, limit = 60) => { for (let t = 0; t < limit; t += 0.05) { life.step(0.05); if (test(life.people(), life)) return t; } return Infinity; };

test("one reader gives the same answer for the roster, our server, the browser wallet and a row of the menu", () => {
  const want = { skills: { Engineering: 2, Medical: 1 }, ocean: { openness: 6, conscientiousness: 41, extraversion: 84, agreeableness: 2, neuroticism: 12 } }, mind = want.ocean;
  const roster = { aptitudes: [{ name: "Engineering", xp: 50 }, { name: "Medical", xp: 25 }], characteristics: { ...mind, aptitudes: { Engineering: 50, Medical: 25 } } };
  const traits = [["Openness", "6"], ["Conscientiousness", "41"], ["Extraversion", "84"], ["Agreeableness", "2"], ["Neuroticism", "12"], ["Engineering", "major"], ["Medical", "minor"]].map(([trait, value]) => ({ trait, value }));
  const server = { traits, characteristics: { openness: null } }, browser = { aptitudes: { Engineering: "major", Medical: "minor" }, characteristics: mind };
  for (const [name, row] of Object.entries({ roster, server, browser, menu: { profession: ["Инженер"], characteristics: {}, traits: [], raw: server } })) assert.deepEqual(plain(L.readCrew(row)), want, name);
  for (const nothing of [null, undefined, {}, { aptitudes: "x", traits: [null], characteristics: 5 }]) assert.deepEqual(plain(L.readCrew(nothing).skills), {});
});

test("every Crew of the default roster has skills and a whole character", () => {
  for (const row of JSON.parse(source("crew-roster.json"))) {
    const got = plain(L.readCrew(row)); assert.equal(Object.keys(got.skills).length, row.aptitudes.length, row.name);
    assert.deepEqual(got.ocean, Object.fromEntries(Object.keys(got.ocean).map((k) => [k, row.characteristics[k]])), row.name);
  }
});

test("a major engineer mends a pipe twice as fast, a minor one and a half times", () => {
  const time = (aptitudes) => { const life = make([{ id: "a", x: 3.05, profile: nft(aptitudes) }]); life.hull([{ id: "h", x: 3, breach: 1 }]); return until(life, (p, l) => l.pipes().every((q) => q.broken === null)); };
  const none = time({}), minor = time({ Engineering: "minor" }), major = time({ Engineering: "major" });
  assert.ok(Math.abs(none / major - 2) < 0.15 && Math.abs(none / minor - 1.5) < 0.12, [none, minor, major].join(" "));
});

test("the work goes to the one who knows it, even when another stands nearer; without a free one anybody does it", () => {
  const crew = [{ id: "near", x: 3, profile: nft({ Medical: "major" }) }, { id: "far", x: -4, profile: nft({ Engineering: "major" }) }];
  const who = (hooks) => { const life = make(crew, {}, hooks); life.hull([{ id: "h", x: 3, breach: 1 }]); let id = null; until(life, (p) => (id = p.find((q) => q.doing === "mend")?.id)); return id; };
  assert.equal(who(), "far"); assert.equal(who({ busy: (id) => (id === "far" ? { x: -4 } : null) }), "near"); assert.equal(who({ reach: (from, to) => from > 0 || to < 0 }), "near");
});

test("Hospitality cooks the harvest: one more meal, once a harvest; nobody else cooks", () => {
  const cook = make([{ id: "a", x: -3, profile: nft({ Hospitality: "major" }) }], { raw: 1 });
  assert.ok(until(cook, (p, l) => !l.raw()) < 10); assert.equal(cook.meals(), 6); let again = false; until(cook, (p) => { again ||= p[0].doing === "cook"; }, 30); assert.equal(again, false);
  const other = make([{ id: "a", x: -3, profile: nft({ Flight: "major" }) }], { raw: 1 }); assert.equal(until(other, (p) => p[0].doing === "cook", 30), Infinity); assert.equal(other.snapshot().raw, 1);
});

test("a medic goes to the wounded one, follows and stops at good health; the unconscious and the healthy are left alone", () => {
  const run = (aptitudes, health) => {
    const w = { id: "player:0", x: -4, health }, given = []; const life = make([{ id: "a", x: 3, profile: nft(aptitudes) }], {}, { patients: () => [w], heal: (id, n) => { given.push(id); w.health = Math.min(100, w.health + n); } });
    until(life, (p) => { w.x = Math.min(2, w.x + 0.01); if (p[0].doing === "heal") assert.ok(Math.abs(p[0].x - w.x) < 0.75); }, 60); return { health: w.health, given: given.length };
  };
  assert.deepEqual(run({ Medical: "major" }, 40), { health: 90, given: 2 }); assert.equal(run({ Science: "major" }, 40).given, 0);
  assert.equal(run({ Medical: "major" }, 0).given, 0); assert.equal(run({ Medical: "major" }, 95).given, 0);
});

test("the character shows: the diligent work faster, the nervous tire sooner", () => {
  const mind = (o) => nft({}, { openness: 50, conscientiousness: 50, extraversion: 50, agreeableness: 50, neuroticism: 50, ...o });
  const wash = (o) => until(make([{ id: "a", x: 1.9, profile: mind(o) }], { water: { clean: 14, dirty: 0, bed: 0, filter: 10 } }), (p, l) => l.water().filter === 100);
  assert.ok(wash({ conscientiousness: 100 }) < wash({ conscientiousness: 0 }) - 1);
  const rest = (o) => { const life = make([{ id: "a", x: 0, profile: mind(o) }]); until(life, () => false, 30); return life.people()[0].needs.rest; };
  assert.ok(rest({ neuroticism: 100 }) < rest({ neuroticism: 0 }) - 2);
});

test("an hour with the real default Crew: nobody starves and no water is lost", () => {
  const rows = JSON.parse(source("crew-roster.json"));
  for (const from of [0, 20, 60]) {
    const life = L.create({ crew: rows.slice(from, from + 4).map((profile, i) => ({ id: "c" + i, x: i - 2, profile })), stations, hooks: { random: () => 0.37 } }); let hungry = 0;
    until(life, (people) => { if (people.some((p) => p.needs.food <= 0)) hungry += 0.05; }, 3600);
    const w = life.water(); assert.ok(Math.abs(w.clean + w.dirty + w.bed - L.WATER) < 1e-6); assert.ok(hungry < 60, "from " + from + ": starving for " + hungry.toFixed(0) + " s");
  }
});
