import { createSeededRandom } from "./seed";
import {createLapGhost,ghostTrackKey} from "./race-ghost";
import {velocity,pairImpulse,wallImpulse,damageSystems,sweptContact,ramContactScale,restoreSystems,type ContactPoint} from "./race-contact";
import {createOpenRoadWorld,gateCrossing,ROOF_ID} from "./race-open-world";
import {stepElevation,sameElevation,guideViaduct,rampHeight,type DeckGoal} from "./race-elevation";
import { loadRaceKind, loadRaceLevel, raceModeFor, type RaceKind, type RaceMode } from "./race-modes";
import { createPlanetMap, pickRoute, type PlanetMap, type Route } from "./world-map";
import {
  buildTrack,
  buildTrackFromPoints,
  crossedForward,
  forwardDelta,
  project,
  sampleAt,
  yawFromTangent,
  type Track,
} from "./track";

export const LAPS = 3;

export type ItemKind = "solar" | "slick" | "pulse" | "repair" | "armour" | "ram";
/** Derby pickups (owner 29.11.2026): repair mends, armour halves the damage taken, the ram nose hits harder. */
export const DERBY_ITEMS: ItemKind[] = ["repair", "armour", "ram"];
/** A hulk of the junkyard: a big ship's wreck lying in the arena, solid. */
export type Block = {
  s: number; lat: number; x: number; z: number; r: number; yaw: number; model: string;
  /** hulk: a ship wreck (model = ship id); house: a city building, column: an arch's foot (model = library path). */
  kind: "hulk" | "house" | "column" | "crate";
  integrity?:number; broken?:boolean;
};
/** An arch over the derby road (owner 30.11.2026, the city): drawn across the road, its columns are blocks. */
export type Arch = { s: number; x: number; z: number; yaw: number; span: number };
/** A ramp across part of the arena: a fast car leaves the ground. */
export type Ramp = { s: number; lat: number; half: number; len: number; x: number; z: number; yaw: number };

export type Car = {
  /** Relative mass of the actually loaded catalogue race hull. */
  raceMass?: number;
  name: string;
  you: boolean;
  ai: boolean;
  color: number;
  x: number;
  z: number;
  yaw: number;
  speed: number;
  lat: number;
  bank: number;
  roadSpark?: {time:number; x:number; z:number; nx:number; nz:number; speed:number; altitude:number|null};
  s: number;
  hint: number;
  gate: number;
  lapsDone: number;
  lapStart: number;
  lapInvalid: boolean;
  bestLap: number;
  finished: boolean;
  finishTime: number;
  place: number;
  item: ItemKind | null;
  useHeld: boolean;
  boost: number;
  slick: number;
  drift: number;
  drifting: boolean;
  wrongT: number;
  stuck: number;
  aiOffset: number;
  aiClock: number;
  /** The hull this car started the race with (the player's comes from the ship's hold). */
  startHull: number;
  /** Derby hunt: seconds left backing off after a hit, and how many of its own impacts it has answered. */
  aiBack: number;
  aiSeen: number;
  aiPrey: number;
  aiCommit: number;
  /** Elimination: off the course; outOrder 1 = the first one out. */
  out: boolean;
  outOrder: number;
  /** Slalom: seconds added for missed gates, and how many were missed. */
  penalty: number;
  missed: number;
  /** Slalom: index of the gate this car meets next (-1: find it again after a respawn). */
  gateNext: number;
  /** Seconds until the next trap or mob can hit this car again. */
  hazardCd: number;
  hit: "trap" | "mob" | "ram" | null;
  /** 100 is whole. Traps and mobs chip it. The pit is how it comes back. */
  hull: number;
  /** 100 pulls cleanly. Low engine weakens throttle and coughs. */
  engine: number;
  left:number;right:number;brake:number;
  engineTick: number;
  misfire: number;
  /** Derby: smashed to its wreck (stays on the road); seconds before it can ram or be rammed again. */
  wrecked: boolean;
  ramCd: number;
  wreckCd: number;
  /** Where hits landed, in the car's own frame (x right, z back; the nose is -z), unit direction and power:
   *  the race world dents the ship there and tears pieces off (owner 29.11.2026, damage.ts). */
  impacts: Array<{ x: number; z: number; power: number }>;
  /** Derby pickups at work (seconds left): half damage taken, harder rams. */
  armour: number;
  ramBoost: number;
  /** Off a ramp: height over the road, seconds in the air and for how long; a pause before the next ramp. */
  y: number;
  airT: number;
  airDur: number;
  rampCd: number;
  altitude:number|null;verticalSpeed:number;deck:number|null;deckGoal:DeckGoal|null;
};

/** A world direction (dx, dz) from a car's centre, as a unit direction in the car's own frame. */
function localDir(car: Car, dx: number, dz: number) {
  const c = Math.cos(car.yaw), s = Math.sin(car.yaw);
  const x = dx * c - dz * s;
  const z = dx * s + dz * c;
  const l = Math.hypot(x, z) || 1;
  return { x: x / l, z: z / l };
}

/** Derby: a wrecked car left where it died (its ship's wreck GLB is drawn there). */
export type Wreck = { x: number; z: number; yaw: number; car: number };
/** Derby: how the race ended for the player. */
export type DerbyResult = "laps" | "wrecked" | "timeout" | "lost" | null;

/** A slalom gate: where along the lap, its centre across the road and its half-width. */
export type Gate = { s: number; lat: number; half: number };

export type Box = {
  s: number;
  lat: number;
  x: number;
  z: number;
  alive: boolean;
  cooldown: number;
};

export type Slick = { x: number; z: number; life: number; owner: number; altitude?:number|null };

export type Trap = { s: number; x: number; z: number };

export type Mob = {
  s: number;
  lat: number;
  amp: number;
  phase: number;
  rate: number;
  x: number;
  z: number;
};

export type Pit = { s0: number; s1: number; side: number };

export type DriveInput = {
  throttle: number;
  brake: number;
  steer: number;
  drift: boolean;
  handbrake: boolean;
  use: boolean;
};

export type StandingsRow = {
  name: string;
  you: boolean;
  place: number;
  done: boolean;
  time: number;
  color: number;
  out: boolean;
};

export type Hud = {
  /** Derby: seconds left, rivals wrecked, the outcome. */
  timeLeft: number;
  wrecked: number;
  result: DerbyResult;
  lap: number;
  time: number;
  lapTime: number;
  bestLap: number;
  storedBest: number;
  ghostDelta?: number|null;
  ghostBest?: number;
  systems?:{left:number;right:number;brake:number};
  smashed?:number;
  elevation?:{height:number;deck:number|null;airborne:boolean};
  speed: number;
  place: number;
  total: number;
  item: ItemKind | null;
  hazard: "trap" | "mob" | "ram" | null;
  hull: number;
  engine: number;
  misfire: boolean;
  pitting: boolean;
  pitNear: boolean;
  drift: number;
  boosting: boolean;
  wrong: boolean;
  rows: StandingsRow[];
  go: number;
  mode: RaceKind;
  title: string;
  map: string;
  rules: string;
  level: number;
  laps: number;
  penalty: number;
  missed: number;
  out: boolean;
  /** Slalom: the next gate is this far ahead (m), -1 when there is none. */
  nextGate: number;
};

const BEST_KEY = "galia-shoal-v1";

const bestKey = (planet?: string) => (planet && planet !== "first" ? BEST_KEY + "-" + planet : BEST_KEY);

export function loadStoredBest(planet?: string) {
  try {
    const raw = JSON.parse(localStorage.getItem(bestKey(planet)) || "");
    return typeof raw.bestLap === "number" && raw.bestLap > 0 ? raw.bestLap : 0;
  } catch {
    return 0;
  }
}

export function saveStoredBest(bestLap: number, planet?: string) {
  if (!(bestLap > 0)) return;
  const prev = loadStoredBest(planet);
  if (prev > 0 && prev <= bestLap) return;
  localStorage.setItem(bestKey(planet), JSON.stringify({ v: 1, bestLap }));
}

function makeCar(
  track: Track,
  index: number,
  spec: { name: string; you: boolean; color: number; offset: number },
): Car {
  const s = track.length - 16 - index * 9;
  const p = sampleAt(track, s);
  return {
    name: spec.name,
    you: spec.you,
    ai: !spec.you,
    color: spec.color,
    x: p.x + p.nx * spec.offset,
    z: p.z + p.nz * spec.offset,
    yaw: yawFromTangent(p.tx, p.tz),
    speed: 0,
    lat: 0,
    bank: 0,
    s,
    hint: Math.floor((s / track.length) * track.samples.length) % track.samples.length,
    gate: 1,
    lapsDone: 0,
    lapStart: 0,
    lapInvalid: false,
    bestLap: 0,
    finished: false,
    finishTime: 0,
    place: index + 1,
    item: null,
    useHeld: false,
    boost: 0,
    slick: 0,
    drift: 0,
    drifting: false,
    wrongT: 0,
    stuck: 0,
    aiOffset: spec.offset,
    aiClock: index * 1.7,
    aiBack: 0,
    aiSeen: 0,
    aiPrey: -1,
    aiCommit: 0,
    startHull: 100,
    out: false,
    outOrder: 0,
    penalty: 0,
    missed: 0,
    gateNext: 0,
    hazardCd: 0,
    hit: null,
    hull: 100,
    wrecked: false,
    ramCd: 0,
    wreckCd: 0,
    impacts: [],
    armour: 0,
    ramBoost: 0,
    y: 0,
    airT: 0,
    airDur: 0,
    rampCd: 0,
    altitude:null,verticalSpeed:0,deck:null,deckGoal:null,
    engine: 100,left:100,right:100,brake:100,
    engineTick: 0,
    misfire: 0,
  };
}

function rollItem(nudge: number, derby = false): ItemKind {
  const r = Math.abs(Math.sin(nudge * 12.9898) * 43758.5453) % 1;
  if (derby) {
    if (r < 0.24) return "repair";
    if (r < 0.42) return "armour";
    if (r < 0.62) return "ram";
    if (r < 0.8) return "solar";
    if (r < 0.9) return "slick";
    return "pulse";
  }
  if (r < 0.42) return "solar";
  if (r < 0.74) return "slick";
  return "pulse";
}

