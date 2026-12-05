import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const corePath = new URL("../mini-sim/assets/js/crew-core.js", import.meta.url);
const labHtmlPath = new URL("../mini-sim/ring-player-lab.html", import.meta.url);

function loadCore() {
  const box = { window: {}, console, Promise, Map, Set, Math, Number, String, Array, Object };
  vm.createContext(box);
  vm.runInContext(readFileSync(corePath, "utf8"), box, { filename: "crew-core.js" });
  return box.window.BCMCrewCore;
}

const DT = 1 / 60;
const floor = { floorY: 0 };
const frames = (core, player, count, input) => {
  for (let i = 0; i < count; i += 1) core.stepCrewPlayer(player, typeof input === "function" ? input(i) : (input || {}), DT, floor);
};
const combatFrames = (core, player, count, input) => {
  for (let i = 0; i < count; i += 1) core.crewStepCombat(player, typeof input === "function" ? input(i) : (input || {}), DT);
};

test("player acceleration and braking are measured and not instantaneous", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { moveX: 1 }, DT, floor);
  assert.ok(p.vx > 0 && p.vx < 3.6, "the first movement frame should be a short acceleration, not full speed");
  frames(C, p, 30, { moveX: 1 });
  assert.ok(p.vx > 7.0, "the pilot should reach running speed within half a second");
  C.stepCrewPlayer(p, {}, DT, floor);
  assert.ok(p.vx > 0 && p.vx < 7.2, "letting go should brake over time rather than stop dead");
});

test("jump starts with rise state and uses the shared Ring feel contract", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { jumpEdge: true, jump: true }, DT, floor);
  assert.equal(p.grounded, false);
  assert.ok(p.y > 0);
  assert.ok(p.vy > 0);
  assert.equal(p.state, "jump-rise");
});

test("melee combo has three separate stages and a real input window", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { meleeEdge: true }, DT, floor);
  assert.equal(p.attack.kind, "combo");
  assert.equal(p.attack.stage, 1);
  frames(C, p, 10, {});
  C.stepCrewPlayer(p, { meleeEdge: true }, DT, floor);
  assert.equal(p.attack.queued, true, "the second press inside the window should queue the next strike");
  frames(C, p, 13, {});
  assert.equal(p.attack.stage, 2, "stage two should begin after stage one's recovery");
  frames(C, p, 7, {});
  assert.equal(p.hitbox.stage, 2, "stage two must expose its own active hitbox");
  frames(C, p, 4, {});
  C.stepCrewPlayer(p, { meleeEdge: true }, DT, floor);
  assert.equal(p.attack.queued, true);
  frames(C, p, 27, {});
  assert.equal(p.attack.stage, 3, "stage three should finish the combo");
  assert.equal(p.attack.spec.damage, 2, "the finisher has a distinct damage and knockback profile");
});

test("a single swing can hit a training target only once and applies hitstop", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { meleeEdge: true }, DT, floor);
  frames(C, p, 5, {});
  assert.ok(p.hitbox, "the first strike should enter its active frames");
  assert.equal(C.crewReportMeleeHit(p, "dummy-a"), true);
  assert.equal(C.crewReportMeleeHit(p, "dummy-a"), false);
  assert.ok(p.hitstopRemaining > 0);
  const before = p.x;
  C.stepCrewPlayer(p, { moveX: 1 }, DT, floor);
  assert.equal(p.x, before, "hitstop freezes the next simulation step");
});

test("running, aerial and descending attacks select different moves", () => {
  const C = loadCore();
  const runner = C.createCrewPlayer();
  frames(C, runner, 34, { moveX: 1 });
  assert.ok(Math.abs(runner.vx) > 4.35);
  C.stepCrewPlayer(runner, { moveX: 1, meleeEdge: true }, DT, floor);
  assert.equal(runner.attack.kind, "runup");

  const jumper = C.createCrewPlayer({ y: 1.2 });
  jumper.grounded = false;
  jumper.vy = 2.4;
  C.stepCrewPlayer(jumper, { meleeEdge: true }, DT, floor);
  assert.equal(jumper.attack.kind, "air");

  const falling = C.createCrewPlayer({ y: 1.2 });
  falling.grounded = false;
  falling.vy = -2.4;
  C.stepCrewPlayer(falling, { moveY: 1, meleeEdge: true }, DT, floor);
  assert.equal(falling.attack.kind, "downward");
});

