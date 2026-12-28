import type { Span } from "@/lib/crew-query";

/** One line with two handles: how much of a trait is wanted, from and to. The handles never pass one another. */
export function SpanSlider({ name, about, value, onChange }: { name: string; about: string; value: Span; onChange: (next: Span) => void }) {
  const [from, to] = value;
  const whole = from === 0 && to === 100;
  return (
    <div className="min-w-0">
      <p className="flex items-baseline justify-between gap-2 font-display text-sm text-fg">
        <span className="truncate" title={about}>{name}</span>
        <span className={`font-mono text-xs tabular-nums ${whole ? "text-faint" : "text-brass"}`}>{whole ? "любая" : `${from}–${to}`}</span>
      </p>
      <div className="span-slider" style={{ "--from": `${from}%`, "--to": `${to}%` } as React.CSSProperties}>
        <input type="range" min={0} max={100} value={from} aria-label={`${name}, не меньше`} style={{ zIndex: from > 50 ? 2 : 1 }} onChange={(e) => onChange([Math.min(Number(e.target.value), to), to])} />
        <input type="range" min={0} max={100} value={to} aria-label={`${name}, не больше`} style={{ zIndex: 1 }} onChange={(e) => onChange([from, Math.max(Number(e.target.value), from)])} />
      </div>
    </div>
  );
}
