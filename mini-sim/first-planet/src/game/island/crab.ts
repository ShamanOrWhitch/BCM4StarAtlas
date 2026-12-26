/**
 * IDEA-006 - the crystal ridge is the home of a small crab.
 *
 * The three collect resources of the island stay the three collect resources:
 * the same IDs, the same `collect` progress, the same save.  What changed is
 * that the resource is alive.  A crab carries the ridge on its back, walks the
 * shore, screws itself into the sand and comes up somewhere else, so the
 * player has to catch it while it is above ground.
 *
 * The rules of the owner (11.12.2026) that this file implements:
 *   - hard to find, always possible: the hidden phase is short, the window on
 *     the surface is long enough, the crab is never faster than the player and
 *     it never flees for ever;
 *   - the crab never appears in an unreachable place: every spot is checked
 *     against the relief, the water, the buildings and the slope, and the home
 *     anchor is the guaranteed reserve;
 *   - the randomness is deterministic per seed, so the same journey gives the
 *     same crab;
 *   - nothing here says "crab" to the player before the crab is in front of
 *     the player: the names stay resource names, the prompt of a crab that is
 *     already there calls it what it is.
 *
 * The module is pure logic on purpose: the scene draws it, the sim owns it,
 * and the tests play it without a browser.
 */
import { createSeededRandom } from "../seed";
import { CRYSTALS, HOUSES, surfaceY } from "./terrain";

export type CrabPhase =
  | "home"      // the ridge waits on its anchor, the crab is still asleep
  | "running"   // the crab walks with the ridge on its back
  | "burrowing" // the ridge screws itself into the sand
  | "buried"    // under the sand, on its way somewhere else
  | "surfacing" // the ridge comes up somewhere else
  | "exposed"   // above ground, waiting to be caught
  | "caught";   // taken, counted once, never back

export type CrabAgent = {
  id: number;
  phase: CrabPhase;
  /** where the crab is now */
  x: number;
  z: number;
  /** the crab faces +Z in its own frame */
  heading: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  /** seconds left in the current phase */
  timer: number;
  /** 0 above the sand, 1 fully under it */
  sink: number;
  /** the crab has left its home at least once */
  awake: boolean;
  /** the player has seen the crab alive */
  spotted: boolean;
};

export const CRAB_RULES = {
  /** the crab wakes when the player comes this close to the ridge */
  wakeRadius: 15,
  /** how close the player has to be to take the crab */
  catchRadius: 2.6,
  /** how close the player has to be to read what the crab is doing */
  talkRadius: 5,
  /** owner 17.12: crabs ran too slow and were too easy to catch - now a sprint */
  runSpeed: 3.8,
  /** seconds of the visible walk */
  runSeconds: 3.4,
  /** seconds of sinking into the sand */
  burrowSeconds: 1.1,
  /** seconds under the sand */
  buriedSeconds: 4.2,
  /** seconds of coming up */
  surfaceSeconds: 1,
  /** seconds the crab waits above ground - the window to catch it */
  exposedSeconds: 6.5,
  /** how far the new spot may be from the player */
  minStep: 8,
  maxStep: 21,
  /** how close the player has to be to notice that the ridge is alive */
  spotRadius: 26,
  /** BUG-117: how fast the crab turns its body, radians per second */
  turnRate: 7,
  /** the sideways step of a crab that waits above ground: a slow walk of the player beats it */
  sidleSpeed: 1.3,
  /** the crab shakes the sand off as soon as it is up */
  shakeSeconds: 0.9,
  /** one action above ground: a strike, a threat, a sidestep or a meal */
  actSeconds: 1.4,
  /** closer than this the crab strikes with its pincers */
  strikeRadius: 3.8,
  /** closer than this it raises the pincers as a warning */
  threatRadius: 12,
  /** the island is bigger than this, the crab never leaves it */
  worldLimit: 62,
  /** the sea is below this height */
  seaLevel: -0.35,
};

function distance(ax: number, az: number, bx: number, bz: number) {
  return Math.hypot(ax - bx, az - bz);
}

/** BUG-117: what a crab above ground is doing. It is never idle. */
export type CrabAct = "shake" | "strike" | "threat" | "sidle" | "feed";

/**
 * The action of an exposed crab and its progress from 0 to 1. It follows from
 * the phase timer and the distance alone, so a save needs no extra field.
 */
