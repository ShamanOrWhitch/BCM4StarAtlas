/**
 * Orbis — a whole sphere planet to fly over (owner 26.11.2026, IDEA-033: "разработка целого шарика
 * для полётов (планета) на основе magic carpet 2 … ресурсы вываливаются: доски, ящики, бочки,
 * рюкзаки … из этого будем строить базы … один уровень с несколькими точками интереса и улучшением
 * собственной базы … летать можно на кораблях, которые стоят вокруг, капитан должен разрешить нашему
 * герою взять любой корабль"). Magic Carpet 2 and Descent 3 are genre references only.
 *
 * One level, step 1:
 *   - the home base on the north pole: the captain and three parked ships; the captain lets the hero
 *     take any of them (each flies on ship-core.js with its own make);
 *   - six enemy towers over the sphere fire at a ship close by; a tower brought down spills loot —
 *     boards, crates, barrels, backpacks — on the ground; the ship takes it low over the ground;
 *   - over the home base the hold is unloaded; materials build the castle tier by tier;
 *   - two villages ask for help; the enemy fortress on the south pole is shielded while a tower
 *     stands, and gives the most loot when it falls (its inside — tunnels in every direction — is
 *     the next step).
 *
 * Pure: no THREE, no DOM; the scene draws it (sphere-scene.ts). Tested in scripts/orbis-level.test.mjs.
 */
// The one ship core is mini-sim/assets/js/ship-core.js (globalThis.BCMShipCore). The page loads it as
// a script before First Planet (bcm-mini-sim.php, the standalone shell, Planet Lab); the bundle does
// not copy it (the repository package marks modules side-effect free, so a bare import is dropped).

import { createBoard, move as boardMove, restartRoom, type Board, type Dir } from "../supaflex/core";
import { levelFor, TOWER_LEVELS } from "../supaflex/levels";
import { createWave, advanceWave, recordWaveRooms, dismissWave, type TerminalDifficulty, type WaveState, type WaveResult } from "../supaflex/wave";

type Vec = { x: number; y: number; z: number };
type ShipCore = {
  create: (profile: string, opts: object) => Ship;
  step: (ship: Ship, intent: Intent, dt: number, world: World) => Ship;
  sphereWorld: (o: { radius: number; height: (n: Vec) => number }) => World;
  clearance: (ship: Ship, world: World) => number;
  noseDir: (ship: Ship) => Vec;
};
export type Ship = {
  position: Vec;
  velocity: Vec;
  forward: Vec;
  up: Vec;
  bank: number;
  liftTilt?: number;
  speed: number;
  hold: number;
  /** The nose over the horizon, rad (ship-core.js). */
  nose: number;
};
type World = { surface: (p: Vec) => number; up: (p: Vec) => Vec; radius: number; height: (n: Vec) => number };
export type Intent = { thrust?: number; strafe?: number; lift?: number; yaw?: number; pitch?: number; boost?: number; fire?: boolean };

function shipCore(): ShipCore {
  const found = (globalThis as unknown as { BCMShipCore?: ShipCore }).BCMShipCore;
  if (!found) throw new Error("Orbis: ship-core.js is not loaded on the page");
  return found;
}

export type LootKind = "board" | "crate" | "barrel" | "backpack";
export const LOOT_NAMES: Record<LootKind, string> = { board: "доски", crate: "ящик", barrel: "бочка", backpack: "рюкзак" };

/** The planet was 140 m in radius until 0.17.670; colony saves made then carry no radius. */
const OLD_RADIUS = 140;
export const ORBIS = {
  // Owner 24.12.2026: "с большим миром". Twice the radius, four times the ground; the hills grow with it (orbisHeight).
  radius: 600, homeRange: 14, pickRange: 4, pickClear: 5.5, towerRange: 48, boltSpeed: 46, boltLife: 1.3,
  // BUG-056: a tower is hit along its whole height — shaft, red crown and the pirate gunship over it (0…14 m),
  // and the shot is laid on a target that stands within a narrow cone ahead of the nose, whatever the height.
  towerTop: 14, towerRadius: 3.2, fortressTop: 14, fortressRadius: 7, aimCone: 9,
};

/** The ships the captain keeps by the home base. */
/** The ships the captain keeps by the home base; model = a family of the ship catalogue (GLB). */
export const FLEET = [
  // Owner 30.11.2026 (BUG-056): "не Копьё, а Mamba Ex, и все остальные … ближе к лору": catalogue names.
  { id: "skiff", name: "Opal Jetjet", note: "быстрый, трюм на 4", speed: 1.3, hp: 4, cap: 4, fireEvery: 0.32, model: "jetjet", length: 6 },
  { id: "barge", name: "Fimbul Packlite", note: "медленная, крепкая, трюм на 8", speed: 0.85, hp: 8, cap: 8, fireEvery: 0.4, model: "packlite", length: 11 },
  { id: "lancer", name: "Fimbul Mamba EX", note: "боевой, частый огонь, трюм на 5", speed: 1.05, hp: 5, cap: 5, fireEvery: 0.16, model: "mamba-ex", length: 9 },
] as const;
/** The pirates' gunship over each tower, from the ship catalogue. */
export const PIRATE_MODEL = "maxhog";
/** The captain: a human Crew model from mini-sim/assets/mesh/characters 3d. */
export const CAPTAIN_MODEL = "characters 3d/human/ja_victorn_prototype.glb";
export type FleetId = (typeof FLEET)[number]["id"];
export type ArrivalShip = { id: string; name: string; file: string; nose?: string; length: number };
const ARRIVAL_CLEARANCE = 60;
/** The captain's ships climb over the hills too, not only skim them. */
const FLEET_CEILING = 60;

/** The castle: what each next tier needs, in delivered materials. */
export const CASTLE_TIERS: Array<{ title: string; cost: Partial<Record<LootKind, number>> }> = [
  { title: "Стены", cost: { board: 4, crate: 2 } },
  { title: "Башни", cost: { barrel: 3, crate: 3, board: 2 } },
  { title: "Донжон", cost: { backpack: 2, board: 4, barrel: 2 } },
];

export const CAPTAIN = {
  name: "Капитан Ирма Сол",
  lines: [
    "Ты с ONI? Хорошо. Орбис держат пираты: шесть башен по всему шару и крепость на южном полюсе.",
    "Бери любой корабль — разрешаю. Сбивай башни, собирай, что из них вывалится: доски, ящики, бочки, рюкзаки.",
    "Вези на базу — из этого построим замок. Пока стоит хоть одна башня, крепость под щитом.",
  ],
};

const norm = (a: Vec): Vec => {
  const l = Math.hypot(a.x, a.y, a.z) || 1;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};
const dist = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const sph = (lat: number, lon: number): Vec => ({
  x: Math.cos(lat) * Math.sin(lon),
  y: Math.sin(lat),
  z: Math.cos(lat) * Math.cos(lon),
});

/** Continuous directional geography, identical for flight, landing, resources and rendering.
 * The height field is the navigable atmospheric layer, not a claim of a solid gas-giant surface. */
export function orbisHeight(n: Vec) {
  const {x,y,z}=n;
  const broad=2.8+2.2*Math.sin(x*5.1+.6)*Math.cos(z*4.3-.4)+1.4*Math.sin((x+y*2+z)*7.3);
  const fold=Math.sin(x*8.4+y*3.1-z*2.7);
  const ridge=3.4*Math.pow(Math.max(0,1-Math.abs(fold)),3);
  const basin=2.6*Math.pow(Math.max(0,Math.cos(z*5.4-y*3.7+x*2.1)),3);
  const detail=.45*Math.sin(x*24+z*15)*Math.cos(y*18-z*12);
  const relief=Math.max(.15,broad+ridge-basin+detail)*ORBIS.radius/OLD_RADIUS; // same slopes on the bigger planet
  const pole=Math.min(1,Math.max(0,(Math.abs(y)-.9)/.06));
  return relief*(1-pole)+1.2*pole;
}

/** Conservative globe occlusion: keep tall/large objects near the limb. */
export function orbisVisible(eye: Vec, at: Vec, padding=0) {
  const a=Math.hypot(eye.x,eye.y,eye.z), b=Math.hypot(at.x,at.y,at.z);
  const r=ORBIS.radius-.5;
  if(a<=r||b<=r)return true;
  const cosine=Math.max(-1,Math.min(1,(eye.x*at.x+eye.y*at.y+eye.z*at.z)/(a*b)));
  const horizon=Math.acos(r/a)+Math.acos(r/b)+Math.max(0,padding)/r;
  return Math.acos(cosine)<=horizon;
}

/** The same atmospheric terrain used by the flight world also stops
 * projectiles. An endpoint on or slightly above the surface remains valid. */
export function orbisProjectileClear(p:Vec){
  const r=Math.hypot(p.x,p.y,p.z);
  return r>=ORBIS.radius+orbisHeight(norm(p))-.15;
}

/** Test the interior of a line, not its endpoints (which may be placed on the terrain). */
export function orbisLineClear(from: Vec, to: Vec) {
  const length=dist(from,to), count=Math.max(2,Math.min(28,Math.ceil(length/4)));
  for(let i=1;i<count;i++){
    const f=i/count;
    const p={x:from.x+(to.x-from.x)*f,y:from.y+(to.y-from.y)*f,z:from.z+(to.z-from.z)*f};
    const r=Math.hypot(p.x,p.y,p.z);
    if(r<ORBIS.radius+orbisHeight(norm(p))-.35)return false;
  }
  return true;
}

