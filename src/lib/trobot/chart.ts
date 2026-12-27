/** The chart of the pair: candles from an hour to a month, moved and scaled by hand, dates with years, the lines and the deals. */
export type ChartPoint = { t: number; c: number };
export type ChartLine = { v: number; color: string; text: string };
export type ChartMark = { t: number; v?: number; color: string; text?: string };
export type Frame = "1h" | "4h" | "1d" | "1w" | "1M";
export type Bar = { t: number; o: number; h: number; l: number; c: number };
/** width: pixels a candle takes; back: how many candles lie to the right of the edge (0: the newest is at the edge). */
export type ChartView = { width: number; back: number; cross: { x: number; y: number } | null };
/** What the reader has drawn: a level over the whole width, or a stick from one point to another. */
export type Point = { t: number; v: number };
export type Drawn = { id: string; a: Point; b: Point | null };
/** Between the screen and the market: what a press on the chart means. */
export type Plan = { right: number; top: number; bottom: number; x: (t: number) => number; y: (v: number) => number; t: (x: number) => number; v: (y: number) => number };
/** Between two prices: how much stands in the pools and how much was changed there, both in one and the same coin. */
export type Volume = { lo: number; hi: number; stand: number; traded: number };
export type ChartInput = { now: number | null; volumes?: Volume[]; drawn?: Drawn[]; lines?: ChartLine[]; marks?: ChartMark[]; format: (x: number) => string };

const RISE = "#a866ff";
const FALL = "#ffc62e";
const HOUR = 36e5;
const DAY = 864e5;
export const FRAMES: Array<{ id: Frame; name: string; long: string }> = [
  { id: "1h", name: "1ч", long: "час" },
  { id: "4h", name: "4ч", long: "4 часа" },
  { id: "1d", name: "День", long: "день" },
  { id: "1w", name: "Неделя", long: "неделя" },
  { id: "1M", name: "Месяц", long: "месяц" },
];
const MONTHS = ["янв", "фев", "мар", "апр", "май", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];

/** The moment the candle of this time begins, by the clock of the reader. Weeks begin on Monday. */
export function startOf(t: number, frame: Frame): number {
  const d = new Date(t);
  if (frame === "1h") return Math.floor(t / HOUR) * HOUR;
  if (frame === "4h") return new Date(d.getFullYear(), d.getMonth(), d.getDate(), Math.floor(d.getHours() / 4) * 4).getTime();
  if (frame === "1d") return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  if (frame === "1w") return new Date(d.getFullYear(), d.getMonth(), d.getDate() - ((d.getDay() + 6) % 7)).getTime();
  return new Date(d.getFullYear(), d.getMonth(), 1).getTime();
}

export function barsOf(points: ChartPoint[], frame: Frame): Bar[] {
  const bars: Bar[] = [];
  let next = -Infinity;
  for (const p of points) {
    const last = bars[bars.length - 1];
    if (last && p.t < next) {
      if (p.c > last.h) last.h = p.c;
      if (p.c < last.l) last.l = p.c;
      last.c = p.c;
      continue;
    }
    const t = startOf(p.t, frame);
    next = frame === "1h" ? t + HOUR : frame === "4h" ? startOf(t + 5 * HOUR, "4h") : frame === "1d" ? startOf(t + 26 * HOUR, "1d") : frame === "1w" ? startOf(t + 7.5 * DAY, "1w") : startOf(t + 32 * DAY, "1M");
    const o = last?.c ?? p.c;
    bars.push({ t, o, h: Math.max(o, p.c), l: Math.min(o, p.c), c: p.c });
  }
  return bars;
}

/** The frame in which all of it lies on the screen at once. */
export function frameFor(points: ChartPoint[], pixels: number): Frame {
  const days = points.length ? (points[points.length - 1].t - points[0].t) / DAY : 0;
  const room = Math.max(20, pixels / 5);
  return days * 6 <= room ? "4h" : days <= room ? "1d" : days / 7 <= room ? "1w" : "1M";
}

