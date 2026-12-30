/* Crew core: assembles the Crew character for every level.
   It cuts the NFT card background once (requestCrewTexture / loadCrewTexture)
   and says how a race faces, walks and falls. Tower, the hold and the ring only
   display what this core returns; they keep no copies of this logic. */
(function () {
  function speciesMotion(species, sex) {
    const key = String(species || "").toLowerCase();
    const female = /female/i.test(String(sex || ""));
    if (key.includes("profound") || key.includes("high punaab") || key.includes("punaab")) {
      return { bob: 0.055, speed: 0.011, sway: 0.035, squash: 0.045 };
    }
    if (key.includes("sogmian")) return { bob: 0.04, speed: 0.01, sway: 0.02, squash: 0.03 };
    if (key.includes("ustur")) return { bob: 0.012, speed: 0.009, sway: 0.055, squash: 0.015 };
    if (key.includes("mierese")) {
      return female
        ? { bob: 0.048, speed: 0.021, sway: 0.07, squash: 0.05 }
        : { bob: 0.034, speed: 0.015, sway: 0.025, squash: 0.035 };
    }
    return { bob: 0.036, speed: 0.018, sway: 0.018, squash: 0.04 };
  }

  /* How tall a race is drawn next to a human (owner 29.11 and 30.11.2026: "Phunaab — все ростом примерно по пояс
     или по колено человеку … и в Tower, и в других играх"). The same proportion as the 3D Crew on the planets
     (first-planet ships.ts characterHeight: Punaab 0.95 m, human 1.78 m). */
  function crewSize(species) {
    const key = String(species || "").toLowerCase();
    if (key.includes("profound") || key.includes("high punaab") || key.includes("punaab")) return 0.48;
    if (key.includes("sogmian")) return 1.12;
    return 1;
  }

  // Historical race split (Mierese +1, others -1). Kept as public API, but since
  // 0.15.1 it does not decide mirroring: crewFace treats every race the same.
  function facingFactor(species) {
    return String(species || "").toLowerCase().includes("mierese") ? 1 : -1;
  }

  function readCrewProfile(crew) {
    const traitSpecies = Array.isArray(crew && crew.traits)
      ? (crew.traits.find((item) => /^(species|race)$/i.test(String(item && (item.trait || item.trait_type) || ""))) || {}).value
      : "";
    const species = String((crew && (crew.species || crew.spec)) || traitSpecies || "");
    const sex = String((crew && (crew.sex || crew.gender)) || "");
    return { species, sex, motion: speciesMotion(species, sex), facingFactor: facingFactor(species) };
  }

  /* Can the legs of this cut-out be drawn as two separate parts?
     Scans the shin band (knee → feet) of the finished cut-out for a vertical
     gap of transparent columns between the two legs. Front-facing NFT art
     often has the legs touching; then the rig keeps one leg sprite.
     pixels: RGBA of the cut-out canvas. Returns pixel and ratio measurements. */
  function measureLegGap(pixels, width, height, species) {
    const w = Math.max(1, Math.floor(Number(width) || 0));
    const h = Math.max(1, Math.floor(Number(height) || 0));
    if (!pixels || pixels.length < w * h * 4) return null;
    const rig = window.BCMCrewRig;
    const cut = rig ? rig.rigProfile(species).cut : { knee: 0.73 };
    // Shins only: the feet band often keeps the floor shadow from the NFT
    // render, which would bridge the gap between the feet.
    const y0 = Math.round(cut.knee * (h - 1));
    const y1 = Math.round(0.92 * (h - 1));
    const rows = Math.max(1, y1 - y0 + 1);
    const filled = new Array(w).fill(false);
    const body = new Array(w).fill(false);
    for (let x = 0; x < w; x += 1) {
      let opaque = 0;
      for (let y = y0; y <= y1; y += 1) if (pixels[(y * w + x) * 4 + 3] >= 24) opaque += 1;
      body[x] = opaque > 0;
      // A column between the legs is open when it is see-through on most rows.
      filled[x] = opaque / rows > 0.3;
    }
    const left = body.indexOf(true);
    const right = body.lastIndexOf(true);
    if (left < 0) return { width: w, height: h, bandY0: y0 / h, bandY1: y1 / h, gapPx: 0, gapRatio: 0, gapCenter: 0.5, splittable: false };
    let best = 0;
    let bestStart = -1;
    for (let x = left, run = 0; x <= right; x += 1) {
      run = filled[x] ? 0 : run + 1;
      if (run > best) {
        best = run;
        bestStart = x - run + 1;
      }
    }
    const legsWidth = right - left + 1;
    return {
      width: w,
      height: h,
      bandY0: y0 / h,
      bandY1: y1 / h,
      legsLeft: left / w,
      legsRight: (right + 1) / w,
      gapPx: best,
      gapRatio: best / Math.max(1, legsWidth),
      gapCenter: best ? (bestStart + best / 2) / w : 0.5,
      // A robe or long coat leaves only a narrow slit; cutting it makes the hem
      // swing in two halves. Split only clearly separate legs (Crew Lab, 0.15.0:
      // High Punaab robe 8%, other races 23–34%).
      splittable: best >= 4 && best / Math.max(1, legsWidth) >= 0.15
    };
  }

  /* Forearms (owner 25.11.2026: "кости рук", BUG-032). Front-facing NFT art lets the
     arms hang beside the body; below the elbow a see-through gap usually opens between
     the arm and the torso. Each side is scanned row by row from the outer edge: the arm
     run, then the gap, then the torso. The elbow is the top of the longest stretch of
     rows whose gaps share one clear vertical corridor; the cut line runs down that
     corridor, so no torso pixel moves with the arm. Arms pressed to the body (no gap)
     stay in the body. Fractions of the cut-out size. */
  function measureArmGaps(pixels, width, height, species) {
    const w = Math.max(1, Math.floor(Number(width) || 0));
    const h = Math.max(1, Math.floor(Number(height) || 0));
    if (!pixels || pixels.length < w * h * 4) return [];
    const rig = window.BCMCrewRig;
    const cut = rig ? rig.rigProfile(species).cut : { headBottom: 0.15, hip: 0.48, knee: 0.73 };
    const y0 = Math.round((cut.headBottom + 0.05) * (h - 1));
    // Hands hang about the hip; below it a gap between the thighs would pass for an arm (Mierese).
    const y1 = Math.round(Math.min(cut.knee, cut.hip + 0.1) * (h - 1));
    const elbowLimit = Math.round(cut.hip * (h - 1));
    const solid = (x, y) => pixels[(y * w + x) * 4 + 3] >= 24;
    const minRows = Math.max(4, Math.round(h * 0.05));
    return [-1, 1].map(function (side) {
      const rows = [];
      for (let y = y0; y <= y1; y += 1) {
        // Scan from the outer edge towards the middle of the figure.
        const xs = side < 0 ? { from: 0, to: Math.floor(w / 2), step: 1 } : { from: w - 1, to: Math.ceil(w / 2), step: -1 };
        let x = xs.from;
        while (x !== xs.to && !solid(x, y)) x += xs.step;
        if (x === xs.to) { rows.push(null); continue; }
        const outer = x;
        while (x !== xs.to && solid(x, y)) x += xs.step;
        const inner = x - xs.step;
        const gapStart = x;
        while (x !== xs.to && !solid(x, y)) x += xs.step;
        const gap = Math.abs(x - gapStart);
        const armWidth = Math.abs(inner - outer) + 1;
        // A torso must follow the gap, and the arm must be an arm, not half the body.
        rows.push(x !== xs.to && gap >= 2 && armWidth <= w * 0.22 ? { outer: outer, inner: inner, torso: x } : null);
      }
      // Longest run of rows whose gaps keep one shared corridor.
      let best = null;
      for (let a = 0; a < rows.length; a += 1) {
        // Only where a gap opens: a run that starts inside another one would take its own rows for the shoulder.
        if (!rows[a] || (a > 0 && rows[a - 1])) continue;
        let lo = -Infinity;
        let hi = Infinity;
        let b = a;
        for (; b < rows.length && rows[b]; b += 1) {
          const r = rows[b];
          // Corridor in "distance from the outer edge" terms: past the arm, before the torso.
          const armEdge = side < 0 ? r.inner : -r.inner;
          const torsoEdge = side < 0 ? r.torso : -r.torso;
          const nlo = Math.max(lo, armEdge);
          const nhi = Math.min(hi, torsoEdge);
          if (nhi - nlo < 2) break;
          lo = nlo;
          hi = nhi;
        }
        // An arm continues up into the shoulder: the row above the gap is solid across the arm.
        // A tail or a loose strap that starts below the shoulder is not an arm (Mierese, Crew Lab 25.11).
        let joined = a === 0;
        if (!joined) {
          const r = rows[a];
          const lo2 = Math.min(r.outer, r.inner);
          const hi2 = Math.max(r.outer, r.inner);
          let solidAbove = 0;
          for (let x = lo2; x <= hi2; x += 1) if (solid(x, y0 + a - 1)) solidAbove += 1;
          joined = solidAbove >= (hi2 - lo2 + 1) * 0.5;
        }
        if (joined && y0 + a <= elbowLimit && b - a >= minRows && (!best || b - a > best.end - best.start)) best = { start: a, end: b, lo: lo, hi: hi };
      }
      if (!best) return { side: side, splittable: false };
      // Cut line in the middle of the corridor, in pixel x.
      const line = Math.round((best.lo + best.hi) / 2) * (side < 0 ? 1 : -1);
      let outerX = side < 0 ? w : -1;
      for (let i = best.start; i < best.end; i += 1) outerX = side < 0 ? Math.min(outerX, rows[i].outer) : Math.max(outerX, rows[i].outer);
      // The hand hangs below the last clean gap row, often beside the thigh (Ustur, Crew Lab 25.11).
      let bottom = y0 + best.end - 1;
      const handLimit = Math.min(Math.round(cut.knee * (h - 1)), bottom + Math.round(h * 0.15));
      for (let y = bottom + 1; y <= handLimit; y += 1) {
        let any = false;
        for (let x = Math.min(outerX, line); x <= Math.max(outerX, line); x += 1) if (solid(x, y)) { any = true; break; }
        if (!any) break;
        bottom = y;
      }
      // Out to the edge of the picture: the hand is often wider than the forearm above it.
      const x0 = side < 0 ? 0 : line + 1;
      const x1 = side < 0 ? line : w;
      // The elbow: middle of the arm on its first free row; the forearm turns about it.
      const top = rows[best.start];
      const elbowX = (top.outer + top.inner + 1) / 2;
      return {
        side: side,
        splittable: true,
        elbowY: (y0 + best.start) / h,
        bottom: (bottom + 1) / h,
        x0: x0 / w,
        x1: x1 / w,
        pivotX: Math.max(0, Math.min(1, (elbowX - x0) / Math.max(1, x1 - x0)))
      };
    });
  }

  /* Crew assembly: body + two shins cut from the finished cut-out, so the rig
     can step each leg. Thighs stay in the body; the shins hang from the knee
     line and overlap it a little to hide the seam. Returns { splittable:false }
     when the art has no gap between the legs (one-piece figure as before).
     Cached on the texture; call after bcmCutoutReady. */
  const LEG_SEAM_OVERLAP = 0.035;
  const ARM_SEAM_OVERLAP = 0.02;

  function cropToCanvas(source, sx, sy, sw, sh) {
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, sw);
    canvas.height = Math.max(1, sh);
    canvasContext(canvas).drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
    return canvas;
  }

  function crewLegParts(THREE, texture, species) {
    THREE = THREE || window.THREE;
    const data = texture && texture.userData;
    if (!data || !data.bcmCutoutReady || !texture.image || !texture.image.getContext) return null;
    if (data.bcmLegParts && data.bcmLegParts.image === texture.image) return data.bcmLegParts;
    const source = texture.image;
    const w = source.width;
    const h = source.height;
    const pixels = canvasContext(source).getImageData(0, 0, w, h).data;
    const measurement = measureLegGap(pixels, w, h, species);
    const armGaps = measureArmGaps(pixels, w, h, species);
    let parts = { image: source, splittable: false, measurement: measurement, armMeasurement: armGaps, arms: null };
    const legsCut = !!(measurement && measurement.splittable);
    const armsCut = armGaps.some(function (a) { return a.splittable; });
    if ((legsCut || armsCut) && THREE && THREE.CanvasTexture) {
      // The parts are as bright as the whole: a level that draws without an sRGB output says so on its texture.
      const tex = (canvas) => { const part = prepareCrewTexture(THREE, new THREE.CanvasTexture(canvas)); if (texture.encoding !== undefined) part.encoding = texture.encoding; return part; };
      const body = cropToCanvas(source, 0, 0, w, h);
      if (legsCut) {
        const rig = window.BCMCrewRig;
        const kneeY = rig ? rig.rigProfile(species).cut.knee : 0.73;
        const knee = Math.round(kneeY * h);
        const top = Math.max(0, knee - Math.round(LEG_SEAM_OVERLAP * h));
        const split = Math.max(1, Math.min(w - 1, Math.round(measurement.gapCenter * w)));
        canvasContext(body).clearRect(0, knee, w, h - knee);
        const shinL = cropToCanvas(source, 0, top, split, h - top);
        const shinR = cropToCanvas(source, split, top, w - split, h - top);
        Object.assign(parts, {
          splittable: true,
          kneeY: kneeY,
          shinTop: top / h,
          shinTextures: [tex(shinL), tex(shinR)],
          // Fractions of the figure width/height.
          shinWidths: [split / w, (w - split) / w],
          shinCenters: [split / w / 2 - 0.5, (split + w) / w / 2 - 0.5],
          shinHeight: (h - top) / h
        });
      }
      if (armsCut) {
        // The forearm overlaps the upper arm a little at the elbow, as the shin does at the knee.
        parts.arms = armGaps.map(function (a) {
          if (!a.splittable) return null;
          const x0 = Math.round(a.x0 * w);
          const x1 = Math.round(a.x1 * w);
          const elbow = Math.round(a.elbowY * h);
          const top = Math.max(0, elbow - Math.round(ARM_SEAM_OVERLAP * h));
          const bottom = Math.min(h, Math.round(a.bottom * h));
          canvasContext(body).clearRect(x0, elbow, x1 - x0, bottom - elbow);
          return {
            texture: tex(cropToCanvas(source, x0, top, x1 - x0, bottom - top)),
            center: (x0 + x1) / 2 / w - 0.5,
            width: (x1 - x0) / w,
            top: top / h,
            height: (bottom - top) / h,
            pivotX: a.pivotX
          };
        });
      }
      parts.bodyTexture = tex(body);
    }
    data.bcmLegParts = parts;
    return parts;
  }

  /* How a forearm hangs this frame, radians, positive = the hand swings to screen right.
     Walking both sway together against the stride (crew-rig's arm swing); jumping both trail;
     falling and hanging they reach out from the body. `out` = +1 for the screen-right arm. */
  function forearmAngle(pose, mirror, out) {
    const p = pose.pose;
    // Front-facing art turns in the screen plane: opposite swings would read as both hands
    // flapping out and in. Both forearms sway together, against the stride, as a cut-out does.
    const swing = p.armR * mirror;
    const state = pose.state;
    let a;
    if (state === "hang") a = 1.55 * out;
    // At a wall the near hand is up on it and the far one balances; off the wall both arms open.
    else if (state === "wall-slide") a = (out === pose.wallSide ? 1.6 : 0.4) * out;
    else if (state === "wall-kick") a = (out === pose.wallSide ? 0.9 : 1.25) * out;
    else if (state === "fall") a = 0.75 * out;
    else if (state === "jump-rise") a = -0.5 * mirror + 0.15 * out;
    else if (state === "land") a = 0.3 * out;
    else if (state === "climb") a = (1.3+.35*Math.sin(pose.actionPhase*2*Math.PI+out*Math.PI*.5))*out;
    else if (state === "swim") a = Math.sin(pose.actionPhase*2*Math.PI+(out<0?Math.PI:0))*1.25;
    else if (state === "repair") a = mirror*(1.02+.20*Math.sin(pose.actionPhase*2*Math.PI))+.14*out;
    else if (state === "pump") a = mirror*(.72+.45*Math.sin(pose.actionPhase*2*Math.PI))+.12*out;
    else if (state === "suppress" || state === "carry") a = mirror*.92+.12*out;
    else if (state === "melee-startup") a = -1.05 * mirror + 0.18 * out;
    else if (state === "melee-active" || state === "downward-active") a = 1.25 * mirror + 0.16 * out;
    else if (state === "melee-recovery") a = -0.42 * mirror + 0.1 * out;
    else if (state === "weapon-fire") a = 0.36 * mirror + 0.08 * out;
    else if (state === "weapon-reload") a = -0.76 * mirror + 0.08 * out;
    else if (state === "dodge") a = 0.88 * mirror + 0.2 * out;
    else if (state === "hitstun") a = -0.92 * mirror + 0.15 * out;
    else if (state === "hitstop") a = 0.72 * mirror;
    else if (state === "run") a = swing * 1.2;
    else if (state === "walk") a = swing * 0.85;
    else a = swing * 0.18; // idle: a breath, not a stride
    return Math.max(-1.7, Math.min(1.7, a));
  }

  /* Where to draw each shin this frame, in fractions of the figure size,
     measured from the feet (y up) and the figure centre (x right on screen).
     pose: crewSpritePose(...) result. Mirroring swaps the sides. */
  function crewFigureLayout(parts, pose) {
    if (!parts || !(parts.splittable || parts.arms) || !pose || !pose.pose) return null;
    const p = pose.pose;
    const mirror = pose.face < 0 ? -1 : 1;
    const forearm = (arm) => {
      if (!arm) return null;
      // The sprite turns about its anchor: put the anchor on the elbow, not the crop centre.
      const pivot = arm.pivotX === undefined ? 0.5 : arm.pivotX;
      const elbow = arm.center + (pivot - 0.5) * arm.width;
      const x = elbow * mirror;
      return {
        x: x,
        pivotX: mirror < 0 ? 1 - pivot : pivot,
        top: 1 - arm.top,
        width: arm.width,
        height: arm.height,
        rotation: forearmAngle(pose, mirror, x < 0 ? -1 : 1)
      };
    };
    const layout = { shins: null, arms: parts.arms ? [forearm(parts.arms[0]), forearm(parts.arms[1])] : null, mirror: mirror };
    if (!parts.splittable) return layout;
    const side = (i) => {
      const stroke=Math.sin((pose.actionPhase||0)*Math.PI*2+i*Math.PI);
      const swim=pose.state==="swim",climb=pose.state==="climb"&&!pose.grip;
      // On a wall one knee is drawn up; the soles point at it (IDEA-056).
      const lift = swim||climb ? Math.max(0,stroke)*.035 : (i ? p.liftR : p.liftL) + (i ? Math.abs(pose.wallLegs||0)*.09 : 0);
      return {
        x: parts.shinCenters[i] * mirror,
        top: 1 - parts.shinTop + lift,
        width: parts.shinWidths[i],
        height: parts.shinHeight * (i ? p.scaleR : p.scaleL),
        // Shin swings from the knee: forward through the stride, back on push-off.
        rotation: swim||climb ? stroke*.28*mirror : -(i ? p.hipR : p.hipL) * 0.45 * mirror + (pose.wallLegs||0)
      };
    };
    layout.shins = [side(0), side(1)];
    return layout;
  }

  /* Which way the cut-out must be drawn. `direction` is where the Crew moves on
     screen (+1 right, -1 left). Every race, Mierese included, faces where it
     moves: right draws the art as is, left mirrors it. Owner, live 0.15.0:
     "Mierese перепутанно влево/вправо" — the 0.14.8 race split (Tower's old
     facingFactor rule) was wrong; this restores what the owner confirmed in
     0.11.3 (D-027) and applies it to Tower too. `species` is kept in the
     signature so a race-specific art fix can return with evidence. */
  function crewFace(direction, species) { // eslint-disable-line no-unused-vars
    return Number(direction) < 0 ? -1 : 1;
  }

  /* The pose of a cut-out Crew for this frame. The walk phase is advanced by dt
     through BCMCrewRig and kept in `state`, so a paused game (dt = 0) holds the
     pose and two calls in one frame do not walk twice as fast.
     actor: { crew | profile, direction | facing, moving, grounded, vy, index,
       wall: the side of a wall slid down (-1 | 1), kick: the way a wall jump flies (-1 | 1) }.
     Returns numbers only; the level positions the sprite. */
  // IDEA-079: same analytic impulse as first-planet/src/game/spring.ts.
  // Seconds, no DOM, THREE, wall clock or accumulated integration.
  function dampedImpulse(age, velocity, frequency, damping, duration) {
    if(!Number.isFinite(age)||age<=0||age>=duration||frequency<=0||damping<0)return 0;
    const w=2*Math.PI*frequency;
    const tail=Math.min(1,(duration-age)/(duration*.2));
    return velocity/w*Math.sin(w*age)*Math.exp(-damping*age)*tail;
  }

  // A successful beam shot is the sole source of visual recoil.
  // The combat clock freezes in hitstop.
  function crewBeamRecoilRoll(player) {
    const shot=player?.beamVisualImpulse;
    if(!shot)return 0;
    const roll=dampedImpulse(player.time-shot.at, shot.strength*20, 5, 9, .26);
    return roll === 0 ? 0 : -shot.facing*Math.max(-.16,Math.min(.16,roll));
  }

  /* How the weapon sits in the hands this frame (BUG-093). Read from the combat clock, so a
     hitstop freezes it. back: how far a shot pushes gun and hands to the body, share of the
     figure height. tilt: muzzle up, radians. support: 1 = the second hand holds the gun,
     0 = it is at the belt for a new magazine. magazine: "gun", "hand" (on the way out or in)
     or "none" (the hand is at the belt). Only a picture: aim and damage never read it. */
  function crewHeldWeaponPose(player) {
    const held = { back: 0, tilt: 0, support: 1, reloading: false, magazine: "gun" };
    if (!player) return held;
    const clamp = (v, low, high) => Math.max(low, Math.min(high, v));
    const ease = (v) => { const t = clamp(v, 0, 1); return t * t * (3 - 2 * t); };
    const shot = player.beamVisualImpulse;
    if (shot) {
      const age = player.time - shot.at;
      held.back = clamp(dampedImpulse(age, shot.strength * 4, 5, 9, .26), -.012, .05);
      held.tilt = clamp(dampedImpulse(age, shot.strength * 14, 5, 9, .26), -.05, .22);
    }
    const until = Number(player.beamWeaponState && player.beamWeaponState.reloadUntil) || 0;
    if (until > player.time) {
      const q = clamp(1 - (until - player.time) / crewBeamWeaponProfile(player).reload, 0, 1);
      held.reloading = true;
      held.support = 1 - ease(q / .28) + ease((q - .5) / .28);
      held.magazine = q >= .78 ? "gun" : q > .3 && q < .48 ? "none" : "hand";
      // The gun tips up, waits for the magazine, takes the slap at 0.78 and levels again.
      held.tilt += .42 * (ease(q / .2) - ease((q - .84) / .16)) + (q > .78 ? .1 * Math.sin(clamp((q - .78) / .12, 0, 1) * Math.PI) : 0);
    }
    return held;
  }

  function crewSpritePose(actor, dt, state) {
    const profile = actor.profile || readCrewProfile(actor.crew || actor);
    const motion = profile.motion || speciesMotion("", "");
    const rig = window.BCMCrewRig || null;
    const store = state || actor;
    const moving = !!actor.moving;
    const grounded = actor.grounded !== false;
    const seconds = Math.max(0,Number(dt)||0);
    const walking = moving && grounded && !actor.hanging && !actor.climbing;
    const speed = Number(actor.speed);
    const speedKnown = Number.isFinite(speed);
    const cadence = walking ? (speedKnown ? Math.max(.35,Math.min(2,speed/3.2)) : 1) : 0;
    const targetStride = walking ? (speedKnown ? Math.max(.2,Math.min(1,speed/1.7)) : 1) : 0;
    let stride=Number(store.bcmStride);
    if(!Number.isFinite(stride))stride=targetStride;
    stride+=(targetStride-stride)*(1-Math.exp(-seconds*(walking?14:12)));
    if(!walking&&stride<.005)stride=0;
    store.bcmStride=stride;
    const rigProfile = rig ? rig.rigProfile(profile.species, profile.sex) : null;
    let phase = Number(store.bcmWalkPhase);
    // Two Crew of the same race should not march in lockstep.
    if (!Number.isFinite(phase)) phase = ((Number(actor.index) || 0) * 0.37) % 1;
    phase = rig
      ? rig.stepPhase(phase, dt, rigProfile, cadence || (stride>.02?.5:0))
      : (phase + seconds * (cadence || .2)) % 1;
    store.bcmWalkPhase = phase;
    const pose = rig ? rig.walkPose(phase, rigProfile, grounded?stride:0) : null;
    const turn = phase * Math.PI * 2;
    const sway = Math.sin(turn);        // one shoulder roll per stride
    const bounce = Math.sin(turn * 2);  // the body rises at each footfall
    const amp = grounded?stride:0;
    const hanging = !!actor.hanging;
    const velocityY = Number(actor.vy) || 0;
    const rising = !grounded && !hanging && velocityY > 0.35;
    const falling = !grounded && !hanging && velocityY < -0.35;
    let landingRemaining = Math.max(0, Number(store.bcmLandingRemaining) || 0);
    if (grounded && store.bcmWasGrounded === false) landingRemaining = 0.12;
    else landingRemaining = Math.max(0, landingRemaining - Math.max(0, Number(dt) || 0));
    store.bcmLandingRemaining = landingRemaining;
    store.bcmWasGrounded = grounded;
    const climbing = !!actor.climbing;
    // IDEA-056: the body leans off the wall with the feet on it; a kick throws it ahead of the legs.
    const inAir = !grounded && !hanging && !climbing;
    const kick = inAir ? Math.sign(Number(actor.kick) || 0) : 0;
    const wall = inAir && !kick ? Math.sign(Number(actor.wall) || 0) : 0;
    const wallEase = (from, to) => {
      if (hanging || climbing) return 0;
      const next = to + ((Number(from) || 0) - to) * Math.exp(-seconds * 22);
      return !to && Math.abs(next) < .004 ? 0 : next;
    };
    store.bcmWallLean = wallEase(store.bcmWallLean, wall * .1 - kick * .16);
    store.bcmWallLegs = wallEase(store.bcmWallLegs, wall * .38 - kick * .55);
    const combatState = String(actor.combatState || "");
    const combatPoseStates = new Set([
      "hitstop", "hitstun", "dodge", "melee-startup", "melee-active",
      "downward-active", "melee-recovery", "weapon-fire", "weapon-reload"
    ]);
    const activity = ["swim","repair","pump","suppress","carry"].includes(actor.action)?actor.action:"";
    const motionState = climbing ? "climb" : hanging ? "hang" : activity || (combatPoseStates.has(combatState) ? combatState
      : kick ? "wall-kick" : wall ? "wall-slide"
      : rising ? "jump-rise" : falling ? "fall"
      : landingRemaining > 0 ? "land" : moving ? (Number(actor.speed) >= 8 ? "run" : "walk") : "idle");
    const actionRate={climb:1.15,swim:.9,repair:2.4,pump:1.3,suppress:.5,carry:.6}[motionState]||0;
    const actionPhase=store.bcmActionState===motionState?Number(store.bcmActionPhase)||0:0;
    store.bcmActionState=motionState;
    store.bcmActionPhase=(actionPhase+seconds*actionRate)%1;
    // BUG-118: how far the pull-up is, for the arms and knees applyCrewFigure draws.
    const grip = hanging && actor.grip || null;
    const last = store.bcmMantle || null;
    let mantle = null;
    if (grip) {
      mantle = { dir: grip.dir < 0 ? -1 : 1, scale: Number(grip.scale) || 1, progress: grip.pulling ? Number(grip.progress) || 0 : 0,
        age: (last && !last.stand ? last.age : 0) + seconds, stand: 0 };
    } else if (last && grounded && (last.stand || last.progress > .7)) {
      // On top: from the knee to the feet. A picture only, the pilot may already run.
      const stand = (last.stand || 0) + seconds / MANTLE_STAND_SECONDS;
      if (stand < 1) mantle = { dir: last.dir, scale: last.scale, progress: 1, age: last.age, stand: Math.max(stand, .001) };
    }
    store.bcmMantle = mantle;
    const squash = 1 + bounce * motion.squash * amp*.55;
    const direction = actor.direction !== undefined ? actor.direction : actor.facing;
    return {
      face: crewFace(direction, profile.species),
      phase: phase,
      pose: pose,
      actionPhase:store.bcmActionPhase,
      state: motionState,
      bob: hanging ? 0 : (grounded ? (pose?.bob||0)*.45 + Math.sin(turn)*.004*(1-amp) : 0) + (falling ? -0.025 : rising ? 0.012 : 0),
      scaleX: hanging ? 0.9 : falling ? 0.92 : rising ? 0.96 : motionState === "land" ? 1.06 : squash,
      scaleY: hanging ? 1.14 : falling ? 1.12 : rising ? 1.06 : motionState === "land" ? 0.92 : 1 / Math.max(0.82, squash),
      rotation: hanging || climbing ? 0 : sway * motion.sway * amp*.65 + crewBeamRecoilRoll(actor.beamCombat) + store.bcmWallLean,
      rising: rising,
      falling: falling,
      landing: motionState === "land",
      // Hanging from a ledge: stretched, still, no walk sway.
      hanging: hanging,
      grip: actor.grip || null,
      mantle: mantle,
      // The side the wall is on (0: none), and how far both shins swing to it, radians.
      wallSide: wall || (kick ? -kick : 0),
      wallLegs: store.bcmWallLegs
    };
  }

  // Draws the cut-out the way crewSpritePose says: mirror, stretch, roll, bob.
  // Ring and Hull Dive call this with their own dt.
  function applyPlatformSprite(sprite, actor, dt) {
    if (!sprite || !actor) return 0;
    const data = sprite.userData || (sprite.userData = {});
    const pose = crewSpritePose(actor, dt !== undefined ? dt : actor.dt, data);
    // Kept so a level can lay out the shins (crewFigureLayout) without
    // advancing the walk a second time this frame.
    data.bcmLastPose = pose;
    const map = sprite.material && sprite.material.map;
    if (map) {
      map.wrapS = 1000;
      map.repeat.x = pose.face < 0 ? -1 : 1;
      map.offset.x = pose.face < 0 ? 1 : 0;
    }
    if (!data.bcmBaseScale) {
      const size = crewSize(readCrewProfile(actor.crew || actor).species);
      data.bcmBaseScale = {
        x: (Math.abs(sprite.scale.x) || 1) * size,
        y: (Math.abs(sprite.scale.y) || 1) * size
      };
    }
    sprite.scale.x = data.bcmBaseScale.x * pose.scaleX;
    sprite.scale.y = data.bcmBaseScale.y * pose.scaleY;
    if (sprite.material) sprite.material.rotation = pose.rotation;
    if (Number.isFinite(actor.y)) sprite.position.y = actor.y + pose.bob;
    return pose.bob;
  }

  /* ---------------------------------------------------------------------------
     The figure (owner 24.11.2026: "перебросить центральным управлением всё по rig и
     анимациям в crew-core"). One assembler for every level: the body without its shins,
     two shin sprites that step under it with the walking rig, the mirror, the bob and the
     roll. A level only says where the feet are and how to place a point beside them.
     ------------------------------------------------------------------------- */
  function createCrewLegs(THREE, parent, renderOrder) {
    THREE = THREE || window.THREE;
    return [0, 1].map(function () {
      const shin = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.035 }));
      shin.visible = false;
      shin.center.set(0.5, 1);
      shin.renderOrder = renderOrder || 9;
      if (parent) parent.add(shin);
      return shin;
    });
  }

  function mirrorMap(map, face) {
    if (!map) return;
    map.wrapS = 1000; // THREE.RepeatWrapping
    map.repeat.x = face < 0 ? -1 : 1;
    map.offset.x = face < 0 ? 1 : 0;
  }

  /* opts: { texture (the full cutout), height (m), feetY (world y of the soles),
     place(along, y) → {x, y, z} (along = metres to the screen right of the figure centre),
     pose (an already computed crewSpritePose, so a level does not step twice),
     rotationScale (Tower rolls less), minWidth, maxWidth }. Returns the pose. */
  // Sprite rotation is around its feet. Articulated limb anchors must use
  // exactly the same transform or the knees/elbows detach during recoil.
  function crewFigureJointPoint(x,y,angle) {
    const c=Math.cos(angle),s=Math.sin(angle);
    return {x:x*c-y*s,y:x*s+y*c};
  }
  // The full cutout and its derived segments belong to one view's texture.
  // The shared source canvas stays cached; only the GPU wrappers are released.
  function disposeCrewFigureTexture(texture) {
    if(!texture)return;
    const data=texture.userData||(texture.userData={});
    if(data.bcmFigureDisposed)return;
    data.bcmFigureDisposed=true;
    const parts=data.bcmLegParts;
    const maps=new Set([texture,parts?.bodyTexture,...(parts?.shinTextures||[]),...(parts?.arms||[]).map(a=>a?.texture)]);
    for(const map of maps){try{map?.dispose?.();}catch(e){}}
    delete data.bcmLegParts;
  }

  /* BUG-118 — the pull-up over an edge. Before it the standing cut-out rose like a lift.
     Pure numbers. Lengths are for a Crew of scale 1 (metres), angles in radians, "in" = towards the slab.
     drop: how far the drawn feet are under the physical ones; lean: the body tips in;
     lead / trail: the shins, back = the foot goes away from the slab; the lead knee goes up and in;
     over: the hands walk from the lip to the front of the knee; off: they leave the slab. */
  const MANTLE_STAND_SECONDS = .2, TAU = Math.PI * 2;
  function crewMantlePose(mantle, hasShins) {
    const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); };
    const mix = (a, b, t) => a + (b - a) * t;
    const t = mantle.progress, caught = ease(mantle.age / .1), up = ease(t / .76), over = ease((t - .76) / .24), stood = ease(mantle.stand);
    const swing = Math.exp(-mantle.age * 5) * Math.sin(mantle.age * 15) * .55 * (1 - up);
    const knee = ease((up - .55) / .45) * (1 - stood);
    const kneel = hasShins ? .46 : .34 * (1 - over);
    return {
      drop: mix(.42 * caught, kneel, up) * (1 - stood),
      lean: (.5 * ease((up - .5) / .5) - .18 * over) * (1 - stood) - .06 * caught * (1 - up),
      lead: { back: (.75 * caught * (1 - knee) + swing) * (1 - stood), lift: .44 * knee, forward: .26 * knee },
      trail: { back: (mix(.95 * caught + .3 * Math.sin(up * Math.PI), 1.45, knee) + swing * .7) * (1 - stood) },
      squash: hasShins ? 1 : 1 - .16 * Math.sin(Math.min(1, over) * Math.PI * .5) * (1 - stood),
      over: over,
      off: stood
    };
  }

  /* BUG-032 — the same pull-up for a 3D figure (crewSolidModel): the wrists on the lip, the elbows bend, a foot goes
     onto the slab, the other knee follows, the pilot stands up. The level sets the walk first and calls this after it.
     body: { model, joints }; actor: { hang, grounded, along, y }, along = the coordinate hang.edgeX is in, y = the feet.
     Returns null, or { y: where the model stands, stand: 0 (side-on) … 1 (the walk again) }. */
  function mantleCrewSolid(body, actor, dt) {
    const J = body.joints, model = body.model, hang = actor.hang || null, last = body.mantle || null, seconds = Math.max(0, Math.min(.1, Number(dt) || 0));
    if (hang) body.mantle = { dir: hang.dir < 0 ? -1 : 1, scale: Number(hang.scale) || 1, top: hang.top, edgeX: hang.edgeX,
      progress: hang.pulling ? Number(hang.progress) || 0 : 0, age: (last && !last.stand ? last.age : 0) + seconds, stand: 0 };
    else {
      const stand = last && actor.grounded && (last.stand || last.progress > .7) ? (last.stand || 0) + seconds / (MANTLE_STAND_SECONDS * 1.5) : 1;
      body.mantle = stand < 1 ? { ...last, progress: 1, stand: Math.max(stand, .001) } : null;
    }
    const s = body.mantle, upper = [J.head, J.upper_arm_R, J.upper_arm_L];
    if (!J.torso || !J.thigh_R || !J.thigh_L || !J.shin_R || !J.shin_L || upper.some((q) => !q)) return null;
    const rest = body.mantleRest || (body.mantleRest = upper.map((q) => q.position.clone()));
    const hip = (J.thigh_R.position.y + J.thigh_L.position.y) / 2, k = model.scale.y;
    // The head and the arms are not children of the torso: they go with its lean here.
    const bow = (a) => {
      J.torso.rotation.x = a;
      upper.forEach((q, i) => { const y = rest[i].y - hip, z = rest[i].z; q.position.set(rest[i].x, hip + y * Math.cos(a) - z * Math.sin(a), y * Math.sin(a) + z * Math.cos(a)); });
    };
    if (!s) { if (body.bowed) { bow(0); for (const q of [J.head, J.hand_R, J.hand_L]) if (q) q.rotation.x = 0; body.bowed = false; } return null; }
    const ease = (v) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); }, mix = (a, b, t) => a + (b - a) * t;
    const m = crewMantlePose(s, true), t = s.progress, up = ease(t / .76), over = m.over, stood = m.off;
    const far = (q) => Math.hypot(q.position.y, q.position.z), wrap = (a, low) => a - TAU * Math.floor((a - low) / TAU);
    // Two links from the joint `a` to a point (y, z) beside it; bend +1 is a knee, -1 an elbow. Out of reach they only point there.
    const links = (a, b, y, z, bend) => {
      const p = far(a), q = far(b), flex = bend * Math.acos(Math.max(-1, Math.min(.985, (y * y + z * z - p * p - q * q) / (2 * p * q))));
      const line = Math.atan2(z, y) - Math.atan2(q * Math.sin(flex), p + q * Math.cos(flex)), ra = Math.atan2(a.position.z, a.position.y);
      return [wrap(line - ra, -Math.PI * 1.5), wrap(flex + ra - Math.atan2(b.position.z, b.position.y), bend > 0 ? -Math.PI / 2 : -Math.PI * 1.5)];
    };
    const lead = s.dir > 0 ? "R" : "L", trail = lead === "R" ? "L" : "R", walk = {};
    for (const S of ["R", "L"]) for (const n of ["thigh_", "shin_", "foot_", "upper_arm_", "forearm_"]) walk[n + S] = J[n + S] ? J[n + S].rotation.x : 0;
    const put = (n, x) => { if (J[n]) J[n].rotation.x = mix(x, walk[n], stood); };
    bow(m.lean); body.bowed = true;
    J.head.rotation.x = (-.32 * (1 - up) + .1 * over) * (1 - stood);

    // Hanging, the body sinks until the arms are nearly straight, as far as these arms reach; at the end it kneels.
    const gap = s.dir * (s.edgeX - actor.along) / k, arm = Math.min(...["R", "L"].map((S) => far(J["forearm_" + S]) + far(J["hand_" + S])));
    const shoulder = Math.min(rest[1].y, rest[2].y), reach = shoulder + Math.sqrt(Math.max(0, (arm * .97) ** 2 - gap * gap));
    const slack = Math.max(0, reach - (s.top - actor.y) / k) * k, thigh = far(J["shin_" + trail]);
    const caught = Math.min(.42 * s.scale, hang && !hang.pulling ? slack : body.mantleSunk ?? slack) * ease(s.age / .1);
    if (hang && !hang.pulling) body.mantleSunk = caught;
    let y = actor.y - mix(caught, Math.max(0, hip - thigh - .08) * k, up);

    const swing = Math.exp(-s.age * 5) * Math.sin(s.age * 15) * .4 * (1 - up);
    const ankle = (S) => J["thigh_" + S].position.y + J["shin_" + S].position.y + (J["foot_" + S] ? J["foot_" + S].position.y : 0);
    // The lead foot: from under the body onto the slab, then ahead of the pilot.
    const ground = s.stand ? actor.y : s.top, foot = J["foot_" + lead];
    let sole, thighLead = -.35 + swing - .3 * up, shinLead = .7 + .7 * up;
    // It starts when the hips come up to the slab: first up outside of it, and only then over the lip.
    const step = Math.max(0, Math.min(1, ((y - s.top) / k + hip - .03) / (thigh + .05)));
    if (foot && step) {
      const n = J["shin_" + lead].position, q = foot.position, b0 = thighLead + shinLead, h = J["thigh_" + lead].position.y;
      const y0 = n.y * Math.cos(thighLead) - n.z * Math.sin(thighLead) + q.y * Math.cos(b0) - q.z * Math.sin(b0), z0 = n.y * Math.sin(thighLead) + n.z * Math.cos(thighLead) + q.y * Math.sin(b0) + q.z * Math.cos(b0);
      const at = mix(Math.min(gap + .2, .34), .24, over), rise = (ground - y) / k + ankle(lead) - h + .07 * (1 - over);
      [thighLead, shinLead] = links(J["shin_" + lead], foot, mix(y0, rise, ease(step / .6)), mix(z0, at, ease((step - .5) / .5)), 1);
    }
    sole = mix(.35, -(thighLead + shinLead), ease(step));
    // A short leg folds almost at once: no joint of it turns faster than a quick kick.
    if (last && last.leg && last.dir === s.dir) { const most = 30 * seconds, near = (a, b) => b + Math.max(-most, Math.min(most, a - b)); thighLead = near(thighLead, last.leg[0]); shinLead = near(shinLead, last.leg[1]); sole = near(sole, last.leg[2]); }
    s.leg = [thighLead, shinLead, sole];
    put("thigh_" + lead, thighLead); put("shin_" + lead, shinLead); put("foot_" + lead, sole);
    put("thigh_" + trail, mix(-.1 + swing * .7, .06, up)); put("shin_" + trail, mix(.4, 1.55, up)); put("foot_" + trail, mix(.35, 1, up));

    // From the kneeling on, the lowest of the soles and knees stands on the slab: nothing sinks into it or floats.
    if (over) {
      let low = 9;
      for (const S of ["R", "L"]) {
        const h = J["thigh_" + S], n = J["shin_" + S], f = J["foot_" + S], a = h.rotation.x, b = a + n.rotation.x;
        const knee = h.position.y + n.position.y * Math.cos(a) - n.position.z * Math.sin(a);
        low = Math.min(low, knee - .08, f ? knee + f.position.y * Math.cos(b) - f.position.z * Math.sin(b) - ankle(S) * Math.max(.45, Math.cos(b + f.rotation.x)) : 9);
      }
      y = mix(y, ground - low * k, over);
    }

    // The hands: on the lip while the arms reach it, then pressed down beside the lead knee.
    const push = ease((t - .34) / .4);
    for (const S of ["R", "L"]) {
      const a = J["upper_arm_" + S], e = J["forearm_" + S], h = J["hand_" + S]; if (!e || !h) continue;
      const ly = (s.top - y) / k, [p, q] = links(e, h, mix(ly, ly + .3 * over, push) - a.position.y, mix(gap, .3, push) - a.position.z, -1);
      put("upper_arm_" + S, p); put("forearm_" + S, q);
      // The palm lies on the slab, the fingers ahead.
      h.rotation.x = (-1.4 - p - q) * ease(s.age / .1) * (1 - stood);
    }
    return { y, stand: stood };
  }

  /* Two bones from the shoulder to the hand; the elbow bends to the side of `bend` (+1 / -1).
     Out of reach the arm is straight and the hand falls short: an arm never stretches. */
  function crewArmBones(shoulder, hand, upper, fore, bend) {
    const dx = hand.x - shoulder.x, dy = hand.y - shoulder.y;
    const reach = Math.max(Math.abs(upper - fore) + .001, Math.min(upper + fore - .001, Math.hypot(dx, dy)));
    const line = Math.atan2(dy, dx);
    const open = Math.acos(Math.max(-1, Math.min(1, (upper * upper + reach * reach - fore * fore) / (2 * upper * reach))));
    const a = line + open * bend;
    const elbow = { x: shoulder.x + Math.cos(a) * upper, y: shoulder.y + Math.sin(a) * upper };
    const wrist = { x: shoulder.x + Math.cos(line) * reach, y: shoulder.y + Math.sin(line) * reach };
    // Sprite angles: a limb hangs down at 0.
    const angle = (from, to) => Math.atan2(to.x - from.x, from.y - to.y);
    return { elbow: elbow, hand: wrist, upperAngle: angle(shoulder, elbow), foreAngle: angle(elbow, wrist) };
  }

  // Grey shapes tinted with the Crew's own sleeve: most art has no separate arm to move.
  const mantleArt = {};
  function mantleTexture(THREE, kind, linear) {
    const key = linear ? kind + ":linear" : kind;
    if (mantleArt[key]) return mantleArt[key];
    const canvas = document.createElement("canvas"); canvas.width = 32; canvas.height = 96;
    const ctx = canvas.getContext("2d");
    const shade = ctx.createLinearGradient(0, 0, 32, 0);
    shade.addColorStop(0, "#6f6f6f"); shade.addColorStop(.4, "#ffffff"); shade.addColorStop(1, "#5c5c5c");
    ctx.lineWidth = 1; ctx.strokeStyle = "#3a3a3a"; ctx.fillStyle = shade;
    const shape = (draw) => { ctx.beginPath(); draw(); ctx.closePath(); ctx.fill(); ctx.stroke(); };
    if (kind === "upper") shape(() => { ctx.arc(16, 15, 13, Math.PI, 0); ctx.lineTo(26, 84); ctx.arc(16, 84, 10, 0, Math.PI); });
    else {
      shape(() => { ctx.arc(16, 12, 10, Math.PI, 0); ctx.lineTo(24, 72); ctx.lineTo(8, 72); });
      ctx.fillStyle = "#c4c4c4"; shape(() => ctx.rect(6, 66, 20, 7));
      ctx.fillStyle = shade; shape(() => ctx.ellipse(16, 83, 12, 11, 0, 0, Math.PI * 2));
      ctx.beginPath(); [11, 16, 21].forEach((x) => { ctx.moveTo(x, 84); ctx.lineTo(x, 92); }); ctx.stroke();
    }
    const art = prepareCrewTexture(THREE, new THREE.CanvasTexture(canvas));
    if (linear) art.encoding = 3000;   // THREE.LinearEncoding
    return (mantleArt[key] = art);
  }
  // The mean colour of the outer edge between the shoulder and the hip: that is the sleeve.
  function mantleTint(parts, cut) {
    if (parts.mantleTint) return parts.mantleTint;
    let r = 0, g = 0, b = 0, n = 0;
    try {
      const w = parts.image.width, h = parts.image.height, y0 = Math.round((cut.headBottom + .08) * h), y1 = Math.round(cut.hip * h);
      const px = canvasContext(parts.image).getImageData(0, y0, w, Math.max(1, y1 - y0)).data;
      for (let y = 0; y < y1 - y0; y += 2) for (const step of [1, -1]) {
        let x = step > 0 ? 0 : w - 1;
        while (x >= 0 && x < w && px[(y * w + x) * 4 + 3] < 200) x += step;
        for (let k = 3; k < w * .1; k += 1) {
          const i = (y * w + x + step * k) * 4;
          if (px[i + 3] > 200) { r += px[i]; g += px[i + 1]; b += px[i + 2]; n += 1; }
        }
      }
    } catch (e) { n = 0; }
    if (!n) return (parts.mantleTint = "rgb(150,164,176)");
    // Never so dark that the arm is lost on the body it is drawn over.
    const lift = Math.max(1.1, 84 / Math.max(1, r / n, g / n, b / n));
    return (parts.mantleTint = "rgb(" + [r, g, b].map((v) => Math.min(255, Math.round(v / n * lift))).join(",") + ")");
  }

  // Two drawn arms (upper, fore, upper, fore) in the limb list, made once.
  function crewSleeves(THREE, sprite, legs) {
    const arms = legs.filter((limb) => limb.userData && limb.userData.bcmMantle);
    while (arms.length < 4) {
      const limb = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: .035 }));
      limb.userData.bcmMantle = arms.length % 2 ? "fore" : "upper";
      limb.renderOrder = Math.max(Number(sprite.renderOrder) || 0, Number(legs[0].renderOrder) || 0) + (arms.length < 2 ? 3 : 2);
      if (sprite.material && sprite.material.depthTest === false) limb.material.depthTest = false;
      const parent = legs[0].parent || sprite.parent;
      if (parent) parent.add(limb);
      legs.push(limb); arms.push(limb);
    }
    return arms;
  }

  /* IDEA-157, step 5 — a work of the hold: the Crew sits, leans and reaches with a hand that bends at the elbow.
     work: { sit 0…1 (the body sinks, the shins stay on the floor), lean (radians, to the facing side),
     hand, hand2: { x (metres ahead of the figure), y (metres over feetY) } }. Returns where the first hand really is. */
  const SIT_DROP = .2;
  function applyCrewWork(THREE, sprite, legs, parts, layout, own, work, at, species) {
    const arms = crewSleeves(THREE, sprite, legs), dir = at.dir, height = at.height;
    const rig = window.BCMCrewRig, cut = rig ? rig.rigProfile(species).cut : { headBottom: .15, hip: .48 };
    const tint = mantleTint(parts, cut), upper = height * .19, fore = height * .23;
    let reached = null;
    [work.hand, work.hand2].forEach((goal, i) => {
      const pair = [arms[i * 2], arms[i * 2 + 1]];
      if (!goal) { pair.forEach((limb) => { limb.visible = false; }); return; }
      const shoulder = crewFigureJointPoint(dir * (i ? -.13 : .15) * at.width, height * (1 - cut.headBottom - .075), at.rotation);
      shoulder.y += at.feetY - at.drop;
      const bones = crewArmBones(shoulder, { x: dir * goal.x, y: at.floorY + goal.y }, upper, fore, -dir);
      // The painted arm of that side is put away while the drawn one works.
      const side = layout && layout.arms ? layout.arms.findIndex((arm) => arm && arm.x * dir * (i ? -1 : 1) > 0) : -1;
      if (side >= 0 && own[2 + side]) own[2 + side].visible = false;
      [[pair[0], shoulder, bones.upperAngle, "upper", height * .075, upper * 1.12], [pair[1], bones.elbow, bones.foreAngle, "fore", height * .07, fore]].forEach(([limb, from, angle, kind, w, h]) => {
        const texture = mantleTexture(THREE, kind, at.linear);
        if (limb.material.map !== texture) { limb.material.map = texture; limb.material.needsUpdate = true; }
        limb.material.color.setStyle(tint);
        // A level without an sRGB output (the hold) takes the colour as it is, like the figure itself.
        if (!at.linear && limb.material.color.convertSRGBToLinear) limb.material.color.convertSRGBToLinear();
        limb.material.color.multiplyScalar(i ? .62 : 1);
        const p = at.place(from.x, from.y);
        limb.center.set(.5, 1); limb.position.set(p.x, p.y, p.z); limb.scale.set(w, h, 1);
        limb.material.rotation = angle; limb.visible = sprite.visible !== false;
      });
      if (!i) reached = bones.hand;
    });
    return reached;
  }

  /* Draws the arms and knees of a pull-up over the assembled figure. at: the figure's frame
     { width, height, feetY, rotation, place }. The extra limbs join `legs`, so a level that
     hides or removes the legs takes them too. */
  function applyCrewMantle(THREE, sprite, legs, parts, layout, pose, move, at, species, own) {
    const m = pose.mantle, dir = m.dir, k = m.scale;
    const arms = crewSleeves(THREE, sprite, legs);
    if (layout && layout.shins) {
      const lead = (layout.shins[1].x - layout.shins[0].x) * dir > 0 ? 1 : 0;
      [0, 1].forEach((i) => {
        const shin = own[i], part = layout.shins[i], to = i === lead ? move.lead : move.trail;
        const joint = crewFigureJointPoint(part.x * at.width, part.top * at.height, at.rotation);
        const p = at.place(joint.x + dir * (to.forward || 0) * k, at.feetY + joint.y + (to.lift || 0) * k);
        shin.position.set(p.x, p.y, p.z);
        shin.material.rotation = -dir * to.back;
      });
    }
    const rig = window.BCMCrewRig, cut = rig ? rig.rigProfile(species).cut : { headBottom: .15, hip: .48, knee: .73 };
    const height = at.height, tint = mantleTint(parts, cut), origin = at.place(0, at.feetY), grip = pose.grip;
    const along = Number.isFinite(origin.along) ? origin.along : origin.x;
    // The Crew's own forearm where the art has one; the other arm borrows it. Else a drawn sleeve and fist.
    const cutArm = parts.arms && layout && layout.arms ? (parts.arms[0] ? 0 : 1) : -1;
    const armArt = cutArm >= 0 ? layout.arms[cutArm] : null;
    const upper = height * .19, fore = armArt ? armArt.height * height : height * .23;
    [0, 1].forEach((i) => {
      const shoulder = crewFigureJointPoint(dir * (i ? .1 : -.06) * at.width, height * (1 - cut.headBottom - .075), at.rotation);
      shoulder.y += at.feetY;
      // On the lip while climbing, then beside the knee, then down at the hip.
      const knee = { x: dir * (.34 + i * .1) * k, y: at.slabY };
      const lip = grip ? { x: grip.edgeX - along + dir * (.05 + i * .13) * k, y: grip.top } : knee;
      const hip = { x: dir * (i ? .16 : -.12) * k, y: at.feetY + height * (1 - cut.hip) - .04 * k };
      const mix = (a, b, t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
      const bones = crewArmBones(shoulder, mix(mix(lip, knee, move.over), hip, move.off), upper, fore, -dir);
      const put = (limb, from, angle, texture, w, h, pivotX) => {
        if (limb.material.map !== texture) { limb.material.map = texture; limb.material.needsUpdate = true; }
        // The far arm is a shade darker, so the two do not merge.
        limb.material.color.setStyle(pivotX === undefined ? tint : "#ffffff");
        if (limb.material.color.convertSRGBToLinear) limb.material.color.convertSRGBToLinear();
        limb.material.color.multiplyScalar(i ? .62 : 1);
        const p = at.place(from.x, from.y);
        limb.center.set(pivotX === undefined ? .5 : pivotX, 1); limb.position.set(p.x, p.y, p.z); limb.scale.set(w, h, 1);
        limb.material.rotation = angle; limb.visible = sprite.visible !== false;
      };
      put(arms[i * 2], shoulder, bones.upperAngle, mantleTexture(THREE, "upper"), height * .075, upper * 1.12);
      if (armArt) put(arms[i * 2 + 1], bones.elbow, bones.foreAngle, parts.arms[cutArm].texture, armArt.width * at.width, fore, armArt.pivotX);
      else put(arms[i * 2 + 1], bones.elbow, bones.foreAngle, mantleTexture(THREE, "fore"), height * .07, fore);
    });
    own.slice(2).forEach((arm) => { arm.visible = false; });
  }

  function applyCrewFigure(THREE, sprite, legs, actor, dt, opts) {
    if (!sprite || !actor) return null;
    const o = opts || {};
    const data = sprite.userData || (sprite.userData = {});
    const pose = o.pose || crewSpritePose(actor, dt, data);
    data.bcmLastPose = pose;
    const texture = o.texture || (sprite.material && sprite.material.map);
    const profile = actor.profile || readCrewProfile(actor.crew || actor);
    const parts = texture ? crewLegParts(THREE, texture, profile.species) : null;
    const body = parts && parts.bodyTexture ? parts.bodyTexture : texture;
    if (sprite.material && body && sprite.material.map !== body) {
      sprite.material.map = body;
      sprite.material.needsUpdate = true;
    }
    mirrorMap(sprite.material && sprite.material.map, pose.face);
    const size = crewSize(profile.species);
    const height = (Number(o.height) || 1.8) * size;
    const image = texture && texture.image;
    const aspect = image ? Number(image.width || 1) / Math.max(1, Number(image.height || 1)) : 0.6;
    const width = Math.max((o.minWidth || 0.55) * size, Math.min((o.maxWidth || 1.75) * size, height * aspect));
    const pad = Number(texture && texture.userData && texture.userData.bcmCutoutFeetPadRatio || 0);
    // The stand-in figure of a guest without a Crew has no cut parts, but it has hands too.
    const pieces = parts || (pose.mantle && image ? data.bcmPlainParts && data.bcmPlainParts.image === image ? data.bcmPlainParts : (data.bcmPlainParts = { image: image }) : null);
    const move = pose.mantle && pieces && legs && legs.length >= 2 && THREE && THREE.SpriteMaterial ? crewMantlePose(pose.mantle, !!pieces.splittable) : null;
    const scaleX = move ? 2 - move.squash : pose.scaleX, scaleY = move ? move.squash : pose.scaleY;
    const feetY = (Number(o.feetY) || 0) - pad * height + (move ? -move.drop * pose.mantle.scale : pose.bob);
    const place = typeof o.place === "function" ? o.place : function (along, y) { return { x: along, y: y, z: 0 }; };
    sprite.center.set(0.5, 0);
    // A work of the hold (applyCrewWork). Art whose legs are one piece cannot fold them: it only gets shorter.
    const work = !move && actor.work && parts && legs && legs.length >= 2 ? actor.work : null;
    const sit = work ? Math.max(0, Math.min(1, Number(work.sit) || 0)) : 0;
    const drop = parts && parts.splittable ? SIT_DROP * sit * height : 0;
    const at = place(0, feetY - drop);
    sprite.position.set(at.x, at.y, at.z);
    sprite.scale.set(width * scaleX, height * scaleY * (sit && !drop ? 1 - SIT_DROP * sit : 1), 1);
    // Side views roll with the pose; Tower passes a smaller roll that follows the mirror.
    const bodyRotation=move?-pose.mantle.dir*move.lean:(Number(pose.rotation)||0)*(o.rotationScale===undefined?1:pose.face*o.rotationScale)-(work?pose.face*(Number(work.lean)||0):0);
    if (sprite.material) sprite.material.rotation=bodyRotation;
    const layout = crewFigureLayout(parts, pose);
    // Forearms join the figure's limb list as [2] and [3], so a level that hides or
    // disposes "the legs" handles them too. They draw over the body.
    const own = (legs || []).filter((limb) => !(limb.userData && limb.userData.bcmMantle));
    if (legs && own.length === 2 && layout && layout.arms && THREE && THREE.Sprite && THREE.SpriteMaterial) {
      const parent = legs[0].parent || sprite.parent;
      [0, 1].forEach(function () {
        const arm = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthWrite: false, alphaTest: 0.035 }));
        arm.visible = false;
        arm.center.set(0.5, 1);
        arm.renderOrder = Math.max(Number(sprite.renderOrder) || 0, Number(legs[0].renderOrder) || 0) + 1;
        if(sprite.material?.depthTest===false)arm.material.depthTest=false;
        if (parent && parent.add) parent.add(arm);
        legs.splice(own.length, 0, arm);
        own.push(arm);
      });
    }
    // A held weapon: the forearm on the facing side points ahead, the other one reaches across to it.
    // A mantle or a one-sided pose has no separate forearm there: the entry is null.
    const both = layout && layout.arms && layout.arms[0] && layout.arms[1];
    const aim = actor.holding && layout && layout.arms ? (Number(actor.facing) < 0 ? -1 : 1) : 0;
    const lead = !aim ? -1 : both ? ((both === layout.arms[1] && (layout.arms[0].x - both.x) * aim >= 0) ? 0 : 1) : layout.arms[0] ? 0 : 1;
    const held = aim ? crewHeldWeaponPose(actor.beamCombat) : null;
    // Metres the arms went back with the gun; 0 when this art has no separate arm to move.
    data.bcmHeldBack = held && layout.arms[lead] ? held.back * height : 0;
    if (legs && legs.length > own.length) legs.forEach((limb) => { if (limb.userData && limb.userData.bcmMantle) limb.visible = false; });
    own.forEach(function (limb, i) {
      const isArm = i >= 2;
      const k = i % 2;
      const part = layout && (isArm ? layout.arms && layout.arms[k] : layout.shins && layout.shins[k]);
      limb.visible = !!part && sprite.visible !== false;
      if (!part) return;
      const map = isArm ? parts.arms[k].texture : parts.shinTextures[k];
      if (limb.material.map !== map) {
        limb.material.map = map;
        limb.material.needsUpdate = true;
      }
      mirrorMap(limb.material.map, layout.mirror);
      const along = part.x * width * scaleX;
      const roll=isArm?bodyRotation:bodyRotation*(1-sit);
      const joint=crewFigureJointPoint(along,part.top*height*scaleY,roll);
      const p = place(joint.x-(isArm ? aim*data.bcmHeldBack : 0),feetY+joint.y-(isArm?drop:0));
      limb.position.set(p.x, p.y, p.z);
      const limbHeight = part.height * height * scaleY;
      limb.scale.set(part.width * width * scaleX, limbHeight, 1);
      // At a wall the hand that does not hold the gun lets go of it.
      const balancing = isArm && k !== lead && pose.state === "wall-slide";
      limb.material.rotation = balancing ? part.rotation+bodyRotation : isArm && aim ? aim * (k === lead ? 1.3 : 1.05 * held.support) : part.rotation+roll;
      if (isArm && limb.center) limb.center.set(part.pivotX, 1);
    });
    // A round wall (Tower) measures the edge along the wall and returns that coordinate as place().along.
    if (move) applyCrewMantle(THREE, sprite, legs, pieces, layout, pose, move, { width: width * scaleX, height: height * scaleY,
      feetY: feetY, slabY: Number(o.feetY) || 0, rotation: bodyRotation, place: place }, profile.species, own);
    data.bcmWorkHand = work ? applyCrewWork(THREE, sprite, legs, parts, layout, own, work, { width: width, height: height, feetY: feetY, floorY: Number(o.floorY === undefined ? o.feetY : o.floorY) || 0,
      drop: drop, rotation: bodyRotation, dir: pose.face, linear: texture.encoding === 3000, place: place }, profile.species) : null;
    return pose;
  }

  /* ---------------------------------------------------------------------------
     Crew cutout — the only place that removes the NFT card background.
     Levels (Tower, Ring, Hull Dive) ask for a texture and only display it.
     Order: browser cache → image (official alpha PNG first) → ISNet matte →
     speck prune → crop with feet padding. Each source image is cut once per
     page; every level gets its own Texture over the same finished canvas.
     ------------------------------------------------------------------------- */
  const CUTOUT_CACHE = "bcm-tower-crew-cutouts-v8";
  const CUTOUT_MAX_SIDE = 512;
  const cutouts = new Map();
  let segmenterPromise = null;

  function officialCrewCutoutUrl(url) {
    const text = String(url || "");
    const full = text.match(/^(https?:\/\/cdn\.staratlas\.com\/crew\/v1\/)(\d+)_full\.(?:jpe?g|png|webp)(?:\?.*)?$/i);
    if (full) return full[1] + full[2] + ".png";
    const bare = text.match(/^https?:\/\/cdn\.staratlas\.com\/crew\/v1\/\d+\.png(?:\?.*)?$/i);
    return bare ? text : "";
  }

  // The default Crew (IDEA-160): real NFTs in assets/crew-roster.json with light local cutouts in assets/crew-cut.
  // A picture of anybody else's Crew is not in index.json and goes the usual way.
  let bundledList = null;
  let defaultList = null;
  let defaultRows = null;
  let defaultAboard = null;
  function rosterUrl() {
    return String((window.BCMMiniSimConfig && window.BCMMiniSimConfig.crewRosterUrl) || "");
  }
  function bundledBase() {
    const url = rosterUrl();
    return /crew-roster\.json/.test(url) ? url.replace(/crew-roster\.json.*$/, "crew-cut/") : "";
  }
  async function bundledCutoutUrl(url) {
    const number = (String(url || "").match(/^https?:\/\/cdn\.staratlas\.com\/crew\/v1\/(\d+)(?:_full)?\.(?:jpe?g|png|webp)(?:\?.*)?$/i) || [])[1];
    const base = number && bundledBase();
    if (!base || typeof fetch !== "function") return "";
    if (!bundledList) {
      const version = (rosterUrl().match(/\?.*$/) || [""])[0];
      bundledList = fetch(base + "index.json" + version).then((r) => (r.ok ? r.json() : [])).then((rows) => new Set(rows.map(String))).catch(() => { bundledList = null; return new Set(); });
    }
    return (await bundledList).has(number) ? base + number + ".webp" : "";
  }
  // The same people for every game that starts without a chosen Crew.
  function defaultCrew() {
    if (!defaultList) {
      const url = rosterUrl();
      defaultList = (url ? fetch(url, { credentials: "same-origin" }).then((r) => (r.ok ? r.json() : [])) : Promise.resolve([]))
        .then((rows) => (defaultRows = Array.isArray(rows) ? rows : [])).catch(() => { defaultList = null; return []; });
    }
    return defaultList;
  }
  // Who sits where on this ship: the crew chosen before the flight, else the default Crew seat by seat, with the same names,
  // abilities and characters everywhere (IDEA-160, D4). null while the default list is still on its way.
  function crewAboard(shipId) {
    const chosen = window.BCMMiniCrewSelection;
    if (chosen && chosen.shipId === shipId && Array.isArray(chosen.players)) return chosen;
    if (!defaultRows) { defaultCrew(); return null; }
    if (!defaultAboard || defaultAboard.shipId !== shipId) defaultAboard = { source: "default", shipId, players: defaultRows.map((crew, seat) => Object.assign({}, crew, { shipSeat: seat })) };
    return defaultAboard;
  }

  /* ---------------------------------------------------------------------------
     The Crew in 3D — one door for every view (owner 26–27.12.2026, IDEA-160: "the player gets their own people").
     Any Crew NFT of any wallet becomes a figure by the same rule: its official transparent card, its race, its body, its suit.
     No list of people, no names. crewSolid(crew) → the figure as plain numbers; crewSolidModel(THREE, figure) → a model
     whose joints are named like those of the old race models (thigh_L, shin_L … hand_R, head, torso, skirt).
     The figure is built once in a worker (crew-solid.js) and then kept in the player's browser.
     A Crew without such a card is refused: the view keeps the model of the race.
     ------------------------------------------------------------------------- */
  // Raise it whenever crew-solid.js builds something else than before: the kept figures are then built anew.
  const SOLID_LOOK = 2;
  const SOLID_KEEP = 160;
  const solids = new Map();
  const solidJobs = [];
  let solidWorker = null, solidBusy = null, solidCount = 0, solidBase = null;

  /** What a figure is made of. crew: a row of the wallet, of the roster or of a game's selection. */
  function crewSolidSource(crew) {
    const raw = crew && crew.raw && typeof crew.raw === "object" ? crew.raw : null;
    const rows = [crew && crew.traits, raw && raw.traits, crew && crew.attributes].find((list) => Array.isArray(list) && list.length) || [];
    const trait = (name) => { const hit = rows.find((row) => row && String(row.trait || row.trait_type || "").toLowerCase() === name); return hit && hit.value !== undefined && hit.value !== null ? String(hit.value) : ""; };
    const image = crewImageUrl(crew) || crewImageUrl(raw), number = (image.match(/\/crew\/v1\/(\d+)(?:_full)?\.(?:jpe?g|png|webp)(?:[?#].*)?$/i) || [])[1] || "";
    return { number, species: readCrewProfile(crew).species || trait("species"), sex: String((crew && (crew.sex || crew.gender)) || trait("sex") || ""), suit: trait("suit") || trait("body") };
  }
  function solidStore(mode, act) {
    return new Promise((resolve) => {
      try {
        const open = window.indexedDB.open("bcm-crew-solid", 1);
        open.onupgradeneeded = () => open.result.createObjectStore("figures");
        open.onerror = () => resolve(null);
        open.onsuccess = () => {
          const db = open.result, done = (value) => { db.close(); resolve(value); };
          try { const deal = db.transaction("figures", mode); let answer = null; act(deal.objectStore("figures"), (value) => { answer = value; }); deal.oncomplete = () => done(answer); deal.onerror = deal.onabort = () => done(null); } catch (_error) { done(null); }
        };
      } catch (_error) { resolve(null); }
    });
  }
  async function readSolid(key) {
    const kept = await solidStore("readwrite", (store, answer) => { const ask = store.get(key); ask.onsuccess = () => { const row = ask.result; if (!row) return; answer(row); row.used = Date.now(); store.put(row, key); }; });
    if (!kept || !kept.figure || !kept.skin) return null;
    try { return Object.assign({}, kept.figure, { image: await blobCanvas(kept.skin) }); } catch (_error) { return null; }
  }
  async function keepSolid(key, figure) {
    const skin = await new Promise((resolve) => figure.image.toBlob(resolve, "image/webp", 0.9));
    if (!skin) return;
    const row = { used: Date.now(), skin, figure: { kind: figure.kind, height: figure.height, turn: figure.turn, parts: figure.parts } };
    await solidStore("readwrite", (store) => {
      store.put(row, key);
      // Old looks go, then whoever has not been seen for the longest time.
      const seen = []; store.openCursor().onsuccess = (event) => { const at = event.target.result; if (at) { if (!String(at.key).startsWith(SOLID_LOOK + ":")) at.delete(); else seen.push([at.value.used, at.key]); at.continue(); return; } seen.sort((a, b) => a[0] - b[0]).slice(0, Math.max(0, seen.length - SOLID_KEEP)).forEach((old) => store.delete(old[1])); };
    });
  }
  async function blobCanvas(blob) {
    const url = URL.createObjectURL(blob);
    try { const image = await loadImage(url), canvas = document.createElement("canvas"); canvas.width = image.naturalWidth || image.width; canvas.height = image.naturalHeight || image.height; canvasContext(canvas).drawImage(image, 0, 0); return canvas; } finally { URL.revokeObjectURL(url); }
  }
  /** The whole card, not cropped: the joints are measured on it. The small local copy is enough from afar. */
  async function solidCard(source, lite) {
    const official = "https://cdn.staratlas.com/crew/v1/" + source.number + ".png", local = await bundledCutoutUrl(official);
    for (const url of (lite ? [local, official] : [official, local]).filter(Boolean)) {
      try {
        const image = await loadImage(url), w = image.naturalWidth || image.width, h = image.naturalHeight || image.height;
        if (!(w > 200) || Math.abs(w / h - 0.8) > 0.01) continue;
        const scale = Math.min(1, 960 / h), canvas = document.createElement("canvas");
        canvas.width = Math.round(w * scale); canvas.height = Math.round(h * scale);
        const ctx = canvasContext(canvas); ctx.imageSmoothingQuality = "high"; ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);
        if (crewImageHasCutoutAlpha(frame.data)) return frame;
      } catch (_error) { /* try the next copy */ }
    }
    throw new Error("Crew has no transparent card");
  }
  function solidEngine() {
    if (solidWorker) return solidWorker;
    const base = rosterUrl();
    if (!/crew-roster\.json/.test(base) || typeof Worker !== "function") throw new Error("No worker for Crew figures");
    const url = new URL(base.replace(/crew-roster\.json/, "js/crew-solid.js"), window.location.href);
    // A worker must come from the page's own site; plugin files on another host go through a small one.
    if (url.origin === window.location.origin) solidWorker = new Worker(url.href);
    else { solidBase = URL.createObjectURL(new Blob(["importScripts(" + JSON.stringify(url.href) + ")"], { type: "text/javascript" })); solidWorker = new Worker(solidBase); }
    const end = (error, figure) => { const job = solidBusy; solidBusy = null; if (job) { clearTimeout(job.timer); if (error) job.reject(error); else job.resolve(figure); } nextSolid(); };
    const broken = () => { if (solidWorker) solidWorker.terminate(); solidWorker = null; if (solidBase) URL.revokeObjectURL(solidBase); solidBase = null; end(new Error("Crew figure worker failed")); };
    solidWorker.onmessage = (event) => { if (!solidBusy || event.data.id !== solidBusy.id) return; if (event.data.error) end(new Error(event.data.error)); else end(null, event.data.figure); };
    solidWorker.onerror = broken; solidWorker.bcmBroken = broken;
    return solidWorker;
  }
  // One at a time: a weak computer must go on playing meanwhile. Whoever stands close by goes first.
  function nextSolid() {
    if (solidBusy || !solidJobs.length) return;
    const near = solidJobs.findIndex((job) => job.priority || !job.lite), job = solidJobs.splice(Math.max(0, near), 1)[0];
    solidBusy = job;
    // The next card comes down while this figure is being built.
    const card = (one) => { if (!one.card) { one.card = solidCard(one.source, one.lite); one.card.catch(() => {}); } return one.card; };
    const ready = card(job); if (solidJobs[0]) card(solidJobs[0]);
    ready.then((frame) => {
      const engine = solidEngine();
      job.timer = setTimeout(() => engine.bcmBroken(), 60000);
      engine.postMessage({ id: job.id, pixels: frame.data, width: frame.width, height: frame.height, species: job.source.species, sex: job.source.sex, suit: job.source.suit, lite: job.lite }, [frame.data.buffer]);
    }).catch((error) => { if (solidBusy === job) solidBusy = null; job.reject(error); nextSolid(); });
  }
  async function makeSolid(key, source, lite, priority) {
    const kept = await readSolid(key);
    if (kept) return kept;
    const made = await new Promise((resolve, reject) => { solidJobs.push({ id: ++solidCount, source, lite, priority, resolve, reject }); nextSolid(); });
    const image = document.createElement("canvas"); image.width = made.atlas.width; image.height = made.atlas.height;
    canvasContext(image).putImageData(new ImageData(made.atlas.data, image.width, image.height), 0, 0);
    const figure = { kind: made.kind, height: made.height, turn: made.turn, parts: made.parts, image };
    keepSolid(key, figure).catch(() => {});
    return figure;
  }
  /** crew → Promise of its figure. options.lite: for a crowd or a small picture. */
  function crewSolid(crew, options) {
    const source = crewSolidSource(crew), lite = !!(options && options.lite);
    if (!source.number || !source.species) return Promise.reject(new Error("Not a Crew NFT card"));
    const key = [SOLID_LOOK, source.number, lite ? "lite" : "full"].join(":");
    if (!solids.has(key)) {
      const job = makeSolid(key, source, lite, !!options?.priority);
      solids.set(key, job);
      job.catch(() => { if (solids.get(key) === job) solids.delete(key); });
    }
    if (options?.priority) {
      const waiting = solidJobs.find(job => job.source.number === source.number && job.lite === lite);
      if (waiting) waiting.priority = true;
    }
    return solids.get(key);
  }
  /** The player has chosen these people: build them quietly now, so that they are ready when a view opens. */
  function prepareCrewSolids(people, options) {
    return Promise.all((Array.isArray(people) ? people : []).filter(Boolean).map((crew) => crewSolid(crew, options || { lite: true }).then(() => true, () => false)));
  }
  // The open deck of the Calico shows the whole Crew at once: its people are begun as soon as the player has settled on them.
  let prepareSoon = 0;
  if (window.addEventListener) window.addEventListener("bcm:minicrew-selection-changed", (event) => {
    clearTimeout(prepareSoon);
    if (/calico/i.test(String(event.detail && event.detail.shipId || ""))) prepareSoon = setTimeout(() => prepareCrewSolids(event.detail.players), 5000);
  });
  /** A model of its own: whoever asked for it frees it with disposeCrewSolid(). Faces +z, the soles at y = 0, 1.8 high. */
  function crewSolidModel(THREE, figure) {
    const root = new THREE.Group(), nodes = {}, map = new THREE.CanvasTexture(figure.image);
    if ("colorSpace" in map) map.colorSpace = "srgb"; else map.encoding = 3001;
    map.anisotropy = 4;
    // The light is painted into the picture already: half of it shines by itself, half answers to the lamps.
    const material = new THREE.MeshStandardMaterial({ map, emissiveMap: map, emissive: 0xffffff, emissiveIntensity: 0.5, roughness: 0.82, metalness: 0 });
    figure.parts.forEach((part) => {
      const geometry = new THREE.BufferGeometry();
      // The cloth of a skirt moves: its corners belong to this model alone.
      geometry.setAttribute("position", new THREE.BufferAttribute(part.hang ? part.position.slice() : part.position, 3));
      geometry.setAttribute("normal", new THREE.BufferAttribute(part.hang ? part.normal.slice() : part.normal, 3));
      geometry.setAttribute("uv", new THREE.BufferAttribute(part.uv, 2));
      geometry.setIndex(new THREE.BufferAttribute(part.index, 1));
      const mesh = new THREE.Mesh(geometry, material); mesh.name = part.name; nodes[part.name] = { mesh, part };
    });
    Object.keys(nodes).forEach((name) => {
      const own = nodes[name], up = own.part.parent && nodes[own.part.parent], from = up ? up.part.pivot : [0, 0, 0];
      own.mesh.position.set(own.part.pivot[0] - from[0], own.part.pivot[1] - from[1], own.part.pivot[2] - from[2]);
      (up ? up.mesh : root).add(own.mesh);
    });
    // On the card the face is turned aside; a living person looks ahead.
    if (nodes.head) nodes.head.mesh.rotation.y = -figure.turn;
    root.userData.bcmCrewSolid = { material, map, skirt: nodes.skirt || null, thighs: [nodes.thigh_R, nodes.thigh_L].map((q) => q && q.mesh), last: [0, 0] };
    return root;
  }
  /** After the joints are set: a skirt goes with the legs. */
  function poseCrewSolid(root) {
    const own = root && root.userData && root.userData.bcmCrewSolid;
    if (!own || !own.skirt || !own.thighs[0] || !own.thighs[1]) return;
    // The islands wrap every joint in a pivot of their own; the angle is then the pivot's.
    const angle = (node) => node.rotation.x + (node.parent && node.parent.name === "bcm_rig_pivot" ? node.parent.rotation.x : 0);
    const right = angle(own.thighs[0]), left = angle(own.thighs[1]);
    if (Math.abs(right - own.last[0]) + Math.abs(left - own.last[1]) < 0.004) return;
    own.last = [right, left];
    const at = own.skirt.mesh.geometry.attributes.position;
    drapeCrewSolid(own.skirt.part, right, left, at.array); at.needsUpdate = true;
  }
  function disposeCrewSolid(root) {
    const own = root && root.userData && root.userData.bcmCrewSolid;
    if (!own) return;
    root.traverse((node) => { if (node.isMesh && node.geometry) node.geometry.dispose(); });
    own.map.dispose(); own.material.dispose(); root.userData.bcmCrewSolid = null;
  }
  // The same as drape() in crew-solid.js, which lives in the worker (a test keeps the two alike).
  /** A skirt or a strip of cloth goes with the legs: right, left are the angles of the thighs (rotation.x, forward is minus).
      The front hangs over the knee that is ahead, the back over the leg that is behind. Writes into out, returns it. */
  function drapeCrewSolid(part, right, left, out = new Float32Array(part.position.length)) {
    const p = part.position, h = part.hang; if (!h) { for (let i = 0; i < p.length; i++) out[i] = p[i]; return out; }
    const ahead = Math.min(right, left), behind = Math.max(right, left), wide = Math.abs(h.legs[1] - h.legs[0]) || 1;
    for (let i = 0; i < p.length; i += 3) {
      const down = h.y - p[i + 1], side = Math.max(0, Math.min(1, (p[i] - h.legs[0]) / (h.legs[1] - h.legs[0] || wide))), own = right + (left - right) * side, front = Math.max(0, Math.min(1, p[i + 2] / .06 + .5));
      const far = own * .55 + (ahead * front + behind * (1 - front)) * .45, t = Math.max(0, Math.min(1, down / h.tall)), a = Math.max(-1.3, Math.min(1, far)) * t * t * (3 - 2 * t), c = Math.cos(a), s2 = Math.sin(a), y = -Math.max(0, down);
      out[i] = p[i]; if (down <= 0) { out[i + 1] = p[i + 1]; out[i + 2] = p[i + 2]; continue; }
      out[i + 1] = h.y + y * c - p[i + 2] * s2; out[i + 2] = y * s2 + p[i + 2] * c;
    }
    return out;
  }

  function crewImageUrl(crewOrUrl) {
    if (typeof crewOrUrl === "string") return crewOrUrl.trim();
    return String((crewOrUrl && crewOrUrl.image) || "").trim();
  }

  function crewImageHasCutoutAlpha(pixels) {
    let samples = 0;
    let clear = 0;
    for (let i = 3; i < pixels.length; i += 16) {
      samples += 1;
      if (pixels[i] < 16) clear += 1;
    }
    return samples > 0 && clear / samples > 0.18;
  }

  function cutoutCacheRequest(url) {
    if (!window.caches || !window.location || !window.location.origin || typeof Request !== "function") return null;
    let hash = 2166136261;
    const input = String(url || "") + "|crew-isnet-v8";
    for (let i = 0; i < input.length; i += 1) {
      hash ^= input.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return new Request(window.location.origin + "/?bcm-crew-cutout=v8-" + (hash >>> 0).toString(36));
  }

  async function readCutoutCache(url) {
    try {
      const request = cutoutCacheRequest(url);
      if (!request) return null;
      const cache = await window.caches.open("bcm-tower-crew-cutouts-v8");
      const response = await cache.match(request);
      return response && response.ok ? await response.blob() : null;
    } catch (_error) {
      return null;
    }
  }

  async function writeCutoutCache(url, canvas) {
    try {
      const request = cutoutCacheRequest(url);
      if (!request || !canvas.toBlob || typeof Response !== "function") return;
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) return;
      const cache = await window.caches.open(CUTOUT_CACHE);
      await cache.put(request, new Response(blob, { headers: { "Content-Type": "image/png" } }));
    } catch (_error) { /* cache is an optimisation; a failed write is not an error */ }
  }

  function loadImage(url) {
    return new Promise((resolve, reject) => {
      const image = new Image();
      image.crossOrigin = "anonymous";
      image.decoding = "async";
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error("Crew image failed to load: " + url));
      image.src = url;
    });
  }

  function canvasContext(canvas) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    if (!ctx) throw new Error("No Crew canvas context");
    return ctx;
  }

  // Transparent rows under the feet, as a share of height. Levels use it to
  // stand the figure on the platform top.
  function measureFeetPad(canvas) {
    const pixels = canvasContext(canvas).getImageData(0, 0, canvas.width, canvas.height).data;
    for (let y = canvas.height - 1; y >= 0; y -= 1) {
      for (let x = 0; x < canvas.width; x += 1) {
        if (pixels[(y * canvas.width + x) * 4 + 3] >= 4) return (canvas.height - 1 - y) / Math.max(1, canvas.height);
      }
    }
    return 0;
  }

  // Crop to the silhouette with a small margin. Returns the feet padding ratio,
  // or -1 when no visible pixel remains.
  function cropCrewCanvas(canvas, ctx, frame) {
    const w = canvas.width;
    const h = canvas.height;
    const pixels = frame.data;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    for (let y = 0; y < h; y += 1) {
      for (let x = 0; x < w; x += 1) {
        // Keep faint anti-aliased pixels at hair, fingers and shoe edges.
        if (pixels[(y * w + x) * 4 + 3] < 4) continue;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
    if (maxX < minX || maxY < minY) return -1;
    const sourceMaxY = maxY;
    const padX = Math.max(4, Math.round(w * 0.025));
    const padTop = Math.max(4, Math.round(h * 0.025));
    const padBottom = Math.max(2, Math.round(h * 0.01));
    minX = Math.max(0, minX - padX);
    minY = Math.max(0, minY - padTop);
    maxX = Math.min(w - 1, maxX + padX);
    maxY = Math.min(h - 1, maxY + padBottom);
    ctx.putImageData(frame, 0, 0);
    const crop = ctx.getImageData(minX, minY, maxX - minX + 1, maxY - minY + 1);
    canvas.width = crop.width;
    canvas.height = crop.height;
    ctx.putImageData(crop, 0, 0);
    return Math.max(0, maxY - sourceMaxY) / Math.max(1, crop.height);
  }

  function pruneCrewMatteSpecks(frame, width, height) {
    const pixels = frame.data;
    const total = width * height;
    const seen = new Uint8Array(total);
    const stack = [];
    const component = [];
    const minComponentPixels = Math.max(4, Math.floor(total * 0.00002));
    // Clear near-transparent model noise while retaining the smooth semitransparent edge band.
    for (let p = 0; p < total; p += 1) {
      if (pixels[p * 4 + 3] < 24) pixels[p * 4 + 3] = 0;
    }
    const visit = (start) => {
      stack.length = 0;
      component.length = 0;
      stack.push(start);
      seen[start] = 1;
      while (stack.length) {
        const p = stack.pop();
        component.push(p);
        const x = p % width;
        const y = Math.floor(p / width);
        const neighbours = [];
        if (x > 0) neighbours.push(p - 1);
        if (x + 1 < width) neighbours.push(p + 1);
        if (y > 0) neighbours.push(p - width);
        if (y + 1 < height) neighbours.push(p + width);
        for (const q of neighbours) {
          if (seen[q]) continue;
          seen[q] = 1;
          if (pixels[q * 4 + 3] >= 64) stack.push(q);
        }
      }
    };
    let largest = 0;
    let largestCount = 0;
    for (let p = 0; p < total; p += 1) {
      if (seen[p] || pixels[p * 4 + 3] < 64) continue;
      visit(p);
      if (component.length > largestCount) {
        largestCount = component.length;
        largest = p;
      }
    }
    seen.fill(0);
    for (let p = 0; p < total; p += 1) {
      if (seen[p] || pixels[p * 4 + 3] < 64) continue;
      visit(p);
      // Keep the largest island unconditionally. Drop only tiny disconnected
      // islands that are characteristic of residual background specks.
      if (component.length >= minComponentPixels || component[0] === largest) continue;
      for (const q of component) pixels[q * 4 + 3] = 0;
    }
  }

  function getSegmenter() {
    // Node tests inject a segmenter; the browser loads ISNet once per page.
    if (typeof window.BCMCrewCoreTestSegmenter === "function") return Promise.resolve(window.BCMCrewCoreTestSegmenter);
    if (!segmenterPromise) {
      segmenterPromise = import("https://esm.sh/@huggingface/transformers@3.8.1?bundle")
        .then((module) => {
          if (module.env) {
            module.env.useBrowserCache = true;
            module.env.allowRemoteModels = true;
          }
          // General-use ISNet suits illustrated/game characters better than
          // portrait-only matting. Quantized weights run once per selected image.
          return module.pipeline("background-removal", "Ko033/isnet-general-use-onnx", { dtype: "q8" });
        })
        .catch((error) => {
          segmenterPromise = null;
          throw error;
        });
    }
    return segmenterPromise;
  }

  async function applyCrewMatte(canvas, ctx, frame) {
    const segmenter = await getSegmenter();
    const output = await segmenter(canvas);
    const results = Array.isArray(output) ? output : [output];
    const picked = results.find((item) => item && item.mask && item.mask.data && item.mask.width && item.mask.height)
      || results.find((item) => item && item.data && item.width && item.height);
    const mask = picked && picked.mask ? picked.mask : picked;
    if (!mask || !mask.data || !mask.width || !mask.height) throw new Error("ISNet returned no Crew matte");
    // Transformers.js background-removal normally returns a complete RGBA cut-out,
    // not a grayscale matte. Then the prediction is in channel 4; reading channel 1
    // would let costume colours decide transparency and clip body parts.
    const channels = Math.max(1, Number(mask.channels) || 1);
    const embeddedAlpha = !picked.mask && channels === 4;
    const channel = embeddedAlpha ? 3 : 0;
    const count = mask.width * mask.height;
    if (mask.data.length < count * channels) throw new Error("ISNet returned an incomplete Crew matte");
    let minMask = Infinity;
    let maxMask = -Infinity;
    for (let i = 0; i < count; i += 1) {
      const value = Number(mask.data[i * channels + channel]) || 0;
      if (value < minMask) minMask = value;
      if (value > maxMask) maxMask = value;
    }
    const byteMask = mask.data instanceof Uint8Array || mask.data instanceof Uint8ClampedArray || maxMask > 1.5;
    const maskScale = byteMask ? 255 : 1;
    if (!Number.isFinite(minMask) || !Number.isFinite(maxMask) || maxMask - minMask < (byteMask ? 2 : 0.01)) {
      throw new Error("ISNet returned a flat Crew matte");
    }
    const smoothstep = (a, b, value) => {
      const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
      return t * t * (3 - 2 * t);
    };
    const pixels = frame.data;
    for (let y = 0; y < canvas.height; y += 1) {
      const my = Math.min(mask.height - 1, Math.round(y * (mask.height - 1) / Math.max(1, canvas.height - 1)));
      for (let x = 0; x < canvas.width; x += 1) {
        const mx = Math.min(mask.width - 1, Math.round(x * (mask.width - 1) / Math.max(1, canvas.width - 1)));
        const normalized = Math.max(0, Math.min(1, (Number(mask.data[(my * mask.width + mx) * channels + channel]) || 0) / maskScale));
        // RGBA cut-out: keep the model's soft alpha, drop only faint edge noise.
        // Single-channel probability matte: threshold it.
        const alpha = embeddedAlpha ? smoothstep(0.025, 0.26, normalized) : smoothstep(0.18, 0.52, normalized);
        const pi = (y * canvas.width + x) * 4;
        pixels[pi + 3] = Math.round(pixels[pi + 3] * alpha);
      }
    }
    pruneCrewMatteSpecks(frame, canvas.width, canvas.height);
  }

  async function decodeCachedCutout(blob) {
    // Decode through Image → canvas, like fresh cut-outs. ImageBitmap ignores
    // WebGL's flipY upload flag in some browsers and can invert one sprite.
    const objectUrl = URL.createObjectURL(blob);
    try {
      const image = await loadImage(objectUrl);
      const canvas = document.createElement("canvas");
      canvas.width = image.naturalWidth || image.width || 1;
      canvas.height = image.naturalHeight || image.height || 1;
      canvasContext(canvas).drawImage(image, 0, 0);
      return canvas;
    } finally {
      URL.revokeObjectURL(objectUrl);
    }
  }

  async function cutCrew(sourceUrl) {
    const officialUrl = officialCrewCutoutUrl(sourceUrl);
    const candidates = Array.from(new Set([officialUrl, sourceUrl].filter(Boolean)));

    for (const candidate of candidates) {
      const blob = await readCutoutCache(candidate);
      if (!blob) continue;
      try {
        const canvas = await decodeCachedCutout(blob);
        return { canvas, feetPadRatio: measureFeetPad(canvas), official: false, cached: true };
      } catch (_error) { /* try the next candidate */ }
    }

    let image = null;
    let usedUrl = "";
    const bundled = await bundledCutoutUrl(sourceUrl);
    for (const candidate of bundled ? [bundled, ...candidates] : candidates) {
      try {
        image = await loadImage(candidate);
        usedUrl = candidate;
        break;
      } catch (_error) { /* try the next candidate */ }
    }
    if (!image) throw new Error("Selected Crew artwork is unavailable");

    const srcW = image.naturalWidth || image.width || 1;
    const srcH = image.naturalHeight || image.height || 1;
    const scale = Math.min(1, CUTOUT_MAX_SIDE / Math.max(srcW, srcH));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(srcW * scale));
    canvas.height = Math.max(1, Math.round(srcH * scale));
    const ctx = canvasContext(canvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    const frame = ctx.getImageData(0, 0, canvas.width, canvas.height);

    // Official Star Atlas PNGs (and any art) that already carry alpha skip the model.
    if (crewImageHasCutoutAlpha(frame.data)) {
      const feetPadRatio = cropCrewCanvas(canvas, ctx, frame);
      if (feetPadRatio < 0) throw new Error("Crew alpha image has no silhouette");
      return { canvas, feetPadRatio, official: usedUrl === officialUrl || usedUrl === bundled, cached: false };
    }

    await applyCrewMatte(canvas, ctx, frame);
    const feetPadRatio = cropCrewCanvas(canvas, ctx, frame);
    if (feetPadRatio < 0) throw new Error("ISNet returned an empty Crew silhouette");
    await writeCutoutCache(usedUrl, canvas);
    return { canvas, feetPadRatio, official: false, cached: false };
  }

  // One cut per source image per page. A failed cut is forgotten so a later
  // request (for example after the network returns) can try again.
  function crewCutout(crewOrUrl) {
    const url = crewImageUrl(crewOrUrl);
    if (!url) return Promise.reject(new Error("Crew has no image"));
    if (!cutouts.has(url)) {
      const job = cutCrew(url);
      cutouts.set(url, job);
      job.catch(() => {
        if (cutouts.get(url) === job) cutouts.delete(url);
      });
    }
    return cutouts.get(url);
  }

  function prepareCrewTexture(THREE, texture) {
    if ("colorSpace" in texture && THREE.SRGBColorSpace !== undefined) texture.colorSpace = THREE.SRGBColorSpace;
    else if (THREE.sRGBEncoding !== undefined) texture.encoding = THREE.sRGBEncoding;
    // Cut-outs are NPOT canvases; no mipmaps, linear filtering, one flip convention.
    texture.generateMipmaps = false;
    if (THREE.LinearFilter !== undefined) {
      texture.minFilter = THREE.LinearFilter;
      texture.magFilter = THREE.LinearFilter;
    }
    texture.flipY = true;
    return texture;
  }

  /* BUG-141 (owner 30.12.2026: "he moves one way and the walk is made for the other side, for once we turned them all, except some"). Two bodies of the
     collection look to the left of their picture (BODIES[…].look in crew-solid.js): the Mierese man and the second body of the Ustur. Their picture is
     turned over once, here; after that every Crew looks to the right and all the levels may treat them the same. */
  function crewArtLooksLeft(crewOrUrl) {
    let crew = crewOrUrl;
    if (typeof crew === "string") { const picked = typeof window !== "undefined" && window.BCMMiniCrewSelection, url = crewImageUrl(crew); crew = [...(picked?.players || []), ...(picked?.crew || [])].find((p) => p && crewImageUrl(p) === url); }
    if (!crew) return false;
    const { species, sex } = readCrewProfile(crew), race = species.toLowerCase();
    return race.includes("mierese") && !/female/i.test(sex) || race.includes("ustur") && /2/.test(sex);
  }
  const turnedOver = new WeakMap();
  function lookRight(canvas) {
    if (turnedOver.has(canvas)) return turnedOver.get(canvas);
    const out = document.createElement("canvas"); out.width = canvas.width; out.height = canvas.height;
    const ctx = canvasContext(out); ctx.translate(out.width, 0); ctx.scale(-1, 1); ctx.drawImage(canvas, 0, 0);
    turnedOver.set(canvas, out); return out;
  }

  // Returns a texture at once. userData tells the level what to show:
  // bcmCutoutPending → wait, bcmCutoutReady → draw, bcmCutoutFailed → own marker.
  // The background is never shown: a failed cut stays transparent.
  function requestCrewTexture(THREE, crewOrUrl) {
    THREE = THREE || window.THREE;
    if (!THREE || !THREE.CanvasTexture) return null;
    const blank = document.createElement("canvas");
    blank.width = 2;
    blank.height = 2;
    const texture = prepareCrewTexture(THREE, new THREE.CanvasTexture(blank));
    const data = texture.userData || (texture.userData = {});
    data.bcmCutoutPending = true;
    data.bcmCutoutReady = false;
    data.bcmCutoutFailed = false;
    texture.bcmCrewReady = crewCutout(crewOrUrl).then(
      (result) => {
        texture.image = crewArtLooksLeft(crewOrUrl) ? lookRight(result.canvas) : result.canvas;
        data.bcmCutoutFeetPadRatio = result.feetPadRatio;
        data.bcmOfficialCutout = result.official;
        data.bcmCutoutPending = false;
        data.bcmCutoutReady = true;
        texture.needsUpdate = true;
        return texture;
      },
      (error) => {
        console.error("Crew cutout failed; card background hidden", crewImageUrl(crewOrUrl), error);
        data.bcmCutoutPending = false;
        data.bcmCutoutFailed = true;
        texture.needsUpdate = true;
        throw error;
      }
    );
    texture.bcmCrewReady.catch(() => {});
    return texture;
  }

  // Promise form for levels that place the sprite only once the Crew is ready.
  function loadCrewTexture(THREE, crewOrUrl) {
    const texture = requestCrewTexture(THREE, crewOrUrl);
    return texture ? texture.bcmCrewReady : Promise.reject(new Error("THREE is not available"));
  }

  /* Shared Mini-Sim input normalization. Levels bind physical sources through
     this adapter and consume one action intent; they do not maintain their own
     keyboard/gamepad/touch action tables. One-shot actions are latched until the
     next read, so a quick tap between rendered frames is not lost. */
  /* ---------------------------------------------------------------------------
     Control schemes by game form (owner 24.11.2026: "управление должно быть прописано не для каждой
     планеты отдельно, а для разных игр в crew-core и подгружено нужное по форме уровня").
     One table per kind of game; a level asks for its form and gets the gamepad → key mapping.
       island — walking and riding on a planet (First Planet, any planet; Opus fire on B)
       race   — Shoal Race: RT throttle, LT brake, A drift, X item
     Stick gives W A S D; d-pad moves in island/race, but is reserved for spells in Orbis flight.
     ------------------------------------------------------------------------- */
  const CONTROL_SCHEMES = {
    island: {
      title: "Остров",
      buttons: [[0, "Space"], [2, "KeyE"], [3, "KeyF"], [1, "KeyX"], [5, "ShiftLeft"], [4, "KeyQ"], [8, "KeyC"], [11, "KeyT"], [7, "KeyW"], [6, "KeyS"]],
      hint: "Стик — ходьба · A — прыжок/вверх · X — говорить · Y — сесть · RB — форсаж · Start — пауза"
    },
    orbis: {
      title: "Орбис · полёт",
      dpadMove: false,
      altitudeAxis: true,
      // O1 (owner 19.12.2026): the pad flies Orbis like the ship in space (mini-sim.js readPad/readControls): left stick
      // thrust and slip, right stick turn, RT or A fire, LT down. RB stays boost: a planet flight has no roll.
      slipStick: true,
      buttons: [[0, "Space"], [7, "Space"], [6, "KeyF"], [1, "KeyX"], [5, "ShiftLeft"]],
      hint: "Левый стик — тяга и сдвиг · правый стик — поворот и высота · A/RT — огонь · LT — вниз · B — взлом · RB — форсаж · крестовина — заклинания"
    },
    race: {
      title: "Гонка",
      buttons: [[7, "KeyW"], [6, "KeyS"], [0, "Space"], [1, "KeyZ"], [2, "KeyE"], [5, "ShiftLeft"], [3, "KeyV"]],
      hint: "Стик — руль · RT — газ · LT — тормоз · A — дрифт · B — ручник · X — предмет · Start — пауза"
    }
  };
  const PAD_DEAD = 0.35;
  const PAD_TRIGGER = 0.3;

  function controlScheme(form) {
    return CONTROL_SCHEMES[form] || CONTROL_SCHEMES.island;
  }

  function padButtonDown(pad, i) {
    const b = pad && pad.buttons && pad.buttons[i];
    return !!b && (b.pressed || Number(b.value) > PAD_TRIGGER);
  }

  /** Keys the pad presses in this game form (the same codes the keyboard sends). */
  function padKeysFor(form, pad) {
    const keys = new Set();
    if (!pad) return keys;
    const x = Number(pad.axes && pad.axes[0]) || 0;
    const y = Number(pad.axes && pad.axes[1]) || 0;
    const scheme = controlScheme(form);
    const dpad = scheme.dpadMove !== false;
    const slip = !!scheme.slipStick;
    const turn = slip ? Number(pad.axes && pad.axes[2]) || 0 : x;
    if (slip && x < -PAD_DEAD) keys.add("KeyQ");
    if (slip && x > PAD_DEAD) keys.add("KeyE");
    if (turn < -PAD_DEAD || (dpad && padButtonDown(pad, 14))) keys.add("KeyA");
    if (turn > PAD_DEAD || (dpad && padButtonDown(pad, 15))) keys.add("KeyD");
    if (y < -PAD_DEAD || (dpad && padButtonDown(pad, 12))) keys.add("KeyW");
    if (y > PAD_DEAD || (dpad && padButtonDown(pad, 13))) keys.add("KeyS");
    if (scheme.altitudeAxis) {
      const height = Number(pad.axes && pad.axes[3]) || 0;
      if (height < -PAD_DEAD) keys.add("KeyR");
      if (height > PAD_DEAD) keys.add("KeyF");
    }
    scheme.buttons.forEach(function (pair) { if (padButtonDown(pad, pair[0])) keys.add(pair[1]); });
    return keys;
  }

  /**
   * The Crew GLBs carry their colours in the vertices and no material, so GLTFLoader gives them bare metal: without an
   * environment map skin, cloth and armour all turn into the same dark statue (owner 24.12.2026: "текстуры … так и не были
   * подсоединены ни к персонажам"). Cloth and skin are not metal; the authored colours are dark, so they are lifted.
   */
  function paintCrewModel(root, srgbOutput, lift = 1.7) {
    root.traverse(function (o) {
      if (!o.isMesh || !o.geometry?.attributes?.color || !o.material) return;
      // The colours are authored for the eye. A renderer that writes sRGB brightens them once more: the Crew came out white.
      const c = o.geometry.attributes.color;
      if (srgbOutput && !c.bcmLinear && window.THREE?.BufferAttribute) {
        const size = (c.array || c.data.array).BYTES_PER_ELEMENT, scale = !c.normalized ? 1 : size === 1 ? 255 : 65535, n = c.itemSize, out = new Float32Array(c.count * n);
        for (let i = 0; i < c.count; i++) ["getX", "getY", "getZ", "getW"].slice(0, n).forEach(function (get, k) { const v = c[get](i) / scale; out[i * n + k] = k === 3 ? v : Math.pow(v, 2.2); });
        const linear = new window.THREE.BufferAttribute(out, n); linear.bcmLinear = true;
        o.geometry = o.geometry.clone(); o.geometry.setAttribute("color", linear);
      }
      const paint = function (source) {
        const m = source.clone();
        m.vertexColors = true; m.metalness = 0; m.roughness = 0.78;
        m.color?.setScalar(lift); m.emissive?.setScalar(0);
        return m;
      };
      o.material = Array.isArray(o.material) ? o.material.map(paint) : paint(o.material);
    });
    return root;
  }

  /** Orbis flight sticks with their strength, -1..1: the space flight's dead zones and rescale (mini-sim.js dz). */
  function padFlightAxes(pad) {
    const axis = function (i, dead) {
      const v = Number(pad && pad.axes && pad.axes[i]) || 0;
      return Math.abs(v) <= dead ? 0 : Math.sign(v) * Math.min(1, (Math.abs(v) - dead) / (1 - dead));
    };
    return { strafe: axis(0, 0.16), thrust: 0 - axis(1, 0.16), yaw: axis(2, 0.14), lift: 0 - axis(3, 0.14) };
  }

  /** Menus: index of the nearest button rect in the pushed direction (stays put when none). */
  function nextMenuFocus(rects, from, dir) {
    const a = rects[from];
    if (!a) return 0;
    const ax = a.x + a.w / 2;
    const ay = a.y + a.h / 2;
    let best = from;
    let bestScore = Infinity;
    rects.forEach(function (r, i) {
      if (i === from) return;
      const dx = r.x + r.w / 2 - ax;
      const dy = r.y + r.h / 2 - ay;
      const along = dir === "up" ? -dy : dir === "down" ? dy : dir === "left" ? -dx : dx;
      const across = dir === "up" || dir === "down" ? Math.abs(dx) : Math.abs(dy);
      if (along <= 4) return;
      const score = along + across * 2;
      if (score < bestScore) { bestScore = score; best = i; }
    });
    return best;
  }

  function controlHintKind() {
    const kind=window.BCMInputDevice?.kind;
    return kind==="pad"?"pad":kind==="touch"?"touch":"pointer";
  }

  function createCrewControls(options) {
    const opts = options || {};
    const playerIndex = Math.max(0, Math.floor(Number(opts.playerIndex) || 0));
    const states = { keyboard: {}, touch: {}, gamepad: {} };
    const keyboardHeld = new Set();
    const edges = { jump: false, fire: false, dash: false, activate: false, floor: false };
    const bindings = playerIndex === 0
      ? {
          ArrowLeft: "left", KeyA: "left", ArrowRight: "right", KeyD: "right",
          ArrowUp: "up", ArrowDown: "down", Space: "jump", KeyW: "jump",
          KeyQ: "fire", KeyE: "activate", KeyR: "floor", KeyC: "dash",
          ShiftLeft: "dash", ShiftRight: "dash"
        }
      : {
          KeyJ: "left", KeyL: "right", KeyT: "up", KeyG: "down", KeyP: "jump",
          KeyK: "fire", KeyO: "activate", KeyI: "floor", KeyU: "dash"
        };
    if (opts.replaceBindings) {
      Object.keys(bindings).forEach((code) => { delete bindings[code]; });
    }
    const customKeys = opts.keyBindings && typeof opts.keyBindings === "object" ? opts.keyBindings : {};
    Object.keys(customKeys).forEach((code) => { bindings[String(code)] = String(customKeys[code]); });
    const validActions = new Set(["left", "right", "up", "down", "jump", "fire", "dash", "activate", "floor"]);
    const extraActions = opts.extraActions && typeof opts.extraActions === "object" ? opts.extraActions : {};
    const touchBindings = { up: "up", down: "down", moveUp: "up", moveDown: "down" };
    const padBindings = new Map([[0, "jump"], [1, "dash"], [2, "activate"], [3, "fire"], [4, "floor"]]);
    const customPad = opts.gamepadButtons && typeof opts.gamepadButtons === "object" ? opts.gamepadButtons : {};
    Object.keys(customPad).forEach((index) => {
      const buttonIndex = Math.floor(Number(index));
      const action = String(customPad[index]);
      if (Number.isFinite(buttonIndex) && buttonIndex >= 0) {
        validActions.add(action);
        padBindings.set(buttonIndex, action);
      }
    });
    const axisDeadZone = Math.max(0, Math.min(0.8, Number(opts.axisDeadZone) || 0.22));
    const axisExponent = Math.max(1, Math.min(3, Number(opts.axisExponent) || 1));
    const extraNames = Object.keys(extraActions);
    let gamepadConnected = false;

    extraNames.forEach((name) => {
      const config = extraActions[name] || {};
      validActions.add(name);
      if (config.edge !== false) edges[name] = false;
      (Array.isArray(config.keys) ? config.keys : []).forEach((code) => {
        bindings[String(code)] = name;
      });
      (Array.isArray(config.touch) ? config.touch : config.touch ? [config.touch] : []).forEach((alias) => {
        touchBindings[String(alias)] = name;
      });
      (Array.isArray(config.buttons) ? config.buttons : config.buttons === undefined ? [] : [config.buttons]).forEach((index) => {
        const buttonIndex = Math.floor(Number(index));
        if (Number.isFinite(buttonIndex) && buttonIndex >= 0) padBindings.set(buttonIndex, name);
      });
    });

    const clamp = (value) => Math.max(-1, Math.min(1, Number(value) || 0));

    function set(source, action, down) {
      if (!validActions.has(action)) return false;
      const values = states[source];
      if (!values) return false;
      const pressed = !!down;
      const wasPressed = !!values[action];
      values[action] = pressed;
      if (pressed && !wasPressed && Object.prototype.hasOwnProperty.call(edges, action)) edges[action] = true;
      return true;
    }

    function key(code, down, repeat) {
      const physical = String(code || "");
      const action = bindings[physical];
      if (!action) return null;
      if (repeat && Object.prototype.hasOwnProperty.call(edges, action)) return action;
      if (down) keyboardHeld.add(physical); else keyboardHeld.delete(physical);
      // Aliases (A + Left, Space + W) are independent physical keys.
      set("keyboard", action, [...keyboardHeld].some(k => bindings[k] === action));
      return action;
    }

    function touch(action, down) {
      const normalized = touchBindings[String(action)] || String(action);
      return set("touch", normalized, down);
    }

    function gamepad(pad) {
      const state = {};
      gamepadConnected = !!(pad && pad.connected !== false);
      states.gamepad.axisX = 0;
      states.gamepad.axisY = 0;
      if (pad && pad.connected !== false) {
        const axis = (index) => Number(pad.axes && pad.axes[index]) || 0;
        const button = (index) => {
          const item = pad.buttons && pad.buttons[index];
          return !!item && (item.pressed || Number(item.value) > PAD_TRIGGER);
        };
        const curve = (value) => {
          const raw = clamp(value);
          const magnitude = Math.abs(raw);
          if (magnitude <= axisDeadZone) return 0;
          const normalized = (magnitude - axisDeadZone) / (1 - axisDeadZone);
          return Math.sign(raw) * Math.pow(normalized, axisExponent);
        };
        const ax = curve(axis(0));
        const ay = curve(axis(1));
        if (button(14)) state.left = true;
        if (button(15)) state.right = true;
        if (button(12)) state.up = true;
        if (button(13)) state.down = true;
        states.gamepad.axisX = ax;
        states.gamepad.axisY = ay;
        padBindings.forEach((action, index) => {
          if (button(index)) state[action] = true;
        });
      }
      // Compare successive samples; a held button is not a new press at every poll.
      validActions.forEach(action => set("gamepad", action, !!state[action]));
    }

    function analog(moveX, moveY) {
      states.touch.axisX = clamp(moveX);
      states.touch.axisY = clamp(moveY);
    }

    function intent() {
      const all = [states.keyboard, states.touch, states.gamepad];
      const held = (action) => all.some((source) => !!source[action]);
      const jump = held("jump");
      const result = {
        left: held("left"),
        right: held("right"),
        up: held("up"),
        down: held("down"),
        moveX: clamp((held("right") ? 1 : 0) - (held("left") ? 1 : 0) + (Number(states.gamepad.axisX) || 0) + (Number(states.touch.axisX) || 0)),
        moveY: clamp((held("down") ? 1 : 0) - (held("up") ? 1 : 0) + (Number(states.gamepad.axisY) || 0) + (Number(states.touch.axisY) || 0)),
        stickX: clamp((Number(states.gamepad.axisX) || 0) + (Number(states.touch.axisX) || 0)),
        stickY: clamp(-((Number(states.gamepad.axisY) || 0) + (Number(states.touch.axisY) || 0))),
        // Physical pad presence still drives the existing per-player analog movement profile.
        // Hint selection must never redefine player ownership or motion physics.
        gamepad: gamepadConnected,
        hintKind: controlHintKind(),
        jump,
        jumpEdge: !!edges.jump,
        // BUG-128: a press released before this frame is still a shot.
        fire: held("fire") || !!edges.fire,
        fireEdge: !!edges.fire,
        dash: !!edges.dash,
        activate: !!edges.activate,
        floor: !!edges.floor
      };
      extraNames.forEach((name) => {
        const config = extraActions[name] || {};
        const output = String(config.output || (config.edge === false ? name : name + "Edge"));
        result[output] = config.edge === false ? held(name) || !!edges[name] : !!edges[name];
      });
      Object.keys(edges).forEach((action) => { edges[action] = false; });
      return result;
    }

    function clear() {
      keyboardHeld.clear();
      Object.keys(states).forEach((source) => {
        Object.keys(states[source]).forEach((action) => { states[source][action] = false; });
      });
      Object.keys(edges).forEach((action) => { edges[action] = false; });
      gamepadConnected = false;
    }

    return { key, touch, gamepad, analog, intent, clear };
  }
  /* Ledge grab (owner 20.11.2026: movement and animation live in crew core).
     One step of the grab for a Crew in a side view. Pure: the level passes its
     geometry as ledgeAt(x, footY, dir) -> { top, edgeX } | null (a block top the
     hands can reach, with room above it) and applies what comes back.
     actor: { x, y (feet), vy, facing, grounded, hang }
     input: { jumpEdge (jump pressed this frame), dir (-1, 0, +1) }
     Returns null (nothing to do) or { hang, x, y, vy, grounded, grabbed?, climbed?, dropped? }. */
  const HANG_DROP = 1.24;
  const PULL_SECONDS = 0.72;
  // IDEA-152: keep pushing towards the ledge and the pilot pulls up by itself, after a grip long enough to see.
  const GRIP_SECONDS = 0.25;
  const smoothLedge = t => t * t * (3 - 2 * t);
  function crewBodyDimensions(scale=1) {
    const s=Math.max(.45,Math.min(1.2,Number(scale)||1));
    return {scale:s,height:1.7*s,halfWidth:.32*s,hangDrop:HANG_DROP*s,
      hangOffset:.34*s,standOffset:.45*s,reach:.72*s,tolerance:.48*s};
  }
  // Find the nearest *exposed edge* of a real load-bearing surface.
  // Adjacent tiles on a continuous platform are not separate ledges.
  function crewFindLedge(platforms,x,y,dir,scale=1) {
    const d=crewBodyDimensions(scale);
    let best=null,score=Infinity;
    for(const p of platforms||[]){
      if(p.gone||!Number.isFinite(p.y)||p.maxX-p.minX<d.standOffset+.04)continue;
      const edgeX=dir>0?p.minX:p.maxX,dx=(edgeX-x)*dir;
      const dy=p.y-d.hangDrop-y;
      if(dx<d.halfWidth*.4||dx>d.reach||Math.abs(dy)>d.tolerance)continue;
      if(platforms.some(other=>other!==p&&!other.gone&&Math.abs(other.y-p.y)<.02&&
        edgeX-dir*.06>other.minX&&edgeX-dir*.06<other.maxX))continue;
      const cost=Math.hypot(dx,dy);
      if(cost<score){score=cost;best={top:p.y,edgeX};}
    }
    return best;
  }
  // Sample the swept body, not just the destination, with a bounded step.
  function crewLedgeClear(x,y,toX,toY,dimensions,clear) {
    if(typeof clear!=="function")return true;
    const steps=Math.max(1,Math.ceil(Math.hypot(toX-x,toY-y)/.08));
    for(let n=1;n<=steps;n++){
      const f=n/steps;
      if(!clear(x+(toX-x)*f,y+(toY-y)*f,dimensions))return false;
    }
    return true;
  }
  // Side-view mantle: feet clear the lip before the whole body crosses it.
  // Scale reach and body clearance with the actual Crew proportions.
  function crewLedgeStep(actor, input, ledgeAt, dt = 1 / 60, valid = () => true, clear) {
    const a = actor || {}, i = input || {};
    const stepDt = Math.max(0, Math.min(0.1, Number(dt) || 0));
    const d=crewBodyDimensions(a.hang?.scale??a.bodyScale);
    if (a.hang) {
      const h = a.hang;
      const dir = h.dir, top = h.top, edge = h.edgeX;
      const drop = () => {
        const x=edge-dir*d.standOffset,y=Math.min(Number(a.y),top-.05);
        const safe=!clear||clear(x,y,d);
        return {hang:null,x:safe?x:a.x,y:safe?y:a.y,vy:-1.2,grounded:false,dropped:true};
      };
      if (!valid(h) || Number(i.dir) === -dir || i.drop) return drop();
      let elapsed = Math.max(0, Number(h.elapsed) || 0);
      const pushed = Number(i.dir) === dir ? (Number(h.pushed) || 0) + stepDt : 0;
      if (!h.pulling && !i.jumpEdge && !i.climb && pushed < GRIP_SECONDS) {
        const x=edge-dir*d.hangOffset,y=top-d.hangDrop;
        return crewLedgeClear(a.x,a.y,x,y,d,clear)?{hang:{...h,pushed},x,y,vy:0,grounded:false}:drop();
      }
      elapsed = Math.min(PULL_SECONDS, elapsed + stepDt);
      const t = elapsed / PULL_SECONDS;
      const rise = smoothLedge(Math.min(1,t/0.76));
      const over = smoothLedge(Math.max(0,(t-0.76)/0.24));
      const x = edge + dir*(-d.hangOffset+(d.hangOffset+d.standOffset)*over);
      const y = top-d.hangDrop+(d.hangDrop+0.055)*rise-0.055*over;
      if(!crewLedgeClear(a.x,a.y,x,y,d,clear))return drop();
      if (t >= 1) return {hang:null,x:edge+dir*d.standOffset,y:top,vy:0,grounded:true,climbed:true};
      return {hang:{...h,pulling:true,elapsed,progress:t},x,y,vy:0,grounded:false};
    }
    if (a.grounded || Number(a.vy)>2.5 || Number(a.regrab)>0 || typeof ledgeAt!=="function" || i.drop) return null;
    const dir = Number(a.facing)<0?-1:1;
    if (Number(i.dir)!==dir) return null;
    const ledge = ledgeAt(Number(a.x)+dir*.5*d.scale,Number(a.y),dir,d.scale);
    if (!ledge || Math.abs(ledge.edgeX-Number(a.x))>d.reach ||
        Math.abs(ledge.top-d.hangDrop-Number(a.y))>d.tolerance) return null;
    const hang = {top:ledge.top,edgeX:ledge.edgeX,dir,scale:d.scale,elapsed:0,pulling:false,progress:0};
    const x=ledge.edgeX-dir*d.hangOffset,y=ledge.top-d.hangDrop;
    if (!valid(hang)||!crewLedgeClear(a.x,a.y,x,y,d,clear)) return null;
    return {hang,x,y,vy:0,grounded:false,grabbed:true};
  }

  // A cut-out's forearm rotates about the elbow. Target the physical lip in
  // world coordinates; cap the stretch so a short limb cannot become a rope.
  function crewGripPose(dx,dy,length) {
    const reach=Math.hypot(dx,dy);
    if (!Number.isFinite(reach)||reach<0.001||!(length>0)) return null;
    return {angle:Math.atan2(dx,-dy), length:Math.max(length*0.65,Math.min(length*1.25,reach))};
  }

  // Convert a panel-local hitbox once, at the scene boundary.
  function crewWorldHitbox(box, originX) {
    return {x0:Number(box.x0)+originX,x1:Number(box.x1)+originX,y0:Number(box.y0),y1:Number(box.y1)};
  }
  // Hitscan for a side-view weapon. Cover and the first physical target stop
  // the beam. Distance is measured from the muzzle, not the player centre.
  function crewTraceHorizontal(start, facing, range, targets, solidAt) {
    const dir=facing<0?-1:1;
    const max=Math.max(0,Number(range)||0);
    let distance=max, target=null, blocked=false;
    if (typeof solidAt==="function") {
      const stride=0.04;
      const samples=Math.ceil(max/stride);
      for(let i=0;i<=samples;i++) {
        const d=Math.min(max,i*stride);
        if(solidAt(start.x+dir*d,start.y)) {distance=d;blocked=true;break;}
      }
    }
    for(const item of targets||[]) {
      const b=item.box;
      if(!b||start.y<b.y0||start.y>b.y1)continue;
      const near=(dir>0?b.x0-start.x:start.x-b.x1);
      const far=(dir>0?b.x1-start.x:start.x-b.x0);
      if(far<0)continue;
      const d=Math.max(0,near);
      if(d<distance || (!blocked&&!target&&d===distance)) {distance=d;target=item;blocked=false;}
    }
    return {distance,x:start.x+dir*distance,y:start.y,target,blocked};
  }

  /* One locomotion model for every character-driven mode. Levels provide
     geometry and gravity overrides; acceleration, braking, jump buffering,
     coyote time, jump cut, apex hang and fall cap remain owned here. */
  const CREW_MOTION = Object.freeze({
    run: 7.2,
    accelGround: 60,
    decelGround: 75,
    accelAir: 22,
    decelAir: 10,
    coyote: 0.1,
    buffer: 0.13,
    cut: 0.42,
    apexBand: 1.3,
    apexGravity: 0.6,
    fallMax: 15,
    wallGrace: 0.1,
    wallSlide: 3.2,
    wallKick: 6.4,
    wallRise: 0.95,
    wallSteer: 0.16
  });

  function createCrewMotionState() {
    return { sinceGround: 0, buffered: 0, airJumpsUsed: 0, horizontalVelocity: 0, rising: false, cut: false, climbingRemaining: 0 };
  }

  function crewMotionToward(value, target, rate, dt) {
    const delta = target - value;
    const step = rate * dt;
    return Math.abs(delta) <= step ? target : value + Math.sign(delta) * step;
  }

  function crewMotionHorizontal(vx, moveX, dt, grounded, options) {
    const cfg = options || {};
    const run = Number(cfg.run) > 0 ? Number(cfg.run) : CREW_MOTION.run;
    const target = Math.max(-1, Math.min(1, Number(moveX) || 0)) * run;
    const velocity = Number(vx) || 0;
    const speeding = target !== 0 && (Math.sign(target) === Math.sign(velocity) || velocity === 0) && Math.abs(target) > Math.abs(velocity);
    const reversing = target !== 0 && velocity !== 0 && Math.sign(target) !== Math.sign(velocity);
    const accelGround = Number(cfg.accelGround) > 0 ? Number(cfg.accelGround) : CREW_MOTION.accelGround;
    const decelGround = Number(cfg.decelGround) > 0 ? Number(cfg.decelGround) : CREW_MOTION.decelGround;
    const accelAir = Number(cfg.accelAir) > 0 ? Number(cfg.accelAir) : CREW_MOTION.accelAir;
    const decelAir = Number(cfg.decelAir) > 0 ? Number(cfg.decelAir) : CREW_MOTION.decelAir;
    const rate = grounded
      ? (speeding ? accelGround : reversing ? accelGround + decelGround : decelGround)
      : (speeding || reversing ? accelAir : decelAir);
    return crewMotionToward(velocity, target, rate, Math.max(0, Number(dt) || 0));
  }

  function crewMotionJumpNow(state, jumpEdge, grounded, dt, options) {
    const feel = state || createCrewMotionState();
    const cfg = options || {};
    const coyote = Number.isFinite(Number(cfg.coyote)) ? Math.max(0, Number(cfg.coyote)) : CREW_MOTION.coyote;
    const buffer = Number.isFinite(Number(cfg.buffer)) ? Math.max(0, Number(cfg.buffer)) : CREW_MOTION.buffer;
    const delta = Math.max(0, Number(dt) || 0);
    if (grounded) feel.sinceGround = 0;
    else feel.sinceGround += delta;
    if (jumpEdge) feel.buffered = buffer;
    else feel.buffered = Math.max(0, (Number(feel.buffered) || 0) - delta);
    const canJump = grounded || (feel.sinceGround <= coyote && !feel.rising);
    if (!grounded && feel.sinceGround > coyote && Number(feel.airJumpsUsed) < 1) feel.airJumpsUsed = 1;
    if (feel.buffered > 0 && canJump) {
      feel.buffered = 0;
      feel.sinceGround = coyote + 1;
      feel.airJumpsUsed = 1;
      feel.rising = true;
      feel.cut = false;
      return true;
    }
    if (grounded) feel.rising = false;
    return false;
  }

  function crewMotionLand(state) {
    if (!state) return;
    state.sinceGround = 0;
    state.airJumpsUsed = 0;
    state.rising = false;
    state.cut = false;
    state.wallUsed = 0;
    state.kickRemaining = 0;
    state.wallLeft = 0;
  }

  /* Wall jump (IDEA-056 step 5). contact.side: the wall beside the body, -1 left, 1 right, 0 none.
     A press at a wall, or up to wallGrace after leaving it, kicks the pilot away and up. One side kicks once
     until a landing or a grip, so a single wall is no ladder; two facing walls are climbed in turn.
     Pushing into a wall while falling slides down it slowly. */
  function crewMotionWall(state, contact, dt) {
    const none = { jump: false, slide: false, dir: 0, vx: 0 };
    if (!state) return none;
    const c = contact || {}, delta = Math.max(0, Number(dt) || 0);
    state.kickRemaining = Math.max(0, (Number(state.kickRemaining) || 0) - delta);
    if (c.grounded || c.jumped) { state.wallLeft = 0; return none; }
    const side = Math.sign(Number(c.side) || 0), dir = Math.sign(Number(c.dir) || 0);
    if (side) { state.wallSide = side; state.wallLeft = CREW_MOTION.wallGrace; }
    else state.wallLeft = Math.max(0, (Number(state.wallLeft) || 0) - delta);
    const wall = state.wallLeft > 0 ? state.wallSide : 0;
    if (wall && dir && state.buffered > 0 && state.wallUsed !== wall) {
      state.buffered = 0;
      state.wallLeft = 0;
      state.wallUsed = wall;
      state.kickDir = -wall;
      state.kickRemaining = CREW_MOTION.wallSteer;
      state.sinceGround = CREW_MOTION.coyote + 1;
      state.rising = true;
      state.cut = false;
      return { jump: true, slide: false, dir: -wall, vx: -wall * CREW_MOTION.wallKick };
    }
    return { jump: false, slide: !!side && dir === side && Number(c.vy) < 0, dir: 0, vx: 0 };
  }

  // Right after a kick the stick, still held into the wall, does not pull the pilot back.
  function crewMotionSteer(state, moveX) {
    return state && state.kickRemaining > 0 ? state.kickDir : Number(moveX) || 0;
  }

  // One air-jump gate shared by all character modes. A level may supply the
  // launch velocity/effect, but it cannot invent its own second-jump rules.
  function crewMotionClimb(state, duration) {
    if (!state) return false;
    state.climbingRemaining = Math.max(state.climbingRemaining || 0, Math.max(0, Number(duration) || 0.24));
    return true;
  }

  function crewMotionTick(state, dt) {
    if (!state) return 0;
    state.climbingRemaining = Math.max(0, (Number(state.climbingRemaining) || 0) - Math.max(0, Number(dt) || 0));
    return state.climbingRemaining;
  }

  function crewMotionAirJump(state, maxJumps) {
    const used = Math.max(0, Math.floor(Number(state && state.airJumpsUsed) || 0));
    const limit = Math.max(1, Math.floor(Number(maxJumps) || 1));
    if (used >= limit) return 0;
    if (state) {
      state.airJumpsUsed = used + 1;
      state.sinceGround = CREW_MOTION.coyote + 1;
      state.buffered = 0;
      state.rising = true;
      state.cut = false;
    }
    return used + 1;
  }

  function crewMotionFall(state, vy, jumpHeld, gravity, dt, options) {
    const feel = state || createCrewMotionState();
    const cfg = options || {};
    const delta = Math.max(0, Number(dt) || 0);
    let velocity = Number(vy) || 0;
    const cut = Number.isFinite(Number(cfg.cut)) ? Number(cfg.cut) : CREW_MOTION.cut;
    const apexBand = Number.isFinite(Number(cfg.apexBand)) ? Number(cfg.apexBand) : CREW_MOTION.apexBand;
    const apexGravity = Number.isFinite(Number(cfg.apexGravity)) ? Number(cfg.apexGravity) : CREW_MOTION.apexGravity;
    const maxFall = Number(cfg.fallMax) > 0 ? Number(cfg.fallMax) : CREW_MOTION.fallMax;
    if (feel.rising && !jumpHeld && !feel.cut && velocity > 0) {
      velocity *= cut;
      feel.cut = true;
    }
    if (velocity <= 0) feel.rising = false;
    const g = Math.abs(velocity) < apexBand && jumpHeld ? gravity * apexGravity : gravity;
    velocity -= Math.max(0, Number(g) || 0) * delta;
    return Math.max(-maxFall, velocity);
  }

  const CREW_MOTION_API = Object.freeze({
    FEEL: CREW_MOTION,
    state: createCrewMotionState,
    horizontal: crewMotionHorizontal,
    jumpNow: crewMotionJumpNow,
    land: crewMotionLand,
    climb: crewMotionClimb,
    tick: crewMotionTick,
    airJump: crewMotionAirJump,
    fall: crewMotionFall,
    wall: crewMotionWall,
    steer: crewMotionSteer
  });

  const MOVE = Object.freeze({
    runSpeed: 7.2,
    jumpVelocity: 8.8,
    gravity: 21,
    landingRecovery: 0.075,
    dodgeSpeed: 11.5,
    dodgeDuration: 0.22,
    dodgeCooldown: 0.85,
    dodgeInvulnerability: 0.21,
    hitInvulnerability: 1.0,
    hitstop: 0.055,
    hitstun: 0.16
  });

  const COMBO = Object.freeze([
    Object.freeze({ startup: 0.075, active: 0.105, recovery: 0.215, comboOpen: 0.155, comboClose: 0.345, reach: 0.92, width: 0.82, y: 0.48, height: 0.92, damage: 1, knockback: 2.2, moveScale: 0.48, hitstop: 0.045 }),
    Object.freeze({ startup: 0.085, active: 0.115, recovery: 0.225, comboOpen: 0.17, comboClose: 0.365, reach: 1.06, width: 0.92, y: 0.42, height: 1.04, damage: 1, knockback: 3.1, moveScale: 0.42, hitstop: 0.055 }),
    Object.freeze({ startup: 0.12, active: 0.14, recovery: 0.285, comboOpen: 0.19, comboClose: 0.43, reach: 1.28, width: 1.1, y: 0.34, height: 1.12, damage: 2, knockback: 5.2, moveScale: 0.32, hitstop: 0.08 })
  ]);

  const ATTACKS = Object.freeze({
    runup: Object.freeze({ startup: 0.095, active: 0.12, recovery: 0.25, reach: 1.48, width: 1.28, y: 0.42, height: 1.02, damage: 2, knockback: 5.6, moveScale: 0.9, hitstop: 0.075 }),
    air: Object.freeze({ startup: 0.075, active: 0.14, recovery: 0.26, reach: 1.12, width: 0.98, y: 0.52, height: 0.9, damage: 1, knockback: 3.2, moveScale: 0.55, hitstop: 0.055 }),
    downward: Object.freeze({ startup: 0.055, active: 0.16, recovery: 0.27, reach: 0.76, width: 0.94, y: -0.12, height: 0.72, damage: 2, knockback: 4.8, moveScale: 0.2, hitstop: 0.075 })
  });

  const WEAPONS = Object.freeze([
    Object.freeze({ id: "pulse", label: "PULSE", cadence: 0.22, magazine: 12, reserve: 48, reload: 1.05, speed: 24, damage: 1, pellets: 1, spread: 0.7, recoil: 0.34, radius: 0.075, ttl: 1.1 }),
    Object.freeze({ id: "scatter", label: "SCATTER", cadence: 0.58, magazine: 6, reserve: 30, reload: 1.35, speed: 18, damage: 1, pellets: 3, spread: 6.0, recoil: 1.05, radius: 0.11, ttl: 0.85 }),
    Object.freeze({ id: "rail", label: "RAIL", cadence: 0.86, magazine: 4, reserve: 20, reload: 1.6, speed: 34, damage: 3, pellets: 1, spread: 0.18, recoil: 1.55, radius: 0.12, ttl: 1.0 })
  ]);

  const crewCombatClamp = (value, low, high) => Math.max(low, Math.min(high, Number(value) || 0));
  const approach = (value, target, amount) => {
    if (Math.abs(target - value) <= amount) return target;
    return value + Math.sign(target - value) * amount;
  };

  function crewWeaponProfile(player) {
    return WEAPONS[crewCombatClamp(player.weaponIndex, 0, WEAPONS.length - 1)];
  }

  function crewWeaponState(player) {
    const profile = crewWeaponProfile(player);
    return player.weapons[profile.id];
  }


  const CREW_BEAM_WEAPONS = Object.freeze({
    pointer: Object.freeze({ label: "LASER", cooldown: (tier) => Math.max(115, 215 - tier * 18), damage: (tier) => 2 + Math.floor((tier - 1) / 3), color: 0x75eaff, range: 17, width: 0.065, reload: 1.4, magazine: 10, reserve: 999, recoil: 0.22, glowScale: 2.2 }),
    pulse: Object.freeze({ label: "PULSE", cooldown: (tier) => Math.max(330, 630 - tier * 42), damage: (tier) => 4 + Math.floor((tier - 1) / 2), color: 0xffb960, range: 18, width: 0.095, reload: 1.4, magazine: 10, reserve: 999, recoil: 0.55, glowScale: 3.2 }),
    spectrum: Object.freeze({ label: "SPECTRUM", cooldown: (tier) => Math.max(220, 420 - tier * 32), damage: (tier) => 3 + Math.floor(tier / 2), color: 0x75eaff, colorMode: "spectrum", range: 19, width: 0.08, reload: 1.4, magazine: 10, reserve: 999, recoil: 0.38, glowScale: 3.2 })
  });

  function crewBeamWeaponType(player) {
    return Object.prototype.hasOwnProperty.call(CREW_BEAM_WEAPONS, player && player.beamWeaponType)
      ? player.beamWeaponType : "pointer";
  }

  function crewBeamWeaponProfile(player) {
    const type = crewBeamWeaponType(player);
    const spec = CREW_BEAM_WEAPONS[type];
    const tier = crewCombatClamp(Math.floor(Number(player && player.beamWeaponTier) || 1), 1, 5);
    return {
      id: type,
      label: spec.label,
      tier,
      cooldown: spec.cooldown(tier),
      damage: spec.damage(tier),
      color: spec.color,
      colorMode: spec.colorMode || "fixed",
      range: spec.range,
      width: spec.width,
      reload: spec.reload,
      magazine: spec.magazine,
      reserve: spec.reserve,
      recoil: spec.recoil,
      glowScale: spec.glowScale
    };
  }

  function crewBeamWeaponState(player) {
    if (!player.beamWeaponState) {
      const profile = crewBeamWeaponProfile(player);
      player.beamWeaponState = {
        ammo: profile.magazine,
        reserve: profile.reserve,
        reloadUntil: 0,
        nextShotAt: 0,
        shots: 0,
        shotIndex: 0
      };
    }
    return player.beamWeaponState;
  }

  function crewSetBeamWeapon(player, type, tier, refill) {
    if (!player) return null;
    player.beamWeaponType = Object.prototype.hasOwnProperty.call(CREW_BEAM_WEAPONS, type) ? type : "pointer";
    player.beamWeaponTier = crewCombatClamp(Math.floor(Number(tier) || 1), 1, 5);
    const profile = crewBeamWeaponProfile(player);
    const state = crewBeamWeaponState(player);
    if (refill !== false) {
      state.ammo = profile.magazine;
      state.reserve = profile.reserve;
      state.reloadUntil = 0;
    }
    state.nextShotAt = 0;
    player.beamPressWait = 0;
    player.beamVisualImpulse=null;
    return profile;
  }

  function crewStartBeamReload(player, manual) {
    const profile = crewBeamWeaponProfile(player);
    const state = crewBeamWeaponState(player);
    if (state.reloadUntil > player.time || state.ammo >= profile.magazine || state.reserve <= 0) return false;
    state.reloadUntil = player.time + profile.reload;
    player.events.push({ type: "beam-reload-start", weapon: profile.id, manual: !!manual, duration: profile.reload });
    return true;
  }

  function crewFinishBeamReload(player) {
    const profile = crewBeamWeaponProfile(player);
    const state = crewBeamWeaponState(player);
    if (!state.reloadUntil || player.time < state.reloadUntil) return false;
    const amount = Math.min(profile.magazine - state.ammo, state.reserve);
    state.ammo += amount;
    state.reserve -= amount;
    state.reloadUntil = 0;
    player.events.push({ type: "beam-reload-end", weapon: profile.id, loaded: amount });
    return true;
  }

  // A physical reaction outranks weapon actions in both combat adapters.
  function crewCanAct(player) {
    return player.hp > 0 && player.hitstunRemaining <= 0 && player.dodgeRemaining <= 0;
  }

  // BUG-128: one press is one shot. A press while the weapon cools waits for it, up to these seconds of game time.
  const BEAM_PRESS_WAIT = 0.45;
  function crewBeamTrigger(player, intent, delta) {
    if (!crewCanAct(player)) { player.beamPressWait = 0; return false; }
    player.beamPressWait = Math.max(0, (Number(player.beamPressWait) || 0) - delta);
    if (crewFireBeamWeapon(player, { fire: intent.fire || intent.fireEdge || player.beamPressWait > 0 })) {
      player.beamPressWait = 0;
      return true;
    }
    // A reload takes longer than a press lives.
    if (crewBeamWeaponState(player).reloadUntil > player.time) player.beamPressWait = 0;
    else if (intent.fireEdge) player.beamPressWait = BEAM_PRESS_WAIT;
    return false;
  }

  function crewFireBeamWeapon(player, input) {
    if (!crewCanAct(player)) return false;
    const profile = crewBeamWeaponProfile(player);
    const state = crewBeamWeaponState(player);
    if (!input.fire || state.reloadUntil > player.time || player.time < state.nextShotAt) return false;
    if (state.ammo <= 0) {
      crewStartBeamReload(player, false);
      return false;
    }
    const shotIndex = state.shotIndex++;
    state.ammo = Math.max(0, state.ammo - 1);
    state.shots += 1;
    state.nextShotAt = player.time + profile.cooldown / 1000;
    player.beamVisualImpulse={at:player.time,strength:profile.recoil,facing:player.facing<0?-1:1};
    player.recoil = Math.min(2.2, player.recoil + profile.recoil);
    player.vx = crewCombatClamp(player.vx - player.facing * profile.recoil * 0.055, -12, 12);
    player.events.push({
      type: "beam-fired",
      weapon: profile.id,
      tier: profile.tier,
      cooldown: profile.cooldown,
      shotIndex,
      damage: profile.damage,
      color: profile.color,
      colorMode: profile.colorMode,
      range: profile.range,
      width: profile.width,
      glowScale: profile.glowScale,
      recoil: profile.recoil
    });
    if (state.ammo === 0) crewStartBeamReload(player, false);
    return true;
  }

  function createCrewPlayer(options) {
    const opts = options || {};
    const weapons = {};
    WEAPONS.forEach((profile) => {
      weapons[profile.id] = {
        ammo: profile.magazine,
        reserve: profile.reserve,
        reloadUntil: 0,
        nextShotAt: 0,
        shots: 0
      };
    });
    return {
      x: Number(opts.x) || 2,
      y: Number(opts.y) || 0,
      groundY: Number(opts.y) || 0,
      supportSurface: { x0: -Infinity, x1: Infinity, y: Number(opts.y) || 0 },
      vx: 0,
      vy: 0,
      grounded: true,
      facing: 1,
      hp: Math.max(1, Math.floor(Number(opts.hp) || 5)),
      maxHp: Math.max(1, Math.floor(Number(opts.maxHp) || 5)),
      state: "idle",
      previousState: "idle",
      stateTime: 0,
      time: 0,
      frame: 0,
      feel: window.BCMCrewCore.motion.state(),
      attack: null,
      hitbox: null,
      downwardActive: false,
      downwardReadyAt: 0,
      dodgeRemaining: 0,
      dodgeCooldown: 0,
      invulnerableRemaining: 0,
      hitstopRemaining: 0,
      hitstunRemaining: 0,
      landingRemaining: 0,
      recoil: 0,
      weaponIndex: 0,
      weapons: weapons,
      projectiles: [],
      nextProjectileId: 1,
      events: [],
      aimY: 0,
      beamWeaponType: "pointer",
      beamWeaponTier: 1,
      beamWeaponState: null,
      weaponPoseRemaining: 0,
      beamVisualImpulse:null
    };
  }

  function beginAttack(player, input) {
    const airborne = !player.grounded;
    let kind;
    let stage = 0;
    let spec;

    if (airborne) {
      kind = input.moveY > 0.55 && player.vy < -0.15 ? "downward" : "air";
      spec = ATTACKS[kind];
    } else if (Math.abs(player.vx) >= 4.35 && input.moveX * player.facing > 0.2) {
      kind = "runup";
      spec = ATTACKS.runup;
    } else {
      kind = "combo";
      stage = 1;
      spec = COMBO[0];
    }

    player.attack = {
      kind: kind,
      stage: stage,
      elapsed: 0,
      queued: false,
      facing: player.facing,
      spec: spec,
      hitTargets: []
    };
    player.events.push({ type: "attack-start", kind: kind, stage: stage });
  }

  // A press during hitstop belongs to the current swing, not the render
  // frame. Buffer only a bounded interval before the combo window.
  const COMBO_INPUT_BUFFER = 0.13;
  function bufferComboInput(player) {
    const attack = player.attack;
    if (!crewCanAct(player) || !attack || attack.kind !== "combo" ||
        attack.stage >= COMBO.length || attack.queued) return;
    if (attack.elapsed >= attack.spec.comboOpen - COMBO_INPUT_BUFFER &&
        attack.elapsed <= attack.spec.comboClose) attack.bufferedCombo = true;
  }

  function handleMeleeInput(player, input) {
    if (!crewCanAct(player)) return;
    if (!player.attack) {
      if (input.meleeEdge) beginAttack(player, input);
      return;
    }
    if (input.meleeEdge) bufferComboInput(player);
    const attack = player.attack;
    if (attack.kind !== "combo" || attack.stage >= COMBO.length || attack.queued) return;
    if (attack.elapsed > attack.spec.comboClose) attack.bufferedCombo = false;
    if (attack.bufferedCombo && attack.elapsed >= attack.spec.comboOpen && attack.elapsed <= attack.spec.comboClose) {
      attack.bufferedCombo = false;
      attack.queued = true;
      player.events.push({ type: "combo-queued", stage: attack.stage + 1 });
    }
  }

  function advanceAttack(player, dt) {
    const attack = player.attack;
    if (!attack) return;
    const previous = attack.elapsed;
    attack.elapsed += dt;
    const activeAt = attack.spec.startup;
    const activeUntil = activeAt + attack.spec.active;
    if (previous < activeAt && attack.elapsed >= activeAt) {
      player.events.push({ type: "attack-active", kind: attack.kind, stage: attack.stage });
    }
    if (attack.elapsed >= activeUntil && previous < activeUntil) {
      player.events.push({ type: "attack-recovery", kind: attack.kind, stage: attack.stage });
    }
    const total = activeUntil + attack.spec.recovery;
    if (attack.elapsed >= total) {
      if (attack.kind === "combo" && attack.queued && attack.stage < 3) {
        const nextStage = attack.stage + 1;
        player.attack = {
          kind: "combo",
          stage: nextStage,
          elapsed: 0,
          queued: false,
          facing: attack.facing,
          spec: COMBO[nextStage - 1],
          hitTargets: []
        };
        player.events.push({ type: "attack-start", kind: "combo", stage: nextStage });
      } else {
        player.events.push({ type: "attack-end", kind: attack.kind, stage: attack.stage });
        player.attack = null;
      }
    }
  }


  function updateCrewMeleeHitbox(player, options) {
    player.hitbox = null;
    player.attackMoveScale = player.attack ? player.attack.spec.moveScale : 1;
    if (!player.attack) return null;
    const attack = player.attack;
    const activeStart = attack.spec.startup;
    const activeEnd = activeStart + attack.spec.active;
    if (attack.elapsed < activeStart || attack.elapsed >= activeEnd) return null;
    const opts = options || {};
    const scale = crewCombatClamp(opts.bodyScale === undefined ? 1 : opts.bodyScale, 0.5, 1.5);
    const reach = attack.spec.reach * scale;
    const height = attack.spec.height * scale;
    const face = attack.facing;
    const inner = 0.22 * scale;
    const width = reach + inner;
    const boxX = face > 0 ? player.x + inner : player.x - inner - width;
    player.hitbox = {
      kind: attack.kind,
      stage: attack.stage,
      x: boxX,
      y: player.y + attack.spec.y * scale,
      w: width,
      h: height,
      damage: attack.spec.damage,
      knockback: attack.spec.knockback
    };
    return player.hitbox;
  }

  // Combat-only tick for levels whose collision/locomotion is supplied by their
  // own geometry. Crew Core still owns attack states, combo windows, hitboxes,
  // recovery, hitstop and player combat state.
  function crewStepCombat(player, input, dt, options) {
    const intent = input || {};
    const opts = options || {};
    const delta = crewCombatClamp(dt, 0, 1 / 20);
    player.events = [];
    player.hitbox = null;
    player.frame += 1;

    if (player.hitstopRemaining > 0) {
      if (intent.meleeEdge) bufferComboInput(player);
      if (intent.fireEdge) player.beamPressWait = BEAM_PRESS_WAIT;
      player.hitstopRemaining = Math.max(0, player.hitstopRemaining - delta);
      updateState(player, 0);
      return player;
    }

    player.time += delta;
    crewMotionTick(player.feel, delta);
    player.dodgeCooldown = Math.max(0, player.dodgeCooldown - delta);
    player.dodgeRemaining = Math.max(0, player.dodgeRemaining - delta);
    player.invulnerableRemaining = Math.max(0, player.invulnerableRemaining - delta);
    player.hitstunRemaining = Math.max(0, player.hitstunRemaining - delta);
    player.landingRemaining = Math.max(0, player.landingRemaining - delta);
    player.recoil = Math.max(0, player.recoil - delta * 5.5);
    player.weaponPoseRemaining = Math.max(0, player.weaponPoseRemaining - delta);
    finishReload(player, player.time);
    crewFinishBeamReload(player);
    if (intent.moveX && crewCanAct(player)) player.facing = Math.sign(intent.moveX);
    if (intent.dodgeEdge && player.dodgeCooldown <= 0 && crewCanAct(player)) {
      const canCancel = !player.attack || player.attack.elapsed >= player.attack.spec.startup + player.attack.spec.active * 0.65;
      if (canCancel) {
        player.attack = null;
        player.dodgeRemaining = MOVE.dodgeDuration;
        player.dodgeCooldown = MOVE.dodgeCooldown;
        player.invulnerableRemaining = Math.max(player.invulnerableRemaining, MOVE.dodgeInvulnerability);
        player.vx = player.facing * MOVE.dodgeSpeed;
        player.events.push({ type: "dodge-start", duration: MOVE.dodgeDuration, invulnerable: MOVE.dodgeInvulnerability });
      }
    }
    if (player.dodgeRemaining > 0) {
      player.vx = player.facing * MOVE.dodgeSpeed;
    } else if (player.hitstunRemaining > 0) {
      player.vx = approach(player.vx, 0, 12 * delta);
    }
    player.aimY = crewCombatClamp(intent.moveY, -1, 1);
    if (crewCanAct(player)) {
      if (intent.reloadEdge) crewStartBeamReload(player, true);
    }
    if (crewBeamTrigger(player, intent, delta)) player.weaponPoseRemaining = 0.12;
    if (!player.grounded && player.vy < -0.35 && player.aimY > 0.55 &&
        crewCanAct(player) && !player.downwardActive && player.time >= player.downwardReadyAt) {
      player.downwardActive = true;
      player.downwardReadyAt = player.time + 0.9;
      player.events.push({ type: "downward-start", cooldown: 0.9 });
    }
    handleMeleeInput(player, intent);
    advanceAttack(player, delta);
    updateCrewMeleeHitbox(player, opts);
    updateState(player, delta);
    if (crewCanAct(player) && !player.attack && !player.downwardActive && crewBeamWeaponState(player).reloadUntil > player.time) {
      player.previousState = player.state;
      player.state = "weapon-reload";
    } else if (crewCanAct(player) && !player.attack && !player.downwardActive && player.weaponPoseRemaining > 0) {
      player.previousState = player.state;
      player.state = "weapon-fire";
    }
    return player;
  }

  function startReload(player, now, manual) {
    const profile = crewWeaponProfile(player);
    const state = crewWeaponState(player);
    if (state.reloadUntil > now || state.ammo >= profile.magazine || state.reserve <= 0) return false;
    state.reloadUntil = now + profile.reload;
    player.events.push({ type: "reload-start", weapon: profile.id, manual: !!manual });
    return true;
  }

  function finishReload(player, now) {
    const profile = crewWeaponProfile(player);
    const state = crewWeaponState(player);
    if (!state.reloadUntil || now < state.reloadUntil) return;
    const needed = profile.magazine - state.ammo;
    const loaded = Math.min(needed, state.reserve);
    state.ammo += loaded;
    state.reserve -= loaded;
    state.reloadUntil = 0;
    player.events.push({ type: "reload-end", weapon: profile.id, loaded: loaded });
  }

  function fireWeapon(player, input, now) {
    if (!crewCanAct(player)) return;
    const profile = crewWeaponProfile(player);
    const state = crewWeaponState(player);
    if (!input.fire || now < state.nextShotAt || state.reloadUntil > now) return;
    if (state.ammo <= 0) {
      startReload(player, now, false);
      return;
    }

    const moveY = crewCombatClamp(input.moveY, -1, 1);
    const angle = Math.atan2(-moveY * 0.42, player.facing);
    const muzzleX = player.x + player.facing * 0.52;
    const muzzleY = player.y + 0.92;
    const offsets = profile.pellets === 3 ? [-profile.spread, 0, profile.spread] : [0];

    offsets.forEach((offset) => {
      const radians = angle + offset * Math.PI / 180;
      const speed = profile.speed;
      const id = player.nextProjectileId++;
      player.projectiles.push({
        id: id,
        weapon: profile.id,
        x: muzzleX,
        y: muzzleY,
        vx: Math.cos(radians) * speed,
        vy: Math.sin(radians) * speed,
        damage: profile.damage,
        radius: profile.radius,
        ttl: profile.ttl,
        age: 0
      });
    });

    state.ammo = Math.max(0, state.ammo - 1);
    state.shots += 1;
    state.nextShotAt = now + profile.cadence;
    player.recoil = Math.min(2.2, player.recoil + profile.recoil);
    player.vx = crewCombatClamp(player.vx - player.facing * profile.recoil * 0.055, -12, 12);
    player.events.push({ type: "weapon-fired", weapon: profile.id, projectiles: profile.pellets });
    if (state.ammo === 0) startReload(player, now, false);
  }

  function updateProjectiles(player, dt) {
    player.projectiles = player.projectiles.filter((projectile) => {
      projectile.x += projectile.vx * dt;
      projectile.y += projectile.vy * dt;
      projectile.age += dt;
      projectile.ttl -= dt;
      return projectile.ttl > 0 && Math.abs(projectile.x - player.x) < 38;
    });
  }

  function landPlayer(player, surface) {
    player.groundY = Number(surface.y) || 0;
    player.supportSurface = surface;
    player.y = player.groundY;
    player.vy = 0;
    player.grounded = true;
    player.landingRemaining = MOVE.landingRecovery;
    player.events.push({ type: "land" });
    if (player.attack && player.attack.kind === "downward") {
      player.events.push({ type: "downward-land" });
    }
  }

  function resolveLanding(player, previousY, nextY, world) {
    if (player.vy > 0) return false;
    const surfaces = [{ x0: -Infinity, x1: Infinity, y: Number(world.floorY) || 0 }]
      .concat(Array.isArray(world.platforms) ? world.platforms : []);
    let landing = null;
    surfaces.forEach((surface) => {
      const x0 = Number(surface.x0);
      const x1 = Number(surface.x1);
      const y = Number(surface.y);
      if (!Number.isFinite(y) || player.x < x0 || player.x > x1) return;
      if (previousY >= y && nextY <= y && (!landing || y > landing.y)) landing = surface;
    });
    if (!landing) return false;
    landPlayer(player, landing);
    return true;
  }

  function updateState(player, dt) {
    let next = "idle";
    if (player.hitstopRemaining > 0) next = "hitstop";
    else if (player.hitstunRemaining > 0) next = "hitstun";
    else if (player.dodgeRemaining > 0) next = "dodge";
    else if (player.downwardActive) next = "downward-active";
    else if (player.attack) {
      const attack = player.attack;
      if (attack.elapsed < attack.spec.startup) next = "melee-startup";
      else if (attack.elapsed < attack.spec.startup + attack.spec.active) next = "melee-active";
      else next = "melee-recovery";
    } else if (crewWeaponState(player).reloadUntil > player.time) next = "weapon-reload";
    else if (!player.grounded) {
      if (player.vy > 1.35) next = "jump-rise";
      else if (player.vy < -1.35) next = "fall";
      else next = "apex";
    } else if (player.landingRemaining > 0) next = "land";
    else if (Math.abs(player.vx) >= 5.1) next = "run";
    else if (Math.abs(player.vx) >= 0.18) next = "walk";
    else next = "idle";

    if (next !== player.state) {
      player.previousState = player.state;
      player.state = next;
      player.stateTime = 0;
      player.events.push({ type: "state", from: player.previousState, to: next });
    } else {
      player.stateTime += dt;
    }
  }

  function stepCrewPlayer(player, input, dt, world) {
    const intent = input || {};
    const env = world || {};
    const delta = crewCombatClamp(dt, 0, 1 / 20);
    player.events = [];
    player.hitbox = null;
    player.frame += 1;

    if (player.hitstopRemaining > 0) {
      if (intent.meleeEdge) bufferComboInput(player);
      player.hitstopRemaining = Math.max(0, player.hitstopRemaining - delta);
      updateState(player, 0);
      return player;
    }

    player.time += delta;
    player.dodgeCooldown = Math.max(0, player.dodgeCooldown - delta);
    player.dodgeRemaining = Math.max(0, player.dodgeRemaining - delta);
    player.invulnerableRemaining = Math.max(0, player.invulnerableRemaining - delta);
    player.hitstunRemaining = Math.max(0, player.hitstunRemaining - delta);
    player.landingRemaining = Math.max(0, player.landingRemaining - delta);
    player.recoil = Math.max(0, player.recoil - delta * 5.5);
    finishReload(player, player.time);

    if (intent.moveX && crewCanAct(player)) player.facing = Math.sign(intent.moveX);
    player.aimY = crewCombatClamp(intent.moveY, -1, 1);

    if (intent.switchWeaponEdge && crewCanAct(player)) {
      player.weaponIndex = (player.weaponIndex + 1) % WEAPONS.length;
      player.events.push({ type: "weapon-switch", weapon: crewWeaponProfile(player).id });
    }
    if (intent.reloadEdge && crewCanAct(player)) startReload(player, player.time, true);

    if (intent.dodgeEdge && player.dodgeCooldown <= 0 && crewCanAct(player)) {
      const canCancel = !player.attack || player.attack.elapsed >= player.attack.spec.startup + player.attack.spec.active * 0.65;
      if (canCancel) {
        player.attack = null;
        player.dodgeRemaining = MOVE.dodgeDuration;
        player.dodgeCooldown = MOVE.dodgeCooldown;
        player.invulnerableRemaining = MOVE.dodgeInvulnerability;
        player.vx = player.facing * MOVE.dodgeSpeed;
        player.events.push({ type: "dodge-start" });
      }
    }

    const feel = window.BCMCrewCore.motion;
    const jumpHeld = !!intent.jump;
    const jumpEdge = !!intent.jumpEdge;
    const movementScale = player.attack ? player.attack.spec.moveScale : 1;
    if (player.dodgeRemaining > 0) {
      player.vx = player.facing * MOVE.dodgeSpeed;
    } else if (player.hitstunRemaining > 0) {
      player.vx = approach(player.vx, 0, 12 * delta);
    } else if (feel && feel.horizontal) {
      player.vx = feel.horizontal(player.vx, crewCombatClamp(intent.moveX, -1, 1) * movementScale, delta, player.grounded);
    } else {
      const target = crewCombatClamp(intent.moveX, -1, 1) * MOVE.runSpeed * movementScale;
      const rate = player.grounded ? (target ? 60 : 75) : (target ? 22 : 10);
      player.vx = approach(player.vx, target, rate * delta);
    }

    const previousX = player.x;
    const previousY = player.y;
    player.x += player.vx * delta;
    if (player.grounded && player.supportSurface) {
      const support = player.supportSurface;
      if (player.x < Number(support.x0) || player.x > Number(support.x1)) {
        player.grounded = false;
        player.events.push({ type: "ledge" });
      }
    }

    let jumped = false;
    if (feel && feel.jumpNow) {
      jumped = feel.jumpNow(player.feel, jumpEdge, player.grounded, delta);
    } else {
      if (player.grounded) player.feel.sinceGround = 0;
      else player.feel.sinceGround += delta;
      if (jumpEdge) player.feel.buffered = 0.13;
      else player.feel.buffered = Math.max(0, player.feel.buffered - delta);
      if (player.feel.buffered > 0 && (player.grounded || player.feel.sinceGround <= 0.1)) {
        player.feel.buffered = 0;
        player.feel.rising = true;
        jumped = true;
      }
    }

    if (jumped && player.hitstunRemaining <= 0 && player.dodgeRemaining <= 0) {
      player.vy = Number(env.jumpVelocity) || MOVE.jumpVelocity;
      player.grounded = false;
      player.landingRemaining = 0;
      player.events.push({ type: "jump" });
    }

    if (!player.grounded) {
      const gravity = Math.max(1, Number(env.gravity) || MOVE.gravity);
      if (feel && feel.fall) {
        player.vy = feel.fall(player.feel, player.vy, jumpHeld, gravity, delta);
      } else {
        if (player.feel.rising && !jumpHeld && !player.feel.cut && player.vy > 0) {
          player.vy *= 0.42;
          player.feel.cut = true;
        }
        const gravityScale = Math.abs(player.vy) < 1.3 && jumpHeld ? 0.6 : 1;
        player.vy = Math.max(-15, player.vy - gravity * gravityScale * delta);
      }
      const nextY = player.y + player.vy * delta;
      if (!resolveLanding(player, previousY, nextY, env)) player.y = nextY;
    } else {
      player.y = player.groundY;
      player.vy = 0;
    }

    handleMeleeInput(player, intent);
    advanceAttack(player, delta);
    updateCrewMeleeHitbox(player);

    fireWeapon(player, intent, player.time);
    updateProjectiles(player, delta);
    updateState(player, delta);
    player.previousX = previousX;
    player.previousY = previousY;
    return player;
  }

  function crewCanHitTarget(player, targetId) {
    if (!player || !player.attack) return false;
    return player.attack.hitTargets.indexOf(String(targetId)) < 0;
  }

  function crewFinishDownward(player) {
    if (!player) return false;
    const wasActive = !!player.downwardActive;
    player.downwardActive = false;
    return wasActive;
  }

  function crewReportMeleeHit(player, targetId) {
    if (!player || !player.attack || !player.hitbox) return false;
    const id = String(targetId);
    if (player.attack.hitTargets.indexOf(id) >= 0) return false;
    player.attack.hitTargets.push(id);
    player.hitstopRemaining = Math.max(player.hitstopRemaining, player.attack.spec.hitstop || MOVE.hitstop);
    player.events.push({ type: "melee-hit", target: id, damage: player.hitbox.damage });
    return true;
  }

  function crewReportProjectileHit(player, projectileId, targetId) {
    const index = player.projectiles.findIndex((projectile) => projectile.id === projectileId);
    if (index < 0) return null;
    const projectile = player.projectiles[index];
    player.projectiles.splice(index, 1);
    player.hitstopRemaining = Math.max(player.hitstopRemaining, projectile.weapon === "rail" ? 0.045 : 0.022);
    player.events.push({ type: "projectile-hit", target: String(targetId), damage: projectile.damage, weapon: projectile.weapon });
    return projectile.damage;
  }

  function crewReceiveHit(player, knockbackX, knockbackY, invulnerabilitySeconds) {
    if (!player || player.invulnerableRemaining > 0) return false;
    player.hitstunRemaining = MOVE.hitstun;
    player.invulnerableRemaining = Math.max(
      player.invulnerableRemaining,
      Number(invulnerabilitySeconds) > 0 ? Number(invulnerabilitySeconds) : MOVE.hitInvulnerability
    );
    player.vx = Number(knockbackX) || 0;
    player.vy = Number(knockbackY) || 0;
    player.grounded = false;
    player.attack = null;
    player.downwardActive = false;
    player.dodgeRemaining = 0;
    player.weaponPoseRemaining = 0;
    player.events.push({ type: "player-hit", invulnerable: player.invulnerableRemaining });
    return true;
  }

  function crewTakeDamage(player, amount, knockbackX, knockbackY, invulnerabilitySeconds) {
    if (!player || player.invulnerableRemaining > 0) return false;
    const damage = Math.max(1, Math.floor(Number(amount) || 1));
    if (!crewReceiveHit(player, knockbackX, knockbackY, invulnerabilitySeconds)) return false;
    player.hp = Math.max(0, player.hp - damage);
    player.events.push({ type: "player-health", hp: player.hp, maxHp: player.maxHp, damage: damage });
    return true;
  }

  function crewRestoreHealth(player, amount) {
    if (!player) return 0;
    player.hp = Math.min(player.maxHp, player.hp + Math.max(1, Math.floor(Number(amount) || 1)));
    player.events.push({ type: "player-heal", hp: player.hp, maxHp: player.maxHp });
    return player.hp;
  }

  function crewRespawnPlayer(player, x, y, invulnerabilitySeconds) {
    if (!player) return false;
    player.x = Number(x) || 0;
    player.y = Number(y) || 0;
    player.vx = 0;
    player.vy = 0;
    player.grounded = true;
    player.attack = null;
    player.hitbox = null;
    player.downwardActive = false;
    player.dodgeRemaining = 0;
    player.dodgeCooldown = 0;
    player.hitstunRemaining = 0;
    player.hitstopRemaining = 0;
    player.hp = player.maxHp;
    player.invulnerableRemaining = Math.max(0, Number(invulnerabilitySeconds) || 0);
    if (window.BCMCrewCore?.motion?.land) window.BCMCrewCore.motion.land(player.feel);
    player.beamVisualImpulse=null;
    player.events = [{ type: "player-respawn" }];
    return true;
  }

  function crewPlayerSnapshot(player) {
    const profile = crewWeaponProfile(player);
    const state = crewWeaponState(player);
    return {
      x: player.x,
      y: player.y,
      vx: player.vx,
      vy: player.vy,
      grounded: player.grounded,
      facing: player.facing,
      state: player.state,
      attackKind: player.attack ? player.attack.kind : null,
      comboStage: player.attack ? player.attack.stage : 0,
      attackElapsed: player.attack ? player.attack.elapsed : 0,
      ammo: state.ammo,
      reserve: state.reserve,
      weapon: profile.id,
      reloading: state.reloadUntil > player.time,
      projectiles: player.projectiles.length,
      invulnerable: player.invulnerableRemaining > 0,
      hp: player.hp,
      maxHp: player.maxHp,
      beamWeapon: crewBeamWeaponProfile(player).id,
      beamAmmo: crewBeamWeaponState(player).ammo,
      beamReserve: crewBeamWeaponState(player).reserve,
      beamReloading: crewBeamWeaponState(player).reloadUntil > player.time,
      downwardActive: !!player.downwardActive
    };
  }


  window.BCMCrewCore = {

    motion: CREW_MOTION_API,
    dampedImpulse: dampedImpulse,
    createCrewPlayer: createCrewPlayer,
    stepCrewPlayer: stepCrewPlayer,
    crewStepCombat: crewStepCombat,
    crewCanHitTarget: crewCanHitTarget,
    crewReportMeleeHit: crewReportMeleeHit,
    crewFinishDownward: crewFinishDownward,
    crewReportProjectileHit: crewReportProjectileHit,
    crewReceiveHit: crewReceiveHit,
    crewTakeDamage: crewTakeDamage,
    crewRestoreHealth: crewRestoreHealth,
    crewRespawnPlayer: crewRespawnPlayer,
    crewPlayerSnapshot: crewPlayerSnapshot,
    crewWeaponProfile: crewWeaponProfile,
    crewWeaponState: crewWeaponState,
    crewBeamWeaponProfile: crewBeamWeaponProfile,
    crewBeamWeaponState: crewBeamWeaponState,
    crewSetBeamWeapon: crewSetBeamWeapon,
    CREW_BEAM_WEAPONS: CREW_BEAM_WEAPONS,
    CREW_COMBAT_MOVE: MOVE,
    CREW_COMBAT_COMBO: COMBO,
    CREW_COMBAT_ATTACKS: ATTACKS,
    CREW_COMBAT_WEAPONS: WEAPONS,
    createCrewControls: createCrewControls,
    crewLedgeStep: crewLedgeStep,
    crewBodyDimensions: crewBodyDimensions,
    crewFindLedge: crewFindLedge,
    crewGripPose: crewGripPose,
    crewMantlePose: crewMantlePose,
    crewArmBones: crewArmBones,
    crewWorldHitbox: crewWorldHitbox,
    crewTraceHorizontal: crewTraceHorizontal,
    speciesMotion: speciesMotion,
    crewSize: crewSize,
    facingFactor: facingFactor,
    readCrewProfile: readCrewProfile,
    applyPlatformSprite: applyPlatformSprite,
    crewFace: crewFace,
    crewArtLooksLeft: crewArtLooksLeft,
    crewSpritePose: crewSpritePose,
    measureLegGap: measureLegGap,
    measureArmGaps: measureArmGaps,
    crewLegParts: crewLegParts,
    crewFigureLayout: crewFigureLayout,
    createCrewLegs: createCrewLegs,
    controlScheme: controlScheme,
    padKeysFor: padKeysFor,
    padFlightAxes: padFlightAxes,
    paintCrewModel: paintCrewModel,
    padButtonDown: padButtonDown,
    nextMenuFocus: nextMenuFocus,
    applyCrewFigure: applyCrewFigure,
    crewFigureJointPoint: crewFigureJointPoint,
    crewHeldWeaponPose: crewHeldWeaponPose,
    disposeCrewFigureTexture: disposeCrewFigureTexture,
    officialCrewCutoutUrl: officialCrewCutoutUrl,
    bundledCutoutUrl: bundledCutoutUrl,
    defaultCrew: defaultCrew,
    crewAboard: crewAboard,
    crewCutout: crewCutout,
    crewSolid: crewSolid,
    crewSolidSource: crewSolidSource,
    prepareCrewSolids: prepareCrewSolids,
    crewSolidModel: crewSolidModel,
    poseCrewSolid: poseCrewSolid,
    mantleCrewSolid: mantleCrewSolid,
    disposeCrewSolid: disposeCrewSolid,
    requestCrewTexture: requestCrewTexture,
    loadCrewTexture: loadCrewTexture
  };
})();
