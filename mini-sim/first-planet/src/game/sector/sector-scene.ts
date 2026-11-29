/**
 * An open space sector of its own kind (sector-kinds.js, owner 29.11.2026: "проработай больше вариаций космических
 * секторов с их seed … там свои текстуры и вообще"). The sky is painted per sector (gradient, nebula clouds of the
 * kind's colour turned by the sector's seed), the rocks are the repository's asteroid GLBs tinted for the kind and
 * laid out its way (cloud, belt, reef, a single giant), and the features of the kind stand among them: ship wrecks
 * (baked wreck GLBs), crystals, Tufa guardians, a giant rock, a dead Titan hull. One WebGL context.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { propUrl } from "@/game/mesh-url";
import { classLength, pilotShip, shipUrl, PILOT_SHIPS, ASTEROID_SHOW } from "@/game/ships";
import { aimNose } from "@/game/island/bake";

export type SectorInfo = {
  x: number; y: number; kind: string; title: string; note: string; seed: number; maze: boolean;
  palette: { sky: [string, string]; nebula: string; light: string; stars: string; fog: [number, number] };
  rocks: Array<{ set: string; models: string[]; count: number; size: [number, number]; tint: string }>;
  layout: string;
  features: {
    wrecks?: number;
    crystals?: { count: number; models: string[] };
    guardians?: { count: number; model: string };
    giant?: { model: string; size: number };
    hulk?: { model: string; length: number };
  };
  pirates: number;
  twist: { hue: number; tilt: number; spin: number };
};
/** A neighbour seen in the sky (sector-kinds.js neighbours). */
export type SectorNeighbour = { dx: number; dy: number; ring: number; kind: string; bright: string | null; dir: { x: number; y: number; z: number }; glow: string };
type Body = { position: { x: number; y: number; z: number }; forward: { x: number; y: number; z: number }; up: { x: number; y: number; z: number }; bank: number };

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The sky of the sector: a vertical gradient with nebula clouds of the kind, turned by the seed. */
function paintSky(info: SectorInfo) {
  const rand = seeded(info.seed ^ 0x9e3779b9);
  const c = document.createElement("canvas");
  c.width = 1024; c.height = 512;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 512);
  grad.addColorStop(0, info.palette.sky[0]);
  grad.addColorStop(1, info.palette.sky[1]);
  g.fillStyle = grad;
  g.fillRect(0, 0, 1024, 512);
  const neb = new THREE.Color(info.palette.nebula);
  const hsl = { h: 0, s: 0, l: 0 };
  neb.getHSL(hsl);
  neb.setHSL((hsl.h + info.twist.hue / 360 + 1) % 1, hsl.s, hsl.l);
  const clouds = info.layout === "belt" ? 26 : 16;
  for (let i = 0; i < clouds; i++) {
    // A belt sector paints its dust as a band across the sky.
    const x = rand() * 1024;
    const y = info.layout === "belt" ? 256 + (rand() - 0.5) * 90 : rand() * 512;
    const r = 60 + rand() * (info.layout === "belt" ? 140 : 220);
    const cg = g.createRadialGradient(x, y, 0, x, y, r);
    const a = 0.08 + rand() * 0.18;
    cg.addColorStop(0, `rgba(${Math.round(neb.r * 255)},${Math.round(neb.g * 255)},${Math.round(neb.b * 255)},${a})`);
    cg.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = cg;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSectorScene(canvas: HTMLCanvasElement, info: SectorInfo, getShip: () => Body | null, near: SectorNeighbour[] = []) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 16000);
  const disposables: Array<{ dispose: () => void }> = [];
  const keep = <T extends { dispose: () => void }>(x: T) => { disposables.push(x); return x; };

  // Sky, stars, fog, light: all from the kind, turned by the seed.
  const skyTex = keep(paintSky(info));
  const sky = new THREE.Mesh(keep(new THREE.SphereGeometry(12000, 32, 16)), keep(new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false, depthWrite: false })));
  sky.rotation.y = info.twist.spin;
  scene.add(sky);
  const rand = seeded(info.seed);
  const starPos: number[] = [];
  for (let i = 0; i < 1600; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = 10000 + rand() * 1500, s = Math.sqrt(1 - u * u);
    starPos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
  }
  const starGeo = keep(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, keep(new THREE.PointsMaterial({ color: info.palette.stars, size: 2, sizeAttenuation: false, fog: false }))));
  // Neighbours (owner 29.11.2026: "учитываем видимость соседних секторов"): a soft glow of each neighbour's kind in
  // its direction, nearer ones larger; a star, a station or a planet as a bright point in the glow. No names.
  const glowCanvas = document.createElement("canvas");
  glowCanvas.width = glowCanvas.height = 128;
  const gg = glowCanvas.getContext("2d")!;
  const rg = gg.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,0.9)");
  rg.addColorStop(0.25, "rgba(255,255,255,0.35)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  gg.fillStyle = rg;
  gg.fillRect(0, 0, 128, 128);
  const glowTex = keep(new THREE.CanvasTexture(glowCanvas));
  for (const n of near) {
    const sprite = new THREE.Sprite(keep(new THREE.SpriteMaterial({
      map: glowTex, color: n.glow, transparent: true, depthWrite: false, fog: false,
      opacity: n.bright ? 0.85 : n.ring === 1 ? 0.45 : 0.25, blending: THREE.AdditiveBlending,
    })));
    const size = (n.bright ? 900 : 1800) / n.ring;
    sprite.scale.set(size, size, 1);
    sprite.position.set(n.dir.x * 9000, n.dir.y * 9000, n.dir.z * 9000);
    sprite.name = "neighbour_" + n.dx + "_" + n.dy;
    scene.add(sprite);
  }
  if (info.palette.fog[1] > 0) scene.fog = new THREE.Fog(new THREE.Color(info.palette.nebula).multiplyScalar(0.35), info.palette.fog[0], info.palette.fog[1]);
  scene.background = new THREE.Color(info.palette.sky[1]);
  scene.add(new THREE.HemisphereLight(info.palette.light, 0x111118, 0.8));
  const sun = new THREE.DirectionalLight(info.palette.light, 1.6);
  sun.position.set(Math.cos(info.twist.spin) * 500, 300, Math.sin(info.twist.spin) * 500);
  scene.add(sun);

  // Models of the repository, each loaded once and cloned (clones share geometry).
  const loader = new GLTFLoader();
  let alive = true;
  const models = new Map<string, Promise<THREE.Object3D | null>>();
  const load = (url: string) => {
    let p = models.get(url);
    if (!p) {
      p = new Promise((ok) => loader.load(url, (g) => ok(g.scene), undefined, () => ok(null)));
      models.set(url, p);
    }
    return p;
  };
  const tinted = new Map<string, THREE.Material>();
  const tintOf = (m: THREE.Material, tint: string) => {
    const key = m.uuid + tint;
    let t = tinted.get(key);
    if (!t) {
      t = m.clone();
      const std = t as THREE.MeshStandardMaterial;
      if (std.color) std.color.multiply(new THREE.Color(tint));
      // A faint glow of the kind's own colour: ice reads pale, a reef green, even where the texture is dark.
      if (std.emissive) std.emissive.copy(new THREE.Color(tint)).multiplyScalar(0.16);
      tinted.set(key, keep(t));
    }
    return t;
  };
  /** Put a copy of a GLB at a place, fitted to a size (its largest side), optionally tinted. */
  function place(url: string, at: THREE.Vector3, size: number, opts: { tint?: string; spin?: number; ship?: string } = {}) {
    const holder = new THREE.Group();
    holder.position.copy(at);
    holder.rotation.set(rand() * Math.PI * 2, rand() * Math.PI * 2, rand() * Math.PI * 2);
    scene.add(holder);
    load(url).then((src) => {
      if (!src || !alive) return;
      const copy = src.clone(true);
      if (opts.ship != null) { aimNose(copy, opts.ship); copy.rotation.y += Math.PI; holder.rotation.set(0, rand() * Math.PI * 2, (rand() - 0.5) * 0.6); }
      copy.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(copy);
      const dim = box.getSize(new THREE.Vector3());
      const k = size / Math.max(0.01, opts.ship != null ? Math.max(dim.x, dim.z) : Math.max(dim.x, dim.y, dim.z));
      copy.position.sub(box.getCenter(new THREE.Vector3()));
      const pivot = new THREE.Group();
      pivot.add(copy);
      pivot.scale.setScalar(k);
      if (opts.tint) copy.traverse((n) => {
        const mesh = n as THREE.Mesh;
        if (mesh.isMesh) mesh.material = Array.isArray(mesh.material) ? mesh.material.map((m) => tintOf(m, opts.tint!)) : tintOf(mesh.material, opts.tint!);
      });
      holder.add(pivot);
    });
    return holder;
  }

  // Where things go, by the layout of the kind.
  const tilt = new THREE.Euler(info.twist.tilt, info.twist.spin, 0);
  const spot = (): THREE.Vector3 => {
    if (info.layout === "belt") {
      const a = rand() * Math.PI * 2, r = 260 + rand() * 520;
      return new THREE.Vector3(Math.cos(a) * r, (rand() - 0.5) * 50, Math.sin(a) * r).applyEuler(tilt);
    }
    if (info.layout === "reef") {
      const c = reefCentres[Math.floor(rand() * reefCentres.length)];
      return c.clone().add(new THREE.Vector3((rand() - 0.5) * 220, (rand() - 0.5) * 160, (rand() - 0.5) * 220));
    }
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s = Math.sqrt(1 - u * u), r = 120 + Math.cbrt(rand()) * (info.layout === "single" ? 300 : 650);
    return new THREE.Vector3(Math.cos(a) * s * r, u * r * 0.6, Math.sin(a) * s * r);
  };
  const reefCentres = [0, 1, 2, 3].map(() => new THREE.Vector3((rand() - 0.5) * 900, (rand() - 0.5) * 300, (rand() - 0.5) * 900));
  const rockSpots: THREE.Vector3[] = [];
  for (const group of info.rocks) {
    for (let i = 0; i < group.count; i++) {
      const at = spot();
      rockSpots.push(at);
      const size = group.size[0] + Math.pow(rand(), 2) * (group.size[1] - group.size[0]);
      place(propUrl(group.models[Math.floor(rand() * group.models.length)]), at, size, { tint: group.tint });
    }
  }
  const f = info.features;
  if (f.crystals) {
    for (let i = 0; i < f.crystals.count; i++) {
      const base = rockSpots[Math.floor(rand() * rockSpots.length)] ?? new THREE.Vector3();
      const at = base.clone().add(new THREE.Vector3((rand() - 0.5) * 30, (rand() - 0.5) * 30, (rand() - 0.5) * 30));
      place(propUrl(f.crystals.models[Math.floor(rand() * f.crystals.models.length)]), at, 6 + rand() * 18);
    }
  }
  if (f.wrecks) {
    const ships = [...PILOT_SHIPS, ...ASTEROID_SHOW].filter((s) => s.wreckFile);
    for (let i = 0; i < f.wrecks; i++) {
      const s = ships[Math.floor(rand() * ships.length)];
      place(shipUrl(s.wreckFile), spot(), Math.min(160, classLength(s.id)), { ship: s.nose });
    }
  }
  if (f.giant) place(propUrl(f.giant.model), new THREE.Vector3(0, -f.giant.size * 0.2, -f.giant.size * 1.1), f.giant.size, { tint: "#7a7a84" });
  if (f.hulk) {
    const hulk = pilotShip(f.hulk.model);
    if (hulk.wreckFile) place(shipUrl(hulk.wreckFile), new THREE.Vector3(-400, 150, -1500), f.hulk.length, { ship: hulk.nose });
  }
  const guardians: THREE.Group[] = [];
  if (f.guardians) {
    const g = pilotShip(f.guardians.model);
    for (let i = 0; i < f.guardians.count; i++) {
      const holder = place(shipUrl(g.flightFile), spot(), classLength(g.id), { ship: g.nose });
      guardians.push(holder);
    }
  }

  let w = 1, h = 1;
  function resize() {
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    if (cw === w && ch === h) return;
    w = cw; h = ch;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const shipHolder = new THREE.Group();
  const me = pilotShip("mamba");
  scene.add(shipHolder);
  load(shipUrl(me.flightFile)).then((src) => {
    if (!src || !alive) return;
    const copy = src.clone(true);
    aimNose(copy, me.nose);
    copy.rotation.y += Math.PI;
    copy.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(copy);
    const dim = box.getSize(new THREE.Vector3());
    copy.position.sub(box.getCenter(new THREE.Vector3()));
    const pivot = new THREE.Group();
    pivot.add(copy);
    pivot.scale.setScalar(10 / Math.max(dim.x, dim.z));
    shipHolder.add(pivot);
  });
  const basis = new THREE.Matrix4();

  function frame(time: number) {
    resize();
    // Tufa guardians turn slowly where they stand: big things move slowly (IDEA-042).
    guardians.forEach((g, i) => { g.rotation.y += 0.0008 * (i % 2 ? 1 : -1); });
    const ship = getShip();
    if (ship) {
      const fw = new THREE.Vector3(ship.forward.x, ship.forward.y, ship.forward.z);
      const up = new THREE.Vector3(ship.up.x, ship.up.y, ship.up.z);
      const r = new THREE.Vector3().crossVectors(up, fw).normalize();
      const u2 = new THREE.Vector3().crossVectors(fw, r).normalize();
      basis.makeBasis(r, u2, fw);
      shipHolder.quaternion.setFromRotationMatrix(basis);
      shipHolder.rotateZ(ship.bank);
      shipHolder.position.set(ship.position.x, ship.position.y, ship.position.z);
      camera.position.copy(shipHolder.position).addScaledVector(fw, -22).addScaledVector(up, 7);
      camera.up.copy(up);
      camera.lookAt(shipHolder.position.clone().addScaledVector(fw, 12));
    } else {
      const a = time * 0.00004;
      camera.position.set(Math.sin(a) * 900, 220, Math.cos(a) * 900);
      camera.lookAt(0, 0, 0);
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    alive = false;
    models.forEach((p) => p.then((src) => src?.traverse((n) => {
      const mesh = n as THREE.Mesh;
      if (!mesh.isMesh) return;
      mesh.geometry.dispose();
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => m.dispose());
    })));
    disposables.forEach((d) => d.dispose());
    renderer.dispose();
  }
  return { frame, dispose };
}
