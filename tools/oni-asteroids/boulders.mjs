#!/usr/bin/env node
// Cut the big boulders of the owner's ONI sheets (art/oni-asteroids/a, c, d; owner 02.12.2026: "Да, глыбы") into atlases,
// with each boulder's outline, so the game can raise a 3D boulder whose face is the owner's picture:
//   mini-sim/assets/oni-asteroids/boulders-<set>.webp   ≤1024 px: set graffiti (bears, stars, stripes), growth (crystals,
//                                                       mushrooms), bare (plain rock)
//   mini-sim/assets/js/oni-boulders-atlas.js            window.BCMOniBoulderAtlas = { <set>: { file, size, items: [
//                                                       { rect: [x0, y0, x1, y1] (fractions, y down), w, h, outline: [64 radii] } ] } }
//   .qa-artifacts/oni-asteroids/boulders-<region>-index.png  items numbered (choose in boulders-pick.json)
// outline[k]: how far the boulder reaches from its box centre at the angle 2πk/64 (0 = +x, counter-clockwise, y up),
// in box half-sizes (1 = the box edge along x or y).
//   BCM_QA_BROWSER_CHANNEL=brave node tools/oni-asteroids/boulders.mjs [--index]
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

const REGIONS = [
  { sheet: "oni-asteroids-a.webp", id: "a1", rect: [0, 0, 1, 0.34] },
  { sheet: "oni-asteroids-a.webp", id: "a2", rect: [0, 0.34, 1, 0.67] },
  { sheet: "oni-asteroids-c.webp", id: "c1", rect: [0, 0, 1, 0.265] },
  { sheet: "oni-asteroids-c.webp", id: "c2", rect: [0, 0.262, 1, 0.47] },
  { sheet: "oni-asteroids-c.webp", id: "c3", rect: [0, 0.465, 1, 0.66] },
  { sheet: "oni-asteroids-c.webp", id: "c4", rect: [0, 0.655, 1, 0.795] },
  { sheet: "oni-asteroids-d.webp", id: "d1", rect: [0, 0, 1, 0.385] },
  { sheet: "oni-asteroids-d.webp", id: "d2", rect: [0, 0.375, 1, 0.545] },
  { sheet: "oni-asteroids-d.webp", id: "d3", rect: [0, 0.535, 0.6, 0.705] },
  // Stone surface tiles (02.12.2026: "простая текстура камня серого … на тех листах полно вариантов"): far fields.
  { sheet: "oni-asteroids-a.webp", id: "ta", rect: [0, 0.665, 1, 0.77] },
  { sheet: "oni-asteroids-c.webp", id: "tc", rect: [0.635, 0.79, 0.87, 0.997] },
  { sheet: "oni-asteroids-d.webp", id: "td", rect: [0, 0.795, 0.675, 0.997] },
];
const PICK = JSON.parse(await readFile(resolve(root, "tools/oni-asteroids/boulders-pick.json"), "utf8").catch(() => "{}"));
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
      // Ground: like the region's border (dark, little colour), grown from it.
      const border = [];
      for (let x = 0; x < W; x += 3) border.push(x, (H - 1) * W + x);
      for (let y = 0; y < H; y += 3) border.push(y * W, y * W + W - 1);
      const med = [0, 1, 2].map((k) => { const v = border.map((p) => d[p * 4 + k]).sort((a, b) => a - b); return v[v.length >> 1]; });
      const groundLike = (p) => {
        const r = d[p * 4], gg = d[p * 4 + 1], b = d[p * 4 + 2];
        return Math.abs(r - med[0]) + Math.abs(gg - med[1]) + Math.abs(b - med[2]) < 42 && Math.max(r, gg, b) - Math.min(r, gg, b) < 26;
      };
      const bg = new Uint8Array(W * H);
      const stack = [];
      const seed = (p) => { if (!bg[p] && groundLike(p)) { bg[p] = 1; stack.push(p); } };
      for (let x = 0; x < W; x += 1) { seed(x); seed((H - 1) * W + x); }
      for (let y = 0; y < H; y += 1) { seed(y * W); seed(y * W + W - 1); }
      while (stack.length) {
        const p = stack.pop();
        const x = p % W, y = (p / W) | 0;
        for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
          if (q < 0 || bg[q] || !groundLike(q)) continue;
          bg[q] = 1;
          stack.push(q);
        }
      }
      for (let p = 0; p < W * H; p += 1) if (bg[p]) d[p * 4 + 3] = 0;
      g.putImageData(px, 0, 0);
      const solid = new Uint8Array(W * H);
      for (let p = 0; p < W * H; p += 1) solid[p] = d[p * 4 + 3] > 60 ? 1 : 0;
      // Items: 4-connected solid parts; big ones only (boulders).
      const label = new Int32Array(W * H).fill(-1), boxes = [];
      for (let p0 = 0; p0 < W * H; p0 += 1) {
        if (label[p0] >= 0 || !solid[p0]) continue;
        const b = [W, H, 0, 0, 0, boxes.length];
        const st = [p0];
        label[p0] = boxes.length;
        while (st.length) {
          const p = st.pop();
          const x = p % W, y = (p / W) | 0;
          if (x < b[0]) b[0] = x; if (y < b[1]) b[1] = y; if (x > b[2]) b[2] = x; if (y > b[3]) b[3] = y; b[4] += 1;
          for (const q of [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, y > 0 ? p - W : -1, y < H - 1 ? p + W : -1]) {
            if (q < 0 || label[q] >= 0 || !solid[q]) continue;
            label[q] = boxes.length;
            st.push(q);
          }
        }
        boxes.push(b);
      }
      let list = boxes.filter((b) => b[4] > 5000 && (b[2] - b[0]) > 70 && (b[3] - b[1]) > 70);
      // Tiles stand in a grid: reading order (rows, then left to right).
      list.sort((p, q) => (Math.abs((p[1] + p[3]) - (q[1] + q[3])) > (p[3] - p[1]) ? (p[1] + p[3]) - (q[1] + q[3]) : p[0] - q[0]));
      const items = list.map((b) => {
        const bw = b[2] - b[0] + 1, bh = b[3] - b[1] + 1;
        const k = document.createElement("canvas");
        k.width = bw; k.height = bh;
        const kg = k.getContext("2d");
        // Only this item's pixels (a neighbour's corner inside the box stays out).
        const part = kg.createImageData(bw, bh);
        for (let y = 0; y < bh; y += 1) for (let x = 0; x < bw; x += 1) {
          const p = (b[1] + y) * W + (b[0] + x);
          if (label[p] !== b[5]) continue;
          const o = (y * bw + x) * 4;
          part.data[o] = d[p * 4]; part.data[o + 1] = d[p * 4 + 1]; part.data[o + 2] = d[p * 4 + 2]; part.data[o + 3] = d[p * 4 + 3];
        }
        kg.putImageData(part, 0, 0);
        // Outline: from the box centre along 64 angles (y up), the last pixel of the item, in box half-sizes.
        const cx = (bw - 1) / 2, cy = (bh - 1) / 2, hw = bw / 2, hh = bh / 2;
        const outline = [];
        for (let a = 0; a < 64; a += 1) {
          const t = (a / 64) * Math.PI * 2, ux = Math.cos(t), uy = -Math.sin(t);
          let last = 0.2;
          for (let s = 0; s <= 1.5; s += 0.01) {
            const x = Math.round(cx + ux * s * hw), y = Math.round(cy + uy * s * hh);
            if (x < 0 || y < 0 || x >= bw || y >= bh) break;
            if (part.data[(y * bw + x) * 4 + 3] > 60) last = s;
          }
          outline.push(last);
        }
        const smooth = outline.map((v, i) => { const w3 = [outline[(i + 63) % 64], v, outline[(i + 1) % 64]].sort((p, q) => p - q); return +w3[1].toFixed(3); });
        return { url: k.toDataURL("image/png"), size: [bw, bh], outline: smooth };
      });
      const idx = document.createElement("canvas");
      idx.width = W; idx.height = H;
      const ig = idx.getContext("2d");
      ig.fillStyle = "#406080"; ig.fillRect(0, 0, W, H);
      ig.drawImage(c, 0, 0);
      ig.font = "bold 26px sans-serif";
      list.forEach((b, i) => {
        ig.strokeStyle = "#ff3b3b"; ig.lineWidth = 3; ig.strokeRect(b[0], b[1], b[2] - b[0], b[3] - b[1]);
        ig.fillStyle = "#000"; ig.fillRect(b[0], b[1], 36, 30);
        ig.fillStyle = "#fff"; ig.fillText(String(i), b[0] + 4, b[1] + 24);
      });
      return { items, index: idx.toDataURL("image/png") };
    }, { srcUrl: "data:image/webp;base64," + data.toString("base64"), rect: R.rect });
    await writeFile(resolve(qaDir, "boulders-" + R.id + "-index.png"), Buffer.from(res.index.split(",")[1], "base64"));
    cut[R.id] = res.items;
    console.log(R.id, res.items.length, "boulders");
  }
  if (indexOnly) { console.log("fill tools/oni-asteroids/boulders-pick.json"); process.exit(0); }

  const atlases = {};
  for (const [set, picks] of Object.entries(PICK)) {
    const items = [];
    for (const [rid, nums] of Object.entries(picks)) for (const n of nums) {
      if (!cut[rid] || !cut[rid][n]) throw new Error("no boulder " + rid + "#" + n);
      items.push(cut[rid][n]);
    }
    const res = await page.evaluate(async (list) => {
      const imgs = await Promise.all(list.map(async (it) => { const im = new Image(); im.src = it.url; await im.decode(); return im; }));
      const PAD = 3, ATLAS = 1024;
      const pack = (s) => {
        let x = PAD, y = PAD, row = 0; const at = [];
        list.forEach((it) => {
          const w = Math.ceil(it.size[0] * s), h = Math.ceil(it.size[1] * s);
          if (x + w + PAD > ATLAS) { x = PAD; y += row + PAD; row = 0; }
          at.push([x, y, w, h]); x += w + PAD; row = Math.max(row, h);
        });
        return { at, height: y + row + PAD };
      };
      let s = 1, packed = pack(s);
      while (packed.height > ATLAS && s > 0.05) { s *= 0.96; packed = pack(s); }
      const atlas = document.createElement("canvas");
      atlas.width = ATLAS; atlas.height = Math.min(ATLAS, Math.max(64, 1 << Math.ceil(Math.log2(packed.height))));
      const ag = atlas.getContext("2d");
      ag.imageSmoothingQuality = "high";
      const out = list.map((it, i) => {
        const [x, y, w, h] = packed.at[i];
        ag.drawImage(imgs[i], x, y, w, h);
        return { rect: [x / atlas.width, y / atlas.height, (x + w) / atlas.width, (y + h) / atlas.height].map((v) => +v.toFixed(5)), w, h, outline: it.outline };
      });
      return { size: [atlas.width, atlas.height], scale: s, items: out, atlas: atlas.toDataURL("image/webp", 0.86) };
    }, items);
    await writeFile(resolve(outDir, "boulders-" + set + ".webp"), Buffer.from(res.atlas.split(",")[1], "base64"));
    atlases[set] = { file: "boulders-" + set + ".webp", size: res.size, items: res.items };
    console.log(set, res.items.length, "boulders, scale", res.scale.toFixed(2));
  }
  await writeFile(resolve(root, "mini-sim/assets/js/oni-boulders-atlas.js"), [
    "/* Generated by tools/oni-asteroids/boulders.mjs from art/oni-asteroids/ (the owner's sheets). Do not edit by hand.",
    "   Each set (graffiti, growth, bare): its atlas and boulders: rect [x0, y0, x1, y1] (fractions, y down), w, h, and the",
    "   outline: 64 radii from the box centre (angle 2πk/64 from +x, counter-clockwise, y up) in box half-sizes. */",
    "(function (root) {",
    "  root.BCMOniBoulderAtlas = " + JSON.stringify(atlases) + ";",
    "})(typeof window !== \"undefined\" ? window : globalThis);",
    "",
  ].join("\n"));
} finally {
  await browser.close();
}
