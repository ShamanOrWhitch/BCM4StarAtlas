import { equipOrr } from "./orr-tools";
import { mapChanged, onMap } from "./map-marks";
import { groundWindow } from "./ground-window";
import { islandLights } from "./light-volume";
import { islandBudget } from "./island-budget";
import { dressFacade, townBoxes } from "./town-boxes";
import { parkedDetail } from "./parked-detail";
import { mattePaint } from "./matte-paint";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bake, releaseBakedSource, createIslandHullLifetime, loadIslandPropWithFallback, retireRejectedLandmark, settleNose, fitHeight, fitLength, fitCrabHouse, batchCrabShell, islandPropFallback, type CrabHouse } from "./bake";
import { bindCrewRig, type CrewRig } from "./rig";
import { attachCrewPortrait, crewPalette, type CrewPerson } from "./crew-portrait";
import { freePerson, islandPerson, personBody, settlePerson } from "./crew-person";
import { punaabBody, punaabLine, type NftPalette } from "./crew-variant";
import { bowFlex, teacherLessonPose, type TeacherMove } from "../bboy/battle";
import { bindCrewDance, type CrewDance, type DanceClip } from "../bboy/mocap";
// The owner's 99, from DeepMotion, as the compact clip of bboy/mocap.ts (56 KB, made by tools/breakdance-lab).
import CLIP_99 from "../../../../assets/breakdance/moves/99.clip.json";
import { fableGrove } from "./planet-props";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { islandGrassMix, basaltBeacon, pearceSolarSample, islandSolarSample, ISLAND_SKY_CLOCK, islandNightAmount, islandNightPalette, islandSkyFiles, islandLandingPadFile, islandGroundFiles, islandGroundWeights, planetLook } from "./planet";
import { createSeededRandom } from "../seed";
import { buildHullProxy, proxyGeometries, syncHullProxy } from "./hull-proxy";
import { ASTEROID_SHOW, characterHeight, characterPath, PILOT_SHIPS, pilotShip, shipUrl, shipNose, showcaseShip, islandBerthShip } from "@/game/ships";
import { libraryUrl, meshUrl, propUrl } from "../mesh-url";
import { activeKeys } from "../input";
import { danceTheme, createDanceRoom, type DanceRoom } from "../bboy/room";
import { createSim, type Sim, type SurfaceSurvival } from "./sim";
import { escortPosition } from "./escort";
import { CRAB_RULES, crabAct } from "./crab";
import { animateCrabHouse, crabAlert } from "./crab-rig";
import { createCrabSand, type CrabSand } from "./crab-sand";
import { createCargoPresentation, cargoLandingBounce, cargoPickupPose } from "./events";
import { shipLandingBounce } from "../spring";
import { createOpusLook } from "./opus-look";
import { applyLayout, currentLayout } from "./layout";
import { strollStart, strollStep, strollFreeOfPlots, type StrollPost, type StrollState } from "./stroll";
import { createSandDrift, sandDriftFill, type SandDrift } from "./sand-drift";
import { trafficPass, trafficPose, TRAFFIC_CLEARANCE } from "./sky-traffic";
import { planetPropPlan, desertSettlementPlan, desertScatterVariant, scatterVariantFits, oasisFlowerPlan, twinsunDecorCrystal } from "./planet-props";
import { createPlacementAudit } from "./placement-audit";
import { createFableLook } from "./fable-look";
import {
  BIKE_PARK,
  BRAZIERS,
  BRIDGE,
  CHEST,
  CRYSTALS,
  HOUSES,
  JAHMAN,
  KEY_SPOT,
  NPC,
  RING,
  SKY,
  SPAWN,
  STORY_BOX,
  TAPES,
  TERRAIN_N,
  TERRAIN_SPAN,
  TOWER_GATE,
  footY,
  groundY,
  levelSpot,
  lowestGround,
  setRelief,
  hoverFloor,
  houseAabbs,
  onSky,
  surfaceY,
  TOWN,
  TOWN_PATH,
  onBridge,
  type Aabb,
  type House,
} from "./terrain";

export type Phase = "gate" | "play" | "pause";

export type IslandWorld = {
  sim: Sim;
  netScene: THREE.Scene;
  frame: (now: number, phase: Phase) => void;
  paintMap: (canvas: HTMLCanvasElement) => void;
  resize: () => void;
  dispose: () => void;
  applyShip: (id?: string) => void;
  toggleTapeScreen: () => void;
  requestTeacherDemo: (move: TeacherMove) => string;
  stopTeacherDemo: () => void;
};

function makeLabel(text: string) {
  const board = document.createElement("canvas");
  board.width = 512;
  board.height = 128;
  const ctx = board.getContext("2d");
  if (!ctx) return new THREE.Sprite();
  ctx.fillStyle = "rgba(16,32,39,0.8)";
  ctx.beginPath();
  ctx.roundRect(8, 28, 496, 72, 28);
  ctx.fill();
  ctx.fillStyle = "#f4efe4";
  ctx.font = "600 42px Outfit, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, 256, 64);
  const tex = new THREE.CanvasTexture(board);
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  sprite.scale.set(2.7, 0.68, 1);
  sprite.position.y = 2.3;
  return sprite;
}

type MaxhogController = {
  setMode: (mode: string) => unknown;
  setThrust: (value: number) => unknown;
  setGroundSpeed: (value: number) => unknown;
  setFlightMotion: (forward: number, vertical: number) => unknown;
  update: (time: number) => unknown;
  dispose: () => void;
};

let maxhogControlsScript: Promise<void> | null = null;

async function createMaxhogController(root: THREE.Object3D, mode: "pad" | "flight" = "pad") {
  const getFactory = () => (window as Window & {
    createMaxhogControls?: (root: THREE.Object3D, options?: { mode?: string }) => MaxhogController;
  }).createMaxhogControls;
  if (!getFactory()) {
    const oldScript = document.querySelector<HTMLScriptElement>('script[data-bcm-maxhog-controls]');
    if (oldScript && !getFactory() && (oldScript.dataset.loaded === "true" || (oldScript as HTMLScriptElement & {readyState?: string}).readyState === "complete")) oldScript.remove();
    if (!maxhogControlsScript) {
      maxhogControlsScript = new Promise<void>((resolve, reject) => {
        const url = shipUrl("ships/xsmall/maxhog/maxhog_controls.js");
        const existing = document.querySelector<HTMLScriptElement>('script[data-bcm-maxhog-controls]');
        const script = existing || document.createElement("script");
        if (existing?.dataset.loaded === "true" && getFactory()) {
          resolve();
          return;
        }
        script.addEventListener("load", () => {
          script.dataset.loaded = "true";
          if (getFactory()) resolve();
          else reject(new Error("Max Hog controller factory missing"));
        }, { once: true });
        script.addEventListener("error", () => {
          script.remove();
          reject(new Error("Max Hog controller failed to load"));
        }, { once: true });
        if (!existing) {
          script.src = url;
          script.async = true;
          script.dataset.bcmMaxhogControls = "true";
          document.head.appendChild(script);
        }
      }).catch((error) => {
        maxhogControlsScript = null;
        throw error;
      });
    }
    await maxhogControlsScript;
  }
  const factory = getFactory();
  if (!factory) throw new Error("Max Hog controller factory is unavailable");
  return factory(root, { mode });
}

function fireSprite() {
  const board = document.createElement("canvas");
  board.width = 64;
  board.height = 64;
  const ctx = board.getContext("2d");
  const tex = new THREE.CanvasTexture(board);
  if (ctx) {
    const g = ctx.createRadialGradient(32, 28, 2, 32, 28, 30);
    g.addColorStop(0, "rgba(255,226,170,0.95)");
    g.addColorStop(0.45, "rgba(226,91,58,0.55)");
    g.addColorStop(1, "rgba(226,91,58,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  sprite.scale.set(1.5, 1.9, 1);
  return sprite;
}

function sunSprite(color: string, size: number) {
  const board = document.createElement("canvas");
  board.width = 128;
  board.height = 128;
  const ctx = board.getContext("2d");
  const tex = new THREE.CanvasTexture(board);
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    g.addColorStop(0, color);
    g.addColorStop(0.4, color);
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  tex.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false }),
  );
  sprite.scale.set(size, size, 1);
  return sprite;
}

