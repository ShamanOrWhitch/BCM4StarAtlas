#!/usr/bin/env node
// SupaFlex critic (owner 08.12.2026: «бота который средненько немножко играет и он будет критиком … пусть он и тестеры
// попробуют пройти supaflex»). A player bot, not the solver: it plays the tower board's rooms by the board's own rules
// (core.ts move / tick), looks only a few moves ahead, goes for the nearest chip and then the gate as a person does,
// sometimes hesitates (an idle tick, as when no key is held in the game) and sometimes slips. Profiles: novice, medium
// (the critic), strong. For each room: tries, catches by cause and by mob, stuck, dead ends (the room can no longer be
// won and the game does not say so: the solver of tools/supaflex/solve.mjs from the stuck position), gave up. Then the
// critique in words. Each room is played as its own one-room board, cut from the tower board of levels.ts, as the big
// board plays only the ball's room; tools/planet-lab/supaflex-bot.mjs plays the real big board in the browser.
//   node tools/supaflex/critic.mjs [--seeds 10] [--profiles novice,medium,strong]
// Output: .qa-artifacts/supaflex-critic/report.md, report.json
import "../../scripts/lib/first-planet-sim.mjs";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { solve, sig, clone as cloneFlat } from "./solve.mjs";
import {circuitPenalty,circuitAssignmentCost} from "./circuit-reserve.mjs";

const core = await import("../../mini-sim/first-planet/src/game/supaflex/core.ts");
const lv = await import("../../mini-sim/first-planet/src/game/supaflex/levels.ts");
const input = await import("../../mini-sim/first-planet/src/game/supaflex/input.ts");

/** Virtual 60Hz input clock, not a headless browser performance claim.
 * A 35ms press and release, then the actual game's idle/repeat stepper. */
export function timedChoice(b, dir, clock, paceMs=250) {
  const frames=Math.ceil(paceMs/(1000/60));
  for(let i=0;i<frames&&b.state==="play";i++){
    clock.now+=1000/60;
    if(dir==="B"&&i===0){core.move(b,"B");input.rebaseStepper(clock.stepper,clock.now);}
    else {
      const held=dir!=="B"&&i*1000/60<35?dir:"W";
      if(input.step(clock.stepper,held,clock.now))core.move(b,held);
    }
  }
  return b;
}

/** depth: moves looked ahead; err: a slip (any direction, unchecked); hesitate: an idle tick before thinking; tries: per room. */
export const PROFILES = {
  novice: { name: "новичок", depth: 2, err: 0.08, hesitate: 0.4, tries: 6 },
  medium: { name: "средний", depth: 3, err: 0.03, hesitate: 0.25, tries: 8 },
  strong: { name: "сильный", depth: 4, err: 0.01, hesitate: 0.08, tries: 12 },
};

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** A copy safe to play on: the solver's copy, plus the rooms' progress (a gate moves it on). */
export const clone = (b) => { const n = cloneFlat(b); if (b.rooms) n.rooms = { ...b.rooms, got: [...b.rooms.got] }; return n; };

const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];
const key = (s, x, y) => s + ":" + x + ":" + y;
const cellAt = (b, s, x, y) => (x < 0 || y < 0 || x >= b.w || y >= b.h ? "#" : b.sides[s].cells[y][x]);
const inRect = (q, x, y) => x >= q[0] && x <= q[2] && y >= q[1] && y <= q[3];
const catcher = (m) => m.alive && (m.kind !== "w" || m.mode === "up");
const mobOn = (b, s, x, y) => b.mobs.find((m) => catcher(m) && m.side === s && m.x === x && m.y === y);
const roomAt = (b) => b.rooms?.at ?? 0;
const chipsLeft = (b) => (b.rooms ? b.rooms.need[b.rooms.at] - b.rooms.got[b.rooms.at] : b.need - b.cores);
const chipsGot = (b) => (b.rooms ? b.rooms.got[b.rooms.at] : b.cores);

