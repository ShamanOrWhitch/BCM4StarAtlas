import { itemThumb } from "@/lib/item-thumb";
import { keepMarket, keptMarket } from "@/lib/market-cache";
import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { SageShipPanel } from "@/components/sage-ship-panel";
import { AppChrome } from "@/components/app-chrome";
import { loadMarket, scanDeskWallet } from "@/lib/desk";
import type { BookLevel, MarketShip } from "@/lib/desk-types";
import { fmtUsd, marketHref, usdFromBooks } from "@/lib/market-price";
import { addToFleet, assignSeat, dropHull, loadFleets, saveFleets, type SavedFleet } from "@/lib/fleets";
import { walletCrew } from "@/lib/wallet-crew";
import { displayName, type Crew } from "@/data/crew";
import { CrewPortrait } from "@/components/crew/portrait";
import { rememberWalletScan } from "@/lib/wallet-cache";

export const Route = createFileRoute("/ships")({ component: ShipsPage });

// Owner 03.12.2026: "хотелось бы видеть все корабли" — "all" lists every ship of the catalogue, by class.
const CLASSES = ["all", "xx-small", "x-small", "small", "medium", "large", "capital", "commander", "titan"] as const;
const CLASS_ORDER: string[] = CLASSES.slice(1);

const CLASS_LABEL: Record<string, string> = {
  all: "Все",
  "xx-small": "XX-Small",
  "x-small": "X-Small",
  small: "Small",
  medium: "Medium",
  large: "Large",
  capital: "Capital",
  commander: "Commander",
  titan: "Titan",
};

const RARITY_COLOR: Record<string, string> = {
  anomaly: "text-[#e85cff]",
  legendary: "text-[#e2b657]",
  epic: "text-[#a06bff]",
  rare: "text-[#4c8dff]",
  uncommon: "text-[#3dba7a]",
  common: "text-[#9aa3ad]",
};

