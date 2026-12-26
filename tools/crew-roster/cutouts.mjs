// Light local copies of the default Crew's official transparent pictures (1.5 MB each on the CDN → about 40 KB here).
//   node tools/crew-roster/cutouts.mjs        run after refresh.mjs; takes only what is missing, removes what left the list
import { existsSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { qaBrowser } from "../qa-browser.mjs";

const SIDE = 512, root = new URL("../../mini-sim/assets/", import.meta.url), out = new URL("crew-cut/", root);
const numbers = JSON.parse(readFileSync(new URL("crew-roster.json", root), "utf8")).map((row) => /\/crew\/v1\/(\d+)_full\./.exec(row.image)?.[1]).filter(Boolean);
if (!existsSync(out)) mkdirSync(out);
for (const f of readdirSync(out)) if (/^\d+\.webp$/.test(f) && !numbers.includes(f.slice(0, -5))) unlinkSync(new URL(f, out));
const todo = numbers.filter((n) => !existsSync(new URL(n + ".webp", out)));
const { chromium } = createRequire(new URL("../minisim-qa/package.json", import.meta.url))("playwright");
const browser = await chromium.launch(qaBrowser({ ...process.env, ProgramFiles: process.env.PROGRAMFILES, BCM_QA_BROWSER_CHANNEL: process.env.BCM_QA_BROWSER_CHANNEL || "brave" }));
const page = await browser.newPage(), failed = [];
await Promise.all(Array.from({ length: 6 }, async () => {
  for (let n; (n = todo.shift());) {
    const data = await page.evaluate(async ({ n, SIDE }) => {
      const image = new Image(); image.crossOrigin = "anonymous"; image.src = `https://cdn.staratlas.com/crew/v1/${n}.png`; await image.decode();
      const k = Math.min(1, SIDE / Math.max(image.naturalWidth, image.naturalHeight)), c = document.createElement("canvas");
      c.width = Math.round(image.naturalWidth * k); c.height = Math.round(image.naturalHeight * k);
      const g = c.getContext("2d"); g.imageSmoothingQuality = "high"; g.drawImage(image, 0, 0, c.width, c.height);
      const a = g.getImageData(0, 0, c.width, c.height).data; let clear = 0; for (let i = 3; i < a.length; i += 4) if (a[i] < 16) clear += 1;
      return { clear: clear / (c.width * c.height), url: c.toDataURL("image/webp", 0.86) };
    }, { n, SIDE }).catch((e) => ({ error: e.message.split("\n")[0] }));
    if (data.error || !(data.clear > 0.18)) { failed.push(n + ": " + (data.error || "нет прозрачного фона")); continue; }
    writeFileSync(new URL(n + ".webp", out), Buffer.from(data.url.split(",")[1], "base64"));
  }
}));
await browser.close();
const have = numbers.filter((n) => existsSync(new URL(n + ".webp", out))).map(Number);
writeFileSync(new URL("index.json", out), JSON.stringify(have) + "\n");
// The project keeps a list of who uses each asset; the cutouts are entered there together (CI checks it).
const listFile = new URL("../../mini-sim/ASSET_CONSUMERS.json", import.meta.url), list = JSON.parse(readFileSync(listFile, "utf8"));
list.groups = list.groups.filter((g) => g.id !== "CREW-CUTOUTS");
list.groups.push({ id: "CREW-CUTOUTS", status: "consumer", reason: "Light transparent pictures of the default Crew (IDEA-160), taken by number through crew-cut/index.json.",
  files: [...have].map(String).sort().map((n) => "mini-sim/assets/crew-cut/" + n + ".webp"), consumer: { source: "mini-sim/assets/js/crew-core.js", anchors: ['"crew-cut/"', 'base + number + ".webp"'] } });
writeFileSync(listFile, JSON.stringify(list, null, 2) + "\n");
console.log(`Вырезок ${have.length} из ${numbers.length}`, failed);
if (failed.length) process.exitCode = 1;