function exitOpen(b, s, x, y, c) {
  if (c === "E") return b.cores >= b.need;
  const r = b.rooms, g = r && r.gates[r.at];
  return !!g && g[0] === x && g[1] === y && g[2] === s && r.got[r.at] >= r.need[r.at];
}
function openCircuitDoor(b, s, x, y, c) {
  return c === "D" ? core.doorsOpen(b, s, x, y) : c === "Q" && core.relayOpen(b, s, x, y);
}
/** What the ball can step on (rocks it may push are not a way: a person plans a walk first). */
function walkable(b, s, x, y) {
  const c = cellAt(b, s, x, y);
  if (c === " " || c === "." || c === "_" || c === "j" || c === "*" || c === "p" || c === "f" || c === "O") return c;
  if ((c === "E" || c === "G") && exitOpen(b, s, x, y, c)) return c;
  if (openCircuitDoor(b, s, x, y, c)) return c;
  return null;
}
/** Steps from the ball to every cell it can walk to in its room (a hole leads to the other side). */
function distances(b) {
  const q = core.roomRect(b), p = b.player, dist = new Map([[key(p.side, p.x, p.y), 0]]), queue = [[p.side, p.x, p.y]];
  for (let i = 0; i < queue.length; i += 1) {
    const [s, x, y] = queue[i], d = dist.get(key(s, x, y));
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy;
      if (!inRect(q, nx, ny)) continue;
      const c = walkable(b, s, nx, ny);
      if (!c || mobOn(b, s, nx, ny)) continue;
      const ns = c === "O" ? 1 - s : s, k = key(ns, nx, ny);
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push([ns, nx, ny]);
    }
  }
  return dist;
}
function roomCells(b, fn) {
  const q = core.roomRect(b);
  for (let s = 0; s < 2; s += 1) for (let y = q[1]; y <= q[3]; y += 1) for (let x = q[0]; x <= q[2]; x += 1) fn(s, x, y, b.sides[s].cells[y][x]);
}
/** What a person reads off the room: chips, plates under rocks, fragile chips, how far rocks are from the empty plates. */
export function features(b) {
  let plates = 0, platesOn = 0, fragile = 0, rockPlate = 0;
  const rocks = [[], []], empty = [];
  roomCells(b, (s, x, y, c) => {
    if (c === "o") rocks[s].push([x, y]);
    if (c === "%") fragile += 1;
    if (b.sides[s].plates[y][x] || b.sides[s].relayPlates?.[y]?.[x]) { plates += 1; if (c === "o") platesOn += 1; else empty.push([s, x, y]); }
  });
  for (const [s, x, y] of empty) rockPlate += rocks[s].length ? Math.min(...rocks[s].map(([rx, ry]) => Math.abs(rx - x) + Math.abs(ry - y))) : 20;
  return { chips: chipsGot(b), plates, platesOn, fragile, rockPlate };
}
function goalDistance(b) {
  const dist = distances(b), left = chipsLeft(b);
  let best = Infinity, pickup = Infinity, wall = Infinity, push = Infinity;
  const plates = [[], []], rocks = [[], []];
  roomCells(b, (s, x, y, c) => {
    const d = dist.get(key(s, x, y));
    if (left > 0 ? c === "*" : (c === "E" || c === "G") && exitOpen(b, s, x, y, c)) { if (d != null) best = Math.min(best, d); }
    if ((c === "f" || c === "p") && d != null) pickup = Math.min(pickup, d);
    if (c === "%" && b.disks > 0) for (let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) {
      const dd=dist.get(key(s,x+dx,y+dy));if(dd!=null)wall=Math.min(wall,dd);
    }
    if ((b.sides[s].plates[y][x] || b.sides[s].relayPlates?.[y]?.[x]) && c !== "o") plates[s].push([x,y]);
    if (c === "o") rocks[s].push([x,y]);
  });
  if (best < Infinity) return best;
  // When the target is behind a circuit, approach the reachable side of a
  // rock that can actually be pushed toward an unoccupied plate. This is
  // spatial reasoning from the visible board, not a stored solution.
  for(let s=0;s<2;s++)for(const [x,y] of rocks[s])for(const dx of [-1,1]){
    const stand=dist.get(key(s,x-dx,y)), c=cellAt(b,s,x+dx,y);
    if(stand==null || !(" _j".includes(c)||openCircuitDoor(b,s,x+dx,y,c)) ||
      b.falling.has(key(s,x,y))||mobOn(b,s,x+dx,y)||b.bombs.some(k=>k.s===s&&k.x===x+dx&&k.y===y))continue;
    for(const [px,py] of plates[s]){
      const before=Math.abs(px-x)+Math.abs(py-y), after=Math.abs(px-x-dx)+Math.abs(py-y);
      if(after<before)push=Math.min(push,stand+after);
    }
  }
  return Math.min(40, 20 + Math.min(pickup, wall, push));
}
// A lone filled plate can seal the approach to its neighbour. On a stalled
// retry try a different order, without discarding legal moves or looking ahead
// further. A single-plate room has no alternative order.
export function stalledPlate(b) {
  const f = features(b);
  if (f.plates < 2 || f.platesOn !== 1) return null;
  let plate = null;
  roomCells(b, (s,x,y,c) => {
    if (c === "o" && (b.sides[s].plates[y][x] || b.sides[s].relayPlates?.[y]?.[x])) plate = {s,x,y};
  });
  return plate;
}
/** How good a position looks to a person who sees the room. */
export function score(b, base, visits) {
  if (b.state === "crushed") return -1e6;
  if (b.state === "won" || roomAt(b) > base.at) return 1e5;
  const f = features(b), p = b.player;
  const assignment = f.plates ? circuitAssignmentCost(b, core.roomRect(b), f.rockPlate) : 0;
  let v = 1000 * f.chips + 300 * f.platesOn + 150 * (base.fragile - f.fragile) - 8 * assignment;
  if (base.defer && f.platesOn === 1) {
    const {s,x,y} = base.defer;
    if (b.sides[s].cells[y][x] === "o") v -= 500;
  }
  v -= 5 * Math.min(80, goalDistance(b));
  v -= circuitPenalty(b, core.roomRect(b));
  v += 40 * b.disks + 3 * b.power;
  if (b.power === 0) for (const m of b.mobs) {
    if (!m.alive || m.side !== p.side || (m.kind === "w" && m.mode === "down")) continue;
    const d = Math.abs(m.x - p.x) + Math.abs(m.y - p.y);
    v -= d <= 1 ? 400 : d === 2 ? 80 : 0;
  }
  return v - 6 * (visits.get(key(p.side, p.x, p.y)) || 0);
}
const movesOf = (b) => (b.disks > 0 ? ["U", "D", "L", "R", "W", "B"] : ["U", "D", "L", "R", "W"]);
/** The best a position can turn into within depth moves; memo: positions met again in one look-ahead (waiting, stepping back). */
function value(b, depth, base, visits, memo) {
  const k = depth + "#" + sig(b) + (b.rooms ? "#" + b.rooms.at : "");
  const known = memo.get(k);
  if (known !== undefined) return known;
  let v = score(b, base, visits);
  if (depth > 0 && v > -1e6 && v < 1e5) {
    let best = -Infinity;
    for (const d of movesOf(b)) best = Math.max(best, value(core.move(clone(b), d), depth - 1, base, visits, memo));
    v = best - 1;
  }
  memo.set(k, v);
  return v;
}
/** The bot's next key: { dir, idle } — idle is a hesitation (no key held: the board ticks on). */
export function choose(b, prof, mem, rand) {
  if (rand() < prof.hesitate) return { dir: "W", idle: true };
  if (rand() < prof.err) return { dir: ["U", "D", "L", "R"][Math.floor(rand() * 4)], idle: false, slip: true };
  const base = { at: roomAt(b), fragile: mem.fragile, defer: mem.defer };
  let best = -Infinity, immediate = -Infinity, pick = [];
  const memo = new Map();
  for (const d of movesOf(b)) {
    const next = core.move(clone(b), d);
    const v = value(next, prof.depth - 1, base, mem.visits, memo);
    // Equal lookahead outcomes need not spend their first tick idling or
    // undoing progress. Prefer the better visible immediate position only
    // as a tie-break; a necessary wait with a better future still wins.
    const now = score(next, base, mem.visits);
    const tied = Math.abs(v - best) <= 1e-9;
    if (v > best + 1e-9 || (tied && now > immediate + 1e-9)) {
      best = v; immediate = now; pick = [d];
    } else if (tied && Math.abs(now - immediate) <= 1e-9) pick.push(d);
  }
  return { dir: pick[Math.floor(rand() * pick.length)], idle: false };
}
// Plate-only progress is real progress even before a chip is collected.
export const browserProgress = (b) => {
  const f=features(b);
  // Primary progress dominates; moving a rock closer to an empty plate is a useful tie-breaker.
  return (b.cores*10+b.disks+3*f.platesOn-2*f.fragile)*10000-f.rockPlate;
};
const progressOf = (b) => { const f = features(b); return 10 * f.chips + 3 * f.platesOn - 2 * f.fragile + b.disks + (chipsLeft(b) <= 0 ? 5 : 0); };