function money(n: number | null, digits: number) {
  if (n == null) return "—";
  return n.toLocaleString("ru-RU", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function ShipsPage() {
  const [ships, setShips] = useState<MarketShip[]>([]);
  const [held, setHeld] = useState<Record<string, number>>({});
  const [crew, setCrew] = useState<Crew[]>([]);
  const [klass, setKlass] = useState<string>("all");
  const [open, setOpen] = useState<string | null>(null);
  const [fleets, setFleets] = useState<SavedFleet[]>([]);
  const [tab, setTab] = useState("market");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [attempt, setAttempt] = useState(0);
  const [atlasUsd, setAtlasUsd] = useState<number | null>(null);

  // Galaxy catalogue: the Render server may be waking up. Keep "loading" until
  // ships arrive, retry an empty answer a few times, then offer a manual retry.
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");
    // The ships of the last visit stand at once, the fresh picture replaces them.
    const kept = keptMarket();
    if (kept?.marketShips.length) setShips((now) => (now.length ? now : kept.marketShips));
    const load = async () => {
      for (let tryNo = 0; tryNo < 4 && !cancelled; tryNo += 1) {
        try {
          const snap = await loadMarket();
          if (cancelled) return;
          setAtlasUsd(snap.pairQuotes?.atlasUsdc ?? snap.atlas?.usd ?? null);
          if (snap.marketShips?.length) {
            keepMarket(snap);
            setShips(snap.marketShips);
            const priced = snap.marketShips.some(
              (ship) => (ship.usdcAsks[0]?.price ?? 0) > 0 || (ship.atlasAsks[0]?.price ?? 0) > 0,
            );
            if (priced) {
              setLoading(false);
              return;
            }
          }
        } catch (err: unknown) {
          if (cancelled) return;
          setError(err instanceof Error ? err.message : "Каталог не открылся");
        }
        await new Promise((resolve) => setTimeout(resolve, 2500 * (tryNo + 1)));
      }
      if (!cancelled) {
        setLoading(false);
        setError((current) => current || "Каталог Galaxy пока не ответил");
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [attempt]);

  useEffect(() => {
    setFleets(loadFleets());
    const owner = localStorage.getItem("galia-owner");
    if (!owner) return;
    void scanDeskWallet({ data: { owner } })
      .then((scan) => {
        rememberWalletScan(scan);
        const counts: Record<string, number> = {};
        for (const item of scan.items) {
          if (item.kind === "ship") counts[item.mint] = (counts[item.mint] ?? 0) + item.amount;
        }
        setHeld(counts);
        setCrew(walletCrew(scan.items));
      })
      .catch(() => undefined);
  }, []);

  const visible = useMemo(() => (klass === "all"
    ? ships.slice().sort((a, b) => CLASS_ORDER.indexOf(a.className) - CLASS_ORDER.indexOf(b.className) || a.name.localeCompare(b.name))
    : ships.filter((ship) => ship.className === klass)), [ships, klass]);
  const picked = ships.find((ship) => ship.mint === open) ?? null;
  const fleet = fleets.find((row) => row.id === tab) ?? null;

  return (
    <AppChrome current="ships" kicker="play.staratlas.com/market · корабли" title="Флот">
      <div className="flex h-full min-h-0 flex-col">
        <div className="flex shrink-0 items-center gap-2 overflow-x-auto border-b border-line px-3 py-2">
          <Tab on={tab === "market"} onClick={() => setTab("market")} label="Рынок" />
          {fleets.map((row) => (
            <Tab key={row.id} on={tab === row.id} onClick={() => setTab(row.id)} label={row.name} />
          ))}
          <a
            href="https://play.staratlas.com/market/?category=ship"
            target="_blank"
            rel="noreferrer"
            className="ml-auto flex h-11 shrink-0 items-center rounded-lg border border-brass-dim px-3 font-display text-sm"
          >
            Биржа
          </a>
        </div>
        {error ? <p className="px-4 py-2 text-sm text-danger">{error}</p> : null}
        {tab === "market" ? (
          <div className="flex min-h-0 flex-1">
            <div className={`${picked ? "hidden md:flex" : "flex"} min-h-0 w-full flex-col md:w-[22rem] md:shrink-0 md:border-r md:border-line`}>
              <div className="flex gap-2 overflow-x-auto border-b border-line px-3 py-2">
                {CLASSES.map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setKlass(item);
                      setOpen(null);
                    }}
                    className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${klass === item ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"}`}
                  >
                    {CLASS_LABEL[item]}
                  </button>
                ))}
              </div>
              <ul className="min-h-0 flex-1 overflow-y-auto">
                {visible.map((ship) => {
                  const price = usdFromBooks(ship, atlasUsd);
                  return (
                  <li key={ship.mint} className="flex items-stretch">
                    <button type="button" onClick={() => setOpen(ship.mint)} className="flex min-w-0 flex-1 items-center gap-3 border-b border-line px-3 py-2 text-left hover:bg-surface">
                      {ship.image ? <img src={itemThumb(ship.mint, ship.image)} alt="" width={56} height={56} loading="lazy" decoding="async" className="size-14 rounded-md object-cover" /> : <div className="size-14 rounded-md bg-surface-2" />}
                      <span className="min-w-0">
                        <span className="block truncate font-display text-base">{ship.name}</span>
                        <span className={`font-mono text-xs uppercase ${RARITY_COLOR[ship.rarity] ?? "text-muted"}`}>{ship.rarity}</span>
                        <span className="mt-0.5 block font-mono text-xs text-muted">
                          {fmtUsd(price.usd)}
                          {price.book === "ATLAS" ? " · из ATLAS" : price.book === "USDC" ? " · USDC" : ""}
                          {held[ship.mint] ? ` · есть ×${held[ship.mint]}` : ""}
                        </span>
                      </span>
                    </button>
                    <a
                      href={marketHref(ship.mint, price.book)}
                      target="_blank"
                      rel="noreferrer"
                      className="flex w-16 shrink-0 items-center justify-center border-b border-line font-display text-xs text-brass"
                    >
                      купить
                    </a>
                  </li>
                  );
                })}
                {!visible.length && loading ? <li className="px-3 py-8 text-sm text-muted">Загружаю каталог кораблей Galaxy…</li> : null}
                {!visible.length && !loading && !ships.length ? (
                  <li className="px-3 py-8 text-sm text-muted">
                    {error || "Каталог Galaxy пока не ответил"}.{" "}
                    <button type="button" onClick={() => setAttempt((n) => n + 1)} className="underline">Повторить</button>
                  </li>
                ) : null}
                {!visible.length && !loading && ships.length ? <li className="px-3 py-8 text-sm text-muted">В этом классе пусто.</li> : null}
              </ul>
            </div>
            <div className={`${picked ? "flex" : "hidden md:flex"} min-h-0 min-w-0 flex-1 flex-col overflow-y-auto`}>
              {picked ? (
                <ShipSheet
                  ship={picked}
                  held={held[picked.mint] ?? 0}
                  fleets={fleets}
                  onBack={() => setOpen(null)}
                  onFleet={(name, qty) =>
                    setFleets(addToFleet(fleets, name, { mint: picked.mint, name: picked.name, image: picked.image, qty, slots: picked.slots }))
                  }
                />
              ) : (
                <p className="px-6 py-16 text-muted">Выберите корпус слева. Откроются картинка, описание и два стакана: продавцы и покупатели.</p>
              )}
            </div>
          </div>
        ) : fleet ? (
          <FleetSheet fleet={fleet} crew={crew} onChange={setFleets} onGone={() => setTab("market")} />
        ) : null}
      </div>
    </AppChrome>
  );
}

