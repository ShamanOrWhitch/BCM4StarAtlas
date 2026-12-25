#!/usr/bin/env node
// Owner 14.12: does open space fill up with asteroids/objects if a pilot stays a long REAL time?
// Arrive in a sector, idle for SOAK_MIN real minutes, sample every minute, then fly forward and measure.
//   BCM_QA_BROWSER_CHANNEL=brave SOAK_MIN=30 MINISIM_QA_CHILD=scripts/space-soak-probe.mjs node scripts/minisim-standalone-qa.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1];
const minutes = Number(process.env.SOAK_MIN || 30);
const out = resolve(root, ".qa-artifacts/space-soak");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
const report = { minutes, errors: [], sectors: [] };
page.on("pageerror", (e) => report.errors.push(e.message));
// The bots' emulated gamepad: a standard pad injected as navigator.getGamepads.
await page.addInitScript(() => {
  const pad = { id: "QA pad", index: 0, connected: true, mapping: "standard", timestamp: 0,
    axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })) };
  window.__soakPad = (lx, ly, rx = 0, ry = 0) => { pad.axes = [lx, ly, rx, ry]; pad.timestamp++; };
  navigator.getGamepads = () => [pad, null, null, null];
});
const save = () => writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
const sample = () => page.evaluate(async () => {
  const rt = window.BCMiniSimAPI.getRuntime(), sp = window.BCMSectorSpace.current();
  let objects = 0, meshes = 0; rt.scene.traverse((o) => { objects++; if (o.isMesh) meshes++; });
  const info = rt.renderer?.info;
  let frames = 0; const t0 = performance.now();
  await new Promise((done) => { const tick = () => { frames++; performance.now() - t0 < 2000 ? requestAnimationFrame(tick) : done(); }; requestAnimationFrame(tick); });
  return { rocks: sp?.rocks, placed: sp?.placed, pirates: sp?.pirates, broken: sp?.broken, objects, meshes,
    geometries: info?.memory.geometries, textures: info?.memory.textures, calls: info?.render.calls,
    fps: Math.round(frames / ((performance.now() - t0) / 1000)), heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null,
    ship: rt.ship ? rt.ship.position.toArray().map(Math.round) : null };
});
try {
  await page.goto(url + (url.includes("?") ? "&" : "?") + "bcm_qa_warp_nodamage=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 20000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 20000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMDeepSpaceWarpForceArrival && !!window.BCMSectorSpace, null, { timeout: 40000 });
  const picks = await page.evaluate(() => {
    const K = window.BCMSectorKinds, S = window.BCMSectorSpace, core = window.BCMSageMapCore;
    let calm = null, pirates = null;
    for (let x = -30; x <= 30 && !(calm && pirates); x++) for (let y = -30; y <= 30 && !(calm && pirates); y += 2) {
      if (core && (core.cssAt(x, y) || core.landmarkAt(x, y) || (core.loreAt && core.loreAt(x, y)))) continue;
      const info = K.at(x, y); if (info.maze) continue;
      const n = S.layout(info).pirates;
      if (!calm && !n && S.layout(info).rocks.length > 20) calm = { x, y, kind: info.kind, name: "rocks" };
      if (!pirates && n) pirates = { x, y, kind: info.kind, n, name: "pirates" };
    }
    return [pirates, calm].filter(Boolean);
  });
  for (const pick of picks) {
    await page.evaluate((s) => window.BCMDeepSpaceWarpForceArrival({ x: s.x, y: s.y, name: "soak " + s.name }), pick);
    await page.waitForTimeout(15000);
    const sector = { ...pick, samples: [] }; report.sectors.push(sector);
    for (let m = 0; m <= minutes; m++) {
      const s = await sample(); s.minute = m; sector.samples.push(s);
      console.log(`[soak ${pick.name}] min ${m}: ` + JSON.stringify(s)); await save();
      if (m < minutes) await page.waitForTimeout(58000);
    }
    await page.screenshot({ path: resolve(out, pick.name + "-after-idle.png") });
    // A real minute of flight on the emulated pad: stick forward, weaving left and right.
    const from = (await sample()).ship;
    for (let t = 0; t < 60; t++) {
      await page.evaluate((x) => window.__soakPad(x, -1), Math.sin(t / 4) * 0.8);
      await page.waitForTimeout(1000);
    }
    sector.flight = await sample(); await page.evaluate(() => window.__soakPad(0, 0));
    sector.flight.distance = from && sector.flight.ship ? Math.round(Math.hypot(...sector.flight.ship.map((v, i) => v - from[i]))) : null;
    console.log(`[soak ${pick.name}] flight: ` + JSON.stringify(sector.flight));
    await page.screenshot({ path: resolve(out, pick.name + "-after-flight.png") }); await save();
  }
  report.status = "DONE"; await save();
  console.log("SOAK DONE " + resolve(out, "report.json"));
} finally { await browser.close(); }
