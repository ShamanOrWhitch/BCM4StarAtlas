#!/usr/bin/env node
// Cut the owner's interior sheets (art/трюм/Space Heaven Textures 2–6.png, 16.12.2026: «закинул в арты ещё новых под
// разрезку деталей под игру … игру в трюме нормальную. И Calico») into light deck tiles for Hull Dive and Calico Voyage:
//   mini-sim/assets/textures/deck/<name>.webp   longest side ≤512 px
//   mini-sim/assets/textures/deck/deck-kit.json  { name: { file, sheet, rect, use, w, h } }
// Style reference only: the sheets are the owner's; the raccoon heads on sheet 2 are not cut (not ours to copy).
//   BCM_QA_BROWSER_CHANNEL=brave node tools/deck-kit/cut.mjs
import { qaBrowser } from "../qa-browser.mjs";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const { chromium } = createRequire(resolve(root, "tools/minisim-qa/package.json"))("playwright");
const outDir = resolve(root, "mini-sim/assets/textures/deck");
await mkdir(outDir, { recursive: true });
const S = n => "art/трюм/Space Heaven Textures " + n + ".png";
// [name, sheet, x0, y0, x1, y1, use]
const CUTS = [
  // Sheet 2: isometric room cut-aways (room cards / build menu) and floor/wall tiles.
  ["room-bridge", 2, 8, 12, 388, 305, "card: мостик"],
  ["room-hydroponics", 2, 398, 12, 716, 305, "card: гидропоника"],
  ["room-reactor", 2, 725, 12, 1046, 305, "card: реактор"],
  ["room-quarters", 2, 1055, 12, 1328, 305, "card: каюта"],
  ["room-armory", 2, 1338, 12, 1630, 305, "card: арсенал"],
  ["room-storage", 2, 1639, 12, 1914, 305, "card: склад/камбуз"],
  ["room-lab", 2, 8, 318, 320, 582, "card: лаборатория/медотсек"],
  ["room-cargo", 2, 332, 318, 600, 582, "card: грузовой"],
  ["wall-window", 2, 622, 324, 806, 570, "wall: иллюминатор мостика"],
  ["floor-leaves", 2, 824, 324, 1031, 570, "floor: грядка листвы"],
  ["wall-reactor-grill", 2, 1049, 324, 1253, 570, "wall: решётка реактора"],
  ["wall-quilted", 2, 1270, 324, 1454, 570, "wall: мягкая обивка кают"],
  ["floor-metal", 2, 1472, 324, 1674, 570, "floor: стальные плиты"],
  ["floor-wood", 2, 1697, 324, 1901, 570, "floor: доски склада"],
  ["prop-rifle", 2, 627, 632, 1003, 800, "prop: лазерная винтовка"],
  ["prop-crt", 2, 1352, 602, 1613, 903, "prop: терминал-ЭЛТ"],
  ["wall-cables", 2, 1637, 597, 1913, 908, "wall: жгуты кабелей"],
  // Sheet 3: tall wall/floor strips and props.
  ["floor-med-tile", 3, 10, 10, 241, 458, "floor: медотсек"],
  ["wall-bunk", 3, 250, 10, 478, 458, "wall: койки"],
  ["wall-medlab", 3, 499, 10, 718, 458, "wall: шкаф медотсека"],
  ["wall-crate-door", 3, 729, 10, 956, 458, "wall: дверь склада"],
  ["wall-weapon-rack", 3, 967, 10, 1191, 458, "wall: стойка оружия"],
  ["floor-hazard", 3, 1202, 10, 1431, 458, "floor: технический с полосой"],
  ["floor-grass", 3, 1442, 10, 1668, 458, "floor: оранжерея"],
  ["floor-rug-emblem", 3, 1679, 10, 1910, 458, "floor: ковёр кают-компании"],
  ["prop-crystal", 3, 642, 747, 813, 1058, "prop: кристалл-батарея"],
  ["prop-gauge", 3, 1107, 787, 1368, 1043, "prop: манометр"],
  ["prop-pipe-copper", 3, 1402, 772, 1612, 1040, "prop: колено трубы (медь)"],
  ["prop-pipe-steel", 3, 1647, 792, 1880, 1040, "prop: колено трубы (сталь)"],
  ["prop-jar", 3, 847, 780, 1083, 1045, "prop: банка с едой"],
  // Sheet 4: rough stone, cave and tavern interiors (alien/planet bases).
  ["wall-rock-rough", 4, 10, 10, 236, 508, "wall: грубая скала"],
  ["wall-carved-stone", 4, 247, 10, 473, 508, "wall: резной камень"],
  ["wall-moss-terrace", 4, 485, 10, 715, 508, "wall: террасы с мхом"],
  ["wall-crystal-cave", 4, 725, 10, 955, 508, "wall: кристаллическая пещера"],
  ["wall-dark-panels", 4, 965, 10, 1193, 508, "wall: тёмные панели"],
  ["room-mess-hall", 4, 1202, 10, 1433, 508, "card: столовая"],
  ["room-pantry", 4, 1444, 10, 1673, 508, "card: кладовая"],
  ["room-workshop", 4, 1682, 10, 1910, 508, "card: мастерская"],
  // Sheet 5: top-down deck pieces for the colony view.
  ["floor-hatch", 5, 14, 14, 403, 383, "floor: круглый люк/шлюз"],
  ["floor-dome-garden", 5, 419, 14, 795, 383, "floor: купол-оранжерея сверху"],
  ["floor-reactor-top", 5, 812, 14, 1153, 383, "floor: реактор сверху"],
  ["floor-grating", 5, 1170, 14, 1506, 383, "floor: решётчатый настил"],
  ["prop-turret-top", 5, 1522, 14, 1906, 383, "prop: турель сверху"],
  ["floor-pipework", 5, 14, 402, 353, 731, "floor: трубы машинного отделения"],
  ["prop-console", 5, 372, 402, 703, 731, "prop: пульт пилота"],
  ["room-quarters-top", 5, 717, 402, 1033, 731, "card: каюта сверху"],
  ["prop-ration", 5, 14, 750, 240, 1066, "prop: паёк в фольге"],
  ["prop-supply-pack", 5, 260, 750, 476, 1066, "prop: ящик снабжения"],
  ["prop-solar", 5, 494, 750, 726, 1066, "prop: солнечная панель"],
  // Sheet 6: bone-and-cloth alien race (alien ships later).
  ["wall-bone", 6, 4, 4, 248, 378, "wall: костяная резьба (чужие)"],
  ["floor-honeycomb", 6, 1192, 4, 1413, 378, "floor: сотовая решётка (чужие)"],
  ["wall-dark-hex", 6, 1422, 4, 1653, 378, "wall: тёмные шестигранники (чужие)"]
];
const browser = await chromium.launch({ ...qaBrowser() });
const manifest = {};
try {
  const page = await browser.newPage();
  const sheets = {};
  for (const [name, n, x0, y0, x1, y1, use] of CUTS) {
    if (!sheets[n]) sheets[n] = "data:image/png;base64," + (await readFile(resolve(root, S(n)))).toString("base64");
    const w0 = x1 - x0, h0 = y1 - y0, k = Math.min(1, 512 / Math.max(w0, h0));
    const w = Math.round(w0 * k), h = Math.round(h0 * k);
    const webp = await page.evaluate(async ([src, x0, y0, w0, h0, w, h]) => {
      const img = new Image(); img.src = src; await img.decode();
      const c = document.createElement("canvas"); c.width = w; c.height = h;
      c.getContext("2d").drawImage(img, x0, y0, w0, h0, 0, 0, w, h);
      return c.toDataURL("image/webp", 0.82);
    }, [sheets[n], x0, y0, w0, h0, w, h]);
    await writeFile(resolve(outDir, name + ".webp"), Buffer.from(webp.split(",")[1], "base64"));
    manifest[name] = { file: name + ".webp", sheet: S(n), rect: [x0, y0, x1, y1], use, w, h };
  }
} finally {
  await browser.close();
}
await writeFile(resolve(outDir, "deck-kit.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log("deck kit:", Object.keys(manifest).length, "pieces");
