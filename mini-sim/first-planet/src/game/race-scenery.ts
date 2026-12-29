// Race scenery per First Planet planet, after the owner's concept sheets in
// art/race-kits (19.11.2026): Twinsun desert, Fable lava, Opus ice; Galia without
// a planet keeps the coast. Pure data and placement, no THREE: world.ts builds the
// props from simple geometry until Dr Arena's GLB stand in the same spots.
import { createSeededRandom } from "./seed";
import { planetLook } from "./island/planet";
import type { Track } from "./track";

export type SceneryId = "coast" | "desert" | "lava" | "ice" | "pearce" | "ioki";
export type PropKind =
  | "mesa" | "relay" | "oak" | "palm" | "rock" | "buoy"
  | "pyramid" | "obelisk" | "cactus" | "dune"
  | "spire" | "vent" | "deadtree"
  | "pine" | "crystal" | "snow";

/** Colours are sRGB hex; road colours are sRGB 0..1 triples. */
export type RaceScenery = {
  id: SceneryId;
  /** The concept sheet this look follows (repository path). */
  sheet: string;
  /** Sky gradient: top, middle, horizon. */
  sky: [number, number, number];
  fog: number;
  hemi: [number, number];
  sun: number;
  /** The plane around the island (sea, dunes, lava lake, ice). */
  water: number;
  waterGlow: number;
  ground: number;
  island: number;
  grass: number;
  tower: [number, number];
  road: { surface: [number, number, number]; kerb: [number, number, number]; line: [number, number, number] };
  rails: [number, number];
  /** The coast red-white barrier models only suit the coast and the desert. */
  barriers: boolean;
  arch: { post: number; beam: number; flame: boolean };
  props: { kind: PropKind; weight: number; color: number; glow?: number }[];
};

function islandLight(id: "pearce" | "ioki"): Pick<RaceScenery,"sky"|"hemi"|"sun"|"fog"|"water"|"waterGlow"> {
  const look = planetLook(id);
  return {
    sky: [look.sky.top, look.sky.mid, look.sky.low], hemi: [look.hemi.sky, look.hemi.ground],
    sun: look.sun.color, fog: look.fog.color, water: look.sea.color, waterGlow: 0,
  };
}

