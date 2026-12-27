/* IDEA-157, step 1 (owner 26.12.2026: "у нас никто не ходит по кораблю … грядки, чтобы они рабочими были … куда в туалет ходят").
 * The daily life of the Crew in the hold: they get hungry, tired and need the toilet, and walk to the place for it; the garden
 * bed is sown, watered and picked by whoever is free, and its harvest is what they eat. Rules only: hull-dive.js draws them.
 * Step 2: the ship's water goes round. The toilet and the bed take clean water, it comes back dirty, the reclaimer cleans it, and
 * somebody has to wash its filter. No water is made or lost: clean + dirty + what the bed holds is always WATER.
 * Step 3: the water runs in four pipes. A shot that opens the hull over a pipe breaks it too: the water runs out on the floor,
 * the place it fed stands dry, until somebody mends the pipe and mops up. The layer view shows the portions in the pipes.
 * Step 4: the toilet clogs after CLOG_AT flushes and somebody has to clear it; alarms() puts every trouble of the hold into words.
 * IDEA-160, step D4: the NFT itself matters. readCrew() reads the aptitudes and the character of a Crew from any source; the skilled one
 * takes the work of the trade and does it faster, Hospitality cooks the harvest, Medical treats the wounded.
 * Owner 27.12.2026 ("упираются в одну и ту же точку … взял, починил, побежал дальше"): the round of duties. The machines ask for care one
 * after another; whoever is free picks one by trade, distance and character (all five of OCEAN), learns from it and goes on to the next.
 * Nobody stands in a queue that does not move: first the work the queue depends on. No two choose one spot.
 * The damage-control party (ship-damage-core.js) comes first: a Crew it has called drops the errand. */
