/**
 * SupaFlex on screen (owner 03.12.2026: "попробуй сделать как-то просто, как было в той реализации, используя наш же
 * three.js"). The board of core.ts drawn with Orbis's own renderer (one WebGL context): its own scene and camera, the
 * side the ball is on — green (0) or blue (1) — flipped over when the ball goes through a hole. Rocks and the ball glide
 * to their cells between ticks. Simple shapes are the look of the board itself, not stand-ins for models.
 * A big board (25 rooms, owner 03.12.2026: "уровни надо расширить в 25 раз"; "вот такие платки мне понравились, просто
 * улучшаем"): the same look, a camera that follows the ball, only the cells near it drawn; won rooms dim, gates glow.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { libraryUrl } from "../mesh-url";
import { bake } from "../island/bake";
import { createMobImpactTracker } from "../spring";
import { doorsOpen, relayOpen, roomRect, FUSE, type Board } from "./core";

/** Mob models made by tools/supaflex/generate-mobs.mjs (Dr Arena, 08.12.2026) into mesh/library/supaflex/. */
const MOB_KINDS = ["b", "d", "s", "k", "r", "w"] as const;
const V2_BEETLE_LEGS: Array<[string, number]> = [
  ["leg_L1",0],["leg_L2",1],["leg_L3",0],
  ["leg_R1",1],["leg_R2",0],["leg_R3",1],
];
/** Walking legs of a model and their gait phase (0 / 1): a tripod for the bug, diagonal pairs for the кусач. */
const MOB_LEGS: Record<string, Array<[string, number]>> = {
  b: [["leg_FL", 0], ["leg_FM", 1], ["leg_FR", 0], ["leg_BL", 1], ["leg_BM", 0], ["leg_BR", 1]],
  k: [["leg_FL", 0], ["leg_FR", 1], ["leg_BL", 1], ["leg_BR", 0]],
};
/** The top of a board tile: a model's floor (y = 0) stands here. */
const MOB_FLOOR = 0.07;
/** Models are made at ~0.65 of a cell; a quarter larger they read from the board camera beside the rocks (0.86). */
const MOB_SCALE = 1.25;

const SIDE_TONE = [
  { plate: 0x0d2a18, board: 0x1f7a3a, trace: "#7cf0a0" },
  { plate: 0x0d1a33, board: 0x1f4f9a, trace: "#8cc8ff" },
];

/** Trace layouts of the board tiles: different tiles, one mechanic (every board tile holds a rock until it is eaten). */
const TRACES = [
  [[8, 0, 8, 22, 30, 22], [40, 64, 40, 44, 58, 44], [0, 34, 20, 34, 20, 52], [64, 12, 50, 12, 50, 30]],
  [[0, 16, 26, 16, 26, 40, 64, 40], [44, 0, 44, 24], [12, 64, 12, 46, 34, 46]],
  [[32, 0, 32, 64], [0, 32, 20, 32], [44, 32, 64, 32], [10, 10, 22, 22], [54, 54, 42, 42]],
  [[0, 50, 50, 50, 50, 0], [14, 0, 14, 36, 36, 36]],
];
const PADS = [[[30, 22], [58, 44], [20, 52], [50, 30]], [[26, 40], [44, 24], [34, 46]], [[32, 32], [22, 22], [42, 42]], [[50, 50], [36, 36]]];

function circuit(trace: string, base: string, kind = 0, surface?: CanvasImageSource) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  if (surface) {
    // A subtle authored pattern, with the side colour and circuit traces kept.
    g.globalAlpha = .30;
    g.drawImage(surface,0,0,64,64);
    g.globalAlpha = 1;
  }
  g.strokeStyle = trace;
  g.globalAlpha = 0.55;
  g.lineWidth = 2;
  const lines = TRACES[kind];
  for (const l of lines) { g.beginPath(); g.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) g.lineTo(l[i], l[i + 1]); g.stroke(); }
  g.globalAlpha = 0.9;
  g.fillStyle = trace;
  if (kind === 2) { g.globalAlpha = 0.5; g.fillStyle = "#0a0f0a"; g.fillRect(22, 22, 20, 20); g.fillStyle = trace; }
  for (const [x, y] of PADS[kind]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Canvas texture helper. */
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  draw(c.getContext("2d")!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The artists' sheets (art/Supaflex, 03.12.2026): a steel ball with a glowing orange band round its middle. */
function rockBand() {
  return canvasTex(64, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, "#d8dde4");
    grad.addColorStop(0.42, "#8a9099");
    grad.addColorStop(0.44, "#ff7a18");
    grad.addColorStop(0.5, "#ffd23a");
    grad.addColorStop(0.56, "#ff3a10");
    grad.addColorStop(0.58, "#7a8088");
    grad.addColorStop(1, "#3a3e46");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}
function rockGlow() {
  return canvasTex(64, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 64, 64);
    const grad = g.createLinearGradient(0, 24, 0, 40);
    grad.addColorStop(0, "#000");
    grad.addColorStop(0.5, "#ff8a20");
    grad.addColorStop(1, "#000");
    g.fillStyle = grad;
    g.fillRect(0, 24, 64, 16);
  });
}
/** Hardware is a chip (owner 04.12.2026: "стены сейчас на кассеты похожи, хочется их видеть больше похожими на чипы"):
 *  a black package with silver pins on all four sides, a pin-1 dot and a printed die mark. A fragile chip ('%') is the
 *  same package, cracked and lighter: a diskette's blast breaks it. */
