#!/usr/bin/env node
// Breakdance Lab, the hall: First Planet (wp-dist bundle, the Planet Lab page) on a planet, the pilot set at the
// training hall door, walked in with W, a battle started with 2 and played with the hall keys. Screenshots of the
// pilot's toprock, the 99, the freeze and player 2's turn → .qa-artifacts/breakdance-lab/hall-<planet>-*.png
//   BCM_QA_BROWSER_CHANNEL=brave node tools/breakdance-lab/hall.mjs [planet] [species]   (needs npm run build:wordpress)
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const [planet = "fable", species = "Human"] = process.argv.slice(2);
const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/breakdance-lab");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".mp4": "video/mp4", ".webp": "image/webp" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
const errors = [];
const log = [];
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" || /BCM hall|BCM crew/.test(m.text())) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html?planet=${planet}&species=${encodeURIComponent(species)}`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 180000 });
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForTimeout(3000);
  // Set the pilot at the hall door (the same place the integration test walks in from), then walk in.
  const hall = await page.evaluate(() => {
    const s = window.__BCM_ISLAND_QA__.sim;
    const h = window.__BCM_ISLAND_QA__.layout.houses.find((x) => x.id === "hall");
    const side = h.door === "w" ? -1 : 1;
    s.x = h.x + side * (h.w / 2 + 3); s.z = h.z; s.vx = 0; s.vz = 0; s.yaw = side < 0 ? -Math.PI / 2 : Math.PI / 2;
    return h;
  });
  log.push({ hall });
  const where = () => page.evaluate(() => { const s = window.__BCM_ISLAND_QA__.sim; return { x: +s.x.toFixed(2), z: +s.z.toFixed(2), yaw: +s.yaw.toFixed(2), mode: s.mode }; });
  log.push({ before: await where() });
  // Software rendering is slow and the sim keeps game time per frame: hold W until the pilot is in, not for a set time.
  await page.keyboard.down("KeyW");
  for (let i = 0; i < 120 && Math.abs((await where()).x - hall.x) > hall.w / 2 - 2.5; i += 1) await page.waitForTimeout(250);
  await page.keyboard.up("KeyW");
  await page.waitForTimeout(500);
  log.push({ after: await where() });
  /** Wait for `seconds` of game time: the turn clock, or the swap pause, as the sim counts them. */
  const clock = () => page.evaluate(() => { const d = window.__BCM_ISLAND_QA__.sim.dance; return d ? d.timeLeft + d.swap : -1; });
  const game = async (seconds) => { const start = await clock(); for (let i = 0; i < 600; i += 1) { const now = await clock(); if (now < 0 || start - now >= seconds) return; await page.waitForTimeout(80); } };
  const shot = async (name) => { await page.screenshot({ path: resolve(out, `hall-${planet}-${name}.png`) }); log.push({ name, hud: await page.evaluate(() => ({ prompt: window.__BCM_ISLAND_QA__.sim.prompt, dance: window.__BCM_ISLAND_QA__.sim.dance && { player: window.__BCM_ISLAND_QA__.sim.dance.player, move: window.__BCM_ISLAND_QA__.sim.dance.move, scores: window.__BCM_ISLAND_QA__.sim.dance.scores } })) }); };
  await shot("0-floor");
  await page.keyboard.press("Digit2");
  await game(0.5);
  await page.keyboard.down("KeyW"); await game(1.2); await shot("1-toprock"); await page.keyboard.up("KeyW");
  await page.keyboard.press("Space");
  await game(2.4); await shot("2-99");
  await page.keyboard.down("KeyQ"); await game(1.2); await shot("3-freeze"); await page.keyboard.up("KeyQ");
  await game(5.5);
  await page.keyboard.press("KeyE");
  await game(2.2);
  await page.keyboard.press("Space");
  await game(3.5); await shot("4-player2-99");
} finally {
  await browser.close();
  server.close();
}
await writeFile(resolve(out, `hall-${planet}.json`), JSON.stringify({ log, errors }, null, 1));
console.log(JSON.stringify({ log, errors: errors.slice(0, 10) }, null, 1));
if (errors.some((e) => !/favicon/.test(e))) process.exitCode = 1;
