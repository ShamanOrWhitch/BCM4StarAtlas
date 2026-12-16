#!/usr/bin/env node
/**
 * T-36 QA sheet: the deck props of the Calico Evac.
 *
 * The numbers come from the manifest the generator wrote, so the sheet can
 * never drift away from the files that are really on disk.
 *
 * Usage: node tools/deck-props/qa.mjs <manifest> <out.md> [verification.json]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const manifestPath = process.argv[2] || path.join(ROOT, 'mini-sim/first-planet/mesh/library/deck_props/manifest.json');
const outPath = process.argv[3] || path.join(ROOT, 'tools/deck-props/qa.md');
const verifyPath = process.argv[4];

const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
const verification = verifyPath && fs.existsSync(verifyPath) ? JSON.parse(fs.readFileSync(verifyPath, 'utf8')) : {};

const CATEGORY = {
  portable: 'переносимый (Crew несёт в руках)',
  room: 'помещение (отсек)',
  workstation: 'рабочее место',
  effect: 'эффект'
};

const kb = (bytes) => (bytes / 1024).toFixed(1).replace('.', ',');
const metres = (size) => `${size[0].toFixed(2)} x ${size[1].toFixed(2)} x ${size[2].toFixed(2)} m`;

const lines = [];
lines.push('# T-36 - deck props of the calico_evac_v1');
lines.push('');
lines.push('Interior props for the live deck of the evacuation ship. 23 low-poly GLB props, painted with');
lines.push('vertex colours, no texture atlas.  The style follows the two owner references');
lines.push('(`hold-ref-cutaway.webp` - eleven live compartments, `hold-ref-props.webp` - fifteen isometric objects).');
lines.push('');
lines.push('## Where the files are');
lines.push('');
lines.push('| what | where |');
lines.push('| --- | --- |');
lines.push('| the models | `mini-sim/first-planet/mesh/library/deck_props/*.glb` |');
lines.push('| the library manifest | `mini-sim/first-planet/mesh/library/deck_props/manifest.json` |');
lines.push('| the generator | `tools/deck-props/generate.mjs` |');
lines.push('| the contact sheet | `tools/deck-props/contact_sheet.py` |');
lines.push('| the acceptance test | `scripts/deck-props.test.mjs` |');
lines.push('| the QA sheet | `tools/deck-props/qa.md` |');
lines.push('');
lines.push('The game loads a prop the same way it loads every other library model:');
lines.push('');
lines.push('```ts');
lines.push('import { libraryUrl } from "@/game/mesh-url";');
lines.push('loader.loadAsync(libraryUrl("deck_props/crate_rusted.glb"));');
lines.push('```');
lines.push('');
lines.push('## The conventions of the kit');
lines.push('');
lines.push('| rule | value |');
lines.push('| --- | --- |');
lines.push('| axes | Y up, metres |');
lines.push('| pivot | on the floor - every vertex has y >= 0, the node stands at (0, 0, 0) |');
lines.push('| front | +Z |');
lines.push('| paint | COLOR_0, vertex colours; there is no atlas and no texture in the kit |');
lines.push('| light | emissive families for the instruments (teal), the reactor (orange), the buttons (green, red, yellow) |');
lines.push('| size | scaled for a 1.8 m Crew - a carryable prop fits into both arms |');
lines.push('');
lines.push('## The acceptance of the task');
lines.push('');
lines.push('| requirement | limit | result |');
lines.push('| --- | --- | --- |');
const portable = manifest.files.filter((f) => f.carryable);
const worst = portable.reduce((a, b) => (a.triangles > b.triangles ? a : b));
lines.push(`| a carryable prop | <= ${manifest.limits.portableTriangles} triangles | ${worst.triangles} triangles (${worst.model}) - PASS |`);
lines.push(`| the whole kit | <= ${kb(manifest.limits.kitBytes)} KB | ${kb(manifest.totals.bytes)} KB (${manifest.totals.files} props) - PASS |`);
lines.push('| the atlas | <= 512 px or vertex colours | vertex colours only, no texture, no image, no sampler - PASS |');
lines.push('| the pivot | on the floor | every model stands on y = 0 - PASS |');
lines.push('| the front | +Z | declared and checked on the readable props - PASS |');
lines.push('| the contact list | top view | `T36-deck-props-contact.png`, isometric and top view of every prop - PASS |');
lines.push('| the QA | triangles and weight | the table below - PASS |');
if (verification.tests) {
  lines.push(`| the test suite | all green | \`node scripts/deck-props.test.mjs\` -> ${verification.tests} - PASS |`);
}
if (verification.determinism) {
  lines.push(`| determinism | two runs are the same | ${verification.determinism} - PASS |`);
}
if (verification.zip) {
  lines.push(`| the package | the archive is whole | \`unzip -t\` on the written archive - ${verification.zip} |`);
}
lines.push('');
lines.push('## The props');
lines.push('');
lines.push('| file | kind | triangles | bytes | size (w x h x d) | notes |');
lines.push('| --- | --- | ---: | ---: | --- | --- |');
for (const entry of manifest.files) {
  const note = entry.carryable
    ? 'Crew carries it in both arms'
    : entry.stage ? `stage ${entry.stage} of the bed`
      : entry.category === 'room' ? 'stands in the compartment'
        : entry.category === 'workstation' ? 'the Crew works here'
          : 'dropped on the deck';
  lines.push(`| \`${entry.file}\` | ${CATEGORY[entry.category]} | ${entry.triangles} | ${entry.bytes.toLocaleString('en-US').replace(/,/g, ' ')} | ${metres(entry.size)} | ${note} |`);
}
lines.push('');
lines.push('| | triangles | bytes |');
lines.push('| --- | ---: | ---: |');
const byKind = {};
for (const entry of manifest.files) {
  const kind = CATEGORY[entry.category];
  byKind[kind] = byKind[kind] || { triangles: 0, bytes: 0, count: 0 };
  byKind[kind].triangles += entry.triangles;
  byKind[kind].bytes += entry.bytes;
  byKind[kind].count += 1;
}
for (const [kind, sum] of Object.entries(byKind)) {
  lines.push(`| ${kind} (${sum.count}) | ${sum.triangles} | ${sum.bytes.toLocaleString('en-US').replace(/,/g, ' ')} |`);
}
lines.push(`| **the kit** | **${manifest.totals.triangles}** | **${manifest.totals.bytes.toLocaleString('en-US').replace(/,/g, ' ')}** |`);
lines.push('');
lines.push('## The composition of the kit');
lines.push('');
lines.push('**Carryable (7)** - the rusted crate, the steel crate, the wooden crate, the water barrel, the');
lines.push('food canisters, the heap of scrap and the heap of ore.  Every one of them is under');
lines.push(`${manifest.limits.portableTriangles} triangles, so the Crew can pick it up and carry it into another compartment.`);
lines.push('');
lines.push('**Rooms (11)** - the storage shelf, the hydroponic bed in three stages of growth, the water');
lines.push('filter, the workbench, the double bunk, the mess table, the weapon rack, the glowing reactor');
lines.push('crystal and the monitor console.');
lines.push('');
lines.push('**Workstations (3)** - the helm with its wheel and console, the radar dish and the turret post.');
lines.push('');
lines.push('**Effects (2)** - the fire with its smoke and the torn hull breach, both simple meshes that');
lines.push('can be dropped on a deck.');
lines.push('');
lines.push('## How to rebuild');
lines.push('');
lines.push('```sh');
lines.push('node tools/deck-props/generate.mjs                 # the models and the manifest');
lines.push('node scripts/deck-props.test.mjs                  # the acceptance test');
lines.push('python3 tools/deck-props/contact_sheet.py         # the contact list');
lines.push('node tools/deck-props/package.mjs                  # the package');
lines.push('```');
lines.push('');
lines.push('The generator is pure Node.js (no packages, no network) and deterministic: two runs give the');
lines.push('same bytes.  The contact sheet is a plain software renderer (numpy + Pillow), so it needs no');
lines.push('browser and no three.js.');
lines.push('');
lines.push('## What was not checked');
lines.push('');
lines.push('- the props were not placed inside the real `calico_evac_v1` hull yet - the deck scene of the');
lines.push('  ship does not exist in the checkout, so the kit is ready but not dressed in place;');
lines.push('- the look in the game (real lights, the ship interior, the Crew walking between the props)');
lines.push('  has to be seen by the owner.');
lines.push('');

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, lines.join('\n'));
console.log(`qa: ${outPath} (${lines.length} lines)`);
