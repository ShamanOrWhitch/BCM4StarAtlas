import * as THREE from "three";
import { MeshoptSimplifier } from "meshoptimizer/simplifier";

// Only the parked proxy switches indices. The pilot always boards the real hull.
// Keep UV seams, normals, texture coordinates and the original bounding sphere.
const available = MeshoptSimplifier.supported
  ? MeshoptSimplifier.ready.then(() => true, () => false) : Promise.resolve(false);

export async function parkedDetail(proxy: THREE.Object3D, alive: () => boolean) {
  if (!await available || !alive()) return [];
  const updates: Array<(eye: THREE.Vector3) => void> = [];
  for (const child of proxy.children) {
    if (!(child instanceof THREE.Mesh) || !child.userData.proxyOwned) continue;
    const geo: THREE.BufferGeometry = child.geometry;
    const full = geo.index, pos = geo.getAttribute("position");
    if (!full || full.count < 3600 || pos.itemSize !== 3 || !(pos.array instanceof Float32Array)
        || "isInterleavedBufferAttribute" in pos || !geo.boundingSphere) continue;
    const [indices] = MeshoptSimplifier.simplify(
      new Uint32Array(full.array), pos.array, 3, 3 * Math.floor(full.count / 9), 0.004,
    );
    if (!indices.length || indices.length > full.count * 0.85) continue;
    // One GPU buffer for both ranges. Crossing the threshold changes no
    // attributes and dispose() releases both levels together.
    const Index = full.array instanceof Uint32Array ? Uint32Array : Uint16Array;
    const combined = new Index(full.count + indices.length);
    combined.set(full.array);
    combined.set(indices, full.count);
    geo.setIndex(new THREE.BufferAttribute(combined, 1));
    geo.setDrawRange(0, full.count);
    const center = geo.boundingSphere.center.clone();
    const world = new THREE.Vector3();
    const radius = geo.boundingSphere.radius;
    // Separate return and departure thresholds prevent flickering at the boundary.
    const near = Math.max(16, radius * 4);
    const far = near * 1.25;
    updates.push(eye => {
      if (!proxy.visible) return;
      const distance = eye.distanceToSquared(child.localToWorld(world.copy(center)));
      if (distance > far * far) geo.setDrawRange(full.count, indices.length);
      else if (distance < near * near) geo.setDrawRange(0, full.count);
    });
  }
  return updates;
}
