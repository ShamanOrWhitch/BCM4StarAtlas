/**
 * The scene of the faction battle (battle.ts): open space at the centre of the map, an asteroid assembly
 * in the middle, the carriers of MUD, ONI and Ustur at their corners, their fighters and bolts. Before
 * the launch the camera circles the fight; after it, it follows the player's ship. One WebGL context.
 *
 * Owner 26.11.2026: "старайся использовать готовые решения по glb в репозитории". The fighters and the
 * carriers are the catalogue's own GLBs (game/ships.ts), the rocks the repository's asteroid GLBs; a
 * simple shape stands in only while a model loads.
 */
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { propUrl } from "@/game/mesh-url";
import { classLength, pilotShip, shipUrl } from "@/game/ships";
import { aimNose } from "@/game/island/bake";
import { dent, tearOff } from "@/game/damage";
import { BATTLE, CORE_ROCKS, FACTIONS, TITAN, WRECK_FADE, type Battle, type Body, type FactionId, type Impact } from "./battle";

/** The page's memory guard (mini-sim/assets/js/memory-guard.js); absent, the game keeps its full budget. */
type Lru<T> = { has: (k: string) => boolean; get: (k: string) => T | undefined; set: (k: string, v: T) => T; evict: (n: number, inUse?: (k: string) => boolean) => string[] };
type MemoryGuard = { pressure: () => number; keep: (n: number, min?: number) => number; lru: <T>(o: { dispose?: (k: string, v: T) => void }) => Lru<T> };
const memoryGuard = () => (globalThis as unknown as { BCMMemoryGuard?: MemoryGuard }).BCMMemoryGuard ?? null;
/** The same cache without the guard: never lets anything go by itself. */
function plainCache<T>(dispose: (k: string, v: T) => void): Lru<T> {
  const map = new Map<string, { v: T; used: number }>();
  let clock = 0;
  return {
    has: (k) => map.has(k),
    get: (k) => { const e = map.get(k); if (!e) return undefined; e.used = ++clock; return e.v; },
    set: (k, v) => { map.set(k, { v, used: ++clock }); return v; },
    evict: (n, inUse) => {
      const gone: string[] = [];
      [...map.entries()].sort((a, b) => a[1].used - b[1].used).forEach(([k, e]) => {
        if (gone.length >= n || (inUse && inUse(k))) return;
        map.delete(k); dispose(k, e.v); gone.push(k);
      });
      return gone;
    },
  };
}

/** The player's ship: a combat hull of the catalogue. */
export const PLAYER_MODEL = "mamba";

