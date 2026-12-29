import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { derbyMass, type Race } from "./sim";
import { RACE_SHIP_FORMS as raceCatalogue, pilotShip, shipUrl } from "./ships";
import { loadInOrder } from "./fleet-load";
import type { PlanetMap } from "./world-map";
import { mapMeshGroundAt, mapRaceStockPlan } from "./race-map-stock";
import { dent, scorch, tearOff } from "./damage";
import { faceUp, readTrackSkin, skinnedRoad, startLine, trackSkinFile, type Rgb, type TrackSkin } from "./track-skin";
import { raceShipOrder } from "./seed";
import { ROAD_Y, sampleAt, type Track } from "./track";
import { aimNose, bake } from "./island/bake";
import { libraryUrl, propUrl } from "./mesh-url";
import { seatGatePlate, standGateEmblem } from "./race-gate-sign";
import { planetLook } from "./island/planet";
import { basinScale, raceSceneryFor, sceneryProps, raceDecorPlan, raceLegacyPropPlan, raceShorePlan, coastFinishPlan, LAP_SHORE, type RaceScenery, type SceneryProp } from "./race-scenery";

export type Phase = "gate" | "race" | "pause" | "finish";

/**
 * The two suns of the race sky (BUG-029, owner 24.11.2026: "отблеск солнца на воде смещён").
 * `light` is where each directional light shines from towards the centre. The sprites used to stand
 * there, 170-200 m away, so following the car the visible sun slid off its own glint on the water.
 * Now each sprite rides the sky dome with the camera, exactly along its light: the glint lies under it.
 */
export const RACE_SUNS = {
  gold: { light: [150, 78, -40] as const, size: 52 },
  rose: { light: [-120, 54, -150] as const, size: 32 },
};
const SKY_SUN_DISTANCE = 470;
type SunKey = keyof typeof RACE_SUNS;
type Xyz = { x: number; y: number; z: number };

/** Where a sun is drawn for this camera: on the sky dome, along the direction its light comes from. */
export function skySunAt(camera: Xyz, key: SunKey) {
  const [lx, ly, lz] = RACE_SUNS[key].light;
  const dx = lx, dy = ly - 0.2, dz = lz; // the light aims at (0, 0.2, 0)
  const n = Math.hypot(dx, dy, dz) || 1;
  return new THREE.Vector3(
    camera.x + (dx / n) * SKY_SUN_DISTANCE,
    camera.y + (dy / n) * SKY_SUN_DISTANCE,
    camera.z + (dz / n) * SKY_SUN_DISTANCE,
  );
}

/** Same apparent size as the old sprite seen from the centre, now that it hangs on the dome. */
function skySunScale(key: SunKey) {
  const [lx, ly, lz] = RACE_SUNS[key].light;
  return RACE_SUNS[key].size * (SKY_SUN_DISTANCE / Math.hypot(lx, ly, lz));
}

/** The checkered banner hangs under the beam, across the road: its width runs along the start normal. */
export function archBannerYaw(start: { tx: number; tz: number }) {
  return Math.atan2(start.tx, start.tz);
}

type Kart = {
  group: THREE.Group;
  wheels: THREE.Mesh[];
  shell: THREE.MeshStandardMaterial;
  /** Engine-on and engine-off models of a ship; absent on the stand-in kart. */
  running?: THREE.Object3D;
  rest?: THREE.Object3D;
  /** Seconds the running form stays after the engine stops, so it does not flicker. */
  engineHold?: number;
  /** Derby: the ship's wreck (wreckFile), shown when the car is wrecked. */
  wreck?: THREE.Object3D;
  /** Damage you can see (damage.ts): this kart's own meshes, impacts already shown, pieces already torn off. */
  meshes?: THREE.Mesh[];
  seen?: number;
  torn?: number;
};
/** A piece torn off a ship: it flies, tumbles, falls and stays on the road. */
type Piece = { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; resting: boolean };

export type FleetStatus = { ready: boolean; failed: boolean; models: number; fallback: number; visibleShips: number; visibleFallback: number; loaded: number; total: number };

type HazardStatus = { family: string; loaded: number; failed: number; settled: number; counts: number[] };
type HazardAudit = { kind: string; visible: number; before: string; after: string; beforeCalls: number; afterCalls: number; beforeTriangles: number; afterTriangles: number };

type GateKind = "post" | "beam";
type GatePose = { kind: GateKind; position: number[]; rotation: number[]; scale: number[]; size: number[]; model: boolean };
type GateStatus = { loaded: number; failed: number; settled: number; poses: GatePose[] };

export type World = {
  gateStatus: () => GateStatus;
  auditGates: () => HazardAudit;
  landmarkStatus: () => {loaded:boolean;failed:boolean;settled:boolean;visible:boolean;fallback:boolean;anchor:number[]};
  raceDecorStatus: () => {planned:string[]; models:{file:string;triangles:number;at:number[]}[]; variantPlanned:string[]; variants:{file:string;triangles:number;at:number[]}[]; gateFallback: {file:string; delta:number[]; visible:boolean; boxes:number[]}|null};
  raceShoreStatus: () => {planned:string[]; models:{file:string;triangles:number;at:number[]}[]};
  auditLandmark: () => HazardAudit;
  hazardStatus: () => HazardStatus;
  auditHazards: () => HazardAudit[];
  fleetStatus: () => FleetStatus;
  update: (race: Race, phase: Phase, view: number, dt: number, elapsed: number) => void;
  resize: () => void;
  dispose: (failed?: boolean) => void;
  memoryStatus: () => { baseline: { geometries: number; textures: number }; current: { geometries: number; textures: number }; disposed: boolean; bytes: number; programs: number; bakedMaterials: number; retiredGenerations: number };
  auditSharedResources: () => Promise<{ difference: number; lit: number; texture: string; released: string[]; independentGeometry: boolean }>;
  rebuildForProbe: (race: Race) => void;
  auditPrograms: () => { before: number; after: number; cars: number };
};

function ribbon(
  track: Track,
  left: number,
  right: number,
  y: number,
  paint: (s: number) => THREE.Color,
) {
  const n = track.samples.length;
  const pos = new Float32Array(n * 2 * 3);
  const col = new Float32Array(n * 2 * 3);
  const idx: number[] = [];
  const color = new THREE.Color();
  const offsets = [left, right];
  for (let i = 0; i < n; i++) {
    const sample = track.samples[i];
    color.copy(paint(sample.s));
    for (let side = 0; side < 2; side++) {
      const o = (i * 2 + side) * 3;
      pos[o] = sample.x + sample.nx * offsets[side];
      pos[o + 2] = sample.z + sample.nz * offsets[side];
      pos[o + 1] = y + (track.heightAt ? track.heightAt(pos[o], pos[o + 2]) : 0);
      col[o] = color.r;
      col[o + 1] = color.g;
      col[o + 2] = color.b;
    }
    const i1 = (i + 1) % n;
    const a = i * 2;
    const b = a + 1;
    const c = i1 * 2;
    const d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  // The strip was wound face down and could not be seen from above.
  faceUp(pos, idx);
  geo.setIndex(idx);
  geo.computeVertexNormals();
  return geo;
}

function makeKart(color: number): Kart {
  const shell = new THREE.MeshStandardMaterial({ color, roughness: 0.42, metalness: 0.18 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1c2428, roughness: 0.6 });
  const group = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 1.7), shell);
  body.position.set(0, 0.48, -0.05);
  body.castShadow = true;
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.28, 0.62), shell);
  nose.position.set(0, 0.42, -1.05);
  nose.castShadow = true;
  const cabin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.32, 0.62), dark);
  cabin.position.set(0, 0.78, 0.05);
  const wheelGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.2, 12);
  wheelGeo.rotateZ(Math.PI / 2);
  const wheels: THREE.Mesh[] = [];
  for (const [x, z] of [
    [-0.58, 0.55],
    [0.58, 0.55],
    [-0.58, -0.82],
    [0.58, -0.82],
  ] as const) {
    const wheel = new THREE.Mesh(wheelGeo, dark);
    wheel.position.set(x, 0.28, z);
    wheel.castShadow = true;
    wheels.push(wheel);
    group.add(wheel);
  }
  group.add(body, nose, cabin);
  return { group, wheels, shell };
}

// The visible rose disc is Pearce's only sun. Keep the key light on that axis.
export function raceLighting(id: RaceScenery["id"]) {
  const day = id === "pearce" ? planetLook(id) : null;
  return {
    disc: day?.sunSprite.color ?? "#ff6a4a",
    size: day?.sunSprite.size ?? RACE_SUNS.rose.size,
    ambient: day?.hemi.intensity ?? 1.15,
    gold: day ? { color: day.fill, intensity: .34 } : null,
    rose: day?.sun ?? { color: 0xffb089, intensity: .34 },
  };
}