/** One room played until it is won or the bot gives up. */
export function playRoom(level, prof, rand, opt = {}) {
  const limit = opt.limit ?? 60000;
  const res = { tries: 0, won: false, firstTry: false, gaveUp: false, catches: { rock: 0, mob: 0, blast: 0 }, mobs: {}, stuck: 0, deadEnds: 0, signalledDeadEnds: 0, silentDeadEnds: 0, unknownEnds: 0, slips: 0, moves: 0, idle: 0, winMoves: null };
  const patience = Math.max(30, 2 * (level.solution?.length || 20));
  // A person who is stuck three times running without being caught stops trying: "не понимаю, что тут делать".
  let stuckRun = 0;
  for (let t = 0; t < prof.tries && !res.won && stuckRun < 3; t += 1) {
    res.tries += 1;
    let b = core.createBoard(level);
    const clock={now:0,stepper:input.createStepper()};
    const mem = { visits: new Map(), fragile: features(b).fragile };
    let best = progressOf(b), since = 0, moves = 0, ended = false;
    for (let i = 0; i < 6 * patience; i += 1) {
      const c = choose(b, prof, mem, rand);
      if (c.idle) res.idle += 1; else { res.moves += 1; moves += 1; }
      if (c.slip) res.slips += 1;
      b = opt.paceMs ? timedChoice(b,c.dir,clock,opt.paceMs) : core.move(b, c.dir);
      const p = b.player, k = key(p.side, p.x, p.y);
      mem.visits.set(k, (mem.visits.get(k) || 0) + 1);
      if (b.state === "won") { res.won = true; res.firstTry = t === 0; res.winMoves = moves; ended = true; break; }
      if (b.state === "crushed") {
        res.catches[b.cause] = (res.catches[b.cause] || 0) + 1;
        if (b.cause === "mob") { const m = b.mobs.find((x) => x.alive && x.side === p.side && x.x === p.x && x.y === p.y); const kind = m?.kind ?? "?"; res.mobs[kind] = (res.mobs[kind] || 0) + 1; }
        ended = true;
        stuckRun = 0;
        break;
      }
      const pr = progressOf(b);
      if (pr > best) { best = pr; since = 0; } else if ((since += 1) > patience) break;
    }
    if (!ended) {
      // Stuck: is the room still winnable from here? If not, it is a dead end the board did not signal.
      res.stuck += 1;
      stuckRun += 1;
      if (opt.deadEnds !== false && res.deadEnds + res.unknownEnds < 2) {
        const s = solve(null, limit, b);
        if (!s.path && s.states <= limit) {
          res.deadEnds += 1;
          // Independently check the *runtime* bounded detector on the same
          // reached state. This measures recognition, not the browser's latency.
          const scan=core.createDeadlockScan(b);
          const verdict=scan.advance(60001);
          if(verdict.status==="deadlock")res.signalledDeadEnds+=1;
          else res.silentDeadEnds+=1;
        } else if (!s.path) res.unknownEnds += 1;
      }
    }
  }
  res.gaveUp = !res.won;
  return res;
}