test("weapon profiles have different cadence, magazine, pellet count and recoil", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { fire: true }, DT, floor);
  assert.equal(C.crewWeaponState(p).ammo, 11);
  assert.equal(p.projectiles.length, 1);
  frames(C, p, 15, { fire: true });
  assert.ok(C.crewWeaponState(p).shots >= 2, "held pulse fire should respect cadence and repeat");
  assert.equal(C.crewWeaponState(p).ammo, 10);

  C.stepCrewPlayer(p, { switchWeaponEdge: true, fire: true }, DT, floor);
  assert.equal(C.crewWeaponProfile(p).id, "scatter");
  assert.equal(C.crewWeaponState(p).ammo, 5);
  assert.equal(p.projectiles.filter((shot) => shot.weapon === "scatter").length, 3);

  C.stepCrewPlayer(p, { switchWeaponEdge: true, fire: true }, DT, floor);
  assert.equal(C.crewWeaponProfile(p).id, "rail");
  const rail = p.projectiles.find((shot) => shot.weapon === "rail");
  assert.ok(rail);
  assert.equal(rail.damage, 3);
  assert.ok(Math.abs(rail.vx) > 30);
});

test("empty magazine starts timed reload and transfers only available reserve", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  const state = C.crewWeaponState(p);
  state.ammo = 0;
  state.reserve = 6;
  C.stepCrewPlayer(p, { fire: true }, DT, floor);
  assert.ok(state.reloadUntil > p.time);
  frames(C, p, 70, {});
  assert.equal(state.reloadUntil, 0);
  assert.equal(state.ammo, 6);
  assert.equal(state.reserve, 0);
});

test("dodge has a bounded evade window and player hits create hitstun/knockback", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.stepCrewPlayer(p, { moveX: 1, dodgeEdge: true }, DT, floor);
  assert.equal(p.state, "dodge");
  assert.ok(p.invulnerableRemaining > 0);
  assert.ok(p.dodgeCooldown > 0);
  assert.equal(C.crewReceiveHit(p, -4.5, 2.2), false, "dodge invulnerability must reject a hit");
  p.invulnerableRemaining = 0;
  assert.equal(C.crewReceiveHit(p, -4.5, 2.2), true);
  assert.ok(p.hitstunRemaining > 0);
  assert.equal(p.vx, -4.5);
  assert.equal(p.grounded, false);
  assert.equal(p.attack, null);
});

test("the isolated lab exposes keyboard, gamepad, touch, target and numeric probes", () => {
  const html = readFileSync(labHtmlPath, "utf8");
  const lab = readFileSync(new URL("../mini-sim/assets/js/ring-player-lab.js", import.meta.url), "utf8");
  assert.match(html, /assets\/js\/crew-core\.js/);
  assert.doesNotMatch(html, /ring-player-core\.js/);
  assert.match(html, /ring-player-lab\.js/);
  assert.match(html, /data-action="melee"/);
  assert.match(html, /data-action="fire"/);
  assert.match(lab, /playerControls\.gamepad/);
  assert.match(lab, /crewReportMeleeHit/);
  assert.match(lab, /crewReportProjectileHit/);
  assert.match(lab, /data-player-state/);
  assert.match(lab, /data-combat-probe/);
});