export type RaceCourse="classic"|"world";
export type Race = {
  seed: number;
  course: RaceCourse;
  openWorld:ReturnType<typeof createOpenRoadWorld>|null;
  planet?: string;
  mode: RaceMode;
  level: number;
  laps: number;
  gates: Gate[];
  eliminated: number;
  track: Track;
  cars: Car[];
  boxes: Box[];
  traps: Trap[];
  mobs: Mob[];
  pit: Pit;
  pitting: boolean;
  slicks: Slick[];
  /** Derby arena: the junkyard's hulks and the ramps. */
  blocks: Block[];
  ramps: Ramp[];
  arches: Arch[];
  /** On a planet map (owner 30.11.2026): the planet's land, towns and roads, and this race's route over them. */
  map: PlanetMap | null;
  route: Route | null;
  /** Derby: wrecks on the road, seconds left on the clock, the outcome. */
  wrecks: Wreck[];
  hunter: number;
  hunterHold: number;
  nextPlayerHunt: number;
  timeLeft: number;
  result: DerbyResult;
  time: number;
  go: number;
  storedBest: number;
  ghost: ReturnType<typeof createLapGhost>;
  step: (dt: number, input: DriveInput, live: boolean) => void;
  hud: () => Hud;
  reset: (kind?: RaceKind,course?:RaceCourse) => void;
  respawnYou: () => void;
  patch: () => number;
  leavePit: () => void;
};

function layoutBoxes(track: Track, seed: number): Box[] {
  const marks = [0.12, 0.27, 0.41, 0.55, 0.7, 0.86];
  const random = createSeededRandom(seed, "shoal-race-boxes");
  return marks.map((fraction, i) => {
    // Keep the established six pickup zones; seed only their small offsets.
    const s = (fraction + (random() - 0.5) * 0.018) * track.length;
    const p = sampleAt(track, s);
    const side = i % 2 === 0 ? 1 : -1;
    const lat = side * (2.15 + random() * 0.5);
    return { s, lat, x: p.x + p.nx * lat, z: p.z + p.nz * lat, alive: true, cooldown: 0 };
  });
}

/** Slalom gates down the lap, alternating sides; the same gates every lap. */
function layoutGates(track: Track, seed: number, mode: RaceMode): Gate[] {
  if (mode.kind !== "slalom" || mode.gatesPerLap <= 0) return [];
  const random = createSeededRandom(seed, "shoal-race-gates");
  const half = mode.gateHalf;
  const gates: Gate[] = [];
  for (let i = 0; i < mode.gatesPerLap; i++) {
    const fraction = 0.06 + (i / mode.gatesPerLap) * 0.9 + (random() - 0.5) * 0.02;
    const side = i % 2 === 0 ? 1 : -1;
    const reach = Math.min(track.halfWidth - half * 0.6, track.halfWidth * 0.34 + random() * 1.7);
    gates.push({ s: fraction * track.length, lat: side * reach, half });
  }
  return gates;
}

function insideLane(track:Track, s:number, straightSide:number) {
  const a=sampleAt(track,s-5), b=sampleAt(track,s+5);
  // Left normal is (-tz, tx). The sign of the turn selects the inner kerb.
  const turn=a.tx*b.tz-a.tz*b.tx;
  return Math.abs(turn)<.015 ? straightSide : Math.sign(turn);
}

/** Traps sit on the road. Mobs walk across it. Both come from the seed, the planet and the level. */
function layoutHazards(track: Track, seed: number, planet: string | undefined, level: number) {
  const random = createSeededRandom(seed, "shoal-race-hazards-" + (planet || "coast"));
  const lv = Math.min(3, Math.max(1, Math.floor(level) || 1));
  const trapCount = 2 + lv;
  const mobCount = 1 + lv;
  const traps: Trap[] = [];
  for (let i = 0; i < trapCount; i++) {
    const s = ((i + 0.65) / (trapCount + 1)) * track.length;
    const p = sampleAt(track, s);
    // Pearce: alternate chicanes. Ioki: rocks on the inside of each turn,
    // leaving the outside free. Keep the same RNG budget on every planet.
    const side = random() < 0.5 ? -1 : 1;
    const offset = random();
    const lat = planet === "pearce" ? (i % 2 ? -1 : 1) * track.halfWidth * (.25 + offset * .12)
      : planet === "ioki" ? insideLane(track, s, side) * track.halfWidth * (.46 + offset * .1)
      : side * (0.6 + offset * track.halfWidth * 0.4);
    traps.push({ s, x: p.x + p.nx * lat, z: p.z + p.nz * lat });
  }
  const mobs: Mob[] = [];
  for (let i = 0; i < mobCount; i++) {
    const s = ((i + 1) / (mobCount + 1)) * track.length;
    const amp = track.halfWidth * (0.32 + random() * 0.38);
    const p = sampleAt(track, s);
    mobs.push({
      s,
      lat: 0,
      amp,
      phase: random() * Math.PI * 2,
      rate: 0.65 + random() * 0.7,
      x: p.x,
      z: p.z,
    });
  }
  return { traps, mobs };
}

/** Big hulls that lie in the derby junkyard (their baked wrecks, D-130). */
const HULKS = ["packlite", "rainbow-om", "imp-tap", "calico-evac", "mamba", "pearce-f4", "armstrong", "rainbow-arc", "shipit", "meditech"];

/**
 * The city of the derby arena (owner 30.11.2026: "Да, город"; Carmageddon genre only), from the repository's mesh
 * library: buildings and ruins wall both edges with alleys between them; city blocks in the middle split the road;
 * arches span it. Footprint radius r is what stands solid.
 */
const CITY_EDGE = [
  { model: "desert_next_stage/models/desert_dome_house.glb", r: 4.2 },
  { model: "desert_next_stage/models/ruined_wall.glb", r: 3.4 },
  { model: "desert_next_stage/models/ruined_watchtower.glb", r: 2.8 },
  { model: "desert_pack01/desert_market_awning.glb", r: 3.2 },
  { model: "desert_pack01/desert_pyramid.glb", r: 4.8 },
];
const CITY_BLOCK = [
  { model: "desert_pack01/stepped_desert_temple.glb", r: 5.2 },
  { model: "desert_next_stage/models/desert_dome_house.glb", r: 4.6 },
];
const ARCH_COLUMN = "desert_pack01/sandstone_column.glb";

/** The derby arena: a city, a junkyard of hulks and a few ramps; none near the start or the pit. */
function layoutArena(track: Track, seed: number, mode: RaceMode, pit: Pit, onMap = false) {
  const blocks: Block[] = [];
  const ramps: Ramp[] = [];
  const arches: Arch[] = [];
  if (mode.kind !== "derby") return { blocks, ramps, arches };
  const random = createSeededRandom(seed, "derby-arena");
  const L = track.length;
  const half = track.halfWidth;
  for (const f of [0.2, 0.45, 0.68, 0.86]) {
    const s = f * L;
    const p = sampleAt(track, s);
    const lat = (random() - 0.5) * (half - 7) * 2;
    ramps.push({ s, lat, half: 3.6, len: 4.5, x: p.x + p.nx * lat, z: p.z + p.nz * lat, yaw: Math.atan2(-p.tx, -p.tz) });
  }
  const near = (s: number, list: { s: number }[], gap: number) =>
    list.some((o) => Math.abs(forwardDelta(o.s, s, L)) < gap || Math.abs(forwardDelta(s, o.s, L)) < gap);
  const place = (s: number, lat: number, r: number, kind: Block["kind"], model: string) => {
    const p = sampleAt(track, s);
    blocks.push({ s, lat, x: p.x + p.nx * lat, z: p.z + p.nz * lat, r, yaw: Math.atan2(-p.tx, -p.tz), model, kind });
  };
  // City blocks in the middle of the road: the road splits round them. Not on a planet map: there the towns stand
  // beside the roads (owner 30.11.2026: "не понравилось, что дома прям в дороге").
  const isles: { s: number }[] = [];
  for (const f of onMap ? [] : [0.32, 0.57, 0.78]) {
    const s = f * L;
    if (s > pit.s0 - 20 && s < pit.s1 + 10) continue;
    if (near(s, ramps, 24)) continue;
    const pick = CITY_BLOCK[Math.floor(random() * CITY_BLOCK.length)];
    place(s, 0, pick.r, "house", pick.model);
    isles.push({ s });
  }
  // Arches over the road, a column at each foot.
  for (const f of [0.1, 0.52]) {
    const s = f * L;
    if (near(s, ramps, 14) || near(s, isles, 18)) continue;
    const p = sampleAt(track, s);
    arches.push({ s, x: p.x, z: p.z, yaw: Math.atan2(-p.tx, -p.tz), span: half * 2 });
    place(s, half - 1.2, 0.9, "column", ARCH_COLUMN);
    place(s, -(half - 1.2), 0.9, "column", ARCH_COLUMN);
  }
  // The street walls: buildings and ruins along both edges, an alley now and then.
  for (const side of onMap ? [] : [1, -1]) {
    for (let s = 6; s < L - 4; s += 11 + random() * 5) {
      if (random() < 0.18) continue; // an alley
      if (near(s, arches, 5)) continue;
      const pick = CITY_EDGE[Math.floor(random() * CITY_EDGE.length)];
      place(s, side * (half + pick.r - 0.4), pick.r, "house", pick.model);
    }
  }
  const count = 13 + mode.level * 2;
  for (let i = 0; i < count; i += 1) {
    const s = 32 + ((i + random() * 0.6) / count) * (L - 60);
    if (s > pit.s0 - 14 && s < pit.s1 + 6) continue;
    if (ramps.some((r) => Math.abs(forwardDelta(r.s, s, L)) < 16 || Math.abs(forwardDelta(s, r.s, L)) < 16)) continue;
    if (near(s, isles, 16) || near(s, arches, 8)) continue;
    const r = 2.4 + random() * 1.8;
    const lat = (random() - 0.5) * (half - r - 2) * 2;
    const p = sampleAt(track, s);
    blocks.push({ s, lat, x: p.x + p.nx * lat, z: p.z + p.nz * lat, r, yaw: random() * Math.PI * 2, model: HULKS[Math.floor(random() * HULKS.length)], kind: "hulk" });
  }
  // Freight crates are independent destructible targets, not houses/structural columns.
  for(const f of [.14,.25,.38,.49,.65,.91]){
    const at=f*L;if(near(at,ramps,18)||near(at,isles,14)||near(at,arches,10)||near(at,blocks,9)||at>pit.s0-15&&at<pit.s1+8)continue;
    const q=sampleAt(track,at),lat=(random()<.5?-1:1)*(half-2);
    blocks.push({s:at,lat,x:q.x+q.nx*lat,z:q.z+q.nz*lat,r:1.1,yaw:0,kind:"crate",model:"supply_drop/crate_closed.glb",integrity:32,broken:false});
  }
  return { blocks, ramps, arches };
}

