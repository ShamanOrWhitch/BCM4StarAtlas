#!/usr/bin/env node
// Probe (BUG-054, owner 30.11.2026: "всегда одни и те же gummy asteroid … пиратских секторов я не обнаружил"): arrive
// through the Warp's own arrival in a far empty sector (open space of its kind, rocks placed, no maze), near ONI CSS
// (the test asteroid), and in a sector with pirates (they come, shoot, and the pilot's straight shot hits them).
//   BCM_QA_BROWSER_CHANNEL=msedge MINISIM_QA_CHILD=scripts/sector-space-probe.mjs node scripts/minisim-standalone-qa.mjs
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const out = resolve(root, ".qa-artifacts/sector-space");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { errors: [], status: "FAIL" };
page.on("pageerror", (e) => report.errors.push(e.message));
const state = () => page.evaluate(() => ({
  space: window.BCMSectorSpace.current(),
  station: (() => { let v = false; window.BCMiniSimAPI.getRuntime().scene.traverse((n) => { if (n.name === "space-satellite" && n.visible) v = true; }); return v; })(),
  maze: document.querySelector(".bcm-mini-sim")?.classList.contains("bcm-warp-maze-active") || false,
  status: document.querySelector(".bcm-mini-sim-status")?.textContent || "",
}));
const arrive = async (x, y) => {
  await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival({ x: s.x, y: s.y, name: "probe " + s.x + "," + s.y }), { x, y });
  await page.waitForTimeout(5000);
};
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 40000 });
  await page.waitForTimeout(2000);
  // A far sector without pirates, and one with them.
  const picks = await page.evaluate(() => {
    const K = window.BCMSectorKinds, S = window.BCMSectorSpace, core = window.BCMSageMapCore;
    let calm = null, pirates = null;
    for (let x = -30; x <= 30 && !(calm && pirates); x += 1) for (let y = -30; y <= 30 && !(calm && pirates); y += 2) {
      if (core && (core.cssAt(x, y) || core.landmarkAt(x, y) || (core.loreAt && core.loreAt(x, y)))) continue;
      const info = K.at(x, y);
      if (info.maze) continue;
      const n = S.layout(info).pirates;
      if (!calm && !n && info.rocks.length) calm = { x, y, kind: info.kind };
      if (!pirates && n) pirates = { x, y, kind: info.kind, n };
    }
    return { calm, pirates };
  });
  report.picks = picks;
  await arrive(picks.calm.x, picks.calm.y);
  // The rocks are GLBs: on a slow runner they are still loading after five seconds (CI 8e136246: placed 0).
  await page.waitForFunction(() => (window.BCMSectorSpace.current()?.placed || 0) > 0, null, { timeout: 90000 }).catch(() => {});
  report.far = await state();
  await page.screenshot({ path: resolve(out, "01-far-" + picks.calm.kind + ".png") });
  await arrive(-38, 28);
  report.near = await state();
  // Pirates: a weak armed ship so they attack.
  await page.evaluate(() => window.BCMShipDamage.setShip({ id: "probe", size: "small", category: "Fighter" }));
  await arrive(picks.pirates.x, picks.pirates.y);
  const hullBefore = await page.evaluate(() => window.BCMShipDamage.effects().hull);
  // Headless frames are few: wait on the game's own frames (or the first hit), not on the clock.
  for (let i = 0; i < 90; i += 1) {
    await page.waitForTimeout(1000);
    const s = await page.evaluate((h0) => ({ f: window.BCMSectorSpace.current().frames, lost: h0 - window.BCMShipDamage.effects().hull }), hullBefore);
    if (s.lost > 0 || s.f > 900) break;
  }
  report.pirates = await state();
  report.hullLost = +(hullBefore - (await page.evaluate(() => window.BCMShipDamage.effects().hull))).toFixed(1);
  // Aim at the nearest pirate and fire the pilot's shot a few times.
  report.shots = await page.evaluate(async () => {
    const rt = window.BCMiniSimAPI.getRuntime();
    let hits = 0;
    for (let i = 0; i < 6; i += 1) {
      let best = null;
      rt.scene.traverse((n) => { if (n.name === "sector-pirate" && n.parent) { const d = n.position.distanceTo(rt.ship.position); if (!best || d < best.d) best = { n, d }; } });
      if (!best) break;
      // Turn the nose (-z) at the pirate: a look-at matrix points -z from the eye to the target.
      const m = new window.THREE.Matrix4().lookAt(rt.ship.position, best.n.position, new window.THREE.Vector3(0, 1, 0));
      rt.ship.quaternion.setFromRotationMatrix(m);
      const before = window.BCMSectorSpace.current().pirates;
      window.dispatchEvent(new CustomEvent("bcm:ship-gun", { detail: { power: 1, aim: { yaw: 0, pitch: 0 } } }));
      await new Promise((r) => setTimeout(r, 450));
      if (window.BCMSectorSpace.current().pirates < before) hits += 1;
    }
    return { hits, left: window.BCMSectorSpace.current().pirates };
  });
  await page.screenshot({ path: resolve(out, "02-pirates-" + picks.pirates.kind + ".png") });
  report.checks = {
    farIsOpenSpace: !!report.far.space && !report.far.maze && report.far.space.placed > 0,
    noOniStationFarAway: !report.far.station,
    // Since 0.16.86 the test asteroid has its near zone (graffiti boulders, owner 02.12.2026), not an open sector.
    nearIsTheTestAsteroid: report.near.maze && (!report.near.space || report.near.space.near === true),
    piratesCame: !!report.pirates.space && report.pirates.space.pirates > 0,
    piratesHurt: report.hullLost > 0,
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