export function crabAct(crab: Pick<CrabAgent, "phase" | "timer">, reach: number): { act: CrabAct; u: number; turn: number } | null {
  if (crab.phase !== "exposed") return null;
  const t = Math.max(0, CRAB_RULES.exposedSeconds - crab.timer);
  if (t < CRAB_RULES.shakeSeconds) return { act: "shake", u: t / CRAB_RULES.shakeSeconds, turn: 0 };
  const cycles = (t - CRAB_RULES.shakeSeconds) / CRAB_RULES.actSeconds;
  const turn = Math.floor(cycles);
  const first = turn % 2 === 0;
  const act: CrabAct = reach < CRAB_RULES.strikeRadius ? (first ? "strike" : "sidle")
    : reach < CRAB_RULES.threatRadius ? (first ? "threat" : "sidle")
      : first ? "feed" : "sidle";
  return { act, u: cycles - turn, turn };
}

/** Turn a heading towards another one by the short way. */
function turned(from: number, to: number, most: number) {
  const gap = Math.atan2(Math.sin(to - from), Math.cos(to - from));
  return from + Math.max(-most, Math.min(most, gap));
}

/** May a crab that is already here take one small step to that place? */
function steppable(x: number, z: number, fromX: number, fromZ: number) {
  if (Math.abs(x) > CRAB_RULES.worldLimit || Math.abs(z) > CRAB_RULES.worldLimit) return false;
  const y = surfaceY(x, z);
  if (!(y > CRAB_RULES.seaLevel) || Math.abs(y - surfaceY(fromX, fromZ)) > 0.5 * distance(x, z, fromX, fromZ)) return false;
  return !HOUSES.some((house) =>
    Math.abs(x - house.x) < house.w / 2 + 1.4 && Math.abs(z - house.z) < house.d / 2 + 1.4);
}

/** The ground under a spot has to carry a crab and a player. */
function walkable(x: number, z: number, fromX: number, fromZ: number) {
  if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
  if (Math.abs(x) > CRAB_RULES.worldLimit || Math.abs(z) > CRAB_RULES.worldLimit) return false;
  const y = surfaceY(x, z);
  if (!(y > CRAB_RULES.seaLevel)) return false;
  const step = distance(x, z, fromX, fromZ);
  if (step < 2.5) return false;
  // no cliff between the spot and where the player stands
  const rise = Math.abs(y - surfaceY(fromX, fromZ));
  if (rise > 5.5 || rise / step > 0.5) return false;
  // the spot is not inside a building
  for (const house of HOUSES) {
    if (Math.abs(x - house.x) < house.w / 2 + 1.4 && Math.abs(z - house.z) < house.d / 2 + 1.4) return false;
  }
  return true;
}

export type CrabSnapshot = { v: 1; crabs: CrabAgent[]; draws: number[] };

export type CrabHerd = {
  snapshot(): CrabSnapshot;
  crabs: CrabAgent[];
  /** the state machine, one fixed step of the island */
  step(dt: number, playerX: number, playerZ: number): void;
  /** the index of a crab the player can take right now, or -1 */
  catchable(playerX: number, playerZ: number): number;
  /** the crab is taken: it counts once and never comes back */
  take(index: number): boolean;
  /** the ids that are already in the bag */
  taken: boolean[];
  /** is the crab above the sand right now? */
  aboveGround(crab: CrabAgent): boolean;
};

/**
 * The three crabs of the island.  `taken` comes from the save, so a crab that
 * was already collected stays collected and the progress is never counted
 * twice.
 */
