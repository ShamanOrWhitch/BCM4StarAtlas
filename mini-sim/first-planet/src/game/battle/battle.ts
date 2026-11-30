/**
 * Faction battle at the centre of the map, sector [0, 0] (owner 26.11.2026, IDEA-035 and IDEA-036;
 * 29.11.2026 "Бои фракций в центре").
 *
 *   IDEA-035: "в районе центра карты экспериментировать с боями ИИ кораблей фракций … в середине сборка
 *   как наши астероидные секторы … бои снаружи".
 *   IDEA-036: "выстрелишь в одну фракцию — станет врагом, выбьет четверть жизней, потом нейтрал, если не
 *   атакуешь; выстрелишь ещё раз — бьётся до конца".
 *
 * Step 1: MUD, ONI and Ustur fighters fight one another round an asteroid assembly in open space; a downed
 * fighter comes back from its faction's carrier. The player watches, then launches and may join in:
 *   neutral --player hits it--> angry: its ships hunt the player until they have taken a quarter of the hull
 *   angry   --that quarter taken--> forgiven: neutral again, but it remembers
 *   angry / forgiven --player hits it again (a later shot; one burst is one shot)--> war: it fights to the end
 *   the player shot down: every score is settled (all neutral), a fresh ship at the launch point.
 * The inside of the assembly (ship and starbase walls, doors, life) is the next step.
 *
 * Pure: no THREE, no DOM; battle-scene.ts draws it. Flies on the one ship core (ship-core.js, read from
 * the page as globalThis.BCMShipCore, like Orbis). Tested in node (scripts/faction-battle.test.mjs).
 */
import { classLength } from "@/game/ships";

type Vec = { x: number; y: number; z: number };
export type Body = { position: Vec; velocity: Vec; forward: Vec; up: Vec; bank: number; speed: number };
type ShipCore = {
  create: (profile: string, opts: object) => Body;
  step: (ship: Body, intent: Intent, dt: number, world: unknown) => Body;
  openWorld: () => unknown;
};
export type Intent = { thrust?: number; strafe?: number; lift?: number; yaw?: number; pitch?: number; boost?: number; fire?: boolean; salvage?: boolean };

function shipCore(): ShipCore {
  const found = (globalThis as unknown as { BCMShipCore?: ShipCore }).BCMShipCore;
  if (!found) throw new Error("Faction battle: ship-core.js is not loaded on the page");
  return found;
}

export type FactionId = "mud" | "oni" | "ustur";
/** Seconds a wreck takes to fade out when memory asks for room. */
export const WRECK_FADE = 2;
export type Standing = "neutral" | "angry" | "forgiven" | "war";

/** Fighters and the carrier of each faction: families of the ship catalogue (GLB). */
export const FACTIONS: Record<FactionId, { name: string; color: number; fighters: string[]; carrier: string; home: Vec }> = {
  mud: { name: "MUD", color: 0xe0553a, fighters: ["pearce-x6", "earp", "pearce-x5"], carrier: "pearce-f4", home: { x: 0, y: 30, z: -230 } },
  oni: { name: "ONI", color: 0x5b8cff, fighters: ["rainbow-chi", "rayfam", "feist"], carrier: "rainbow-arc", home: { x: 199, y: -20, z: 115 } },
  ustur: { name: "Ustur", color: 0xe8b84a, fighters: ["mik", "ambwe", "arma"], carrier: "armstrong", home: { x: -199, y: 10, z: 115 } },
};
const FACTION_IDS = Object.keys(FACTIONS) as FactionId[];

export const BATTLE = {
  arena: 260,
  coreRadius: 46,
  fightersPerFaction: 5,
  fighterHp: 4,
  playerHp: 20,
  boltSpeed: 95,
  boltLife: 1.7,
  hitRadius: 3.6,
  aiFireEvery: 0.55,
  playerFireEvery: 0.2,
  respawn: 6,
  /** The carriers are solid: nothing flies through them. */
  carrierRadius: 30,
  /** One burst is one shot: hits within this many seconds of the first do not count as a second shot. */
  burst: 2.5,
  /** Wrecks stay where ships died, drifting on; the oldest goes when there are more. */
  maxWrecks: 30,
  /** Salvage: within this many metres of a wreck, slower than salvageSpeed relative to it, for salvageTime s. */
  salvageRange: 22,
  salvageSpeed: 10,
  salvageTime: 3,
};

