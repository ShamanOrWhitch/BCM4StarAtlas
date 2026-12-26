/**
 * IDEA-006 - the procedural animation of the crab.
 *
 * The rig in the GLB has a joint for every part that moves: a hip and a knee
 * for every leg, a shoulder and an elbow for every pincer, a base for every
 * eye stalk and a carrier for the rock that rides on the back.  This module
 * is the only place that knows what a crab looks like when it walks, digs,
 * hides or waits to be caught, so the renderer stays a plain loop and the
 * state machine stays a plain state machine.
 *
 * Nothing here is random: the same crab in the same second gives the same
 * pose, so the walk can be replayed, tested and screenshotted.
 *
 * The rules of the owner (11.12.2026) reach the animation too: the crab never
 * runs faster than the player, it is always busy while it waits to be caught
 * (BUG-117), and it is only alive - walking, digging, hiding - while the player can see
 * what it does.
 */
import type { CrabHouse } from "./bake";
import type { CrabAct, CrabPhase } from "./crab";

export type CrabPose = {
  /** what the crab is doing right now */
  phase: CrabPhase;
  /** seconds of scene time */
  time: number;
  /** where the crab stands and looks: the gait follows the way it really went */
  x: number;
  z: number;
  heading: number;
  /** the action above ground and its progress from 0 to 1 */
  act: { act: CrabAct; u: number } | null;
  /** 0 above the sand, 1 under it */
  sink: number;
  /** how close the player is: 0 far away, 1 right in front of the crab */
  alert: number;
};

/** How much of every movement is in the pose; the weights glide, so nothing snaps. */
type Weights = { ahead: number; aside: number; dig: number; shake: number; strike: number; threat: number; feed: number; awake: number };
type Motion = { time: number; x: number; z: number; gait: number; w: Weights; rootX: number; rootZ: number };
const motions = new WeakMap<CrabHouse, Motion>();