export function createCrabHerd(seed: number, taken: boolean[] = [], saved?: CrabSnapshot): CrabHerd {
  const crabs: CrabAgent[] = CRYSTALS.map((home, id) => ({
    id,
    phase: taken[id] ? "caught" : "home",
    x: home.x,
    z: home.z,
    heading: 0.4 + id * 0.2,
    homeX: home.x,
    homeZ: home.z,
    targetX: home.x,
    targetZ: home.z,
    timer: 0,
    sink: 0,
    awake: false,
    spotted: false,
  }));
  const bag = crabs.map((crab) => crab.phase === "caught");
  const draws=crabs.map(()=>0);
  const phases: CrabPhase[]=["home","running","burrowing","buried","surfacing","exposed"];
  // Collected flags remain authoritative for old saves and quest completion.
  // Validate every live agent independently, never trust a moved home anchor.
  if(saved?.v===1 && Array.isArray(saved.crabs) && Array.isArray(saved.draws)){
    for(const crab of crabs){
      const q=saved.crabs[crab.id],n=saved.draws[crab.id];
      if(bag[crab.id]||!q||q.id!==crab.id||q.homeX!==crab.homeX||q.homeZ!==crab.homeZ||
        !phases.includes(q.phase)||!Number.isInteger(n)||n<0||n>0xffffffff||
        ![q.x,q.z,q.targetX,q.targetZ].every(v=>Number.isFinite(v)&&Math.abs(v)<=CRAB_RULES.worldLimit)||
        !Number.isFinite(q.heading)||!Number.isFinite(q.timer)||q.timer<0||q.timer>CRAB_RULES.exposedSeconds||
        !Number.isFinite(q.sink)||q.sink<0||q.sink>1)continue;
      Object.assign(crab,{phase:q.phase,x:q.x,z:q.z,targetX:q.targetX,targetZ:q.targetZ,
        heading:q.heading,timer:q.timer,sink:q.sink,awake:!!q.awake,spotted:!!q.spotted});
      draws[crab.id]=n;
    }
  }
  /** One stream per crab, so one crab never moves another. */
  const streams = crabs.map((crab) => {
    const next=createSeededRandom(seed,`crab-house-${crab.id}`,draws[crab.id]);
    return ()=>{draws[crab.id]=(draws[crab.id]+1)>>>0;return next();};
  });
  function snapshot():CrabSnapshot{
    return {v:1,crabs:crabs.map(c=>({...c})),draws:draws.slice()};
  }

  /** A spot the player can walk to, with the home anchor as the reserve. */
  function pickSpot(crab: CrabAgent, random: () => number, playerX: number, playerZ: number) {
    for (let attempt = 0; attempt < 24; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = CRAB_RULES.minStep + random() * (CRAB_RULES.maxStep - CRAB_RULES.minStep);
      const x = playerX + Math.cos(angle) * radius;
      const z = playerZ + Math.sin(angle) * radius;
      if (walkable(x, z, playerX, playerZ)) return { x, z };
    }
    // the guaranteed reserve: the anchor the quest itself placed
    return { x: crab.homeX, z: crab.homeZ };
  }

  function pickRunTarget(crab: CrabAgent, random: () => number, _playerX: number, _playerZ: number) {
    for (let attempt = 0; attempt < 16; attempt += 1) {
      const angle = random() * Math.PI * 2;
      const radius = 6 + random() * 9;
      const x = crab.x + Math.cos(angle) * radius;
      const z = crab.z + Math.sin(angle) * radius;
      if (walkable(x, z, crab.x, crab.z)) return { x, z };
    }
    return { x: crab.homeX, z: crab.homeZ };
  }

  function aboveGround(crab: CrabAgent) {
    return crab.sink < 0.5 && crab.phase !== "buried" && crab.phase !== "burrowing";
  }

  function step(dt: number, playerX: number, playerZ: number) {
    for (const crab of crabs) {
      if (crab.phase === "caught") continue;
      const random = streams[crab.id];
      switch (crab.phase) {
        case "home": {
          // the ridge still looks like a ridge until the player comes close
          if (distance(playerX, playerZ, crab.x, crab.z) < CRAB_RULES.wakeRadius) {
            crab.phase = "running";
            crab.awake = true;
            crab.timer = CRAB_RULES.runSeconds;
            const target = pickRunTarget(crab, random, playerX, playerZ);
            crab.targetX = target.x;
            crab.targetZ = target.z;
          }
          break;
        }
        case "running": {
          crab.timer -= dt;
          const dx = crab.targetX - crab.x;
          const dz = crab.targetZ - crab.z;
          const length = Math.hypot(dx, dz);
          if (length > 0.35) {
            const step = Math.min(length, CRAB_RULES.runSpeed * dt);
            crab.x += (dx / length) * step;
            crab.z += (dz / length) * step;
            crab.heading = turned(crab.heading, Math.atan2(dx, dz), CRAB_RULES.turnRate * dt);
          } else {
            crab.timer = Math.min(crab.timer, 0);
          }
          if (crab.timer <= 0) {
            crab.phase = "burrowing";
            crab.timer = CRAB_RULES.burrowSeconds;
          }
          break;
        }
        case "burrowing": {
          crab.timer -= dt;
          crab.sink = 1 - Math.max(0, crab.timer) / CRAB_RULES.burrowSeconds;
          if (crab.timer <= 0) {
            crab.sink = 1;
            // the place where it will come up is chosen now, under the
            // player's nose: always on ground the player can walk to
            const spot = pickSpot(crab, random, playerX, playerZ);
            crab.targetX = spot.x;
            crab.targetZ = spot.z;
            crab.phase = "buried";
            crab.timer = CRAB_RULES.buriedSeconds;
          }
          break;
        }
        case "buried": {
          crab.timer -= dt;
          // under the sand the crab walks to the place it chose
          const dx = crab.targetX - crab.x;
          const dz = crab.targetZ - crab.z;
          const length = Math.hypot(dx, dz);
          if (length > 0.05) {
            const speed = Math.max(1, length / Math.max(dt, crab.timer + dt));
            const step = Math.min(length, speed * dt);
            crab.x += (dx / length) * step;
            crab.z += (dz / length) * step;
          }
          if (crab.timer <= 0) {
            crab.x = crab.targetX;
            crab.z = crab.targetZ;
            // it comes up with its eyes on the player
            crab.heading = Math.atan2(playerX - crab.x, playerZ - crab.z);
            crab.phase = "surfacing";
            crab.timer = CRAB_RULES.surfaceSeconds;
          }
          break;
        }
        case "surfacing": {
          crab.timer -= dt;
          crab.sink = Math.max(0, crab.timer) / CRAB_RULES.surfaceSeconds;
          if (crab.timer <= 0) {
            crab.sink = 0;
            crab.phase = "exposed";
            crab.timer = CRAB_RULES.exposedSeconds;
          }
          break;
        }
        case "exposed": {
          crab.timer -= dt;
          const toX = playerX - crab.x, toZ = playerZ - crab.z;
          const reach = Math.hypot(toX, toZ);
          const now = crabAct(crab, reach);
          if (now && now.act !== "shake" && reach > 0.3) {
            crab.heading = turned(crab.heading, Math.atan2(toX, toZ), CRAB_RULES.turnRate * 0.6 * dt);
          }
          if (now?.act === "sidle") {
            // sideways, the way a crab walks; at a wall or a drop it goes the other way
            const pace = Math.sin(Math.PI * now.u) * CRAB_RULES.sidleSpeed * dt;
            const way = (Math.floor(now.turn / 2) + crab.id) % 2 === 0 ? 1 : -1;
            for (const side of [way, -way]) {
              const x = crab.x + Math.cos(crab.heading) * side * pace;
              const z = crab.z - Math.sin(crab.heading) * side * pace;
              if (pace > 0 && steppable(x, z, crab.x, crab.z)) { crab.x = x; crab.z = z; break; }
            }
          }
          if (crab.timer <= 0) {
            // the window closed: the crab walks on and the player gets another
            const target = pickRunTarget(crab, random, playerX, playerZ);
            crab.targetX = target.x;
            crab.targetZ = target.z;
            crab.phase = "running";
            crab.timer = CRAB_RULES.runSeconds;
          }
          break;
        }
        default:
          break;
      }
      // the player sees the crab while it walks or waits above ground
      if (crab.awake && aboveGround(crab) && distance(playerX, playerZ, crab.x, crab.z) < CRAB_RULES.spotRadius) {
        crab.spotted = true;
      }
    }
  }

  function catchable(playerX: number, playerZ: number) {
    for (const crab of crabs) {
      if (crab.phase !== "exposed" || crab.sink > 0.05) continue;
      if (distance(playerX, playerZ, crab.x, crab.z) <= CRAB_RULES.catchRadius) return crab.id;
    }
    return -1;
  }

  function take(index: number) {
    const crab = crabs[index];
    if (!crab || crab.phase !== "exposed" || crab.sink > 0.05) return false;
    crab.phase = "caught";
    bag[index] = true;
    return true;
  }

  return { crabs, step, catchable, take, taken: bag, aboveGround, snapshot };
}
