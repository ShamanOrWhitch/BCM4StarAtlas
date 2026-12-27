// @ts-nocheck
// Made by tools/site.mjs of ShamanOrWhitch/TRoBot out of core/figures.mjs: do not edit here.
/* eslint-disable */
/* What the owner sees on a chart with his eyes: where the market goes and the figures at which he comes in. Everything is
   read candle by candle, as it was at that moment: nothing here may know a later candle. side: 1 buying, -1 selling.
   A turning point is believed only when the price has gone `turn` reaches of a candle (ATR) away from it. */
export const NAMES = { double: ["двойное дно", "двойная вершина"], wick: ["фитиль вниз", "фитиль вверх"], head: ["голова и плечи, перевёрнутая", "голова и плечи"], doji: ["доджи на дне", "доджи на вершине"], break: ["пробой вверх", "пробой вниз"], cross: ["средние пересеклись вверх", "средние пересеклись вниз"] };
export const nameOf = (f) => NAMES[f.kind][f.side > 0 ? 0 : 1];
export const EYES = { turn: 1.5, near: 0.8, tall: 3, wick: 2.5, loud: 2, look: 48 };
export class Eyes {
  constructor(set = {}) { Object.assign(this, { set: { ...EYES, ...set }, ks: [], a: [], v: [], points: [], dir: 0, hi: 0, lo: 0, way: 0, ways: [], sum: [0], tr: 0, fired: new Map() }); }
  mean(n, i = this.ks.length - 1) { return i + 1 < n ? null : (this.sum[i + 1] - this.sum[i + 1 - n]) / n; }
  /* One finished candle. Returns the figures that are complete with it: { i, kind, side, stop, goal, marks }. */
  add(k) {
    const { ks, set } = this, i = ks.length, p = ks[i - 1]; ks.push(k); this.sum.push(this.sum[i] + k.c);
    const tr = p ? Math.max(k.h - k.l, Math.abs(k.h - p.c), Math.abs(k.l - p.c)) : k.h - k.l; this.tr = i < 14 ? (this.tr * i + tr) / (i + 1) : (this.tr * 13 + tr) / 14; this.a.push(this.tr);
    this.vol = i < 30 ? ((this.vol || 0) * i + k.v) / (i + 1) : this.vol * 29 / 30 + k.v / 30; this.v.push(this.vol);
    if (i < 30) return [];
    const point = this.turn(i, k); this.trend(i, k, point);
    const out = [this.double(i, k, point), this.head(i, k), this.wick(i, k), this.doji(i, k), this.broke(i, k), this.cross(i)].filter(Boolean).filter((f) => { const id = f.kind + f.side, last = this.fired.get(id); if (last !== undefined && i - last < 6) return false; this.fired.set(id, i); return true; });
    return out.map((f) => ({ i, t: k.t, price: k.c, atr: this.a[i], ...f }));
  }
  turn(i, k) {
    const { ks, points } = this, step = this.a[i] * this.set.turn;
    if (this.dir >= 0 && k.h > ks[this.hi].h) this.hi = i; if (this.dir <= 0 && k.l < ks[this.lo].l) this.lo = i;
    let x = null; if (this.dir >= 0 && this.hi < i && ks[this.hi].h - k.c >= step) { x = { i: this.hi, price: ks[this.hi].h, high: true, seen: i }; this.dir = -1; this.lo = i; for (let j = this.hi + 1; j <= i; j += 1) if (ks[j].l < ks[this.lo].l) this.lo = j; }
    else if (this.dir <= 0 && this.lo < i && k.c - ks[this.lo].l >= step) { x = { i: this.lo, price: ks[this.lo].l, high: false, seen: i }; this.dir = 1; this.hi = i; for (let j = this.lo + 1; j <= i; j += 1) if (ks[j].h > ks[this.hi].h) this.hi = j; }
    if (x) points.push(x); return x;
  }
  /* Where it goes, as the eye reads it: tops and bottoms higher and higher - up, lower and lower - down. It is over when
     the last bottom (top) that carried it is broken by a close. */
  trend(i, k, point) {
    const P = this.points, n = P.length; let way = this.way;
    if (way && this.hold !== undefined && (k.c - this.hold) * way < 0) way = 0;
    if (n >= 4) { const [a, b, c, d] = P.slice(-4), up = c.price > a.price && d.price > b.price, down = c.price < a.price && d.price < b.price; if (point && (up || down)) { way = up ? 1 : -1; const l = [c, d].find((x) => x.high !== up); this.hold = l.price; } }
    if (way !== this.way) { this.way = way; this.ways.push({ i, t: k.t, way, price: k.c }); }
  }
  // The second bottom, and a buyer has come: the candle that proves it closes up and is louder than usual.
  double(i, k, point) {
    const P = this.points, n = P.length; if (!point || n < 4) return null; const [far, one, neck, two] = P.slice(-4), side = two.high ? -1 : 1, a = this.a[i], { near, tall } = this.set;
    const height = (neck.price - (one.price + two.price) / 2) * side;
    if (Math.abs(two.price - one.price) > a * near || height < a * tall || (far.price - neck.price) * side < -a * 0.5 || (k.c - k.o) * side <= 0 || k.v < this.v[i - 1] || (neck.price - k.c) * side < a) return null;
    const edge = side > 0 ? Math.min(one.price, two.price) : Math.max(one.price, two.price); return { kind: "double", side, stop: edge - side * a * 0.5, goal: neck.price + side * height * 0.5, marks: [far, one, neck, two].map(mark) };
  }
  head(i, k) {
    const P = this.points, n = P.length; if (n < 5) return null; const [l, na, h, nb, r] = P.slice(-5), side = r.high ? -1 : 1, a = this.a[i];
    if ((h.price - l.price) * side > -a || (h.price - r.price) * side > -a || Math.abs(l.price - r.price) > a * 1.5) return null;
    const neck = na.price + (nb.price - na.price) * (i - na.i) / (nb.i - na.i), before = this.ks[i - 1].c; if ((k.c - neck) * side <= 0 || (before - neck) * side > 0 || i - r.seen > 20) return null;
    return { kind: "head", side, stop: r.price - side * a * 0.3, goal: k.c + side * Math.abs(h.price - neck), marks: [l, na, h, nb, r].map(mark) };
  }
  // The peak of the noise is its end: a huge loud candle at the edge of the last days that was pushed back.
  wick(i, k) {
    const { look, wick, loud } = this.set, a = this.a[i - 1], range = k.h - k.l; if (i < look || range < a * wick || k.v < this.v[i - 1] * loud) return null;
    for (const side of [1, -1]) { const edge = side > 0 ? k.l : k.h, tail = side > 0 ? Math.min(k.o, k.c) - k.l : k.h - Math.max(k.o, k.c); if (tail < range * 0.5) continue; let far = true; for (let j = i - look; j < i && far; j += 1) far = side > 0 ? this.ks[j].l > edge : this.ks[j].h < edge; if (far) return { kind: "wick", side, stop: edge - side * a * 0.2, goal: k.c + side * tail, marks: [mark({ i, price: edge })].map((m) => ({ ...m, t: k.t })) }; }
    return null;
  }
  doji(i, k) {
    const a = this.a[i - 1], range = k.h - k.l; if (Math.abs(k.c - k.o) > range * 0.12 || range < a * 0.8) return null; const run = this.ks[i - 1].c - this.ks[i - 9].c; if (Math.abs(run) < a * 4) return null; const side = run < 0 ? 1 : -1;
    return { kind: "doji", side, stop: (side > 0 ? k.l : k.h) - side * a * 0.5, goal: k.c - run * 0.5, marks: [{ t: k.t, price: side > 0 ? k.l : k.h }] };
  }
  // A level that held three times and is now broken by a loud close.
  broke(i, k) {
    const a = this.a[i - 1]; if (k.v < this.v[i - 1] * 1.5) return null;
    for (const side of [1, -1]) { const l = []; for (let j = this.points.length - 1; j >= 0 && i - this.points[j].i < 120; j -= 1) if (this.points[j].high === side > 0) l.push(this.points[j]); if (l.length < 3) continue; const edge = side > 0 ? Math.max(...l.map((x) => x.price)) : Math.min(...l.map((x) => x.price)), t = l.filter((x) => Math.abs(x.price - edge) < a * 0.8); if (t.length >= 3 && (k.c - edge) * side > a * 0.1 && (this.ks[i - 1].c - edge) * side <= 0) return { kind: "break", side, stop: edge - side * a * 1.5, goal: k.c + side * a * 4, marks: t.reverse().map(mark) }; }
    return null;
  }
  // The arrows that other programs draw. The bot does not trade them; the laboratory shows what comes after them.
  cross(i) { const a = this.mean(20, i), b = this.mean(50, i), c = this.mean(20, i - 1), d = this.mean(50, i - 1); if (!b || !d || (a > b) === (c > d)) return null; const side = a > b ? 1 : -1, k = this.ks[i]; return { kind: "cross", side, stop: k.c - side * this.a[i] * 3, goal: k.c + side * this.a[i] * 6, marks: [{ t: k.t, price: k.c }] }; }
}
const mark = (p) => ({ i: p.i, price: p.price });
/** All figures of these candles, and the ways of the market between them. Times instead of numbers, for the picture. */
export function read(candles, set) { const e = new Eyes(set), all = []; for (const k of candles) for (const f of e.add(k)) all.push({ ...f, marks: f.marks.map((m) => ({ t: m.t ?? candles[m.i].t, price: m.price })) }); return { figures: all, ways: e.ways, way: e.way, hold: e.way ? e.hold : null }; }