/** Dates under the candles: years first, then months, days and hours, each only where there is room. x: the middle of a candle. */
export function ticksOf(bars: Array<Bar & { x: number }>, gap = 66): Array<{ x: number; text: string; strong: boolean }> {
  const found: Array<{ x: number; text: string; strong: boolean; rank: number }> = [];
  bars.forEach((bar, i) => {
    const d = new Date(bar.t);
    const was = i ? new Date(bars[i - 1].t) : null;
    if (!was) return;
    if (d.getFullYear() !== was.getFullYear()) found.push({ x: bar.x, text: String(d.getFullYear()), strong: true, rank: 0 });
    else if (d.getMonth() !== was.getMonth()) found.push({ x: bar.x, text: MONTHS[d.getMonth()], strong: false, rank: d.getMonth() % 3 ? 2 : 1 });
    else if (d.getDate() !== was.getDate()) found.push({ x: bar.x, text: `${d.getDate()} ${MONTHS[d.getMonth()]}`, strong: false, rank: d.getDate() % 5 ? 4 : 3 });
    else if (d.getHours() !== was.getHours()) found.push({ x: bar.x, text: `${String(d.getHours()).padStart(2, "0")}:00`, strong: false, rank: d.getHours() % 12 ? 6 : 5 });
  });
  const out: typeof found = [];
  for (const tick of found.sort((a, b) => a.rank - b.rank || b.x - a.x)) if (out.every((o) => Math.abs(o.x - tick.x) >= gap)) out.push(tick);
  return out.sort((a, b) => a.x - b.x).map(({ x, text, strong }) => ({ x, text, strong }));
}

