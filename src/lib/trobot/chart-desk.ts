/**
 * The chart that is moved by hand: frames from an hour to a month, scale, dates, and what the reader draws, which is remembered in this
 * browser. One and the same in the Safe, in the Market and in the cabinet of the Trobot (tools/chart.mjs of TRoBot takes it from here).
 */
import { barsOf, drawPair, frameFor, FRAMES, heldBy, heldView, plotOf, type Bar, type ChartInput, type ChartPoint, type ChartView, type Drawn, type Frame, type Plan } from "./chart.ts";

export type Skin = { row: string; key: string; on: string; canvas: string };
export type DeskInput = Omit<ChartInput, "drawn"> & { points: ChartPoint[] };
export type Desk = { set: (input: DeskInput) => void; free: () => void };
type Tool = "level" | "stick" | "erase" | null;

const isFrame = (x: unknown): x is Frame => FRAMES.some((f) => f.id === x);
/** What was kept, without what cannot be drawn. */
export function readDrawn(text: string | null): { frame: Frame | null; drawn: Drawn[]; volumes: boolean } {
  try {
    const kept = JSON.parse(text ?? "null") as { frame?: unknown; drawn?: unknown; volumes?: unknown } | null;
    const good = (p: unknown) => !!p && Number.isFinite((p as { t: number }).t) && (p as { v: number }).v > 0;
    const drawn = (Array.isArray(kept?.drawn) ? (kept.drawn as Drawn[]) : []).filter((x) => x && typeof x.id === "string" && good(x.a) && (x.b === null || good(x.b))).slice(-60);
    return { frame: isFrame(kept?.frame) ? kept.frame : null, drawn, volumes: kept?.volumes !== false };
  } catch {
    return { frame: null, drawn: [], volumes: true };
  }
}

