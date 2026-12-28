// IDEA-160 D5: Captain Irma Sol of Orbis is a Human woman who can command, picked by rule from the default Crew.
import "./lib/first-planet-sim.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const { pickCaptain, captainPerson } = await import("../mini-sim/first-planet/src/game/sphere/captain.ts");
const roster = JSON.parse(readFileSync(new URL("../mini-sim/assets/crew-roster.json", import.meta.url), "utf8"));
const row = (species, sex, skills, image = "x") => ({ species, sex, image, aptitudes: Object.entries(skills).map(([name, xp]) => ({ name, xp })) });

test("the captain commands, and of those who command she flies best", () => {
  const best = row("Human", "Female", { Command: 25, Flight: 50 });
  assert.equal(pickCaptain([row("Human", "Male", { Command: 50, Flight: 50 }), row("Ustur", "Female", { Command: 50 }), row("Human", "Female", { Flight: 50 }), row("Human", "Female", { Command: 25 }), best]), best);
  assert.equal(pickCaptain([row("Human", "Female", { Command: 50 }, "")]), undefined, "no card, no figure");
});
test("the shipped list has such a person, and a missing list is no failure", async () => {
  const one = pickCaptain(roster);
  assert.equal(one.species, "Human"); assert.equal(one.sex, "Female"); assert.ok(/cdn\.staratlas\.com\/crew\/v1\/\d+/.test(one.image));
  assert.equal(await captainPerson(), undefined);
});