function Tab({ on, onClick, label }: { on: boolean; onClick: () => void; label: string }) {
  return (
    <button type="button" onClick={onClick} className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${on ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"}`}>
      {label}
    </button>
  );
}

function ShipSheet({
  ship,
  held,
  fleets,
  onBack,
  onFleet,
}: {
  ship: MarketShip;
  held: number;
  fleets: SavedFleet[];
  onBack: () => void;
  onFleet: (name: string, qty: number) => void;
}) {
  const full = ship.gallery[0] || ship.image;
  const [shot, setShot] = useState(full);
  const [qty, setQty] = useState(1);
  const [name, setName] = useState("");
  const shots = [ship.image, ...ship.gallery].filter(Boolean);
  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-3 py-4 md:px-6">
      <button type="button" onClick={onBack} className="h-11 self-start font-display text-sm text-muted md:hidden">
        ← список
      </button>
      <p className="font-mono text-xs text-faint">
        SHIPS / {CLASS_LABEL[ship.className] ?? ship.className} / {ship.name}
      </p>
      <SageShipPanel mint={ship.mint}/>
      <img src={shot || ship.image} alt="" className="max-h-80 w-full rounded-xl bg-surface-2 object-contain" />
      {shots.length > 1 ? (
        <div className="flex gap-2 overflow-x-auto">
          {shots.map((src) => (
            <button key={src} type="button" onClick={() => setShot(src)} className="shrink-0">
              <img src={src} alt="" width={96} height={64} loading="lazy" decoding="async" className="h-16 w-24 rounded-md object-cover" />
            </button>
          ))}
        </div>
      ) : null}
      <div>
        <h2 className="font-display text-3xl">{ship.name.replace(ship.make, "").trim() || ship.name}</h2>
        <p className="text-muted">{ship.make} {ship.spec}</p>
        <p className="mt-2 font-mono text-xs uppercase">
          <span className={RARITY_COLOR[ship.rarity] ?? "text-muted"}>{ship.rarity}</span>
          <span className="text-faint"> · {CLASS_LABEL[ship.className] ?? ship.className} · экипаж {ship.crew || "—"}</span>
          {ship.msrp != null ? <span className="text-faint"> · MSRP {money(ship.msrp, 2)} USDC</span> : null}
          {held ? <span className="text-ok"> · есть в наличии ×{held}</span> : null}
        </p>
        {ship.slots.length ? <p className="mt-1 text-sm text-ice">{ship.slots.join(" · ")}</p> : null}
        <p className="mt-3 text-sm leading-relaxed text-muted">{ship.description}</p>
      </div>
      <div className="grid gap-3 lg:grid-cols-2">
        <Book title="USDC" asks={ship.usdcAsks} bids={ship.usdcBids} digits={2} />
        <Book title="ATLAS" asks={ship.atlasAsks} bids={ship.atlasBids} digits={2} />
      </div>
      <form
        className="flex flex-wrap items-center gap-2 rounded-xl border border-line bg-surface p-3"
        onSubmit={(event) => {
          event.preventDefault();
          onFleet(name, Math.max(1, qty));
          setName("");
        }}
      >
        <p className="w-full font-display text-sm">Добавить в флот</p>
        <input
          type="number"
          min={1}
          value={qty}
          onChange={(event) => setQty(Number(event.target.value))}
          className="h-11 w-20 rounded-md border border-line bg-bg px-2"
          aria-label="Количество"
        />
        <input
          value={name}
          onChange={(event) => setName(event.target.value)}
          placeholder="Имя нового флота"
          className="h-11 min-w-40 flex-1 rounded-md border border-line bg-bg px-2"
        />
        <button type="submit" className="h-11 rounded-md border border-brass-dim px-3 font-display text-sm">
          Создать
        </button>
        {fleets.map((fleet) => (
          <button key={fleet.id} type="button" className="h-11 rounded-full border border-line px-3 text-sm" onClick={() => onFleet(fleet.name, Math.max(1, qty))}>
            В «{fleet.name}»
          </button>
        ))}
      </form>
    </div>
  );
}