(function (root) {
  "use strict";
  const WALK = 1.35;
  // Seconds from full to nothing. Short, so that one flight shows the whole day.
  const NEEDS = Object.freeze({ toilet: 150, food: 210, rest: 300 });
  const ASK = Object.freeze({ toilet: 35, food: 45, rest: 30 });
  const WORK = Object.freeze({ toilet: 6, food: 8, rest: 16, plant: 4, water: 4, harvest: 4, clean: 6, mend: 7, unclog: 6, cook: 5, heal: 5,
    fuel: 10, load: 9, tune: 8, shield: 9, vent: 9, stow: 10, kit: 7, check: 4, help: 1, chat: 5 });
  // The round of the ship: the work → its place, and the seconds until the thing asks for it again with a Crew of three; a big Crew has more to look after.
  const DUTIES = Object.freeze({ fuel: { place: "engine", lasts: 90 }, load: { place: "gun", lasts: 85 }, tune: { place: "radar", lasts: 100 }, shield: { place: "shields", lasts: 110 },
    vent: { place: "life", lasts: 115 }, stow: { place: "cargo", lasts: 95 }, kit: { place: "medkit", lasts: 130 } });
  const HELPED = 1.6, LEARN = 0.5, LEARN_AT = 12;   // work goes this much faster with a helper; experience adds up to half again, half of that after so many works
  const WATER = 14, FLUSH = 2, POUR = 3, RECLAIM = 6, FILTER_LASTS = 20, FILTER_ASK = 35, LEAK = 0.12;   // units, units, units, seconds a unit, units a filter, %, units a second
  const CLOG_AT = 12;   // flushes
  const GROW = 60, PICK = 3, MEALS_MAX = 12;
  const NEED_AT = Object.freeze({ toilet: "toilet", food: "table", rest: "bed" });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  // Whose trade a work is, and how many times faster a minor and a major do it. Our numbers: Star Atlas gives the two words only.
  const TRADE = Object.freeze({ mend: "Engineering", unclog: "Engineering", clean: "Engineering", plant: "Science", water: "Science", harvest: "Science", cook: "Hospitality", heal: "Medical",
    fuel: "Engineering", load: "Fitness", tune: "Operator", shield: "Engineering", vent: "Science", stow: "Fitness", kit: "Medical" });
  const FASTER = Object.freeze([1, 1.5, 2]), HEAL = 25, HEAL_ASK = 80;   // health points a treatment, treated below this health
  const TRADES = ["Command", "Flight", "Operator", "Engineering", "Medical", "Science", "Fitness", "Hospitality"];
  const OCEAN = ["openness", "conscientiousness", "extraversion", "agreeableness", "neuroticism"];
  /**
   * The one reader of a Crew's abilities, whatever it came from (DATA_SOURCES.md): the default roster, the wallet through our server,
   * the wallet read in the browser, a row of the crew menu. → { skills: { Engineering: 2 (major) or 1 (minor) }, ocean: { openness: 0…100 or null, … } }
   */
  const read = new WeakMap();   // asked every frame by the alarm party
  function readCrew(profile) {
    if (!profile || typeof profile !== "object") return readRow(null);
    if (!read.has(profile)) read.set(profile, readRow(profile));
    return read.get(profile);
  }
  function readRow(profile) {
    const skills = {}, ocean = Object.fromEntries(OCEAN.map((k) => [k, null]));
    const level = (v) => (/^major$/i.test(String(v)) ? 2 : /^minor$/i.test(String(v)) ? 1 : Number(v) >= 50 ? 2 : Number(v) > 0 ? 1 : 0);
    const skill = (name, v) => { const key = TRADES.find((t) => t.toLowerCase() === String(name || "").trim().toLowerCase()), n = level(v); if (key && n) skills[key] = Math.max(skills[key] || 0, n); };
    const mind = (name, v, share) => { const key = String(name || "").trim().toLowerCase(), n = Number(v); if (!(key in ocean) || ocean[key] !== null || v === null || v === "" || !Number.isFinite(n)) return; ocean[key] = clamp(Math.round(share && n <= 1 ? n * 100 : n), 0, 100); };
    const rows = [profile, profile?.raw].filter((r) => r && typeof r === "object");
    for (const r of rows) {
      for (const a of [r.aptitudes, r.characteristics?.aptitudes]) if (Array.isArray(a)) a.forEach((q) => skill(q?.name, q?.xp)); else if (a && typeof a === "object") Object.entries(a).forEach(([k, v]) => skill(k, v));
      for (const k of OCEAN) mind(k, r.characteristics?.[k]);
    }
    for (const r of rows) for (const t of Array.isArray(r.traits) ? r.traits : []) { const k = t?.trait ?? t?.trait_type; skill(k, t?.value); mind(k, t?.value, true); }
    return { skills, ocean };
  }
  // IDEA-160, D4: whose trade a post of the ship is. Our choice, like FASTER. → 0, 1 (minor) or 2 (major).
  const POST_TRADE = Object.freeze({ helm: "Flight", radar: "Operator", gun: "Command", shields: "Engineering" });
  const postSkill = (profile, post) => readCrew(profile).skills[POST_TRADE[post]] || 0;
  const num = (v, or) => (Number.isFinite(v) ? v : or);

  /**
   * crew: [{ id, x, profile? }], the profile is the NFT for readCrew(); stations: { toilet, table, bed, garden, filter } → x; saved: what snapshot() gave before.
   * hooks: busy(id) → { x, kind: run, fire, repair or pump, facing, plate, at: the x of the trouble, y: its height over the floor } while the alarm holds this Crew; reach(from, to) → can they walk there; safe(x) → is the air good there;
   *        patients() → [{ id, x, health }], everybody who can be treated; heal(id, points) gives the health back;
   *        power() → does the reclaimer get electricity; random() for tests;
   *        stays(id) → this one keeps a watch and goes on no round; onDuty(kind, id, place) → a duty is done, the ship is better for it.
   * stations may also have engine, gun, radar, shields, life, cargo, medkit: the places of DUTIES. Without them there is no such duty.
   */
  function create({ crew = [], stations = {}, saved = null, hooks = {} } = {}) {
    const random = hooks.random || Math.random;
    const garden = { stage: "empty", t: 0 };
    if (["empty", "sown", "growing", "ripe"].includes(saved?.garden?.stage)) { garden.stage = saved.garden.stage; garden.t = clamp(num(saved.garden.t, 0), 0, GROW); }
    let meals = clamp(Math.floor(num(saved?.meals, crew.length + 2)), 0, MEALS_MAX);
    let raw = clamp(Math.floor(num(saved?.raw, 0)), 0, 1);   // a harvest nobody has cooked yet
    // An old save has no water: the ship starts with clean tanks. A broken one is brought back to the same total.
    const tank = { clean: WATER, dirty: 0, bed: 0, filter: clamp(num(saved?.water?.filter, 100), 0, 100), running: false };
    if (saved?.water) {
      tank.bed = garden.stage === "growing" ? clamp(num(saved.water.bed, 0), 0, POUR) : 0;
      tank.dirty = clamp(num(saved.water.dirty, 0), 0, WATER - tank.bed); tank.clean = WATER - tank.bed - tank.dirty;
    }
    // The pipes: from where to where, what was sent through so far, where it is broken and what lies on the floor under it.
    const pipe = (id, line, from, to) => ({ id, line, from, to, sent: 0, broken: null, spill: 0, work: 0 });
    const pipes = [pipe("clean-toilet", "clean", "filter", "toilet"), pipe("clean-garden", "clean", "filter", "garden"),
      pipe("waste-toilet", "waste", "toilet", "filter"), pipe("waste-garden", "waste", "garden", "filter")]
      .filter((q) => Number.isFinite(stations[q.from]) && Number.isFinite(stations[q.to]));
    const pipeOf = (line, place) => pipes.find((q) => q.id === line + "-" + place);
    const span = (q) => [Math.min(stations[q.from], stations[q.to]), Math.max(stations[q.from], stations[q.to])];
    for (const q of pipes) {
      const was = saved?.pipes?.[q.id]; if (!Number.isFinite(was?.broken)) continue;
      q.broken = clamp(was.broken, ...span(q)); q.spill = clamp(num(was.spill, 0), 0, tank.clean + tank.dirty);
      const part = Math.min(q.spill, tank.clean); tank.clean -= part; tank.dirty -= q.spill - part;
    }
    // Hull plates whose hole has already done its harm to the pipes.
    const holes = new Set(Array.isArray(saved?.holes) ? saved.holes.filter((id) => typeof id === "string") : []);
    const toilet = { uses: clamp(Math.floor(num(saved?.toilet?.uses, 0)), 0, CLOG_AT), work: 0 }, clogged = () => toilet.uses >= CLOG_AT;
    const people = crew.map((c, i) => {
      const was = saved?.needs?.[c.id], start = (kind, n) => clamp(num(was?.[kind], n), 0, 100);
      // A new crew does not queue at one door: everybody begins the day at another point of it.
      const { skills, ocean } = readCrew(c.profile), mood = (k) => ocean[k] ?? 50;
      return { id: c.id, skills, ocean, diligence: 1.15 - 0.3 * mood("conscientiousness") / 100, nerves: 0.85 + 0.3 * mood("neuroticism") / 100, company: mood("extraversion"),
        kind: mood("agreeableness"), curious: mood("openness"), strict: mood("conscientiousness"), uneasy: mood("neuroticism"), last: null, checked: 20 + i * 13, talked: 15 + i * 9,
        xp: Object.fromEntries(TRADES.map((t) => [t, clamp(num(saved?.xp?.[c.id]?.[t], 0), 0, 999)])), home: c.x, x: c.x, facing: 1, doing: "idle", job: null, left: 0, pause: 1 + i * 1.7, moving: false,
        needs: { toilet: start("toilet", 42 + (i * 23) % 50), food: start("food", 90 - (i * 31) % 50), rest: start("rest", 70 - (i * 17) % 38) } };
    });
    const at = (kind) => stations[kind];
    // How long each thing still runs before it asks for care, 100…0. A new ship does not ask for everything at once.
    const duties = Object.keys(DUTIES).filter((k) => Number.isFinite(at(DUTIES[k].place))).map((kind, i) => ({ kind, place: DUTIES[kind].place, left: clamp(num(saved?.duties?.[kind], 25 + (i * 37) % 60), 0, 100) }));
    const taken = (place, but) => people.some((p) => p !== but && p.job?.place === place && p.job.place !== "stroll");
    const open = (p, x) => Number.isFinite(x) && (hooks.reach ? hooks.reach(p.x, x) : true) && (hooks.safe ? hooks.safe(x) : true);
    // What the others have already set out to use is not there for the next one.
    const costs = (kind) => ({ toilet: FLUSH, water: POUR }[kind] || 0);
    const free = (p) => tank.clean + 1e-9 - people.reduce((sum, o) => sum + (o !== p && o.job ? costs(o.job.kind) : 0), 0);
    const dryPipe = (kind) => { if (kind === "toilet" && clogged()) return true; const q = kind === "toilet" ? pipeOf("clean", "toilet") : kind === "water" ? pipeOf("clean", "garden") : null; return !!q && q.broken !== null; };
    const drain = (place, n) => { const q = pipeOf("waste", place); if (q) q.sent += n; if (q && q.broken !== null) q.spill += n; else tank.dirty += n; };
    const feed = (place, n) => { const q = pipeOf("clean", place); if (q) q.sent += n; };
    function mended(q) { q.broken = null; q.work = 0; tank.dirty += q.spill; q.spill = 0; }   // mopped up: into the dirty tank
    const skillOf = (p, kind) => p.skills[TRADE[kind]] || 0;
    // The NFT gives the trade, the work gives the experience.
    const learnt = (p, kind) => { const xp = p.xp[TRADE[kind]] || 0; return 1 + LEARN * xp / (xp + LEARN_AT); };
    const fasterOf = (p, kind) => FASTER[skillOf(p, kind)] * learnt(p, kind);
    const timeOf = (p, kind) => WORK[kind] * (TRADE[kind] ? p.diligence / fasterOf(p, kind) : 1);
    // A spot is free when nobody stands there and nobody is going there.
    const spotOf = (o) => (o.job ? o.job.x : o.x), clear = (p, x, gap = 0.45) => !people.some((o) => o !== p && Math.abs(spotOf(o) - x) < gap);
    /** What of the round this Crew would do now, or null. */
    function round(p) {
      if (hooks.stays?.(p.id)) return null;
      const list = duties.filter((q) => q.left < 40 + 0.45 * p.strict && !taken(q.place, p) && open(p, at(q.place)));
      // Who dislikes the new keeps three works of their own and touches the rest only when nobody else has come for long.
      if (p.curious < 40) {
        const own = [...duties].sort((a, b) => 2 * skillOf(p, b.kind) + p.xp[TRADE[b.kind]] - 2 * skillOf(p, a.kind) - p.xp[TRADE[a.kind]]).slice(0, 3);
        for (let i = list.length - 1; i >= 0; i -= 1) if (!own.includes(list[i]) && list[i].left > 5) list.splice(i, 1);
      }
      // Their own trade and what is near; the curious ones look for something new and go far, the others keep to what they know.
      const most = Math.max(1, ...Object.values(p.xp)), known = (q) => p.xp[TRADE[q.kind]] / most;
      const score = (q) => (100 - q.left) + 30 * skillOf(p, q.kind) + (50 - p.curious) * ((q.kind === p.last ? 0.8 : 0) + known(q)) - Math.abs(at(q.place) - p.x) * (6 - 0.045 * p.curious) + random() * 12;
      const best = list.map((q) => ({ q, n: score(q) })).sort((a, b) => b.n - a.n)[0]?.q;
      return best ? { kind: best.kind, place: best.place, x: at(best.place), duty: best } : null;
    }
    const wantsOf = (p) => Object.keys(ASK).filter((k) => p.needs[k] < ASK[k] && (k !== "food" || meals > 0));
    // Somebody who knows the trade better and has nothing to do takes it: the work is left to them.
    function leave(p, kind, x) {
      const o = people.filter((q) => q !== p && skillOf(q, kind) > skillOf(p, kind) && (!q.job || q.job.place === "stroll") && q.doing !== "alarm" && !hooks.busy?.(q.id) && !wantsOf(q).length && open(q, x))
        .sort((a, b) => skillOf(b, kind) - skillOf(a, kind))[0];
      if (o?.job) { o.job = null; o.doing = "idle"; }
      return !!o;
    }
    const wounded = () => (hooks.patients?.() || []).filter((w) => w && Number.isFinite(w.x) && w.health > 0 && w.health < HEAL_ASK);
    const gardenWork = () => ({ empty: "plant", sown: "water", ripe: "harvest" }[garden.stage] || null);

    function choose(p) {
      // Running water first: one Crew to a break.
      const burst = pipes.find((q) => q.broken !== null && !taken("pipe:" + q.id, p) && open(p, q.broken));
      if (burst && !leave(p, "mend", burst.broken)) return { kind: "mend", place: "pipe:" + burst.id, x: burst.broken, pipe: burst };
      if (p.skills.Medical) {
        const w = wounded().filter((q) => q.id !== p.id && !taken("patient:" + q.id, p) && open(p, q.x)).sort((a, b) => a.health - b.health)[0];
        if (w && !leave(p, "heal", w.x)) return { kind: "heal", place: "patient:" + w.id, x: w.x, patient: w.id };
      }
      if (clogged() && open(p, at("toilet")) && !taken("toilet", p) && !leave(p, "unclog", at("toilet"))) return { kind: "unclog", place: "toilet", x: at("toilet") };
      // Everybody waits for this one: without the filter there is no water, without water no flush.
      if (tank.filter <= 0 && open(p, at("filter")) && !taken("filter", p) && !leave(p, "clean", at("filter"))) return { kind: "clean", place: "filter", x: at("filter") };
      const wants = wantsOf(p).sort((a, b) => p.needs[a] - p.needs[b]);
      for (const kind of wants) {
        const place = NEED_AT[kind];
        if (!open(p, at(place)) || taken(place, p) || dryPipe(kind) || free(p) < costs(kind)) continue;
        // The kind ones let somebody pass who needs it more.
        if (p.kind >= 65 && people.some((o) => o !== p && !o.job && o.doing !== "alarm" && o.needs[kind] + 12 < p.needs[kind] && o.needs[kind] < ASK[kind] && !hooks.busy?.(o.id))) continue;
        return { kind, place, x: at(place), need: kind };
      }
      // Somebody is inside: the next one waits beside the door, one on each side. For the rest, and when it cannot be used at all, there is work.
      if (wants.includes("toilet") && taken("toilet", p) && !clogged() && open(p, at("toilet"))) {
        const side = p.x < at("toilet") ? -0.7 : 0.7, x = [at("toilet") + side, at("toilet") - side].find((q) => Math.abs(q) < 6.1 && open(p, q) && clear(p, q));
        if (x !== undefined) return { kind: "wait", place: "stroll", x, seconds: 1.5 };
      }
      if (tank.filter < FILTER_ASK && open(p, at("filter")) && !taken("filter", p) && !leave(p, "clean", at("filter"))) return { kind: "clean", place: "filter", x: at("filter") };
      if (raw && p.skills.Hospitality && meals < MEALS_MAX && open(p, at("table")) && !taken("table", p) && !leave(p, "cook", at("table"))) return { kind: "cook", place: "table", x: at("table") };
      const work = gardenWork(), dry = work === "water" && (dryPipe("water") || free(p) < POUR + FLUSH);   // the last flush is not for the plants
      if (work && !dry && open(p, at("garden")) && !taken("garden", p) && !leave(p, work, at("garden"))) return { kind: work, place: "garden", x: at("garden") };
      if (p.pause > 0) return null;
      // A second pair of hands: the kind ones join who is busy with a long work.
      if (p.kind >= 60) {
        const o = people.find((q) => q !== p && q.job?.time && TRADE[q.job.kind] && !q.moving && q.left > 2 && !people.some((h) => h.job?.kind === "help" && h.job.with === q.id) && Math.abs(q.x - p.x) < 4);
        const x = o && [0.55, -0.55].map((d) => o.x + d).find((q) => Math.abs(q) < 6.1 && clear(p, q, 0.4) && open(p, q));
        if (x !== undefined && o) return { kind: "help", place: "help:" + o.id, x, with: o.id, seconds: o.left };
      }
      const duty = round(p); if (duty) return duty;
      // The uneasy ones look at the walls again and again; the sociable ones go and talk.
      if (p.uneasy >= 55 && p.checked <= 0) {
        const x = [-5, -3, -1, 1, 3, 5].map((q) => q + random() - 0.5).filter((q) => Math.abs(q - p.x) > 1 && clear(p, q) && open(p, q))[Math.floor(random() * 3)];
        if (x !== undefined) { p.checked = 90 - 0.6 * p.uneasy; return { kind: "check", place: "stroll", x }; }
      }
      if (p.company >= 55 && p.talked <= 0) {
        const o = people.filter((q) => q !== p && !q.job && !q.moving && q.doing === "idle" && !hooks.busy?.(q.id)).sort((a, b) => b.company - a.company)[0];
        const x = o && [0.6, -0.6].map((d) => o.x + d).find((q) => Math.abs(q) < 6.1 && clear(p, q, 0.4) && open(p, q));
        if (o && x !== undefined) { p.talked = o.talked = 70 - 0.4 * p.company; o.pause = Math.max(o.pause, 9); return { kind: "chat", place: "stroll", x, with: o.id }; }
      }
      const spots = [p.home, ...Object.values(stations).map((x) => x + 0.6)].map((x) => clamp(x, -5.8, 5.8)).map((x) => [x, x - 0.55, x + 0.55, x - 1.1].find((q) => Math.abs(q) < 6.1 && clear(p, q))).filter((x) => x !== undefined && Math.abs(x - p.x) > 0.8 && open(p, x));
      if (!spots.length) return null;
      // Extraverts go where the others are, introverts back to their own corner.
      const crowd = (x) => people.reduce((n, o) => n + (o !== p && Math.abs(o.x - x) < 1.2 ? 1 : 0), 0);
      if (p.company >= 60) spots.sort((a, b) => crowd(b) - crowd(a)).splice(2); else if (p.company <= 35) spots.sort((a, b) => crowd(a) - crowd(b)).splice(2);
      return { kind: "stroll", place: "stroll", x: spots[Math.floor(random() * spots.length) % spots.length], seconds: 0 };
    }
    function finish(p, job) {
      if (job.need) p.needs[job.need] = 100;
      if (job.kind === "toilet") { const n = Math.min(tank.clean, FLUSH); tank.clean -= n; feed("toilet", n); drain("toilet", n); toilet.uses += 1; }
      if (job.kind === "unclog") { toilet.uses = 0; toilet.work = 0; }
      if (job.kind === "mend" && job.pipe.broken !== null) mended(job.pipe);
      if (job.kind === "clean") tank.filter = 100;
      if (job.kind === "cook") { raw = 0; meals = Math.min(MEALS_MAX, meals + 1); }
      if (job.kind === "heal") hooks.heal?.(job.patient, HEAL);
      if (job.kind === "food") { meals = Math.max(0, meals - 1); p.needs.toilet = Math.max(0, p.needs.toilet - 30); }
      if (job.kind === "plant") { garden.stage = "sown"; garden.t = 0; }
      if (job.kind === "water") { garden.stage = "growing"; garden.t = 0; const n = Math.min(tank.clean, POUR); tank.clean -= n; tank.bed += n; feed("garden", n); }
      if (job.kind === "harvest") { garden.stage = "empty"; garden.t = 0; meals = Math.min(MEALS_MAX, meals + PICK + Math.max(0, Math.floor(people.length / 3) - 1)); raw = 1; hooks.onHarvest?.(p.id); }
      if (job.duty) { job.duty.left = 100; hooks.onDuty?.(job.kind, p.id, job.place); }
      if (TRADE[job.kind]) p.xp[TRADE[job.kind]] = Math.min(999, p.xp[TRADE[job.kind]] + (skillOf(p, job.kind) === 2 ? 1.5 : 1));
      // The one who was helped has shown the helper how it is done.
      for (const o of people) if (o.job?.kind === "help" && o.job.with === p.id) { if (TRADE[job.kind]) o.xp[TRADE[job.kind]] = Math.min(999, o.xp[TRADE[job.kind]] + 0.5); o.job = null; o.doing = "idle"; o.pause = 0.5 + random(); }
      p.last = job.kind; p.job = null; p.doing = "idle"; p.pause = (duties.length ? 0.8 + random() * 2.4 : 2 + random() * 4) * (1.35 - 0.7 * p.strict / 100);   // the dutiful ones rest less between works
    }
    function step(dt) {
      dt = clamp(num(dt, 0), 0, 1);
      if (!dt) return;
      // The bed lets its water through while the plants grow; the reclaimer turns dirty into clean while its filter holds.
      const through = garden.stage === "growing" ? Math.min(tank.bed, dt * POUR / GROW) : tank.bed; tank.bed -= through; if (through) drain("garden", through);
      for (const q of pipes) if (q.line === "clean" && q.broken !== null) { const n = Math.min(tank.clean, dt * LEAK); tank.clean -= n; q.spill += n; q.sent += n; }
      tank.running = tank.dirty > 0.001 && tank.filter > 0 && (hooks.power ? !!hooks.power() : true);
      if (tank.running) { const n = Math.min(tank.dirty, dt / RECLAIM, tank.filter * FILTER_LASTS / 100); tank.dirty -= n; tank.clean += n; tank.filter = Math.max(0, tank.filter - n * 100 / FILTER_LASTS); if (tank.filter < 1e-6) tank.filter = 0; }
      if (garden.stage === "growing") { garden.t = Math.min(GROW, garden.t + dt); if (garden.t >= GROW) garden.stage = "ripe"; }
      for (const q of duties) if (!people.some((p) => p.job?.duty === q && p.doing === q.kind)) q.left = Math.max(0, q.left - dt * 100 / DUTIES[q.kind].lasts * Math.max(1, people.length / 3));
      for (const p of people) {
        p.checked = Math.max(0, p.checked - dt); p.talked = Math.max(0, p.talked - dt);
        for (const k in NEEDS) p.needs[k] = Math.max(0, p.needs[k] - dt * 100 / NEEDS[k] * (k === "rest" ? p.nerves : 1));
        const called = hooks.busy?.(p.id);
        if (called) { p.job = null; p.doing = "alarm"; p.alarm = called; p.moving = called.kind === "run"; if (called.facing) p.facing = called.facing; if (Number.isFinite(called.x)) p.x = called.x; p.pause = 1; continue; }
        p.alarm = null;
        if (p.doing === "alarm") p.doing = "idle";
        p.pause = Math.max(0, p.pause - dt);
        // The wounded one walks on: the medic follows, and stops when the health is back.
        if (p.job?.kind === "heal") { const w = wounded().find((q) => q.id === p.job.patient); if (w) { if (Math.abs(w.x - p.x) > 0.7) p.job.x = w.x - Math.sign(w.x - p.x) * 0.5; else p.job.x = p.x; } else { p.job = null; p.doing = "idle"; } }
        // A shut bulkhead or bad air on the way: give the errand up, another one may be possible.
        if (p.job && (!open(p, p.job.x) || dryPipe(p.job.kind) || (p.job.pipe && p.job.pipe.broken === null) || (p.job.kind === "unclog" && !clogged()) || (p.job.kind === "help" && !people.some((o) => o.id === p.job.with && o.job && !o.moving)))) { p.job = null; p.doing = "idle"; }
        if (p.lost > 0) { p.lost -= dt; continue; }
        if (!p.job) { p.job = choose(p); if (p.job) p.left = p.job.time = p.job.seconds ?? timeOf(p, p.job.kind); }
        const job = p.job;
        if (!job) { p.doing = "idle"; p.moving = false; continue; }
        // On the open deck they walk the cells of the deck, not this line: true (there), "walk", or false (no way: try later).
        if (hooks.travel) {
          const way = hooks.travel(p.id, job);
          if (way === false) { p.job = null; p.doing = "idle"; p.moving = false; p.lost = 3; continue; }
          if (way !== true) { p.moving = true; p.doing = "walk"; continue; }
          p.x = job.x;
        }
        const d = job.x - p.x;
        if (Math.abs(d) > 0.04) { p.moving = true; p.doing = "walk"; p.facing = Math.sign(d); p.x += Math.sign(d) * Math.min(Math.abs(d), WALK * dt); continue; }
        p.moving = false; p.doing = job.kind === "stroll" ? "idle" : job.kind;
        p.left -= dt * (TRADE[job.kind] && people.some((o) => o.job?.kind === "help" && o.job.with === p.id && o.doing === "help") ? HELPED : 1);
        if (job.with) { const o = people.find((q) => q.id === job.with); if (o && Math.abs(o.x - p.x) > 0.05) { p.facing = Math.sign(o.x - p.x); if (job.kind === "chat" && !o.moving) o.facing = -p.facing; } }
        if (p.left <= 0) finish(p, job);
      }
    }
    return {
      step,
      /** Everyone now: high is the pipe they mend, up at the ceiling (true) or down at the floor; doing is walk, idle, alarm, wait, toilet, food, rest, plant, water, harvest, clean, mend, unclog, cook or heal; going is where a walk leads;
       *  faster is how many times the trade speeds up what they do or go to do. */
      people: () => people.map((p) => ({ id: p.id, alarm: p.alarm ? { ...p.alarm } : null, high: p.job?.pipe ? p.job.pipe.line === "clean" : undefined, x: p.x, facing: p.facing, moving: p.moving, doing: p.doing, going: p.job && p.job.kind !== "stroll" ? p.job.kind : null,
        progress: p.job && !p.moving ? clamp(1 - p.left / (p.job.time || 1), 0, 1) : 0, faster: p.job && TRADE[p.job.kind] ? Math.round(10 * fasterOf(p, p.job.kind)) / 10 : 1, xp: { ...p.xp }, skills: { ...p.skills }, ocean: { ...p.ocean }, needs: { ...p.needs } })),
      garden: () => ({ stage: garden.stage, grown: garden.stage === "ripe" ? 1 : garden.t / GROW }),
      meals: () => meals,
      /** What this Crew is about now, or null: { kind, place, x, … }. The same object as long as the errand lasts. */
      errand: (id) => people.find((p) => p.id === id)?.job || null,
      /** The round: { kind, place, left: 100 fresh … 0 it has waited long }. */
      duties: () => duties.map((q) => ({ ...q })),
      /** A harvest waits for the cook. */
      raw: () => raw > 0,
      /** The toilet: flushes since it was cleared, and whether it is clogged. */
      toilet: () => ({ uses: toilet.uses, clogged: clogged() }),
      /** The water of the ship: clean, dirty, what the bed holds, the filter in % and whether the reclaimer runs. */
      water: () => ({ total: WATER, ...tank }),
      /** The pipes: line clean or waste, from and to (places), sent (units so far), broken (x or null), spill (units on the floor). */
      pipes: () => pipes.map((q) => ({ ...q })),
      /** plates: [{ id, x, breach }]. A new hole breaks one whole pipe that runs over it, the clean ones first. */
      hull(plates) {
        for (const h of plates) {
          if (!(h.breach > 0)) { holes.delete(h.id); continue; }
          if (holes.has(h.id)) continue;
          holes.add(h.id); const hit = pipes.find((q) => q.broken === null && h.x > span(q)[0] && h.x < span(q)[1]); if (hit) hit.broken = h.x;
        }
      },
      /** The player clears the clogged toilet within reach: how far it is, 0…1, or null. */
      unclogAt(x, dt) {
        if (!clogged() || !(Math.abs(at("toilet") - x) < 0.6)) return null;
        toilet.work += clamp(num(dt, 0), 0, 1); const done = Math.min(1, toilet.work / WORK.unclog); if (done >= 1) { toilet.uses = 0; toilet.work = 0; } return done;
      },
      /** The player mends the broken pipe within reach: how far it is, 0…1, or null when there is none. */
      mendAt(x, dt) {
        const q = pipes.find((o) => o.broken !== null && Math.abs(o.broken - x) < 0.6); if (!q) return null;
        q.work += clamp(num(dt, 0), 0, 1); const done = Math.min(1, q.work / WORK.mend); if (done >= 1) mended(q); return done;
      },
      /** What to tell the player, the worst first. */
      alerts() {
        const list = [], leaks = pipes.filter((q) => q.broken !== null), stuck = tank.dirty > 0.001 && !tank.running;
        for (const q of leaks) list.push({ code: "leak", x: q.broken, line: q.line, pipe: q.id });
        if (clogged()) list.push({ code: "clog", x: at("toilet") });
        if (!meals && people.some((p) => p.needs.food < ASK.food)) list.push({ code: "hunger", x: at("garden"), why: tank.clean < POUR && garden.stage === "sown" ? "dry" : garden.stage });
        if (people.some((p) => p.needs.toilet <= 0)) list.push({ code: "toilet", x: at("toilet") });
        if (tank.clean < FLUSH) list.push({ code: "water", x: at("filter"), why: leaks.some((q) => q.line === "clean") ? "leak" : tank.filter <= 0 ? "filter" : stuck ? "power" : "wait" });
        if (tank.filter <= 0) list.push({ code: "filter", x: at("filter") });
        if (people.some((p) => p.needs.rest <= 0)) list.push({ code: "tired", x: at("bed") });
        return list;
      },
      snapshot: () => ({ version: 1, meals, raw, toilet: { uses: toilet.uses }, garden: { ...garden }, water: { clean: tank.clean, dirty: tank.dirty, bed: tank.bed, filter: tank.filter },
        pipes: Object.fromEntries(pipes.filter((q) => q.broken !== null).map((q) => [q.id, { broken: q.broken, spill: q.spill }])), holes: [...holes], needs: Object.assign({}, saved?.needs, Object.fromEntries(people.map((p) => [p.id, { ...p.needs }]))),
        duties: Object.fromEntries(duties.map((q) => [q.kind, Math.round(q.left)])), xp: Object.assign({}, saved?.xp, Object.fromEntries(people.map((p) => [p.id, Object.fromEntries(Object.entries(p.xp).filter(([, n]) => n > 0))]))) })
    };
  }

  // ── The words of the alarms ──────────────────────────────────────────────────────────────────────────────────
  // code or code:why → [title, reason] in Russian and in English. The first title of a list is the worst.
  const ALARMS = Object.freeze({
    fire: [["Пожар", "туши огнетушителем"], ["Fire", "put it out"]], "fire:H2": [["Горит водород", "закрой переборку, туши"], ["Hydrogen burns", "close the hatch, put it out"]],
    breach: [["Пробоина", "воздух уходит за борт"], ["Hull breach", "air escapes"]], gasleak: [["Течёт газ", "почини систему"], ["Gas leak", "repair the system"]],
    gas: [["Опасный газ", "откачай газ насосом"], ["Dangerous gas", "pump it out"]], flood: [["Вода в отсеке", "включи откачку"], ["Flooded room", "start the pump"]],
    air: [["Мало кислорода", "нужен воздух в отсек"], ["Low oxygen", "the room needs air"]],
    "leak:clean": [["Течёт труба", "чистая вода на полу"], ["Pipe leaks", "clean water on the floor"]], "leak:waste": [["Течёт труба", "грязная вода на полу"], ["Pipe leaks", "dirty water on the floor"]],
    clog: [["Туалет засорён", "надо прочистить"], ["Toilet clogged", "clear it"]], toilet: [["Некуда в туалет", "экипаж терпит"], ["No free toilet", "the crew waits"]],
    hunger: [["Голод", "еды нет, грядка пустая"], ["Hunger", "no food, the bed is empty"]], "hunger:sown": [["Голод", "еды нет, полей грядку"], ["Hunger", "no food, water the bed"]],
    "hunger:dry": [["Голод", "грядке не хватает воды"], ["Hunger", "no water for the bed"]], "hunger:growing": [["Голод", "еда ещё растёт"], ["Hunger", "food still grows"]], "hunger:ripe": [["Голод", "урожай пора собрать"], ["Hunger", "the harvest is ready"]],
    water: [["Мало воды", "вода ещё очищается"], ["Little water", "it is being cleaned"]], "water:leak": [["Мало воды", "уходит через трубу"], ["Little water", "a pipe leaks"]],
    "water:filter": [["Мало воды", "фильтр забит"], ["Little water", "the filter is full"]], "water:power": [["Мало воды", "включи жизнеобеспечение"], ["Little water", "switch life support on"]],
    filter: [["Фильтр забит", "промой фильтр воды"], ["Filter is full", "wash the water filter"]], tired: [["Нет сил", "экипажу нужен сон"], ["Exhausted", "the crew needs sleep"]]
  });
  const ORDER = ["fire", "breach", "air", "gasleak", "gas", "flood", "leak", "clog", "hunger", "water", "toilet", "filter", "tired"];
  const SHIP = { fire: "fire", breach: "breach", leak: "gasleak", gas: "gas", water: "flood", air: "air" };
  /**
   * One list for the player: life = alerts() of the rules, ship = airAdvice() of every compartment with the x to look at.
   * → [{ id, code, x, room, title, why, ship }], the worst first, one line for each trouble.
   */
  function alarms({ life = [], ship = [], english = false } = {}) {
    const rows = [];
    for (const a of ship) if (SHIP[a?.code]) rows.push({ code: SHIP[a.code], why: a.code === "fire" ? a.gas : null, x: a.x, room: a.room, ship: true, id: SHIP[a.code] + "@" + a.room });
    for (const a of life) rows.push({ code: a.code, why: a.line || a.why || null, x: a.x, room: null, ship: false, id: a.code + (a.pipe ? "@" + a.pipe : "") });
    return rows.filter((r) => ORDER.includes(r.code) && Number.isFinite(r.x)).sort((a, b) => ORDER.indexOf(a.code) - ORDER.indexOf(b.code)).map((r) => {
      const [title, why] = (ALARMS[r.code + ":" + r.why] || ALARMS[r.code])[english ? 1 : 0];
      return { ...r, title, why };
    });
  }

  /**
   * Step 5: how a Crew of this height looks at its work. All in metres over the floor and ahead of the figure; time in seconds.
   * → null (nothing special) or { sit 0…1, lean, raise: they stand or sit this high, step: the height of the box under them, dx: beside the place,
   *   facing (null: as they came), hand, hand2, tool, turn: how the tool is held }.
   */
  function pose(p, time, tall) {
    if (!p || p.moving) return null;
    const wave = (speed) => Math.sin(time * speed), smooth = (v) => { const k = clamp(v, 0, 1); return k * k * (3 - 2 * k); };
    // Short people climb on a box until the shoulder is at the work.
    const short = tall < 1, near = short ? 0.17 : 0, box = (shoulder, most = 0.9) => clamp(shoulder + (short ? 0.2 : 0) - 0.775 * tall, 0, most);   // a short arm: higher and closer
    const at = (o) => ({ sit: 0, lean: 0, raise: 0, step: o.raise || 0, dx: 0, facing: 1, hand2: null, tool: null, turn: 0, ...o });
    if (p.doing === "food") {
      // Down to the bowl, up to the mouth, a moment to chew.
      const c = (time * 0.42) % 1, up = smooth(c / 0.3) - smooth((c - 0.55) / 0.3), raise = Math.max(0, 0.5 - 0.3 * tall), mouth = raise + 0.7 * tall;
      return at({ sit: 1, raise, step: raise + 0.26 * tall, lean: 0.1 * (1 - up), hand: { x: 0.24 - 0.14 * up, y: 0.66 + (mouth - 0.68) * up }, tool: "spoon", turn: 0.5 + 0.5 * up });
    }
    if (p.doing === "cook") { const raise = box(0.85); return at({ raise, lean: 0.06, hand: { x: 0.22 + 0.06 * wave(5), y: 0.84 + 0.025 * Math.cos(time * 5) }, hand2: { x: -0.05, y: 0.62 }, tool: "ladle" }); }
    if (p.doing === "water") { const raise = box(1.1); return at({ raise, dx: -0.72 + near, lean: 0.05, hand: { x: 0.36 - near + 0.05 * wave(1.6), y: 1.46 + 0.02 * wave(3.2) }, tool: "can", turn: -0.45 - 0.08 * wave(1.6) }); }
    if (p.doing === "plant") { const raise = box(1.1); return at({ raise, dx: -0.6 + near, lean: 0.12, hand: { x: 0.36 - near, y: 1.25 - 0.09 * Math.abs(wave(4)) }, tool: "trowel", turn: -0.3 }); }
    if (p.doing === "harvest") { const c = (time * 0.7) % 1, back = smooth((c - 0.4) / 0.4), raise = box(1.1); return at({ raise, dx: -0.6 + near, lean: 0.12 * (1 - back), hand: { x: (0.42 - near) - (0.3 - near) * back, y: 1.28 - 0.42 * back }, tool: c > 0.25 ? "fruit" : null }); }
    if (p.doing === "clean") { const raise = box(1.25); return at({ raise, dx: -0.42 + near, lean: 0.04, hand: { x: 0.36 - near + 0.07 * Math.cos(time * 7), y: 1.52 + 0.09 * wave(7) }, tool: "cloth" }); }
    if (p.doing === "mend" && p.high) { const raise = clamp(2.08 - 1.16 * tall, 0, 0.6); return at({ raise, facing: null, hand: { x: 0.12 + 0.03 * wave(6), y: raise + 1.17 * tall }, hand2: { x: 0.02, y: raise + 1.1 * tall }, tool: "wrench", turn: 0.35 * wave(6) }); }
    if (p.doing === "mend") return at({ sit: 1, lean: 0.3, facing: null, hand: { x: 0.34, y: 0.26 + 0.03 * wave(6) }, hand2: { x: 0.2, y: 0.24 }, tool: "wrench", turn: -1.2 + 0.4 * wave(6) });
    if (p.doing === "unclog") return at({ lean: 0.16, dx: -0.5, hand: { x: 0.34, y: 0.62 + 0.12 * wave(7) }, hand2: { x: 0.3, y: 0.74 + 0.12 * wave(7) }, tool: "plunger" });
    if (p.doing === "alarm" && p.alarm) {
      // The damage-control party. They work from the side they came from, so the trouble stays in front of them.
      const a = p.alarm, side = p.facing || 1, beside = (gap) => (Number.isFinite(a.at) ? a.at - p.x : 0) - side * gap;
      if (a.kind === "fire") return at({ facing: side, dx: beside(1.15), lean: 0.05, hand: { x: 0.2 * Math.min(1.42, tall) + 0.02 * wave(9), y: 0.52 * tall + 0.03 * wave(2.3) }, hand2: { x: 0.1 * tall, y: 0.45 * tall }, tool: "extinguisher", turn: 0.12 * wave(2.3) });
      if (a.kind === "pump") { const raise = box(0.75), down = wave(6); return at({ facing: side, raise, dx: beside(0.36 - near), lean: 0.1 - 0.06 * down, hand: { x: 0.36 - near, y: 0.76 + 0.09 * down }, hand2: { x: 0.3 - near, y: 0.76 + 0.09 * down }, tool: "pump" }); }
      if (a.kind === "repair") {
        const tool = a.plate ? "torch" : "wrench", shake = a.plate ? 0.02 * wave(3) : 0.03 * wave(6), turn = a.plate ? 0 : 0.35 * wave(6);
        // At the floor they crouch; what hangs higher than the arm is reached from a ladder.
        if (a.y < 0.5) return at({ facing: side, dx: beside(0.5), sit: 1, lean: 0.3, hand: { x: 0.34, y: 0.26 + shake }, hand2: { x: 0.2, y: 0.24 }, tool, turn: a.plate ? -0.5 : turn - 1.2 });
        const high = a.y > 1.17 * tall, raise = high ? a.y - 0.1 - 1.05 * tall : box(a.y, 0.6);
        return at({ facing: side, dx: beside(0.4 - near), raise, ladder: high && raise > 0.6, lean: 0.04, hand: { x: 0.24 - near / 2 + shake, y: high ? raise + 1.05 * tall : a.y + shake }, hand2: { x: 0.12, y: high ? raise + 0.95 * tall : a.y - 0.1 }, tool, turn: high && a.plate ? 0.5 : turn });
      }
    }
    if (p.doing === "fuel") { const raise = box(0.9); return at({ raise, dx: -0.5 + near, lean: 0.08, hand: { x: 0.36 - near, y: 0.92 + 0.02 * wave(2) }, hand2: { x: 0.24 - near, y: 0.78 }, tool: "cell", turn: 0.1 * wave(2) }); }
    if (p.doing === "load") { const c = (time * 0.6) % 1, up = smooth(c / 0.45) - smooth((c - 0.75) / 0.25), raise = box(0.95); return at({ raise, dx: -0.55 + near, lean: 0.16 * (1 - up), hand: { x: 0.24 + 0.14 * up - near / 2, y: 0.5 + 0.5 * up }, hand2: { x: 0.18, y: 0.44 + 0.5 * up }, tool: "shell", turn: 0.2 }); }
    if (p.doing === "tune" || p.doing === "shield") { const raise = box(0.95); return at({ raise, dx: -0.42 + near, lean: 0.05, hand: { x: 0.34 - near + 0.03 * wave(9), y: 0.96 + 0.03 * wave(5) }, hand2: { x: 0.28 - near, y: 0.94 + 0.03 * wave(7) }, tool: p.doing === "shield" ? "wrench" : null, turn: 0.3 * wave(5) }); }
    if (p.doing === "vent") { const raise = box(1.2); return at({ raise, dx: -0.45 + near, lean: 0.04, hand: { x: 0.34 - near, y: 1.3 + 0.05 * wave(3) }, hand2: { x: 0.28 - near, y: 1.18 + 0.05 * wave(3) }, tool: "cartridge" }); }
    if (p.doing === "stow") return at({ sit: 0.7, lean: 0.22, facing: null, hand: { x: 0.36, y: 0.42 + 0.06 * wave(4) }, hand2: { x: 0.26, y: 0.36 }, tool: "strap" });
    if (p.doing === "kit") { const raise = box(0.95); return at({ raise, dx: -0.4 + near, hand: { x: 0.32 - near, y: 0.98 + 0.03 * wave(3) }, hand2: { x: 0.2, y: 0.9 }, tool: "medkit" }); }
    if (p.doing === "check") return at({ facing: null, lean: -0.03, hand: { x: 0.3 + 0.03 * wave(1.6), y: 0.72 * Math.min(1.42, tall) + 0.12 * wave(1.1) }, tool: "lamp" });
    if (p.doing === "help") return at({ facing: null, lean: 0.12, hand: { x: 0.32, y: 0.55 * Math.min(1.42, tall) + 0.04 * wave(5) }, hand2: { x: 0.24, y: 0.5 * Math.min(1.42, tall) }, tool: "wrench", turn: 0.3 * wave(5) });
    if (p.doing === "chat") return at({ facing: null, hand: { x: 0.2 + 0.05 * wave(2.6), y: 0.58 * Math.min(1.42, tall) + 0.08 * wave(3.4) } });
    if (p.doing === "heal") return at({ lean: 0.08, facing: null, hand: { x: 0.42, y: 0.62 * Math.min(1.42, tall) + 0.03 * wave(4) }, tool: "medkit" });
    return null;
  }
  /** From the pose of the last frame to the one that is wanted, in a fifth of a second; without a work the hands are let go at once. */
  function ease(now, want, dt) {
    const k = 1 - Math.exp(-Math.max(0, dt) * 14), was = now || { sit: 0, lean: 0, raise: 0 }, to = want || { sit: 0, lean: 0, raise: 0 };
    const mix = (a, b) => a + (b - a) * k, point = (a, b) => (b ? (a ? { x: mix(a.x, b.x), y: mix(a.y, b.y) } : { ...b }) : null);
    const next = { ...to, sit: mix(was.sit, to.sit), lean: mix(was.lean, to.lean), raise: mix(was.raise, to.raise), hand: point(was.hand, to.hand), hand2: point(was.hand2, to.hand2) };
    return !want && next.sit < 0.01 && next.raise < 0.01 && Math.abs(next.lean) < 0.01 ? null : next;
  }

  // ── The hold of a friend (IDEA-159, N5) ──────────────────────────────────────────────────────────────────────
  // The owner's game sends the day of its Crew in short rows, the friend's game draws it. A person is known by the number of the
  // NFT card and the first name, nothing else of the wallet goes out.
  const STAGES = ["empty", "sown", "growing", "ripe"], MOST = 10, short = (n) => Math.round(num(n, 0) * 100) / 100;
  /** who(id) → { card, species, name }. */
  function picture(life, place, who) {
    const s = life.snapshot(), w = life.water();
    return {
      place,
      crew: life.people().slice(0, MOST).map((p) => {
        const one = who(p.id) || {}, best = Object.entries(p.skills || {}).sort((a, b) => b[1] - a[1])[0];
        return [one.card || 0, String(one.species || "").slice(0, 24), String(one.name || "").trim().split(/\s+/)[0].slice(0, 14), best ? best[0] : "", short(p.x), p.facing < 0 ? -1 : 1, p.moving ? 1 : 0, p.doing, p.going || "",
          p.faster || 1, p.high === undefined ? -1 : p.high ? 1 : 0, p.alarm ? [String(p.alarm.kind || ""), short(p.alarm.at), short(p.alarm.y), p.alarm.plate ? 1 : 0] : null];
      }),
      tanks: [STAGES.indexOf(s.garden.stage), short(s.garden.t), s.meals, s.raw, short(w.clean), short(w.dirty), short(w.bed), short(w.filter), w.running ? 1 : 0, s.toilet.uses],
      pipes: life.pipes().map((q) => [short(q.sent), q.broken === null ? null : short(q.broken), short(q.spill)])
    };
  }
  const crewId = (row, i) => "friend:" + i + ":" + row[0];
  /** The same day at the friend's screen. While the owner looks into the hold, his picture is shown as it comes; when he flies on with
   *  the hold shut, nobody counts that day there, and the Crew goes on living here from the last picture. see(picture, live). */
  function mirror(first, { stations, hooks } = {}) {
    let seen = first, live = false, own = null;
    const savedOf = (q) => ({ garden: { stage: STAGES[q.tanks[0]], t: q.tanks[1] }, meals: q.tanks[2], raw: q.tanks[3], water: { clean: q.tanks[4], dirty: q.tanks[5], bed: q.tanks[6], filter: q.tanks[7] }, toilet: { uses: q.tanks[9] } });
    const start = () => {
      own = create({ crew: seen.crew.map((row, i) => ({ id: crewId(row, i), x: row[4], profile: null })), stations, saved: savedOf(seen), hooks });
    };
    start();
    const lines = own.pipes().map(({ id, line, from, to }) => ({ id, line, from, to }));
    const rowOf = (id) => seen.crew.find((row, i) => crewId(row, i) === id);
    return {
      see(next, isLive) { if (next && (isLive || live)) seen = next; if (live && !isLive) start(); live = !!isLive; },
      live: () => live,
      hull(plates) { if (!live) own.hull(plates); },
      step(dt) { if (!live) own.step(dt); },
      people: () => (live ? seen.crew.map((row, i) => ({ id: crewId(row, i), x: row[4], facing: row[5], moving: !!row[6], doing: row[7], going: row[8] || null, faster: row[9], high: row[10] < 0 ? undefined : row[10] > 0,
        alarm: row[11] ? { kind: row[11][0], at: row[11][1], y: row[11][2], plate: !!row[11][3] } : null, progress: 0, skills: row[3] ? { [row[3]]: 1 } : {}, ocean: {}, needs: {} }))
        : own.people().map((p) => { const trade = rowOf(p.id)?.[3]; return { ...p, skills: trade ? { [trade]: 1 } : {} }; })),
      garden: () => (live ? { stage: STAGES[seen.tanks[0]], grown: seen.tanks[0] === 3 ? 1 : seen.tanks[1] / GROW } : own.garden()),
      meals: () => (live ? seen.tanks[2] : own.meals()),
      raw: () => (live ? seen.tanks[3] > 0 : own.raw()),
      toilet: () => (live ? { uses: seen.tanks[9], clogged: seen.tanks[9] >= CLOG_AT } : own.toilet()),
      water: () => (live ? { total: WATER, clean: seen.tanks[4], dirty: seen.tanks[5], bed: seen.tanks[6], filter: seen.tanks[7], running: !!seen.tanks[8] } : own.water()),
      pipes: () => (live ? lines.map((q, i) => ({ ...q, sent: seen.pipes[i]?.[0] || 0, broken: seen.pipes[i]?.[1] ?? null, spill: seen.pipes[i]?.[2] || 0, work: 0 })) : own.pipes()),
      // The troubles of the day are the owner's to mend.
      alerts: () => [], mendAt: () => undefined, unclogAt: () => undefined
    };
  }

  // ── The picture ──────────────────────────────────────────────────────────────────────────────────────────────
  const PROPS = "first-planet/mesh/library/deck_props/";
  // Where the five places stand. The floor of the cut is full of machines: the garden, the hammock and the reclaimer hang on the wall above them.
  const PLACES = Object.freeze({
    plain: Object.freeze({ toilet: 4.8, table: -3.5, bed: 3.45, garden: -0.55, filter: 1.35 }),
    calico: Object.freeze({ toilet: 5.55, table: -3.15, bed: 0.55, garden: -1.5, filter: 2.3 })
  });
  /** Where the round of the ship leads: the machines stand where the damage core has them. partX(id) → x. */
  const dutyPlaces = (partX) => ({ ...Object.fromEntries(["engine", "gun", "radar", "shields", "life"].map((id) => [id, partX(id)]).filter(([, x]) => Number.isFinite(x))), cargo: 5.05, medkit: -2.4 });
  const WORDS = { toilet: ["туалет", "toilet"], food: ["ест", "eats"], rest: ["спит", "sleeps"], plant: ["сажает", "plants"], water: ["поливает", "waters"],
    harvest: ["собирает", "picks"], clean: ["фильтр", "filter"], mend: ["чинит", "mends"], unclog: ["прочищает", "clears"], cook: ["готовит", "cooks"], heal: ["лечит", "treats"],
    fuel: ["заправка", "fuels"], load: ["снаряды", "loads"], tune: ["радар", "radar"], shield: ["щиты", "shields"], vent: ["воздух", "air"], stow: ["груз", "cargo"], kit: ["аптечка", "medkit"],
    check: ["осмотр", "checks"], help: ["помогает", "helps"], chat: ["болтает", "talks"], wait: ["терпит", "waits"], alarm: ["авария", "alarm"], run: ["бежит", "runs"], fire: ["тушит", "douses"], repair: ["чинит", "repairs"], pump: ["качает воду", "pumps"] };
  const TINT = { toilet: "#8fd3ff", food: "#ffcf7a", rest: "#c3b4ff", plant: "#9be38a", water: "#7cc9ff", harvest: "#b8f08a", clean: "#7ff0e0", mend: "#ffc76a", unclog: "#ffc76a", cook: "#ffcf7a", heal: "#ff9db0", fuel: "#7ff0e0", load: "#ffc76a", tune: "#8fd3ff", shield: "#9db8ff", vent: "#c9f2ff", stow: "#e2b98a", kit: "#ff9db0", check: "#ffe08a", help: "#9be38a", chat: "#d9c4ff", wait: "#ffb08a", alarm: "#ff8a7a", run: "#ff8a7a", fire: "#ff8a7a", repair: "#ff8a7a", pump: "#ff8a7a" };
  const TRADE_WORDS = { Command: ["командир", "command"], Flight: ["пилот", "pilot"], Operator: ["оператор", "operator"], Engineering: ["инженер", "engineer"], Medical: ["медик", "medic"], Science: ["учёный", "scientist"], Fitness: ["боец", "fighter"], Hospitality: ["повар", "cook"] };
  function icon(g, kind) {
    g.lineWidth = 5; g.lineCap = g.lineJoin = "round"; g.strokeStyle = g.fillStyle = TINT[kind];
    const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    if (kind === "toilet" || kind === "wait") { line([20, 14], [20, 34], [44, 34]); g.beginPath(); g.arc(33, 34, 12, 0, Math.PI); g.fill(); line([28, 46], [28, 52], [40, 52]); }
    else if (kind === "food") { line([22, 12], [22, 52]); line([14, 12], [14, 24], [30, 24], [30, 12]); line([44, 52], [44, 12], [50, 26], [44, 32]); }
    else if (kind === "rest") { line([14, 14], [32, 14], [14, 34], [32, 34]); line([36, 32], [50, 32], [36, 50], [50, 50]); }
    else if (kind === "water") { g.beginPath(); g.moveTo(32, 10); g.bezierCurveTo(52, 34, 46, 52, 32, 52); g.bezierCurveTo(18, 52, 12, 34, 32, 10); g.fill(); }
    else if (kind === "clean") { line([14, 14], [50, 14], [36, 32], [36, 50], [28, 50], [28, 32], [14, 14]); }
    else if (kind === "mend") { line([8, 24], [24, 24]); line([40, 24], [56, 24]); g.beginPath(); g.moveTo(32, 26); g.quadraticCurveTo(44, 48, 32, 52); g.quadraticCurveTo(20, 48, 32, 26); g.fill(); }
    else if (kind === "unclog") { line([32, 8], [32, 36]); g.beginPath(); g.arc(32, 50, 15, Math.PI, 0); g.fill(); }
    else if (kind === "heal") { g.lineWidth = 12; line([32, 14], [32, 50]); line([14, 32], [50, 32]); }
    else if (kind === "fuel") { g.strokeRect(18, 16, 22, 36); line([40, 26], [50, 20], [50, 44]); line([24, 34], [34, 34]); }
    else if (kind === "load") { g.beginPath(); g.moveTo(22, 52); g.lineTo(22, 28); g.quadraticCurveTo(32, 4, 42, 28); g.lineTo(42, 52); g.closePath(); g.stroke(); line([22, 42], [42, 42]); }
    else if (kind === "tune") { g.beginPath(); g.arc(32, 32, 20, 0, 7); g.stroke(); line([32, 32], [46, 18]); }
    else if (kind === "shield") { g.beginPath(); g.moveTo(32, 10); g.lineTo(50, 18); g.quadraticCurveTo(50, 44, 32, 54); g.quadraticCurveTo(14, 44, 14, 18); g.closePath(); g.stroke(); }
    else if (kind === "vent") { for (const y of [20, 32, 44]) { g.beginPath(); g.moveTo(12, y); g.bezierCurveTo(24, y - 10, 36, y + 10, 52, y); g.stroke(); } }
    else if (kind === "stow") { g.strokeRect(14, 20, 36, 30); line([14, 32], [50, 32]); line([32, 20], [32, 50]); }
    else if (kind === "kit") { g.strokeRect(12, 22, 40, 28); line([32, 28], [32, 44]); line([24, 36], [40, 36]); }
    else if (kind === "check") { g.beginPath(); g.arc(28, 28, 14, 0, 7); g.stroke(); line([39, 39], [52, 52]); }
    else if (kind === "help") { line([14, 32], [50, 32]); line([32, 14], [32, 50]); }
    else if (kind === "chat") { g.strokeRect(12, 14, 40, 26); line([22, 40], [22, 52], [32, 40]); }
    else if (kind === "cook") { line([10, 28], [46, 28]); line([14, 28], [18, 50], [38, 50], [42, 28]); line([23, 18], [23, 10]); line([33, 18], [33, 10]); }
    else if (["alarm", "run", "fire", "repair", "pump"].includes(kind)) { line([32, 12], [32, 36]); g.beginPath(); g.arc(32, 50, 4, 0, 7); g.fill(); }
    else { line([32, 54], [32, 26]); for (const d of [-1, 1]) { g.beginPath(); g.ellipse(32 + d * 11, 22, 12, 6, d * -0.6, 0, 7); g.fill(); } if (kind === "harvest") line([14, 54], [50, 54]); }
  }
  /** Draws the four places and says above each head what they do. figure(id) → the object to hide while its owner is behind a door or under a blanket. */
  function mount({ THREE, scene, floor, places, life, english = false, load, name, face, air, z = 0.42 }) {
    const group = new THREE.Group(); group.name = "hold-life"; scene.add(group);
    const paint = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.minFilter = THREE.LinearFilter; t.generateMipmaps = false; return t; };
    const plain = (color, extra) => new THREE.MeshBasicMaterial({ color, ...extra });
    const add = (to, geometry, material, x, y, at = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, at); to.add(m); return m; };
    let closed = false;

    // The toilet: a cabin with a door that slides open for the next one; behind it a real bowl.
    const wc = new THREE.Group(); wc.position.set(places.toilet, floor, z); wc.name = "hold-life:toilet"; group.add(wc);
    const W = 0.84, H = 1.72;
    const tiles = paint(128, 256, (g, w, h) => { g.fillStyle = "#27444f"; g.fillRect(0, 0, w, h); g.strokeStyle = "#3d6472"; g.lineWidth = 3; for (let y = 0; y <= h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); } for (let x = 0; x <= w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } const f = g.createLinearGradient(0, 0, 0, h); f.addColorStop(0, "rgba(255,240,205,.5)"); f.addColorStop(0.5, "rgba(0,0,0,0)"); f.addColorStop(1, "rgba(0,0,0,.5)"); g.fillStyle = f; g.fillRect(0, 0, w, h); });
    add(wc, new THREE.PlaneGeometry(W, H), plain(0xffffff, { map: tiles }), 0, H / 2);
    const bowl = new THREE.Group(); bowl.position.set(0, 0.02, 0.08); bowl.scale.set(1.15, 1, 0.35); wc.add(bowl);   // flat, or it shows through the shut door
    const china = plain(0xdfe9ea), shade = plain(0x9fb4b8);
    const profile = [[0.1, 0], [0.12, 0.04], [0.08, 0.14], [0.1, 0.24], [0.2, 0.36], [0.21, 0.41]].map(([x, y]) => new THREE.Vector2(x, y));
    add(bowl, new THREE.LatheGeometry(profile, 20), china, 0, 0); add(bowl, new THREE.TorusGeometry(0.17, 0.035, 8, 20), shade, 0, 0.6, -0.02).scale.set(1, 1.15, 1);
    add(bowl, new THREE.CylinderGeometry(0.15, 0.13, 0.26, 16), china, 0, 0.88, -0.05); add(bowl, new THREE.SphereGeometry(0.025, 10, 8), plain(0xffcf7a), 0, 1.03, 0);
    const door = new THREE.Group(); door.position.z = 0.19; wc.add(door);
    const panel = paint(192, 384, (g, w, h) => { const f = g.createLinearGradient(0, 0, w, 0); f.addColorStop(0, "#3f5a63"); f.addColorStop(0.5, "#6d8a92"); f.addColorStop(1, "#3a535b"); g.fillStyle = f; g.fillRect(0, 0, w, h); g.strokeStyle = "#22343b"; g.lineWidth = 8; g.strokeRect(6, 6, w - 12, h - 12); g.lineWidth = 4; g.strokeRect(26, 190, w - 52, 160); g.fillStyle = "#e9f3f2"; g.font = "bold 58px system-ui"; g.textAlign = "center"; g.fillText("WC", w / 2, 116); g.fillStyle = "#d3a24a"; g.fillRect(w - 34, 196, 12, 46); });
    add(door, new THREE.PlaneGeometry(W * 0.94, H * 0.96), plain(0xffffff, { map: panel }), 0, H / 2);
    const frame = plain(0x5b717a), lamp = plain(0x59f6a0);
    add(wc, new THREE.PlaneGeometry(0.06, H + 0.08), frame, -W / 2, H / 2, 0.2); add(wc, new THREE.PlaneGeometry(0.06, H + 0.08), frame, W / 2, H / 2, 0.2); add(wc, new THREE.PlaneGeometry(W + 0.06, 0.09), frame, 0, H + 0.02, 0.2);
    add(wc, new THREE.CircleGeometry(0.045, 16), lamp, 0, H + 0.02, 0.21);

    // Clogged: a brown pool comes out under the door.
    const pool = add(group, new THREE.CircleGeometry(1, 28), plain(0x8a6428, { transparent: true, opacity: 0.85, depthWrite: false }), places.toilet, floor + 0.03, 0.95); pool.scale.set(0.62, 0.06, 1); pool.visible = false; pool.name = "hold-life:clog";

    // The hammock: cloth between two hooks; a sleeper is the shape under the blanket.
    const bed = new THREE.Group(); bed.position.set(places.bed, floor + 1.02, z); bed.name = "hold-life:bed"; group.add(bed);
    const sag = (x, deep) => -deep * (1 - (x / 0.62) ** 2), cloth = paint(256, 32, (g, w, h) => { for (let i = 0; i < 16; i += 1) { g.fillStyle = i % 2 ? "#b98a55" : "#8f6238"; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, h * 0.6, w, h); });
    const strip = (top, low) => { const g = new THREE.PlaneGeometry(1.24, 1, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); p.setY(i, p.getY(i) > 0 ? top(x) : low(x)); } return g; };
    const cloth3 = add(bed, strip((x) => sag(x, 0.2), (x) => sag(x, 0.34)), plain(0xffffff, { map: cloth, side: THREE.DoubleSide }), 0, 0, 0.1);
    const blanket = add(bed, strip((x) => sag(x, 0.2) + 0.2 * Math.max(0, 1 - (x / 0.56) ** 2) ** 0.6, (x) => sag(x, 0.22)), plain(0x3f6f9a, { side: THREE.DoubleSide }), 0, 0, 0.09);
    const head = add(bed, new THREE.SphereGeometry(0.115, 16, 12), plain(0xd9a37c), -0.44, 0.06, 0.08); add(bed, new THREE.PlaneGeometry(0.26, 0.1), plain(0xd8dde0), -0.46, -0.02, 0.07);
    for (const d of [-1, 1]) { const rope = add(bed, new THREE.PlaneGeometry(0.025, 0.42), plain(0xc9b48a), d * 0.68, 0.17, 0.1); rope.rotation.z = -d * 0.35; add(bed, new THREE.CircleGeometry(0.05, 14), plain(0x8b9aa0), d * 0.75, 0.37, 0.11); }

    // Letters of sleep rise from the pillow.
    const snore = paint(64, 64, (g) => { g.lineWidth = 9; g.lineJoin = g.lineCap = "round"; for (const [c, w] of [["#0b1620", 17], ["#d6ccff", 9]]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(16, 16); g.lineTo(48, 16); g.lineTo(16, 48); g.lineTo(48, 48); g.stroke(); } });
    const letters = [0, 1, 2].map(() => { const m = add(bed, new THREE.PlaneGeometry(0.17, 0.17), plain(0xffffff, { map: snore, transparent: true, depthWrite: false }), 0, 0, 0.3); m.renderOrder = 18; m.visible = false; return m; });

    // What the hands hold; the hand is at the middle of the picture. Drawn for the facing to the right.
    const TOOLS = {
      spoon: (g) => { g.lineWidth = 6; g.strokeStyle = "#dfe6ea"; g.beginPath(); g.moveTo(64, 64); g.lineTo(38, 44); g.stroke(); g.fillStyle = "#dfe6ea"; g.beginPath(); g.ellipse(31, 38, 12, 8, 0.7, 0, 7); g.fill(); },
      ladle: (g) => { g.lineWidth = 7; g.strokeStyle = "#c79a5a"; g.beginPath(); g.moveTo(64, 56); g.lineTo(60, 112); g.stroke(); },
      can: (g) => { g.lineWidth = 7; g.strokeStyle = "#1c5f7c"; g.beginPath(); g.arc(60, 74, 20, Math.PI, 0); g.stroke(); g.beginPath(); g.moveTo(82, 100); g.lineTo(112, 72); g.stroke(); g.fillStyle = "#3fa9d6"; g.fillRect(36, 74, 48, 36); g.fillStyle = "#8fdcf7"; g.fillRect(41, 78, 7, 28); g.fillStyle = "#1c5f7c"; g.fillRect(106, 62, 14, 14); },
      trowel: (g) => { g.fillStyle = "#b5703a"; g.fillRect(58, 48, 12, 28); g.fillStyle = "#cfd9de"; g.beginPath(); g.moveTo(52, 76); g.lineTo(76, 76); g.lineTo(64, 116); g.fill(); },
      fruit: (g) => { g.fillStyle = "#e4573d"; g.beginPath(); g.arc(68, 74, 15, 0, 7); g.fill(); g.fillStyle = "#ffb59c"; g.beginPath(); g.arc(63, 69, 4, 0, 7); g.fill(); g.lineWidth = 6; g.strokeStyle = "#6fce5a"; g.beginPath(); g.moveTo(68, 60); g.lineTo(76, 48); g.stroke(); },
      cloth: (g) => { g.fillStyle = "#f2e6b8"; g.beginPath(); g.moveTo(44, 50); g.lineTo(88, 46); g.lineTo(84, 84); g.lineTo(66, 78); g.lineTo(48, 90); g.fill(); },
      wrench: (g) => { g.lineWidth = 11; g.strokeStyle = "#c9d4da"; g.beginPath(); g.moveTo(64, 74); g.lineTo(64, 28); g.stroke(); g.beginPath(); g.arc(64, 18, 12, -0.4, Math.PI + 0.4); g.stroke(); },
      plunger: (g) => { g.lineWidth = 8; g.strokeStyle = "#c79a5a"; g.beginPath(); g.moveTo(64, 40); g.lineTo(64, 104); g.stroke(); g.fillStyle = "#c2402f"; g.beginPath(); g.arc(64, 122, 20, Math.PI, 0); g.fill(); },
      extinguisher: (g) => { g.fillStyle = "#d92f2f"; g.beginPath(); g.moveTo(40, 66); g.quadraticCurveTo(52, 54, 64, 66); g.lineTo(64, 122); g.lineTo(40, 122); g.fill(); g.fillStyle = "#ff8f86"; g.fillRect(44, 70, 5, 46); g.fillStyle = "#f3f6f7"; g.fillRect(40, 84, 24, 12); g.lineWidth = 6; g.strokeStyle = "#20272b"; g.beginPath(); g.moveTo(52, 58); g.quadraticCurveTo(66, 44, 88, 58); g.stroke(); g.fillStyle = "#20272b"; g.beginPath(); g.moveTo(86, 53); g.lineTo(114, 46); g.lineTo(114, 72); g.lineTo(86, 64); g.fill(); },
      torch: (g) => { g.lineWidth = 9; g.strokeStyle = "#e2a93b"; g.beginPath(); g.moveTo(46, 78); g.lineTo(76, 58); g.stroke(); g.lineWidth = 6; g.strokeStyle = "#cfd9de"; g.beginPath(); g.moveTo(76, 58); g.lineTo(98, 54); g.stroke(); g.fillStyle = "#7fe3ff"; g.beginPath(); g.moveTo(98, 47); g.lineTo(124, 53); g.lineTo(98, 61); g.fill(); g.fillStyle = "#ffffff"; g.beginPath(); g.moveTo(98, 51); g.lineTo(112, 53); g.lineTo(98, 57); g.fill(); },
      pump: (g) => { g.lineWidth = 9; g.strokeStyle = "#cfd9de"; g.beginPath(); g.moveTo(64, 64); g.lineTo(64, 128); g.stroke(); g.lineWidth = 12; g.strokeStyle = "#e2a93b"; g.beginPath(); g.moveTo(40, 64); g.lineTo(88, 64); g.stroke(); },
      cell: (g) => { g.fillStyle = "#1f6f63"; g.fillRect(46, 44, 36, 62); g.fillStyle = "#7ff0e0"; g.fillRect(54, 54, 20, 42); g.fillStyle = "#cfd9de"; g.fillRect(52, 34, 24, 10); },
      shell: (g) => { g.fillStyle = "#d8a33f"; g.fillRect(52, 50, 24, 54); g.fillStyle = "#b34a2e"; g.beginPath(); g.moveTo(52, 50); g.quadraticCurveTo(64, 8, 76, 50); g.fill(); g.fillStyle = "#8a6420"; g.fillRect(50, 98, 28, 7); },
      cartridge: (g) => { g.fillStyle = "#dfe9ee"; g.fillRect(38, 46, 52, 36); g.strokeStyle = "#7f98a4"; g.lineWidth = 4; for (let x = 46; x < 90; x += 9) { g.beginPath(); g.moveTo(x, 48); g.lineTo(x, 80); g.stroke(); } },
      strap: (g) => { g.strokeStyle = "#e2a93b"; g.lineWidth = 9; g.beginPath(); g.moveTo(40, 64); g.quadraticCurveTo(70, 96, 104, 70); g.stroke(); g.fillStyle = "#cfd9de"; g.fillRect(58, 72, 16, 14); },
      lamp: (g) => { g.fillStyle = "rgba(255,240,170,.45)"; g.beginPath(); g.moveTo(78, 60); g.lineTo(126, 36); g.lineTo(126, 92); g.lineTo(78, 70); g.fill(); g.fillStyle = "#3a4750"; g.fillRect(44, 58, 36, 14); },
      medkit: (g) => { g.fillStyle = "#f3f6f7"; g.fillRect(44, 52, 48, 36); g.fillStyle = "#e23d4c"; g.fillRect(63, 57, 10, 26); g.fillRect(55, 65, 26, 10); }
    };
    const toolMaps = {}, hands = new Map(), front = (color, extra) => plain(color, { transparent: true, depthTest: false, depthWrite: false, ...extra });
    const boxMap = paint(64, 64, (g) => { g.fillStyle = "#6d7f88"; g.fillRect(0, 0, 64, 64); g.fillStyle = "#4b5c64"; g.fillRect(5, 9, 54, 50); g.fillStyle = "#9fb1b9"; g.fillRect(0, 0, 64, 7); g.fillStyle = "#e2a93b"; g.fillRect(24, 28, 16, 6); });
    const holds = (id) => { if (!hands.has(id)) { const tool = add(group, new THREE.PlaneGeometry(0.46, 0.46), front(0xffffff), 0, 0, 1.1), under = add(group, new THREE.PlaneGeometry(0.44, 1), front(0xffffff, { map: boxMap }), 0, 0, 0.7); tool.renderOrder = 21; under.renderOrder = 15; tool.name = "hold-life:tool"; under.name = "hold-life:box"; tool.visible = under.visible = false; hands.set(id, { tool, under }); } return hands.get(id); };
    // The meal and the pot on the table, their steam, and the water that falls from the can.
    const ON_TABLE = 0.52, dish = (draw, w, h) => { const m = add(group, new THREE.PlaneGeometry(w, h), front(0xffffff, { map: paint(128, 96, draw) }), places.table + 0.24, floor + ON_TABLE + h / 2, 0.98); m.renderOrder = 19; m.visible = false; return m; };
    const bowlDish = dish((g) => { g.fillStyle = "#e88b3c"; g.beginPath(); g.ellipse(64, 34, 50, 13, 0, 0, 7); g.fill(); g.fillStyle = "#e9eef0"; g.beginPath(); g.moveTo(10, 34); g.quadraticCurveTo(22, 90, 64, 90); g.quadraticCurveTo(106, 90, 118, 34); g.quadraticCurveTo(64, 60, 10, 34); g.fill(); }, 0.24, 0.18);
    const pot = dish((g) => { g.fillStyle = "#e88b3c"; g.beginPath(); g.ellipse(64, 22, 46, 10, 0, 0, 7); g.fill(); g.fillStyle = "#7d8c94"; g.beginPath(); g.moveTo(16, 22); g.lineTo(20, 90); g.lineTo(108, 90); g.lineTo(112, 22); g.quadraticCurveTo(64, 44, 16, 22); g.fill(); g.fillRect(2, 34, 124, 9); }, 0.36, 0.27);
    const steam = [0, 1, 2].map(() => { const m = add(group, new THREE.CircleGeometry(0.05, 14), front(0xffffff), 0, 0, 1); m.renderOrder = 19; m.visible = false; return m; });
    const pour = [0, 1, 2, 3, 4, 5].map(() => { const m = add(group, new THREE.CircleGeometry(0.022, 10), front(0x8fdcff), 0, 0, 1.1); m.renderOrder = 21; m.visible = false; return m; });
    // The damage-control party: foam on the fire, sparks of the torch, the hand pump on the floor with its stream, the ladder.
    const ladderMap = paint(64, 256, (g) => { g.strokeStyle = "#e2a93b"; g.lineWidth = 9; for (const x of [10, 54]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.strokeStyle = "#cfd9de"; g.lineWidth = 7; for (let y = 8; y < 256; y += 32) { g.beginPath(); g.moveTo(10, y); g.lineTo(54, y); g.stroke(); } });
    const pumpMap = paint(96, 128, (g) => { g.fillStyle = "#2f7fa3"; g.fillRect(28, 10, 34, 104); g.fillStyle = "#8fdcf7"; g.fillRect(34, 16, 6, 92); g.fillStyle = "#1c4f66"; g.fillRect(22, 4, 46, 12); g.fillRect(14, 112, 62, 14); g.fillRect(60, 40, 32, 12); g.fillRect(82, 40, 12, 24); });
    const sprays = Array.from({ length: 36 }, () => { const m = add(group, new THREE.CircleGeometry(0.05, 10), front(0xffffff), 0, 0, 1.15); m.renderOrder = 22; m.visible = false; return m; });
    let sprayed = 0;
    const drop = (x, y, size, color, opacity) => { const m = sprays[sprayed]; if (!m) return; sprayed += 1; m.visible = true; m.position.set(x, y, 1.15); m.scale.setScalar(size); m.material.color.setHex(color); m.material.opacity = opacity; };
    function sprayOf(kind, tool, dir, h) {
      if (h.pump) h.pump.visible = kind === "pump";
      if (kind === "extinguisher") for (let i = 0; i < 14; i += 1) { const k = (time * 1.6 + i / 14) % 1; drop(tool.x + dir * (0.19 + 0.85 * k), tool.y + 0.02 - 0.42 * k * k + 0.17 * k * Math.sin(i * 2.4), 0.5 + 2 * k, 0xf4fbff, 0.85 * (1 - k * 0.8)); }
      else if (kind === "torch") {
        const c = Math.cos(tool.turn), s = Math.sin(tool.turn), tipX = tool.x + dir * (0.21 * c - 0.04 * s), tipY = tool.y + 0.21 * s + 0.04 * c;
        drop(tipX, tipY, 2.6 + 0.5 * Math.sin(time * 37), 0x7fe3ff, 0.35); drop(tipX, tipY, 0.9, 0xffffff, 1);
        for (let i = 0; i < 9; i += 1) { const k = (time * 2.1 + i * 0.37) % 1, a = i * 2.4; drop(tipX + 0.32 * k * Math.cos(a), tipY + 0.24 * k * Math.sin(a) - 0.4 * k * k, 0.42 * (1 - 0.6 * k), i % 2 ? 0xffd36a : 0xff9a3a, 1 - k); }
      } else if (kind === "pump") {
        if (!h.pump) { h.pump = add(group, new THREE.PlaneGeometry(0.47, 0.62), front(0xffffff, { map: pumpMap, side: THREE.DoubleSide }), 0, 0, 1.12); h.pump.renderOrder = 22; h.pump.name = "hold-life:pump"; }
        h.pump.scale.x = dir; h.pump.position.set(tool.x + dir * 0.015, floor + 0.35, 1.12);
        for (let i = 0; i < 6; i += 1) { const k = (time * 1.8 + i / 6) % 1; drop(tool.x + dir * (0.22 + 0.16 * k), floor + 0.36 - 0.3 * k * k, 0.5, 0x8fdcff, 0.95); }
      }
    }
    function drawWork(people, figure) {
      sprayed = 0;
      const hot = people.find((p) => !p.moving && (p.doing === "food" || p.doing === "cook") && figure(p.id)?.work?.tool);
      bowlDish.visible = hot?.doing === "food"; pot.visible = hot?.doing === "cook";
      steam.forEach((m, i) => { const k = (time * 0.5 + i / 3) % 1; m.visible = !!hot; m.position.set(places.table + 0.24 + 0.05 * Math.sin(k * 6 + i), floor + ON_TABLE + (pot.visible ? 0.3 : 0.2) + 0.3 * k, 1); m.material.opacity = 0.35 * Math.sin(k * Math.PI); m.scale.setScalar(0.7 + k); });
      let wet = null;
      for (const p of people) {
        const f = figure(p.id), work = f?.work, h = holds(p.id), kind = work?.tool, dir = f?.facing || 1;
        h.tool.visible = !!(kind && f.hand); h.under.visible = !!work && work.step > 0.03 && work.raise + work.sit > 0.05;
        if (h.under.visible) { h.under.scale.y = work.step; h.under.position.set(f.x, floor + 0.04 + work.step / 2, 0.7); }
        if (h.under.userData.ladder !== !!work?.ladder) { h.under.userData.ladder = !!work?.ladder; h.under.material.map = work?.ladder ? ladderMap : boxMap; h.under.material.needsUpdate = true; }
        if (!h.tool.visible) { if (h.pump) h.pump.visible = false; continue; }
        if (h.tool.userData.kind !== kind) { h.tool.userData.kind = kind; h.tool.material.map = toolMaps[kind] ||= paint(128, 128, TOOLS[kind]); h.tool.material.needsUpdate = true; }
        h.tool.position.set(f.x + f.hand.x, f.hand.y, 1.1); h.tool.scale.x = dir; h.tool.rotation.z = work.turn * dir; h.tool.material.side = THREE.DoubleSide;
        if (kind === "can") wet = { x: h.tool.position.x + dir * 0.17, y: h.tool.position.y - 0.12, dir };
        sprayOf(kind, { x: h.tool.position.x, y: h.tool.position.y, turn: work.turn }, dir, h);
      }
      for (let i = sprayed; i < sprays.length; i += 1) sprays[i].visible = false;
      pour.forEach((m, i) => { const k = (time * 1.7 + i / pour.length) % 1; m.visible = !!wet; if (wet) m.position.set(wet.x + wet.dir * (0.12 * k + 0.02 * (i % 3)), wet.y - 0.26 * k * k - 0.03 * k, 1.1); });
    }

    // The garden: the owner's hydroponic bed on a wall shelf under its lamp, the plants of the stage it is in.
    const plot = new THREE.Group(); plot.position.set(places.garden, floor + 0.98, z); plot.name = "hold-life:garden"; group.add(plot);
    const glow = add(plot, new THREE.PlaneGeometry(1.5, 1), plain(0xd58cff, { map: paint(64, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,255,255,.55)"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.beginPath(); g.moveTo(16, 0); g.lineTo(48, 0); g.lineTo(64, 64); g.lineTo(0, 64); g.fill(); }), transparent: true, depthWrite: false }), 0, 0.42, -0.06);
    add(plot, new THREE.PlaneGeometry(0.8, 0.05), plain(0xf3d7ff), 0, 0.93, 0); add(plot, new THREE.PlaneGeometry(1.24, 0.05), plain(0x6b7f88), 0, -0.02, 0.3);
    const beds = {}, shown = { empty: 1, sown: 1, growing: 2, ripe: 3 };
    const fit = (src, width, tall) => { const body = src.clone(true), box = new THREE.Box3().setFromObject(body), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), g = new THREE.Group(); body.position.set(-mid.x, -box.min.y, -mid.z); g.add(body); g.scale.setScalar(width ? width / Math.max(0.01, size.x) : tall / Math.max(0.01, size.y)); return g; };
    const bring = (name, then) => load(PROPS + name).then((src) => { if (!closed && src) then(src); }).catch(() => {});
    for (const n of [1, 2, 3]) bring("hydro_bed_" + n + ".glb", (src) => { beds[n] = fit(src, 1.15); beds[n].visible = false; plot.add(beds[n]); });
    bring("mess_table.glb", (src) => { const g = fit(src, 0, 0.62); g.position.set(places.table, floor, 0.62); g.name = "hold-life:table"; group.add(g);
      // In front of whoever sits behind it. The Crew is painted over everything opaque, so the table goes with them, one step later.
      g.traverse((o) => { if (!o.isMesh) return; o.renderOrder = 18; const own = (m) => { const c = m.clone(); c.transparent = true; return c; }; o.material = Array.isArray(o.material) ? o.material.map(own) : own(o.material); }); });

    // The reclaimer: the dirty tank on the left, the clean one on the right, the filter between them and the drops that pass it.
    const works = new THREE.Group(); works.position.set(places.filter, floor + 1.25, z); works.name = "hold-life:filter"; group.add(works);
    add(works, new THREE.PlaneGeometry(1.24, 0.05), plain(0x6b7f88), 0, -0.02, 0.3);
    bring("water_filter.glb", (src) => { const g = fit(src, 0, 0.62), wide = new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()).x; if (wide > 0.5) g.scale.multiplyScalar(0.5 / wide); g.position.z = 0.05; works.add(g); });
    const TALL = 0.56, tanks = {};
    for (const [key, x, color] of [["dirty", -0.4, 0x9a7a3c], ["clean", 0.4, 0x39b6ff]]) {
      add(works, new THREE.PlaneGeometry(0.3, TALL + 0.06), plain(0x8fa5ae), x, TALL / 2 + 0.03, 0.31); add(works, new THREE.PlaneGeometry(0.25, TALL), plain(0x0c1d26), x, TALL / 2 + 0.03, 0.32);
      const fill = add(works, new THREE.PlaneGeometry(0.25, 1), plain(color), x, 0, 0.33); fill.name = "hold-life:" + key;
      tanks[key] = { fill, top: add(works, new THREE.PlaneGeometry(0.25, 0.018), plain(0xffffff, { transparent: true, opacity: 0.55 }), x, 0, 0.34), level: null };
      add(works, new THREE.PlaneGeometry(0.03, TALL * 0.8), plain(0xffffff, { transparent: true, opacity: 0.18 }), x - 0.08, TALL / 2 + 0.03, 0.35);
    }
    const drops = [0, 1, 2, 3].map(() => add(works, new THREE.CircleGeometry(0.028, 12), plain(0xffffff), 0, 0, 0.36));
    const dirtColor = new THREE.Color(0x9a7a3c), cleanColor = new THREE.Color(0x39b6ff);
    const filterLamp = add(works, new THREE.CircleGeometry(0.04, 16), plain(0x59f6a0), 0, 0.7, 0.36);
    function drawWater(dt) {
      const w = life.water();
      for (const key in tanks) {
        const t = tanks[key], want = clamp(w[key] / w.total, 0, 1); t.level = t.level === null ? want : t.level + (want - t.level) * Math.min(1, dt * 4);
        const h = Math.max(0.001, t.level * TALL); t.fill.scale.y = h; t.fill.position.y = 0.03 + h / 2; t.top.position.y = 0.03 + h; t.top.visible = t.fill.visible = t.level > 0.004;
      }
      drops.forEach((d, i) => { const k = (time * 0.4 + i / drops.length) % 1; d.visible = w.running; d.position.x = -0.3 + 0.6 * k; d.position.y = 0.36 + 0.1 * Math.sin(k * Math.PI); d.material.color.copy(k < 0.5 ? dirtColor : cleanColor); });
      // Green works or rests with a good filter, amber asks for a wash, red blinks: the filter is full or there is no power.
      const stuck = w.dirty > 0.001 && !w.running;
      filterLamp.material.color.setHex(stuck ? 0xff5a48 : w.filter < FILTER_ASK ? 0xffc04a : 0x59f6a0); filterLamp.visible = !stuck || Math.sin(time * 8) > -0.2;
    }

    // The pipes: thin behind the things in the plain view, bright over the darkened hold in the layer view. All of them are one mesh,
    // all portions and drops another. Every portion of water is half a unit that the rules have really sent.
    const HUE = { clean: 0x39b6ff, waste: 0xb0863a, air: 0x9df5d8, co2: 0x9aa4ad }, PORTION = 0.5, RUN = 1.3, MANY = 120;
    const pipeWork = new THREE.Group(); pipeWork.name = "hold-life:pipes"; group.add(pipeWork);
    const top = floor + 3.4, ends = { "clean-toilet": [0.49, 0.7, 0, H + 0.02], "clean-garden": [0.31, 0.7, 0.5, 1.3], "waste-toilet": [0.2, 0.02, -0.31, 1.2], "waste-garden": [-0.4, 0.94, -0.49, 1.2] };
    const route = (x0, y0, main, x1, y1) => [[x0, y0], [x0, main], [x1, main], [x1, y1]];
    const lanes = new Map(), rules = life.pipes?.() || [];
    for (const q of rules) {
      const [ax, ay, bx, by] = ends[q.id], main = floor + { "clean-toilet": 2.2, "clean-garden": 2.04, "waste-toilet": 0.12, "waste-garden": 0.24 }[q.id], lift = q.line === "clean" ? 1.25 : 0;
      lanes.set(q.id, { line: q.line, path: route(places[q.from] + ax, floor + ay + lift, main, places[q.to] + bx, floor + by), sent: q.sent, wait: 0, run: [] });
    }
    const sky = air?.() || null;
    (sky?.rooms || []).forEach((r, i) => {
      lanes.set("air-" + i, { line: "air", room: i, path: route(sky.x + 0.1, floor + 1.35, top - 0.3, r.x + 0.1, r.y), wait: i * 0.4, run: [] });
      lanes.set("co2-" + i, { line: "co2", room: i, path: route(r.x - 0.1, r.y, top - 0.48, sky.x - 0.1, floor + 1.35), wait: i * 0.7, run: [] });
    });
    const reach = (path) => path.slice(1).reduce((sum, b, i) => sum + Math.hypot(b[0] - path[i][0], b[1] - path[i][1]), 0);
    const along = (path, s) => { for (let i = 1; i < path.length; i += 1) { const [ax, ay] = path[i - 1], [bx, by] = path[i], d = Math.hypot(bx - ax, by - ay); if (s <= d && d) return [ax + (bx - ax) * s / d, ay + (by - ay) * s / d]; s -= d; } return path[path.length - 1]; };
    // Where on its way the water leaves a broken pipe.
    const gapOf = (path, x) => clamp(x, Math.min(path[1][0], path[2][0]), Math.max(path[1][0], path[2][0]));
    { const pos = [], col = [], c = new THREE.Color(); let layer = 0;
      const tri = (color, ...p) => { c.setHex(color); for (const [x, y] of p) { pos.push(x, y, layer); col.push(c.r, c.g, c.b); } };
      const box = (x0, y0, x1, y1, r, color) => { const l = Math.min(x0, x1) - r, e = Math.max(x0, x1) + r, d = Math.min(y0, y1) - r, u = Math.max(y0, y1) + r; tri(color, [l, d], [e, d], [e, u], [l, d], [e, u], [l, u]); };
      for (const l of lanes.values()) for (const [r, shadeOf] of [[0.055, 0x0a141a], [0.034, HUE[l.line]]]) { layer += 0.0005; c.setHex(shadeOf); const color = r < 0.05 ? c.multiplyScalar(0.55).getHex() : shadeOf; for (let i = 1; i < l.path.length; i += 1) box(...l.path[i - 1], ...l.path[i], r, color); }
      // Green arrow: comes out of the machine. White arrow: goes into it.
      for (const l of lanes.values()) for (const [at, next, color, out] of [[l.path[0], l.path[1], 0x59f6a0, 1], [l.path[3], l.path[2], 0xffffff, 0]]) {
        const [x, y] = at, way = (Math.sign(next[1] - y) || 1) * (out ? 1 : -1); layer += 0.0005; box(x, y, x, y, 0.082, 0x0a141a); layer += 0.0005; tri(color, [x - 0.066, y - 0.055 * way], [x + 0.066, y - 0.055 * way], [x, y + 0.066 * way]);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
      pipeWork.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, transparent: true })));
    }
    const dark = add(group, new THREE.PlaneGeometry(13, 3.5), plain(0x050d13, { transparent: true, opacity: 0.68, depthWrite: false }), 0, floor + 1.7, 2); dark.renderOrder = 31; dark.visible = false; dark.name = "hold-life:dark";
    const beads = new THREE.InstancedMesh(new THREE.CircleGeometry(1, 14), plain(0xffffff, { transparent: true, depthWrite: false }), MANY); beads.frustumCulled = false; beads.renderOrder = 34; beads.name = "hold-life:portions"; group.add(beads);
    const spot = new THREE.Matrix4(), tone = new THREE.Color(); let layerOn = false, shownPortions = 0, used = 0;
    const bead = (x, y, r, color, depth) => { if (used >= MANY) return; spot.makeScale(r, r, 1); spot.setPosition(x, y, depth); beads.setMatrixAt(used, spot); beads.setColorAt(used, tone.setHex(color)); used += 1; };
    bead(0, 0, 0, 0xffffff, 0);   // the colours exist before the first frame, or the shader is built without them
    const breaks = new Map(rules.map((q) => {
      const g = new THREE.Group(), l = lanes.get(q.id); g.visible = false; g.name = "hold-life:break:" + q.id; group.add(g);
      const stub = plain(HUE[q.line]), hole = add(g, new THREE.PlaneGeometry(0.2, 0.16), plain(0x050d13), 0, 0, 0.01), ring = add(g, new THREE.RingGeometry(0.17, 0.21, 24), plain(0xff5a48), 0, 0, 0.02);
      add(g, new THREE.PlaneGeometry(0.7, 0.08), stub, 0, 0); hole.rotation.z = 0.3;
      const puddle = add(group, new THREE.CircleGeometry(1, 28), plain(HUE[q.line], { transparent: true, opacity: 0.75, depthWrite: false }), 0, floor + 0.03, 0.96); puddle.visible = false;
      for (const m of [...g.children, puddle]) { m.material.transparent = true; m.renderOrder = 33; } hole.renderOrder = ring.renderOrder = 34;
      return [q.id, { g, ring, puddle, y: l.path[1][1] }];
    }));
    function showLayer(on) {
      layerOn = on; dark.visible = on; pipeWork.position.z = on ? 2.1 : 0.3; pipeWork.children[0].renderOrder = on ? 32 : 0;
      for (const l of lanes.values()) if (l.sent === undefined) l.run.length = 0;
    }
    showLayer(false);
    function drawPipes(dt) {
      used = 0; const now = life.pipes?.() || [], gas = layerOn ? air?.() : null, front = layerOn ? 2.3 : 0.97;
      for (const q of now) {
        const l = lanes.get(q.id), b = breaks.get(q.id), cut = q.broken === null ? null : gapOf(l.path, q.broken);
        // A portion leaves every half unit, one behind another; in a fast hour the queue is cut short.
        l.wait -= dt; if (q.sent - l.sent > PORTION * 8) l.sent = q.sent - PORTION * 8;
        if (q.sent - l.sent >= PORTION - 1e-6 && l.wait <= 0) { l.sent += PORTION; l.wait = 0.22; l.run.push(0); }
        const first = Math.abs(l.path[1][1] - l.path[0][1]), end = cut === null ? reach(l.path) : first + Math.abs(cut - l.path[1][0]);
        l.run = l.run.map((s) => s + dt * RUN).filter((s) => s < end);
        b.g.visible = cut !== null; b.puddle.visible = q.spill > 0.02;
        if (cut !== null) {
          b.g.position.set(cut, b.y, front - 0.05); b.ring.scale.setScalar(1 + 0.18 * Math.sin(time * 7));
          const wet = q.line === "clean" ? life.water().clean > 0.01 : l.run.length > 0, fall = b.y - floor;
          if (wet) for (let i = 0; i < 7; i += 1) { const k = (time * 1.5 + i / 7) % 1; bead(cut + (i % 3 - 1) * 0.1 * k, b.y - fall * k * k, 0.045, HUE[q.line], front); }
          b.puddle.position.x = cut;
        }
        if (b.puddle.visible) { const wide = Math.min(1.1, 0.25 + 0.3 * Math.sqrt(q.spill)); b.puddle.scale.set(wide, 0.07, 1); b.puddle.position.z = front - 0.06; }
      }
      if (layerOn) {
        for (const l of lanes.values()) if (l.room !== undefined && gas) {
          // Air goes round while life support has power and the vent of the room is open; the grey ones carry breath out of a stale room.
          const room = gas.rooms[l.room], flows = gas.power > 0.02 && room.open && (l.line === "air" || room.stale); l.wait -= dt;
          if (flows && l.wait <= 0) { l.run.push(0); l.wait = l.line === "air" ? 0.9 / Math.max(0.3, gas.power) : 1.5; }
          const end = reach(l.path); l.run = l.run.map((s) => s + dt * RUN * 1.4).filter((s) => s < end);
        }
        for (const l of lanes.values()) for (const s of l.run) { const [x, y] = along(l.path, s); bead(x, y, 0.082, 0x0a141a, 2.28); bead(x, y, 0.062, HUE[l.line], 2.3); }
        (gas?.rooms || []).forEach((r) => { if (!r.open) { bead(r.x, r.y + 0.3, 0.09, 0xffa14a, 2.3); } });
        // A hole in the hull: the air of the room goes out through it.
        for (const h of gas?.leaks || []) for (let i = 0; i < 6; i += 1) { const k = (time * 0.9 + i / 6) % 1; bead(h.fromX + (h.x - h.fromX) * k + 0.12 * Math.sin(i * 2.4) * (1 - k), h.fromY + (h.y - h.fromY) * k, 0.055 * (1 - 0.4 * k), HUE.air, 2.3); }
      }
      shownPortions = used; beads.count = used; beads.visible = used > 0; beads.instanceMatrix.needsUpdate = true; if (beads.instanceColor) beads.instanceColor.needsUpdate = true;
    }

    // Over each head: what they do now. One word and its sign; a plain walk says where to.
    const signs = new Map(), labels = {};
    // The Crew's own first name stands under it, and stays when there is nothing to tell.
    const label = (kind, who, faster = 1, trade = "") => (labels[(kind || "") + "|" + who + "|" + faster + "|" + trade] ||= paint(256, 112, (g) => {
      g.textBaseline = "middle"; g.lineWidth = 3;
      if (kind) {
        const text = WORDS[kind][english ? 1 : 0] + (faster > 1 ? " ×" + (english ? String(faster) : String(faster).replace(".", ",")) : ""); g.font = "600 34px system-ui"; const long = g.measureText(text).width; if (long > 172) g.font = "600 " + Math.floor(34 * 172 / long) + "px system-ui"; const w = 78 + Math.min(172, long), x = (256 - w) / 2;
        g.fillStyle = "rgba(8,20,28,.86)"; g.strokeStyle = TINT[kind]; g.beginPath(); g.moveTo(x + 20, 3); g.arcTo(x + w, 3, x + w, 69, 20); g.arcTo(x + w, 69, x, 69, 20); g.arcTo(x, 69, x, 3, 20); g.arcTo(x, 3, x + w, 3, 20); g.closePath(); g.fill(); g.stroke();
        g.save(); g.translate(x + 6, 4); icon(g, kind); g.restore(); g.fillStyle = "#f2f7f7"; g.fillText(text, x + 62, 38);
      }
      // Nothing to tell: the trade of the NFT stands over the name.
      else if (trade) { g.font = "600 27px system-ui"; g.textAlign = "center"; g.lineWidth = 6; g.lineJoin = "round"; g.strokeStyle = "rgba(6,14,20,.9)"; g.strokeText(trade, 128, 64); g.fillStyle = "#ffcf7a"; g.fillText(trade, 128, 64); g.textAlign = "left"; }
      if (who) { g.font = "600 27px system-ui"; g.textAlign = "center"; g.lineWidth = 6; g.strokeStyle = "rgba(6,14,20,.9)"; g.lineJoin = "round"; g.strokeText(who, 128, 93); g.fillStyle = "#cfe6ea"; g.fillText(who, 128, 93); }
    }));
    const tradeOf = (p) => { const best = Object.entries(p.skills || {}).sort((a, b) => b[1] - a[1])[0]; return best ? TRADE_WORDS[best[0]][english ? 1 : 0] : ""; };
    const firstName = (id) => String(name?.(id) || "").trim().split(/\s+/)[0].slice(0, 14);
    // The sleeper's own head on the pillow: the top of the cutout, turned to lie down.
    const faces = new Map(), pillowFace = add(bed, new THREE.PlaneGeometry(0.34, 0.34), new THREE.MeshBasicMaterial({ transparent: true, alphaTest: 0.05, depthWrite: false }), -0.42, 0.05, 0.12);
    pillowFace.rotation.z = Math.PI / 2; pillowFace.visible = false; pillowFace.renderOrder = 17;
    function faceOf(id) {
      if (faces.has(id)) return faces.get(id);
      const from = face?.(id); if (!from) return null;
      const side = Math.min(from.width, Math.round(from.height * 0.27)), t = paint(128, 128, (g) => g.drawImage(from, (from.width - side) / 2, 0, side, side, 0, 0, 128, 128));
      faces.set(id, t); return t;
    }
    let time = 0, doorAt = 1;
    return {
      group,
      /** A person's figure is not drawn while they are behind the door or under the blanket. */
      hidden: (p) => p.doing === "toilet" || p.doing === "rest",
      /** figure(id) → { x, top, facing, hand: { x, y }, work }: how that Crew is drawn now. */
      step(dt, figure = () => null) {
        time += dt; drawWater(dt); drawPipes(dt); const people = life.people(), garden = life.garden(), busy = people.some((p) => p.doing === "toilet"), near = people.some((p) => p.going === "toilet" && Math.abs(p.x - places.toilet) < 0.7);
        doorAt += ((near && !busy ? 1 : 0) - doorAt) * Math.min(1, dt * 7); door.position.x = 0; door.scale.x = Math.max(0.04, 1 - doorAt); door.position.x = -W * 0.47 * doorAt; const stop = !!life.toilet?.().clogged; pool.visible = stop; lamp.color.setHex(stop ? (Math.sin(time * 8) > 0 ? 0xffb03a : 0x5a3a10) : busy ? 0xff5a48 : 0x59f6a0);
        const sleeper = people.find((p) => p.doing === "rest"), pillow = sleeper && faceOf(sleeper.id); blanket.visible = !!sleeper; head.visible = !!sleeper && !pillow; pillowFace.visible = !!pillow; if (pillow && pillowFace.material.map !== pillow) { pillowFace.material.map = pillow; pillowFace.material.needsUpdate = true; } blanket.scale.y = 1 + 0.03 * Math.sin(time * 2.2); cloth3.position.y = sleeper ? -0.03 : 0; bed.rotation.z = 0.02 * Math.sin(time * 1.1);
        letters.forEach((m, i) => { const k = (time * 0.33 + i / 3) % 1; m.visible = !!sleeper; m.position.set(-0.36 + 0.3 * k + 0.04 * Math.sin(k * 9), 0.2 + 0.5 * k, 0.3); m.scale.setScalar(0.55 + 0.6 * k); m.material.opacity = Math.sin(k * Math.PI); });
        drawWork(people, figure);
        for (const n in beds) beds[n].visible = +n === shown[garden.stage];
        const grown = beds[shown[garden.stage]]; if (grown) grown.position.y = 0; glow.material.opacity = garden.stage === "growing" ? 0.9 : 0.45;
        for (const p of people) {
          let sign = signs.get(p.id);
          if (!sign) { sign = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false })); sign.renderOrder = 30; sign.scale.set(1.3, 0.569, 1); sign.center.set(0.5, 0.35); sign.name = "hold-life:sign"; group.add(sign); signs.set(p.id, sign); }
          const kind = p.doing === "walk" ? p.going : p.doing === "alarm" ? p.alarm?.kind || "alarm" : p.doing;
          const who = firstName(p.id), known = WORDS[kind] ? kind : "", faster = known ? p.faster || 1 : 1, trade = known ? "" : tradeOf(p), key = known + "|" + who + "|" + faster + "|" + trade; sign.visible = !!(known || who || trade); if (!sign.visible) continue;
          if (sign.userData.kind !== key) { sign.userData.kind = key; sign.material.map = label(known, who, faster, trade); sign.material.needsUpdate = true; }
          sign.material.opacity = p.doing === "walk" || p.doing === "idle" ? 0.72 : 1;
          const up = p.doing === "toilet" ? H + 0.24 : p.doing === "rest" ? 1.42 : (figure(p.id)?.top || 1.42) + 0.22, behind = p.doing === "toilet" || p.doing === "rest";
          // On the ladder the sign hangs behind the back: over the head is the hole they weld.
          const f = figure(p.id), aside = f?.work?.ladder ? -f.facing * 0.95 : 0;
          sign.position.set(behind ? p.x : (f?.x ?? p.x) + aside, floor + up + 0.02 * Math.sin(time * 3 + p.x), 1.2);
        }
      },
      /** The layer of pipes: everything else goes dark, the portions of water and air become visible. No argument: is it on. */
      layer(on) { if (typeof on === "boolean" && on !== layerOn) showLayer(on); return layerOn; },
      portions: () => shownPortions,
      dispose() { closed = true; scene.remove(group); }
    };
  }
  root.BCMHoldLife = Object.freeze({ create, picture, mirror, crewId, mount, pose, ease, alarms, readCrew, TRADE, DUTIES, FASTER, HEAL, HEAL_ASK, ALARMS, CLOG_AT, POST_TRADE, postSkill, PLACES, dutyPlaces, WORDS, NEEDS, ASK, WORK, GROW, PICK, MEALS_MAX, WALK, WATER, FLUSH, POUR, RECLAIM, FILTER_LASTS, LEAK });
})(typeof window !== "undefined" ? window : globalThis);
