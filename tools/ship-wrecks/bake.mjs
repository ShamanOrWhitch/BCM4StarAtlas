#!/usr/bin/env node
// Bakes the wreck GLB of every family of the ship catalogue (owner 29.11.2026: "для каждого корабля его
// дохлый вариант GLB") into mini-sim/assets/mesh/ships/wrecks/<id>.glb and writes "wreck" into catalog.json.
// Pictures for the check by eye go to .qa-artifacts/ship-wrecks/.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/ship-wrecks/bake.mjs [id ...]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, extname, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("../..", import.meta.url)));
const shipsDir = resolve(root, "mini-sim/assets/mesh/ships");
const catalogFile = resolve(shipsDir, "catalog.json");
const outDir = resolve(shipsDir, "wrecks");
const pics = resolve(root, ".qa-artifacts/ship-wrecks");
const types = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".json": "application/json", ".glb": "model/gltf-binary", ".png": "image/png", ".jpg": "image/jpeg" };

const server = createServer(async (req, res) => {
  const path = resolve(root, "." + decodeURIComponent(new URL(req.url, "http://x").pathname));
  if (!path.startsWith(root + sep)) { res.writeHead(403); return res.end(); }
  try {
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path).toLowerCase()] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;
await mkdir(outDir, { recursive: true });
await mkdir(pics, { recursive: true });

const catalog = JSON.parse(await readFile(catalogFile, "utf8"));
const only = process.argv.slice(2);
const browser = await chromium.launch({ ...qaBrowser() });
const report = [];
try {
  const page = await browser.newPage();
  page.on("pageerror", (e) => report.push({ pageError: e.message }));
  await page.goto(`${base}/tools/ship-wrecks/index.html`);
  await page.waitForFunction(() => window.wreckReady === true, null, { timeout: 30000 });
  for (const fam of catalog.families) {
    if (only.length && !only.includes(fam.id)) continue;
    const url = `${base}/mini-sim/assets/mesh/ships/${fam.flight.split("/").map(encodeURIComponent).join("/")}`;
    try {
      const r = await page.evaluate(([u, id, nose]) => window.bakeWreck(u, id, nose), [url, fam.id, fam.nose || ""]);
      const bytes = Buffer.from(r.glb, "base64");
      await writeFile(resolve(outDir, fam.id + ".glb"), bytes);
      await writeFile(resolve(pics, fam.id + ".webp"), Buffer.from(r.picture.split(",")[1], "base64"));
      fam.wreck = "wrecks/" + fam.id + ".glb";
      report.push({ id: fam.id, kb: Math.round(bytes.length / 1024), chunks: r.chunks });
    } catch (e) {
      report.push({ id: fam.id, error: String(e).slice(0, 200) });
    }
  }
} finally {
  await browser.close();
  server.close();
}
await writeFile(catalogFile, JSON.stringify(catalog, null, 2) + "\n");
console.log(report.map((r) => JSON.stringify(r)).join("\n"));