function Book({ title, asks, bids, digits }: { title: string; asks: BookLevel[]; bids: BookLevel[]; digits: number }) {
  return (
    <section className="rounded-xl border border-line bg-surface p-3">
      <h3 className="font-display text-sm tracking-[0.16em] text-brass uppercase">{title}</h3>
      <Level title="Продавцы" rows={asks} digits={digits} />
      <Level title="Покупатели" rows={bids} digits={digits} />
    </section>
  );
}

function Level({ title, rows, digits }: { title: string; rows: BookLevel[]; digits: number }) {
  return (
    <div className="mt-2">
      <p className="font-mono text-xs text-faint">{title}</p>
      {rows.length ? (
        <ul>
          {rows.map((row) => (
            <li key={`${title}-${row.price}`} className="flex justify-between font-mono text-sm">
              <span>×{row.qty}</span>
              <span>{money(row.price, digits)}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-sm text-muted">Пусто</p>
      )}
    </div>
  );
}

function FleetSheet({ fleet, crew, onChange, onGone }: { fleet: SavedFleet; crew: Crew[]; onChange: (rows: SavedFleet[]) => void; onGone: () => void }) {
  const [openMint, setOpenMint] = useState<string | null>(fleet.hulls[0]?.mint ?? null);
  const [job, setJob] = useState("Flight");
  const [calm, setCalm] = useState(100);
  const [pick, setPick] = useState<{ copy: number; seat: number } | null>(null);
  const jobs = ["Flight", "Operator", "Command", "Engineering", "Medical", "Science", "Fitness", "Hospitality"];
  const matches = crew.filter((member) => member.aptitudes.some((apt) => apt.name === job) && member.n <= calm).slice(0, 12);
  const hull = fleet.hulls.find((row) => row.mint === openMint) ?? null;
  const hulls = fleet.hulls.map((row) => ({ name: row.name, qty: row.copies.length, seats: row.copies[0]?.seats.length ?? row.slots.length }));
  const shipsN = hulls.reduce((sum, row) => sum + row.qty, 0);
  const seatsN = hulls.reduce((sum, row) => sum + row.qty * row.seats, 0);
  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-3 py-4 md:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl">{fleet.name}</h2>
          <p className="text-sm text-muted">
            {shipsN} корпусов · {seatsN} мест экипажа
          </p>
        </div>
      </div>
      <ul className="mt-3 flex flex-col gap-2">
        {fleet.hulls.map((row) => (
          <li key={row.mint} className="rounded-xl border border-line bg-surface">
            <div className="flex items-center gap-3 p-2">
              {row.image ? <img src={itemThumb(row.mint, row.image)} alt="" loading="lazy" className="size-16 rounded-md object-cover" /> : null}
              <button type="button" className="min-w-0 flex-1 text-left" onClick={() => setOpenMint(row.mint)}>
                <span className="block font-display">{row.name}</span>
                <span className="font-mono text-sm text-muted">×{row.copies.length} · мест {row.copies[0]?.seats.length ?? 0}</span>
              </button>
              <button type="button" className="h-11 px-2 text-sm text-danger" onClick={() => onChange(dropHull(loadFleets(), fleet.id, row.mint, null))}>
                убрать
              </button>
            </div>
          </li>
        ))}
      </ul>
      {hull ? (
        <section className="mt-4">
          <h3 className="font-display text-sm tracking-[0.16em] text-brass uppercase">{hull.name} · кто сидит</h3>
          <p className="mt-1 text-sm text-muted">Первое место — пилот. Второе уже по делу. Бегунок нервов сужает список, по корпусу кликать не нужно.</p>
          <label className="mt-3 block text-sm text-muted">
            Нервы не выше {calm}
            <input type="range" min={0} max={100} value={calm} onChange={(event) => setCalm(Number(event.target.value))} className="mt-1 w-full" />
          </label>
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {jobs.map((item) => (
              <button key={item} type="button" onClick={() => setJob(item)} className={`h-11 shrink-0 rounded-full border px-3 text-sm ${job === item ? "border-brass-dim bg-surface-2" : "border-line text-muted"}`}>
                {item}
              </button>
            ))}
          </div>
          <ul className="mt-3 flex flex-col gap-3">
            {hull.copies.map((copy, copyIndex) => (
              <li key={`${hull.mint}-${copyIndex}`} className="rounded-xl border border-line p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="font-display">{hull.name} {copyIndex + 1}</p>
                  <button type="button" className="text-sm text-danger" onClick={() => onChange(dropHull(loadFleets(), fleet.id, hull.mint, copyIndex))}>
                    убрать этот
                  </button>
                </div>
                {copy.seats.map((seat, seatIndex) => {
                  const who = crew.find((member) => member.id === seat.crewId);
                  const active = pick?.copy === copyIndex && pick.seat === seatIndex;
                  return (
                    <div key={`${copyIndex}-${seat.role}-${seatIndex}`} className="mt-2">
                      <button
                        type="button"
                        onClick={() => {
                          setPick({ copy: copyIndex, seat: seatIndex });
                          if (/pilot/i.test(seat.role)) setJob("Flight");
                        }}
                        className={`flex h-11 w-full items-center justify-between rounded-md border px-3 text-left ${active ? "border-brass-dim" : "border-line"}`}
                      >
                        <span>{seatIndex === 0 ? "пилот" : "второе место"} · {seat.role}</span>
                        <span>{who ? displayName(who) : "пусто"}</span>
                      </button>
                      {active ? (
                        <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                          {matches.map((member) => (
                            <li key={member.id}>
                              <button
                                type="button"
                                className="flex w-full items-center gap-2 rounded-lg border border-line p-2 text-left"
                                onClick={() => onChange(assignSeat(loadFleets(), fleet.id, hull.mint, copyIndex, seatIndex, member.id))}
                              >
                                <CrewPortrait crew={member} size="sm" />
                                <span>
                                  <span className="block font-display text-sm">{displayName(member)}</span>
                                  <span className="text-xs text-muted">{member.aptitudes.map((apt) => apt.name).join(" · ")}</span>
                                </span>
                              </button>
                            </li>
                          ))}
                          {!matches.length ? <li className="text-sm text-muted">Под этот фильтр никого нет. Сначала прочитай кошелёк в сейфе.</li> : null}
                        </ul>
                      ) : null}
                    </div>
                  );
                })}
              </li>
            ))}
          </ul>
        </section>
      ) : null}
      <button
        type="button"
        className="mt-6 h-11 text-sm text-danger"
        onClick={() => {
          const next = loadFleets().filter((row) => row.id !== fleet.id);
          saveFleets(next);
          onChange(next);
          onGone();
        }}
      >
        Удалить флот
      </button>
    </div>
  );
}
