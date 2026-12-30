import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { PairChart } from "./pair-chart";
import { Tile } from "./study";
import { Tuner } from "./tuner";
import { loadDeskCells } from "@/lib/desk";
import type { DeskCells } from "@/lib/desk-types";
import { runsOf } from "@/lib/trobot/core/couple.js";
import { MINTS } from "@/lib/trobot/core/pair.js";
import { orcaPositions, type OrcaPosition } from "@/lib/trobot/orca";
import { hasPhantom, phantomAddress, signRecord } from "@/lib/trobot/phantom";
import { count, dollars, FIRST_WAY, oddsOf, rememberedWay, sideOf, watchPair, wayName, wayOf, type ChosenWay, type PairData } from "@/lib/trobot/pair";
import { atHome, BOTS, chooseWhere, DESK, Pult, rememberHome, whereNow, type Where, type PlanStep, type PultView, type RobotDeal, type RobotFuel, type RobotView, type Trial } from "@/lib/trobot/pult";

const PLACES = ["home", "cloud"] as const;
const PLACE: Record<Where, string> = { home: "На компьютере", cloud: "На сервере" };
const KIND: Record<string, string> = { in: "ты дал Троботу", test: "вернул для проверки", out: "ты забрал", back: "вернул всё", give: "прислал излишек", close: "закрыт, вернул всё" };
const amount = (cells: DeskCells | null, mint: string) => cells?.cells.reduce((sum, cell) => sum + (cell.mint === mint ? cell.amount : 0), 0) ?? 0;
const short = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
const busyDeal = (deal: RobotDeal | null) => !!deal && ["signing", "sent", "lost"].includes(deal.state);
const when = (t: number) => new Date(t).toLocaleString("ru-RU", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

function savedBot(where: Where): string {
  try {
    return localStorage.getItem(BOTS[where]) ?? "";
  } catch {
    return "";
  }
}

/** Asks for a count that changes nothing: quietly, the keys stay alive. */
type Peek = (deed: string, more?: Record<string, unknown>) => Promise<PultView | null>;
/** From the widest grid to the finest; null: the Trobot decides by the step. */
const TICKETS_KEY = "galia-orca-tickets";
function keptTickets(owner: string): string[] {
  try {
    const kept = JSON.parse(localStorage.getItem(TICKETS_KEY) ?? "null") as { owner?: string; mints?: unknown } | null;
    return kept?.owner === owner && Array.isArray(kept.mints) ? kept.mints.filter((x): x is string => typeof x === "string").slice(0, 40) : [];
  } catch {
    return [];
  }
}
function keepTickets(owner: string, mints: string[]): void {
  try {
    localStorage.setItem(TICKETS_KEY, JSON.stringify({ owner, mints }));
  } catch {
    /* no memory */
  }
}
/** The edges of the positions of the pair, each in its own colour. */
const EDGES = ["#37d3ff", "#ff9d5c", "#9be38a", "#ff8ad0", "#c4b0ff"];
const bordersOf = (positions: OrcaPosition[] | null) =>
  (positions ?? [])
    .filter((p) => p.names.join() === "POLIS,ATLAS")
    .flatMap((p, i) => ([[p.lo, "низ"], [p.hi, "верх"]] as const).map(([v, name]) => ({ v, color: EDGES[i % EDGES.length], text: `позиция ${i + 1}, ${name} ${count(v, 1)}` })));

/** The Safe's first table: the real tokens of this wallet, wherever they lie, and the Trobot that works with them. */
export function TrobotDeal({ owner }: { owner: string }) {
  const [pair, setPair] = useState<PairData | null>(null);
  const [cells, setCells] = useState<DeskCells | null>(null);
  const [positions, setPositions] = useState<OrcaPosition[] | null>(null);
  const [where, setWhere] = useState<Where>("home");
  const [botCells, setBotCells] = useState<Record<Where, DeskCells | null>>({ home: null, cloud: null });
  const [error, setError] = useState("");
  const [view, setView] = useState<PultView | null>(null);
  const [link, setLink] = useState<"none" | "opening" | "allow" | "door" | "on" | "lost" | "asks">("none");
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);
  const [working, setWorking] = useState(false);
  const [home, setHome] = useState(false);
  // Whoever has connected a Trobot of their own before finds the way to it at once.
  useEffect(() => {
    setHome(atHome() || !!savedBot("home") || !!savedBot("cloud"));
    setWhere(whereNow());
  }, []);
  const borders = useMemo(() => bordersOf(positions), [positions]);
  const pult = useRef<Pult | null>(null);
  const was = useRef<RobotView["purse"]>(null);

  useEffect(() => watchPair(setPair, () => undefined), []);

  const readWallet = useCallback(async () => {
    if (!owner) return;
    setError("");
    try {
      const mine = await loadDeskCells({ data: { owner } });
      setCells(mine);
      // Jupiter alone does not name the tickets of Orca: those found last time are asked for again, so the table does not stand empty.
      const tickets = mine.partial ? keptTickets(owner) : [];
      if (mine.partial && !tickets.length) throw new Error("Монеты видны, а позиции Orca сеть сейчас не отдаёт.");
      const found = await orcaPositions(mine.partial ? { ...mine, cells: [...mine.cells, ...tickets.map((mint) => ({ mint, amount: 1, decimals: 0 }))] } : mine);
      setPositions(found);
      if (!mine.partial) keepTickets(owner, found.map((p) => p.mint));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Кошелёк не прочитался");
    }
  }, [owner]);
  useEffect(() => {
    setCells(null);
    setPositions(null);
    void readWallet();
    const clock = window.setInterval(() => {
      if (!document.hidden) void readWallet();
    }, 180_000);
    return () => window.clearInterval(clock);
  }, [readWallet]);

  const peek = useCallback<Peek>(async (deed, more) => {
    try {
      return (await pult.current?.ask(deed, more))?.data ?? null;
    } catch {
      return null;
    }
  }, []);
  const look = useCallback(async () => {
    const remote = pult.current;
    if (!remote?.ready) return;
    // An answer that comes after the owner has turned to the other Trobot is not about this one.
    const at = remote.where;
    try {
      const answer = await remote.ask("look");
      if (remote.where !== at) return;
      if (answer.wait) setLink(answer.wait);
      else if (answer.data) {
        setLink("on");
        setView(answer.data);
      } else setMessage({ text: answer.error ?? "Тробот не ответил", bad: true });
    } catch {
      if (remote.where === at) setLink("lost");
    }
  }, []);
  useEffect(() => {
    const remote = new Pult(() => void look());
    pult.current = remote;
    if (remote.ready) void look();
    const clock = window.setInterval(() => {
      if (document.hidden) return;
      if (remote.waits) setLink("asks");
      else if (remote.ready) void look();
      else setLink((state) => (state === "on" ? "lost" : state));
    }, 4_000);
    return () => {
      window.clearInterval(clock);
      remote.stop();
    };
  }, [look]);

  const robot = view?.robot && !view.robot.broken ? view.robot : null;
  // The Trobot's public address is remembered: his tokens are seen even when his computer is off.
  const live = link === "on";
  const botAddress = robot?.address ?? "";
  useEffect(() => {
    if (botAddress) {
      try {
        localStorage.setItem(BOTS[where], botAddress);
      } catch {
        /* no memory */
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [botAddress]);
  // The one that is not on the screen is counted too: nobody's money is lost from sight.
  useEffect(() => {
    const read = () => {
      for (const place of PLACES) {
        const address = savedBot(place);
        if (!address || document.hidden || (live && place === where)) continue;
        void loadDeskCells({ data: { owner: address } }).then((found) => setBotCells((all) => ({ ...all, [place]: found }))).catch(() => undefined);
      }
    };
    read();
    const clock = window.setInterval(read, 300_000);
    return () => window.clearInterval(clock);
  }, [live, where]);

  const mine = !!owner && !!view?.address && view.address === short(owner);
  const purseOf = (place: Where) => {
    const seen = botCells[place];
    return live && place === where && robot?.purse ? robot.purse : seen ? { POLIS: amount(seen, MINTS.POLIS), ATLAS: amount(seen, MINTS.ATLAS), USDC: 0, sol: seen.sol } : null;
  };
  useEffect(() => {
    const now = robot?.purse;
    const before = was.current;
    if (now && before) {
      const p = now.POLIS - before.POLIS;
      const a = now.ATLAS - before.ATLAS;
      if (Math.abs(p) > 0.5 || Math.abs(a) > 5) {
        const word = (x: number, name: string) => (Math.abs(x) > 0.5 ? `${x > 0 ? "+" : "−"}${count(Math.abs(x))} ${name}` : "");
        setMessage({ text: `${p * a < 0 ? "Обмен прошёл" : p + a > 0 ? "Монеты пришли к Троботу" : "Монеты ушли на твой кошелёк"}: ${[word(p, "POLIS"), word(a, "ATLAS")].filter(Boolean).join(", ")}` });
        void readWallet();
      }
    }
    if (now) was.current = now;
  }, [robot?.purse, readWallet]);

  async function act(deed: string, more: Record<string, unknown>, before: string, after: string): Promise<PultView | null> {
    if (working || !pult.current) return null;
    setWorking(true);
    setMessage({ text: before });
    try {
      const answer = await pult.current.ask(deed, more);
      if (!answer.data) throw new Error(answer.error ?? "Тробот ждёт ответа в своём окне");
      setView(answer.data);
      setMessage({ text: after });
      return answer.data;
    } catch (reason) {
      setMessage({ text: reason instanceof Error ? reason.message : "Не вышло", bad: true });
      return null;
    } finally {
      setWorking(false);
    }
  }

  function choose(place: Where) {
    if (place === where) return;
    chooseWhere(place);
    if (pult.current) pult.current.where = place;
    was.current = null;
    setWhere(place);
    setView(null);
    setLink("none");
    setMessage(null);
    if (pult.current?.ready) void look();
  }
  async function enter() {
    setWorking(true);
    try {
      await pult.current?.enter((text) => setMessage({ text }));
      setMessage({ text: "Вошёл, подключаюсь…" });
    } catch (reason) {
      setMessage({ text: reason instanceof Error ? reason.message : "Не вышло", bad: true });
    } finally {
      setWorking(false);
    }
  }

  const [P, A] = pair?.usd ?? [0, 0];
  const pool = useMemo(() => {
    const sum = { POLIS: 0, ATLAS: 0, usd: 0 };
    for (const p of positions ?? []) {
      p.mints.forEach((mint, k) => {
        const all = p.have[k] + (p.fee?.[k] ?? 0);
        if (mint === MINTS.POLIS) sum.POLIS += all;
        if (mint === MINTS.ATLAS) sum.ATLAS += all;
      });
      sum.usd += (p.worth ?? 0) + (p.feeWorth ?? 0);
    }
    return sum;
  }, [positions]);
  const wallet = { POLIS: amount(cells, MINTS.POLIS), ATLAS: amount(cells, MINTS.ATLAS) };
  const usdOf = (p: number, a: number) => p * P + a * A;
  const rows = [
    { name: "На кошельке", known: !!cells, POLIS: wallet.POLIS, ATLAS: wallet.ATLAS, usd: usdOf(wallet.POLIS, wallet.ATLAS) },
    { name: "В Orca", known: !!positions, POLIS: pool.POLIS, ATLAS: pool.ATLAS, usd: pool.usd },
    ...PLACES.filter((place) => place === "home" || !!purseOf(place)).map((place) => {
      const p = purseOf(place);
      return { name: place === "home" ? "У Тробота на компьютере" : "У Тробота на сервере", known: !!p, POLIS: p?.POLIS ?? 0, ATLAS: p?.ATLAS ?? 0, usd: usdOf(p?.POLIS ?? 0, p?.ATLAS ?? 0) + (p?.USDC ?? 0) };
    }),
  ];
  const total = rows.reduce((sum, row) => ({ POLIS: sum.POLIS + row.POLIS, ATLAS: sum.ATLAS + row.ATLAS, usd: sum.usd + row.usd }), { POLIS: 0, ATLAS: 0, usd: 0 });

  return (
    <section aria-labelledby="trobot-deal" className="flex flex-col gap-4 rounded-xl border border-brass-dim bg-surface p-3 md:p-4">
      <h2 id="trobot-deal" className="font-display text-lg text-fg">Моя сделка · ATLAS и POLIS</h2>
      {owner ? (
        <>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Tile name="Всего POLIS" value={positions ? count(total.POLIS) : "…"} />
            <Tile name="Всего ATLAS" value={positions ? count(total.ATLAS) : "…"} />
            <Tile name="В долларах" value={positions && P ? dollars(total.usd) : "…"} note="по цене этой минуты" />
            <Tile name="SOL на комиссии" value={cells ? count(cells.sol, 4) : "…"} note={cells && pair?.sol ? dollars(cells.sol * pair.sol) : undefined} />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="text-left text-muted"><tr><th className="py-1 font-medium">Где лежит</th><th className="py-1 text-right font-medium">POLIS</th><th className="py-1 text-right font-medium">ATLAS</th><th className="py-1 text-right font-medium">Доллары</th></tr></thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.name} className="border-t border-line font-mono">
                    <td className="py-2 font-sans text-fg">{row.name}</td>
                    <td className="py-2 text-right">{row.known ? count(row.POLIS) : "—"}</td>
                    <td className="py-2 text-right">{row.known ? count(row.ATLAS) : "—"}</td>
                    <td className="py-2 text-right text-muted">{row.known && P ? dollars(row.usd) : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {error ? <p className="text-sm text-danger">{error} <button type="button" className="h-11 underline" onClick={() => void readWallet()}>Повторить</button></p> : null}
        </>
      ) : (
        <p className="text-sm text-muted">Вставь выше адрес кошелька или нажми Phantom: здесь появятся его монеты и позиции Orca.</p>
      )}

      <div className="flex flex-col gap-3 rounded-lg border border-line bg-bg p-3">
        {home ? (
          <div role="group" aria-label="Который Тробот" className="flex flex-wrap items-center gap-2">
            {PLACES.map((place) => (
              <button key={place} type="button" aria-pressed={where === place} disabled={working} onClick={() => choose(place)} className={`h-11 rounded-lg border px-4 font-display text-sm text-fg disabled:opacity-50 ${where === place ? "border-brass bg-surface-2" : "border-line bg-surface"}`}>{PLACE[place]}</button>
            ))}
            <p className="min-w-0 flex-1 basis-64 text-sm text-muted">{where === "home" ? "Этот Тробот живёт на твоём компьютере: без света он стоит." : `Этот Тробот живёт на сервере и торгует сам: компьютер и свет ему не нужны.${live && robot && !((robot.worth ?? 0) > 0.4) ? " Он ещё пустой. Переезд: на компьютере «Забрать всё», здесь «Пополнить», потом «Старт»." : ""}`}</p>
          </div>
        ) : null}
        {robot && live ? (
          <RobotPanel robot={robot} view={view} pair={pair} working={working} mine={mine} act={act} peek={peek} say={setMessage} />
        ) : !home ? (
          <div className="flex flex-wrap items-center gap-3">
            <a href={DESK} className="inline-flex h-12 items-center rounded-lg border border-brass bg-surface-2 px-4 font-display text-base text-fg">
              Учебный Тробот на сайте
            </a>
            <p className="min-w-0 flex-1 text-sm text-muted">Деньги игрушечные, цены настоящие. Ставить ничего не нужно.</p>
            <button
              type="button"
              className="h-11 text-sm text-brass underline"
              onClick={() => {
                rememberHome();
                setHome(true);
              }}
            >
              У меня свой Тробот с настоящими монетами
            </button>
          </div>
        ) : where === "cloud" ? (
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" disabled={working} onClick={() => void enter()} className="h-12 rounded-lg border border-brass bg-surface-2 px-4 font-display text-base text-fg disabled:opacity-50">Войти подписью в Phantom</button>
            <p className="min-w-0 flex-1 text-sm text-muted">{link === "lost" ? "Сервер просыпается, это до минуты. Сейф подключится сам." : "Подпись ничего не переводит и ничего не стоит: она показывает, что кошелёк твой. Вернуть монеты этот Тробот может только на твой адрес."}</p>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => {
                setMessage(null);
                setLink(pult.current?.open() ? "opening" : "none");
                if (!pult.current) return;
                window.setTimeout(() => setLink((state) => (state === "opening" ? "lost" : state)), 9_000);
              }}
              className="h-12 rounded-lg border border-brass bg-surface-2 px-4 font-display text-base text-fg"
            >
              Подключить моего Тробота
            </button>
            <p className="min-w-0 flex-1 text-sm text-muted">
              {link === "asks" ? "Браузер спрашивает вверху, слева: можно ли сайту обращаться к программам на этом компьютере. Нажми «Разрешить», он спросит один раз." : link === "allow" ? "Нажми «Пустить» в окне Тробота." : link === "door" ? "Войди в кабинет в окне Тробота." : link === "opening" ? "Открываю окно Тробота на этом компьютере…" : link === "lost" ? "Тробот не отвечает. Проверь, что TroBot запущен на этом компьютере, и нажми ещё раз." : "Настоящий Тробот работает на твоём компьютере, и ключ его кошелька остаётся там. Отсюда им управляют."}
              {!live && view && !robot ? " Кошелёк Тробота сначала создаётся в его кабинете." : ""}
            </p>
            <a href={DESK} className="inline-flex h-11 items-center text-sm text-muted underline">Учебный пульт на сайте, это другой робот</a>
          </div>
        )}
        {message ? <p role="status" className={`text-sm ${message.bad ? "text-danger" : "text-ok"}`}>{message.text}</p> : null}
        {/* Far from the way in, and it stops nothing (the owner, 30.12.2026: "why is it where the entrance is, and not the exit?"). */}
        {robot && live ? (
          <p className="border-t border-line pt-2 text-xs text-muted">
            <button
              type="button"
              className="h-11 text-muted underline"
              onClick={() => {
                pult.current?.close();
                setView(null);
                setLink("none");
                setMessage({ text: "Робот спрятан из Сейфа и работает дальше. Показать снова: «Подключить моего Тробота»." });
              }}
            >
              Спрятать робота из Сейфа
            </button>{" "}
            Робот не остановится, монеты останутся на месте.
          </p>
        ) : null}
      </div>

      {owner && positions ? (
        <div>
          <h3 className="mb-2 font-display text-base text-fg">Позиции в Orca</h3>
          {borders.length && pair?.candles.length ? <div className="mb-3"><PairChart label="Цена POLIS в ATLAS и границы позиций Orca" className="h-72 md:h-80" store="orca" start="1d" volumes={view?.volumes} points={pair.candles} now={pair.usd ? pair.usd[0] / pair.usd[1] : null} format={(x) => count(x, 1)} lines={borders} /></div> : null}
          {positions.length ? (
            <div className="grid gap-3 md:grid-cols-2">{positions.map((p) => <PositionCard key={p.mint} p={p} />)}</div>
          ) : (
            <p className="text-sm text-muted">У этого кошелька позиций в Orca нет.</p>
          )}
        </div>
      ) : owner && !error ? <p className="text-sm text-muted">Читаю позиции Orca…</p> : null}
    </section>
  );
}

function PositionCard({ p }: { p: OrcaPosition }) {
  const digits = p.price >= 10 ? 1 : p.price >= 0.1 ? 3 : 6;
  const place = Math.min(100, Math.max(0, (Math.log(p.price / p.lo) / Math.log(p.hi / p.lo)) * 100));
  return (
    <article className="rounded-lg border border-line bg-bg p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="font-display text-base text-fg">{p.names[0]} / {p.names[1]} <span className="text-sm text-muted">{count(p.rate, 2)}%</span></p>
        <p className={`text-sm ${p.works ? "text-ok" : "text-danger"}`}>{p.works ? "работает" : "вне коридора"}</p>
      </div>
      <p className="mt-1 font-mono text-lg text-fg">{dollars(p.worth)}</p>
      <p className="font-mono text-sm text-muted">{count(p.have[0], p.have[0] < 10 ? 2 : 0)} {p.names[0]} + {count(p.have[1], p.have[1] < 10 ? 2 : 0)} {p.names[1]}</p>
      <div className="relative mt-3 h-2 rounded bg-surface-2"><span className={`absolute -top-1 h-4 w-1 rounded ${p.works ? "bg-ok" : "bg-danger"}`} style={{ left: `calc(${place}% - 2px)` }} /></div>
      <p className="mt-1 flex justify-between font-mono text-xs text-muted"><span>{count(p.lo, digits)}</span><span className="text-fg">{count(p.price, digits)}</span><span>{count(p.hi, digits)}</span></p>
      <p className="mt-2 text-sm text-ice">
        Урожай: {p.fee ? `${count(p.fee[0], 2)} ${p.names[0]} + ${count(p.fee[1], 2)} ${p.names[1]} (${dollars(p.feeWorth)})` : "не виден"}
        <span className="block text-muted">За неделю, если пул торгует как сейчас: {dollars(p.week)}</span>
      </p>
      <a className="mt-1 inline-flex h-11 items-center text-sm text-brass underline" href={`https://www.orca.so/portfolio?tokenMint=${p.mint}`} target="_blank" rel="noreferrer">Снять или добавить в Orca</a>
    </article>
  );
}

type Act = (deed: string, more: Record<string, unknown>, before: string, after: string) => Promise<PultView | null>;

function doing(r: RobotView): [string, string] {
  if (!r.address) return ["Кошелька ещё нет", "Создай его в кабинете Тробота."];
  if (r.back) return ["Отправляет монеты тебе", "Ждёт, когда сеть покажет их на твоём кошельке."];
  if (r.order && busyDeal(r.order)) return ["Меняет прямо сейчас", `Отдаёт ${count(r.order.give)} ${r.order.from}, ждёт около ${count(r.order.get)} ${r.order.to}.`];
  if (r.purse && !((r.worth ?? 0) > 0.05)) return ["Пустой", "Дай ему монеты ниже."];
  if (!r.on) return ["Стоит", "Монеты лежат у него, но он не торгует. Нажми «Старт»."];
  const ago = Math.max(0, Math.round((Date.now() - r.looked) / 1000));
  return ["Работает", `${r.note && !/лежат как надо/.test(r.note) ? r.note : "Монеты разложены как надо, ждёт своей цены"}. Смотрел рынок ${ago < 90 ? `${ago} с` : `${Math.round(ago / 60)} мин`} назад.`];
}

/** The SOL that pays for the net: how much is left, the signal and the button, the same as on the desk of the Trobot. */
function Fuel({ fuel, robot, working, act, send }: { fuel: RobotFuel; robot: RobotView; working: boolean; act: Act; send: () => void }) {
  const [want, setWant] = useState<string | null>(null);
  const own = fuel.state === "dead";
  const bad = own || (fuel.state === "low" && (!fuel.auto || !!fuel.note));
  const auto = !fuel.auto ? "Сам не пополняю: ты это выключил." : robot.on ? "Когда станет мало, пополню сам из POLIS или ATLAS." : "Пополню сам, когда ты нажмёшь «Старт».";
  const keep = () => {
    const x = Number((want ?? "").replace(",", "."));
    if (want !== null && x !== fuel.hold) void act("robot-fuel-set", { want: x }, "Записываю…", "Записал");
    setWant(null);
  };
  return (
    <div className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border p-3 ${bad ? "border-danger" : "border-line"} bg-surface`}>
      <p role="status" className="min-w-0 flex-1 basis-72 text-sm text-fg">
        {robot.crowded ? "Сеть сейчас перегружена, обмены ждут, монеты на месте. " : ""}SOL на комиссии: {count(fuel.have, 4)}{fuel.usd ? ` (${dollars(fuel.have * fuel.usd)})` : ""}, хватит примерно на {count(fuel.left)} обменов. {fuel.note ? `${fuel.note}.` : auto}
      </p>
      <button type="button" className="h-11 rounded-lg border border-line bg-surface-2 px-4 font-display text-sm text-fg disabled:opacity-50" disabled={working || robot.back || (!own && fuel.want - fuel.have < 0.0002)} onClick={() => (own ? send() : void act("robot-fuel", {}, "Меняю немного монет на SOL…", "Отправлено, жду, когда сеть покажет SOL"))}>{own ? "Прислать 0,004 SOL из Phantom" : "Пополнить SOL"}</button>
      <label className="flex min-h-11 items-center gap-2 text-sm text-fg"><input type="checkbox" className="size-5" checked={fuel.auto} disabled={working} onChange={(e) => void act("robot-fuel-set", { auto: e.target.checked }, "Записываю…", e.target.checked ? "Буду пополнять SOL сам" : "Сам пополнять не буду")} />Пополнять SOL самому</label>
      <label className="flex items-center gap-2 text-sm text-fg">Держать SOL<input className="h-11 w-24 rounded-lg border border-line bg-surface-2 px-3 font-mono text-base text-fg" inputMode="decimal" value={want ?? String(fuel.hold).replace(".", ",")} onChange={(e) => setWant(e.target.value)} onBlur={keep} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} /></label>
    </div>
  );
}

function RobotPanel({ robot, view, pair, working, mine, act, peek, say }: { robot: RobotView; view: PultView | null; pair: PairData | null; working: boolean; mine: boolean; act: Act; peek: Peek; say: (m: { text: string; bad?: boolean }) => void }) {
  const config = view?.cabinet?.config ?? null;
  const [way, setWay] = useState<ChosenWay | null>(null);
  const [give, setGive] = useState({ POLIS: "", ATLAS: "" });
  const [take, setTake] = useState({ POLIS: "", ATLAS: "" });
  const [sure, setSure] = useState(false);
  // What is brought from the Market knows nothing of the extra part: that stays as it stands at the Trobot.
  useEffect(() => {
    const brought = rememberedWay();
    setWay(brought && { ...brought, ...sideOf(config) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!sure) return;
    const clock = window.setTimeout(() => setSure(false), 8_000);
    return () => window.clearTimeout(clock);
  }, [sure]);
  const [trial, setTrial] = useState<Trial | null>(null);
  const [told, setTold] = useState("");
  const stands = useMemo(() => wayOf(config && { shape: "edge", ...config }), [config]);
  const picked = way ?? stands ?? FIRST_WAY;
  const changed = !stands || JSON.stringify(stands) !== JSON.stringify(wayOf(picked));
  const odds = useMemo(() => oddsOf(pair?.candles ?? []), [pair?.candles]);
  const [title, text] = doing(robot);
  const purse = robot.purse;
  const [P, A] = pair?.usd ?? [0, 0];
  const unit = Math.sqrt(P * A);
  const put = unit ? (robot.given[0] * P + robot.given[1] * A + robot.given[2]) / unit : 0;
  const grown = put > 0 && purse ? ((purse.POLIS * P + purse.ATLAS * A + purse.USDC) / unit / put - 1) * 100 : 0;
  const free = { POLIS: Math.max(0, Math.floor((view?.purse?.POLIS ?? 0) - (view?.stay.POLIS ?? 10))), ATLAS: Math.max(0, Math.floor((view?.purse?.ATLAS ?? 0) - (view?.stay.ATLAS ?? 100))) };
  const his = { POLIS: Math.floor(purse?.POLIS ?? 0), ATLAS: Math.floor(purse?.ATLAS ?? 0) };
  const whole = (value: string) => Math.max(0, Math.floor(Number(value.replace(/\s/g, "").replace(",", ".")) || 0));
  const points = pair?.candles ?? [];
  const mid = useMemo(() => (pair ? (runsOf(pair.knows, Date.now()).lines?.mid ?? null) : null), [pair]);
  const plan = trial ?? robot.plan;
  const will = trial ? "примерка: отдаст" : "здесь отдаст";
  const center = picked.mid ?? mid;
  const canal = trial ? null : robot.told?.canal;
  const lines = [canal ? { v: canal.high, color: "#37d3ff", text: `верх канала ${count(canal.high, 1)}` } : null, canal ? { v: canal.low, color: "#37d3ff", text: `низ канала ${count(canal.low, 1)}` } : null, center ? { v: center, color: "#9eb6c4", text: `середина ${count(center, 1)}` } : null, plan?.up ? { v: plan.up.ratio, color: "#ff8a5c", text: `${will} ${plan.up.from} (${count(plan.up.ratio, 1)})` } : null, plan?.down ? { v: plan.down.ratio, color: "#7ad69a", text: `${will} ${plan.down.from} (${count(plan.down.ratio, 1)})` } : null].filter((x) => x !== null);
  const done = robot.list.filter((deal) => deal.state === "done");
  const came = robot.moves.filter((move) => move.kind === "in").at(-1);
  const marks = [...(came ? [{ t: came.t, color: "#37d3ff", text: "монеты у Тробота" }] : []), ...done.map((deal) => ({ t: deal.t, color: deal.from === "POLIS" ? "#ff5a36" : "#ffffff", text: `${count(deal.gave)} ${deal.from} → ${deal.to}` }))];
  const both = (move: { POLIS: number; ATLAS: number; USDC: number }) => (["POLIS", "ATLAS", "USDC"] as const).filter((name) => Math.abs(move[name]) > 0.005).map((name) => `${count(Math.abs(move[name]))} ${name}`).join(" + ");
  const journal = [
    ...robot.moves.map((move) => ({ t: move.t, text: `${KIND[move.kind] ?? move.kind}: ${both(move)}` })),
    ...robot.list.map((deal) => ({ t: deal.t, text: deal.state === "done" ? `обменял ${count(deal.gave)} ${deal.from} на ${count(deal.got)} ${deal.to}` : `обмен ${count(deal.give)} ${deal.from} не прошёл, монеты на месте` })),
    ...(robot.since ? [{ t: robot.since, text: "старт, начал работать" }] : []),
  ].sort((a, b) => b.t - a.t).slice(0, 12);
  const key = "h-11 rounded-lg border border-line bg-surface-2 px-4 font-display text-sm text-fg disabled:opacity-50";
  const field = "mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 font-mono text-base text-fg";

  /** While a slider moves the Trobot counts what it would be, and changes nothing. */
  const wish = JSON.stringify(picked);
  const known = !!config;
  useEffect(() => {
    if (!changed || !known) {
      setTrial(null);
      setTold("");
      return;
    }
    let old = false;
    const clock = window.setTimeout(() => {
      void peek("cabinet-try", JSON.parse(wish) as Record<string, unknown>).then((data) => {
        if (old) return;
        const t = data?.trial;
        setTrial(t ?? null);
        const year = (x: Trial["year"]) => (x ? `монет ${x.times >= 1 ? "+" : "−"}${count(Math.abs(x.times - 1) * 100)}% при обменах: ${count(x.swaps)}` : "нет счёта");
        const at = (x: PlanStep) => (x ? `на ${count(x.ratio, 1)} отдаст ${count(x.amount)} ${x.from}` : "обмена не будет");
        setTold(t ? `Примерка. Вверх: ${at(t.up)}. Вниз: ${at(t.down)}. Прошлый год с этим: ${year(t.year)}. С тем, что стоит сейчас: ${year(t.was)}. Прошлое не обещает будущего.` : "Тробот на компьютере старый и примерять не умеет: его надо перезапустить.");
      });
    }, 250);
    return () => {
      old = true;
      window.clearTimeout(clock);
    };
  }, [wish, changed, known, peek]);
  async function findBest() {
    setTold("Перебираю настройки на прошлом годе…");
    const best = (await peek("cabinet-best"))?.best?.config;
    if (!best) return setTold("Не подобрал: Тробота на компьютере надо перезапустить.");
    setWay(wayOf(best));
  }
  async function fund(sol = 0) {
    let polis = Math.min(free.POLIS, whole(give.POLIS));
    let atlas = Math.min(free.ATLAS, whole(give.ATLAS));
    if (sol) polis = atlas = 0;
    else if (!polis && !atlas) ({ POLIS: polis, ATLAS: atlas } = free);
    if (!sol) setGive({ POLIS: String(polis || ""), ATLAS: String(atlas || "") });
    if (!hasPhantom()) return say({ text: "Phantom в этом браузере не виден. Открой сайт там, где он стоит", bad: true });
    try {
      if (view?.address !== short(await phantomAddress())) return say({ text: `В Phantom открыт другой кошелёк. Нужен ${view?.address ?? "тот, что в кабинете"}`, bad: true });
    } catch (reason) {
      return say({ text: reason instanceof Error ? reason.message : "Phantom не открылся", bad: true });
    }
    const ready = await act("robot-fund", { sums: sol ? { polis, atlas, sol } : { polis, atlas } }, "Готовлю и репетирую в сети…", `Окно Phantom: отдаёшь ${sol ? `${count(sol, 3)} SOL на комиссии` : `${count(polis)} POLIS и ${count(atlas)} ATLAS`} Троботу. Подпиши`);
    if (!ready?.tx) return;
    try {
      const signature = await signRecord(ready.tx);
      if (await act("robot-funded", { signature }, "Подписано, жду сеть…", "Подписано. Монеты появятся у Тробота через несколько секунд")) setGive({ POLIS: "", ATLAS: "" });
    } catch (reason) {
      say({ text: `Не подписано: ${reason instanceof Error ? reason.message : "Phantom отказал"}`, bad: true });
    }
  }
  async function out() {
    const polis = Math.min(his.POLIS, whole(take.POLIS));
    const atlas = Math.min(his.ATLAS, whole(take.ATLAS));
    if (!polis && !atlas) return say({ text: "Впиши, сколько забрать, или нажми «Забрать всё»", bad: true });
    if (await act("robot-out", { sums: { polis, atlas } }, "Отправляю на твой кошелёк…", "Отправлено, жду, когда сеть покажет монеты у тебя")) setTake({ POLIS: "", ATLAS: "" });
  }

  return (
    <>
      <div className="flex flex-wrap items-center gap-3">
        <span aria-hidden className={`size-4 rounded-full ${robot.on ? "animate-pulse bg-ok" : "bg-faint"}`} />
        <div className="min-w-0 flex-1 basis-56">
          <p className="font-display text-xl text-fg">Тробот: {title.toLowerCase()}</p>
          <p className="text-sm text-muted">{text}</p>
        </div>
        <button type="button" disabled={working || robot.back} onClick={() => void (robot.on ? act("robot-stop", {}, "Останавливаю…", "Стоит. Монеты лежат у него") : act("robot-start", {}, "Запускаю…", "Запущен"))} className={`h-12 min-w-32 rounded-lg border px-5 font-display text-base text-fg disabled:opacity-50 ${robot.on ? "border-danger" : "border-ok"} bg-surface-2`}>
          {robot.on ? "Стоп" : "Старт"}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
        <Tile name="POLIS у Тробота" value={count(purse?.POLIS)} note={`внесено ${count(robot.given[0])}`} />
        <Tile name="ATLAS у Тробота" value={count(purse?.ATLAS)} note={`внесено ${count(robot.given[1])}`} />
        <Tile name="Прибавилось монет" value={`${grown > 0.005 ? "+" : ""}${count(Math.abs(grown) < 0.005 ? 0 : grown, 2)}%`} note={robot.count ? `обменов ${robot.count}` : "обменов ещё не было"} tone={grown > 0.005 ? "text-ok" : grown < -0.005 ? "text-danger" : "text-fg"} />
        <Tile name="Стратегия" value={wayName(config?.mode)} note={config ? `шаг ${count(config.step * 100)}%` : "ещё не выбрана"} />
      </div>
      {robot.fuel ? <Fuel fuel={robot.fuel} robot={robot} working={working} act={act} send={() => void fund(0.004)} /> : null}
      {points.length ? <PairChart label="Цена POLIS в ATLAS, линии и сделки Тробота" className="h-80 md:h-96" store="pair" start="4h" volumes={view?.volumes} points={points} now={P ? P / A : null} format={(x) => count(x, 1)} lines={lines} marks={marks} /> : null}
      <div className="grid gap-2 md:grid-cols-2">
        {([["Если POLIS подорожает", robot.plan?.up], ["Если POLIS подешевеет", robot.plan?.down]] as const).map(([name, step]) => (
          <Tile key={name} name={name} value={step ? `до ${count(step.ratio, 1)} ATLAS` : "менять не будет"} note={step ? `отдаст ${count(step.amount)} ${step.from}, возьмёт ${step.to}` : undefined} />
        ))}
      </div>
      <Tuner side value={picked} mid={mid} odds={odds} onChange={setWay} note={way && changed ? " (принесена с Рынка или изменена)" : undefined}>
        <div className="flex flex-wrap gap-2 md:col-span-2">
          <button type="button" className={key} disabled={working} onClick={() => void findBest()}>Подбери сам</button>
          <button type="button" className={key} disabled={working || !changed} onClick={() => setWay(null)}>Как сейчас</button>
          <button type="button" className={`${key} border-brass`} disabled={working || !changed} onClick={() => void act("cabinet-way", picked, "Ставлю…", `Стоит «${wayName(picked.mode)}», через ${count(picked.step * 100)}%`).then((done) => {
            if (!done) return;
            if (picked.canal && done.cabinet?.config?.canal !== picked.canal) return say({ text: "Троботу на компьютере нужна версия 1.5: перезапусти TroBot. Канал он пока не знает, остальное поставлено", bad: true });
            setWay(null);
          })}>Поставить</button>
        </div>
      </Tuner>
      {told ? <p role="status" className="text-sm text-muted">{told}</p> : null}
      <div className="grid gap-4 md:grid-cols-2">
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void fund(); }}>
          <p className="text-sm text-fg">Дать Троботу <span className="text-muted">можно до {count(free.POLIS)} POLIS и {count(free.ATLAS)} ATLAS</span></p>
          <p className="text-sm text-muted">На кошельке {count(view?.purse?.POLIS)} POLIS и {count(view?.purse?.ATLAS)} ATLAS, из них {count(view?.stay.POLIS ?? 10)} и {count(view?.stay.ATLAS ?? 100)} всегда остаются. Больше монет лежит в Orca: их сначала снимают там.</p>
          <div className="flex gap-2">
            <label className="flex-1 text-xs text-muted">POLIS<input className={field} inputMode="numeric" value={give.POLIS} onChange={(e) => setGive({ ...give, POLIS: e.target.value })} /></label>
            <label className="flex-1 text-xs text-muted">ATLAS<input className={field} inputMode="numeric" value={give.ATLAS} onChange={(e) => setGive({ ...give, ATLAS: e.target.value })} /></label>
          </div>
          <button className={key} disabled={working || !(free.POLIS + free.ATLAS > 0)}>Пополнить, подпись в Phantom</button>
        </form>
        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); void out(); }}>
          <p className="text-sm text-fg">Забрать на свой кошелёк <span className="text-muted">у него {count(his.POLIS)} POLIS и {count(his.ATLAS)} ATLAS</span></p>
          <div className="flex gap-2">
            <label className="flex-1 text-xs text-muted">POLIS<input className={field} inputMode="numeric" value={take.POLIS} onChange={(e) => setTake({ ...take, POLIS: e.target.value })} /></label>
            <label className="flex-1 text-xs text-muted">ATLAS<input className={field} inputMode="numeric" value={take.ATLAS} onChange={(e) => setTake({ ...take, ATLAS: e.target.value })} /></label>
          </div>
          <div className="flex gap-2">
            <button className={`${key} flex-1`} disabled={working || robot.back}>Забрать</button>
            <button type="button" className={`${key} flex-1`} disabled={working || robot.back} onClick={() => { if (!sure) return setSure(true); setSure(false); void act("robot-back", {}, "Возвращаю всё…", "Отправлено, жду сеть"); }}>{sure ? "Точно всё? Ещё раз" : "Забрать всё"}</button>
          </div>
        </form>
      </div>
      {!mine ? <p className="text-xs text-muted">Тробот возвращает монеты только на кошелёк {view?.address ?? "из кабинета"}.</p> : null}
      <div>
        <h3 className="font-display text-sm text-fg">Что происходило</h3>
        {journal.length ? journal.map((row) => <p key={`${row.t}-${row.text}`} className="mt-1 flex gap-3 text-sm text-muted"><span className="shrink-0 font-mono">{when(row.t)}</span><span className="text-fg">{row.text}</span></p>) : <p className="mt-1 text-sm text-muted">Пока ничего.</p>}
      </div>
    </>
  );
}