function strike(car: Car, kind: "trap" | "mob") {
  if (car.finished || car.hazardCd > 0) return;
  // A trap or a mob is met nose first.
  hurt(car, { x: (Math.random() - 0.5) * 0.6, z: -1, power: kind === "trap" ? 14 : 22 });
  car.hazardCd = 1.15;
  car.hit = kind;
  if (kind === "trap") {
    car.hull = Math.max(0, car.hull - 14);
    car.engine = Math.max(0, car.engine - 10);
    car.speed *= 0.7;
    car.slick = Math.max(car.slick, 0.55);
    return;
  }
  car.hull = Math.max(0, car.hull - 22);
  car.engine = Math.max(0, car.engine - 18);
  car.speed *= 0.52;
  car.lat += (car.lat >= 0 ? 1 : -1) * 3;
}

const WELD_HP = 34;

export function pitWork({ hull, engine, systems }: Pick<Hud, "hull" | "engine" | "systems">) {
  const parts: [string, number][] = [
    ["Корпус", hull], ["Двигатель", engine],
    ["Левый стабилизатор", systems?.left ?? 100],
    ["Правый стабилизатор", systems?.right ?? 100],
    ["Тормоза", systems?.brake ?? 100],
  ];
  const [part, health] = parts.reduce((a, b) => a[1] <= b[1] ? a : b);
  return { part, health, welds: Math.ceil((100 - health) / WELD_HP) };
}

/** The pit is ahead, close enough to call out (not behind). */
export function pitAhead(d: number) {
  return d > 0 && d < 140;
}

function layoutPit(track: Track): Pit {
  const span = Math.min(42, track.length * 0.07);
  const s1 = Math.max(span + 8, track.length - 22);
  return { s0: s1 - span, s1, side: 1 };
}

function carInPit(car: Car, track: Track, pit: Pit) {
  const proj = project(track, car.x, car.z, car.hint);
  const along = proj.s >= pit.s0 && proj.s <= pit.s1;
  const onSide = pit.side > 0 ? proj.lat > track.halfWidth * 0.18 : proj.lat < -track.halfWidth * 0.18;
  return along && onSide;
}

/** Slalom: the gate the car meets next and how far ahead it is. */
function nextGate(race: Race, car: Car) {
  let best: { gate: Gate; d: number } | null = null;
  for (const gate of race.gates) {
    const d = forwardDelta(car.s, gate.s, race.track.length);
    if (d >= 0 && (!best || d < best.d)) best = { gate, d };
  }
  return best;
}

function respawnS(car: Car, track: Track) {
  if (car.lapsDone === 0 && car.gate <= 1) return track.length - 16;
  if (car.gate === 0) return track.checkpoints[track.checkpoints.length - 1];
  return track.checkpoints[car.gate - 1];
}

function respawnCar(car: Car, track: Track) {
  car.lapInvalid=true;
  const s = respawnS(car, track);
  const p = sampleAt(track, s);
  car.x = p.x;
  car.z = p.z;
  car.yaw = yawFromTangent(p.tx, p.tz);
  car.speed = 16;
  car.lat = 0;
  car.bank = 0;
  car.roadSpark = undefined;
  car.s = s;
  car.hint = Math.floor((s / track.length) * track.samples.length) % track.samples.length;
  car.wrongT = 0;
  car.stuck = 0;
  car.drifting = false;
  car.drift = 0;
  car.gateNext = -1;
  car.altitude=null;car.verticalSpeed=0;car.deck=null;car.deckGoal=null;car.airT=0;car.y=0;
}

function progress(car: Car, length: number) {
  // Next checkpoint 1 with s near the end of the lap: the car is on the grid, or on
  // the very frame it took the line. That is behind the line, not a lap more. A slalom penalty also counts on the
  // way: about 20 m a second.
  const s = car.gate === 1 && car.s > length * 0.5 ? car.s - length : car.s;
  return car.lapsDone * length + s - car.penalty * 20;
}

function rank(cars: Car[], length: number) {
  const order = cars.map((_, i) => i);
  // Finished first, then the ones still racing, then the ones out (last out = best of them).
  const tier = (c: Car) => (c.out ? 2 : c.finished ? 0 : 1);
  order.sort((ia, ib) => {
    const a = cars[ia];
    const b = cars[ib];
    if (tier(a) !== tier(b)) return tier(a) - tier(b);
    if (a.out && b.out) return b.outOrder - a.outOrder;
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return progress(b, length) - progress(a, length);
  });
  order.forEach((carIndex, place) => {
    cars[carIndex].place = place + 1;
  });
}

function applyItem(race: Race, index: number) {
  const car = race.cars[index];
  const kind = car.item;
  if (!kind) return;
  car.item = null;
  if (kind === "repair") {
    car.hull = Math.min(100, car.hull + 35);
    restoreSystems(car,35);
    car.misfire=0;car.engineTick=0;
    return;
  }
  if (kind === "armour") { car.armour = 10; return; }
  if (kind === "ram") { car.ramBoost = 10; return; }
  if (kind === "solar") {
    car.boost = Math.max(car.boost, 1.15);
    return;
  }
  if (kind === "slick") {
    const fx = -Math.sin(car.yaw);
    const fz = -Math.cos(car.yaw);
    race.slicks.push({ x: car.x - fx * 2.2, z: car.z - fz * 2.2, life: 7, owner: index, altitude:car.altitude });
    return;
  }
  const mine = progress(car, race.track.length);
  race.cars.forEach((other, i) => {
    if (i === index || other.finished) return;
    if (progress(other, race.track.length) > mine) {
      other.slick = Math.max(other.slick, 0.85);
      other.speed *= 0.62;
    }
  });
}

/** A line that clears an obstacle at `lat` by `gap`, on the side the car is already on if the road allows. */
function passBeside(lat: number, line: number, half: number, gap: number) {
  const edge = half - 1;
  const near = lat + (line >= lat ? gap : -gap);
  if (Math.abs(near) <= edge) return near;
  return Math.max(-edge, Math.min(edge, lat + (line >= lat ? -gap : gap)));
}

/**
 * Derby rivals hunt (owner 30.11.2026: "поведение ИИ слабо, совсем не похоже, что было в Кармагеддоне, другие запросто
 * поломали мне двигатель и просто улетели по кругу"; Carmageddon as a genre only). The prey is the player first,
 * wherever the player is, behind too, or else the nearest car. A rival aims where the prey will be, turns round on
 * the road for it with the handbrake, rams at full throttle, backs off after a hit and comes again. Null: nobody
 * within reach, race on.
 */
// Assign one pursuer from a common pre-movement snapshot. A short
// commitment prevents alternating hunters at equal distances every frame.
function updateDerbyHunter(race: Race, dt: number) {
  const you=race.cars[0];
  if (race.time < race.nextPlayerHunt) {
    race.hunter = -1;
    race.hunterHold = 0;
    return;
  }
  const eligible=(c:Car)=>!you.finished&&!you.wrecked&&!c.you&&!c.finished&&!c.wrecked&&
    (!race.openWorld||sameElevation(c.altitude,you.altitude,5))&&Math.hypot(c.x-you.x,c.z-you.z)<=110;
  race.hunterHold=Math.max(0,race.hunterHold-dt);
  const old=race.cars[race.hunter];
  if(old&&eligible(old)&&race.hunterHold>0)return;
  let best=-1,distance=Infinity;
  for(let i=1;i<race.cars.length;i++){
    const c=race.cars[i];if(!eligible(c))continue;
    const d=Math.hypot(c.x-you.x,c.z-you.z);
    if(d<distance){best=i;distance=d;}
  }
  race.hunter=best;race.hunterHold=best<0?0:2.4;
}
function derbyHunt(car: Car, race: Race, dodging: boolean, dt: number): DriveInput | null {
  const track = race.track;
  const you = race.cars[0];
  let prey: Car | null = null;
  let best = Infinity;
  const hunter=race.cars[race.hunter];
  const valid=(other:Car)=>other!==car&&!other.wrecked&&!other.finished&&
    (other!==you||car===hunter)&&(!race.openWorld||sameElevation(car.altitude,other.altitude,5))&&
    Math.hypot(other.x-car.x,other.z-car.z)<=110;
  car.aiCommit=Math.max(0,car.aiCommit-dt);
  const prior=race.cars[car.aiPrey];
  if(car===hunter&&valid(you)){prey=you;}
  else if(prior&&valid(prior)&&car.aiCommit>0){prey=prior;}
  else for(const other of race.cars){
    if(!valid(other))continue;
    const d=Math.hypot(other.x-car.x,other.z-car.z);
    if(d<best){best=d;prey=other;}
  }
  if(!prey){car.aiPrey=-1;car.aiCommit=0;car.aiBack=0;return null;}
  const next=race.cars.indexOf(prey);
  if(next!==car.aiPrey||car.aiCommit<=0){car.aiPrey=next;car.aiCommit=1.8;}
  // Just hit something (its own impacts grew): back off, then come again.
  const seen = car.impacts.length;
  if (seen > car.aiSeen) { car.aiSeen = seen; car.aiBack = (prey === you ? 3 : 1.6) + ((car.aiClock * 7.3) % 1) * 0.8; }
  if (seen < car.aiSeen) car.aiSeen = seen;
  const dx = prey.x - car.x, dz = prey.z - car.z;
  const dist = Math.hypot(dx, dz);
  car.aiClock += dt;
  if (car.aiBack > 0) {
    car.aiBack -= dt;
    // Stop and back away until there is room for a run-up (reversing, the nose swings toward the prey).
    if (car.speed < -7 && dist > 16) car.aiBack = 0;
    const away = Math.atan2(-dx, -dz) - car.yaw;
    return { throttle: 0, brake: 1, steer: car.speed < 0 ? -Math.sign(Math.sin(away)) : 0, drift: false, handbrake: false, use: false };
  }
  // An obstacle on the road ahead and the prey ahead along the road: the dodge goes first.
  if (dodging && forwardDelta(car.s, prey.s, track.length) > 0) return null;
  // Where the prey will be when the rival gets there.
  const t = Math.min(0.9, dist / Math.max(10, Math.abs(car.speed) + 8));
  const tx = prey.x - Math.sin(prey.yaw) * prey.speed * t;
  const tz = prey.z - Math.cos(prey.yaw) * prey.speed * t;
  const desired = Math.atan2(-(tx - car.x), -(tz - car.z));
  let err = desired - car.yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const steer = Math.min(1, Math.max(-1, err / 0.45));
  const sp = Math.abs(car.speed);
  // Too close to turn onto it: stop, back off and line up again (circling it at speed never lands a hit).
  if (dist < 14 && Math.abs(err) > 0.7) {
    if (car.speed > 3) return { throttle: 0, brake: 1, steer, drift: false, handbrake: false, use: false };
    return { throttle: 0, brake: 1, steer: -(Math.sign(err) || 1), drift: false, handbrake: false, use: false };
  }
  // The prey is behind or well to the side: swing round, handbrake when there is speed to throw the tail.
  if (Math.abs(err) > 1.3) {
    return { throttle: sp < 9 ? 1 : 0.5, brake: sp > 22 ? 0.6 : 0, steer: Math.sign(err) || 1, drift: false, handbrake: sp > 8, use: false };
  }
  const use = Boolean(car.item) && car.aiClock > 3.5 && Math.abs(err) < 0.3 && dist < 40;
  if (use) car.aiClock = 0;
  return { throttle: 1, brake: 0, steer, drift: false, handbrake: false, use };
}

