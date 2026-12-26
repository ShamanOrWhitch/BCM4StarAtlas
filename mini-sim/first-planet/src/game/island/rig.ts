import * as THREE from "three";
import {FIGURES,type TutFlow,tutPose} from "../bboy/tutting";

/**
 * Walking rig for the 3D crew on First Planet (BUG-005).
 *
 * The race models have no skeleton: each GLB is a flat list of parts
 * (thigh_-1, shin_-1, boot_-1, upper_leg_1, leg_-1_004, paw_1_011 ...), all in
 * one space with the feet at y = 0 and the toes towards +z. The rig groups
 * those parts into hip, knee and shoulder pivots measured from the mesh, and
 * poses them with the same generator the 2D cut-outs use in Tower and Ring
 * (window.BCMCrewRig from mini-sim/assets/js/crew-rig.js), so a race walks the
 * same way in every view. Phase advances by dt, never by the wall clock.
 */
export type CrewRig = {
  /** moving: false, true, or a speed multiplier (1 = walk, 2 = run). */
  update: (moving: boolean | number, dt?: number) => void;
  /** The pivots the rig made, for other drivers (the B-boy mocap, bboy/mocap.ts). */
  joints: ReadonlyArray<RigJoint>;
  /** Procedural waist flex for the hall; reset before walking or mocap. */
  setStance: (stance: 'walk'|'dance'|'stealth')=>void;
  setBow: (angle: number) => void;
  bowAngle: () => number;
  setTutting:(flow:TutFlow)=>boolean;
};

export type RigJoint = { pivot: THREE.Group; rest: THREE.Euler; side: number; kind: "hip" | "knee" | "foot" | "arm" | "elbow" | "wrist" };

type Pose = {
  hipL: number;
  hipR: number;
  kneeL: number;
  kneeR: number;
  footL: number;
  footR: number;
  armL: number;
  armR: number;
  bob: number;
  sway: number;
};

type CrewRigApi = {
  rigProfile: (species: string, sex?: string) => unknown;
  stepPhase: (phase: number, dt: number, profile: unknown, moving: boolean | number) => number;
  walkPose: (phase: number, profile: unknown) => Pose;
};

/* Used only when crew-rig.js is not on the page (the standalone First Planet
   dev app). Same shape and joint signs as crew-rig.js walkPose. */
const FALLBACK: CrewRigApi = {
  rigProfile: () => null,
  stepPhase: (phase, dt, _profile, moving) => {
    const speed = Math.min(2, Math.max(0, typeof moving === "number" ? moving : moving ? 1 : 0));
    const rate = speed > 0 ? speed : 0.32;
    return (((phase + Math.max(0, dt) * rate) % 1) + 1) % 1;
  },
  walkPose: (phase) => {
    const t = phase * Math.PI * 2;
    const s = Math.sin(t);
    return {
      hipL: s * 0.5,
      hipR: -s * 0.5,
      kneeL: -Math.max(0, -s) * 0.9,
      kneeR: -Math.max(0, s) * 0.9,
      footL: Math.max(0, -s) * 0.35,
      footR: Math.max(0, s) * 0.35,
      armL: -s * 0.38,
      armR: s * 0.38,
      bob: Math.abs(Math.cos(t)) * 0.045,
      sway: s * 0.02,
    };
  },
};

function crewRigApi(): CrewRigApi {
  const api = (globalThis as { BCMCrewRig?: CrewRigApi }).BCMCrewRig;
  return api && typeof api.walkPose === "function" && typeof api.stepPhase === "function" ? api : FALLBACK;
}

type Box = { min: THREE.Vector3; max: THREE.Vector3 };

/** Name tokens without the numeric suffixes the exporter adds (leg_-1_004). */
function tokens(name: string) {
  return name
    .toLowerCase()
    .split(/[_\s.]+/)
    .filter((t) => t && !/^-?\d+$/.test(t));
}

const LOWER_LEG = ["knee", "shin", "boot", "foot", "paw"];
const ARM = ["sleeve", "arm", "forearm", "elbow", "glove", "hand", "fist", "wrist", "finger"];