export function createBattleScene(canvas: HTMLCanvasElement, game: Battle) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060c);
  // Far enough for the Titan three kilometres out (megalophobia, owner 29.11.2026).
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 14000);
  scene.add(new THREE.HemisphereLight(0xbfd2ff, 0x221a14, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
  sun.position.set(400, 300, 200);
  scene.add(sun);

  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const keepG = <T extends THREE.BufferGeometry>(g: T) => { geos.add(g); return g; };
  const keepM = <T extends THREE.Material>(m: T) => {
    mats.add(m);
    for (const value of Object.values(m)) if (value instanceof THREE.Texture) textures.add(value);
    return m;
  };

  // Stars: one point cloud far out.
  const starPos: number[] = [];
  let seed = 7;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 1400; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = 9000 + rand() * 2000;
    const s = Math.sqrt(1 - u * u);
    starPos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
  }
  const starGeo = keepG(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, keepM(new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false }))));

  const loader = new GLTFLoader();
  let alive = true;
  /** How each ship GLB was fitted (scale, centre in the turned model), so its wreck lands on the same frame. */
  const fits = new Map<string, { k: number; centre: THREE.Vector3 }>();
  /** Fit a repository GLB into a holder: ships to a length with the nose to +Z, rocks to a size. */
  function dressWith(holder: THREE.Group, url: string, fit: { length?: number; size?: number }, nose = "") {
    if (!url) return;
    loader.load(url, (gltf) => {
      const model = gltf.scene;
      if (!alive) { disposeWreckTemplate(model); return; }
      if (fit.length) { aimNose(model, nose); model.rotation.y += Math.PI; }
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const k = fit.size ? fit.size / Math.max(0.01, Math.max(size.x, size.y, size.z)) : (fit.length ?? 10) / Math.max(0.01, Math.max(size.x, size.z));
      const centre = box.getCenter(new THREE.Vector3());
      if (fit.length) fits.set(url, { k, centre: centre.clone() });
      model.position.sub(centre);
      const pivot = new THREE.Group();
      pivot.add(model);
      pivot.scale.setScalar(k);
      model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) { keepG(mesh.geometry); (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(keepM); }
      });
      // If the temporary hull already took hits, retire its working geometry;
      // the next frame replays the current impact history on the authored hull.
      resetDamage(holder);
      holder.clear();
      holder.add(pivot);
    }, undefined, () => { /* keep the stand-in shape */ });
  }

  const standIn = keepG(new THREE.ConeGeometry(1.4, 6, 6).rotateX(Math.PI / 2));
  const shipModel = (id: string, length: number, color: number) => {
    const ship = pilotShip(id);
    const holder = new THREE.Group();
    holder.add(new THREE.Mesh(standIn, keepM(new THREE.MeshStandardMaterial({ color, roughness: 0.6 }))));
    dressWith(holder, shipUrl(ship.flightFile), { length }, ship.nose);
    return holder;
  };

  // The asteroid assembly in the middle.
  const rockStandIn = keepG(new THREE.IcosahedronGeometry(0.5, 1));
  const rockMat = keepM(new THREE.MeshStandardMaterial({ color: 0x5f5850, roughness: 1, flatShading: true }));
  CORE_ROCKS.forEach((rock, i) => {
    const holder = new THREE.Group();
    const stand = new THREE.Mesh(rockStandIn, rockMat);
    stand.scale.setScalar(rock.size);
    holder.add(stand);
    holder.position.set(rock.at.x, rock.at.y, rock.at.z);
    holder.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    dressWith(holder, propUrl(rock.model), { size: rock.size });
    scene.add(holder);
  });

  // Each faction: a carrier at its corner, a ring of its colour round it.
  (Object.keys(FACTIONS) as FactionId[]).forEach((id) => {
    const f = FACTIONS[id];
    // Each carrier at the real length of its class: a Large one dwarfs the fighters.
    const carrier = shipModel(f.carrier, classLength(f.carrier), f.color);
    carrier.position.set(f.home.x, f.home.y, f.home.z);
    carrier.lookAt(0, 0, 0);
    scene.add(carrier);
    const ring = new THREE.Mesh(keepG(new THREE.TorusGeometry(classLength(f.carrier) * 0.7, 0.8, 6, 64)), keepM(new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.55 })));
    ring.position.copy(carrier.position);
    ring.lookAt(0, 0, 0);
    scene.add(ring);
  });

  // The Titan: Rainbow Phi at 1.5 km, far out over the battle, drifting along its nose.
  const titan = shipModel(TITAN.model, classLength(TITAN.model), 0x3a4252);
  titan.position.set(TITAN.at.x, TITAN.at.y, TITAN.at.z);
  titan.lookAt(0, TITAN.at.y * 0.6, 0);
  titan.rotateY(Math.PI / 2.6);
  scene.add(titan);
  const titanHome = titan.position.clone();
  const titanAhead = new THREE.Vector3(0, 0, 1).applyQuaternion(titan.quaternion);

  // The fighters: a GLB each, and a small marker of its faction colour seen from afar.
  const markerGeo = keepG(new THREE.SphereGeometry(0.9, 8, 6));
  const fighterMeshes = game.state.ships.map((s) => {
    const g = new THREE.Group();
    g.add(shipModel(s.model, 11, FACTIONS[s.faction].color));
    const mark = new THREE.Mesh(markerGeo, keepM(new THREE.MeshBasicMaterial({ color: FACTIONS[s.faction].color })));
    mark.position.set(0, 3.2, 0);
    g.add(mark);
    scene.add(g);
    return g;
  });

  // Wrecks (owner 29.11.2026): a downed ship leaves its torn hull, the catalogue's wreck GLB in the frame of
  // its flight form. The pieces drift apart and tumble; a short white flash and sparks, no burning (D-129).
  // Wreck models are cached by ship; under memory pressure the oldest one nobody shows is let go.
  function disposeWreckTemplate(root: THREE.Object3D) {
    const geometries = new Set<THREE.BufferGeometry>();
    const materials = new Set<THREE.Material>();
    const maps = new Set<THREE.Texture>();
    root.traverse(node => {
      const mesh = node as THREE.Mesh;
      if (!mesh.isMesh) return;
      geometries.add(mesh.geometry);
      (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => materials.add(m));
    });
    geometries.forEach(g => g.dispose());
    materials.forEach(m => {
      for (const value of Object.values(m)) if (value instanceof THREE.Texture) maps.add(value);
      m.dispose();
    });
    maps.forEach(t => t.dispose());
  }
  const freeModel = (_id: string, p: Promise<THREE.Group | null>) => {
    void p.then(tpl => { if (tpl) disposeWreckTemplate(tpl); });
  };
  const guard = memoryGuard();
  const wreckTemplates: Lru<Promise<THREE.Group | null>> = guard ? guard.lru({ dispose: freeModel }) : plainCache(freeModel);
  function wreckTemplate(id: string) {
    let found = wreckTemplates.get(id);
    if (found) return found;
    const ship = pilotShip(id);
    const flightUrl = shipUrl(ship.flightFile);
    found = !ship.wreckFile ? Promise.resolve(null) : new Promise((ok) => loader.load(shipUrl(ship.wreckFile), (gltf) => {
      const model = gltf.scene;
      if (!alive) { disposeWreckTemplate(model); ok(null); return; }
      aimNose(model, ship.nose);
      model.rotation.y += Math.PI;
      model.updateMatrixWorld(true);
      const fit = fits.get(flightUrl);
      let k = fit ? fit.k : 0;
      const centre = fit ? fit.centre : new THREE.Box3().setFromObject(model).getCenter(new THREE.Vector3());
      if (!k) { const sz = new THREE.Box3().setFromObject(model).getSize(new THREE.Vector3()); k = 11 / Math.max(0.01, Math.max(sz.x, sz.z)); }
      model.position.sub(centre);
      const pivot = new THREE.Group();
      pivot.add(model);
      pivot.scale.setScalar(k);
      // Not added to the scene-wide dispose lists: the cache owns these and frees them itself.
      ok(pivot);
    }, undefined, () => ok(null)));
    wreckTemplates.set(id, found);
    return found;
  }
  const flashGeo = keepG(new THREE.SphereGeometry(1, 12, 8));
  const sparkGeo = keepG(new THREE.BufferGeometry());
  const SPARKS = 16;
  const sparkDirs: number[] = [];
  for (let i = 0; i < SPARKS; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, s2 = Math.sqrt(1 - u * u), sp = 6 + rand() * 10;
    sparkDirs.push(Math.cos(a) * s2 * sp, u * sp, Math.sin(a) * s2 * sp);
  }
  sparkGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Array(SPARKS * 3).fill(0), 3));
  type WreckView = { model: string; faded: boolean; root: THREE.Group; chunks: Array<{ obj: THREE.Object3D; dir: THREE.Vector3; base: THREE.Vector3 }>; flash: THREE.Mesh; sparks: THREE.Points };
  const wreckViews = new Map<number, WreckView>();
  function wreckView(id: number, model: string): WreckView {
    let view = wreckViews.get(id);
    if (view) return view;
    const root = new THREE.Group();
    const flash = new THREE.Mesh(flashGeo, new THREE.MeshBasicMaterial({ color: 0xd8ecff, transparent: true, opacity: 0.9, depthWrite: false }));
    const sparks = new THREE.Points(sparkGeo.clone(), new THREE.PointsMaterial({ color: 0xbfe0ff, size: 0.5, transparent: true }));
    scene.add(root, flash, sparks);
    const made: WreckView = { model, faded: false, root, chunks: [], flash, sparks };
    wreckTemplate(model).then((tpl) => {
      if (!tpl || !alive || wreckViews.get(id) !== made) return;
      const copy = tpl.clone(true);
      root.add(copy);
      copy.updateMatrixWorld(true);
      const all = new THREE.Box3().setFromObject(copy).getCenter(new THREE.Vector3());
      copy.traverse((node) => {
        if (!/^wreck_chunk_/.test(node.name)) return;
        const c = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());
        const dir = c.sub(all);
        made.chunks.push({ obj: node, dir: dir.lengthSq() > 1e-6 ? dir.normalize() : new THREE.Vector3(0, 1, 0), base: node.position.clone() });
      });
    });
    wreckViews.set(id, made);
    return made;
  }
  function retireWreckView(view: WreckView) {
    scene.remove(view.root, view.flash, view.sparks);
    view.sparks.geometry.dispose();
    (view.flash.material as THREE.Material).dispose();
    (view.sparks.material as THREE.Material).dispose();
    // A non-faded view borrows its materials and geometry from the cache.
    if (view.faded) {
      const own = new Set<THREE.Material>();
      view.root.traverse(node => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => own.add(m));
      });
      own.forEach(m => m.dispose());
    }
    view.root.clear();
    view.chunks.length = 0;
  }
  const spinQ = new THREE.Quaternion();
  const spinAxis = new THREE.Vector3();

  // Damage you can see (owner 29.11.2026: "научить наши корабли деформации и поломкам"). Each fighter loaded its
  // own GLB, so its meshes are its own: a bolt dents the side it came in from; at set hits a piece tears off and
  // drifts in space, tumbling (nothing burns in vacuum, D-129), fading after a while. A respawned fighter comes back whole.
  type Hurt = { seen: number; torn: number; whole: Map<THREE.Mesh, THREE.BufferGeometry> };
  const hurts = new Map<THREE.Object3D, Hurt>();
  type Drift = { mesh: THREE.Mesh; vel: THREE.Vector3; spin: THREE.Vector3; life: number };
  const drifts: Drift[] = [];
  const shipMeshes = (holder: THREE.Object3D) => {
    const out: THREE.Mesh[] = [];
    holder.traverse((n) => { const m = n as THREE.Mesh; if (m.isMesh && m.geometry && m.geometry.getAttribute("position")) out.push(m); });
    return out;
  };
  function resetDamage(holder: THREE.Object3D) {
    const hurt = hurts.get(holder);
    if (!hurt) return;
    const retired = new Set<THREE.BufferGeometry>();
    for (const [mesh, original] of hurt.whole) {
      if (mesh.geometry !== original) retired.add(mesh.geometry);
      mesh.geometry = original;
    }
    retired.forEach(g => g.dispose());
    hurt.whole.clear();
    hurt.seen = 0;
    hurt.torn = 0;
  }
  function showDamage(holder: THREE.Object3D, impacts: Impact[], tearAt: number[], hitsTaken: number, size: number) {
    let hurt = hurts.get(holder);
    if (!hurt) { hurt = { seen: 0, torn: 0, whole: new Map() }; hurts.set(holder, hurt); }
    if (impacts.length < hurt.seen) {
      // Back whole (a respawn or a fresh ship), not another orphan clone.
      resetDamage(holder);
    }
    if (impacts.length === hurt.seen) return;
    holder.updateMatrixWorld(true);
    const centreW = holder.getWorldPosition(new THREE.Vector3());
    for (let n = hurt.seen; n < impacts.length; n += 1) {
      const hit = impacts[n];
      const local = new THREE.Vector3(hit.x, hit.y * 0.4, hit.z).normalize().multiplyScalar(size * 0.45);
      const atW = holder.localToWorld(local.clone());
      const tear = hurt.torn < tearAt.length && hitsTaken >= tearAt[hurt.torn] && n === impacts.length - 1;
      for (const mesh of shipMeshes(holder)) {
        if (!hurt.whole.has(mesh)) {
          const original = mesh.geometry;
          hurt.whole.set(mesh, original);
          // Even a non-indexed model/stand-in may share its geometry with
          // another hull. Every damaged mesh gets its own working buffer.
          mesh.geometry = original.index ? original.toNonIndexed() : original.clone();
        }
        const k = mesh.getWorldScale(new THREE.Vector3()).x || 1;
        const at = mesh.worldToLocal(atW.clone());
        const centre = mesh.worldToLocal(centreW.clone());
        const pos = mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
        dent(pos.array as Float32Array, at, (size * 0.3) / k, (size * 0.08) / k, centre, n + 1);
        if (tear) {
          const col = mesh.geometry.getAttribute("color") as THREE.BufferAttribute | undefined;
          const piece = tearOff(pos.array as Float32Array, col && col.itemSize === 3 ? (col.array as Float32Array) : null, at, (size * 0.18) / k);
          if (piece.positions.length >= 9) {
            const g = new THREE.BufferGeometry();
            g.setAttribute("position", new THREE.BufferAttribute(piece.positions, 3));
            g.computeVertexNormals();
            const m = new THREE.Mesh(g, Array.isArray(mesh.material) ? mesh.material[0] : mesh.material);
            m.applyMatrix4(mesh.matrixWorld);
            scene.add(m);
            const out = atW.clone().sub(centreW).normalize().multiplyScalar(6 + Math.random() * 6);
            drifts.push({ mesh: m, vel: out, spin: new THREE.Vector3(Math.random() * 4 - 2, Math.random() * 4 - 2, Math.random() * 4 - 2), life: 12 });
          }
        }
        pos.needsUpdate = true;
        mesh.geometry.computeVertexNormals();
      }
      if (tear) hurt.torn += 1;
    }
    hurt.seen = impacts.length;
  }

  const playerMesh = shipModel(PLAYER_MODEL, 10, 0xffffff);
  scene.add(playerMesh);

  const boltGeo = keepG(new THREE.CylinderGeometry(0.18, 0.18, 4.2, 5).rotateX(Math.PI / 2));
  const boltMat: Record<string, THREE.Material> = {
    player: keepM(new THREE.MeshBasicMaterial({ color: 0xffffff })),
    mud: keepM(new THREE.MeshBasicMaterial({ color: FACTIONS.mud.color })),
    oni: keepM(new THREE.MeshBasicMaterial({ color: FACTIONS.oni.color })),
    ustur: keepM(new THREE.MeshBasicMaterial({ color: FACTIONS.ustur.color })),
  };
  const boltMeshes: THREE.Mesh[] = [];

  let w = 1, h = 1;
  function resize() {
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    if (cw === w && ch === h) return;
    w = cw; h = ch;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  const basis = new THREE.Matrix4();
  let lastMemoryCheck = 0;
  const place = (obj: THREE.Object3D, body: Body) => {
    const f = new THREE.Vector3(body.forward.x, body.forward.y, body.forward.z);
    const u = new THREE.Vector3(body.up.x, body.up.y, body.up.z);
    const r = new THREE.Vector3().crossVectors(u, f).normalize();
    const u2 = new THREE.Vector3().crossVectors(f, r).normalize();
    basis.makeBasis(r, u2, f);
    obj.quaternion.setFromRotationMatrix(basis);
    obj.rotateZ(body.bank);
    obj.position.set(body.position.x, body.position.y, body.position.z);
  };

  function frame(time: number) {
    if (!alive) return;
    resize();
    const s = game.state;
    // The Titan creeps along its nose: a few metres a second, a slow giant.
    titan.position.copy(titanHome).addScaledVector(titanAhead, ((time / 1000) * TITAN.drift) % 2000);
    s.ships.forEach((ship, i) => {
      const g = fighterMeshes[i];
      g.visible = ship.hp > 0;
      if (g.visible) {
        place(g, ship.body);
        // A fighter has 4 hull: pieces tear off at its 2nd and 3rd hit.
        showDamage(g, ship.impacts, [2, 3], BATTLE.fighterHp - ship.hp, 11);
      }
    });
    // Torn pieces drift on in space, tumbling, and fade.
    for (let i = drifts.length - 1; i >= 0; i -= 1) {
      const p = drifts[i];
      p.life -= 1 / 60;
      p.mesh.position.addScaledVector(p.vel, 1 / 60);
      p.mesh.rotation.x += p.spin.x / 60;
      p.mesh.rotation.y += p.spin.y / 60;
      p.mesh.rotation.z += p.spin.z / 60;
      if (p.life <= 0) { scene.remove(p.mesh); p.mesh.geometry.dispose(); drifts.splice(i, 1); }
    }

    // Wrecks: placed on the frame the ship died in, tumbling by their spin, the pieces opening apart.
    const live = new Set<number>();
    for (const w of s.wrecks) {
      live.add(w.id);
      const view = wreckView(w.id, w.model);
      place(view.root, { position: w.at, velocity: w.vel, forward: w.forward, up: w.up, bank: 0, speed: 0 });
      const turn = Math.hypot(w.spin.x, w.spin.y, w.spin.z);
      if (turn > 0) {
        spinAxis.set(w.spin.x / turn, w.spin.y / turn, w.spin.z / turn);
        spinQ.setFromAxisAngle(spinAxis, turn * w.age);
        view.root.quaternion.premultiply(spinQ);
      }
      // Fading out (memory asked for room): its own see-through materials, thinner each frame.
      if (w.fade != null && view.chunks.length) {
        if (!view.faded) {
          view.faded = true;
          view.root.traverse((node) => {
            const mesh = node as THREE.Mesh;
            if (!mesh.isMesh) return;
            const copy = (source: THREE.Material) => {
              const m = source.clone();
              m.transparent = true;
              return m;
            };
            mesh.material = Array.isArray(mesh.material) ? mesh.material.map(copy) : copy(mesh.material);
          });
        }
        const k = Math.max(0, w.fade / WRECK_FADE);
        view.root.traverse((node) => { const mesh = node as THREE.Mesh; if (mesh.isMesh) (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach(m => { m.opacity = k; }); });
      }
      // Pieces drift apart at about a quarter of a metre a second (in model units: divided by the fit scale).
      const unit = view.root.children[0] ? view.root.children[0].scale.x || 1 : 1;
      for (const c of view.chunks) c.obj.position.copy(c.base).addScaledVector(c.dir, (Math.min(40, w.age) * 0.25) / unit);
      const flashT = w.age / 0.35;
      view.flash.visible = flashT < 1;
      if (view.flash.visible) {
        view.flash.position.set(w.at.x, w.at.y, w.at.z);
        view.flash.scale.setScalar(2 + flashT * 7);
        (view.flash.material as THREE.MeshBasicMaterial).opacity = 0.9 * (1 - flashT);
      }
      const sparkT = w.age / 1.2;
      view.sparks.visible = sparkT < 1;
      if (view.sparks.visible) {
        const attr = view.sparks.geometry.getAttribute("position") as THREE.BufferAttribute;
        for (let i = 0; i < SPARKS; i++) attr.setXYZ(i, sparkDirs[i * 3] * w.age, sparkDirs[i * 3 + 1] * w.age, sparkDirs[i * 3 + 2] * w.age);
        attr.needsUpdate = true;
        view.sparks.position.set(w.at.x, w.at.y, w.at.z);
        (view.sparks.material as THREE.PointsMaterial).opacity = 1 - sparkT;
      }
    }
    for (const [id, view] of wreckViews) {
      if (live.has(id)) continue;
      retireWreckView(view);
      wreckViews.delete(id);
    }

    // Once a second: ask the memory guard how many wrecks to keep; under pressure let one unused model go.
    if (time - lastMemoryCheck > 1000) {
      lastMemoryCheck = time;
      const g = memoryGuard();
      game.setWreckBudget(g ? g.keep(BATTLE.maxWrecks, 4) : BATTLE.maxWrecks);
      if (g && g.pressure() >= 0.5) {
        const shown = new Set([...wreckViews.values()].map((v) => v.model));
        wreckTemplates.evict(1, (model) => shown.has(model));
      }
    }

    while (boltMeshes.length < s.bolts.length) { const m = new THREE.Mesh(boltGeo, boltMat.player); scene.add(m); boltMeshes.push(m); }
    boltMeshes.forEach((m, i) => {
      const b = s.bolts[i];
      m.visible = !!b;
      if (!b) return;
      m.material = boltMat[b.from];
      m.position.set(b.at.x, b.at.y, b.at.z);
      m.lookAt(b.at.x + b.vel.x, b.at.y + b.vel.y, b.at.z + b.vel.z);
    });

    const me = s.player;
    playerMesh.visible = !!me;
    if (me) {
      place(playerMesh, me);
      // The player's ship: 20 hull; pieces tear off at its 6th, 12th and 17th hit.
      showDamage(playerMesh, s.playerImpacts, [6, 12, 17], s.hpMax - s.hp, 10);
      const p = new THREE.Vector3(me.position.x, me.position.y, me.position.z);
      const f = new THREE.Vector3(me.forward.x, me.forward.y, me.forward.z);
      const u = new THREE.Vector3(me.up.x, me.up.y, me.up.z);
      camera.position.copy(p).addScaledVector(f, -22).addScaledVector(u, 7);
      camera.up.copy(u);
      camera.lookAt(p.clone().addScaledVector(f, 12));
    } else {
      // Before the launch: circle the battle from outside.
      const a = time * 0.00006;
      const R = BATTLE.arena * 1.25;
      camera.position.set(Math.sin(a) * R, 90, Math.cos(a) * R);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
    }
    renderer.render(scene, camera);
  }

  function dispose() {
    if (!alive) return;
    alive = false;
    wreckViews.forEach(retireWreckView);
    wreckViews.clear();
    wreckTemplates.evict(Number.MAX_SAFE_INTEGER);
    hurts.forEach((_hurt, holder) => resetDamage(holder));
    hurts.clear();
    drifts.forEach(p => { scene.remove(p.mesh); p.mesh.geometry.dispose(); });
    drifts.length = 0;
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    textures.forEach(t => t.dispose());
    geos.clear(); mats.clear(); textures.clear(); fits.clear();
    renderer.dispose();
  }

  return { frame, dispose };
}
