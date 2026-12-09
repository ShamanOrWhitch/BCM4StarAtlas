// Owner 09.12.2026: "нам нужно собрать с сайта Star Atlas информацию по нашим кораблям количества команды … Calico
// дали неосознанно 3 члена экипажа", then "Да, как в Star Atlas". The crew seats of every ship in our catalogue are
// the ship's crewSlots in Star Atlas (Galaxy API snapshot of 09.12.2026 in scripts/fixtures/star-atlas-crew-slots.json):
// the same count, the same duties, the pilot first (the flight menu's P1). Ruch Prototype is not a Star Atlas ship.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");
const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json"));
const snapshot = JSON.parse(read("scripts/fixtures/star-atlas-crew-slots.json"));

/** Star Atlas crew slot type -> our crewPosts id (mini-sim.js CREW_POST_LABELS). */
const DUTY = {
  "Pilot": "pilot", "Navigator": "navigator", "Captain": "captain", "Engineering Officer": "engineer",
  "Weapons Operator": "weapons", "Medical Officer": "medical", "Security Officer": "security", "Rig Operator": "rig",
  "Operations Foreman": "operations", "Science Officer": "science", "Drone Operator": "drone", "Admiral": "admiral",
  "Commander": "commander", "Clerical Officer": "clerical", "Chef": "chef", "Janitor": "janitor", "Mixologist": "mixologist",
  "Hospitality Manager": "hospitality", "Recreation Manager": "recreation", "Retail Manager": "retail",
  "Cultural Manager": "cultural",
};
const tally = (posts) => posts.reduce((out, post) => ({ ...out, [post]: (out[post] || 0) + 1 }), {});

test("every catalogue ship has Star Atlas's crew seats: count and duties", () => {
  const wrong = [];
  for (const ship of catalog.families) {
    const sa = snapshot.ships[ship.id];
    assert.ok(ship.id in snapshot.ships, `${ship.id} is missing from the Star Atlas snapshot`);
    if (!sa) continue;
    const want = {};
    for (const [type, quantity] of sa.crewSlots) {
      assert.ok(DUTY[type], `Star Atlas duty "${type}" (${sa.name}) has no post id`);
      want[DUTY[type]] = (want[DUTY[type]] || 0) + quantity;
    }
    const have = tally(ship.crewPosts || []);
    if (JSON.stringify(Object.entries(have).sort()) !== JSON.stringify(Object.entries(want).sort())) {
      wrong.push(`${ship.name}: ours ${(ship.crewPosts || []).length} ${JSON.stringify(have)}, Star Atlas ${sa.name} ${Object.values(want).reduce((a, b) => a + b, 0)} ${JSON.stringify(want)}`);
    }
  }
  assert.deepEqual(wrong, [], "crew seats differ from Star Atlas");
});

test("Calico Evac seats seven: pilot, navigator, two medics, a rig operator, two weapons operators", () => {
  const evac = catalog.families.find((ship) => ship.id === "calico-evac");
  assert.deepEqual(tally(evac.crewPosts), { pilot: 1, navigator: 1, medical: 2, rig: 1, weapons: 2 });
});

test("the pilot sits first and the flight menu has a label for every duty", () => {
  const source = read("mini-sim/assets/js/mini-sim.js");
  const block = source.slice(source.indexOf("const CREW_POST_LABELS = {"), source.indexOf("};", source.indexOf("const CREW_POST_LABELS = {")));
  const labelled = new Set([...block.matchAll(/^\s*([a-z]+): \[/gm)].map((match) => match[1]));
  for (const ship of catalog.families) {
    assert.equal(ship.crewPosts[0], "pilot", `${ship.name} must start with a pilot`);
    for (const post of ship.crewPosts) assert.ok(labelled.has(post), `${ship.name}: no menu label for "${post}"`);
  }
});

test("a big crew does not draw one seat picker per seat in the flight menu", () => {
  const source = read("mini-sim/assets/js/mini-sim.js");
  assert.match(source, /const CREW_SEAT_CARDS = \d+;/, "no cap on the seat cards of the flight menu");
  assert.match(source, /data-crew-seat-rest/, "the seats past the cards are not summed up");
});