export type LandingPoint = { n: Vec; latitude: number; longitude: number; height: number; safe: boolean; reason: string };
export type OrbitState = { stage: "select" | "descent"; view: Vec; candidate: LandingPoint; elapsed: number };
export const ORBIT_DESCENT_SECONDS = 2;
export const ORBIT_LANDING_CLEARANCE = 3.2;
const ORBIT_ALTITUDE = 95;
const dot = (a: Vec, b: Vec) => a.x*b.x+a.y*b.y+a.z*b.z;
const tangent = (n: Vec) => {
  const a = Math.abs(n.y) > .9 ? {x:0,y:0,z:1} : {x:0,y:1,z:0};
  const d=dot(a,n);
  return norm({x:a.x-n.x*d,y:a.y-n.y*d,z:a.z-n.z*d});
};
export const HOME: Vec = { x: 0, y: 1, z: 0 };
export const FORTRESS: Vec = { x: 0, y: -1, z: 0 };
export const TOWERS: Vec[] = [
  sph(0.55, 0.3), sph(0.4, 2.2), sph(0.25, 4.1), sph(-0.2, 1.1), sph(-0.35, 3.3), sph(-0.5, 5.3),
];
export const VILLAGES = [
  { name: "Посёлок Клин", n: sph(0.75, 1.4), ask: "Башня к югу от нас стреляет по крышам. Захвати её или уничтожь — и мы отдадим доски со склада.", threats:[1], reward:["board","board","crate"] as LootKind[] },
  { name: "Хутор Ржавый Ключ", n: sph(-0.05, 4.7), ask: "Освободи две соседние башни — тогда наши караваны снова смогут летать.", threats:[2,5], reward:["barrel","crate","backpack","board"] as LootKind[] },
];

export const TOWER_HP = 4;
export const FORTRESS_HP = 12;

/** ours: marked by the pilot's bolt (or spilled by an own tower) — a hauler from the base fetches it, a pirate does not. */
export type Drop = { kind: LootKind; at: Vec; taken: boolean; ours?: boolean; village?: number };
export const VILLAGE_ECONOMY = { period: 40, capacity: 3, threatRange: 38 };
export type VillageEconomy = { rewarded: boolean; production: number; cycle: number };
/** Production advances only in a secure, commissioned village with depot space.
 * The clock is retained while a convoy is blocked or a village is besieged. */
export function villageProductionStep(e: VillageEconomy, dt: number, secure: boolean, pending: number) {
  if(!e.rewarded||!secure||pending>=VILLAGE_ECONOMY.capacity)return false;
  e.production=Math.max(0,e.production-dt);
  if(e.production>1e-8)return false;
  e.production=VILLAGE_ECONOMY.period;
  return true;
}
/**
 * Haulers (owner 04.12.2026: "magic carpet — это механики Орбиса … нужны доработки оттуда"; genre only). The Maxhog is
 * the planet's cargo transport (owner 03.12.2026). Own haulers fetch marked loot to the home base, one more for each
 * castle tier; the pirates' hauler takes unmarked loot to the fortress while a pirate tower stands. A hauler shot down
 * drops its cargo (unmarked) and is back at its base after a while.
 */
// Keep pole-to-pole travel times stable as the globe grows.
const cruiseScale = ORBIS.radius / 280;
export const HAULER = { speed: 11, lift: 10, hp: 2, hit: 2.6, claim: 4.5, back: 20, base: 1, model: "maxhog", length: 10 };
export const THIEF = { speed: 10, hp: 3, back: 25 };
/** Rival workshops use only physically delivered cargo; each decision is
 * spaced out so a wounded tower cannot heal on every hit. */
export const RIVAL = { interval: 18, maxTier: 2, fleetCost: 5, repairCost: 2 };
/** Real great-circle legs, with a bounded detour when it reduces exposure. */
export type FreightThreat={n:Vec;range:number};
export const FREIGHT={repairCost:2,emergencyWait:45,exposureWeight:4};
function arcLength(a:Vec,b:Vec){
  return Math.acos(Math.max(-1,Math.min(1,dot(a,b))))*ORBIS.radius;
}
export function freightLegCost(a:Vec,b:Vec,threats:FreightThreat[]){
  const length=arcLength(a,b);
  if(length<1e-7||!threats.length)return length;
  const c=Math.max(-1,Math.min(1,dot(a,b)));
  const v={x:b.x-a.x*c,y:b.y-a.y*c,z:b.z-a.z*c};
  const dir=Math.hypot(v.x,v.y,v.z)<1e-8?tangent(a):norm(v);
  const count=Math.max(1,Math.ceil(length/6));
  let risk=0;
  for(let i=0;i<count;i++){
    const angle=length/ORBIS.radius*(i+.5)/count;
    const q={x:a.x*Math.cos(angle)+dir.x*Math.sin(angle),y:a.y*Math.cos(angle)+dir.y*Math.sin(angle),z:a.z*Math.cos(angle)+dir.z*Math.sin(angle)};
    for(const t of threats){
      const d=arcLength(q,t.n);
      if(d<t.range)risk+=1-d/t.range;
    }
  }
  return length*(1+FREIGHT.exposureWeight*risk/count);
}
export function freightDetour(from:Vec,to:Vec,threats:FreightThreat[]):Vec|null{
  const a=norm(from),b=norm(to);
  let best=freightLegCost(a,b,threats),via:Vec|null=null;
  // Fixed work per dispatch, no per-frame route search.
  for(const t of threats){
    const u=tangent(t.n),v={x:t.n.y*u.z-t.n.z*u.y,y:t.n.z*u.x-t.n.x*u.z,z:t.n.x*u.y-t.n.y*u.x};
    const angle=(t.range+14)/ORBIS.radius;
    for(let i=0;i<8;i++){
      const phase=i*Math.PI/4;
      const q=norm({x:t.n.x*Math.cos(angle)+(u.x*Math.cos(phase)+v.x*Math.sin(phase))*Math.sin(angle),
        y:t.n.y*Math.cos(angle)+(u.y*Math.cos(phase)+v.y*Math.sin(phase))*Math.sin(angle),
        z:t.n.z*Math.cos(angle)+(u.z*Math.cos(phase)+v.z*Math.sin(phase))*Math.sin(angle)});
      if(arcLength(a,q)<5||arcLength(q,b)<5)continue;
      const cost=freightLegCost(a,q,threats)+freightLegCost(q,b,threats);
      if(cost+2<best){best=cost;via=q;}
    }
  }
  return via;
}
/** Materials pay for replacements; the last transport has a slow reserve. */
export function freightReplacement(stock:Record<LootKind,number>,wait:number,last:boolean){
  if(wait>0)return false;
  if(stock.board+stock.crate>=FREIGHT.repairCost){
    const boards=Math.min(stock.board,FREIGHT.repairCost);
    stock.board-=boards;stock.crate-=FREIGHT.repairCost-boards;
    return true;
  }
  return last&&wait<=-FREIGHT.emergencyWait;
}
export type Hauler = {
  pirate: boolean; n: Vec; at: Vec; fwd: Vec; hp: number;
  task: "idle" | "out" | "back" | "down"; target: Drop | null; cargo: LootKind | null; wait: number; via?:Vec|null;
};
/** captured: hacked with SupaFlex (owner 03.12.2026), ours now; level 1–3 raised with loot, yields loot from level 2. */
export type Patrol = { home: Vec; n: Vec; at: Vec; fwd: Vec; hp: number; mode: "patrol"|"warn"|"chase"|"return"|"down"; timer: number; cool: number; phase: number };
export const PATROL={speed:12,altitude:9,detect:29,leash:57,attack:22,warning:1.2,hp:3};
export type Tower = { n: Vec; at: Vec; hp: number; cool: number; captured?: boolean; level?: number; yieldCool?: number; terminalDifficulty?: TerminalDifficulty };
export type Hack = WaveState & { waveEnabled: boolean; tower: number; stage: number; seed: number; board: Board; id: string; title: string };
/** The hack (SupaFlex): how near a tower it starts, what raising an own tower costs, how often a raised one yields. */
export const HACK = { reach: 18, clear: 8, raiseCost: 3, maxLevel: 3, yieldEvery: 60 };
/** seek: a spell missile that turns toward the nearest target; dmg: hits it deals (a bolt 1). */
export type Bolt = { at: Vec; vel: Vec; life: number; enemy: boolean; seek?: boolean; dmg?: number };

/**
 * Spells — the ship's second weapon (owner 04.12.2026: "Оружие-заклинания", IDEA-057 step 4; the Magic Carpet genre,
 * no code or names from it). Each has charges; orbs of them fall from towers and the fortress and are taken flying over.
 */
export type SpellId = "missile" | "blast" | "shield" | "repair";
export const SPELL_ORDER: SpellId[] = ["missile", "blast", "shield", "repair"];
export const SPELLS: Record<SpellId, { name: string; note: string; orb: number }> = {
  missile: { name: "Ракета", note: "сама находит башню или пиратский грузовик, бьёт за два выстрела", orb: 3 },
  blast: { name: "Удар", note: "по земле в 20 м впереди: башни, грузовик, добыча помечается", orb: 1 },
  shield: { name: "Щит", note: "6 с огонь башен не берёт корпус", orb: 1 },
  repair: { name: "Ремонт", note: "+2 к корпусу", orb: 1 },
};
export const SPELL = {
  missileDmg: 2, missileSpeed: 30, missileLife: 4, seek: 80, turn: 5,
  blastAhead: 20, blastRadius: 11, blastDmg: 2, blastLife: 0.7,
  shieldFor: 6, repair: 2, orbPick: 5,
};
export type Orb = { spell: SpellId; at: Vec; taken: boolean };

/** Where a ship starts, by the home base. */
const BERTH = norm({ x: 8.4 / ORBIS.radius, y: 1, z: 14 / ORBIS.radius });

