#!/usr/bin/env node
// Cut the owner's ONI asteroid sheets (art/oni-asteroids/, 20.11.2026; owner 01.12.2026: "Чем дальше от onicss тем
// меньше медведей и звёзд должно быть, но в целом тут много деталей именно для построения тех зон") into one light atlas:
//   mini-sim/assets/oni-asteroids/oni-zone.webp   ≤1024 px, alpha: the stencils (bears, stars, stripes, claws) and the
//                                                 growths (crystal druses, glowing mushrooms)
//   mini-sim/assets/js/oni-zone-atlas.js          window.BCMOniZoneAtlas = { file, size, decals: [...], growths: [...] }
//   .qa-artifacts/oni-asteroids/<sheet>-index.png each region's items numbered, to choose them (PICK below)
// The sheets' ground is black: it is taken off by a flood from each region's border through dark pixels.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/oni-asteroids/cut.mjs [--index]
import { qaBrowser } from "../qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const outDir = resolve(root, "mini-sim/assets/oni-asteroids");
const qaDir = resolve(root, ".qa-artifacts/oni-asteroids");
await mkdir(outDir, { recursive: true });
await mkdir(qaDir, { recursive: true });

// Regions of each sheet (fractions x0, y0, x1, y1) and what they hold.
const REGIONS = [
  { sheet: "oni-asteroids-tiles.webp", id: "tiles-stamps", rect: [0.0, 0.565, 1.0, 0.675] },
  { sheet: "oni-asteroids-tiles.webp", id: "tiles-items", rect: [0.0, 0.665, 1.0, 1.0] },
  { sheet: "oni-asteroids-a.webp", id: "a-stamps", rect: [0.0, 0.775, 1.0, 0.86] },
  { sheet: "oni-asteroids-a.webp", id: "a-items", rect: [0.0, 0.86, 1.0, 1.0] },
];
// Chosen from the index images: region id -> item numbers, by use.
const PICK = JSON.parse(await readFile(resolve(root, "tools/oni-asteroids/pick.json"), "utf8").catch(() => "{}"));
const indexOnly = process.argv.includes("--index") || !Object.keys(PICK).length;

