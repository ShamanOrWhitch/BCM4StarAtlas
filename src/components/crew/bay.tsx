import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { ChevronDown, Gem, Search, SlidersHorizontal, Star, X } from "lucide-react";
import {
  APTITUDES,
  CREW,
  OFFICIAL,
  SPECIES,
  displayName,
  mismatch,
  seats,
  tensorTier,
  xpSpread,
  type Crew,
  type TensorTier,
} from "@/data/crew";
import { DIAMOND_ROWS, STATIONS, XP_RATES, diamondRecipe } from "@/data/diamonds";
import { EMPTY_QUERY, filterCrew, type CrewQuery, type SortKey } from "@/lib/crew-query";
import { loadStars, saveStars } from "@/lib/crew-stars";
import { CrewPortrait, portraitSrc } from "@/components/crew/portrait";
import { packetOf } from "@/data/packets";
import { walletCrew, walletFleet, type FleetHold } from "@/lib/wallet-crew";
import { scanDeskWallet } from "@/lib/desk";
import { launchPlay, publishPlayReady } from "@/lib/galia-play";
import { rememberWalletScan } from "@/lib/wallet-cache";
import type { WalletItem } from "@/lib/desk-types";
import { AppChrome } from "@/components/app-chrome";

const TIER_BORDER: Record<TensorTier, string> = {
  anomaly: "border-[#e85cff]",
  legendary: "border-[#e2b657]",
  epic: "border-[#a06bff]",
  rare: "border-[#4c8dff]",
  uncommon: "border-[#3dba7a]",
  common: "border-[#6b7280]",
};

const TENSOR_CHIPS: TensorTier[] = ["anomaly", "legendary", "epic", "rare", "uncommon", "common"];

const RARITY_CLASS: Record<(typeof OFFICIAL)[number], string> = {
  Anomaly: "text-tensor-anomaly",
  Legendary: "text-tensor-legend",
  Epic: "text-tensor-epic",
  Rare: "text-tensor-rare",
  Uncommon: "text-tensor-uncommon",
  Common: "text-tensor-common",
};

const TIER_LABEL: Record<TensorTier | "unknown", string> = {
  anomaly: "Anomaly",
  legendary: "Legendary",
  epic: "Epic",
  rare: "Rare",
  uncommon: "Uncommon",
  common: "Common",
  unknown: "—",
};

const TIER_CLASS: Record<TensorTier | "unknown", string> = {
  anomaly: "text-tensor-anomaly",
  legendary: "text-tensor-legend",
  epic: "text-tensor-epic",
  rare: "text-tensor-rare",
  uncommon: "text-tensor-uncommon",
  common: "text-tensor-common",
  unknown: "text-faint",
};

const TIER_DOT: Record<TensorTier | "unknown", string> = {
  anomaly: "bg-tensor-anomaly",
  legendary: "bg-tensor-legend",
  epic: "bg-tensor-epic",
  rare: "bg-tensor-rare",
  uncommon: "bg-tensor-uncommon",
  common: "bg-tensor-common",
  unknown: "bg-faint",
};

