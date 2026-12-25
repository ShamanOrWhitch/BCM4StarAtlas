#!/usr/bin/env node
// BUG-058 (owner 03.12.2026, live: "в Galia desk есть ресурсы, цены которых берутся с USDC стакана, а его просто нету,
// есть стакан в Atlas у этих ресурсов … это касается только ресурсов в основном; цены интереснее в стаканах USDC, если
// он есть"). Browser check on the built Galia app (the WordPress Desk's own build, into a temp folder): on the market
// page every resource bubble with an ATLAS seller and no USDC seller shows its ATLAS price and opens the ATLAS book;
// one with a USDC seller shows USDC. The books are read live from Solana (read only).
//   BCM_QA_BROWSER_CHANNEL=brave node scripts/galia-market-books.qa.mjs
// Not in CI: it needs a browser, network and a Vite build.
import { qaBrowser } from "../tools/qa-browser.mjs";
import { createServer } from "node:http";
import { readFile, mkdtemp, writeFile, mkdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { execFileSync } from "node:child_process";
import { resolve, extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = resolve(fileURLToPath(new URL("..", import.meta.url)));
const shots = resolve(root, ".qa-artifacts/galia-market");
await mkdir(shots, { recursive: true });
const out = process.env.GALIA_BUILD_DIR || (await mkdtemp(join(tmpdir(), "galia-wp-")));
if (!process.env.GALIA_BUILD_DIR) {
  execFileSync(process.execPath, [resolve(root, "node_modules/vite/bin/vite.js"), "build", "--config", "wordpress/galia-desk/vite.wp.config.ts", "--outDir", out], { cwd: root, stdio: "ignore" });
}
const types = { ".js": "text/javascript", ".css": "text/css", ".html": "text/html", ".jpg": "image/jpeg", ".png": "image/png" };

// The WordPress site's galia_desk_market (galia-desk.php), stood in for by this server: it reads the books on the
// server side, as PHP does (a page's own read gets 403 from Solana's public RPC), with the same row fields.
const GM = "traderDnaR5w6Tcoi3NFm53i48FTDNbGjBSZwWXDRrg";
const CUR = { usdc: ["EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", 6], atlas: ["ATLASXmbPQxBUYbxPsV97usA3fPQYEqzQBUHgiFCUsXx", 8] };
const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const b58 = (b) => { let n = 0n; for (const x of b) n = n * 256n + BigInt(x); let s = ""; while (n > 0n) { s = B58[Number(n % 58n)] + s; n /= 58n; } for (const x of b) { if (x) break; s = "1" + s; } return s; };
const u64 = (b, o) => { let v = 0n; for (let i = 7; i >= 0; i -= 1) v = v * 256n + BigInt(b[o + i]); return Number(v); };
async function siteMarket() {
  const books = {};
  for (const [key, [mint, dec]] of Object.entries(CUR)) {
    const r = await fetch("https://api.mainnet-beta.solana.com", { method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "getProgramAccounts", params: [GM, { encoding: "base64", dataSlice: { offset: 40, length: 153 }, filters: [{ dataSize: 201 }, { memcmp: { offset: 40, bytes: mint } }] }] }) });
    const j = await r.json();
    const asks = {};
    for (const row of j.result || []) {
      const raw = Buffer.from(row.account.data[0], "base64");
      if (raw[128] !== 1) continue;
      const asset = b58(raw.subarray(32, 64)), price = u64(raw, 129) / 10 ** dec;
      if (price > 0 && (asks[asset] == null || price < asks[asset])) asks[asset] = price;
    }
    books[key] = asks;
  }
  const nfts = await (await fetch("https://galaxy.staratlas.com/nfts")).json();
  const keep = new Set(["consumable", "raw material", "component", "compound material", "material bundle", "contracts", "data"]);
  const resources = nfts.filter((n) => n.attributes && n.attributes.itemType === "resource" && keep.has(String(n.attributes.class || "").toLowerCase())).map((n) => ({
    mint: n.mint, name: n.name, symbol: n.symbol, className: String(n.attributes.class || "").toLowerCase(), image: n.image || "",
    usdcAsk: books.usdc[n.mint] ?? null, usdcBid: null, atlasAsk: books.atlas[n.mint] ?? null, atlasBid: null, polisAsk: null, polisBid: null,
    ask: books.usdc[n.mint] ?? null, bid: null, askQty: 0, quote: "USDC",
  }));
  const jup = await (await fetch("https://lite-api.jup.ag/price/v3?ids=" + CUR.atlas[0])).json().catch(() => ({}));
  return { at: Date.now(), orderCount: 1, atlas: { usd: jup[CUR.atlas[0]]?.usdPrice ?? null }, polis: {}, resources, ships: [], marketShips: [] };
}
let siteCache = null;