const browser = await chromium.launch({ ...qaBrowser() });
const cut = {};
try {
  const page = await browser.newPage();
  for (const R of REGIONS) {
    const data = await readFile(resolve(root, "art/oni-asteroids", R.sheet));
    const res = await page.evaluate(async ({ srcUrl, rect }) => {
      const img = new Image();
      img.src = srcUrl;
      await img.decode();
      const X0 = Math.round(rect[0] * img.width), Y0 = Math.round(rect[1] * img.height);
      const W = Math.round((rect[2] - rect[0]) * img.width), H = Math.round((rect[3] - rect[1]) * img.height);
      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d", { willReadFrequently: true });
      g.drawImage(img, X0, Y0, W, H, 0, 0, W, H);
      const px = g.getImageData(0, 0, W, H);
      const d = px.data;
      // Black ground: dark pixels, grown from the region's border while the next is dark too.
      const dark = (p) => Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]) < 34;
      const bg = new Uint8Array(W * H);
      const stack = [];
      const seed = (p) => { if (!bg[p] && dark(p)) { bg[p] = 1; stack.push(p); } };
      for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
      for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
      while (stack.length) {
        const p = stack.pop();
        const x = p % W, y = (p / W) | 0;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
          if (q < 0 || bg[q] || !dark(q)) continue;
          bg[q] = 1;
          stack.push(q);
        }
      }
      // Ground out; near-black inside a stencil fades (sprayed paint), a soft rim at the edge.
      for (let p = 0; p < W * H; p += 1) {
        if (bg[p]) { d[p * 4 + 3] = 0; continue; }
        const m = Math.max(d[p * 4], d[p * 4 + 1], d[p * 4 + 2]);
        if (m < 50) d[p * 4 + 3] = Math.round(255 * (m - 20) / 30 > 0 ? 255 * (m - 20) / 30 : 0);
      }
      g.putImageData(px, 0, 0);
      const solid = new Uint8Array(W * H);
      for (let p = 0; p < W * H; p += 1) solid[p] = d[p * 4 + 3] >= 60 ? 1 : 0;
      const GAP = 3;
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
      let list = boxes.filter((b) => b[4] > 400 && (b[2] - b[0]) > 16 && (b[3] - b[1]) > 16);
      list.sort((a, b) => (Math.abs((a[1] + a[3]) - (b[1] + b[3])) > (a[3] - a[1]) ? (a[1] + a[3]) - (b[1] + b[3]) : a[0] - b[0]));
      const crops = list.map((b) => {
        const k = document.createElement("canvas");
        k.width = b[2] - b[0] + 1; k.height = b[3] - b[1] + 1;
        k.getContext("2d").drawImage(c, b[0], b[1], k.width, k.height, 0, 0, k.width, k.height);
        return k.toDataURL("image/png");
      });
      const idx = document.createElement("canvas");
      idx.width = W; idx.height = H;
      const ig = idx.getContext("2d");
      ig.fillStyle = "#406080"; ig.fillRect(0, 0, W, H);
      ig.drawImage(c, 0, 0);
      ig.font = "bold 18px sans-serif";
      list.forEach((b, i) => {
        ig.strokeStyle = "#ff3b3b"; ig.lineWidth = 2; ig.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        ig.fillStyle = "#000"; ig.fillRect(b[0], b[1], 30, 22);
        ig.fillStyle = "#fff"; ig.fillText(String(i), b[0] + 3, b[1] + 17);
      });
      return { crops, sizes: list.map((b) => [b[2] - b[0] + 1, b[3] - b[1] + 1]), index: idx.toDataURL("image/png") };
    }, { srcUrl: "data:image/webp;base64," + data.toString("base64"), rect: R.rect });
    await writeFile(resolve(qaDir, R.id + "-index.png"), Buffer.from(res.index.split(",")[1], "base64"));
    cut[R.id] = res;
    console.log(R.id, res.crops.length, "items");
  }
  if (indexOnly) { console.log("index images in .qa-artifacts/oni-asteroids; fill tools/oni-asteroids/pick.json"); process.exit(0); }

  // Pack the picked items: decals then growths, shelves into 1024, scaled to fit.
  const picked = [];
  for (const use of ["decals", "growths"]) for (const [rid, nums] of Object.entries(PICK[use] || {})) for (const n of nums) {
    if (!cut[rid] || !cut[rid].crops[n]) throw new Error("no item " + rid + "#" + n);
    picked.push({ use, rid, n, url: cut[rid].crops[n], size: cut[rid].sizes[n], kind: (PICK.kinds && PICK.kinds[rid + "#" + n]) || "" });
  }
  const res = await page.evaluate(async (items) => {
    const imgs = await Promise.all(items.map(async (it) => { const im = new Image(); im.src = it.url; await im.decode(); return im; }));
    const PAD = 4, ATLAS = 1024;
    const pack = (s) => {
      let x = PAD, y = PAD, row = 0; const at = [];
      items.forEach((it) => {
        const w = Math.ceil(it.size[0] * s), h = Math.ceil(it.size[1] * s);
        if (x + w + PAD > ATLAS) { x = PAD; y += row + PAD; row = 0; }
        at.push([x, y, w, h]); x += w + PAD; row = Math.max(row, h);
      });
      return { at, height: y + row + PAD };
    };
    let s = 1, packed = pack(s);
    while (packed.height > ATLAS && s > 0.05) { s *= 0.95; packed = pack(s); }
    const atlas = document.createElement("canvas");
    atlas.width = ATLAS; atlas.height = Math.min(ATLAS, Math.max(64, 1 << Math.ceil(Math.log2(packed.height))));
    const ag = atlas.getContext("2d");
    ag.imageSmoothingQuality = "high";
    const out = items.map((it, i) => {
      const [x, y, w, h] = packed.at[i];
      ag.drawImage(imgs[i], x, y, w, h);
      return { use: it.use, kind: it.kind, rect: [x / atlas.width, y / atlas.height, (x + w) / atlas.width, (y + h) / atlas.height].map((v) => +v.toFixed(5)), w, h };
    });
    return { size: [atlas.width, atlas.height], scale: s, items: out, atlas: atlas.toDataURL("image/webp", 0.86) };
  }, picked);
  await writeFile(resolve(outDir, "oni-zone.webp"), Buffer.from(res.atlas.split(",")[1], "base64"));
  const atlas = {
    file: "oni-zone.webp", size: res.size,
    decals: res.items.filter((i) => i.use === "decals").map((i) => [...i.rect, i.w, i.h]),
    growths: res.items.filter((i) => i.use === "growths").map((i) => [...i.rect, i.w, i.h, i.kind]),
  };
  await writeFile(resolve(root, "mini-sim/assets/js/oni-zone-atlas.js"), [
    "/* Generated by tools/oni-asteroids/cut.mjs from art/oni-asteroids/ (the owner's sheets, 20.11.2026). Do not edit by hand.",
    "   decals: the ONI stencils (bears, stars, stripes, claws); growths: crystal druses and glowing mushrooms (kind 'crystal'|'mushroom').",
    "   Each item: [x0, y0, x1, y1] as fractions of the atlas (y down), then its width and height in atlas pixels. */",
    "(function (root) {",
    "  root.BCMOniZoneAtlas = " + JSON.stringify(atlas) + ";",
    "})(typeof window !== \"undefined\" ? window : globalThis);",
    "",
  ].join("\n"));
  console.log(JSON.stringify({ size: res.size, scale: +res.scale.toFixed(2), decals: atlas.decals.length, growths: atlas.growths.length }));
} finally {
  await browser.close();
}