/** start: the frame it opens in, without it all of the history is shown at once. store: the name under which this chart is remembered. */
export function mountChart(host: HTMLElement, { label, store, start, skin }: { label: string; store: string; start?: Frame; skin: Skin }): Desk {
  const name = `trobot-chart:${store}`;
  let memory: string | null = null;
  try {
    memory = localStorage.getItem(name);
  } catch {
    /* no memory */
  }
  const kept = readDrawn(memory);
  let drawn = kept.drawn;
  let volumes = kept.volumes;
  let frame: Frame = kept.frame ?? start ?? "1d";
  let input: DeskInput = { points: [], now: null, format: String };
  let bars: Bar[] = [];
  let view: ChartView = { width: 8, back: 0, cross: null };
  let plan: Plan | null = null;
  let tool: Tool = null;
  let hold: { id: string; part: "a" | "b" | "all"; x: number; y: number } | null = null;
  let spread = 0;
  let fitted = false;
  const fingers = new Map<number, { x: number; y: number }>();

  const row = document.createElement("div");
  row.className = skin.row;
  const canvas = document.createElement("canvas");
  canvas.className = skin.canvas;
  canvas.tabIndex = 0;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", `${label}. Стрелки двигают, плюс и минус меняют масштаб`);
  canvas.style.touchAction = "pan-y";
  host.replaceChildren(row, canvas);

  const save = () => {
    try {
      localStorage.setItem(name, JSON.stringify({ frame, drawn, volumes }));
    } catch {
      /* no memory */
    }
  };
  const draw = () => {
    if (!canvas.clientWidth) return;
    if (!fitted && bars.length) {
      fitted = true;
      if (!start && !kept.frame) fit();
    }
    view = heldView(view, bars.length, plotOf(canvas.clientWidth));
    plan = drawPair(canvas, bars, frame, view, { ...input, drawn, volumes: volumes ? input.volumes : [] });
    const has = !!input.volumes?.length;
    if (volumeKey.hidden === has) volumeKey.hidden = !has;
  };
  const look = (patch: Partial<ChartView>) => {
    view = { ...view, ...patch };
    draw();
  };
  const page = () => (canvas.clientWidth ? plotOf(canvas.clientWidth) / view.width : 20);
  /** Nearer or further; the candle under the finger, or the newest one, stays where it is. */
  const zoom = (times: number, x?: number) => {
    const next = Math.min(48, Math.max(2, view.width * times));
    const right = plotOf(canvas.clientWidth);
    look({ width: next, back: x === undefined || x > right ? Math.max(0, view.back) : view.back + (right - x) / view.width - (right - x) / next });
  };
  const choose = (next: Frame) => {
    // The day at the right edge stays there in the other frame too.
    const edge = plan && view.back > 0 ? plan.t(plan.right) : null;
    frame = next;
    bars = barsOf(input.points, frame);
    const after = edge === null ? 0 : bars.filter((bar) => bar.t > edge).length;
    view = { width: 8, back: after, cross: null };
    faces();
    draw();
    save();
  };
  function fit() {
    if (!input.points.length) return;
    const room = plotOf(canvas.clientWidth);
    frame = frameFor(input.points, room);
    bars = barsOf(input.points, frame);
    view = { width: Math.min(20, Math.max(2, (room - 8) / bars.length)), back: 0, cross: null };
    faces();
    draw();
  }
  const pick = (next: Tool) => {
    tool = tool === next ? null : next;
    canvas.style.cursor = tool === "erase" ? "pointer" : "crosshair";
    faces();
  };

  const keys: Array<{ el: HTMLButtonElement; on: () => boolean }> = [];
  const key = (text: string, title: string, deed: () => void, on: () => boolean = () => false) => {
    const el = document.createElement("button");
    el.type = "button";
    el.textContent = text;
    el.title = title;
    el.setAttribute("aria-label", title);
    el.addEventListener("click", deed);
    keys.push({ el, on });
    row.append(el);
    return el;
  };
  const faces = () => {
    for (const { el, on } of keys) {
      const lit = on();
      el.className = `${skin.key} ${lit ? skin.on : ""}`;
      el.setAttribute("aria-pressed", String(lit));
    }
  };
  for (const item of FRAMES) key(item.name, `Одна свеча: ${item.long}`, () => choose(item.id), () => frame === item.id);
  key("−", "Мельче", () => zoom(0.7));
  key("+", "Крупнее", () => zoom(1.4));
  key("◀", "Назад по времени", () => look({ back: view.back + page() / 2 }));
  key("▶", "Вперёд по времени", () => look({ back: view.back - page() / 2 }));
  key("Всё", "Вся история", fit);
  key("Сейчас", "К последней цене", () => look({ back: 0 }));
  key("Линия", "Поставить линию на цене: нажми на график", () => pick("level"), () => tool === "level");
  key("Палочка", "Провести палочку: нажми и веди", () => pick("stick"), () => tool === "stick");
  key("Стереть", "Нажми на свою линию, чтобы убрать", () => pick("erase"), () => tool === "erase");
  const volumeKey = key("Объёмы", "Голубое: стоит в пулах Orca на этой цене. Зелёное: сколько там наторговали за полгода", () => {
    volumes = !volumes;
    faces();
    save();
    draw();
  }, () => volumes);
  volumeKey.hidden = true;
  faces();

  const place = (e: PointerEvent) => {
    const box = canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };
  const down = (e: PointerEvent) => {
    if (e.button) return;
    canvas.focus({ preventScroll: true });
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch {
      /* the finger has gone already */
    }
    const p = place(e);
    fingers.set(e.pointerId, p);
    if (!plan || p.x > plan.right || fingers.size > 1) {
      hold = null;
      return;
    }
    const over = heldBy(drawn, plan, p.x, p.y);
    if (tool === "erase") {
      if (over) drawn = drawn.filter((x) => x.id !== over.id);
      save();
    } else if (tool) {
      const at = { t: plan.t(p.x), v: plan.v(p.y) };
      const id = Date.now().toString(36);
      drawn = [...drawn, { id, a: at, b: tool === "stick" ? { ...at } : null }];
      hold = { id, part: tool === "stick" ? "b" : "all", ...p };
    } else if (over) hold = { ...over, ...p };
    draw();
  };
  const move = (e: PointerEvent) => {
    const p = place(e);
    const was = fingers.get(e.pointerId);
    if (!was) {
      if (!tool && plan) canvas.style.cursor = heldBy(drawn, plan, p.x, p.y) ? "move" : "crosshair";
      return look({ cross: p });
    }
    fingers.set(e.pointerId, p);
    if (fingers.size === 2) {
      const [a, b] = [...fingers.values()];
      const now = Math.abs(a.x - b.x);
      if (spread > 0 && now > 0) zoom(now / spread, (a.x + b.x) / 2);
      spread = now;
      return;
    }
    if (hold && plan) {
      const [dt, was1, now1] = [plan.t(p.x) - plan.t(hold.x), plan.v(hold.y), plan.v(p.y)];
      const { id, part } = hold;
      const shift = (q: { t: number; v: number }) => ({ t: q.t + dt, v: Math.max(1e-9, q.v + now1 - was1) });
      drawn = drawn.map((x) => (x.id !== id ? x : { ...x, a: part === "b" ? x.a : shift(x.a), b: x.b && part !== "a" ? shift(x.b) : x.b }));
      hold = { ...hold, ...p };
      return look({ cross: p });
    }
    if (tool) return;
    look({ back: view.back + (p.x - was.x) / view.width, cross: p });
  };
  const up = (e: PointerEvent) => {
    fingers.delete(e.pointerId);
    spread = 0;
    if (!hold) return;
    const { id } = hold;
    const one = drawn.find((x) => x.id === id);
    // A stick of no length is a slip of the finger.
    if (one?.b && plan && Math.hypot(plan.x(one.b.t) - plan.x(one.a.t), plan.y(one.b.v) - plan.y(one.a.v)) < 6) drawn = drawn.filter((x) => x.id !== id);
    hold = null;
    if (tool && tool !== "erase") pick(tool);
    save();
    draw();
  };
  const leave = () => {
    if (!fingers.size) look({ cross: null });
  };
  const press = (e: KeyboardEvent) => {
    const deeds: Record<string, () => void> = {
      ArrowLeft: () => look({ back: view.back + page() / 8 }),
      ArrowRight: () => look({ back: view.back - page() / 8 }),
      "+": () => zoom(1.25),
      "=": () => zoom(1.25),
      "-": () => zoom(0.8),
      Home: () => look({ back: bars.length }),
      End: () => look({ back: 0 }),
      Escape: () => pick(null),
    };
    if (e.ctrlKey || e.metaKey || !Object.hasOwn(deeds, e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    deeds[e.key]();
  };
  // The page goes on scrolling under the wheel until the chart has been pressed once.
  const wheel = (e: WheelEvent) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
      e.preventDefault();
      look({ back: view.back - e.deltaX / view.width });
    } else if (e.ctrlKey || document.activeElement === canvas) {
      e.preventDefault();
      zoom(Math.exp(-e.deltaY * 0.0015), e.offsetX);
    }
  };
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("pointerleave", leave);
  canvas.addEventListener("keydown", press);
  canvas.addEventListener("wheel", wheel, { passive: false });
  const watch = new ResizeObserver(draw);
  watch.observe(canvas);

  return {
    set(next) {
      const other = next.points !== input.points;
      const moved = other && input.points.length > 0 && next.points[0]?.t !== input.points[0]?.t;
      input = next;
      if (other) bars = barsOf(input.points, frame);
      // Another stretch of history was asked for: all of it is shown.
      if (moved && !start) fit();
      else draw();
    },
    free() {
      watch.disconnect();
      host.replaceChildren();
    },
  };
}
