#!/usr/bin/env node
// Planet Lab, SupaFlex mobs (08.12.2026): the six mob models (mesh/library/supaflex/, made by
// tools/supaflex/generate-mobs.mjs) on a real tower board. Starts the hack like tools/planet-lab/supaflex.mjs, puts one
// mob of each kind round the ball, and shoots them standing and in their modes (the кусач hunting, the шар-бот rolling,
// the червь up). Reports which mobs drew a model and which kept the simple shape, and any 404.
// Output: .qa-artifacts/planet-lab/supaflex-mobs/   (needs a fresh `npm run build:wordpress` in mini-sim/first-planet)
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/supaflex-mobs.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/supaflex-mobs");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary", ".webp": "image/webp", ".mp3": "audio/mpeg" };
const served = [];
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try { const body = await readFile(path); if (path.endsWith(".glb")) served.push(path.slice(root.length + 1)); res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream", "cache-control": "no-store" }); res.end(body); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html`;
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const report = { pageErrors: [], consoleErrors: [], missing: [], served, checks: {} };
try {
  // Twice the pixels: the close-up of the mobs (03) stays sharp.
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 });
  page.on("pageerror", (e) => report.pageErrors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error") report.consoleErrors.push(m.text()); });
  page.on("response", (r) => { if (r.status() === 404) report.missing.push(new URL(r.url()).pathname); });
  await page.goto(`${base}?planet=orbis&species=Human`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 });
  const start = page.getByRole("button", { name: "Start" });
  if (await start.count()) await start.click().catch(() => {});
  await page.locator("[data-orbis-briefing]").waitFor({ timeout: 30000 });
  await page.locator('[data-orbis-ship="lancer"]').click();
  await page.waitForTimeout(800);
  // Low by tower 0, as tools/planet-lab/supaflex.mjs does.
  await page.evaluate(() => {
    const g = window.__BCM_ORBIS_QA__.game, s = g.state, t = s.towers[0];
    const l = Math.hypot(t.at.x, t.at.y, t.at.z), n = { x: t.at.x / l, y: t.at.y / l, z: t.at.z / l };
    const d = { x: n.x + 16.8 / l, y: n.y, z: n.z }, dl = Math.hypot(d.x, d.y, d.z);
    s.ship.hold = 3;
    s.ship.position = s.ground({ x: d.x / dl, y: d.y / dl, z: d.z / dl }, 3);
    s.ship.velocity = { x: 0, y: 0, z: 0 };
  });
  await page.waitForTimeout(800);
  await page.keyboard.press("KeyX");
  await page.waitForTimeout(600);
  report.checks.hackStarted = await page.evaluate(() => !!window.__BCM_ORBIS_QA__.game.state.hack);
  // Let the models load (six small GLBs).
  await page.waitForTimeout(2500);
  // One mob of each kind on free board tiles nearest the ball, on its side; a new board object makes the view rebuild.
  const placed = await page.evaluate(() => {
    const h = window.__BCM_ORBIS_QA__.game.state.hack, b = h.board, s = b.player.side, cells = b.sides[s].cells;
    const free = [];
    for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) if (cells[y][x] === "." && Math.abs(x - b.player.x) + Math.abs(y - b.player.y) > 1) free.push([x, y]);
    free.sort((a, c) => Math.hypot(a[0] - b.player.x, a[1] - b.player.y) - Math.hypot(c[0] - b.player.x, c[1] - b.player.y));
    const kinds = ["b", "d", "s", "k", "r", "w"], mobs = [];
    kinds.forEach((kind, i) => { const [x, y] = free[i * 2] || free[i]; mobs.push({ kind, x, y, side: s, dir: [0, 1, 2, 3, 0, 2][i], alive: true, mirror: false, mode: { k: "wander", r: "check", w: "warn" }[kind], rng: 7 + i, timer: 0, acc: 0, calm: 0 }); });
    h.board = { ...b, mobs, state: "play" };
    return mobs.map((m) => [m.kind, m.x, m.y]);
  });
  report.placed = placed;
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(out, "01-mobs-standing.png"), scale: "css" });
  // Modes: the кусач hunts, the шар-бот rolls, the червь is up.
  await page.evaluate(() => {
    const b = window.__BCM_ORBIS_QA__.game.state.hack.board;
    for (const m of b.mobs) m.mode = { k: "hunt", r: "roll", w: "up" }[m.kind] ?? m.mode;
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(out, "02-mobs-modes.png"), scale: "css" });
  await page.screenshot({ path: resolve(out, "03-mobs-close.png"), clip: { x: 440, y: 200, width: 440, height: 260 } });
  report.models = served.filter((p) => p.includes("supaflex_mob_")).length;
  report.checks.allSixModelsServed = report.models === 6;
  report.checks.noMobModel404 = !report.missing.some((p) => p.includes("supaflex"));
  report.checks.noPageErrors = report.pageErrors.length === 0;
  report.status = Object.values(report.checks).every(Boolean) ? "PASS" : "FAIL";
} catch (e) {
  report.status = "FAIL";
  report.failure = String(e && e.message || e).split("\n")[0];
} finally {
  await browser.close().catch(() => {});
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 1) + "\n");
}
console.log(JSON.stringify(report, null, 1));
if (report.status !== "PASS") process.exitCode = 1;
