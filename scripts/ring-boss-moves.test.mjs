// Owner 22.11.2026: "Бои с боссами Ring". After the Pig, the six forms (Roller,
// Walker, Orbiter, Brawler, Runner, Stalker) all ran one pattern: tell 0.85 s,
// a torus shockwave, an open window — only the numbers differed. The design
// (RING_BOSS_AND_MAZE_GAMEPLAY_SPEC.md, #146) asks for an own move per form with
// a visible tell, a bounded hitbox, a readable answer and a recovery window.
// Step 1: ring-boss-moves.js plays each form; ring-platformer.js draws and applies it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const FILE = "mini-sim/assets/js/ring-boss-moves.js";
const FORMS = ["roller", "walker", "orbiter", "brawler", "runner", "stalker"];
const JUMP_PEAK = 1.84; // Ring jump: v 8.8, g 21

function api() {
  assert.ok(existsSync(new URL(FILE, ROOT)), "no boss moves: every form after the Pig fires the same shockwave");
  const c = vm.createContext({ Math, Number, Array, Object, JSON, String });
  c.window = c;
  vm.runInContext(read(FILE), c);
  return c.BCMRingBossMoves;
}

/** Play a form for `seconds` with a target that walks back and forth in the arena. */
function play(moves, phase, seconds, seed = 7) {
  const homeX = 18;
  const boss = moves.create(phase, { homeX, seed });
  const frames = [];
  const dt = 1 / 60;
  for (let i = 0; i < seconds * 60; i += 1) {
    const targetX = homeX - 4 + Math.sin(i / 90) * 3;
    const out = boss.step(dt, { targetX, targetY: 0 });
    frames.push(JSON.parse(JSON.stringify(out)));
  }
  return { boss, frames, homeX };
}

test("each of the six forms has its own move: states, hazard kinds and motion differ", () => {
  const moves = api();
  const signatures = new Set();
  for (let phase = 1; phase <= 6; phase += 1) {
    const { frames, homeX } = play(moves, phase, 30);
    assert.equal(frames[0].form, FORMS[phase - 1], `phase ${phase} plays ${frames[0].form}`);
    const states = [...new Set(frames.map((f) => f.state))].sort();
    const kinds = [...new Set(frames.flatMap((f) => f.hazards.map((h) => h.kind)))].sort();
    assert.ok(kinds.length >= 1, `${FORMS[phase - 1]} never attacks`);
    const xs = frames.map((f) => f.x);
    const travel = Math.max(...xs) - Math.min(...xs);
    signatures.add(states.join(",") + "|" + kinds.join(","));
    for (const f of frames) assert.ok(f.x >= homeX - 9.01 && f.x <= homeX + 9.01, `${f.form} leaves the arena (x ${f.x.toFixed(1)})`);
    if (["roller", "runner"].includes(FORMS[phase - 1])) assert.ok(travel > 10, `${FORMS[phase - 1]} does not cross the arena (travel ${travel.toFixed(1)} m)`);
  }
  assert.equal(signatures.size, 6, "two forms play the same pattern");
});

test("every attack comes after a tell of at least half a second", () => {
  const moves = api();
  for (let phase = 1; phase <= 6; phase += 1) {
    const { frames } = play(moves, phase, 30);
    const attackStates = new Set(frames.filter((f) => f.attacking).map((f) => f.state));
    for (let i = 1; i < frames.length; i += 1) {
      if (!frames[i].attacking || frames[i - 1].attacking) continue;
      // Count the tell frames right before the attack starts.
      let told = 0;
      for (let k = i - 1; k >= 0 && frames[k].tell; k -= 1) told += 1;
      assert.ok(told / 60 >= 0.5, `${frames[i].form}: ${frames[i].state} starts after only ${(told / 60).toFixed(2)} s of tell`);
    }
    assert.ok(attackStates.size >= 1, `${FORMS[phase - 1]} has no attack state`);
  }
});

