#!/usr/bin/env node
// BUG-118: the pull-up over an edge, drawn by the game's own figure code for six real Crew, both ways.
// Look at the pictures in .qa-artifacts/crew-mantle/. MANTLE_TAG=before names a set for comparison.
//   BCM_QA_BROWSER_CHANNEL=brave node scripts/crew-mantle-probe.mjs
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { dirname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const out = resolve(root, ".qa-artifacts/crew-mantle"), tag = process.env.MANTLE_TAG || "after";
await mkdir(out, { recursive: true });
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    if (!path.startsWith(root + sep)) throw new Error("outside");
    const body = await readFile(path);
    res.writeHead(200, { "content-type": path.endsWith(".html") ? "text/html; charset=utf-8" : "text/javascript; charset=utf-8" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await chromium.launch({ ...qaBrowser() });
const errors = [];
let lab = null;
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 790 } });
  page.on("pageerror", (e) => errors.push(e.message));
  for (const [side, dir] of [["right", 1], ["left", -1]]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/crew-lab/mantle.html?dir=${dir}`);
    await page.waitForFunction(() => window.__mantleLab?.ready, null, { timeout: 120000 });
    for (const from of [0, 3]) {
      await page.evaluate((n) => window.__mantleLab.draw(n), from);
      await page.locator("canvas").screenshot({ path: resolve(out, `${tag}-${side}-${from}.png`) });
    }
    lab = await page.evaluate(() => ({ failed: window.__mantleLab.failed, poses: window.__mantleLab.poses }));
    if (lab.failed.length) errors.push(...lab.failed);
  }
} finally { await browser.close(); server.close(); }
console.log(JSON.stringify({ errors, poses: lab?.poses }, null, 0));
if (errors.length) process.exitCode = 1;