test("the training platform is solid, and leaving its edge preserves a short coyote window", () => {
  const C = loadCore();
  const platform = { x0: 10, x1: 12, y: 1.25 };
  const p = C.createCrewPlayer({ x: 11, y: 1.25 });
  p.grounded = true;
  p.groundY = 1.25;
  p.supportSurface = platform;
  C.stepCrewPlayer(p, { moveX: 1 }, DT, { floorY: 0, platforms: [platform] });
  assert.equal(p.grounded, true);
  frames(C, p, 13, { moveX: 1 });
  assert.equal(p.grounded, false, "the player should fall after leaving the platform edge");
  const edgeX = p.x;
  C.stepCrewPlayer(p, { jumpEdge: true, jump: true, moveX: 1 }, DT, { floorY: 0, platforms: [platform] });
  assert.ok(p.vy > 0, "a jump pressed just after the edge should use coyote time");
  assert.ok(p.x > edgeX);
});

test("a falling player lands on the platform top instead of passing through it", () => {
  const C = loadCore();
  const platform = { x0: 10, x1: 12, y: 1.25 };
  const p = C.createCrewPlayer({ x: 11, y: 2.1 });
  p.grounded = false;
  p.vy = -2;
  for (let i = 0; i < 50 && !p.grounded; i += 1) {
    C.stepCrewPlayer(p, {}, DT, { floorY: 0, platforms: [platform] });
  }
  assert.equal(p.grounded, true);
  assert.equal(p.y, 1.25);
  assert.equal(p.groundY, 1.25);
});


test("Crew Core exposes the combat-only tick for a level-owned collision system", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewStepCombat(p, { meleeEdge: true }, DT);
  assert.equal(p.attack.kind, "combo");
  assert.equal(p.attack.stage, 1);
  frames(C, p, 5, {});
  C.crewStepCombat(p, {}, DT);
  assert.ok(p.hitbox, "the active attack window must create a shared hitbox");
  const elapsed = p.attack.elapsed;
  assert.equal(C.crewReportMeleeHit(p, "ring-dummy"), true);
  assert.equal(C.crewReportMeleeHit(p, "ring-dummy"), false);
  assert.ok(p.hitstopRemaining > 0);
  const stopBefore = p.hitstopRemaining;
  C.crewStepCombat(p, { moveX: 1 }, DT);
  assert.equal(p.attack.elapsed, elapsed, "hitstop freezes the attack clock");
  assert.ok(p.hitstopRemaining < stopBefore);
  while (p.hitstopRemaining > 0) C.crewStepCombat(p, {}, DT);
  C.crewStepCombat(p, { moveX: 1 }, DT);
  assert.equal(p.attack.elapsed, elapsed + DT, "the attack clock resumes after hitstop expires");
});

test("Crew Core combat tick selects running and aerial strike states from the supplied actor state", () => {
  const C = loadCore();
  const running = C.createCrewPlayer();
  running.vx = 7.2;
  C.crewStepCombat(running, { moveX: 1, meleeEdge: true }, DT);
  assert.equal(running.attack.kind, "runup");
  const falling = C.createCrewPlayer();
  falling.grounded = false;
  falling.vy = -2.4;
  C.crewStepCombat(falling, { moveY: 1, meleeEdge: true }, DT);
  assert.equal(falling.attack.kind, "downward");
});


test("Crew Core downward strike trigger is edge-safe and has a shared cooldown", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  p.grounded = false;
  p.vy = -2;
  C.crewStepCombat(p, { moveY: 1 }, DT);
  assert.equal(p.downwardActive, true);
  assert.equal(p.events.filter((event) => event.type === "downward-start").length, 1);
  p.vy = -4;
  C.crewStepCombat(p, { moveY: 1 }, DT);
  assert.equal(p.events.filter((event) => event.type === "downward-start").length, 0);
  assert.equal(C.crewFinishDownward(p), true);
  assert.equal(p.downwardActive, false);
  p.time = p.downwardReadyAt - 3 * DT;
  C.crewStepCombat(p, { moveY: 1 }, DT);
  assert.equal(p.downwardActive, false, "cooldown must block repeated downward activation");
  p.time = p.downwardReadyAt + 0.01;
  C.crewStepCombat(p, { moveY: 1 }, DT);
  assert.equal(p.downwardActive, true, "the attack becomes available again after the Core cooldown");
});

