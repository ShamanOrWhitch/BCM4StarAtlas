import * as THREE from "three";

// The island grid is stationary in world coordinates. Preserve its exact
// triangles, normals and texture weights; only the submitted index list varies.
// A single draw avoids the cost of one Mesh per patch on a software renderer.
export function groundWindow(geo: THREE.BufferGeometry, cells: number) {
  const index = geo.index;
  if (!index || index.count !== 6 * cells * cells) throw Error("Unexpected island grid");
  const position = geo.getAttribute("position");
  const patches: Array<{ bounds: THREE.Box3; indices: Uint32Array; visible: boolean }> = [];
  const point = new THREE.Vector3();
  const size = 4;
  for (let row = 0; row < cells; row += size) {
    for (let col = 0; col < cells; col += size) {
      const bounds = new THREE.Box3();
      const width = Math.min(size, cells - col), height = Math.min(size, cells - row);
      const indices = new Uint32Array(6 * width * height);
      for (let j = 0; j < height; j++) {
        const start = 6 * ((row + j) * cells + col);
        for (let i = 0; i < 6 * width; i++) {
          const vertex = index.getX(start + i);
          indices[j * 6 * width + i] = vertex;
          bounds.expandByPoint(point.fromBufferAttribute(position, vertex));
        }
      }
      patches.push({ bounds: bounds.expandByScalar(.01), indices, visible: true });
    }
  }
  index.setUsage(THREE.DynamicDrawUsage);
  return (frustum: THREE.Frustum) => {
    let changed = false;
    for (const patch of patches) {
      const visible = frustum.intersectsBox(patch.bounds);
      if (visible !== patch.visible) {
        patch.visible = visible;
        changed = true;
      }
    }
    if (!changed) return;
    let count = 0;
    for (const patch of patches) {
      if (!patch.visible) continue;
      index.array.set(patch.indices, count);
      count += patch.indices.length;
    }
    geo.setDrawRange(0, count);
    // Only the prefix referenced by this draw needs to reach WebGL.
    index.clearUpdateRanges();
    if (count) {
      index.addUpdateRange(0, count);
      index.needsUpdate = true;
    }
  };
}
