import { useEffect, useMemo, useState } from "react";
import { PairChart } from "./pair-chart";
import { Couple, compare, linesOf, live, runsOf } from "@/lib/trobot/core/couple.js";
import { confOf, count, dollars, rememberWay, small, STEPS, watchPair, WAYS, type PairData } from "@/lib/trobot/pair";

const DAY = 864e5;
const PERIODS = [
  { days: 30, label: "месяц" },
  { days: 180, label: "полгода" },
  { days: 365, label: "год" },
  { days: 730, label: "2 года" },
  { days: 3000, label: "всё время" },
];
const FEES = [0.003, 0.01, 0.02];
const KEY = "galia-trobot-study";
type Set = { mode: string; step: number; days: number; fee: number; atlas: number; polis: number };
const START: Set = { mode: "auto", step: 0.1, days: 365, fee: 0.003, atlas: 10000, polis: 100 };

function saved(): Set {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null") as Set | null;
    if (x && WAYS.some((way) => way.id === x.mode) && STEPS.includes(x.step) && FEES.includes(x.fee) && PERIODS.some((p) => p.days === x.days) && x.atlas >= 0 && x.polis >= 0 && x.atlas + x.polis > 0) return x;
  } catch {
    /* the first time */
  }
  return START;
}
const whole = (text: string) => Math.max(0, Math.floor(Number(text.replace(/\s/g, "").replace(",", ".")) || 0));

