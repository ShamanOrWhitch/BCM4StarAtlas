// Locations for the isolated two-pilot lab. Coordinates follow the Mini-Sim
// SAGE map and are checked against the game data in network-locations.test.mjs.
function sector(x, y) {
  return Object.freeze({ x, y });
}

function fixture(label, kind) {
  return Object.freeze({ label, kind, fixtureOnly: true });
}

const oniSector = sector(-40, 30);
const orbisSector = sector(-39, 29);

export const LOCATIONS = Object.freeze(Object.assign(Object.create(null), {
  starbase: Object.freeze({ label: "Starbase · ONI CSS", kind: "flight", sector: oniSector }),
  "warp-orbis": Object.freeze({ label: "Orbis sector · orbit", kind: "flight", sector: orbisSector }),
  orbis: Object.freeze({ label: "Orbis", kind: "planet", sector: orbisSector, planetId: "orbis" }),
  tower: fixture("Tower · test room", "tower"),
  ring: fixture("Ring · test room", "ring"),
  hull: fixture("Hull · test room", "hull"),
  asteroid: fixture("Asteroid · test room", "asteroid"),
  akenat: Object.freeze({ label: "Akenat", kind: "planet", sector: oniSector, planetId: "akenat" }),
  twinsun: Object.freeze({ label: "Twinsun", kind: "planet", sector: sector(-40, 31), planetId: "first" }),
  fable: Object.freeze({ label: "Fable", kind: "planet", sector: sector(-39, 31), planetId: "fable" }),
  opus: Object.freeze({ label: "Opus", kind: "planet", sector: sector(-41, 30), planetId: "opus" }),
  pearce: Object.freeze({ label: "Pearce", kind: "planet", sector: sector(0, -39), planetId: "pearce" }),
  ioki: Object.freeze({ label: "Ioki", kind: "planet", sector: sector(40, 30), planetId: "ioki" }),
  battle: Object.freeze({ label: "Faction battle", kind: "battle", sector: sector(0, 0), planetId: "battle" }),
  race: fixture("Shoal Race · test room", "race")
}));

export const LOCATION_IDS = Object.freeze(Object.keys(LOCATIONS));

export function isFlightLocation(id) {
  if (id === "flight-station" || id === "flight-idle") return true;
  if (typeof id !== "string") return false;
  const surface = /^(tower|planet-(?:first|akenat|fable|opus|orbis|pearce|ioki))-(-?\d{1,2})-(-?\d{1,2})-(0|[1-9]\d{0,9})$/.exec(id);
  if (surface) {
    const [, name, sx, sy, layout] = surface;
    const x = Number(sx), y = Number(sy), seed = Number(layout);
    return Math.abs(x) <= 50 && Math.abs(y) <= 50 && seed <= 0xffffffff &&
      id === `${name}-${x}-${y}-${seed}`;
  }
  const coordinate = /^flight-(-?\d{1,2})-(-?\d{1,2})$/.exec(id);
  if (!coordinate) return false;
  const x = Number(coordinate[1]), y = Number(coordinate[2]);
  return Math.abs(x) <= 50 && Math.abs(y) <= 50 && id === `flight-${x}-${y}`;
}
