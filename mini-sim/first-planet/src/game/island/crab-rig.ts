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
 * runs faster than the player, it never moves while it waits to be caught,
 * and it is only alive - walking, digging, hiding - while the player can see
 * what it does.
 */
import type { CrabHouse } from "./bake";
import type { CrabPhase } from "./crab";

export type CrabPose = {
  /** what the crab is doing right now */
  phase: CrabPhase;
  /** seconds of scene time */
  time: number;
  /** 0 above the sand, 1 under it */
  sink: number;
  /** how close the player is: 0 far away, 1 right in front of the crab */
  alert: number;
};

/** What the crab does in each phase: how hard the legs work and how fast. */
type Mood = {
  /** the work of the legs, 0 stands still, 1 walks */
  stride: number;
  /** the speed of the legs */
  rate: number;
  /** how high the pincers are held */
  guard: number;
  /** how wide the eyes stand */
  stare: number;
};

const MOODS: Record<CrabPhase, Mood> = {
  /* the ridge waits on its anchor and the crab sleeps under it */
  home: { stride: 0, rate: 1.4, guard: 0.1, stare: 0 },
  /* the crab bolts with the ridge on its back */
  running: { stride: 1, rate: 6.4, guard: 0.55, stare: 1 },
  /* the ridge screws itself into the sand */
  burrowing: { stride: 0.62, rate: 11, guard: 0.3, stare: 0.3 },
  /* under the sand: nothing of the crab is visible */
  buried: { stride: 0, rate: 1, guard: 0, stare: 0 },
  /* the ridge comes up somewhere else */
  surfacing: { stride: 0.45, rate: 4.6, guard: 0.35, stare: 0.5 },
  /* above the sand, waiting to be caught: the crab does not move, it only
     watches the player, so the legs stay planted */
  exposed: { stride: 0, rate: 1.6, guard: 0.25, stare: 0.6 },
  /* taken: the crab is gone */
  caught: { stride: 0, rate: 1, guard: 0, stare: 0 },
};

/**
 * Move the crab.
 *
 * The feet stay on the sand while the body bobs: every hip is pushed down
 * by exactly as much as the carapace rose, so the crab walks instead of
 * floating.  The rows of legs alternate and the sides are half a cycle
 * apart, so the diagonal pairs push together - the walk of a real crab.
 */
export function animateCrabHouse(house: CrabHouse, pose: CrabPose) {
  const { phase, time, sink, alert } = pose;
  const mood = MOODS[phase] ?? MOODS.home;
  const gait = time * mood.rate;
  const stride = mood.stride;

  /* the body: it bobs twice per step and breathes when it stands still */
  const bob = Math.sin(gait * 2) * 0.030 * stride + Math.sin(time * 1.7) * 0.009 * (1 - stride);
  if (house.body) {
    house.body.position.y = house.bodyBase + bob;
    house.body.rotation.z = Math.sin(gait) * 0.055 * stride;
    house.body.rotation.x = Math.sin(gait * 2 + 1.1) * 0.030 * stride - sink * 0.10;
  }

  /* the legs */
  for (const leg of house.legs) {
    const row = (leg.row % 2) * Math.PI;
    const side = leg.side > 0 ? 0 : Math.PI;
    const phaseOfLeg = gait + row + side;
    const swing = Math.sin(phaseOfLeg);
    /* the hip swings the leg forward and back */
    /* Owner 17.12: «ноги между собой переплетаются» — neighbouring rows swing in opposite phase, so the
       swing stays small enough that two legs never cross. */
    leg.hip.rotation.y = swing * 0.2 * stride;
    /* the knee folds on the way back, the way a crab pulls its leg in */
    leg.hip.rotation.z = -leg.side * (0.04 + 0.05 * stride) - Math.max(0, swing) * 0.06 * stride;
    if (leg.knee) {
      const bend = Math.max(0, -swing);
      leg.knee.rotation.y = -bend * 0.60 * stride;
      leg.knee.rotation.z = leg.side * bend * 0.10 * stride;
    }
    /* the feet stay on the sand while the body bobs */
    leg.hip.position.y = leg.hipY - bob;
  }

  /* the eyes: they follow the player and they stand wider when it is close */
  const look = Math.sin(time * 0.9) * 0.22 + (alert - 0.5) * 0.5;
  const stare = mood.stare * (0.35 + alert * 0.65);
  house.eyes.forEach((eye, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    eye.rotation.y = look * mirror * (0.5 + stare);
    eye.rotation.x = -0.08 - stare * 0.22 + Math.sin(time * 1.6 + index) * 0.05;
    eye.rotation.z = mirror * stare * 0.12;
  });

  /* the pincers: they are held up in front and they snap from time to time */
  const snap = Math.pow(Math.max(0, Math.sin(time * 1.9 + 0.6)), 6);
  house.arms.forEach((arm, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    arm.rotation.y = mirror * (0.10 + mood.guard * 0.22 + snap * 0.18);
    arm.rotation.z = -mirror * (0.14 - mood.guard * 0.10);
    arm.rotation.x = -mood.guard * 0.16;
  });
  house.claws.forEach((claw, index) => {
    const mirror = index % 2 === 0 ? 1 : -1;
    claw.rotation.y = mirror * (0.06 + snap * 0.34);
    claw.rotation.x = -snap * 0.12;
  });

  /* the rock rides on the back and swings with every step */
  if (house.house) {
    house.house.rotation.z = Math.sin(gait + 0.6) * 0.040 * stride;
    house.house.rotation.x = Math.sin(gait * 2) * 0.022 * stride + sink * 0.16;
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
