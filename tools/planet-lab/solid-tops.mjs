#!/usr/bin/env node
// BUG-120 in the real island: the pilot falls on every rock and roof of a planet and must stand on it.
// Output: .qa-artifacts/planet-lab/solid-tops/. BCM_OLD_BUNDLE=<first-planet.js> shows another build ("before").
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/solid-tops.mjs [planet ...]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const old = process.env.BCM_OLD_BUNDLE, tag = old ? "before" : "after";
const out = resolve(root, ".qa-artifacts/planet-lab/solid-tops");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".mp4": "video/mp4", ".webp": "image/webp" };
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
const shots = (process.env.BCM_SHOTS || "roof,rock3,rock6").split(",");
const report = { tag, errors: [], spots: [] };
try {
  for (const planet of process.argv.slice(2).length ? process.argv.slice(2) : ["first"]) {
    const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
    page.on("pageerror", (e) => report.errors.push(`${planet}: ${e.message}`));
    const wait = (what) => console.error(((Date.now() - began) / 1000).toFixed(0) + " s " + planet + ": " + what), began = Date.now();
    await page.route(/\.(mp4|mp3|ogg|wav)(\?|$)/, (r) => r.abort()); // films and music are not under test
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html?planet=${planet}&species=Human`);
    await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 180000 }); // a busy computer loads the models slowly
    wait("loaded");
    await page.getByRole("button", { name: "Start" }).click();
    await page.waitForTimeout(4000);
    const tops = await page.evaluate(() => {
      const { sim, layout } = window.__BCM_ISLAND_QA__, box = (b, name) => ({ name, x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2, top: b.maxY, size: [b.maxX - b.minX, b.maxY - b.minY, b.maxZ - b.minZ].map((n) => +n.toFixed(1)) });
      const home = layout.houses.find((h) => h.id === "home"), roof = sim.walls.filter((b) => Math.abs((b.minX + b.maxX) / 2 - home.x) < .1 && Math.abs((b.minZ + b.maxZ) / 2 - home.z) < .1).sort((a, b) => b.maxY - a.maxY)[0];
      return [box(roof, "roof"), ...sim.props.map((b, i) => box(b, "rock" + i))];
    });
    for (const t of tops) {
      await page.evaluate((q) => { const { sim } = window.__BCM_ISLAND_QA__; Object.assign(sim, { x: q.x, z: q.z, y: q.top + 1, vx: 0, vy: 0, vz: 0, speed: 0, mode: "foot", dialogue: null }); for (let i = 0; i < 90; i++) sim.step(1 / 60); }, t); // the game's own step: a busy computer draws two frames a second
      const now = await page.evaluate(() => { const { sim } = window.__BCM_ISLAND_QA__; return { x: sim.x, y: sim.y, z: sim.z }; });
      const spot = { planet, name: t.name, stands: Math.abs(now.y - t.top) < .02, size: t.size, aside: +Math.hypot(now.x - t.x, now.z - t.z).toFixed(2), below: +(t.top - now.y).toFixed(2) };
      report.spots.push(spot); wait(JSON.stringify(spot));
      if (!shots.includes(t.name)) continue;
      spot.shot = true;
      await page.waitForTimeout(9000); // the camera flies after the pilot
      await page.screenshot({ path: resolve(out, `${planet}-${t.name}-${tag}.png`) });
    }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify(report));
if (report.errors.length || !report.spots.length || report.spots.some((s) => !s.stands)) process.exitCode = 1;
