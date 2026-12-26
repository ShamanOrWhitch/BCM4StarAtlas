// The default Crew of the game is a snapshot of real Crew NFTs (owner 26.12.2026, IDEA-160).
//   node tools/crew-roster/refresh.mjs <public wallet address>
// Reads public data only and writes mini-sim/assets/crew-roster.json. The address is never written: anyone may play with
// this Crew, nobody is told whose it is. Places in the list stay as they were, new Crew join at the end, sold ones leave.
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const FILE = new URL("../../mini-sim/assets/crew-roster.json", import.meta.url);
const RPC = "https://api.mainnet-beta.solana.com", GALAXY = "https://galaxy.staratlas.com/crew";
const XP = { minor: 25, major: 50 };
const OCEAN = ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"];

/** One Galaxy card → one row of the default Crew. Every value comes from the card, nothing is invented here. */
export function crewRow(card, traits = []) {
  const name = String(card.name || "").trim(), id = String(card.dasID), [given, ...rest] = name.split(/\s+/);
  const ocean = OCEAN.map((k) => Math.round(Number(card[k] || 0) * 100));
  const aptitudes = Object.entries(card.aptitudes || {}).map(([n, level]) => ({ name: n, xp: XP[level] || 25 }));
  const [o, c, e, a, n] = ocean;
  return {
    id, crewId: id, mint: id, name, given, family: rest.join(" "), ustur: "", species: card.species, sex: card.sex,
    official: card.rarity, rarity: String(card.rarity || "common").toLowerCase(), tensorRank: null, image: card.imageUrl,
    aptitudes, o, c, e, a, n,
    characteristics: { ...Object.fromEntries(OCEAN.map((k, i) => [k, ocean[i]])), aptitudes: Object.fromEntries(aptitudes.map((q) => [q.name, q.xp])) },
    traits: traits.length ? traits : [["species", card.species], ["sex", card.sex], ["name", name], ["rarity", card.rarity], ...Object.entries(card.aptitudes || {})].map(([trait, value]) => ({ trait, value })),
    seats: "", ocean: `O${o} C${c} E${e} A${a} N${n}`, mission: "", university: card.university || "", age: card.age ?? null, house: rest.join(" "), source: "default",
  };
}

export function mergeRoster(before, fresh) {
  const now = new Map(fresh.map((row) => [row.id, row])), kept = before.filter((row) => now.has(row.id)).map((row) => now.get(row.id));
  const had = new Set(kept.map((row) => row.id));
  return kept.concat(fresh.filter((row) => !had.has(row.id)));
}

async function json(url, body) {
  for (let turn = 0; ; turn += 1) {
    try {
      const r = await fetch(url, { signal: AbortSignal.timeout(30000), ...(body ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: 1, ...body }) } : {}) });
      const j = await r.json();
      if (!r.ok || j?.error) throw Error(JSON.stringify(j?.error || r.status));
      return body ? j.result : j;
    } catch (error) { if (turn >= 4) throw error; await new Promise((go) => setTimeout(go, 1500 * (turn + 1))); }
  }
}

async function main(owner) {
  if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(owner || "")) throw Error("Нужен публичный адрес: node tools/crew-roster/refresh.mjs <адрес>");
  const chain = new Map();
  for (let page = 1; page <= 50; page += 1) {
    const { items } = await json(RPC, { method: "getAssetsByOwner", params: { ownerAddress: owner, page, limit: 100 } });
    for (const a of items) if (/\/crew\//.test(a.content?.json_uri || "") || (a.content?.files || []).some((f) => /\/crew\/v\d/.test(f.uri || "")))
      chain.set(a.id, (a.content?.metadata?.attributes || []).map((t) => ({ trait: t.trait_type, value: t.value })));
    if (items.length < 100) break;
  }
  const ids = [...chain.keys()], cards = [];
  for (let i = 0; i < ids.length; i += 40) cards.push(...await json(GALAXY + "?" + ids.slice(i, i + 40).map((id) => "dasID=" + id).join("&")));
  const missing = ids.filter((id) => !cards.some((c) => c.dasID === id));
  if (!cards.length || missing.length) throw Error(`Galaxy не назвал ${missing.length} из ${ids.length}: файл не тронут`);
  const before = JSON.parse(readFileSync(FILE, "utf8")), after = mergeRoster(before, cards.map((c) => crewRow(c, chain.get(c.dasID))));
  const text = "[\n" + after.map((row) => JSON.stringify(row)).join(",\n") + "\n]\n";
  if (text.includes(owner)) throw Error("В снимок попал адрес кошелька");
  writeFileSync(FILE, text);
  console.log(`Экипаж по умолчанию: ${before.length} → ${after.length}, новых ${after.filter((r) => !before.some((b) => b.id === r.id)).length}`);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) await main(process.argv[2]);
