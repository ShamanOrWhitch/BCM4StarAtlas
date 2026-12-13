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
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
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
  assert.deepEqual(errors, []);
  console.log("PASS Tower lifts are GLB models");
} finally { await browser.close(); }
