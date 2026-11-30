#!/usr/bin/env node
// Probe (IDEA-032, owner 30.11.2026: "Сначала посты в трюме"): in the hold the first crew member leaves the helm,
// walks to the shields post (the bubble must show round the ship outside), then to the gun and fires (the shot must
// leave the ship outside). The ship core must report who stands where.
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/hold-posts-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/hold-posts");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], console: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
page.on("console", (m) => { if (m.type() === "error") report.console.push(m.text().slice(0, 200)); });
const look = () => page.evaluate(() => {
  const D = window.BCMShipDamage;
  const scene = window.BCMiniSimAPI && window.BCMiniSimAPI.getRuntime ? window.BCMiniSimAPI.getRuntime().scene : null;
  const bubble = scene ? scene.getObjectByName("ship-shields") : null;
  let bolts = 0;
  if (scene) scene.traverse((n) => { if (n.name === "ship-gun-bolt") bolts += 1; });
  return {
    posts: { ...D.posts() },
    shields: +D.postPower("shields").toFixed(2),
    gun: +D.postPower("gun").toFixed(2),
    bubble: !!(bubble && bubble.visible),
    bolts,
    line: document.querySelector("#bcm-hull-dive [data-hull-posts]")?.textContent || "",
  };
});
/** Holds a key until the core says the post is manned (or gives up). */
async function walkTo(key, post) {
  await page.keyboard.down(key);
  let ok = false;
  for (let i = 0; i < 120 && !ok; i += 1) {
    await page.waitForTimeout(100);
    ok = (await look()).posts[post] >= 0;
  }
  await page.keyboard.up(key);
  return ok;
}

try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMHullDive && !!window.BCMShipDamage, null, { timeout: 40000 });
  await page.evaluate(() => { window.BCMShipDamage.reset(); window.BCMHullDive.open(() => {}); });
  await page.waitForTimeout(1200);
  report.start = await look();
  await page.keyboard.press("x");
  await page.waitForTimeout(400);
  report.reachedShields = await walkTo("d", "shields");
  await page.waitForTimeout(800);
  report.atShields = await look();
  await page.screenshot({ path: resolve(out, "01-shields.png") });
  report.reachedGun = await walkTo("a", "gun");
  await page.keyboard.press("Space");
  await page.waitForTimeout(80);
  report.atGun = await look();
  await page.screenshot({ path: resolve(out, "02-gun.png") });
  await page.evaluate(() => window.BCMHullDive.close && window.BCMHullDive.close());
  await page.waitForTimeout(500);
  report.after = await look();
  report.checks = {
    helmAtStart: report.start.posts.helm === 0,
    shieldsManned: report.reachedShields && report.atShields.shields > 0.9,
    bubbleOutside: report.atShields.bubble,
    gunManned: report.reachedGun && report.atGun.gun > 0.9,
    shotLeftTheShip: report.atGun.bolts > 0,
  };
  report.status = Object.values(report.checks).every(Boolean) && !report.errors.length ? "PASS" : "FAIL";
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
  if (report.status !== "PASS") process.exitCode = 1;
}