/**
 * The ship's hold on the page (hull-dive.js, owner 30.11.2026: "игра в трюме, чтобы его вычинивать"): the player's
 * hits go into its compartments, and a race starts with the hull the hold has. Absent (node, Planet Lab): no-op.
 */
type ShipCore = {
  hit: (hit: { x: number; z: number; power: number }) => unknown;
  effects: () => { hull: number; engine: number };
  ship: () => { parts: Array<{ kind: string; room: number; y: number; condition: number }> };
};
/** The ship's own damage state on the page (ship-damage-core.js, IDEA-045). Absent (node, Planet Lab): no-op. */
function pageShip(): ShipCore | null {
  const d = (globalThis as unknown as { BCMShipDamage?: ShipCore }).BCMShipDamage;
  return d && typeof d.effects === "function" ? d : null;
}
/**
 * The player's ship starts as the hold left it: its hull, and a dent for each broken compartment (nose, middle,
 * stern), so the damage shows before the first hit.
 */
function fromHold(cars: Car[]) {
  const ship = pageShip();
  const you = cars[0];
  if (!ship || !you) return cars;
  const fx = ship.effects();
  // Owner 30.11.2026 (live, a race at "Корпус 0 · Двигатель 5"): the ship's damage carries into the race, but a race
  // never starts with a dead ship — hull and engine at least half.
  you.hull = you.startHull = Math.max(50, Math.min(100, fx.hull));
  you.engine = Math.max(50, Math.min(100, fx.engine));
  for (const p of ship.ship().parts) {
    if (p.kind !== "plate" || p.condition >= 99.5) continue;
    you.impacts.push({ x: p.y > 0 ? 1 : -1, z: p.room === 0 ? -1 : p.room === 2 ? 1 : 0, power: (100 - p.condition) / 2 });
  }
  return cars;
}

/** Records a hit on a car; the player's goes into the hold too. */
function hurt(car: Car, hit: { x: number; z: number; power: number }) {
  car.impacts.push(hit);
  damageSystems(car,hit.x,hit.z,hit.power);
  if (car.you) pageShip()?.hit({ x: hit.x, z: hit.z, power: hit.power * 0.5 });
}

function aiDrive(car: Car, race: Race, dt: number): DriveInput {
  const track = race.track;
  if(race.openWorld){
    const guide=guideViaduct(car,race.openWorld.viaducts,Math.abs(car.aiOffset)%3<1.5);
    if(guide){
      let err=Math.atan2(car.x-guide.x,car.z-guide.z)-car.yaw;
      err=Math.atan2(Math.sin(err),Math.cos(err));
      const target=18-Math.min(9,Math.abs(err)*10);
      return {throttle:car.speed<target?.9:.15,brake:car.speed>target+4?.7:0,
        steer:Math.max(-1,Math.min(1,err/.38)),drift:false,handbrake:false,use:false};
    }
  }
  // Damaged derby pilots value a real supply box over another ram.
  // They do not receive the road-race automatic repair.
  const service=race.mode.kind==="derby"&&(car.hull<48||Math.min(car.engine,car.left,car.right,car.brake)<42);
  const repairNow=car.item==="repair"&&service&&!car.useHeld;
  const supply=service&&!car.item?race.boxes.filter(b=>b.alive&&
      (!race.openWorld||sameElevation(car.altitude,race.openWorld.height(b.x,b.z),1.5))&&
      forwardDelta(car.s,b.s,track.length)>0&&forwardDelta(car.s,b.s,track.length)<95)
    .sort((a,b)=>forwardDelta(car.s,a.s,track.length)-forwardDelta(car.s,b.s,track.length))[0]:null;
  const look = 12 + Math.min(14, Math.max(0, car.speed) * 0.32);
  let ahead = sampleAt(track, car.s + look);
  // Slalom: steer straight for the centre of the next gate.
  let line = car.aiOffset;
  let gateClose = false;
  if (race.gates.length) {
    const next = nextGate(race, car);
    if (next && next.d < 60) {
      // Lead the gate: look a little short of it and over-aim its side, so the
      // car is already across when it gets there.
      line = Math.max(-track.halfWidth + 1, Math.min(track.halfWidth - 1, next.gate.lat * 1.35));
      ahead = sampleAt(track, car.s + Math.min(look, Math.max(4, next.d - 2)));
    }
    gateClose = Boolean(next && next.d < 34);
  }
  if(supply){
    const d=forwardDelta(car.s,supply.s,track.length);
    line=supply.lat;ahead=sampleAt(track,car.s+Math.min(look,Math.max(2,d)));
  }
  // Traps lie still, mobs walk across: a rival takes the nearest one ahead by its side and aims
  // past it, so the gate line does not drag it through. Its path to the aim is a straight line
  // across the road, checked where the hazard is, not only at the aim.
  const roadLat = project(track, car.x, car.z, car.hint).lat;
  const aimD = forwardDelta(car.s, ahead.s, track.length) || look;
  let dodge: { d: number; lat: number; gap: number } | null = null;
  const consider = (d: number, lat: number, gap: number) => {
    if (d <= 0 || d >= 32 || (dodge && dodge.d < d)) return;
    const onPath = roadLat + (line - roadLat) * Math.min(1, d / aimD);
    if (Math.abs(lat - onPath) < gap) dodge = { d, lat, gap };
  };
  for (const trap of race.traps) {
    const p = sampleAt(track, trap.s);
    consider(forwardDelta(car.s, trap.s, track.length), (trap.x - p.x) * p.nx + (trap.z - p.z) * p.nz, 3.9);
  }
  for(const mob of race.mobs){
    const d=forwardDelta(car.s,mob.s,track.length);
    const eta=Math.max(0,Math.min(2,d/Math.max(8,car.speed)));
    consider(d,Math.sin(mob.phase+mob.rate*eta)*mob.amp,3.6);
  }
  // Road traffic: find an available side before reaching a slower rival.
  if(race.mode.kind!=="derby")for(const other of race.cars){
    if(other===car||other.finished||other.speed>=car.speed-3)continue;
    if(race.openWorld&&!sameElevation(car.altitude,other.altitude))continue;
    consider(forwardDelta(car.s,other.s,track.length),project(track,other.x,other.z,other.hint).lat,3.4);
  }
  for (const b of race.blocks) if(!b.broken)consider(forwardDelta(car.s, b.s, track.length), b.lat, b.r + 2.4);
  if (dodge) {
    const { d, lat, gap } = dodge as { d: number; lat: number; gap: number };
    line = passBeside(lat, roadLat, track.halfWidth, gap + 0.4);
    ahead = sampleAt(track, car.s + d + 3);
  }
  // Owner 17.12: «они между собой тоже должны пинаться». On road races every other rival is a shover: with a
  // car alongside (player or rival alike) it leans its line into it instead of only passing. Contact physics does
  // the rest, so rivals knock each other about, not only the player.
  else if(race.mode.kind!=="derby"&&race.cars.indexOf(car)%2===1&&car.speed>14){
    const len=track.length;
    for(const other of race.cars){
      if(other===car||other.finished||other.wrecked)continue;
      if(race.openWorld&&!sameElevation(car.altitude,other.altitude))continue;
      let d=forwardDelta(car.s,other.s,len);if(d>len/2)d-=len;
      if(Math.abs(d)>3.2)continue;
      const lat=project(track,other.x,other.z,other.hint).lat;
      if(Math.abs(lat-roadLat)>5)continue;
      line=Math.max(-track.halfWidth+1,Math.min(track.halfWidth-1,lat));
      break;
    }
  }
  // Derby: hunt (derbyHunt). An obstacle ahead with the prey ahead comes first: the dodge above.
  if (race.mode.kind === "derby"&&!supply) {
    const hunt = derbyHunt(car, race, Boolean(dodge),dt);
    if (hunt) return {...hunt,use:repairNow||hunt.use};
  }
  const desired = Math.atan2(
    -(ahead.x + ahead.nx * line - car.x),
    -(ahead.z + ahead.nz * line - car.z),
  );
  let err = desired - car.yaw;
  while (err > Math.PI) err -= Math.PI * 2;
  while (err < -Math.PI) err += Math.PI * 2;
  const steer = Math.min(1, Math.max(-1, err / 0.55));
  const curve = sampleAt(track, car.s + 20).curvature;
  const you = race.cars[0];
  // Rivals keep pace with the faster road cars (0.17.529: player top 56 → 72).
  let target = 43 + race.mode.rivalPace - curve * 150;
  // A slalom pilot lifts off before a gate to make the line.
  if (gateClose) target = Math.min(target, 27 + race.mode.rivalPace * 0.3);
  const gap = progress(you, track.length) - progress(car, track.length);
  if (gap > 70) target += 4.5;
  if (gap < -90) target -= 3;
  if (car.slick > 0) target -= 8;
  if(supply)target=Math.min(target,22);
  car.aiClock += dt;
  const use = repairNow||(Boolean(car.item) && car.aiClock > 4.2 && Math.abs(err) < 0.4);
  if (use) car.aiClock = 0;
  return {
    throttle: car.speed < target ? 1 : 0.2,
    brake: car.speed > target + 7 ? 0.85 : 0,
    steer,
    // No drift through the slalom: the slide carries the car past the gate.
    drift: !race.gates.length && Math.abs(err) > 0.5 && car.speed > 20,
    handbrake: false,
    use,
  };
}