test("the core opens in a window: vulnerable sometimes, never most of the time", () => {
  const moves = api();
  for (let phase = 1; phase <= 6; phase += 1) {
    const { frames } = play(moves, phase, 30);
    const open = frames.filter((f) => f.vulnerable).length / frames.length;
    assert.ok(open > 0.08 && open < 0.5, `${FORMS[phase - 1]} is open ${(open * 100).toFixed(0)} % of the time`);
    assert.ok(!frames.some((f) => f.vulnerable && f.attacking), `${FORMS[phase - 1]} is open while it attacks`);
  }
});

test("the answers work: low attacks can be jumped, the Stalker lands where it marked", () => {
  const moves = api();
  for (const phase of [1, 2, 5]) {
    const { frames } = play(moves, phase, 30);
    for (const f of frames) for (const h of f.hazards) {
      if (h.kind === "shard" || h.kind === "orb") continue;
      assert.ok(h.y1 <= JUMP_PEAK - 0.3, `${f.form}: ${h.kind} is ${h.y1} m high, a jump does not clear it`);
    }
  }
  const { frames } = play(moves, 6, 30);
  let lastMark = null;
  for (const f of frames) {
    if (f.tell && f.tell.kind === "landing") lastMark = f.tell;
    for (const h of f.hazards) if (h.kind === "landing") {
      assert.ok(lastMark, "the Stalker lands without marking the spot");
      assert.ok(Math.abs((h.x0 + h.x1) / 2 - (lastMark.x0 + lastMark.x1) / 2) < 0.01, "the Stalker lands away from its mark");
    }
  }
});

test("the Brawler is armoured in front: a shot from the back always lands", () => {
  const moves = api();
  const boss = moves.create(4, { homeX: 18, seed: 3 });
  let checkedFront = false, checkedBack = false;
  for (let i = 0; i < 60 * 20; i += 1) {
    const out = boss.step(1 / 60, { targetX: 14, targetY: 0 });
    const front = out.x + out.facing * 3;
    const back = out.x - out.facing * 3;
    if (!out.vulnerable) {
      assert.equal(boss.canBeHit(front), false, "the Brawler takes a shot in its armour");
      checkedFront = true;
    }
    // Owner 23.11.2026: while it drinks after the cannon, its shield covers the back too.
    if (!out.shielded) assert.equal(boss.canBeHit(back), true, "the Brawler's back is armoured");
    else assert.equal(boss.canBeHit(back), false, "the drinking shield lets a back shot through");
    checkedBack = true;
  }
  assert.ok(checkedFront && checkedBack);
});

