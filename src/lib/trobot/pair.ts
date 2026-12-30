import { CANAL, canalOdds, knowledge, leastPart, LIMIT, type Chance, type Conf, type Knows, type PairCandle } from "./core/couple.js";
import { MINTS, pairCandles } from "./core/pair.js";
import packed from "./pair.bin?url";

/** ATLAS and POLIS against each other: the history that comes with the page, what has been added since, the price of now. */
export type PairData = { candles: PairCandle[]; knows: Knows; usd: [number, number] | null; sol: number | null };
export const SOL_MINT = "So11111111111111111111111111111111111111112";

export const WAYS: Array<{ id: string; name: string; about: string }> = [
  { id: "auto", name: "Автопилот", about: "Сетка от середины, а у предела всё в отставшую монету." },
  { id: "limit", name: "Предел", about: "Ждёт сильного перекоса, берёт отставшую монету целиком и держит до середины." },
  { id: "wide", name: "Широкая сетка", about: "Меняет понемногу: чем дальше цена от середины всех лет, тем больше." },
  { id: "range", name: "Боковик", about: "Сетка от середины последних 90 дней, туда и обратно." },
  { id: "swing", name: "Болтанка", about: "Мелкие волны вокруг середины 40 дней. Хороша, только когда обмен дешёвый." },
  { id: "up", name: "POLIS растёт", about: "Пока POLIS обгоняет, сидит в POLIS." },
  { id: "down", name: "ATLAS растёт", about: "Пока ATLAS обгоняет, сидит в ATLAS." },
  { id: "contra", name: "Против толпы", about: "Берёт монету, которую все бросили." },
  { id: "break", name: "Пробой", about: "Идёт за ценой, когда она выходит из коридора." },
  { id: "figure", name: "Фигуры", about: "Двойное дно, голова и плечи." },
  { id: "knife", name: "Обвал", about: "Ловит резкий провал одной из монет." },
  { id: "hold", name: "Держать", about: "Ничего не меняет. С этим сравниваются все." },
];
export const wayName = (id: string | undefined) => WAYS.find((way) => way.id === id)?.name ?? "—";

export function confOf(way: ChosenWay & { fee?: number; atlas?: number; polis?: number }): Conf {
  return { fee: 0.003, atlas: 1000, polis: 0, ...way, least: way.least ?? leastPart(way.step), even: true, thin: false, cash: false, away: 1, sense: 0.75, mark: 0, take: "farm", give: 1, spit: 0.5, jump: 0, line: LIMIT, low: 0, high: 0, swap: false, when: "line" };
}

let kept: Promise<PairCandle[]> | null = null;
async function history(): Promise<PairCandle[]> {
  const response = await fetch(packed);
  if (!response.ok) throw new Error("История цен не открылась");
  const x = new Float32Array(await response.arrayBuffer());
  const out: PairCandle[] = [];
  for (let i = 0; i < x.length; i += 3) out.push({ t: x[i] * 9e5, o: x[i + 1], h: x[i + 1], l: x[i + 1], c: x[i + 1], v: x[i + 2] });
  return out;
}

/** Calls back with the kept history at once, then with the fresh one, then every minute with the price. Returns the stop. */
export function watchPair(onData: (data: PairData) => void, onError: (text: string) => void): () => void {
  let stopped = false;
  let data: PairData | null = null;
  const tell = (patch: Partial<PairData>) => {
    if (stopped) return;
    data = { ...(data ?? { candles: [], knows: knowledge([]), usd: null, sol: null }), ...patch };
    if (data.candles.length) onData(data);
  };
  const price = async () => {
    if (document.hidden) return;
    try {
      const response = await fetch(`https://lite-api.jup.ag/price/v3?ids=${MINTS.POLIS},${MINTS.ATLAS},${SOL_MINT}`);
      const json = (await response.json()) as Record<string, { usdPrice?: number }>;
      const polis = json[MINTS.POLIS]?.usdPrice ?? 0;
      const atlas = json[MINTS.ATLAS]?.usdPrice ?? 0;
      if (polis > 0 && atlas > 0) tell({ usd: [polis, atlas], sol: json[SOL_MINT]?.usdPrice ?? null });
    } catch {
      /* the last price stays */
    }
  };
  const fresh = async () => {
    try {
      const old = await (kept ??= history());
      const all = await pairCandles(old);
      if (all.length > old.length) {
        kept = Promise.resolve(all);
        tell({ candles: all, knows: knowledge(all) });
      }
    } catch {
      /* the archive is silent: the kept history stays */
    }
  };
  void (kept ??= history())
    .then((candles) => {
      tell({ candles, knows: knowledge(candles) });
      void fresh();
    })
    .catch((error: unknown) => {
      kept = null;
      if (!stopped) onError(error instanceof Error ? error.message : "История цен не открылась");
    });
  void price();
  const clocks = [window.setInterval(() => void price(), 60_000), window.setInterval(() => void fresh(), 3_600_000)];
  return () => {
    stopped = true;
    clocks.forEach((clock) => window.clearInterval(clock));
  };
}

