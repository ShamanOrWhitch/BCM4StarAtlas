#!/usr/bin/env node
// BUG-052 (owner 03.12.2026): "карта сделана плохо, она должна быть самостоятельной на основе предложенной, с отдельной
// возможностью заглянуть в разные сектора, как у нас было организовано ранее, — сферами и летающими корабликами … ещё
// хотелось бы видеть все корабли". Browser check on the built Galia app (the WordPress Desk's own build, into a temp
// folder), on a page like the site's: the plugin's own script that turns #/map into the Mini-Sim Warp map stands beside
// it (copied from galia-desk.php), the Mini-Sim ship models are served where the plugin serves them.
//   - an old #/map link: Galia stays (its map on #/sectors), the Warp map is not opened;
//   - the menu's map link is #/sectors;
//   - a star of the SAGE plane opens its sector in 3D: planets and flying ships, the ships from the repository's GLBs;
//   - the market shows every ship; the fleet has an "all" list.
//   BCM_QA_BROWSER_CHANNEL=brave node scripts/galia-map.qa.mjs
// Not in CI: it needs a browser, network (the catalogue) and a Vite build.
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdtemp, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { resolve, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const shots = resolve(root, ".qa-artifacts/galia-map");
await mkdir(shots, { recursive: true });
const out = process.env.GALIA_BUILD_DIR || (await mkdtemp(join(tmpdir(), "galia-wp-")));
if (!process.env.GALIA_BUILD_DIR) {
  execFileSync(process.execPath, [resolve(root, "node_modules/vite/bin/vite.js"), "build", "--config", "wordpress/galia-desk/vite.wp.config.ts", "--outDir", out], { cwd: root, stdio: "ignore" });
}
// The plugin's map hook, as galia-desk.php prints it (read from the plugin, not retyped).
const php = await readFile(resolve(root, "wordpress/galia-desk/galia-desk.php"), "utf8");
const hook = php.slice(php.indexOf("(function () {\n        function deskMap()"), php.indexOf("window.addEventListener(\"hashchange\", deskMap);\n      })();") + "window.addEventListener(\"hashchange\", deskMap);\n      })();".length);
if (!hook.includes("deskMap")) throw new Error("the plugin's map hook was not found in galia-desk.php");

const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".jpg": "image/jpeg", ".png": "image/png", ".glb": "model/gltf-binary" };
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><style>html,body{margin:0;height:100%}</style></head><body>
<div id="galia-root" style="min-height:90vh"><div id="galia-app"></div></div>
<div class="bcm-mini-sim" style="height:400px;background:#222">Mini-Sim</div>
<script src="/wp-content/plugins/mini-sim/assets/js/qa-marker.js"></script>
<script>window.GALIA_WP = { ajax: "/no-ajax", nonce: "qa" }; window.__warpOpened = 0; window.BCMDeepSpaceWarpShowMap = function () { window.__warpOpened += 1; };
${hook}</script>
<script type="module" src="/app.js"></script></body></html>`);
  }
  if (path === "/wp-content/plugins/mini-sim/assets/js/qa-marker.js") { res.writeHead(200, { "content-type": "text/javascript" }); return res.end(""); }
  if (path.startsWith("/wp-content/plugins/mini-sim/assets/")) {
    try {
      const body = await readFile(resolve(root, "mini-sim/assets", path.slice("/wp-content/plugins/mini-sim/assets/".length)));
      res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" });
      return res.end(body);
    } catch { res.writeHead(404); return res.end(); }
  }
  if (path === "/no-ajax") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ success: false, data: { message: "qa" } })); }
  try {
    const body = await readFile(join(out, path));
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ ...qaBrowser() });
const report = { failures: [] };
const fail = (m) => report.failures.push(m);
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // 1. An old #/map link.
  await page.goto(base + "#/map");
  await page.waitForSelector("#galia-app canvas", { timeout: 60000 });
  await page.waitForTimeout(12000); // the plugin's hook polls for the Warp up to 10 s
  report.oldLink = await page.evaluate(() => ({ hash: location.hash, appShown: getComputedStyle(document.getElementById("galia-app")).display !== "none", warp: window.__warpOpened }));
  if (report.oldLink.hash !== "#/sectors") fail(`an old #/map link stays ${report.oldLink.hash}`);
  if (!report.oldLink.appShown) fail("an old #/map link hides Galia");
  if (report.oldLink.warp) fail("an old #/map link opens the Mini-Sim Warp map instead of Galia's");
  // 2. The menu.
  report.menu = await page.evaluate(() => [...document.querySelectorAll("nav a")].map((a) => a.getAttribute("href")));
  if (!report.menu.includes("#/sectors") || report.menu.includes("#/map")) fail(`the menu's links: ${report.menu.join(" ")}`);
  await page.screenshot({ path: resolve(shots, "01-sectors.png") });
  // 3. A star: click over the plane until a star's card offers its sector, then open it.
  const box = await page.locator("#galia-app canvas").first().boundingBox();
  let found = false;
  for (let gy = 60; gy < box.height - 60 && !found; gy += 18) {
    for (let gx = 40; gx < box.width - 40 && !found; gx += 18) {
      await page.mouse.click(box.x + gx, box.y + gy);
      found = await page.locator("[data-sector-open]").count() > 0;
    }
  }
  if (!found) fail("no star of the SAGE plane offers its sector");
  else {
    await page.locator("[data-sector-open]").click();
    await page.waitForSelector("[data-galia-sector] canvas", { timeout: 60000 });
    await page.waitForFunction(() => window.__galiaSector && window.__galiaSector.models > 0, null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(2500);
    report.sector = await page.evaluate(() => window.__galiaSector);
    await page.screenshot({ path: resolve(shots, "02-sector.png") });
    if (!report.sector || report.sector.planets < 1 || report.sector.ships < 3) fail("the sector shows no planets or ships");
    if (!report.sector || report.sector.models < 1) fail("the sector's ships are not the repository's models");
  }
  // 4. All ships.
  await page.goto(base + "#/ships");
  await page.waitForFunction(() => document.querySelectorAll("ul li button img, ul li button div").length > 30, null, { timeout: 90000 }).catch(() => {});
  report.fleetAll = await page.evaluate(() => document.querySelectorAll("ul li button span.block").length);
  if (report.fleetAll < 60) fail(`the fleet's "all" list shows ${report.fleetAll} ships`);
  await page.screenshot({ path: resolve(shots, "03-fleet-all.png") });
  report.errors = errors.slice(0, 5);
} finally {
  await browser.close();
  server.close();
}
console.log(JSON.stringify(report, null, 1));
if (report.failures.length) { console.error("FAIL\n" + report.failures.join("\n")); process.exit(1); }
console.log("PASS");
