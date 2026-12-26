import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

const shared = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.76,
  metalness: 0.08,
  side: THREE.DoubleSide,
});

export function bake(root: THREE.Object3D, target: number, axis: "y" | "xz") {
  const parts: THREE.BufferGeometry[] = [];
  root.updateMatrixWorld(true);
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const src = mesh.geometry.clone();
    src.applyMatrix4(mesh.matrixWorld);
    const base = src.index ? src.toNonIndexed() : src;
    const pos = base.getAttribute("position");
    if (!pos || pos.count === 0) {
      src.dispose();
      return;
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute("position", pos.clone());
    const normal = base.getAttribute("normal");
    if (normal && normal.count === pos.count && normal.itemSize === 3) {
      out.setAttribute("normal", normal.clone());
    } else {
      out.computeVertexNormals();
    }
    const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    const tint = new THREE.Color(0xffffff);
    if (mat && "color" in mat && mat.color) tint.copy(mat.color as THREE.Color);
    const existing = base.getAttribute("color");
    const colors = new Float32Array(pos.count * 3);
    const tinted = Boolean(existing && existing.count === pos.count);
    for (let i = 0; i < pos.count; i++) {
      let r = tint.r;
      let g = tint.g;
      let b = tint.b;
      if (tinted && existing) {
        r *= existing.getX(i);
        g *= existing.getY(i);
        b *= existing.getZ(i);
      }
      colors[i * 3] = r;
      colors[i * 3 + 1] = g;
      colors[i * 3 + 2] = b;
    }
    out.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    parts.push(out);
    if (base !== src) base.dispose();
    src.dispose();
  });
  if (!parts.length) throw new Error("empty glb");
  const merged = mergeGeometries(parts, false);
  for (const part of parts) part.dispose();
  if (!merged) throw new Error("merge failed");
  merged.computeBoundingBox();
  const box = merged.boundingBox;
  if (!box) throw new Error("no bounds");
  const size = new THREE.Vector3();
  box.getSize(size);
  const basis = axis === "y" ? size.y : Math.max(size.x, size.z);
  const scale = target / Math.max(0.001, basis);
  merged.translate(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2);
  merged.scale(scale, scale, scale);
  const mesh = new THREE.Mesh(merged, shared);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/** Only for raw, exclusively owned GLTF scenes after vertex-colour baking.
 * The baked mesh has independent attributes and uses the shared bake material.
 * Deduplicate raw geometries, materials and textures within the source scene.
 */
export function releaseBakedSource(root: THREE.Object3D) {
  const geos=new Set<THREE.BufferGeometry>(),mats=new Set<THREE.Material>(),textures=new Set<THREE.Texture>();
  root.traverse(obj=>{
    const mesh=obj as THREE.Mesh;
    if(!mesh.isMesh)return;
    if(mesh.geometry)geos.add(mesh.geometry);
    for(const mat of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
      if(!mat||mat===shared||mats.has(mat))continue;
      mats.add(mat);
      for(const value of Object.values(mat)){
        if(value?.isTexture)textures.add(value as THREE.Texture);
      }
    }
  });
  for(const texture of textures)texture.dispose();
  for(const mat of mats)mat.dispose();
  for(const geo of geos)geo.dispose();
}

/** Lightweight emergency visuals for missing island assets. The physical
 * bridge deck and sky platform already live in terrain, so those two
 * stand-ins must preserve their contact surface, not just the model height.
 */