function HeldCrew({ onLive }: { onLive: (crew: Crew[] | null, items: WalletItem[], held: number | null, partial: boolean) => void }) {
  const [owner, setOwner] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState(false);
  const [open, setOpen] = useState(false);

  async function load(address: string) {
    const next = address.trim();
    if (!next) {
      setNote("Нужен публичный ключ. Подпись не нужна.");
      return;
    }
    setBusy(true);
    setNote("");
    try {
      const scan = await scanDeskWallet({ data: { owner: next } });
      rememberWalletScan(scan);
      localStorage.setItem("galia-owner", next);
      const crew = walletCrew(scan.items);
      const held = typeof scan.crewHeld === "number" ? scan.crewHeld : crew.length;
      const partial = Boolean(scan.crewPartial) || held > crew.length;
      setLive(true);
      onLive(crew, scan.items, held, partial);
      setNote(
        !crew.length
          ? "На ключе карточек нет. Старый список не подменяю пустым."
          : partial && held > crew.length
            ? `${held.toLocaleString("ru-RU")} с ключа. На столе первые ${crew.length.toLocaleString("ru-RU")}: подбор и OCEAN только по ним.`
            : partial
              ? `${crew.length.toLocaleString("ru-RU")} с ключа в прочитанном окне. Реестр больше, весь ключ на стол не кладу.`
              : `${crew.length.toLocaleString("ru-RU")} с ключа. Подбор, сортировка и OCEAN считаются по этим картам.`,
      );
      if (!crew.length) {
        setLive(false);
        onLive(null, [], null, false);
      }
    } catch (err) {
      setNote(err instanceof Error ? err.message : "Инвентарь не прочитался");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    const saved = localStorage.getItem("galia-owner") || "";
    if (!saved) return;
    setOwner(saved);
    void load(saved);
  }, []);

  return (
    <div className="shrink-0 border-b border-line px-4 py-2 md:px-5 md:py-3">
      <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="flex h-11 w-full items-center justify-between font-display text-sm text-fg md:hidden">
        <span>{live ? "Команда с ключа" : "Команда по умолчанию. Открыть свою"}</span>
        <ChevronDown className={`size-5 text-brass transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      <div className={open ? "pb-2 md:pb-0" : "hidden md:block"}>
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          void load(owner);
        }}
      >
        <input
          value={owner}
          onChange={(event) => setOwner(event.target.value)}
          placeholder="Ключ — разбор пойдёт по его картам"
          spellCheck={false}
          className="h-11 min-w-0 shrink-0 rounded-lg border border-line bg-surface px-3 font-mono text-sm text-fg outline-none placeholder:text-faint sm:flex-1"
        />
        <button type="submit" className="h-11 rounded-lg border border-line bg-surface px-3 font-display text-sm">
          {busy ? "Собираю…" : "Его команда"}
        </button>
        {live ? (
          <button
            type="button"
            className="h-11 rounded-lg border border-line px-3 font-display text-sm text-muted"
            onClick={() => {
              setLive(false);
              onLive(null, [], null, false);
              setNote("Снова команда по умолчанию.");
            }}
          >
            Команда по умолчанию
          </button>
        ) : null}
      </form>
      {note ? <p className="mt-2 text-sm text-muted">{note}</p> : <p className="mt-2 text-sm text-muted">Без ключа здесь команда по умолчанию: настоящие Crew NFT из Star Atlas. С ключом фильтры работают по загруженным картам.</p>}
      </div>
    </div>
  );
}

export function CrewBay() {
  const [query, setQuery] = useState<CrewQuery>(EMPTY_QUERY);
  const [picked, setPicked] = useState<string | null>(CREW[0]?.id ?? null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [diamondOpen, setDiamondOpen] = useState(false);
  const [stars, setStars] = useState<string[]>(() => (typeof window === "undefined" ? [] : loadStars()));
  const [live, setLive] = useState<Crew[] | null>(null);
  const [holds, setHolds] = useState<FleetHold[]>([]);
  const [walletItems, setWalletItems] = useState<WalletItem[]>([]);
  const [heldCount, setHeldCount] = useState<number | null>(null);
  const source = live ?? CREW;
  const shown = live ? (heldCount != null && heldCount > live.length ? heldCount : live.length) : CREW.length;

  const rows = useMemo(() => filterCrew(query, source), [query, source]);
  const selected = rows.find((c) => c.id === picked) ?? rows[0] ?? null;

  useEffect(() => {
    const ships = walletItems
      .filter((item) => item.kind === "ship" && item.spec !== "мой ордер")
      .map((item) => ({
        mint: item.mint,
        name: item.name,
        quantity: Number(item.amount || 1),
        crew: Number(item.crew || 0),
        slots: Array.isArray(item.slots) ? item.slots : [],
      }));
    publishPlayReady({
      source: live ? "wallet" : "default",
      owner: live ? localStorage.getItem("galia-owner") || "" : "",
      crew: source,
      ships,
      inventory: live
        ? walletItems.filter((item) => item.kind === "resource").map((item) => ({ mint: item.mint, amount: Number(item.amount || 0) }))
        : undefined,
      selectedId: selected?.id ?? null,
    });
  }, [live, walletItems, source, selected]);

  const narrowed = JSON.stringify({ ...query, q: "", sort: "" }) !== JSON.stringify({ ...EMPTY_QUERY, q: "", sort: "" });
  function patch(p: Partial<CrewQuery>) {
    setQuery((q) => ({ ...q, ...p }));
  }

  function toggleStar(id: string) {
    setStars((prev) => {
      const next = prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id];
      saveStars(next);
      return next;
    });
  }

  function toggleArr<T>(list: T[], value: T): T[] {
    return list.includes(value) ? list.filter((x) => x !== value) : [...list, value];
  }

  return (
    <AppChrome
      current="crew"
      kicker="Star Atlas · крио"
      title={live ? `С ключа · ${shown.toLocaleString("ru-RU")}` : `Экипаж · ${CREW.length}`}
      actions={
        <div className="flex items-center gap-2">
          <a
            href="https://www.tensor.trade/trade/staratlascrew"
            target="_blank"
            rel="noreferrer"
            className="flex h-11 items-center gap-2 rounded-lg border border-brass-dim bg-surface px-2 font-display text-sm"
            title="Купить экипаж на Tensor"
          >
            <StarbaseMark />
            <span className="hidden sm:inline">Tensor</span>
          </a>
          <button
            type="button"
            onClick={() => setDiamondOpen(true)}
            className="flex h-11 items-center gap-2 rounded-lg border border-line bg-surface px-3 font-display text-sm"
          >
            <Gem className="size-4 text-ice" />
            <span className="hidden sm:inline">Алмаз</span>
          </button>
        </div>
      }
    >
      <div className="flex h-full min-h-0">
        <aside className="hidden w-72 shrink-0 flex-col gap-5 overflow-y-auto border-r border-line p-4 md:flex">
          <Filters query={query} patch={patch} toggleArr={toggleArr} />
        </aside>

        <section className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain md:flex md:flex-col md:overflow-hidden">
          <div className="contents md:block md:max-h-[46%] md:min-h-0 md:shrink-0 md:overflow-y-auto md:overscroll-contain">
          <HeldCrew
            onLive={(crew, items, held) => {
              setLive(crew);
              setWalletItems(crew ? items : []);
              setHolds(crew ? walletFleet(items, crew) : []);
              setHeldCount(held);
              setPicked(crew?.[0]?.id ?? CREW[0]?.id ?? null);
            }}
          />
          {holds.length ? (
            <details className="shrink-0 border-b border-line px-4 py-1 md:px-5 md:py-2">
              <summary className="flex min-h-11 cursor-pointer items-center font-display text-xs tracking-[0.16em] text-brass uppercase">Корабли ключа и ордера · {holds.length}</summary>
              <ul className="mt-2 flex flex-col gap-1">
                {holds.map((hold) => (
                  <li key={hold.name} className="text-sm text-muted">
                    <span className="text-fg">{hold.name}</span>
                    {` · на ключе ${hold.count}`}
                    {hold.listed ? ` · в продаже ${hold.listed}` : ""}
                    {` · нужно ${hold.need || "—"} · в команде ${hold.have || "—"} · ${hold.ok ? "хватает" : "не хватает"}`}
                  </li>
                ))}
              </ul>
            </details>
          ) : null}
          <div className="sticky top-0 z-10 flex shrink-0 flex-col gap-2 border-b border-line bg-bg px-4 py-2 md:static md:gap-3 md:px-5 md:py-3">
            <div className="hidden gap-3 md:grid md:grid-cols-2">
              <label className="block">
                <span className="font-display text-xs tracking-wide text-muted uppercase">Нервозность ≤ {query.nMax}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={query.nMax}
                  onChange={(e) => patch({ nMax: Number(e.target.value) })}
                  className="mt-1 w-full accent-brass"
                />
              </label>
              <label className="block">
                <span className="font-display text-xs tracking-wide text-muted uppercase">Дисциплина ≥ {query.cMin}</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={query.cMin}
                  onChange={(e) => patch({ cMin: Number(e.target.value) })}
                  className="mt-1 w-full accent-brass"
                />
              </label>
            </div>
            <div className="flex gap-2">
              <label className="relative min-w-0 flex-1">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-faint" />
                <input
                  value={query.q}
                  onChange={(e) => patch({ q: e.target.value })}
                  placeholder="Имя, университет"
                  className="h-11 w-full rounded-lg border border-line bg-surface pr-3 pl-10 text-sm text-fg outline-none placeholder:text-faint focus:border-brass-dim"
                />
              </label>
              <button
                type="button"
                className="flex h-11 items-center gap-2 rounded-lg border border-line bg-surface px-3 font-display text-sm md:hidden"
                onClick={() => setFiltersOpen(true)}
              >
                <SlidersHorizontal className="size-4 text-brass" />
                Фильтр{narrowed ? <span className="size-2 rounded-full bg-brass" aria-label="включён" /> : null}
              </button>
            </div>
            <div className="hidden gap-2 overflow-x-auto pb-1 md:flex">
              <button
                type="button"
                onClick={() => patch({ tensor: [], official: [] })}
                className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${
                  query.tensor.length === 0 ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"
                }`}
              >
                Вся редкость Tensor
              </button>
              {TENSOR_CHIPS.map((tier) => {
                const on = query.tensor.length === 1 && query.tensor[0] === tier;
                return (
                  <button
                    key={tier}
                    type="button"
                    onClick={() => patch({ tensor: on ? [] : [tier], official: [] })}
                    className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${on ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"}`}
                  >
                    {TIER_LABEL[tier]}
                  </button>
                );
              })}
            </div>
            <div className="hidden gap-2 overflow-x-auto pb-1 md:flex">
              <button
                type="button"
                onClick={() => patch({ aptitudes: [] })}
                className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${
                  query.aptitudes.length === 0 ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"
                }`}
              >
                Все
              </button>
              {APTITUDES.map((apt) => {
                const on = query.aptitudes.length === 1 && query.aptitudes[0] === apt;
                return (
                  <button
                    key={apt}
                    type="button"
                    onClick={() => patch({ aptitudes: on ? [] : [apt], slot: "any" })}
                    className={`h-11 shrink-0 rounded-full border px-3 font-display text-sm ${
                      on ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted"
                    }`}
                  >
                    {apt}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-3">
              <p className="font-mono text-xs text-muted tabular-nums">
                {rows.length} / {source.length}
                <span className="text-faint"> · от редкого к обычному</span>
              </p>
              <label className="flex items-center gap-2 font-display text-sm text-muted">
                Сорт
                <select
                  value={query.sort}
                  onChange={(e) => patch({ sort: e.target.value as SortKey })}
                  className="h-11 rounded-md border border-line bg-surface px-2 text-fg"
                >
                  <option value="tensor">Tensor #</option>
                  <option value="official">Алмаз XP</option>
                  <option value="n">N ↑ спокойные</option>
                  <option value="c">C ↓ чеклист</option>
                  <option value="name">Имя</option>
                </select>
              </label>
            </div>
          </div>
          </div>

          <div className="p-3 pb-20 md:min-h-0 md:flex-1 md:overflow-y-auto md:p-4">
            {rows.length === 0 ? (
              <p className="px-2 py-10 text-center text-muted">Никого. Снимите фильтр.</p>
            ) : (
              <ul className="grid grid-cols-2 gap-2 xl:grid-cols-3">
                {rows.map((c) => {
                  const t = tensorTier(c.tensorRank);
                  const active = selected?.id === c.id;
                  return (
                    <li key={c.id}>
                      <button
                        type="button"
                        onClick={() => {
                          setPicked(c.id);
                          setMobileDetail(true);
                        }}
                        className={`flex size-full flex-col gap-2 rounded-lg border-2 p-2 text-left sm:p-3 transition-colors duration-150 ${t === "unknown" ? "border-line" : TIER_BORDER[t]} ${
                          active ? "bg-surface-2" : "bg-surface hover:bg-surface-2/70"
                        }`}
                      >
                        <div className="flex w-full flex-col gap-2 sm:flex-row sm:items-start sm:gap-3">
                          <img src={portraitSrc(c)} alt="" loading="lazy" decoding="async" className="aspect-[4/5] w-full rounded-md bg-surface-2 object-cover object-top sm:hidden" />
                          <span className="hidden sm:block"><CrewPortrait crew={c} size="lg" /></span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-display text-base font-medium leading-tight sm:text-lg">{displayName(c)}</p>
                            <p className="mt-1 text-sm text-fg">
                              {c.aptitudes.map((a) => `${a.name} ${a.xp === 50 ? "major" : "minor"}`).join(" · ") || "профессия не прочитана"}
                            </p>
                            <p className={`mt-1 font-mono text-xs ${t === "unknown" ? RARITY_CLASS[c.official] : TIER_CLASS[t]}`}>{t === "unknown" ? c.official : TIER_LABEL[t]}</p>
                          </div>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        {selected ? (
          <div className="hidden w-80 shrink-0 overflow-y-auto border-l border-line lg:block">
            <Detail
              crew={selected}
              starred={stars.includes(selected.id)}
              onStar={() => toggleStar(selected.id)}
              onPlay={() => launchPlay(selected.id)}
            />
          </div>
        ) : null}
      </div>

      {filtersOpen ? (
        <div className="fixed inset-0 z-30 bg-bg/70 md:hidden" onClick={() => setFiltersOpen(false)}>
          <div
            className="absolute inset-x-0 bottom-14 max-h-[75vh] overflow-y-auto rounded-t-xl border border-line bg-surface p-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-lg">Фильтры</p>
              <button type="button" className="flex size-11 items-center justify-center" onClick={() => setFiltersOpen(false)}>
                <X className="size-5" />
              </button>
            </div>
            <Filters query={query} patch={patch} toggleArr={toggleArr} />
          </div>
        </div>
      ) : null}

      {mobileDetail && selected ? (
        <div className="fixed inset-0 z-20 bg-bg/70 lg:hidden" onClick={() => setMobileDetail(false)}>
          <div
            className="absolute inset-x-0 bottom-14 max-h-[80vh] overflow-y-auto rounded-t-xl border border-line bg-surface"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-end p-2">
              <button type="button" className="flex size-11 items-center justify-center" onClick={() => setMobileDetail(false)}>
                <X className="size-5" />
              </button>
            </div>
            <Detail
              crew={selected}
              starred={stars.includes(selected.id)}
              onStar={() => toggleStar(selected.id)}
              onPlay={() => launchPlay(selected.id)}
            />
          </div>
        </div>
      ) : null}

      {diamondOpen ? <DiamondPanel onClose={() => setDiamondOpen(false)} /> : null}
    </AppChrome>
  );
}

function Filters({
  query,
  patch,
  toggleArr,
}: {
  query: CrewQuery;
  patch: (p: Partial<CrewQuery>) => void;
  toggleArr: <T>(list: T[], value: T) => T[];
}) {
  return (
    <div className="flex flex-col gap-5">
      <p className="font-display text-xs tracking-[0.18em] text-brass uppercase">Две шкалы</p>
      <p className="text-sm leading-snug text-muted">
        Бирюзовый алмаз на play.staratlas — слоты XP, не цвет Tensor. Rare = три ветки. Сейчас в SAGE алмаз не качает урон. N и C — ползунки ниже или над списком.
      </p>

      <label className="block text-sm text-muted md:hidden">Нервозность не выше {query.nMax}<input type="range" min={0} max={100} value={query.nMax} onChange={(e) => patch({ nMax: Number(e.target.value) })} className="block h-11 w-full accent-brass" /></label>
      <label className="block text-sm text-muted md:hidden">Дисциплина не ниже {query.cMin}<input type="range" min={0} max={100} value={query.cMin} onChange={(e) => patch({ cMin: Number(e.target.value) })} className="block h-11 w-full accent-brass" /></label>
      <Field label="Tensor (цвет карты)">
        <ChipRow>
          {(["anomaly", "legendary", "epic", "rare", "uncommon", "common"] as TensorTier[]).map((t) => (
            <Chip
              key={t}
              on={query.tensor.includes(t)}
              onClick={() => patch({ tensor: toggleArr(query.tensor, t) })}
            >
              <span className={`size-1.5 rounded-full ${TIER_DOT[t]}`} />
              {TIER_LABEL[t]}
            </Chip>
          ))}
        </ChipRow>
      </Field>

      <Field label="Алмаз XP">
        <ChipRow>
          {OFFICIAL.map((r) => (
            <Chip
              key={r}
              on={query.official.includes(r)}
              onClick={() => patch({ official: toggleArr(query.official, r) })}
            >
              {r}
            </Chip>
          ))}
        </ChipRow>
      </Field>

      <Field label="Профессия">
        <ChipRow>
          {APTITUDES.map((a) => (
            <Chip
              key={a}
              on={query.aptitudes.includes(a)}
              onClick={() => patch({ aptitudes: toggleArr(query.aptitudes, a) })}
            >
              {a}
            </Chip>
          ))}
        </ChipRow>
        <div className="mt-2 flex gap-1">
          {(["any", "major", "minor"] as const).map((s) => (
            <Chip key={s} on={query.slot === s} onClick={() => patch({ slot: s })}>
              {s === "any" ? "любой слот" : s === "major" ? "+50%" : "+25%"}
            </Chip>
          ))}
        </div>
      </Field>

      <Field label="Раса">
        <ChipRow>
          {SPECIES.map((s) => (
            <Chip
              key={s}
              on={query.species.includes(s)}
              onClick={() => patch({ species: toggleArr(query.species, s) })}
            >
              {s.replace(" Punaab", "")}
            </Chip>
          ))}
        </ChipRow>
      </Field>

      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={query.flyOnly} onChange={(e) => patch({ flyOnly: e.target.checked })} />
        Только штурвал (N≤60 C≥30 + Flight)
      </label>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={query.mismatchOnly}
          onChange={(e) => patch({ mismatchOnly: e.target.checked })}
        />
        Пол-раритет: Common XP + золото/эпик Tensor
      </label>

      <button
        type="button"
        className="h-11 rounded-lg border border-line font-display text-sm text-muted hover:text-fg"
        onClick={() => patch(EMPTY_QUERY)}
      >
        Сбросить
      </button>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="mb-2 font-display text-xs tracking-wide text-muted uppercase">{label}</p>
      {children}
    </div>
  );
}

function ChipRow({ children }: { children: React.ReactNode }) {
  return <div className="flex flex-wrap gap-1.5">{children}</div>;
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex h-11 items-center gap-1.5 rounded-full border px-3 font-display text-sm md:h-8 md:px-2.5 md:text-xs transition-colors duration-150 ${
        on ? "border-brass-dim bg-surface-2 text-fg" : "border-line text-muted hover:text-fg"
      }`}
    >
      {children}
    </button>
  );
}

