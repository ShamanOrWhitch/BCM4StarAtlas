/**
 * BUG-123 (owner 26.12.2026): "нормально распознавать сектора, в которые мы можем заглянуть через обычное меню, не играя в
 * игру". What stands in a sector of the SAGE plane: station, planet, named sector of the lore, star, or nothing. The
 * lore is the Mini-Sim's own.
 */
import { LORE, type LoreSector } from "./galaxy-lore.ts";
import { SAGE_CSS, SAGE_LANDMARKS, SAGE_RANGE, SAGE_STARS, type SageCss, type SageLandmark, type SageStar } from "./sage-plane.ts";

export { LORE };

export const STAR_RU = ["Белый карлик", "Красный карлик", "Жёлтая звезда", "Голубая звезда", "Красный гигант"] as const;
export type Sector = { x: number; y: number; title: string; faction: LoreSector["faction"]; lore: LoreSector | null; star: SageStar | null; css: SageCss | null; mark: SageLandmark | null; facts: string[]; about: string; near: Array<{ x: number; y: number; title: string; cells: number }> };

const cells = (ax: number, ay: number, bx: number, by: number) => Math.max(Math.abs(ax - bx), Math.abs(ay - by));
export const inside = (x: number, y: number) => x >= SAGE_RANGE.min && x <= SAGE_RANGE.max && y >= SAGE_RANGE.min && y <= SAGE_RANGE.max;

/** Everything on the plane that has a name of its own, for the list and for "what is near". */
export const PLACES: Array<{ x: number; y: number; title: string; note: string; faction: LoreSector["faction"] }> = [
  ...LORE.map((s) => ({ x: s.x, y: s.y, title: s.name, note: s.place ?? s.code, faction: s.faction })),
  ...SAGE_LANDMARKS.map((m) => ({ x: m.x, y: m.y, title: m.name, note: "планета", faction: null })),
];

export function sectorAt(x: number, y: number): Sector {
  const at = (row: { x: number; y: number }) => row.x === x && row.y === y;
  const lore = LORE.find(at) ?? null, star = SAGE_STARS.find(at) ?? null, css = SAGE_CSS.find(at) ?? null, mark = SAGE_LANDMARKS.find(at) ?? null;
  const facts: string[] = [];
  if (css) facts.push("Главная станция " + css.faction);
  if (mark) facts.push("Планета");
  if (star) facts.push(STAR_RU[star.kind]);
  if (lore) facts.push(lore.zone === "SZ" ? "Безопасная зона" : "Средний риск");
  if (lore?.race) facts.push("Раса " + lore.race);
  if (lore?.place && lore.place !== lore.name) facts.push("Планета " + lore.place);
  const near = PLACES.filter((p) => !(p.x === x && p.y === y)).map((p) => ({ x: p.x, y: p.y, title: p.title, cells: cells(p.x, p.y, x, y) })).sort((a, b) => a.cells - b.cells).slice(0, 3);
  const title = lore?.name ?? mark?.name ?? (star ? STAR_RU[star.kind] : "Пустой сектор");
  return { x, y, title, faction: lore?.faction ?? css?.faction ?? null, lore, star, css, mark, facts, near,
    about: lore?.about ?? (mark ? "Планета мира Mini-Sim." : star ? "Звезда без записанной истории." : "Здесь ничего не отмечено. Можно пролететь мимо.") };
}