export function islandPropFallback(file:string,target:number,axis:"y"|"xz") {
  let geo:THREE.BufferGeometry,color=0x9a7953;
  const h=axis==="y"?target:target*.55,w=axis==="xz"?target:target*.55;
  if(file==="bridge.glb"){
    geo=new THREE.BoxGeometry(3.05,.41,1.7);color=0xa08c6d;
  }else if(file==="float_isle.glb"){
    geo=new THREE.CylinderGeometry(target*.5,target*.38,3,12);color=0x85745a;
  }else if(file==="sphere_bot.glb"||file==="orb.glb"){
    geo=new THREE.SphereGeometry(target*.5,8,6);color=0x73bbc1;
  }else if(/^(crystal_|rune)/.test(file)){
    geo=new THREE.OctahedronGeometry(h*.5);color=file.includes("amber")?0xffbc53:file.includes("violet")?0xb58eff:0x79e0f2;
  }else if(file==="hooded.glb"||file==="one_eye.glb"){
    geo=new THREE.CylinderGeometry(w*.42,w*.55,h,8);color=file==="hooded.glb"?0x786494:0x7c9cb1;
  }else if(file.startsWith("desert_next_stage/models/")){
    // Emergency silhouette only; no extra textures. It uses the original
    // requested height, and the placement audit still governs its footprint.
    if(/mesa_|boulder|spires/.test(file)){
      geo=new THREE.CylinderGeometry(h*.23,h*.35,h,7);color=0xb47c59;
    }else if(/canopy_tree/.test(file)){
      geo=new THREE.CylinderGeometry(h*.30,h*.12,h,7);color=0x7d8461;
    }else{
      geo=new THREE.BoxGeometry(w,h,w*.7);color=0xb19b79;
    }
  }else if(file==="key.glb"||file==="coin.glb"){
    geo=new THREE.BoxGeometry(w,h*.4,w*.38);color=0xffd65d;
  }else{
    geo=new THREE.BoxGeometry(w,h,w*.65);
  }
  geo.computeBoundingBox();
  geo.translate(0,-(geo.boundingBox?.min.y??0),0);
  const mesh=new THREE.Mesh(geo,new THREE.MeshStandardMaterial({color,roughness:.85}));
  mesh.name="missing-prop:"+file;
  return mesh;
}

export async function loadIslandPropWithFallback(file:string,target:number,axis:"y"|"xz",
  load:()=>Promise<THREE.Mesh>,alive:()=>boolean,track:(mesh:THREE.Mesh)=>void,
  report:(file:string,error:unknown)=>void) {
  try {return await load();}
  catch(error){
    if(!alive())throw error;
    report(file,error);
    const mesh=islandPropFallback(file,target,axis);
    track(mesh);
    return mesh;
  }
}

/**
 * IDEA-006: the three crystal props carry a crab under them (a hermit crab
 * with the ridge as its house).
 *
 * The rock keeps the size the island gave it - the quest props never changed
 * size - so the scale comes from the rock alone and the crab is added under
 * it: the feet of the crab stay on the ground, the rock stands on its back.
 *
 * The node hierarchy has to survive the load, because the game animates the
 * crab: the legs turn about their hips and knees, the pincers about their
 * elbows, the eye stalks about their base.  So this prop is not baked into
 * one mesh like the other island props.  The joints are found by the `role`
 * and the `joint` the generator wrote into `extras`.
 */
export type CrabLeg = {
  /** the upper leg, at the hip on the carapace */
  hip: THREE.Object3D;
  /** the lower leg, at the knee */
  knee: THREE.Object3D | null;
  /** 1 for the left side, -1 for the right side */
  side: number;
  /** 0 is the front row of legs */
  row: number;
  /** the height of the hip above the carapace, to plant the feet again */
  hipY: number;
};

export type CrabHouse = {
  /** the whole house: the rock and the crab under it */
  root: THREE.Object3D;
  /** the rock alone, re-grounded, for the props that are only scenery */
  shellOnly: () => THREE.Object3D;
  /** the node the rock swings on */
  house: THREE.Object3D | null;
  /** the crab on the sand */
  rig: THREE.Object3D | null;
  /** the carapace, to bob it while the crab walks */
  body: THREE.Object3D | null;
  /** the height of the carapace in the house frame, before the bob */
  bodyBase: number;
  /** the eight legs, with their hips and knees */
  legs: CrabLeg[];
  /** the two eye stalks */
  eyes: THREE.Object3D[];
  /** the two upper arms */
  arms: THREE.Object3D[];
  /** the two pincers */
  claws: THREE.Object3D[];
  /** how far the house has to sink to disappear under the sand */
  depth: number;
};

/** The role and the joint the generator wrote into the node. */
function crabRole(obj: THREE.Object3D) {
  const data = obj.userData as { role?: string; joint?: string };
  return { role: data.role ?? "", joint: data.joint ?? "" };
}

