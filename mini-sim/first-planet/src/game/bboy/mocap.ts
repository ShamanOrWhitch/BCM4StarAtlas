import * as THREE from "three";
import type { RigJoint } from "../island/rig";

/**
 * B-boy mocap on the Crew bodies (IDEA-022, BBOY §15.6).
 *
 * The race models have no skeleton, only the island rig's pivots: a hip, a knee (or a foot) and a shoulder per
 * side (island/rig.ts). A dance clip (assets/breakdance/moves/<name>.clip.json, made offline from a DeepMotion take
 * by tools/breakdance-lab/shoot.mjs) holds, per frame, where the pelvis is, how the body is turned and which way each
 * limb points in the body's own frame. Setting the pivots to those directions makes any race dance the same take;
 * jointed GLBs also have elbows and wrists; version 3 adds separate upper/forearm directions. Spine remains rigid.
 *
 * Frame layout, 25 numbers: pelvis x y z (in hip heights; x and z from the first frame), the body turn as a
 * quaternion x y z w (body frame: +x the dancer's left, +y up, +z forward), then six unit directions in the body
 * frame: arm L, arm R, thigh L, thigh R, shin L, shin R.
 * Version 3 appends 12 numbers: upper arm L/R, forearm L/R. The first 25 fields remain compatible.
 */
export type DanceClip = { name: string; fps: number; version?: number; frames: number[][] };

export type CrewDance = {
  /** Pose the body at `t` seconds of the clip (looped). */
  setTime: (t: number) => void;
  /** Hand the body back to the walking rig's rest pose. */
  stop: () => void;
  duration: number;
};

const DOWN = new THREE.Vector3(0, -1, 0);

