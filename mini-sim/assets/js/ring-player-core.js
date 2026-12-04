/* BCM4SA Ring Player Core — isolated, deterministic player mechanics.
 * This module is deliberately independent of Ring rooms, mobs, bosses, and THREE.
 * It is loaded after ring-feel.js and is used by the standalone player training lab.
 */
(function (root) {
  "use strict";

  const MOVE = Object.freeze({
    runSpeed: 7.2,
    jumpVelocity: 8.8,
    gravity: 21,
    landingRecovery: 0.075,
    dodgeSpeed: 11.5,
    dodgeDuration: 0.22,
    dodgeCooldown: 0.62,
    dodgeInvulnerability: 0.16,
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

  const clamp = (value, low, high) => Math.max(low, Math.min(high, Number(value) || 0));
  const approach = (value, target, amount) => {
    if (Math.abs(target - value) <= amount) return target;
    return value + Math.sign(target - value) * amount;
  };

  function weaponProfile(player) {
    return WEAPONS[clamp(player.weaponIndex, 0, WEAPONS.length - 1)];
  }

  function weaponState(player) {
    const profile = weaponProfile(player);
    return player.weapons[profile.id];
  }

  function createPlayer(options) {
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
      state: "idle",
      previousState: "idle",
      stateTime: 0,
      time: 0,
      frame: 0,
      feel: root.BCMRingFeel && root.BCMRingFeel.state ? root.BCMRingFeel.state() : { sinceGround: 0, buffered: 0, rising: false, cut: false },
      attack: null,
      hitbox: null,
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
      aimY: 0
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

  function handleMeleeInput(player, input) {
    if (!input.meleeEdge) return;
    if (!player.attack) {
      if (player.hitstunRemaining <= 0 && player.dodgeRemaining <= 0) beginAttack(player, input);
      return;
    }
    const attack = player.attack;
    if (attack.kind !== "combo" || attack.stage >= 3 || attack.queued) return;
    if (attack.elapsed >= attack.spec.comboOpen && attack.elapsed <= attack.spec.comboClose) {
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

  function startReload(player, now, manual) {
    const profile = weaponProfile(player);
    const state = weaponState(player);
    if (state.reloadUntil > now || state.ammo >= profile.magazine || state.reserve <= 0) return false;
    state.reloadUntil = now + profile.reload;
    player.events.push({ type: "reload-start", weapon: profile.id, manual: !!manual });
    return true;
  }

  function finishReload(player, now) {
    const profile = weaponProfile(player);
    const state = weaponState(player);
    if (!state.reloadUntil || now < state.reloadUntil) return;
    const needed = profile.magazine - state.ammo;
    const loaded = Math.min(needed, state.reserve);
    state.ammo += loaded;
    state.reserve -= loaded;
    state.reloadUntil = 0;
    player.events.push({ type: "reload-end", weapon: profile.id, loaded: loaded });
  }

  function fireWeapon(player, input, now) {
    const profile = weaponProfile(player);
    const state = weaponState(player);
    if (!input.fire || now < state.nextShotAt || state.reloadUntil > now) return;
    if (state.ammo <= 0) {
      startReload(player, now, false);
      return;
    }

    const moveY = clamp(input.moveY, -1, 1);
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
    player.vx = clamp(player.vx - player.facing * profile.recoil * 0.055, -12, 12);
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
    else if (player.attack) {
      const attack = player.attack;
      if (attack.elapsed < attack.spec.startup) next = "melee-startup";
      else if (attack.elapsed < attack.spec.startup + attack.spec.active) next = "melee-active";
      else next = "melee-recovery";
    } else if (weaponState(player).reloadUntil > player.time) next = "weapon-reload";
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

  function stepPlayer(player, input, dt, world) {
    const intent = input || {};
    const env = world || {};
    const delta = clamp(dt, 0, 1 / 20);
    player.events = [];
    player.hitbox = null;
    player.frame += 1;

    if (player.hitstopRemaining > 0) {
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

    if (intent.moveX) player.facing = Math.sign(intent.moveX);
    player.aimY = clamp(intent.moveY, -1, 1);

    if (intent.switchWeaponEdge) {
      player.weaponIndex = (player.weaponIndex + 1) % WEAPONS.length;
      player.events.push({ type: "weapon-switch", weapon: weaponProfile(player).id });
    }
    if (intent.reloadEdge) startReload(player, player.time, true);

    if (intent.dodgeEdge && player.dodgeCooldown <= 0 && player.hitstunRemaining <= 0) {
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

    const feel = root.BCMRingFeel;
    const jumpHeld = !!intent.jump;
    const jumpEdge = !!intent.jumpEdge;
    const movementScale = player.attack ? player.attack.spec.moveScale : 1;
    if (player.dodgeRemaining > 0) {
      player.vx = player.facing * MOVE.dodgeSpeed;
    } else if (player.hitstunRemaining > 0) {
      player.vx = approach(player.vx, 0, 12 * delta);
    } else if (feel && feel.horizontal) {
      player.vx = feel.horizontal(player.vx, clamp(intent.moveX, -1, 1) * movementScale, delta, player.grounded);
    } else {
      const target = clamp(intent.moveX, -1, 1) * MOVE.runSpeed * movementScale;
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

    if (player.attack) {
      const attack = player.attack;
      const activeStart = attack.spec.startup;
      const activeEnd = activeStart + attack.spec.active;
      if (attack.elapsed >= activeStart && attack.elapsed < activeEnd) {
        const face = attack.facing;
        const boxX = face > 0 ? player.x + 0.22 : player.x - attack.spec.reach - 0.22;
        player.hitbox = {
          kind: attack.kind,
          stage: attack.stage,
          x: boxX,
          y: player.y + attack.spec.y,
          w: attack.spec.reach + 0.22,
          h: attack.spec.height,
          damage: attack.spec.damage,
          knockback: attack.spec.knockback
        };
      }
    }

    fireWeapon(player, intent, player.time);
    updateProjectiles(player, delta);
    updateState(player, delta);
    player.previousX = previousX;
    player.previousY = previousY;
    return player;
  }

  function reportMeleeHit(player, targetId) {
    if (!player || !player.attack || !player.hitbox) return false;
    const id = String(targetId);
    if (player.attack.hitTargets.indexOf(id) >= 0) return false;
    player.attack.hitTargets.push(id);
    player.hitstopRemaining = Math.max(player.hitstopRemaining, player.attack.spec.hitstop || MOVE.hitstop);
    player.events.push({ type: "melee-hit", target: id, damage: player.hitbox.damage });
    return true;
  }

  function reportProjectileHit(player, projectileId, targetId) {
    const index = player.projectiles.findIndex((projectile) => projectile.id === projectileId);
    if (index < 0) return null;
    const projectile = player.projectiles[index];
    player.projectiles.splice(index, 1);
    player.hitstopRemaining = Math.max(player.hitstopRemaining, projectile.weapon === "rail" ? 0.045 : 0.022);
    player.events.push({ type: "projectile-hit", target: String(targetId), damage: projectile.damage, weapon: projectile.weapon });
    return projectile.damage;
  }

  function receiveHit(player, knockbackX, knockbackY) {
    player.hitstunRemaining = MOVE.hitstun;
    player.vx = Number(knockbackX) || 0;
    player.vy = Number(knockbackY) || 0;
    player.grounded = false;
    player.attack = null;
    player.events.push({ type: "player-hit" });
    return player;
  }

  function snapshot(player) {
    const profile = weaponProfile(player);
    const state = weaponState(player);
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
      invulnerable: player.invulnerableRemaining > 0
    };
  }

  const api = {
    MOVE: MOVE,
    COMBO: COMBO,
    ATTACKS: ATTACKS,
    WEAPONS: WEAPONS,
    createPlayer: createPlayer,
    stepPlayer: stepPlayer,
    reportMeleeHit: reportMeleeHit,
    reportProjectileHit: reportProjectileHit,
    receiveHit: receiveHit,
    snapshot: snapshot,
    weaponProfile: weaponProfile,
    weaponState: weaponState
  };

  root.BCMRingPlayerCore = api;
  if (typeof module === "object" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : this);