test("the Ring plays the forms through the moves module and draws their tells and hazards", () => {
  const ring = read("mini-sim/assets/js/ring-platformer.js");
  assert.match(ring, /BCMRingBossMoves\.create\(/, "the Ring still fires one shockwave for every form");
  assert.match(ring, /boss\.moves\.step\(/);
  assert.match(ring, /boss\.moves\.canBeHit\(/, "armour ignores the side of the shot");
  assert.match(ring, /ring-boss-hazard/, "hazards are never drawn");
  assert.match(read("mini-sim/bcm-mini-sim.php"), /'bcm-ring-boss-moves'[\s\S]{0,120}ring-boss-moves\.js/);
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /ring-boss-moves\.js/);
});


// HARD-004 contract: the six boss state machines must take phase timing and player-facing intent from data.
// The runtime metadata is deliberately sampled on the real state transitions, not tested as a disconnected table.
test("HARD-004: all six boss patterns expose the state timing and intent consumed by runtime", () => {
  const moves = api();
  assert.ok(moves.PATTERNS, "boss patterns are still scattered through six branches; no declarative PATTERNS table");
  for (let phase = 1; phase <= 6; phase += 1) {
    const form = FORMS[phase - 1];
    const pattern = moves.PATTERNS[form];
    assert.ok(pattern, `${form} has no declarative pattern`);
    assert.ok(pattern.states && typeof pattern.states === "object", `${form} has no state definitions`);
    assert.ok(pattern.entry && pattern.states[pattern.entry], `${form} has no declared entry state`);
    assert.equal(typeof pattern.entryJitter, "boolean", `${form} has no explicit entry jitter policy`);
    const first = moves.create(phase, { homeX: 18, seed: 7 }).step(0, { targetX: 24 });
    assert.equal(first.state, pattern.entry, `${form} does not enter its declared state`);
    if (!pattern.entryJitter) assert.equal(first.stateDuration, pattern.states[pattern.entry].duration, `${form} initial phase was jittered`);
    for (const [name, spec] of Object.entries(pattern.states)) {
      assert.ok(Number.isFinite(spec.duration) && spec.duration > 0, `${form}.${name} has no positive duration`);
      assert.ok(["move", "telegraph", "attack", "recovery", "vulnerable", "guarded", "idle"].includes(spec.role), `${form}.${name} has no valid role`);
      assert.equal(typeof spec.cue, "string", `${form}.${name} has no cue string`);
      if (spec.role === "telegraph") assert.ok(typeof spec.tell === "string" && spec.tell, `${form}.${name} has no tell metadata`);
      if (spec.role === "attack") assert.ok(typeof spec.hazard === "string" && spec.hazard, `${form}.${name} has no hazard metadata`);
    }
    const { frames } = play(moves, phase, 30);
    for (const frame of frames) {
      const spec = pattern.states[frame.state];
      assert.ok(spec, `${form} entered undeclared state ${frame.state}`);
      assert.equal(frame.stateRole, spec.role, `${form}.${frame.state} role is not read from data`);
      assert.equal(frame.cue, spec.cue || "", `${form}.${frame.state} cue is not read from data`);
      const ratio = frame.stateDuration / spec.duration;
      if (spec.jitter) assert.ok(ratio >= 0.92 && ratio <= 1.08, `${form}.${frame.state} duration left its seeded jitter range: ${ratio}`);
      else assert.ok(Math.abs(ratio - 1) < 1e-9, `${form}.${frame.state} duration is not sourced from data: ${ratio}`);
    }
  }
});


test("HARD-004: replaying a boss with the same seed reproduces its phase timings and hazards", () => {
  const moves = api();
  for (let phase = 1; phase <= 6; phase += 1) {
    const a = play(moves, phase, 30, 19).frames;
    const b = play(moves, phase, 30, 19).frames;
    assert.deepEqual(b, a, `${FORMS[phase - 1]} changes its attack rhythm or hazards with the same seed`);
  }
});

test("HARD-004: the data-led boss script has its own WordPress cache marker", () => {
  const php = read("mini-sim/bcm-mini-sim.php");
  assert.match(php, /wp_enqueue_script\('bcm-ring-boss-moves'[^;]*BCM_MINI_SIM_VERSION \. '-ring-patterns-2'/);
});

// IDEA-056 step 7: a form that has lost half its health changes its pattern instead of repeating the same one.
function strikesBeforeWindow(moves, phase, hurt, seconds = 60, rage = false) {
  const boss = moves.create(phase, { homeX: 18, seed: 11 });
  const counts = [], frames = [];
  let strikes = 0, was = null, shots = false;
  for (let i = 0; i < seconds * 60; i += 1) {
    const out = JSON.parse(JSON.stringify(boss.step(1 / 60, { targetX: 14 + Math.sin(i / 90) * 3, targetY: 0, hurt, rage })));
    frames.push(out);
    if (out.state !== was) {
      if (["roll", "stomp", "drop", "punch", "dash", "leap"].includes(out.state)) strikes += 1;
      if (out.state === "fire") shots = true;
      if (out.vulnerable) { if (!shots) counts.push(strikes); strikes = 0; shots = false; }
      was = out.state;
    }
  }
  return { counts, frames };
}

test("a hurt form strikes more times in a row, every strike is told first and the core still opens", () => {
  const moves = api();
  for (let phase = 1; phase <= 6; phase += 1) {
    const form = FORMS[phase - 1], calm = form === "runner" ? 2 : 1;
    const whole = strikesBeforeWindow(moves, phase, false).counts;
    assert.ok(whole.length >= 3 && whole.every((n) => n === calm), `${form} unhurt: ${whole}`);
    const { counts, frames } = strikesBeforeWindow(moves, phase, true);
    assert.ok(counts.length >= 3 && counts.every((n) => n === calm + 1), `${form} hurt: ${counts}`);
    for (let i = 1; i < frames.length; i += 1) {
      if (!frames[i].attacking || frames[i - 1].attacking) continue;
      let told = 0;
      for (let k = i - 1; k >= 0 && frames[k].tell; k -= 1) told += 1;
      assert.ok(told / 60 >= 0.5, `${form}: a hurt strike after ${(told / 60).toFixed(2)} s of tell`);
    }
    assert.ok(frames.every((f) => f.x >= 9 - 0.01 && f.x <= 27.01), `${form} leaves the arena`);
  }
});

test("the double strikes can be survived: a pilot who jumps by the tells is never hit by roll and stomp", () => {
  const moves = api();
  for (const rage of [false, true]) for (const phase of [1, 2]) for (let seed = 1; seed <= 12; seed += 1) {
    const boss = moves.create(phase, { homeX: 18, seed });
    let x = 14;
    let y = 0, vy = 0, hits = 0, windows = 0, open = false;
    for (let i = 0; i < 60 * 40; i += 1) {
      const out = boss.step(1 / 60, { targetX: phase === 2 ? 18 : x, targetY: y, hurt: true, rage });
      if (out.state === "walk") x = out.x - 3.5; // keeps his distance from the Walker, then stands
      if (out.vulnerable && !open) windows += 1;
      open = out.vulnerable;
      // Jumps when the danger on the floor is a fifth of a second away.
      const near = out.hazards.some((h) => {
        const gap = h.x0 > x ? h.x0 - x - 0.35 : x - h.x1 - 0.35;
        return gap > 0 && gap < (h.kind === "roll" ? 13 : 9) * 0.2;
      });
      if (near && y === 0) vy = 8.8;
      vy -= 21 / 60; y = Math.max(0, y + vy / 60);
      if (y === 0) vy = 0;
      if (out.hazards.some((h) => x + 0.35 > h.x0 && x - 0.35 < h.x1 && y < h.y1)) hits += 1;
    }
    assert.ok(windows >= 4, `${FORMS[phase - 1]} opens only ${windows} times`);
    assert.equal(hits, 0, `${FORMS[phase - 1]} seed ${seed}${rage ? " in fury" : ""}: ${hits} frames of damage`);
  }
});

test("the Ring tells the form that it is hurt and the player that the pattern changed", () => {
  const ring = read("mini-sim/assets/js/ring-platformer.js");
  assert.match(ring, /const hurt = boss\.hp <= boss\.maxHp \/ 2;[\s\S]{0,200}?const out = boss\.moves\.step\(dt, \{[^}]*hurt, rage \}\)/);
  assert.match(ring, /const rage = boss\.hp <= boss\.maxHp \/ 3;/);
  for (const form of FORMS) assert.ok(api().PATTERNS[form].hurt.cue && api().PATTERNS[form].rage.cue, `${form} changes silently`);
});

test("in its last third a form cannot be counted: the series changes every time, each strike is still told", () => {
  const moves = api();
  for (let phase = 1; phase <= 6; phase += 1) {
    const form = FORMS[phase - 1], allowed = [...moves.PATTERNS[form].rage.strikes];
    const { counts, frames } = strikesBeforeWindow(moves, phase, true, 180, true);
    assert.deepEqual([...new Set(counts)].sort(), allowed, `${form} in fury: ${counts}`);
    // The Brawler's volleys are cut out of its counts, so neighbours there need not be neighbours.
    if (form !== "brawler") for (let i = 1; i < counts.length; i += 1) assert.notEqual(counts[i], counts[i - 1], `${form} repeats: ${counts}`);
    let told = 0, windowLength = 0;
    const windows = [];
    frames.forEach((f, i) => {
      if (f.attacking && !frames[i - 1].attacking) assert.ok(told / 60 >= 0.5, `${form}: a furious strike after ${(told / 60).toFixed(2)} s of tell`);
      told = f.tell ? told + 1 : 0;
      if (f.vulnerable) windowLength += 1;
      else if (windowLength) { windows.push(windowLength / 60); windowLength = 0; }
    });
    if (form === "brawler") continue; // its laugh after the volley is a window of its own length
    const mean = (list) => list.reduce((a, b) => a + b, 0) / list.length;
    const long = windows.filter((_, i) => counts[i] === allowed[2]), short = windows.filter((_, i) => counts[i] !== allowed[2]);
    assert.ok(mean(long) > mean(short) * 1.3, `${form}: ${mean(long)} s open after the longest series, ${mean(short)} s otherwise`);
  }
});

// 25.12.2026: the Orbiter, the Brawler and the Stalker (hurt and in fury) had no pilot in the tests. This one looks
// ten times a second at what is drawn, tries a few moves ahead and takes the safest; physics are the Ring's own
// (ring-platformer.js: g 21 and jump 8.8, in the Orbiter's flight g 6, jump 7.8, jet 13 up to 6.2 m/s, 22 fuel a second).
const REACH = { drop: 3.95, landing: 1.6, fist: 2.6 }; // how high the strike behind each mark is
function pilotFight(moves, phase, seed, mood, seconds = 40) {
  const dt = 1 / 60, flight = phase === 3, g = flight ? 6 : 21, homeX = 18;
  const boss = moves.create(phase, { homeX, seed });
  let p = { x: 12, y: 0, vy: 0, ground: true, fuel: 100 }, plan = { d: 0, j: 0 }, before = [];
  let hits = [], hurting = false, windows = 0, open = false, falls = 0;
  const move = (q, d, jump) => {
    if (jump && q.ground) { q.vy = flight ? 7.8 : 8.8; q.ground = false; }
    else if (jump && flight && q.fuel > 0) { q.vy = Math.min(6.2, q.vy + 13 * dt); q.fuel -= 22 * dt; }
    q.vy -= g * dt;
    q.x = Math.max(homeX - 9, Math.min(homeX + 9, q.x + d * 6 * dt));
    q.y += q.vy * dt;
    if (q.y > 8) { q.y = 8; q.vy = Math.min(0, q.vy); }
    const floor = !boss.pitAt(q.x);
    if (q.y <= 0 && q.y > -0.4 && q.vy <= 0 && floor) { q.y = 0; q.vy = 0; q.ground = true; }
    else if (!floor) q.ground = false;
  };
  for (let i = 0; i < seconds * 60; i += 1) {
    const out = boss.step(dt, { targetX: p.x, targetY: p.y, hurt: mood > 0, rage: mood > 1 });
    if (out.vulnerable && !open) windows += 1;
    open = out.vulnerable;
    if (flight && boss.collect(p.x, p.y + 0.9)) p.fuel = Math.min(100, p.fuel + 34);
    const hit = out.hazards.find((h) => p.x + 0.35 > h.x0 && p.x - 0.35 < h.x1 && p.y + 1.7 > h.y0 && p.y < h.y1);
    if (hit && !hurting) hits.push(`${hit.kind} at ${(i / 60).toFixed(1)} s`);
    hurting = !!hit;
    if (p.y < -2.5) { falls += 1; p = { x: boss.nearestLedge(p.x), y: 0, vy: 0, ground: true, fuel: Math.max(50, p.fuel) }; }
    if (i % 6 === 0) {
      const danger = out.hazards.map((h) => {
        const last = before.filter((b) => b.kind === h.kind).map((b) => ({ x: h.x0 - b.x0, y: h.y0 - b.y0 }))
          .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y))[0];
        return { h, v: last && Math.hypot(last.x, last.y) < 0.5 ? last : { x: 0, y: 0 } };
      });
      const mark = out.tell && REACH[out.tell.kind] ? out.tell : null;
      let best = Infinity;
      for (const d of [0, -1, 1]) for (const j of flight ? [0, 8, 20, 40] : [0, 12]) {
        const q = { ...p }, last = flight ? 66 : 48;
        let cost = (d ? 0.05 : 0) + j * 0.005;
        for (let t = 1; t <= last; t += 1) {
          move(q, d, t <= j);
          for (const { h, v } of danger) {
            if (q.x + 0.5 > h.x0 + v.x * t && q.x - 0.5 < h.x1 + v.x * t &&
                q.y + 1.85 > h.y0 + v.y * t && q.y - 0.1 < h.y1 + v.y * t) cost += 3 * (1 - t / last / 2);
          }
          if (mark && t > 12 && q.x + 0.5 > mark.x0 && q.x - 0.5 < mark.x1 && q.y < REACH[mark.kind]) cost += 2;
          if (flight && q.y < -0.3) cost += 2;
        }
        cost += 0.3 * (flight ? Math.min(Math.abs(q.x - homeX + 7), Math.abs(q.x - homeX - 7)) : Math.max(0, 3 - Math.abs(q.x - out.x)));
        if (cost < best) { best = cost; plan = { d, j }; }
      }
      plan.from = i;
    }
    move(p, plan.d, i - plan.from < plan.j);
    before = out.hazards;
  }
  return { hits, windows, falls };
}

