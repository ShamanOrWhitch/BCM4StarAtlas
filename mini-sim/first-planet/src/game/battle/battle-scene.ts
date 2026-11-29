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
import { pilotShip, shipUrl } from "@/game/ships";
import { aimNose } from "@/game/island/bake";
import { BATTLE, CORE_ROCKS, FACTIONS, type Battle, type Body, type FactionId } from "./battle";

/** The player's ship: a combat hull of the catalogue. */
export const PLAYER_MODEL = "mamba";

export function createBattleScene(canvas: HTMLCanvasElement, game: Battle) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x05060c);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 3000);
  scene.add(new THREE.HemisphereLight(0xbfd2ff, 0x221a14, 0.75));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.5);
  sun.position.set(400, 300, 200);
  scene.add(sun);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const keepG = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const keepM = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };

  // Stars: one point cloud far out.
  const starPos: number[] = [];
  let seed = 7;
  const rand = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 1400; i++) {
    const u = rand() * 2 - 1, a = rand() * Math.PI * 2, r = 1600 + rand() * 600;
    const s = Math.sqrt(1 - u * u);
    starPos.push(Math.cos(a) * s * r, u * r, Math.sin(a) * s * r);
  }
  const starGeo = keepG(new THREE.BufferGeometry());
  starGeo.setAttribute("position", new THREE.Float32BufferAttribute(starPos, 3));
  scene.add(new THREE.Points(starGeo, keepM(new THREE.PointsMaterial({ color: 0xdfe8ff, size: 2.2, sizeAttenuation: false }))));

  const loader = new GLTFLoader();
  let alive = true;
  /** Fit a repository GLB into a holder: ships to a length with the nose to +Z, rocks to a size. */
  function dressWith(holder: THREE.Group, url: string, fit: { length?: number; size?: number }, nose = "") {
    if (!url) return;
    loader.load(url, (gltf) => {
      if (!alive) return;
      const model = gltf.scene;
      if (fit.length) { aimNose(model, nose); model.rotation.y += Math.PI; }
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const k = fit.size ? fit.size / Math.max(0.01, Math.max(size.x, size.y, size.z)) : (fit.length ?? 10) / Math.max(0.01, Math.max(size.x, size.z));
      const centre = box.getCenter(new THREE.Vector3());
      model.position.sub(centre);
      const pivot = new THREE.Group();
      pivot.add(model);
      pivot.scale.setScalar(k);
      model.traverse((node) => {
        const mesh = node as THREE.Mesh;
        if (mesh.isMesh) { geos.push(mesh.geometry); (Array.isArray(mesh.material) ? mesh.material : [mesh.material]).forEach((m) => mats.push(m)); }
      });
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
    const carrier = shipModel(f.carrier, 70, f.color);
    carrier.position.set(f.home.x, f.home.y, f.home.z);
    carrier.lookAt(0, 0, 0);
    scene.add(carrier);
    const ring = new THREE.Mesh(keepG(new THREE.TorusGeometry(48, 0.6, 6, 48)), keepM(new THREE.MeshBasicMaterial({ color: f.color, transparent: true, opacity: 0.55 })));
    ring.position.copy(carrier.position);
    ring.lookAt(0, 0, 0);
    scene.add(ring);
  });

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
    resize();
    const s = game.state;
    s.ships.forEach((ship, i) => {
      const g = fighterMeshes[i];
      g.visible = ship.hp > 0;
      if (g.visible) place(g, ship.body);
    });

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
    alive = false;
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    renderer.dispose();
  }

  return { frame, dispose };
}