const norm = (sides) => sides.map((rows) => rows.join("\n").replace(/@/g, " ")).join("|");
let index = null;
/** Every template variant by its drawn rooms, to name a room cut from a board. */
function templateIndex() {
  if (index) return index;
  index = new Map();
  for (const t of lv.TEMPLATES) for (const m of [false, true]) for (const sw of [false, true]) {
    if (sw && !t.sides[1]) continue;
    const v = lv.variant(t, m, sw), s0 = v.sides[0];
    index.set(norm([s0, v.sides[1] ?? s0.map((r) => "#".repeat(r.length))]), { id: t.id, title: t.title, stage: t.stage, variant: v.id });
  }
  return index;
}
/** The 25 rooms of a tower board (levels.ts levelFor), each as its own one-room level with its proven solution. */
export function boardRooms(seed, stage = 0) {
  const L = lv.levelFor(seed, stage), r = L.rooms;
  return r.order.map((g, k) => {
    const x0 = (g % r.cols) * r.rw, y0 = Math.floor(g / r.cols) * r.rh;
    const [width,height] = r.sizes?.[k] ?? [r.rw,r.rh];
    const sides = [0, 1].map((s) => L.sides[s].slice(y0, y0 + height).map((row) => row.slice(x0, x0 + width).replace(/G/g, "E")));
    const st = r.starts[k], row = sides[st[2]][st[1] - y0];
    sides[st[2]][st[1] - y0] = row.slice(0, st[0] - x0) + "@" + row.slice(st[0] - x0 + 1);
    const t = templateIndex().get(norm(sides)) ?? { id: "?", title: "?", stage: -1, variant: "?" };
    return { k: k + 1, ...t, sides, need: r.need[k], rollRight: r.roll[k], solution: r.solutions[k] };
  });
}

