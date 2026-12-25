#!/usr/bin/env node
// Cut the owner's hold kit sheets (art/hold-kits/*.png|webp|jpg, 30.11.2026: "листы с дополнительными текстурками для
// оформления трюмов разных кораблей") into one light atlas per sheet:
//   mini-sim/assets/hold-kits/<sheet>.webp   ≤1024 px, alpha, every item of the sheet packed in shelves
//   mini-sim/assets/hold-kits/<sheet>.json   { size: [w, h], items: [{ i, rect: [x0, y0, x1, y1] (fractions, y down), w, h }] }
//   .qa-artifacts/hold-kits/<sheet>-index.png the sheet with each item's number, to map items to stations
// The sheet's flat grey ground is taken off by a flood fill from the border (grey inside an item stays); parts closer
// than a few pixels are one item (a hologram's sparks stay with it). Runs in Edge, like tools/ring-mobs/cut.mjs.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/hold-kits/cut.mjs [sheet ...]
import { qaBrowser } from "../qa-browser.mjs";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { resolve, dirname, extname, basename } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const src = resolve(root, "art/hold-kits");
const outDir = resolve(root, "mini-sim/assets/hold-kits");
const qaDir = resolve(root, ".qa-artifacts/hold-kits");
await mkdir(outDir, { recursive: true });
await mkdir(qaDir, { recursive: true });
const wanted = process.argv.slice(2);
const sheets = (await readdir(src)).filter((f) => /\.(png|webp|jpe?g)$/i.test(f) && (!wanted.length || wanted.includes(f)));
const MIME = { ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

const browser = await chromium.launch({ ...qaBrowser() });
const summary = [];
try {
  const page = await browser.newPage();
  for (const file of sheets) {
    // The kit's short name from the sheet's: "... 2 Fighter.png" is fighter; the first, unnamed sheet is general.
    const word = basename(file, extname(file)).toLowerCase().match(/(fighter|cargo|science|alien|stealth)/);
    const name = word ? word[1] : "general";
    const data = await readFile(resolve(src, file));
    const url = "data:" + MIME[extname(file).toLowerCase()] + ";base64," + data.toString("base64");
    // Sheets whose items nearly touch need a smaller grouping gap.
    await page.evaluate((gap) => { window.__HOLD_GAP = gap; }, /alien/i.test(file) ? 1 : 6);
    const res = await page.evaluate(async (srcUrl) => {
      const img = new Image();
      img.src = srcUrl;
      await img.decode();
      const W = img.width, H = img.height;
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, 0, 0);
      const px = g.getImageData(0, 0, W, H);
      const d = px.data;
      // The ground colour: the median of the border pixels.
      const border = [];
      for (let x = 0; x < W; x += 4) border.push(x, (H - 1) * W + x);
      for (let y = 0; y < H; y += 4) border.push(y * W, y * W + W - 1);
      const med = [0, 1, 2].map((k) => { const v = border.map((p) => d[p * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; });
      // The ground is a soft grey gradient (lighter in the middle): it grows from the border pixel by pixel while
      // each next pixel is grey (little colour) and close to the one it came from; an item's edge stops it.
      const grey = (p) => { const r = d[p * 4], g2 = d[p * 4 + 1], b2 = d[p * 4 + 2]; return Math.max(r, g2, b2) - Math.min(r, g2, b2) < 22 && Math.abs(r - med[0]) < 70; };
      const near = (p, q) => Math.abs(d[p * 4] - d[q * 4]) + Math.abs(d[p * 4 + 1] - d[q * 4 + 1]) + Math.abs(d[p * 4 + 2] - d[q * 4 + 2]) < 16;
      const bg = new Uint8Array(W * H);
      const stack = [];
      const seed = (p) => { if (!bg[p] && grey(p)) { bg[p] = 1; stack.push(p); } };
      for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
      for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
      while (stack.length) {
        const p = stack.pop();
        const x = p % W, y = (p / W) | 0;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
          if (q < 0 || bg[q] || !grey(q) || !near(p, q)) continue;
          bg[q] = 1;
          stack.push(q);
        }
      }
      // Ground out; a one-pixel soft rim where an item meets it.
      for (let p = 0; p < W * H; p += 1) {
        if (bg[p]) { d[p * 4 + 3] = 0; continue; }
        const x = p % W, y = (p / W) | 0;
        const rim = (x > 0 && bg[p - 1]) || (x < W - 1 && bg[p + 1]) || (y > 0 && bg[p - W]) || (y < H - 1 && bg[p + W]);
        if (rim) d[p * 4 + 3] = 170;
      }
      g.putImageData(px, 0, 0);
      // Items: opaque pixels grouped through a mask widened by GAP (a hologram's sparks stay with it), without
      // merging whole boxes (that chained neighbours into one).
      const GAP = Number(window.__HOLD_GAP || 6);
      const solid = new Uint8Array(W * H);
      for (let p = 0; p < W * H; p += 1) solid[p] = d[p * 4 + 3] >= 40 ? 1 : 0;
      const wide = new Uint8Array(W * H), tmp = new Uint8Array(W * H);
      for (let y = 0; y < H; y += 1) { let run = -1e9; for (let x = 0; x < W; x += 1) { if (solid[y * W + x]) run = x; tmp[y * W + x] = x - run <= GAP ? 1 : 0; } run = 1e9; for (let x = W - 1; x >= 0; x -= 1) { if (solid[y * W + x]) run = x; if (run - x <= GAP) tmp[y * W + x] = 1; } }
      for (let x = 0; x < W; x += 1) { let run = -1e9; for (let y = 0; y < H; y += 1) { if (tmp[y * W + x]) run = y; wide[y * W + x] = y - run <= GAP ? 1 : 0; } run = 1e9; for (let y = H - 1; y >= 0; y -= 1) { if (tmp[y * W + x]) run = y; if (run - y <= GAP) wide[y * W + x] = 1; } }
      const label = new Int32Array(W * H).fill(-1), boxes = [];
      for (let p0 = 0; p0 < W * H; p0 += 1) {
        if (label[p0] >= 0 || !wide[p0]) continue;
        const b = [W, H, 0, 0, 0];
        const st = [p0];
        label[p0] = boxes.length;
        while (st.length) {
          const p = st.pop();
          const x = p % W, y = (p / W) | 0;
          if (solid[p]) { if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; b[4] += 1; }
          for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
            if (q < 0 || label[q] >= 0 || !wide[q]) continue;
            label[q] = boxes.length;
            st.push(q);
          }
        }
        boxes.push(b);
      }
      let list = boxes.filter((b) => b[4] > 30);
      list = list.filter((b) => b[4] > 900 && (b[2] - b[0]) > 14 && (b[3] - b[1]) > 14);
      // Reading order: rows by the box centre, then left to right.
      list.sort((a, b) => (Math.abs((a[1] + a[3]) - (b[1] + b[3])) > (a[3] - a[1]) ? (a[1] + a[3]) - (b[1] + b[3]) : a[0] - b[0]));
      // Pack: shelves into a 1024-wide atlas, the scale chosen so it fits 1024 high.
      const PAD = 4, ATLAS = 1024;
      const pack = (s) => {
        let x = PAD, y = PAD, row = 0; const at = [];
        for (const b of list) {
          const w = Math.ceil((b[2] - b[0] + 1) * s), h = Math.ceil((b[3] - b[1] + 1) * s);
          if (x + w + PAD > ATLAS) { x = PAD; y += row + PAD; row = 0; }
          at.push([x, y, w, h]); x += w + PAD; row = Math.max(row, h);
        }
        return { at, height: y + row + PAD };
      };
      let s = 1, packed = pack(s);
      while (packed.height > ATLAS && s > 0.05) { s *= 0.94; packed = pack(s); }
      const atlas = document.createElement("canvas");
      atlas.width = ATLAS; atlas.height = Math.min(ATLAS, Math.max(64, 1 << Math.ceil(Math.log2(packed.height))));
      const ag = atlas.getContext("2d");
      ag.imageSmoothingQuality = "high";
      const items = list.map((b, i) => {
        const [x, y, w, h] = packed.at[i];
        ag.drawImage(c, b[0], b[1], b[2] - b[0] + 1, b[3] - b[1] + 1, x, y, w, h);
        return { i, rect: [x / atlas.width, y / atlas.height, (x + w) / atlas.width, (y + h) / atlas.height], w, h, sheet: [b[0], b[1], b[2], b[3]] };
      });
      // The numbered index for the eye.
      const idx = document.createElement("canvas");
      idx.width = W; idx.height = H;
      const ig = idx.getContext("2d");
      ig.drawImage(img, 0, 0);
      ig.font = "bold 28px sans-serif";
      list.forEach((b, i) => {
        ig.strokeStyle = "#ff3b3b"; ig.lineWidth = 3; ig.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        ig.fillStyle = "#000"; ig.fillRect(b[0], b[1], 44, 32);
        ig.fillStyle = "#fff"; ig.fillText(String(i), b[0] + 4, b[1] + 26);
      });
      return {
        size: [atlas.width, atlas.height], scale: s, ground: med, items,
        atlas: atlas.toDataURL("image/webp", 0.86), index: idx.toDataURL("image/png"),
      };
    }, url);
    await writeFile(resolve(outDir, name + ".webp"), Buffer.from(res.atlas.split(",")[1], "base64"));
    await writeFile(resolve(outDir, name + ".json"), JSON.stringify({ sheet: file, size: res.size, items: res.items.map(({ i, rect, w, h }) => ({ i, rect: rect.map((v) => +v.toFixed(5)), w, h })) }, null, 1));
    await writeFile(resolve(qaDir, name + "-index.png"), Buffer.from(res.index.split(",")[1], "base64"));
    summary.push({ sheet: file, name, items: res.items.length, size: res.size, scale: +res.scale.toFixed(2), ground: res.ground });
  }
} finally {
  await browser.close();
}
// The atlases for the page: one script the hold reads (mini-sim/assets/js/hold-kits-atlas.js).
const atlas = {};
for (const f of (await readdir(outDir)).filter((n) => n.endsWith(".json")).sort()) {
  const j = JSON.parse(await readFile(resolve(outDir, f), "utf8"));
  atlas[basename(f, ".json")] = { file: basename(f, ".json") + ".webp", size: j.size, items: j.items.map((it) => [...it.rect, it.w, it.h]) };
}
await writeFile(resolve(root, "mini-sim/assets/js/hold-kits-atlas.js"), [
  "/* Generated by tools/hold-kits/cut.mjs from art/hold-kits/ (the owner's sheets, 30.11.2026). Do not edit by hand.",
  "   Each item: [x0, y0, x1, y1] as fractions of the atlas (y down), then its width and height in atlas pixels. */",
  "(function (root) {",
  "  root.BCMHoldKitAtlas = " + JSON.stringify(atlas) + ";",
  "})(typeof window !== \"undefined\" ? window : globalThis);",
  "",
].join("\n"));
console.log(JSON.stringify(summary, null, 1));