export function createIsland(
  canvas: HTMLCanvasElement,
  onProps?: () => void,
  onLoadError?: (error: unknown) => void,
  context: { planetSeed?: number; players?: CrewPerson[]; shipId?: string; planet?: string } = {},
): IslandWorld {
  // The relief must be chosen before the sim reads the ground under the spawn; then the planet's
  // own layout moves the houses, residents and quest places (layout.ts).
  setRelief(planetLook(context.planet).relief);
  applyLayout(context.planet);
  // Residents, quests and progress are the planet's own (IDEA-021).
  const sim = createSim(Number(context.planetSeed) >>> 0, planetLook(context.planet).id);
  // Sky, light, ground and sea of the planet this sector lands on (planet.ts).
  const planet = planetLook(context.planet);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  const host = canvas.parentElement ?? canvas;
  // Only cap known CPU rasterizers. Unknown drivers retain the normal resolution.
  const gl = renderer.getContext();
  const driver = gl.getExtension("WEBGL_debug_renderer_info");
  const softwareRaster = driver && /SwiftShader|llvmpipe|Microsoft Basic Render Driver/i.test(
    gl.getParameter(driver.UNMASKED_RENDERER_WEBGL),
  );
  renderer.shadowMap.enabled = false;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = planet.exposure;
  canvas.style.width = "100%";
  canvas.style.height = "100%";
  canvas.style.display = "block";
  canvas.style.touchAction = "none";

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(planet.background);
  scene.fog = new THREE.Fog(planet.fog.color, planet.fog.near, planet.fog.far);

  const camera = new THREE.PerspectiveCamera(58, 1, 0.12, 600);
  camera.position.set(16, 8, 58);
  const localLights = islandLights();
  const LOCAL = 1;
  camera.layers.enable(LOCAL);

  const hemi = new THREE.HemisphereLight(planet.hemi.sky, planet.hemi.ground, planet.hemi.intensity);
  const gold = sunSprite(planet.sunSprite.color, planet.sunSprite.size);
  gold.position.set(78, 42, -40);
  const rose = sunSprite(planet.moonSprite.color, planet.moonSprite.size);
  rose.position.set(-62, 30, -90);
  // Twinsun (owner 24.11.2026: "на Twinsun теперь 3 солнца"): the second sun replaces the moon sprite.
  scene.add(gold);
  if (!planet.extras?.twinSun) scene.add(rose);
  // Twinsun (owner 23.11.2026): a second sun, smaller and whiter, low over the sea.
  if (planet.extras?.twinSun) {
    const twin = sunSprite(planet.extras.twinSun.color, planet.extras.twinSun.size);
    twin.position.set(...planet.extras.twinSun.at);
    scene.add(twin);
  }
  // Specular on the water follows these lights. They sit on the sprites,
  // otherwise the glint lands to the left of the sun you actually see.
  const sun = new THREE.DirectionalLight(planet.sun.color, planet.sun.intensity);
  sun.position.copy(gold.position);
  sun.target.position.set(0, -0.55, 0);
  sun.castShadow = false;
  const fill = new THREE.DirectionalLight(planet.fill, 0.16);
  fill.position.copy(rose.position);
  fill.target.position.set(0, -0.55, 0);
  scene.add(hemi, sun, sun.target, fill, fill.target);

  const skyGeo = new THREE.SphereGeometry(420, 20, 12);
  const skyPos = skyGeo.getAttribute("position");
  const skyCol = new Float32Array(skyPos.count * 3);
  const top = new THREE.Color(planet.sky.top);
  const mid = new THREE.Color(planet.sky.mid);
  const low = new THREE.Color(planet.sky.low);
  const c = new THREE.Color();
  for (let i = 0; i < skyPos.count; i++) {
    const y = skyPos.getY(i) / 420;
    if (y > 0.15) c.copy(mid).lerp(top, Math.min(1, (y - 0.15) / 0.85));
    else c.copy(low).lerp(mid, Math.min(1, (y + 0.35) / 0.5));
    skyCol[i * 3] = c.r;
    skyCol[i * 3 + 1] = c.g;
    skyCol[i * 3 + 2] = c.b;
  }
  skyGeo.setAttribute("color", new THREE.BufferAttribute(skyCol, 3));
  const sky = new THREE.Mesh(
    skyGeo,
    new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  scene.add(sky);
  const night = islandNightPalette(planet.id);
  const nightTint = new THREE.Color(night.tint), nightFog = new THREE.Color(night.fog);
  const dayFog = new THREE.Color(planet.fog.color), dayBackground = new THREE.Color(planet.background);
  const skyMaterial = sky.material as THREE.MeshBasicMaterial;
  const fog = scene.fog as THREE.Fog;
  // T10/T23: use the original gradient underneath two optional library maps.
  // Same sphere geometry, no new light, no extra draw when a layer is invisible.
  const skyFiles = islandSkyFiles(planet.id);
  const skyLayers = {
    day: new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
    night: new THREE.MeshBasicMaterial({ side: THREE.BackSide, transparent: true, opacity: 0, depthWrite: false, fog: false }),
  };
  const skyOverlays = {
    day: new THREE.Mesh(skyGeo, skyLayers.day),
    night: new THREE.Mesh(skyGeo, skyLayers.night),
  };
  skyOverlays.day.renderOrder = -20;
  skyOverlays.night.renderOrder = -19;
  skyOverlays.day.visible = skyOverlays.night.visible = false;
  sky.add(skyOverlays.day, skyOverlays.night);
  // Sample only the Pearce reference sky; keep all other existing planet looks.
  let pearceSolarBucket = NaN;
  let pearceSolar = pearceSolarSample(0);
  function updateDayNight() {
    const n = islandNightAmount(sim.daySeconds,planet.id);
    skyMaterial.color.setRGB(1, 1, 1).lerp(nightTint, n);
    skyLayers.day.opacity = .85 * (1 - n);
    skyLayers.night.opacity = n;
    skyOverlays.day.visible = !!skyLayers.day.map && skyLayers.day.opacity > .002;
    skyOverlays.night.visible = !!skyLayers.night.map && skyLayers.night.opacity > .002;
    fog.color.copy(dayFog).lerp(nightFog, n);
    (scene.background as THREE.Color).copy(dayBackground).lerp(nightFog, n);
    sun.intensity = planet.sun.intensity * (1 - n * (1 - night.sun));
    hemi.intensity = planet.hemi.intensity * (1 - n * (1 - night.hemi));
    gold.material.opacity = 1 - n * 0.88;
    if (ISLAND_SKY_CLOCK[planet.id]) {
      const bucket = Math.floor(sim.daySeconds * 10);
      if (bucket !== pearceSolarBucket) {
        pearceSolarBucket = bucket;
        pearceSolar = islandSolarSample(sim.daySeconds, planet.id);
        gold.position.set(100 * pearceSolar.east, 100 * pearceSolar.up, -100 * pearceSolar.north);
        sun.position.copy(gold.position);
      }
      gold.visible = pearceSolar.up > 0.00001;
      // The direct light follows the visible disk, never lights from below ground.
      // Ambient/moon and existing authored twilight palette remain independent.
      sun.intensity = planet.sun.intensity * pearceSolar.daylight;
    }
  }

  const geos = new Set<THREE.BufferGeometry>();
  const detailUpdates: Array<(eye: THREE.Vector3) => void> = [];
  const mats = new Set<THREE.Material>();
  geos.add(skyGeo); mats.add(skyMaterial); mats.add(skyLayers.day); mats.add(skyLayers.night);
  // T24: one reusable anchor, three authored visual states; no new collision.
  const cargoRoot = new THREE.Group(); cargoRoot.visible = false;
  scene.add(cargoRoot);
  const cargoGeo = new THREE.BoxGeometry(1.15, 1.15, 1.15);
  const cargoMat = new THREE.MeshStandardMaterial({ color: 0xffb52f, emissive: 0xa85b05, emissiveIntensity: .38, roughness: .65 });
  const cargoMesh = new THREE.Mesh(cargoGeo, cargoMat); cargoMesh.position.y = .6;
  cargoRoot.add(cargoMesh);
  geos.add(cargoGeo); mats.add(cargoMat);
  const cargoModels = new Map<string, THREE.Object3D>();
  const presentCargo = createCargoPresentation();
  let cargoPhase: "falling" | "closed" | "open" | null = null;
  let cargoOpenAt=0;
  let cargoOpenModel:THREE.Object3D|undefined;
  function trackLibraryResources(model: THREE.Object3D, dispose: boolean) {
    const gs = new Set<THREE.BufferGeometry>(), ms = new Set<THREE.Material>();
    model.traverse(obj => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      gs.add(mesh.geometry);
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => ms.add(m));
    });
    gs.forEach(g => dispose ? g.dispose() : geos.add(g));
    ms.forEach(m => dispose ? m.dispose() : mats.add(m));
  }
  // Planet Opus: the spark store, sparks, wardens and bolts of the carpet loop (IDEA-026 step 1).
  const loader = new GLTFLoader();
  const opusLook = sim.carpet ? createOpusLook(scene, sim.carpet, surfaceY, { geos, mats }, loader) : null;
  // Fable: spore pods and the vines of the living planet (planet-rules.ts, fable-look.ts).
  const fableLook = sim.rules.living ? createFableLook(scene, sim.body, surfaceY, { geos, mats }) : null;

  // A planet with its own design (Fable) adds a night sky, a ringed moon,
  // aurora curtains and light motes. Three draw calls for stars, motes and
  // curtains each; nothing here runs for the planets without extras.
  const skyFx = new THREE.Group();
  let planetFx: ((elapsed: number) => void) | null = null;
  if (planet.extras) {
    const extras = planet.extras;
    scene.add(skyFx);
    const rand = createSeededRandom(Number(context.planetSeed) >>> 0, "planet-fx-" + planet.id);
    if (extras.ring) {
      const board = document.createElement("canvas");
      board.width = 512;
      board.height = 192;
      const ctx = board.getContext("2d");
      if (ctx) {
        ctx.strokeStyle = extras.ring;
        for (const [rx, ry, w, a] of [[240, 58, 3.5, 0.8], [214, 51, 2, 0.5], [192, 45, 1.2, 0.32]] as const) {
          ctx.globalAlpha = a;
          ctx.lineWidth = w;
          ctx.beginPath();
          ctx.ellipse(256, 96, rx, ry, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
      const tex = new THREE.CanvasTexture(board);
      tex.colorSpace = THREE.SRGBColorSpace;
      const ring = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, fog: false, rotation: 0.32 }),
      );
      ring.scale.set(planet.sunSprite.size * 2.5, planet.sunSprite.size * 0.94, 1);
      ring.position.copy(gold.position);
      scene.add(ring);
    }
    if (extras.stars > 0) {
      const pos = new Float32Array(extras.stars * 3);
      const col = new Float32Array(extras.stars * 3);
      for (let i = 0; i < extras.stars; i++) {
        // Upper dome only, thinner towards the bright horizon.
        const up = 0.12 + 0.88 * Math.sqrt(rand());
        const ring = Math.sqrt(1 - up * up);
        const a = rand() * Math.PI * 2;
        pos[i * 3] = Math.cos(a) * ring * 400;
        pos[i * 3 + 1] = up * 400;
        pos[i * 3 + 2] = Math.sin(a) * ring * 400;
        const warm = rand();
        const lum = 0.55 + rand() * 0.45;
        col[i * 3] = lum * (0.8 + warm * 0.2);
        col[i * 3 + 1] = lum * 0.9;
        col[i * 3 + 2] = lum * (1 - warm * 0.25);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: 1.7, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false, transparent: true, opacity: 0.95,
      });
      geos.add(geo);
      mats.add(mat);
      skyFx.add(new THREE.Points(geo, mat));
    }
    const curtains: THREE.Mesh[] = [];
    if (extras.aurora) {
      const lowC = new THREE.Color(extras.aurora.low);
      const highC = new THREE.Color(extras.aurora.high);
      const mat = new THREE.MeshBasicMaterial({
        vertexColors: true, side: THREE.DoubleSide, fog: false, depthWrite: false, transparent: true,
        blending: THREE.AdditiveBlending, opacity: 0.55,
      });
      mats.add(mat);
      for (let k = 0; k < 3; k++) {
        const seg = 44;
        const rows = [0, 0.22, 0.6, 1];
        const pos = new Float32Array((seg + 1) * rows.length * 3);
        const col = new Float32Array((seg + 1) * rows.length * 3);
        const idx: number[] = [];
        const start = rand() * Math.PI * 2;
        const sweep = 1.3 + rand() * 0.9;
        const baseEl = 0.2 + k * 0.1;
        const waveA = 2 + rand() * 3;
        const waveP = rand() * 6;
        for (let s = 0; s <= seg; s++) {
          const t = s / seg;
          const az = start + t * sweep + Math.sin(t * waveA * 2 + waveP) * 0.06;
          const edge = Math.sin(t * Math.PI); // fades to nothing at both ends
          for (let r = 0; r < rows.length; r++) {
            const el = baseEl + Math.sin(t * waveA + waveP) * 0.04 + rows[r] * (0.24 + 0.08 * Math.sin(t * 9 + k));
            const o = (s * rows.length + r) * 3;
            pos[o] = Math.cos(az) * Math.cos(el) * 380;
            pos[o + 1] = Math.sin(el) * 380;
            pos[o + 2] = Math.sin(az) * Math.cos(el) * 380;
            // Additive: black = invisible, so the bottom and top rows fade out.
            const glow = (r === 1 ? 1 : r === 2 ? 0.7 : 0) * edge * (0.75 + 0.25 * Math.sin(t * 23 + k * 2));
            c.copy(lowC).lerp(highC, r === 2 ? 0.85 : 0.1).multiplyScalar(glow);
            col[o] = c.r;
            col[o + 1] = c.g;
            col[o + 2] = c.b;
          }
          if (s < seg) {
            for (let r = 0; r < rows.length - 1; r++) {
              const a0 = s * rows.length + r;
              const b0 = a0 + rows.length;
              idx.push(a0, b0, a0 + 1, a0 + 1, b0, b0 + 1);
            }
          }
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
        geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
        geo.setIndex(idx);
        geos.add(geo);
        const curtain = new THREE.Mesh(geo, mat);
        curtains.push(curtain);
        skyFx.add(curtain);
      }
    }
    let motes: THREE.Points | null = null;
    if (extras.motes) {
      const count = extras.motes.count;
      const pos = new Float32Array(count * 3);
      for (let i = 0; i < count; i++) {
        const r = 6 + Math.sqrt(rand()) * 52;
        const a = rand() * Math.PI * 2;
        const x = Math.cos(a) * r;
        const z = Math.sin(a) * r;
        pos[i * 3] = x;
        pos[i * 3 + 1] = Math.max(0, groundY(x, z)) + 0.7 + rand() * 5.5;
        pos[i * 3 + 2] = z;
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      // A soft round dot; without a map a point is a hard square.
      const dot = document.createElement("canvas");
      dot.width = 32;
      dot.height = 32;
      const dctx = dot.getContext("2d");
      if (dctx) {
        const glow = dctx.createRadialGradient(16, 16, 0, 16, 16, 16);
        glow.addColorStop(0, "rgba(255,255,255,1)");
        glow.addColorStop(0.35, "rgba(255,255,255,0.55)");
        glow.addColorStop(1, "rgba(255,255,255,0)");
        dctx.fillStyle = glow;
        dctx.fillRect(0, 0, 32, 32);
      }
      const dotTex = new THREE.CanvasTexture(dot);
      const freeDot = () => dotTex.dispose();
      const mat = new THREE.PointsMaterial({
        map: dotTex, color: extras.motes.color, size: 0.42, sizeAttenuation: true, transparent: true, opacity: 0.9,
        blending: THREE.AdditiveBlending, depthWrite: false, fog: true,
      });
      geos.add(geo);
      mats.add(mat);
      mat.addEventListener("dispose", freeDot);
      motes = new THREE.Points(geo, mat);
      scene.add(motes);
    }
    // Owner 17.12 (Twinsun): drifting sand skims the ground around the player,
    // motion over the texture seams. One draw call; positions are a pure
    // function of time (sand-drift.ts), refilled each frame.
    let drift: { data: SandDrift; pos: Float32Array; attr: THREE.BufferAttribute } | null = null;
    if (extras.drift) {
      const data = createSandDrift(extras.drift.count, Number(context.planetSeed) >>> 0, 18);
      const pos = new Float32Array(data.count * 3);
      const geo = new THREE.BufferGeometry();
      const attr = new THREE.BufferAttribute(pos, 3);
      attr.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute("position", attr);
      const grain = document.createElement("canvas");
      grain.width = 16;
      grain.height = 16;
      const gctx = grain.getContext("2d");
      if (gctx) {
        const g = gctx.createRadialGradient(8, 8, 0, 8, 8, 8);
        g.addColorStop(0, "rgba(255,255,255,1)");
        g.addColorStop(0.5, "rgba(255,255,255,0.6)");
        g.addColorStop(1, "rgba(255,255,255,0)");
        gctx.fillStyle = g;
        gctx.fillRect(0, 0, 16, 16);
      }
      const grainTex = new THREE.CanvasTexture(grain);
      const mat = new THREE.PointsMaterial({
        map: grainTex, color: extras.drift.color, size: 0.22, sizeAttenuation: true, transparent: true, opacity: 0.85,
        depthWrite: false, fog: true,
      });
      mat.addEventListener("dispose", () => grainTex.dispose());
      geos.add(geo);
      mats.add(mat);
      const points = new THREE.Points(geo, mat);
      points.name = "twinsun-sand-drift";
      // The box follows the player; a stale bounding sphere would cull it.
      points.frustumCulled = false;
      scene.add(points);
      drift = { data, pos, attr };
    }
    planetFx = (elapsed) => {
      skyFx.position.copy(camera.position);
      curtains.forEach((curtain, k) => {
        curtain.rotation.y = elapsed * (0.006 + k * 0.003) * (k % 2 ? -1 : 1);
        curtain.scale.y = 1 + Math.sin(elapsed * 0.35 + k * 1.7) * 0.06;
      });
      if (motes) {
        motes.position.y = Math.sin(elapsed * 0.5) * 0.35;
        motes.rotation.y = elapsed * 0.015;
        (motes.material as THREE.PointsMaterial).opacity = 0.7 + Math.sin(elapsed * 1.3) * 0.2;
      }
      if (drift) {
        sandDriftFill(drift.data, elapsed, sim.x, sim.z, surfaceY, drift.pos);
        drift.attr.needsUpdate = true;
      }
    };
  }
  const track = (mesh: THREE.Mesh) => {
    geos.add(mesh.geometry);
    const mat = mesh.material;
    if (Array.isArray(mat)) mat.forEach((m) => mats.add(m));
    else mats.add(mat);
  };

  // Reuse town batches for both the trim and masonry.
  const valley = planet.relief === "fable";
  const desert = planet.relief === "twinsun";
  const houseStyle = currentLayout().style;
  const wallMat = new THREE.MeshStandardMaterial({ color: valley ? 0xe9dec3 : desert ? 0xe9aa71 : houseStyle.wall, roughness: 0.92 });
  const roofMat = new THREE.MeshStandardMaterial({
    color: valley ? 0x277975 : desert ? 0xa84227 : houseStyle.roof,
    roughness: 0.86,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const floorMat = new THREE.MeshStandardMaterial({ color: houseStyle.floor, roughness: 0.95 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xb7aea0, roughness: 0.8 });
  const pathMat = new THREE.MeshStandardMaterial({
    color: 0xd2b48c,
    roughness: 1,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b3f2c, roughness: 0.8 });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xe4a322,
    emissive: 0x6a4a10,
    emissiveIntensity: 0.35,
    roughness: 0.45,
    metalness: 0.2,
  });
  for (const m of [wallMat, roofMat, floorMat, stoneMat, pathMat, woodMat, goldMat]) mats.add(m);

  const windowMat = new THREE.MeshStandardMaterial({
    color: 0x174058, emissive: valley ? 0x175868 : 0x261841, roughness: .32,
  });
  mats.add(windowMat);
  const town = townBoxes(scene);
  const { addBox } = town;

  const span = TERRAIN_SPAN;
  const n = TERRAIN_N;
  const groundGeo = new THREE.BufferGeometry();
  const gPos = new Float32Array((n + 1) * (n + 1) * 3);
  const gCol = new Float32Array((n + 1) * (n + 1) * 3);
  const gWeights = new Float32Array((n + 1) * (n + 1) * 4);
  const sand = new THREE.Color(planet.ground.sand);
  const wet = new THREE.Color(planet.ground.wet);
  const rock = new THREE.Color(planet.ground.rock);
  const grass = new THREE.Color(planet.ground.grass);
  const vein = new THREE.Color();
  const index: number[] = [];
  for (let iz = 0; iz <= n; iz++) {
    for (let ix = 0; ix <= n; ix++) {
      const x = (ix / n - 0.5) * span;
      const z = (iz / n - 0.5) * span;
      const y = groundY(x, z);
      const o = (iz * (n + 1) + ix) * 3;
      gPos[o] = x;
      gPos[o + 1] = y;
      gPos[o + 2] = z;
      const slope = Math.abs(y - groundY(x + 1.2, z)) + Math.abs(y - groundY(x, z + 1.2));
      c.copy(sand);
      const wetMix = y < -.15 ? Math.min(1,(-.15-y)/1.2) : 0;
      const rockMix = slope > .45 ? Math.min(1,(slope-.45)/.8) : 0;
      const pondMix = Math.hypot(x-2.4,z+17)<8 && y>-.2 && y<.9 ? .55 : 0;
      const greenMix = islandGrassMix(planet, y, slope);
      c.lerp(wet,wetMix).lerp(rock,rockMix).lerp(grass,pondMix).lerp(grass,greenMix);
      gWeights.set(islandGroundWeights(wetMix,rockMix,1-(1-pondMix)*(1-greenMix)), (iz*(n+1)+ix)*4);
      // Luminous veins wander across the moss; they stop at the waterline.
      if (planet.extras?.veins != null && y > -0.1) {
        const v = Math.sin(x * 0.19 + Math.sin(z * 0.11) * 2.4) * Math.sin(z * 0.17 + Math.cos(x * 0.09) * 2.1);
        if (Math.abs(v) < 0.16) c.lerp(vein.setHex(planet.extras.veins), 0.7 * (1 - Math.abs(v) / 0.16));
      }
      gCol[o] = c.r;
      gCol[o + 1] = c.g;
      gCol[o + 2] = c.b;
      if (ix < n && iz < n) {
        const a = iz * (n + 1) + ix;
        const b = a + 1;
        const d = a + (n + 1);
        const e = d + 1;
        index.push(a, d, b, b, d, e);
      }
    }
  }
  groundGeo.setAttribute("position", new THREE.BufferAttribute(gPos, 3));
  groundGeo.setAttribute("color", new THREE.BufferAttribute(gCol, 3));
  groundGeo.setAttribute("bcmGroundWeights", new THREE.BufferAttribute(gWeights, 4));
  groundGeo.setIndex(index);
  groundGeo.computeVertexNormals();
  if (softwareRaster) {
    const submitGround = groundWindow(groundGeo, n);
    const matte = mattePaint();
    // World matrices are current here, including for alternate QA cameras.
    scene.onBeforeRender = (_renderer, _scene, view) => {
      submitGround(localLights.update(view));
      matte(scene);
    };
  }
  const groundMaterial = softwareRaster
    ? new THREE.MeshLambertMaterial({ vertexColors: true })
    : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  const ground = new THREE.Mesh(groundGeo, groundMaterial);
  const groundTextures: THREE.Texture[] = [];
  let terrainShaderReady = false;
  ground.receiveShadow = true;
  track(ground);
  scene.add(ground);

  const sea = new THREE.Mesh(
    new THREE.CircleGeometry(420, 48),
    new THREE.MeshStandardMaterial({
      color: planet.sea.color,
      roughness: planet.sea.roughness,
      metalness: planet.sea.roughness >= 1 ? 0 : 0.12,
      transparent: planet.sea.opacity < 1,
      opacity: planet.sea.opacity,
      emissive: planet.extras?.seaGlow ?? 0x000000,
      emissiveIntensity: planet.extras?.seaGlow != null ? 0.6 : 0,
    }),
  );
  sea.rotation.x = -Math.PI / 2;
  sea.position.y = -0.55;
  track(sea);
  scene.add(sea);

  const pad = new THREE.Mesh(new THREE.CylinderGeometry(7.4, 7.6, 0.1, 36), stoneMat);
  pad.position.set(0.4, groundY(0.4, 38) + 0.05, 38);
  pad.receiveShadow = true;
  track(pad);
  scene.add(pad);
  const padRing = new THREE.Mesh(new THREE.TorusGeometry(5.4, 0.08, 8, 40), goldMat);
  padRing.rotation.x = Math.PI / 2;
  padRing.position.set(0.4, groundY(0.4, 38) + 0.12, 38);
  track(padRing);
  scene.add(padRing);
  let landingPadModel: THREE.Object3D | null = null;

  // The return to Tower is a lighthouse with a door, not a floating ring.
  // The door faces +Z, toward the landing pad the player walks in from.
  const towerGateY = groundY(TOWER_GATE.x, TOWER_GATE.z);
  const beacon = new THREE.Group();
  beacon.name = "tower-beacon";
  beacon.position.set(TOWER_GATE.x, towerGateY, TOWER_GATE.z);
  const beaconWhite = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.72 });
  const beaconRed = new THREE.MeshStandardMaterial({ color: 0xc4493a, roughness: 0.62 });
  const beaconDoor = new THREE.MeshStandardMaterial({ color: 0x24343c, roughness: 0.55 });
  mats.add(beaconWhite);
  mats.add(beaconRed);
  mats.add(beaconDoor);
  const beaconStandIn: THREE.Object3D[] = [];
  const addBeacon = (mesh: THREE.Mesh, standIn: boolean) => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    track(mesh);
    beacon.add(mesh);
    if (standIn) beaconStandIn.push(mesh);
    return mesh;
  };
  const basalt = basaltBeacon(planet.id);
  if (basalt) {
    beacon.name = "akenat-basalt-beacon";
    beaconWhite.color.setHex(0x504677);
    beaconRed.color.setHex(0x266b77);
    beaconRed.emissive.setHex(0x12615c);
    const stone: THREE.BufferGeometry[] = [], light: THREE.BufferGeometry[] = [];
    const fuse = (parts: THREE.BufferGeometry[], material: THREE.Material) => {
      // OctahedronGeometry is non-indexed. Match the indexed prisms before merging.
      for (const g of parts) if (!g.index) g.setIndex(Array.from({length:g.getAttribute("position").count},(_,i)=>i));
      const merged = mergeGeometries(parts);
      parts.forEach(g => g.dispose());
      addBeacon(new THREE.Mesh(merged,material),false);
    };
    for (const {x,z,r,height} of basalt.pillars) {
      stone.push(new THREE.CylinderGeometry(r*.83,r,height,6).translate(x,height/2,z));
      light.push(new THREE.CylinderGeometry(r*.84,r*.85,.10,6).translate(x,height+.05,z));
      stone.push(new THREE.ConeGeometry(r*.83,r*.62,6).translate(x,height+.1+r*.31,z));
    }
    // Recessed lintel, luminous jambs and two arrows point up from the door.
    stone.push(new THREE.BoxGeometry(1.62,2.65,1.35).translate(0,1.325,.57));
    for (const side of [-1,1]) {
      light.push(new THREE.BoxGeometry(.055,2.26,.04).translate(side*.68,1.2,1.49));
      for (const y of [2.55,2.92]) {
        light.push(new THREE.BoxGeometry(.65,.085,.07).rotateZ(-side*.53).translate(side*.27,y,1.31));
      }
    }
    light.push(new THREE.OctahedronGeometry(1).scale(.72,1.11,.72).translate(0,7.43,-.34));
    fuse(stone,beaconWhite);
    fuse(light,new THREE.MeshBasicMaterial({color:basalt.lamp}));
  } else {
    addBeacon(new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.45, 6.6, 12), beaconWhite), true).position.y = 3.3;
    const beaconStripe = addBeacon(new THREE.Mesh(new THREE.CylinderGeometry(1.22, 1.38, 0.72, 12), beaconRed), true);
    beaconStripe.position.y = 4.6;
    const beaconLamp = addBeacon(
      new THREE.Mesh(
        new THREE.CylinderGeometry(1.35, 1.35, 1.15, 12),
        new THREE.MeshStandardMaterial({
          color: 0xffe08a,
          emissive: 0xe4a322,
          emissiveIntensity: 0.85,
          roughness: 0.35,
        }),
      ),
      true,
    );
    beaconLamp.position.y = 7.05;
    addBeacon(new THREE.Mesh(new THREE.ConeGeometry(1.55, 1.15, 12), beaconRed), true).position.y = 8.15;
  }
  const beaconDoorMesh = addBeacon(new THREE.Mesh(new THREE.BoxGeometry(1.2, 2.2, 0.16), beaconDoor), false);
  beaconDoorMesh.position.set(0, 1.15, 1.35);
  addBeacon(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.22), beaconRed), false).position.set(-0.68, 1.15, 1.36);
  addBeacon(new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.35, 0.22), beaconRed), false).position.set(0.68, 1.15, 1.36);
  scene.add(beacon);
  const towerPortalLabel = makeLabel("МАЯК · ПОДЪЁМ");
  towerPortalLabel.position.set(TOWER_GATE.x, towerGateY + 9.2, TOWER_GATE.z);
  towerPortalLabel.scale.set(8.2, 2.05, 1);
  scene.add(towerPortalLabel);
  const towerPortalLight = new THREE.PointLight(basalt?.lamp ?? 0xffd27a, 2.1, 24, 2);
  towerPortalLight.position.set(TOWER_GATE.x, towerGateY + 7.1, TOWER_GATE.z);
  scene.add(towerPortalLight);

  for (const [px, pz] of TOWN_PATH) {
    const y = groundY(px, pz);
    addBox(px, y + 0.05, pz, 3.1, 0.06, 3.6, pathMat);
  }

  const archiveDoor = { mesh: null as THREE.Mesh | null };
  for (const house of HOUSES) {
    const boxes = houseAabbs(house, false);
    for (const box of boxes) {
      const sx = box.maxX - box.minX;
      const sy = box.maxY - box.minY;
      const sz = box.maxZ - box.minZ;
      const roof = box.minY > groundY(house.x, house.z) + 1.5;
      addBox(
        (box.minX + box.maxX) / 2,
        (box.minY + box.maxY) / 2,
        (box.minZ + box.maxZ) / 2,
        sx,
        sy,
        sz,
        roof ? roofMat : wallMat,
      );
    }
    const y0 = groundY(house.x, house.z);
    addBox(house.x, y0 + 0.04, house.z, house.w - 1.1, 0.08, house.d - 1.1, floorMat);
    dressDoor(house, y0);
    dressFacade(addBox, house, y0, planet.relief, woodMat, roofMat, windowMat);
    if (house.id === "archive") {
      const slab = doorSlab(house, y0);
      archiveDoor.mesh = slab;
    }
    if (houseStyle.dome === house.id) {
      const radius = Math.min(house.w, house.d) * 0.42;
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(radius, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.55, metalness: 0.15 }),
      );
      dome.position.set(house.x, y0 + house.h + 0.28, house.z);
      dome.name = "house-dome-" + house.id;
      scene.add(dome);
      track(dome);
      // The slot of the telescope, a dark band across the dome.
      addBox(house.x, y0 + house.h + 0.28 + radius * 0.55, house.z, radius * 2.04, radius * 0.9, 0.45, woodMat);
    }
  }

  function dressDoor(house: House, y0: number) {
    const gap = 1.7;
    const top = y0 + 2.42;
    if (house.door === "e" || house.door === "w") {
      const x = house.door === "e" ? house.x + house.w / 2 : house.x - house.w / 2;
      addBox(x, top, house.z, 0.28, 0.16, gap, goldMat);
      addBox(x, y0 + 1.15, house.z - gap / 2, 0.22, 2.3, 0.16, goldMat);
      addBox(x, y0 + 1.15, house.z + gap / 2, 0.22, 2.3, 0.16, goldMat);
    } else {
      const z = house.door === "n" ? house.z + house.d / 2 : house.z - house.d / 2;
      addBox(house.x, top, z, gap, 0.16, 0.28, goldMat);
      addBox(house.x - gap / 2, y0 + 1.15, z, 0.16, 2.3, 0.22, goldMat);
      addBox(house.x + gap / 2, y0 + 1.15, z, 0.16, 2.3, 0.22, goldMat);
    }
  }

  function doorSlab(house: House, y0: number) {
    const x = house.x + house.w / 2 - 0.08;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.25, 1.58), woodMat);
    door.position.set(x, y0 + 1.15, house.z);
    track(door);
    scene.add(door);
    return door;
  }

  const crate = (id: string, dx: number, dz: number, w: number, h: number, d: number) => {
    const house = HOUSES.find((item) => item.id === id);
    if (!house) return;
    const x = house.x + dx;
    const z = house.z + dz;
    addBox(x, groundY(x, z) + h / 2 + 0.1, z, w, h, d, woodMat);
  };
  crate("sera", -1.6, -0.8, 1.1, 0.7, 0.6);
  crate("home", 1.2, -0.8, 0.9, 0.55, 0.55);
  crate("archive", -2.0, -1.2, 0.8, 0.9, 0.5);

  town.build();

  const ring = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.11, 10, 36), goldMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.set(RING.x, groundY(RING.x, RING.z) + 2.3, RING.z);
  track(ring);
  scene.add(ring);

  const screenMat = new THREE.MeshStandardMaterial({
    color: 0x1c2430,
    emissive: 0xffffff,
    emissiveIntensity: 0,
    roughness: 0.4,
    metalness: 0,
    depthTest: true,
    depthWrite: true,
    side: THREE.FrontSide,
  });
  mats.add(screenMat);
  const story = new THREE.Group();
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.28), woodMat);
  cabinet.position.y = 0.72;
  const screen = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.42, 0.04), screenMat);
  screen.position.set(0, 0.76, -0.15);
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.42, 0.34), stoneMat);
  stand.position.y = 0.21;
  const antenna = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.28, 0.04), goldMat);
  antenna.position.set(0.28, 1.12, 0);
  story.add(stand, cabinet, screen, antenna);
  story.position.set(STORY_BOX.x, groundY(STORY_BOX.x, STORY_BOX.z), STORY_BOX.z);
  story.rotation.y = Math.PI / 2;
  scene.add(story);
  story.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) track(mesh);
  });

  const tapeVideo = document.createElement("video");
  tapeVideo.crossOrigin = "anonymous";
  tapeVideo.playsInline = true;
  tapeVideo.setAttribute("playsinline", "");
  tapeVideo.preload = "none";
  tapeVideo.loop = false;
  tapeVideo.onended = () => {
    sim.tapePhase = "spent";
  };
  const tapeTex = new THREE.VideoTexture(tapeVideo);
  tapeTex.colorSpace = THREE.SRGBColorSpace;
  let cassetteHome = new THREE.Vector3();
  let cassette: THREE.Group | null = null;
  let terminalModel: THREE.Object3D | null = null;
  let terminalScreen: THREE.Mesh | null = null;
  let cassetteModel: THREE.Object3D | null = null;

  TAPES.forEach((tape) => {
    if (tape.x === null || tape.z === null) return;
    const shell = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.16, 0.05),
      new THREE.MeshStandardMaterial({ color: 0x1a1c22, roughness: 0.55, metalness: 0.2 }),
    );
    const label = new THREE.Mesh(
      new THREE.BoxGeometry(0.16, 0.08, 0.01),
      new THREE.MeshStandardMaterial({ color: 0xc4493a, roughness: 0.6 }),
    );
    label.position.z = -0.03;
    cassette = new THREE.Group();
    cassette.add(shell, label);
    track(shell); track(label);
    cassette.position.set(tape.x, groundY(tape.x, tape.z) + 0.1, tape.z);
    cassette.rotation.y = 0.4;
    cassetteHome = cassette.position.clone();
    scene.add(cassette);
  });

  const pilot = new THREE.Group();
  const cloth = new THREE.MeshStandardMaterial({ color: 0x24343c, roughness: 0.7 });
  const suit = new THREE.MeshStandardMaterial({ color: 0xd7b48a, roughness: 0.62 });
  const visor = new THREE.MeshStandardMaterial({
    color: 0x17313b,
    emissive: 0xe4a322,
    emissiveIntensity: 0.45,
    roughness: 0.2,
    metalness: 0.5,
  });
  mats.add(cloth);
  mats.add(suit);
  mats.add(visor);
  const legGeo = new THREE.BoxGeometry(0.2, 0.62, 0.2);
  const legL = new THREE.Mesh(legGeo, cloth);
  legL.position.set(-0.13, 0.31, 0);
  const legR = new THREE.Mesh(legGeo, cloth);
  legR.position.set(0.13, 0.31, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.26), suit);
  torso.position.set(0, 0.82, 0);
  const helm = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), cloth);
  helm.position.set(0, 1.24, 0);
  const vis = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.09, 0.06), visor);
  vis.position.set(0, 1.24, -0.16);
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.3, 0.14), goldMat);
  pack.position.set(0, 0.86, 0.18);
  pilot.add(legL, legR, torso, helm, vis, pack);
  pilot.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh) {
      mesh.castShadow = true;
      track(mesh);
    }
  });
  scene.add(pilot);
  let crewRig: CrewRig | null = null;
  let crewSpecies = "";
  let ownPortrait: (() => void) | undefined;
  let rivalPortrait: (() => void) | undefined;

  /*
   * The B-boy training hall (owner 07.12.2026, bboy/battle.ts in the sim). The pilot's own body dances for player 1;
   * a second Crew body (the second crew member's race, or another race) stands beside it and dances for player 2.
   * While a game runs both face the camera; the 99 and the freeze come from the mocap take, toprock from the rig.
   */
  type Dancer = {
    body: THREE.Object3D; rig: CrewRig; dance: CrewDance | null; turned: boolean;
    poseKey?: string; poseClipT?: number;
    blend?: { elapsed: number; pos: THREE.Vector3; quat: THREE.Quaternion; joints: THREE.Quaternion[] };
  };
  const rivalSpot = new THREE.Group();
  rivalSpot.visible = false;
  scene.add(rivalSpot);
  let rival: Dancer | null = null;
  let rivalLoading = false;
  let ownDancer: Dancer | null = null;
  function rivalSpecies() {
    const people = crewSelection()?.players || context.players;
    const second = people?.filter((person) => person.species)[1]?.species;
    if (second) return second;
    return /profound|punaab/i.test(crewSpecies) ? "human" : "profound";
  }
  /** The NFT card's cloth colours (the same cached cut-out the portrait uses); none within 2.5 s → by name. */
  async function nftPalette(person?: CrewPerson): Promise<NftPalette | undefined> {
    const cutout = (globalThis as { BCMCrewCore?: { crewCutout?: (image: string) => Promise<{ canvas: HTMLCanvasElement }> } }).BCMCrewCore?.crewCutout;
    if (!person?.image || !cutout) return undefined;
    try {
      const result = await Promise.race([cutout(person.image), new Promise<null>((r) => setTimeout(() => r(null), 2500))]);
      return result?.canvas ? crewPalette(result.canvas) : undefined;
    } catch { return undefined; }
  }
  async function loadIslandCrew(species: string, person?: CrewPerson) {
    const legacy = characterPath(species);
    // Owner 17.12 (P3): a Punaab wears the body of its own colour among the race's variants, not always the first.
    const variant = punaabLine(species) ? punaabBody(species, person, await nftPalette(person)) : null;
    if (variant && variant.index > 0) {
      try { return await loader.loadAsync(shipUrl(variant.file)); } catch { /* keep the base body below */ }
    }
    try {
      return await loader.loadAsync(shipUrl(legacy.replace("_prototype.glb", "_prototype_jointed.glb")));
    } catch {
      return loader.loadAsync(shipUrl(legacy));
    }
  }
  async function loadRival() {
    if (rival || rivalLoading) return;
    rivalLoading = true;
    try {
      const species = rivalSpecies();
      const gltf = await loadIslandCrew(species, (crewSelection()?.players || context.players)?.filter(person => person.species)[1]);
      if (!alive) return;
      const body = gltf.scene;
      fitHeight(body, characterHeight(species));
      solidify(body);
      const people = crewSelection()?.players || context.players;
      rivalPortrait = attachCrewPortrait(body,people?.filter(person => person.species)[1]);
      body.rotation.y = 0;
      rivalSpot.add(body);
      rival = { body, rig: bindCrewRig(body, species), dance: null, turned: true };
      void dressRival(body);
    } catch (err) {
      console.warn("BCM hall rival skipped", err);
    } finally {
      rivalLoading = false;
    }
  }
  /** The second person of the player's Crew takes the place of the race model as soon as the figure is built. */
  async function dressRival(stand: THREE.Object3D) {
    const person = await islandPerson(crewSelection()?.players || context.players, 1);
    const wanted = () => alive && rival?.body === stand, body = await personBody(THREE, person, wanted);
    if (!body || !person?.species) return;
    fitHeight(body, characterHeight(person.species));
    rivalPortrait?.(); rivalPortrait = () => freePerson(body);
    rivalSpot.remove(stand); rivalSpot.add(body);
    rival = { body, rig: bindCrewRig(body, person.species), dance: null, turned: true };
  }
  /** Pose one dancer for this frame: `active` dances the battle's move, otherwise it stands and breathes. */
  function poseDancer(d: Dancer, active: boolean, move: string, clipT: number, dt: number, tut?: import("../bboy/tutting").TutFlow) {
    if (!d.turned) {
      // Face the camera (the pilot's back is to it); bind the mocap facing that way.
      d.body.rotation.y = 0;
      d.turned = true;
    }
    const mocap = active && (move === "99" || move === "freeze");
    const poseKey = active ? move : "idle";
    if (d.poseKey !== poseKey || (mocap && Math.abs(clipT - (d.poseClipT ?? clipT)) > 0.25)) {
      // Blend from the actually displayed pose, including a freeze or a queued restart of the same take.
      d.blend = { elapsed: 0, pos: d.body.position.clone(), quat: d.body.quaternion.clone(),
        joints: d.rig.joints.map((j) => j.pivot.quaternion.clone()) };
    }
    d.poseKey = poseKey;
    d.poseClipT = clipT;
    if (mocap) {
      d.dance ??= bindCrewDance(d.body, d.rig.joints, CLIP_99 as DanceClip);
      d.dance.setTime(clipT);
    } else {
      d.dance?.stop();
      d.rig.setStance(active&&move==="toprock"?"dance":"walk");
      d.rig.update(active && move === "toprock" ? 1.4 : 0, dt);
      if(active&&move==="tutting"&&tut)d.rig.setTutting(tut);
    }
    const blend = d.blend;
    if (blend) {
      blend.elapsed += dt;
      const t = Math.min(1, blend.elapsed / 0.18);
      const k = t * t * (3 - 2 * t);
      d.body.position.lerp(blend.pos, 1 - k);
      d.body.quaternion.slerp(blend.quat, 1 - k);
      d.rig.joints.forEach((j, i) => j.pivot.quaternion.slerp(blend.joints[i], 1 - k));
      if (t >= 1) d.blend = undefined;
    }
  }
  function endDance() {
    if (ownDancer) {
      ownDancer.rig.setBow(0);
      ownDancer.dance?.stop();
      ownDancer.body.rotation.y = Math.PI;
      ownDancer.turned = false;
      ownDancer.poseKey = undefined;
      ownDancer.poseClipT = undefined;
      ownDancer.blend = undefined;
    }
    if (rival) {
      rival.rig.setBow(0);
      rival.dance?.stop();
      rival.poseKey = undefined;
      rival.poseClipT = undefined;
      rival.blend = undefined;
    }
    rivalSpot.visible = false;
  }
  let wasDancing = false;
  let danceRoom: DanceRoom | null = null;
  let jahmanLabel: THREE.Sprite | null = null;
  let jahmanPivot: THREE.Group | null = null;
  let jahmanModel: THREE.Object3D | null = null;
  let jahmanHome: { position: THREE.Vector3; quaternion: THREE.Quaternion } | null = null;
  let jahmanDancer: Dancer | null = null;
  let teacherDemo: { move: TeacherMove; dancer: Dancer; teacher: boolean; elapsed: number } | null = null;

  function hasTeachingRig(rig: CrewRig) {
    return [-1,1].every(side => rig.joints.some(j => j.side === side && j.kind === "hip") &&
      rig.joints.some(j => j.side === side && j.kind === "arm") &&
      rig.joints.some(j => j.side === side && (j.kind === "knee" || j.kind === "foot")));
  }
  function moveJahmanToHall() {
    if (!jahmanPivot || !danceRoom || jahmanHome) return;
    jahmanHome = { position: jahmanPivot.position.clone(), quaternion: jahmanPivot.quaternion.clone() };
    danceRoom.scene.add(jahmanPivot);
    if (jahmanLabel) jahmanLabel.visible = false;
    // Teacher on the dance mat's edge, not a permanently stationary DJ.
    jahmanPivot.position.set(-2.45, .035, -2.2);
    jahmanPivot.rotation.set(0, 0, 0);
  }
  function stopTeacherDemo() {
    if (!teacherDemo) return;
    const d = teacherDemo.dancer;
    d.dance?.stop();
    d.rig.update(false, .05);
    d.poseKey = undefined;
    d.poseClipT = undefined;
    d.blend = undefined;
    teacherDemo = null;
    if (jahmanPivot && jahmanHome) jahmanPivot.position.set(-2.45, .035, -2.2);
    acc = 0;
  }
  function restoreJahman() {
    stopTeacherDemo();
    if (!jahmanPivot || !jahmanHome) return;
    scene.add(jahmanPivot);
    if (jahmanLabel) jahmanLabel.visible = true;
    jahmanPivot.position.copy(jahmanHome.position);
    jahmanPivot.quaternion.copy(jahmanHome.quaternion);
    jahmanHome = null;
  }
  function requestTeacherDemo(move: TeacherMove) {
    if (sim.dance?.mode !== "solo" || sim.dance.bow || sim.dance.over || !danceRoom || !jahmanHome || !jahmanModel)
      return "JahMan: начни сольную тренировку и дождись учителя.";
    stopTeacherDemo();
    // The current JahMan GLB is a static mesh. Only use a future articulated
    // model with the existing named-joint contract; never rotate a whole statue
    // and call that a dance. The learner rig is an explicitly labelled fallback.
    if (!jahmanDancer && [-1,1].every(side => {
      const suffix = side > 0 ? "L" : "R";
      const thigh = jahmanModel!.children.find(n => n.name === "thigh_" + suffix);
      const arm = jahmanModel!.children.find(n => n.name === "upper_arm_" + suffix);
      return thigh?.children.some(n => n.name === "shin_" + suffix) &&
        arm?.children.some(n => n.name === "forearm_" + suffix);
    })) {
      const rig = bindCrewRig(jahmanModel, "human");
      if (hasTeachingRig(rig)) jahmanDancer = { body: jahmanModel, rig, dance: null, turned: true };
    }
    if (jahmanDancer) {
      teacherDemo = { move, dancer: jahmanDancer, teacher: true, elapsed: 0 };
      return "JahMan показывает элемент. Время тренировки остановлено.";
    }
    if (!crewBody || !crewRig || !hasTeachingRig(crewRig)) return "Для показа нужен подвижный скелет. Пока он не готов.";
    if (!ownDancer || ownDancer.body !== crewBody) ownDancer = { body: crewBody, rig: crewRig, dance: null, turned: false };
    teacherDemo = { move, dancer: ownDancer, teacher: false, elapsed: 0 };
    return "Учебный показ на риге экипажа: модель JahMan пока без скелета. Очки и время не расходуются.";
  }
  let islandFrames = 0, roomFrames = 0;

  const bike = new THREE.Group();
  bike.rotation.order = "YXZ";
  scene.add(bike);
  let bikeOff: THREE.Object3D | null = null;
  let bikeFull: THREE.Object3D | null = null;
  let bikeDriveController: MaxhogController | null = null;
  const hullLifetime = createIslandHullLifetime();
  const hullControllers = new Set<MaxhogController>();
  // Owner 17.12 (Twinsun) "никто не двигается": small ships from the catalogue
  // take turns crossing the sky (sky-traffic.ts). Hulls load once, after the
  // scene opens, and are owned by hullLifetime; between passes they are hidden.
  let skyTraffic: ((elapsed: number) => void) | null = null;
  let skyTrafficStats = () => ({ hulls: 0, visible: 0, files: [] as string[], pass: -1, at: null as number[] | null });
  if (planet.extras?.traffic) {
    const want = planet.extras.traffic.ships;
    const pool = PILOT_SHIPS.filter(ship => ship.id !== "maxhog" && ship.flightFile.startsWith("ships/"));
    const seed = Number(context.planetSeed) >>> 0;
    const picks = pool.length ? Array.from({ length: Math.min(want, pool.length) }, (_, k) => pool[(seed + k * 7) % pool.length]) : [];
    const flyers: THREE.Group[] = [];
    let centre: { index: number; x: number; y: number; z: number } | null = null;
    let climb = 0;
    void (async () => {
      for (const spec of picks) {
        try {
          const hull = (await loader.loadAsync(shipUrl(spec.flightFile))).scene;
          if (!hullLifetime.adopt(hull)) return;
          settleNose(hull, spec.nose);
          if (!fitLength(hull, spec.island * 2.2)) { hullLifetime.release(hull); continue; }
          const pivot = new THREE.Group();
          pivot.name = "twinsun-sky-traffic";
          pivot.userData.file = spec.flightFile;
          pivot.rotation.order = "YXZ";
          pivot.visible = false;
          pivot.add(hull);
          scene.add(pivot);
          flyers.push(pivot);
        } catch (err) {
          console.warn("BCM sky traffic skipped", spec.flightFile, err);
        }
      }
    })();
    skyTrafficStats = () => {
      const on = flyers.find(pivot => pivot.visible);
      return { hulls: flyers.length, visible: flyers.filter(pivot => pivot.visible).length, files: flyers.map(pivot => String(pivot.userData.file)), pass: centre?.index ?? -1, at: on ? [on.position.x, on.position.y, on.position.z] : null };
    };
    skyTraffic = (elapsed) => {
      const pass = trafficPass(elapsed, seed, flyers.length);
      flyers.forEach((pivot, k) => { pivot.visible = !!pass && pass.ship === k; });
      if (!pass) { centre = null; return; }
      if (!centre || centre.index !== pass.index) { centre = { index: pass.index, x: sim.x, y: Math.max(0, surfaceY(sim.x, sim.z)), z: sim.z }; climb = 0; }
      const pose = trafficPose(pass, centre.x, centre.y, centre.z);
      // Clear the mesas and the floating sky isle with its showcase ships: look
      // under the ship and a little ahead, and ease up (and back down) instead
      // of popping over the rock.
      const ahead = (dist: number) => {
        const x = pose.x - Math.sin(pose.yaw) * dist, z = pose.z - Math.cos(pose.yaw) * dist;
        const ground = Math.max(0, surfaceY(x, z)) + TRAFFIC_CLEARANCE;
        return Math.hypot(x - SKY.x, z - SKY.z) < 36 ? Math.max(ground, SKY.y + 16) : ground;
      };
      const need = Math.max(0, Math.max(ahead(0), ahead(18), ahead(36)) - pose.y);
      climb += (need - climb) * (need > climb ? 0.12 : 0.03);
      const pivot = flyers[pass.ship];
      pivot.position.set(pose.x, pose.y + climb, pose.z);
      pivot.rotation.set(0, pose.yaw, pose.bank);
    };
  }

  const crystalPivots: THREE.Object3D[] = [];
  const crystalMarkers: THREE.Object3D[] = [];
  /** IDEA-006: the loaded crab houses behind the crystal pivots. */
  const crabHousesInScene: CrabHouse[] = [];
  /** the sand ring that shows where a crab comes up, and its life */
  const crabPuffs: THREE.Mesh[] = [];
  /** BUG-117: the grains and the travelling mound of every crab */
  const crabSands: CrabSand[] = [];
  const puffT: number[] = [];
  /** the phase of a crab in the last frame, to see the change */
  const lastCrabPhase: string[] = [];
  let keyPivot: THREE.Object3D | null = null;
  let keyMarker: THREE.Object3D | null = null;
  const fireSprites: THREE.Object3D[] = [];
  const fireMarkers: THREE.Object3D[] = [];
  const fireLights: THREE.PointLight[] = [];
  let coinPivot: THREE.Object3D | null = null;
  const npcPivots: THREE.Object3D[] = [];
  let updateOrr: ReturnType<typeof equipOrr>;
  let escortPivot: THREE.Object3D|null=null;
  let escortGroundOffset=0,escortStride=0;

  const markerMat = new THREE.MeshStandardMaterial({
    color: 0xe4a322,
    emissive: 0xe4a322,
    emissiveIntensity: 0.55,
  });
  mats.add(markerMat);
  function marker(x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 5), markerMat);
    mesh.position.set(x, y, z);
    track(mesh);
    scene.add(mesh);
    return mesh;
  }

  let alive = true;
  // T08: a single existing terrain mesh, four 256px samplers, no additional draw.
  // Preserve the original color classification, including luminous veins, by
  // multiplying only the relative surface detail into the vertex color.
  const groundFiles = islandGroundFiles(planet.id);
  if (groundFiles.length === 4) {
    const tl = new THREE.TextureLoader();
    void Promise.allSettled(groundFiles.map(file=>tl.loadAsync(libraryUrl(file)))).then(results=>{
      const loaded = results.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
      if (!alive || loaded.length!==4 || loaded.some(tex=>tex.image.width>256||tex.image.height>256)) {
        loaded.forEach(tex=>tex.dispose());
        return;
      }
      loaded.forEach((tex,i)=>{
        tex.name=groundFiles[i];tex.colorSpace=THREE.SRGBColorSpace;
        tex.wrapS=tex.wrapT=THREE.RepeatWrapping;
        // A CPU rasterizer pays for every texel read: four layers, each with
        // 4x anisotropy and two mip levels, were a third of the whole frame.
        if (softwareRaster) tex.minFilter = THREE.LinearMipmapNearestFilter;
        else tex.anisotropy=Math.min(4,renderer.capabilities.getMaxAnisotropy());
        tex.needsUpdate=true;
        groundTextures.push(tex);
      });
      groundMaterial.onBeforeCompile = shader => {
        groundTextures.forEach((tex,i)=>{shader.uniforms["bcmGround"+i]={value:tex};});
        [sand,wet,rock,grass].forEach((color,i)=>{shader.uniforms["bcmBase"+i]={value:color};});
        shader.vertexShader=shader.vertexShader.replace("#include <common>", "#include <common>\nattribute vec4 bcmGroundWeights;\nvarying vec4 vBcmGroundWeights;\nvarying vec2 vBcmGroundUV;")
          .replace("#include <begin_vertex>","#include <begin_vertex>\nvBcmGroundWeights=bcmGroundWeights;\nvBcmGroundUV=position.xz*0.2;");
        shader.fragmentShader=shader.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec4 vBcmGroundWeights;\nvarying vec2 vBcmGroundUV;\nuniform sampler2D bcmGround0,bcmGround1,bcmGround2,bcmGround3;\nuniform vec3 bcmBase0,bcmBase1,bcmBase2,bcmBase3;")
          .replace("#include <color_fragment>", `#include <color_fragment>
            vec4 gw=vBcmGroundWeights;
            #ifdef BCM_CPU_GROUND
            #define BCM_G(t) texture2D(t,vBcmGroundUV).rgb
            #else
            // P4: a second rotated, off-scale sample hides the repeating tile seams.
            vec2 uvB=mat2(0.8,-0.6,0.6,0.8)*vBcmGroundUV*0.37+vec2(0.31,0.17);
            #define BCM_G(t) mix(texture2D(t,vBcmGroundUV).rgb,texture2D(t,uvB).rgb,0.45)
            #endif
            vec3 detail=BCM_G(bcmGround0)*gw.x+
              BCM_G(bcmGround1)*gw.y+
              BCM_G(bcmGround2)*gw.z+
              BCM_G(bcmGround3)*gw.w;
            vec3 base=bcmBase0*gw.x+bcmBase1*gw.y+bcmBase2*gw.z+bcmBase3*gw.w;
            diffuseColor.rgb*=mix(vec3(1.0),clamp(detail/max(base,vec3(0.035)),vec3(0.55),vec3(1.45)),0.75);
          `);
        if (softwareRaster) shader.defines = { ...shader.defines, BCM_CPU_GROUND: 1 };
        terrainShaderReady=true;
      };
      groundMaterial.customProgramCacheKey=()=> softwareRaster ? "bcm-ground-cpu-v1" : "bcm-ground-detail-v2";
      groundMaterial.needsUpdate=true;
    });
  }
  // T22: replace only the original visual pad; same anchor and top height.
  const landingPadFile = islandLandingPadFile(planet.id);
  if (landingPadFile) void loader.loadAsync(libraryUrl(landingPadFile)).then(gltf => {
    const model = gltf.scene;
    if (!alive) { trackLibraryResources(model, true); return; }
    // Original pad is 15.2m across. Keep the 24m authored slab inside it.
    const scale = .55;
    model.scale.setScalar(scale);
    model.position.set(pad.position.x, pad.position.y + .05 - .3 * scale, pad.position.z);
    model.name = landingPadFile;
    model.traverse(obj => {
      // Nine authored punctual lights would relight the whole island. The
      // emissive bulbs and beacon stay visible without additional light cost.
      if ((obj as THREE.Light).isLight) obj.visible = false;
    });
    if (gltf.animations.length === 0) {
      const batches = buildHullProxy(model, model);
      if (batches) {
        // These pads are static opaque GLBs. Keep the original material
        // objects and transforms, and submit one draw per material batch.
        for (const child of model.children) child.visible = false;
        model.add(batches);
      }
    }
    trackLibraryResources(model, false);
    scene.add(model);
    landingPadModel = model;
    pad.visible = padRing.visible = false;
  }).catch(() => { /* keep original landing pad */ });
  if (skyFiles) {
    const skyLoader = new THREE.TextureLoader();
    for (const phase of ["day", "night"] as const) {
      void skyLoader.loadAsync(libraryUrl(skyFiles[phase])).then(tex => {
        if (!alive) { tex.dispose(); return; }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.name = skyFiles[phase];
        skyLayers[phase].map = tex;
        skyLayers[phase].needsUpdate = true;
      }).catch(() => { /* original gradient remains */ });
    }
  }
  // T25: preserve the same anchor and material that drives the actual TV.
  // The authored screen has its own UVs; no extra video element or playback.
  void loader.loadAsync(libraryUrl("story_box/terminal.glb")).then(gltf => {
    const model = gltf.scene;
    const panel = model.getObjectByName("screen") as THREE.Mesh | undefined;
    if (!alive || !panel?.isMesh || !panel.geometry.getAttribute("uv")) {
      trackLibraryResources(model, true);
      return;
    }
    trackLibraryResources(model, false);
    panel.material = screenMat;
    model.name = "story_box/terminal.glb";
    [stand, cabinet, screen, antenna].forEach(part => { part.visible = false; });
    story.add(model);
    terminalModel = model;
    terminalScreen = panel;
  }).catch(() => { /* keep the working procedural TV */ });
  function loadStoryCassette(target: THREE.Group | null) {
    if (!target) return;
    const fallback = [...target.children];
    void loader.loadAsync(libraryUrl("story_box/cassette.glb")).then(gltf => {
      const model = gltf.scene;
      if (!alive) { trackLibraryResources(model, true); return; }
      trackLibraryResources(model, false);
      // The procedural cassette is centered; authored model has y=0 at base.
      model.position.y = -.08;
      model.name = "story_box/cassette.glb";
      fallback.forEach(part => { part.visible = false; });
      target.add(model);
      cassetteModel = model;
    }).catch(() => { /* retain the old cassette and all quest behavior */ });
  }
  loadStoryCassette(cassette);
  const cargoFiles = {
    falling: "supply_drop/crate_falling.glb",
    closed: "supply_drop/crate_closed.glb",
    open: "supply_drop/crate_open.glb",
  } as const;
  for (const [phase, file] of Object.entries(cargoFiles)) {
    void loader.loadAsync(libraryUrl(file)).then(gltf => {
      const model = gltf.scene;
      if (!alive) { trackLibraryResources(model, true); return; }
      trackLibraryResources(model, false);
      model.name = file;
      model.visible = false;
      cargoRoot.add(model);
      cargoModels.set(phase, model);
    }).catch(() => { /* the original cube remains for active cargo */ });
  }
  const planetStock = planetPropPlan(planet.id);
  const desertStock = desertSettlementPlan(planet.id);
  const planetProps: Array<{file:string;kind:"scatter"|"landmark";count:number;triangles:number}> = [];
  const placementAudit=createPlacementAudit();
  let fableDeadTree=false;
  const berthVariants:Array<{id:string;parkedFile:string;flightFile:string;x:number;y:number;z:number}>=[];
  let showcaseJetjet:{x:number;z:number;y:number;parkedFile:string;flightFile:string;flightHull?:THREE.Object3D|null}|null=null;
  const occupied: Array<[number, number, number]> = [
    [48, 6, 14],
    [46, -16, 12],
    [-58, 14, 10],
    [-40, 28, 8],
    [-28, 36, 8],
    [32, 28, 8],
    [-32, -22, 8],
    [40, -30, 9],
    [SPAWN.x, SPAWN.z, 6.5],
    [TOWER_GATE.x, TOWER_GATE.z, 6],
    [JAHMAN.x, JAHMAN.z, 2.4],
    [STORY_BOX.x, STORY_BOX.z, 2.2],
    [BIKE_PARK.x, BIKE_PARK.z, 3.2],
  ];
  function busy(x: number, z: number, r: number) {
    return occupied.some(([ox, oz, orad]) => (ox - x) ** 2 + (oz - z) ** 2 < (orad + r) ** 2);
  }
  function claim(x: number, z: number, r: number) {
    if (busy(x, z, r)) return false;
    occupied.push([x, z, r]);
    return true;
  }
  const seatBox = new THREE.Box3();
  /**
   * Seat a prop. With an explicit y (a deck, a floor) it stands on that height.
   * On open ground it stands on the lowest ground under its whole footprint
   * (BUG-013): seated by the height at its centre, a wide prop on a slope left
   * its downhill edge hanging in the air.
   */
  function sit(obj: THREE.Object3D, x: number, z: number, y?: number) {
    const centre = y ?? surfaceY(x, z);
    obj.position.set(x, centre, z);
    obj.updateWorldMatrix(true, true);
    seatBox.setFromObject(obj);
    if (seatBox.isEmpty() || !Number.isFinite(seatBox.min.y)) return obj.position.y;
    let floor = centre;
    if (y === undefined) {
      const tall = seatBox.max.y - seatBox.min.y;
      const low = lowestGround(seatBox.min.x, seatBox.max.x, seatBox.min.z, seatBox.max.z);
      // Never bury more than a third of the prop: levelSpot() handles real slopes.
      floor = Math.max(low, centre - Math.max(0.4, tall * 0.34));
    }
    obj.position.y += floor - seatBox.min.y;
    return obj.position.y;
  }
  function solidify(root: THREE.Object3D) {
    root.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const mat of mats) {
        const standard = mat as THREE.MeshStandardMaterial;
        standard.depthTest = true;
        standard.depthWrite = true;
        standard.side = THREE.FrontSide;
        if (standard.transparent) {
          standard.alphaTest = Math.max(standard.alphaTest || 0, 0.42);
          standard.transparent = false;
        }
      }
    });
  }
  const loadMesh = async (url: string, target: number, axis: "y" | "xz") => {
    const source=(await loader.loadAsync(url)).scene;
    try {
      if(!alive)throw Error("island closed");
      const mesh=bake(source,target,axis);
      track(mesh);
      return mesh;
    }finally{releaseBakedSource(source);}
  };

  const loadIslandProp=(file:string,target:number,axis:"y"|"xz")=>
    loadIslandPropWithFallback(file,target,axis,()=>loadMesh(meshUrl(file),target,axis),
      ()=>alive,track,(missing,error)=>console.warn("BCM island missing prop",missing,error));

  /**
   * IDEA-006: the three crystal props carry a crab, so their node hierarchy
   * has to survive the load - the legs are animated about their hips.  They
   * are therefore not baked into one mesh like the other island props.
   */
  async function loadCrabHouseProp(file: string, target: number): Promise<CrabHouse> {
    try {
      const source = (await loader.loadAsync(meshUrl(file))).scene;
      if (!alive) { trackLibraryResources(source, true); throw Error("island closed"); }
      const house = fitCrabHouse(source, target);
      batchCrabShell(house.house);
      trackLibraryResources(source, false);
      return house;
    } catch (error) {
      if (!alive) throw error;
      console.warn("BCM island missing prop", file, error);
      const mesh = islandPropFallback(file, target, "y");
      track(mesh);
      return {
        root: mesh, shellOnly: () => mesh.clone(true), house: null, rig: null, body: null,
        bodyBase: 0, legs: [], eyes: [], arms: [], claws: [], depth: target,
      };
    }
  }

  // These GLBs have vertex colours, not embedded textures. Keep only the
  // baked geometry; release raw buffers/materials even if a planet was closed.
  async function loadStockMesh(file: string, height: number) {
    const source=(await loader.loadAsync(libraryUrl(file))).scene;
    try {
      if (!alive) throw Error("island closed");
      const mesh=bake(source,height,"y");
      const triangles=mesh.geometry.getAttribute("position").count/3;
      if(triangles>1500){mesh.geometry.dispose();throw Error("stock triangle budget "+file);}
      track(mesh);
      return mesh;
    } finally {releaseBakedSource(source);}
  }
  function propTriangles(root: THREE.Object3D) {
    let triangles=0;
    root.traverse(obj=>{const m=obj as THREE.Mesh;if(m.isMesh)triangles+=(m.geometry.index?.count??m.geometry.getAttribute("position").count)/3;});
    return triangles;
  }
  // Keep the obelisk's authored emissive core instead of baking it into a
  // non-emissive shared material. This is the only exception in this pack.
  async function loadGlowingObelisk(file:string,height:number) {
    const source=(await loader.loadAsync(libraryUrl(file))).scene;
    if(!alive||propTriangles(source)>1500){trackLibraryResources(source,true);throw Error("stock obelisk rejected");}
    source.traverse(obj=>{if((obj as THREE.Light).isLight)obj.visible=false;});
    fitHeight(source,height);
    trackLibraryResources(source,false);
    return source;
  }
  function fits(x: number, z: number, pad: number) {
    for (const house of HOUSES) {
      if (Math.abs(x - house.x) < house.w / 2 + pad && Math.abs(z - house.z) < house.d / 2 + pad) return false;
    }
    if (Math.hypot(x - SPAWN.x, z - SPAWN.z) < 6.5) return false;
    if (Math.hypot(x - TOWER_GATE.x, z - TOWER_GATE.z) < 5.5) return false;
    if (Math.abs(x - BRIDGE.x) < BRIDGE.half + pad && z > BRIDGE.z0 - 1.5 && z < BRIDGE.z1 + 1.5) return false;
    for (const person of Object.values(NPC)) {
      if (Math.hypot(x - person.x, z - person.z) < pad + 1.2) return false;
    }
    // Story and collectible anchors must not disappear inside a prop.
    for(const point of [...CRYSTALS,KEY_SPOT,CHEST,STORY_BOX,BIKE_PARK,RING,...BRAZIERS]){
      if(Math.hypot(x-point.x,z-point.z)<pad+1.0)return false;
    }
    return true;
  }
  function block(x: number, z: number, radius: number, height: number) {
    const y = groundY(x, z);
    return sim.addProp({
      minX: x - radius,
      maxX: x + radius,
      minY: y,
      maxY: y + height,
      minZ: z - radius,
      maxZ: z + radius,
    });
  }

  void (async () => {
    const lighthouse = libraryUrl("coastal_environment/coastal_environment/lighthouse.glb");
    if (lighthouse && !basalt) {
      try {
        const model = await loadMesh(lighthouse, 8.6, "y");
        if (!alive) return;
        beacon.add(model);
        for (const part of beaconStandIn) part.visible = false;
      } catch (err) {
        console.warn("BCM lighthouse kept the built beacon", err);
      }
    }
    const landmarks: Array<[string, number, number, number, number]> = [
      ["desert_next_stage/models/mesa_tall.glb", 16, 48, 6, 0.35],
      ["desert_next_stage/models/mesa_wide.glb", 7.2, 46, -16, 1.1],
      ["desert_next_stage/models/red_rock_spires.glb", 12, -58, 14, 0.4],
      ["desert_next_stage/models/red_boulder_cluster.glb", 3.1, -40, 28, 0.7],
      ["desert_next_stage/models/desert_flat_canopy_tree.glb", 6.4, -28, 36, 0.25],
      ["desert_next_stage/models/desert_dome_house.glb", 5.4, 32, 28, 0.6],
      ["desert_next_stage/models/ruined_wall.glb", 3.3, -32, -22, 0.45],
      ["desert_next_stage/models/ruined_watchtower.glb", 8.2, 40, -30, 0.9],
    ];
    for (const [index,[originalFile, originalHeight, wantX, wantZ, yaw]] of landmarks.entries()) {
      const grove=planet.id==="fable" ? fableGrove(index) : null;
      const propPath=grove?.file ?? originalFile;
      const stock=planetStock?.landmarks.find(p=>p.slot===index) ?? desertStock.find(p=>p.slot===index);
      if (!alive || (!stock && !fits(wantX, wantZ, 3.2))) continue;
      try {
        let mesh:THREE.Object3D|null=null, height=originalHeight, usedStock=false;
        if(stock){
          try {mesh=stock.file==="desert_settle/glow_obelisk.glb"?await loadGlowingObelisk(stock.file,stock.height):await loadStockMesh(stock.file,stock.height);height=stock.height;usedStock=true;}
          catch(err){if(!alive)return;console.warn("BCM stock landmark fallback",stock.file,err);}
        }
        if (grove) {
          height=grove.height;
          mesh=await loadStockMesh(grove.file,height);
          mesh.name=grove.file;
        }
        if(!mesh){
          if (planet.id==="fable") continue;
          height=originalHeight;
          mesh=await loadIslandPropWithFallback(propPath,height,"y",
            ()=>loadMesh(libraryUrl(propPath),height,"y"),()=>alive,track,
            (missing,error)=>console.warn("BCM original landmark missing",missing,error));
        }
        if (!alive) return;
        mesh.position.set(wantX, surfaceY(wantX, wantZ), wantZ);
        mesh.rotation.y = yaw;
        scene.add(mesh);
        mesh.updateWorldMatrix(true, true);
        // BUG-013: a wide landmark asked for on a steep slope (the ruined wall on
        // the crystal ridge) moves to the nearest ground level enough to carry it.
        const foot = new THREE.Box3().setFromObject(mesh);
        const half = Math.min(9, Math.max(foot.max.x - foot.min.x, foot.max.z - foot.min.z) / 2);
        const spot = levelSpot(wantX, wantZ, half, Math.max(0.6, height * 0.22), 14, (px, pz) => fits(px, pz, 3.2));
        if (!spot) {
          scene.remove(mesh);
          retireRejectedLandmark(mesh, geos);
          continue;
        }
        const x = spot.x;
        const z = spot.z;
        sit(mesh, x, z);
        mesh.updateWorldMatrix(true, true);
        const bounds = new THREE.Box3().setFromObject(mesh);
        if(!fits(x,z,3.2)||!placementAudit.reserve((usedStock&&stock?stock.file:propPath)+"@"+x+","+z,bounds)){
          scene.remove(mesh);
          // The baked geometry is private to this placement. Its material
          // may be shared by every baked prop, so leave materials to scene disposal.
          retireRejectedLandmark(mesh,geos);
          continue;
        }
        occupied.push([x,z,Math.max(.3,(bounds.max.x-bounds.min.x)/2,(bounds.max.z-bounds.min.z)/2)]);
        const sx = bounds.max.x - bounds.min.x;
        const sz = bounds.max.z - bounds.min.z;
        if(usedStock&&stock){
          mesh.name=stock.file;
          planetProps.push({file:stock.file,kind:"landmark",count:1,triangles:propTriangles(mesh)});
        }
        if (sx > 1.2 && sz > 1.2 && sx < 28 && sz < 28) {
          sim.addProp({
            minX: bounds.min.x + 0.3,
            maxX: bounds.max.x - 0.3,
            minY: bounds.min.y,
            maxY: bounds.max.y,
            minZ: bounds.min.z + 0.3,
            maxZ: bounds.max.z - 0.3,
          });
        } else if (height > 4) {
          block(x, z, Math.min(12, 2 + height * 0.45), height);
        }
      } catch (err) {
        console.warn("BCM landmark skipped", propPath, err);
      }
    }
    const scatter: Array<[string, number, Array<[number, number]>]> = [
      ["desert_pack01/cactus_tall.glb", 2.6, [[-18, 29], [22, 26], [-24, 12], [26, -6], [-10, -26], [16, -24], [-28, -4], [8, -30]]],
      ["desert_details/rocks_gray.glb", 1.5, [[-12, 34], [14, 35], [-26, 20], [28, 10], [4, -32], [-18, -14]]],
      // Small branching cactus — the twigs that used to be strewn over the dunes.
      ["desert_details/cactus_branching.glb", 1.15, [[-16, 22], [19, 14], [-9, 27], [27, 4], [-22, -6], [11, -16], [-4, -27], [31, -12], [-31, 18], [7, 11], [15, -8], [-14, 8]]],
      ["desert_details/shrub_dry.glb", 0.85, [[-7, 24], [17, 22], [-19, 4], [23, -14], [-12, -22], [5, -26], [28, 16], [-25, 24]]],
    ];
    const dummy = new THREE.Object3D();
    for (const [index, [file, height, spots]] of scatter.entries()) {
      const name = file.slice(file.lastIndexOf("/") + 1);
      const previewHas = name === "cactus_branching.glb" || name === "shrub_dry.glb";
      const url = libraryUrl(file) || (previewHas ? meshUrl(name) : "");
      const stockFile = planetStock?.scatter[index];
      if ((!url && !stockFile) || !alive) continue;
      try {
        let mesh:THREE.Mesh | null = null, usedStock = false;
        if(stockFile) {
          try { mesh=await loadStockMesh(stockFile,height);usedStock=true; }
          catch (err) {if(!alive)return;console.warn("BCM stock scatter fallback",stockFile,err);}
        }
        if(!mesh) {if(!url || planet.id==="fable")continue;mesh=await loadMesh(url,height,"y");}
        if (!alive) return;
        const triangles=mesh.geometry.getAttribute("position").count/3;
        const limit=usedStock?Math.max(1,Math.floor(4500/Math.max(1,triangles))):spots.length;
        const placed = spots.filter(([x, z]) => fits(x, z, height > 2 ? 2.8 : 1.6)).slice(0,limit);
        if (!placed.length) continue;
        // Replace the last existing spot, only if the combined original
        // role budget still fits. Keep the full primary batch on any failure.
        const variantFile=usedStock?desertScatterVariant(planet.id,index,context.planetSeed):undefined;
        let variant:THREE.Mesh|null=null;
        if(variantFile&&scatterVariantFits(placed.length,triangles,1)){
          try{
            const candidate=await loadStockMesh(variantFile,height);
            if(scatterVariantFits(placed.length,triangles,propTriangles(candidate)))variant=candidate;
          }catch(err){if(!alive)return;console.warn("BCM desert scatter variant fallback",variantFile,err);}
        }
        if(!alive)return;
        const batchOf=(model:THREE.Mesh,points:Array<[number,number]>,offset:number,modelFile?:string)=>{
          const matrices:THREE.Matrix4[]=[];
          model.geometry.computeBoundingBox();
          const local=model.geometry.boundingBox;
          if(!local)return false;
          points.forEach(([x,z],i)=>{
            const reach=Math.max(0.3,height*0.3);
            dummy.position.set(x,Math.max(lowestGround(x-reach,x+reach,z-reach,z+reach),groundY(x,z)-height*0.34),z);
            dummy.rotation.set(0,(i+offset)*0.7,0);
            dummy.scale.set(1,1,1);
            dummy.updateMatrix();
            const bounds=local.clone().applyMatrix4(dummy.matrix);
            const name=(modelFile??file)+"@"+x+","+z;
            if(!placementAudit.reserve(name,bounds))return;
            matrices.push(dummy.matrix.clone());
            // Later decorative claims also see the actual accepted position.
            occupied.push([x,z,Math.max(.3,(bounds.max.x-bounds.min.x)/2,(bounds.max.z-bounds.min.z)/2)]);
          });
          if(!matrices.length)return false;
          const batch=new THREE.InstancedMesh(model.geometry,model.material,matrices.length);
          batch.castShadow=false;
          batch.receiveShadow=false;
          matrices.forEach((matrix,i)=>batch.setMatrixAt(i,matrix));
          batch.instanceMatrix.needsUpdate=true;
          if(modelFile){batch.name=modelFile;planetProps.push({file:modelFile,kind:"scatter",count:matrices.length,triangles:propTriangles(model)*matrices.length});}
          scene.add(batch);
          return true;
        };
        const primaryCount=placed.length-(variant?1:0);
        batchOf(mesh,placed.slice(0,primaryCount),0,usedStock?stockFile:undefined);
        if(variant&&variantFile&&!batchOf(variant,placed.slice(primaryCount),primaryCount,variantFile)) {
          // A wider alternate may fail the placement audit: retain the original
          // model at this existing spot, without a new site or duplicate claim.
          batchOf(mesh,placed.slice(primaryCount),primaryCount,usedStock?stockFile:undefined);
        }
      } catch (err) {
        console.warn("BCM prop skipped", file, err);
      }
    }
  })();

  // The original Twinsun packs contain 19 exact copies of the existing
  // preview aliases. Only the three genuinely different decorative meshes
  // are loaded here; the original quest objects and collision anchors stay.
  async function loadTwinsunVariant(file:string,height:number,limit:number):Promise<THREE.Mesh|null> {
    if (planet.id !== "first" || !alive) return null;
    const url=propUrl(file);
    if(!url)return null;
    let source:THREE.Object3D|null=null;
    try {
      source=(await loader.loadAsync(url)).scene;
      if(!alive||propTriangles(source)>limit)return null;
      const mesh=bake(source,height,"y");
      const triangles=mesh.geometry.getAttribute("position").count/3;
      if(triangles<=0||triangles>limit){mesh.geometry.dispose();return null;}
      mesh.name=file;
      track(mesh);
      return mesh;
    } catch(error){console.warn("BCM Twinsun variant fallback",file,error);return null;}
    finally {if(source)releaseBakedSource(source);}
  }

  // Existing quest slots keep their identities, dialogue, position and save state.
  // Two different local residents share the same anatomical contract.
  const residentSpec = (slot: "sera" | "bulb") => planet.id === "first"
    ? (slot === "sera" ? {id:"sunkeeper",height:2.09} : {id:"market",height:1.68})
    : planet.id === "fable"
      ? (slot === "sera" ? {id:"aurora",height:2.22} : {id:"spore",height:1.94}) : null;
  async function loadGanesha(slot: "sera" | "bulb") {
    const spec=residentSpec(slot);
    if(!spec||!alive)return null;
    const file="twinsun_characters_test/elephant_resident_"+spec.id+".glb";
    const url=propUrl(file);
    if(!url)return null;
    let source:THREE.Object3D|null=null;
    try {
      source=(await loader.loadAsync(url)).scene;
      if(!alive||propTriangles(source)>3000||!["head","ear_L","ear_R","trunk"].every(name=>source!.getObjectByName(name)))return null;
      fitHeight(source,spec.height);
      source.name=file;
      trackLibraryResources(source,false);
      const model=source;source=null;
      return {model,spec};
    }catch(error){if(alive)console.warn("BCM Ganesha resident fallback",file,error);return null;}
    finally{if(source)trackLibraryResources(source,true);}
  }
  const props = (async () => {
    const ganeshaModels=Promise.all([loadGanesha("sera"),loadGanesha("bulb")]);
    // Fable races on map roads now, so its former flat-lap dead tree
    // belongs on the playable island instead, replacing an existing tree.
    const deadTreeFile="desert_pack01/dead_desert_tree.glb";
    const deadTreeModel=planet.id==="fable"?loadStockMesh(deadTreeFile,4.8).catch(error=>{
      if(alive)console.warn("BCM Fable tree fallback",error);
      return null;
    }):Promise.resolve(null);
    const flowers=oasisFlowerPlan(planet.id);
    const flowerModels=Promise.all(flowers.map(async spec=>{
      try{
        const model=await loadStockMesh(spec.file,spec.height);
        return propTriangles(model)<=500?model:null;
      }catch(error){if(alive)console.warn("BCM oasis flower fallback",spec.file,error);return null;}
    }));
    const greenFile=twinsunDecorCrystal(planet.id,context.planetSeed);
    const variants = Promise.all([
      loadTwinsunVariant("twinsun_pack02/mushrooms_violet.glb",1.25,1968),
      loadTwinsunVariant("twinsun_pack03/fan_shell.glb",1.15,560),
      loadTwinsunVariant("twinsun_pack02/crystal_pedestal.glb",1.55,90),
      greenFile?loadTwinsunVariant(greenFile,1.7,786):Promise.resolve(null),
    ]);
    const entries = await Promise.all([
      loadIslandProp("hooded.glb", 1.74, "y"),
      loadIslandProp("one_eye.glb", 1.7, "y"),
      loadIslandProp("sphere_bot.glb", 1.55, "y"),
      loadIslandProp("tree.glb", 4.8, "y"),
      loadIslandProp("fence.glb", 1.15, "y"),
      loadIslandProp("bridge.glb", 1.05, "y"),
      loadIslandProp("lamp.glb", 2.45, "y"),
      loadIslandProp("bench.glb", 1.55, "xz"),
      loadIslandProp("brazier.glb", 1.05, "y"),
      loadIslandProp("chest.glb", 0.78, "y"),
      loadIslandProp("pot.glb", 0.82, "y"),
      loadIslandProp("fern.glb", 1.25, "y"),
      loadIslandProp("coral.glb", 1.15, "y"),
      loadIslandProp("lily.glb", 1.7, "xz"),
      loadIslandProp("key.glb", 0.48, "xz"),
      loadIslandProp("coin.glb", 0.32, "xz"),
      loadIslandProp("potion.glb", 0.42, "y"),
      loadIslandProp("rune.glb", 1.2, "y"),
      loadIslandProp("mushrooms.glb", 1.25, "y"),
      loadIslandProp("orb.glb", 0.7, "y"),
      loadIslandProp("bud.glb", 1.15, "y"),
      loadIslandProp("float_isle.glb", 13, "xz"),
    ]);
    // IDEA-006: the three crystal props are crab houses now.
    const crabHouses = await Promise.all([
      // Owner 17.12: «крабики слишком большие, должны быть поменьше» — about 30 % smaller.
      loadCrabHouseProp("crystal_amber.glb", 1.2),
      loadCrabHouseProp("crystal_cyan.glb", 1.3),
      loadCrabHouseProp("crystal_violet.glb", 1.1),
    ]);
    const [violetShroom,fanShell,crystalPedestal,greenCrystal]=await variants;
    const flowersReady=await flowerModels;
    const deadTree=await deadTreeModel;
    const [ganeshaSera,ganeshaBulb]=await ganeshaModels;
    if (!alive) return;
    const [
      hooded,
      eye,
      bulb,
      tree,
      fence,
      bridge,
      lamp,
      bench,
      brazier,
      chest,
      pot,
      fern,
      coral,
      lily,
      key,
      coin,
      potion,
      rune,
      shroom,
      orb,
      bud,
      isle,
    ] = entries;

    const drop = (mesh: THREE.Object3D, x: number, z: number, yaw = 0, y?: number) => {
      const pivot = new THREE.Group();
      pivot.add(mesh.clone());
      pivot.rotation.y = yaw;
      scene.add(pivot);
      sit(pivot, x, z, y);
      return pivot;
    };

    const presentResident = (slot: "sera" | "bulb", fallback: THREE.Object3D, variant: Awaited<ReturnType<typeof loadGanesha>>) => {
      const nd=NPC[slot];
      const pivot=drop(variant?.model??fallback,nd.x,nd.z,nd.yaw);
      const label=makeLabel(sim.content.residents[slot].name);
      if(variant){label.position.y=variant.spec.height+.36;pivot.userData.ganesha={...variant.spec,slot};pivot.userData.stroll={post:{x:nd.x,z:nd.z,yaw:nd.yaw},state:strollStart({x:nd.x,z:nd.z,yaw:nd.yaw},slot==="sera"?0:3,strollFreeOfPlots(HOUSES)),lift:pivot.position.y-surfaceY(nd.x,nd.z),stride:0};}
      pivot.add(label);
      solidify(pivot);
      return pivot;
    };
    const sera = presentResident("sera",hooded,ganeshaSera);
    const orr = drop(eye, NPC.orr.x, NPC.orr.z, NPC.orr.yaw);
    orr.add(makeLabel(sim.content.residents.orr.name));
    solidify(orr);
    updateOrr = equipOrr(orr, planet.id, track);
    const lampNpc = presentResident("bulb",bulb,ganeshaBulb);
    npcPivots.push(sera, orr, lampNpc);
    if(sim.escort){
      const p=escortPosition(sim.escort);
      escortPivot=drop(hooded,p.x,p.z,p.yaw,surfaceY(p.x,p.z));
      escortGroundOffset=escortPivot.position.y-surfaceY(p.x,p.z);
      escortPivot.add(makeLabel("Геодезист"));
      escortStride=0;
    }

    try {
      // The shared model lives in mini-sim/assets/mesh/jahman_optimized/ - the
      // fallback has to point there too, otherwise the dev preview 404s.
      const jahUrl = propUrl("jahman_optimized/jahman_mobile.glb") || meshUrl("jahman_optimized/jahman_mobile.glb");
      const gltf = await loader.loadAsync(jahUrl);
      if (!alive) { releaseBakedSource(gltf.scene); return; }
      const man = fitHeight(gltf.scene, 1.72);
      solidify(man);
      const pivot = new THREE.Group();
      pivot.add(man);
      pivot.position.set(JAHMAN.x, surfaceY(JAHMAN.x, JAHMAN.z), JAHMAN.z);
      pivot.rotation.y = JAHMAN.yaw;
      const floor = groundY(JAHMAN.x, JAHMAN.z) + 0.12;
      sit(pivot, JAHMAN.x, JAHMAN.z, floor);
      const fillLight = new THREE.PointLight(0xffaa77, 0.85, 5.5, 2);
      fillLight.layers.set(LOCAL);
      localLights.lights.push(fillLight);
      fillLight.position.set(0, 1.55, -0.7);
      pivot.add(fillLight);
      man.traverse((obj) => obj.layers.enable(LOCAL));
      jahmanLabel = makeLabel(JAHMAN.name);
      pivot.add(jahmanLabel);
      scene.add(pivot);
      npcPivots.push(pivot);
      jahmanPivot = pivot;
      jahmanModel = man;
    } catch (err) {
      console.warn("BCM JahMan skipped", err);
    }

    const parked: {
      pivot: THREE.Group;
      hull: THREE.Object3D;
      id: string;
      parkedFile: string;
      flightFile: string;
      fitLength: number;
      flightHull?: THREE.Object3D | null;
      flightLoading?: boolean;
      driveController?: MaxhogController;
      proxy?: THREE.Object3D | null;
      x: number;
      z: number;
      y: number;
      crew: string;
      /** The solid box of a standing ship; it leaves with the ship (BUG-120). */
      wall?: Aabb;
    }[] = [];
    // Owner 17.12 (Twinsun slow in Brave): a standing ship is drawn as one mesh
    // per material (hull-proxy.ts); Max Hog keeps its live parts.
    const standIn = (entry: (typeof parked)[number]) => {
      if (entry.driveController) return;
      const proxy = buildHullProxy(entry.hull, entry.pivot);
      if (!proxy) return;
      proxyGeometries(proxy).forEach(geo => geos.add(geo));
      entry.pivot.add(proxy);
      entry.proxy = proxy;
      if (softwareRaster) void parkedDetail(proxy, () => alive).then(updates => {
        if (alive) detailUpdates.push(...updates);
      }).catch(err => console.warn("BCM full parked geometry retained", err));
      syncHullProxy(entry);
    };
    (scene.userData as { parked?: typeof parked }).parked = parked;
    const pads: Array<[number, number]> = [
      [-18, 41], [16, 44], [-28, 30], [22, 42], [30, -12], [-44, -28],
      [14, -40], [-16, -40], [54, 26], [-52, 30], [38, 42], [-36, -34],
      [24, 16], [-24, -34], [-58, 2], [58, -42], [56, 42], [-56, -44],
      [2, 56], [44, 52], [-42, 50], [58, 8], [-58, -14], [8, -52],
      [-10, 50], [30, -50],
    ];
    const slope = (x: number, z: number) => {
      const h = surfaceY(x, z);
      return Math.max(
        Math.abs(surfaceY(x + 2.2, z) - h),
        Math.abs(surfaceY(x - 2.2, z) - h),
        Math.abs(surfaceY(x, z + 2.2) - h),
        Math.abs(surfaceY(x, z - 2.2) - h),
      );
    };
    for (let i = 0; i < PILOT_SHIPS.length; i++) {
      const spot = pads[i];
      const base = PILOT_SHIPS[i];
      if (!spot || !base) continue;
      let spec=islandBerthShip(base,planet.id,context.planetSeed??0);
      const [x, z] = spot;
      if (!fits(x, z, 3.4) || slope(x, z) > 0.55 || !claim(x, z, 4.2)) continue;
      try {
        let gltf;
        try{gltf=await loader.loadAsync(shipUrl(spec.file));}
        catch(error){
          if(!alive||spec.file===base.file)throw error;
          spec=base;
          gltf=await loader.loadAsync(shipUrl(spec.file));
        }
        const variant=spec.file!==base.file || spec.flightFile!==base.flightFile;
        const hull = gltf.scene;
        if (!hullLifetime.adopt(hull)) return;
        settleNose(hull, spec.nose);
        if (!fitLength(hull, spec.island)){hullLifetime.release(hull);continue;}
        const driveController = spec.id === "maxhog"
          ? await createMaxhogController(hull, "pad").catch((err) => { console.warn("Max Hog island controller unavailable", err); return undefined; })
          : undefined;
        if(!alive){driveController?.dispose();return;}
        if(driveController)hullControllers.add(driveController);
        const pivot = new THREE.Group();
        pivot.add(hull);
        pivot.rotation.y = i * 0.55;
        scene.add(pivot);
        const y = sit(pivot, x, z);
        // BUG-120: solid up to the real hull, or a pilot on the ship would stand in the air above it.
        pivot.updateWorldMatrix(true, true);
        const skin = new THREE.Raycaster(new THREE.Vector3(x, y + 60, z), new THREE.Vector3(0, -1, 0)).intersectObject(hull, true)[0];
        const wall = block(x, z, 1.5, Math.max(0.3, (skin ? skin.point.y : y + 1.5) - groundY(x, z)));
        parked.push({
          wall,
          pivot, hull, id: spec.id, parkedFile: spec.file, flightFile: spec.flightFile,
          fitLength: spec.island, x, z, y, crew: spec.crew, driveController,
        });
        standIn(parked[parked.length - 1]);
        if(variant)berthVariants.push({id:spec.id,parkedFile:spec.file,flightFile:spec.flightFile,x,y,z});
      } catch (err) {
        console.warn("BCM island ship skipped", spec.file, err);
      }
    }
    const show = [
      { spec: ["first","akenat","ioki","pearce","fable","opus"].includes(planet.id)?showcaseShip("jetjet",context.planetSeed??0):pilotShip("jetjet"), x: SKY.x + 11, z: SKY.z + 2 },
      { spec: pilotShip("scud"), x: SKY.x - 12, z: SKY.z + 8 },
      { spec: pilotShip("maxhog"), x: SKY.x + 2, z: SKY.z - 14 },
      ...ASTEROID_SHOW.map((spec, index) => {
        const angle = -Math.PI / 2 + (index / Math.max(1, ASTEROID_SHOW.length)) * Math.PI * 2;
        const radius = 48;
        return {
          spec,
          x: SKY.x + Math.cos(angle) * radius,
          z: SKY.z + Math.sin(angle) * radius,
        };
      }),
    ];
    for (const entry of show) {
      let spec=entry.spec;
      try {
        const fallback=pilotShip(spec.id);
        let gltf;
        try{gltf=await loader.loadAsync(shipUrl(spec.file));}
        catch(error){
          if(!alive||spec.file===fallback.file)throw error;
          spec=fallback;
          gltf=await loader.loadAsync(shipUrl(spec.file));
        }
        const hull = gltf.scene;
        if (!hullLifetime.adopt(hull)) return;
        settleNose(hull, spec.nose);
        if (!fitLength(hull, spec.show)){hullLifetime.release(hull);continue;}
        const driveController = spec.id === "maxhog"
          ? await createMaxhogController(hull, "pad").catch((err) => { console.warn("Max Hog showcase controller unavailable", err); return undefined; })
          : undefined;
        if(!alive){driveController?.dispose();return;}
        if(driveController)hullControllers.add(driveController);
        const pivot = new THREE.Group();
        pivot.add(hull);
        pivot.rotation.y = 0.4;
        scene.add(pivot);
        const y = sit(pivot, entry.x, entry.z, SKY.y);
        parked.push({
          pivot, hull, id: spec.id, parkedFile: spec.file, flightFile: spec.flightFile,
          fitLength: spec.show, x: entry.x, z: entry.z, y, crew: spec.crew, driveController,
        });
        standIn(parked[parked.length - 1]);
        if(spec.id==="jetjet")showcaseJetjet=parked[parked.length-1];
      } catch (err) {
        console.warn("BCM asteroid ship skipped", spec.file, err);
      }
    }

    // IDEA-006: every crystal ridge is the house of a crab. The house follows
    // its crab, so the pivot is placed by the sim and not by the layout.
    CRYSTALS.forEach((spot, i) => {
      const house = crabHouses[i % crabHouses.length];
      const pivot = new THREE.Group();
      pivot.add(house.root);
      scene.add(pivot);
      pivot.position.set(spot.x, surfaceY(spot.x, spot.z), spot.z);
      pivot.rotation.y = 0.4 + i * 0.2;
      crystalPivots.push(pivot);
      crabHousesInScene.push(house);
      crystalMarkers.push(marker(spot.x, groundY(spot.x, spot.z) + 2.4, spot.z));
    });
    // the sand ring: it shows where a crab comes up, so the surfacing is
    // readable from a distance
    const puffGeo = new THREE.RingGeometry(0.45, 0.74, 18);
    geos.add(puffGeo);
    for (let i = 0; i < CRYSTALS.length; i += 1) {
      const puffMat = new THREE.MeshBasicMaterial({
        color: 0xd9c69f, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide,
      });
      mats.add(puffMat);
      const puff = new THREE.Mesh(puffGeo, puffMat);
      puff.rotation.x = -Math.PI / 2;
      puff.visible = false;
      scene.add(puff);
      crabPuffs.push(puff);
      puffT.push(0);
      lastCrabPhase.push("home");
    }
    for (let i = 0; i < CRYSTALS.length; i += 1) {
      const sand = createCrabSand(i, planet.ground.sand);
      geos.add(sand.grains.geometry); geos.add(sand.mound.geometry); mats.add(sand.material);
      scene.add(sand.grains, sand.mound);
      crabSands.push(sand);
    }
    const decorCrystal=drop(greenCrystal??crabHouses[0].shellOnly(), -20, 24, 0.4);
    decorCrystal.scale.setScalar(0.55);
    if(greenCrystal&&greenFile){decorCrystal.name=greenFile;planetProps.push({file:greenFile,kind:"scatter",count:1,triangles:propTriangles(greenCrystal)});}
    drop(crystalPedestal ?? crabHouses[2].shellOnly(), 27, 12, 1.2).scale.setScalar(0.5);
    drop(crabHouses[1].shellOnly(), -18, -30, 0.8).scale.setScalar(0.62);

    keyPivot = drop(key, KEY_SPOT.x, KEY_SPOT.z, 0.6);
    keyMarker = marker(KEY_SPOT.x, groundY(KEY_SPOT.x, KEY_SPOT.z) + 1.4, KEY_SPOT.z);

    const trees = [
      [-20, 30],
      [-24, 6],
      [20, 27],
      [26, 6],
      [-18, -30],
      [12, -32],
      [32, 18],
      [-8, 26],
      [18, -6],
      [-30, 8],
      [8, 22],
      [-16, 4],
    ];
    trees.forEach(([x, z], i) => {
      if (!fits(x, z, 2.8) || !claim(x, z, 3.4)) return;
      const useDeadTree=!!deadTree&&!fableDeadTree;
      const pivot=drop(useDeadTree?deadTree!:tree, x, z, i * 0.8);
      if(useDeadTree){pivot.name=deadTreeFile;fableDeadTree=true;}
    });

    for (let z = 24; z <= 32; z += 2.4) {
      // Keep the opening of the west lane clear of the approach fence.
      if (planet.relief !== "pearce" || z > 28) drop(fence, -5.4, z, Math.PI / 2);
      drop(fence, 5.4, z, Math.PI / 2);
    }
    const segment = 3.05;
    const count = Math.max(3, Math.round((BRIDGE.z1 - BRIDGE.z0) / segment));
    const used = count * segment;
    const zStart = (BRIDGE.z0 + BRIDGE.z1) / 2 - used / 2 + segment / 2;
    for (let i = 0; i < count; i++) {
      // Planks sit 0.41 above the baked pivot. Feet use BRIDGE.deck, so the body is not left hanging on the rails.
      drop(bridge, BRIDGE.x, zStart + i * segment, Math.PI / 2, BRIDGE.deck - 0.41);
    }
    const lamps = [
      [-4.2, 26],
      [4.2, 20],
      [-4.2, 8],
      [4.4, -2],
    ];
    // The lamps and benches of the valley square; a planet without a town (Opus) has none.
    if (TOWN.on) {
      lamps.forEach(([x, z]) => drop(lamp, x, z, 0));
      drop(bench, 2.4, 6.4, 0.2);
      drop(bench, -2.2, 5.2, 2.6);
      block(2.4, 6.4, 0.7, 0.9);
      block(-2.2, 5.2, 0.7, 0.9);
    }
    BRAZIERS.forEach((spot, i) => {
      // A lamp on the bridge stands on its deck (the classic second brazier); others on the ground.
      const y = onBridge(spot.x, spot.z) ? BRIDGE.deck : groundY(spot.x, spot.z);
      const stand = drop(brazier, spot.x, spot.z, i, y);
      const flame = fireSprite();
      flame.position.set(spot.x, y + 1.15, spot.z);
      scene.add(flame);
      fireSprites.push(flame);
      fireMarkers.push(marker(spot.x, y + 1.8, spot.z));
      const light = new THREE.PointLight(0xff8a3c, 0, 7, 2);
      light.layers.set(LOCAL);
      light.position.set(spot.x, y + 1.3, spot.z);
      stand.traverse((obj) => obj.layers.enable(LOCAL));
      scene.add(light);
      fireLights.push(light);
      localLights.lights.push(light);
    });
    drop(chest, CHEST.x, CHEST.z, 0.4);
    coinPivot = drop(coin, CHEST.x + 0.35, CHEST.z + 0.2, 0);
    drop(pot, -6.5, 18.6, 0.3);
    drop(pot, 8.2, 16.4, 1);
    drop(pot, -7.2, 0.4, 0.6);
    drop(potion, -12.4, 16.6, 0.2);
    drop(rune, -8.2, -3.4, 0.5);
    drop(shroom, -22, -8, 0.4);
    drop(violetShroom ?? shroom, 16, -28, 1.1);
    let flowerSlot=0;
    for (const [x, z, yaw] of [
      [-6.4, -20.6, 0.4],
      [7.4, -21.4, 1.1],
      [-14.2, -18.2, 0.2],
      [-20.5, 24.2, 0.6],
      [24.2, 18.4, 1.4],
      [-3.6, 28.4, 0.8],
      [18.6, -12.2, 0.3],
      [-28.4, -10.2, 1.2],
      [6.2, 22.4, 0.5],
      [30.4, 8.2, 0.9],
      [-8.4, -12.6, 1.6],
    ] as const) {
      if (!fits(x, z, 1.2)) continue;
      const index=flowerSlot++;
      const flower=flowersReady[index], spec=flowers[index];
      const pivot=drop(flower??fern, x, z, yaw);
      if(flower&&spec){
        pivot.name=spec.file;
        planetProps.push({file:spec.file,kind:"scatter",count:1,triangles:propTriangles(flower)});
      }
    }
    drop(coral, 6.2, -15.4, 0.5, -0.25);
    drop(fanShell ?? coral, -0.6, -19.2, 1.2, -0.35);
    drop(lily, 3.6, -16.8, 0.4, -0.32);
    drop(lily, 1.1, -18.6, 1.5, -0.32);

    isle.geometry.computeBoundingBox();
    const isleH = isle.geometry.boundingBox?.max.y ?? 4;
    const skyPivot = new THREE.Group();
    skyPivot.add(isle);
    skyPivot.position.set(SKY.x, SKY.y - isleH, SKY.z);
    scene.add(skyPivot);
    drop(orb, SKY.x + 1.3, SKY.z + 0.5, 0, SKY.y);
    drop(bud, SKY.x - 1.5, SKY.z - 0.8, 0.7, SKY.y);
    const skyLight = new THREE.PointLight(0x8fd0ff, 1.4, 16, 2);
    skyLight.layers.set(LOCAL);
    localLights.lights.push(skyLight);
    skyLight.position.set(SKY.x + 1.3, SKY.y + 1.2, SKY.z);
    skyPivot.traverse((obj) => obj.layers.enable(LOCAL));
    scene.add(skyLight);
    onProps?.();
  })().catch((err) => {
    if(!alive)return;
    console.error(err);
    onLoadError?.(err);
  });
  void props;

  const desired = new THREE.Vector3();
  const look = new THREE.Vector3();
  const lookSmoothed = new THREE.Vector3(1, 1.4, 34);
  /* IDEA-006 (QA): the camera of a test can be held on a crab house */
  const crabCamera: { current: { position: THREE.Vector3; look: THREE.Vector3 } | null } = { current: null };
  let boarded: {
    pivot: THREE.Group;
    hull: THREE.Object3D;
    id: string;
    parkedFile: string;
    flightFile: string;
    fitLength: number;
    flightHull?: THREE.Object3D | null;
    flightLoading?: boolean;
    driveController?: MaxhogController;
    x: number;
    z: number;
    y: number;
  } | null = null;
  let gPrev = false;
  let wantedShip = context.shipId || PILOT_SHIPS[0].id;
  let baseShip = pilotShip(wantedShip);
  // Once the pilot boards a different hull, stale menu loads must never restore the starter.
  let playerHullClaimed = false;
  let shipChain: Promise<void> = Promise.resolve();
  let crewBody: THREE.Object3D | null = null;
  let seenPlay = 0;
  const crabUp = new THREE.Vector3(0, 1, 0);
  const crabGroundNormal = new THREE.Vector3();
  const crabHeading = new THREE.Quaternion();
  const crabSlope = new THREE.Vector2();
  let lastTapePhase = sim.tapePhase;
  let eject = 0;
  const ejectFrom = new THREE.Vector3();
  const ejectTo = new THREE.Vector3();
  let last = performance.now();
  let acc = 0;
  let prevPhase: Phase = "gate";
  let elapsed = 0;

  const islandPixels = islandBudget();
  function resize() {
    const w = host.clientWidth || 1;
    const h = host.clientHeight || 1;
    // Keep the CSS viewport, pointer coordinates and HTML controls at full size.
    const ratio = Math.min(window.devicePixelRatio || 1, 1);
    const budget = softwareRaster ? Math.sqrt((wasDancing ? 832 * 468 : islandPixels.pixels()) / (w * h)) : 1;
    renderer.setDrawingBufferSize(w, h, Math.min(ratio, budget));
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    danceRoom?.resize(w, h);
  }
  resize();
  const observer = new ResizeObserver(() => resize());
  observer.observe(host);

  function pullCam(cam: THREE.Vector3) {
    const px = sim.x;
    const py = sim.y + 1.25;
    const pz = sim.z;
    const dx = cam.x - px;
    const dy = cam.y - py;
    const dz = cam.z - pz;
    let scale = 1;
    for (let i = 1; i <= 10; i++) {
      const t = i / 10;
      const x = px + dx * t;
      const y = py + dy * t;
      const z = pz + dz * t;
      for (const box of sim.walls) {
        if (y < box.minY || y > box.maxY) continue;
        if (x < box.minX || x > box.maxX) continue;
        if (z < box.minZ || z > box.maxZ) continue;
        scale = Math.min(scale, Math.max(0.18, (i - 1) / 10));
      }
    }
    cam.x = px + dx * scale;
    cam.y = py + dy * scale;
    cam.z = pz + dz * scale;
  }

  type SurfaceLease = SurfaceSurvival & {release:()=>void};
  let surfaceLease:SurfaceLease|null=null;
  let surfaceSaveAt=0;
  const survivalHost=window as Window & {
    BCMShipDamage?:{shipInfo:()=>{id:string};claimCrewSurvival:(id:string)=>SurfaceLease|null;save:()=>void};
    BCMCalicoVoyageCore?:{crewSeatId:(ship:string,seat:number,post?:string)=>string|null};
  };
  function releaseSurface(){
    if(!surfaceLease)return;
    surfaceLease.release();survivalHost.BCMShipDamage?.save();surfaceLease=null;sim.setSurvival(null);
  }
  function syncSurface(){
    if(surfaceLease?.read())return;
    if(surfaceLease)releaseSurface();
    const selection=crewSelection();
    const ship=survivalHost.BCMShipDamage?.shipInfo().id;
    const person=(selection?.players||context.players)?.find(p=>p.species);
    if(!ship||ship!==(selection?.shipId||context.shipId)||!person||typeof person.shipSeat!=="number")return;
    const id=survivalHost.BCMCalicoVoyageCore?.crewSeatId(ship,person.shipSeat,person.shipDuty);
    if(id){surfaceLease=survivalHost.BCMShipDamage?.claimCrewSurvival(id)??null;sim.setSurvival(surfaceLease);}
  }
  function frame(now: number, phase: Phase) {
    const realDt = Math.max(0, (now - last) / 1000);
    const dt = Math.min(0.05, realDt);
    last = now;
    if (phase === "play" && !document.hidden) {
      syncSurface();
      if(surfaceLease){surfaceSaveAt+=dt;if(surfaceSaveAt>=2){survivalHost.BCMShipDamage?.save();surfaceSaveAt=0;}}
      // The hall step returns before island physics (sim.step -> stepDance).
      // Preserve wall time for the fixed scoring ticks and their render remainder.
      const dancing = !!sim.dance;
      const demonstrating = !!teacherDemo && dancing;
      if (demonstrating) acc = 0;
      else acc += dancing ? realDt : dt;
      if (!dancing && acc > 0.2) acc = 0.2;
      const step = 1 / 60;
      while (acc + 1e-10 >= step) {
        const hallBefore = sim.dance;
        sim.step(step);
        acc = Math.max(0, acc - step);
        // Never feed accumulated dance time into island physics after leaving;
        // a completed match needs at most one input tick, not unbounded catch-up.
        if (hallBefore && (!sim.dance || sim.dance.over)) { acc = 0; break; }
      }
    } else { acc = 0; if(phase!=="play")releaseSurface(); }

    // Same renderer, separate scene, return before any island animation or draw.
    // State: scripts/bboy-hall.test.mjs; real render/camera: scripts/bboy-room-probe.mjs.
    const hall = sim.dance;
    if (hall) {
      const theme = danceTheme(planet.id, hall.mode);
      if (!danceRoom || (!wasDancing && danceRoom.themeStats().theme !== theme)) {
        danceRoom?.dispose();
        danceRoom = createDanceRoom(canvas, theme, loader);
        danceRoom.resize(host.clientWidth || 1, host.clientHeight || 1);
      }
      if (!wasDancing) {
        danceRoom.enter();
        danceRoom.scene.add(pilot, rivalSpot);
        wasDancing = true;
        if (softwareRaster) { islandPixels.sample(0, false); resize(); }
      }
      moveJahmanToHall();
      pilot.visible = true;
      pilot.position.set(hall.mode === "battle" ? -1.6 : 0, .035, 0);
      // BUG-130: in a battle the teacher judges from between the dancers, not from behind the first one.
      if (jahmanPivot && !teacherDemo) jahmanPivot.position.x = hall.mode === "battle" ? 0 : -2.45;
      pilot.rotation.y = 0;
      pilot.scale.setScalar(1);
      if (teacherDemo) {
        const demo = teacherDemo;
        if (demo.teacher && jahmanPivot) {
          jahmanPivot.position.set(0, .035, 0);
          pilot.position.set(2.2, .035, -1.1);
        }
        rivalSpot.visible = false;
        if (phase === "play" && !document.hidden) {
          const keys = activeKeys();
          if (keys.has("KeyX") || keys.has("KeyR") || keys.has("Escape")) stopTeacherDemo();
          else {
            const pose = teacherLessonPose(demo.move, demo.elapsed);
            poseDancer(demo.dancer, true, pose.move, pose.clipT, dt);
            demo.elapsed += dt;
            if (pose.done) stopTeacherDemo();
          }
        }
        danceRoom.update(dt, activeKeys().has("KeyC"), hall);
        settlePerson(crewBody); settlePerson(rival?.body);
        renderer.render(danceRoom.scene, danceRoom.camera);
        roomFrames++;
        return;
      }
      const swap = hall.swap > 0 || hall.over || !!hall.bow;
      const flex = hall.bow ? bowFlex(hall.bowElapsed) : 0;
      // During greetings the two existing characters face one another.
      if (hall.bow === "opening") pilot.rotation.y = Math.PI / 2;
      if (crewBody && crewRig) {
        if (!ownDancer || ownDancer.body !== crewBody) ownDancer = { body: crewBody, rig: crewRig, dance: null, turned: false };
        if (phase === "play") {
          ownDancer.rig.setBow(0);
          poseDancer(ownDancer, !swap && hall.player === 0, hall.move, hall.move === "99" ? hall.clipT + acc : hall.clipT, realDt,hall.tut);
          if (hall.bow === "opening" || (hall.bow === "final" && (hall.winner === 0 || hall.winner === -1))) ownDancer.rig.setBow(flex);
        }
      }
      rivalSpot.visible = hall.mode === "battle";
      if (rivalSpot.visible) {
        void loadRival();
        rivalSpot.position.set(1.6, .035, 0);
        rivalSpot.rotation.y = hall.bow === "opening" ? -Math.PI / 2 : 0;
        if (rival && phase === "play") {
          rival.rig.setBow(0);
          poseDancer(rival, !swap && hall.player === 1, hall.move, hall.move === "99" ? hall.clipT + acc : hall.clipT, realDt,hall.tut);
          if (hall.bow === "opening" || (hall.bow === "final" && (hall.winner === 1 || hall.winner === -1))) rival.rig.setBow(flex);
        }
      }
      danceRoom.update(dt, activeKeys().has("KeyC"), hall);
      settlePerson(crewBody); settlePerson(rival?.body);
      renderer.render(danceRoom.scene, danceRoom.camera);
      roomFrames++;
      return;
    }
    if (softwareRaster && islandPixels.sample(realDt * 1000, phase === "play" && !document.hidden && !wasDancing)) resize();
    const snapping = wasDancing || (prevPhase !== "play" && phase === "play");
    if (wasDancing) {
      stopTeacherDemo();
      endDance();
      restoreJahman();
      danceRoom?.leave();
      scene.add(pilot, rivalSpot);
      wasDancing = false;
      if (softwareRaster) resize();
    }
    // Prefetch only at the hall, so the opening ceremony normally has both bodies.
    if (phase === "play" && sim.onHallFloor()) void loadRival();
    prevPhase = phase;
    elapsed += dt;

    const bob = Math.sin(elapsed * 2.2);
    const watchingTape = phase === "play" && sim.watchingTape();
    pilot.visible = sim.mode === "foot" && !watchingTape;
    pilot.position.set(sim.x, sim.mode === "foot" ? sim.y : footY(sim.x, sim.z, sim.y), sim.z);
    pilot.rotation.y = sim.yaw;
    crewRig?.setStance(sim.mood==="stealth"?"stealth":"walk");
    const stance = !crewRig && sim.mood === "stealth" ? 0.62 : 1;
    pilot.scale.set(sim.mood === "fight" ? 1.08 : 1, stance, sim.mood === "fight" ? 1.08 : 1);
    const walking = sim.mode === "foot" && Math.abs(sim.speed) > 0.35;
    if (!crewRig) pilot.position.y += walking ? Math.abs(Math.sin(elapsed * (sim.mood === "sport" ? 14 : 11))) * 0.05 : 0;
    crewRig?.update(walking ? Math.min(2, Math.abs(sim.speed) / 3.6) : 0, dt);
    const tapePhase = sim.tapePhase;
    const tapeOn = tapePhase === "playing" || tapePhase === "paused";
    screenMat.map = tapeOn ? tapeTex : null;
    screenMat.emissiveMap = tapeOn ? tapeTex : null;
    screenMat.emissiveIntensity = tapeOn ? 0.5 : 0;
    screenMat.needsUpdate = true;
    if (tapePhase === "spent" && lastTapePhase !== "spent") {
      tapeVideo.pause();
      try { tapeVideo.currentTime = 0; } catch { /* metadata */ }
      closeTapeOverlay();
    }
    lastTapePhase = tapePhase;
    if (tapePhase === "playing") {
      if (sim.tapeUrl && tapeVideo.getAttribute("src") !== sim.tapeUrl) tapeVideo.src = sim.tapeUrl;
      if (sim.tapePlay !== seenPlay) {
        seenPlay = sim.tapePlay;
        try {
          tapeVideo.currentTime = 0;
        } catch {
          /* metadata */
        }
      }
      if (tapeVideo.paused) tapeVideo.play()?.catch(() => {});
    } else if (!tapeVideo.paused) {
      tapeVideo.pause();
    }
    const distanceToTape = Math.hypot(sim.x - STORY_BOX.x, sim.z - STORY_BOX.z);
    const falloff = Math.max(0, Math.min(1, (distanceToTape - 2) / 17.5));
    const smoothFalloff = falloff * falloff * (3 - 2 * falloff);
    const hear = 1 - smoothFalloff;
    tapeVideo.volume = tapePhase === "playing" ? (tapeOverlay ? 0.96 : 0.9 * hear) : 0;
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("bcm:tape-near", { detail: tapePhase === "playing" ? hear : 0 }));
    }
    if (cassette) {
      const ownsFloorTape = sim.tapes.includes("ded");
      const loose = (tapePhase === "floor" && !ownsFloorTape) || tapePhase === "spent";
      cassette.visible = loose;
      if (tapePhase !== "spent") eject = 0;
      if (tapePhase === "floor" || tapePhase === "held") {
        cassette.position.copy(cassetteHome);
        cassette.rotation.set(0.15, 0.4, 0);
      } else if (tapePhase === "spent") {
        if (eject === 0) {
          screen.getWorldPosition(ejectFrom);
          ejectTo.set(STORY_BOX.x - 0.95, surfaceY(STORY_BOX.x - 0.95, STORY_BOX.z) + 0.08, STORY_BOX.z + 0.2);
        }
        eject = Math.min(1, eject + dt * 0.8);
        cassette.position.lerpVectors(ejectFrom, ejectTo, eject);
        cassette.position.y += Math.sin(eject * Math.PI) * 0.28;
        cassette.rotation.x = eject * 1.35;
      }
    }
    const keys = activeKeys();
    const pressedG = keys.has("KeyG");
    if (boarded && sim.mode === "foot") {
      // The craft that actually landed becomes the player hull. Returning it
      // to a separate berth would reveal the old starter at sim.bikeX/Z.
      const landed = boarded;
      landed.driveController?.setMode("pad");
      landed.driveController?.setThrust(0);
      landed.driveController?.setGroundSpeed(0);
      if (bikeDriveController && bikeDriveController !== landed.driveController) {
        hullControllers.delete(bikeDriveController);
        bikeDriveController.dispose();
      }
      if (bikeOff && bikeOff !== landed.hull) hullLifetime.release(bikeOff);
      if (bikeFull && bikeFull !== landed.flightHull) hullLifetime.release(bikeFull);
      bikeOff = landed.hull;
      bikeFull = landed.flightHull ?? null;
      bikeDriveController = landed.driveController ?? null;
      baseShip = { ...pilotShip(landed.id), file: landed.parkedFile, flightFile: landed.flightFile };
      wantedShip = landed.id;
      playerHullClaimed = true;
      bikeOff.visible = true;
      if (bikeFull) bikeFull.visible = false;
      const berths = scene.userData.parked as Array<typeof landed> | undefined;
      const berthIndex = berths?.indexOf(landed) ?? -1;
      if (berthIndex >= 0) berths?.splice(berthIndex, 1);
      landed.pivot.removeFromParent();
      boarded = null;
    }
    if (pressedG && !gPrev && tapeOn) toggleTapeScreen();
    gPrev = pressedG;

    if (sim.mode === "bike") {
      bike.position.set(sim.x, sim.y, sim.z);
      if (!sim.flightMode && !sim.carpet) bike.position.y += shipLandingBounce(sim.shipTouchdown, sim.daySeconds);
      bike.rotation.y = sim.yaw;
      bike.rotation.z = -sim.steer * 0.18;
    } else {
      bike.position.set(sim.bikeX, groundY(sim.bikeX, sim.bikeZ), sim.bikeZ);
      bike.rotation.y = sim.bikeYaw;
      bike.rotation.z = 0;
    }
    const driveController = boarded ? boarded.driveController : bikeDriveController;
    // BUG-016: the flight form belongs to a ship that is moving or thrusting.
    // Hanging still it shows its rest form, like on the ground.
    const flying = sim.mode === "bike" && sim.flightMode;
    const thrusting = Math.abs(sim.engineForward) > 0.05 || Math.abs(sim.engineVertical) > 0.05
      || Math.abs(sim.speed) > 0.6 || Math.abs(sim.vy) > 0.6;
    shipMovingFor = flying && thrusting ? 0.45 : Math.max(0, shipMovingFor - dt);
    const shipMoving = shipMovingFor > 0;
    const blazing = flying && shipMoving;
    if (driveController) {
      driveController.setMode(blazing ? "flight" : "pad");
      driveController.setGroundSpeed(sim.mode === "bike" && !blazing ? sim.speed : 0);
      driveController.setFlightMotion(sim.engineForward, sim.engineVertical);
      driveController.setThrust(blazing
        ? Math.max(Math.abs(sim.engineForward), Math.abs(sim.engineVertical)) * 0.72
        : 0);
      driveController.update(elapsed);
      bike.rotation.z = blazing ? -sim.steer * 0.14 : 0;
    }
    // Opus: the hull banks into the turn, follows the slope and trembles a little (carpet.ts).
    if (sim.carpet && sim.mode === "bike") {
      bike.rotation.z = sim.carpet.roll;
      bike.rotation.x = sim.carpet.pitch;
      bike.position.y = sim.y + sim.carpet.bob;
    } else bike.rotation.x = 0;
    opusLook?.update(elapsed);
    fableLook?.update(elapsed, dt, sim.x, sim.y, sim.z);
    if (bikeOff) bikeOff.visible = !boarded && (!blazing || !bikeFull);
    if (bikeFull) bikeFull.visible = !boarded && blazing;
    if (boarded) {
      boarded.hull.visible = !blazing || !boarded.flightHull;
      if (boarded.flightHull) boarded.flightHull.visible = blazing;
    }

    // IDEA-006: the crystal ridges are crab houses. Every house follows its
    // crab, the legs walk while it runs and the whole house screws itself
    // into the sand when it hides.
    const collectGiver = sim.giverOf("collect") ?? "sera";
    crystalPivots.forEach((pivot, i) => {
      const crab = sim.herd.crabs[i];
      const house = crabHousesInScene[i];
      pivot.visible = !sim.crystals[i];
      if (!crab || !house) return;
      if (sim.crystals[i]) crabSands[i]?.hide();
      const ground = surfaceY(crab.x, crab.z);
      pivot.position.x = crab.x;
      pivot.position.z = crab.z;
      pivot.position.y = ground - crab.sink * house.depth;
      // Fit the house and the leg rig to the local slope before applying the gait.
      const reachAcross = 0.8;
      crabSlope.set(
        (surfaceY(crab.x + reachAcross, crab.z) - surfaceY(crab.x - reachAcross, crab.z)) / (2 * reachAcross),
        (surfaceY(crab.x, crab.z + reachAcross) - surfaceY(crab.x, crab.z - reachAcross)) / (2 * reachAcross),
      ).clampLength(0, 0.8);
      crabGroundNormal.set(-crabSlope.x, 1, -crabSlope.y).normalize();
      crabHeading.setFromAxisAngle(crabUp, crab.heading);
      pivot.quaternion.setFromUnitVectors(crabUp, crabGroundNormal).multiply(crabHeading);
      // the gait: the legs of the rig turn about their hips and knees, the
      // pincers snap and the rock swings on the back of the crab
      const reach = Math.hypot(sim.x - crab.x, sim.z - crab.z);
      animateCrabHouse(house, {
        phase: crab.phase,
        time: elapsed + i * 1.7,
        x: crab.x,
        z: crab.z,
        heading: crab.heading,
        act: crabAct(crab, reach),
        sink: crab.sink,
        alert: crabAlert(reach, CRAB_RULES.catchRadius, CRAB_RULES.spotRadius),
      });
      if (!sim.crystals[i]) crabSands[i]?.update(crab, elapsed, surfaceY);
      // the sand ring that shows where the crab comes up
      const puff = crabPuffs[i];
      if (puff) {
        if (crab.phase === "surfacing" && lastCrabPhase[i] !== "surfacing") {
          puff.position.set(crab.x, ground + 0.05, crab.z);
          puff.visible = true;
          puffT[i] = 1;
        }
        lastCrabPhase[i] = crab.phase;
      }
      const mark = crystalMarkers[i];
      if (mark) {
        // the marker shows the ridge while it is above the sand; a crab under
        // the sand has to be found by looking at the ground
        mark.visible = sim.quests[collectGiver] === "go" && !sim.crystals[i] && sim.herd.aboveGround(crab);
        if (mark.visible) {
          mark.position.x = crab.x;
          mark.position.z = crab.z;
          mark.position.y = ground + 2.35 + bob * 0.12;
        }
      }
    });
    crabPuffs.forEach((puff, i) => {
      if (!puff.visible) return;
      puffT[i] = Math.max(0, puffT[i] - dt / 1.6);
      (puff.material as THREE.MeshBasicMaterial).opacity = puffT[i] * 0.8;
      puff.scale.setScalar(1 + (1 - puffT[i]) * 2.4);
      if (puffT[i] <= 0) puff.visible = false;
    });
    if (keyPivot) {
      keyPivot.visible = !sim.key;
      keyPivot.rotation.y += dt * 0.8;
    }
    if (keyMarker) {
      keyMarker.visible = sim.quests.orr === "go" && !sim.key;
      keyMarker.position.y = groundY(KEY_SPOT.x, KEY_SPOT.z) + 1.35 + bob * 0.1;
    }
    fireSprites.forEach((flame, i) => {
      flame.visible = sim.fires[i];
      flame.scale.setScalar(sim.fires[i] ? 1 + Math.sin(elapsed * 7 + i) * 0.08 : 1);
      const light = fireLights[i];
      if (light) light.intensity = sim.fires[i] ? 2.2 : 0;
      const mark = fireMarkers[i];
      if (mark) mark.visible = sim.quests.bulb === "go" && !sim.fires[i];
    });
    if (coinPivot) coinPivot.visible = sim.chest;
    if (archiveDoor.mesh) archiveDoor.mesh.visible = sim.quests.orr !== "done";
    updateOrr?.(elapsed, sim.quests.orr === "done");
    npcPivots.forEach((pivot, i) => {
      const data = pivot.userData as { baseY?: number };
      if (data.baseY === undefined) data.baseY = pivot.position.y;
      if(pivot.userData.ganesha){
        // Express attention through independent joint pivots; the body strolls below.
        const t=elapsed+i*.83;
        const head=pivot.getObjectByName("head"),left=pivot.getObjectByName("ear_L"),right=pivot.getObjectByName("ear_R"),trunk=pivot.getObjectByName("trunk");
        const talking=sim.dialogue?.quest===pivot.userData.ganesha.slot;
        if(head){
          const angle=Math.atan2(sim.x-pivot.position.x,sim.z-pivot.position.z)-pivot.rotation.y;
          head.rotation.y=talking?Math.max(-.33,Math.min(.33,Math.atan2(Math.sin(angle),Math.cos(angle)))):Math.sin(t*.61)*.045;
        }
        if(left)left.rotation.y=Math.sin(t*1.8)*.105;
        if(right)right.rotation.y=Math.sin(t*1.8+.65)*-.105;
        if(trunk)trunk.rotation.x=Math.sin(t*1.2)*(talking ? .11 : .055);
        // Owner 17.12: a living settlement. Stroll around the post, come home when called.
        const walk=pivot.userData.stroll as {post:StrollPost;state:StrollState;lift:number;stride:number}|undefined;
        if(walk){
          walk.state=strollStep(walk.state,walk.post,dt,Math.hypot(sim.x-walk.post.x,sim.z-walk.post.z),talking);
          const st=walk.state;
          walk.stride=st.moving?walk.stride+dt*5.2:walk.stride*.9;
          const swing=Math.sin(walk.stride)*(st.moving?.32:0);
          for(const [name,sign] of [["leg_L_upper",1],["leg_R_upper",-1],["arm_L_upper",-.6],["arm_R_upper",.6]] as const){
            const joint=pivot.getObjectByName(name);if(joint)joint.rotation.x=swing*sign;
          }
          pivot.position.set(st.x,surfaceY(st.x,st.z)+walk.lift+(st.moving?Math.abs(Math.sin(walk.stride))*.025:0),st.z);
          pivot.rotation.y=st.yaw;
        }else pivot.position.y=data.baseY;
      }else pivot.position.y = data.baseY + Math.sin(elapsed * 1.6 + i) * 0.03;
    });
    if(escortPivot&&sim.escort){
      const e=sim.escort,p=escortPosition(e),travel=Math.hypot(p.x-escortPivot.position.x,p.z-escortPivot.position.z);
      escortStride+=travel*8;
      escortPivot.position.set(p.x,surfaceY(p.x,p.z)+escortGroundOffset+(travel>0?Math.abs(Math.sin(escortStride))*.045:0),p.z);
      escortPivot.rotation.y=p.yaw;
    }
    if (coinPivot?.visible) coinPivot.rotation.y += dt;

    const fx = -Math.sin(sim.yaw);
    const fz = -Math.cos(sim.yaw);
    if (crabCamera.current) {
      // IDEA-006 (QA): a test can hold the camera on a crab house, so the
      // screenshot really shows the crab and not the view of the player.
      desired.copy(crabCamera.current.position);
      look.copy(crabCamera.current.look);
    } else if (phase !== "play") {
      desired.set(14, 7.6, 56);
      look.set(BIKE_PARK.x, 1.3, BIKE_PARK.z - 2);
    } else if (watchingTape) {
      // Frame the cabinet's local -Z face, leaving room below for playback controls.
      const halfHeight = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const distance = Math.max(.72, .46 / (halfHeight * camera.aspect));
      look.copy(story.position).addScaledVector(camera.up, .76);
      look.x -= .15;
      desired.copy(look);
      desired.x -= distance;
      look.y -= .055;
    } else {
      let dist = 5.4;
      let height = 2.2;
      let lookAhead = 1.2;
      if (sim.mode === "bike") {
        seatBox.setFromObject(bike);
        if (!seatBox.isEmpty()) {
          const size = seatBox.getSize(new THREE.Vector3());
          const long = Math.max(size.x, size.z, 2.4);
          dist = long * 1.15 + 3.2;
          // Owner 16.11.2026 (Pearce X4): "камеру повыше" — small bikes got a low camera.
          height = Math.max(3.7, size.y + long * 0.46);
          lookAhead = long * 0.2;
        }
      }
      const carpetCam = !!sim.carpet && sim.mode === "bike";
      if (carpetCam) {
        // Opus: behind and above, looking 15 m ahead along the course, so at speed you see where you go.
        dist += 2.5;
        height += 1.2;
        lookAhead = 15;
      }
      desired.set(sim.x - fx * dist, sim.y + height, sim.z - fz * dist);
      look.set(sim.x + fx * lookAhead, sim.y + (carpetCam ? 0.4 : 1.05), sim.z + fz * lookAhead);
      pullCam(desired);
    }
    const k = snapping ? 1 : 1 - Math.exp(-4.2 * dt);
    camera.position.lerp(desired, k);
    lookSmoothed.lerp(look, k);
    if (sim.carpet && sim.mode === "bike" && phase === "play") {
      // A hard floor after the smoothing, not a lerp: on a sharp rise the camera does not dip into the rock.
      camera.position.y = Math.max(camera.position.y, surfaceY(camera.position.x, camera.position.z) + 2);
    }
    camera.lookAt(lookSmoothed);
    // Part of the bank reaches the camera: you feel the lean, without the sickness of a full roll.
    if (sim.carpet && sim.mode === "bike" && phase === "play") camera.rotateZ(sim.carpet.roll * 0.35);

    sun.position.copy(gold.position);
    sun.target.position.set(0, -0.55, 0);
    sky.position.copy(camera.position);
    planetFx?.(elapsed);
    skyTraffic?.(elapsed);
    (scene.userData.parked as Parameters<typeof syncHullProxy>[0][] | undefined)?.forEach(syncHullProxy);
    for (const update of detailUpdates) update(camera.position);
    updateDayNight();
    const cargo = sim.cargoEvent.active;
    const visual = presentCargo(cargo, sim.cargoEvent.collected, sim.daySeconds);
    const nextCargoPhase=visual?.phase ?? null;
    if(nextCargoPhase==="open"&&cargoPhase!=="open"){
      cargoOpenAt=sim.daySeconds;
      // Pick the model once per collected event. A late GLB must not replay
      // the spent crate after its fallback has already disappeared.
      cargoOpenModel=cargoModels.get("open");
    }else if(nextCargoPhase!=="open")cargoOpenModel=undefined;
    cargoPhase = nextCargoPhase;
    const model = cargoPhase==="open"?cargoOpenModel:cargoPhase?cargoModels.get(cargoPhase):undefined;
    const pickup=cargoPhase==="open"?cargoPickupPose(sim.daySeconds-cargoOpenAt,!!model):null;
    cargoRoot.visible = !!visual && (pickup?.visible ?? true);
    cargoMesh.visible = cargoRoot.visible && !model;
    cargoModels.forEach(m => { m.visible = cargoRoot.visible && m === model; });
    cargoRoot.scale.setScalar(pickup?.scale ?? 1);
    if (visual) {
      const bounce=visual.phase==="closed"?cargoLandingBounce(cargo,sim.daySeconds):pickup?.offset??0;
      cargoRoot.position.set(visual.x, visual.y+bounce, visual.z);
      cargoRoot.rotation.y = elapsed * .45;
    }

    settlePerson(crewBody);
    renderer.render(scene, camera);
    islandFrames++;
  }

  let cargoMapMarker: { x: number; y: number } | null = null;
  const needsMap = mapChanged();
  function paintMap(canvasMap: HTMLCanvasElement) {
    const ctx = canvasMap.getContext("2d");
    if (!ctx) return;
    if (!opusLook && !needsMap(canvasMap, sim.x, sim.z, sim.yaw, sim.cargoEvent.active)) return;
    const w = canvasMap.width;
    const h = canvasMap.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = "rgba(16,32,39,0.72)";
    ctx.fillRect(0, 0, w, h);
    const scale = 48;
    const toX = (x: number) => w / 2 + ((x - sim.x) / scale) * w;
    const toY = (z: number) => h / 2 - ((z - sim.z) / scale) * h;
    ctx.beginPath();
    ctx.strokeStyle = "rgba(226,163,34,0.7)";
    ctx.lineWidth = 2;
    for (let a = 0; a <= 32; a++) {
      const ang = (a / 32) * Math.PI * 2;
      const x = Math.cos(ang) * 54;
      const z = Math.sin(ang) * 54;
      if (a === 0) ctx.moveTo(toX(x), toY(z));
      else ctx.lineTo(toX(x), toY(z));
    }
    ctx.stroke();
    ctx.fillStyle = "#e4a322";
    for (const house of HOUSES) {
      const x = toX(house.x), y = toY(house.z);
      if (onMap(canvasMap, x, y, 3)) ctx.fillRect(x - 3, y - 3, 6, 6);
    }
    ctx.fillStyle = "#8fd0c8";
    ctx.beginPath();
    ctx.arc(toX(SKY.x), toY(SKY.z), 3, 0, Math.PI * 2);
    ctx.fill();
    opusLook?.paint(ctx, toX, toY);
    cargoMapMarker = null;
    const cargo = sim.cargoEvent.active;
    if (cargo) {
      const x = Math.max(8, Math.min(w - 8, toX(cargo.x))), y = Math.max(8, Math.min(h - 8, toY(cargo.z)));
      ctx.fillStyle = "#ffc344"; ctx.beginPath(); ctx.moveTo(x,y-6); ctx.lineTo(x+6,y); ctx.lineTo(x,y+6); ctx.lineTo(x-6,y); ctx.closePath(); ctx.fill();
      cargoMapMarker = { x, y };
    }
    const fx = -Math.sin(sim.yaw);
    const fz = -Math.cos(sim.yaw);
    ctx.strokeStyle = "#f4efe4";
    ctx.beginPath();
    ctx.moveTo(toX(sim.x), toY(sim.z));
    ctx.lineTo(toX(sim.x + fx * 3.2), toY(sim.z + fz * 3.2));
    ctx.stroke();
  }

  function dispose() {
    if(!alive)return;
    alive = false;
    for(const controller of hullControllers)controller.dispose();
    hullControllers.clear();
    hullLifetime.dispose();
    releaseSurface();
    ownPortrait?.(); rivalPortrait?.();
    observer.disconnect();
    stopTeacherDemo();
    if (wasDancing) { endDance(); scene.add(pilot, rivalSpot); }
    restoreJahman();
    if (jahmanModel) { releaseBakedSource(jahmanModel); jahmanModel.removeFromParent(); jahmanModel = null; }
    danceRoom?.dispose();
    opusLook?.dispose();
    document.removeEventListener("fullscreenchange", handleTapeFullscreenChange);
    closeTapeOverlay();
    window.dispatchEvent(new CustomEvent("bcm:tape-near", { detail: 0 }));
    tapeVideo.pause();
    tapeVideo.removeAttribute("src");
    tapeTex.dispose();
    skyLayers.day.map?.dispose(); skyLayers.night.map?.dispose();
    groundTextures.forEach(tex=>tex.dispose());
    renderer.dispose();
    town.dispose();
    geos.forEach((geo) => geo.dispose());
    mats.forEach((mat) => mat.dispose());
    scene.traverse((obj) => {
      const sprite = obj as THREE.Sprite;
      if (sprite.isSprite) {
        const mat = sprite.material;
        mat.map?.dispose();
        mat.dispose();
      }
    });
  }

  let crewToken = 0;
  let wornPerson = "";
  async function wearCrew(species: string) {
    // Another ship, the same person: the figure already walks, no way back through the race model.
    const same = (crewSelection()?.players || context.players)?.find((person) => person.species);
    if (wornPerson && crewBody?.userData.bcmCrewSolid && (!same || same.image === wornPerson)) return;
    const token = ++crewToken;
    try {
      const gltf = await loadIslandCrew(species, (crewSelection()?.players || context.players)?.find(person => person.species));
      if (!alive || token !== crewToken) return;
      const body = gltf.scene;
      fitHeight(body, characterHeight(species));
      solidify(body);
      ownPortrait?.();
      const people = crewSelection()?.players || context.players;
      ownPortrait = attachCrewPortrait(body,people?.find(person => person.species));
      body.rotation.y = Math.PI;
      if (crewBody) pilot.remove(crewBody);
      pilot.children.forEach((child) => {
        child.visible = false;
      });
      pilot.add(body);
      crewBody = body;
      crewRig = bindCrewRig(body, species);
      crewSpecies = species;
      ownDancer = null;
      void wearPerson(token);
    } catch (err) {
      console.warn("BCM crew body skipped", err);
    }
  }

  /** The player's own person, built from the card of the NFT; until then the race model walks. */
  async function wearPerson(token: number) {
    const person = await islandPerson(crewSelection()?.players || context.players, 0);
    const body = await personBody(THREE, person, () => alive && token === crewToken);
    if (!body || !person?.species) return;
    fitHeight(body, characterHeight(person.species));
    body.rotation.y = Math.PI;
    ownPortrait?.(); ownPortrait = () => freePerson(body);
    if (crewBody) pilot.remove(crewBody);
    pilot.add(body);
    crewBody = body;
    crewRig = bindCrewRig(body, person.species);
    crewSpecies = person.species;
    wornPerson = person.image || "";
    ownDancer = null;
  }

  function applyShip(id?: string) {
    if (playerHullClaimed) return;
    if (id) wantedShip = id;
    const selected = crewSelection();
    const base = pilotShip(wantedShip);
    const spec = selected?.shipId === base.id && selected.shipFile?.startsWith("mesh/ships/") && selected.shipParkedFile?.startsWith("mesh/ships/")
      ? { ...base, file: selected.shipParkedFile.slice(5), flightFile: selected.shipFile.slice(5) }
      : base;
    shipChain = shipChain
      .then(async () => {
        if (!alive || playerHullClaimed) return;
        let parkedHull: THREE.Object3D | null = null;
        let flightHull: THREE.Object3D | null = null;
        let controller: MaxhogController | null = null;
        let committed = false;
        try {
          parkedHull = (await loader.loadAsync(shipUrl(spec.file))).scene;
          if (!hullLifetime.adopt(parkedHull)) return;
          settleNose(parkedHull, spec.nose);
          if (!fitLength(parkedHull, spec.island)) return;
          if (spec.flightFile && spec.flightFile !== spec.file) {
            flightHull = (await loader.loadAsync(shipUrl(spec.flightFile))).scene;
            if (!hullLifetime.adopt(flightHull)) return;
            settleNose(flightHull, spec.nose);
            if (!fitLength(flightHull, spec.island)) {
              hullLifetime.release(flightHull);
              flightHull = null;
            }
            if (flightHull) flightHull.visible = false;
          }
          controller = spec.id === "maxhog"
            ? await createMaxhogController(parkedHull, "pad").catch((err) => { console.warn("Max Hog pilot controller unavailable", err); return null; })
            : null;
          if(!alive || playerHullClaimed)return;
          if(bikeDriveController){
            hullControllers.delete(bikeDriveController);
            bikeDriveController.dispose();
          }
          if(bikeOff)hullLifetime.release(bikeOff);
          if(bikeFull)hullLifetime.release(bikeFull);
          // Replace only the starter models. Boarded hulls keep their parent and controls.
          parkedHull.visible = !boarded;
          bike.add(parkedHull);
          if (flightHull) bike.add(flightHull);
          bikeOff = parkedHull;
          bikeFull = flightHull;
          bikeDriveController = controller;
          baseShip = spec;
          if(controller)hullControllers.add(controller);
          committed=true;
        } finally {
          if(!committed){
            controller?.dispose();
            if(parkedHull)hullLifetime.release(parkedHull);
            if(flightHull)hullLifetime.release(flightHull);
          }
        }
      })
      .catch((err) => console.warn("BCM pilot ship skipped", spec.id, err))
      // Owner 17.12 (P3): the chosen hero must replace the old stand-in even when
      // the ship model fails or returns early, so the body is not tied to the hull.
      .then(() => { if (alive) return wearCrew(pilotSpecies(spec.crew)); });
  }

  function crewSelection() {
    if (typeof window === "undefined") return undefined;
    return (window as Window & { BCMMiniCrewSelection?: { shipId?: string; shipFile?: string; shipParkedFile?: string; players?: CrewPerson[] } }).BCMMiniCrewSelection;
  }
  function pilotSpecies(fallback: string) {
    const people = crewSelection()?.players || context.players;
    return people?.find((person) => person.species)?.species || fallback;
  }

  let shipMovingFor = 0;
  let tapeOverlay: HTMLDivElement | null = null;
  function setTapeAudioFocus(active: boolean) {
    window.dispatchEvent(new CustomEvent("bcm:tape-focus", { detail: active }));
  }
  function closeTapeOverlay() {
    const overlay = tapeOverlay;
    if (!overlay) {
      setTapeAudioFocus(false);
      return;
    }
    tapeOverlay = null;
    overlay.remove();
    if (document.fullscreenElement === overlay) document.exitFullscreen?.();
    tapeVideo.style.cssText = "position:fixed;width:2px;height:2px;opacity:0;pointer-events:none";
    host.appendChild(tapeVideo);
    setTapeAudioFocus(false);
  }
  function handleTapeFullscreenChange() {
    if (tapeOverlay && document.fullscreenElement !== tapeOverlay) closeTapeOverlay();
  }
  document.addEventListener("fullscreenchange", handleTapeFullscreenChange);
  function toggleTapeScreen() {
    const tapeOn = sim.tapePhase === "playing" || sim.tapePhase === "paused";
    if (!tapeOn) {
      closeTapeOverlay();
      return;
    }
    if (tapeOverlay) {
      closeTapeOverlay();
      return;
    }
    const overlay = document.createElement("div");
    // BUG-014: the First Planet host is a fixed layer at z-index 1000003, so a
    // layer at 80 opened under the game and nothing was seen.
    overlay.style.cssText = "position:fixed;inset:0;z-index:2147483000;background:#000;display:flex;align-items:center;justify-content:center";
    tapeVideo.style.cssText = "width:100%;height:100%;object-fit:contain;background:#000";
    const close = document.createElement("button");
    close.type = "button";
    close.textContent = "Закрыть";
    close.style.cssText = "position:absolute;top:16px;right:16px;z-index:2;border:0;border-radius:999px;padding:8px 14px;background:#e4a322;color:#102027;font:600 14px sans-serif;cursor:pointer";
    close.addEventListener("click", () => closeTapeOverlay());
    overlay.appendChild(tapeVideo);
    overlay.appendChild(close);
    // If the page already has a full-screen element, only its children are drawn.
    (document.fullscreenElement || document.body).appendChild(overlay);
    tapeOverlay = overlay;
    setTapeAudioFocus(true);
    const request = overlay.requestFullscreen || (overlay as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> }).webkitRequestFullscreen;
    if (request) request.call(overlay, { navigationUI: "hide" })?.catch(() => {});
    void tapeVideo.play()?.catch(() => {});
  }

  // QA handle for browser probes (read-only use: position, mode, walls, carpet state).
  // QA only: the sim and the planet layout (tools/planet-lab/places.mjs looks at each place).
  if (typeof window !== "undefined") (window as unknown as { __BCM_ISLAND_QA__?: unknown }).__BCM_ISLAND_QA__ = { sim, skyTraffic: () => skyTrafficStats(), drawBreakdown: () => {
    // Owner 17.12 (Twinsun slow in Brave): visible meshes per top-level scene child, to find the draw-call hogs.
    const out: Record<string, number> = {};
    scene.children.forEach((child, i) => { if (!child.visible) return; let n = 0; child.traverseVisible(o => { if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite) n++; }); if (!n) return; let label = child.name; if (!label) child.traverse(o => { if (!label && o.name) label = o.name; }); out[`${i}:${label || child.type}@${child.position.toArray().map(v => Math.round(v)).join(",")}`] = n; });
    return out;
  }, reloadBaseShip: async () => { applyShip(); await shipChain; }, boardedShip: () => ({ file: boarded?.parkedFile ?? null, visibleHulls: bike.children.filter(hull => hull.visible).length }), playerHull: () => ({ id: boarded?.id ?? baseShip.id, parkedFile: boarded?.parkedFile ?? baseShip.file, flightFile: boarded?.flightFile ?? baseShip.flightFile, visibleHulls: bike.children.filter(hull => hull.visible).length }), layout: currentLayout(),
    // IDEA-006: what the renderer really does with the crab houses - the
    // pivot follows the crab, the house sinks, the legs walk and the marker
    // shows only a crab that waits above the sand.
    crabStats: () => ({
      houses: crabHousesInScene.map((house, i) => {
        const pivot = crystalPivots[i];
        const crab = sim.herd.crabs[i];
        const mark = crystalMarkers[i];
        const puff = crabPuffs[i];
        return {
          id: i,
          phase: crab?.phase ?? "missing",
          sink: crab?.sink ?? 0,
          heading: crab?.heading ?? 0,
          pivot: pivot ? pivot.position.toArray() : null,
          pivotYaw: pivot ? pivot.rotation.y : null,
          groundUp: pivot ? crabUp.clone().applyQuaternion(pivot.quaternion).toArray() : null,
          ground: crab ? surfaceY(crab.x, crab.z) : null,
          pivotVisible: pivot ? pivot.visible : false,
          legs: house.legs.map((leg) => ({
            y: leg.hip.rotation.y,
            x: leg.hip.rotation.z,
            knee: leg.knee ? leg.knee.rotation.z : null,
            side: leg.side,
            row: leg.row,
          })),
          eyes: house.eyes.map((eye) => ({ y: eye.rotation.y, x: eye.rotation.x })),
          claws: house.claws.map((claw) => ({ y: claw.rotation.y })),
          sway: house.house ? house.house.rotation.z : null,
          bodyY: house.body ? house.body.position.y : null,
          bodyBase: house.bodyBase,
          depth: house.depth,
          markerVisible: mark ? mark.visible : false,
          markerAt: mark ? mark.position.toArray() : null,
          puffVisible: puff ? puff.visible : false,
          act: crab ? crabAct(crab, Math.hypot(sim.x - crab.x, sim.z - crab.z))?.act ?? null : null,
          arms: house.arms.map((arm) => arm.rotation.x),
          grains: crabSands[i]?.grains.visible ? crabSands[i].grains.count : 0,
          moundVisible: crabSands[i]?.mound.visible ?? false,
          triangles: (() => {
            let sum = 0;
            house.root.traverse((obj) => {
              const mesh = obj as THREE.Mesh;
              if (!mesh.isMesh) return;
              sum += (mesh.geometry.getAttribute("position")?.count ?? 0) / 3;
            });
            return sum;
          })(),
        };
      }),
    }),
    // IDEA-006 (QA): the camera of the island follows the player with a
    // smoothing, so a test that puts the player next to a crab house would
    // photograph the old view. This puts the camera right in front of a
    // house, so the shot shows the crab.
    crabView: (index: number, distance = 5.4, height = 2.0, side = 0.35, turn = 0) => {
      const house = crabHousesInScene[index];
      const pivot = crystalPivots[index];
      if (!house || !pivot) return null;
      const at = pivot.position;
      /* the camera goes in front of the crab, where the eyes and the pincers
         are.  The direction is taken from the rig itself, so the shot is
         right whatever the heading convention is. */
      pivot.updateMatrixWorld(true);
      const body = house.body;
      const forward = new THREE.Vector3(0, 0, 1);
      const look = new THREE.Vector3(at.x, at.y + 0.95, at.z);
      let bodyAt = at.clone();
      const eyeAt = new THREE.Vector3();
      if (house.eyes.length && body) {
        bodyAt = body.getWorldPosition(new THREE.Vector3());
        /* the two eye stalks stand on the front of the carapace, so the mean
           of their bases points at the head */
        let ax = 0, az = 0;
        for (const stalk of house.eyes) {
          const stalkAt = stalk.getWorldPosition(new THREE.Vector3());
          ax += stalkAt.x;
          az += stalkAt.z;
        }
        ax /= house.eyes.length;
        az /= house.eyes.length;
        forward.set(ax - bodyAt.x, 0, az - bodyAt.z);
        if (forward.lengthSq() > 1e-6) forward.normalize();
        eyeAt.set(ax, bodyAt.y + 0.55, az);
        look.copy(eyeAt);
      }
      /* the turn lets a test walk around the crab */
      if (turn) {
        const c = Math.cos(turn), s = Math.sin(turn);
        forward.set(forward.x * c + forward.z * s, 0, -forward.x * s + forward.z * c);
      }
      /* the right of the crab: the camera stands off to the side, so the
         head is seen in three quarters and not from the front */
      const right = new THREE.Vector3(-forward.z, 0, forward.x);
      const position = new THREE.Vector3(
        look.x + forward.x * distance + right.x * side * distance,
        at.y + height,
        look.z + forward.z * distance + right.z * side * distance,
      );
      crabCamera.current = { position, look };
      camera.position.copy(position);
      lookSmoothed.copy(look);
      camera.lookAt(look);
      camera.updateMatrixWorld(true);
      renderer.render(scene, camera);
      const mean = (list: THREE.Object3D[]) => {
        const sum = new THREE.Vector3();
        for (const item of list) sum.add(item.getWorldPosition(new THREE.Vector3()));
        return list.length ? sum.multiplyScalar(1 / list.length).toArray() : null;
      };
      return {
        position: position.toArray(),
        at: at.toArray(),
        look: look.toArray(),
        forward: forward.toArray(),
        body: bodyAt.toArray(),
        eyes: mean(house.eyes),
        claws: mean(house.claws),
        rock: house.house ? house.house.getWorldPosition(new THREE.Vector3()).toArray() : null,
        yaw: pivot.rotation.y,
      };
    },
    crabViewRelease: () => {
      crabCamera.current = null;
      return true;
    },
    opusStats: () => opusLook?.evidence(), opusCompare: () => {
      if (!opusLook) return;
      const draw = (view: THREE.PerspectiveCamera) => {
        renderer.render(scene, view);
        return {calls:renderer.info.render.calls, triangles:renderer.info.render.triangles};
      };
      const overview=camera.clone(); overview.position.set(0,145,100); overview.lookAt(0,0,0); overview.updateMatrixWorld(true);
      try {
        const current=opusLook.compare(()=>draw(camera));
        return {...current, overview:opusLook.compare(()=>draw(overview))};
      } finally { draw(camera); }
    }, roomStats: () => ({ islandFrames, roomFrames,
      calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, elapsed,
      pointLights: localLights.lights.filter(light => light.visible).length,
      camera: danceRoom?.camera.position.toArray(), distance: danceRoom?.distance(), roomActive: wasDancing,
      retroProps: danceRoom?.retroStats() ?? [], theme: danceRoom?.themeStats(), pilotInRoom: pilot.parent === danceRoom?.scene,
      rivalReady: !!rival, bow: sim.dance?.bow ?? null,
      teacherInRoom: !!jahmanPivot && jahmanPivot.parent === danceRoom?.scene,
      teacherDemo: teacherDemo ? { move: teacherDemo.move, teacher: teacherDemo.teacher, elapsed: teacherDemo.elapsed } : null,
      bowAngles: [ownDancer?.rig.bowAngle() ?? 0, rival?.rig.bowAngle() ?? 0],
      bowFacing: [pilot.rotation.y,rivalSpot.rotation.y] }), storyStats: () => ({
      terminal: terminalModel?.name ?? null, cassette: cassetteModel?.name ?? null,
      screenBound: terminalScreen?.material === screenMat,
      videoBound: !!terminalScreen && terminalScreen.material === screenMat && screenMat.map === tapeTex && screenMat.emissiveMap === tapeTex,
    }), cargoStats: () => ({ active: sim.cargoEvent.active, collected: sim.cargoEvent.collected, visible: !!sim.cargoEvent.active && cargoRoot.visible, phase: cargoPhase, feedbackVisible:cargoPhase==='open'&&cargoRoot.visible,visualScale:cargoRoot.scale.x,visualY:cargoRoot.position.y, model: [...cargoModels.values()].find(m => cargoRoot.visible && m.visible)?.name ?? null, loaded: [...cargoModels.keys()], marker: cargoMapMarker, coins: sim.coins }), dayNightStats: () => ({ seconds: sim.daySeconds, sky: skyMaterial.color.getHex(), fog: fog.color.getHex(), sun: sun.intensity, hemi: hemi.intensity, calls: renderer.info.render.calls,
      landingPad: landingPadModel?.name ?? null, landingPadAt: landingPadModel?.position.toArray() ?? null, landingPadFallback: pad.visible,
      groundMaps: groundTextures.map(t=>({name:t.name,width:(t.image as HTMLImageElement).width,height:(t.image as HTMLImageElement).height})), terrainShaderReady,
      ganeshaResidents: npcPivots.filter(p=>p.userData.ganesha).map(p=>({...p.userData.ganesha,position:p.position.toArray(),trunk:p.getObjectByName("trunk")?.rotation.x,head:p.getObjectByName("head")?.rotation.y})),
      planetProps: planetProps.slice(), placementAudit: placementAudit.report(), placementSeed: Number(context.planetSeed)>>>0, fableDeadTree, berthVariants:berthVariants.map(v=>({...v})),
      showcaseJetjet:showcaseJetjet?{x:showcaseJetjet.x,z:showcaseJetjet.z,y:showcaseJetjet.y,parkedFile:showcaseJetjet.parkedFile,flightFile:showcaseJetjet.flightFile,flightReady:!!showcaseJetjet.flightHull}:null,
      dayMap: skyLayers.day.map?.name ?? null, nightMap: skyLayers.night.map?.name ?? null,
      dayOpacity: skyLayers.day.opacity, nightOpacity: skyLayers.night.opacity,
      dayVisible: skyOverlays.day.visible, nightVisible: skyOverlays.night.visible,
      solar: planet.id === "pearce" ? { ...pearceSolar, disk: gold.position.toArray(), light: sun.position.toArray(), visible: gold.visible } : null }) };

  sim.hasNearbyParkedShip = () => {
    const parked = scene.userData.parked as Array<{ x: number; y: number; z: number; fitLength: number }> | undefined;
    return parked?.some(spot => {
      const reach = spot.y > 8 ? Math.max(48, spot.fitLength * 0.65) : 8;
      return Math.hypot(spot.x - sim.x, spot.z - sim.z) < reach;
    }) ?? false;
  };
  function rememberShip(id: string, flightFile: string, parkedFile: string) {
    (window as Window & { BCMRecordSurfaceFlight?: (id: string, flightFile: string, parkedFile: string) => boolean })
      .BCMRecordSurfaceFlight?.(id, flightFile, parkedFile);
  }
  sim.board = () => {
    if (sim.mode !== "foot" || boarded) return false;
    const baseBikeDistance = Math.hypot(sim.x - sim.bikeX, sim.z - sim.bikeZ);
    if (baseBikeDistance < 3.8) {
      sim.mode = "bike";
      sim.flightMode = false;
      sim.engineForward = 0;
      sim.engineVertical = 0;
      sim.vx = 0;
      sim.vz = 0;
      sim.vy = 0;
      sim.speed = 0;
      sim.x = sim.bikeX;
      sim.z = sim.bikeZ;
      sim.yaw = sim.bikeYaw;
      sim.y = hoverFloor(sim.x, sim.z, sim.y);
      rememberShip(baseShip.id, baseShip.flightFile, baseShip.file);
      return true;
    }
    const parked = ((scene.userData as { parked?: Array<{
      pivot: THREE.Group; hull: THREE.Object3D; id: string; parkedFile: string; flightFile: string;
      fitLength: number; flightHull?: THREE.Object3D | null; flightLoading?: boolean;
      driveController?: MaxhogController;
      x: number; z: number; y: number; wall?: Aabb;
    }> }).parked) ?? [];
    let near: (typeof parked)[number] | undefined;
    let bestDistance = Infinity;
    for (const spot of parked) {
      const distance = (spot.x - sim.x) ** 2 + (spot.z - sim.z) ** 2;
      const reach = spot.y > 8 ? Math.max(48, spot.fitLength * 0.65) : 8;
      if (distance < reach * reach && distance < bestDistance) {
        near = spot;
        bestDistance = distance;
      }
    }
    if (!near) return false;
    boarded = near;
    if (near.wall) sim.removeProp(near.wall);
    near.wall = undefined;
    playerHullClaimed = true;
    if (bikeOff) bikeOff.visible = false;
    if (bikeFull) bikeFull.visible = false;
    sim.flightMode = near.y > 8;
    sim.shipTouchdown = null;
    sim.engineForward = 0;
    sim.engineVertical = 0;
    sim.vx = 0;
    sim.vy = 0;
    sim.vz = 0;
    sim.speed = 0;
    near.pivot.remove(near.hull);
    near.hull.visible = true;
    bike.add(near.hull);
    if (near.flightHull) {
      near.pivot.remove(near.flightHull);
      near.flightHull.visible = false;
      bike.add(near.flightHull);
    } else if (near.flightFile && near.flightFile !== near.parkedFile && !near.flightLoading) {
      near.flightLoading = true;
      void loader.loadAsync(shipUrl(near.flightFile)).then((gltf) => {
        const flightHull = gltf.scene;
        if (!hullLifetime.adopt(flightHull)) return;
        settleNose(flightHull, shipNose(near.flightFile));
        if (!fitLength(flightHull, near.fitLength)){hullLifetime.release(flightHull);return;}
        flightHull.visible = false;
        near.flightHull = flightHull;
        if (boarded === near && sim.mode === "bike") bike.add(flightHull);
        else if (bikeOff === near.hull) { bike.add(flightHull); bikeFull = flightHull; }
        else if (parked.includes(near)) near.pivot.add(flightHull);
        else hullLifetime.release(flightHull);
      }).catch((err) => {
        console.warn("BCM ship flight form skipped", near.flightFile, err);
      }).finally(() => {
        near.flightLoading = false;
      });
    }
    sim.mode = "bike";
    sim.x = near.x;
    sim.z = near.z;
    sim.y = near.y + 0.6;
    sim.yaw = near.pivot.rotation.y + near.hull.rotation.y;
    rememberShip(near.id, near.flightFile, near.parkedFile);
    return true;
  };

  pilot.position.set(SPAWN.x, footY(SPAWN.x, SPAWN.z, 0), SPAWN.z);
  applyShip(crewSelection()?.shipId);

  return { sim, netScene: scene, frame, paintMap, resize, dispose, applyShip, toggleTapeScreen, requestTeacherDemo, stopTeacherDemo };
}
