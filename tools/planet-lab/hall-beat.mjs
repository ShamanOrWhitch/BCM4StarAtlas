#!/usr/bin/env node
// IDEA-156: the real hall with the real track. Does the hall hear its tempo, does it read the place in the track,
// do the frames keep coming while the track is studied? Output: .qa-artifacts/hall-beat/
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/hall-beat.mjs [mini-sim/assets/supaflex.mp3]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const root = resolve(fileURLToPath(new URL("../..", import.meta.url))), out = resolve(root, ".qa-artifacts/hall-beat");
const track = process.argv[2] || "mini-sim/assets/supaflex.mp3";
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".mp3": "audio/mpeg" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    if (!path.startsWith(root + sep)) throw 0;
    const body = await readFile(path), type = types[extname(path).toLowerCase()] || "application/octet-stream";
    const range = /bytes=(\d+)-(\d*)/.exec(req.headers.range || "");
    if (range) {
      const from = +range[1], to = range[2] ? +range[2] : body.length - 1;
      res.writeHead(206, { "content-type": type, "accept-ranges": "bytes", "content-range": `bytes ${from}-${to}/${body.length}` });
      return res.end(body.subarray(from, to + 1));
    }
    res.writeHead(200, { "content-type": type, "content-length": body.length, "accept-ranges": "bytes" }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required", "--mute-audio"] });
const report = { track, errors: [], steps: [] };
const started = Date.now(), mark = (name) => report.steps.push(`${name} ${Date.now() - started}`);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  await page.addInitScript(() => {
    window.__audio = [];
    const Native = window.Audio; window.Audio = function (src) { const a = new Native(src); window.__audio.push(a); return a; };
    const seen = window.__frames = []; const tick = (t) => { seen.push(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  });
  await page.goto(`http://127.0.0.1:${server.address().port}/tools/planet-lab/index.html?planet=fable&species=Human${process.env.HALL_SILENT ? "" : "&supaflexAudio=/" + encodeURIComponent(track)}`);
  await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 100000 });
  mark("loaded");
  await page.getByRole("button", { name: "Start" }).click();
  await page.waitForFunction(() => !!window.__BCM_ISLAND_QA__?.sim);
  await page.evaluate(() => { const { sim, layout } = window.__BCM_ISLAND_QA__, h = layout.houses.find((h) => h.id === "hall"); sim.x = h.x; sim.z = h.z; sim.vx = sim.vz = sim.vy = 0; });
  await page.waitForFunction(() => window.__BCM_ISLAND_QA__.sim.onHallFloor());
  mark("on the floor");
  const from = await page.evaluate(() => performance.now());
  await page.keyboard.press("1");
  await page.waitForFunction(() => window.__BCM_ISLAND_QA__.sim.dance?.live, null, { timeout: 25000 });
  report.heardAfterMs = Math.round(await page.evaluate((from) => performance.now() - from, from));
  report.worstFrameMs = await page.evaluate((from) => { const f = window.__frames.filter((t) => t > from); return Math.round(Math.max(...f.slice(1).map((t, i) => t - f[i]))); }, from);
  await page.screenshot({ path: resolve(out, "beat-0.png") });
  report.samples = await page.evaluate(async () => {
    // Read at the frame itself: between two slow frames the player runs ahead of the last picture.
    const list = [], sim = window.__BCM_ISLAND_QA__.sim;
    for (let i = 0; i < 12; i++) {
      await new Promise((ok) => setTimeout(ok, 200)); await new Promise(requestAnimationFrame); await Promise.resolve();
      const audio = window.__audio.find((a) => !a.paused); if (!sim.dance || sim.dance.over) break;
      list.push(Math.round((sim.dance.musicTime - audio.currentTime) * 1000));
    }
    return list;
  });
  // Step with W exactly when the picture asks for it.
  report.played = await page.evaluate(async () => {
    const sim = window.__BCM_ISLAND_QA__.sim, key = (type) => window.dispatchEvent(new KeyboardEvent(type, { code: "KeyW", key: "w", bubbles: true }));
    let last = -1; const end = performance.now() + 7000;
    while (performance.now() < end && sim.dance && !sim.dance.over) {
      await new Promise(requestAnimationFrame);
      const b = sim.dance, next = b.chart?.lanes.kick.find((e) => e.time > b.musicTime);
      if (next && next.time !== last && next.time - b.musicTime < .14) { last = next.time; key("keydown"); setTimeout(() => key("keyup"), 60); }
    }
    const t = sim.dance?.toprockTiming; return { bpm: sim.dance?.chart?.bpm, hits: t?.hits, attempts: t?.attempts };
  });
  await page.screenshot({ path: resolve(out, "beat-1.png") });
  report.text = await page.locator("[data-bcm-training-dj]").innerText();
} catch (e) { report.failure = String(e); process.exitCode = 1; }
finally { await browser.close(); server.close(); console.log(JSON.stringify(report, null, 1)); }
