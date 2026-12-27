import type * as THREE from "three";
import type { CrewPerson } from "./crew-portrait";

/**
 * The player's own people in 3D (IDEA-160, owner 27.12.2026). Crew Core builds a figure from the card of any Crew NFT, whoever's
 * wallet it is, and keeps it in the browser; here it is put on stage. The joints are named like those of the old race models, so
 * bindCrewRig() and the dances take it as it is. Without Crew Core, or without such a card, the race model stays.
 */
type Solid = { height: number };
type Core = {
  crewSolid?: (crew: CrewPerson, options?: { lite?: boolean }) => Promise<Solid>;
  crewSolidModel?: (three: typeof THREE, figure: Solid) => THREE.Group;
  poseCrewSolid?: (root: THREE.Object3D) => void;
  disposeCrewSolid?: (root: THREE.Object3D) => void;
  defaultCrew?: () => Promise<CrewPerson[]>;
};
const core = () => (globalThis as { BCMCrewCore?: Core }).BCMCrewCore;

/** The person at this place of the chosen Crew; nobody chosen at all: the default Crew every other view shows. */
export async function islandPerson(chosen: CrewPerson[] | undefined, place: number): Promise<CrewPerson | undefined> {
  const people = chosen?.filter((person) => person.species) ?? [];
  if (people.length) return people[place];
  try { return (await core()?.defaultCrew?.())?.[place]; } catch { return undefined; }
}

export async function personBody(three: typeof THREE, person: CrewPerson | undefined, wanted: () => boolean): Promise<THREE.Group | null> {
  const c = core();
  if (!person?.image || !c?.crewSolid || !c.crewSolidModel) return null;
  try {
    const figure = await c.crewSolid(person);
    return wanted() ? c.crewSolidModel(three, figure) : null;
  } catch { return null; }
}

/** After the joints are posed: a skirt goes with the legs. */
export const settlePerson = (body: THREE.Object3D | null | undefined) => { if (body?.userData.bcmCrewSolid) core()?.poseCrewSolid?.(body); };
export const freePerson = (body: THREE.Object3D | null | undefined) => { if (body?.userData.bcmCrewSolid) core()?.disposeCrewSolid?.(body); };