const CHIP = { pins: 6, pin: 7, edge: 12 };
function chipPackage(cracked = false) {
  return canvasTex(128, (g) => {
    g.fillStyle = "#1a1d22";
    g.fillRect(0, 0, 128, 128);
    // Pins: silver legs out of every side of the package.
    g.fillStyle = cracked ? "#9aa2ac" : "#c9cfd8";
    const step = (128 - CHIP.edge * 2) / CHIP.pins;
    for (let i = 0; i < CHIP.pins; i += 1) {
      const p = CHIP.edge + step * i + (step - CHIP.pin) / 2;
      g.fillRect(p, 0, CHIP.pin, CHIP.edge - 2);
      g.fillRect(p, 128 - CHIP.edge + 2, CHIP.pin, CHIP.edge - 2);
      g.fillRect(0, p, CHIP.edge - 2, CHIP.pin);
      g.fillRect(128 - CHIP.edge + 2, p, CHIP.edge - 2, CHIP.pin);
    }
    // The package body.
    const grad = g.createLinearGradient(0, CHIP.edge, 0, 128 - CHIP.edge);
    grad.addColorStop(0, cracked ? "#4a4038" : "#2c3038");
    grad.addColorStop(1, cracked ? "#2e2620" : "#14161a");
    g.fillStyle = grad;
    g.fillRect(CHIP.edge, CHIP.edge, 128 - CHIP.edge * 2, 128 - CHIP.edge * 2);
    g.strokeStyle = "#3c424c";
    g.lineWidth = 2;
    g.strokeRect(CHIP.edge + 4, CHIP.edge + 4, 128 - CHIP.edge * 2 - 8, 128 - CHIP.edge * 2 - 8);
    // Pin-1 dot and the printed die mark.
    g.fillStyle = "#5a606a";
    g.beginPath(); g.arc(CHIP.edge + 14, CHIP.edge + 14, 5, 0, Math.PI * 2); g.fill();
    g.fillStyle = cracked ? "#c08a50" : "#7cf0c8";
    g.globalAlpha = 0.75;
    g.fillRect(44, 56, 40, 4);
    g.fillRect(44, 66, 26, 4);
    g.globalAlpha = 1;
    if (cracked) {
      g.strokeStyle = "#ff9a40";
      g.lineWidth = 2;
      g.beginPath(); g.moveTo(20, 30); g.lineTo(52, 60); g.lineTo(46, 84); g.lineTo(80, 108); g.moveTo(52, 60); g.lineTo(96, 40); g.stroke();
    }
  });
}
/** The diskette: a red 3.5" floppy with its steel shutter and label. */
function diskette() {
  return canvasTex(64, (g) => {
    g.fillStyle = "#c8262a";
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = "#b8c0cc";
    g.fillRect(18, 0, 28, 22);
    g.fillStyle = "#3a3e46";
    g.fillRect(34, 4, 7, 14);
    g.fillStyle = "#f2efe6";
    g.fillRect(10, 30, 44, 30);
    g.fillStyle = "#c8262a";
    g.fillRect(14, 36, 36, 3);
    g.fillRect(14, 44, 24, 3);
  });
}

// Arena item stock: one cell still means one mesh/draw. Room gates (G) and armed
// diskettes deliberately retain their different puzzle-warning visuals.
const ITEM_FILES = ["rock", "chip", "exit", "pill", "diskette", "button"] as const;
type ItemFile = typeof ITEM_FILES[number];
type ItemKey = Exclude<ItemFile, "exit"> | "exitOpen" | "exitShut";
export function stockItemKey(cell: string, exitOpen: boolean): ItemKey | null {
  switch (cell) {
    case "o": return "rock";
    case "*": return "chip";
    case "E": return exitOpen ? "exitOpen" : "exitShut";
    case "p": return "pill";
    case "f": return "diskette";
    case "_": return "button";
    default: return null;
  }
}
const ITEM_WIDTH: Record<ItemKey, number> = {
  rock: .86, chip: .56, exitOpen: .82, exitShut: .82,
  pill: .56, diskette: .62, button: .82,
};
const ITEM_EXTRA_TRIANGLE_BUDGET = 8000;