function stepCar(car: Car, input: DriveInput, dt: number, race: Race) {
  // The wreck mesh, collision obstacle and car must share exactly one pose.
  if(car.wrecked){car.speed=0;car.lat=0;car.boost=0;return;}
  const track = race.track;
  if(race.openWorld&&car.altitude===null)car.altitude=race.openWorld.height(car.x,car.z);
  const grip=race.openWorld&&car.airT>0?.08:1;
  if (car.finished) {
    car.speed *= Math.exp(-1.4 * dt);
    car.lat *= Math.exp(-6 * dt);
  }
  if (car.boost > 0) {
    car.boost -= dt;
    if (!car.finished) car.speed += 34 * dt * (0.3 + 0.7 * (car.engine / 100));
  }
  if (car.slick > 0) {
    car.slick -= dt;
    car.speed *= Math.exp(-1.5 * dt);
  }
  if (!car.finished && !(race.pitting && car.you)) {
    // BUG-068: faster road races; derby retains its calibrated ramming physics.
    // Verified by the complete-lap controller in scripts/race-balance.test.mjs.
    const derby = race.mode.kind === "derby";
    const drive = derby ? 0.2 + 0.8 * (car.engine / 100) : 0.55 + 0.45 * (car.engine / 100);
    // Owner 17.12: «слишком медленно по таким большим трассам» — road races accelerate harder and top out higher.
    car.speed += (input.throttle * (derby ? 26 : 44) * drive - input.brake * 48 * (.38+.62*car.brake/100)) * dt * grip;
    const coast = input.throttle < 0.05 && input.brake < 0.05;
    car.speed *= Math.exp(-(coast ? 0.42 : 0.18) * dt);
    const cap =
      (derby ? (car.boost > 0 ? 56 : 40) : (car.boost > 0 ? 92 : 72)) *
      (derby ? 0.42 + 0.58 * (car.hull / 100) : 0.78 + 0.22 * (car.hull / 100)) *
      (derby ? 0.5 + 0.5 * (car.engine / 100) : 0.75 + 0.25 * (car.engine / 100));
    car.speed = Math.min(cap, Math.max(-12, car.speed));
    if (car.engine < 40) {
      car.engineTick += dt;
      if (car.engineTick > 1.35) {
        car.engineTick = 0;
        car.misfire = 0.45;
        car.speed *= 0.76;
      }
    } else car.engineTick = 0;
  }
  if (car.misfire > 0) car.misfire = Math.max(0, car.misfire - dt);
  // Rivals have no pit (only the player stops to weld): their mechanics patch hull and engine on the move,
  // otherwise the traps of a higher level would leave them slower than on level 1.
  if (!car.you && race.mode.kind !== "derby") {
    car.engine = Math.min(100, car.engine + 6 * dt);
    car.hull = Math.min(100, car.hull + 6 * dt);
    car.left=Math.min(100,car.left+6*dt);car.right=Math.min(100,car.right+6*dt);car.brake=Math.min(100,car.brake+6*dt);
  }
  if (race.pitting && car.you) car.speed *= Math.exp(-3.4 * dt);

  const sp = Math.abs(car.speed);
  const speedFactor =
    Math.min(1, Math.max(0.22, sp / 15)) * (1 - Math.min(race.mode.kind === "derby" ? 0.4 : 0.25, Math.max(0, (sp - 34) / 50)));
  const reverse = car.speed >= 0 ? 1 : -1;
  const handbrake = !!(input.handbrake && sp > 8 && Math.abs(input.steer) > 0.12 && !car.finished);
  const wantDrift = !handbrake && input.drift && sp > 9 && Math.abs(input.steer) > 0.15 && !car.finished;
  const stabilizers=(car.left+car.right)/200;
  const pull=sp>5?(car.right-car.left)/100*.22:0;
  const previousYaw = car.yaw;
  car.yaw += (input.steer * (handbrake ? 3.6 : wantDrift ? 2.45 : 2.05) * (.5+.5*stabilizers)+pull) * speedFactor * reverse * dt * grip;

  // Bank into lateral acceleration. Use the physics clock so a slow
  // renderer and a fast one see the same pose at the same point in a bend.
  const turnRate = dt > 0 ? (car.yaw - previousYaw) / dt : 0;
  const targetBank = Math.max(-0.32, Math.min(0.32, turnRate * car.speed * 0.006));
  car.bank += (targetBank - car.bank) * (1 - Math.exp(-10 * dt));

  if(grip<1){car.drifting=false;car.drift=0;}
  else if (handbrake) {
    // A handbrake turns the nose and dumps speed. It does not store a drift boost.
    car.drifting = false;
    car.drift = 0;
    car.lat += input.steer * 26 * dt;
    car.lat *= Math.exp(-2.2 * dt);
    car.speed *= Math.exp(-1.8 * dt);
  } else if (wantDrift) {
    car.drifting = true;
    car.drift = Math.min(1.35, car.drift + dt * (0.7 + Math.abs(input.steer) * 0.8));
    car.lat += input.steer * 18 * dt;
    car.lat *= Math.exp(-1.5 * dt);
  } else {
    if (car.drifting && car.drift > 0.42) {
      car.boost = Math.max(car.boost, car.drift > 0.95 ? 0.72 : 0.42);
    }
    car.drifting = false;
    car.drift = Math.max(0, car.drift - dt * 1.8);
    car.lat *= Math.exp(-8.5 * dt);
  }

  const oldX=car.x,oldZ=car.z;
  const fx = -Math.sin(car.yaw);
  const fz = -Math.cos(car.yaw);
  car.x += (fx * car.speed + Math.cos(car.yaw) * car.lat) * dt;
  car.z += (fz * car.speed + -Math.sin(car.yaw) * car.lat) * dt;

  const open=race.openWorld;
  if(open&&race.map){
    const half=race.map.size/2-8;
    if(Math.abs(car.x)>half||Math.abs(car.z)>half){
      car.x=Math.max(-half,Math.min(half,car.x));car.z=Math.max(-half,Math.min(half,car.z));
      car.speed*=.3;car.lat*=.3;
    }
    const ground=open.surface(car.x,car.z);
    const surfaces=open.surfaces(car.x,car.z);
    if(car.airT<=0&&car.deck===null){
      if(ground.water&&!surfaces.some(s=>s.deck!==null&&sameElevation(s.height,car.altitude,.9))){car.x=oldX;car.z=oldZ;car.speed*=-.18;car.lat*=.2;}
      else if(!ground.road){car.speed*=Math.exp(-.48*dt);car.lat*=Math.exp(-1.2*dt);}
    }
    // Houses are solid for a car in the air too, up to their roof; a roof is a surface to land on (BUG-120).
    // A bypass deck passes over the houses beside it.
    if(car.deck===null||car.deck>=ROOF_ID){
      const out=open.pushOut(car.x,car.z,car.altitude);
      if(out.blocked){car.x=oldX;car.z=oldZ;}else{car.x=out.x;car.z=out.z;}
      for(const {nx,nz} of out.hits){
        const into=wallImpulse(car,nx,nz);
        if(into>6&&car.wreckCd<=0){
          const damage=(race.mode.kind==="derby"?derbyImpactCost(into):into-6)*(car.armour>0?.5:1);car.hull=Math.max(0,car.hull-damage);
          const dir=localDir(car,-nx,-nz);hurt(car,{...dir,power:damage});car.wreckCd=.6;car.hit="ram";car.hazardCd=.6;
        }
      }
    }
    let launch=0;
    if(car.airT<=0&&car.deck===null&&car.rampCd<=0&&car.speed>15){
      for(const r of race.ramps){
        const fx=-Math.sin(r.yaw),fz=-Math.cos(r.yaw),dx=car.x-r.x,dz=car.z-r.z;
        const before=(oldX-r.x)*fx+(oldZ-r.z)*fz,after=dx*fx+dz*fz;
        if(before<r.len*.5&&after>=r.len*.5&&Math.abs(dx*fz-dz*fx)<r.half){
          launch=Math.min(14,car.speed*1.1/r.len);car.rampCd=2;break;
        }
      }
    }
    const contact=open.surfaces(car.x,car.z);
    contact[0].height+=rampHeight(car.x,car.z,race.ramps);
    const hit=stepElevation(car,contact,dt,launch);
    if(hit>7){
      // Owner 17.12: rolling off the track edge must not break the car in a plain race; only a real drop hurts.
      const damage=race.mode.kind==="derby"?derbyImpactCost(hit)* (car.armour>0?.5:1):Math.max(0,hit-11)*2;
      car.hull=Math.max(0,car.hull-damage);hurt(car,{x:0,z:-.2,power:damage});car.speed*=.78;
      car.hazardCd=.5;car.hit="ram";
    }
    if(car.altitude!==null&&car.altitude<race.map.sea-2){
      if(race.mode.kind==="derby")car.hull=Math.max(0,car.hull-12);respawnCar(car,track);
    }
  }
  const proj = project(track, car.x, car.z, car.hint);
  car.hint = proj.index;
  let fell = false;
  if (!open&&Math.abs(proj.lat) > track.halfWidth) {
    const sign = Math.sign(proj.lat) || 1;
    const overflow = Math.abs(proj.lat) - track.halfWidth;
    car.x -= proj.nx * sign * overflow;
    car.z -= proj.nz * sign * overflow;
    car.lat *= 0.15;
    car.speed *= Math.max(0.82, 1 - overflow * 0.04);
    if (overflow > 5.5) {
      respawnCar(car, track);
      fell = true;
    }
  }

  if (!fell) {
    const prev = car.s;
    car.s = proj.s;
    const d = forwardDelta(prev, car.s, track.length);
    if (d < -0.2 && sp > 7) car.wrongT += dt;
    else car.wrongT = Math.max(0, car.wrongT - dt * 2);
    if (!car.finished) {
      // One gate at a time, in order: weaving across a gate line never counts twice.
      const gates = race.gates;
      if (gates.length && car.gateNext < 0) {
        const ahead = gates.findIndex((g) => g.s >= car.s);
        car.gateNext = ahead < 0 ? 0 : ahead;
      }
      const gate = gates[car.gateNext];
      if (gate && crossedForward(prev, car.s, gate.s, track.length)) {
        if (Math.abs(proj.lat - gate.lat) > gate.half) {
          car.missed += 1;
          car.lapInvalid=true;
          car.penalty += race.mode.penalty;
        }
        car.gateNext = (car.gateNext + 1) % gates.length;
      }
    }
    const gateS = track.checkpoints[car.gate];
    const passed=open?gateCrossing({x:oldX,z:oldZ},car,sampleAt(track,gateS),track.halfWidth):crossedForward(prev,car.s,gateS,track.length);
    if (!car.finished && passed) {
      if (car.gate === 0) {
        const lapT = race.time - car.lapStart;
        if (!car.lapInvalid && lapT > 1 && (car.bestLap === 0 || lapT < car.bestLap)) car.bestLap = lapT;
        if(car.you){
          if(car.lapInvalid)race.ghost.invalidate();
          race.ghost.split(0,lapT);race.ghost.finish(lapT,car);
        }
        car.lapInvalid=false;
        car.lapStart = race.time;
        car.lapsDone += 1;
        car.gate = 1;
        if (car.lapsDone >= race.laps) {
          car.finished = true;
          car.finishTime = race.time + car.penalty;
          if (car.you) race.storedBest=race.ghost.best();
        } else if(car.you){race.ghost.begin(false,car);race.storedBest=race.ghost.best();}
      } else {
        if(car.you)race.ghost.split(car.gate,race.time-car.lapStart);
        car.gate += 1;
        if (car.gate >= track.checkpoints.length) car.gate = 0;
      }
    }
  }

  if (sp < 2.5 && !car.finished && (car.ai || input.throttle > 0.2)) car.stuck += dt;
  else car.stuck = 0;
  if (!open&&race.mode.kind!=="derby"&&car.ai && car.stuck > 3.2) respawnCar(car, track);
  if (!open&&race.mode.kind!=="derby"&&car.you && car.stuck > 2.4) respawnCar(car, track);
  // A stuck derby rival reverses to escape; no free teleport to a checkpoint.
  if(!open&&race.mode.kind==="derby"&&car.ai&&car.stuck>2.4){car.aiBack=Math.max(car.aiBack,1.4);car.stuck=0;}
  if (car.you && car.wrongT > 1.7 && race.mode.kind !== "derby") respawnCar(car, track);

  const pressed = input.use && !car.useHeld;
  car.useHeld = input.use;
  if (pressed && car.item) applyItem(race, race.cars.indexOf(car));
}

