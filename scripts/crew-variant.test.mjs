// Owner 17.12 (P3, training hall): Punaab wear the body of their NFT's colour among the race's variants,
// not always the first. The table in crew-variant.ts is re-measured here from the GLBs themselves.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const { PUNAAB_BODIES, punaabBody, punaabLine } = await import("../mini-sim/first-planet/src/game/island/crew-variant.ts");
const mesh = new URL("../mini-sim/assets/mesh/", import.meta.url);
const scene = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");

// The same part roles crew-portrait.ts paints (crewPaletteRole).
const role = (n) => {
  n = n.toLowerCase();
  if (/eye|iris|visor|glow|light|mouth|nose|stripe|ridge|pattern|trim|seam/.test(n)) return null;
  if (/^(head(?:_|$)|helmet|face|lower_face|muzzle|neck|ear|fur|cheek_fur)/.test(n)) return "body";
  if (/boot|foot|paw|glove|belt|pouch|strap|armor|armour|plate/.test(n)) return "accent";
  if (/thigh|shin|knee|leg|hip|trouser|skirt/.test(n)) return "lower";
  if (/torso|chest|vest|sleeve|arm|elbow|hand|shoulder|coat|clothing|fabric|backpack/.test(n)) return "upper";
  return null;
};
function glb(file) {
  const b = readFileSync(new URL(file, mesh));
  const len = b.readUInt32LE(12);
  return { json: JSON.parse(b.subarray(20, 20 + len).toString()), bin: b.subarray(20 + len + 8) };
}
function measure(file) {
  const { json: j, bin } = glb(file);
  const acc = {};
  for (const node of j.nodes) {
    if (node.mesh == null) continue;
    const r = role(node.name || "");
    if (!r) continue;
    for (const p of j.meshes[node.mesh].primitives) {
      const a = j.accessors[p.attributes.COLOR_0];
      if (!a) continue;
      const bv = j.bufferViews[a.bufferView];
      const size = a.componentType === 5126 ? 4 : a.componentType === 5123 ? 2 : 1;
      const stride = bv.byteStride || size * (a.type === "VEC4" ? 4 : 3);
      const off = (bv.byteOffset || 0) + (a.byteOffset || 0);
      const s = (acc[r] ??= [0, 0, 0, 0]);
      for (let i = 0; i < a.count; i++) {
        const o = off + i * stride;
        for (let k = 0; k < 3; k++) s[k] += size === 4 ? bin.readFloatLE(o + 4 * k) : size === 2 ? bin.readUInt16LE(o + 2 * k) / 65535 : bin[o + k] / 255;
        s[3]++;
      }
    }
  }
  return Object.fromEntries(Object.entries(acc).map(([r, s]) => [r, [s[0] / s[3], s[1] / s[3], s[2] / s[3]]]));
}

test("every variant exists, carries the base body's limbs (the hall rig binds it) and its table colour", () => {
  for (const [line, list] of Object.entries(PUNAAB_BODIES)) {
    assert.ok(list.length >= 5, `${line}: several bodies, not one`);
    const names = (file) => new Set(glb(file).json.nodes.map((n) => (n.name || "").replace(/_\d+$/, "")));
    const base = names(list[0].file);
    for (const v of list) {
      assert.ok(existsSync(new URL(v.file, mesh)), v.file);
      const own = names(v.file);
      const limbs = ["leg_-1", "leg_1", "arm_-1", "arm_1", "hand_-1", "hand_1", "head"].filter((limb) => base.has(limb));
      assert.ok(limbs.length >= 5, `${line} base limbs: ${limbs}`);
      for (const limb of limbs) assert.ok(own.has(limb), `${v.file}: ${limb}`);
      const got = measure(v.file);
      for (const r of ["upper", "lower", "accent"]) {
        got[r].forEach((c, k) => assert.ok(Math.abs(c - v.look[r][k]) < 0.01, `${v.file} ${r}[${k}] table ${v.look[r][k]} vs file ${c.toFixed(3)}`));
      }
    }
  }
});

