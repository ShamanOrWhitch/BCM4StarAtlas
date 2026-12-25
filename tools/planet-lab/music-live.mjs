#!/usr/bin/env node
// Planet Lab, P1 (owner 17.12: «на уровне музыка не играет … звук включается только после смены сцены»).
// Mounts the real wp-dist First Planet live at once, as the Mini-Sim does, with the FP.mp3 the Tower config
// hands it, and records every HTMLMediaElement.play() of that track. Autoplay is allowed in the browser,
// so a silent result means the game never asked for the music — not the browser's policy.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/music-live.mjs [planet ...]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab");
const types = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css",
  ".json": "application/json", ".png": "image/png", ".jpg": "image/jpeg", ".glb": "model/gltf-binary",
  ".mp3": "audio/mpeg", ".mp4": "video/mp4", ".webp": "image/webp",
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

const planets = process.argv.slice(2).length ? process.argv.slice(2) : ["first", "twinsun"];
const browser = await chromium.launch({
  ...qaBrowser(),
  args: ["--autoplay-policy=no-user-gesture-required"],
});
const report = { planets: {}, pageErrors: [] };
let failed = false;
try {
  for (const [planet, hidden] of planets.flatMap((p) => [[p, false], [p, true]])) {
    const tag = hidden ? planet + "-preload" : planet;
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on("pageerror", (e) => report.pageErrors.push(`${tag}: ${e.message}`));
    await page.addInitScript(() => {
      window.__musicPlays = [];
      const play = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () {
        window.__musicPlays.push({ src: this.src, t: Math.round(performance.now()) });
        return play.call(this);
      };
    });
    await page.goto(`${base}?planet=${planet}${hidden ? "&live=0" : ""}&planetAudio=${encodeURIComponent("/mini-sim/first-planet/audio/FP.mp3")}`);
    // The scene asks for its track on mount, long before the GLBs finish: the gate and 4 s are enough.
    await page.waitForFunction(() => document.querySelector("[data-bcm-planet]") || window.__planetLab.error, null, { timeout: 120000 });
    await page.waitForTimeout(4000);
    // No click, no key: the Mini-Sim mounts the planet after the player's own gesture in the Tower.
    const count = () => page.evaluate(() => window.__musicPlays.filter((p) => /FP\.mp3/.test(p.src)).length);
    const row = { error: await page.evaluate(() => window.__planetLab.error), plays: await count() };
    if (hidden) {
      // BUG-038: a hidden planet stays silent; P1: landing (live=true) starts the track once.
      row.hiddenPlays = row.plays;
      const landed = Date.now();
      await page.evaluate(() => window.__planetLab.setLive(true));
      // The hidden island may still be warming shaders: give the commit up to 15 s and report the wait.
      await page.waitForFunction(() => window.__musicPlays.some((p) => /FP\.mp3/.test(p.src)), null, { timeout: 15000 }).catch(() => {});
      row.landToMusicMs = Date.now() - landed;
      row.plays = await count();
      row.ok = !row.error && row.hiddenPlays === 0 && row.plays > 0;
    } else row.ok = !row.error && row.plays > 0;
    if (!row.ok) failed = true;
    report.planets[tag] = row;
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
await writeFile(resolve(out, "music-live.json"), JSON.stringify(report, null, 2));
console.log(JSON.stringify(report, null, 2));
process.exit(failed || report.pageErrors.length ? 1 : 0);