// allowed = hits in one fight of 40 s; a pilot has several lives. The Orbiter: only its own strikes (orb and shards) are judged here. The electric clots still catch this pilot now and
// then; that is not proof either way that a player can always fly past them.
for (const [phase, allowed] of [[3, 1], [4, 0], [6, 0]]) {
  test(`${FORMS[phase - 1]}: a pilot who reads the marks gets through it calm, hurt and in fury`, () => {
    const moves = api();
    for (const mood of [0, 1, 2]) {
      const hits = [];
      for (let seed = 1; seed <= 12; seed += 1) {
        const r = pilotFight(moves, phase, seed, mood);
        assert.ok(r.windows >= 4, `${FORMS[phase - 1]} opens only ${r.windows} times in 40 s`);
        assert.equal(r.falls, 0, "the pilot falls into the pit");
        const own = r.hits.filter((h) => !h.startsWith("spark"));
        assert.ok(own.length <= allowed, `${["calm", "hurt", "rage"][mood]}, seed ${seed}: ${own.join(", ")}`);
        hits.push(...own.map((h) => `seed ${seed}: ${h}`));
      }
      if (process.env.RING_PILOT) console.log(FORMS[phase - 1], mood, hits.length, hits.join(", "));
    }
  });
}

test("the Orbiter's shards spread in flight, nothing jumps across the pilot in one frame", () => {
  const boss = api().create(3, { homeX: 18, seed: 5 });
  let last = null, widest = 0;
  for (let i = 0; i < 60 * 30; i += 1) {
    const out = boss.step(1 / 60, { targetX: 12 });
    const at = out.hazards.filter((h) => h.kind === "shard").map((h) => [(h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2]);
    if (last) at.forEach((p, k) => assert.ok(Math.hypot(p[0] - last[k][0], p[1] - last[k][1]) < 0.15, `a shard jumps in ${out.state}`));
    at.forEach((p) => { widest = Math.max(widest, Math.hypot(p[0] - out.x, p[1] - out.y)); });
    last = at;
  }
  assert.ok(widest > 3.1, `the shards spread only to ${widest.toFixed(2)} m: the core stays covered`);
});

test("a mark covers its strike: the orb's column up to the Orbiter, the Stalker's spot until it lands", () => {
  const moves = api();
  for (const f of play(moves, 3, 30).frames) for (const h of f.hazards) {
    if (h.kind === "orb") assert.ok(f.tell && f.tell.x0 <= h.x0 && f.tell.x1 >= h.x1 && f.tell.y1 >= h.y1 - 0.01, "the orb falls outside its mark");
  }
  for (const f of play(moves, 6, 30).frames) if (f.state === "leap") assert.equal(f.tell && f.tell.kind, "landing", "the mark goes out before the landing");
});