export function createOrbis(seed = 1, mode: "single" | "multi" = "single") {
  const core = shipCore();
  const world = core.sphereWorld({ radius: ORBIS.radius, height: orbisHeight });
  const ground = (n: Vec, lift = 0) => {
    const u = norm(n);
    const r = ORBIS.radius + orbisHeight(u) + lift;
    return { x: u.x * r, y: u.y * r, z: u.z * r };
  };
  let rnd = (seed >>> 0) || 1;
  const rand = () => ((rnd = (rnd * 1664525 + 1013904223) >>> 0) / 4294967296);

  const state = {
    phase: "briefing" as "briefing" | "fly",
    orbit: null as OrbitState | null,
    landing: null as LandingPoint | null,
    world,
    ship: null as Ship | null,
    fleetId: null as FleetId | null,
    arrivalShip: null as ArrivalShip | null,
    hp: 0,
    hold: [] as LootKind[],
    materials: { board: 0, crate: 0, barrel: 0, backpack: 0 } as Record<LootKind, number>,
    castle: 0,
    towers: TOWERS.map((n) => ({ n, at: ground(n, 4), hp: TOWER_HP, cool: 1 + rand() * 2, terminalDifficulty: "easy" })) as Tower[],
    fortress: { at: ground(FORTRESS, 6), hp: FORTRESS_HP, open: false },
    drops: [] as Drop[],
    bolts: [] as Bolt[],
    fireCool: 0,
    note: "",
    noteFor: 0,
    downs: 0,
    /** The terminal hack in progress (SupaFlex), or null. */
    hack: null as Hack | null,
    /** Spell charges, the chosen spell, the shield's time left, orbs on the ground, blasts going off. */
    spells: { missile: 2, blast: 0, shield: 0, repair: 0 } as Record<SpellId, number>,
    spell: "missile" as SpellId,
    shieldFor: 0,
    orbs: [] as Orb[],
    blasts: [] as Array<{ at: Vec; life: number }>,
    /** Own Maxhog haulers and the pirates' one. */
    haulers: [] as Hauler[],
    patrols: [] as Patrol[],
    villages: VILLAGES.map(()=>({rewarded:false,production:VILLAGE_ECONOMY.period,cycle:0})) as VillageEconomy[],
    /** Loot the pirates carried to the fortress. */
    stolen: 0,
    rival: { stock: { board: 0, crate: 0, barrel: 0, backpack: 0 } as Record<LootKind, number>, tier: 0, cool: RIVAL.interval },
    ground,
  };
  const newHauler = (pirate: boolean): Hauler => {
    const n = pirate ? FORTRESS : HOME;
    return { pirate, n, at: ground(n, HAULER.lift), fwd: { x: 0, y: 0, z: 1 }, hp: pirate ? THIEF.hp : HAULER.hp, task: "idle", target: null, cargo: null, wait: 0, via:null };
  };
  state.haulers.push(newHauler(false), newHauler(true));
  // Guard routes are away from the home landing corridor and distinct from fixed tower turrets.
  for(const [i,n] of [sph(.05,2.95),sph(-.64,1.95),sph(.04,5.85)].entries()){
    state.patrols.push({home:n,n,at:ground(n,PATROL.altitude),fwd:tangent(n),hp:PATROL.hp,mode:"patrol",timer:0,cool:0,phase:i*2.1});
  }
  const worldSeed = (seed >>> 0) || 1;

  const say = (text: string, seconds = 4) => {
    state.note = text;
    state.noteFor = seconds;
  };

  // Orbital arrival is an explicit alternate route from the existing captain's briefing.
  // No change to the old direct-base takeShip route, combat, ship-core or loader.
  function landingPoint(n: Vec): LandingPoint {
    const u=norm(n), height=orbisHeight(u);
    const latitude=Math.asin(Math.max(-1,Math.min(1,u.y)))*180/Math.PI;
    const longitude=Math.abs(u.y)>1-1e-9?0:Math.atan2(u.x,u.z)*180/Math.PI;
    const pos=ground(u,ORBIT_LANDING_CLEARANCE);
    let reason="";
    if (dist(pos,ground(HOME,0))<18 || dist(pos,ground(FORTRESS,0))<20) reason="Занятая база или крепость";
    else if (VILLAGES.some(v=>dist(pos,ground(v.n,0))<14)) reason="Посёлок: выберите свободную площадку";
    else if (state.towers.some(t=>dist(pos,ground(t.n,0))<14 || (t.hp>0&&!t.captured&&dist(pos,t.at)<ORBIS.towerRange+4))) reason="Пиратская башня или её зона огня";
    const e=tangent(u), f=norm({x:u.y*e.z-u.z*e.y,y:u.z*e.x-u.x*e.z,z:u.x*e.y-u.y*e.x});
    // Measure local slope in two orthogonal tangent directions over two metres.
    for(const axis of [e,f]) {
      const sample=(sign:number)=>orbisHeight(norm({x:u.x+axis.x*sign/ORBIS.radius,y:u.y+axis.y*sign/ORBIS.radius,z:u.z+axis.z*sign/ORBIS.radius}));
      if(Math.abs(sample(1)-sample(-1))/2>.45&&!reason)reason="Слишком крутой склон";
    }
    return {n:u,latitude,longitude,height,safe:!reason,reason};
  }
  function openOrbit() {
    if(state.phase!=="briefing"||state.ship||state.orbit)return false;
    const view={x:0,y:0,z:1};
    state.orbit={stage:"select",view,candidate:landingPoint(view),elapsed:0};
    return true;
  }
  function selectOrbitPoint(n: Vec) {
    const o=state.orbit;
    if(!o||o.stage!=="select"||![n.x,n.y,n.z].every(Number.isFinite)||Math.hypot(n.x,n.y,n.z)<1e-6)return false;
    const u=norm(n);
    // UI raycasts the real globe; the core also rejects the hidden hemisphere.
    if(dot(u,o.view)<=.25)return false;
    o.candidate=landingPoint(u);
    return o.candidate.safe;
  }
  function rotateOrbit(yaw:number,pitch:number) {
    const o=state.orbit;
    if(!o||o.stage!=="select"||![yaw,pitch].every(Number.isFinite)||(!yaw&&!pitch))return false;
    const lat=Math.max(-Math.PI/2+.035,Math.min(Math.PI/2-.035,Math.asin(o.view.y)+pitch));
    const lon=Math.atan2(o.view.x,o.view.z)+yaw;
    o.view=sph(lat,lon);
    return selectOrbitPoint(o.view);
  }
  function cancelOrbit() {
    if(state.orbit?.stage!=="select")return false;
    state.orbit=null;
    return true;
  }
  function confirmOrbit(id:FleetId) {
    const o=state.orbit;
    if(!o||o.stage!=="select"||!o.candidate.safe||state.ship)return false;
    const candidate=landingPoint(o.candidate.n);
    if(!candidate.safe)return false;
    const make=FLEET.find(f=>f.id===id);
    if(!make)return false;
    // Spawn the captain's selected ship above the committed point, then descend
    // along its local normal in simulation time; no surface simulation mid-descent.
    state.landing={...candidate,n:{...candidate.n}};
    o.candidate=candidate;
    o.stage="descent";
    o.elapsed=0;
    state.ship=core.create("atmosphere",{position:ground(candidate.n,ORBIT_ALTITUDE),forward:tangent(candidate.n),up:candidate.n,nose:true,ceiling:FLEET_CEILING,tune:{speed:make.speed}});
    state.ship.hold=ORBIT_LANDING_CLEARANCE;
    state.fleetId=make.id;
    state.hp=make.hp;
    return true;
  }
  /** The captain lets the hero take a ship (FLEET id). */
  function takeShip(id: FleetId) {
    if(state.orbit || state.arrivalShip)return;
    const make = FLEET.find((f) => f.id === id) ?? FLEET[0];
    const returningCargo=state.ship?[]:state.hold;
    const start = ground(BERTH, 3.2);
    state.ship = core.create("atmosphere", { position: start, forward: { x: 0, y: 0, z: 1 }, nose: true, ceiling: FLEET_CEILING, tune: { speed: make.speed } });
    state.ship.hold = ORBIT_LANDING_CLEARANCE;
    state.fleetId = make.id;
    state.hp = make.hp;
    state.hold = returningCargo;
    state.phase = "fly";
    say(`${make.name}: ${make.note}. Капитан машет с причала.`, 4);
  }

  function activeMake() {
    const a = state.arrivalShip;
    if (a) {
      const tune = FLEET.find(f => f.model === a.id) ?? FLEET[0];
      return { ...tune, name: a.name, model: a.id, length: Math.max(4, Math.min(24, a.length)) };
    }
    return FLEET.find(f => f.id === state.fleetId) ?? FLEET[0];
  }

  function enterAtmosphere(arrival: ArrivalShip) {
    if (!arrival?.id || !arrival.name || !/^mesh\/ships\/.+\.glb$/i.test(arrival.file) ||
        arrival.file.split("/").includes("..") || !Number.isFinite(arrival.length) || arrival.length <= 0) return false;
    state.arrivalShip = { ...arrival };
    state.fleetId = null;
    state.orbit = null;
    state.landing = null;
    state.hack = null;
    const make = activeMake();
    const n = BERTH;
    state.ship = core.create("atmosphere", { position: ground(n, ARRIVAL_CLEARANCE), forward: tangent(n), up: n, nose: true, tune: { speed: make.speed } });
    state.ship.hold = ARRIVAL_CLEARANCE;
    state.hp = make.hp;
    state.hold = [];
    state.phase = "fly";
    say("Вход в атмосферу Орбиса.", 3);
    return true;
  }

  /** What to fly to on the big sphere: the base, the nearest pirate tower (or the fortress without its shield), the nearest
   * village in need. turn: degrees from the nose, right is +; metres along the ground. */
  function guide() {
    const ship = state.ship;
    if (!ship || state.phase !== "fly") return [];
    const u = norm(ship.position), f = ship.forward;
    const side = { x: f.y * u.z - f.z * u.y, y: f.z * u.x - f.x * u.z, z: f.x * u.y - f.y * u.x };
    const mark = (id: "home" | "enemy" | "village", name: string, n: Vec) => ({
      id, name, metres: Math.round(arcLength(u, n)), turn: Math.round((Math.atan2(dot(n, side), dot(n, f)) * 180) / Math.PI),
    });
    const near = <T extends { n: Vec }>(all: T[]) => all.slice().sort((a, b) => arcLength(u, a.n) - arcLength(u, b.n))[0];
    const marks = [mark("home", "База", HOME)];
    const tower = near(state.towers.filter((t) => t.hp > 0 && !t.captured));
    if (tower) marks.push(mark("enemy", "Башня", tower.n));
    else if (!state.fortress.open) marks.push(mark("enemy", "Крепость", FORTRESS));
    const village = near(VILLAGES.filter((_, i) => !state.villages[i].rewarded));
    if (village) marks.push(mark("village", village.name, village.n));
    return marks;
  }

  const shieldUp = () => state.towers.some((t) => t.hp > 0 && !t.captured);

  // ---- SupaFlex: the terminal hack of a pirate tower (owner 03.12.2026: "3 уровня, пройдя которые происходит захват
  // вышки, и вылетают из неё ресурсы, которые надо собирать, с них улучшение башни").
  /** The pirate tower low by the ship that can be hacked, or null. */
  function hackable(): number | null {
    const ship = state.ship;
    if (!ship || state.phase !== "fly" || state.hack) return null;
    if (core.clearance(ship, world) > HACK.clear) return null;
    let best: number | null = null, bd = Infinity;
    state.towers.forEach((t, i) => {
      if (t.hp <= 0 || t.captured) return;
      const d = dist(ground(t.n, 0), ship.position);
      if (d < HACK.reach && d < bd) { bd = d; best = i; }
    });
    return best;
  }
  function boardFor(h: { tower: number; stage: number; seed: number }) {
    const lv = levelFor(h.seed, h.stage);
    return { board: createBoard(lv), id: lv.id, title: lv.title };
  }
  function startHack(): boolean {
    const i = hackable();
    if (i == null) return false;
    const seed = ((worldSeed * 2654435761) ^ ((i + 1) * 40503)) >>> 0;
    const b = boardFor({ tower: i, stage: 0, seed });
    const waveEnabled = mode !== "multi";
    state.hack = { tower: i, stage: 0, seed, ...b, waveEnabled, ...(waveEnabled ? createWave(state.towers[i].terminalDifficulty) : { waveTimer: 0, waveTarget: 0, waveRooms: 0, waveResult: null, wavePending: false, wavePaused: false }) };
    if (state.ship) state.ship.velocity = { x: 0, y: 0, z: 0 };
    say(TOWER_LEVELS > 1 ? `Терминал башни: взлом, плата 1/${TOWER_LEVELS}.` : "Терминал башни: взлом. 25 комнат — и башня наша.", 3);
    return true;
  }
  function setHackPaused(paused: boolean) {
    if (state.hack?.waveEnabled && !state.hack.wavePending) state.hack.wavePaused = paused;
  }
  function dismissHackWave() {
    if (state.hack) dismissWave(state.hack);
  }
  function reportWave(result: WaveResult | null) {
    if (result) say(result === "success" ? "Волна отбита!" : "Волна пришла!", 4);
  }
  function hackRestart() {
    const h = state.hack;
    if (!h || h.wavePending || h.wavePaused) return;
    // A big board restarts the room the ball is in (its save on entry); a one-room board starts over.
    if (restartRoom(h.board)) return;
    Object.assign(h, boardFor(h));
  }
  /** The current board from its very start (owner 03.12.2026: "кнопка сброса уровня текущего к началу важно"). */
  function hackResetBoard() {
    const h = state.hack;
    if (!h || h.wavePending || h.wavePaused) return;
    Object.assign(h, boardFor(h));
    say(TOWER_LEVELS > 1 ? `Плата ${h.stage + 1}/${TOWER_LEVELS} — с начала.` : "Взлом с первой комнаты.", 2);
  }
  function leaveHack() {
    state.hack = null;
    say("Взлом прерван. Башня по-прежнему пиратская.", 3);
  }
  function capture(i: number) {
    const t = state.towers[i];
    t.captured = true;
    t.level = 1;
    t.yieldCool = HACK.yieldEvery;
    spill(t.at, 6, true);
    const left = state.towers.filter((x) => x.hp > 0 && !x.captured).length;
    say(left ? `Башня захвачена! Ресурсы на земле — соберите, ими башня улучшается. Пиратских башен: ${left}.` : "Последняя пиратская башня захвачена — щит крепости погас!", 5);
  }
  /** One move on the hack's board; a won board leads to the next, the last captures the tower. */
  function hackMove(dir: Dir) {
    const h = state.hack;
    if (!h || h.wavePending || h.wavePaused) return;
    boardMove(h.board, dir);
    if (h.waveEnabled) reportWave(recordWaveRooms(h, h.board.state === "won" ? (h.board.rooms?.count ?? 1) : (h.board.rooms?.at ?? 0)));
    if (h.board.state !== "won") return;
    if (h.stage + 1 >= TOWER_LEVELS) {
      state.hack = null;
      capture(h.tower);
      return;
    }
    h.stage += 1;
    Object.assign(h, boardFor(h));
    say(`Плата ${h.stage}/${TOWER_LEVELS} взломана. Следующая.`, 2);
  }

  /** A column standing on the ground at n: how far p is from it, and how high over its foot. */
  function column(p: Vec, n: Vec) {
    const u = norm(n);
    const along = p.x * u.x + p.y * u.y + p.z * u.z;
    const foot = ORBIS.radius + orbisHeight(u);
    const side = Math.hypot(p.x - u.x * along, p.y - u.y * along, p.z - u.z * along);
    return { side, over: along - foot };
  }
  const towerHit = (p: Vec, t: Tower) => {
    const c = column(p, t.n);
    return c.side < ORBIS.towerRadius && c.over > -1 && c.over < ORBIS.towerTop;
  };
  const fortressHit = (p: Vec) => {
    const c = column(p, FORTRESS);
    return c.side < ORBIS.fortressRadius && c.over > -1 && c.over < ORBIS.fortressTop;
  };

  /**
   * The shot's line: straight from the nose, unless a standing tower (or the open fortress) is within the
   * bolt's reach and within a narrow cone of the nose over the ground — then laid on its middle. A hover ship
   * cannot pitch, and the hills put the towers above or below its line (BUG-056: "башня не пробиваемая").
   */
  function aimFrom(ship: Ship): Vec {
    const f = ship.forward;
    const reach = ORBIS.boltSpeed * ORBIS.boltLife;
    const cone = Math.cos((ORBIS.aimCone * Math.PI) / 180);
    const up = ship.up;
    let best: { d: number; at: Vec } | null = null;
    const consider = (at: Vec) => {
      const to = { x: at.x - ship.position.x, y: at.y - ship.position.y, z: at.z - ship.position.z };
      const d = Math.hypot(to.x, to.y, to.z);
      if (d > reach || d < 1) return;
      const h = to.x * up.x + to.y * up.y + to.z * up.z;
      const flat = norm({ x: to.x - up.x * h, y: to.y - up.y * h, z: to.z - up.z * h });
      if (flat.x * f.x + flat.y * f.y + flat.z * f.z < cone) return;
      if (!best || d < best.d) best = { d, at };
    };
    // An own tower (hacked with SupaFlex) is not a target.
    for (const t of state.towers) if (t.hp > 0 && !t.captured) consider(ground(t.n, 7));
    if (!state.fortress.open) consider(ground(FORTRESS, 7));
    for (const h of state.haulers) if (h.pirate && h.task !== "down") consider(h.at);
    for(const mob of state.patrols)if(mob.hp>0)consider(mob.at);
    const target = best as { d: number; at: Vec } | null;
    if (!target) return core.noseDir(ship);
    return norm({ x: target.at.x - ship.position.x, y: target.at.y - ship.position.y, z: target.at.z - ship.position.z });
  }

  function spill(at: Vec, count: number, ours = false) {
    const kinds: LootKind[] = ["board", "crate", "barrel", "backpack"];
    const n0 = norm(at), spread = 8.4 / ORBIS.radius; // metres over the ground
    for (let i = 0; i < count; i++) {
      const jitter = norm({ x: n0.x + (rand() - 0.5) * spread, y: n0.y + (rand() - 0.5) * spread, z: n0.z + (rand() - 0.5) * spread });
      state.drops.push({ kind: kinds[Math.floor(rand() * kinds.length)], at: ground(jitter, 0.4), taken: false, ours });
    }
  }

  /** Preserve physical colony state across the existing Mini-Sim return snapshot. */
  function exportColony() {
    const drops = state.drops.filter(d=>!d.taken);
    return JSON.parse(JSON.stringify({
      version:1, radius:ORBIS.radius, seed:worldSeed, castle:state.castle, materials:state.materials,
      towers:state.towers.map(t=>({hp:t.hp,cool:Math.max(0,t.cool),captured:!!t.captured,level:t.level??0,yieldCool:t.yieldCool??HACK.yieldEvery})),
      fortress:state.fortress, villages:state.villages, stolen:state.stolen,rival:state.rival,
      patrols:state.patrols,
      drops, hold:state.hold, orbs:state.orbs.filter(o=>!o.taken),spells:state.spells,downs:state.downs,random:rnd,
      haulers:state.haulers.map(h=>({...h,target:h.target?drops.indexOf(h.target):-1}))
    }));
  }
  function importColony(value: unknown): boolean {
    if(!value||typeof value!=="object")return false;
    const v=JSON.parse(JSON.stringify(value)) as {
      version:number;radius?:number;seed:number;castle:number;materials:typeof state.materials;
      towers:Array<Pick<Tower,"hp"|"captured"|"level"|"yieldCool">&{cool?:number}>;
      patrols?:Patrol[];
      fortress:typeof state.fortress;villages:typeof state.villages;stolen:number;rival?:typeof state.rival;
      drops:Drop[];hold:LootKind[];orbs:Orb[];spells:typeof state.spells;downs:number;random:number;
      haulers:Array<Omit<Hauler,"target">&{target:number}>;
    };
    const count=(n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0;
    const vec=(p:Vec)=>!!p&&[p.x,p.y,p.z].every(Number.isFinite);
    const kinds=Object.keys(LOOT_NAMES) as LootKind[];
    const loot=(k:unknown)=>kinds.includes(k as LootKind);
    // A colony saved on the smaller planet keeps every direction; its things are stood on the ground of this one.
    if((v.radius===undefined||v.radius===280)&&Array.isArray(v.drops)&&Array.isArray(v.orbs)&&Array.isArray(v.haulers)){
      for(const d of v.drops)if(d&&vec(d.at))d.at=ground(d.at,.4);
      for(const o of v.orbs)if(o&&vec(o.at))o.at=ground(o.at,1.2);
      for(const h of v.haulers)if(h&&vec(h.n))h.at=ground(h.n,HAULER.lift);
      if(Array.isArray(v.patrols))for(const p of v.patrols)if(p&&vec(p.n))p.at=ground(p.n,PATROL.altitude);
    }else if(v.radius!==ORBIS.radius)return false;
    // Older saves omit patrols. A new snapshot must retain the exact guard
    // identities, including destroyed guards, and cannot invent a new base.
    if(v.patrols!==undefined&&(!Array.isArray(v.patrols)||v.patrols.length!==state.patrols.length||
      !v.patrols.every((p,i)=>p&&vec(p.home)&&dist(p.home,state.patrols[i].home)<1e-6&&vec(p.n)&&
        Math.abs(Math.hypot(p.n.x,p.n.y,p.n.z)-1)<1e-5&&vec(p.at)&&
        dist(p.at,ground(p.n,PATROL.altitude))<1e-4&&vec(p.fwd)&&
        count(p.hp)&&p.hp<=PATROL.hp&&["patrol","warn","chase","return","down"].includes(p.mode)&&
        (p.hp===0)===(p.mode==="down")&&Number.isFinite(p.timer)&&p.timer>=0&&
        Number.isFinite(p.cool)&&p.cool>=0&&Number.isFinite(p.phase))))return false;
    // Older colony snapshots tracked stolen cargo only as a lifetime statistic;
    // never mint a new stockpile from that historic count.
    const rival=v.rival??{stock:{board:0,crate:0,barrel:0,backpack:0},tier:0,cool:RIVAL.interval};
    if(!rival.stock||!kinds.every(k=>count(rival.stock[k]))||!count(rival.tier)||rival.tier>RIVAL.maxTier||
       !Number.isFinite(rival.cool)||rival.cool<0||rival.cool>RIVAL.interval||
       kinds.reduce((n,k)=>n+rival.stock[k],0)>v.stolen)return false;
    if(v.version!==1||v.seed!==worldSeed||!count(v.castle)||v.castle>CASTLE_TIERS.length||
       !v.materials||!kinds.every(k=>count(v.materials[k]))||
       !Array.isArray(v.towers)||v.towers.length!==state.towers.length||
       !v.towers.every(t=>t&&count(t.hp)&&t.hp<=TOWER_HP&&count(t.level)&&(t.level??0)<=HACK.maxLevel&&Number.isFinite(t.yieldCool)&&(t.cool===undefined||(Number.isFinite(t.cool)&&t.cool>=0)))||
       !v.fortress||!count(v.fortress.hp)||v.fortress.hp>FORTRESS_HP||
       !Array.isArray(v.villages)||v.villages.length!==state.villages.length||
       !v.villages.every(x=>x&&typeof x.rewarded==="boolean"&&
          (x.production===undefined||(Number.isFinite(x.production)&&x.production>=0&&x.production<=VILLAGE_ECONOMY.period))&&
          (x.cycle===undefined||count(x.cycle)))||
       !Array.isArray(v.drops)||!v.drops.every(d=>d&&loot(d.kind)&&vec(d.at)&&!d.taken&&
          (d.village===undefined||(count(d.village)&&d.village<VILLAGES.length&&!!v.villages[d.village].rewarded)))||
       !Array.isArray(v.hold)||!v.hold.every(loot)||
       !Array.isArray(v.orbs)||!v.orbs.every(o=>o&&SPELL_ORDER.includes(o.spell)&&vec(o.at))||
       !v.spells||!SPELL_ORDER.every(k=>count(v.spells[k]))||!count(v.stolen)||!count(v.downs)||!count(v.random)||
       !Array.isArray(v.haulers)||v.haulers.length!==2+v.castle+rival.tier||
       v.haulers.filter(h=>h?.pirate===true).length!==1+rival.tier||
       v.haulers.filter(h=>h?.pirate===false).length!==1+v.castle||
       !v.haulers.every(h=>h&&vec(h.n)&&vec(h.at)&&vec(h.fwd)&&Number.isFinite(h.hp)&&Number.isFinite(h.wait)&&
         ["idle","out","back","down"].includes(h.task)&&(h.cargo===null||loot(h.cargo))&&
         Number.isInteger(h.target)&&h.target>=-1&&h.target<v.drops.length&&
         (h.via==null||(vec(h.via)&&Math.abs(Math.hypot(h.via.x,h.via.y,h.via.z)-1)<1e-5))))return false;
    state.castle=v.castle;state.materials={...v.materials};
    state.towers.forEach((t,i)=>Object.assign(t,v.towers[i]));
    if(v.patrols)state.patrols=v.patrols;
    state.fortress.hp=v.fortress.hp;state.fortress.open=!!v.fortress.open;
    state.villages=v.villages.map(x=>({rewarded:x.rewarded,production:x.production??VILLAGE_ECONOMY.period,cycle:x.cycle??0}));
    state.stolen=v.stolen;state.rival=rival;state.drops=v.drops;state.hold=v.hold;state.orbs=v.orbs;
    state.spells=v.spells;state.downs=v.downs;rnd=v.random>>>0;
    state.haulers=v.haulers.map(h=>({...h,target:v.drops[h.target]??null}));
    return true;
  }

  function canBuild() {
    const next = CASTLE_TIERS[state.castle];
    if (!next) return false;
    return (Object.keys(next.cost) as LootKind[]).every((k) => state.materials[k] >= (next.cost[k] ?? 0));
  }

  function step(dt: number, intent: Intent) {
    const d = Math.max(0, Math.min(0.1, Number.isFinite(dt)?dt:0));
    state.noteFor = Math.max(0, state.noteFor - d);
    if (state.orbit) {
      const o=state.orbit;
      if(o.stage==="descent"&&state.ship&&state.landing){
        o.elapsed=Math.min(ORBIT_DESCENT_SECONDS,o.elapsed+d);
        const t=Math.min(1,o.elapsed/ORBIT_DESCENT_SECONDS), ease=t*t*(3-2*t);
        state.ship.position=ground(state.landing.n,ORBIT_ALTITUDE+(ORBIT_LANDING_CLEARANCE-ORBIT_ALTITUDE)*ease);
        if(o.elapsed+1e-9>=ORBIT_DESCENT_SECONDS){
          state.ship.position=ground(state.landing.n,ORBIT_LANDING_CLEARANCE);
          state.orbit=null;
          state.phase="fly";
          say("Посадка завершена. Корабль на выбранной площадке.",4);
        }
      }
      return;
    }
    if (state.phase !== "fly" || !state.ship) return;
    // The pilot hacks a terminal: the ship hangs where it is, the towers hold their fire.
    if (state.hack) {
      if (state.hack.waveEnabled && state.hack.board.state === "play") reportWave(advanceWave(state.hack, d));
      return;
    }
    const ship = state.ship;
    const make = activeMake();
    const oldHold = ship.hold;
    core.step(ship, intent, d, world);
    // Vertical thrusters tilt the model only while actually changing altitude.
    const lift = intent.lift || 0;
    const tilt = lift * (ship.hold-oldHold)>0 ? lift * .28 : 0;
    const previous = ship.liftTilt || 0;
    ship.liftTilt = previous + (tilt-previous) * (1-Math.exp(-8*d));
    updatePatrols(ship,d);

    // Fire: a bolt from the nose.
    state.fireCool = Math.max(0, state.fireCool - d);
    if (intent.fire && state.fireCool === 0) {
      state.fireCool = make.fireEvery;
      const f = aimFrom(ship);
      state.bolts.push({
        at: { x: ship.position.x + f.x * 2, y: ship.position.y + f.y * 2, z: ship.position.z + f.z * 2 },
        vel: { x: f.x * ORBIS.boltSpeed, y: f.y * ORBIS.boltSpeed, z: f.z * ORBIS.boltSpeed },
        life: ORBIS.boltLife,
        enemy: false,
      });
    }

    // Towers fire at a ship close by.
    for (const t of state.towers) {
      if (t.hp <= 0 || t.captured) continue;
      t.cool -= d;
      if (t.cool > 0) continue;
      // The ship first; else an own hauler within reach (it flies into the tower's fire for loot).
      // A hauler flies a steady line, so the tower leads it (where it will be when the bolt arrives).
      const marks=state.haulers.filter(h=>!h.pirate&&h.task!=="down"&&dist(t.at,h.at)<ORBIS.towerRange).sort((a,b)=>dist(t.at,a.at)-dist(t.at,b.at));
      const lead = (h: Hauler) => {
        const v = h.task === "out" || h.task === "back" ? HAULER.speed : 0;
        const k = (dist(t.at, h.at) / 20) * v;
        return { x: h.at.x + h.fwd.x * k, y: h.at.y + h.fwd.y * k, z: h.at.z + h.fwd.z * k };
      };
      const prey=dist(t.at,ship.position)<ORBIS.towerRange&&orbisLineClear(t.at,ship.position)?ship.position:
        marks.map(lead).find(p=>orbisLineClear(t.at,p));
      if (prey) {
        t.cool = 2.2;
        const aim = norm({ x: prey.x - t.at.x, y: prey.y - t.at.y, z: prey.z - t.at.z });
        state.bolts.push({ at: { ...t.at }, vel: { x: aim.x * 20, y: aim.y * 20, z: aim.z * 20 }, life: 3, enemy: true });
      }
    }

    // Bolts fly and hit. A bolt flies up to 4.6 m a frame: its path is tested in short steps, so it
    // cannot pass through a tower between two frames.
    for (const b of state.bolts) {
      const parts = Math.max(1, Math.ceil((Math.hypot(b.vel.x, b.vel.y, b.vel.z) * d) / 1.2));
      if (b.seek) seek(b, d);
      for (let k = 0; k < parts && b.life > 0; k += 1) {
        const dd = d / parts;
        b.at = { x: b.at.x + b.vel.x * dd, y: b.at.y + b.vel.y * dd, z: b.at.z + b.vel.z * dd };
        b.life -= dd;
        if (b.life <= 0) break;
        if(!orbisProjectileClear(b.at)){b.life=0;break;}
        if (b.enemy) {
          if (dist(b.at, ship.position) < 2.2 && state.shieldFor > 0) {
            b.life = 0;
            continue;
          }
          if (dist(b.at, ship.position) < 2.2) {
            b.life = 0;
            state.hp -= 1;
            if (state.hp <= 0) return shotDown();
            say("Попадание! Корпус " + state.hp + "/" + make.hp, 2);
            continue;
          }
          const own = state.haulers.find((h) => !h.pirate && h.task !== "down" && dist(b.at, h.at) < HAULER.hit);
          if (own) { b.life = 0; hitHauler(own); }
          continue;
        }
        // A bolt passing by loot marks it ours (a hauler will fetch it); it flies on.
        for (const drop of state.drops) {
          if (!drop.taken && !drop.ours && dist(b.at, drop.at) < HAULER.claim) {
            drop.ours = true;
            say(`Помечено: ${LOOT_NAMES[drop.kind]}. Грузовик с базы заберёт.`, 2);
          }
        }
        const guard=state.patrols.find(m=>m.hp>0&&dist(b.at,m.at)<3);
        if(guard){b.life=0;hurtPatrol(guard,b.dmg??1);continue;}
        const thief = state.haulers.find((h) => h.pirate && h.task !== "down" && dist(b.at, h.at) < HAULER.hit);
        if (thief) { b.life = 0; for (let k = 0; k < (b.dmg ?? 1) && thief.task !== "down"; k += 1) hitHauler(thief); continue; }
        for (const t of state.towers) {
          if (b.life <= 0 || t.hp <= 0 || t.captured || !towerHit(b.at, t)) continue;
          b.life = 0;
          hurtTower(t, b.dmg ?? 1);
        }
        if (b.life > 0 && !state.fortress.open && fortressHit(b.at)) {
          b.life = 0;
          hurtFortress(b.dmg ?? 1);
        }
      }
    }
    state.bolts = state.bolts.filter((b) => b.life > 0);

    // Own towers: loot brought to one raises it; a raised one yields loot by itself.
    state.towers.forEach((t) => {
      if (!t.captured || t.hp<=0) return;
      const lvl = t.level ?? 1;
      if (lvl < HACK.maxLevel && state.hold.length >= HACK.raiseCost && dist(ground(t.n, 0), ship.position) < HACK.reach &&
          core.clearance(ship, world) < HACK.clear) {
        state.hold.splice(0, HACK.raiseCost);
        t.level = lvl + 1;
        t.yieldCool = HACK.yieldEvery / (t.level - 1);
        say(`Башня улучшена до уровня ${t.level}: сама даёт ресурсы.`, 4);
      }
      // Upgraded captured towers protect the local airspace and freight.
      // Real projectiles obey the same terrain, range and damage pipeline.
      if ((t.level ?? 1) >= 2) {
        t.cool=Math.max(0,t.cool-d);
        if(t.cool<=0){
          const targets=[...state.patrols.filter(m=>m.hp>0),...state.haulers.filter(h=>h.pirate&&h.task!=="down")]
            .filter(m=>dist(t.at,m.at)<ORBIS.towerRange&&orbisLineClear(t.at,m.at))
            .sort((a,b)=>dist(t.at,a.at)-dist(t.at,b.at));
          const target=targets[0];
          if(target){
            const aim=norm({x:target.at.x-t.at.x,y:target.at.y-t.at.y,z:target.at.z-t.at.z});
            state.bolts.push({at:{...t.at},vel:{x:aim.x*ORBIS.boltSpeed,y:aim.y*ORBIS.boltSpeed,z:aim.z*ORBIS.boltSpeed},
              life:ORBIS.boltLife,enemy:false});
            t.cool=3.2/(t.level??2);
          }
        }
        t.yieldCool = (t.yieldCool ?? HACK.yieldEvery) - d;
        if (t.yieldCool <= 0) {
          t.yieldCool = HACK.yieldEvery / ((t.level ?? 2) - 1);
          spill(t.at, 1, true);
        }
      }
    });

    updateVillageEconomy(d);
    haul(d);
    updateRival(d);

    // Spells: the shield's time, blasts fading, orbs taken flying over.
    state.shieldFor = Math.max(0, state.shieldFor - d);
    for (const x of state.blasts) x.life -= d;
    state.blasts = state.blasts.filter((x) => x.life > 0);
    for (const orb of state.orbs) {
      if (orb.taken || dist(orb.at, ship.position) > SPELL.orbPick) continue;
      orb.taken = true;
      state.spells[orb.spell] += SPELLS[orb.spell].orb;
      say(`Заклинание: ${SPELLS[orb.spell].name} +${SPELLS[orb.spell].orb}. ${SPELLS[orb.spell].note}.`, 3);
    }

    // Take loot low over the ground.
    const clear = core.clearance(ship, world);
    for (const drop of state.drops) {
      if (drop.taken || state.hold.length >= make.cap) continue;
      if (clear < ORBIS.pickClear && dist(drop.at, ship.position) < ORBIS.pickRange + clear) {
        drop.taken = true;
        state.hold.push(drop.kind);
        say(`В трюме: ${LOOT_NAMES[drop.kind]} (${state.hold.length}/${make.cap})`, 2);
      }
    }

    updateVillages(ship);

    // Over the home base the hold is unloaded and the castle grows.
    const home = ground(HOME, 0);
    if (dist(ship.position, home) < ORBIS.homeRange && state.hold.length) {
      for (const k of state.hold) state.materials[k] += 1;
      state.hold = [];
      say("Трюм разгружен на базе.", 2);
    }
    // Construction crews operate even while the pilot explores.
    while (canBuild()) {
      const next = CASTLE_TIERS[state.castle];
      (Object.keys(next.cost) as LootKind[]).forEach((k) => { state.materials[k] -= next.cost[k] ?? 0; });
      state.castle += 1;
      state.haulers.push(newHauler(false));
      say(`Замок растёт: ${next.title}! Ещё один грузовик.`, 4);
    }
  }

  /** A tower takes dmg hits; fallen, it spills loot and a spell orb. */
  function hurtTower(t: Tower, dmg: number) {
    t.hp = Math.max(0, t.hp - dmg);
    if (t.hp <= 0) {
      spill(t.at, 4);
      dropOrb(t.at);
      const left = state.towers.filter((x) => x.hp > 0 && !x.captured).length;
      say(left ? `Башня пала! Добыча и заклинание на земле. Башен осталось: ${left}.` : "Последняя башня пала — щит крепости погас!", 4);
    } else say(`Попадание по башне! Прочность башни ${t.hp}/${TOWER_HP}.`, 2);
  }
  function hurtFortress(dmg: number) {
    if (state.fortress.open) return;
    if (shieldUp()) { say("Щит крепости держит, пока стоит хоть одна башня.", 2); return; }
    state.fortress.hp = Math.max(0, state.fortress.hp - dmg);
    if (state.fortress.hp <= 0) {
      state.fortress.open = true;
      spill(state.fortress.at, 8);
      dropOrb(state.fortress.at);
      dropOrb(state.fortress.at);
      say("Крепость пала! Много добычи. Вход в недра открыт — это следующий рейс.", 5);
    } else say(`Попадание по крепости! Прочность ${state.fortress.hp}/${FORTRESS_HP}.`, 2);
  }
  function dropOrb(at: Vec) {
    const n0 = norm(at);
    const n = norm({ x: n0.x + (rand() - 0.5) * (5.6 / ORBIS.radius), y: n0.y + (rand() - 0.5) * (5.6 / ORBIS.radius), z: n0.z + (rand() - 0.5) * (5.6 / ORBIS.radius) });
    state.orbs.push({ spell: SPELL_ORDER[Math.floor(rand() * SPELL_ORDER.length)], at: ground(n, 1.2), taken: false });
  }

  /** A missile turns toward the nearest standing tower, the pirate hauler or the fortress within reach. */
  function seek(b: Bolt, d: number) {
    let best: Vec | null = null, bd = SPELL.seek;
    const look = (at: Vec) => { const dd = dist(at, b.at); if (dd < bd && orbisLineClear(b.at,at)) { bd = dd; best = at; } };
    for (const t of state.towers) if (t.hp > 0 && !t.captured) look(ground(t.n, 7));
    for (const h of state.haulers) if (h.pirate && h.task !== "down") look(h.at);
    for(const mob of state.patrols)if(mob.hp>0)look(mob.at);
    if (!state.fortress.open) look(ground(FORTRESS, 7));
    const target = best as Vec | null;
    if (!target) return;
    const want = norm({ x: target.x - b.at.x, y: target.y - b.at.y, z: target.z - b.at.z });
    const cur = norm(b.vel);
    const k = Math.min(1, SPELL.turn * d);
    const dir = norm({ x: cur.x + (want.x - cur.x) * k, y: cur.y + (want.y - cur.y) * k, z: cur.z + (want.z - cur.z) * k });
    b.vel = { x: dir.x * SPELL.missileSpeed, y: dir.y * SPELL.missileSpeed, z: dir.z * SPELL.missileSpeed };
  }

  /** Choose a spell: by id, or the next (+1) / previous (-1) one that has charges. */
  function chooseSpell(which: SpellId | 1 | -1) {
    if (typeof which === "string") { state.spell = which; return; }
    const i0 = SPELL_ORDER.indexOf(state.spell);
    for (let k = 1; k <= SPELL_ORDER.length; k += 1) {
      const id = SPELL_ORDER[(i0 + which * k + SPELL_ORDER.length * 4) % SPELL_ORDER.length];
      if (state.spells[id] > 0) { state.spell = id; return; }
    }
  }

  /** Cast the chosen spell; false without charges or out of flight. */
  function castSpell() {
    const ship = state.ship;
    if (state.phase !== "fly" || !ship || state.hack) return false;
    const id = state.spell;
    if (state.spells[id] <= 0) { say(`«${SPELLS[id].name}»: зарядов нет. Сферы заклинаний падают из башен.`, 2); return false; }
    const make = activeMake();
    const f = ship.forward;
    if (id === "missile") {
      state.bolts.push({
        at: { x: ship.position.x + f.x * 2, y: ship.position.y + f.y * 2, z: ship.position.z + f.z * 2 },
        vel: { x: f.x * SPELL.missileSpeed, y: f.y * SPELL.missileSpeed, z: f.z * SPELL.missileSpeed },
        life: SPELL.missileLife, enemy: false, seek: true, dmg: SPELL.missileDmg,
      });
    } else if (id === "blast") {
      const p = ground(norm({ x: ship.position.x + f.x * SPELL.blastAhead, y: ship.position.y + f.y * SPELL.blastAhead, z: ship.position.z + f.z * SPELL.blastAhead }), 0);
      for (const t of state.towers) if (t.hp > 0 && !t.captured && dist(ground(t.n, 0), p) < SPELL.blastRadius) hurtTower(t, SPELL.blastDmg);
      for (const h of state.haulers) while (h.pirate && h.task !== "down" && dist(h.at, p) < SPELL.blastRadius + HAULER.lift) hitHauler(h);
      for(const mob of state.patrols)if(mob.hp>0&&dist(mob.at,p)<SPELL.blastRadius+PATROL.altitude)hurtPatrol(mob,SPELL.blastDmg);
      if (dist(ground(FORTRESS, 0), p) < SPELL.blastRadius + ORBIS.fortressRadius) hurtFortress(SPELL.blastDmg);
      for (const x of state.drops) if (!x.taken && dist(x.at, p) < SPELL.blastRadius) x.ours = true;
      state.blasts.push({ at: p, life: SPELL.blastLife });
    } else if (id === "shield") {
      state.shieldFor = SPELL.shieldFor;
    } else if (id === "repair") {
      state.hp = Math.min(make.hp, state.hp + SPELL.repair);
    }
    state.spells[id] -= 1;
    say(`${SPELLS[id].name}! Осталось зарядов: ${state.spells[id]}.`, 2);
    if (state.spells[id] <= 0) chooseSpell(1);
    return true;
  }

  /** A hauler hit: down after its hits, its cargo falls where it is (nobody's), back at its base later. */
  function hitHauler(h: Hauler) {
    h.hp -= 1;
    if (h.hp > 0) {
      if (h.pirate) say(`Попадание по пиратскому грузовику! ${h.hp}/${THIEF.hp}`, 2);
      return;
    }
    if (h.cargo) state.drops.push({ kind: h.cargo, at: ground(h.n, 0.4), taken: false });
    if (h.target && !h.target.taken) h.target = null;
    h.cargo = null;
    h.target = null;
    h.task = "down";h.via=null;
    h.wait = h.pirate ? THIEF.back : HAULER.back;
    say(h.pirate ? "Пиратский грузовик сбит! Его груз на земле." : "Грузовик сбит. Груз на земле. Восстановление требует досок или ящиков.", 4);
  }

  /** Move a hauler along the sphere toward n by step metres; true when there. */
  function glide(h: Hauler, to: Vec, step: number) {
    const u = h.n, t = norm(to);
    const c = Math.max(-1, Math.min(1, u.x * t.x + u.y * t.y + u.z * t.z));
    let tangent = { x: t.x - u.x * c, y: t.y - u.y * c, z: t.z - u.z * c };
    const tangentLength = Math.hypot(tangent.x, tangent.y, tangent.z);
    const arc = Math.atan2(tangentLength, c) * ORBIS.radius;
    if (arc <= step) { h.n = t; h.at = ground(t, HAULER.lift); return true; }
    if (step <= 0) return false;
    // Antipodes have no unique shortest heading. Keep a valid current tangent;
    // if it is radial, choose a deterministic nonparallel axis instead.
    if (tangentLength < 1e-10) {
      const heading = h.fwd;
      const dot = heading.x * u.x + heading.y * u.y + heading.z * u.z;
      tangent = { x: heading.x - u.x * dot, y: heading.y - u.y * dot, z: heading.z - u.z * dot };
      if (Math.hypot(tangent.x, tangent.y, tangent.z) < 1e-10) {
        const axis = Math.abs(u.y) < 0.9 ? { x: 0, y: 1, z: 0 } : { x: 1, y: 0, z: 0 };
        const projection = axis.x * u.x + axis.y * u.y + axis.z * u.z;
        tangent = { x: axis.x - u.x * projection, y: axis.y - u.y * projection, z: axis.z - u.z * projection };
      }
    }
    const dir = norm(tangent);
    const a = step / ORBIS.radius, ca = Math.cos(a), sa = Math.sin(a);
    h.n = norm({ x: u.x * ca + dir.x * sa, y: u.y * ca + dir.y * sa, z: u.z * ca + dir.z * sa });
    h.fwd = norm({ x: dir.x * ca - u.x * sa, y: dir.y * ca - u.y * sa, z: dir.z * ca - u.z * sa });
    h.at = ground(h.n, HAULER.lift);
    return false;
  }

  function freightThreats(h:Hauler):FreightThreat[]{
    return state.towers.filter(t=>t.hp>0&&(h.pirate?!!t.captured&&(t.level??1)>=2:!t.captured))
      .map(t=>({n:t.n,range:ORBIS.towerRange+6}));
  }
  function freightPlan(h:Hauler,destination:Vec){
    h.via=freightDetour(h.n,norm(destination),freightThreats(h));
  }
  function freightReturn(h:Hauler){
    h.target=null;h.task="back";freightPlan(h,h.pirate?FORTRESS:HOME);
  }
  function freightMove(h:Hauler,destination:Vec,speed:number){
    if(h.via){
      if(glide(h,h.via,speed))h.via=null;
      return false;
    }
    return glide(h,destination,speed);
  }
  /** Haulers: fetch marked loot home, the pirate one steals unmarked loot to the fortress. */
  function haul(d: number) {
    // Release stale reservations before dispatching any idle ship. A player
    // claim can transfer a drop from the pirate queue to the own fleet now.
    const recalled=new Set<Hauler>();
    for(const h of state.haulers)if(h.task==="out"&&(!h.target||h.target.taken||!!h.target.ours===h.pirate||(h.pirate&&!shieldUp()))){freightReturn(h);recalled.add(h);}
    const taken = new Set(state.haulers.map((h) => h.target).filter(Boolean));
    for (const h of state.haulers) {
      // Dispatch/recall is a state transition, not a second movement tick.
      // The reservation is released immediately for another ship, but
      // the recalled hauler starts its return on the next simulation step.
      if(recalled.has(h))continue;
      const base = h.pirate ? FORTRESS : HOME;
      if (h.task === "down") {
        h.wait=Math.max(-FREIGHT.emergencyWait,h.wait-d);
        if(h.pirate&&(!shieldUp()||state.fortress.open))continue;
        const stock=h.pirate?state.rival.stock:state.materials;
        const ownFleet=state.haulers.filter(m=>m.pirate===h.pirate);
        const last=ownFleet.every(m=>m.task==="down")&&ownFleet.find(m=>m.wait<=-FREIGHT.emergencyWait)===h;
        if(freightReplacement(stock,h.wait,last)){
          Object.assign(h,newHauler(h.pirate));
          if(!h.pirate)say("Транспорт восстановлен на базе.",3);
        }
        continue;
      }
      const wants = (x: Drop) => !x.taken && (h.pirate ? !x.ours : !!x.ours);
      if (h.task === "idle") {
        if (h.pirate && !shieldUp()) continue;
        let best: Drop | null = null, bd = Infinity;
        const candidates=state.drops.filter(x=>wants(x)&&!taken.has(x))
          .sort((a,b)=>dist(a.at,h.at)-dist(b.at,h.at)).slice(0,5);
        const threats=freightThreats(h);
        let via:Vec|null=null;
        for(const x of candidates){
          const n=norm(x.at),q=freightDetour(h.n,n,threats);
          const dd=q?freightLegCost(h.n,q,threats)+freightLegCost(q,n,threats):freightLegCost(h.n,n,threats);
          if(dd<bd){bd=dd;best=x;via=q;}
        }
        if (best) { h.target = best; h.task = "out";h.via=via; taken.add(best); }
        continue;
      }
      // Retain local combat speed and tower lead inside weapon range.
      const exposed = h.pirate ? state.ship && dist(h.at, state.ship.position) < 75
        : state.towers.some(t => t.hp > 0 && !t.captured && dist(t.at,h.at) < 75);
      const speed = (h.pirate ? THIEF.speed : HAULER.speed) * d * (exposed ? 1 : cruiseScale);
      if (h.task === "out") {
        const x = h.target;
        // Losing the final hostile tower ends new pirate pickups, even mid-dispatch.
        // A pirate already carrying cargo can still return to its base.
        if (!x || !wants(x) || (h.pirate && !shieldUp())) { freightReturn(h); continue; }
        if (freightMove(h, x.at, speed)) {
          x.taken = true;
          h.cargo = x.kind;
          freightReturn(h);
        }
        continue;
      }
      if (h.task === "back" && freightMove(h, base, speed)) {
        if (h.cargo) {
          if (h.pirate) { state.stolen += 1; state.rival.stock[h.cargo] += 1; say(`Пираты увезли в крепость: ${LOOT_NAMES[h.cargo]}.`, 3); }
          else { state.materials[h.cargo] += 1; say(`Грузовик привёз на базу: ${LOOT_NAMES[h.cargo]}.`, 2); }
        }
        h.cargo = null;
        h.task = "idle";h.via=null;
        h.hp = h.pirate ? THIEF.hp : HAULER.hp; // repaired at its base
      }
    }
  }

  /** The rival's workshop is supplied by the actual pirate haulers. Repair
   * only surviving hostile towers and expand freight capacity at a finite
   * resource cost. No magical respawn or return of the fortress shield. */
  function updateRival(d: number) {
    if (state.fortress.open || !shieldUp()) return;
    const rival = state.rival;
    rival.cool = Math.max(0, rival.cool - d);
    if (rival.cool > 0) return;
    rival.cool = RIVAL.interval;
    const stock = rival.stock;
    const damaged = state.towers.filter(t => !t.captured && t.hp > 0 && t.hp < TOWER_HP)
      .sort((a,b)=>a.hp-b.hp)[0];
    // A repair requires structural cargo, not arbitrary ammunition or loot.
    if (damaged && stock.board + stock.crate >= RIVAL.repairCost) {
      const boards = Math.min(stock.board, RIVAL.repairCost);
      stock.board -= boards;
      stock.crate -= RIVAL.repairCost - boards;
      damaged.hp += 1;
      say("Пираты потратили припасы на ремонт башни.", 3);
      return;
    }
    const total = stock.board + stock.crate + stock.barrel + stock.backpack;
    if (rival.tier >= RIVAL.maxTier || total < RIVAL.fleetCost) return;
    let left = RIVAL.fleetCost;
    for (const kind of ["board","crate","barrel","backpack"] as LootKind[]) {
      const used = Math.min(stock[kind], left);
      stock[kind] -= used;
      left -= used;
    }
    rival.tier += 1;
    state.haulers.push(newHauler(true));
    say("Пираты построили новый грузовик из доставленных припасов.", 4);
  }

  function hurtPatrol(mob: Patrol, damage: number) {
    mob.hp=Math.max(0,mob.hp-damage);
    if(mob.hp===0){mob.mode="down";spill(mob.at,2);say("Патруль сбит. Груз на атмосферном слое.",3);}
    else if(mob.hp===1){mob.mode="return";mob.timer=4;}
    else{mob.mode="chase";mob.timer=0;}
  }
  function movePatrol(mob: Patrol, target: Vec, distance: number) {
    const u=mob.n,t=norm(target),c=Math.max(-1,Math.min(1,dot(u,t)));
    const v={x:t.x-u.x*c,y:t.y-u.y*c,z:t.z-u.z*c};
    const length=Math.hypot(v.x,v.y,v.z);
    if(length<1e-8)return;
    const angle=Math.min(Math.atan2(length,c),distance/ORBIS.radius),dir=norm(v);
    mob.n=norm({x:u.x*Math.cos(angle)+dir.x*Math.sin(angle),y:u.y*Math.cos(angle)+dir.y*Math.sin(angle),z:u.z*Math.cos(angle)+dir.z*Math.sin(angle)});
    mob.fwd=norm({x:dir.x*Math.cos(angle)-u.x*Math.sin(angle),y:dir.y*Math.cos(angle)-u.y*Math.sin(angle),z:dir.z*Math.cos(angle)-u.z*Math.sin(angle)});
    mob.at=ground(mob.n,PATROL.altitude);
  }
  function updatePatrols(ship: Ship,d: number) {
    for(const mob of state.patrols){
      if(mob.hp<=0)continue;
      const range=dist(mob.at,ship.position);
      mob.cool=Math.max(0,mob.cool-d);
      mob.timer=Math.max(0,mob.timer-d);
      const visible=range<PATROL.detect&&orbisLineClear(mob.at,ship.position);
      if(mob.mode==="patrol"&&visible){mob.mode="warn";mob.timer=PATROL.warning;say("Патруль обнаружил корабль. Уходи за гребень или готовь оружие.",2);}
      if(mob.mode==="warn"){
        if(!visible){mob.mode="patrol";continue;}
        if(mob.timer>0)continue;
        mob.mode="chase";
      }
      if(mob.mode==="chase"){
        if(dist(mob.at,ground(mob.home,PATROL.altitude))>PATROL.leash||range>PATROL.leash||!orbisLineClear(mob.at,ship.position)){mob.mode="return";mob.timer=3;}
        else{
          if(range>12)movePatrol(mob,ship.position,PATROL.speed*d);
          if(range<PATROL.attack&&mob.cool<=0){
            const aim=norm({x:ship.position.x-mob.at.x,y:ship.position.y-mob.at.y,z:ship.position.z-mob.at.z});
            state.bolts.push({at:{...mob.at},vel:{x:aim.x*23,y:aim.y*23,z:aim.z*23},life:1.5,enemy:true});
            mob.cool=2.7;
          }
          continue;
        }
      }
      if(mob.mode==="return"){
        movePatrol(mob,mob.home,PATROL.speed*d);
        if(dist(mob.at,ground(mob.home,PATROL.altitude))<2&&mob.timer<=0){mob.mode="patrol";mob.hp=PATROL.hp;}
        continue;
      }
      mob.phase+=d*.25;
      const e=tangent(mob.home), u=mob.home;
      const side={x:u.y*e.z-u.z*e.y,y:u.z*e.x-u.x*e.z,z:u.x*e.y-u.y*e.x};
      const target=norm({x:u.x+.10*(e.x*Math.cos(mob.phase)+side.x*Math.sin(mob.phase)),y:u.y+.10*(e.y*Math.cos(mob.phase)+side.y*Math.sin(mob.phase)),z:u.z+.10*(e.z*Math.cos(mob.phase)+side.z*Math.sin(mob.phase))});
      movePatrol(mob,target,PATROL.speed*.55*d);
    }
  }

  function shotDown() {
    state.downs += 1;
    // The lost cargo stays physically in the world. It is unclaimed and
    // either side can salvage it, rather than deleting it on respawn.
    const wreck=state.ship;
    if(wreck&&state.hold.length){
      const n=norm(wreck.position),axis=tangent(n);
      const side={x:n.y*axis.z-n.z*axis.y,y:n.z*axis.x-n.x*axis.z,z:n.x*axis.y-n.y*axis.x};
      state.hold.forEach((kind,i)=>{
        const a=i*2*Math.PI/state.hold.length;
        const at=ground({x:n.x+3.5/ORBIS.radius*(axis.x*Math.cos(a)+side.x*Math.sin(a)),
          y:n.y+3.5/ORBIS.radius*(axis.y*Math.cos(a)+side.y*Math.sin(a)),z:n.z+3.5/ORBIS.radius*(axis.z*Math.cos(a)+side.z*Math.sin(a))},.4);
        state.drops.push({kind,at,taken:false,ours:false});
      });
    }
    state.hold = [];
    if (state.arrivalShip) {
      enterAtmosphere(state.arrivalShip);
      say("Корабль сбит. Груз потерян. Возвращение в атмосферу.", 4);
    } else {
      const id = state.fleetId ?? "skiff";
      takeShip(id);
      say("Корабль сбит. Груз потерян. Капитан выдал такой же — снова в бой.", 4);
    }
  }

  function villageSecure(index: number) {
    return VILLAGES[index].threats.every(i=>state.towers[i].hp<=0||state.towers[i].captured);
  }
  function villageOperational(index: number) {
    const at=ground(VILLAGES[index].n,4);
    return villageSecure(index)&&!state.patrols.some(p=>p.hp>0&&dist(p.at,at)<VILLAGE_ECONOMY.threatRange);
  }
  function villagePending(index: number) {
    let count=0;for(const d of state.drops)if(!d.taken&&d.village===index)count++;
    return count;
  }
  function updateVillageEconomy(d: number) {
    VILLAGES.forEach((v,i)=>{
      const e=state.villages[i];
      if(!villageProductionStep(e,d,villageOperational(i),villagePending(i)))return;
      const k=e.cycle%v.reward.length;
      e.cycle+=1;
      const axis=tangent(v.n),side={x:v.n.y*axis.z-v.n.z*axis.y,y:v.n.z*axis.x-v.n.x*axis.z,z:v.n.x*axis.y-v.n.y*axis.x};
      const a=k*2*Math.PI/v.reward.length;
      const at=ground({x:v.n.x+.055*(axis.x*Math.cos(a)+side.x*Math.sin(a)),
        y:v.n.y+.055*(axis.y*Math.cos(a)+side.y*Math.sin(a)),z:v.n.z+.055*(axis.z*Math.cos(a)+side.z*Math.sin(a))},.4);
      state.drops.push({kind:v.reward[k],at,taken:false,ours:true,village:i});
      say(v.name+": новый груз готов к отправке.",3);
    });
  }
  function updateVillages(ship: Ship) {
    VILLAGES.forEach((v,i)=>{
      if(state.villages[i].rewarded||!villageSecure(i)||dist(ground(v.n,0),ship.position)>16||core.clearance(ship,world)>8)return;
      state.villages[i].rewarded=true;
      const e=tangent(v.n), side={x:v.n.y*e.z-v.n.z*e.y,y:v.n.z*e.x-v.n.x*e.z,z:v.n.x*e.y-v.n.y*e.x};
      v.reward.forEach((kind,j)=>{
        const a=j*2*Math.PI/v.reward.length;
        const n=norm({x:v.n.x+.055*(e.x*Math.cos(a)+side.x*Math.sin(a)),y:v.n.y+.055*(e.y*Math.cos(a)+side.y*Math.sin(a)),z:v.n.z+.055*(e.z*Math.cos(a)+side.z*Math.sin(a))});
        // Commissioning supplies also occupy the village depot until hauled.
        state.drops.push({kind,at:ground(n,.4),taken:false,ours:true,village:i});
      });
      say(v.name+": путь открыт. Припасы помечены, грузовик заберёт их на базу.",5);
    });
  }

  /** The nearest village within reach, for its request on screen. */
  function villageNear() {
    if (!state.ship) return null;
    for (const [i,v] of VILLAGES.entries()) if (dist(ground(v.n, 0), state.ship.position) < 26) {
      const e=state.villages[i],pending=villagePending(i);
      const ask=e.rewarded?(!villageOperational(i)?"Тревога: производство остановлено из-за противника.":
        pending>=VILLAGE_ECONOMY.capacity?"Склад заполнен. Заберите грузы.":"Союзный посёлок · грузов на складе "+pending+" · следующий через "+Math.ceil(e.production)+" с"):
        villageSecure(i)?"Путь свободен! Подлети низко к посёлку, чтобы забрать припасы.":v.ask;
      return {...v,ask};
    }
    return null;
  }

  return { state, step, exportColony, importColony, guide, takeShip, enterAtmosphere, activeMake, openOrbit, selectOrbitPoint, rotateOrbit, cancelOrbit, confirmOrbit, canBuild, villageNear, villageOperational, villagePending, shieldUp, hackable, startHack, hackMove, hackRestart, hackResetBoard, leaveHack, setHackPaused, dismissHackWave, castSpell, chooseSpell };
}

export type Orbis = ReturnType<typeof createOrbis>;