export function fitCrabHouse(root: THREE.Object3D, target: number): CrabHouse {
  const shell: THREE.Object3D[] = [];
  const hips: THREE.Object3D[] = [];
  const knees: THREE.Object3D[] = [];
  const eyes: THREE.Object3D[] = [];
  const arms: THREE.Object3D[] = [];
  const claws: THREE.Object3D[] = [];
  /* the joints are found in a callback, so they live in a holder */
  const found: { body: THREE.Object3D | null; house: THREE.Object3D | null; rig: THREE.Object3D | null } = {
    body: null, house: null, rig: null,
  };
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    const { role, joint } = crabRole(obj);
    if (role === "house") { found.house = obj; return; }
    if (role === "root") { found.rig = obj; return; }
    if (role === "carapace") { found.body = obj; return; }
    if (role === "eye") { eyes.push(obj); return; }
    if (role === "arm") { arms.push(obj); return; }
    if (role === "claw") { claws.push(obj); return; }
    if (role === "leg") {
      if (joint === "knee") knees.push(obj);
      else hips.push(obj);
      return;
    }
    if (mesh.isMesh) shell.push(obj);
  });
  const body = found.body;
  const house = found.house;
  const rig = found.rig;
  /* every knee hangs under its own hip */
  const legs: CrabLeg[] = hips.map((hip) => {
    const name = hip.name || "";
    const match = /leg_(\d+)_([LR])/i.exec(name);
    const row = match ? Math.max(0, Number(match[1]) - 1) : 0;
    const side = match ? (match[2].toUpperCase() === "R" ? -1 : 1) : 1;
    const knee = knees.find((node) => node.parent === hip) ?? null;
    return { hip, knee, side, row, hipY: hip.position.y };
  });
  const part = new THREE.Box3();
  const union = (objects: THREE.Object3D[]) => {
    const box = new THREE.Box3();
    for (const object of objects) {
      part.setFromObject(object);
      box.union(part);
    }
    return box;
  };
  const rock = union(shell);
  const scale = target / Math.max(0.001, rock.max.y - rock.min.y);
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const fittedRock = union(shell);
  const centre = fittedRock.getCenter(new THREE.Vector3());
  const all = new THREE.Box3().setFromObject(root);
  root.position.x -= centre.x;
  root.position.z -= centre.z;
  root.position.y -= all.min.y;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      const standard = material as THREE.MeshStandardMaterial;
      standard.side = THREE.DoubleSide;
      standard.depthTest = true;
      standard.depthWrite = true;
      if (standard.metalness !== undefined) standard.metalness = 0;
      if (standard.roughness !== undefined) {
        standard.roughness = Math.min(1, Math.max(standard.roughness, 0.62));
      }
    }
  });
  const shellOnly = () => {
    const clone = root.clone(true);
    const crabParts: THREE.Object3D[] = [];
    const rockParts: THREE.Object3D[] = [];
    clone.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      const { role } = crabRole(obj);
      if (role === "root") { crabParts.push(obj); return; }
      if (!mesh.isMesh) return;
      if (role === "carapace" || role === "leg" || role === "eye" || role === "arm" || role === "claw") {
        crabParts.push(obj);
      } else rockParts.push(obj);
    });
    for (const obj of crabParts) obj.removeFromParent();
    clone.updateMatrixWorld(true);
    // the rock alone has to stand on the ground again
    const box = new THREE.Box3();
    for (const object of rockParts) {
      part.setFromObject(object);
      box.union(part);
    }
    clone.position.y -= box.min.y;
    return clone;
  };
  const houseBox = union([root]);
  const depth = houseBox.max.y - houseBox.min.y;
  const bodyBase = body ? body.position.y : 0;
  return { root, shellOnly, house, rig, body, bodyBase, legs, eyes, arms, claws, depth };
}

/** The rejected placement's unique geometries no longer need GPU/CPU storage. */
export function retireRejectedLandmark(root: THREE.Object3D, tracked: Set<THREE.BufferGeometry>) {
  const seen = new Set<THREE.BufferGeometry>();
  root.traverse(obj => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || seen.has(mesh.geometry)) return;
    seen.add(mesh.geometry);
    if (tracked.delete(mesh.geometry)) mesh.geometry.dispose();
  });
}

/** Keep a GLB's own materials. Used for textured characters, not vertex-color props. */
export function fitHeight(root: THREE.Object3D, target: number) {
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  const scale = target / Math.max(0.001, size.y);
  root.scale.multiplyScalar(scale);
  root.updateMatrixWorld(true);
  const fitted = new THREE.Box3().setFromObject(root);
  const center = fitted.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= fitted.min.y;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const standard = mat as THREE.MeshStandardMaterial;
      if (standard.metalness !== undefined) standard.metalness = 0;
      if (standard.roughness !== undefined) standard.roughness = Math.min(1, Math.max(standard.roughness, 0.62));
      if ("envMapIntensity" in standard) standard.envMapIntensity = 0;
    }
  });
  return root;
}

