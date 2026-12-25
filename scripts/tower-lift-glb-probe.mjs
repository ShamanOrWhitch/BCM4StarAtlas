import { qaBrowser } from "../tools/qa-browser.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";

// Owner 14.12: lifts are T37 GLB models (ice, lava, wood) instead of the sprite wrapped on a box.
const { chromium } = createRequire(new URL("../tools/minisim-qa/package.json", import.meta.url))("playwright");
const target = new URL(process.argv[process.argv.indexOf("--url") + 1]);
target.searchParams.set("bcm_qa_tower_glb", "1");
const out = new URL("../.qa-artifacts/tower-lifts/", import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 960, height: 720 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto(target.href, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => typeof window.BCMTowerAPI?.beginAscent === "function");
  assert.equal(await page.evaluate(() => window.BCMTowerAPI.beginAscent({ seed: 12345, mode: "single" })), true);
  await page.waitForFunction(() => { const l = window.BCMTowerAPI.liftEvidence?.(); return l && l.total > 0 && l.loaded === l.total; }, null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(1500);
  const lifts = await page.evaluate(() => window.BCMTowerAPI.liftEvidence?.());
  console.log(JSON.stringify(lifts), JSON.stringify(errors).slice(0, 400));
  await page.screenshot({ path: fileURLToPath(new URL("tower.png", out)) });
  assert.ok(lifts && lifts.total > 0, "the tower has lifts");
  assert.equal(lifts.loaded, lifts.total, "every lift shows its GLB model");
  assert.ok(lifts.hazards.ice > 0 && lifts.hazards.lava > 0, "ice and lava lifts both appear");
  // Owner 14.12: a jet barrel adds two flame jumps after the normal double jump.
  await page.evaluate(() => window.BCMTowerAPI.jetEvidence(2));
  const jumps = [];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.down("Space"); await page.waitForTimeout(60); await page.keyboard.up("Space");
    await page.waitForTimeout(260);
    jumps.push(await page.evaluate(() => window.BCMTowerAPI.jetEvidence()));
  }
  console.log("jet", JSON.stringify(jumps.map((j) => [j.airJumpsUsed, j.jetCharges])));
  assert.equal(jumps.at(-1).jetCharges, 0, "both flame jumps were spent in the air");
  assert.ok(Math.max(...jumps.map((j) => j.airJumpsUsed)) >= 4, "ground jump, double jump and two flame jumps");
  await page.screenshot({ path: fileURLToPath(new URL("tower-jet.png", out)) });
  assert.deepEqual(errors, []);
  console.log("PASS Tower lifts are GLB models");
} finally { await browser.close(); }