export function dateOf(t: number, frame: Frame): string {
  const d = new Date(t);
  const day = `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
  return frame === "1M" ? `${MONTHS[d.getMonth()]} ${d.getFullYear()}` : frame === "1w" ? `неделя с ${day}` : frame === "1d" ? day : `${day}, ${String(d.getHours()).padStart(2, "0")}:00`;
}

const LASTS: Record<Frame, number> = { "1h": HOUR, "4h": 4 * HOUR, "1d": DAY, "1w": 7 * DAY, "1M": 30.44 * DAY };
/** The candle of a moment, with its fraction; beyond the last candle the count goes on. */
export function placeOf(bars: Bar[], t: number, frame: Frame): number {
  const n = bars.length - 1;
  if (t <= bars[0].t) return (t - bars[0].t) / LASTS[frame];
  if (t >= bars[n].t) return n + (t - bars[n].t) / LASTS[frame];
  let lo = 0;
  let hi = n;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (bars[m].t <= t) lo = m;
    else hi = m;
  }
  return lo + (t - bars[lo].t) / (bars[hi].t - bars[lo].t);
}
export function timeOf(bars: Bar[], place: number, frame: Frame): number {
  const n = bars.length - 1;
  if (place <= 0) return bars[0].t + place * LASTS[frame];
  if (place >= n) return bars[n].t + (place - n) * LASTS[frame];
  const i = Math.floor(place);
  return bars[i].t + (place - i) * (bars[i + 1].t - bars[i].t);
}
/** Which of the drawn ones lies under the finger, and by what it is held. */
export function heldBy(drawn: Drawn[], plan: Plan, x: number, y: number, near = 9): { id: string; part: "a" | "b" | "all" } | null {
  for (const one of [...drawn].reverse()) {
    if (!one.b) {
      if (Math.abs(plan.y(one.a.v) - y) < near) return { id: one.id, part: "all" };
      continue;
    }
    const [ax, ay, bx, by] = [plan.x(one.a.t), plan.y(one.a.v), plan.x(one.b.t), plan.y(one.b.v)];
    if (Math.hypot(ax - x, ay - y) < near + 4) return { id: one.id, part: "a" };
    if (Math.hypot(bx - x, by - y) < near + 4) return { id: one.id, part: "b" };
    const long = (bx - ax) ** 2 + (by - ay) ** 2;
    const k = long ? Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / long)) : 0;
    if (Math.hypot(ax + k * (bx - ax) - x, ay + k * (by - ay) - y) < near) return { id: one.id, part: "all" };
  }
  return null;
}

/** Keeps the view where there is something to see. */
export function heldView(view: ChartView, bars: number, pixels: number): ChartView {
  const width = Math.min(48, Math.max(2, view.width));
  const seen = pixels / width;
  return { ...view, width, back: Math.min(Math.max(-seen * 0.3, view.back), Math.max(0, bars - Math.min(bars, seen * 0.5))) };
}

/** How wide the place of the candles is: the rest belongs to the prices. */
export const plotOf = (width: number) => width - 80;

export function drawPair(canvas: HTMLCanvasElement, all: Bar[], frame: Frame, view: ChartView, { now, lines = [], marks = [], drawn = [], volumes = [], format }: ChartInput): Plan | null {
  const g = canvas.getContext("2d");
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!g || W < 60 || H < 60 || !all.length) return null;
  const k = Math.min(2, window.devicePixelRatio || 1);
  if (canvas.width !== Math.round(W * k) || canvas.height !== Math.round(H * k)) {
    canvas.width = Math.round(W * k);
    canvas.height = Math.round(H * k);
  }
  g.setTransform(k, 0, 0, k, 0, 0);
  g.clearRect(0, 0, W, H);
  g.font = '14px "IBM Plex Mono", ui-monospace, monospace';
  g.textBaseline = "middle";
  const price = now ?? all[all.length - 1].c;
  const right = plotOf(W);
  const top = 26;
  const bottom = H - 24;
  const X = (i: number) => right - (all.length - 1 - i - view.back + 0.5) * view.width - 4;
  const from = Math.max(0, Math.floor(all.length - 1 - view.back - right / view.width));
  const to = Math.min(all.length - 1, Math.ceil(all.length - 1 - view.back + 0.5));
  if (to < from) return null;
  const seen = all.slice(from, to + 1).map((bar, i) => {
    const live = from + i === all.length - 1;
    return { ...bar, x: X(from + i), c: live ? price : bar.c, h: live ? Math.max(bar.h, price) : bar.h, l: live ? Math.min(bar.l, price) : bar.l };
  });
  let hi = Math.max(...seen.map((bar) => bar.h));
  let lo = Math.min(...seen.map((bar) => bar.l));
  const reach = (hi - lo) * 0.6;
  for (const line of lines) {
    if (line.v < hi + reach && line.v > lo - reach) {
      hi = Math.max(hi, line.v);
      lo = Math.min(lo, line.v);
    }
  }
  const pad = (hi - lo) * 0.05 || hi * 0.01;
  hi += pad;
  lo -= pad;
  const Y = (v: number) => top + ((hi - v) / (hi - lo)) * (bottom - top);
  const label = (text: string, x: number, y: number, color: string, ground = "rgba(7,9,14,0.82)") => {
    const wide = g.measureText(text).width;
    g.fillStyle = ground;
    g.fillRect(x - 3, y - 8, wide + 6, 16);
    g.fillStyle = color;
    g.fillText(text, x, y);
  };
  const steps = Math.max(3, Math.min(8, Math.floor((bottom - top) / 44)));
  for (let i = 0; i <= steps; i += 1) {
    const v = lo + ((hi - lo) * i) / steps;
    g.fillStyle = "rgba(232,238,242,0.07)";
    g.fillRect(0, Math.round(Y(v)), right, 1);
    g.fillStyle = "#8b96a3";
    if (Math.abs(Y(v) - Y(price)) > 16) g.fillText(format(v), right + 6, Y(v));
  }
  g.save();
  g.beginPath();
  g.rect(0, 0, right, H);
  g.clip();
  for (const tick of ticksOf(seen)) {
    g.fillStyle = tick.strong ? "rgba(196,163,90,0.35)" : "rgba(232,238,242,0.07)";
    g.fillRect(Math.round(tick.x), top - 6, 1, bottom - top + 6);
    g.fillStyle = tick.strong ? "#c4a35a" : "#8b96a3";
    g.fillText(tick.text, tick.x - g.measureText(tick.text).width / 2, H - 11);
  }
  // Where the volumes are: from the right edge, under the candles. Blue stands in the pools, green has been changed there.
  const rows = volumes.filter((q) => q.hi > lo && q.lo < hi);
  if (rows.length) {
    const most = { stand: Math.max(...rows.map((q) => q.stand)), traded: Math.max(...rows.map((q) => q.traded)) };
    const peaks = [...rows].sort((a, b) => b.traded - a.traded).filter((q, i, l) => !l.slice(0, i).some((o) => Math.abs(Math.log(o.lo / q.lo)) < 0.04)).slice(0, 3);
    for (const q of rows) {
      const y = Y(Math.min(hi, q.hi));
      const tall = Math.max(2, Y(Math.max(lo, q.lo)) - y - 1);
      const long = (part: number, all: number) => (all > 0 ? (part / all) * right * 0.34 : 0);
      g.fillStyle = "rgba(80,150,255,0.26)";
      g.fillRect(right - long(q.stand, most.stand), y, long(q.stand, most.stand), tall / 2);
      g.fillStyle = peaks.includes(q) ? "rgba(70,230,150,0.5)" : "rgba(70,230,150,0.24)";
      g.fillRect(right - long(q.traded, most.traded), y + tall / 2, long(q.traded, most.traded), tall / 2);
    }
    for (const q of peaks) {
      const text = `объём ${format(Math.sqrt(q.lo * q.hi))}`;
      label(text, right - g.measureText(text).width - 8, Y(Math.sqrt(q.lo * q.hi)), "#7af0b4");
    }
  }
  const body = Math.max(1, view.width * 0.72);
  for (const bar of seen) {
    g.fillStyle = bar.c >= bar.o ? RISE : FALL;
    g.fillRect(bar.x - 0.5, Y(bar.h), 1, Math.max(1, Y(bar.l) - Y(bar.h)));
    g.fillRect(bar.x - body / 2, Y(Math.max(bar.o, bar.c)), body, Math.max(1.5, Math.abs(Y(bar.o) - Y(bar.c))));
  }
  const plan: Plan = {
    right, top, bottom,
    y: Y,
    v: (y) => lo + ((hi - lo) * (bottom - y)) / (bottom - top),
    x: (t) => X(placeOf(all, t, frame)),
    t: (x) => timeOf(all, all.length - 1 - view.back + 0.5 - (right - 4 - x) / view.width, frame),
  };
  for (const one of drawn) {
    const y = Y(one.a.v);
    g.strokeStyle = g.fillStyle = "#37d3ff";
    g.lineWidth = 2;
    g.beginPath();
    if (one.b) {
      g.moveTo(plan.x(one.a.t), y);
      g.lineTo(plan.x(one.b.t), Y(one.b.v));
    } else {
      g.moveTo(0, y);
      g.lineTo(right, y);
    }
    g.stroke();
    g.lineWidth = 1;
    for (const end of one.b ? [one.a, one.b] : []) g.fillRect(plan.x(end.t) - 3, Y(end.v) - 3, 6, 6);
    if (!one.b && y > top && y < bottom) label(format(one.a.v), right - g.measureText(format(one.a.v)).width - 8, y - 10, "#37d3ff");
  }
  const taken: number[] = [];
  for (const line of lines) {
    if (line.v > hi || line.v < lo) continue;
    const y = Y(line.v);
    g.strokeStyle = line.color;
    g.setLineDash([7, 5]);
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(right, y);
    g.stroke();
    g.setLineDash([]);
    let at = y < top + 14 ? y + 11 : y - 10;
    while (taken.some((o) => Math.abs(o - at) < 17)) at += 17;
    taken.push(at);
    label(line.text, 6, at, line.color);
  }
  for (const mark of marks) {
    if (mark.t < seen[0].t) continue;
    let i = seen.length - 1;
    while (i > 0 && seen[i].t > mark.t) i -= 1;
    const x = seen[i].x;
    const y = Y(Math.min(hi, Math.max(lo, mark.v ?? seen[i].c)));
    g.fillStyle = mark.color;
    g.strokeStyle = "#07090e";
    g.beginPath();
    g.moveTo(x, y - 7);
    g.lineTo(x + 6, y);
    g.lineTo(x, y + 7);
    g.lineTo(x - 6, y);
    g.closePath();
    g.fill();
    g.stroke();
    if (mark.text) label(mark.text, Math.max(6, Math.min(right - g.measureText(mark.text).width - 6, x - 40)), y < top + 24 ? y + 20 : y - 20, mark.color);
  }
  const cross = view.cross && view.cross.x < right && view.cross.y > 0 && view.cross.y < H ? view.cross : null;
  let told = seen[seen.length - 1];
  if (cross) {
    told = seen.reduce((best, bar) => (Math.abs(bar.x - cross.x) < Math.abs(best.x - cross.x) ? bar : best));
    g.fillStyle = "rgba(232,238,242,0.35)";
    g.fillRect(Math.round(told.x), top - 6, 1, bottom - top + 6);
    if (cross.y > top && cross.y < bottom) g.fillRect(0, Math.round(cross.y), right, 1);
    const text = dateOf(told.t, frame);
    const wide = g.measureText(text).width;
    label(text, Math.max(6, Math.min(right - wide - 6, told.x - wide / 2)), H - 11, "#07090e", "#e8eef2");
  }
  const change = (told.c / told.o - 1) * 100;
  const words = [dateOf(told.t, frame), `откр ${format(told.o)}`, `макс ${format(told.h)}`, `мин ${format(told.l)}`, `закр ${format(told.c)}`, `${change >= 0 ? "+" : "−"}${Math.abs(change).toFixed(2).replace(".", ",")}%`];
  let x = 6;
  for (const [i, word] of words.entries()) {
    const wide = g.measureText(word).width;
    if (x + wide > right - 6) break;
    label(word, x, 11, i === 0 ? "#e8eef2" : i === words.length - 1 ? (change >= 0 ? RISE : FALL) : "#8b96a3");
    x += wide + 12;
  }
  g.restore();
  if (cross && cross.y > top && cross.y < bottom) {
    g.fillStyle = "#e8eef2";
    g.fillRect(right, cross.y - 9, W - right, 18);
    g.fillStyle = "#07090e";
    g.fillText(format(lo + ((hi - lo) * (bottom - cross.y)) / (bottom - top)), right + 6, cross.y);
  }
  // The price of now is always seen: beyond the edge it stands at the edge.
  const at = Math.min(bottom, Math.max(top, Y(price)));
  g.fillStyle = "#c4a35a";
  g.fillRect(right, at - 9, W - right, 18);
  g.fillStyle = "#07090e";
  g.fillText(format(price), right + 6, at);
  return plan;
}
