#!/usr/bin/env node
// Planet Lab, the route on the Fable planet map (D-141): the player car set down at 12 points along the route, a
// shot at each, looking ahead (owner 30.11.2026: "текстуры в воздухе"). Output: .qa-artifacts/planet-lab/route/
//   BCM_QA_BROWSER_CHANNEL=brave [BCM_PLANET=akenat] node tools/planet-lab/route.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/route");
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
  await page.goto(`${base}?planet=${process.env.BCM_PLANET || "fable"}&mode=race&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 }).catch(() => {});
  const start = page.getByRole("button", { name: "Start" });
  await start.first().waitFor({ timeout: 30000 });
  await page.locator('[data-race-kind="laps"]').first().click().catch(() => {});
  await page.waitForTimeout(3000);
  await start.first().click();
  await page.waitForTimeout(5000);
  for (let k = 0; k < 12; k += 1) {
    report[k] = await page.evaluate((f) => {
      const r = window.__controlsTest.race, A = r.cars[0], S = r.track.samples;
      const p = S[Math.floor(f * S.length) % S.length];
      for (const c of r.cars) { c.speed = 0; c.hull = 100; }
      A.x = p.x; A.z = p.z; A.s = p.s; A.yaw = Math.atan2(p.tx, p.tz);
      return { s: Math.round(p.s), land: +r.track.heightAt(p.x, p.z).toFixed(1), msg: document.querySelector("[data-race-hint], .race-hint")?.textContent || "" };
    }, k / 12);
    await page.waitForTimeout(900);
    await shot(page, String(k).padStart(2, "0"));
  }
} catch (e) {
  report.error = String(e && e.stack || e);
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report).slice(0, 1500));
}
