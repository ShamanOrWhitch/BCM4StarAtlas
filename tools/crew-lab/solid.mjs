#!/usr/bin/env node
// Figures made from the pictures of the NFTs: the picture, every side, the limbs bent, the head close by.
// HEAD=1 shows the head from six sides in the lower row, HANDS=1 the hands and the hips.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/crew-lab/solid.mjs <folder of full pictures <number>.png> <label> <number ...>
// Without a full picture the light cutout of assets/crew-cut is used. Output: .qa-artifacts/crew-solid/<number>-<label>.png
import { createServer } from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { mkdir, readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { qaBrowser } from "../qa-browser.mjs";

const [folder, label, ...numbers] = process.argv.slice(2), root = resolve(fileURLToPath(new URL("../..", import.meta.url))), out = resolve(root, ".qa-artifacts/crew-solid");
const roster = JSON.parse(readFileSync(resolve(root, "mini-sim/assets/crew-roster.json"), "utf8"));
const server = createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname), full = /^\/full\/(\d+)\.png$/.exec(path);
  try {
    const file = full ? resolve(folder, full[1] + ".png") : resolve(root, "." + path); if (!full && !file.startsWith(root + sep)) throw Error("outside");
    const body = await readFile(file); res.writeHead(200, { "content-type": { ".html": "text/html; charset=utf-8", ".js": "text/javascript" }[extname(path)] || "application/octet-stream" }); res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r)); await mkdir(out, { recursive: true });
const browser = await chromium.launch({ ...qaBrowser() }), todo = [...numbers]; let bad = 0;
try {
  await Promise.all(Array.from({ length: 3 }, async () => {
    const page = await browser.newPage({ viewport: { width: 1680, height: 1000 } });
    for (let n; (n = todo.shift());) {
      const row = roster.find((c) => c.image.includes(`/${n}_full`)), image = existsSync(resolve(folder, n + ".png")) ? `/full/${n}.png` : `/mini-sim/assets/crew-cut/${n}.webp`;
      await page.goto(`http://127.0.0.1:${server.address().port}/tools/crew-lab/solid.html?` + new URLSearchParams({ ...(process.env.HEAD ? { head: "1" } : {}), ...(process.env.HANDS ? { hands: "1" } : {}), image, species: row.species, sex: row.sex, suit: (row.traits.find((t) => t.trait === "Suit") || row.traits.find((t) => t.trait === "Body"))?.value ?? "" }));
      await page.waitForFunction(() => window.__ready, null, { timeout: 40000 }); const state = await page.evaluate(() => window.__ready); if (state.error) bad++;
      await page.screenshot({ path: resolve(out, `${n}-${label}.png`) }); console.log(n, JSON.stringify(state));
    }
  }));
} finally { await browser.close(); server.close(); }
if (bad) process.exitCode = 1;
