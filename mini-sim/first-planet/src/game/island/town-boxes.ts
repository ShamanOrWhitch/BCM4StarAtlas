import * as THREE from "three";

// Only immutable buildings and paving. Dynamic doors stay separate. Use a
// single cube and the original dimensions so UVs and hard normals are unchanged.
export function townBoxes(scene: THREE.Scene) {
  const cube = new THREE.BoxGeometry();
  const groups = new Map<THREE.Material, THREE.Matrix4[]>();
  const instances: THREE.InstancedMesh[] = [];
  function addBox(cx:number, cy:number, cz:number, sx:number, sy:number, sz:number, mat:THREE.Material) {
    const list = groups.get(mat) ?? [];
    list.push(new THREE.Matrix4().makeScale(sx,sy,sz).setPosition(cx,cy,cz));
    groups.set(mat,list);
  }
  function build() {
    for (const [material, matrices] of groups) {
      const group = new THREE.InstancedMesh(cube, material, matrices.length);
      matrices.forEach((matrix, i) => group.setMatrixAt(i, matrix));
      group.computeBoundingSphere();
      scene.add(group);
      instances.push(group);
    }
    groups.clear();
  }
  function dispose() {
    for (const group of instances) {
      scene.remove(group);
      group.dispose();
    }
    instances.length = 0;
    cube.dispose();
  }
  return {addBox, build, dispose};
}