const pct = (a, b) => (b ? Math.round((100 * a) / b) : 0);
const SECTION = [[1, 6, "плата"], [7, 12, "две стороны"], [13, 18, "дверцы"], [19, 25, "бафы"]];
const MOB_NAME = { b: "жук", d: "дрон", s: "слизень", k: "кусач", r: "шар-бот", w: "червь", "?": "?" };

/** The critique in words from the runs (the medium player speaks; the others are the range). */
export function critique(runs, seeds) {
  const lines = [];
  const byProf = {};
  for (const r of runs) (byProf[r.profile] ??= []).push(r);
  lines.push("# SupaFlex: отзыв бота-критика", "");
  lines.push(`Платы башни: ${seeds.length} (seed ${seeds[0]}–${seeds[seeds.length - 1]}), по 25 комнат. Игроки: ${Object.keys(byProf).map((p) => PROFILES[p].name).join(", ")}. Критик — средний.`, "");
  lines.push("## Итог", "", "| Игрок | Плат пройдено целиком | Комнат сдано на плату | Поимок на плату (камень / моб / взрыв) | Застреваний на плату | Тупиков (не распознано) | Ходов против решения |", "|---|---|---|---|---|---|---|");
  for (const [p, rs] of Object.entries(byProf)) {
    const boards = new Map();
    for (const r of rs) (boards.get(r.seed) ?? boards.set(r.seed, []).get(r.seed)).push(r);
    const full = [...boards.values()].filter((b) => b.every((r) => r.won)).length;
    const n = boards.size, sum = (f) => rs.reduce((a, r) => a + f(r), 0);
    const won = rs.filter((r) => r.won && r.winMoves != null);
    const ratio = won.length ? won.reduce((a, r) => a + r.winMoves / Math.max(1, r.solution.length), 0) / won.length : 0;
    lines.push(`| ${PROFILES[p].name} | ${full} из ${n} | ${(sum((r) => (r.won ? 1 : 0)) / n).toFixed(1)} | ${(sum((r) => r.catches.rock + r.catches.mob + r.catches.blast) / n).toFixed(1)} (${(sum((r) => r.catches.rock) / n).toFixed(1)} / ${(sum((r) => r.catches.mob) / n).toFixed(1)} / ${(sum((r) => r.catches.blast) / n).toFixed(1)}) | ${(sum((r) => r.stuck) / n).toFixed(1)} | ${sum((r) => r.deadEnds)} (${sum((r) => r.silentDeadEnds ?? 0)}) | ×${ratio.toFixed(1)} |`);
  }
  const med = byProf.medium ?? Object.values(byProf)[0];
  const nov = byProf.novice ?? [];
  // Per template, as the medium player met it.
  const tpl = new Map();
  for (const r of med) {
    const t = tpl.get(r.id) ?? { id: r.id, title: r.title, stage: r.stage, met: 0, gaveUp: 0, tries: 0, catches: 0, rock: 0, mob: 0, blast: 0, stuck: 0, deadEnds: 0, silentDeadEnds: 0, first: 0, ratio: [], mobs: {} };
    t.met += 1; t.gaveUp += r.gaveUp ? 1 : 0; t.tries += r.tries; t.stuck += r.stuck; t.deadEnds += r.deadEnds; t.silentDeadEnds += r.silentDeadEnds ?? 0; t.first += r.firstTry ? 1 : 0;
    t.rock += r.catches.rock; t.mob += r.catches.mob; t.blast += r.catches.blast; t.catches += r.catches.rock + r.catches.mob + r.catches.blast;
    if (r.winMoves != null) t.ratio.push(r.winMoves / Math.max(1, r.solution.length));
    for (const [k, v] of Object.entries(r.mobs)) t.mobs[k] = (t.mobs[k] || 0) + v;
    tpl.set(r.id, t);
  }
  const T = [...tpl.values()];
  const hard = T.filter((t) => t.gaveUp || t.catches + t.stuck > t.met).sort((a, b) => b.gaveUp / b.met - a.gaveUp / a.met || (b.catches + b.stuck) / b.met - (a.catches + a.stuck) / a.met).slice(0, 8);
  lines.push("", "## Что говорит средний игрок", "", "### Трудные комнаты", "");
  if (!hard.length) lines.push("- Трудных нет: каждую комнату взял, почти без поимок.");
  for (const t of hard) {
    const killer = t.rock >= t.mob && t.rock >= t.blast ? "камень сверху" : t.mob >= t.blast ? `моб (${Object.entries(t.mobs).sort((a, b) => b[1] - a[1]).map(([k]) => MOB_NAME[k]).join(", ")})` : "взрыв дискеты";
    lines.push(`- «${t.title}» (${t.id}): встретил ${t.met} раз, сдался ${t.gaveUp}; попыток ${(t.tries / t.met).toFixed(1)} на встречу; поимок ${t.catches}, застрял ${t.stuck}${t.deadEnds ? `, из них тупиков ${t.deadEnds}` : ""}. Чаще всего ловит: ${t.catches ? killer : "—"}.`);
  }
  const dead = T.filter((t) => t.deadEnds).sort((a, b) => b.deadEnds - a.deadEnds);
  lines.push("", "### Доказанные тупики и распознавание игровым детектором", "");
  if (!dead.length) lines.push("- Доказанных тупиков не встретил.");
  for (const t of dead) lines.push(`- «${t.title}» (${t.id}): ${t.deadEnds} доказанных тупиков; штатный ограниченный детектор распознал ${t.deadEnds-t.silentDeadEnds}, не распознал ${t.silentDeadEnds}.`);
  const novMet = new Map();
  for (const r of nov) { const v = novMet.get(r.id) ?? { met: 0, first: 0 }; v.met += 1; v.first += r.firstTry ? 1 : 0; novMet.set(r.id, v); }
  const easy = T.filter((t) => t.met >= 2 && t.first === t.met && t.catches === 0 && t.ratio.length && Math.max(...t.ratio) <= 1.4 && (!novMet.get(t.id) || novMet.get(t.id).first === novMet.get(t.id).met));
  lines.push("", "### Слишком лёгкие", "");
  if (!easy.length) lines.push("- Таких нет: каждая комната хоть раз заставила подумать.");
  for (const t of easy) lines.push(`- «${t.title}» (${t.id}): ${t.met} из ${t.met} с первой попытки, без поимок, ходов не больше ×${Math.max(...t.ratio).toFixed(1)} от решения${novMet.get(t.id) ? ", новичок тоже с первой" : ""}. Скучно — можно усложнить или убрать из пула.`);
  lines.push("", "### Кривая сложности по участкам платы", "", "| Участок | Комнаты | Сдано | Поимок на комнату | Застреваний на комнату | С первой попытки |", "|---|---|---|---|---|---|");
  for (const [a, b, name] of SECTION) {
    const rs = med.filter((r) => r.k >= a && r.k <= b), n = rs.length || 1;
    lines.push(`| ${name} | ${a}–${b} | ${pct(rs.filter((r) => r.won).length, n)}% | ${(rs.reduce((s, r) => s + r.catches.rock + r.catches.mob + r.catches.blast, 0) / n).toFixed(2)} | ${(rs.reduce((s, r) => s + r.stuck, 0) / n).toFixed(2)} | ${pct(rs.filter((r) => r.firstTry).length, n)}% |`);
  }
  const mobs = {};
  for (const r of med) for (const [k, v] of Object.entries(r.mobs)) mobs[k] = (mobs[k] || 0) + v;
  const metMob = {};
  for (const r of med) for (const k of new Set(r.sides.join("").replace(/[^bdskrw]/g, "").split("").filter(Boolean))) metMob[k] = (metMob[k] || 0) + 1;
  lines.push("", "### Мобы", "");
  const mk = Object.keys(metMob);
  if (!mk.length) lines.push("- Мобов не встретил.");
  for (const k of mk.sort((a, b) => (mobs[b] || 0) / metMob[b] - (mobs[a] || 0) / metMob[a])) lines.push(`- ${MOB_NAME[k]}: в ${metMob[k]} комнатах, поймал ${mobs[k] || 0} раз (${((mobs[k] || 0) / metMob[k]).toFixed(2)} на комнату).`);
  lines.push("", "### Оговорки: где бот, а не игра", "",
    "- Застревание без тупика значит: бот не нашёл ход, а комнату ещё можно было пройти. Бот видит камни и плиты, но планирует толчки камней на несколько ходов, не дальше. Если и сильный сдаёт ту же комнату, это скорее слабость бота, чем игры.",
    "- Тупик доказан решателем: из этой позиции комнату пройти уже нельзя. Это свойство самой комнаты.",
    "- Режим без --pace-ms идёт ход за ходом. --pace-ms 250 воспроизводит реальный stepper при виртуальных 60 Hz; задержки рендера/решения браузера не моделирует. В настоящей игре idle 480 мс, удержание 120 мс после первого повтора. Отдельный браузерный тестер tools/planet-lab/supaflex-bot.mjs использует настоящие клавиши, но может подсматривать решение; его ownWins нельзя смешивать с peeked.",
    "- Нераспознанный тупик — доказанный независимым solve, но не детектированный штатным ограниченным поиском. Задержка фактического предупреждения измеряется отдельной браузерной пробой.");
  return lines.join("\n") + "\n";
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const arg = (name, dflt) => { const i = process.argv.indexOf("--" + name); return i >= 0 ? process.argv[i + 1] : dflt; };
  const nSeeds = Number(arg("seeds", 10)), profiles = arg("profiles", "novice,medium,strong").split(",");
  const paceMs=Number(arg("pace-ms",0));
  if(!Number.isFinite(paceMs)||paceMs<0||paceMs>5000)throw Error("invalid --pace-ms");
  const seeds = Array.from({ length: nSeeds }, (_, i) => i + 1);
  const out = resolve(fileURLToPath(new URL("../..", import.meta.url)), paceMs?".qa-artifacts/supaflex-critic-clock":".qa-artifacts/supaflex-critic");
  await mkdir(out, { recursive: true });
  const runs = [];
  const t0 = Date.now();
  for (const [pi, p] of profiles.entries()) {
    for (const seed of seeds) {
      const rand = rng(seed * 7919 + pi * 104729);
      const rooms = boardRooms(seed);
      let won = 0;
      for (const room of rooms) {
        const res = playRoom(room, PROFILES[p], rand,{paceMs});
        won += res.won ? 1 : 0;
        runs.push({ profile: p, seed, ...room, ...res });
      }
      console.log(`${PROFILES[p].name.padEnd(8)} seed ${String(seed).padStart(3)}: прошёл ${won}/25  (${Math.round((Date.now() - t0) / 1000)} с)`);
    }
  }
  const md = critique(runs, seeds);
  await writeFile(resolve(out, "report.md"), md);
  await writeFile(resolve(out, "report.json"), JSON.stringify(runs.map(({ sides, ...r }) => r), null, 1) + "\n");
  const {auditReport}=await import("../../scripts/minisim-bot-findings.mjs");
  auditReport("critic",runs,resolve(out,"findings.json"));
  console.log("\n" + md);
  const medium=runs.filter(r=>r.profile==="medium");
  const summary={paceMs,mediumWins:medium.filter(r=>r.won).length/nSeeds,
    provedDeadEnds:runs.reduce((n,r)=>n+r.deadEnds,0),silentDeadEnds:runs.reduce((n,r)=>n+r.silentDeadEnds,0),
    unknownEnds:runs.reduce((n,r)=>n+r.unknownEnds,0)};
  console.log("[SUPAFLEX-PASS]",JSON.stringify(summary));
  if(process.argv.includes("--strict")&&(summary.mediumWins<15||summary.silentDeadEnds!==0))process.exitCode=1;
}