test("Crew Core hitbox reports whether a target has already been struck in the current attack", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewStepCombat(p, { meleeEdge: true }, DT);
  assert.equal(C.crewCanHitTarget(p, "target-1"), true);
  for (let i = 0; i < 6; i += 1) C.crewStepCombat(p, {}, DT);
  assert.ok(p.hitbox);
  assert.equal(C.crewReportMeleeHit(p, "target-1"), true);
  assert.equal(C.crewCanHitTarget(p, "target-1"), false);
  assert.equal(C.crewCanHitTarget(p, "target-2"), true);
});


test("Crew Core owns Ring beam profiles, cadence, finite magazines and reload timing", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewSetBeamWeapon(p, "pointer", 1);
  const pointer = C.crewBeamWeaponProfile(p);
  assert.equal(pointer.magazine, 10);
  assert.equal(pointer.cooldown, 197);
  assert.equal(pointer.damage, 2);

  C.crewStepCombat(p, { fire: true }, DT);
  assert.equal(C.crewBeamWeaponState(p).ammo, 9);
  assert.equal(p.events.filter((event) => event.type === "beam-fired").length, 1);
  const shot = p.events.find((event) => event.type === "beam-fired");
  assert.equal(shot.weapon, "pointer");
  assert.equal(shot.damage, pointer.damage);
  assert.equal(shot.range, 17);

  combatFrames(C, p, 20, { fire: true });
  assert.equal(C.crewBeamWeaponState(p).ammo, 8, "held fire must obey Core cadence");
  assert.ok(C.crewBeamWeaponState(p).shots >= 2);

  C.crewSetBeamWeapon(p, "pulse", 3);
  const pulse = C.crewBeamWeaponProfile(p);
  assert.equal(pulse.damage, 5);
  assert.equal(pulse.range, 18);
  assert.equal(C.crewBeamWeaponState(p).ammo, 10);

  C.crewSetBeamWeapon(p, "spectrum", 5);
  const spectrum = C.crewBeamWeaponProfile(p);
  assert.equal(spectrum.damage, 5);
  assert.equal(spectrum.colorMode, "spectrum");
  assert.equal(spectrum.range, 19);
});

test("Crew Core starts automatic beam reload on an empty magazine and completes it", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewSetBeamWeapon(p, "pulse", 1);
  const state = C.crewBeamWeaponState(p);
  state.ammo = 0;
  state.reserve = 20;
  C.crewStepCombat(p, { fire: true }, DT);
  assert.ok(state.reloadUntil > p.time);
  assert.ok(p.events.some((event) => event.type === "beam-reload-start"));
  combatFrames(C, p, 90, {});
  assert.equal(state.reloadUntil, 0);
  assert.equal(state.ammo, 10);
  assert.equal(state.reserve, 10);
});


test("Crew Core beam profiles own tier damage, cadence and spectrum cycling", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewSetBeamWeapon(p, "pointer", 1);
  assert.equal(C.crewBeamWeaponProfile(p).cooldown, 197);
  assert.equal(C.crewBeamWeaponProfile(p).damage, 2);
  C.crewStepCombat(p, { fire: true }, DT);
  const shot = p.events.find((event) => event.type === "beam-fired");
  assert.ok(shot);
  assert.equal(shot.weapon, "pointer");
  assert.equal(shot.damage, 2);
  assert.equal(C.crewBeamWeaponState(p).ammo, 9);
  combatFrames(C, p, 20, { fire: true });
  assert.equal(C.crewBeamWeaponState(p).ammo, 8, "the beam cooldown belongs to the shared player clock");

  C.crewSetBeamWeapon(p, "pulse", 3);
  assert.equal(C.crewBeamWeaponProfile(p).damage, 5);
  assert.equal(C.crewBeamWeaponProfile(p).range, 18);
  C.crewSetBeamWeapon(p, "spectrum", 5);
  assert.equal(C.crewBeamWeaponProfile(p).damage, 5);
  assert.equal(C.crewBeamWeaponProfile(p).colorMode, "spectrum");
  assert.equal(C.crewBeamWeaponState(p).ammo, 10);
});

