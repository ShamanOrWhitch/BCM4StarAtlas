// Galia Desk shows a guest without a wallet the same default Crew as the game (owner 27.12.2026: "real pictures from Star Atlas, not
// drawn bears"). From mini-sim/assets/crew-roster.json it makes src/data/crew-nft.json and light cards of the NFT pictures:
//   BCM_QA_BROWSER_CHANNEL=brave node tools/crew-roster/desk.mjs
// public/crew is for the app on Render, wordpress/galia-desk/app/crew for the plugin. Cards that are there already are not fetched again.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { qaBrowser } from "../qa-browser.mjs";

const root = new URL("../../", import.meta.url), at = (p) => new URL(p, root), roster = JSON.parse(readFileSync(at("mini-sim/assets/crew-roster.json"), "utf8"));
const numberOf = (url) => /\/(\d+)_full\.jpe?g/.exec(url)?.[1], old = readFileSync(at("src/data/crew.ts"), "utf8"), known = new Map();
for (const m of old.matchAll(/\{\s*id: "([^"]+)",\s*given: "([^"]*)",\s*family: "([^"]*)"[\s\S]*?tensorRank: (\d+|null)/g)) known.set((m[2] + " " + m[3]).trim(), { id: m[1], rank: m[4] === "null" ? null : Number(m[4]) });
// The colour of a card is its rarest layer, as in src/lib/wallet-crew.ts. Without it 2 of the owner's 16 anomalies were left (29.12.2026).
const LOOK = { anomaly: 1000, legendary: 20000, epic: 120000, rare: 300000, uncommon: 700000, common: 1200000 }, look = (c) => Math.min(1200000, ...(c.traits || []).filter((t) => /rarity/i.test(t.trait)).map((t) => LOOK[String(t.value).toLowerCase()] ?? Infinity));
const rows = roster.map((c) => ({ id: known.get(c.name)?.id ?? c.id, given: c.given, family: c.family, species: c.species, sex: c.sex, official: c.official, tensorRank: Math.min(look(c), known.get(c.name)?.rank ?? Infinity), aptitudes: [...c.aptitudes].sort((a, b) => b.xp - a.xp), o: c.o, c: c.c, e: c.e, a: c.a, n: c.n, ...(c.university ? { university: c.university } : {}), ...(c.age ? { age: c.age } : {}), image: c.image }));
if (new Set(rows.map((r) => r.id)).size !== rows.length || !rows.every((r) => numberOf(r.image))) throw Error("the roster has a double id or a card without a number");
writeFileSync(at("src/data/crew-nft.json"), "[\n" + rows.map((r) => JSON.stringify(r)).join(",\n") + "\n]\n");
const places = ["public/crew/", "wordpress/galia-desk/app/crew/"]; for (const p of places) mkdirSync(at(p), { recursive: true });
const wanted = rows.map((r) => [numberOf(r.image), r.image]).filter(([n]) => !places.every((p) => existsSync(at(p + n + ".webp"))));
if (wanted.length) {
  const { chromium } = createRequire(at("tools/minisim-qa/package.json"))("playwright"), browser = await chromium.launch({ ...qaBrowser() }), page = await browser.newPage(); let bytes = 0;
  for (let i = 0; i < wanted.length; i += 8) for (const [n, data] of await Promise.all(wanted.slice(i, i + 8).map(async ([n, url]) => [n, await page.evaluate(async (u) => {
    const bmp = await createImageBitmap(await (await fetch(u)).blob(), { resizeWidth: 288, resizeHeight: 360, resizeQuality: "high" }), c = document.createElement("canvas"); c.width = 288; c.height = 360; c.getContext("2d").drawImage(bmp, 0, 0); return c.toDataURL("image/webp", 0.78).split(",")[1];
  }, url)]))) { const b = Buffer.from(data, "base64"); bytes += b.length; for (const p of places) writeFileSync(at(p + n + ".webp"), b); }
  await browser.close(); console.log(wanted.length + " cards, " + Math.round(bytes / 1024) + " KB");
}
console.log(rows.length + " Crew, with a Tensor rank " + rows.filter((r) => r.tensorRank).length);
