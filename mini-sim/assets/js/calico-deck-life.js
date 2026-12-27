/* IDEA-157, step 5 (owner 26.12.2026: "у нас никто не ходит по кораблю … куда в туалет ходят"): the daily life of the Crew on the open deck of the Calico.
 * One ship, two views: the needs, the water, the toilet and the meals are those of the hold (hold-life.js, the same save). There the Crew moves
 * along a line, here they walk the cells of the deck. The table, the toilet and the bunks stand on the deck; the garden, the water filter and
 * the pipes are under the floor, so the Crew goes down a hatch for them.
 * Whoever the player leads, whoever builds, carries, answers an alarm or lies in a bunk by order is left alone. */
(function (root) {
  "use strict";
  const FIXTURE = Object.freeze({ toilet: "wc", table: "table" });   // place of hold-life.js → kind of the deck prop
  const SYSTEMS = ["engine", "gun", "radar", "shields", "life"];   // duties at a machine that stands on the deck
  const same = (a, b) => !!a && !!b && a.x === b.x && a.y === b.y;
  const adjacent = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
  const storageKey = (shipId) => "bcm-hold-life-1:" + (shipId || "");
  /**
   * actors, grid, items: the deck's own. hooks: busy(actor) → somebody else commands them, blocked(cell), canCross(a, b), safe(cell),
   * profile(actor), home(actor) → room, seated(actor) → they have one seat and do not stroll, power(), plates(), storage, shipId, random.
   */
  function create({ actors, grid, items, hooks }) {
    const L = root.BCMHoldLife, D = root.BCMCalicoDeckCore, C = root.BCMCalicoDeckItems, random = hooks.random || Math.random;
    const places = L.PLACES.calico, key = storageKey(hooks.shipId), walks = new Map(), by = new Map(actors.map((a) => [a.id, a]));
    let saved = null, clock = 0;
    try { saved = JSON.parse(hooks.storage?.getItem(key) || "null"); } catch { saved = null; }
    const xOf = (a) => C.holdCellX(a.cell) ?? 0;
    const fixture = (place) => C.fixedProps.find((p) => p.life && p.kind === FIXTURE[place]) || null;
    const ours = (a) => { const w = walks.get(a.id); return !!w && a.path === w.path; };
    const free = (a, c) => !c.door && !!c.room && !hooks.blocked(c) && hooks.safe(c) && !items.some((i) => i.carriedBy === null && same(i.cell, c)) &&
      !actors.some((b) => b !== a && (same(b.cell, c) || same(b.path[b.path.length - 1], c) || same(walks.get(b.id)?.cell, c)));
    const nearest = (a, cells) => cells.map((c) => ({ c, n: D.walkPath(a.cell, c, hooks.blocked, hooks.canCross)?.length ?? Infinity })).filter((r) => Number.isFinite(r.n)).sort((p, q) => p.n - q.n)[0]?.c || null;
    const bunks = (a) => grid.sites.filter((s) => s.type === "bunk" && s.status === "built" && !actors.some((b) => b !== a && (b.restingBunk === s.id || walks.get(b.id)?.bunk === s.id)));
    // A mat on the floor needs the length of a sleeper behind the feet.
    const roomToLie = (a, c) => [1, 2, 3].every((n) => { const next = D.walkCell(c.x, c.y + n); return next && next.room === c.room && !next.door && !hooks.blocked(next) && !actors.some((b) => b !== a && same(b.cell, next)); });

    /** Where the errand leads: { cell, look: the thing they face, bunk, mat, below }, or null when it cannot be reached. */
    function target(a, job) {
      const pick = (cells) => { for (let i = 0; i < 4 && cells.length; i += 1) { const c = cells[Math.floor(random() * cells.length) % cells.length]; if (D.walkPath(a.cell, c, hooks.blocked, hooks.canCross)) return c; } return null; };
      // To a person: the helper and the talker stand beside them.
      if (job.with) { const o = by.get(job.with), cell = o && nearest(a, grid.cells.filter((c) => free(a, c) && adjacent(c, o.cell))); return cell ? { cell, look: o.cell } : null; }
      if (job.kind === "check") { const cell = pick(grid.cells.filter((c) => free(a, c) && c.room !== a.cell.room)); return cell && { cell }; }
      if (SYSTEMS.includes(job.place)) { const thing = C.fixedProps.find((p) => p.system === job.place), cell = thing && nearest(a, grid.cells.filter((c) => free(a, c) && adjacent(c, thing))); return cell ? { cell, look: thing } : null; }
      if (job.place === "cargo") {
        for (const i of items) if (i.carriedBy === null && i.cell?.room === "cargo") { const cell = nearest(a, grid.cells.filter((c) => free(a, c) && adjacent(c, i.cell))); if (cell) return { cell, look: i.cell }; }
        const cell = pick(grid.cells.filter((c) => c.room === "cargo" && free(a, c))); return cell && { cell };
      }
      if (job.place === "medkit") { const cell = pick(grid.cells.filter((c) => c.room === "medbay" && free(a, c))); return cell && { cell }; }
      if (job.place === "stroll") {
        if (hooks.seated?.(a)) return { cell: a.cell };
        const room = hooks.home(a), spots = grid.cells.filter((c) => c.room === room && free(a, c) && !same(c, a.cell));
        for (let i = 0; i < 4 && spots.length; i += 1) { const c = spots[Math.floor(random() * spots.length) % spots.length]; if (D.walkPath(a.cell, c, hooks.blocked, hooks.canCross)) return { cell: c }; }
        return null;
      }
      if (job.place === "bed") {
        for (const s of bunks(a)) { const cell = nearest(a, grid.cells.filter((c) => free(a, c) && s.cells.some((p) => adjacent(p, c)))); if (cell) return { cell, bunk: s.id, look: s.cell }; }
        const own = grid.cells.filter((c) => c.room === hooks.home(a) && free(a, c) && roomToLie(a, c)), cell = nearest(a, own.length ? own : grid.cells.filter((c) => free(a, c) && roomToLie(a, c)));
        return cell && { cell, mat: true };
      }
      const thing = fixture(job.place);
      if (thing) { const cell = nearest(a, grid.cells.filter((c) => free(a, c) && adjacent(c, thing))); return cell && { cell, look: thing }; }
      // Under the floor: the hatch opens in the nearest free cell over the place.
      const over = grid.cells.filter((c) => free(a, c)).map((c) => ({ c, d: Math.abs(C.holdCellX(c) - job.x) })).sort((p, q) => p.d - q.d).slice(0, 12).map((r) => r.c), cell = nearest(a, over);
      return cell && { cell, below: true };
    }
    const order = (a, w) => { if (!D.orderWalk(a, w.cell, hooks.blocked, hooks.canCross)) return false; w.path = a.path; return true; };
    function travel(id, job) {
      const a = by.get(id); let w = walks.get(id);
      if (!w || w.job !== job) {
        release(id); const spot = target(a, job); if (!spot) return false;
        w = { job, tries: 0, ...spot }; walks.set(id, w); if (!order(a, w)) { walks.delete(id); return false; }
      }
      if (a.moving) return "walk";
      if (!w.bunk || !a.restingBunk) {
        // Somebody shut a hatch or put a crate on the way.
        if (!same(a.cell, w.cell)) { w.tries += 1; if (w.tries > 3 || !order(a, w)) { walks.delete(id); return false; } return "walk"; }
      }
      if (w.bunk && !a.restingBunk) {
        const site = grid.sites.find((s) => s.id === w.bunk && s.status === "built"), cell = site?.cells.map((c) => D.walkCell(c.x, c.y)).find((c) => c && adjacent(c, a.cell));
        if (!cell || !bunks(a).includes(site)) { walks.delete(id); return false; }
        w.stand = a.cell; Object.assign(a, { cell, x: cell.x, y: cell.y, path: [], moving: false, restingBunk: site.id }); w.path = a.path;
      }
      return true;
    }
    /** The errand is over or the player calls: out of the bunk, and no further than the next cell on the way. */
    function release(id) {
      const w = walks.get(id), a = by.get(id); if (!w) return; walks.delete(id);
      if (w.bunk && a.restingBunk === w.bunk) { a.restingBunk = null; if (w.stand && !a.moving && !hooks.blocked(w.stand)) Object.assign(a, { cell: w.stand, x: w.stand.x, y: w.stand.y }); }
      if (a.moving && a.path === w.path && a.path.length > 1) a.path.length = 1;
    }
    const crew = actors.filter((a) => !/^pilot/.test(a.id));   // the pilot stays at the helm, as in the hold
    const life = L.create({ crew: crew.map((a) => ({ id: a.id, x: xOf(a), profile: hooks.profile?.(a) })), stations: { ...places, ...(hooks.partX ? L.dutyPlaces(hooks.partX) : {}) }, saved, hooks: {
      random, stays: (id) => !!hooks.seated?.(by.get(id)), onDuty: hooks.onDuty, power: hooks.power, travel,
      busy: (id) => { const a = by.get(id), w = walks.get(id); return hooks.busy(a) || (a.restingBunk && a.restingBunk !== w?.bunk) || (a.moving && !ours(a)) ? { kind: "work", x: xOf(a) } : null; }
    } });
    function save() { try { hooks.storage?.setItem(key, JSON.stringify(life.snapshot())); } catch { /* a full storage must not stop the ship */ } }
    const errand = (id) => { const job = life.errand(id); return job && job.place !== "stroll" ? job : null; };
    return Object.freeze({
      step(dt) {
        life.hull(hooks.plates?.() || []); life.step(dt);
        for (const [id, w] of [...walks]) if (life.errand(id) !== w.job) release(id);
        clock += dt; if (clock > 5) { clock = 0; save(); }
      },
      /** What the picture needs: doing (walk, food, rest, toilet …), going, look (cell), bunk, mat, below, hidden. */
      people: () => life.people().map((p) => {
        const w = walks.get(p.id), there = !p.moving && !!w && w.job.place !== "stroll" && !["walk", "idle", "alarm"].includes(p.doing);
        return { id: p.id, doing: p.doing, going: p.going, needs: p.needs, progress: p.progress, look: there ? w.look || null : null, bunk: there ? w.bunk || null : null, mat: there && !!w.mat, below: there && !!w.below, hidden: there && (!!w.below || p.doing === "toilet") };
      }),
      /** A need or a work has the Crew: the watch and the builders wait. */
      errand: (id) => !!errand(id),
      duties: life.duties, release, save, toilet: life.toilet, water: life.water, meals: life.meals, garden: life.garden, pipes: life.pipes, snapshot: life.snapshot
    });
  }
  root.BCMCalicoDeckLife = Object.freeze({ create, storageKey });
})(typeof window !== "undefined" ? window : globalThis);
