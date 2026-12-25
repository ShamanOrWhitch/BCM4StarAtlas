#!/usr/bin/env node
// Planet Lab, open space sectors (sector-kinds.js): one sector of every kind, the sky, rocks, features and
// the neighbours. Output: .qa-artifacts/planet-lab/sectors/
//   BCM_QA_BROWSER_CHANNEL=brave node tools/planet-lab/sectors.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const out = resolve(root, ".qa-artifacts/planet-lab/sectors");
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
  // One sector of every kind, the nearest to the start that has it.
  await import(new URL("../../mini-sim/assets/js/sector-kinds.js", import.meta.url).href);
  const K = globalThis.BCMSectorKinds;
  const pick = new Map();
  for (let r = 0; r <= 50 && pick.size < Object.keys(K.KINDS).length; r += 1) {
    for (let x = -50; x <= 50; x += 1) for (let y = -50; y <= 50; y += 1) {
      if (Math.max(Math.abs(x + 40), Math.abs(y - 30)) !== r) continue;
      const k = K.kindAt(x, y);
      if (!pick.has(k)) pick.set(k, { x, y });
    }
  }
  report.sectors = {};
  for (const [kind, at] of pick) {
    await page.goto(`${base}?planet=sector&sx=${at.x}&sy=${at.y}&species=Human`);
    await page.waitForFunction(() => window.__planetLab.ready || window.__planetLab.error, null, { timeout: 60000 }).catch(() => {});
    const start = page.getByRole("button", { name: "Start" });
    if (await start.count()) await start.click().catch(() => {});
    await page.locator("[data-sector-card]").waitFor({ timeout: 30000 });
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(6000);
    await page.keyboard.up("KeyW");
    await shot(page, `${kind}_${at.x}_${at.y}`);
    report.sectors[kind] = { ...at, shown: await page.locator("[data-bcm-planet=sector]").getAttribute("data-sector-kind") };
  }
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(out, "report.json"), JSON.stringify(report, null, 2));
  console.log(JSON.stringify({ pageErrors: report.pageErrors, consoleErrors: report.consoleErrors.slice(0, 5), sectors: report.sectors }));
}
