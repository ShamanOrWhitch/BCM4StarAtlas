import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// Owner 17.12 (Twinsun slow, worst in Brave): a parked ship is a GLB of 9–73
// meshes, and the island keeps ~30 of them (pads and the sky isle showcase), so
// they alone cost ~500 draw calls a frame. A standing ship does not move its
// parts, so it is drawn as one mesh per material: the same geometry and the same
// material objects (no new textures), merged in the pivot's space. The real hull
// stays in the pivot, hidden, and comes back the moment it is boarded.

/** Merge every mesh under `hull` into one mesh per material, in `pivot` space.
 *  Returns null when the hull has parts that move on their own (skins, morphs). */
export function buildHullProxy(hull: THREE.Object3D, pivot: THREE.Object3D): THREE.Group | null {
  pivot.updateMatrixWorld(true);
  const toPivot = new THREE.Matrix4().copy(pivot.matrixWorld).invert();
  const buckets = new Map<string, { material: THREE.Material; parts: THREE.BufferGeometry[] }>();
  const loose: THREE.Mesh[] = [];
  let moving = false;
  hull.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    if ((mesh as THREE.SkinnedMesh).isSkinnedMesh || mesh.morphTargetInfluences?.length) { moving = true; return; }
    if (!mesh.visible) return;
    const local = new THREE.Matrix4().multiplyMatrices(toPivot, mesh.matrixWorld);
    if (Array.isArray(mesh.material)) {
      // Multi-material meshes keep their groups: drawn as they are, one call per group.
      const copy = new THREE.Mesh(mesh.geometry, mesh.material);
      local.decompose(copy.position, copy.quaternion, copy.scale);
      loose.push(copy);
      return;
    }
    const src = mesh.geometry;
    const geo = new THREE.BufferGeometry();
    const names = Object.keys(src.attributes).sort();
    for (const name of names) geo.setAttribute(name, src.getAttribute(name).clone());
    if (src.index) geo.setIndex(src.index.clone());
    geo.applyMatrix4(local);
    if (local.determinant() < 0) flipWinding(geo);
    const key = `${mesh.material.uuid}|${src.index ? "i" : "n"}|${names.map(n => `${n}${src.getAttribute(n).itemSize}${src.getAttribute(n).normalized ? "n" : ""}`).join(",")}`;
    const bucket = buckets.get(key) ?? { material: mesh.material, parts: [] };
    bucket.parts.push(geo);
    buckets.set(key, bucket);
  });
  if (moving) {
    for (const { parts } of buckets.values()) parts.forEach(g => g.dispose());
    return null;
  }
  const proxy = new THREE.Group();
  proxy.name = "hull-proxy";
  for (const { material, parts } of buckets.values()) {
    const merged = parts.length === 1 ? parts[0] : mergeGeometries(parts, false);
    if (parts.length > 1) parts.forEach(g => g.dispose());
    if (!merged) continue;
    merged.computeBoundingSphere();
    const mesh = new THREE.Mesh(merged, material);
    mesh.userData.proxyOwned = true;
    proxy.add(mesh);
  }
  for (const mesh of loose) proxy.add(mesh);
  return proxy.children.length ? proxy : null;
}

function flipWinding(geo: THREE.BufferGeometry) {
  const index = geo.index;
  if (index) {
    for (let i = 0; i + 2 < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
    return;
  }
  for (const name of Object.keys(geo.attributes)) {
    const attr = geo.getAttribute(name);
    for (let i = 0; i + 2 < attr.count; i += 3) {
      for (let c = 0; c < attr.itemSize; c++) {
        const b = attr.getComponent(i + 1, c);
        attr.setComponent(i + 1, c, attr.getComponent(i + 2, c));
        attr.setComponent(i + 2, c, b);
      }
    }
  }
}

/** Geometries the proxy created (shared ones from multi-material parts excluded). */
export function proxyGeometries(proxy: THREE.Object3D): THREE.BufferGeometry[] {
  const out: THREE.BufferGeometry[] = [];
  proxy.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.isMesh && mesh.userData.proxyOwned) out.push(mesh.geometry);
  });
  return out;
}

/** Per frame: the proxy stands in while the hull is parked in its pivot; once
 *  the hull leaves (boarded), the proxy hides. */
export function syncHullProxy(entry: { pivot: THREE.Object3D; hull: THREE.Object3D; proxy?: THREE.Object3D | null }) {
  const proxy = entry.proxy;
  if (!proxy) return;
  const parked = entry.hull.parent === entry.pivot;
  proxy.visible = parked;
  if (parked) entry.hull.visible = false;
}
