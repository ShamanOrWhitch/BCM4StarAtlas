// IDEA-159, N4: the pirates of an open sector, kept once for everybody in the room.
// The sector, its rocks and the way pirates fly are the game's own files, so the server and the players agree on them.
import "../assets/js/sector-kinds.js";
import "../assets/js/sector-space.js";

const kinds = globalThis.BCMSectorKinds;
const space = globalThis.BCMSectorSpace;
const HIT_RADIUS = 9;
const SHOT_REACH = 260;
// A player shoots at what the screen shows, and on a slow computer that is up to a second old:
// a shot counts when it meets the pirate anywhere on its path of the last second.
const SLACK = 3;
const TRAIL_STEPS = 20;
const MUZZLE = 60;
const HITS_PER_SECOND = 8;

const point = (value) => ({ x: value[0], y: value[1], z: value[2] });
const isPoint = (value) => Array.isArray(value) && value.length === 3 && value.every((n) => Number.isFinite(n) && Math.abs(n) <= 100000);

/** The battle of a sector, or null where no pirates live. */
export function createPirateBattle(x, y) {
  const info = kinds.at(x, y);
  if (info.maze) return null;
  const plan = space.layout(info);
  if (!plan.pirates) return null;
  return {
    pirates: Array.from({ length: plan.pirates }, (_, i) => ({ ...space.pirateStart(i), by: new Set(), trail: [] })),
    // A small rock may be broken on one screen and whole on another; the shooter's own screen answers for those.
    rocks: plan.rocks.filter(({ size }) => size > space.SMALL_ROCK).map((r) => ({ x: r.x, y: r.y, z: r.z, r: r.size * 0.45 })),
    hits: new Map()
  };
}

/** One step. pilots: [{ id, position, guard: { category, size } }]. Returns what everyone has to see. */
export function stepPirateBattle(battle, pilots, dt) {
  const alive = battle.pirates.filter(({ hp }) => hp > 0);
  const events = [];
  const here = pilots.map((pilot) => ({ ...point(pilot.position), id: pilot.id, prey: space.piratesAttack(pilot.guard, alive.length) }));
  const nearest = (pirate, list) => list.reduce((best, pilot) => {
    const d = Math.hypot(pilot.x - pirate.x, pilot.y - pirate.y, pilot.z - pirate.z);
    return !best || d < best.d ? { d, pilot } : best;
  }, null)?.pilot ?? null;
  for (const pirate of alive) {
    pirate.trail = [...pirate.trail, { x: pirate.x, y: pirate.y, z: pirate.z }].slice(-TRAIL_STEPS);
    const prey = nearest(pirate, here.filter((pilot) => pilot.prey));
    const act = space.pirateStep(pirate, dt, prey, battle.rocks, alive, nearest(pirate, here));
    const i = battle.pirates.indexOf(pirate);
    if (act?.aim) events.push({ type: "pirate", event: "aim", i, id: prey.id });
    if (act?.fire) events.push({ type: "pirate", event: "fire", i, from: [pirate.x, pirate.y, pirate.z], to: [act.fire.x, act.fire.y, act.fire.z] });
  }
  return events;
}

/** A player's shot at pirate i. Throws on nonsense; returns the event, or null when the shot does not count. */
export function hitPirate(battle, pilot, { i, from, dir }, now) {
  if (!Number.isInteger(i) || !battle.pirates[i] || !isPoint(from) || !isPoint(dir)) throw new TypeError("Invalid hit");
  const length = Math.hypot(...dir);
  if (length < 0.5 || length > 1.5) throw new TypeError("Invalid shot direction");
  const pirate = battle.pirates[i];
  if (pirate.hp <= 0 || !pilot.position || Math.hypot(...from.map((n, k) => n - pilot.position[k])) > MUZZLE) return null;
  const recent = (battle.hits.get(pilot.id) ?? []).filter((at) => now - at < 1000);
  if (recent.length >= HITS_PER_SECOND) return null;
  const met = [...pirate.trail, pirate].some((place) => {
    const way = [place.x - from[0], place.y - from[1], place.z - from[2]];
    const along = way.reduce((sum, n, k) => sum + n * dir[k] / length, 0);
    return along >= -SLACK && along <= SHOT_REACH + SLACK && Math.hypot(...way.map((n, k) => n - dir[k] / length * along)) <= HIT_RADIUS + SLACK;
  });
  if (!met) return null;
  battle.hits.set(pilot.id, [...recent, now]);
  pirate.hp -= 1;
  pirate.by.add(pilot.id);
  return { type: "pirate", event: pirate.hp > 0 ? "hit" : "down", i, hp: pirate.hp, id: pilot.id, by: [...pirate.by] };
}

/** What a player draws: place, health and heading of every pirate. */
export function pirateFrame(battle) {
  const short = (n) => Math.round(n * 100) / 100;
  return battle.pirates.map((p) => [short(p.x), short(p.y), short(p.z), p.hp, short(p.heading?.yaw ?? 0), short(p.heading?.pitch ?? 0)]);
}