test("other races keep their own path; High is matched before plain punaab", () => {
  assert.equal(punaabBody("Human", { name: "Kestrel" }), null);
  assert.equal(punaabBody("Sogmian"), null);
  assert.equal(punaabLine("High Punaab"), "high");
  assert.equal(punaabLine("Profound Punaab"), "profound");
  assert.equal(punaabLine("Punaab"), "profound");
});

test("no card information → the base body (the jointed one keeps the best dance)", () => {
  assert.deepEqual(punaabBody("High Punaab"), { file: PUNAAB_BODIES.high[0].file, index: 0 });
  assert.equal(punaabBody("Profound Punaab", {}).index, 0);
});

test("the NFT's cloth colour picks the body of that colour", () => {
  const hex = (r, g, b) => (Math.round(r * 255) << 16) | (Math.round(g * 255) << 8) | Math.round(b * 255);
  // A red-coated High card → the red High body (1); a pale one → (5); a gold-coat dark-legged one → (3).
  assert.equal(punaabBody("High Punaab", { name: "x" }, { upper: hex(.44, .22, .18), accent: hex(.6, .34, .3) }).index, 1);
  assert.equal(punaabBody("High Punaab", { name: "x" }, { upper: hex(.5, .48, .4), lower: hex(.42, .46, .45) }).index, 5);
  assert.equal(punaabBody("High Punaab", { name: "x" }, { upper: hex(.47, .46, .3), lower: hex(.29, .27, .2) }).index, 3);
  // A pale Profound → (4); a gold-belted one → (5).
  assert.equal(punaabBody("Profound Punaab", { name: "x" }, { upper: hex(.48, .47, .43), lower: hex(.5, .48, .45) }).index, 4);
  assert.equal(punaabBody("Profound Punaab", { name: "x" }, { upper: hex(.41, .38, .31), accent: hex(.4, .33, .24) }).index, 5);
  // Only head colour known (no cloth) → no colour vote, the name decides.
  const noCloth = punaabBody("High Punaab", { name: "Aru" }, { body: 0xffffff });
  assert.equal(noCloth.index, punaabBody("High Punaab", { name: "Aru" }).index);
});

test("same card, same body; many cards wear several bodies, and tied colours split by name", () => {
  const names = Array.from({ length: 24 }, (_, i) => `Punaab #${1000 + i * 37}`);
  for (const line of ["High Punaab", "Profound Punaab"]) {
    const picks = names.map((name) => punaabBody(line, { name }).index);
    assert.deepEqual(picks, names.map((name) => punaabBody(line, { name: " " + name.toUpperCase() + " " }).index), "stable by name");
    assert.ok(new Set(picks).size >= 4, `${line}: ${new Set(picks).size} bodies for 24 cards`);
  }
  // Profound base, (2) and (3) share cloth colours: a grey card goes to one of those three, chosen by name.
  const grey = { upper: 0x575450, lower: 0x4f4d47, accent: 0x292b2e };
  const tied = new Set(names.map((name) => punaabBody("Profound Punaab", { name }, grey).index));
  assert.ok([...tied].every((i) => [0, 2, 3].includes(i)) && tied.size >= 2, [...tied].join(","));
});

test("the hall loads the picked body for the pilot and the rival, keeping the jointed base as fallback", () => {
  const load = scene.slice(scene.indexOf("async function loadIslandCrew"), scene.indexOf("async function loadRival"));
  assert.match(load, /punaabBody\(species, person, await nftPalette\(person\)\)/);
  assert.match(load, /variant\.index > 0/);
  assert.match(load, /_prototype_jointed\.glb/);
  assert.match(scene, /loadIslandCrew\(species, \(crewSelection\(\)\?\.players \|\| context\.players\)\?\.find/);
  assert.match(scene, /loadIslandCrew\(species, \(crewSelection\(\)\?\.players \|\| context\.players\)\?\.filter\(person => person\.species\)\[1\]\)/);
});