/** The market's first table: ATLAS and POLIS changed for each other, every strategy on play tokens and real prices. */
export function TrobotStudy() {
  const [data, setData] = useState<PairData | null>(null);
  const [error, setError] = useState("");
  const [set, setSet] = useState<Set>(START);
  const [given, setGiven] = useState("");
  useEffect(() => setSet(saved()), []);
  useEffect(() => watchPair(setData, setError), []);

  function change(patch: Partial<Set>) {
    const next = { ...set, ...patch };
    setSet(next);
    setGiven("");
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* no memory */
    }
  }

  const candles = data?.candles;
  const knows = data?.knows;
  const run = useMemo(() => {
    if (!candles || !knows || !(set.atlas + set.polis > 0)) return null;
    const conf = confOf(set);
    const from = Date.now() - set.days * DAY;
    const w = new Couple();
    for (let i = 1; i < candles.length; i += 1) if (candles[i].t + 9e5 > from) live(w, candles, i, knows, conf);
    if (!w.begun || !w.from) return null;
    const mid = runsOf(knows, Date.now()).lines?.mid ?? null;
    const [low, high] = linesOf(mid, conf);
    return { w, from: w.from, mid, low, high, points: candles.filter((x) => x.t + 9e5 >= from) };
  }, [candles, knows, set]);
  const atlas = useMemo(() => (run?.points ?? []).map((x) => ({ t: x.t, c: x.v })), [run?.points]);
  const polis = useMemo(() => (run?.points ?? []).map((x) => ({ t: x.t, c: x.v * x.c })), [run?.points]);
  const table = useMemo(() => {
    if (!candles || !knows || !(set.atlas + set.polis > 0)) return [];
    return compare(candles, knows, Date.now() - set.days * DAY, confOf({ ...set, mode: "auto" }))
      .filter((row) => !row.cash)
      .sort((a, b) => b.times - a.times);
    // The way itself does not change the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, knows, set.days, set.fee, set.atlas, set.polis, set.step]);

  const way = WAYS.find((item) => item.id === set.mode) ?? WAYS[0];
  const [P, A] = data?.usd ?? run?.w.price ?? [0, 0];
  const worth = run ? run.w.coins[0] * P + run.w.coins[1] * A : 0;
  const hold = run ? run.from.coins[0] * P + run.from.coins[1] * A : 0;
  const grown = hold > 0 ? (worth / hold - 1) * 100 : 0;
  const deals = run?.w.deals.filter((deal) => deal.kind === "buy" || deal.kind === "sell") ?? [];
  const marks = deals.map((deal) => ({ t: deal.t, v: deal.price, color: deal.kind === "buy" ? "#ffffff" : "#ff5a36" }));
  const flat = marks.map(({ t, color }) => ({ t, color }));
  const best = table[0]?.times || 1;
  const chip = (on: boolean) => `h-11 rounded-full border px-3 font-display text-sm ${on ? "border-brass bg-surface-2 text-fg" : "border-line text-muted"}`;
  const field = "mt-1 h-11 w-full rounded-lg border border-line bg-bg px-3 font-mono text-base text-fg";

  return (
    <section aria-labelledby="trobot-study" className="flex flex-col gap-3 rounded-xl border border-brass-dim bg-surface p-3 md:p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="trobot-study" className="font-display text-lg text-fg">Тробот · учёба на ATLAS / POLIS</h2>
        <p className="font-mono text-sm text-ice">{P > 0 ? `1 POLIS = ${count(P / A, 1)} ATLAS` : error || "Открываю историю цен…"}</p>
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Стратегия">
        {WAYS.map((item) => (
          <button key={item.id} type="button" aria-pressed={item.id === set.mode} onClick={() => change({ mode: item.id })} className={chip(item.id === set.mode)}>
            {item.name}
          </button>
        ))}
      </div>
      <p className="text-sm text-muted">{way.about}</p>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
        <label className="text-xs text-muted">Учебных ATLAS<input className={field} inputMode="numeric" value={set.atlas || ""} onChange={(e) => change({ atlas: whole(e.target.value) })} /></label>
        <label className="text-xs text-muted">Учебных POLIS<input className={field} inputMode="numeric" value={set.polis || ""} onChange={(e) => change({ polis: whole(e.target.value) })} /></label>
        <label className="text-xs text-muted">С какого дня<select className={field} value={set.days} onChange={(e) => change({ days: Number(e.target.value) })}>{PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}</select></label>
        <label className="text-xs text-muted">Шаг сетки<select className={field} value={set.step} onChange={(e) => change({ step: Number(e.target.value) })}>{STEPS.map((x) => <option key={x} value={x}>{count(x * 100)}%</option>)}</select></label>
        <label className="text-xs text-muted">Обмен берёт<select className={field} value={set.fee} onChange={(e) => change({ fee: Number(e.target.value) })}>{FEES.map((x) => <option key={x} value={x}>{count(x * 100, x < 0.01 ? 1 : 0)}%</option>)}</select></label>
      </div>
      {!(set.atlas + set.polis > 0) ? <p className="text-sm text-danger">Впиши, сколько учебных ATLAS или POLIS взять.</p> : null}
      {run ? (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Tile name="POLIS" value={count(run.w.coins[0])} note={`в начале ${count(run.from.coins[0])}`} />
            <Tile name="ATLAS" value={count(run.w.coins[1])} note={`в начале ${count(run.from.coins[1])}`} />
            <Tile name="Против «держать»" value={`${grown > 0.05 ? "+" : ""}${count(grown, 1)}%`} note="монет больше или меньше" tone={grown > 0.05 ? "text-ok" : grown < -0.05 ? "text-danger" : "text-fg"} />
            <Tile name="В долларах" value={dollars(worth)} note={`вложено ${dollars(run.w.dollars)}`} />
            <Tile name="Обменов" value={count(run.w.swaps)} note={`взяли ${dollars(run.w.spent)}`} />
          </div>
          <PairChart
            label="Цена POLIS в ATLAS, линии стратегии и учебные сделки"
            className="h-72 md:h-96"
            store="study"
            points={run.points}
            now={P > 0 ? P / A : null}
            format={(x) => count(x, 1)}
            marks={marks}
            lines={run.mid ? [{ v: run.mid, color: "#9eb6c4", text: `середина ${count(run.mid, 1)}` }, { v: run.high, color: "#ff8a5c", text: `POLIS дорогой ${count(run.high, 1)}` }, { v: run.low, color: "#7ad69a", text: `POLIS дешёвый ${count(run.low, 1)}` }] : []}
          />
          <p className="text-xs text-muted">Белый ромб: взял POLIS. Красный: отдал POLIS. Те же сделки ниже, в цене каждой монеты.</p>
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <h3 className="mb-1 font-display text-sm text-fg">ATLAS / USDC</h3>
              <PairChart label="Цена ATLAS в USDC и сделки" className="h-56" store="atlas" points={atlas} now={A || null} format={small} marks={flat} />
            </div>
            <div>
              <h3 className="mb-1 font-display text-sm text-fg">POLIS / USDC</h3>
              <PairChart label="Цена POLIS в USDC и сделки" className="h-56" store="polis" points={polis} now={P || null} format={small} marks={flat} />
            </div>
          </div>
          <div>
            <h3 className="font-display text-sm text-fg">Все стратегии с того же дня</h3>
            <p className="mb-2 text-xs text-muted">Прибавка монет против «держать». Прошлое не обещает будущего: заметная часть пришлась на редкие скачки, а поймать их вживую удаётся не всегда.</p>
            <div className="grid gap-x-6 gap-y-1 md:grid-cols-2">
              {table.map((row) => {
                const plus = (row.times - 1) * 100;
                return (
                  <button key={row.mode} type="button" onClick={() => change({ mode: row.mode })} className="flex h-9 items-center gap-2 text-left text-sm">
                    <span className={`w-28 shrink-0 ${row.mode === set.mode ? "text-brass" : "text-fg"}`}>{WAYS.find((item) => item.id === row.mode)?.name ?? row.mode}</span>
                    <span className="h-2 min-w-0 flex-1 rounded bg-bg"><span className="block h-2 rounded bg-brass" style={{ width: `${Math.max(2, (row.times / best) * 100)}%` }} /></span>
                    <span className={`w-20 shrink-0 text-right font-mono ${row.mode === "hold" ? "text-muted" : plus > 0 ? "text-ok" : "text-danger"}`}>{row.mode === "hold" ? "держать" : `${plus > 0 ? "+" : ""}${count(plus, 1)}%`}</span>
                  </button>
                );
              })}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                rememberWay({ mode: set.mode, step: set.step });
                setGiven(`«${way.name}», шаг ${count(set.step * 100)}% ждёт в Сейфе. Там его можно поставить настоящему Троботу.`);
              }}
              className="h-11 rounded-lg border border-brass bg-surface-2 px-4 font-display text-sm text-fg"
            >
              Отнести в Сейф
            </button>
            <p role="status" className="min-w-0 flex-1 text-sm text-ice">{given || "Здесь монеты учебные. Настоящая сделка живёт в Сейфе."}</p>
          </div>
        </>
      ) : null}
    </section>
  );
}

export function Tile({ name, value, note, tone = "text-fg" }: { name: string; value: string; note?: string; tone?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-bg p-3">
      <p className="text-xs text-muted">{name}</p>
      <p className={`font-mono text-lg break-words ${tone}`}>{value}</p>
      {note ? <p className="text-xs text-muted">{note}</p> : null}
    </div>
  );
}