/** The turn of the gait per metre: three full strides a second at a sprint. */
const GAIT_PER_METRE = 5;
const smooth = (from: number, to: number, v: number) => {
  const t = Math.max(0, Math.min(1, (v - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/**
 * Move the crab.
 *
 * The gait is driven by the metres the crab went, forward and sideways, so
 * the legs stop when the crab stops. A foot pushes back on the sand, then it
 * is lifted and carried to the front. The feet stay on the sand while the
 * body bobs: every hip is pushed down by exactly as much as the carapace rose.
 */
export function animateCrabHouse(house: CrabHouse, pose: CrabPose) {
  const { phase, time, sink, alert } = pose;
  let m = motions.get(house);
  if (!m) {
    m = {
      time, x: pose.x, z: pose.z, gait: 0, rootX: house.root.position.x, rootZ: house.root.position.z,
      w: { ahead: 0, aside: 0, dig: 0, shake: 0, strike: 0, threat: 0, feed: 0, awake: 0 },
    };
    motions.set(house, m);
  }
  const dt = Math.max(0, Math.min(0.1, time - m.time));
  const dx = pose.x - m.x, dz = pose.z - m.z;
  m.time = time; m.x = pose.x; m.z = pose.z;
  const moved = phase === "buried" ? 0 : Math.min(1, Math.hypot(dx, dz));
  const speed = dt > 0 ? moved / dt : 0;
  const ahead = moved > 1e-6 ? (dx * Math.sin(pose.heading) + dz * Math.cos(pose.heading)) / Math.hypot(dx, dz) : 0;
  const aside = moved > 1e-6 ? (dx * Math.cos(pose.heading) - dz * Math.sin(pose.heading)) / Math.hypot(dx, dz) : 0;
  const pace = Math.min(1, speed / 1.1);
  const digging = phase === "burrowing" || phase === "surfacing" ? 1 : 0;
  const act = pose.act?.act;
  const target: Weights = {
    ahead: ahead * pace, aside: aside * pace, dig: digging,
    shake: act === "shake" ? 1 : 0, strike: act === "strike" ? 1 : 0,
    threat: act === "threat" ? 1 : 0, feed: act === "feed" ? 1 : 0,
    awake: phase === "home" ? 0 : 1,
  };
  const w = m.w;
  const glide = 1 - Math.exp(-14 * dt);
  for (const key of Object.keys(target) as (keyof Weights)[]) w[key] += (target[key] - w[key]) * glide;
  m.gait = (m.gait + moved * GAIT_PER_METRE + dt * 17 * digging) % (Math.PI * 2);
  const gait = m.gait;
  const stride = Math.min(1, Math.hypot(w.ahead, w.aside));

  /* the strike: the pincers go back and up, then the crab lunges */
  const u = pose.act?.u ?? 0;
  const wind = w.strike * smooth(0, 0.34, u) * (1 - smooth(0.38, 0.48, u));
  const hit = w.strike * smooth(0.38, 0.48, u) * (1 - smooth(0.6, 0.95, u));
  const shiver = Math.sin(time * 34) * w.shake * (1 - (act === "shake" ? u : 1) * 0.7);
  const wriggle = Math.sin(time * 15) * w.dig;

  /* the whole animal: the lunge, the shiver and the wriggle into the sand */
  const facing = wriggle * 0.2 + shiver * 0.05;
  house.root.rotation.y = facing;
  house.root.rotation.z = shiver * 0.07;
  house.root.position.x = m.rootX;
  house.root.position.z = m.rootZ + hit * 0.42 - wind * 0.16;

  /* the body: it bobs twice per step and breathes when it stands still */
  const breath = Math.sin(time * 2.4) * 0.014 * (1 - stride);
  const bob = Math.sin(gait * 2) * 0.03 * stride + breath + w.threat * 0.05 - wind * 0.04;
  if (house.body) {
    house.body.position.y = house.bodyBase + bob;
    house.body.rotation.z = Math.sin(gait) * 0.05 * stride;
    house.body.rotation.x = Math.sin(gait * 2 + 1.1) * 0.025 * stride - sink * 0.1 - w.threat * 0.1 - wind * 0.1 + hit * 0.1;
  }

  /* the legs: neighbours are a quarter of a cycle apart, the sides a half, so
     the swing is wide and two legs still never cross (owner 17.12) */
  for (const leg of house.legs) {
    const at = gait + leg.row * Math.PI / 2 + (leg.side > 0 ? 0 : Math.PI);
    const reach = Math.cos(at);
    const lift = Math.max(0, -Math.sin(at));
    const work = Math.min(1, stride + w.dig);
    /* the same turn carries a left foot back and a right foot forward */
    leg.hip.rotation.y = -leg.side * reach * (0.26 * w.ahead + 0.2 * w.dig);
    leg.hip.rotation.z = leg.side * lift * 0.3 * work;
    if (leg.knee) {
      leg.knee.rotation.y = 0;
      /* sideways the foot swings out and in under the knee */
      leg.knee.rotation.z = reach * 0.3 * w.aside - leg.side * lift * 0.22 * work;
    }
    leg.hip.position.y = leg.hipY - bob;
  }

  /* the eyes: they follow the player and they stand wider when it is close */
  const stare = w.awake * (0.35 + alert * 0.65);
  house.eyes.forEach((eye, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    eye.rotation.y = Math.sin(time * 0.9) * 0.18 * mirror;
    eye.rotation.x = -0.08 - stare * 0.2 + Math.sin(time * 1.6 + index) * 0.05 + sink * 0.7;
    eye.rotation.z = -mirror * stare * 0.12;
  });

  /* the pincers: up in a threat, back and forward in a strike, in turns when it digs or eats */
  const snap = Math.pow(Math.max(0, Math.sin(time * 1.9 + 0.6)), 6) * w.awake;
  house.arms.forEach((arm, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    const turn = Math.sin(time * 15 + index * Math.PI) * w.dig;
    const meal = Math.max(0, Math.sin(time * 5 + index * Math.PI)) * w.feed;
    const wave = Math.sin(time * 8 + index * Math.PI) * 0.16 * w.threat;
    arm.rotation.x = -0.1 * w.awake - w.threat * 0.8 - wave - wind * 0.95 + hit * 0.12 + turn * 0.4 + w.dig * 0.15 + meal * 0.35;
    arm.rotation.y = mirror * (0.1 + 0.12 * w.awake + w.threat * 0.3 + wind * 0.45 - hit * 0.6 - meal * 0.4);
    arm.rotation.z = -mirror * 0.08 * w.awake;
  });
  house.claws.forEach((claw, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    const meal = Math.max(0, Math.sin(time * 5 + index * Math.PI)) * w.feed;
    claw.rotation.y = mirror * (0.06 + snap * 0.3 + w.threat * (0.15 + 0.2 * Math.sin(time * 11)) + wind * 0.4 - hit * 0.55 - meal * 0.3);
    claw.rotation.x = -snap * 0.12 - wind * 0.35 + hit * 0.1 - w.threat * 0.2;
  });

  /* the rock rides on the back and swings with every step */
  if (house.house) {
    house.house.rotation.z = Math.sin(gait + 0.6) * 0.04 * stride + shiver * 0.05;
    house.house.rotation.x = Math.sin(gait * 2) * 0.022 * stride + sink * 0.16 - w.threat * 0.06 + hit * 0.07;
  }

  /* the crab noses into the sand while it hides */
  if (house.rig) {
    house.rig.rotation.x = sink * 0.26;
    house.rig.rotation.z = Math.sin(gait) * 0.02 * stride;
  }
}

/**
 * How close the player is to the crab, from 0 far away to 1 in front of the
 * nose.  The crab only panics when the player is really close.
 */
export function crabAlert(distance: number, catchRadius: number, spotRadius: number) {
  if (!Number.isFinite(distance)) return 0;
  if (distance <= catchRadius) return 1;
  if (distance >= spotRadius) return 0;
  return 1 - (distance - catchRadius) / Math.max(0.001, spotRadius - catchRadius);
}