const SCENERY: Record<SceneryId, RaceScenery> = {
  ioki: {
    id: "ioki", sheet: "mini-sim/first-planet/src/game/island/planet.ts",
    ...islandLight("ioki"),
    ground: planetLook("ioki").ground.sand, island: 0x7a3322, grass: 0x8a5c3c,
    tower: [0x493a35, 0xc67937],
    road: { surface: [.22,.19,.18], kerb: [.94,.61,.12], line: [1,.82,.51] },
    rails: [0xe39520,0x302723], barriers: false,
    arch: { post: 0x423d38, beam: 0xff9e21, flame: false },
    props: [
      { kind: "mesa", weight: 5, color: 0x803823 },
      { kind: "relay", weight: 3, color: 0x433e3a },
      { kind: "rock", weight: 2, color: 0x5a2a20 },
    ],
  },
  pearce: {
    id: "pearce", sheet: "mini-sim/first-planet/src/game/island/planet.ts",
    ...islandLight("pearce"),
    ground: planetLook("pearce").ground.grass, island: 0x86a663, grass: 0x39783d,
    tower: [0xd9e5eb, 0x165681],
    road: { surface: [.24,.31,.36], kerb: [.24,.81,.92], line: [.96,.97,.97] },
    rails: [0xf0ffff,0x187eaa], barriers: false,
    arch: { post: 0xeaffff, beam: 0x138ac0, flame: false },
    props: [
      { kind: "oak", weight: 6, color: 0x337338 },
      { kind: "rock", weight: 2, color: 0x727f77 },
      { kind: "pine", weight: 2, color: 0x175c46 },
    ],
  },
  coast: {
    id: "coast",
    sheet: "art/race-kits/coast.webp",
    sky: [0x3d245c, 0xff7a3a, 0xffc48a],
    fog: 0xe56a3a,
    hemi: [0xffc4a0, 0x7a3a32],
    sun: 0xffb15a,
    water: 0x14748c,
    waterGlow: 0x000000,
    ground: 0xe6d3a3,
    island: 0xd2c09a,
    grass: 0x6f9a5c,
    tower: [0xd2c2a4, 0xe25b3a],
    road: { surface: [0.23, 0.25, 0.29], kerb: [0.89, 0.36, 0.23], line: [0.96, 0.82, 0.3] },
    rails: [0xf4efe4, 0xc4493a],
    barriers: true,
    arch: { post: 0xf4efe4, beam: 0xe4a322, flame: false },
    props: [
      { kind: "palm", weight: 5, color: 0x3f7d45 },
      { kind: "rock", weight: 3, color: 0x8d8478 },
      { kind: "buoy", weight: 2, color: 0xc4493a },
    ],
  },
  desert: {
    id: "desert",
    sheet: "art/race-kits/desert.webp",
    sky: [0x7a4a2a, 0xf0a04a, 0xffe0a0],
    fog: 0xe8b070,
    hemi: [0xffe2b0, 0x8a5a2a],
    sun: 0xffd08a,
    water: 0xd9a55a,
    waterGlow: 0x000000,
    ground: 0xe8c47a,
    island: 0xc89a5a,
    grass: 0x2fa39a,
    tower: [0xd8b47a, 0x2f8f8a],
    road: { surface: [0.62, 0.42, 0.22], kerb: [0.72, 0.3, 0.16], line: [0.98, 0.9, 0.7] },
    rails: [0xc98a4a, 0x2f8f8a],
    barriers: false,
    arch: { post: 0xb8864a, beam: 0x2f8f8a, flame: false },
    props: [
      { kind: "pyramid", weight: 2, color: 0xd8b067 },
      { kind: "obelisk", weight: 3, color: 0xc89a5a },
      { kind: "cactus", weight: 4, color: 0x5f9a3a },
      { kind: "dune", weight: 3, color: 0xd99a4a },
    ],
  },
  lava: {
    id: "lava",
    sheet: "art/race-kits/lava.webp",
    sky: [0x120a14, 0x4a1a1a, 0xb0401a],
    fog: 0x3a1410,
    hemi: [0xff8a5a, 0x2a1010],
    sun: 0xff7a3a,
    water: 0x5a1606,
    waterGlow: 0xff4a10,
    ground: 0x2e2622,
    island: 0x3a302a,
    grass: 0x1e1a18,
    tower: [0x3a3432, 0xb8862a],
    road: { surface: [0.17, 0.14, 0.13], kerb: [0.95, 0.42, 0.12], line: [1.0, 0.62, 0.18] },
    rails: [0x2a2422, 0xff6a1a],
    barriers: false,
    arch: { post: 0x2e2826, beam: 0xb8862a, flame: true },
    props: [
      { kind: "spire", weight: 5, color: 0x231d1b, glow: 0xff5a14 },
      { kind: "vent", weight: 3, color: 0x2b2320, glow: 0xff7a1a },
      { kind: "deadtree", weight: 2, color: 0x1a1412 },
      { kind: "rock", weight: 2, color: 0x3a2e28 },
    ],
  },
  ice: {
    id: "ice",
    sheet: "art/race-kits/ice.webp",
    sky: [0x1a2a5a, 0x6a8ad0, 0xd8ecff],
    fog: 0xb8d4f0,
    hemi: [0xe8f4ff, 0x5a7aa0],
    sun: 0xf0f8ff,
    water: 0x9cc8e8,
    waterGlow: 0x000000,
    ground: 0xeef6ff,
    island: 0xc8e0f4,
    grass: 0xf6fbff,
    tower: [0xd8ecfa, 0x3a6ab0],
    road: { surface: [0.55, 0.72, 0.88], kerb: [0.95, 0.98, 1.0], line: [0.25, 0.45, 0.8] },
    rails: [0xf4fbff, 0x4a7ac8],
    barriers: false,
    arch: { post: 0x9cc8ec, beam: 0x3a6ab0, flame: false },
    props: [
      { kind: "pine", weight: 5, color: 0x2f5a4a },
      { kind: "crystal", weight: 3, color: 0x8fd0ff, glow: 0x5ab8ff },
      { kind: "snow", weight: 3, color: 0xf6fbff },
    ],
  },
};

const BY_PLANET: Record<string, SceneryId> = { ioki: "ioki", pearce: "pearce", first: "desert", fable: "lava", opus: "ice" };

export function raceSceneryFor(planet?: string): RaceScenery {
  return SCENERY[(planet && BY_PLANET[planet]) || "coast"];
}

export type SceneryProp = { kind: PropKind; x: number; z: number; scale: number; turn: number };

