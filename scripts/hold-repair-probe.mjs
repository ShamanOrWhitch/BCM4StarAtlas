#!/usr/bin/env node
// Probe (owner 30.11.2026, "Ремонт в трюме"): a hole in the nose and a dented stern, the hold opened, the first crew
// member (who starts in the nose) holds repair (F). The hole must be patched from inside, then the nose welded up.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/hold-repair-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-repair");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], console: [], steps: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") report.console.push(m.text().slice(0, 200)); });
const state = () => page.evaluate(() => ({
  hull: Math.round(window.BCMHullRepairState.hullPercent()),
  rooms: window.BCMHullRepairState.compartments.map((c) => ({ integrity: Math.round(c.integrity), hole: !!c.externalHole })),
  status: document.querySelector("#bcm-hull-dive [data-hull-status]")?.textContent || document.querySelector("#bcm-hull-dive")?.innerText.slice(0, 200) || "",
}));

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullRepairState && !!window.BCMHullDive, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    const s = window.BCMHullRepairState;
    s.compartments.forEach((c) => { c.integrity = 100; c.externalHole = false; c.waterLevel = 0; });
    s.compartments[0].integrity = 0; s.compartments[0].externalHole = true;
    s.compartments[2].integrity = 50;
    window.BCMHullDive.open(() => {});
  });
  await page.waitForTimeout(1500);
  report.steps.push({ at: "open", ...(await state()) });
  await page.screenshot({ path: resolve(out, "01-hole.png") });
  // The first crew member starts at the helm: release it (X), then repair.
  await page.keyboard.press("x");
  await page.waitForTimeout(400);
  await page.keyboard.down("f");
  // Headless frames are few and the hold caps a frame's step, so wait on the state, not on a fixed time.
  report.trace = [];
  let patchedAt = 0, weldedAt = 0;
  for (let i = 1; i <= 90 && !weldedAt; i += 1) {
    await page.waitForTimeout(1000);
    const c = await page.evaluate(() => { const c = window.BCMHullRepairState.compartments[0]; return { patch: Math.round((c.patch || 0) * 100), integrity: Math.round(c.integrity), hole: !!c.externalHole }; });
    report.trace.push(c);
    if (!c.hole && !patchedAt) {
      patchedAt = i;
      report.steps.push({ at: "patched after " + i + " s", ...(await state()) });
      await page.screenshot({ path: resolve(out, "02-patched.png") });
    }
    if (!c.hole && c.integrity >= 90) weldedAt = i;
  }
  await page.keyboard.up("f");
  report.steps.push({ at: "welded after " + weldedAt + " s", ...(await state()) });
  await page.screenshot({ path: resolve(out, "03-welded.png") });
  const a = report.steps[0], c = report.steps[report.steps.length - 1];
  const patched = a.rooms[0].hole && patchedAt > 0;
  const welded = weldedAt > 0;
  report.checks = { patched, welded, sternUntouched: c.rooms[2].integrity === 50 };
  report.status = patched && welded && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
