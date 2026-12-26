#!/usr/bin/env node
// Pictures of the Crew's 3D models: every side, the limbs bent, the face and the hand close by.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/crew-lab/models.mjs <label> [race/file.glb ...]
// Output: .qa-artifacts/crew-models/<file>-<label>.png
import { createServer } from "node:http";
import { mkdir, readFile } from "node:fs/promises";
import { basename, extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { qaBrowser } from "../qa-browser.mjs";

const [label = "now", ...given] = process.argv.slice(2);
const files = given.length ? given : ["human/hahnemann", "human/ja_victorn", "high/high", "profound/profound", "mierese/mierese", "sogmian/trandor", "ustur/ustur"].map((f) => f + "_prototype_jointed.glb");
const root = resolve(fileURLToPath(new URL("../..", import.meta.url))), out = resolve(root, ".qa-artifacts/crew-models");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8" };
const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  try {
    if (!path.startsWith(root + sep)) throw Error("outside");
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() });
try {
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 } });
  for (const file of files) {
    await page.goto(`http://127.0.0.1:${server.address().port}/tools/crew-lab/models.html?file=${encodeURIComponent(file)}`);
    await page.waitForFunction(() => window.__ready, null, { timeout: 20000 });
    const state = await page.evaluate(() => window.__ready);
    if (state !== true) throw Error(file + ": " + state);
    await page.screenshot({ path: resolve(out, basename(file, ".glb") + "-" + label + ".png") });
    console.log("shot", file);
  }
} finally { await browser.close(); server.close(); }