/** Props along both sides of the road and in a ring round the island; none on the road. */
export function sceneryProps(track: Track, look: RaceScenery, seed = 0): SceneryProp[] {
  const random = createSeededRandom(Number(seed) >>> 0, "shoal-race-scenery-" + look.id);
  const total = look.props.reduce((sum, p) => sum + p.weight, 0);
  const pick = () => {
    let r = random() * total;
    for (const p of look.props) {
      r -= p.weight;
      if (r <= 0) return p.kind;
    }
    return look.props[0].kind;
  };
  const clearOf = (x: number, z: number, room: number) => {
    for (const s of track.samples) if ((s.x - x) ** 2 + (s.z - z) ** 2 < room * room) return false;
    return true;
  };
  const out: SceneryProp[] = [];
  const place = (x: number, z: number) => {
    const kind = pick();
    const scale = 0.8 + random() * 0.7;
    // A prop's footprint is about its scale in metres, plus a margin past the road edge.
    if (!clearOf(x, z, track.halfWidth + 2.6 + scale)) return;
    out.push({ kind, x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100, scale: Math.round(scale * 100) / 100, turn: Math.round(random() * 628) / 100 });
  };
  const along = 30;
  for (let i = 0; i < along; i++) {
    const s = track.samples[Math.floor((i / along) * track.samples.length) % track.samples.length];
    const side = i % 2 === 0 ? 1 : -1;
    const reach = track.halfWidth + 6 + random() * 12;
    place(s.x + s.nx * side * reach, s.z + s.nz * side * reach);
  }
  for (let a = 0; a < 16; a++) {
    const ang = (a / 16) * Math.PI * 2 + random() * 0.2;
    const r = 52 + random() * 10;
    place(Math.cos(ang) * r, Math.sin(ang) * r);
  }
  return out;
}

// T14: use three existing scenery slots plus the original lap gate.
// No new prop location or collision, and no old-lap props on map roads.
export function raceDecorPlan(planet: string | undefined, track: Track, props: SceneryProp[]) {
  if (!planet || !["first","akenat","ioki","pearce","fable","opus"].includes(planet) || track.heightAt || props.length<3) return null;
  const prefix="race_deco/"+planet+"/";
  return {
    gate:prefix+"lap_gate.glb",
    props:[
      {slot:0,file:prefix+"buoy.glb",height:2.94},
      {slot:Math.floor(props.length/3),file:prefix+"divider_pylon.glb",height:1.76},
      {slot:Math.floor(props.length*2/3),file:prefix+"flag_banner.glb",height:4.35},
    ]
  };
}

// T18: the existing lap shoal is a ring at 48..136m, top y=1.05;
// the surrounding water is y=.2. Keep the 8m pier across that edge.
export const LAP_SHORE = { radius:136, ground:1.05, water:.2 };
export function raceShorePlan(planet: string | undefined, track: Track) {
  if (track.heightAt || !track.samples.length) return [];
  const start=track.samples[0],heading=Math.atan2(start.x,start.z);
  // Original coastal pack: lighthouse on dry land and a small connected
  // dock on the existing shoal edge, with the boat beside it in the water.
  // The GLBs already contain the authored Z-to-Y up-axis conversion.
  if (!planet) {
    const prefix="coastal_pack02/coastal_pack02/";
    const point=(file:string,r:number,a:number,y:number,yaw:number,size:number,axis:"y"|"xz",clearance:number)=>({
      file,x:Math.sin(a)*r,z:Math.cos(a)*r,y,yaw,size,axis,clearance
    });
    for(let i=0;i<24;i++){
      const a=heading+(i===0?0:Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12);
      const items=[
        point("coastal_environment/coastal_environment/lighthouse.glb",128,a,LAP_SHORE.ground,a,12,"y",3),
        point(prefix+"dock_straight.glb",LAP_SHORE.radius,a,LAP_SHORE.water,a-Math.PI/2,2.2,"xz",1.4),
        point(prefix+"dock_platform.glb",LAP_SHORE.radius+2.1,a,LAP_SHORE.water,a-Math.PI/2,2,"xz",1.5),
        point(prefix+"wooden_boat.glb",LAP_SHORE.radius+3.7,a+.025,LAP_SHORE.water,a,2.8,"xz",1.5),
      ];
      if(items.every(p=>track.samples.every(s=>Math.hypot(s.x-p.x,s.z-p.z)>track.halfWidth+4+p.clearance)))return items;
    }
    return [];
  }
  if (!["first","akenat","ioki","pearce","fable","opus"].includes(planet)) return [];
  const prefix="race_shore/"+planet+"/";
  const point=(file:string,r:number,a:number,y:number,yaw:number,size:number,axis:"y"|"xz",clearance:number)=>({
    file:prefix+file+".glb",x:Math.sin(a)*r,z:Math.cos(a)*r,y,yaw,size,axis,clearance
  });
  // Closest safe angular position to the start/finish line first.
  for(let i=0;i<24;i++){
    const offset=i===0?0:Math.ceil(i/2)*(i%2?1:-1)*Math.PI/12;
    const a=heading+offset;
    const items=[
      point("pier_walkway_8m",LAP_SHORE.radius,a,LAP_SHORE.water,a,8,"xz",4.5),
      point("mechanics_boat",144,a+.045,LAP_SHORE.water,a+Math.PI/2,3.65,"xz",2.6),
      point("mechanics_tent_crates",128,a+.075,LAP_SHORE.ground,a,5.4,"xz",3.5),
      point("signal_tower",128,a-.075,LAP_SHORE.ground,a,5.07,"y",1.8),
    ];
    if(items.every(p=>track.samples.every(s=>Math.hypot(s.x-p.x,s.z-p.z)>track.halfWidth+4+p.clearance)))return items;
  }
  return [];
}