const ROSTER = [
  { name: "Ты", you: true, color: 0xe4a322, offset: 0 },
  { name: "Kestrel", you: false, color: 0x5ec8c5, offset: 2.2 },
  { name: "Brine", you: false, color: 0xe25b3a, offset: -2.2 },
  { name: "Halo", you: false, color: 0xd7d2c8, offset: 0.4 },
];

/** Elimination: once the leader has done n laps, n cars are out (two reach the finish). */
function eliminate(race: Race) {
  if (race.mode.kind !== "elimination") return;
  const racing = race.cars.filter((c) => !c.out && !c.finished);
  const leadLaps = Math.max(0, ...race.cars.filter((c) => !c.out).map((c) => c.lapsDone));
  const allowed = Math.min(leadLaps, race.cars.length - 2);
  if (race.eliminated >= allowed || racing.length < 2) return;
  const last = racing.reduce((a, b) => (b.place > a.place ? b : a));
  race.eliminated += 1;
  last.out = true;
  last.outOrder = race.eliminated;
  last.finished = true;
  last.finishTime = race.time;
  rank(race.cars, race.track.length);
}

/**
 * Derby (owner 29.11.2026, IDEA-044; Carmageddon 2 genre only). Cars ram each other: the closing speed makes the
 * damage, with independently calculated armoured recoil on the rammer. A car out of hull is wrecked and stays on the road as
 * its wreck, which hurts whoever runs into it. The player's clock runs down; a solid hit gives 4 s, a wreck 15 s.
 * Outcomes: every rival wrecked (win), the laps done (finish order), the player wrecked or out of time (lose).
 */
export function derbyMass(length: number) {
  return Number.isFinite(length) ? Math.max(.65, Math.min(1.8, (length/9)**1.6)) : 1;
}
function derbyImpactCost(closing: number) {
  return closing < 2.5 ? 0 : Math.min(20, 0.5 + closing * closing / 150);
}
// A massive fixed obstacle absorbs no recoil. Keep this separate from
// the deliberately gentler car-to-car and glancing contact budget.
export function derbyObstacleCost(closing: number) {
  return closing <= 6 ? 0 : Math.min(20, 0.5 + closing * closing / 65);
}
export function derbyRamCosts(closing: number, difficulty: number, nose: number, attacker: {you: boolean; armour: number; ramBoost: number; raceMass?: number}, target: {you: boolean; armour: number; raceMass?: number}) {
  const am=attacker.raceMass??1,tm=target.raceMass??1;
  const received=2*am/(am+tm), returned=2*tm/(am+tm);
  const base = derbyImpactCost(closing);
  const angle = ramContactScale(nose);
  const boost = attacker.ramBoost > 0 ? 1.8 : 1;
  const targetArmour = target.armour > 0 ? 0.5 : 1;
  const selfArmour = attacker.armour > 0 ? 0.5 : 1;
  const damage = target.you
    ? Math.min(20, base * received * difficulty * angle * boost) * targetArmour
    : Math.min(45, closing * 1.7 * received * difficulty * angle * boost * (attacker.you ? 1.5 : 1)) * targetArmour;
  const recoil = Math.min(20, base * returned * (1.15 - 0.25 * Math.max(0, Math.min(1, -nose)))) * selfArmour;
  return { damage, recoil };
}

// Share the physical response. Wrecks, damage and time bonuses belong to derby.
function resolveRacerContact(a: Car, b: Car, startA: ContactPoint, startB: ContactPoint) {
  const contact=sweptContact(startA,a,startB,b,3);
  if(!contact)return null;
  const {nx,nz,t,depth}=contact;
  if(t<1){
    // Move both to the instant of impact before resolving velocity.
    a.x=startA.x+(a.x-startA.x)*t;a.z=startA.z+(a.z-startA.z)*t;
    b.x=startB.x+(b.x-startB.x)*t;b.z=startB.z+(b.z-startB.z)*t;
  }
  const av=velocity(a),bv=velocity(b);
  const avx=av.x,avz=av.z,bvx=bv.x,bvz=bv.z;
  const ma=a.raceMass??1,mb=b.raceMass??1;
  const closing = pairImpulse(a,b,nx,nz,ma,mb);
  // Pushed apart either way, so cars never sit inside each other.
  const push = depth+.002, pa=push*mb/(ma+mb),pb=push*ma/(ma+mb);
  a.x -= nx * pa; a.z -= nz * pa; b.x += nx * pb; b.z += nz * pb;
  return {closing,t,nx,nz,avx,avz,bvx,bvz};
}

function roadContacts(race: Race, previous: ContactPoint[], dt: number) {
  for (const car of race.cars) {
    car.ramCd = Math.max(0,car.ramCd-dt);
    if (car.roadSpark && race.time-car.roadSpark.time >= 0.32) car.roadSpark = undefined;
  }
  const active = race.cars.map((car,i) =>
    !car.finished && !car.out && !car.wrecked && car.airT <= 0 &&
    // A respawn is not a high-speed sweep across the field.
    Math.hypot(car.x-previous[i].x,car.z-previous[i].z) < 10);
  for (let i=0; i<race.cars.length; i++) {
    if (!active[i]) continue;
    const a = race.cars[i];
    for (let j=i+1; j<race.cars.length; j++) {
      if (!active[j]) continue;
      const b = race.cars[j];
      if (race.openWorld && !sameElevation(a.altitude,b.altitude)) continue;
      const impact = resolveRacerContact(a,b,previous[i],previous[j]);
      if (!impact) continue;
      // The lower index owns one burst per pair, at the contact point
      // before the rest of this step separates the racers.
      if (impact.closing >= 2.5 && (!a.roadSpark || race.time-a.roadSpark.time > 0.1)) {
        a.roadSpark = {time:race.time, x:(a.x+b.x)/2, z:(a.z+b.z)/2,
          nx:impact.nx, nz:impact.nz, speed:impact.closing, altitude:a.altitude};
      }
      // Use the rest of the step after impact. Otherwise two racers in
      // side contact repeatedly rewind and lose their forward travel.
      for (const car of [a,b]) {
        if (impact.t < 1) {
          const v = velocity(car);
          car.x += v.x * dt * (1-impact.t);
          car.z += v.z * dt * (1-impact.t);
        }
        // Never grant immunity to traps by touching a rival.
        if (impact.closing >= 2.5) car.ramCd = 0.6;
      }
    }
  }
}

