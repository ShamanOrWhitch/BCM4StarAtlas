import type { CSSProperties } from "react";
import { BARS, CANALS, count, EXTRAS, GRID, LEASTS, WAYS, type ChosenWay, type Odds } from "@/lib/trobot/pair";

/** The settings of the Trobot, one and the same in the Market, where they are tried on play tokens, and in the Safe, where they are set. */
export function Tuner({ value, mid, odds, onChange, note, plain, side, children }: { value: ChosenWay; mid: number | null; odds: Odds; onChange: (next: ChosenWay) => void; note?: string; plain?: boolean; side?: boolean; children?: React.ReactNode }) {
  const slide = "mt-1 block h-11 w-full accent-brass disabled:opacity-40";
  const field = "mt-1 h-11 w-full rounded-lg border border-line bg-surface px-3 font-mono text-base text-fg";
  const fill = (at: number, of: number) => ({ "--fill": `${(at / of) * 100}%` }) as CSSProperties;
  const canal = Math.max(0, CANALS.indexOf(value.canal));
  return (
    <div className="grid gap-3 rounded-lg border border-line bg-bg p-3 md:grid-cols-2">
      {plain ? null : <label className="text-xs text-muted">Стратегия{note ?? ""}<select className={field} value={value.mode} onChange={(e) => onChange({ ...value, mode: e.target.value })}>{WAYS.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {side ? (
        <div className="flex flex-col gap-2 border-t order-last border-line pt-3 md:col-span-2">
          <label className="text-sm text-muted">Дополнительная часть: <span className="text-fg">{value.extra ? `${count(value.extra * 100)}% монет` : "нет"}</span><input type="range" className={slide} min={0} max={EXTRAS.length - 1} step={1} value={Math.max(0, EXTRAS.indexOf(value.extra))} onChange={(e) => onChange({ ...value, extra: EXTRAS[Number(e.target.value)] })} /></label>
          {value.extra ? (
            <>
              <p className="text-sm text-muted">Что я вижу сейчас</p>
              <div className="grid gap-2 sm:grid-cols-3" role="group" aria-label="Что я вижу сейчас">
                {([["none", "Не знаю, сам"], ["polis", "Растёт POLIS"], ["atlas", "Растёт ATLAS"]] as const).map(([id, name]) => (
                  <button key={id} type="button" aria-pressed={value.sight === id} onClick={() => onChange({ ...value, sight: id })} className={`h-11 rounded-lg border px-3 font-display text-sm text-fg ${value.sight === id ? "border-brass bg-surface-2" : "border-line bg-surface"}`}>{name}</button>
                ))}
              </div>
              {([["leap", "Скачок на 25% за три дня: играть обратно"], ["double", "Двойное дно и вершина"], ["fade", "Ложный пробой: играть обратно"]] as const).map(([id, name]) => (
                <label key={id} className="flex min-h-11 items-center gap-2 text-sm text-muted"><input type="checkbox" className="size-5 accent-brass" checked={value[id]} onChange={(e) => onChange({ ...value, [id]: e.target.checked })} />{name}</label>
              ))}
            </>
          ) : <p className="text-xs text-muted">Выключена: весь кошелёк на сетке.</p>}
          {value.mode === "up" || value.mode === "down" ? <label className="flex min-h-11 items-center gap-2 text-sm text-muted"><input type="checkbox" className="size-5 accent-brass" checked={value.bold} onChange={(e) => onChange({ ...value, bold: e.target.checked })} />Слушай меня сразу: всё в эту монету, не дожидаясь тренда</label> : null}
        </div>
      ) : null}
      <label className="text-xs text-muted">Сколько менять<select className={field} value={value.shape} onChange={(e) => onChange({ ...value, shape: e.target.value })}><option value="edge">к краю больше</option><option value="even">поровну</option></select></label>
      <label className="text-sm text-muted">Делений на сетке: <span className="text-fg">по {count(Math.round(Math.log(2) / Math.log(1 + value.step)))} в каждую сторону, через {count(value.step * 100)}%</span><input type="range" className={slide} min={0} max={GRID.length - 1} step={1} value={Math.max(0, GRID.indexOf(value.step))} onChange={(e) => onChange({ ...value, step: GRID[Number(e.target.value)] })} /></label>
      <label className="text-sm text-muted">Наименьший обмен: <span className="text-fg">{value.least ? `${count(value.least * 100)}% монет` : "сам, по делениям"}</span><input type="range" className={slide} min={0} max={LEASTS.length - 1} step={1} value={Math.max(0, LEASTS.indexOf(value.least))} onChange={(e) => onChange({ ...value, least: LEASTS[Number(e.target.value)] })} /></label>
      <label className="text-sm text-muted">Середина сетки: <span className="text-fg">{value.mid ? count(value.mid, 1) : `сам, ${count(mid, 1)}`}</span><input type="range" className={slide} disabled={!value.mid} min={40} max={150} step={0.5} value={value.mid ?? mid ?? 74} onChange={(e) => onChange({ ...value, mid: Number(e.target.value) })} /></label>
      <label className="flex min-h-11 items-center gap-2 text-sm text-muted"><input type="checkbox" className="size-5 accent-brass" checked={!value.mid} onChange={(e) => onChange({ ...value, mid: e.target.checked ? null : Math.round(mid ?? 74) })} />Середину считает сам, по всем годам</label>
      <div className="flex flex-col gap-2 border-t border-line pt-3 md:col-span-2">
        <label className="text-sm text-muted">Канал: <span className="text-fg">{value.canal ? `${count(value.canal * 100)}% монет ходят от его дна до верха` : "выключен"}</span><input type="range" className={slide} style={fill(canal, CANALS.length - 1)} min={0} max={CANALS.length - 1} step={1} value={canal} onChange={(e) => onChange({ ...value, canal: CANALS[Number(e.target.value)] })} /></label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-5" role="group" aria-label="По скольким свечам меряется канал">
          {BARS.map((bar) => {
            const chance = odds[bar.n];
            return (
              <button key={bar.n} type="button" disabled={!value.canal} aria-pressed={value.bars === bar.n} onClick={() => onChange({ ...value, bars: bar.n })} className={`flex min-h-14 flex-col items-start justify-center rounded-lg border px-3 py-1 text-left disabled:opacity-50 ${value.canal && value.bars === bar.n ? "border-brass bg-surface-2" : "border-line"}`}>
                <span className="font-display text-sm text-fg">{bar.name}</span>
                <span className="text-xs text-muted">{chance ? `держит сутки: ${count(chance.stay * 100)} из 100` : `${bar.n} свечей`}</span>
              </button>
            );
          })}
        </div>
        {odds[value.bars] ? <p className="text-xs text-muted">Счёт за прошлый год. Такой канал обычно шириной {count((odds[value.bars]?.wide ?? 0) * 100)}%, а через сутки цена стояла внутри него в {count((odds[value.bars]?.inside ?? 0) * 100)} случаях из 100.</p> : null}
      </div>
      {children ? <div className="order-last md:col-span-2">{children}</div> : null}
    </div>
  );
}
