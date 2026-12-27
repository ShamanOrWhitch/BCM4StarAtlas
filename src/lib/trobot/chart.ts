/** The candles of the pair, the lines of the strategy and the deals, on one canvas. */
export type ChartPoint = { t: number; c: number };
export type ChartLine = { v: number; color: string; text: string };
export type ChartMark = { t: number; v?: number; color: string; text?: string };
export type ChartInput = { points: ChartPoint[]; now: number | null; lines?: ChartLine[]; marks?: ChartMark[]; format: (x: number) => string };

const RISE = "#a866ff";
const FALL = "#ffc62e";
const H4 = 144e5;

export function drawPair(canvas: HTMLCanvasElement, { points, now, lines = [], marks = [], format }: ChartInput): void {
  const g = canvas.getContext("2d");
  const W = canvas.clientWidth;
  const H = canvas.clientHeight;
  if (!g || W < 60 || H < 60 || !points.length) return;
  const k = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = W * k;
  canvas.height = H * k;
  g.setTransform(k, 0, 0, k, 0, 0);
  g.font = '12px "IBM Plex Mono", ui-monospace, monospace';
  g.textBaseline = "middle";
  const end = Date.now();
  const price = now ?? points[points.length - 1].c;
  const right = W - Math.max(48, g.measureText(format(price)).width + 14);
  const bottom = H - 22;
  const size = Math.max(H4, Math.ceil((end - points[0].t) / Math.max(24, right / 7) / H4) * H4);
  const bars: Array<{ t: number; o: number; h: number; l: number; c: number }> = [];
  for (const p of [...points, { t: end, c: price }]) {
    const t = Math.floor(p.t / size) * size;
    const last = bars[bars.length - 1];
    if (last?.t === t) {
      last.h = Math.max(last.h, p.c);
      last.l = Math.min(last.l, p.c);
      last.c = p.c;
    } else {
      const o = last?.c ?? p.c;
      bars.push({ t, o, h: Math.max(o, p.c), l: Math.min(o, p.c), c: p.c });
    }
  }
  let hi = Math.max(...bars.map((bar) => bar.h));
  let lo = Math.min(...bars.map((bar) => bar.l));
  for (const line of lines) {
    if (line.v < hi * 1.3 && line.v > lo * 0.75) {
      hi = Math.max(hi, line.v);
      lo = Math.min(lo, line.v);
    }
  }
  const t0 = bars[0].t;
  const X = (t: number) => 6 + ((t - t0) / (end - t0 || 1)) * (right - 20);
  const Y = (v: number) => 14 + ((hi - v) / (hi - lo || 1)) * (bottom - 28);
  for (let i = 0; i <= 4; i += 1) {
    const v = lo + ((hi - lo) * i) / 4;
    g.fillStyle = "rgba(232,238,242,0.08)";
    g.fillRect(0, Math.round(Y(v)), right, 1);
    g.fillStyle = "#8b96a3";
    if (Math.abs(Y(v) - Y(price)) > 16) g.fillText(format(v), right + 6, Y(v));
  }
  const times = Math.max(2, Math.min(6, Math.floor(right / 110)));
  g.fillStyle = "#8b96a3";
  for (let i = 0; i < times; i += 1) {
    const t = t0 + ((end - t0) * i) / times;
    const long = end - t0 > 200 * 864e5;
    g.fillText(new Date(t).toLocaleDateString("ru-RU", long ? { month: "short", year: "2-digit" } : { day: "numeric", month: "short" }), X(t), H - 9);
  }
  const width = Math.max(1, ((right - 20) / Math.max(1, (end - t0) / size)) * 0.72);
  for (const bar of bars) {
    g.fillStyle = bar.c >= bar.o ? RISE : FALL;
    const x = Math.min(X(bar.t), right - width - 2);
    g.fillRect(x + width / 2, Y(bar.h), 1, Math.max(1, Y(bar.l) - Y(bar.h)));
    g.fillRect(x, Y(Math.max(bar.o, bar.c)), width, Math.max(1.5, Math.abs(Y(bar.o) - Y(bar.c))));
  }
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
    label(line.text, 6, y < 26 ? y + 11 : y - 10, line.color);
  }
  function label(text: string, x: number, y: number, color: string) {
    if (!g) return;
    const wide = g.measureText(text).width;
    g.fillStyle = "rgba(7,9,14,0.82)";
    g.fillRect(x - 3, y - 8, wide + 6, 16);
    g.fillStyle = color;
    g.fillText(text, x, y);
  }
  const at = (t: number) => {
    let found = points[0].c;
    for (const p of points) {
      if (p.t > t) break;
      found = p.c;
    }
    return found;
  };
  for (const mark of marks) {
    if (mark.t < t0) continue;
    const x = Math.min(right - 8, X(mark.t));
    const y = Y(Math.min(hi, Math.max(lo, mark.v ?? at(mark.t))));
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
    if (mark.text) label(mark.text, Math.max(6, Math.min(right - g.measureText(mark.text).width - 6, x - 40)), y < 40 ? y + 20 : y - 20, mark.color);
  }
  g.fillStyle = "#c4a35a";
  g.fillRect(right, Y(price) - 9, W - right, 18);
  g.fillStyle = "#07090e";
  g.fillText(format(price), right + 6, Y(price));
}
