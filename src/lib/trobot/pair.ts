import { knowledge, LIMIT, type Conf, type Knows, type PairCandle } from "./core/couple.js";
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

export function confOf(way: { mode: string; step: number; fee?: number; atlas?: number; polis?: number }): Conf {
  return { fee: 0.003, atlas: 1000, polis: 0, ...way, even: true, thin: false, cash: false, away: 1, shape: "edge", sense: 0.75, mark: 0, take: "farm", give: 1, spit: 0.5, jump: 0, line: LIMIT, low: 0, high: 0, swap: false, when: "line" };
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
export const STEPS = [0.01, 0.02, 0.03, 0.05, 0.1];
const WAY_KEY = "galia-trobot-way";
export type ChosenWay = { mode: string; step: number };
export function rememberWay(way: ChosenWay): void {
  try {
    localStorage.setItem(WAY_KEY, JSON.stringify(way));
  } catch {
    /* no memory */
  }
}
export function rememberedWay(): ChosenWay | null {
  try {
    const way = JSON.parse(localStorage.getItem(WAY_KEY) ?? "null") as ChosenWay | null;
    return way && WAYS.some((item) => item.id === way.mode) && STEPS.includes(way.step) ? way : null;
  } catch {
    return null;
  }
}

export const count = (x: number | null | undefined, digits = 0) =>
  x == null || !Number.isFinite(x) ? "—" : x.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const dollars = (x: number | null | undefined) => (x == null ? "—" : x > 0 && x < 0.01 ? "меньше $0,01" : `$${count(x, 2)}`);
/** A price as small as that of ATLAS keeps three digits that mean something. */
export const small = (x: number) => (x >= 1 ? count(x, x >= 100 ? 1 : 2) : count(x, Math.min(8, 2 - Math.floor(Math.log10(x)))));