function Detail({
  crew,
  starred,
  onStar,
  onPlay,
}: {
  crew: Crew;
  starred: boolean;
  onStar: () => void;
  onPlay: () => void;
}) {
  const [big, setBig] = useState(false);
  const gem = diamondRecipe(crew.official);
  return (
    <div className="flex flex-col p-5">
      <div className="flex flex-col gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <button type="button" aria-label="Показать картинку целиком" onClick={() => crew.image && setBig(true)} className="shrink-0">
            <img src={portraitSrc(crew)} alt="" className="aspect-[4/5] w-28 rounded-md bg-surface-2 object-cover object-top" />
          </button>
          <div className="min-w-0">
            <h2 className="font-display mt-1 text-2xl font-semibold leading-tight">{displayName(crew)}</h2>
            <p className="mt-1 text-sm text-fg">
              {crew.aptitudes.map((a) => `${a.name} ${a.xp === 50 ? "major" : "minor"}`).join(" · ") || "профессия не прочитана"}
            </p>
            <p className={`mt-1 font-mono text-xs ${TIER_CLASS[tensorTier(crew.tensorRank)]}`}>{TIER_LABEL[tensorTier(crew.tensorRank)]}</p>
            {packetOf(crew.id) ? (
              <p className="mt-1 font-mono text-xs text-brass">{packetOf(crew.id)}</p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onPlay}
            className="h-11 flex-1 rounded-md border border-brass-dim bg-surface-2 px-3 font-display text-sm text-fg"
          >
            Играть
          </button>
          <button type="button" onClick={onStar} className="flex size-11 items-center justify-center rounded-md border border-line">
            <Star className={`size-4 ${starred ? "fill-brass text-brass" : "text-muted"}`} />
          </button>
        </div>
      </div>

      <dl className="mt-5 grid grid-cols-2 gap-2">
        <Stat k="Алмаз" v={crew.official} />
        <Stat k="Рецепт" v={gem.recipe} />
        <Stat k="XP spread" v={`+${xpSpread(crew)}%`} />
        <Stat k="Ветки" v={String(crew.aptitudes.length)} />
        {crew.university ? <Stat k="Универ" v={crew.university.replace(" University", "")} /> : null}
        {crew.age ? <Stat k="Возраст" v={String(Math.floor(crew.age))} /> : null}
      </dl>

      <p className="mt-5 font-display text-xs tracking-wide text-muted uppercase">Aptitudes</p>
      <ul className="mt-2 flex flex-col gap-1">
        {crew.aptitudes.map((a) => (
          <li key={a.name} className="flex justify-between rounded-md bg-surface-2 px-3 py-2 font-mono text-sm">
            <span>{a.name}</span>
            <span className={a.xp === 50 ? "text-brass" : "text-ice"}>+{a.xp}%</span>
          </li>
        ))}
      </ul>

      <p className="mt-5 font-display text-xs tracking-[0.2em] text-muted uppercase">OCEAN</p>
      <ul className="mt-2 flex flex-col gap-2">
        <Bar label="O открытость" value={crew.o} />
        <Bar label="C чеклист" value={crew.c} warn={crew.c <= 15} good={crew.c >= 75} />
        <Bar label="E экстра" value={crew.e} />
        <Bar label="A согласие" value={crew.a} />
        <Bar label="N нервы" value={crew.n} warn={crew.n >= 80} good={crew.n <= 30} />
      </ul>

      <p className="mt-5 font-display text-xs tracking-wide text-muted uppercase">Слоты</p>
      <p className="mt-2 font-display text-sm text-ice">{seats(crew).join(" · ") || "—"}</p>
      {crew.note ? <p className="mt-4 text-sm leading-snug text-muted">{crew.note}</p> : null}
      {mismatch(crew) ? (
        <p className="mt-4 text-sm leading-snug text-brass">Пол-раритет: Tensor выше алмаза. Так ловили кэпов с витрины.</p>
      ) : null}
      {big && crew.image ? (
        <button type="button" className="fixed inset-0 z-40 flex items-center justify-center bg-bg/80 p-6" onClick={() => setBig(false)}>
          <img src={crew.image} alt="" className="max-h-[80vh] max-w-full rounded-xl object-contain" />
        </button>
      ) : null}
    </div>
  );
}

function Stat({ k, v }: { k: string; v: string }) {
  return (
    <div className="rounded-md bg-surface-2 px-3 py-2">
      <p className="font-mono text-xs text-faint">{k}</p>
      <p className="font-display text-sm">{v}</p>
    </div>
  );
}

function Bar({ label, value, warn, good }: { label: string; value: number; warn?: boolean; good?: boolean }) {
  const tone = warn ? "bg-danger" : good ? "bg-ok" : "bg-ice";
  return (
    <li>
      <div className="mb-1 flex justify-between font-mono text-xs text-muted">
        <span>{label}</span>
        <span className="tabular-nums">{value}</span>
      </div>
      <div className="h-1 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full ${tone}`} style={{ width: `${value}%` }} />
      </div>
    </li>
  );
}

function DiamondPanel({ onClose }: { onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-40 bg-bg/70" onClick={onClose}>
      <div
        className="absolute inset-x-0 bottom-14 max-h-[85vh] overflow-y-auto rounded-t-xl border border-line bg-surface md:inset-y-8 md:right-8 md:bottom-8 md:left-auto md:w-[32rem] md:rounded-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <div>
            <p className="font-display text-xs tracking-[0.18em] text-ice uppercase">Официальный алмаз</p>
            <h2 className="font-display text-2xl font-semibold">Слоты XP, не Tensor</h2>
          </div>
          <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-md border border-line">
            <X className="size-5" />
          </button>
        </div>
        <div className="flex flex-col gap-5 p-5">
          <p className="text-sm leading-relaxed text-muted">
            Бирюзовый камень на play.staratlas.com/crew — редкость минтинга. Она задаёт сколько веток aptitudes выпало и насколько быстро они качаются. Цвет карточки Tensor — другой рынок: слои костюма, не XP.
          </p>
          <p className="text-sm leading-relaxed text-muted">
            В SAGE сейчас все равны: алмаз не даёт урон. Заточит UE5 и станции корабля. Команда специально не делала pay-to-win статы — только больше деревьев.
          </p>

          <div className="overflow-hidden rounded-lg border border-line">
            <table className="w-full text-left font-mono text-xs">
              <thead className="bg-surface-2 text-faint">
                <tr>
                  <th className="px-3 py-2 font-display font-medium">Алмаз</th>
                  <th className="px-3 py-2 font-display font-medium">Рецепт</th>
                  <th className="px-3 py-2 font-display font-medium">XP</th>
                </tr>
              </thead>
              <tbody>
                {DIAMOND_ROWS.map((r) => (
                  <tr key={r.rarity} className="border-t border-line">
                    <td className="px-3 py-2 text-ice">{r.rarity}</td>
                    <td className="px-3 py-2 text-fg">{r.recipe}</td>
                    <td className="px-3 py-2 text-brass">{r.xp}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div>
            <p className="mb-2 font-display text-xs tracking-wide text-muted uppercase">Скорость кача</p>
            <ul className="flex flex-col gap-1">
              {XP_RATES.map((x) => (
                <li key={x.slot} className="flex justify-between rounded-md bg-surface-2 px-3 py-2 font-mono text-sm">
                  <span className="text-muted">{x.slot}</span>
                  <span>{x.rate}</span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="mb-2 font-display text-xs tracking-wide text-muted uppercase">Станции</p>
            <ul className="flex flex-col gap-1">
              {STATIONS.map((s) => (
                <li key={s.apt} className="flex justify-between gap-3 rounded-md px-1 py-1.5 text-sm">
                  <span className="font-display text-fg">{s.apt}</span>
                  <span className="text-right text-muted">{s.seats}</span>
                </li>
              ))}
            </ul>
          </div>

          <p className="text-sm leading-relaxed text-muted">
            Перки с разных веток складываются на корабле, с убывающей отдачей. Поэтому Rare на три станции сильнее Common-специалиста: не пик одной ветки, а набор перков. Epic (два major) качает две роли быстрее Rare. Legendary — три major. Anomaly ломает таблицу: все minor или +100% на одну.
          </p>
          <p className="text-sm leading-relaxed text-brass">
            Охота с пола: Tensor золото на алмазе Common — косметика. Охота кэпов: алмаз Rare с веткой Command. N и C алмаз не видит.
          </p>
        </div>
      </div>
    </div>
  );
}

function StarbaseMark() {
  return (
    <svg viewBox="0 0 32 32" className="size-7" aria-hidden="true">
      <polygon points="16,2 27,8.5 27,23.5 16,30 5,23.5 5,8.5" fill="#121820" stroke="#c4a35a" strokeWidth="1.4" />
      <polygon points="16,7 23,11 23,21 16,25 9,21 9,11" fill="none" stroke="#8eb4c8" strokeWidth="1" />
      <text x="16" y="19" textAnchor="middle" fill="#e8eef2" fontSize="11" fontFamily="ui-sans-serif, system-ui">
        T
      </text>
    </svg>
  );
}