/** Sit a ship on its length, not its height. Flat hulls were becoming buildings. */
export function fitLength(root: THREE.Object3D, length: number) {
  root.updateMatrixWorld(true);
  const points: THREE.Vector3[] = [];
  const tmp = new THREE.Vector3();
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const pos = mesh.geometry.getAttribute("position");
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 80));
    for (let i = 0; i < pos.count; i += step) {
      tmp.fromBufferAttribute(pos, i);
      points.push(mesh.localToWorld(tmp.clone()));
    }
  });
  if (points.length < 12) return false;
  const xs = points.map((p) => p.x).sort((a, b) => a - b);
  const zs = points.map((p) => p.z).sort((a, b) => a - b);
  const at = (arr: number[], t: number) => arr[Math.min(arr.length - 1, Math.floor(t * (arr.length - 1)))];
  const span = Math.max(at(xs, 0.97) - at(xs, 0.03), at(zs, 0.97) - at(zs, 0.03));
  const full = Math.max(xs[xs.length - 1] - xs[0], zs[zs.length - 1] - zs[0]);
  const basis = span > 0.05 ? span : full;
  if (!(basis > 0.05)) return false;
  root.scale.multiplyScalar(length / basis);
  root.updateMatrixWorld(true);
  const sized = new THREE.Box3().setFromObject(root);
  const sizedSpan = new THREE.Vector3();
  sized.getSize(sizedSpan);
  const long = Math.max(sizedSpan.x, sizedSpan.z);
  if (long > length * 1.06) {
    root.scale.multiplyScalar((length * 1.06) / long);
    root.updateMatrixWorld(true);
  }
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  root.position.x -= center.x;
  root.position.z -= center.z;
  root.position.y -= box.min.y;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (const mat of mats) {
      const standard = mat as THREE.MeshStandardMaterial;
      const label = `${mesh.name} ${standard.name || ""}`.toLowerCase();
      const glow = standard.emissive ? standard.emissive.r + standard.emissive.g + standard.emissive.b : 0;
      const glassy = standard.transparent || /glass|window|canopy|visor|cockpit|lamp|light|head|emissive/.test(label);
      standard.polygonOffset = true;
      standard.polygonOffsetFactor = glassy || glow > 0.2 ? -4 : 2;
      standard.polygonOffsetUnits = glassy || glow > 0.2 ? -4 : 2;
      standard.depthTest = true;
      if (!glassy) {
        standard.depthWrite = true;
        standard.side = THREE.FrontSide;
      }
      if (standard.metalness !== undefined) standard.metalness = Math.min(standard.metalness, 0.35);
    }
  });
  return true;
}

function namedPoint(root: THREE.Object3D, pattern: RegExp) {
  root.updateMatrixWorld(true);
  const acc = new THREE.Vector3();
  const tmp = new THREE.Vector3();
  let n = 0;
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry || !pattern.test(mesh.name || "")) return;
    const pos = mesh.geometry.getAttribute("position");
    if (!pos) return;
    const step = Math.max(1, Math.floor(pos.count / 40));
    for (let i = 0; i < pos.count; i += step) {
      tmp.fromBufferAttribute(pos, i);
      mesh.localToWorld(tmp);
      acc.add(tmp);
      n += 1;
    }
  });
  return n ? acc.multiplyScalar(1 / n) : null;
}

/** Point the nose at world −Z. That is forward for the chase camera and the race. A blind quarter-turn made Ruch drive backwards and the others drive sideways. */
const NOSE_AXES: Record<string, [number, number]> = { "+x": [1, 0], "-x": [-1, 0], "+z": [0, 1], "-z": [0, -1] };

/**
 * Turn a hull so that its nose looks down -z (the way the island drives).
 * nose is the catalogue axis ("+z" ...). Without it the nose is read from the
 * part names, and only then guessed from the bounding box (BUG-015: that guess
 * drove the unnamed small-ship hulls sideways).
 */