export type LimbRole = "upperLeg" | "lowerLeg" | "arm" | null;

/** What a part is, from its name. Side comes from the mesh, not the name. */
export function limbRole(name: string): LimbRole {
  const lower = name.toLowerCase();
  const t = tokens(name);
  if (lower.includes("lower_leg") || t.some((x) => LOWER_LEG.includes(x))) return "lowerLeg";
  if (t.includes("thigh") || t.includes("leg") || t.includes("trouser")) return "upperLeg";
  if (t.some((x) => ARM.includes(x)) || lower.includes("bare_arm")) return "arm";
  return null;
}

function union(boxes: Box[]): Box | null {
  if (!boxes.length) return null;
  const min = boxes[0].min.clone();
  const max = boxes[0].max.clone();
  for (const b of boxes) {
    min.min(b.min);
    max.max(b.max);
  }
  return { min, max };
}

type Joint = RigJoint;

export function bindCrewRig(root: THREE.Object3D, species = "", sex = ""): CrewRig {
  root.updateMatrixWorld(true);
  const toRoot = root.matrixWorld.clone().invert();
  const parts: Array<{ obj: THREE.Object3D; role: LimbRole; side: number; box: Box }> = [];
  for (const obj of [...root.children]) {
    const role = limbRole(obj.name);
    if (!role) continue;
    const world = new THREE.Box3().setFromObject(obj);
    if (world.isEmpty()) continue;
    const box = world.clone().applyMatrix4(toRoot);
    const cx = (box.min.x + box.max.x) / 2;
    // A part across the middle (one mesh for both legs) cannot swing alone.
    // (A thigh may overlap the middle by a few millimetres; that is still one side.)
    const across = Math.min(-box.min.x, box.max.x);
    if (Math.abs(cx) < 0.012 || across > Math.abs(cx) * 0.5) continue;
    parts.push({ obj, role, side: cx > 0 ? 1 : -1, box: { min: box.min, max: box.max } });
  }

  const joints: Joint[] = [];
  const pivotAt = (parent: THREE.Object3D, x: number, y: number, z: number) => {
    const pivot = new THREE.Group();
    pivot.name = "bcm_rig_pivot";
    pivot.position.set(x, y, z);
    parent.add(pivot);
    pivot.updateMatrixWorld(true);
    return pivot;
  };

  // Arena's rigid jointed GLBs already have the six authored pivots on each side.
  // Wrap their mesh nodes in the same Group contract as the old flat-body rig,
  // preserving every mesh's world matrix at rest, including armour attachments.
  const roots = [-1, 1].map(side => {
    const suffix = side > 0 ? "L" : "R";
    const thigh = root.children.find(n => n.name === "thigh_" + suffix);
    const shin = thigh?.children.find(n => n.name === "shin_" + suffix);
    const foot = shin?.children.find(n => n.name === "foot_" + suffix);
    const arm = root.children.find(n => n.name === "upper_arm_" + suffix);
    const elbow = arm?.children.find(n => n.name === "forearm_" + suffix);
    const hand = elbow?.children.find(n => n.name === "hand_" + suffix);
    return {side, thigh, shin, foot, arm, elbow, hand};
  });
  const jointed = roots.every(r => r.thigh && r.shin && r.foot && r.arm && r.elbow && r.hand);
  const wrap = (node: THREE.Object3D, parent: THREE.Object3D, side: number, kind: RigJoint["kind"]) => {
    let anchor = node.getWorldPosition(new THREE.Vector3());
    if (kind === "arm" && (node as THREE.Mesh).isMesh) {
      const geo = (node as THREE.Mesh).geometry as THREE.BufferGeometry;
      geo.computeBoundingBox();
      const box = geo.boundingBox;
      if (box) {
        // Centre of the upper sleeve, half its local cross-section thickness
        // below the top rim (not the wrist-inclusive whole-arm bounding box).
        const p = geo.getAttribute("position");
        const band = box.max.y - Math.max(.015, (box.max.y - box.min.y) * .25);
        let loX = Infinity, hiX = -Infinity, loZ = Infinity, hiZ = -Infinity;
        for (let i = 0; i < p.count; i++) if (p.getY(i) >= band) {
          loX = Math.min(loX, p.getX(i)); hiX = Math.max(hiX, p.getX(i));
          loZ = Math.min(loZ, p.getZ(i)); hiZ = Math.max(hiZ, p.getZ(i));
        }
        if (!(hiX > loX && hiZ > loZ)) {
          loX=box.min.x; hiX=box.max.x; loZ=box.min.z; hiZ=box.max.z;
        }
        const half = Math.min(hiX - loX, hiZ - loZ) / 2;
        anchor = node.localToWorld(new THREE.Vector3((loX+hiX)/2, box.max.y-half, (loZ+hiZ)/2));
      }
    }
    const p = parent.worldToLocal(anchor);
    const pivot = pivotAt(parent, p.x, p.y, p.z);
    pivot.attach(node);
    joints.push({pivot, rest:pivot.rotation.clone(), side, kind});
    return pivot;
  };
  if (jointed) {
    for (const r of roots) {
      const hip = wrap(r.thigh!, root, r.side, "hip");
      const knee = wrap(r.shin!, hip, r.side, "knee");
      wrap(r.foot!, knee, r.side, "foot");
      const shoulder = wrap(r.arm!, root, r.side, "arm");
      const elbow = wrap(r.elbow!, shoulder, r.side, "elbow");
      wrap(r.hand!, elbow, r.side, "wrist");
    }
  } else for (const side of [-1, 1]) {
    const upper = parts.filter((p) => p.side === side && p.role === "upperLeg");
    const lower = parts.filter((p) => p.side === side && p.role === "lowerLeg");
    const top = union(upper.map((p) => p.box));
    if (top && lower.length) {
      const cx = (top.min.x + top.max.x) / 2;
      const cz = (top.min.z + top.max.z) / 2;
      const hip = pivotAt(root, cx, top.max.y, cz);
      upper.forEach((p) => hip.attach(p.obj));
      joints.push({ pivot: hip, rest: hip.rotation.clone(), side, kind: "hip" });
      // A separate shin bends at the knee. A one-piece leg only flexes the foot.
      const shins = lower.filter((p) => /shin|lower_leg/.test(p.obj.name.toLowerCase()));
      const jointBox = union((shins.length ? shins : lower).map((p) => p.box))!;
      const kind = shins.length ? "knee" : "foot";
      const knee = pivotAt(hip, 0, 0, 0);
      knee.position.copy(hip.worldToLocal(root.localToWorld(new THREE.Vector3(cx, jointBox.max.y, cz))));
      knee.updateMatrixWorld(true);
      lower.forEach((p) => knee.attach(p.obj));
      joints.push({ pivot: knee, rest: knee.rotation.clone(), side, kind });
    }
    const arm = parts.filter((p) => p.side === side && p.role === "arm");
    const armBox = union(arm.map((p) => p.box));
    if (armBox) {
      const shoulder = pivotAt(
        root,
        (armBox.min.x + armBox.max.x) / 2,
        armBox.max.y,
        (armBox.min.z + armBox.max.z) / 2,
      );
      arm.forEach((p) => shoulder.attach(p.obj));
      joints.push({ pivot: shoulder, rest: shoulder.rotation.clone(), side, kind: "arm" });
    }
  }

  const api = crewRigApi();
  const profile = api.rigProfile(species, sex);
  const height = (() => {
    const b = new THREE.Box3().setFromObject(root).applyMatrix4(toRoot);
    return b.isEmpty() ? 1.7 : b.max.y - b.min.y;
  })();
  let stance:"walk"|"dance"|"stealth"="walk",flex=0;
  const legs=[-1,1].map(side=>{
    const joint=(kind:RigJoint["kind"])=>joints.find(j=>j.kind===kind&&j.side===side);
    const knee=joint("knee"),foot=joint("foot");
    return knee&&foot?Math.abs(knee.pivot.position.y)+Math.abs(foot.pivot.position.y):0;
  });
  const legLength=Math.min(...legs);
  const baseY = root.position.y;
  const baseZ = root.rotation.z;
  const hasLegs = joints.some((j) => j.kind === "hip");
  const hipRestY = new Map(joints.filter((j) => j.kind === "hip").map((j) => [j, j.pivot.position.y] as const));
  let phase = 0;
  /** 1 = walking pose, 0 = rest. Eased, so a stop or a start never snaps (BUG-009). */
  let stride = 0;
  /** Idle breath, in cycles; runs on its own clock so it does not restart at every stop. */
  let breath = 0;

  // Only prepare the upper-body group on first use. At zero it is an
  // identity parent, retaining the authored shoulder and limb contracts.
  let bowPivot: THREE.Group | null = null;
  let bowPrepared = false;
  function prepareBow() {
    if (bowPrepared) return;
    bowPrepared = true;
    const hips = joints.filter(j => j.kind === "hip");
    const arms = joints.filter(j => j.kind === "arm");
    if (hips.length !== 2 || !arms.length) return;
    const waistY = hips.reduce((sum,j) => sum + (hipRestY.get(j) ?? j.pivot.position.y),0) / hips.length;
    const waistZ = hips.reduce((sum,j) => sum+j.pivot.position.z,0) / hips.length;
    root.updateMatrixWorld(true);
    const inverse = root.matrixWorld.clone().invert();
    const upper = root.children.filter(obj => {
      if (obj.name === "bcm_rig_pivot" || obj.name === "bcm_bboy_waist") return false;
      const box = new THREE.Box3().setFromObject(obj);
      if (box.isEmpty()) return false;
      box.applyMatrix4(inverse);
      return (box.min.y+box.max.y)/2 > waistY && box.min.y > waistY - height*.2;
    });
    if (!upper.length) return;
    bowPivot = pivotAt(root, 0, waistY, waistZ);
    upper.forEach(obj => bowPivot!.attach(obj));
    arms.forEach(j => bowPivot!.attach(j.pivot));
  }

  // Measure the actual arm segment directions in the model's body frame.
  // Rotating an upper arm and then compensating for its turn at the elbow
  // gives the requested right angle even on differently proportioned Crew.
  let tutArms: {side:number;arm:RigJoint;elbow:RigJoint;upper:THREE.Vector3;fore:THREE.Vector3}[]|null=null;
  function prepareTut(){
    for(const j of joints)j.pivot.rotation.copy(j.rest);
    root.updateMatrixWorld(true);
    const inverse=root.matrixWorld.clone().invert();
    const point=(j:RigJoint)=>j.pivot.getWorldPosition(new THREE.Vector3()).applyMatrix4(inverse);
    tutArms=[];
    for(const side of [1,-1]){
      const arm=joints.find(j=>j.kind==="arm"&&j.side===side),elbow=joints.find(j=>j.kind==="elbow"&&j.side===side),wrist=joints.find(j=>j.kind==="wrist"&&j.side===side);
      if(!arm||!elbow||!wrist)continue;
      const upper=point(elbow).sub(point(arm)),fore=point(wrist).sub(point(elbow));
      if(upper.lengthSq()<1e-6||fore.lengthSq()<1e-6)continue;
      tutArms.push({side,arm,elbow,upper:upper.normalize(),fore:fore.normalize()});
    }
  }
  const tutDir=(a:number[],b:number[],mix:number)=>{
    const av=new THREE.Vector3(...a as [number,number,number]),bv=new THREE.Vector3(...b as [number,number,number]);
    // Spherical interpolation also handles a 180 degree reversal without a zero vector.
    return av.applyQuaternion(new THREE.Quaternion().slerp(new THREE.Quaternion().setFromUnitVectors(av,bv),mix));
  };
  return {
    joints,
    setStance(value){stance=value;},
    setTutting(flow) {
      if(tutArms===null)prepareTut();
      if(tutArms!.length!==2)return false;
      const {from,to,mix}=tutPose(flow);
      for(const l of tutArms!){
        const a=FIGURES[from][l.side>0?"left":"right"],b=FIGURES[to][l.side>0?"left":"right"];
        const upper=new THREE.Quaternion().setFromUnitVectors(l.upper,tutDir(a.upper,b.upper,mix));
        const fore=new THREE.Quaternion().setFromUnitVectors(l.fore,tutDir(a.fore,b.fore,mix));
        l.arm.pivot.quaternion.setFromEuler(l.arm.rest).premultiply(upper);
        l.elbow.pivot.quaternion.setFromEuler(l.elbow.rest).premultiply(upper.clone().invert().multiply(fore));
      }
      return true;
    },
    setBow(angle) {
      if (angle !== 0) prepareBow();
      if (bowPivot) bowPivot.rotation.x = angle;
    },
    bowAngle: () => bowPivot?.rotation.x ?? 0,
    update(moving, dt = 1 / 60) {
      const step = Math.min(0.1, Math.max(0, Number(dt) || 0));
      const speed = typeof moving === "number" ? moving : moving ? 1 : 0;
      const walking = speed > 0;
      // The stride keeps its place while the legs ease home, then idles.
      phase = api.stepPhase(phase, step, profile, walking ? speed : stride > 0.02 ? 0.6 : 0);
      stride += ((walking ? 1 : 0) - stride) * (1 - Math.exp(-step * (walking ? 14 : 9)));
      if (!walking && stride < 0.002) stride = 0;
      breath = (breath + step * 0.24) % 1;
      const rest = 1 - stride;
      const inhale = Math.sin(breath * Math.PI * 2);
      const pose = api.walkPose(phase, profile);
      // Flex both knees under load. Counter-rotate the ankle so a planted
      // sole stays level, lowering the pelvis by the lost leg extension.
      const bend=stance==="stealth"?.58:stance==="dance"?.24+.15*Math.cos(phase*Math.PI*4):.085*stride;
      flex+=((legLength>0?bend:0)-flex)*(1-Math.exp(-step*14));
      for (const j of joints) {
        // The model faces +z and +x is its left, so L is side +1.
        const left = j.side > 0;
        // Positive pose angle = forward. Rotating about x by a negative angle
        // carries a hanging limb towards +z.
        let angle = 0;
        if (j.kind === "hip") angle = (left ? pose.hipL : pose.hipR) * stride;
        else if (j.kind === "knee") angle = (left ? pose.kneeL : pose.kneeR) * stride;
        else if (j.kind === "foot") angle = -(left ? pose.footL : pose.footR) * stride;
        else if (j.kind === "elbow") angle = -Math.abs(left ? pose.armL : pose.armR) * stride * .65;
        else if (j.kind === "wrist") angle = 0;
        // Arms swing with the step; at rest they drift a little with the breath.
        else angle = (left ? pose.armL : pose.armR) * stride + inhale * 0.035 * rest * (left ? 1 : -1);
        if(j.kind==="hip"||j.kind==="foot")angle+=flex;
        if(j.kind==="knee")angle-=2*flex;
        j.pivot.rotation.set(j.rest.x - angle, j.rest.y, j.rest.z);
      }
      const scale = root.scale.y || 1;
      // Idle pose: the body rises and falls with the breath (about 1 cm on a
      // 1.7 m figure), so a standing crew member is never a frozen statue.
      const breathLift = (inhale * 0.5 + 0.5) * height * 0.007 * rest;
      if (hasLegs) {
        root.position.y = baseY + (-legLength*(1-Math.cos(flex)) + pose.bob * height * 0.35 * stride + breathLift) * scale;
        root.rotation.z = baseZ + pose.sway * stride + inhale * 0.006 * rest;
        // The feet stay on the ground while the chest breathes.
        for (const [joint, y] of hipRestY) joint.pivot.position.y = y - breathLift;
      } else {
        // No separable legs (one mesh for both): the whole body breathes.
        root.position.y = baseY + (pose.bob * height * (0.15 + 0.45 * stride) ) * scale;
        root.rotation.z = baseZ + pose.sway * (0.4 + 1.1 * stride);
      }
    },
  };
}
