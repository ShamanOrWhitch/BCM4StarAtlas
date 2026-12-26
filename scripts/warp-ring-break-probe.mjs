#!/usr/bin/env node
// IDEA-154 in the real flight: a Warp jump by ordinary buttons, the first break of the ring is taken from the game's own
// canvas and its cost is measured. Look at .qa-artifacts/warp-ring-break/sheet-<size>.png.
//   BCM_QA_BROWSER_CHANNEL=brave MINISIM_QA_CHILD=scripts/warp-ring-break-probe.mjs node scripts/minisim-standalone-qa.mjs --transitions-only
import { qaBrowser, openWarpNeighbours } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const url = process.argv[process.argv.indexOf("--url") + 1], phone = process.env.RING_PHONE === "1";
const out = resolve(root, ".qa-artifacts/warp-ring-break");
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser(), args: ["--autoplay-policy=no-user-gesture-required"] });
const report = { phone, errors: [], status: "FAIL" };
try {
  const page = await browser.newPage({ viewport: phone ? { width: 390, height: 844 } : { width: 960, height: 600 } });
  page.on("pageerror", (e) => report.errors.push(e.message));
  await page.addInitScript(() => localStorage.setItem("bcm-mini-sim-safe-mode", "1"));
  await page.goto(url + "?bcm_qa_warp_nodamage=1&bcm_qa_ring_boss=1", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.locator(".bcm-mini-sim-start").first().click({ timeout: 30000 });
  await page.locator("[data-crew-start]").first().click({ timeout: 30000 });
  await page.waitForFunction(() => document.querySelector(".bcm-mini-sim")?.classList.contains("game-active") && !!window.BCMiniSimAPI, null, { timeout: 60000 });
  await page.waitForTimeout(1000);
  await page.evaluate(() => window.BCMDeepSpaceWarpToggle());
  await page.locator(".bcm-warp-overlay:not([hidden])").first().waitFor({ state: "visible", timeout: 15000 });
  await openWarpNeighbours(page);
  await page.locator("[data-warp-grid] .bcm-warp-grid-cell.is-connected").first().click();
  await page.evaluate(() => {
    const real = window.BCMWarpBridge.flight, shots = window.__shots = [], cost = window.__cost = [];
    const want = [-1, 0.1, 0.19, 0.3, 0.42, 0.55, 0.7, 0.9, 2];
    let last = null, canvas = null, frames = window.__frames = { plain: [], broken: [] }, before = 0;
    const flight = { ...real,
      ringAt(t, seed) {
        const ring = real.ringAt(t, seed), now = performance.now();
        if (before) (ring.k >= 0 ? frames.broken : frames.plain).push(now - before);
        before = now;
        last = { ...ring, t };
        // The game draws the whole frame in one call: the microtask runs when the frame is finished.
        queueMicrotask(() => {
        if (canvas && shots.length < want.length) {
          const next = want[shots.length];
          const due = next < 0 ? last.t > 5 : next > 1 ? last.index === 0 && last.k < 0 && last.t > 6 : last.k >= next;
          if (due) { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; c.getContext("2d").drawImage(canvas, 0, 0); shots.push({ c, k: last.k, to: last.to, t: last.t }); }
        }
        });
        return ring;
      },
      drawRingBreak(g, o) { const a = performance.now(), n = real.drawRingBreak(g, o); cost.push([performance.now() - a, n]); return n; },
      drawArt(g, o) { canvas = g.canvas; return real.drawArt(g, o); } };
    window.BCMWarpBridge = { ...window.BCMWarpBridge, flight };
  });
  await page.locator("[data-warp-start]").click();
  await page.locator("[data-tube-abort]").waitFor({ state: "visible", timeout: 90000 });
  await page.waitForFunction(() => window.__shots.length >= 9, null, { timeout: 90000 });
  const result = await page.evaluate(() => {
    const s = window.__shots, w = 640, h = Math.round(w * s[0].c.height / s[0].c.width), sheet = document.createElement("canvas");
    sheet.width = w * 3; sheet.height = h * 3;
    const g = sheet.getContext("2d");
    s.forEach((shot, i) => { g.drawImage(shot.c, (i % 3) * w, Math.floor(i / 3) * h, w, h); g.fillStyle = "#fff"; g.font = "20px sans-serif"; g.fillText(`t ${shot.t.toFixed(1)}  k ${shot.k.toFixed(2)}  ${shot.to}`, (i % 3) * w + 10, Math.floor(i / 3) * h + 26); });
    const mid = (list) => list.slice().sort((a, b) => a - b)[Math.floor(list.length / 2)];
    return { png: sheet.toDataURL("image/png"), shots: s.map(({ k, t, to }) => ({ k, t, to })), breakFrames: window.__cost.length,
      costMedianMs: mid(window.__cost.map((c) => c[0])), costMaxMs: Math.max(...window.__cost.map((c) => c[0])), squaresMax: Math.max(...window.__cost.map((c) => c[1])),
      frameMs: { plain: mid(window.__frames.plain), broken: mid(window.__frames.broken) }, state: window.BCMDeepSpaceWarpState() };
  });
  await writeFile(resolve(out, `sheet-${phone ? "phone" : "wide"}.png`), Buffer.from(result.png.split(",")[1], "base64"));
  delete result.png;
  Object.assign(report, result);
  if (!(report.squaresMax > 100)) throw new Error("the ring did not break into squares");
  if (report.errors.length) throw new Error("page errors: " + report.errors.join("; "));
  report.status = "PASS";
} catch (error) {
  report.failure = String(error?.stack || error);
  process.exitCode = 1;
} finally {
  await browser.close();
  console.log(JSON.stringify(report, null, 1));
}
