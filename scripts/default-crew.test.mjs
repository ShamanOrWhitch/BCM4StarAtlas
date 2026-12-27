// IDEA-160, owner 26.12.2026: the default Crew is a snapshot of real NFTs, and it does not tell whose wallet it is.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, statSync } from "node:fs";
import vm from "node:vm";
import { crewRow, mergeRoster } from "../tools/crew-roster/refresh.mjs";

const file = (p) => new URL("../mini-sim/assets/" + p, import.meta.url), text = readFileSync(file("crew-roster.json"), "utf8"), rows = JSON.parse(text);
const number = (row) => /\/crew\/v1\/(\d+)_full\./.exec(row.image)[1];

test("every default Crew is a named NFT with its race, character and abilities", () => {
  assert.ok(rows.length >= 96); assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
  for (const r of rows) {
    assert.ok(r.name && !/^crew\b/i.test(r.name), r.id); assert.ok(["Ustur", "High Punaab", "Profound Punaab", "Sogmian", "Human", "Mierese"].includes(r.species), r.species);
    assert.equal(r.rarity, r.official.toLowerCase()); assert.ok(r.aptitudes.length); for (const k of ["o", "c", "e", "a", "n"]) assert.ok(r[k] >= 0 && r[k] <= 100);
  }
});

test("the snapshot names no wallet", () => {
  const mints = new Set(rows.map((r) => r.mint));
  for (const word of text.match(/\b[1-9A-HJ-NP-Za-km-z]{32,44}\b/g)) assert.ok(mints.has(word), "лишний адрес в снимке");
  assert.doesNotMatch(text, /кошел|wallet|owner/i);
});

test("each of them has a light local cutout, so the game does not need the CDN", () => {
  const list = JSON.parse(readFileSync(file("crew-cut/index.json"), "utf8")).map(String);
  for (const r of rows) { const n = number(r); assert.ok(list.includes(n), r.name); assert.ok(existsSync(file("crew-cut/" + n + ".webp")), n); assert.ok(statSync(file("crew-cut/" + n + ".webp")).size < 120000, n); }
});

test("a refresh keeps the places, adds the new and drops the sold", () => {
  const row = (id, name) => ({ id, name });
  assert.deepEqual(mergeRoster([row("a", 1), row("b", 1), row("c", 1)], [row("d", 2), row("c", 2), row("a", 2)]).map((r) => r.id + r.name), ["a2", "c2", "d2"]);
  const made = crewRow({ dasID: "x", name: "Crudzor Lexi Eko", species: "Mierese", sex: "Male", rarity: "Rare", imageUrl: "u", openness: 0.06, aptitudes: { Flight: "major", Science: "minor" } });
  assert.equal(made.family, "Lexi Eko"); assert.deepEqual(made.characteristics.aptitudes, { Flight: 50, Science: 25 }); assert.equal(made.source, "default");
});

test("crew-core takes the local cutout first, and leaves other people's Crew alone", async () => {
  const asked = [], window = { BCMMiniSimConfig: { crewRosterUrl: "https://site.test/p/assets/crew-roster.json?ver=1" } };
  const context = vm.createContext({ window, console, URL, Request, setTimeout, document: {}, fetch: async (u) => { asked.push(u); return { ok: true, json: async () => (/index/.test(u) ? [42] : [{ name: "A" }]) }; } });
  vm.runInContext(readFileSync(file("js/crew-core.js"), "utf8"), context);
  const C = window.BCMCrewCore, cdn = "https://cdn.staratlas.com/crew/v1/";
  assert.equal(await C.bundledCutoutUrl(cdn + "42_full.jpeg"), "https://site.test/p/assets/crew-cut/42.webp");
  assert.equal(await C.bundledCutoutUrl(cdn + "43_full.jpeg"), ""); assert.equal(await C.bundledCutoutUrl("https://else.test/42.png"), "");
  assert.equal(asked.length, 1, "the list is asked for once"); assert.equal((await C.defaultCrew())[0].name, "A");
});

test("the crew menu names professions, whatever shape the abilities come in", () => {
  const src = readFileSync(file("js/mini-sim.js"), "utf8"), from = src.indexOf("  const PROFESSION_LABELS"), to = src.indexOf("  function crewPersonName");
  assert.ok(from > 0 && to > from);
  const list = (value) => Array.from(vm.runInNewContext(src.slice(from, to) + ";professionList")(value));
  for (const r of rows) { const got = list(r); assert.equal(got.length, r.aptitudes.length, r.name + ": " + got); assert.ok(got.every((p) => /^[А-ЯЁа-яё]+$/.test(p)), r.name + ": " + got); }
  assert.deepEqual(list({ aptitudes: { Flight: "major", Science: "minor" } }), ["Пилот", "Учёный"]);
  assert.deepEqual(list({ traits: [{ trait: "Medical", value: "major" }, { trait: "Openness", value: "40" }] }), ["Медик"]);
});

test("the hold shows the chosen people, never two nameless models by turns", () => {
  const hold = readFileSync(file("js/hull-dive.js"), "utf8");
  assert.doesNotMatch(hold, /ja_victorn/); assert.match(hold, /holdCrew\?\.\(ship,chosen,played\)/);
  assert.match(readFileSync(file("js/calico-voyage-host.js"), "utf8"), /chosen\?\.find\(p=>p\?\.shipSeat===seat\)/); assert.match(hold, /BCMCrewCore\.defaultCrew\(\)/);
});

test("nobody chosen: the default Crew sits on the ship with its names and abilities, a choice comes first", async () => {
  const window = { BCMMiniSimConfig: { crewRosterUrl: "https://site.test/p/assets/crew-roster.json?ver=1" } };
  const context = vm.createContext({ window, console, URL, Request, setTimeout, document: {}, fetch: async () => ({ ok: true, json: async () => rows }) });
  for (const name of ["crew-core", "hold-life"]) vm.runInContext(readFileSync(file("js/" + name + ".js"), "utf8"), context);
  const C = window.BCMCrewCore; assert.equal(C.crewAboard("calico-evac"), null, "the list is on its way"); await C.defaultCrew();
  const aboard = C.crewAboard("calico-evac"); assert.equal(C.crewAboard("calico-evac"), aboard);
  for (const seat of [0, 3, 6]) { const p = aboard.players.find((q) => q.shipSeat === seat); assert.equal(p.name, rows[seat].name); assert.ok(Object.keys(window.BCMHoldLife.readCrew(p).skills).length, p.name); }
  // Seats left empty before the flight stay empty; a choice made for another ship does not count here.
  const mine = window.BCMMiniCrewSelection = { shipId: "calico-evac", players: [{ name: "Mine", shipSeat: 1 }] };
  assert.equal(C.crewAboard("calico-evac"), mine); assert.equal(C.crewAboard("other").players[1].name, rows[1].name);
});
