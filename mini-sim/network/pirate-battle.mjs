// IDEA-159, N4: the pirates, the hidden Tufa and the breakable rocks of an open sector, kept once for everybody in the room.
// The sector, its rocks and the way pirates and Tufa fly are the game's own files, so the server and the players agree on them.
import "../assets/js/sector-kinds.js";
import "../assets/js/sector-space.js";

const kinds = globalThis.BCMSectorKinds;
const space = globalThis.BCMSectorSpace;
const HIT_RADIUS = 9;
const SHOT_REACH = 260;
const TUFA_REACH = 400;
// A player shoots at what the screen shows, and on a slow computer that is up to a second old:
// a shot counts when it meets its target anywhere on the target's path of the last second.
const SLACK = 3;
const TRAIL_STEPS = 20;
const MUZZLE = 60;
// A shot at a rock is told when it lands, up to a second and a half after it left the ship.
const ROCK_MUZZLE = 160;
const HITS_PER_SECOND = 8;

const point = (value) => ({ x: value[0], y: value[1], z: value[2] });
const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000);
const short = (n) => Math.round(n * 100) / 100;

/** The battle of a sector, or null where there is nothing to share. */
export function createPirateBattle(x, y) {
  const info = kinds.at(x, y);
  if (info.maze) return null;
  const plan = space.layout(info);
  if (!space.sharesSector(plan)) return null;
  return {
    pirates: Array.from({ length: plan.pirates }, (_, i) => ({ ...space.pirateStart(i), by: new Set(), trail: [] })),
    // r: the solid part of the Tufa's rock, which the pirates fly round.
    tufa: plan.lurkers.map((place) => ({ ...space.lurkerStart(place), r: place.size * 0.45, by: new Set(), trail: [] })),
    rocks: plan.rocks.map((r) => ({ x: r.x, y: r.y, z: r.z, r: r.size * 0.45, hits: 0, broken: false,
      need: space.rockBreaks(r) ? space.rockHitsToBreak(r.size) : 0 })),
    hits: new Map()
  };
}

/** One step. pilots: [{ id, position, guard: { category, size } }]. Returns what everyone has to see. */
export function stepPirateBattle(battle, pilots, dt) {
  const alive = battle.pirates.filter(({ hp }) => hp > 0);
  const tufa = battle.tufa.filter(({ hp }) => hp > 0);
  const events = [];
  const here = pilots.map((pilot) => ({ ...point(pilot.position), id: pilot.id, prey: space.piratesAttack(pilot.guard, alive.length) }));
  const nearest = (from, list) => list.reduce((best, pilot) => {
    const d = Math.hypot(pilot.x - from.x, pilot.y - from.y, pilot.z - from.z);
    return !best || d < best.d ? { d, pilot } : best;
  }, null)?.pilot ?? null;
  for (const target of [...alive, ...tufa]) {
    target.trail = [...target.trail, { x: target.x, y: target.y, z: target.z }].slice(-TRAIL_STEPS);
  }
  const solid = [...battle.rocks, ...tufa];
  for (const pirate of alive) {
    const prey = nearest(pirate, here.filter((pilot) => pilot.prey));
    const act = space.pirateStep(pirate, dt, prey, solid, alive, nearest(pirate, here));
    const i = battle.pirates.indexOf(pirate);
    if (act?.aim) events.push({ type: "pirate", event: "aim", i, id: prey.id });
    if (act?.fire) events.push({ type: "pirate", event: "fire", i, from: [pirate.x, pirate.y, pirate.z], to: [act.fire.x, act.fire.y, act.fire.z] });
  }
  for (const lurker of tufa) {
    const prey = nearest(lurker, here);
    const act = space.lurkerStep(lurker, dt, prey);
    const i = battle.tufa.indexOf(lurker);
    if (act?.wake) events.push(wake(lurker, i, prey));
    if (act?.fire) events.push({ type: "tufa", event: "fire", i, id: prey.id, hit: act.hit, to: [prey.x, prey.y, prey.z] });
  }
  return events;
}

function wake(lurker, i, by) {
  lurker.state = "unfolding";
  lurker.t = 0;
  return { type: "tufa", event: "wake", i, at: [by.x, by.y, by.z] };
}

/** A player's shot at a "pirate", a "tufa" or a "rock". Throws on nonsense; returns the events, none when it does not count. */
export function hitInBattle(battle, pilot, { what, i, from, dir }, now) {
  const targets = { pirate: battle.pirates, tufa: battle.tufa, rock: battle.rocks };
  const target = Object.hasOwn(targets, what) && Number.isInteger(i) ? targets[what][i] : null;
  if (!target || !isPoint(from) || !isPoint(dir)) throw new TypeError("Invalid hit");
  const length = Math.hypot(...dir);
  if (length < 0.5 || length > 1.5) throw new TypeError("Invalid shot direction");
  const rock = what === "rock";
  if ((rock ? target.broken || !target.need : target.hp <= 0) || !pilot.position ||
      Math.hypot(...from.map((n, k) => n - pilot.position[k])) > (rock ? ROCK_MUZZLE : MUZZLE)) return [];
  const recent = (battle.hits.get(pilot.id) ?? []).filter((at) => now - at < 1000);
  if (recent.length >= HITS_PER_SECOND) return [];
  const radius = (rock ? target.r : what === "tufa" ? target.size * 0.5 : HIT_RADIUS) + SLACK;
  const reach = (what === "tufa" ? TUFA_REACH : SHOT_REACH) + (rock ? target.r : 0) + SLACK;
  const met = [...(target.trail ?? []), target].some((place) => {
    const way = [place.x - from[0], place.y - from[1], place.z - from[2]];
    const along = way.reduce((sum, n, k) => sum + n * dir[k] / length, 0);
    return along >= -SLACK && along <= reach && Math.hypot(...way.map((n, k) => n - dir[k] / length * along)) <= radius;
  });
  if (!met) return [];
  battle.hits.set(pilot.id, [...recent, now]);
  if (rock) {
    target.hits += 1;
    target.broken = target.hits >= target.need;
    return [{ type: "rock", event: target.broken ? "broken" : "hit", i, hits: target.hits, id: pilot.id }];
  }
  target.hp -= 1;
  target.by.add(pilot.id);
  const events = target.state === "hidden" ? [wake(target, i, point(from))] : [];
  return [...events, { type: what, event: target.hp > 0 ? "hit" : "down", i, hp: target.hp, id: pilot.id, by: [...target.by] }];
}

/** What a player draws: place, health and heading of every pirate; place, health and seconds of unfolding of every Tufa
    (0: still a rock); the numbers of the broken rocks. */
export function battleFrame(battle) {
  return {
    list: battle.pirates.map((p) => [short(p.x), short(p.y), short(p.z), p.hp, short(p.heading?.yaw ?? 0), short(p.heading?.pitch ?? 0)]),
    tufa: battle.tufa.map((t) => [short(t.x), short(t.y), short(t.z), t.hp, t.state === "hidden" ? 0 : Math.max(0.01, short(t.t))]),
    broken: battle.rocks.flatMap((r, i) => r.broken ? [i] : [])
  };
}
