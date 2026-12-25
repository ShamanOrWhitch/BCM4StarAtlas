#!/usr/bin/env node
// Probe (owner 30.11.2026: Tower's controls dead after landing): open the hold with U, open the Warp map (the Warp
// closes screens that own the frame before its map); the hold's window must be gone from the page.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-close-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-close");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
const report = { errors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive, null, { timeout: 40000 });
  await page.waitForTimeout(1500);
  await page.keyboard.press("u");
  await page.waitForTimeout(1200);
  report.holdOpened = await page.evaluate(() => !!document.getElementById("bcm-hull-dive"));
  report.toggle = await page.evaluate(() => typeof window.BCMDeepSpaceWarpToggle === "function" ? (window.BCMDeepSpaceWarpToggle(), "toggled") : "no toggle");
  await page.waitForTimeout(1200);
  report.holdAfterMap = await page.evaluate(() => !!document.getElementById("bcm-hull-dive"));
  await page.screenshot({ path: resolve(out, "01-map.png") });
  report.status = report.holdOpened && !report.holdAfterMap && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
