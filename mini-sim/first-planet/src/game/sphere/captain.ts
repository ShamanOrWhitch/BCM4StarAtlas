import type { CrewPerson } from "@/game/island/crew-portrait";

type Row = CrewPerson & { sex?: string; aptitudes?: Array<{ name?: string; xp?: number }> };

/** Captain Irma Sol is a woman of the Human race who can command and fly. The first such person of the list; none: undefined. */
export function pickCaptain(rows: Row[]): Row | undefined {
  const skill = (row: Row, name: string) => Number(row.aptitudes?.find((a) => a.name === name)?.xp) || 0;
  const fit = rows.filter((row) => row.species === "Human" && /^f/i.test(row.sex ?? "") && row.image && skill(row, "Command") > 0);
  return fit.sort((a, b) => skill(b, "Command") + skill(b, "Flight") - skill(a, "Command") - skill(a, "Flight"))[0];
}

/** She is a character of the game: always from the default Crew, never one of the people the player has chosen. */
export async function captainPerson(): Promise<Row | undefined> {
  const core = (globalThis as { BCMCrewCore?: { defaultCrew?: () => Promise<Row[]> } }).BCMCrewCore;
  try { return pickCaptain((await core?.defaultCrew?.()) ?? []); } catch { return undefined; }
}