function derbyStep(race: Race, dt: number, previous: ContactPoint[]) {
  const cars = race.cars;
  const you = cars[0];
  const k = race.mode.ramDamage || 1;
  const wreck = (car: Car, by: Car | null) => {
    if (car.wrecked) return;
    car.wrecked = true;
    car.finished = true;
    car.out = true;
    car.finishTime = race.time;
    car.speed = 0;car.lat=0;car.boost=0;car.drift=0;car.drifting=false;
    if(car.you)race.pitting=false;
    race.wrecks.push({ x: car.x, z: car.z, yaw: car.yaw, car: cars.indexOf(car) });
    if (by && by.you && !car.you) race.timeLeft += 15;
  };
  for (const car of cars) {
    car.ramCd = Math.max(0, car.ramCd - dt);
    car.wreckCd = Math.max(0, car.wreckCd - dt);
    car.armour = Math.max(0, car.armour - dt);
    car.ramBoost = Math.max(0, car.ramBoost - dt);
    car.rampCd = Math.max(0, car.rampCd - dt);
    // Ramps: a fast car crossing one leaves the ground on an arc as high as its speed allows.
    if(race.openWorld||car.wrecked)continue;
    if (car.airT > 0) {
      car.airT += dt;
      const t = car.airT / car.airDur;
      if (t >= 1) { car.airT = 0; car.y = 0; }
      else car.y = 4 * Math.min(4, Math.abs(car.speed) * 0.11) * t * (1 - t);
    } else if (!car.wrecked && car.rampCd === 0 && Math.abs(car.speed) > 15) {
      for (const ramp of race.ramps) {
        const ahead = forwardDelta(ramp.s, car.s, race.track.length);
        if (ahead < 0 || ahead > ramp.len) continue;
        const lat = project(race.track, car.x, car.z, car.hint).lat;
        if (Math.abs(lat - ramp.lat) > ramp.half) continue;
        car.airDur = Math.min(1.6, Math.abs(car.speed) / 20);
        car.airT = 1e-3;
        car.rampCd = car.airDur + 0.6;
        break;
      }
    }
  }
  for(const car of cars)if(car.hull<=0&&!car.wrecked)wreck(car,null);
  // Static obstacles: first swept contact, independent of obstacle array order.
  // A fast car cannot cross a complete hulk between two simulation samples.
  for (const [index,car] of cars.entries()) {
    if (car.wrecked || (!race.openWorld && car.airT > 0)) continue;
    let first: {block:typeof race.blocks[number];contact:NonNullable<ReturnType<typeof sweptContact>>}|null=null;
    for (const block of race.blocks) {
      if(block.broken||(race.openWorld&&!sameElevation(car.altitude,race.openWorld.height(block.x,block.z))))continue;
      const contact=sweptContact(block,block,previous[index],car,block.r+1.3);
      if(contact&&(!first||contact.t<first.contact.t))first={block,contact};
    }
    if(!first)continue;
    const {block:b,contact:{nx,nz}}=first,reach=b.r+1.3;
    const v=velocity(car),closing=-(v.x*nx+v.z*nz);
    if(b.kind==="crate"&&closing>6&&car.wreckCd<=0){
      b.integrity=Math.max(0,(b.integrity??32)-(closing-6)*1.6);
      if(b.integrity===0){
        b.broken=true;car.speed*=.89;car.lat*=.89;car.wreckCd=.25;
        if(car.you)race.timeLeft+=3;
        // Stop at the destroyed obstacle this step; next tick may
        // proceed through it without tunnelling through a hulk behind it.
        car.x=b.x+nx*reach;car.z=b.z+nz*reach;
        continue;
      }
    }
    car.x=b.x+nx*reach;car.z=b.z+nz*reach;
    const into=wallImpulse(car,nx,nz);
    if(car.wreckCd>0||into<=0)continue;
    const dmg=(b.kind==="crate"?(into>6?derbyImpactCost(into):0):derbyObstacleCost(into))*(car.armour>0?.5:1);
    car.wreckCd=.6;
    if(dmg<=0)continue;
    car.hull=Math.max(0,car.hull-dmg);
    hurt(car,{...localDir(car,-nx,-nz),power:dmg});
    car.hit="ram";car.hazardCd=Math.max(car.hazardCd,.6);
    if(car.hull<=0)wreck(car,null);
  }
  for (let i = 0; i < cars.length; i += 1) {
    for (let j = i + 1; j < cars.length; j += 1) {
      const a = cars[i], b = cars[j];
      if (a.wrecked || b.wrecked || (a.finished && !a.you) || (b.finished && !b.you)) continue;
      if (race.openWorld?!sameElevation(a.altitude,b.altitude):a.airT>0||b.airT>0)continue;
      const impact=resolveRacerContact(a,b,previous[i],previous[j]);
      if(!impact)continue;
      const {closing,nx,nz,avx,avz,bvx,bvz}=impact;
      if (closing < 2.5 || a.ramCd > 0 || b.ramCd > 0) continue;
      // Whose nose went in: the one moving harder toward the other.
      const aIn = avx * nx + avz * nz, bIn = -(bvx * nx + bvz * nz);
      const hitter = aIn >= bIn ? a : b, hit = hitter === a ? b : a;
      // Independent recoil: a ram pickup or the victim's armour cannot damage the attacker more.
      const onHitter=localDir(hitter,hitter===a?nx:-nx,hitter===a?nz:-nz);
      const {damage:dmg,recoil}=derbyRamCosts(closing,k,onHitter.z,hitter,hit);
      // Where it landed: on the rammed car, the side the other came from; on the rammer, its nose.
      const towardHitter = hit === b ? { x: -nx, z: -nz } : { x: nx, z: nz };
      const onHit = localDir(hit, towardHitter.x, towardHitter.z);
      hurt(hit, { x: onHit.x, z: onHit.z, power: dmg });
      hurt(hitter, { ...onHitter, power: recoil });
      hit.hull = Math.max(0, hit.hull - dmg);
      hitter.hull = Math.max(0, hitter.hull - recoil);
      // Velocity was resolved by the contact impulse; do not overwrite it with arcade speed multipliers.
      hit.hit = "ram"; hit.hazardCd = Math.max(hit.hazardCd, 0.6);
      a.ramCd = b.ramCd = 0.5;
      // A beginner has time to recover from a rival ram even if the pursuer changes.
      if (race.level === 1 && hit.you && dmg >= 8) race.nextPlayerHunt = race.time + 4;
      if (hitter.you && dmg >= 8) race.timeLeft += 4;
      if (hit.hull <= 0) wreck(hit, hitter);
      if (hitter.hull <= 0) wreck(hitter, hit);
    }
  }
  // Wrecks are in the way: a bump, a little damage, pushed out.
  for (const w of race.wrecks) {
    for (const car of cars) {
      if (car.wrecked || car.airT>0 || cars.indexOf(car) === w.car || (race.openWorld&&!sameElevation(car.altitude,cars[w.car]?.altitude??null))) continue;
      const contact=sweptContact(w,w,previous[cars.indexOf(car)],car,3.2);
      if(!contact)continue;
      const {nx,nz}=contact;
      car.x=w.x+nx*3.202;car.z=w.z+nz*3.202;
      const closing=wallImpulse(car,nx,nz);
      if(car.wreckCd===0&&closing>4){
        const damage=derbyImpactCost(closing)*(car.armour>0?.5:1);
        car.hull=Math.max(0,car.hull-damage);hurt(car,{...localDir(car,-nx,-nz),power:damage});
        car.wreckCd=.8;car.hit="ram";car.hazardCd=.6;
        if(car.hull<=0)wreck(car,null);
      }
    }
  }
  if (race.result) return;
  if (you.wrecked) { race.result = "lost"; return; }
  if (cars.every((c) => c.you || c.wrecked)) {
    race.result = "wrecked";
    you.finished = true;
    you.finishTime = race.time;
    return;
  }
  if (you.finished) return;
  if (race.go <= 0) race.timeLeft = Math.max(0, race.timeLeft - dt);
  if (race.timeLeft <= 0) {
    race.result = "timeout";
    you.finished = true;
    you.out = true;
    you.finishTime = race.time;
  }
}

/** Planets whose races run on a map of the planet (world-map.ts). */
const MAP_PLANETS = ["fable", "akenat"];

