/**
 * BUG-117 - the sand a crab throws while it digs, and the mound that travels
 * over it while it is under the ground.
 *
 * Every grain is a function of the time and its number: no random stream, no
 * particle list, one draw call for a crab.
 */
import * as THREE from "three";
import { CRAB_RULES, type CrabAgent } from "./crab";

const GRAINS = 34;
const GOLDEN = 2.399963;

/** How hard the sand flies, from 0 to 1. */
export function sandForce(crab: Pick<CrabAgent, "phase" | "timer">) {
  if (crab.phase === "burrowing" || crab.phase === "surfacing") return 1;
  if (crab.phase === "exposed") {
    const t = CRAB_RULES.exposedSeconds - crab.timer;
    return Math.max(0, 1 - t / CRAB_RULES.shakeSeconds) * 0.6;
  }
  return 0;
}

/** The place of one grain around the crab: up, out and back to the sand. */
export function grainAt(index: number, time: number, force: number) {
  const life = (time * (1.35 + (index % 5) * 0.12) + index * 0.618034) % 1;
  const angle = index * GOLDEN + Math.floor(time * 1.35 + index * 0.618034) * 1.3;
  const out = 0.5 + life * (0.55 + (index % 7) * 0.13);
  const up = 4 * life * (1 - life) * (0.45 + (index % 4) * 0.2) * force;
  return { x: Math.cos(angle) * out, y: up, z: Math.sin(angle) * out, size: force * (1 - life * 0.55) * (0.7 + (index % 3) * 0.35) };
}

export type CrabSand = {
  grains: THREE.InstancedMesh;
  mound: THREE.Mesh;
  material: THREE.MeshLambertMaterial;
  update(crab: CrabAgent, time: number, groundAt: (x: number, z: number) => number): void;
  hide(): void;
};

export function createCrabSand(id: number, colour: THREE.ColorRepresentation): CrabSand {
  const material = new THREE.MeshLambertMaterial({ color: new THREE.Color(colour).lerp(new THREE.Color(0xffffff), 0.18), flatShading: true });
  const grains = new THREE.InstancedMesh(new THREE.TetrahedronGeometry(0.085), material, GRAINS);
  grains.frustumCulled = false;
  grains.visible = false;
  const mound = new THREE.Mesh(new THREE.SphereGeometry(0.62, 9, 4, 0, Math.PI * 2, 0, Math.PI / 2), material);
  mound.visible = false;
  grains.name = `crab-sand-${id}`;
  mound.name = `crab-mound-${id}`;
  const matrix = new THREE.Matrix4(), place = new THREE.Vector3(), turn = new THREE.Quaternion(), size = new THREE.Vector3();
  const spin = new THREE.Euler();
  return {
    grains, mound, material,
    hide() { grains.visible = false; mound.visible = false; },
    update(crab, time, groundAt) {
      const travelling = crab.phase === "buried";
      const force = travelling ? 0.35 : sandForce(crab);
      grains.visible = force > 0.01;
      const under = travelling ? 1 : crab.phase === "burrowing" || crab.phase === "surfacing" ? crab.sink : 0;
      mound.visible = under > 0.05;
      if (mound.visible) {
        mound.position.set(crab.x, groundAt(crab.x, crab.z) - 0.04, crab.z);
        mound.scale.set(under, under * (0.42 + Math.sin(time * 13) * 0.05), under);
        mound.rotation.y = time * 0.8;
      }
      if (!grains.visible) return;
      for (let i = 0; i < GRAINS; i += 1) {
        const grain = grainAt(i, time, force);
        const x = crab.x + grain.x, z = crab.z + grain.z;
        place.set(x, groundAt(x, z) + 0.03 + grain.y, z);
        turn.setFromEuler(spin.set(time * 5 + i, i, 0));
        grains.setMatrixAt(i, matrix.compose(place, turn, size.setScalar(grain.size)));
      }
      grains.instanceMatrix.needsUpdate = true;
    },
  };
}
