#!/usr/bin/env node
// Probe (owner 30.11.2026: "ставь нормальные текстуры, а не подсветки … листы для оформления трюмов разных
// кораблей"): the hold opened in each of the six kits (?bcm_hold_kit=), its window shot up close; every post and
// system must stand as a picture of the kit and the old box placeholders must be gone.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/hold-kits-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-kits");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { errors: [], kits: {}, status: "FAIL" };
const ROLES = ["helm", "radar", "gun", "shields", "pump", "life", "engine"];
try {
  for (const kit of ["general", "fighter", "cargo", "science", "alien", "stealth"]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    // The plain hold of the other ships, mended by the player alone; Calico has its own window and its own Crew.
    await page.addInitScript(() => Object.defineProperty(window, "BCMCalicoCockpitHold", { get: () => null, set() {} }));
    page.on("pageerror", (e) => report.errors.push(kit + ": " + e.message));
    const plateResponses = new Set();
    page.on("response", (response) => {
      const path = new URL(response.url()).pathname;
      if (response.ok() && path.includes("/hold-kits/plates/")) plateResponses.add(path.split("/hold-kits/plates/")[1]);
    });
    await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1&bcm_hold_kit=" + kit, { waitUntil: "domcontentloaded", timeout: 60000 });
    await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
    await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
    await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive && !!window.BCMHoldKits, null, { timeout: 40000 });
    await page.waitForTimeout(1500);
    await page.evaluate(() => {
      const D = window.BCMShipDamage; D.reset();
    D.setPartySource?.(null);
      D.part("engine").condition = 25; // a broken engine shows on its picture
      if (window.BCMDialogue) { window.BCMDialogue.hideOperator && window.BCMDialogue.hideOperator(); window.BCMDialogue.hideControls && window.BCMDialogue.hideControls(); }
    });
    await page.keyboard.press("u");
    await page.waitForFunction(() => !!document.getElementById("bcm-hull-dive") && document.querySelector(".bcm-mini-sim")?.classList.contains("bcm-hull-interior-active"));
    await page.waitForFunction(() => Object.keys(window.BCMHullDive.kit().plates || {}).length === 3, null, {timeout: 15000});
    await page.waitForTimeout(2500);
    await page.evaluate(() => { if (window.BCMDialogue) { window.BCMDialogue.hideOperator && window.BCMDialogue.hideOperator(); window.BCMDialogue.hideControls && window.BCMDialogue.hideControls(); } });
    await page.waitForTimeout(400);
    const k = await page.evaluate(() => window.BCMHullDive.kit());
    const box = await page.locator("#bcm-hull-dive canvas").first().boundingBox();
    // The picture is evidence for people, not a check: CI's software GL sometimes never settles a frame (run 48214243522).
    if (box) await page.screenshot({ path: resolve(out, "hold-" + kit + ".png"), clip: box, timeout: 30000 })
      .catch((e) => console.log("screenshot skipped:", kit, String(e.message).split("\n")[0]));
    const dir = kit === "general" ? "common" : kit;
    const allPlates = ["floor", "wall", "trim"].every(r => k.plates[r] === "hold-plate:" + kit + "/" + r && plateResponses.has(dir + "/" + r + ".png"));
    report.kits[kit] = { ...k, allPlates, plateResponses: [...plateResponses], allPosts: ROLES.every((r) => k.sprites.includes(r)), boxesGone: k.hiddenBoxes > 5 };
    await page.keyboard.press("u");
    await page.waitForFunction(() => !document.getElementById("bcm-hull-dive"));
    await page.close();
  }
  report.status = Object.values(report.kits).every((k) => k.allPosts && k.boxesGone && k.allPlates) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
