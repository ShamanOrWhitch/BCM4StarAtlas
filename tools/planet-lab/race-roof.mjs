#!/usr/bin/env node
// BUG-120 in the real derby on Twinsun (the open world): a car in the air meets a town house, and a car falls on a roof.
// Output: .qa-artifacts/planet-lab/race-roof/. BCM_OLD_BUNDLE=<first-planet.js> shows another build ("before").
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/race-roof.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const old = process.env.BCM_OLD_BUNDLE, tag = old ? "before" : "after";
const out = resolve(root, ".qa-artifacts/planet-lab/race-roof");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(old && path.endsWith("first-planet.js") ? old : path);
    res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const report = { tag, errors: [], cases: [] };
try {
  const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  await page.route(/\.(mp4|mp3|ogg|wav)(\?|$)/, (r) => r.abort());
  await page.addInitScript(() => localStorage.setItem("galia-shoal-kind-v1", JSON.stringify({ first: "derby" })));
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html?planet=first&mode=race&species=Human`);
  await page.waitForFunction(() => window.__controlsTest?.getFleet?.().ready, null, { timeout: 100000 });
  await page.getByRole("button", { name: "Start" }).first().click();
  for (const name of ["wall", "roof"]) {
    report.cases.push(await page.evaluate((name) => {
      const { race } = window.__controlsTest, car = race.cars[0], step = window.__raceStep ||= race.step;
      race.step = () => {}; // the page only draws; the steps are taken here
      const houses = race.map.towns.flatMap((t) => t.houses), model = "desert_next_stage/models/desert_dome_house.glb";
      const h = houses.filter((q) => q.model === model && q.r > 3).find((q) => houses.every((o) => o === q || Math.hypot(o.x - q.x, o.z - q.z) > q.r + o.r + 9));
      const ground = race.openWorld.height(h.x, h.z), wall = name === "wall";
      race.cars.slice(1).forEach((c, i) => Object.assign(c, { x: h.x + 300 + i * 20, z: h.z + 300 }));
      Object.assign(car, { x: h.x, z: h.z + (wall ? h.r + 9 : 0), yaw: 0, speed: wall ? 26 : 0, lat: 0, altitude: ground + (wall ? 2.5 : 9), verticalSpeed: wall ? 3 : 0, deck: null, airT: .1, hull: 100, wreckCd: 0 });
      let nearest = 99;
      for (let i = 0; i < (wall ? 24 : 100); i++) { step.call(race, 1 / 60, { throttle: 0, brake: 0, steer: 0, drift: false, handbrake: false, use: false }, true); nearest = Math.min(nearest, Math.hypot(car.x - h.x, car.z - h.z)); }
      return { name, houseR: h.r, nearest: +nearest.toFixed(2), z: +(car.z - h.z).toFixed(2), above: +(car.altitude - ground).toFixed(2), deck: car.deck, air: car.airT > 0 };
    }, name));
    await page.waitForTimeout(6000); // the camera and the house models catch up
    await page.screenshot({ path: resolve(out, `${name}-${tag}.png`) });
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(report));
if (report.errors.length || report.cases.length < 2) process.exitCode = 1;
