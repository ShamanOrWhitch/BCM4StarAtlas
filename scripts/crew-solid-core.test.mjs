// IDEA-160 (owner 27.12.2026): one mechanism for the Crew of any wallet. Crew Core turns an NFT row into a 3D person by its card,
// race, body and suit; no names, no list of the owner's people.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import "../mini-sim/assets/js/crew-solid.js";

const read = (f) => readFileSync(new URL("../mini-sim/assets/js/" + f, import.meta.url), "utf8").replace(/\r\n/g, "\n"), core = read("crew-core.js"), engine = read("crew-solid.js");
function load(extra = {}) { const ctx = vm.createContext({ console, setTimeout, clearTimeout, URL, ...extra }); ctx.window = ctx; vm.runInContext(core, ctx); return ctx.BCMCrewCore; }
const card = "https://cdn.staratlas.com/crew/v1/1786_full.jpeg";

test("every way a wallet describes a Crew gives the same person", () => {
  const C = load(), plain = (o) => JSON.parse(JSON.stringify(o)), want = { number: "1786", species: "Sogmian", sex: "Female", suit: "655" };
  const chain = [{ trait_type: "species", value: "Sogmian" }, { trait_type: "sex", value: "Female" }, { trait_type: "Suit", value: 655 }];
  assert.deepEqual(plain(C.crewSolidSource({ name: "A", image: card, traits: chain.map((t) => ({ trait: t.trait_type, value: t.value })) })), want, "our server: words of the chain");
  assert.deepEqual(plain(C.crewSolidSource({ name: "B", species: "Sogmian", sex: "Female", image: card, traits: [], raw: { traits: chain } })), want, "a row of the menu");
  assert.deepEqual(plain(C.crewSolidSource({ name: "C", spec: "Sogmian", gender: "Female", image: card.replace("_full.jpeg", ".png?x=1"), attributes: chain })), want, "the chain itself");
  assert.equal(C.crewSolidSource({ species: "Human", image: card }).suit, "", "a wallet without the suit is no obstacle");
});

test("a picture that is no Crew card is refused at once, the view keeps the race model", async () => {
  const C = load();
  for (const crew of [null, { species: "Human", image: "" }, { species: "Human", image: "https://example.org/me.png" }, { image: card }]) await assert.rejects(C.crewSolid(crew));
  assert.equal(await C.prepareCrewSolids([{ species: "Human", image: "" }, null]).then((l) => l.join()), "false");
});

test("the skirt moves on the page as the engine means it", () => {
  const cut = (text, name) => { const i = text.indexOf("  function " + name + "("), j = text.indexOf("\n  }\n", i); assert.ok(i > 0 && j > i, name); return text.slice(i, j).replace(name, "drape"); };
  assert.equal(cut(core, "drapeCrewSolid"), cut(engine, "drape"));
});

test("a body is known by its outline when the wallet does not name the sex", () => {
  const { BODIES, recognise, sexOf, bodyFor } = globalThis.BCMCrewSolid, square = new Uint8ClampedArray(64 * 80 * 4).fill(255);
  assert.equal(recognise(square, 64, 80, "Human", "Male"), "human male"); assert.equal(recognise(square, 64, 80, "Ustur", "Body 2"), "ustur 2");
  for (const kind of Object.keys(BODIES)) {
    const digits = new RegExp(`"${kind}": "([0-9]{320})"`).exec(engine)[1], px = new Uint8ClampedArray(256 * 320 * 4), species = { ustur: "Ustur", human: "Human", sogmian: "Sogmian", mierese: "Mierese", high: "High Punaab", profound: "Profound Punaab" }[kind.split(" ")[0]];
    // A card with just this outline: every square filled from the left as far as its digit says.
    for (let y = 0; y < 320; y++) for (let x = 0; x < 256; x++) if ((x & 15) < Number(digits[(y >> 4) * 16 + (x >> 4)]) / 9 * 16) px[(y * 256 + x) * 4 + 3] = 255;
    assert.equal(recognise(px, 256, 320, species, ""), kind); assert.equal(bodyFor(species, sexOf(kind)), kind);
  }
});

test("figures kept in the browser are built anew when the engine changes", () => {
  const look = Number(/const SOLID_LOOK = (\d+);/.exec(core)[1]), hash = createHash("sha256").update(engine).digest("hex").slice(0, 12);
  // Changed crew-solid.js? If the figures look different now, raise SOLID_LOOK in crew-core.js. Then write the new pair here.
  assert.deepEqual([look, hash], [2, "c9b7b0fa987e"]);
});
