// IDEA-160 D5: both Tower pilots are 3D figures made from their NFT pictures. They walk, jump and hang on a real slab.
import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const target = new URL(process.argv[process.argv.indexOf("--url") + 1]);
target.searchParams.set("bcm_qa_tower_glb", "1");
const out = new URL("../.qa-artifacts/tower-crew-solid/", import.meta.url);
await mkdir(out, { recursive: true });
const roster = JSON.parse(await readFile(new URL("../mini-sim/assets/crew-roster.json", import.meta.url), "utf8"));
const crew = [roster.find((p) => p.species === "Human"), roster.find((p) => p.species === "Profound Punaab")];
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1120, height: 680 } });
  page.setDefaultTimeout(120000);
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (m) => { if (/Tower Crew stays flat/.test(m.text())) errors.push(m.text()); });
  // The figures come from the game's own copies of the pictures, no outside site is asked.
  await page.route("**/*", (r) => new URL(r.request().url()).origin === target.origin ? r.continue() : r.abort());
  const shot = (name) => page.screenshot({ path: fileURLToPath(new URL(name + ".png", out)) });
  const look = (stage) => page.evaluate((s) => window.BCMTowerAPI.crewEvidence(s), stage);
  await page.goto(target.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMTowerAPI?.crewEvidence === "function");
  await page.evaluate((players) => {
    window.BCMMiniCrewSelection = { ...window.BCMMiniCrewSelection, players };
    window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "multi" });
  }, crew);
  await page.waitForFunction(() => window.BCMTowerAPI.crewEvidence().every((p) => p.solid));
  await page.waitForTimeout(700);
  const start = await look();
  console.log(JSON.stringify(start)); await shot("stand");
  assert.deepEqual(start.map((p) => p.card), crew.map((p) => p.image.match(/v1\/(\d+)/)[1]));
  assert.ok(start.every((p) => !p.flat), "no flat double behind the figure");
  assert.ok(start[0].height > 1.8 && start[0].height < 2.6 && start[1].height < start[0].height * 0.75, "a Punaab is about half a human");
  assert.ok(start.every((p) => Math.abs(p.feet) < 0.25), "the soles stand on the slab");
  for (const [key, way] of [["KeyD", 1], ["KeyA", -1]]) {
    await page.keyboard.down(key);
    await page.waitForFunction((w) => { const p = window.BCMTowerAPI.crewEvidence()[0]; return p.grounded && p.turn * w > 0.7 && Math.abs(p.knee) > 0.1; }, way);
    await shot("walk" + way);
    await page.keyboard.up(key);
  }
  for (const [key, way] of [["KeyD", 1], ["KeyA", -1]]) {
    await page.keyboard.down(key);
    assert.ok(await look(way), "a slab with a free edge");
    await page.waitForFunction(() => window.BCMTowerAPI.crewEvidence()[0].hang, null, { timeout: 15000 });
    await page.keyboard.up(key);
    await page.waitForTimeout(400);
    const [hang] = await look();
    console.log(JSON.stringify(hang)); await shot("hang" + way);
    assert.ok(hang.hang && hang.solid && !hang.flat);
    for (const [along, up] of hang.wrists) assert.ok(Math.hypot(along, up) < 0.2, "the wrists are on the lip: " + [along, up]);
    await page.keyboard.press("KeyS"); await page.waitForTimeout(500);
  }
  assert.deepEqual(errors, []);
  console.log("tower crew solid: ok");
} finally {
  await browser.close();
}
