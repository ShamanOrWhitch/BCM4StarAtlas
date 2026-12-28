import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { PairChart } from "./pair-chart";
import { Tuner } from "./tuner";
import { Couple, compare, linesOf, live } from "@/lib/trobot/core/couple.js";
import { confOf, count, dollars, FIRST_WAY, oddsOf, rememberWay, small, watchPair, wayOf, WAYS, withMid, type ChosenWay, type PairData } from "@/lib/trobot/pair";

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
type Set = ChosenWay & { days: number; fee: number; atlas: number; polis: number };
const START: Set = { ...FIRST_WAY, days: 365, fee: 0.003, atlas: 10000, polis: 100 };
/** How many four-hour candles pass in a second while the history is played. */
const SPEEDS = [
  { v: 42, label: "неделя в секунду" },
  { v: 180, label: "месяц в секунду" },
  { v: 540, label: "квартал в секунду" },
];
/** The purse as it lay after one candle; more: against holding, as a share. */
type Shot = { t: number; coins: [number, number]; usd: [number, number]; more: number; deals: number; mid: number | null; canal: [number, number] | null };

function saved(): Set {
  try {
    const x = JSON.parse(localStorage.getItem(KEY) ?? "null") as Set | null;
    const way = wayOf(x);
    if (x && way && FEES.includes(x.fee) && PERIODS.some((p) => p.days === x.days) && x.atlas >= 0 && x.polis >= 0 && x.atlas + x.polis > 0) return { ...way, days: x.days, fee: x.fee, atlas: x.atlas, polis: x.polis };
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
  /** Which candle of the run is on the screen; null: today, the end of it. */
  const [head, setHead] = useState<number | null>(null);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(180);
  const asked = useDeferredValue(set);
  useEffect(() => setSet(saved()), []);
  useEffect(() => watchPair(setData, setError), []);

  function change(patch: Partial<Set>) {
    const next = { ...set, ...patch };
    setSet(next);
    setGiven("");
    setHead(null);
    setPlaying(false);
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch {
      /* no memory */
    }
  }

  const candles = data?.candles;
  const knows = data?.knows;
  const odds = useMemo(() => oddsOf(candles ?? []), [candles]);
  const run = useMemo(() => {
    if (!candles || !knows || !(asked.atlas + asked.polis > 0)) return null;
    const conf = confOf(asked);
    const known = withMid(knows, asked.mid);
    const from = Date.now() - asked.days * DAY;
    const w = new Couple();
    const shots: Shot[] = [];
    const deals: Couple["deals"] = [];
    let seen: unknown = null;
    for (let i = 1; i < candles.length; i += 1) {
      if (candles[i].t + 9e5 <= from) continue;
      live(w, candles, i, known, conf);
      if (!w.from) continue;
      const last = w.deals[w.deals.length - 1];
      if (last && last !== seen) {
        seen = last;
        if (last.kind === "buy" || last.kind === "sell") deals.push(last);
      }
      const now = known(candles[i].t + 9e5, 32, i) as { mid: number | null; canal?: (n: number) => [number, number] | null };
      const [P, A] = w.price;
      const hold = w.from.coins[0] * P + w.from.coins[1] * A;
      shots.push({ t: candles[i].t, coins: [...w.coins], usd: [P, A], more: hold > 0 ? (w.coins[0] * P + w.coins[1] * A) / hold : 1, deals: deals.length, mid: now.mid, canal: asked.canal ? (now.canal?.(asked.bars) ?? null) : null });
    }
    if (!w.from || !shots.length) return null;
    return { from: w.from, put: w.dollars, shots, deals, conf, points: candles.filter((x) => x.t >= shots[0].t) };
  }, [candles, knows, asked]);

  const end = run ? run.shots.length - 1 : 0;
  const at = head === null ? end : Math.min(head, end);
  const past = at < end;
  const spot = useRef(0);
  spot.current = at;
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    let last = performance.now();
    let place = spot.current;
    const go = (now: number) => {
      // Sixteen pictures a second are enough for the eye and leave a weak computer some air.
      if (now - last >= 60) {
        place = Math.min(end, place + (speed * Math.min(250, now - last)) / 1000);
        last = now;
        setHead(place >= end ? null : Math.floor(place));
        if (place >= end) return setPlaying(false);
      }
      frame = requestAnimationFrame(go);
    };
    frame = requestAnimationFrame(go);
    return () => cancelAnimationFrame(frame);
  }, [playing, speed, end]);
  const shot = run?.shots[at] ?? null;
  const points = useMemo(() => run?.points.slice(0, at + 1) ?? [], [run, at]);
  const atlas = useMemo(() => points.map((x) => ({ t: x.t, c: x.v })), [points]);
  const polis = useMemo(() => points.map((x) => ({ t: x.t, c: x.v * x.c })), [points]);
  const income = useMemo(() => run?.shots.slice(0, at + 1).map((x) => ({ t: x.t, c: x.more * 100 })) ?? [], [run, at]);
  const table = useMemo(() => {
    if (!candles || !knows || !(asked.atlas + asked.polis > 0)) return [];
    return compare(candles, withMid(knows, asked.mid), Date.now() - asked.days * DAY, confOf({ ...asked, mode: "auto" }))
      .filter((row) => !row.cash)
      .sort((a, b) => b.times - a.times);
    // The way itself does not change the table.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candles, knows, asked.days, asked.fee, asked.atlas, asked.polis, asked.step, asked.shape, asked.least, asked.mid, asked.canal, asked.bars]);

  const way = WAYS.find((item) => item.id === set.mode) ?? WAYS[0];
  // Today is counted at the price of this minute, a day of the past at the price of that day.
  const [P, A] = (past ? null : data?.usd) ?? shot?.usd ?? [0, 0];
  const worth = shot ? shot.coins[0] * P + shot.coins[1] * A : 0;
  const hold = run ? run.from.coins[0] * P + run.from.coins[1] * A : 0;
  const grown = hold > 0 ? (worth / hold - 1) * 100 : 0;
  const deals = run?.deals.slice(0, shot?.deals ?? 0) ?? [];
  const marks = deals.map((deal) => ({ t: deal.t, v: deal.price, color: deal.kind === "buy" ? "#ffffff" : "#ff5a36" }));
  const flat = marks.map(({ t, color }) => ({ t, color }));
  const [low, high] = run && shot ? linesOf(shot.mid, run.conf) : [0, 0];
  const canal = shot?.canal;
  const lines = [
    ...(shot?.mid ? [{ v: shot.mid, color: "#9eb6c4", text: `середина ${count(shot.mid, 1)}` }, { v: high, color: "#ff8a5c", text: `POLIS дорогой ${count(high, 1)}` }, { v: low, color: "#7ad69a", text: `POLIS дешёвый ${count(low, 1)}` }] : []),
    ...(canal ? [{ v: canal[1], color: "#37d3ff", text: `верх канала ${count(canal[1], 1)}` }, { v: canal[0], color: "#37d3ff", text: `низ канала ${count(canal[0], 1)}` }] : []),
  ];
  const day = shot ? new Date(shot.t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "";
  const first = run ? new Date(run.shots[0].t).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }) : "";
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
      <Tuner plain value={set} mid={shot?.mid ?? null} odds={odds} onChange={change} />
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <label className="text-xs text-muted">Учебных ATLAS<input className={field} inputMode="numeric" value={set.atlas || ""} onChange={(e) => change({ atlas: whole(e.target.value) })} /></label>
        <label className="text-xs text-muted">Учебных POLIS<input className={field} inputMode="numeric" value={set.polis || ""} onChange={(e) => change({ polis: whole(e.target.value) })} /></label>
        <label className="text-xs text-muted">С какого дня<select className={field} value={set.days} onChange={(e) => change({ days: Number(e.target.value) })}>{PERIODS.map((p) => <option key={p.days} value={p.days}>{p.label}</option>)}</select></label>
        <label className="text-xs text-muted">Обмен берёт<select className={field} value={set.fee} onChange={(e) => change({ fee: Number(e.target.value) })}>{FEES.map((x) => <option key={x} value={x}>{count(x * 100, x < 0.01 ? 1 : 0)}%</option>)}</select></label>
      </div>
      {!(set.atlas + set.polis > 0) ? <p className="text-sm text-danger">Впиши, сколько учебных ATLAS или POLIS взять.</p> : null}
      {run && shot ? (
        <>
          <div className="flex flex-col gap-2 rounded-lg border border-brass-dim bg-bg p-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h3 className="font-display text-base text-fg">Перемотка</h3>
              <p className="font-mono text-base text-ice" aria-live="off">{past ? day : `сегодня, ${day}`}</p>
            </div>
            <input type="range" className="block h-11 w-full accent-brass" aria-label="День, на который смотрим" aria-valuetext={day} min={0} max={end} step={1} value={at} onChange={(e) => { setPlaying(false); const to = Number(e.target.value); setHead(to >= end ? null : to); }} />
            <div className="flex flex-wrap gap-2">
              <button type="button" className="h-12 min-w-36 rounded-lg border border-brass bg-surface-2 px-4 font-display text-base text-fg" onClick={() => { if (!playing && !past) { spot.current = 0; setHead(0); } setPlaying(!playing); }}>{playing ? "Пауза" : past ? "Дальше" : "С начала"}</button>
              <button type="button" className={chip(false)} disabled={!past && !playing} onClick={() => { setPlaying(false); setHead(null); }}>К сегодня</button>
              {SPEEDS.map((item) => <button key={item.v} type="button" aria-pressed={speed === item.v} className={chip(speed === item.v)} onClick={() => setSpeed(item.v)}>{item.label}</button>)}
            </div>
            <p className="text-xs text-muted">Стратегия начинает {first} и на каждом шаге знает только то, что было раньше. Числа, сделки и линии ниже показаны на день перемотки.</p>
          </div>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-5">
            <Tile name="POLIS" value={count(shot.coins[0])} note={`в начале ${count(run.from.coins[0])}`} />
            <Tile name="ATLAS" value={count(shot.coins[1])} note={`в начале ${count(run.from.coins[1])}`} />
            <Tile name="Против «держать»" value={`${grown > 0.05 ? "+" : ""}${count(grown, 1)}%`} note="монет больше или меньше" tone={grown > 0.05 ? "text-ok" : grown < -0.05 ? "text-danger" : "text-fg"} />
            <Tile name="В долларах" value={dollars(worth)} note={`вложено ${dollars(run.put)}, без обменов было бы ${dollars(hold)}`} />
            <Tile name="Обменов" value={count(deals.length)} note={past ? `к этому дню` : `за ${PERIODS.find((p) => p.days === set.days)?.label ?? ""}`} />
          </div>
          <PairChart
            label="Цена POLIS в ATLAS, линии стратегии и учебные сделки"
            className="h-72 md:h-96"
            store="study"
            points={points}
            now={P > 0 ? P / A : null}
            format={(x) => count(x, 1)}
            marks={marks}
            lines={lines}
          />
          <p className="text-xs text-muted">Белый ромб: взял POLIS. Красный: отдал POLIS. Те же сделки ниже, в цене каждой монеты.</p>
          <div>
            <h3 className="mb-1 font-display text-sm text-fg">Доход стратегии: монет против «держать»</h3>
            <PairChart label="Сколько монет у стратегии против «держать», в процентах" className="h-56 md:h-64" store="income" points={income} now={shot.more * 100} format={(x) => `${count(x, x < 1000 ? 1 : 0)}%`} lines={[{ v: 100, color: "#9eb6c4", text: "держать 100%" }]} />
          </div>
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
            <h3 className="font-display text-sm text-fg">Все стратегии с того же дня до сегодня, с этими же настройками</h3>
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
                rememberWay(set);
                setGiven(`«${way.name}», через ${count(set.step * 100)}%${set.canal ? `, канал ${count(set.canal * 100)}%` : ""} ждёт в Сейфе. Там его можно поставить настоящему Троботу.`);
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
