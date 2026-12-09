#!/usr/bin/env node
// Planet Lab, Orbis exits (owner 09.12.2026: "нужна кнопка взлёта с Orbis в космос иначе мы там застряваем", "отмена
// взлома в supaflex"). In a real browser on the built bundle: the flight HUD shows "Взлёт в космос"; by a pirate tower
// the hack starts, the "Отменить взлом" button ends it and the flight HUD is back; the takeoff click sends
// bcm:planet:space-return (the loader's road from there to space is checked in scripts/orbis-takeoff.test.mjs).
// Output: .qa-artifacts/planet-lab/orbis-takeoff/   (needs a fresh `npm run build:wordpress` in mini-sim/first-planet)
//   BCM_QA_BROWSER_CHANNEL=msedge node tools/planet-lab/orbis-takeoff.mjs
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/orbis-takeoff");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".mp3": "audio/mpeg" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ channel: process.env.BCM_QA_BROWSER_CHANNEL || undefined });
const report = { pageErrors: [], checks: {} };
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  await page.addInitScript(() => {
    window.__spaceReturn = [];
    window.addEventListener("bcm:planet:space-return", (e) => window.__spaceReturn.push(e.detail));
  });
  await page.goto(`${base}?planet=orbis&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 });
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-orbis-briefing]").waitFor({ timeout: 30000 });
  await page.locator('[data-orbis-ship="lancer"]').click();
  await page.waitForTimeout(800);
  report.checks.takeoffShown = await page.locator("[data-orbis-takeoff]").isVisible();
  await page.screenshot({ path: resolve(out, "01-flight-takeoff.png") });
  await page.evaluate(() => {
    const g = window.__BCM_ORBIS_QA__.game, s = g.state, t = s.towers[0];
    const l = Math.hypot(t.at.x, t.at.y, t.at.z), n = { x: t.at.x / l, y: t.at.y / l, z: t.at.z / l };
    const d = { x: n.x + 0.06, y: n.y, z: n.z }, dl = Math.hypot(d.x, d.y, d.z);
    s.ship.hold = 3;
    s.ship.position = s.ground({ x: d.x / dl, y: d.y / dl, z: d.z / dl }, 3);
    s.ship.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(800);
  await page.keyboard.press("KeyH");
  await page.waitForTimeout(600);
  report.checks.hackStarted = await page.evaluate(() => !!window.__BCM_ORBIS_QA__.game.state.hack);
  report.checks.cancelShown = await page.locator("[data-supaflex-leave]").isVisible();
  await page.screenshot({ path: resolve(out, "02-hack-cancel.png") });
  await page.locator("[data-supaflex-leave]").click();
  await page.waitForTimeout(500);
  report.checks.hackCancelled = await page.evaluate(() => !window.__BCM_ORBIS_QA__.game.state.hack);
  report.checks.flightHudBack = await page.locator("[data-orbis-hud]").isVisible();
  await page.locator("[data-orbis-takeoff]").click();
  await page.waitForTimeout(300);
  report.spaceReturn = await page.evaluate(() => window.__spaceReturn);
  report.checks.takeoffAsksForSpace = report.spaceReturn.length === 1 && report.spaceReturn[0]?.planet === "orbis";
  report.checks.noPageErrors = report.pageErrors.length === 0;
} finally {
  await browser.close();
  server.close();
}
const ok = Object.values(report.checks).every(Boolean);
await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report.checks, null, 2));
console.log(ok ? "PASS" : "FAIL");
process.exit(ok ? 0 : 1);
