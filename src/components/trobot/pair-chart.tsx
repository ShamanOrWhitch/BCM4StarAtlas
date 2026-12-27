import { useEffect, useRef } from "react";
import { drawPair, type ChartInput } from "@/lib/trobot/chart";

export function PairChart({ label, className, ...input }: ChartInput & { label: string; className: string }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  const last = useRef<ChartInput>(input);
  last.current = input;
  useEffect(() => {
    if (ref.current) drawPair(ref.current, last.current);
  });
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const watch = new ResizeObserver(() => drawPair(el, last.current));
    watch.observe(el);
    return () => watch.disconnect();
  }, []);
  return <canvas ref={ref} role="img" aria-label={label} className={`block w-full rounded-lg bg-bg ${className}`} />;
}