/** planet: the First Planet the race is on (its form of the race); level: 1..3. */
export function createRace(seed = 0, planet?: string, level?: number, kind?: RaceKind,course:RaceCourse="classic"): Race {
  const locationSeed = Number(seed) >>> 0;
  // Owner 20.11.2026 (#143): the mode picked for this planet (or its default); 29.11.2026: Fable races the derby.
  const mode = raceModeFor(planet, level ?? loadRaceLevel(planet), kind ?? loadRaceKind(planet));
  // Owner 30.11.2026: the race runs on the planet itself — a map of kilometres with towns and roads — and each race is
  // a random circuit over those roads (Need for Speed as a genre only). Fable first; the other planets keep the lap.
  const map = planet && (MAP_PLANETS.includes(planet)||(planet==="first"&&course==="world")) ? createPlanetMap(planet, 1) : null;
  const route = map ? pickRoute(map, locationSeed, mode.level) : null;
  const track = route ? buildTrackFromPoints(route.points, locationSeed) : buildTrack(locationSeed, planet, mode.level);
  if (map) track.heightAt = (x: number, z: number) => map.roadHeight(x, z);
  // On the map the race keeps to the town's street (houses stand beside it), so the wide derby band narrows to it.
  track.halfWidth = map ? Math.min(mode.halfWidth, 10.5) : mode.halfWidth;
  // A long route is run twice, not three times; the derby clock grows with it.
  const laps = map ? Math.min(mode.laps, 2) : mode.laps;
  const timeLimit = (mode.timeLimit || 0) + (map ? Math.round(track.length / 25) : 0);
  const hazards = layoutHazards(track, locationSeed, planet, mode.level);
  const arena = layoutArena(track, locationSeed, mode, layoutPit(track), Boolean(map));
  let leavingPit = false;
  const race: Race = {
    seed: locationSeed,
    course,
    openWorld:map&&course==="world"&&mode.kind==="derby"?createOpenRoadWorld(map,locationSeed):null,
    planet,
    mode,
    level: mode.level,
    laps,
    gates: layoutGates(track, locationSeed, mode),
    eliminated: 0,
    track,
    cars: fromHold(ROSTER.map((spec, i) => makeCar(track, i, spec))),
    boxes: mode.items ? layoutBoxes(track, locationSeed) : [],
    traps: hazards.traps,
    mobs: hazards.mobs,
    pit: layoutPit(track),
    pitting: false,
    slicks: [],
    blocks: arena.blocks,
    ramps: arena.ramps,
    arches: arena.arches,
    map,
    route,
    wrecks: [],
    hunter: -1,
    hunterHold: 0,
    nextPlayerHunt: 0,
    timeLeft: mode.kind === "derby" ? timeLimit : 0,
    result: null,
    time: 0,
    go: 0,
    storedBest: 0,
    ghost:createLapGhost(ghostTrackKey(track,planet||"galia",mode.kind,mode.level),mode.kind==="laps"||mode.kind==="slalom"),
    step(dt, input, live) {
      if (!live) return;
      this.time += dt;
      this.go = Math.max(0, this.go - dt);
      if(this.mode.kind==="derby")updateDerbyHunter(this,dt);
      const previous=this.cars.map(car=>({x:car.x,z:car.z}));
      const intents:DriveInput[]=this.cars.map(car=>car.you?input:car.wrecked?{throttle:0,brake:0,steer:0,drift:false,handbrake:false,use:false}:aiDrive(car,this,dt));
      for(let i=0;i<this.cars.length;i++)stepCar(this.cars[i],intents[i],dt,this);
      for (const box of this.boxes) {
        if (!box.alive) {
          box.cooldown -= dt;
          if (box.cooldown <= 0) box.alive = true;
          continue;
        }
        for (const car of this.cars) {
          if (car.item || car.finished || car.airT>0 || (this.openWorld&&!sameElevation(car.altitude,this.openWorld.height(box.x,box.z)))) continue;
          const dx = car.x - box.x;
          const dz = car.z - box.z;
          if (dx * dx + dz * dz < 9.6) {
            car.item = rollItem(box.s + this.time, this.mode.kind === "derby");
            box.alive = false;
            box.cooldown = 11;
            break;
          }
        }
      }
      for (const mob of this.mobs) {
        mob.phase += dt * mob.rate;
        mob.lat = Math.sin(mob.phase) * mob.amp;
        const p = sampleAt(this.track, mob.s);
        mob.x = p.x + p.nx * mob.lat;
        mob.z = p.z + p.nz * mob.lat;
      }
      for (const car of this.cars) {
        if (car.hazardCd > 0) car.hazardCd = Math.max(0, car.hazardCd - dt);
        if (car.hazardCd === 0) car.hit = null;
        if (car.finished || car.airT>0) continue;
        for (const trap of this.traps) {
          const dx = car.x - trap.x;
          const dz = car.z - trap.z;
          if (dx * dx + dz * dz < 7.2 && (!this.openWorld||sameElevation(car.altitude,this.openWorld.height(trap.x,trap.z)))) strike(car, "trap");
        }
        for (const mob of this.mobs) {
          const dx = car.x - mob.x;
          const dz = car.z - mob.z;
          if (dx * dx + dz * dz < 5.8 && (!this.openWorld||sameElevation(car.altitude,this.openWorld.height(mob.x,mob.z)))) strike(car, "mob");
        }
      }
      const you = this.cars[0];
      const inside = carInPit(you, this.track, this.pit)&&(!this.openWorld||sameElevation(you.altitude,this.openWorld.height(you.x,you.z),1));
      const hurt = you.hull < 98 || you.engine < 98||Math.min(you.left,you.right,you.brake)<98;
      if (!inside) leavingPit = false;
      if (!leavingPit && !this.pitting && hurt && !you.wrecked && Math.abs(you.speed) < 26 && inside) this.pitting = true;
      if (this.pitting && !inside && you.speed > 10) this.pitting = false;
      this.slicks = this.slicks.filter((slick) => {
        slick.life -= dt;
        if (slick.life <= 0) return false;
        this.cars.forEach((car, index) => {
          if (car.finished || car.airT>0 || (index === slick.owner && slick.life > 6.4)) return;
          if(this.openWorld&&!sameElevation(car.altitude,slick.altitude??null))return;
          const dx = car.x - slick.x;
          const dz = car.z - slick.z;
          if (dx * dx + dz * dz < 10.9) car.slick = Math.max(car.slick, 1.15);
        });
        return true;
      });
      if (this.mode.kind === "derby") derbyStep(this, dt, previous);
      else roadContacts(this,previous,dt);
      rank(this.cars, this.track.length);
      eliminate(this);
      if(you.lapInvalid)this.ghost.invalidate();
      if(!you.finished)this.ghost.capture(this.time-you.lapStart,you);
    },
    hud() {
      const you = this.cars[0];
      const gate = this.gates.length ? nextGate(this, you) : null;
      return {
        mode: this.mode.kind,
        timeLeft: this.timeLeft,
        wrecked: this.cars.filter((c) => !c.you && c.wrecked).length,
        result: this.result ?? (this.mode.kind === "derby" && you.finished && !you.out ? "laps" : null),
        title: this.mode.title,
        map: this.mode.map,
        rules: this.mode.rules,
        level: this.level,
        laps: this.laps,
        penalty: you.penalty,
        missed: you.missed,
        out: you.out,
        nextGate: gate ? gate.d : -1,
        lap: Math.min(this.laps, you.lapsDone + 1),
        time: this.time,
        lapTime: this.time - you.lapStart,
        bestLap: you.bestLap,
        storedBest: this.storedBest,
        ghostDelta:this.ghost.delta(),ghostBest:this.ghost.best(),
        systems:{left:you.left,right:you.right,brake:you.brake},smashed:this.blocks.filter(b=>b.broken).length,
        elevation:this.openWorld&&you.altitude!==null?{height:you.altitude,deck:you.deck,airborne:you.airT>0}:undefined,
        speed: Math.abs(you.speed),
        place: you.place,
        total: this.cars.length,
        item: you.item,
        hazard: you.hazardCd > 0 ? you.hit : this.mode.kind !== "derby" && you.ramCd > 0 ? "ram" : null,
        hull: you.hull,
        engine: you.engine,
        misfire: you.misfire > 0,
        pitting: this.pitting,
        // Only when the pit is ahead and close: forwardDelta goes negative once it is behind (owner 30.11.2026: the hint
        // hung over the whole lap, "как будто пит-стоп со мной ездит").
        pitNear: !this.pitting && (you.hull < 98 || you.engine < 98||Math.min(you.left,you.right,you.brake)<98) && pitAhead(forwardDelta(you.s, this.pit.s0, this.track.length)),
        drift: Math.min(1, you.drift / 1.05),
        boosting: you.boost > 0,
        wrong: you.wrongT > 0.35,
        rows: [...this.cars]
          .sort((a, b) => a.place - b.place)
          .map((car) => ({
            name: car.name,
            you: car.you,
            place: car.place,
            done: car.finished,
            time: car.finished ? car.finishTime : this.time,
            color: car.color,
            out: car.out,
          })),
        go: this.go,
      };
    },
    reset(kind?: RaceKind,course?:RaceCourse) {
      // Same seed and planet; the level may have opened up after a win.
      const next = createRace(this.seed, this.planet, undefined, kind ?? this.mode.kind,course??this.course);
      this.course=next.course;
      this.openWorld=next.openWorld;
      this.track = next.track;
      this.mode = next.mode;
      this.level = next.level;
      this.laps = next.laps;
      this.gates = next.gates;
      this.eliminated = 0;
      this.cars = next.cars;
      this.boxes = next.boxes;
      this.traps = next.traps;
      this.mobs = next.mobs;
      leavingPit = false;
      this.pit = next.pit;
      this.pitting = false;
      this.slicks = [];
      this.blocks = next.blocks;
      this.ramps = next.ramps;
      this.arches = next.arches;
      this.map = next.map;
      this.route = next.route;
      this.wrecks = [];
      this.hunter=-1;this.hunterHold=0;
      this.nextPlayerHunt = 0;
      this.timeLeft = next.timeLeft;
      this.result = null;
      this.time = 0;
      this.go = 0.85;
      this.storedBest = next.storedBest;
      this.ghost=next.ghost;
    },
    respawnYou() {
      if(this.cars[0].wrecked)return;
      respawnCar(this.cars[0], this.track);
    },
    patch() {
      const you = this.cars[0];
      if (!this.pitting||you.wrecked) return you.hull;
      you.hull = Math.min(100, you.hull + WELD_HP);
      you.engine = Math.min(100, you.engine + WELD_HP);
      you.left=Math.min(100,you.left+WELD_HP);you.right=Math.min(100,you.right+WELD_HP);you.brake=Math.min(100,you.brake+WELD_HP);
      if (you.hull >= 100 && you.engine >= 100&&you.left>=100&&you.right>=100&&you.brake>=100) this.leavePit();
      return you.engine;
    },
    leavePit() {
      leavingPit = this.pitting;
      this.pitting = false;
      const you = this.cars[0];
      if(you.wrecked)return;
      you.speed = Math.max(you.speed, 16);
      you.boost = Math.max(you.boost, 0.45);
    },
  };
  race.ghost.begin(true,race.cars[0]);
  race.storedBest=race.ghost.best();
  return race;
}