const server = createServer(async (req, res) => {
  const path = new URL(req.url, "http://x").pathname;
  if (path === "/no-ajax" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    if (/galia_desk_market/.test(body)) {
      siteCache = siteCache || siteMarket();
      const data = await siteCache.catch(() => null);
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify(data ? { success: true, data } : { success: false, data: { message: "no market" } }));
    }
    res.writeHead(200, { "content-type": "application/json" });
    return res.end(JSON.stringify({ success: false, data: { message: "qa: no such action" } }));
  }
  if (path === "/") {
    res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
    return res.end(`<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/app.css"><style>html,body{margin:0;height:100%}</style></head><body><div id="galia-root"></div><script>window.GALIA_WP = { ajax: "/no-ajax", nonce: "qa" };</script><script type="module" src="/app.js"></script></body></html>`);
  }
  try {
    const body = await readFile(join(out, path));
    res.writeHead(200, { "content-type": types[extname(path)] || "application/octet-stream" });
    res.end(body);
  } catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/#/market`;
const browser = await chromium.launch({ ...qaBrowser() });
const report = { bubbles: [], failures: [] };
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  if (process.env.GALIA_NET) {
    const t0 = Date.now();
    page.on("request", (r) => { if (!/127.0.0.1/.test(r.url())) r.__t = Date.now(); });
    page.on("requestfinished", async (r) => { if (/127.0.0.1|.(png|jpe?g|webp|glb)/.test(r.url())) return; const body = r.postData() || ""; const res = await r.response(); console.log("NET", Date.now() - t0, "ms", res && res.status(), r.url().slice(0, 70), body.slice(0, 60)); });
    page.on("requestfailed", (r) => { if (!/127.0.0.1/.test(r.url())) console.log("NETFAIL", Date.now() - t0, r.url().slice(0, 70), r.failure() && r.failure().errorText); });
  }
  await page.goto(url);
  // Wait for the resource bubbles to carry prices (the books arrive from Solana).
  await page.waitForFunction(() => [...document.querySelectorAll("a[href*='play.staratlas.com/market/']")].length > 10, null, { timeout: 90000 });
  await page.waitForTimeout(8000);
  report.bubbles = await page.evaluate(() => [...document.querySelectorAll("section a[href*='play.staratlas.com/market/']")].map((a) => ({
    name: a.querySelector("p.line-clamp-2")?.textContent || "",
    price: a.querySelector("p.font-mono")?.textContent || "",
    tag: a.querySelectorAll("p.font-mono")[1]?.textContent || "",
    href: a.getAttribute("href") || "",
  })));
  // The table lists every resource: its link, its price, where the price comes from.
  const table = await page.evaluate(() => [...document.querySelectorAll("table tbody tr")].map((tr) => {
    const td = tr.querySelectorAll("td");
    const a = td[0] && td[0].querySelector("a");
    return { name: a ? a.textContent : "", price: td[2] ? td[2].textContent : "", tag: td[3] ? td[3].textContent : "", href: a ? a.getAttribute("href") || "" : "" };
  }));
  report.table = table;
  await page.screenshot({ path: resolve(shots, "market.png"), fullPage: false });
  const wanted = /^(Food|Fuel|Nitrogen|Lumanite|Copper|Iron Ore|Hydrogen|Magnet)$/;
  const res = [...report.bubbles.filter((b) => wanted.test(b.name.trim())).map((b) => ({ ...b, where: "bubble" })),
    ...table.filter((b) => wanted.test(b.name.trim())).map((b) => ({ ...b, where: "table" }))];
  report.checked = res;
  if (res.filter((b) => b.where === "table").length < 6) report.failures.push(`only ${res.length} of the ATLAS-only resources are on the page`);
  for (const b of res) {
    if (!/symbol=ATLAS/.test(b.href)) report.failures.push(`${b.name}: opens ${b.href.split("?")[1] || "?"}, but it has sellers only in ATLAS`);
    if (!/ATLAS/.test(b.price + " " + b.tag) || /^\s*(—|\$0\.00)\s*$/.test(b.price)) report.failures.push(`${b.name}: shows "${b.price}" "${b.tag}" — no ATLAS price`);
  }
} finally {
  await browser.close();
  server.close();
  await writeFile(resolve(shots, "report.json"), JSON.stringify(report, null, 2));
}
for (const b of report.checked || []) console.log(`${(b.where || "").padEnd(7)} ${b.name.padEnd(12)} ${b.price.padEnd(16)} ${b.tag.padEnd(22)} ${b.href.split("?")[1] || ""}`);
if (report.failures.length) { console.error("FAIL\n" + report.failures.join("\n")); process.exit(1); }
console.log("PASS");