// Stock: replace at most six existing primitives with compatible models. The
// planet-specific T14 slots stay reserved; no new placements or map-road props.
const LEGACY_RACE_PROPS: Partial<Record<SceneryId, Array<{kind:PropKind;file:string;height:number}>>> = {
  ioki: [
    { kind: "mesa", file: "desert_next_stage/models/red_rock_spires.glb", height: 10 },
    { kind: "relay", file: "desert_next_stage/models/ruined_watchtower.glb", height: 8 },
    { kind: "rock", file: "desert_pack01/sandstone_boulders.glb", height: 3.4 },
    { kind: "mesa", file: "desert_pack01/sandstone_column.glb", height: 7 },
    { kind: "rock", file: "desert_details/rocks_sandstone.glb", height: 3.3 },
    { kind: "rock", file: "desert_details/rocks_gray.glb", height: 3.2 },
  ],
  coast: [{kind:"palm",file:"coastal_environment/coastal_environment/palm_tree.glb",height:3.6},{kind:"buoy",file:"coastal_environment/coastal_environment/navigation_buoy_red.glb",height:2.45},{kind:"rock",file:"coastal_pack02/coastal_pack02/rock_cluster.glb",height:1.3},{kind:"buoy",file:"coastal_pack02/coastal_pack02/buoy_green.glb",height:2.45},{kind:"buoy",file:"coastal_pack02/coastal_pack02/buoy_yellow.glb",height:2.45},{kind:"rock",file:"coastal_pack02/coastal_pack02/shore_rocks.glb",height:1.3}],
  desert: [{kind:"cactus",file:"desert_details/cactus_barrel_tall.glb",height:3.2},{kind:"pyramid",file:"desert_pack01/desert_pyramid.glb",height:5},{kind:"cactus",file:"desert_pack01/barrel_cactus_flower.glb",height:2},{kind:"pyramid",file:"desert_pack01/stepped_desert_temple.glb",height:5},{kind:"obelisk",file:"desert_pack01/sandstone_column.glb",height:4.2}],
};
// A landmark can turn around its base. Reserve the entire footprint, even
// between samples and across the closing segment. Run only on GLB attachment.
export function basinScale(track: Track, prop: SceneryProp, width: number, depth: number) {
  let clearance = 6;
  let a = track.samples[track.samples.length - 1];
  for (const b of track.samples) {
    const dx = b.x - a.x, dz = b.z - a.z;
    const x = prop.x - a.x, z = prop.z - a.z;
    const t = Math.max(0, Math.min(1, (x * dx + z * dz) / (dx * dx + dz * dz || 1)));
    clearance = Math.min(clearance, Math.hypot(x - dx * t, z - dz * t) - track.halfWidth - 2);
    a = b;
  }
  return Math.max(0, Math.min(1, 2 * clearance / Math.max(.001, Math.hypot(width, depth))));
}

export function raceLegacyPropPlan(planet:string|undefined,track:Track,props:SceneryProp[]) {
  if(track.heightAt) return [];
  const reserved=new Set(raceDecorPlan(planet,track,props)?.props.map(p=>p.slot)??[]);
  const result:Array<{slot:number;file:string;height:number}>=[];
  for(const spec of LEGACY_RACE_PROPS[raceSceneryFor(planet).id]??[]){
    const slot=props.findIndex((p,i)=>p.kind===spec.kind&&!reserved.has(i));
    if(slot<0)continue;
    reserved.add(slot);
    result.push({slot,file:spec.file,height:spec.height});
  }
  return result;
}

// Original coastal finish gate has its own checkerboard. The authored feet
// reach x=±1.725 inward, total height 3.36; preserve clear road width after fit.
export function coastFinishPlan(planet:string|undefined,track:Track) {
  if(planet || track.heightAt || !track.samples.length)return null;
  const height=6.7, clearHalf=1.725*height/3.36;
  return {file:"coastal_environment/coastal_environment/race_finish_gate.glb",height,scaleX:(track.halfWidth+.5)/clearHalf};
}
