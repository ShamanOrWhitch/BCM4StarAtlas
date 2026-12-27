import { useEffect, useRef } from "react";
import type { Frame } from "@/lib/trobot/chart";
import { mountChart, type Desk, type DeskInput } from "@/lib/trobot/chart-desk";

/** store: the name under which the lines drawn by the reader are remembered in this browser. */
export function PairChart({ label, className, store, start, ...input }: DeskInput & { label: string; className: string; store: string; start?: Frame }) {
  const host = useRef<HTMLDivElement | null>(null);
  const desk = useRef<Desk | null>(null);
  const last = useRef(input);
  last.current = input;
  useEffect(() => {
    if (!host.current) return;
    const made = mountChart(host.current, {
      label, store, start,
      skin: {
        row: "mb-2 flex flex-wrap gap-1",
        key: "h-11 min-w-11 rounded-lg border border-line bg-surface-2 px-3 font-display text-sm text-fg",
        on: "!border-brass !text-brass",
        canvas: `block w-full cursor-crosshair rounded-lg bg-bg outline-none focus-visible:ring-1 focus-visible:ring-brass ${className}`,
      },
    });
    desk.current = made;
    made.set(last.current);
    return () => {
      made.free();
      desk.current = null;
    };
  }, [label, store, start, className]);
  useEffect(() => {
    desk.current?.set(last.current);
  });
  return <div ref={host} />;
}
