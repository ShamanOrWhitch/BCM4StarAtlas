/* IDEA-157, step 1 (owner 26.12.2026: "у нас никто не ходит по кораблю … грядки, чтобы они рабочими были … куда в туалет ходят").
 * The daily life of the Crew in the hold: they get hungry, tired and need the toilet, and walk to the place for it; the garden
 * bed is sown, watered and picked by whoever is free, and its harvest is what they eat. Rules only: hull-dive.js draws them.
 * The damage-control party (ship-damage-core.js) comes first: a Crew it has called drops the errand. */
(function (root) {
  "use strict";
  const WALK = 1.35;
  // Seconds from full to nothing. Short, so that one flight shows the whole day.
  const NEEDS = Object.freeze({ toilet: 150, food: 210, rest: 300 });
  const ASK = Object.freeze({ toilet: 35, food: 45, rest: 30 });
  const WORK = Object.freeze({ toilet: 6, food: 8, rest: 16, plant: 4, water: 4, harvest: 4 });
  const GROW = 60, PICK = 3, MEALS_MAX = 12;
  const NEED_AT = Object.freeze({ toilet: "toilet", food: "table", rest: "bed" });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, or) => (Number.isFinite(v) ? v : or);

  /**
   * crew: [{ id, x }]; stations: { toilet, table, bed, garden } → x; saved: what snapshot() gave before.
   * hooks: busy(id) → { x } while the alarm holds this Crew; reach(from, to) → can they walk there; safe(x) → is the air good there;
   *        random() for tests.
   */
  function create({ crew = [], stations = {}, saved = null, hooks = {} } = {}) {
    const random = hooks.random || Math.random;
    const garden = { stage: "empty", t: 0 };
    if (["empty", "sown", "growing", "ripe"].includes(saved?.garden?.stage)) { garden.stage = saved.garden.stage; garden.t = clamp(num(saved.garden.t, 0), 0, GROW); }
    let meals = clamp(Math.floor(num(saved?.meals, crew.length + 2)), 0, MEALS_MAX);
    const people = crew.map((c, i) => {
      const was = saved?.needs?.[c.id], start = (kind, n) => clamp(num(was?.[kind], n), 0, 100);
      // A new crew does not queue at one door: everybody begins the day at another point of it.
      return { id: c.id, home: c.x, x: c.x, facing: 1, doing: "idle", job: null, left: 0, pause: 1 + i * 1.7, moving: false,
        needs: { toilet: start("toilet", 42 + (i * 23) % 50), food: start("food", 90 - (i * 31) % 50), rest: start("rest", 70 - (i * 17) % 38) } };
    });
    const at = (kind) => stations[kind];
    const taken = (place, but) => people.some((p) => p !== but && p.job?.place === place && p.job.place !== "stroll");
    const open = (p, x) => Number.isFinite(x) && (hooks.reach ? hooks.reach(p.x, x) : true) && (hooks.safe ? hooks.safe(x) : true);
    const gardenWork = () => ({ empty: "plant", sown: "water", ripe: "harvest" }[garden.stage] || null);

    function choose(p) {
      const wants = Object.keys(ASK).filter((k) => p.needs[k] < ASK[k] && (k !== "food" || meals > 0)).sort((a, b) => p.needs[a] - p.needs[b]);
      for (const kind of wants) {
        const place = NEED_AT[kind];
        if (!open(p, at(place)) || taken(place, p)) continue;
        return { kind, place, x: at(place), need: kind };
      }
      // The one place they need is taken: wait beside it, not at the other end of the ship.
      const queue = wants.find((k) => k === "toilet" && open(p, at("toilet")));
      if (queue) return { kind: "wait", place: "stroll", x: at("toilet") + (p.x < at("toilet") ? -0.7 : 0.7), seconds: 1.5 };
      const work = gardenWork();
      if (work && open(p, at("garden")) && !taken("garden", p)) return { kind: work, place: "garden", x: at("garden") };
      if (p.pause > 0) return null;
      const spots = [p.home, ...Object.values(stations).map((x) => x + 0.6)].map((x) => clamp(x, -5.8, 5.8)).filter((x) => Math.abs(x - p.x) > 0.8 && open(p, x));
      if (!spots.length) return null;
      return { kind: "stroll", place: "stroll", x: spots[Math.floor(random() * spots.length) % spots.length], seconds: 0 };
    }
    function finish(p, job) {
      if (job.need) p.needs[job.need] = 100;
      if (job.kind === "food") { meals = Math.max(0, meals - 1); p.needs.toilet = Math.max(0, p.needs.toilet - 30); }
      if (job.kind === "plant") { garden.stage = "sown"; garden.t = 0; }
      if (job.kind === "water") { garden.stage = "growing"; garden.t = 0; }
      if (job.kind === "harvest") { garden.stage = "empty"; garden.t = 0; meals = Math.min(MEALS_MAX, meals + PICK); hooks.onHarvest?.(p.id); }
      p.job = null; p.doing = "idle"; p.pause = 2 + random() * 4;
    }
    function step(dt) {
      dt = clamp(num(dt, 0), 0, 1);
      if (!dt) return;
      if (garden.stage === "growing") { garden.t = Math.min(GROW, garden.t + dt); if (garden.t >= GROW) garden.stage = "ripe"; }
      for (const p of people) {
        for (const k in NEEDS) p.needs[k] = Math.max(0, p.needs[k] - dt * 100 / NEEDS[k]);
        const called = hooks.busy?.(p.id);
        if (called) { p.job = null; p.doing = "alarm"; p.moving = false; if (Number.isFinite(called.x)) p.x = called.x; p.pause = 1; continue; }
        if (p.doing === "alarm") p.doing = "idle";
        p.pause = Math.max(0, p.pause - dt);
        // A shut bulkhead or bad air on the way: give the errand up, another one may be possible.
        if (p.job && !open(p, p.job.x)) { p.job = null; p.doing = "idle"; }
        if (!p.job) { p.job = choose(p); if (p.job) p.left = p.job.seconds ?? WORK[p.job.kind]; }
        const job = p.job;
        if (!job) { p.doing = "idle"; p.moving = false; continue; }
        const d = job.x - p.x;
        if (Math.abs(d) > 0.04) { p.moving = true; p.doing = "walk"; p.facing = Math.sign(d); p.x += Math.sign(d) * Math.min(Math.abs(d), WALK * dt); continue; }
        p.moving = false; p.doing = job.kind === "stroll" ? "idle" : job.kind; p.left -= dt;
        if (p.left <= 0) finish(p, job);
      }
    }
    return {
      step,
      /** Everyone now: doing is walk, idle, alarm, wait, toilet, food, rest, plant, water or harvest; going is where a walk leads. */
      people: () => people.map((p) => ({ id: p.id, x: p.x, facing: p.facing, moving: p.moving, doing: p.doing, going: p.job && p.job.kind !== "stroll" ? p.job.kind : null,
        progress: p.job && !p.moving ? clamp(1 - p.left / (p.job.seconds || WORK[p.job.kind] || 1), 0, 1) : 0, needs: { ...p.needs } })),
      garden: () => ({ stage: garden.stage, grown: garden.stage === "ripe" ? 1 : garden.t / GROW }),
      meals: () => meals,
      /** What to tell the player, the worst first. */
      alerts() {
        const list = [];
        if (!meals && people.some((p) => p.needs.food < ASK.food)) list.push({ code: "hunger", x: at("garden") });
        if (people.some((p) => p.needs.toilet <= 0)) list.push({ code: "toilet", x: at("toilet") });
        if (people.some((p) => p.needs.rest <= 0)) list.push({ code: "tired", x: at("bed") });
        return list;
      },
      snapshot: () => ({ version: 1, meals, garden: { ...garden }, needs: Object.fromEntries(people.map((p) => [p.id, { ...p.needs }])) })
    };
  }
  root.BCMHoldLife = Object.freeze({ create, NEEDS, ASK, WORK, GROW, PICK, MEALS_MAX, WALK });
})(typeof window !== "undefined" ? window : globalThis);
