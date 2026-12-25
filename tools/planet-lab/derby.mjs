#!/usr/bin/env node
// Planet Lab, the derby on Fable (IDEA-044): the mode choice, the start, a ram, a wreck on the road
// and the derby clock. Output: .qa-artifacts/planet-lab/derby/
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/derby.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/derby");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary",
  ".mp4": "video/mp4", ".webp": "image/webp",
};

const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });

const browser = await chromium.launch({ ...qaBrowser() });
const report = { pageErrors: [], consoleErrors: [], shots: [] };
const shot = async (page, name) => { await page.screenshot({ path: resolve(out, name + ".png") }); report.shots.push(name); };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(m.text()); });
  await page.goto(`${base}?planet=fable&mode=race&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 }).catch(() => {});
  const start = page.getByRole("button", { name: "Start" });
  await start.first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(4000); // ship models and their wrecks load
  await shot(page, "01-gate-modes");
  report.kinds = await page.locator("[data-race-kind]").evaluateAll((l) => l.map((b) => [b.dataset.raceKind, b.getAttribute("aria-checked")]));
  report.title = await page.locator("[data-race-mode]").getAttribute("data-race-mode");
  await start.first().click();
  await page.waitForTimeout(1500);
  await page.evaluate(() => window.__controlsTest.setKeys(["KeyW"]));
  await page.waitForTimeout(3000);
  // Stage a ram: rival 1 just ahead of the player, the player fast; rival 1 nearly out of hull.
  report.ram = await page.evaluate(() => {
    const race = window.__controlsTest.race;
    const A = race.cars[0], B = race.cars[1];
    B.hull = 6;
    B.x = A.x - Math.sin(A.yaw) * 2.4; B.z = A.z - Math.cos(A.yaw) * 2.4; B.yaw = A.yaw;
    A.speed = 30; B.speed = 3; A.ramCd = B.ramCd = 0;
    return { clock: race.timeLeft };
  });
  await page.waitForTimeout(600);
  report.after = await page.evaluate(() => {
    const race = window.__controlsTest.race;
    return { wrecked: race.cars[1].wrecked, wrecks: race.wrecks.length, clock: race.timeLeft, hull: race.cars[0].hull };
  });
  await page.evaluate(() => window.__controlsTest.setKeys([]));
  await page.waitForTimeout(400);
  await shot(page, "02-ram-wreck");
  report.clockText = await page.locator("[data-race-clock]").textContent().catch(() => null);
  // Damage you can see (owner 29.11.2026): rival 2 rams the player from behind four times.
  await page.evaluate(() => { window.__controlsTest.setKeys([]); window.__controlsTest.race.cars[0].hull = 100; });
  for (let k = 0; k < 4; k++) {
    await page.evaluate(() => {
      const race = window.__controlsTest.race;
      const A = race.cars[0], B = race.cars[2];
      B.x = A.x + Math.sin(A.yaw) * 2.3; B.z = A.z + Math.cos(A.yaw) * 2.3; B.yaw = A.yaw;
      B.speed = 15; A.speed = 2; A.ramCd = B.ramCd = 0;
      // Only rival 2 hits in these pictures: the others are held back on the road behind.
      for (const o of [race.cars[1], race.cars[3]]) { if (!o.wrecked) { o.speed = 0; o.x = A.x + Math.sin(A.yaw) * 60; o.z = A.z + Math.cos(A.yaw) * 60; } }
    });
    await page.waitForTimeout(450);
    if (k >= 1) {
      // Clear the view: the rammer drives off before the picture.
      await page.evaluate(() => { const r = window.__controlsTest.race, A = r.cars[0], B = r.cars[2]; B.speed = 0; B.x = A.x - Math.sin(A.yaw) * 40; B.z = A.z - Math.cos(A.yaw) * 40; });
      await page.waitForTimeout(250);
      await shot(page, "03-dented-" + k);
    }
  }
  await page.waitForTimeout(1200);
  report.damage = await page.evaluate(() => { const A = window.__controlsTest.race.cars[0]; return { hull: Math.round(A.hull), impacts: A.impacts.length }; });
  await shot(page, "03-dented");
  // The arena (owner 29.11.2026): a fresh start, then over the first ramp at speed.
  await page.evaluate(() => {
    const race = window.__controlsTest.race;
    race.reset("derby");
  });
  await page.waitForTimeout(2000); // past the start countdown
  report.arena = await page.evaluate(() => { const r = window.__controlsTest.race; return { half: r.track.halfWidth, hulks: r.blocks.length, ramps: r.ramps.length }; });
  await page.evaluate(() => window.__controlsTest.setKeys(["KeyW"]));
  await page.evaluate(() => {
    const r = window.__controlsTest.race, A = r.cars[0], ramp = r.ramps[0];
    const L = r.track.length, s0 = (ramp.s - 12 + L) % L;
    // the road sample 26 m before the ramp, on its line
    let best = r.track.samples[0], bestI = 0;
    r.track.samples.forEach((p, i) => { if (Math.abs(p.s - s0) < Math.abs(best.s - s0)) { best = p; bestI = i; } });
    A.hint = bestI;
    A.x = best.x + best.nx * ramp.lat; A.z = best.z + best.nz * ramp.lat; A.s = best.s;
    A.yaw = Math.atan2(-best.tx, -best.tz); A.speed = 34; A.hull = 100;
  });
  let top = 0;
  report.jumpTrace = [];
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(100);
    const st = await page.evaluate(() => { const r = window.__controlsTest.race, A = r.cars[0], ramp = r.ramps[0]; return { y: A.y || 0, v: +A.speed.toFixed(1), toRamp: +(((ramp.s - A.s) % r.track.length + r.track.length) % r.track.length).toFixed(1), go: +r.go.toFixed(2), res: r.result, fin: A.finished }; });
    report.jumpTrace.push(st);
    top = Math.max(top, st.y);
    if (top > 1.5 && i > 8) break;
  }
  report.jumpTop = +top.toFixed(2);
  await shot(page, "04-arena-jump");
  await page.waitForTimeout(2500);
  await shot(page, "05-arena");
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report));
}