export function createSupaflexView(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a10);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x101820, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(-4, 8, 12);
  scene.add(key);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(x: T) => { geos.push(x); return x; };
  const m = <T extends THREE.Material>(x: T) => { mats.push(x); return x; };
  const GEO = {
    board: g(new THREE.BoxGeometry(0.96, 0.96, 0.14)),
    wall: g(new THREE.BoxGeometry(1, 1, 0.8)),
    rock: g(new THREE.SphereGeometry(0.43, 24, 16)),
    chip: g(new THREE.BoxGeometry(0.52, 0.52, 0.16)),
    exit: g(new THREE.TorusGeometry(0.34, 0.08, 8, 24)),
    hole: g(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24)),
    plate: g(new THREE.BoxGeometry(0.82, 0.82, 0.06)),
    door: g(new THREE.BoxGeometry(0.92, 0.92, 0.7)),
    ball: g(new THREE.SphereGeometry(0.4, 24, 16)),
    eye: g(new THREE.SphereGeometry(0.07, 10, 8)),
    // Mobs after the artists' sheets (art/Supaflex): a red bug, a blue drone with two rotors, a green slime.
    shell: g(new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
    head: g(new THREE.SphereGeometry(0.16, 12, 8)),
    drone: g(new THREE.SphereGeometry(0.26, 18, 12)),
    rotor: g(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16)),
    slime: g(new THREE.SphereGeometry(0.36, 18, 12)),
    blade: g(new THREE.BoxGeometry(0.78, 0.13, 0.06)),
    pivot: g(new THREE.SphereGeometry(0.1, 12, 8)),
    roller: g(new THREE.SphereGeometry(0.34, 20, 14)),
    band: g(new THREE.TorusGeometry(0.34, 0.045, 8, 28)),
    mound: g(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    segment: g(new THREE.SphereGeometry(0.2, 14, 10)),
    // The ball: a head (eyes) and a lower jaw that chews as it moves.
    skull: g(new THREE.SphereGeometry(0.4, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62)),
    jaw: g(new THREE.SphereGeometry(0.4, 24, 10, 0, Math.PI * 2, Math.PI * 0.62, Math.PI * 0.38)),
    mouth: g(new THREE.CircleGeometry(0.35, 20)),
    fragile: g(new THREE.BoxGeometry(0.94, 0.94, 0.6)),
    pill: g(new THREE.CapsuleGeometry(0.13, 0.3, 6, 14)),
    disk: g(new THREE.BoxGeometry(0.62, 0.62, 0.08)),
    blast: g(new THREE.SphereGeometry(0.55, 16, 10)),
  };
  const MAT = {
    board: SIDE_TONE.map((t) => m(new THREE.MeshStandardMaterial({ map: circuit(t.trace, "#" + t.board.toString(16).padStart(6, "0")), roughness: 0.7 }))),
    /** Board tile kinds per side (index by a cell hash). */
    // The board glows from within (the artists' green and blue glass tiles); the traces light brightest.
    kinds: SIDE_TONE.map((t) => TRACES.map((_, k) => { const tex = circuit(t.trace, "#" + t.board.toString(16).padStart(6, "0"), k); return m(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.1 })); })),
    wall: (() => { const tex = chipPackage(); return m(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x2a3a34, emissiveIntensity: 0.5, metalness: 0.5, roughness: 0.38 })); })(),
    fragile: (() => { const tex = chipPackage(true); return m(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x3a2410, emissiveIntensity: 0.6, metalness: 0.35, roughness: 0.5 })); })(),
    pill: m(new THREE.MeshStandardMaterial({ color: 0xff5ad8, emissive: 0xff40c0, emissiveIntensity: 1.1, roughness: 0.25 })),
    disk: m(new THREE.MeshStandardMaterial({ map: diskette(), roughness: 0.5, metalness: 0.2 })),
    armed: m(new THREE.MeshStandardMaterial({ map: diskette(), emissive: 0xff2010, emissiveIntensity: 0.9, roughness: 0.5 })),
    blast: m(new THREE.MeshBasicMaterial({ color: 0xffa030, transparent: true, opacity: 0.8, depthWrite: false })),
    mouth: m(new THREE.MeshBasicMaterial({ color: 0x3a0a0a, side: THREE.DoubleSide })),
    powered: m(new THREE.MeshStandardMaterial({ color: 0xff8af0, roughness: 0.35, emissive: 0xff40c0, emissiveIntensity: 0.8 })),
    frame: m(new THREE.MeshStandardMaterial({ color: 0x23262c, metalness: 0.7, roughness: 0.5 })),
    rock: m(new THREE.MeshStandardMaterial({ map: rockBand(), emissiveMap: rockGlow(), emissive: 0xffffff, emissiveIntensity: 1, metalness: 0.75, roughness: 0.28 })),
    chip: m(new THREE.MeshStandardMaterial({ color: 0x1fb8d8, emissive: 0x1fb8d8, emissiveIntensity: 0.8 })),
    exitShut: m(new THREE.MeshStandardMaterial({ color: 0x6a4a20, emissive: 0x3a2008, emissiveIntensity: 0.4 })),
    exitOpen: m(new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xffa020, emissiveIntensity: 1.1 })),
    hole: m(new THREE.MeshBasicMaterial({ color: 0x020305 })),
    plate: m(new THREE.MeshStandardMaterial({ color: 0x8a1818, emissive: 0x400808, emissiveIntensity: 0.5 })),
    plateOn: m(new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 1 })),
    door: m(new THREE.MeshStandardMaterial({ color: 0xc08a30, metalness: 0.7, roughness: 0.35 })),
    relayPad:m(new THREE.MeshStandardMaterial({color:0x782cc7,emissive:0x461080,emissiveIntensity:.7,metalness:.4})),
    relayWeight:m(new THREE.MeshStandardMaterial({color:0xd5aaff,emissive:0x9a4cff,emissiveIntensity:.8,metalness:.65,roughness:.28})),
    relayDoor:m(new THREE.MeshStandardMaterial({color:0x723ba0,emissive:0x2d084c,emissiveIntensity:.7,metalness:.65})),
    relayLive:m(new THREE.MeshStandardMaterial({color:0xd49cff,emissive:0x9a4cff,emissiveIntensity:1.2,metalness:.35})),
    ball: m(new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.4, emissive: 0x402a00, emissiveIntensity: 0.4 })),
    eye: m(new THREE.MeshBasicMaterial({ color: 0x101010 })),
    gateShut: m(new THREE.MeshStandardMaterial({ color: 0x1a3a48, emissive: 0x081820, emissiveIntensity: 0.4 })),
    gateOpen: m(new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x20c8ff, emissiveIntensity: 1.2 })),
    done: SIDE_TONE.map(() => m(new THREE.MeshStandardMaterial({ color: 0x23302a, roughness: 0.9 }))),
    base: SIDE_TONE.map((t) => m(new THREE.MeshStandardMaterial({ color: t.plate, roughness: 0.9 }))),
  };

  const root = new THREE.Group();
  scene.add(root);
  let builtFor: Board | null = null;
  let base: THREE.Mesh | null = null;
  let cells: (THREE.Mesh | null)[][] = [];
  // The ball (owner 04.12.2026: "колобку анимацию при движении — движение нижней челюсти, типа жуёт"): a head with its
  // eyes on the face toward the camera and a lower jaw hinged under them; the mouth shows dark when the jaw drops.
  // The sphere is cut across its front (toward the camera, -y): the chin cap is the jaw. It swings down round the
  // ball's middle, opening a dark mouth along the cut while the ball rolls.
  const ball = new THREE.Group();
  const skull = new THREE.Mesh(GEO.skull, MAT.ball);
  ball.add(skull);
  const jaw = new THREE.Mesh(GEO.jaw, MAT.ball);
  ball.add(jaw);
  const mouth = new THREE.Mesh(GEO.mouth, MAT.mouth);
  mouth.rotation.x = Math.PI / 2;
  mouth.position.y = -0.4 * Math.cos(Math.PI * 0.38) + 0.005;
  ball.add(mouth);
  const eyes = [new THREE.Mesh(GEO.eye, MAT.eye), new THREE.Mesh(GEO.eye, MAT.eye)];
  eyes[0].position.set(-0.13, 0.12, 0.34);
  eyes[1].position.set(0.13, 0.12, 0.34);
  eyes.forEach((e) => ball.add(e));
  root.add(ball);
  /** Diskettes left on the board and the flashes of their blasts. */
  const bombMeshes: THREE.Mesh[] = [];
  const blastFx: Array<{ mesh: THREE.Mesh; t0: number }> = [];
  const MOB_MAT = {
    shell: m(new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.4, metalness: 0.2 })),
    dark: m(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.6 })),
    drone: m(new THREE.MeshStandardMaterial({ color: 0x2a6adf, emissive: 0x0a2a70, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 })),
    rotor: m(new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.7, roughness: 0.35 })),
    slime: m(new THREE.MeshStandardMaterial({ color: 0x3ad04a, emissive: 0x0e5a14, emissiveIntensity: 0.7, roughness: 0.25, transparent: true, opacity: 0.9 })),
    glow: m(new THREE.MeshBasicMaterial({ color: 0xffe08a })),
    steel: m(new THREE.MeshStandardMaterial({ color: 0xc8d0dc, metalness: 0.85, roughness: 0.2 })),
    pivot: m(new THREE.MeshStandardMaterial({ color: 0xd02a2a, emissive: 0x500808, emissiveIntensity: 0.6 })),
    hunt: m(new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.4 })),
    gun: m(new THREE.MeshStandardMaterial({ color: 0x4a525e, metalness: 0.8, roughness: 0.3 })),
    cyan: m(new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x20c0ff, emissiveIntensity: 1.2 })),
    dirt: m(new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.95 })),
    worm: m(new THREE.MeshStandardMaterial({ color: 0xd8a070, roughness: 0.6, emissive: 0x3a1a08, emissiveIntensity: 0.4 })),
  };
  // The mobs' models (Y up, front +Z, floor y = 0, about 0.65 of a cell). Until a model is in — or if it fails to
  // load — its mob keeps the simple shape below, so the board never waits for the network.
  const mobModels: Partial<Record<string, THREE.Object3D>> = {};
  let disposed = false;
  const TILE_SURFACES = [
    ["grass","cracked_stone","gray_masonry"],
    ["blue_glass","ice_cracks","riveted_metal"],
  ] as const;
  const tileLoader = new THREE.TextureLoader();
  TILE_SURFACES.forEach((names, side) => names.forEach((name, kind) => {
    void tileLoader.loadAsync(libraryUrl("supaflex/tiles/supaflex_tile_" + name + ".png")).then(tex => {
      try {
        if (disposed || tex.image.width !== 128 || tex.image.height !== 128) return;
        const mat = MAT.kinds[side][kind];
        const tone = SIDE_TONE[side];
        const replacement = circuit(tone.trace, "#" + tone.board.toString(16).padStart(6,"0"),kind,tex.image);
        const previous = mat.map;
        mat.map = replacement;
        mat.emissiveMap = replacement;
        mat.needsUpdate = true;
        previous?.dispose();
      } finally { tex.dispose(); }
    }).catch(() => { /* fallback is the existing circuit material */ });
  }));
  const modelLoader = new GLTFLoader();
  const itemModels: Partial<Record<ItemKey, { geometry: THREE.BufferGeometry; triangles: number; halfHeight: number }>> = {};
  const itemMat = m(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .58, metalness: .18, side: THREE.DoubleSide,
  }));
  const itemExitOpenMat = m(new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: .52, metalness: .15, side: THREE.DoubleSide,
    emissive: 0xff5410, emissiveIntensity: .18,
  }));
  function releaseItemSource(source: THREE.Object3D) {
    const geometry = new Set<THREE.BufferGeometry>(), material = new Set<THREE.Material>();
    const textures = new Set<THREE.Texture>();
    source.traverse(o => {
      const mesh = o as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometry.add(mesh.geometry);
      for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.add(mat);
    });
    geometry.forEach(x => x.dispose());
    material.forEach(x => {
      for (const value of Object.values(x)) if (value instanceof THREE.Texture) textures.add(value);
      x.dispose();
    });
    textures.forEach(x => x.dispose());
  }
  function bakeItem(source: THREE.Object3D, item: ItemKey) {
    const exit = item === "exitOpen" || item === "exitShut";
    const mesh = bake(source, ITEM_WIDTH[item], exit ? "y" : "xz");
    const geometry = mesh.geometry;
    try {
      // Models are Y-up. The board lies in XY with Z up. Exit faces the camera
      // like the original torus; other items lie on the board.
      if (!exit) geometry.rotateX(Math.PI / 2);
      geometry.computeBoundingBox();
      const bounds = geometry.boundingBox!;
      const size = bounds.getSize(new THREE.Vector3());
      const center = bounds.getCenter(new THREE.Vector3());
      const factor = Math.min(1, ITEM_WIDTH[item] / Math.max(.001, size.x, size.y), .86 / Math.max(.001, size.z));
      geometry.translate(-center.x, -center.y, -center.z);
      geometry.scale(factor, factor, factor);
      geometry.computeBoundingSphere();
      const triangles = (geometry.index?.count ?? geometry.attributes.position.count) / 3;
      if (!Number.isFinite(triangles) || triangles < 1 || triangles > 1500) throw new Error("item triangle budget");
      geos.push(geometry);
      itemModels[item] = { geometry, triangles, halfHeight: size.z * factor / 2 };
    } catch (error) {
      geometry.dispose();
      throw error;
    }
  }
  for (const file of ITEM_FILES) {
    void modelLoader.loadAsync(libraryUrl("supaflex/supaflex_item_" + file + ".glb")).then(gltf => {
      const source = gltf.scene;
      try {
        if (disposed) return;
        if (file === "exit") {
          // The GLB supplies mutually exclusive state subtrees; never bake both.
          for (const state of ["exitOpen", "exitShut"] as const) {
            const variant = source.clone(true);
            const hidden = variant.getObjectByName(state === "exitOpen" ? "closed_state" : "open_state");
            const shown = variant.getObjectByName(state === "exitOpen" ? "open_state" : "closed_state");
            if (!hidden?.parent || !shown) continue;
            hidden.parent.remove(hidden);
            bakeItem(variant, state);
          }
        } else bakeItem(source, file);
      } finally { releaseItemSource(source); }
    }).catch(() => { /* primitive cell remains playable */ });
  }
  const holeModels: Array<THREE.BufferGeometry | undefined> = [];
  for (const [side, color] of ["green", "yellow"].entries()) {
    void modelLoader.loadAsync(libraryUrl("supaflex/mobs-v2/supaflex_hole_" + color + ".glb")).then(gltf => {
      const source = gltf.scene;
      try {
        if (disposed) return;
        // Retain the dark center, not an invisible gap revealing the board.
        const center = new THREE.Mesh(new THREE.CylinderGeometry(.25,.25,.04,24),
          new THREE.MeshStandardMaterial({color:0x020305,roughness:1}));
        source.add(center);
        const mesh = bake(source,.76,"xz");
        const geometry = mesh.geometry;
        geometry.rotateX(Math.PI / 2);
        geometry.computeBoundingSphere();
        const count = (geometry.index?.count ?? geometry.attributes.position.count) / 3;
        if (count > 500 || count <= 0) { geometry.dispose(); return; }
        geos.push(geometry);
        holeModels[side] = geometry;
      } finally { releaseItemSource(source); }
    }).catch(() => { /* original dark hole remains */ });
  }
  // V2 models have the same triangle/primitive budgets as the playable v1 mobs.
  // Keep the old source as a network fallback; do not introduce unsupported g/t AI.
  for (const kind of MOB_KINDS) {
    modelLoader.loadAsync(libraryUrl(`supaflex/mobs-v2/supaflex_mob_${kind}.glb`))
      .catch(error => {
        if (disposed) throw error;
        return modelLoader.loadAsync(libraryUrl(`supaflex/supaflex_mob_${kind}.glb`));
      }).then((gltf) => {
      if (disposed) { releaseItemSource(gltf.scene); return; }
      gltf.scene.traverse((o) => {
        const mesh = o as THREE.Mesh;
        if (!mesh.isMesh) return;
        geos.push(mesh.geometry);
        (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((x) => mats.push(x));
      });
      mobModels[kind] = gltf.scene;
      // Mobs already on the board change into the model where they stand.
      builtFor?.mobs.forEach((mb, i) => {
        const old = mobMeshes[i];
        if (mb.kind !== kind || !old) return;
        const grp = mobMesh(kind);
        grp.userData.at = old.userData.at;
        root.remove(old);
        root.add(grp);
        mobMeshes[i] = grp;
      });
    }).catch(() => { /* the simple shape stays */ });
  }
  /** A model's copy turned to the board: its up (+Y) to the board's +Z, its front (+Z) to +Y (dir 0 = up the board). */
  function modelMob(model: THREE.Object3D) {
    const grp = new THREE.Group();
    const body = model.clone(true);
    body.rotation.set(Math.PI / 2, 0, Math.PI, "ZYX");
    body.scale.setScalar(MOB_SCALE);
    grp.add(body);
    const parts: Record<string, THREE.Object3D> = {};
    body.traverse((o) => { if (o.name) parts[o.name] = o; });
    const lens = parts.single_cyan_lens as THREE.Mesh | undefined;
    if (lens) lens.userData.calm = lens.material;
    grp.userData.parts = parts;
    return grp;
  }
  function mobMesh(kind: string) {
    const model = mobModels[kind];
    if (model) return modelMob(model);
    const grp = new THREE.Group();
    if (kind === "b") {
      const sh = new THREE.Mesh(GEO.shell, MOB_MAT.shell); sh.rotation.x = Math.PI / 2; grp.add(sh);
      const hd = new THREE.Mesh(GEO.head, MOB_MAT.dark); hd.position.set(0, 0.3, 0.1); grp.add(hd);
      for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.glow); e.scale.setScalar(0.5); e.position.set(x, 0.42, 0.18); grp.add(e); }
    } else if (kind === "d") {
      grp.add(new THREE.Mesh(GEO.drone, MOB_MAT.drone));
      for (const x of [-0.36, 0.36]) { const r = new THREE.Mesh(GEO.rotor, MOB_MAT.rotor); r.rotation.x = Math.PI / 2; r.position.set(x, 0, 0.12); grp.add(r); }
      for (const x of [-0.08, 0.08]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.glow); e.scale.setScalar(0.6); e.position.set(x, -0.12, 0.2); grp.add(e); }
    } else if (kind === "k") {
      // кусач: two crossed steel blades on a red pivot.
      for (const a of [0.5, -0.5]) { const bl = new THREE.Mesh(GEO.blade, MOB_MAT.steel); bl.rotation.z = a; grp.add(bl); }
      grp.add(new THREE.Mesh(GEO.pivot, MOB_MAT.pivot));
    } else if (kind === "r") {
      // шар-бот: a gunmetal ball with a cyan band and one eye.
      grp.add(new THREE.Mesh(GEO.roller, MOB_MAT.gun));
      const band = new THREE.Mesh(GEO.band, MOB_MAT.cyan); grp.add(band);
      const eye = new THREE.Mesh(GEO.eye, MOB_MAT.cyan); eye.scale.setScalar(1.3); eye.position.set(0, 0.22, 0.24); grp.add(eye);
    } else if (kind === "w") {
      // червь: a mound while it warns (child 0), segments when it is up (child 1).
      const mound = new THREE.Mesh(GEO.mound, MOB_MAT.dirt); mound.rotation.x = Math.PI / 2; mound.scale.set(1, 1, 0.5); grp.add(mound);
      const body = new THREE.Group();
      for (let k = 0; k < 3; k += 1) { const seg = new THREE.Mesh(GEO.segment, MOB_MAT.worm); seg.position.z = 0.15 + k * 0.22; seg.scale.setScalar(1 - k * 0.12); body.add(seg); }
      const mouth = new THREE.Mesh(GEO.eye, MOB_MAT.dark); mouth.scale.setScalar(1.6); mouth.position.set(0, -0.14, 0.62); body.add(mouth);
      grp.add(body);
    } else {
      const bl = new THREE.Mesh(GEO.slime, MOB_MAT.slime); bl.scale.set(1, 1, 0.6); grp.add(bl);
      for (const x of [-0.1, 0.1]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.dark); e.position.set(x, -0.08, 0.2); grp.add(e); }
    }
    return grp;
  }
  /** One mesh per mob of the board, gliding from its last cell. */
  const mobImpact=createMobImpactTracker();
  let mobImpactPhase=-1;
  let mobImpactSide=-1;
  let mobMeshes: THREE.Group[] = [];
  let mobFrom: Array<{ x: number; y: number; t0: number }> = [];

  /** Glides: a cell's mesh starts offset from where it came from and settles into its cell. */
  const glide = new Map<string, { dx: number; dy: number; t0: number }>();
  let ballFrom = { x: 0, y: 0, t0: 0 };
  let lastPlayer = { x: -1, y: -1, side: -1 };
  let lastTicks = -1;
  let flipAt = -1;
  const GLIDE_MS = 140;
  const toX = (b: Board, x: number) => x - (b.w - 1) / 2;
  const toY = (b: Board, y: number) => (b.h - 1) / 2 - y;

  function build(b: Board) {
    mobImpact.reset();mobImpactPhase=b.phase;mobImpactSide=b.player.side;
    root.clear();
    root.add(ball);
    base = new THREE.Mesh(g(new THREE.BoxGeometry(b.w + 0.4, b.h + 0.4, 0.3)), MAT.base[0]);
    base.position.z = -0.25;
    root.add(base);
    cells = [];
    for (let y = 0; y < b.h; y += 1) {
      const row: (THREE.Mesh | null)[] = [];
      for (let x = 0; x < b.w; x += 1) {
        const r = b.rooms;
        if (r?.sizes) {
          const index = r.order.indexOf(Math.floor(y/r.rh)*r.cols+Math.floor(x/r.rw));
          const size = r.sizes[index];
          if (!size || x%r.rw>=size[0] || y%r.rh>=size[1]) { row.push(null); continue; }
        }
        const mesh = new THREE.Mesh(GEO.board, MAT.board[0]);
        mesh.userData = { x, y };
        mesh.position.set(toX(b, x), toY(b, y), 0);
        root.add(mesh);
        row.push(mesh);
      }
      cells.push(row);
    }
    bombMeshes.length = 0;
    blastFx.length = 0;
    mobMeshes = b.mobs.map((mb) => { const grp = mobMesh(mb.kind); root.add(grp); return grp; });
    mobFrom = b.mobs.map((mb) => ({ x: mb.x, y: mb.y, t0: 0 }));
    builtFor = b;
    glide.clear();
    lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
    ballFrom = { x: b.player.x, y: b.player.y, t0: 0 };
    lastTicks = b.ticks;
    // Frame the board; a big board is framed a room at a time around the ball.
    look = { x: toX(b, b.player.x), y: toY(b, b.player.y) };
    frame(b);
  }

  /** Where the camera looks (board units); it eases after the ball on a big board. */
  let look = { x: 0, y: 0 };
  let lastNow = 0;
  function frame(b: Board) {
    if (!b.rooms) {
      const span = Math.max(b.w * 0.62, b.h, b.w*.85/Math.max(.35,camera.aspect));
      camera.position.set(0, -span * 0.55, span * 1.55);
      camera.lookAt(0, -0.3, 0);
      return;
    }
    const q = roomRect(b), rw = q[2]-q[0]+1, rh=q[3]-q[1]+1;
    const wide = rw > 21 || rh > 11;
    const visibleW = wide ? Math.min(rw,21) : rw;
    const visibleH = wide ? Math.min(rh,11) : rh;
    const span = Math.max((visibleW + 5) * 0.62, visibleH + 5, (visibleW + 2) * 0.85 / Math.max(.35,camera.aspect));
    camera.position.set(look.x, look.y - span * 0.55, span * 1.55);
    camera.lookAt(look.x, look.y - 0.3, 0);
  }
  /** The cells drawn: all on a one-room board, the window round the camera on a big one. */
  const VIEW = { x: 16, y: 11 };

  function dress(mesh: THREE.Mesh, c: string, b: Board, s: number, pressed: boolean, now: number) {
    mesh.visible = c !== " ";
    mesh.rotation.set(0, 0, 0);
    mesh.position.z = 0;
    switch (c) {
      case ".": mesh.geometry = GEO.board; mesh.material = MAT.kinds[s][((mesh.userData.x * 7 + mesh.userData.y * 13) ^ (mesh.userData.x >> 2)) % TRACES.length]; break;
      case "#": {
        // A room's frame is plain dark steel, set lower; the hardware modules with hazard stripes stand inside.
        const r = b.rooms, x = mesh.userData.x, y = mesh.userData.y;
        const size = r?.sizes?.[r.order.indexOf(Math.floor(y/r.rh)*r.cols+Math.floor(x/r.rw))];
        const rim = r ? x % r.rw === 0 || x % r.rw === (size?.[0]??r.rw) - 1 || y % r.rh === 0 || y % r.rh === (size?.[1]??r.rh) - 1 : x === 0 || y === 0 || x === b.w - 1 || y === b.h - 1;
        mesh.geometry = GEO.wall; mesh.material = rim ? MAT.frame : MAT.wall; mesh.position.z = rim ? 0.12 : 0.33;
        break;
      }
      case "o": mesh.geometry = GEO.rock; mesh.material = MAT.rock; mesh.position.z = 0.43; if (pressed) mesh.position.z += 0.06; break;
      case "*": mesh.geometry = GEO.chip; mesh.material = MAT.chip; mesh.position.z = 0.3; mesh.rotation.z = now * 0.002; break;
      case "E": mesh.geometry = GEO.exit; mesh.material = b.cores >= b.need ? MAT.exitOpen : MAT.exitShut; mesh.position.z = 0.35; break;
      case "G": {
        // A room's gate: lit once its room's chips are in; it spins while it waits for the ball.
        const r = b.rooms, open = !!r && r.got[r.at] >= r.need[r.at] && roomRect(b)[0] <= mesh.userData.x && mesh.userData.x <= roomRect(b)[2] && roomRect(b)[1] <= mesh.userData.y && mesh.userData.y <= roomRect(b)[3];
        mesh.geometry = GEO.exit; mesh.material = open ? MAT.gateOpen : MAT.gateShut; mesh.position.z = 0.35;
        if (open) mesh.rotation.y = now * 0.004;
        break;
      }
      case "O": mesh.geometry = GEO.hole; mesh.material = MAT.hole; mesh.rotation.x = Math.PI / 2; mesh.position.z = 0.02; break;
      case "_": mesh.geometry = GEO.plate; mesh.material = MAT.plate; mesh.position.z = 0.03; break;
      case "j": mesh.geometry=GEO.plate;mesh.material=MAT.relayPad;mesh.position.z=.03;break;
      case "Q": {
        const powered=relayOpen(b,s,mesh.userData.x,mesh.userData.y);
        mesh.geometry=powered?GEO.plate:GEO.door;mesh.material=powered?MAT.relayLive:MAT.relayDoor;
        mesh.position.z=powered?.03:.35;break;
      }
      case "%": mesh.geometry = GEO.fragile; mesh.material = MAT.fragile; mesh.position.z = 0.24; break;
      case "p": mesh.geometry = GEO.pill; mesh.material = MAT.pill; mesh.position.z = 0.32; mesh.rotation.set(0, 0, now * 0.003); mesh.rotation.x = Math.PI / 2 - 0.5; break;
      case "f": mesh.geometry = GEO.disk; mesh.material = MAT.disk; mesh.position.z = 0.12 + Math.sin(now * 0.004 + mesh.userData.x) * 0.04; break;
      case "D": mesh.geometry = GEO.door; mesh.material = MAT.door; mesh.position.z = 0.35; mesh.visible = !doorsOpen(b, s, mesh.userData.x, mesh.userData.y); break;
      default: mesh.visible = false;
    }
  }

  /** A model mob's life by its named parts: legs step while it glides, rotors spin, the шар-бот rolls, the червь surfaces. */
  function animateModel(mb: Board["mobs"][number], grp: THREE.Group, parts: Record<string, THREE.Object3D>, i: number, now: number, glideK: number) {
    const hunting = mb.mode === "hunt";
    grp.position.z = MOB_FLOOR;
    const legs = mb.kind === "b" && parts.leg_L1 ? V2_BEETLE_LEGS : MOB_LEGS[mb.kind];
    if (legs) {
      const gait = glideK < 1 ? 0.5 : 0.08, pace = hunting ? 0.05 : 0.03;
      for (const [name, phase] of legs) { const leg = parts[name]; if (leg) leg.rotation.y = Math.sin(now * pace + phase * Math.PI + i) * gait; }
    }
    if (mb.kind === "d") {
      grp.position.z = MOB_FLOOR + 0.2 + Math.sin(now * 0.006 + i) * 0.05;
      if (parts.rotor_L) parts.rotor_L.rotation.y = now * 0.03;
      if (parts.rotor_R) parts.rotor_R.rotation.y = -now * 0.03;
      else if (parts.rotor_blades_R && parts.rotor_arm_R) {
        // Some V2 exports flatten the right rotor. Reparenting would change
        // its authored origin; the blade mesh itself still spins around Y.
        parts.rotor_blades_R.rotation.y = -now * 0.03;
      }
    } else if (mb.kind === "s") {
      const w = 1 + Math.sin(now * 0.008 + i) * 0.08;
      grp.scale.set(w, w, 2 - w);
    } else if (mb.kind === "k") {
      // Hunting: the lens burns red and the legs scuttle.
      const lens = parts.single_cyan_lens as THREE.Mesh | undefined;
      if (lens) lens.material = hunting ? MOB_MAT.hunt : (lens.userData.calm as THREE.Material);
    } else if (mb.kind === "r") {
      // Rolling: the shell turns under its band; checking: its eye blinks.
      const roll = mb.mode === "roll" ? now * 0.02 : 0;
      for (const name of ["segmented_steel_sphere", "front_panel_seam", "side_panel_meridian"]) if (parts[name]) parts[name].rotation.x = roll;
      const eye = mb.mode !== "check" || Math.floor(now / 180) % 2 === 0;
      if (parts.single_front_eye) parts.single_front_eye.visible = eye;
    } else if (mb.kind === "w") {
      grp.visible = grp.visible && (mb.mode === "warn" || mb.mode === "up");
      if (parts.mound) parts.mound.visible = mb.mode === "warn" || mb.mode === "up";
      if (parts.body) parts.body.visible = mb.mode === "up";
      if (parts.body_rise) {
        parts.body_rise.visible = mb.mode === "up";
        parts.body_rise.position.y = .15 + (mb.mode === "up" ? Math.sin(now * .01 + i) * .025 : 0);
      }
      if (mb.mode === "up") grp.position.z = MOB_FLOOR + Math.sin(now * 0.01 + i) * 0.03 - 0.03;
      grp.rotation.z += Math.sin(now * 0.005 + i) * 0.25;
    }
  }

  let w = 0, h = 0;
  const renderSize=new THREE.Vector2();
  function resize() {
    const canvas = renderer.domElement;
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    renderer.getSize(renderSize);
    if (cw === w && ch === h && renderSize.x===cw && renderSize.y===ch) return;
    w = cw; h = ch;
    renderer.setSize(w,h,false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render(b: Board, now: number) {
    resize();
    if (b !== builtFor) build(b);
    else if(!b.rooms)frame(b);
    const s = b.player.side;
    // A new tick: note where each moved rock came from, and where the ball was.
    if (b.ticks !== lastTicks) {
      lastTicks = b.ticks;
      for (const [ms, fx, fy, tx, ty] of b.moved) if (ms === s) glide.set(tx + ":" + ty, { dx: fx - tx, dy: fy - ty, t0: now });
      for (const [bs, bx2, by2] of b.blasts) {
        if (bs !== s) continue;
        const fx = new THREE.Mesh(GEO.blast, MAT.blast);
        fx.position.set(toX(b, bx2), toY(b, by2), 0.4);
        root.add(fx);
        blastFx.push({ mesh: fx, t0: now });
      }
      if (b.player.x !== lastPlayer.x || b.player.y !== lastPlayer.y || b.player.side !== lastPlayer.side) {
        if (b.player.side !== lastPlayer.side) { flipAt = now; ballFrom = { x: b.player.x, y: b.player.y, t0: 0 }; }
        else if (Math.abs(b.player.x - lastPlayer.x) + Math.abs(b.player.y - lastPlayer.y) > 1) ballFrom = { x: b.player.x, y: b.player.y, t0: 0 };
        else ballFrom = { x: lastPlayer.x, y: lastPlayer.y, t0: now };
        const dx = b.player.x - lastPlayer.x;
        if (dx) ball.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (b.player.y !== lastPlayer.y) ball.rotation.y = 0;
        lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
      }
    }
    if (base) base.material = MAT.base[s];
    const cellsOf = b.sides[s];
    // The camera eases after the ball (a big board).
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1;
    lastNow = now;
    if (b.rooms) {
      const e = 1 - Math.exp(-dt * 5);
      // The whole room in view, leaning toward the ball.
      const q = roomRect(b);
      const wide=q[2]-q[0]+1>21||q[3]-q[1]+1>11;
      const follow=wide ? .9 : .4;
      const tx = toX(b, (q[0] + q[2]) / 2) * (1-follow) + toX(b, b.player.x) * follow, ty = toY(b, (q[1] + q[3]) / 2) * (1-follow) + toY(b, b.player.y) * follow;
      look.x += (tx - look.x) * e;
      look.y += (ty - look.y) * e;
      frame(b);
    }
    const cx = look.x + (b.w - 1) / 2, cy = (b.h - 1) / 2 - look.y;
    const r = b.rooms;
    const doneUpTo = r ? r.at : 0;
    const roomOf = (x: number, y: number) => (r ? r.order.indexOf(Math.floor(y / r.rh) * r.cols + Math.floor(x / r.rw)) : 0);
    let itemExtraTriangles = 0;
    for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) {
      const mesh = cells[y][x];
      if (!mesh) continue;
      if (r && (Math.abs(x - cx) > VIEW.x || Math.abs(y - cy) > VIEW.y)) { mesh.visible = false; continue; }
      const c = cellsOf.cells[y][x];
      dress(mesh, c, b, s, cellsOf.plates[y][x], now);
      // A won room dims: its board is spent.
      if (r && c === "." && roomOf(x, y) < doneUpTo) mesh.material = MAT.done[s];
      // A rock on a plate shows the plate lit under it.
      if (c === "o" && cellsOf.plates[y][x]) mesh.material = MAT.rock;
      mesh.position.x = toX(b, x);
      mesh.position.y = toY(b, y);
      const gl = glide.get(x + ":" + y);
      if (gl && c === "o") {
        const k = Math.min(1, (now - gl.t0) / GLIDE_MS);
        mesh.position.x += gl.dx * (1 - k);
        mesh.position.y -= gl.dy * (1 - k);
        mesh.rotation.z = -gl.dx * (1 - k) * 1.2;
        if (k >= 1) glide.delete(x + ":" + y);
      }
      const hole = c === "O" ? holeModels[s] : undefined;
      if (mesh.visible && hole) {
        const extra = Math.max(0, (hole.index?.count ?? hole.attributes.position.count) / 3 -
          (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3);
        if (itemExtraTriangles + extra <= ITEM_EXTRA_TRIANGLE_BUDGET) {
          itemExtraTriangles += extra;
          mesh.geometry = hole;
          mesh.material = itemMat;
          mesh.rotation.set(0,0,0);
        }
      }
      const relayWeight=c==="o"&&!!cellsOf.relayPlates?.[y]?.[x];
      if(relayWeight){mesh.material=MAT.relayWeight;mesh.position.z+=.06;}
      const itemKey = relayWeight?null:stockItemKey(c, b.cores >= b.need);
      const item = itemKey && itemModels[itemKey];
      if (mesh.visible && item && itemKey) {
        const previousTriangles = (mesh.geometry.index?.count ?? mesh.geometry.attributes.position.count) / 3;
        const extra = Math.max(0, item.triangles - previousTriangles);
        if (itemExtraTriangles + extra <= ITEM_EXTRA_TRIANGLE_BUDGET) {
          itemExtraTriangles += extra;
          mesh.geometry = item.geometry;
          mesh.material = itemKey === "exitOpen" ? itemExitOpenMat : itemMat;
          mesh.position.z = Math.max(mesh.position.z, .07 + item.halfHeight);
          if (itemKey === "pill") mesh.rotation.x = 0;
        }
      }
    }
    // The ball rolls from its last cell into its new one.
    const k = ballFrom.t0 ? Math.min(1, (now - ballFrom.t0) / GLIDE_MS) : 1;
    const bx = ballFrom.x + (b.player.x - ballFrom.x) * k, by = ballFrom.y + (b.player.y - ballFrom.y) * k;
    ball.position.set(toX(b, bx), toY(b, by), 0.42);
    ball.scale.setScalar(b.state === "crushed" ? 0.6 : 1);
    ball.scale.z = b.state === "crushed" ? 0.2 : 1;
    // Chewing: the lower jaw drops and closes while the ball rolls on (and a beat after each step).
    const since = ballFrom.t0 ? now - ballFrom.t0 : 1e9;
    const chew = since < GLIDE_MS + 140 ? Math.abs(Math.sin(since * 0.022)) : 0;
    jaw.rotation.x = chew * 0.6;
    mouth.visible = chew > 0.08;
    // A pill's power: the ball glows pink and blinks as it wears off.
    const lit = b.power > 0 && (b.power > 3 || Math.floor(now / 120) % 2 === 0);
    skull.material = lit ? MAT.powered : MAT.ball;
    jaw.material = skull.material;
    // Diskettes left on the board: red, blinking faster as the fuse burns.
    while (bombMeshes.length < b.bombs.length) { const bm = new THREE.Mesh(GEO.disk, MAT.armed); root.add(bm); bombMeshes.push(bm); }
    bombMeshes.forEach((bm, i) => {
      const k2 = b.bombs[i];
      bm.visible = !!k2 && k2.s === s;
      if (!k2) return;
      bm.position.set(toX(b, k2.x), toY(b, k2.y), 0.12);
      const beat = 260 / (FUSE - k2.t + 1);
      bm.scale.setScalar(Math.floor(now / beat) % 2 ? 1.12 : 0.95);
    });
    for (let i = blastFx.length - 1; i >= 0; i -= 1) {
      const fx = blastFx[i], k3 = (now - fx.t0) / 380;
      if (k3 >= 1) { root.remove(fx.mesh); blastFx.splice(i, 1); continue; }
      fx.mesh.scale.setScalar(0.4 + k3 * 1.1);
      (fx.mesh.material as THREE.MeshBasicMaterial).opacity = 0.8 * (1 - k3);
    }
    if(mobImpactPhase!==b.phase||mobImpactSide!==s){mobImpact.reset();mobImpactPhase=b.phase;mobImpactSide=s;}
    const impactRoom=roomRect(b);
    // Mobs: on the side shown, alive, gliding to their new cell.
    b.mobs.forEach((mb, i) => {
      const grp = mobMeshes[i];
      if (!grp) return;
      const fr = mobFrom[i];
      const last = grp.userData.at as { x: number; y: number } | undefined;
      if (!last || last.x !== mb.x || last.y !== mb.y) {
        const jump = !last || Math.abs(last.x - mb.x) + Math.abs(last.y - mb.y) > 1;
        // Begin a new glide at the currently displayed position, not the old target.
        const prevK = fr && fr.t0 ? Math.max(0, Math.min(1, (now - fr.t0) / GLIDE_MS)) : 1;
        const x = jump ? mb.x : fr ? fr.x + (last!.x - fr.x) * prevK : last!.x;
        const y = jump ? mb.y : fr ? fr.y + (last!.y - fr.y) * prevK : last!.y;
        mobFrom[i] = { x, y, t0: jump ? 0 : now };
        grp.userData.at = { x: mb.x, y: mb.y };
      }
      const f2 = mobFrom[i];
      const k = f2.t0 ? Math.max(0, Math.min(1, (now - f2.t0) / GLIDE_MS)) : 1;
      const mx = f2.x + (mb.x - f2.x) * k, my = f2.y + (mb.y - f2.y) * k;
      grp.visible = mb.alive && mb.side === s;
      grp.position.set(toX(b, mx), toY(b, my), mb.kind === "d" ? 0.5 + Math.sin(now * 0.006 + i) * 0.05 : 0.3);
      grp.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][mb.dir] ?? 0;
      const impactVisible=mb.side===s&&mb.x>=impactRoom[0]&&mb.x<=impactRoom[2]&&mb.y>=impactRoom[1]&&mb.y<=impactRoom[3]&&
        (mb.kind!=="w"||mb.mode==="up");
      const impact=mobImpact.sample(mb,mb.alive,impactVisible,now);
      if(!mb.alive){
        // Reuse the existing group for a short shrink/impact; core already killed it.
        grp.visible=impact>0;
        grp.scale.setScalar(impact);
        if(grp.visible)grp.position.set(toX(b,mb.x),toY(b,mb.y),MOB_FLOOR+.16*impact);
        return;
      }
      grp.scale.setScalar(1);
      const parts = grp.userData.parts as Record<string, THREE.Object3D> | undefined;
      if (parts) { animateModel(mb, grp, parts, i, now, k); return; }
      if (mb.kind === "s") { const w = 1 + Math.sin(now * 0.008 + i) * 0.08; grp.scale.set(w, 2 - w, 1); }
      if (mb.kind === "d") grp.children.forEach((c, ci) => { if (ci === 1 || ci === 2) c.rotation.y = now * 0.03; });
      if (mb.kind === "k") {
        // Hunting: the blades snap and the pivot glows red.
        const snap = mb.mode === "hunt" ? Math.sin(now * 0.03) * 0.35 : Math.sin(now * 0.004) * 0.1;
        (grp.children[0] as THREE.Mesh).rotation.z = 0.5 + snap;
        (grp.children[1] as THREE.Mesh).rotation.z = -0.5 - snap;
        (grp.children[2] as THREE.Mesh).material = mb.mode === "hunt" ? MOB_MAT.hunt : MOB_MAT.pivot;
      }
      if (mb.kind === "r") {
        // Rolling: the ball turns; checking: its eye blinks.
        grp.children[0].rotation.x = mb.mode === "roll" ? now * 0.02 : 0;
        grp.children[2].visible = mb.mode !== "check" || Math.floor(now / 180) % 2 === 0;
      }
      if (mb.kind === "w") {
        grp.visible = mb.alive && mb.side === s && (mb.mode === "warn" || mb.mode === "up");
        grp.children[0].visible = mb.mode === "warn";
        grp.children[1].visible = mb.mode === "up";
        grp.position.z = mb.mode === "up" ? 0.05 + Math.sin(now * 0.01 + i) * 0.06 : 0.02;
        grp.rotation.z = Math.sin(now * 0.005 + i) * 0.4;
      }
    });
    // Through a hole: the board flips over to its other side.
    const f = flipAt >= 0 ? Math.min(1, (now - flipAt) / 320) : 1;
    root.scale.x = f < 1 ? Math.abs(Math.cos(f * Math.PI)) * 0.98 + 0.02 : 1;
    // Flip round the ball, not round the middle of a big board.
    root.position.x = ball.position.x * (1 - root.scale.x);
    renderer.render(scene, camera);
  }

  function dispose() {
    disposed = true;
    geos.forEach((x) => x.dispose());
    mats.forEach((x) => { const mm = x as THREE.MeshStandardMaterial; if (mm.map) mm.map.dispose(); x.dispose(); });
  }

  return { render, dispose };
}