export function bindCrewDance(root: THREE.Object3D, joints: ReadonlyArray<RigJoint>, clip: DanceClip): CrewDance {
  const basePos = root.position.clone();
  const baseQuat = root.quaternion.clone();
  const scale = root.scale.y || 1;
  // Rest directions, measured in the body's own space before any pose.
  for (const j of joints) j.pivot.rotation.copy(j.rest);
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const inRoot = (obj: THREE.Object3D) => obj.getWorldPosition(new THREE.Vector3()).applyMatrix4(toRoot);
  const farEnd = (pivot: THREE.Object3D) => {
    const box = new THREE.Box3();
    for (const c of pivot.children) if (c.name !== "bcm_rig_pivot") box.expandByObject(c);
    for (const c of pivot.children) if (c.name === "bcm_rig_pivot") for (const g of c.children) box.expandByObject(g);
    if (box.isEmpty()) return null;
    box.applyMatrix4(toRoot);
    return new THREE.Vector3((box.min.x + box.max.x) / 2, box.min.y, (box.min.z + box.max.z) / 2);
  };
  type Limb = { joint: RigJoint; rest: THREE.Vector3; slot: number; parent?: RigJoint };
  const limbs: Limb[] = [];
  let hipHeight = 0;
  for (const side of [1, -1]) {
    const left = side > 0;
    const hip = joints.find((j) => j.kind === "hip" && j.side === side);
    const knee = joints.find((j) => (j.kind === "knee" || j.kind === "foot") && j.side === side);
    const arm = joints.find((j) => j.kind === "arm" && j.side === side);
    const foot = joints.find((j) => j.kind === "foot" && j.side === side && j !== knee);
    const elbow = joints.find((j) => j.kind === "elbow" && j.side === side);
    const wrist = joints.find((j) => j.kind === "wrist" && j.side === side);
    if (hip && knee) {
      const h = inRoot(hip.pivot);
      const k = inRoot(knee.pivot);
      hipHeight = Math.max(hipHeight, h.y);
      // A one-piece leg has its "knee" at the hip: the thigh then follows the whole leg.
      const thigh = k.distanceTo(h) > 0.02 ? k.clone().sub(h).normalize() : DOWN.clone();
      limbs.push({ joint: hip, rest: thigh, slot: left ? 13 : 16 });
      const end = foot ? inRoot(foot.pivot) : farEnd(knee.pivot);
      const shin = end && end.distanceTo(k) > 0.02 ? end.sub(k).normalize() : DOWN.clone();
      limbs.push({ joint: knee, rest: shin, slot: left ? 19 : 22, parent: hip });
    }
    if (arm) {
      const s = inRoot(arm.pivot);
      const articulated = elbow && wrist && clip.frames[0]?.length >= 37;
      const end = articulated ? inRoot(elbow.pivot) : farEnd(arm.pivot);
      limbs.push({ joint: arm, rest: end && end.distanceTo(s) > 0.02 ? end.sub(s).normalize() : DOWN.clone(), slot: articulated ? (left ? 25 : 28) : (left ? 7 : 10) });
      if (articulated) {
        const e = inRoot(elbow.pivot), w = inRoot(wrist.pivot);
        limbs.push({ joint: elbow, rest: w.distanceTo(e) > .02 ? w.sub(e).normalize() : DOWN.clone(), slot: left ? 31 : 34, parent: arm });
      }
    }
  }
  if (!hipHeight) {
    const b = new THREE.Box3().setFromObject(root).applyMatrix4(toRoot);
    hipHeight = b.isEmpty() ? 0.9 : (b.max.y - b.min.y) * 0.52;
  }

  // Loose parts below the waist that the walking rig left on the body: skirts, hanging cloth, a pocket on a thigh.
  // Upside down a rigid skirt would stand up between the spread legs like a second body (owner 06.12.2026 on the
  // bear: "голова на жопе вторая появилась"). A part on one side rides with that leg; a part across the middle is
  // cloth and folds up to the waist as the body turns over.
  const waist = new THREE.Group();
  waist.name = "bcm_bboy_waist";
  waist.position.set(0, hipHeight, 0);
  root.add(waist);
  waist.updateMatrixWorld(true);
  for (const obj of [...root.children]) {
    if (obj === waist || obj.name === "bcm_rig_pivot") continue;
    const box = new THREE.Box3().setFromObject(obj);
    if (box.isEmpty()) continue;
    box.applyMatrix4(toRoot);
    const cy = (box.min.y + box.max.y) / 2;
    if (cy > hipHeight * 0.85 || box.max.y > hipHeight * 1.25) continue;
    const cx = (box.min.x + box.max.x) / 2;
    const across = Math.min(-box.min.x, box.max.x);
    const cloth = /skirt|fabric|cloth|sash|apron|kilt|loincloth|tabard|coat_tail|hem/.test(obj.name.toLowerCase());
    const hip = !cloth && Math.abs(cx) > 0.03 && across < Math.abs(cx) * 0.5 ? joints.find((j) => j.kind === "hip" && j.side === Math.sign(cx)) : undefined;
    (hip ? hip.pivot : waist).attach(obj);
  }
  const worldUp = new THREE.Vector3();

  const dir = new THREE.Vector3();
  const q = new THREE.Quaternion();
  const body = new THREE.Quaternion();
  const pelvis = new THREE.Vector3();
  const local = new Map<RigJoint, THREE.Quaternion>();
  const duration = clip.frames.length / clip.fps;
  const floorBox = new THREE.Box3();
  const floorY = (() => {
    const b = new THREE.Box3();
    root.traverse((o) => {
      if ((o as THREE.Mesh).isMesh) b.expandByObject(o);
    });
    if (b.isEmpty()) return basePos.y;
    return b.applyMatrix4(root.parent ? root.parent.matrixWorld.clone().invert() : new THREE.Matrix4()).min.y;
  })();

  const frameAt = (t: number) => {
    const f = ((((t * clip.fps) % clip.frames.length) + clip.frames.length) % clip.frames.length);
    const i = Math.floor(f);
    const a = clip.frames[i];
    const b = clip.frames[Math.min(clip.frames.length - 1, i + 1)];
    return { a, b, k: f - i };
  };

  return {
    duration,
    setTime(t) {
      const { a, b, k } = frameAt(t);
      const lerp = (n: number) => a[n] + (b[n] - a[n]) * k;
      body.set(a[3], a[4], a[5], a[6]).slerp(q.set(b[3], b[4], b[5], b[6]), k).normalize();
      for (const limb of limbs) {
        dir.set(lerp(limb.slot), lerp(limb.slot + 1), lerp(limb.slot + 2));
        if (dir.lengthSq() < 1e-6) continue;
        dir.normalize();
        // Rotation in the body frame that carries the rest direction onto the take's.
        const want = new THREE.Quaternion().setFromUnitVectors(limb.rest, dir);
        const rest = new THREE.Quaternion().setFromEuler(limb.joint.rest);
        const parent = limb.parent ? local.get(limb.parent) : undefined;
        // The knee pivot lives inside the hip pivot: undo the hip's turn.
        const inParent = parent ? parent.clone().invert().multiply(want) : want;
        limb.joint.pivot.quaternion.copy(rest).premultiply(inParent);
        local.set(limb.joint, want);
      }
      root.quaternion.copy(baseQuat).multiply(body);
      // Cloth hangs down: as the body turns over it folds to a frill at the waist.
      worldUp.set(0, 1, 0).applyQuaternion(body);
      waist.scale.y = Math.max(0.12, worldUp.y);
      // The pelvis goes where the take puts it; the root (at the feet) hangs from it.
      pelvis.set(lerp(0), lerp(1), lerp(2)).multiplyScalar(hipHeight * scale).applyQuaternion(baseQuat);
      const hang = new THREE.Vector3(0, hipHeight * scale, 0).applyQuaternion(root.quaternion);
      root.position.copy(basePos).add(pelvis).sub(hang);
      // Our bodies are not the dancer's build (shorter arms, longer legs): the take's pelvis height alone would leave a
      // planted hand in the air or a foot under the floor. A breaker never leaves the floor in these moves, so the
      // lowest part of the body is set on the floor the body stood on.
      root.updateMatrixWorld(true);
      floorBox.makeEmpty();
      root.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) floorBox.expandByObject(o);
      });
      if (!floorBox.isEmpty()) {
        const toParent = root.parent ? root.parent.matrixWorld.clone().invert() : new THREE.Matrix4();
        floorBox.applyMatrix4(toParent);
        root.position.y += floorY - floorBox.min.y;
      }
    },
    stop() {
      for (const j of joints) j.pivot.rotation.copy(j.rest);
      waist.scale.y = 1;
      root.position.copy(basePos);
      root.quaternion.copy(baseQuat);
    },
  };
}
