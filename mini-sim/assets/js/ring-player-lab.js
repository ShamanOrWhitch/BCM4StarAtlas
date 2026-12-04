(function () {
  "use strict";

  const canvas = document.getElementById("ring-lab-canvas");
  if (!canvas || !window.BCMRingPlayerCore) return;
  const ctx = canvas.getContext("2d");
  const Core = window.BCMRingPlayerCore;
  const readouts = {
    state: document.querySelector("[data-player-state]"),
    movement: document.querySelector("[data-movement-probe]"),
    combat: document.querySelector("[data-combat-probe]"),
    weapon: document.querySelector("[data-weapon-probe]"),
    log: document.querySelector("[data-lab-log]")
  };

  const DT_MAX = 1 / 20;
  const SCALE = 49;
  const FLOOR_Y = 466;
  const held = { keyboard: new Set(), touch: new Set(), pad: new Set() };
  const pressed = new Set();
  const previousPad = new Set();
  let player = Core.createPlayer({ x: 2.2, y: 0 });
  let time = 0;
  let lastFrame = 0;
  let frames = 0;
  let totalFrameTime = 0;
  let meleeHits = 0;
  let projectileHits = 0;
  let shots = 0;
  let lastEvent = "Waiting for input…";

  const platforms = [{ x0: 10.8, x1: 14.4, y: 1.25 }];
  const targets = [
    { id: "static-probe", label: "STATIC PROBE", x: 7.2, baseX: 7.2, y: 0, w: 0.62, h: 1.36, hits: 0, flash: 0, moving: false },
    { id: "moving-probe", label: "MOVING PROBE", x: 14.3, baseX: 14.3, y: 0, w: 0.62, h: 1.36, hits: 0, flash: 0, moving: true }
  ];

  function active(action) {
    return held.keyboard.has(action) || held.touch.has(action) || held.pad.has(action);
  }

  function setSource(source, action, down) {
    const was = active(action);
    if (down) held[source].add(action);
    else held[source].delete(action);
    const now = active(action);
    if (!was && now) pressed.add(action);
  }

  const keyActions = {
    ArrowLeft: "left", KeyA: "left",
    ArrowRight: "right", KeyD: "right",
    ArrowDown: "down", KeyS: "down",
    ArrowUp: "jump", Space: "jump", KeyW: "jump",
    KeyJ: "melee", KeyF: "melee",
    KeyK: "fire", KeyQ: "fire",
    ShiftLeft: "dodge", ShiftRight: "dodge", KeyC: "dodge",
    KeyE: "switch", KeyR: "reload"
  };

  window.addEventListener("keydown", (event) => {
    const action = keyActions[event.code];
    if (!action) return;
    event.preventDefault();
    if (!event.repeat) setSource("keyboard", action, true);
  });
  window.addEventListener("keyup", (event) => {
    const action = keyActions[event.code];
    if (action) {
      event.preventDefault();
      setSource("keyboard", action, false);
    }
  });
  window.addEventListener("blur", () => {
    Object.keys(held).forEach((source) => held[source].clear());
    pressed.clear();
    previousPad.clear();
  });

  document.querySelectorAll("[data-action]").forEach((button) => {
    const action = button.getAttribute("data-action");
    if (action === "reset") {
      button.addEventListener("click", resetLab);
      return;
    }
    button.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      if (button.setPointerCapture) button.setPointerCapture(event.pointerId);
      button.classList.add("active");
      setSource("touch", action, true);
    });
    const release = (event) => {
      event.preventDefault();
      button.classList.remove("active");
      setSource("touch", action, false);
    };
    button.addEventListener("pointerup", release);
    button.addEventListener("pointercancel", release);
    button.addEventListener("lostpointercapture", release);
  });

  function updateGamepad() {
    if (!navigator.getGamepads) return { x: 0, y: 0 };
    const pads = navigator.getGamepads();
    const pad = Array.from(pads || []).find((candidate) => candidate && candidate.connected);
    const actions = new Set();
    let x = 0, y = 0;
    if (pad) {
      x = Math.abs(pad.axes[0] || 0) < 0.2 ? 0 : pad.axes[0];
      y = Math.abs(pad.axes[1] || 0) < 0.2 ? 0 : pad.axes[1];
      const buttonDown = (index) => {
        const button = pad.buttons && pad.buttons[index];
        return !!button && (button.pressed || Number(button.value) > 0.28);
      };
      if (buttonDown(14)) actions.add("left");
      if (buttonDown(15)) actions.add("right");
      if (buttonDown(13)) actions.add("down");
      if (buttonDown(0)) actions.add("jump");
      if (buttonDown(2)) actions.add("melee");
      if (buttonDown(7)) actions.add("fire");
      if (buttonDown(1)) actions.add("dodge");
      if (buttonDown(5)) actions.add("switch");
      if (buttonDown(4)) actions.add("reload");
    }
    const all = new Set([...held.pad, ...actions]);
    all.forEach((action) => setSource("pad", action, actions.has(action)));
    return { x: x, y: y };
  }

  function buildIntent() {
    const padAxis = updateGamepad();
    const moveX = Math.max(-1, Math.min(1, (active("right") ? 1 : 0) - (active("left") ? 1 : 0) + padAxis.x));
    const moveY = Math.max(-1, Math.min(1, (active("down") ? 1 : 0) + padAxis.y));
    const intent = {
      moveX: moveX,
      moveY: moveY,
      jump: active("jump"),
      jumpEdge: pressed.has("jump"),
      meleeEdge: pressed.has("melee"),
      fire: active("fire"),
      dodgeEdge: pressed.has("dodge"),
      switchWeaponEdge: pressed.has("switch"),
      reloadEdge: pressed.has("reload")
    };
    pressed.clear();
    return intent;
  }

  function overlaps(a, b) {
    return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
  }

  function targetRect(target) {
    return { x: target.x - target.w / 2, y: target.y, w: target.w, h: target.h };
  }

  function applyTargetHit(target, damage, kind) {
    target.hits += damage;
    target.flash = 0.18;
    if (kind === "melee") meleeHits += 1;
    else projectileHits += 1;
    lastEvent = target.label + " // +" + damage + " HIT";
  }

  function resolveHits() {
    if (player.hitbox) {
      targets.forEach((target) => {
        if (!overlaps(player.hitbox, targetRect(target))) return;
        if (Core.reportMeleeHit(player, target.id)) applyTargetHit(target, player.hitbox.damage, "melee");
      });
    }

    player.projectiles.slice().forEach((projectile) => {
      const shot = { x: projectile.x - projectile.radius, y: projectile.y - projectile.radius, w: projectile.radius * 2, h: projectile.radius * 2 };
      const target = targets.find((candidate) => overlaps(shot, targetRect(candidate)));
      if (!target) return;
      const damage = Core.reportProjectileHit(player, projectile.id, target.id);
      if (damage !== null) applyTargetHit(target, damage, "weapon");
    });
  }

  function resetLab() {
    player = Core.createPlayer({ x: 2.2, y: 0 });
    targets.forEach((target) => { target.hits = 0; target.flash = 0; });
    time = 0;
    meleeHits = 0;
    projectileHits = 0;
    shots = 0;
    lastEvent = "Training probes reset";
    updateReadouts();
  }

  function worldX(value, camera) {
    return canvas.width * 0.34 + (value - camera) * SCALE;
  }
  function worldY(value) {
    return FLOOR_Y - value * SCALE;
  }

  function drawBackground() {
    const gradient = ctx.createLinearGradient(0, 0, 0, canvas.height);
    gradient.addColorStop(0, "#18283a");
    gradient.addColorStop(1, "#0a111a");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#ffffff";
    for (let i = 0; i < 62; i += 1) {
      const x = (i * 173 + 41) % canvas.width;
      const y = (i * 67 + 21) % 320;
      ctx.globalAlpha = 0.12 + (i % 4) * 0.06;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.globalAlpha = 1;
  }

  function drawArena(camera) {
    const ground = worldY(0);
    ctx.fillStyle = "#172b3c";
    ctx.fillRect(0, ground, canvas.width, canvas.height - ground);
    ctx.strokeStyle = "#7892aa";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, ground);
    ctx.lineTo(canvas.width, ground);
    ctx.stroke();

    for (let x = Math.floor(camera) - 2; x < camera + 28; x += 1) {
      const sx = worldX(x, camera);
      ctx.strokeStyle = "#273d51";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(sx, ground);
      ctx.lineTo(sx, ground + 9);
      ctx.stroke();
    }

    const platformLeft = worldX(10.8, camera);
    const platformRight = worldX(14.4, camera);
    const platformTop = worldY(1.25);
    ctx.fillStyle = "#42556a";
    ctx.fillRect(platformLeft, platformTop, platformRight - platformLeft, 10);
    ctx.fillStyle = "#8ca4bb";
    ctx.fillRect(platformLeft, platformTop, platformRight - platformLeft, 3);
    ctx.fillStyle = "#91a5b8";
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillText("JUMP / AIR CONTROL TEST", platformLeft, platformTop - 12);

    ctx.fillStyle = "#526b82";
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillText("ACCEL", worldX(1.4, camera), ground - 15);
    ctx.fillText("MELEE", worldX(5.7, camera), ground - 15);
    ctx.fillText("WEAPON", worldX(8.5, camera), ground - 15);
  }

  function drawTarget(target, camera) {
    const x = worldX(target.x, camera);
    const base = worldY(target.y);
    const width = target.w * SCALE;
    const height = target.h * SCALE;
    ctx.save();
    ctx.translate(x, base);
    ctx.fillStyle = target.flash > 0 ? "#ffd68a" : "#6e879d";
    ctx.fillRect(-width / 2, -height, width, height);
    ctx.fillStyle = "#26384b";
    ctx.fillRect(-width * 0.33, -height * 0.82, width * 0.66, height * 0.28);
    ctx.fillStyle = "#f1f5fa";
    ctx.fillRect(-width * 0.2, -height * 0.72, width * 0.11, width * 0.11);
    ctx.fillRect(width * 0.09, -height * 0.72, width * 0.11, width * 0.11);
    ctx.strokeStyle = "#9cb5cc";
    ctx.lineWidth = 2;
    ctx.strokeRect(-width / 2, -height, width, height);
    ctx.fillStyle = "#c7d6e6";
    ctx.font = "10px ui-monospace, monospace";
    ctx.textAlign = "center";
    ctx.fillText(target.label, 0, -height - 18);
    ctx.fillText("HITS " + target.hits, 0, -height - 5);
    ctx.restore();
  }

  function drawPlayer(camera) {
    const x = worldX(player.x, camera);
    const foot = worldY(player.y);
    const face = player.facing || 1;
    const speed = Math.abs(player.vx);
    const cycle = time * (player.state === "run" ? 13 : 7);
    const swing = Math.sin(cycle) * (player.state === "run" ? 0.42 : 0.2);
    const activeAttack = player.state === "melee-active";
    const startup = player.state === "melee-startup";
    const rising = player.state === "jump-rise";
    const falling = player.state === "fall";
    const recovery = player.state === "melee-recovery";
    const dodge = player.state === "dodge";
    const bob = player.grounded ? (player.state === "idle" ? Math.sin(time * 2.2) * 1.4 : Math.abs(swing) * 2.5) : 0;
    const torsoTilt = dodge ? face * 0.28 : (rising ? -face * 0.08 : 0);

    ctx.save();
    ctx.translate(x, foot + bob);
    ctx.scale(face, 1);
    ctx.rotate(torsoTilt);

    ctx.fillStyle = "#0008";
    ctx.beginPath();
    ctx.ellipse(0, 2, 22, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    const body = "#d8e5f1";
    const accent = "#62c6d2";
    ctx.strokeStyle = body;
    ctx.fillStyle = body;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Original placeholder rig: pose silhouettes are driven by the same normalized state labels as the core.
    ctx.beginPath();
    ctx.arc(0, -65, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(0, -51);
    ctx.lineTo(0, -25);
    ctx.stroke();

    let armAngle = startup ? -0.82 : activeAttack ? 0.82 : recovery ? -0.3 : swing;
    let armY = -44;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(0, armY);
    ctx.lineTo(12 + Math.cos(armAngle) * 22, armY + Math.sin(armAngle) * 19);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, armY);
    ctx.lineTo(-13 + swing * 12, armY + 18);
    ctx.stroke();

    let legSwing = dodge ? 0.65 : rising ? 0.35 : falling ? -0.32 : swing;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(legSwing * 18 - 8, -11);
    ctx.lineTo(legSwing * 22 - 10, -2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, -25);
    ctx.lineTo(-legSwing * 18 + 8, -11);
    ctx.lineTo(-legSwing * 22 + 10, -2);
    ctx.stroke();

    if (activeAttack) {
      ctx.strokeStyle = "#ffbf73";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(8, -43);
      ctx.lineTo(39, -41);
      ctx.stroke();
      ctx.fillStyle = "#ffbf73";
      ctx.beginPath();
      ctx.arc(42, -41, 4, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.strokeStyle = accent;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(10, -43);
      ctx.lineTo(28, -36);
      ctx.stroke();
    }

    if (player.weaponIndex >= 0) {
      ctx.fillStyle = player.weaponIndex === 1 ? "#f0b96a" : player.weaponIndex === 2 ? "#c18bff" : "#72d8e6";
      ctx.fillRect(26, -48, player.weaponIndex === 2 ? 27 : 19, 7);
      ctx.fillRect(28, -41, 6, 9);
      if (player.recoil > 0.04) {
        ctx.globalAlpha = Math.min(0.8, player.recoil * 0.45);
        ctx.fillRect(44, -52, 13, 14);
        ctx.globalAlpha = 1;
      }
    }

    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -65, 15, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.restore();

    if (player.hitbox) {
      const hb = player.hitbox;
      const left = worldX(hb.x, camera);
      const top = worldY(hb.y + hb.h);
      ctx.fillStyle = "#ff9f4b33";
      ctx.fillRect(left, top, hb.w * SCALE, hb.h * SCALE);
      ctx.strokeStyle = "#ffc177";
      ctx.lineWidth = 2;
      ctx.strokeRect(left, top, hb.w * SCALE, hb.h * SCALE);
    }

    ctx.fillStyle = "#eef4fb";
    ctx.font = "11px ui-monospace, monospace";
    ctx.fillText("P1", x - 8, foot - 94);
  }

  function drawProjectiles(camera) {
    player.projectiles.forEach((shot) => {
      const x = worldX(shot.x, camera);
      const y = worldY(shot.y);
      const color = shot.weapon === "scatter" ? "#ffcb77" : shot.weapon === "rail" ? "#caa0ff" : "#7be4ed";
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = shot.weapon === "rail" ? 5 : shot.weapon === "scatter" ? 3 : 2;
      ctx.beginPath();
      ctx.moveTo(x - shot.vx * 0.012, y - shot.vy * 0.012);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, Math.max(2, shot.radius * SCALE), 0, Math.PI * 2);
      ctx.fill();
    });
  }

  function drawOverlay() {
    ctx.fillStyle = "#d7e4f2";
    ctx.font = "12px ui-monospace, monospace";
    ctx.fillText("RING PLAYER LAB  //  " + player.state.toUpperCase(), 18, 25);
    ctx.fillStyle = "#91a7be";
    ctx.font = "10px ui-monospace, monospace";
    ctx.fillText("NO ENEMY AI  ·  NO BOSS RULES  ·  DETERMINISTIC TRAINING PROBES", 18, 43);

    const attack = player.attack;
    const barX = 18, barY = canvas.height - 28, barW = 250, barH = 8;
    ctx.fillStyle = "#24374b";
    ctx.fillRect(barX, barY, barW, barH);
    if (attack) {
      const total = attack.spec.startup + attack.spec.active + attack.spec.recovery;
      const startupW = barW * attack.spec.startup / total;
      const activeW = barW * attack.spec.active / total;
      ctx.fillStyle = "#6b8299";
      ctx.fillRect(barX, barY, startupW, barH);
      ctx.fillStyle = "#ffc177";
      ctx.fillRect(barX + startupW, barY, activeW, barH);
      ctx.fillStyle = "#455c72";
      ctx.fillRect(barX + startupW + activeW, barY, barW - startupW - activeW, barH);
      ctx.fillStyle = "#ecf3fa";
      ctx.fillText("STARTUP / ACTIVE / RECOVERY", barX, barY - 7);
    } else {
      ctx.fillStyle = "#6b8299";
      ctx.fillRect(barX, barY, barW, barH);
      ctx.fillStyle = "#ecf3fa";
      ctx.fillText("ATTACK TIMELINE — WAITING", barX, barY - 7);
    }
  }

  function updateReadouts() {
    const s = Core.snapshot(player);
    const weapon = Core.weaponProfile(player);
    const weaponState = Core.weaponState(player);
    if (readouts.state) readouts.state.textContent = s.state.toUpperCase();
    if (readouts.movement) readouts.movement.textContent = Math.abs(s.vx).toFixed(2) + " m/s · " + s.y.toFixed(2) + " m";
    if (readouts.combat) readouts.combat.textContent = s.attackKind ? s.attackKind.toUpperCase() + " " + (s.comboStage || "—") + " · " + meleeHits + "M/" + projectileHits + "W" : meleeHits + "M/" + projectileHits + "W HITS";
    if (readouts.weapon) {
      const reload = weaponState.reloadUntil > player.time ? " · RELOAD" : "";
      readouts.weapon.textContent = weapon.label + " · " + weaponState.ammo + "/" + weaponState.reserve + reload;
    }
    if (readouts.log) readouts.log.textContent = lastEvent + " · FRAME " + frames;
  }

  function render() {
    const camera = Math.max(0, player.x - 6.2);
    drawBackground();
    drawArena(camera);
    targets.forEach((target) => drawTarget(target, camera));
    drawProjectiles(camera);
    drawPlayer(camera);
    drawOverlay();
  }

  function tick(now) {
    if (!lastFrame) lastFrame = now;
    const dt = Math.min(DT_MAX, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    time += dt;
    frames += 1;
    totalFrameTime += dt;

    const intent = buildIntent();
    player = Core.stepPlayer(player, intent, dt || 1 / 60, {
      floorY: 0,
      gravity: 21,
      jumpVelocity: 8.8,
      platforms: platforms
    });

    targets.forEach((target) => {
      target.flash = Math.max(0, target.flash - dt);
      if (target.moving) target.x = target.baseX + Math.sin(time * 1.25) * 1.45;
    });
    resolveHits();

    player.events.forEach((event) => {
      if (event.type === "weapon-fired") shots += 1;
      if (event.type === "attack-start") lastEvent = event.kind.toUpperCase() + (event.stage ? " COMBO " + event.stage : " ATTACK");
      else if (event.type === "dodge-start") lastEvent = "DODGE // " + Core.MOVE.dodgeInvulnerability.toFixed(2) + "s EVADE WINDOW";
      else if (event.type === "reload-start") lastEvent = "RELOAD // " + event.weapon.toUpperCase();
      else if (event.type === "weapon-switch") lastEvent = "WEAPON // " + event.weapon.toUpperCase();
      else if (event.type === "jump") lastEvent = "JUMP // VARIABLE HEIGHT";
    });

    render();
    updateReadouts();
    requestAnimationFrame(tick);
  }

  updateReadouts();
  requestAnimationFrame(tick);
})();