export function aimNose(root: THREE.Object3D, nose = "") {
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const told = NOSE_AXES[nose];
  if (told) {
    root.rotation.y = Math.atan2(told[0], -told[1]);
    return root;
  }
  const front = namedPoint(root, /front|nose|grille|hood|fork|headlamp|needle/i);
  const rear = namedPoint(root, /rear|tail|aft|exhaust|flame/i);
  const box = new THREE.Box3().setFromObject(root);
  const center = box.getCenter(new THREE.Vector3());
  let x = 1;
  let z = 0;
  if (front && rear) {
    x = front.x - rear.x;
    z = front.z - rear.z;
  } else if (front) {
    x = front.x - center.x;
    z = front.z - center.z;
  } else if (rear) {
    x = center.x - rear.x;
    z = center.z - rear.z;
  } else {
    const size = new THREE.Vector3();
    box.getSize(size);
    if (size.z > size.x * 1.2) {
      x = 0;
      z = 1;
    }
  }
  if (x * x + z * z < 1e-6) {
    x = 1;
    z = 0;
  }
  // Opal's generated "front" spar is the tail of the hull the pilot flies.
  // Leaving it there makes that one ship drive backwards.
  let opal = false;
  root.traverse((obj) => {
    if (/forward_pods|folded_pods/i.test(obj.name || "")) opal = true;
  });
  if (opal) {
    x = -x;
    z = -z;
  }
  root.rotation.y = Math.atan2(x, -z);
  return root;
}

function bakeTransform(root: THREE.Object3D) {
  root.updateMatrix();
  const q = root.quaternion.clone();
  root.rotation.set(0, 0, 0);
  root.quaternion.identity();
  root.updateMatrix();
  for (const child of root.children) {
    child.position.applyQuaternion(q);
    child.quaternion.premultiply(q);
  }
  root.updateMatrixWorld(true);
}

/** Nose on local −Z and root rotation identity, so a parent yaw is the only facing. */
export function settleNose(root: THREE.Object3D, nose = "") {
  root.rotation.set(0, 0, 0);
  root.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(root);
  const size = new THREE.Vector3();
  box.getSize(size);
  if (size.y > size.x * 1.2 && size.y > size.z * 1.2) {
    root.rotation.x = -Math.PI / 2;
    bakeTransform(root);
  }
  aimNose(root, nose);
  bakeTransform(root);
  return root;
}

export function faceForward(mesh: THREE.Object3D) {
  return aimNose(mesh);
}

/** Owns independently loaded hulls, not clones or shared baked props. */
export function createIslandHullLifetime(free: (root: THREE.Object3D) => void = releaseBakedSource) {
  const roots = new Set<THREE.Object3D>();
  const released = new WeakSet<THREE.Object3D>();
  let closed = false;
  function release(root: THREE.Object3D) {
    if (released.has(root)) return;
    released.add(root);
    roots.delete(root);
    root.removeFromParent();
    free(root);
  }
  function adopt(root: THREE.Object3D) {
    if (released.has(root)) return false;
    if (closed) { release(root); return false; }
    roots.add(root);
    return true;
  }
  function dispose() {
    closed = true;
    for (const root of roots) release(root);
  }
  return { adopt, release, dispose };
}

// The nine coloured stones move together with the carrier. Keep the carrier,
// the gait hierarchy and all original vertex attributes. Unknown rigs fall
// back to their original meshes rather than flattening any animated joints.
export function batchCrabShell(carrier: THREE.Object3D | null) {
  if (!carrier || carrier.children.length < 2) return false;
  const parts = carrier.children.slice() as THREE.Mesh[];
  const material = parts[0].material;
  if (!material || Array.isArray(material) || material.transparent ||
      parts.some(m => !m.isMesh || m.children.length || !m.visible ||
        m.material !== material || m.userData.role || !m.userData.crabHouse ||
        (m as THREE.SkinnedMesh).isSkinnedMesh || m.morphTargetInfluences?.length)) return false;
  const transformed = parts.map(m => {
    if (m.matrixAutoUpdate) m.updateMatrix();
    return m.geometry.clone().applyMatrix4(m.matrix);
  });
  const merged = mergeGeometries(transformed, false);
  transformed.forEach(g => g.dispose());
  if (!merged) return false;
  const rock = new THREE.Mesh(merged, material);
  rock.name = "crystal-ridge";
  carrier.remove(...parts);
  carrier.add(rock);
  return true;
}
