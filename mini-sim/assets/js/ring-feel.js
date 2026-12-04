/*
 * BCMRingFeel — how the Ring pilot runs and jumps. Owner 04.12.2026: "у нас фигня … что по движениям, что по паркуру
 * … PoP classic намного лучше реализован … не дотягивает до уровня Battletoads and Double Dragon".
 *
 * The rules 8- and 16-bit platformers settled (genre knowledge, no code or numbers taken from any game):
 *   - a short run-up and a short stop instead of full speed on the first frame and a dead stop;
 *   - less control in the air than on the ground, so a running jump carries further than a standing one (the run-up
 *     is worth taking, as in the classic Prince of Persia's running jump);
 *   - the jump is as high as the press is long: letting go while rising cuts the rise;
 *   - a moment of grace after the floor ends (coyote time) and a press remembered just before landing (jump buffer);
 *   - a little hang at the top of the arc, a capped fall speed.
 *
 * Pure maths, no THREE. The level keeps its own gravity and jump speed (ring-platformer.js) and asks:
 *   const feel = BCMRingFeel.state();
 *   vx = BCMRingFeel.horizontal(vx, moveX, dt, grounded);            // m/s
 *   if (BCMRingFeel.jumpNow(feel, jumpEdge, grounded, dt)) vy = jumpVelocity;
 *   vy = BCMRingFeel.fall(feel, vy, jumpHeld, gravity, dt);          // gravity, cut, apex, cap
 */
(function (root) {
  "use strict";

  var FEEL = {
    run: 7.2, // m/s, the Ring's running speed
    accelGround: 60, // m/s² — full speed in about 0.12 s
    decelGround: 75, // m/s² — a stop in about 0.1 s
    accelAir: 22, // m/s² — the air steers, but a standing jump cannot reach a running one
    decelAir: 10, // m/s² — momentum carries in the air
    coyote: 0.1, // s after the floor ends that a jump still counts
    buffer: 0.13, // s before landing that a press is remembered
    cut: 0.42, // the rise kept when the jump is let go early
    apexBand: 1.3, // |vy| under this at the top of the arc …
    apexGravity: 0.6, // … falls this much slower (a moment to aim the landing)
    fallMax: 15 // m/s, the fastest fall
  };

  function state() {
    return { sinceGround: 0, buffered: 0, rising: false, cut: false };
  }

  function toward(v, target, rate, dt) {
    var d = target - v, step = rate * dt;
    return Math.abs(d) <= step ? target : v + Math.sign(d) * step;
  }

  /** The new horizontal speed for the stick (−1…1) after dt. */
  function horizontal(vx, moveX, dt, grounded) {
    var target = Math.max(-1, Math.min(1, Number(moveX) || 0)) * FEEL.run;
    var v = Number(vx) || 0;
    var speeding = target !== 0 && (Math.sign(target) === Math.sign(v) || v === 0) && Math.abs(target) > Math.abs(v);
    var reversing = target !== 0 && v !== 0 && Math.sign(target) !== Math.sign(v);
    var rate;
    if (grounded) rate = speeding ? FEEL.accelGround : reversing ? FEEL.accelGround + FEEL.decelGround : FEEL.decelGround;
    else rate = speeding || reversing ? FEEL.accelAir : FEEL.decelAir;
    return toward(v, target, rate, dt);
  }

  /** Should a jump start this frame? Counts the coyote time and the buffered press. */
  function jumpNow(feel, jumpEdge, grounded, dt) {
    if (grounded) feel.sinceGround = 0;
    else feel.sinceGround += dt;
    if (jumpEdge) feel.buffered = FEEL.buffer;
    else feel.buffered = Math.max(0, feel.buffered - dt);
    var canJump = grounded || (feel.sinceGround <= FEEL.coyote && !feel.rising);
    if (feel.buffered > 0 && canJump) {
      feel.buffered = 0;
      feel.sinceGround = FEEL.coyote + 1; // no second coyote jump
      feel.rising = true;
      feel.cut = false;
      return true;
    }
    if (grounded) feel.rising = false;
    return false;
  }

  /** Gravity for one frame, with the early-release cut, the hang at the top and the capped fall. */
  function fall(feel, vy, jumpHeld, gravity, dt) {
    var v = Number(vy) || 0;
    if (feel.rising && !jumpHeld && !feel.cut && v > 0) {
      v *= FEEL.cut;
      feel.cut = true;
    }
    if (v <= 0) feel.rising = false;
    var g = Math.abs(v) < FEEL.apexBand && jumpHeld ? gravity * FEEL.apexGravity : gravity;
    v -= g * dt;
    return Math.max(-FEEL.fallMax, v);
  }

  var api = { FEEL: FEEL, state: state, horizontal: horizontal, jumpNow: jumpNow, fall: fall };
  if (typeof module === "object" && module.exports) module.exports = api;
  root.BCMRingFeel = api;
})(typeof window !== "undefined" ? window : this);