function glow(color: string) {
  const board = document.createElement("canvas");
  board.width = 128;
  board.height = 128;
  const ctx = board.getContext("2d");
  if (!ctx) return new THREE.CanvasTexture(board);
  const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
  g.addColorStop(0, color);
  g.addColorStop(0.45, color);
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(board);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

// Observe real render intervals, never the race simulation's clamped step.
// Keep a full-size HUD and the same aspect ratio at both resolutions.
export function racePixels() {
  let last = 0, slow = 0, fast = 0, reduced = false;
  return {
    ratio(w: number, h: number, dpr: number) {
      return Math.min(1, dpr, reduced ? Math.sqrt(640 * 360 / (w * h)) : Infinity);
    },
    sample(now: number, racing: boolean) {
      const ms = now - last;
      const valid = racing && last > 0 && ms > 0 && ms < 1000;
      last = racing ? now : 0;
      slow = valid && ms > 65 ? slow + 1 : 0;
      fast = valid && ms < 30 ? fast + 1 : 0;
      if ((!reduced && slow >= 8) || (reduced && fast >= 90)) {
        reduced = !reduced;
        slow = fast = 0;
        return true;
      }
      return false;
    }
  };
}

export function createWorld(canvas: HTMLCanvasElement, grid?: Pick<Race,"cars" | "seed">): World {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  const host = canvas.parentElement ?? canvas;
  const gl = renderer.getContext();
  const driver = gl.getExtension("WEBGL_debug_renderer_info");
  const pixels = driver && /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(
    gl.getParameter(driver.UNMASKED_RENDERER_WEBGL)
  ) ? racePixels() : null;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1));
  renderer.setSize(host.clientWidth || 1, host.clientHeight || 1, false);
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";

  const baseline = { ...renderer.info.memory };
  const scene = new THREE.Scene();
  let disposed = false, failed = false;
  // Track ownership by identity, not by URL or parent. A retired group can
  // share buffers/materials/textures with a live or permanent consumer.
  function resources() {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    const instances = new Set<THREE.InstancedMesh>();
    const material = (m: THREE.Material) => {
      materials.add(m);
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
    };
    const collect = (root: THREE.Object3D) => root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
      if (mesh.material) for (const m of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material(m);
      if (object instanceof THREE.InstancedMesh) instances.add(object);
    });
    const release = (keep?: { instances: Set<THREE.InstancedMesh>; geometries: Set<THREE.BufferGeometry>; materials: Set<THREE.Material>; textures: Set<THREE.Texture> }) => {
      const released: string[] = [];
      for (const instance of instances) if (!keep?.instances.has(instance)) instance.dispose();
      for (const geometry of geometries) if (!keep?.geometries.has(geometry)) geometry.dispose();
      for (const m of materials) if (!keep?.materials.has(m)) m.dispose();
      for (const texture of textures) if (!keep?.textures.has(texture)) { texture.dispose(); released.push(texture.uuid); }
      instances.clear(); geometries.clear(); materials.clear(); textures.clear();
      return released;
    };
    return { geometries, materials, textures, instances, material, collect, release };
  }
  const owned = resources();
  const permanent = resources();
  function liveResources() {
    const live = resources();
    live.collect(scene);
    for (const key of ["geometries","materials","textures","instances"] as const) {
      // Separate sets are merged below without relying on parent membership.
      if (key === "geometries") permanent.geometries.forEach(v=>live.geometries.add(v));
      else if (key === "materials") permanent.materials.forEach(v=>live.materials.add(v));
      else if (key === "textures") permanent.textures.forEach(v=>live.textures.add(v));
      else permanent.instances.forEach(v=>live.instances.add(v));
    }
    return live;
  }
  function retireMany(objects: THREE.Object3D[]) {
    const retired = resources();
    for(const object of objects){ retired.collect(object); object.removeFromParent(); }
    const live = liveResources();
    retired.geometries.forEach(v=>{if(!live.geometries.has(v))owned.geometries.delete(v);});
    retired.materials.forEach(v=>{if(!live.materials.has(v))owned.materials.delete(v);});
    retired.textures.forEach(v=>{if(!live.textures.has(v))owned.textures.delete(v);});
    retired.instances.forEach(v=>{if(!live.instances.has(v))owned.instances.delete(v);});
    retired.release(live);
  }
  const retire=(object:THREE.Object3D)=>retireMany([object]);
  const disposeRaw = (root: THREE.Object3D) => {
    const raw = resources(); raw.collect(root);
    return raw.release(liveResources());
  };
  let bakedMaterial: THREE.Material | null = null;
  /** Arena's lap gate (race-gate-sign.ts): the sign plate reaches the beam, the emblem stands on it. */
  function seatLapGateSign(root: THREE.Object3D) {
    const byName = (name: string) => {
      let found: THREE.Mesh | undefined;
      root.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !Array.isArray(m.material) && m.material.name === name) found = m; });
      return found;
    };
    const wet = byName("wet"), trim = byName("trim");
    if (!wet) return;
    const plate = seatGatePlate(wet.geometry.getAttribute("position").array as Float32Array);
    wet.geometry.getAttribute("position").needsUpdate = true;
    if (!plate || !trim) return;
    const normal = trim.geometry.getAttribute("normal");
    standGateEmblem(trim.geometry.getAttribute("position").array as Float32Array, normal ? normal.array as Float32Array : null, plate);
  }
  function bakeOwned(root: THREE.Object3D, target: number, axis: "y" | "xz") {
    try {
      const mesh = bake(root, target, axis);
      // bake.ts owns a module-wide shared material. Do not dispose it from this world.
      bakedMaterial ??= mesh.material.clone();
      mesh.material = bakedMaterial as typeof mesh.material;
      owned.collect(mesh);
      permanent.material(bakedMaterial);
      return mesh;
    } finally { disposeRaw(root); }
  }
  scene.background = new THREE.Color(0xff7a3c);
  scene.fog = new THREE.Fog(0xe56a3a, 70, 280);

  const camera = new THREE.PerspectiveCamera(62, 1, 0.1, 700);
  // The land's height under a point of the race (0 on the old flat course): everything on the road stands on it.
  let landAt = (_x: number, _z: number) => 0;
  const gy = (x: number, z: number) => ROAD_Y + landAt(x, z);
  camera.position.set(0, 48, 120);

  const hemi = new THREE.HemisphereLight(0xffc4a0, 0x7a3a32, 1.15);
  const goldSun = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glow("#ffe08a"), transparent: true, depthWrite: false, fog: false }),
  );
  goldSun.position.copy(skySunAt(camera.position, "gold"));
  goldSun.scale.setScalar(skySunScale("gold"));
  const roseSun = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: glow("#ffffff"), transparent: true, depthWrite: false, fog: false }),
  );
  roseSun.position.copy(skySunAt(camera.position, "rose"));
  roseSun.scale.setScalar(skySunScale("rose"));
  scene.add(goldSun, roseSun);
  const sun = new THREE.DirectionalLight(0xffb15a, 1.45);
  sun.position.set(...RACE_SUNS.gold.light);
  sun.target.position.set(0, 0.2, 0);
  sun.castShadow = false;
  const coral = new THREE.DirectionalLight(0xffb089, 0.34);
  coral.position.set(...RACE_SUNS.rose.light);
  coral.target.position.set(0, 0.2, 0);
  scene.add(hemi, sun, sun.target, coral, coral.target);

  const skyGeo = new THREE.SphereGeometry(520, 20, 12);
  const skyPos = skyGeo.getAttribute("position");
  const skyCol = new Float32Array(skyPos.count * 3);
  const skyMix = new THREE.Color();
  const skyAttr = new THREE.BufferAttribute(skyCol, 3);
  function paintSky(top: number, mid: number, low: number) {
    const skyTop = new THREE.Color(top);
    const skyMid = new THREE.Color(mid);
    const skyLow = new THREE.Color(low);
    for (let i = 0; i < skyPos.count; i++) {
      const y = skyPos.getY(i) / 520;
      if (y > 0.12) skyMix.copy(skyMid).lerp(skyTop, Math.min(1, (y - 0.12) / 0.88));
      else skyMix.copy(skyLow).lerp(skyMid, Math.min(1, (y + 0.4) / 0.52));
      skyCol[i * 3] = skyMix.r;
      skyCol[i * 3 + 1] = skyMix.g;
      skyCol[i * 3 + 2] = skyMix.b;
    }
    skyAttr.needsUpdate = true;
  }
  paintSky(0x3d245c, 0xff7a3a, 0xffc48a);
  skyGeo.setAttribute("color", skyAttr);
  const raceSky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  scene.add(raceSky);

  const water = new THREE.Mesh(
    new THREE.CircleGeometry(240, 48),
    new THREE.MeshStandardMaterial({ color: 0x14748c, roughness: 0.48, metalness: 0.08 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = LAP_SHORE.water;
  water.receiveShadow = true;
  scene.add(water);

  const shoal = new THREE.Mesh(
    new THREE.RingGeometry(48, LAP_SHORE.radius, 80),
    new THREE.MeshStandardMaterial({ color: 0xe6d3a3, roughness: 0.92 }),
  );
  shoal.rotation.x = -Math.PI / 2;
  shoal.position.y = LAP_SHORE.ground;
  shoal.receiveShadow = true;
  scene.add(shoal);

  const island = new THREE.Mesh(
    new THREE.CylinderGeometry(27, 31, 2.8, 28),
    new THREE.MeshStandardMaterial({ color: 0xd2c09a, roughness: 0.9 }),
  );
  island.position.y = 2.2;
  island.receiveShadow = true;
  island.castShadow = true;
  const grass = new THREE.Mesh(
    new THREE.CylinderGeometry(22, 22, 0.45, 24),
    new THREE.MeshStandardMaterial({ color: 0x6f9a5c, roughness: 0.95 }),
  );
  grass.position.y = 3.7;
  grass.receiveShadow = true;
  scene.add(island, grass);

  const stone = new THREE.MeshStandardMaterial({ color: 0xd2c2a4, roughness: 0.78 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xe25b3a, roughness: 0.55 });
  const keep = new THREE.Mesh(new THREE.BoxGeometry(11, 4.2, 11), stone);
  keep.position.y = 6.1;
  keep.castShadow = true;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.5, 16, 12), stone);
  shaft.position.y = 15.2;
  shaft.castShadow = true;
  const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 4.2, 12), roofMat);
  roof.position.y = 25.2;
  roof.castShadow = true;
  const winMat = new THREE.MeshStandardMaterial({
    color: 0xe4a322,
    emissive: 0xe4a322,
    emissiveIntensity: 0.7,
  });
  const tower = new THREE.Group();
  tower.add(keep, shaft, roof);
  for (let i = 0; i < 4; i++) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.3, 0.2), winMat);
    const a = (i / 4) * Math.PI * 2;
    win.position.set(Math.cos(a) * 3.15, 16.4, Math.sin(a) * 3.15);
    win.lookAt(0, 16.4, 0);
    tower.add(win);
  }
  scene.add(tower);

  // T27 — replace the visible legacy lap landmark, not a second object
  // stacked on top of it. The mapped planet courses keep their own scenery.
  const landmarkFallback=[...tower.children];
  let landmarkModel:THREE.Mesh|null=null;
  let landmarkStarted=false,landmarkFailed=false;
  let landmarkTints:Uint8Array|null=null;
  const landmarkPalette=new Map<string,number>([["stone",1],["stone_dark",2],["roof",3],["glass",4],["beacon",5]]);
  const landmarkLoader=new GLTFLoader();
  function applyLandmark(fallback=false){
    for(const part of landmarkFallback)part.visible=fallback||!landmarkModel;
    if(landmarkModel)landmarkModel.visible=!fallback;
  }
  function tintLandmark(look:RaceScenery){
    if(!landmarkModel||!landmarkTints)return;
    const colors=landmarkModel.geometry.getAttribute("color");
    const palette=[new THREE.Color(0xffffff),new THREE.Color(look.tower[0]),new THREE.Color(look.tower[0]).multiplyScalar(.72),
      new THREE.Color(look.tower[1]),new THREE.Color(0xe4a322),new THREE.Color(0xffe9b0)];
    for(let i=0;i<landmarkTints.length;i++){
      const kind=landmarkTints[i];if(!kind)continue;
      const c=palette[kind];colors.setXYZ(i,c.r,c.g,c.b);
    }
    colors.needsUpdate=true;
  }
  function ensureLandmark(){
    if(landmarkStarted||!tower.visible||disposed)return;
    landmarkStarted=true;
    void landmarkLoader.loadAsync(libraryUrl("race_landmark/island_keep.glb")).then(gltf=>{
      if(disposed){disposeRaw(gltf.scene);return;}
      const sourceColors=new Map<string,THREE.Color>();
      gltf.scene.traverse(obj=>{
        const part=obj as THREE.Mesh;
        if(!part.isMesh)return;
        for(const m of Array.isArray(part.material)?part.material:[part.material]){
          const standard=m as THREE.MeshStandardMaterial;
          if(landmarkPalette.has(m.name)&&standard.color)sourceColors.set(m.name,standard.color.clone());
        }
      });
      const model:THREE.Mesh=bakeOwned(gltf.scene,23.3,"y");
      // Vertex colours keep all stone/roof detail in a single lit draw.
      // Group the original emissive windows and beacon into one more draw.
      const g=model.geometry,color=g.getAttribute("color");
      const kinds=new Uint8Array(color.count);
      const lit:number[]=[],glow:number[]=[];
      for(let i=0;i<color.count;i++){
        for(const [name,c] of sourceColors){
          if(Math.abs(color.getX(i)-c.r)<1e-5&&Math.abs(color.getY(i)-c.g)<1e-5&&Math.abs(color.getZ(i)-c.b)<1e-5){
            kinds[i]=landmarkPalette.get(name)!;break;
          }
        }
      }
      for(let i=0;i<color.count;i+=3)(kinds[i]>=4?glow:lit).push(i,i+1,i+2);
      if(glow.length){
        const luminous=new THREE.MeshBasicMaterial({vertexColors:true,side:THREE.DoubleSide});
        const base=model.material as THREE.Material;
        model.material=[base,luminous];
        g.setIndex([...lit,...glow]);g.clearGroups();
        if(lit.length)g.addGroup(0,lit.length,0);
        g.addGroup(lit.length,glow.length,1);
      }
      model.position.y=4;
      model.name="T27-island-keep";
      permanent.collect(model);
      tower.add(model);
      landmarkModel=model;landmarkTints=kinds;
      tintLandmark(scenery);applyLandmark();
    }).catch(()=>{if(!disposed){landmarkFailed=true;applyLandmark(true);}});
  }
  function landmarkStatus(){
    return {loaded:!!landmarkModel,failed:landmarkFailed,settled:!!landmarkModel||landmarkFailed,
      visible:tower.visible,fallback:landmarkFallback.every(p=>p.visible),anchor:tower.position.toArray()};
  }
  function auditLandmark():HazardAudit{
    if(disposed||!landmarkModel||!tower.visible)throw Error("T27 landmark not visible");
    const savedPos=camera.position.clone(),savedQuat=camera.quaternion.clone();
    const savedSky=raceSky.position.clone(),savedGold=goldSun.position.clone(),savedRose=roseSun.position.clone();
    const capture=()=>{
      renderer.render(scene,camera);
      return {image:canvas.toDataURL("image/png"),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    };
    try{
      camera.position.set(31,19,40);camera.lookAt(0,15,0);
      raceSky.position.copy(camera.position);
      goldSun.position.copy(skySunAt(camera.position,"gold"));roseSun.position.copy(skySunAt(camera.position,"rose"));
      applyLandmark(true);const before=capture();
      applyLandmark();const after=capture();
      camera.updateMatrixWorld(true);
      const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const visible=landmarkModel.visible&&frustum.intersectsObject(landmarkModel)?1:0;
      return {kind:"landmark",visible,before:before.image,after:after.image,beforeCalls:before.calls,afterCalls:after.calls,
        beforeTriangles:before.triangles,afterTriangles:after.triangles};
    }finally{
      applyLandmark();camera.position.copy(savedPos);camera.quaternion.copy(savedQuat);
      raceSky.position.copy(savedSky);goldSun.position.copy(savedGold);roseSun.position.copy(savedRose);
      renderer.render(scene,camera);
    }
  }


  // Race scenery per planet (race-scenery.ts, sheets in art/race-kits): sky, light,
  // the plane round the island, the island and tower, the road, the props.
  let scenery: RaceScenery = raceSceneryFor(undefined);
  let lookKey: string | null = null;
  let sceneSeed = 0;
  let sceneryPlanet: string | undefined;
  const material = (m: THREE.Material) => m as THREE.MeshStandardMaterial;
  function applyScenery(next: RaceScenery) {
    scenery = next;
    paintSky(next.sky[0], next.sky[1], next.sky[2]);
    (scene.background as THREE.Color).set(next.sky[1]);
    (scene.fog as THREE.Fog).color.set(next.fog);
    hemi.color.set(next.hemi[0]);
    hemi.groundColor.set(next.hemi[1]);
    const light = raceLighting(next.id);
    hemi.intensity = light.ambient;
    sun.color.set(light.gold?.color ?? next.sun);
    sun.intensity = light.gold?.intensity ?? 1.45;
    const sea = material(water.material as THREE.Material);
    sea.color.set(next.water);
    const dryBasin = next.id === "ioki";
    sea.roughness = dryBasin ? 1 : .48;
    sea.metalness = dryBasin ? 0 : .08;
    (scene.fog as THREE.Fog).near = dryBasin ? 34 : 70;
    (scene.fog as THREE.Fog).far = dryBasin ? 160 : 280;
    sea.emissive.set(next.waterGlow);
    sea.emissiveIntensity = next.waterGlow ? 0.65 : 0;
    material(shoal.material as THREE.Material).color.set(next.ground);
    material(island.material as THREE.Material).color.set(next.island);
    material(grass.material as THREE.Material).color.set(next.grass);
    stone.color.set(next.tower[0]);
    roofMat.color.set(next.tower[1]);
    tintLandmark(next);
    const lava = next.id === "lava";
    goldSun.visible = !lava && next.id !== "pearce" && !dryBasin;
    coral.color.set(light.rose.color);
    coral.intensity = light.rose.intensity;
    roseSun.scale.setScalar(skySunScale("rose") * light.size / RACE_SUNS.rose.size);
    roseSun.material.color.set(light.disc);
    if (lava) roseSun.material.color.multiply(new THREE.Color(0xff5a2a));
  }
  function ensureScenery(race: Race) {
    const key = (race.planet || "") + ":" + race.seed;
    if (key === lookKey) return;
    lookKey = key;
    sceneSeed = race.seed;
    sceneryPlanet = race.planet;
    applyScenery(raceSceneryFor(race.planet));
    trackRef.current = null; // rebuild road and props in the planet's look
  }

  // Simple-geometry props until Dr Arena's GLB stand in the same spots.
  const propMats = new Map<string, THREE.Material>();
  const propMat = (color: number, glow = 0, basic = false) => {
    const key = color + ":" + glow + ":" + basic;
    let m = propMats.get(key);
    if (!m) {
      m = basic
        ? new THREE.MeshBasicMaterial({ color })
        : new THREE.MeshStandardMaterial({ color, roughness: 0.82, emissive: glow, emissiveIntensity: glow ? 0.18 : 0 });
      propMats.set(key, m);
      permanent.material(m);
    }
    return m;
  };
  const propGeo = {
    shelf: new THREE.CylinderGeometry(1.3, 1.75, 2.8, 7),
    trunk: new THREE.CylinderGeometry(0.16, 0.28, 3.1, 5),
    crown: new THREE.SphereGeometry(1.05, 6, 4),
    rock: new THREE.DodecahedronGeometry(1.1, 0),
    buoy: new THREE.CylinderGeometry(0.55, 0.7, 1.6, 8),
    cap: new THREE.ConeGeometry(0.45, 0.9, 8),
    pyramid: new THREE.ConeGeometry(4.2, 5, 4),
    obelisk: new THREE.CylinderGeometry(0.32, 0.75, 7, 4),
    tip: new THREE.ConeGeometry(0.42, 1, 4),
    stem: new THREE.CylinderGeometry(0.34, 0.4, 3.2, 7),
    arm: new THREE.CylinderGeometry(0.22, 0.22, 1.3, 6),
    mound: new THREE.SphereGeometry(2.6, 9, 5),
    spire: new THREE.ConeGeometry(1.1, 6, 5),
    crack: new THREE.TorusGeometry(1.15, 0.12, 4, 10),
    vent: new THREE.CylinderGeometry(1.2, 2, 1.3, 7),
    flame: new THREE.ConeGeometry(0.55, 2.4, 6),
    branch: new THREE.CylinderGeometry(0.08, 0.14, 1.8, 4),
    pine: new THREE.ConeGeometry(1.6, 2.6, 7),
    crystal: new THREE.ConeGeometry(0.45, 3, 6),
  };
  const GROUND_Y = 1.05;
  function buildProp(prop: SceneryProp): THREE.Object3D {
    const spec = scenery.props.find((p) => p.kind === prop.kind) ?? scenery.props[0];
    const mat = propMat(spec.color, spec.glow ?? 0);
    const g = new THREE.Group();
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1) => {
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, y, z);
      mesh.scale.set(sx, sy, sz);
      g.add(mesh);
      return mesh;
    };
    switch (prop.kind) {
      case "mesa":
        add(propGeo.shelf, mat, 0, 1.4, 0);
        add(propGeo.shelf, propMat(0xc76a37), 0, 2.94, 0, .88, .12, .88);
        add(propGeo.shelf, mat, 0, 3.72, 0, .68, .45, .68);
        break;
      case "relay":
        add(propGeo.obelisk, mat, 0, 3.5, 0);
        add(propGeo.buoy, propMat(0xffaf30, 0xff6000), 0, 6.6, 0, .85, .34, .85);
        add(propGeo.arm, mat, 0, 7.2, 0, .45, .8, .45);
        break;
      case "oak":
        add(propGeo.trunk, propMat(0x644a35), 0, 1.55, 0, 1.4, 1, 1.4);
        add(propGeo.crown, mat, 0, 3.35, 0, 1.7, 1.5, 1.6);
        add(propGeo.crown, propMat(0x589442), .94, 3.14, .45, 1.2, 1, 1.1);
        break;
      case "palm":
        add(propGeo.trunk, propMat(0x6b4a32), 0, 1.55, 0);
        add(propGeo.crown, mat, 0, 3.3, 0, 1.3, 0.42, 1.3);
        break;
      case "rock":
        add(propGeo.rock, mat, 0, 0.5, 0, 1, 0.75, 1);
        break;
      case "buoy":
        add(propGeo.buoy, mat, 0, 0.8, 0);
        add(propGeo.cap, propMat(0xf4efe4), 0, 2, 0);
        break;
      case "pyramid":
        add(propGeo.pyramid, mat, 0, 2.5, 0).rotation.y = Math.PI / 4;
        break;
      case "obelisk":
        add(propGeo.obelisk, mat, 0, 3.5, 0);
        add(propGeo.tip, propMat(0xe4b03a, 0x6a4a10), 0, 7.5, 0);
        break;
      case "cactus": {
        add(propGeo.stem, mat, 0, 1.6, 0);
        add(propGeo.arm, mat, 0.55, 1.9, 0).rotation.z = Math.PI / 2.6;
        add(propGeo.arm, mat, -0.5, 2.3, 0).rotation.z = -Math.PI / 2.6;
        break;
      }
      case "dune":
        add(propGeo.mound, mat, 0, 0, 0, 1.4, 0.32, 1);
        break;
      case "spire":
        add(propGeo.spire, mat, 0, 3, 0);
        add(propGeo.crack, propMat(spec.glow ?? 0xff5a14, 0, true), 0, 0.2, 0).rotation.x = Math.PI / 2;
        break;
      case "vent":
        add(propGeo.vent, mat, 0, 0.65, 0);
        add(propGeo.flame, propMat(0xff8a2a, 0, true), 0, 2.4, 0);
        add(propGeo.flame, propMat(0xffd24a, 0, true), 0, 2.1, 0, 0.55, 0.7, 0.55);
        break;
      case "deadtree":
        add(propGeo.trunk, mat, 0, 1.55, 0, 0.8, 1, 0.8);
        add(propGeo.branch, mat, 0.5, 2.8, 0).rotation.z = -0.8;
        add(propGeo.branch, mat, -0.45, 2.4, 0.2).rotation.z = 0.9;
        break;
      case "pine":
        add(propGeo.trunk, propMat(0x4a3424), 0, 0.8, 0, 0.8, 0.5, 0.8);
        add(propGeo.pine, mat, 0, 2.2, 0);
        add(propGeo.pine, mat, 0, 3.4, 0, 0.75, 0.85, 0.75);
        add(propGeo.pine, propMat(0xf6fbff), 0, 4.4, 0, 0.45, 0.6, 0.45);
        break;
      case "crystal":
        add(propGeo.crystal, mat, 0, 1.5, 0);
        add(propGeo.crystal, mat, 0.6, 1, 0.2, 0.7, 0.66, 0.7).rotation.z = -0.35;
        add(propGeo.crystal, mat, -0.5, 0.9, -0.2, 0.6, 0.6, 0.6).rotation.z = 0.4;
        break;
      case "snow":
        add(propGeo.mound, mat, 0, 0, 0, 0.75, 0.38, 0.6);
        break;
    }
    g.position.set(prop.x, GROUND_Y, prop.z);
    g.rotation.y = prop.turn;
    g.scale.setScalar(prop.scale);
    return g;
  }

  // A checkered banner for the finish arch.
  const checker = (() => {
    const board = document.createElement("canvas");
    board.width = 64;
    board.height = 8;
    const ctx = board.getContext("2d");
    if (ctx) for (let x = 0; x < 16; x++) for (let y = 0; y < 2; y++) {
      ctx.fillStyle = (x + y) % 2 ? "#111111" : "#f4f4f4";
      ctx.fillRect(x * 4, y * 4, 4, 4);
    }
    const tex = new THREE.CanvasTexture(board);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.magFilter = THREE.NearestFilter;
    return tex;
  })();

  const trackRef = { current: null as Track | null };
  let decor: THREE.Group | null = null;
  let decorPlanFiles: string[] = [];
  let variantPlanFiles: string[] = [];
  let shorePlanFiles: string[] = [];
  function raceShoreStatus() {
    const models:{file:string;triangles:number;at:number[]}[]=[];
    decor?.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh&&m.userData.raceShoreFile)models.push({file:m.userData.raceShoreFile,triangles:m.geometry.getAttribute("position").count/3,at:m.position.toArray()});});
    return {planned:shorePlanFiles.slice(),models};
  }
  function raceDecorStatus() {
    const models:{file:string;triangles:number;at:number[]}[]=[];
    decor?.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh&&m.userData.raceDecorFile)models.push({file:m.userData.raceDecorFile,triangles:m.geometry.getAttribute("position").count/3,at:m.position.toArray()});});
    const variants:{file:string;triangles:number;at:number[]}[]=[];
    decor?.traverse(o=>{const m=o as THREE.Mesh;if(m.isMesh&&m.userData.raceVariantFile)variants.push({file:m.userData.raceVariantFile,triangles:m.geometry.getAttribute("position").count/3,at:m.position.toArray()});});
    const gate = decor?.children.find(child => child.userData.steepGateFallback);
    const gateFallback = gate ? {
      ...gate.userData.steepGateFallback,
      visible: !!decor?.visible && gate.visible,
      boxes: gate.children.flatMap(child => {
        const mesh = child as THREE.Mesh;
        return mesh.isMesh && mesh.visible && mesh.geometry.type === "BoxGeometry"
          ? [mesh.geometry.getAttribute("position").count] : [];
      }),
    } : null;
    return {planned:decorPlanFiles.slice(),models,variantPlanned:variantPlanFiles.slice(),variants,gateFallback};
  }
  const roadMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84 });
  let road: THREE.Mesh | null = null;
  let curb: THREE.Mesh | null = null;
  const asphalt = new THREE.Color(0x3a414b);
  const sand = new THREE.Color(0xe6d3a3);
  const curbCoral = new THREE.Color(0xe25b3a);

  // Decode only the active tile; its raw GLB is retired immediately.
  // The cache contains small numeric palettes/proportions, not scene meshes.
  const trackSkins = new Map<string, TrackSkin>();
  const trackSkinRequests = new Set<string>();
  let activeTrackSkinFile = "";
  let trackSkinDirty = false;
  function requestTrackSkin(file: string) {
    if (file !== activeTrackSkinFile) {
      activeTrackSkinFile = file;
      trackSkinDirty = true;
    }
    if (trackSkinRequests.has(file) || disposed) return;
    trackSkinRequests.add(file);
    const trackPieceUrl = propUrl(file);
    if (!trackPieceUrl) return;
    void new GLTFLoader().loadAsync(trackPieceUrl).then((gltf) => {
      try {
      if (disposed) return;
      let piece: THREE.Mesh | null = null;
      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!piece && mesh.isMesh && mesh.geometry?.getAttribute("color")) piece = mesh;
      });
      const found = piece as THREE.Mesh | null;
      if (!found) return;
      const position = found.geometry.getAttribute("position");
      const tint = found.geometry.getAttribute("color");
      const xyz = new Float32Array(position.count * 3);
      const rgb = new Float32Array(position.count * 3);
      let peak = 0;
      for (let i = 0; i < position.count; i++) {
        xyz.set([position.getX(i), position.getY(i), position.getZ(i)], i * 3);
        rgb.set([tint.getX(i), tint.getY(i), tint.getZ(i)], i * 3);
        peak = Math.max(peak, rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]);
      }
      if (peak > 1.5) for (let i = 0; i < rgb.length; i++) rgb[i] /= 255; // bytes not normalised by the loader
      const read = readTrackSkin(xyz, rgb, 3);
      // The piece was painted for the screen (its preview shows dark asphalt), so
      // its colours are sRGB; the vertex colours of the road are linear.
      const linear = (c: Rgb): Rgb => {
        const out = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
        return [out.r, out.g, out.b];
      };
      trackSkins.set(file, { ...read, surface: linear(read.surface), kerb: linear(read.kerb), line: read.line ? linear(read.line) : null });
      if (activeTrackSkinFile === file) trackSkinDirty = true; // only the road geometry needs the new skin
      } finally { disposeRaw(gltf.scene); }
    }).catch((err) => console.warn("BCM track piece skipped", trackPieceUrl, err));
  }

  const karts: Kart[] = [];
  const vehicleTemplates: Array<{ running: THREE.Object3D; rest: THREE.Object3D | null; wreck: THREE.Object3D | null; mass: number }> = [];
  let fleetSettled = false, fleetAssigned = false;
  const RACE_SHIP_FORMS = raceShipOrder(raceCatalogue, grid?.seed ?? 1);
  const fleetSize = Math.min(grid?.cars.length ?? RACE_SHIP_FORMS.length, RACE_SHIP_FORMS.length);
  let fleetOrder: number[] = [];
  // No placeholder cars are added to the scene while assets load. A bounded wait
  // also makes total GLB failure an explicit playable fallback, not an infinite gate.
  let stopFleetLoad = () => {};
  const fleetDeadline = setTimeout(() => { fleetSettled = true; stopFleetLoad(); }, 45000);
  const vehicleLoader = new GLTFLoader();
  void (async () => {
    const shape = async (file: string, nose: string, length: number) => {
      const gltf = await vehicleLoader.loadAsync(shipUrl(file));
      if (disposed || fleetSettled) { disposeRaw(gltf.scene); throw new Error("race fleet closed"); }
      aimNose(gltf.scene, nose);
      const mesh = bakeOwned(gltf.scene, length, "xz");
      mesh.castShadow = false;
      mesh.receiveShadow = false;
      permanent.collect(mesh); // partial fleet templates also survive until teardown
      return mesh;
    };
    const loadForm = async (form: typeof RACE_SHIP_FORMS[number]) => {
      try {
        const running = await shape(form.running, form.nose, form.length);
        // A missing rest model is not a reason to lose the ship. The derby leaves the ship's own wreck
        // on the road (owner 29.11.2026); a missing one is no reason to lose it either.
        const [rest, wreck] = await Promise.all([
          form.rest !== form.running ? shape(form.rest, form.nose, form.length).catch(() => null) : null,
          form.wreckFile ? shape(form.wreckFile, form.nose, form.length).catch(() => null) : null,
        ]);
        // Baked resources are registered immediately, including partial loads.
        return { running, rest, wreck, mass:derbyMass(form.length) };
      } catch (err) {
        if (!disposed && !fleetSettled) console.warn("BCM race ship skipped", form.running, err);
        throw err;
      }
    };
    let next = 0;
    while (!disposed && !fleetSettled && next < RACE_SHIP_FORMS.length && vehicleTemplates.length < fleetSize) {
      const offset = vehicleTemplates.length;
      const end = next + fleetSize - offset;
      const fleetLoad = loadInOrder(RACE_SHIP_FORMS.slice(next, end), loadForm, {
        onItem(done) {
          if (disposed || fleetSettled) return;
          vehicleTemplates.length = offset;
          vehicleTemplates.push(...done);
        },
      });
      stopFleetLoad = fleetLoad.stop;
      await fleetLoad.finished;
      next = end;
    }
    clearTimeout(fleetDeadline);
    fleetSettled = true;
  })();
  // Owner 29.11.2026: "корабли-то должны ломаться". Each hit dents the ship where it landed; as the hull runs low
  // (below 70, 45, 20) a piece tears off there and stays on the road.
  const pieces: Piece[] = [];
  // One reusable line buffer for the entire field. Motion follows race time,
  // so a pause freezes the sparks along with the ships.
  const sparkCount = 18;
  const sparks = new THREE.BufferAttribute(new Float32Array(4*sparkCount*6),3);
  const sparkGeo = new THREE.BufferGeometry();
  sparkGeo.setAttribute("position",sparks);
  const sparkLight = new THREE.LineBasicMaterial({color:0xffdb70,transparent:true,depthWrite:false});
  const spray = new THREE.LineSegments(sparkGeo,sparkLight);
  spray.frustumCulled=false;
  spray.visible=false;
  scene.add(spray);
  // Derby arena objects (rebuilt when the race lays out a new arena).
  let arenaFor: unknown = null;
  const arenaObjects: THREE.Object3D[] = [];
  const hulkStandIn = new THREE.BoxGeometry(1, 1, 1);
  const hulkMat = new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.9 });
  // A ramp: a wedge rising toward the far end (1 x 1 x 1, scaled per ramp; the high end at -z, the way cars go).
  const rampGeo = (() => {
    const g = new THREE.BufferGeometry();
    const v = [-0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 1.1, -0.5, -0.5, 0, 0.5, 0.5, 1.1, -0.5, -0.5, 1.1, -0.5,
      -0.5, 0, -0.5, 0.5, 1.1, -0.5, 0.5, 0, -0.5, -0.5, 0, -0.5, -0.5, 1.1, -0.5, 0.5, 1.1, -0.5];
    g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
    g.computeVertexNormals();
    return g;
  })();
  const rampMat = new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.7, side: THREE.DoubleSide });
  const pieceMats: THREE.Material[] = [];
  // Six steps (owner 30.11.2026: the three of 0.16.62 were too few to see the ship go to pieces).
  const TEAR_AT = [85, 70, 55, 40, 25, 10];
  const hitPoint = (mesh: THREE.Mesh, dir: { x: number; z: number }) => {
    const box = mesh.geometry.boundingBox!;
    const c = box.getCenter(new THREE.Vector3());
    const half = box.getSize(new THREE.Vector3()).multiplyScalar(0.5);
    return { at: { x: c.x + dir.x * half.x, y: box.min.y + half.y * 1.1, z: c.z + dir.z * half.z }, centre: { x: c.x, y: c.y, z: c.z }, size: Math.max(half.x, half.z) * 2 };
  };
  function showImpact(kart: Kart, hit: { x: number; z: number; power: number }, n: number) {
    for (const mesh of kart.meshes || []) {
      const p = hitPoint(mesh, hit);
      const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const radius = p.size * (0.3 + Math.min(0.3, hit.power / 120));
      dent(pos.array as Float32Array, p.at, radius, Math.min(p.size * 0.22, hit.power * 0.008 * p.size), p.centre, n + 1);
      pos.needsUpdate = true;
      // The paint around it blackened and scraped: a mark you can see from the chase camera.
      const col = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (col) { scorch(col.array as Float32Array, pos.array as Float32Array, p.at, radius * 1.15, n + 1); col.needsUpdate = true; }
      mesh.geometry.computeVertexNormals();
    }
  }
  function tearPiece(kart: Kart, hit: { x: number; z: number; power: number }) {
    for (const mesh of kart.meshes || []) {
      const p = hitPoint(mesh, hit);
      const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      const col = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
      const piece = tearOff(pos.array as Float32Array, col ? (col.array as Float32Array) : null, p.at, p.size * 0.2);
      pos.needsUpdate = true;
      mesh.geometry.computeVertexNormals();
      // Only the form on screen throws its piece into the world.
      if (!mesh.parent || !mesh.parent.visible || piece.positions.length < 9) continue;
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(piece.positions, 3));
      if (piece.colors) geo.setAttribute("color", new THREE.BufferAttribute(piece.colors, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({ vertexColors: Boolean(piece.colors), color: 0x8a8a8a, roughness: 0.8, flatShading: true, side: THREE.DoubleSide });
      pieceMats.push(mat);
      const m = new THREE.Mesh(geo, mat);
      mesh.updateMatrixWorld(true);
      m.applyMatrix4(mesh.matrixWorld);
      scene.add(m);
      const out = new THREE.Vector3(hit.x, 0, hit.z).applyQuaternion(kart.group.quaternion).multiplyScalar(4 + Math.random() * 3);
      pieces.push({ mesh: m, vel: out.add(new THREE.Vector3(0, 4 + Math.random() * 3, 0)), spin: new THREE.Vector3(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), resting: false });
      while (pieces.length > 40) {
        const old = pieces.shift()!;
        retire(old.mesh);
        const index=pieceMats.indexOf(old.mesh.material as THREE.Material);
        if(index>=0)pieceMats.splice(index,1);
      }
    }
  }
  function mend(kart: Kart) {
    for (const mesh of kart.meshes || []) {
      const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
      (pos.array as Float32Array).set(mesh.userData.whole as Float32Array);
      pos.needsUpdate = true;
      const col = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
      if (col && mesh.userData.paint) { (col.array as Float32Array).set(mesh.userData.paint as Float32Array); col.needsUpdate = true; }
      mesh.geometry.computeVertexNormals();
    }
    kart.seen = 0;
    kart.torn = 0;
  }
  function makeModelKart(index: number, color: number): Kart | null {
    const template = vehicleTemplates[index % vehicleTemplates.length];
    if (!template) return null;
    const shell = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0,
      roughness: 0.45,
    });
    const group = new THREE.Group();
    const meshes: THREE.Mesh[] = [];
    const dress = (source: THREE.Object3D) => {
      const model = source.clone();
      model.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        // Its own geometry (a dent must not show on every ship of the same make), and the whole shape kept
        // to mend it when the race starts again.
        mesh.geometry = mesh.geometry.clone();
        mesh.geometry.computeBoundingBox();
        mesh.userData.whole = (mesh.geometry.getAttribute("position").array as Float32Array).slice();
        const paint = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
        const tint = new THREE.Color(0xffffff).lerp(new THREE.Color(color), 0.62);
        // Preserve the old material tint exactly as vertex RGB multiplication.
        // Geometry is per ship for damage; the baked material is shared.
        if (paint) {
          for(let i=0;i<paint.count;i++)paint.setXYZ(i,paint.getX(i)*tint.r,paint.getY(i)*tint.g,paint.getZ(i)*tint.b);
          paint.needsUpdate = true;
          mesh.userData.paint = (paint.array as Float32Array).slice();
        }
        meshes.push(mesh);
        mesh.material = bakedMaterial!;
      });
      model.position.y = 0.08;
      return model;
    };
    const running = dress(template.running);
    const rest = template.rest ? dress(template.rest) : undefined;
    // On the grid the engine is off.
    if (rest) running.visible = false;
    const glowDisc = new THREE.Mesh(new THREE.CircleGeometry(1.15, 14), shell);
    glowDisc.rotation.x = -Math.PI / 2;
    glowDisc.position.y = 0.04;
    group.add(running, glowDisc);
    if (rest) group.add(rest);
    let wreck: THREE.Object3D | undefined;
    if (template.wreck) {
      wreck = template.wreck.clone();
      wreck.position.y = 0.08;
      wreck.visible = false;
      group.add(wreck);
    }
    return { group, wheels: [], shell, running, rest, engineHold: 0, wreck, meshes, seen: 0, torn: 0 };
  }
  // Ghost shares the baked ship geometry and uses a single translucent material.
  let ghostGroup:THREE.Object3D|null=null;
  const ghostMaterial=new THREE.MeshBasicMaterial({color:0x69d9ee,transparent:true,opacity:.32,depthWrite:false});
  permanent.material(ghostMaterial);
  const boxMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.15, 1.15, 1.15),
    new THREE.MeshStandardMaterial({
      color: 0xe4a322,
      emissive: 0xe4a322,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
  );
  const boxes: THREE.Mesh[] = [];
  const slickGeo = new THREE.CircleGeometry(3.1, 16);
  const slickMat = new THREE.MeshBasicMaterial({ color: 0x1a2428, transparent: true, opacity: 0.72 });
  const slicks: THREE.Mesh[] = [];
  const trapGeo = new THREE.ConeGeometry(0.72, 0.85, 5);
  const trapMat = new THREE.MeshStandardMaterial({ color: 0xc47a32, roughness: 0.55 });
  const trapMeshes: THREE.Mesh[] = [];
  const mobGeo = new THREE.SphereGeometry(0.82, 10, 8);
  const mobMat = new THREE.MeshStandardMaterial({ color: 0xe6c15a, emissive: 0x6a4010, emissiveIntensity: 0.4 });
  const mobMeshes: THREE.Mesh[] = [];
  const pitGeo = new THREE.BoxGeometry(1, 0.18, 1);
  const pitMat = new THREE.MeshBasicMaterial({ color: 0x37d67a, transparent: true, opacity: 0.82 });
  const pitMesh = new THREE.Mesh(pitGeo, pitMat);
  scene.add(pitMesh);
  const hazardColor = (planet?: string) => {
    if (planet === "fable" || planet === "akenat") return { trap: 0xff5a2a, mob: 0xffd27a };
    if (planet === "opus") return { trap: 0x9fd7ff, mob: 0xe7f6ff };
    if (planet === "first") return { trap: 0xc47a32, mob: 0xe6c15a };
    return { trap: 0x3d7a88, mob: 0xd4573a };
  };
  // ARENA-WIRE-2 T26: replace only the geometry/material of each existing gameplay marker.
  // One baked mesh per kind, shared across the race; retain the primitive until the GLB is ready.
  const hazardKinds = [
    { kind: "boost_box", meshes: boxes, geometry: boxMesh.geometry, material: boxMesh.material, width: 1.15, height: 1.15 },
    { kind: "hazard_trap", meshes: trapMeshes, geometry: trapGeo, material: trapMat, width: 1.44, height: 0.85 },
    { kind: "hazard_mob", meshes: mobMeshes, geometry: mobGeo, material: mobMat, width: 1.64, height: 1.64 },
  ];
  const hazardModels = new Map<string, THREE.Mesh>();
  const hazardFailures = new Set<string>();
  let hazardFamily = "";
  let hazardGeneration = 0;
  function applyHazardModels(fallback = false) {
    for (const spec of hazardKinds) {
      const model = fallback ? undefined : hazardModels.get(spec.kind);
      for (const mesh of spec.meshes) {
        mesh.geometry = model?.geometry ?? spec.geometry;
        mesh.material = model?.material ?? spec.material;
      }
    }
  }
  function ensureHazards(planet?: string) {
    const family = planet === "fable" || planet === "akenat" ? "fable_akenat" : planet === "opus" ? "opus" : planet === "first" ? "first" : "other";
    if (family === hazardFamily) return;
    hazardFamily = family;
    const generation = ++hazardGeneration;
    applyHazardModels(true);
    for (const model of hazardModels.values()) {
      permanent.geometries.delete(model.geometry);
      retire(model);
    }
    hazardModels.clear();
    hazardFailures.clear();
    const loader = new GLTFLoader();
    for (const spec of hazardKinds) {
      void loader.loadAsync(libraryUrl("race_hazards/" + family + "/" + spec.kind + ".glb")).then(gltf => {
        if (disposed || generation !== hazardGeneration) { disposeRaw(gltf.scene); return; }
        const model = bakeOwned(gltf.scene, spec.width, "xz");
        const geo = model.geometry;
        geo.computeBoundingBox();
        const box = geo.boundingBox!;
        const height = box.max.y - box.min.y;
        if (!Number.isFinite(height) || height < 0.001) {
          retire(model);
          throw Error("empty T26 bounds");
        }
        // The original primitive is centered on the same simulation anchor.
        geo.translate(0, -box.min.y, 0);
        geo.scale(1, spec.height / height, 1);
        geo.translate(0, -spec.height / 2, 0);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        permanent.collect(model);
        hazardModels.set(spec.kind, model);
        applyHazardModels();
      }).catch(() => {
        if (!disposed && generation === hazardGeneration) hazardFailures.add(spec.kind);
      });
    }
  }
  function hazardStatus(): HazardStatus {
    return { family: hazardFamily, loaded: hazardModels.size, failed: hazardFailures.size,
      settled: hazardModels.size + hazardFailures.size, counts: hazardKinds.map(spec=>spec.meshes.filter(mesh=>mesh.visible).length) };
  }
  function auditHazards(): HazardAudit[] {
    if (disposed || hazardModels.size !== hazardKinds.length) throw Error("T26 assets not ready");
    const savedPos = camera.position.clone(), savedQuat = camera.quaternion.clone();
    const savedSky = raceSky.position.clone(), savedGold = goldSun.position.clone(), savedRose = roseSun.position.clone();
    const capture = () => {
      renderer.render(scene, camera);
      return { image: canvas.toDataURL("image/png"), calls: renderer.info.render.calls, triangles: renderer.info.render.triangles };
    };
    try {
      return hazardKinds.map(spec=>{
        const visible = spec.meshes.filter(mesh=>mesh.visible);
        const focus = visible[0];
        if (!focus) throw Error("no visible " + spec.kind);
        camera.position.copy(focus.position).add(new THREE.Vector3(2.2, 1.8, 3.0));
        camera.lookAt(focus.position);
        raceSky.position.copy(camera.position);
        goldSun.position.copy(skySunAt(camera.position, "gold"));
        roseSun.position.copy(skySunAt(camera.position, "rose"));
        applyHazardModels(true);
        const before = capture();
        applyHazardModels();
        const after = capture();
        return { kind: spec.kind, visible: visible.length, before: before.image, after: after.image,
          beforeCalls: before.calls, afterCalls: after.calls, beforeTriangles: before.triangles, afterTriangles: after.triangles };
      });
    } finally {
      applyHazardModels();
      camera.position.copy(savedPos); camera.quaternion.copy(savedQuat);
      raceSky.position.copy(savedSky); goldSun.position.copy(savedGold); roseSun.position.copy(savedRose);
      renderer.render(scene, camera);
    }
  }
  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lookS = new THREE.Vector3(0, 8, 0);
  // Leaving the gate orbit the camera cuts straight to the chase view: easing over
  // 100+ m from the orbit flew it through the arch beam, a dark "wall" for ~0.6 s.
  let cutToChase = true;
  let sized = false;

  // Fable slalom: gates of light over the road (race.gates, sim.ts).
  let gatesFor: Race["gates"] | null = null;
  let gateGroup: THREE.Group | null = null;
  const gatePostGeo = new THREE.CylinderGeometry(0.22, 0.3, 4.2, 8);
  const gateBeamGeo = new THREE.BoxGeometry(1, 0.18, 0.18);
  const gateMat = new THREE.MeshBasicMaterial({ color: 0x7df9ff, transparent: true, opacity: 0.85 });
  const gateBeamMat = new THREE.MeshBasicMaterial({ color: 0xc89bff, transparent: true, opacity: 0.6 });
  // T28: two authored GLBs are baked into one draw call each. The old transparent
  // gate markers are available immediately and remain on load failure.
  const gateModels = new Map<GateKind, THREE.Mesh>();
  const gateFailures = new Set<GateKind>();
  let gateLoadStarted = false;
  const gateSpec = {
    post: { geometry: gatePostGeo, material: gateMat, size: new THREE.Vector3(.6, 4.2, .6) },
    beam: { geometry: gateBeamGeo, material: gateBeamMat, size: new THREE.Vector3(1, .18, .18) },
  };
  function gateMeshes(): THREE.Mesh[] {
    return (gateGroup?.children ?? []).filter((o): o is THREE.Mesh => (o as THREE.Mesh).isMesh);
  }
  function applyGateModels(fallback = false) {
    for (const mesh of gateMeshes()) {
      const kind = mesh.userData.gateKind as GateKind;
      const spec = gateSpec[kind];
      const model = fallback ? undefined : gateModels.get(kind);
      mesh.geometry = model?.geometry ?? spec.geometry;
      mesh.material = model?.material ?? spec.material;
    }
  }
  function ensureGateModels() {
    if (gateLoadStarted) return;
    gateLoadStarted = true;
    const loader = new GLTFLoader();
    for (const kind of ["post", "beam"] as const) {
      const spec = gateSpec[kind];
      void loader.loadAsync(libraryUrl("race_gates/gate_" + kind + ".glb")).then(gltf=>{
        if (disposed) { disposeRaw(gltf.scene); return; }
        const model: THREE.Mesh = bakeOwned(gltf.scene, kind === "post" ? 4.2 : 1, kind === "post" ? "y" : "xz");
        const geo = model.geometry;
        geo.computeBoundingBox();
        const bounds = geo.boundingBox!;
        const size = bounds.getSize(new THREE.Vector3());
        if ([size.x, size.y, size.z].some(v=>!Number.isFinite(v)||v<.001)) {
          retire(model);
          throw Error("invalid T28 geometry bounds");
        }
        // Both GLB and stand-in are centered on exactly the same anchor.
        const center = bounds.getCenter(new THREE.Vector3());
        geo.translate(-center.x,-center.y,-center.z);
        geo.scale(spec.size.x/size.x,spec.size.y/size.y,spec.size.z/size.z);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        // Energy gates stay unlit/translucent, with the baked GLB vertex colors.
        // A shared material per kind keeps the glow shapes in the same draw.
        model.material = new THREE.MeshBasicMaterial({vertexColors:true, transparent:true, opacity:spec.material.opacity});
        permanent.collect(model);
        gateModels.set(kind,model);
        applyGateModels();
      }).catch(()=>{if(!disposed)gateFailures.add(kind)});
    }
  }
  function gateStatus(): GateStatus {
    const poses = gateMeshes().map(mesh=>{
      const kind = mesh.userData.gateKind as GateKind;
      mesh.geometry.computeBoundingBox();
      const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3()).multiply(mesh.scale);
      return {kind,position:mesh.position.toArray(),rotation:[mesh.rotation.x,mesh.rotation.y,mesh.rotation.z],
        scale:mesh.scale.toArray(),size:size.toArray(),model:mesh.geometry===gateModels.get(kind)?.geometry};
    });
    return {loaded:gateModels.size,failed:gateFailures.size,settled:gateModels.size+gateFailures.size,poses};
  }
  function auditGates(): HazardAudit {
    if (disposed || gateModels.size!==2) throw Error("T28 assets not ready");
    const focus=gateMeshes().find(m=>m.userData.gateKind==="beam");
    if (!focus) throw Error("T28 no gate to compare");
    const savedPos=camera.position.clone(),savedQuat=camera.quaternion.clone();
    const savedSky=raceSky.position.clone(),savedGold=goldSun.position.clone(),savedRose=roseSun.position.clone();
    const capture=()=>{
      renderer.render(scene,camera);
      return {image:canvas.toDataURL("image/png"),calls:renderer.info.render.calls,triangles:renderer.info.render.triangles};
    };
    try {
      camera.position.copy(focus.position).add(new THREE.Vector3(0,2,10).applyAxisAngle(new THREE.Vector3(0,1,0),focus.rotation.y));
      camera.lookAt(focus.position.clone().add(new THREE.Vector3(0,-1.6,0)));
      raceSky.position.copy(camera.position);
      goldSun.position.copy(skySunAt(camera.position,"gold"));
      roseSun.position.copy(skySunAt(camera.position,"rose"));
      applyGateModels(true);
      const before=capture();
      applyGateModels();
      const after=capture();
      camera.updateMatrixWorld(true);
      const frustum=new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse));
      const visible=gateMeshes().filter(m=>m.visible&&frustum.intersectsObject(m)).length;
      return {kind:"gate",visible,before:before.image,after:after.image,beforeCalls:before.calls,afterCalls:after.calls,
        beforeTriangles:before.triangles,afterTriangles:after.triangles};
    } finally {
      applyGateModels();
      camera.position.copy(savedPos);camera.quaternion.copy(savedQuat);
      raceSky.position.copy(savedSky);goldSun.position.copy(savedGold);roseSun.position.copy(savedRose);
      renderer.render(scene,camera);
    }
  }
  function ensureGates(race: Race) {
    if (gatesFor === race.gates) return;
    gatesFor = race.gates;
    if (gateGroup) retire(gateGroup);
    gateGroup = null;
    if (!race.gates.length) return;
    gateGroup = new THREE.Group();
    gateGroup.name = "race-gates";
    for (const gate of race.gates) {
      const p = sampleAt(race.track, gate.s);
      const cx = p.x + p.nx * gate.lat;
      const cz = p.z + p.nz * gate.lat;
      for (const side of [-1, 1]) {
        const post = new THREE.Mesh(gatePostGeo, gateMat);
        post.userData.gateKind = "post";
        post.position.set(cx + p.nx * gate.half * side, gy(cx, cz) + 2.1, cz + p.nz * gate.half * side);
        gateGroup.add(post);
      }
      const beam = new THREE.Mesh(gateBeamGeo, gateBeamMat);
      beam.userData.gateKind = "beam";
      beam.scale.x = gate.half * 2 + 0.5;
      beam.position.set(cx, gy(cx, cz) + 4.2, cz);
      beam.rotation.y = Math.atan2(p.tx, p.tz) + Math.PI / 2;
      gateGroup.add(beam);
    }
    scene.add(gateGroup);
    applyGateModels();
    ensureGateModels();
  }

  function ensureTrack(track: Track) {
    const file = trackSkinFile(scenery.id, !!track.heightAt);
    requestTrackSkin(file);
    const trackSkin = trackSkins.get(file) ?? null;
    const roadOnly = trackRef.current === track && !!road && !!decor;
    if (roadOnly && !trackSkinDirty) return;
    trackSkinDirty = false;
    trackRef.current = track;
    landAt = track.heightAt || ((_x: number, _z: number) => 0);
    if (road) retire(road);
    if (curb) retire(curb);
    curb = null;
    const lin = (c: [number, number, number]): Rgb => {
      const out = new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);
      return [out.r, out.g, out.b];
    };
    // The coast, desert and ice keep the authored tile colours and markings.
    // On maps keep a neutral grey road; lava has no own authored tile yet.
    const roadLook = track.heightAt
      ? { surface: [0.2, 0.21, 0.23] as [number, number, number], kerb: [0.5, 0.49, 0.46] as [number, number, number], line: [0.95, 0.94, 0.88] as [number, number, number] }
      : scenery.road;
    const skin = trackSkin && (scenery.id === "lava" || scenery.id === "pearce" || scenery.id === "ioki" || track.heightAt)
      ? { ...trackSkin, surface: lin(roadLook.surface), kerb: lin(roadLook.kerb), line: trackSkin.line ? lin(roadLook.line) : null }
      : trackSkin;
    asphalt.setRGB(...roadLook.surface, THREE.SRGBColorSpace);
    curbCoral.setRGB(...roadLook.kerb, THREE.SRGBColorSpace);
    sand.set(scenery.ground);
    // The start line is its own checker strip under the arch (startLine below), not stripes in the vertex colours.
    if (skin) {
      const skinned = skinnedRoad(track, skin, ROAD_Y);
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(skinned.position, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(skinned.color, 3));
      geo.setIndex(skinned.index);
      geo.computeVertexNormals();
      road = new THREE.Mesh(geo, roadMat);
      road.receiveShadow = true;
      scene.add(road);
    } else {
      // Until the track piece is loaded (or if it is missing): the plain ribbon.
      road = new THREE.Mesh(
        ribbon(track, -track.halfWidth, track.halfWidth, ROAD_Y, () => asphalt),
        roadMat,
      );
      road.receiveShadow = true;
      curb = new THREE.Mesh(
        ribbon(track, track.halfWidth, track.halfWidth + 0.7, ROAD_Y + 0.05, (s) =>
          Math.floor(s / 5) % 2 === 0 ? curbCoral : sand,
        ),
        new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }),
      );
      scene.add(road, curb);
    }

    // Late road palette arrival must not destroy/reload the already mounted
    // props, arches, shoreline or map-stock generation.
    if (roadOnly) return;
    if (decor) retire(decor);
    decor = new THREE.Group();
    decor.name = "race-decor-" + scenery.id;
    const here = decor;
    decorPlanFiles=[];shorePlanFiles=[];variantPlanFiles=[];
    scene.add(decor);

    const start = track.samples[0];
    const gantry = new THREE.Group();
    gantry.name = "race-arch-" + scenery.id;
    // The finish arch in the planet's style: posts, beam, a checkered banner,
    // fire bowls on the lava planet.
    const thick = scenery.id === "coast" ? 0.45 : 0.9;
    const postGeo = new THREE.BoxGeometry(thick, 4.6, thick);
    const postMat = new THREE.MeshStandardMaterial({ color: scenery.arch.post, roughness: 0.5 });
    for (const sign of [-1, 1]) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(
        start.x + start.nx * (track.halfWidth + 0.4) * sign,
        gy(start.x, start.z) + 2.3,
        start.z + start.nz * (track.halfWidth + 0.4) * sign,
      );
      post.castShadow = true;
      gantry.add(post);
      if (scenery.arch.flame) {
        const fire = new THREE.Mesh(propGeo.flame, propMat(0xff8a2a, 0, true));
        fire.position.set(post.position.x, gy(start.x, start.z) + 5.6, post.position.z);
        gantry.add(fire);
      }
    }
    const beam = new THREE.Mesh(
      new THREE.BoxGeometry(track.halfWidth * 2 + 1.6, 0.38, 0.45),
      new THREE.MeshStandardMaterial({ color: scenery.arch.beam, roughness: 0.45 }),
    );
    beam.position.set(start.x, gy(start.x, start.z) + 4.6, start.z);
    beam.rotation.y = Math.atan2(start.tx, start.tz);
    gantry.add(beam);
    if (scenery.id !== "coast") {
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(track.halfWidth * 2, 0.7),
        new THREE.MeshBasicMaterial({ map: checker, side: THREE.DoubleSide }),
      );
      banner.position.set(start.x, gy(start.x, start.z) + 4.05, start.z);
      banner.rotation.y = archBannerYaw(start);
      banner.name="race-checker-banner";
      gantry.add(banner);
    }
    here.add(gantry);
    {
      // Owner 17.12 «стыки … у арки»: a crisp checker start line on the road under the arch, inside the kerbs.
      const inner = skin ? track.halfWidth - Math.min(track.halfWidth * 0.4, skin.kerbWidth * track.halfWidth * 2) : track.halfWidth;
      const line = startLine(track, ROAD_Y, inner);
      const lineGeo = new THREE.BufferGeometry();
      lineGeo.setAttribute("position", new THREE.BufferAttribute(line.position, 3));
      lineGeo.setAttribute("uv", new THREE.BufferAttribute(line.uv, 2));
      lineGeo.setIndex(line.index);
      lineGeo.computeVertexNormals();
      const startMesh = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({
        map: checker, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
      }));
      startMesh.name = "race-start-line";
      startMesh.receiveShadow = true;
      here.add(startMesh);
    }

    // Owner 17.12: «разметка в 2–3 направления». A skinned road carries the centre line of its own track piece;
    // the extra dashes laid a second line beside it. Dashes only on the plain ribbon or a piece without a line.
    const dashCount = skin && skin.lineHalfWidth > 0 ? 0 : Math.floor(track.length / 7);
    const dashes = new THREE.InstancedMesh(
      new THREE.BoxGeometry(0.16, 0.05, 1.5),
      new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.5 }),
      dashCount,
    );
    const dummy = new THREE.Object3D();
    for (let i = 0; i < dashCount; i++) {
      const s = track.samples[Math.floor((i / dashCount) * track.samples.length)];
      dummy.position.set(s.x, gy(s.x, s.z) + 0.08, s.z);
      dummy.rotation.y = Math.atan2(s.tx, s.tz);
      dummy.updateMatrix();
      dashes.setMatrixAt(i, dummy.matrix);
    }
    here.add(dashes);

    const railCount = Math.max(12, Math.floor(track.length / 12));
    const railWhite = new THREE.MeshStandardMaterial({ color: scenery.rails[0], roughness: 0.55 });
    const railRed = new THREE.MeshStandardMaterial({ color: scenery.rails[1], roughness: 0.55 });
    const railGeo = new THREE.BoxGeometry(0.34, 0.62, 2.15);
    const rails = [
      new THREE.InstancedMesh(railGeo, railWhite, railCount + 2),
      new THREE.InstancedMesh(railGeo, railRed, railCount + 2),
    ];
    const railDummy = new THREE.Object3D();
    let whiteIndex = 0;
    let redIndex = 0;
    for (let i = 0; i < railCount * 2; i++) {
      const sample = track.samples[Math.floor((i / (railCount * 2)) * track.samples.length) % track.samples.length];
      const side = i % 2 === 0 ? 1 : -1;
      railDummy.position.set(
        sample.x + sample.nx * side * (track.halfWidth + 1.35),
        gy(sample.x, sample.z) + 0.36,
        sample.z + sample.nz * side * (track.halfWidth + 1.35),
      );
      railDummy.rotation.set(0, Math.atan2(sample.tx, sample.tz), 0);
      railDummy.updateMatrix();
      if ((Math.floor(i / 2) % 2) === 0) rails[0].setMatrixAt(whiteIndex++, railDummy.matrix);
      else rails[1].setMatrixAt(redIndex++, railDummy.matrix);
    }
    rails[0].count = whiteIndex;
    rails[1].count = redIndex;
    // Not on a planet map: the lap's rail blocks stood on the land beside the road, so on a slope or over the sea
    // they hung in the air (owner 30.11.2026: "текстуры в воздухе"). A map road has its kerbs and the towns' houses.
    if (!track.heightAt) here.add(rails[0], rails[1]);
    else { rails.forEach(mesh=>mesh.dispose()); railGeo.dispose(); railWhite.dispose(); railRed.dispose(); }

    const barrierUrl = scenery.barriers && !track.heightAt ? libraryUrl("coastal_pack02/coastal_pack02/barrier_redwhite.glb") : "";
    if (barrierUrl) {
      const barrierLoader = new GLTFLoader();
      void barrierLoader.loadAsync(barrierUrl).then((gltf) => {
        if (disposed || decor !== here) { disposeRaw(gltf.scene); return; }
        const source = bakeOwned(gltf.scene, 1.7, "xz");
        const count = Math.max(8, Math.floor(track.length / 28));
        const mesh = new THREE.InstancedMesh(source.geometry, source.material, count);
        const dummy = new THREE.Object3D();
        for (let i = 0; i < count; i++) {
          const sample = track.samples[Math.floor((i / count) * track.samples.length) % track.samples.length];
          const side = i % 2 === 0 ? 1 : -1;
          dummy.position.set(
            sample.x + sample.nx * side * (track.halfWidth + 3.4),
            gy(sample.x, sample.z),
            sample.z + sample.nz * side * (track.halfWidth + 3.4),
          );
          dummy.rotation.y = Math.atan2(sample.tx, sample.tz);
          dummy.updateMatrix();
          mesh.setMatrixAt(i, dummy.matrix);
        }
        here.add(mesh);
      }).catch(() => {});
    }

    // On a planet map the land, its towns and roads are the scenery (drawn by showMap); no lap props.
    if (!track.heightAt) {
      const shore=raceShorePlan(sceneryPlanet,track);
      shorePlanFiles=shore.map(p=>p.file);
      const shoreLoader=new GLTFLoader();
      for(const spec of shore){
        void shoreLoader.loadAsync(libraryUrl(spec.file)).then(gltf=>{
          if(disposed||decor!==here){disposeRaw(gltf.scene);return;}
          // Bake only mesh geometry; punctual lights are not copied.
          const mesh=bakeOwned(gltf.scene,spec.size,spec.axis);
          if(mesh.geometry.getAttribute("position").count/3>1200){retire(mesh);return;}
          mesh.position.set(spec.x,spec.y,spec.z);
          mesh.rotation.y=spec.yaw;
          mesh.name=spec.file;mesh.userData.raceShoreFile=spec.file;
          here.add(mesh);
        }).catch(()=>{/* optional shore scenery, no race blockage */});
      }
      const props=sceneryProps(track,scenery,sceneSeed);
      const planned=raceDecorPlan(sceneryPlanet,track,props);
      const propGroups=props.map(prop=>{const g=buildProp(prop);here.add(g);return g;});
      const variants=raceLegacyPropPlan(sceneryPlanet,track,props);
      variantPlanFiles=variants.map(p=>p.file);
      const coastGate=coastFinishPlan(sceneryPlanet,track);
      if(planned||variants.length||coastGate){
        decorPlanFiles=planned?[planned.gate,...planned.props.map(p=>p.file)]:coastGate?[coastGate.file]:[];
        const loader=new GLTFLoader();
        const attach=async(file:string,height:number,place:(mesh:THREE.Mesh)=>void,variant=false)=>{
          try{
            const gltf=await loader.loadAsync(libraryUrl(file));
            if(disposed||decor!==here){disposeRaw(gltf.scene);return;}
            if(file.endsWith("/lap_gate.glb"))seatLapGateSign(gltf.scene);
            const mesh=bakeOwned(gltf.scene,height,"y");
            if(mesh.geometry.getAttribute("position").count/3>800){retire(mesh);return;}
            mesh.name=file;
            if(variant)mesh.userData.raceVariantFile=file;
            else mesh.userData.raceDecorFile=file;
            place(mesh);
          }catch{/* original procedural object remains */}
        };
        if(planned)void attach(planned.gate,6.7,mesh=>{
          // Authored posts have a clear half-width of 6m. Keep the actual
          // track clear even when the race mode changes its width.
          mesh.scale.x=(track.halfWidth+.5)/6;
          mesh.position.set(start.x,gy(start.x,start.z),start.z);
          mesh.rotation.y=archBannerYaw(start);
          const old=gantry.children.filter(o=>o.name!=="race-checker-banner");
          gantry.add(mesh);
          retireMany(old);
        });
        if(coastGate)void attach(coastGate.file,coastGate.height,mesh=>{
          mesh.scale.x=coastGate.scaleX;
          mesh.position.set(start.x,gy(start.x,start.z),start.z);
          mesh.rotation.y=archBannerYaw(start);
          // Authored checker is part of the baked mesh. Retire every old
          // arch child, not just its posts, to prevent coincident panels.
          const old=gantry.children.slice();
          gantry.add(mesh);
          retireMany(old);
        });
        for(const spec of [...(planned?.props??[]),...variants]){
          const fallback=propGroups[spec.slot],prop=props[spec.slot];
          void attach(spec.file,spec.height,mesh=>{
            mesh.geometry.computeBoundingBox();
            const size=mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
            const scale = sceneryPlanet === "ioki" && variants.includes(spec)
              ? basinScale(track, prop, size.x, size.z)
              : Math.min(prop.scale,2.2/Math.max(.001,size.x,size.z));
            mesh.scale.setScalar(scale);
            mesh.position.copy(fallback.position);
            mesh.rotation.copy(fallback.rotation);
            here.add(mesh);
            retire(fallback);
          },variants.includes(spec));
        }
      }
    }
  }

  // Owner 30.11.2026: "я не чувствую себя маленьким в большом мире". On a planet map the race runs through kilometres
  // of the planet's own land: its relief and colours, the sea, every road of its network, its towns' houses (the mesh
  // library, instanced), under the planet's own sky. The old lap's island, tower and props are hidden.
  let mapShown: PlanetMap | null = null;
  let mapStockGround: ((x:number,z:number)=>number)|null=null;
  let mapStockFor: THREE.Group|null=null;
  const mapGroup = new THREE.Group();
  mapGroup.name = "planet-map";
  scene.add(mapGroup);
  const oldLap = [water, shoal, island, grass, tower, goldSun, roseSun];
  const deckGroup=new THREE.Group();deckGroup.name="race-viaducts";scene.add(deckGroup);
  let deckFor:Race["openWorld"]|undefined;
  function showViaducts(open:Race["openWorld"]){
    if(deckFor===open)return;deckFor=open;
    retireMany([...deckGroup.children]);
    if(!open||!open.viaducts.length)return;
    const road=new THREE.MeshStandardMaterial({color:0x596777,roughness:.82,side:THREE.DoubleSide});
    const trim=new THREE.MeshStandardMaterial({color:0xd2ad71,roughness:.8});
    let columns=0;
    for(const deck of open.viaducts){
      const positions:number[]=[],indices:number[]=[];
      for(let i=0;i<deck.points.length;i++){
        const p=deck.points[i],a=deck.points[Math.max(0,i-1)],b=deck.points[Math.min(deck.points.length-1,i+1)];
        const dx=b.x-a.x,dz=b.z-a.z,l=Math.hypot(dx,dz)||1;
        for(const side of [-1,1])positions.push(p.x-dz/l*deck.half*side,ROAD_Y+p.y+.025,p.z+dx/l*deck.half*side);
        if(i){const k=(i-1)*2;indices.push(k,k+2,k+1,k+1,k+2,k+3);}
        if(i%4===0){
          const base=open.height(p.x,p.z),h=p.y-base;
          if(h>1){
            const column=new THREE.Mesh(new THREE.BoxGeometry(1.8,h,1.8),trim);
            column.position.set(p.x,ROAD_Y+base+h/2,p.z);deckGroup.add(column);columns++;
          }
        }
      }
      const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setIndex(indices);g.computeVertexNormals();
      const mesh=new THREE.Mesh(g,road);mesh.name="viaduct-"+deck.id;deckGroup.add(mesh);
    }
    if(!columns)trim.dispose();
  }
  function showMap(map: PlanetMap | null) {
    if (map === mapShown) return;
    mapShown = map;
    mapStockGround=null;mapStockFor=null;
    retireMany([...mapGroup.children]);
    for (const o of oldLap) o.visible = !map;
    if(map?.planet==="first"){goldSun.visible=true;roseSun.visible=true;}
    camera.far = map ? 4200 : 700;
    camera.updateProjectionMatrix();
    if (!map) {
      const fog0 = scene.fog as THREE.Fog;
      fog0.near = 70;
      fog0.far = 280;
      return;
    }
    // The sky and the light of the planet (Fable: a blue sky under weather, not the lava scenery).
    // Each planet's own sky (owner 30.11.2026: "трасса не имеет тех же атмосфер"): Fable a blue day, Akenat violet.
    paintSky(map.sky.top, map.sky.mid, map.sky.low);
    (scene.background as THREE.Color).set(map.sky.mid);
    const fog = scene.fog as THREE.Fog;
    fog.color.set(map.sky.fog);
    fog.near = 320;
    fog.far = 3400;
    hemi.color.set(map.sky.hemi);
    hemi.groundColor.set(map.sky.ground);
    sun.color.set(map.sky.sun);
    // The land: one height field over the whole map, lowered under every road so the road lies on it.
    const N = 240;
    const half = map.size / 2;
    const step = map.size / N;
    const roadPts = [...map.roads, ...map.streets].flatMap((r) => r.points);
    const cell = 40;
    const grid = new Map<string, Array<{ x: number; z: number }>>();
    for (const p of roadPts) {
      const k = Math.floor(p.x / cell) + "," + Math.floor(p.z / cell);
      (grid.get(k) || grid.set(k, []).get(k)!).push(p);
    }
    const nearRoad = (x: number, z: number) => {
      const cx = Math.floor(x / cell), cz = Math.floor(z / cell);
      let best = Infinity;
      for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) {
        for (const p of grid.get(cx + i + "," + (cz + j)) || []) best = Math.min(best, Math.hypot(p.x - x, p.z - z));
      }
      return best;
    };
    const pos: number[] = [];
    const col: number[] = [];
    for (let j = 0; j <= N; j += 1) {
      for (let i = 0; i <= N; i += 1) {
        const x = -half + i * step, z = -half + j * step;
        let h = map.height(x, z);
        if (nearRoad(x, z) < map.roadHalf + step) h = Math.min(h, map.roadHeight(x, z) - 0.9);
        pos.push(x, ROAD_Y + h, z);
        const c = map.color(x, z);
        col.push(c[0], c[1], c[2]);
      }
    }
    const idx: number[] = [];
    for (let j = 0; j < N; j += 1) for (let i = 0; i < N; i += 1) {
      const a = j * (N + 1) + i, b = a + 1, c = a + (N + 1), d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const actualPositions=geo.getAttribute("position").array;
    mapStockGround=(x,z)=>mapMeshGroundAt(actualPositions,map.size,N,x,z);
    const terrainMat=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.95,flatShading:false});
    if(map.planet!=="first")mapGroup.add(new THREE.Mesh(geo,terrainMat));
    else{
      // Spatial chunks use the global heightfield normals and duplicate only border vertices.
      // Frustum rejection happens per chunk; no terrain noise is recomputed.
      const chunk=40;
      const normal=geo.getAttribute("normal");
      for(let z0=0;z0<N;z0+=chunk)for(let x0=0;x0<N;x0+=chunk){
        const g=new THREE.BufferGeometry(),indices:number[]=[],positions:number[]=[],colors:number[]=[],normals:number[]=[];
        const width=Math.min(chunk,N-x0),height=Math.min(chunk,N-z0);
        for(let z=0;z<=height;z++)for(let x=0;x<=width;x++){
          const i=(z0+z)*(N+1)+x0+x;
          positions.push(pos[i*3],pos[i*3+1],pos[i*3+2]);colors.push(col[i*3],col[i*3+1],col[i*3+2]);normals.push(normal.getX(i),normal.getY(i),normal.getZ(i));
        }
        for(let z=0;z<height;z++)for(let x=0;x<width;x++){
          const a=z*(width+1)+x,b=a+1,c=a+width+1,d=c+1;indices.push(a,c,b,b,c,d);
        }
        g.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));g.setAttribute("color",new THREE.Float32BufferAttribute(colors,3));g.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));g.setIndex(indices);g.computeBoundingSphere();
        mapGroup.add(new THREE.Mesh(g,terrainMat));
      }
      geo.dispose();
    }
    // The sea.
    const seaMesh = new THREE.Mesh(new THREE.PlaneGeometry(map.size * 1.6, map.size * 1.6),
      new THREE.MeshStandardMaterial({ color: map.sky.sea, emissive: map.sky.seaGlow, emissiveIntensity: 0.6, roughness: 0.85, metalness: 0 }));
    seaMesh.rotation.x = -Math.PI / 2;
    seaMesh.position.y = ROAD_Y + map.sea - 0.2;
    mapGroup.add(seaMesh);
    // Every road of the network and every town street (the race's own is drawn by ensureTrack): grey ribbons on the land.
    const roadMat2 = new THREE.MeshStandardMaterial({ color: 0x5a5c60, roughness: 0.9 });
    // Owner 17.12 «стыки между кусками дороги»: crossing ribbons at one height z-fought into flickering seams.
    // Each ribbon gets its own small lift (still under the race road at ROAD_Y), so overlaps draw one clean surface.
    const netRoads = [...map.roads, ...map.streets];
    for (let ri0 = 0; ri0 < netRoads.length; ri0 += 1) {
      const road = netRoads[ri0], lift = -0.08 + (ri0 % 4) * 0.012;
      const p = road.points;
      const rp: number[] = [];
      const ri: number[] = [];
      for (let k = 0; k < p.length; k += 1) {
        const a = p[Math.max(0, k - 1)], b = p[Math.min(p.length - 1, k + 1)];
        const tx = b.x - a.x, tz = b.z - a.z, l = Math.hypot(tx, tz) || 1;
        const nx = -tz / l, nz = tx / l;
        for (const side of [-1, 1]) {
          const x = p[k].x + nx * map.roadHalf * 0.8 * side, z = p[k].z + nz * map.roadHalf * 0.8 * side;
          rp.push(x, ROAD_Y + map.roadHeight(x, z) + lift, z);
        }
        if (k) { const o = (k - 1) * 2; ri.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(rp, 3));
      g.setIndex(ri);
      g.computeVertexNormals();
      const m = new THREE.Mesh(g, roadMat2);
      mapGroup.add(m);
    }
    // The towns' houses: one instanced mesh per model of the library, each house at its footprint and on the land.
    const byModel = new Map<string, typeof map.towns[number]["houses"]>();
    for (const t of map.towns) for (const h of t.houses) (byModel.get(h.model) || byModel.set(h.model, []).get(h.model)!).push(h);
    const loader = new GLTFLoader();
    for (const [model, list] of byModel) {
      void loader.loadAsync(libraryUrl(model)).then((gltf) => {
        if (disposed || mapShown !== map) { disposeRaw(gltf.scene); return; }
        const unit = bakeOwned(gltf.scene, 2.1, "xz");
        const inst = new THREE.InstancedMesh(unit.geometry, unit.material, list.length);
        const dummy = new THREE.Object3D();
        list.forEach((h, k) => {
          // Owner 17.12: «домики висят в воздухе». On a slope the centre height left the low side floating:
          // seat the house on the lowest ground under its footprint.
          const fr=Math.max(1,h.r)*0.8;
          let ground=map.height(h.x,h.z);
          for(let k=0;k<8;k++){const a2=k*Math.PI/4;ground=Math.min(ground,map.height(h.x+Math.cos(a2)*fr,h.z+Math.sin(a2)*fr));}
          dummy.position.set(h.x, ROAD_Y + ground - 0.2, h.z);
          dummy.rotation.set(0, h.yaw, 0);
          dummy.scale.setScalar(h.r);
          dummy.updateMatrix();
          inst.setMatrixAt(k, dummy.matrix);
          // Weathered walls, each house its own shade: light sand domes read as white squares in the far haze
          // ("текстуры в небе", owner 30.11.2026).
          const g = 0.44 + ((k * 0.618) % 1) * 0.16;
          inst.setColorAt(k, new THREE.Color(g, g * 0.97, g * 0.92));
        });
        mapGroup.add(inst);
      }).catch(() => { /* a missing model leaves its plots empty */ });
    }
  }

  // T14/T18 on Fable and Akenat: their actual routes are map roads, not flat laps.
  function ensureMapStock(race:Race){
    const map=race.map,here=decor,ground=mapStockGround;
    if(!map||!here||!ground||mapShown!==map||mapStockFor===here)return;
    mapStockFor=here;
    const plan=mapRaceStockPlan(map,race.track,ground);
    const track=race.track,start=track.samples[0];
    const gateFile="race_deco/"+map.planet+"/lap_gate.glb";
    decorPlanFiles=[gateFile,...plan.markers.map(p=>p.file)];
    shorePlanFiles=plan.shore.map(p=>p.file);
    const loader=new GLTFLoader();
    const valid=()=>!disposed&&decor===here&&mapShown===map;
    for(const spec of [...plan.markers,...plan.shore]){
      void loader.loadAsync(libraryUrl(spec.file)).then(gltf=>{
        if(!valid()){disposeRaw(gltf.scene);return;}
        const mesh=bakeOwned(gltf.scene,spec.size,spec.axis);
        const isShore=spec.file.startsWith("race_shore/");
        if(mesh.geometry.getAttribute("position").count/3>(isShore?1200:800)){retire(mesh);return;}
        mesh.position.set(spec.x,spec.y,spec.z);mesh.rotation.y=spec.yaw;mesh.name=spec.file;
        if(isShore)mesh.userData.raceShoreFile=spec.file;else mesh.userData.raceDecorFile=spec.file;
        here.add(mesh);
      }).catch(()=>{/* missing scenery does not stop race */});
    }
    const gantry=here.children.find(o=>o.name.startsWith("race-arch-"));
    if(!gantry)return;
    void loader.loadAsync(libraryUrl(gateFile)).then(gltf=>{
      if(!valid()){disposeRaw(gltf.scene);return;}
      seatLapGateSign(gltf.scene);
      const mesh=bakeOwned(gltf.scene,6.7,"y");
      if(mesh.geometry.getAttribute("position").count/3>800){retire(mesh);return;}
      // Ground two posts independently, without moving the top beam or finish line.
      const scaleX=(track.halfWidth+.5)/6,base=gy(start.x,start.z),yaw=archBannerYaw(start);
      const sea=ROAD_Y+map.sea-.2;
      const delta=[-1,1].map(side=>{
        const px=start.x+Math.cos(yaw)*side*6.4*scaleX;
        const pz=start.z-Math.sin(yaw)*side*6.4*scaleX;
        return Math.max(ground(px,pz),sea)-base-.03;
      });
      // Keep a playable procedural gate when the grade is extreme.
      if(delta.some(d=>d < -8 || d > 2)){
        gantry.userData.steepGateFallback = { file: gateFile, delta };
        retire(mesh);
        return;
      }
      const pos=mesh.geometry.getAttribute("position");
      for(let i=0;i<pos.count;i++){
        const y=pos.getY(i);
        if(y<3)pos.setY(i,y+(1-y/3)*delta[pos.getX(i)<0?0:1]);
      }
      pos.needsUpdate=true;mesh.geometry.computeVertexNormals();mesh.geometry.computeBoundingBox();mesh.geometry.computeBoundingSphere();
      mesh.scale.x=scaleX;mesh.position.set(start.x,base,start.z);mesh.rotation.y=yaw;
      mesh.name=gateFile;mesh.userData.raceDecorFile=gateFile;
      const old=gantry.children.filter(o=>o.name!=="race-checker-banner");
      gantry.add(mesh);retireMany(old);
    }).catch(()=>{/* procedural finish line remains */});
  }

  function resize() {
    if (disposed) return;
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    if (pixels) renderer.setDrawingBufferSize(w, h, pixels.ratio(w, h, window.devicePixelRatio || 1));
    else renderer.setSize(w, h, false);
    sized = true;
  }

  // Keep only reusable resources pinned; retired generations are released now.
  for (const geometry of [...Object.values(propGeo), hulkStandIn, rampGeo, slickGeo, trapGeo, mobGeo, pitGeo, gatePostGeo, gateBeamGeo]) permanent.geometries.add(geometry);
  for (const m of [roadMat, hulkMat, rampMat, slickMat, trapMat, mobMat, pitMat, gateMat, gateBeamMat]) permanent.material(m);
  permanent.textures.add(checker);
  permanent.collect(boxMesh);
  let bytes = 0;
  function resourceBytes() {
    if (disposed) return 0;
    const live = liveResources(), arrays = new Set<ArrayBufferLike>();
    // Include retained ownership, not only visible objects, so a detached leak
    // cannot disappear from the byte estimate.
    owned.geometries.forEach(g=>live.geometries.add(g));
    owned.textures.forEach(t=>live.textures.add(t));
    owned.instances.forEach(i=>live.instances.add(i));
    for (const g of live.geometries) {
      for(const a of Object.values(g.attributes)) {
        const attribute = a as THREE.BufferAttribute | THREE.InterleavedBufferAttribute;
        arrays.add(("data" in attribute ? attribute.data.array : attribute.array).buffer);
      }
      if(g.index)arrays.add(g.index.array.buffer);
    }
    for(const instance of live.instances){
      arrays.add(instance.instanceMatrix.array.buffer);
      if(instance.instanceColor)arrays.add(instance.instanceColor.array.buffer);
    }
    let total=[...arrays].reduce((sum,a)=>sum+a.byteLength,0);
    for(const texture of live.textures) {
      const image=texture.image as {width?:number;height?:number;data?:ArrayBufferView}|undefined;
      if(image?.data)total+=image.data.byteLength;
      else if(image?.width&&image.height)total+=image.width*image.height*4*(texture.generateMipmaps?4/3:1);
    }
    return Math.ceil(total);
  }
  async function auditSharedResources() {
    if(disposed)throw Error("race world disposed");
    // Same decoded URL, two consumers of the exact same texture object. Test
    // raw disposal against the live consumer with the actual WebGL renderer.
    const board=document.createElement("canvas");board.width=board.height=8;
    const ctx=board.getContext("2d")!;ctx.fillStyle="#31b6dd";ctx.fillRect(0,0,8,8);
    ctx.fillStyle="#f3bb42";ctx.fillRect(0,0,4,4);
    const url=board.toDataURL("image/png");
    const texture=await new THREE.TextureLoader().loadAsync(url);
    if(disposed){texture.dispose();throw Error("race world disposed");}
    texture.colorSpace=THREE.SRGBColorSpace;
    const material=new THREE.MeshBasicMaterial({map:texture});
    const first=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
    const second=new THREE.Mesh(new THREE.PlaneGeometry(2,2),material);
    const baked=bake(first,2,"xz"), independentGeometry=baked.geometry!==first.geometry;
    baked.geometry.dispose();
    const review=new THREE.Scene();review.background=new THREE.Color(0);
    const view=new THREE.OrthographicCamera(-1,1,1,-1,.1,10);view.position.z=2;
    // Keep the surviving consumer registered in the live scene during raw release.
    scene.add(second);
    const target=new THREE.WebGLRenderTarget(32,32);
    const previous=renderer.getRenderTarget();
    const draw=()=>{
      review.add(second);renderer.setRenderTarget(target);renderer.render(review,view);
      const pixels=new Uint8Array(32*32*4);renderer.readRenderTargetPixels(target,0,0,32,32,pixels);
      scene.add(second);return pixels;
    };
    const released:string[]=[];
    const disposedListener=()=>released.push(texture.uuid);texture.addEventListener("dispose",disposedListener);
    try{
      const before=draw();disposeRaw(first);const after=draw();
      let different=0,lit=0;
      for(let i=0;i<before.length;i+=4){
        if(before[i]||before[i+1]||before[i+2])lit++;
        if(before[i]!==after[i]||before[i+1]!==after[i+1]||before[i+2]!==after[i+2])different++;
      }
      return {difference:different/(32*32),lit,texture:texture.uuid,released:[...released],independentGeometry};
    }finally{
      texture.removeEventListener("dispose",disposedListener);
      renderer.setRenderTarget(previous);target.dispose();retire(second);
    }
  }
  const observer = new ResizeObserver(() => resize());
  observer.observe(host);
  resize();

  return {
    resize,
    fleetStatus() {
      const models = karts.filter(k => !!k.running).length;
      return { ready: !disposed && fleetAssigned, failed, models, fallback: karts.length - models,
        visibleShips: karts.filter(k => k.group.visible && !!k.running).length,
        visibleFallback: karts.filter(k => k.group.visible && !k.running).length,
        loaded: vehicleTemplates.length, total: fleetSize };
    },
    memoryStatus() {
      bytes=resourceBytes();
      const materials=new Set<THREE.Material>();
      for(const kart of karts) for(const mesh of kart.meshes||[])for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material])materials.add(m);
      return { baseline: { ...baseline }, current: { ...renderer.info.memory }, disposed, bytes, programs: renderer.info.programs?.length??0, bakedMaterials: materials.size, retiredGenerations:0 };
    },
    auditSharedResources,
    hazardStatus,
    auditHazards,
    gateStatus,
    auditGates,
    landmarkStatus,
    raceDecorStatus,
    raceShoreStatus,
    auditLandmark,
    auditPrograms() {
      if(disposed)throw Error("race world disposed");
      const source=karts.find(k=>k.running);
      if(!source)throw Error("fleet not ready");
      const before=renderer.info.programs?.length??0;
      const clones=Array.from({length:4},()=>source.group.clone(true));
      try {
        for(const clone of clones){clone.position.copy(source.group.position);scene.add(clone);}
        renderer.render(scene,camera);
        return {before,after:renderer.info.programs?.length??0,cars:karts.length+clones.length};
      }finally{for(const clone of clones)clone.removeFromParent();}
    },
    rebuildForProbe(race) {
      if(!disposed){
        trackRef.current=null;gatesFor=null;arenaFor=null;
        // Force an actual map generation change while preserving race state.
        if(race.map)race.map={...race.map};
        ensureTrack(race.track);ensureGates(race);
      }
    },
    dispose(runtimeFailed = false) {
      if (disposed) return;
      disposed = true;
      failed = runtimeFailed;
      clearTimeout(fleetDeadline);
      stopFleetLoad();
      observer.disconnect();
      owned.collect(scene);
      permanent.geometries.forEach(v=>owned.geometries.add(v));
      permanent.materials.forEach(v=>owned.material(v));
      permanent.textures.forEach(v=>owned.textures.add(v));
      permanent.instances.forEach(v=>owned.instances.add(v));
      owned.collect(boxMesh);
      for (const geometry of [...Object.values(propGeo), hulkStandIn, rampGeo, slickGeo, trapGeo, mobGeo, pitGeo, gatePostGeo, gateBeamGeo]) owned.geometries.add(geometry);
      for (const m of [...propMats.values(), ...pieceMats, roadMat, hulkMat, rampMat, slickMat, trapMat, mobMat, pitMat, gateMat, gateBeamMat]) owned.material(m);
      owned.textures.add(checker);
      owned.release();
      permanent.geometries.clear();permanent.materials.clear();permanent.textures.clear();permanent.instances.clear();
      scene.clear();
      karts.length = vehicleTemplates.length = arenaObjects.length = pieces.length = 0;
      renderer.dispose();
    },
    update(race, phase, view, dt, elapsed) {
      if (disposed) return;
      const adjust = pixels?.sample(performance.now(), phase === "race" && !document.hidden);
      if (!sized || adjust) resize();
      ensureScenery(race);
      ensureTrack(race.track);
      showMap(race.map);
      showViaducts(race.openWorld);
      ensureMapStock(race);
      ensureLandmark();
      ensureGates(race);
      const driveY=(x:number,z:number)=>race.openWorld?ROAD_Y+race.openWorld.height(x,z):gy(x,z);
      let vertex=0;
      for (const car of race.cars) {
        const hit=car.roadSpark;
        if (!hit || vertex+sparkCount*2>sparks.count) continue;
        const age=race.time-hit.time;
        const floor=race.openWorld && hit.altitude!=null ? ROAD_Y+hit.altitude : driveY(hit.x,hit.z);
        const spread=Math.min(17,5+hit.speed*0.4);
        for(let i=0;i<sparkCount;i++) {
          const sideways=(i%2 ? 1 : -1)*spread*(0.4+0.6*i/sparkCount);
          const vx=-hit.nz*sideways+hit.nx*(i%5-2);
          const vz=hit.nx*sideways+hit.nz*(i%5-2);
          const vy=3+(i*7%11);
          for(let end=0;end<2;end++) {
            const t=age+(end ? 0.045*Math.max(0,1-age/0.32) : 0);
            sparks.setXYZ(vertex++,hit.x+vx*t,floor+0.85+vy*t-16*t*t,hit.z+vz*t);
          }
        }
      }
      spray.visible=vertex>0;
      if (vertex) {
        sparkGeo.setDrawRange(0,vertex);
        sparks.needsUpdate=true;
      }
      const playerY=()=>race.openWorld&&race.cars[0].altitude!==null?ROAD_Y+race.cars[0].altitude!:driveY(race.cars[0].x,race.cars[0].z)+(race.cars[0].y||0);
      // BUG-068: only construct visible karts after the fleet has settled.
      // The real loading gate is exercised by scripts/first-planet-race-load-probe.mjs.
      if (fleetSettled) {
        if (!fleetAssigned) {
          fleetOrder = vehicleTemplates.map((_, index) => index);
        }
        while (karts.length < race.cars.length) {
          const i = karts.length, car = race.cars[i];
          const kart = fleetOrder.length ? makeModelKart(fleetOrder[i % fleetOrder.length], car.color) : null;
          const next = kart ?? makeKart(car.color);
          scene.add(next.group);
          karts.push(next);
        }
        fleetAssigned = karts.length === race.cars.length;
      }
      race.cars.forEach((car, i) => {
        if(race.mode.kind==="derby")car.raceMass=fleetOrder.length?vehicleTemplates[fleetOrder[i%fleetOrder.length]].mass:1;
        const kart = karts[i];
        if (!kart) return;
        kart.group.position.set(car.x, race.openWorld&&car.altitude!==null?ROAD_Y+car.altitude:driveY(car.x, car.z) + (car.y || 0), car.z);
        const bank = kart.running && !car.wrecked && phase === "race" ? car.bank : 0;
        kart.group.rotation.set(0, car.yaw, bank, "YXZ");
        // Leave clearance under the lower wing. The collider stays on the road.
        kart.group.position.y += 0.85 * Math.abs(Math.sin(bank));
        const spin = car.speed * dt * 3.2;
        for (const wheel of kart.wheels) wheel.rotation.x += spin;
        // Engine on: the ship is moving or boosting. On the grid and at a
        // standstill it shows its rest form.
        if (kart.running && kart.rest) {
          const engineOn = phase !== "gate" && (Math.abs(car.speed) > 1.5 || car.boost > 0);
          kart.engineHold = engineOn ? 0.35 : Math.max(0, (kart.engineHold ?? 0) - dt);
          const showRunning = engineOn || (kart.engineHold ?? 0) > 0;
          kart.running.visible = showRunning;
          kart.rest.visible = !showRunning;
        }
        // Damage you can see: new impacts dent the ship; below 70, 45 and 20 hull a piece tears off.
        if (kart.meshes && kart.meshes.length) {
          if (car.impacts.length < (kart.seen || 0)) {
            mend(kart);
            retireMany(pieces.splice(0).map(p=>p.mesh));
            pieceMats.length=0;
          }
          for (let n = kart.seen || 0; n < car.impacts.length; n += 1) showImpact(kart, car.impacts[n], n);
          kart.seen = car.impacts.length;
          // A ship that came broken from the hold (sim fromHold) has lost those pieces already: none fall at the start.
          const before = TEAR_AT.filter((t) => car.startHull < t).length;
          if ((kart.torn || 0) < before) kart.torn = before;
          while ((kart.torn || 0) < TEAR_AT.length && car.hull < TEAR_AT[kart.torn || 0]) {
            const last = car.impacts[car.impacts.length - 1] || { x: 0, z: -1, power: 20 };
            tearPiece(kart, last);
            kart.torn = (kart.torn || 0) + 1;
          }
        }
        // Derby: a wrecked car is its wreck, still where it died.
        if (car.wrecked && kart.wreck) {
          if (kart.running) kart.running.visible = false;
          if (kart.rest) kart.rest.visible = false;
          kart.wreck.visible = true;
        } else if (kart.wreck) kart.wreck.visible = false;
        const hot = car.boost > 0 ? 0.55 : car.drifting ? 0.2 : 0;
        const cough = car.engine < 45 && Math.sin(elapsed * 28) > 0.15;
        kart.shell.emissive.setHex(cough ? 0xff6a2a : car.color);
        kart.shell.emissiveIntensity = cough ? 0.9 : hot;
      });

      const ghostPose=phase==="race"&&race.ghost?.pose(race.time-race.cars[0].lapStart);
      if(ghostPose&&fleetSettled&&!ghostGroup&&fleetOrder.length){
        const template=vehicleTemplates[fleetOrder[0]];
        if(template){ghostGroup=template.running.clone(true);ghostGroup.traverse(node=>{const mesh=node as THREE.Mesh;if(mesh.isMesh)mesh.material=ghostMaterial;});scene.add(ghostGroup);}
      }
      if(ghostGroup){ghostGroup.visible=!!ghostPose;if(ghostPose){ghostGroup.position.set(ghostPose.x,gy(ghostPose.x,ghostPose.z)+ghostPose.y+.08,ghostPose.z);ghostGroup.rotation.y=ghostPose.yaw;}}

      // Derby arena (owner 29.11.2026): the junkyard's hulks — big ships' baked wrecks at their size — and the ramps.
      if (race.blocks !== arenaFor) {
        arenaFor = race.blocks;
        const blocks = race.blocks;
        retireMany(arenaObjects.splice(0));
        for (const b of race.blocks || []) {
          const holder = new THREE.Group();
          holder.position.set(b.x, gy(b.x, b.z), b.z);
          holder.rotation.y = b.yaw;
          holder.userData.raceBlock=b;
          const stand = new THREE.Mesh(hulkStandIn, hulkMat);
          stand.scale.set(b.r * 2, b.r * 0.9, b.r * 1.4);
          stand.position.y = b.r * 0.45;
          holder.add(stand);
          if (b.kind === "house" || b.kind === "column" || b.kind === "crate") {
            // The city (owner 30.11.2026): buildings and arch columns from the repository's mesh library.
            const tall = b.kind === "column";
            stand.scale.set(b.r * 2, tall ? 7 : b.r * 1.4, b.r * 2);
            stand.position.y = tall ? 3.5 : b.r * 0.7;
            vehicleLoader.loadAsync(libraryUrl(b.model)).then((gltf) => {
              if (disposed || arenaFor !== blocks) { disposeRaw(gltf.scene); return; }
              const mesh = tall ? bakeOwned(gltf.scene, 7, "y") : bakeOwned(gltf.scene, b.r * 2.1, "xz");
              holder.remove(stand);
              holder.add(mesh);
            }).catch(() => { /* keep the stand-in block */ });
            scene.add(holder);
            arenaObjects.push(holder);
            continue;
          }
          const ship = pilotShip(b.model);
          if (ship.wreckFile) {
            vehicleLoader.loadAsync(shipUrl(ship.wreckFile)).then((gltf) => {
              if (disposed || arenaFor !== blocks) { disposeRaw(gltf.scene); return; }
              aimNose(gltf.scene, ship.nose);
              const mesh = bakeOwned(gltf.scene, b.r * 2.4, "xz");
              holder.remove(stand);
              holder.add(mesh);
            }).catch(() => { /* keep the stand-in block */ });
          }
          scene.add(holder);
          arenaObjects.push(holder);
        }
        // Arches across the road: the long side spans it, the columns (blocks) stand at its feet.
        for (const a of race.arches || []) {
          const holder = new THREE.Group();
          holder.position.set(a.x, gy(a.x, a.z), a.z);
          holder.rotation.y = a.yaw;
          vehicleLoader.loadAsync(libraryUrl("desert_pack01/sandstone_arch.glb")).then((gltf) => {
            if (disposed || arenaFor !== blocks) { disposeRaw(gltf.scene); return; }
            const mesh = bakeOwned(gltf.scene, a.span + 2, "xz");
            mesh.geometry.computeBoundingBox();
            const size = mesh.geometry.boundingBox!.getSize(new THREE.Vector3());
            if (size.z > size.x) mesh.rotation.y = Math.PI / 2;
            holder.add(mesh);
          }).catch(() => { /* no arch picture, the columns still stand */ });
          scene.add(holder);
          arenaObjects.push(holder);
        }
        for (const r of race.ramps || []) {
          const ramp = new THREE.Mesh(rampGeo, rampMat);
          ramp.position.set(r.x, gy(r.x, r.z), r.z);
          ramp.rotation.y = r.yaw;
          ramp.scale.set(r.half * 2, 1, r.len);
          scene.add(ramp);
          arenaObjects.push(ramp);
        }
      }
      for(const object of arenaObjects){const block=object.userData.raceBlock;if(block)object.visible=!block.broken;}
      // Torn pieces fly, tumble, fall to the road and lie there.
      for (const p of pieces) {
        if (p.resting) continue;
        p.vel.y -= 14 * dt;
        p.mesh.position.addScaledVector(p.vel, dt);
        p.mesh.rotation.x += p.spin.x * dt;
        p.mesh.rotation.y += p.spin.y * dt;
        p.mesh.rotation.z += p.spin.z * dt;
        const floor = gy(p.mesh.position.x, p.mesh.position.z) + 0.1;
        if (p.mesh.position.y <= floor) {
          p.mesh.position.y = floor;
          p.resting = true;
        }
      }
      ensureHazards(race.planet);
      while (boxes.length < race.boxes.length) {
        const mesh = boxMesh.clone();
        scene.add(mesh);
        boxes.push(mesh);
      }
      race.boxes.forEach((box, i) => {
        boxes[i].visible = box.alive;
        boxes[i].position.set(box.x, gy(box.x, box.z) + 0.85 + Math.sin(elapsed * 2.4 + i) * 0.12, box.z);
        boxes[i].rotation.y = elapsed * 0.8 + i;
      });

      while (slicks.length < race.slicks.length) {
        const mesh = new THREE.Mesh(slickGeo, slickMat);
        mesh.rotation.x = -Math.PI / 2;
        scene.add(mesh);
        slicks.push(mesh);
      }
      slicks.forEach((mesh, i) => {
        const slick = race.slicks[i];
        mesh.visible = Boolean(slick);
        if (!slick) return;
        mesh.position.set(slick.x, gy(slick.x, slick.z) + 0.08, slick.z);
      });

      const tint = hazardColor(race.planet);
      trapMat.color.setHex(tint.trap);
      mobMat.color.setHex(tint.mob);
      while (trapMeshes.length < race.traps.length) {
        const mesh = new THREE.Mesh(trapGeo, trapMat);
        scene.add(mesh);
        trapMeshes.push(mesh);
      }
      trapMeshes.forEach((mesh, i) => {
        const trap = race.traps[i];
        mesh.visible = Boolean(trap);
        if (!trap) return;
        mesh.position.set(trap.x, gy(trap.x, trap.z) + 0.42, trap.z);
      });
      while (mobMeshes.length < race.mobs.length) {
        const mesh = new THREE.Mesh(mobGeo, mobMat);
        scene.add(mesh);
        mobMeshes.push(mesh);
      }
      mobMeshes.forEach((mesh, i) => {
        const mob = race.mobs[i];
        mesh.visible = Boolean(mob);
        if (!mob) return;
        mesh.position.set(mob.x, gy(mob.x, mob.z) + 0.9, mob.z);
      });
      applyHazardModels();
      if (race.pit) {
        const mid = sampleAt(race.track, (race.pit.s0 + race.pit.s1) / 2);
        const lat = race.track.halfWidth * 0.42 * race.pit.side;
        pitMesh.visible = true;
        pitMesh.position.set(mid.x + mid.nx * lat, gy(mid.x, mid.z) + 0.16, mid.z + mid.nz * lat);
        pitMesh.rotation.y = Math.atan2(mid.tx, mid.tz);
        pitMesh.scale.set(race.track.halfWidth * 0.5, 1, Math.max(8, race.pit.s1 - race.pit.s0));
      }

      water.position.y = LAP_SHORE.water + (scenery.id === "ioki" ? 0 : Math.sin(elapsed * 0.7) * 0.04);
      raceSky.position.copy(camera.position);

      const you = race.cars[0];
      const fx = -Math.sin(you.yaw);
      const fz = -Math.cos(you.yaw);
      if (phase === "gate") {
        const orbit = elapsed * 0.18;
        if (race.map) {
          // On a planet map: circle the start, high enough to see the towns and the roads around it.
          const st = race.track.samples[0];
          camera.position.set(st.x + Math.sin(orbit) * 160, gy(st.x, st.z) + 70, st.z + Math.cos(orbit) * 160);
          camera.lookAt(st.x, gy(st.x, st.z), st.z);
        } else {
          camera.position.set(Math.sin(orbit) * 108, 42, Math.cos(orbit) * 108);
          camera.lookAt(0, 10, 0);
        }
        lookS.copy(camera.position);
        cutToChase = true;
      } else if (phase === "finish") {
        desired.set(you.x - fx * 16 + 8, playerY()+18, you.z - fz * 16);
        camera.position.lerp(desired, 1 - Math.exp(-2.2 * dt));
        camera.lookAt(you.x, playerY()+1.5, you.z);
      } else {
        const dist = view === 1 ? 8.2 : view === 2 ? 18 : 11.5;
        const height = view === 1 ? 2.4 : 5.6;
        desired.set(you.x - fx * dist, (race.openWorld?playerY():driveY(you.x-fx*dist,you.z-fz*dist)) + height, you.z - fz * dist);
        look.set(you.x + fx * 7, (race.openWorld?playerY():driveY(you.x+fx*7,you.z+fz*7)) + 1.4, you.z + fz * 7);
        if (cutToChase) {
          camera.position.copy(desired);
          lookS.copy(look);
          cutToChase = false;
        } else {
          camera.position.lerp(desired, 1 - Math.exp(-4.2 * dt));
          lookS.lerp(look, 1 - Math.exp(-6 * dt));
        }
        camera.lookAt(lookS);
        const kick = you.boost > 0 ? 8 : 0;
        const nextFov = 58 + Math.min(14, you.speed * 0.28) + kick;
        camera.fov += (nextFov - camera.fov) * Math.min(1, dt * 4);
        camera.updateProjectionMatrix();
      }
      // The suns ride the sky with the camera, so each stays over its glint.
      goldSun.position.copy(skySunAt(camera.position, "gold"));
      roseSun.position.copy(skySunAt(camera.position, "rose"));
      renderer.render(scene, camera);
    },
  };
}