/** Solid spheres: the rock in the middle and the three carriers (each as big as its class). */
function obstacles(): Array<{ at: Vec; r: number }> {
  return [{ at: { x: 0, y: 0, z: 0 }, r: BATTLE.coreRadius }].concat(
    (Object.keys(FACTIONS) as FactionId[]).map((id) => ({ at: FACTIONS[id].home, r: carrierRadius(id) })),
  );
}
/** A carrier's solid radius: a third of its class length, never less than the old 30 m. */
export function carrierRadius(id: FactionId) {
  return Math.max(BATTLE.carrierRadius, classLength(FACTIONS[id].carrier) * 0.34);
}
const SOLIDS = obstacles();
/** Push a point out of every solid sphere (plus a margin). */
function pushOut(p: Vec, margin: number): Vec {
  let q = p;
  for (const o of SOLIDS) {
    const d = { x: q.x - o.at.x, y: q.y - o.at.y, z: q.z - o.at.z };
    const l = Math.hypot(d.x, d.y, d.z) || 1;
    if (l < o.r + margin) q = { x: o.at.x + (d.x / l) * (o.r + margin), y: o.at.y + (d.y / l) * (o.r + margin), z: o.at.z + (d.z / l) * (o.r + margin) };
  }
  return q;
}

/** The asteroid assembly in the middle: rocks of the repository (mini-sim/assets/mesh/...). */
export const CORE_ROCKS: Array<{ model: string; at: Vec; size: number }> = [
  { model: "asteroid_giants/giant_01.glb", at: { x: 0, y: 0, z: 0 }, size: 62 },
  { model: "asteroid_giants/giant_03.glb", at: { x: 26, y: 12, z: -14 }, size: 34 },
  { model: "asteroid_giants/giant_02.glb", at: { x: -24, y: -10, z: 18 }, size: 30 },
  { model: "asteroid_clusters_v2/cluster_02.glb", at: { x: 8, y: 30, z: 20 }, size: 26 },
  { model: "asteroid_clusters_v2/cluster_05.glb", at: { x: -14, y: -30, z: -20 }, size: 24 },
];

/**
 * A Titan over the battle (owner 29.11.2026, megalophobia): Rainbow Phi at its real class length (1.5 km),
 * almost three kilometres out, drifting slowly. It does not fight; it is there to be looked at.
 */
export const TITAN = { model: "rainbow-phi", at: { x: 900, y: 650, z: -2700 } as Vec, drift: 3 };

/** Where the player's ship comes in, outside the battle. */
export const LAUNCH: Vec = { x: 0, y: 70, z: 250 };

export type Fighter = {
  id: number;
  faction: FactionId;
  model: string;
  body: Body;
  hp: number;
  cool: number;
  aimAt: number | "player" | null;
  rethink: number;
  respawn: number;
  /** Where bolts hit, in the ship's own frame (x right, y up, z forward), unit direction and power (damage.ts). */
  impacts: Impact[];
};
export type Impact = { x: number; y: number; z: number; power: number };
/** What is left of a downed ship: its own torn hull (wreck GLB), drifting and tumbling on. */
export type Wreck = {
  id: number; model: string; faction: FactionId; at: Vec; vel: Vec; forward: Vec; up: Vec; spin: Vec; age: number;
  /** Seconds left of fading out (memory guard: over the budget the oldest go one by one); null while it stays. */
  fade: number | null;
  /** Seconds of salvage done on it by the player (owner 29.11.2026: "ещё вариант разбирать их"). */
  taken: number;
};
export type Bolt = { at: Vec; vel: Vec; life: number; from: FactionId | "player" };