test("Crew Core owns beam magazine exhaustion, timed reload and manual reload edge", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewSetBeamWeapon(p, "pulse", 1);
  const state = C.crewBeamWeaponState(p);
  state.ammo = 0;
  state.reserve = 20;
  C.crewStepCombat(p, { fire: true }, DT);
  assert.ok(state.reloadUntil > p.time);
  assert.ok(p.events.some((event) => event.type === "beam-reload-start"));
  combatFrames(C, p, 90, {});
  assert.equal(state.reloadUntil, 0);
  assert.equal(state.ammo, 10);
  assert.equal(state.reserve, 10);
  state.ammo = 4;
  C.crewStepCombat(p, { reloadEdge: true }, DT);
  assert.ok(state.reloadUntil > p.time, "the level reload action is routed through the Core");
});


test("Crew Core owns dodge timing, invulnerability, hitstun and respawn reset", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  C.crewStepCombat(p, { moveX: 1, dodgeEdge: true }, DT);
  assert.equal(p.state, "dodge");
  assert.ok(p.dodgeRemaining > 0);
  assert.ok(p.dodgeCooldown > 0);
  assert.ok(p.invulnerableRemaining > 0);
  const blocked = C.crewReceiveHit(p, -3, 2);
  assert.equal(blocked, false, "the player cannot be hit during the shared evade window");

  p.invulnerableRemaining = 0;
  assert.equal(C.crewReceiveHit(p, -3.5, 2.2), true);
  assert.equal(p.state, "dodge", "state updates on the next Core tick");
  assert.equal(p.vx, -3.5);
  assert.equal(p.vy, 2.2);
  assert.ok(p.hitstunRemaining > 0);
  assert.ok(p.invulnerableRemaining > 0);
  assert.equal(p.attack, null);

  assert.equal(C.crewRespawnPlayer(p, 12, 0, 1.5), true);
  assert.equal(p.x, 12);
  assert.equal(p.y, 0);
  assert.equal(p.vx, 0);
  assert.equal(p.vy, 0);
  assert.equal(p.grounded, true);
  assert.equal(p.hitstunRemaining, 0);
  assert.equal(p.dodgeRemaining, 0);
  assert.ok(p.invulnerableRemaining >= 1.5);
});

test("Crew Core produces distinct shared poses for melee, dodge, hit and weapon states", () => {
  const C = loadCore();
  const expected = [
    "melee-startup", "melee-active", "downward-active", "melee-recovery",
    "dodge", "hitstun", "weapon-fire", "weapon-reload"
  ];
  expected.forEach((combatState) => {
    const pose = C.crewSpritePose({
      moving: false,
      grounded: true,
      facing: 1,
      combatState
    }, DT, {});
    assert.equal(pose.state, combatState, "missing Core pose for " + combatState);
  });
});


test("Crew Core owns health, damage, invulnerability, healing and full checkpoint restore", () => {
  const C = loadCore();
  const p = C.createCrewPlayer();
  assert.equal(p.hp, 5);
  assert.equal(p.maxHp, 5);
  assert.equal(C.crewTakeDamage(p, 1, -3.5, 2.1, 1.0), true);
  assert.equal(p.hp, 4);
  assert.equal(p.vx, -3.5);
  assert.ok(p.hitstunRemaining > 0);
  assert.equal(C.crewTakeDamage(p, 1, -3.5, 2.1, 1.0), false, "invulnerability prevents duplicate damage");
  assert.equal(p.hp, 4);
  assert.equal(C.crewRestoreHealth(p, 1), 5);
  assert.equal(C.crewRestoreHealth(p, 1), 5, "health is capped by the Core's max HP");
  assert.equal(C.crewTakeDamage(p, 5, 0, 1, 0.2), false, "the first hit's invulnerability is still active");
  p.invulnerableRemaining = 0;
  assert.equal(C.crewTakeDamage(p, 5, 0, 1, 0.2), true);
  assert.equal(p.hp, 0);
  assert.equal(C.crewRespawnPlayer(p, 4, 0, 1.5), true);
  assert.equal(p.hp, 5, "checkpoint restore resets health in Crew Core");
});