export function paintMap(board: HTMLCanvasElement, race: Race) {
  const ctx = board.getContext("2d");
  if (!ctx) return;
  const w = board.width;
  const h = board.height;
  ctx.clearRect(0, 0, w, h);
  if (race.map) {
    // The route's own box with a margin; the roads of the network in grey, the route on top, the towns as dots.
    let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of race.track.samples) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); z0 = Math.min(z0, p.z); z1 = Math.max(z1, p.z); }
    const span = Math.max(x1 - x0, z1 - z0) * 1.15 || 1;
    const k = Math.min(w, h) / span;
    const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    const PX = (x: number) => w / 2 + (x - mx) * k;
    const PY = (z: number) => h / 2 + (z - mz) * k;
    ctx.fillStyle = "rgba(40,90,140,0.85)";
    ctx.fillRect(0, 0, w, h);
    const cells = 28;
    for (let i = 0; i < cells; i += 1) for (let j = 0; j < cells; j += 1) {
      const x = mx - span / 2 + ((i + 0.5) / cells) * span, z = mz - span / 2 + ((j + 0.5) / cells) * span;
      if (race.map.height(x, z) < race.map.sea) continue;
      const c = race.map.color(x, z);
      ctx.fillStyle = `rgb(${Math.round(c[0] * 255)},${Math.round(c[1] * 255)},${Math.round(c[2] * 255)})`;
      ctx.fillRect(Math.floor((i / cells) * w), Math.floor((j / cells) * h), Math.ceil(w / cells) + 1, Math.ceil(h / cells) + 1);
    }
    ctx.strokeStyle = "rgba(90,92,96,0.9)";
    ctx.lineWidth = 2;
    for (const road of [...race.map.roads, ...race.map.streets]) {
      ctx.beginPath();
      road.points.forEach((p, i) => (i ? ctx.lineTo(PX(p.x), PY(p.z)) : ctx.moveTo(PX(p.x), PY(p.z))));
      ctx.stroke();
    }
    ctx.strokeStyle = "#f4efe4";
    ctx.lineWidth = 3;
    ctx.beginPath();
    race.track.samples.forEach((p, i) => (i ? ctx.lineTo(PX(p.x), PY(p.z)) : ctx.moveTo(PX(p.x), PY(p.z))));
    ctx.closePath();
    ctx.stroke();
    // The upper network is drawn after the lap, with entrance dots.
    ctx.strokeStyle="#68e4ff";ctx.lineWidth=2;ctx.setLineDash([4,2]);
    for(const deck of race.openWorld?.viaducts??[]){
      ctx.beginPath();deck.points.forEach((p,i)=>i?ctx.lineTo(PX(p.x),PY(p.z)):ctx.moveTo(PX(p.x),PY(p.z)));ctx.stroke();
      ctx.fillStyle="#68e4ff";
      for(const p of [deck.points[0],deck.points[deck.points.length-1]]){ctx.beginPath();ctx.arc(PX(p.x),PY(p.z),2,0,Math.PI*2);ctx.fill();}
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "#e4a322";
    for (const t of race.map.towns) { ctx.beginPath(); ctx.arc(PX(t.x), PY(t.z), 2.5, 0, Math.PI * 2); ctx.fill(); }
    for (const car of race.cars) {
      ctx.fillStyle = `#${car.color.toString(16).padStart(6, "0")}`;
      ctx.beginPath();
      ctx.arc(PX(car.x), PY(car.z), car.you ? 4.5 : 3.2, 0, Math.PI * 2);
      ctx.fill();
      if(car.deck!==null){ctx.strokeStyle="#68e4ff";ctx.lineWidth=1.4;ctx.stroke();}
    }
    return;
  }
  const scale = (Math.min(w, h) * 0.46) / 136;
  const cx = w / 2;
  const cy = h / 2;
  const X = (x: number) => cx + x * scale;
  const Y = (z: number) => cy + z * scale;
  ctx.fillStyle = "rgba(16,32,39,0.55)";
  ctx.beginPath();
  ctx.arc(cx, cy, Math.min(w, h) * 0.48, 0, Math.PI * 2);
  ctx.fill();
  const terrain = raceSceneryFor(race.planet);
  const hex = (color: number) => "#" + color.toString(16).padStart(6, "0");
  ctx.fillStyle = hex(terrain.water);
  ctx.beginPath();
  ctx.arc(cx, cy, 136 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = hex(terrain.ground);
  ctx.beginPath();
  ctx.arc(cx, cy, 136 * scale, 0, Math.PI * 2);
  ctx.arc(cx, cy, 48 * scale, 0, Math.PI * 2, true);
  ctx.fill();
  ctx.fillStyle = hex(terrain.grass);
  ctx.beginPath();
  ctx.arc(cx, cy, 22 * scale, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = terrain.id === "ioki" ? "#ffcc70" : "#263141";
  ctx.lineWidth = Math.max(3, race.track.halfWidth * scale * 1.7);
  ctx.lineJoin = "round";
  ctx.beginPath();
  race.track.samples.forEach((sample, i) => {
    const px = X(sample.x);
    const py = Y(sample.z);
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  });
  ctx.closePath();
  ctx.stroke();
  for (const car of race.cars) {
    ctx.fillStyle = `#${car.color.toString(16).padStart(6, "0")}`;
    ctx.beginPath();
    ctx.arc(X(car.x), Y(car.z), car.you ? 4.5 : 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
}