const add = (a: Vec, b: Vec): Vec => ({ x: a.x + b.x, y: a.y + b.y, z: a.z + b.z });
const sub = (a: Vec, b: Vec): Vec => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const mul = (a: Vec, k: number): Vec => ({ x: a.x * k, y: a.y * k, z: a.z * k });
const dot = (a: Vec, b: Vec) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a: Vec, b: Vec): Vec => ({ x: a.y * b.z - a.z * b.y, y: a.z * b.x - a.x * b.z, z: a.x * b.y - a.y * b.x });
const len = (a: Vec) => Math.hypot(a.x, a.y, a.z);
const norm = (a: Vec): Vec => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l, z: a.z / l }; };
const clamp1 = (x: number) => Math.max(-1, Math.min(1, x));

export function createBattle(seed = 1) {
  const core = shipCore();
  const world = core.openWorld();
  let rnd = (seed >>> 0) || 1;
  const rand = () => ((rnd = (Math.imul(rnd, 1664525) + 1013904223) >>> 0) / 4294967296);

  const spawnAt = (faction: FactionId) => {
    const home = FACTIONS[faction].home;
    // In front of the carrier, towards the middle, clear of its hull.
    const out = mul(norm(mul(home, -1)), carrierRadius(faction) + 18);
    const jitter = { x: (rand() - 0.5) * 30, y: (rand() - 0.5) * 24, z: (rand() - 0.5) * 30 };
    return add(add(home, out), jitter);
  };
  const newBody = (faction: FactionId) => {
    const position = spawnAt(faction);
    return core.create("space", { position, forward: norm(mul(position, -1)), up: { x: 0, y: 1, z: 0 } });
  };

  const ships: Fighter[] = [];
  for (const faction of FACTION_IDS) {
    for (let i = 0; i < BATTLE.fightersPerFaction; i++) {
      const f = FACTIONS[faction];
      ships.push({
        id: ships.length,
        faction,
        model: f.fighters[i % f.fighters.length],
        body: newBody(faction),
        hp: BATTLE.fighterHp,
        cool: rand() * BATTLE.aiFireEvery,
        aimAt: null,
        rethink: rand(),
        respawn: 0,
        impacts: [],
      });
    }
  }

  const state = {
    phase: "watch" as "watch" | "fly",
    ships,
    bolts: [] as Bolt[],
    wrecks: [] as Wreck[],
    wreckCount: 0,
    /** How many wrecks the memory guard lets the scene keep (battle-scene.ts sets it from BCMMemoryGuard). */
    wreckBudget: BATTLE.maxWrecks as number,
    /** Time to the next wreck that may start to fade: one by one, not all at once. */
    fadeGap: 0,
    kills: { mud: 0, oni: 0, ustur: 0 } as Record<FactionId, number>,
    standing: { mud: "neutral", oni: "neutral", ustur: "neutral" } as Record<FactionId, Standing>,
    /** When each faction turned on the player (battle clock, s): one burst is one shot. */
    angrySince: { mud: 0, oni: 0, ustur: 0 } as Record<FactionId, number>,
    clock: 0,
    /** Hull the angry faction still means to take from the player. */
    debt: { mud: 0, oni: 0, ustur: 0 } as Record<FactionId, number>,
    player: null as Body | null,
    hp: 0,
    hpMax: BATTLE.playerHp,
    playerCool: 0,
    /** What the player has taken apart from wrecks. */
    salvage: { metal: 0, parts: 0 },
    /** The wreck being taken apart now (for the HUD), and how far along (0..1). */
    salvaging: null as null | { id: number; done: number },
    downs: 0,
    /** Where bolts hit the player's ship (its own frame), for its dents. */
    playerImpacts: [] as Impact[],
    note: "",
    noteFor: 0,
  };
  const say = (text: string, seconds = 4) => { state.note = text; state.noteFor = seconds; };

  const hostile = (f: FactionId) => state.standing[f] === "angry" || state.standing[f] === "war";

  function launch() {
    state.player = core.create("space", { position: { ...LAUNCH }, forward: norm(mul(LAUNCH, -1)), up: { x: 0, y: 1, z: 0 } });
    state.hp = state.hpMax;
    state.playerImpacts = [];
    state.phase = "fly";
    say("Ты в секторе [0, 0]. MUD, ONI и Ustur дерутся у астероидов. Не стреляй в них — если не хочешь их внимания.", 6);
  }

  /** Steer a ship towards a direction: yaw by the side, pitch by up, a full turn when it is behind. */
  function steer(body: Body, want: Vec): Intent {
    const w = norm(want);
    const right = norm(cross(body.forward, body.up));
    const ahead = dot(w, body.forward);
    let yaw = clamp1(dot(w, right) * 4);
    let pitch = clamp1(dot(w, body.up) * 4);
    if (ahead < 0) {
      yaw = dot(w, right) >= 0 ? 1 : -1;
      pitch = clamp1(pitch * 0.5);
    }
    return { thrust: ahead > -0.2 ? 1 : 0.4, yaw, pitch };
  }

  /** Keep out of the rock in the middle and inside the arena. */
  function keepClear(p: Vec, want: Vec) {
    let w = norm(want);
    for (const o of SOLIDS) {
      const away = sub(p, o.at);
      const r = len(away);
      if (r < o.r + 30) w = norm(add(w, mul(norm(away), 2.2 * (1 - (r - o.r) / 30))));
    }
    if (len(p) > BATTLE.arena) w = norm(add(w, mul(norm(p), -1.5)));
    return w;
  }

  function pickTarget(me: Fighter): number | "player" | null {
    if (state.player && state.hp > 0 && hostile(me.faction)) return "player";
    let best: Fighter | null = null;
    let bestD = Infinity;
    for (const o of ships) {
      if (o.faction === me.faction || o.hp <= 0) continue;
      const d = len(sub(o.body.position, me.body.position));
      if (d < bestD) { bestD = d; best = o; }
    }
    return best ? best.id : null;
  }

  function targetBody(aim: number | "player" | null): Body | null {
    if (aim === "player") return state.player && state.hp > 0 ? state.player : null;
    if (aim === null) return null;
    const t = ships[aim];
    return t && t.hp > 0 ? t.body : null;
  }

  function fire(from: Body, side: FactionId | "player") {
    const f = from.forward;
    state.bolts.push({
      at: add(from.position, mul(f, 3)),
      vel: add(from.velocity, mul(f, BATTLE.boltSpeed)),
      life: BATTLE.boltLife,
      from: side,
    });
  }

  /** The side a bolt came from, in a ship's own frame. */
  function impactOn(body: Body, vel: Vec, power: number): Impact {
    const d = norm(mul(vel, -1));
    const right = norm(cross(body.forward, body.up));
    return { x: dot(d, right), y: dot(d, body.up), z: dot(d, body.forward), power };
  }

  function hitFighter(t: Fighter, from: FactionId | "player", vel?: Vec) {
    if (vel) t.impacts.push(impactOn(t.body, vel, 1));
    t.hp -= 1;
    if (from === "player") {
      const f = t.faction;
      const was = state.standing[f];
      if (was === "neutral") {
        state.standing[f] = "angry";
        state.angrySince[f] = state.clock;
        state.debt[f] = Math.ceil(state.hpMax / 4);
        say(`${FACTIONS[f].name} принял выстрел за вызов: они возьмут с тебя четверть корпуса.`, 5);
      } else if (was === "forgiven" || (was === "angry" && state.clock - state.angrySince[f] > BATTLE.burst)) {
        state.standing[f] = "war";
        say(`Второй выстрел. ${FACTIONS[f].name} будет биться до конца.`, 5);
      }
    }
    if (t.hp <= 0) {
      t.respawn = BATTLE.respawn;
      leaveWreck(t);
      if (from !== "player") state.kills[from] += 1;
    }
  }

  /** A downed ship does not vanish: its wreck keeps most of its speed and starts to tumble. */
  function leaveWreck(t: Fighter) {
    const v = t.body.velocity;
    state.wrecks.push({
      id: state.wreckCount++,
      model: t.model,
      faction: t.faction,
      at: { ...t.body.position },
      vel: add(mul(v, 0.55), { x: (rand() - 0.5) * 4, y: (rand() - 0.5) * 4, z: (rand() - 0.5) * 4 }),
      forward: { ...t.body.forward },
      up: { ...t.body.up },
      spin: { x: (rand() - 0.5) * 1.2, y: (rand() - 0.5) * 1.2, z: (rand() - 0.5) * 1.2 },
      age: 0,
      fade: null,
      taken: 0,
    });
  }

  function hitPlayer(from: FactionId, vel?: Vec) {
    if (vel && state.player) state.playerImpacts.push(impactOn(state.player, vel, 1));
    state.hp -= 1;
    // Owner 30.11.2026: "урон ни разу не был зафиксирован … фиксируется удар только об астероиды": a bolt into the
    // player is the ship's own damage too (ship-damage-core.js on the page), on the side it came from.
    const ship = (globalThis as unknown as { BCMShipDamage?: { hit: (h: { x: number; z: number; power: number }) => unknown } }).BCMShipDamage;
    if (ship) ship.hit({ x: 0, z: vel ? (Math.random() < 0.5 ? -1 : 1) : 0, power: 12 });
    if (state.standing[from] === "angry") {
      state.debt[from] -= 1;
      if (state.debt[from] <= 0) {
        state.standing[from] = "forgiven";
        say(`${FACTIONS[from].name} взял своё и отошёл. Ещё один выстрел — и это война до конца.`, 5);
      }
    }
    if (state.hp <= 0) {
      state.downs += 1;
      for (const f of FACTION_IDS) { state.standing[f] = "neutral"; state.debt[f] = 0; }
      launch();
      say("Твой корабль сбит. Счёты сведены: все фракции снова нейтральны. Новый корабль у точки входа.", 5);
    }
  }

  function step(dt: number, intent: Intent = {}) {
    const d = Math.max(0, Math.min(0.1, dt));
    state.noteFor = Math.max(0, state.noteFor - d);
    state.clock += d;

    // The player's ship.
    if (state.player) {
      core.step(state.player, intent, d, world);
      state.player.position = pushOut(state.player.position, 4);
      state.playerCool = Math.max(0, state.playerCool - d);
      if (intent.fire && state.playerCool === 0) {
        state.playerCool = BATTLE.playerFireEvery;
        fire(state.player, "player");
      }
    }

    // The fighters.
    for (const me of ships) {
      if (me.hp <= 0) {
        me.respawn -= d;
        if (me.respawn <= 0) {
          me.body = newBody(me.faction);
          me.hp = BATTLE.fighterHp;
          me.impacts = [];
          me.aimAt = null;
        }
        continue;
      }
      me.rethink -= d;
      if (me.rethink <= 0 || !targetBody(me.aimAt)) {
        me.rethink = 1.5;
        me.aimAt = pickTarget(me);
      }
      const t = targetBody(me.aimAt);
      let want: Vec;
      let fireOk = false;
      if (t) {
        const to = sub(t.position, me.body.position);
        const dist = len(to);
        // Lead the target by the bolt's flight time.
        const lead = add(t.position, mul(sub(t.velocity, me.body.velocity), dist / BATTLE.boltSpeed));
        const aim = norm(sub(lead, me.body.position));
        // Too close: break off across, then come round again.
        want = dist < 22 ? norm(add(cross(aim, me.body.up), mul(me.body.up, 0.3))) : aim;
        fireOk = dist < 150 && dot(aim, me.body.forward) > 0.97;
      } else {
        want = norm(mul(me.body.position, -1));
      }
      core.step(me.body, steer(me.body, keepClear(me.body.position, want)), d, world);
      me.body.position = pushOut(me.body.position, 2);
      me.cool -= d;
      if (fireOk && me.cool <= 0) {
        me.cool = BATTLE.aiFireEvery;
        fire(me.body, me.faction);
      }
    }

    // Wrecks drift on, slowing a little; none flies into the rock or a carrier. Over the budget the oldest
    // starts to fade, one every half second; a faded wreck is gone.
    const budget = Math.max(0, Math.min(BATTLE.maxWrecks, state.wreckBudget));
    state.fadeGap = Math.max(0, state.fadeGap - d);
    const staying = state.wrecks.filter((w) => w.fade == null);
    if (staying.length > budget && state.fadeGap === 0) {
      staying[0].fade = WRECK_FADE;
      state.fadeGap = 0.5;
    }
    for (const w of state.wrecks) {
      if (w.fade != null) w.fade = Math.max(0, w.fade - d);
      w.age += d;
      w.vel = mul(w.vel, Math.exp(-0.04 * d));
      w.at = pushOut(add(w.at, mul(w.vel, d)), 3);
    }

    // Bolts: fly, stop on the rock, hit a ship of another side.
    for (const b of state.bolts) {
      b.at = add(b.at, mul(b.vel, d));
      b.life -= d;
      if (b.life <= 0) continue;
      if (SOLIDS.some((o) => len(sub(b.at, o.at)) < o.r - 4)) { b.life = 0; continue; }
      for (const t of ships) {
        if (t.hp <= 0 || t.faction === b.from) continue;
        if (len(sub(b.at, t.body.position)) < BATTLE.hitRadius) {
          b.life = 0;
          hitFighter(t, b.from, b.vel);
          break;
        }
      }
      if (b.life > 0 && b.from !== "player" && state.player && hostile(b.from) &&
          len(sub(b.at, state.player.position)) < BATTLE.hitRadius) {
        b.life = 0;
        hitPlayer(b.from, b.vel);
      }
    }
    state.bolts = state.bolts.filter((b) => b.life > 0);

    // Salvage: hold the key by a wreck, keeping pace with it; after a few seconds it is taken apart.
    state.salvaging = null;
    if (state.player && intent.salvage) {
      const me = state.player;
      let near: Wreck | null = null;
      let best = BATTLE.salvageRange;
      for (const w of state.wrecks) {
        if (w.fade != null) continue;
        const dist = len(sub(w.at, me.position));
        if (dist < best && len(sub(w.vel, me.velocity)) < BATTLE.salvageSpeed) { best = dist; near = w; }
      }
      if (near) {
        near.taken += d;
        state.salvaging = { id: near.id, done: Math.min(1, near.taken / BATTLE.salvageTime) };
        if (near.taken >= BATTLE.salvageTime) {
          const big = FACTIONS[near.faction].fighters.indexOf(near.model);
          state.salvage.metal += 3 + (big < 0 ? 0 : big);
          state.salvage.parts += 1;
          state.wrecks = state.wrecks.filter((w) => w !== near);
          // Owner 30.11.2026: toolkits can be "собрать с разбитых кораблей" — one from every wreck taken apart, into the
          // ship's cargo (ship-damage-core.js on the page).
          const ship = (globalThis as unknown as { BCMShipDamage?: { addToolkits: (n: number, source: string) => number } }).BCMShipDamage;
          const kits = ship ? ship.addToolkits(1, "wreck") : 0;
          say(`Обломок разобран: +${3 + Math.max(0, big)} металла, +1 деталь${ship ? `, +1 toolkit (в грузе ${kits})` : ""}.`, 3);
        }
      }
    }
    state.wrecks = state.wrecks.filter((w) => w.fade == null || w.fade > 0);
  }

  /** The scene tells how many wrecks memory allows now. */
  function setWreckBudget(n: number) {
    state.wreckBudget = Math.max(0, Math.floor(Number(n) || 0));
  }

  return { state, step, launch, hostile, setWreckBudget };
}

export type Battle = ReturnType<typeof createBattle>;