/** The divisions of the grid; the Trobot of the owner knows the two finest since 1.3.1. */
export const GRID = [0.1, 0.05, 0.03, 0.02, 0.01];
export const LEASTS = [null, 0.08, 0.04, 0.02, 0.01];
/** The channel of the four-hour candles: what part of the tokens goes by it, and by how many candles it is measured. */
export const CANALS = CANAL.parts;
export const BARS = [
  { n: 4, name: "16 часов" },
  { n: 12, name: "2 дня" },
  { n: 24, name: "4 дня" },
  { n: 42, name: "Неделя" },
  { n: 84, name: "2 недели" },
];
export type Odds = Record<number, Chance | null>;
export const oddsOf = (candles: PairCandle[]): Odds => Object.fromEntries(BARS.map((bar) => [bar.n, canalOdds(candles, bar.n)]));
const WAY_KEY = "galia-trobot-way";
/** least: the smallest exchange as a part of all the tokens; mid: the owner's own middle of the grid; null: the Trobot decides. */
export type ChosenWay = { mode: string; step: number; shape: string; least: number | null; mid: number | null; canal: number; bars: number } & Side;
/** The extra part beside the grid and what it plays by: the same words and the same numbers as on the desk of the Trobot. */
export type Side = { extra: number; sight: string; leap: boolean; double: boolean; fade: boolean; bold: boolean };
export const EXTRAS = [0, 0.1, 0.2, 0.3, 0.5];
export const SIDE: Side = { extra: 0, sight: "none", leap: true, double: false, fade: false, bold: false };
export const sideOf = (x: Partial<Side> | null | undefined): Side => ({ extra: EXTRAS.includes(x?.extra ?? -1) ? (x?.extra as number) : 0, sight: ["polis", "atlas"].includes(x?.sight ?? "") ? (x?.sight as string) : "none", leap: x?.leap !== false, double: x?.double === true, fade: x?.fade === true, bold: x?.bold === true });
export const FIRST_WAY: ChosenWay = { mode: "auto", step: 0.02, shape: "edge", least: null, mid: null, canal: 0, bars: 42, ...SIDE };
/** What was kept, or came from the Trobot, with every field in its place. */
export function wayOf(x: unknown, start: ChosenWay = FIRST_WAY): ChosenWay | null {
  const way = x as Partial<ChosenWay> | null;
  if (!way || !WAYS.some((item) => item.id === way.mode) || !GRID.includes(way.step ?? 0)) return null;
  const mid = Number(way.mid);
  return {
    mode: way.mode as string,
    step: way.step as number,
    shape: way.shape === "even" ? "even" : way.shape === "edge" ? "edge" : start.shape,
    least: way.least && LEASTS.includes(way.least) ? way.least : null,
    mid: mid >= 20 && mid <= 400 ? mid : null,
    canal: CANALS.includes(way.canal ?? -1) ? (way.canal as number) : 0,
    bars: BARS.some((bar) => bar.n === way.bars) ? (way.bars as number) : start.bars,
    ...sideOf(way),
  };
}
/** The knowledge of the pair with the owner's own middle of the grid in it. */
export function withMid(knows: Knows, mid: number | null): Knows {
  if (!mid) return knows;
  return Object.assign((t: number, n: number, i?: number | null) => ({ ...(knows(t, n, i) as object), mid }), { days: knows.days, ratio: knows.ratio, mids: knows.mids.map(() => mid) });
}
export function rememberWay(way: ChosenWay): void {
  try {
    localStorage.setItem(WAY_KEY, JSON.stringify(way));
  } catch {
    /* no memory */
  }
}
export function rememberedWay(): ChosenWay | null {
  try {
    return wayOf(JSON.parse(localStorage.getItem(WAY_KEY) ?? "null"));
  } catch {
    return null;
  }
}

export const count = (x: number | null | undefined, digits = 0) =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dollars = (x: number | null | undefined) => (x == null ? "—" : x > 0 && x < 0.01 ? "меньше $0,01" : `$${count(x, 2)}`);
/** A price as small as that of ATLAS keeps three digits that mean something. */
export const small = (x: number) => (x >= 1 ? count(x, x >= 100 ? 1 : 2) : count(x, Math.min(8, 2 - Math.floor(Math.log10(x)))));
