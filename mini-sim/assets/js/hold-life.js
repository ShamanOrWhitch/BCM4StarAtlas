/* IDEA-157, step 1 (owner 26.12.2026: "у нас никто не ходит по кораблю … грядки, чтобы они рабочими были … куда в туалет ходят").
 * The daily life of the Crew in the hold: they get hungry, tired and need the toilet, and walk to the place for it; the garden
 * bed is sown, watered and picked by whoever is free, and its harvest is what they eat. Rules only: hull-dive.js draws them.
 * Step 2: the ship's water goes round. The toilet and the bed take clean water, it comes back dirty, the reclaimer cleans it, and
 * somebody has to wash its filter. No water is made or lost: clean + dirty + what the bed holds is always WATER.
 * The damage-control party (ship-damage-core.js) comes first: a Crew it has called drops the errand. */
(function (root) {
  "use strict";
  const WALK = 1.35;
  // Seconds from full to nothing. Short, so that one flight shows the whole day.
  const NEEDS = Object.freeze({ toilet: 150, food: 210, rest: 300 });
  const ASK = Object.freeze({ toilet: 35, food: 45, rest: 30 });
  const WORK = Object.freeze({ toilet: 6, food: 8, rest: 16, plant: 4, water: 4, harvest: 4, clean: 6 });
  const WATER = 14, FLUSH = 2, POUR = 3, RECLAIM = 6, FILTER_LASTS = 20, FILTER_ASK = 35;   // units, units, units, seconds a unit, units a filter, %
  const GROW = 60, PICK = 3, MEALS_MAX = 12;
  const NEED_AT = Object.freeze({ toilet: "toilet", food: "table", rest: "bed" });
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const num = (v, or) => (Number.isFinite(v) ? v : or);

  /**
   * crew: [{ id, x }]; stations: { toilet, table, bed, garden, filter } → x; saved: what snapshot() gave before.
   * hooks: busy(id) → { x } while the alarm holds this Crew; reach(from, to) → can they walk there; safe(x) → is the air good there;
   *        power() → does the reclaimer get electricity; random() for tests.
   */
  function create({ crew = [], stations = {}, saved = null, hooks = {} } = {}) {
    const random = hooks.random || Math.random;
    const garden = { stage: "empty", t: 0 };
    if (["empty", "sown", "growing", "ripe"].includes(saved?.garden?.stage)) { garden.stage = saved.garden.stage; garden.t = clamp(num(saved.garden.t, 0), 0, GROW); }
    let meals = clamp(Math.floor(num(saved?.meals, crew.length + 2)), 0, MEALS_MAX);
    // An old save has no water: the ship starts with clean tanks. A broken one is brought back to the same total.
    const tank = { clean: WATER, dirty: 0, bed: 0, filter: clamp(num(saved?.water?.filter, 100), 0, 100), running: false };
    if (saved?.water) {
      tank.bed = garden.stage === "growing" ? clamp(num(saved.water.bed, 0), 0, POUR) : 0;
      tank.dirty = clamp(num(saved.water.dirty, 0), 0, WATER - tank.bed); tank.clean = WATER - tank.bed - tank.dirty;
    }
    const people = crew.map((c, i) => {
      const was = saved?.needs?.[c.id], start = (kind, n) => clamp(num(was?.[kind], n), 0, 100);
      // A new crew does not queue at one door: everybody begins the day at another point of it.
      return { id: c.id, home: c.x, x: c.x, facing: 1, doing: "idle", job: null, left: 0, pause: 1 + i * 1.7, moving: false,
        needs: { toilet: start("toilet", 42 + (i * 23) % 50), food: start("food", 90 - (i * 31) % 50), rest: start("rest", 70 - (i * 17) % 38) } };
    });
    const at = (kind) => stations[kind];
    const taken = (place, but) => people.some((p) => p !== but && p.job?.place === place && p.job.place !== "stroll");
    const open = (p, x) => Number.isFinite(x) && (hooks.reach ? hooks.reach(p.x, x) : true) && (hooks.safe ? hooks.safe(x) : true);
    // What the others have already set out to use is not there for the next one.
    const costs = (kind) => ({ toilet: FLUSH, water: POUR }[kind] || 0);
    const free = (p) => tank.clean + 1e-9 - people.reduce((sum, o) => sum + (o !== p && o.job ? costs(o.job.kind) : 0), 0);
    const gardenWork = () => ({ empty: "plant", sown: "water", ripe: "harvest" }[garden.stage] || null);

    function choose(p) {
      const wants = Object.keys(ASK).filter((k) => p.needs[k] < ASK[k] && (k !== "food" || meals > 0)).sort((a, b) => p.needs[a] - p.needs[b]);
      for (const kind of wants) {
        const place = NEED_AT[kind];
        if (!open(p, at(place)) || taken(place, p) || free(p) < costs(kind)) continue;
        return { kind, place, x: at(place), need: kind };
      }
      // The one place they need is taken: wait beside it, not at the other end of the ship.
      const queue = wants.find((k) => k === "toilet" && open(p, at("toilet")));
      if (queue) return { kind: "wait", place: "stroll", x: at("toilet") + (p.x < at("toilet") ? -0.7 : 0.7), seconds: 1.5 };
      if (tank.filter < FILTER_ASK && open(p, at("filter")) && !taken("filter", p)) return { kind: "clean", place: "filter", x: at("filter") };
      const work = gardenWork(), dry = work === "water" && free(p) < POUR + FLUSH;   // the last flush is not for the plants
      if (work && !dry && open(p, at("garden")) && !taken("garden", p)) return { kind: work, place: "garden", x: at("garden") };
      if (p.pause > 0) return null;
      const spots = [p.home, ...Object.values(stations).map((x) => x + 0.6)].map((x) => clamp(x, -5.8, 5.8)).filter((x) => Math.abs(x - p.x) > 0.8 && open(p, x));
      if (!spots.length) return null;
      return { kind: "stroll", place: "stroll", x: spots[Math.floor(random() * spots.length) % spots.length], seconds: 0 };
    }
    function finish(p, job) {
      if (job.need) p.needs[job.need] = 100;
      if (job.kind === "toilet") { tank.clean = Math.max(0, tank.clean - FLUSH); tank.dirty += FLUSH; }
      if (job.kind === "clean") tank.filter = 100;
      if (job.kind === "food") { meals = Math.max(0, meals - 1); p.needs.toilet = Math.max(0, p.needs.toilet - 30); }
      if (job.kind === "plant") { garden.stage = "sown"; garden.t = 0; }
      if (job.kind === "water") { garden.stage = "growing"; garden.t = 0; tank.clean = Math.max(0, tank.clean - POUR); tank.bed += POUR; }
      if (job.kind === "harvest") { garden.stage = "empty"; garden.t = 0; meals = Math.min(MEALS_MAX, meals + PICK); hooks.onHarvest?.(p.id); }
      p.job = null; p.doing = "idle"; p.pause = 2 + random() * 4;
    }
    function step(dt) {
      dt = clamp(num(dt, 0), 0, 1);
      if (!dt) return;
      // The bed lets its water through while the plants grow; the reclaimer turns dirty into clean while its filter holds.
      const through = garden.stage === "growing" ? Math.min(tank.bed, dt * POUR / GROW) : tank.bed; tank.bed -= through; tank.dirty += through;
      tank.running = tank.dirty > 0.001 && tank.filter > 0 && (hooks.power ? !!hooks.power() : true);
      if (tank.running) { const n = Math.min(tank.dirty, dt / RECLAIM, tank.filter * FILTER_LASTS / 100); tank.dirty -= n; tank.clean += n; tank.filter = Math.max(0, tank.filter - n * 100 / FILTER_LASTS); if (tank.filter < 1e-6) tank.filter = 0; }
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
      /** Everyone now: doing is walk, idle, alarm, wait, toilet, food, rest, plant, water, harvest or clean; going is where a walk leads. */
      people: () => people.map((p) => ({ id: p.id, x: p.x, facing: p.facing, moving: p.moving, doing: p.doing, going: p.job && p.job.kind !== "stroll" ? p.job.kind : null,
        progress: p.job && !p.moving ? clamp(1 - p.left / (p.job.seconds || WORK[p.job.kind] || 1), 0, 1) : 0, needs: { ...p.needs } })),
      garden: () => ({ stage: garden.stage, grown: garden.stage === "ripe" ? 1 : garden.t / GROW }),
      meals: () => meals,
      /** The water of the ship: clean, dirty, what the bed holds, the filter in % and whether the reclaimer runs. */
      water: () => ({ total: WATER, ...tank }),
      /** What to tell the player, the worst first. */
      alerts() {
        const list = [];
        if (!meals && people.some((p) => p.needs.food < ASK.food)) list.push({ code: "hunger", x: at("garden") });
        if (people.some((p) => p.needs.toilet <= 0)) list.push({ code: "toilet", x: at("toilet") });
        if (tank.clean < FLUSH) list.push({ code: "water", x: at("filter") });
        if (tank.filter <= 0) list.push({ code: "filter", x: at("filter") });
        if (people.some((p) => p.needs.rest <= 0)) list.push({ code: "tired", x: at("bed") });
        return list;
      },
      snapshot: () => ({ version: 1, meals, garden: { ...garden }, water: { clean: tank.clean, dirty: tank.dirty, bed: tank.bed, filter: tank.filter }, needs: Object.fromEntries(people.map((p) => [p.id, { ...p.needs }])) })
    };
  }

  // ── The picture ──────────────────────────────────────────────────────────────────────────────────────────────
  const PROPS = "first-planet/mesh/library/deck_props/";
  // Where the five places stand. The floor of the cut is full of machines: the garden, the hammock and the reclaimer hang on the wall above them.
  const PLACES = Object.freeze({
    plain: Object.freeze({ toilet: 4.8, table: -3.5, bed: 3.45, garden: -0.55, filter: 1.35 }),
    calico: Object.freeze({ toilet: 5.55, table: -3.15, bed: 0.55, garden: -1.5, filter: 2.3 })
  });
  const WORDS = { toilet: ["туалет", "toilet"], food: ["ест", "eats"], rest: ["спит", "sleeps"], plant: ["сажает", "plants"], water: ["поливает", "waters"],
    harvest: ["собирает", "picks"], clean: ["фильтр", "filter"], wait: ["терпит", "waits"], alarm: ["авария", "alarm"] };
  const TINT = { toilet: "#8fd3ff", food: "#ffcf7a", rest: "#c3b4ff", plant: "#9be38a", water: "#7cc9ff", harvest: "#b8f08a", clean: "#7ff0e0", wait: "#ffb08a", alarm: "#ff8a7a" };
  function icon(g, kind) {
    g.lineWidth = 5; g.lineCap = g.lineJoin = "round"; g.strokeStyle = g.fillStyle = TINT[kind];
    const line = (...p) => { g.beginPath(); p.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
    if (kind === "toilet" || kind === "wait") { line([20, 14], [20, 34], [44, 34]); g.beginPath(); g.arc(33, 34, 12, 0, Math.PI); g.fill(); line([28, 46], [28, 52], [40, 52]); }
    else if (kind === "food") { line([22, 12], [22, 52]); line([14, 12], [14, 24], [30, 24], [30, 12]); line([44, 52], [44, 12], [50, 26], [44, 32]); }
    else if (kind === "rest") { line([14, 14], [32, 14], [14, 34], [32, 34]); line([36, 32], [50, 32], [36, 50], [50, 50]); }
    else if (kind === "water") { g.beginPath(); g.moveTo(32, 10); g.bezierCurveTo(52, 34, 46, 52, 32, 52); g.bezierCurveTo(18, 52, 12, 34, 32, 10); g.fill(); }
    else if (kind === "clean") { line([14, 14], [50, 14], [36, 32], [36, 50], [28, 50], [28, 32], [14, 14]); }
    else if (kind === "alarm") { line([32, 12], [32, 36]); g.beginPath(); g.arc(32, 50, 4, 0, 7); g.fill(); }
    else { line([32, 54], [32, 26]); for (const d of [-1, 1]) { g.beginPath(); g.ellipse(32 + d * 11, 22, 12, 6, d * -0.6, 0, 7); g.fill(); } if (kind === "harvest") line([14, 54], [50, 54]); }
  }
  /** Draws the four places and says above each head what they do. figure(id) → the object to hide while its owner is behind a door or under a blanket. */
  function mount({ THREE, scene, floor, places, life, english = false, load, name, face, z = 0.42 }) {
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

    // The hammock: cloth between two hooks; a sleeper is the shape under the blanket.
    const bed = new THREE.Group(); bed.position.set(places.bed, floor + 1.02, z); bed.name = "hold-life:bed"; group.add(bed);
    const sag = (x, deep) => -deep * (1 - (x / 0.62) ** 2), cloth = paint(256, 32, (g, w, h) => { for (let i = 0; i < 16; i += 1) { g.fillStyle = i % 2 ? "#b98a55" : "#8f6238"; g.fillRect(i * 16, 0, 16, h); } g.fillStyle = "rgba(0,0,0,.3)"; g.fillRect(0, h * 0.6, w, h); });
    const strip = (top, low) => { const g = new THREE.PlaneGeometry(1.24, 1, 24, 1), p = g.attributes.position; for (let i = 0; i < p.count; i += 1) { const x = p.getX(i); p.setY(i, p.getY(i) > 0 ? top(x) : low(x)); } return g; };
    const cloth3 = add(bed, strip((x) => sag(x, 0.2), (x) => sag(x, 0.34)), plain(0xffffff, { map: cloth, side: THREE.DoubleSide }), 0, 0, 0.1);
    const blanket = add(bed, strip((x) => sag(x, 0.2) + 0.2 * Math.max(0, 1 - (x / 0.56) ** 2) ** 0.6, (x) => sag(x, 0.22)), plain(0x3f6f9a, { side: THREE.DoubleSide }), 0, 0, 0.09);
    const head = add(bed, new THREE.SphereGeometry(0.115, 16, 12), plain(0xd9a37c), -0.44, 0.06, 0.08); add(bed, new THREE.PlaneGeometry(0.26, 0.1), plain(0xd8dde0), -0.46, -0.02, 0.07);
    for (const d of [-1, 1]) { const rope = add(bed, new THREE.PlaneGeometry(0.025, 0.42), plain(0xc9b48a), d * 0.68, 0.17, 0.1); rope.rotation.z = -d * 0.35; add(bed, new THREE.CircleGeometry(0.05, 14), plain(0x8b9aa0), d * 0.75, 0.37, 0.11); }

    // The garden: the owner's hydroponic bed on a wall shelf under its lamp, the plants of the stage it is in.
    const plot = new THREE.Group(); plot.position.set(places.garden, floor + 0.98, z); plot.name = "hold-life:garden"; group.add(plot);
    const glow = add(plot, new THREE.PlaneGeometry(1.5, 1), plain(0xd58cff, { map: paint(64, 64, (g) => { const f = g.createLinearGradient(0, 0, 0, 64); f.addColorStop(0, "rgba(255,255,255,.55)"); f.addColorStop(1, "rgba(255,255,255,0)"); g.fillStyle = f; g.beginPath(); g.moveTo(16, 0); g.lineTo(48, 0); g.lineTo(64, 64); g.lineTo(0, 64); g.fill(); }), transparent: true, depthWrite: false }), 0, 0.42, -0.06);
    add(plot, new THREE.PlaneGeometry(0.8, 0.05), plain(0xf3d7ff), 0, 0.93, 0); add(plot, new THREE.PlaneGeometry(1.24, 0.05), plain(0x6b7f88), 0, -0.02, 0.3);
    const beds = {}, shown = { empty: 1, sown: 1, growing: 2, ripe: 3 };
    const fit = (src, width, tall) => { const body = src.clone(true), box = new THREE.Box3().setFromObject(body), size = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3()), g = new THREE.Group(); body.position.set(-mid.x, -box.min.y, -mid.z); g.add(body); g.scale.setScalar(width ? width / Math.max(0.01, size.x) : tall / Math.max(0.01, size.y)); return g; };
    const bring = (name, then) => load(PROPS + name).then((src) => { if (!closed && src) then(src); }).catch(() => {});
    for (const n of [1, 2, 3]) bring("hydro_bed_" + n + ".glb", (src) => { beds[n] = fit(src, 1.15); beds[n].visible = false; plot.add(beds[n]); });
    bring("mess_table.glb", (src) => { const g = fit(src, 0, 0.62); g.position.set(places.table, floor, 0.62); g.name = "hold-life:table"; group.add(g); });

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

    // Over each head: what they do now. One word and its sign; a plain walk says where to.
    const signs = new Map(), labels = {};
    // The Crew's own first name stands under it, and stays when there is nothing to tell.
    const label = (kind, who) => (labels[(kind || "") + "|" + who] ||= paint(256, 112, (g) => {
      g.textBaseline = "middle"; g.lineWidth = 3;
      if (kind) {
        const text = WORDS[kind][english ? 1 : 0]; g.font = "600 34px system-ui"; const w = 78 + g.measureText(text).width, x = (256 - w) / 2;
        g.fillStyle = "rgba(8,20,28,.86)"; g.strokeStyle = TINT[kind]; g.beginPath(); g.moveTo(x + 20, 3); g.arcTo(x + w, 3, x + w, 69, 20); g.arcTo(x + w, 69, x, 69, 20); g.arcTo(x, 69, x, 3, 20); g.arcTo(x, 3, x + w, 3, 20); g.closePath(); g.fill(); g.stroke();
        g.save(); g.translate(x + 6, 4); icon(g, kind); g.restore(); g.fillStyle = "#f2f7f7"; g.fillText(text, x + 62, 38);
      }
      if (who) { g.font = "600 27px system-ui"; g.textAlign = "center"; g.lineWidth = 6; g.strokeStyle = "rgba(6,14,20,.9)"; g.lineJoin = "round"; g.strokeText(who, 128, 93); g.fillStyle = "#cfe6ea"; g.fillText(who, 128, 93); }
    }));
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
      step(dt, heads) {
        time += dt; drawWater(dt); const people = life.people(), garden = life.garden(), busy = people.some((p) => p.doing === "toilet"), near = people.some((p) => p.going === "toilet" && Math.abs(p.x - places.toilet) < 0.7);
        doorAt += ((near && !busy ? 1 : 0) - doorAt) * Math.min(1, dt * 7); door.position.x = 0; door.scale.x = Math.max(0.04, 1 - doorAt); door.position.x = -W * 0.47 * doorAt; lamp.color.setHex(busy ? 0xff5a48 : 0x59f6a0);
        const sleeper = people.find((p) => p.doing === "rest"), pillow = sleeper && faceOf(sleeper.id); blanket.visible = !!sleeper; head.visible = !!sleeper && !pillow; pillowFace.visible = !!pillow; if (pillow && pillowFace.material.map !== pillow) { pillowFace.material.map = pillow; pillowFace.material.needsUpdate = true; } blanket.scale.y = 1 + 0.03 * Math.sin(time * 2.2); cloth3.position.y = sleeper ? -0.03 : 0; bed.rotation.z = 0.02 * Math.sin(time * 1.1);
        for (const n in beds) beds[n].visible = +n === shown[garden.stage];
        const grown = beds[shown[garden.stage]]; if (grown) grown.position.y = 0; glow.material.opacity = garden.stage === "growing" ? 0.9 : 0.45;
        for (const p of people) {
          let sign = signs.get(p.id);
          if (!sign) { sign = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false })); sign.renderOrder = 30; sign.scale.set(1.3, 0.569, 1); sign.center.set(0.5, 0.35); sign.name = "hold-life:sign"; group.add(sign); signs.set(p.id, sign); }
          const kind = p.doing === "walk" ? p.going : p.doing;
          const who = firstName(p.id), key = (WORDS[kind] ? kind : "") + "|" + who; sign.visible = key !== "|"; if (!sign.visible) continue;
          if (sign.userData.kind !== key) { sign.userData.kind = key; sign.material.map = label(WORDS[kind] ? kind : "", who); sign.material.needsUpdate = true; }
          sign.material.opacity = p.doing === "walk" || p.doing === "idle" ? 0.72 : 1;
          const up = p.doing === "toilet" ? H + 0.24 : p.doing === "rest" ? 1.42 : (heads?.(p.id) || 1.42) + 0.22;
          sign.position.set(p.x, floor + up + 0.02 * Math.sin(time * 3 + p.x), 1.2);
        }
      },
      dispose() { closed = true; scene.remove(group); }
    };
  }
  root.BCMHoldLife = Object.freeze({ create, mount, PLACES, WORDS, NEEDS, ASK, WORK, GROW, PICK, MEALS_MAX, WALK, WATER, FLUSH, POUR, RECLAIM, FILTER_LASTS });
})(typeof window !== "undefined" ? window : globalThis);
