/*
 * Owner 17.12 (P3, training hall): "Punaab have their own models, picked by colour: take the model by the
 * NFT's colour and content, not always the first one." The repo holds six High and six Profound bodies
 * (characters 3d/high/high_prototype (1..5).glb, profound/profound_prototype (1..5).glb) with the same limb
 * names as the base, so the hall rig binds them the same way; until now every Punaab wore the base body.
 *
 * Pure: no THREE, no DOM. The colours below are the mean vertex colours of each body's cloth parts, measured
 * from the GLBs by the same part roles crew-portrait.ts paints (upper = torso/sleeves, lower = legs,
 * accent = belts/straps/boots); scripts/crew-variant.test.mjs re-measures the files and checks this table.
 * The named Profound bodies (arlinasija, gaarthoren, ...) are left out: their legs are fur strips with no
 * thigh/arm parts, so the dance rig cannot swing them.
 */
export type Rgb = readonly [number, number, number];
export type BodyLook = { upper: Rgb; lower: Rgb; accent: Rgb };
export type BodyVariant = { file: string; look: BodyLook };
export type NftPalette = Partial<Record<"body" | "upper" | "lower" | "accent", number>>;

export const PUNAAB_BODIES: Record<"high" | "profound", BodyVariant[]> = {
  high: [
    { file: "characters 3d/high/high_prototype.glb", look: { upper: [.30, .35, .32], lower: [.33, .37, .34], accent: [.30, .49, .45] } },
    { file: "characters 3d/high/high_prototype (1).glb", look: { upper: [.42, .24, .19], lower: [.33, .37, .34], accent: [.62, .35, .30] } },
    { file: "characters 3d/high/high_prototype (2).glb", look: { upper: [.30, .38, .31], lower: [.33, .33, .27], accent: [.30, .46, .40] } },
    { file: "characters 3d/high/high_prototype (3).glb", look: { upper: [.47, .46, .32], lower: [.30, .28, .21], accent: [.28, .41, .35] } },
    { file: "characters 3d/high/high_prototype (4).glb", look: { upper: [.38, .42, .33], lower: [.41, .46, .45], accent: [.36, .56, .54] } },
    // (6) is a byte-for-byte twin of (5) in colour and parts: one entry.
    { file: "characters 3d/high/high_prototype (5).glb", look: { upper: [.48, .47, .38], lower: [.41, .46, .45], accent: [.43, .48, .42] } },
  ],
  profound: [
    { file: "characters 3d/profound/profound_prototype.glb", look: { upper: [.34, .33, .31], lower: [.31, .30, .28], accent: [.16, .17, .18] } },
    { file: "characters 3d/profound/profound_prototype (1).glb", look: { upper: [.32, .31, .29], lower: [.30, .29, .28], accent: [.16, .17, .18] } },
    { file: "characters 3d/profound/profound_prototype (2).glb", look: { upper: [.34, .33, .31], lower: [.31, .30, .28], accent: [.16, .17, .18] } },
    { file: "characters 3d/profound/profound_prototype (3).glb", look: { upper: [.34, .33, .31], lower: [.31, .30, .28], accent: [.16, .17, .18] } },
    { file: "characters 3d/profound/profound_prototype (4).glb", look: { upper: [.47, .46, .42], lower: [.49, .48, .45], accent: [.30, .27, .21] } },
    { file: "characters 3d/profound/profound_prototype (5).glb", look: { upper: [.41, .38, .31], lower: [.30, .29, .28], accent: [.39, .33, .24] } },
  ],
};

export function punaabLine(species: string): "high" | "profound" | null {
  const key = species.toLowerCase();
  if (key.includes("high")) return "high";
  if (key.includes("profound") || key.includes("punaab")) return "profound";
  return null;
}

const rgb = (hex: number): Rgb => [((hex >> 16) & 255) / 255, ((hex >> 8) & 255) / 255, (hex & 255) / 255];
const dist2 = (a: Rgb, b: Rgb) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;
/** Stable small hash of the NFT's name (FNV-1a), so one card always wears the same body. */
export function nameHash(name: string) {
  let h = 2166136261;
  for (const ch of name.trim().toLowerCase()) { h ^= ch.codePointAt(0)!; h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/**
 * The body file for a crew member. Not a Punaab → null (the caller keeps its race path).
 * With the NFT's palette (crewPalette of the card cut-out): the body whose cloth is closest in colour,
 * the torso counting double; bodies tied in colour are split by the name.
 * Without a palette: a stable pick by the NFT's name, so different cards wear different bodies.
 * No name and no palette → the base body (index 0).
 */
export function punaabBody(species: string, person?: { name?: string }, palette?: NftPalette): { file: string; index: number } | null {
  const line = punaabLine(species);
  if (!line) return null;
  const list = PUNAAB_BODIES[line];
  const name = person?.name?.trim();
  const byName = (pool: number[]) => pool[name ? nameHash(name) % pool.length : 0];
  const parts = (["upper", "lower", "accent"] as const).filter((role) => palette?.[role] !== undefined);
  let pool = list.map((_, i) => i);
  if (parts.length) {
    const scores = list.map((variant) => parts.reduce((sum, role) =>
      sum + (role === "upper" ? 2 : 1) * dist2(rgb(palette![role]!), variant.look[role]), 0));
    const best = Math.min(...scores);
    // Bodies of the same cloth colour (Profound base, (2), (3) differ only in headgear) share the pick by name.
    pool = pool.filter((i) => scores[i] <= best + 1e-9);
  }
  const index = byName(pool);
  return { file: list[index].file, index };
}
