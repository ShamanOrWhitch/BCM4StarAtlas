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

// Shallow façade relief stays within the eaves and outside the doorway.
// Local u runs along the entrance wall, v points out of the house.
export function dressFacade(
  add: ReturnType<typeof townBoxes>["addBox"],
  house: import("./terrain").House, ground: number, relief: string | undefined,
  trim: THREE.Material, shade: THREE.Material, glass: THREE.Material,
) {
  if (house.id === "hall" || (relief !== "fable" && relief !== "twinsun" && relief !== "pearce" && relief !== "ioki")) return;
  const eastWest = house.door === "e" || house.door === "w";
  const sign = house.door === "e" || house.door === "n" ? 1 : -1;
  const span = eastWest ? house.d : house.w;
  const depth = eastWest ? house.w : house.d;
  function panel(u: number, y: number, w: number, h: number, thickness: number, material: THREE.Material) {
    const v = sign * (depth / 2 + thickness / 2 - .01);
    add(house.x + (eastWest ? v : u), ground + y, house.z + (eastWest ? u : v),
      eastWest ? thickness : w, h, eastWest ? w : thickness, material);
  }
  for (const side of [-1, 1]) {
    const u = side * span * .32;
    if (relief === "ioki") {
      // Recessed sensor slots and heat sinks beneath a protective brow.
      panel(u, 1.78, 1.84, 2.44, .1, trim);
      panel(u, 2.34, 1.58, .58, .14, glass);
      panel(u, 2.72, 1.94, .18, .34, shade);
      for (let row = 0; row < 4; row++) panel(u, .87 + .28 * row, 1.5, .12, .23, shade);
      panel(side * (span / 2 - .2), house.h / 2, .4, house.h, .28, shade);
    } else if (relief === "pearce") {
      // Survey stations have a wide observation window under a blue visor.
      panel(u, 1.65, 1.96, 1.58, .09, shade);
      panel(u, 1.65, 1.74, 1.34, .12, glass);
      panel(u, 1.65, .08, 1.4, .15, shade);
      panel(u, 2.51, 2.1, .16, .34, shade);
      panel(u, .86, 2.06, .13, .22, shade);
      panel(side * (span / 2 - .14), house.h / 2, .28, house.h, .16, shade);
    } else if (relief === "fable") {
      // Shuttered bays and a drip rail in the wet valley.
      panel(u, 1.68, 1.45, 1.64, .08, trim);
      panel(u, 1.68, 1.18, 1.36, .11, glass);
      for (const offset of [-.34, 0, .34]) panel(u, 1.68 + offset, 1.24, .09, .17, shade);
      panel(u, .87, 1.62, .13, .28, shade);
      panel(side * (span / 2 - .1), house.h / 2, .2, house.h, .15, trim);
    } else {
      // Twin narrow lights under stepped sandstone sunshades.
      for (const offset of [-.29, .29]) {
        panel(u + offset, 1.68, .34, 1.55, .07, trim);
        panel(u + offset, 1.69, .19, 1.27, .1, glass);
      }
      panel(u, 2.54, 1.32, .18, .32, shade);
      panel(u, 2.71, .82, .17, .19, shade);
      panel(u, .37, 1.7, .74, .18, shade);
    }
  }
  panel(0, house.h - .12, span, .21, .26, shade);
}
