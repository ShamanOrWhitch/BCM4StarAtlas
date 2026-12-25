import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, X } from "lucide-react";
import { SAGE_CSS, SAGE_LANDMARKS, SAGE_RANGE, SAGE_STARS } from "@/data/sage-plane";
import { PLACES, inside, sectorAt, type Sector } from "@/data/galaxy";
import { FACTION_TONE } from "@/data/systems";

const KIND_COLOR = ["#e7e4dc", "#e15b4a", "#e6c15a", "#7eb6ff", "#ff8a4a"];
const NEAR = 26; // Pixels of a sector at which neighbours stand well apart.
type Cam = { x: number; y: number; k: number };
type Box = { x: number; y: number; w: number; h: number };

/**
 * The Galaxy: the whole SAGE plane. Every sector answers a click with a card beside it; nothing scrolls and no game starts
 * (BUG-123). Where several places stand under one finger, the first click comes closer.
 */
export function SagePlane({
  focus,
  onAim,
  onOpen,
  onSector,
}: {
  focus: "ONI" | "MUD" | "Ustur" | null;
  onAim: (id: string) => void;
  onOpen: (id: string) => void;
  /** Look into a sector in 3D. */
  onSector?: (target: { x: number; y: number; name: string; kind: number; size: number }) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cam = useRef<Cam>({ x: 0, y: 0, k: 4 });
  const fly = useRef(0);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef<{ x: number; y: number; cam: Cam; dist: number; moved: boolean } | null>(null);
  const hover = useRef<{ x: number; y: number } | null>(null);
  const drawRef = useRef<() => void>(() => {});
  const fitted = useRef(false);
  const [card, setCard] = useState<Sector | null>(null);
  const [spot, setSpot] = useState({ sx: 0, sy: 0, w: 1, h: 1 });
  const [find, setFind] = useState("");
  const chosen = useRef<Sector | null>(null);
  chosen.current = card;

  const sizeOf = () => ({ w: wrapRef.current?.clientWidth || 1, h: wrapRef.current?.clientHeight || 1 });
  const toScreen = (x: number, y: number) => {
    const { w, h } = sizeOf(), c = cam.current;
    return { sx: (x - c.x) * c.k + w / 2, sy: (c.y - y) * c.k + h / 2 };
  };
  const toWorld = (sx: number, sy: number) => {
    const { w, h } = sizeOf(), c = cam.current;
    return { x: (sx - w / 2) / c.k + c.x, y: c.y - (sy - h / 2) / c.k };
  };
  const wholeZoom = () => {
    const { w, h } = sizeOf();
    return Math.max(2, Math.min(w, h) / (SAGE_RANGE.max - SAGE_RANGE.min + 6));
  };

  drawRef.current = () => {
    const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const { w, h } = sizeOf(), dpr = Math.min(window.devicePixelRatio || 1, 2), { min, max } = SAGE_RANGE, k = cam.current.k;
    if (canvas.width !== Math.floor(w * dpr) || canvas.height !== Math.floor(h * dpr)) {
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#070b12";
    ctx.fillRect(0, 0, w, h);
    // Whose space it is: a soft light round each main station.
    for (const css of SAGE_CSS) {
      const p = toScreen(css.x, css.y), r = 15 * k, g = ctx.createRadialGradient(p.sx, p.sy, 0, p.sx, p.sy, r);
      g.addColorStop(0, FACTION_TONE[css.faction] + "55");
      g.addColorStop(1, FACTION_TONE[css.faction] + "00");
      ctx.fillStyle = g;
      ctx.fillRect(p.sx - r, p.sy - r, r * 2, r * 2);
    }
    const step = k >= 14 ? 1 : 10;
    ctx.strokeStyle = step === 1 ? "rgba(180,190,210,0.12)" : "rgba(180,190,210,0.2)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let g = min; g <= max + 1; g += step) {
      const a = toScreen(g - 0.5, max + 0.5), b = toScreen(g - 0.5, min - 0.5), c = toScreen(min - 0.5, g - 0.5), d = toScreen(max + 0.5, g - 0.5);
      ctx.moveTo(a.sx, a.sy); ctx.lineTo(b.sx, b.sy); ctx.moveTo(c.sx, c.sy); ctx.lineTo(d.sx, d.sy);
    }
    ctx.stroke();
    const a = toScreen(min - 0.5, max + 0.5), b = toScreen(max + 0.5, min - 0.5);
    ctx.strokeStyle = "rgba(196,163,90,0.55)";
    ctx.strokeRect(a.sx, a.sy, b.sx - a.sx, b.sy - a.sy);

    const cell = (x: number, y: number, fill: string, stroke: string) => {
      const p = toScreen(x, y), s = Math.max(k, 16);
      ctx.fillStyle = fill; ctx.fillRect(p.sx - s / 2, p.sy - s / 2, s, s);
      ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.strokeRect(p.sx - s / 2, p.sy - s / 2, s, s);
    };
    if (hover.current) cell(hover.current.x, hover.current.y, "rgba(255,255,255,0.05)", "rgba(255,255,255,0.35)");
    const now = chosen.current;
    if (now) cell(now.x, now.y, "rgba(230,193,90,0.14)", "#e6c15a");

    const taken: Box[] = [];
    const free = (box: Box) => box.x >= 2 && box.x + box.w <= w - 2 && !taken.some((t) => box.x < t.x + t.w && box.x + box.w > t.x && box.y < t.y + t.h && box.y + box.h > t.y);
    for (const star of SAGE_STARS) {
      const p = toScreen(star.x, star.y), r = Math.max(2.5, Math.min(k * 0.42, 11, (star.size / 5000) * Math.max(1, k / 7)));
      const glow = ctx.createRadialGradient(p.sx, p.sy, r * 0.4, p.sx, p.sy, r * 2.4);
      glow.addColorStop(0, KIND_COLOR[star.kind] + "88"); glow.addColorStop(1, KIND_COLOR[star.kind] + "00");
      ctx.fillStyle = glow; ctx.beginPath(); ctx.arc(p.sx, p.sy, r * 2.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = KIND_COLOR[star.kind]; ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
    }
    for (const mark of SAGE_LANDMARKS) {
      const p = toScreen(mark.x, mark.y), r = Math.max(4, Math.min(11, k * 0.36));
      ctx.fillStyle = mark.color; ctx.beginPath(); ctx.arc(p.sx, p.sy, r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = "#f4efe4"; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath(); ctx.ellipse(p.sx, p.sy, r * 1.6, r * 0.45, -0.35, 0, Math.PI * 2); ctx.stroke();
      taken.push({ x: p.sx - r, y: p.sy - r, w: r * 2, h: r * 2 });
    }
    for (const css of SAGE_CSS) {
      const p = toScreen(css.x, css.y), r = Math.max(7, Math.min(13, k * 0.42));
      ctx.beginPath();
      for (let i = 0; i < 6; i += 1) { const t = Math.PI / 6 + (i * Math.PI) / 3; ctx.lineTo(p.sx + Math.cos(t) * r, p.sy + Math.sin(t) * r); }
      ctx.closePath(); ctx.fillStyle = FACTION_TONE[css.faction]; ctx.fill(); ctx.strokeStyle = "#f4efe4"; ctx.lineWidth = 1.5; ctx.stroke();
      taken.push({ x: p.sx - r, y: p.sy - r, w: r * 2, h: r * 2 });
    }
    // Names: the stations first, then the named sectors, then planets; one that would lie on another waits for a closer look.
    const names = [
      ...SAGE_CSS.map((c) => ({ x: c.x, y: c.y, text: c.faction, tone: FACTION_TONE[c.faction], size: 15 })),
      ...PLACES.filter((p) => k >= NEAR || !SAGE_CSS.some((c) => c.x === p.x && c.y === p.y)).map((p) => ({ x: p.x, y: p.y, text: p.title, tone: p.faction ? FACTION_TONE[p.faction] : "#d8d3c6", size: 13 })),
    ];
    ctx.textBaseline = "middle";
    ctx.textAlign = "left";
    for (const n of names) {
      const p = toScreen(n.x, n.y);
      if (p.sx < -80 || p.sx > w + 80 || p.sy < -20 || p.sy > h + 20) continue;
      ctx.font = `600 ${n.size}px Rajdhani, sans-serif`;
      const tw = ctx.measureText(n.text).width, gap = Math.max(12, k * 0.45), hh = n.size + 3;
      const place = [{ x: p.sx + gap, y: p.sy - hh / 2 }, { x: p.sx - gap - tw, y: p.sy - hh / 2 }, { x: p.sx - tw / 2, y: p.sy + gap }, { x: p.sx - tw / 2, y: p.sy - gap - hh }].map((q) => ({ ...q, w: tw, h: hh })).find(free);
      if (!place) continue;
      taken.push(place);
      ctx.lineWidth = 3; ctx.strokeStyle = "#070b12"; ctx.strokeText(n.text, place.x, place.y + hh / 2);
      ctx.fillStyle = n.tone; ctx.fillText(n.text, place.x, place.y + hh / 2);
    }
    if (now) { const p = toScreen(now.x, now.y); setSpot((o) => (o.sx === p.sx && o.sy === p.sy && o.w === w && o.h === h ? o : { ...p, w, h })); }
  };

  function flyTo(x: number, y: number, k: number) {
    cancelAnimationFrame(fly.current);
    const from = { ...cam.current }, begin = performance.now(), long = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 420;
    const tick = (t: number) => {
      const s = Math.min(1, (t - begin) / long), e = s * s * (3 - 2 * s);
      cam.current = { x: from.x + (x - from.x) * e, y: from.y + (y - from.y) * e, k: from.k * (k / from.k) ** e };
      drawRef.current();
      if (s < 1) fly.current = requestAnimationFrame(tick);
    };
    fly.current = requestAnimationFrame(tick);
  }
  function show(x: number, y: number) {
    const next = sectorAt(x, y);
    chosen.current = next;
    setCard(next);
    if (next.css) onAim(next.css.id);
    drawRef.current();
  }
  function zoom(factor: number, sx?: number, sy?: number) {
    cancelAnimationFrame(fly.current);
    const { w, h } = sizeOf(), px = sx ?? w / 2, py = sy ?? h / 2, before = toWorld(px, py);
    cam.current = { ...cam.current, k: Math.min(64, Math.max(wholeZoom() * 0.8, cam.current.k * factor)) };
    const after = toWorld(px, py);
    cam.current.x += before.x - after.x;
    cam.current.y += before.y - after.y;
    drawRef.current();
  }
  function press(sx: number, sy: number) {
    const all = [...SAGE_CSS, ...PLACES, ...SAGE_STARS].map((p) => { const s = toScreen(p.x, p.y); return { x: p.x, y: p.y, d: Math.hypot(s.sx - sx, s.sy - sy) }; }).filter((p) => p.d <= 16).sort((a, b) => a.d - b.d);
    const apart = new Set(all.map((p) => p.x + "," + p.y));
    if (apart.size > 1 && cam.current.k < NEAR) { setCard(null); chosen.current = null; flyTo(all[0].x, all[0].y, NEAR + 8); return; }
    if (all.length && cam.current.k < NEAR) { show(all[0].x, all[0].y); return; }
    const at = toWorld(sx, sy), x = Math.round(at.x), y = Math.round(at.y);
    if (inside(x, y)) show(x, y); else { chosen.current = null; setCard(null); drawRef.current(); }
  }

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const fit = () => {
      const { w, h } = sizeOf();
      if (w < 20 || h < 20) return;
      const hide = document.getElementById("galia-sage-fallback");
      if (hide) hide.style.display = "none";
      if (!fitted.current) { fitted.current = true; cam.current = { x: 0, y: 0, k: wholeZoom() }; }
      drawRef.current();
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(wrap);
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = wrap.getBoundingClientRect();
      zoom(Math.exp(-event.deltaY * 0.0013), event.clientX - rect.left, event.clientY - rect.top);
    };
    const canvas = canvasRef.current;
    canvas?.addEventListener("wheel", onWheel, { passive: false });
    return () => { ro.disconnect(); canvas?.removeEventListener("wheel", onWheel); cancelAnimationFrame(fly.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { drawRef.current(); }, [card, focus]);

  const list = useMemo(() => {
    const t = find.trim().toLowerCase(), xy = t.match(/^\[?\s*(-?\d{1,2})\s*[,; ]\s*(-?\d{1,2})\s*\]?$/);
    if (xy && inside(+xy[1], +xy[2])) { const s = sectorAt(+xy[1], +xy[2]); return [{ x: s.x, y: s.y, title: s.title, note: `${s.x}, ${s.y}`, faction: s.faction }]; }
    return PLACES.filter((p) => !t || (p.title + " " + p.note + " " + (p.faction ?? "")).toLowerCase().includes(t));
  }, [find]);

  const wide = spot.w >= 720, cardW = 300, right = spot.sx + 26 + cardW < spot.w - 8;
  const cardStyle = wide
    ? { width: cardW, left: Math.max(8, right ? spot.sx + 26 : spot.sx - 26 - cardW), top: Math.max(8, Math.min(spot.h - 330, spot.sy - 70)), maxHeight: spot.h - 16 }
    : { left: 8, right: 8, bottom: 8, maxHeight: spot.h * 0.5 };
  const visible = !wide || (spot.sx > -20 && spot.sx < spot.w + 20 && spot.sy > -20 && spot.sy < spot.h + 20);
  const look = (s: Sector) => {
    if (s.css && !s.lore) onOpen(s.css.id);
    else onSector?.({ x: s.x, y: s.y, name: s.title, kind: s.star?.kind ?? 2, size: s.star?.size ?? 9000 });
  };

  return (
    <div className="absolute inset-0 flex bg-[#070b12]">
      <aside className="hidden w-56 shrink-0 flex-col border-r border-line bg-surface/70 md:flex">
        <input value={find} onChange={(event) => setFind(event.target.value)} placeholder="Найти: Segal или -38, 25" aria-label="Найти сектор"
          className="m-2 h-10 rounded-lg border border-line bg-bg px-3 text-sm" />
        <ul className="min-h-0 flex-1 overflow-y-auto px-2 pb-2">
          {list.map((p) => (
            <li key={p.x + "," + p.y + p.title}>
              <button type="button" onClick={() => { show(p.x, p.y); flyTo(p.x, p.y, NEAR + 4); }}
                className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-md px-3 text-left hover:bg-surface-2/60 ${card?.x === p.x && card.y === p.y ? "bg-surface-2 text-fg" : "text-muted"}`}>
                <span className="truncate font-display" style={p.faction ? { color: FACTION_TONE[p.faction] } : undefined}>{p.title}</span>
                <span className="shrink-0 font-mono text-[10px] text-faint">{p.note}</span>
              </button>
            </li>
          ))}
          {list.length === 0 ? <li className="px-3 py-2 text-sm text-muted">Такого сектора нет</li> : null}
        </ul>
      </aside>
      <div ref={wrapRef} className="relative min-w-0 flex-1 overflow-hidden" data-galaxy-map>
        <canvas
          ref={canvasRef}
          className="absolute inset-0 h-full w-full cursor-crosshair"
          style={{ touchAction: "none" }}
          role="application"
          aria-label="Карта Galaxy: нажми на сектор"
          onPointerDown={(event) => {
            cancelAnimationFrame(fly.current);
            event.currentTarget.setPointerCapture(event.pointerId);
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const all = [...pointers.current.values()], two = all.length === 2;
            drag.current = { x: event.clientX, y: event.clientY, cam: { ...cam.current }, dist: two ? Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y) : 0, moved: two };
          }}
          onPointerMove={(event) => {
            const rect = event.currentTarget.getBoundingClientRect(), held = drag.current;
            if (!held) {
              const at = toWorld(event.clientX - rect.left, event.clientY - rect.top), x = Math.round(at.x), y = Math.round(at.y), next = inside(x, y) && event.pointerType !== "touch" ? { x, y } : null;
              if (next?.x !== hover.current?.x || next?.y !== hover.current?.y) { hover.current = next; drawRef.current(); }
              return;
            }
            if (!pointers.current.has(event.pointerId)) return;
            pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
            const all = [...pointers.current.values()];
            if (all.length === 2 && held.dist > 0) {
              const dist = Math.hypot(all[0].x - all[1].x, all[0].y - all[1].y);
              zoom(dist / held.dist, (all[0].x + all[1].x) / 2 - rect.left, (all[0].y + all[1].y) / 2 - rect.top);
              held.dist = dist;
              return;
            }
            const dx = event.clientX - held.x, dy = event.clientY - held.y;
            if (Math.hypot(dx, dy) > 5) held.moved = true;
            if (!held.moved) return;
            cam.current.x = Math.max(SAGE_RANGE.min, Math.min(SAGE_RANGE.max, held.cam.x - dx / cam.current.k));
            cam.current.y = Math.max(SAGE_RANGE.min, Math.min(SAGE_RANGE.max, held.cam.y + dy / cam.current.k));
            drawRef.current();
          }}
          onPointerUp={(event) => {
            const held = drag.current, rect = event.currentTarget.getBoundingClientRect();
            pointers.current.delete(event.pointerId);
            drag.current = null;
            if (held && !held.moved) press(event.clientX - rect.left, event.clientY - rect.top);
          }}
          onPointerCancel={(event) => { pointers.current.delete(event.pointerId); drag.current = null; }}
          onPointerLeave={() => { if (hover.current) { hover.current = null; drawRef.current(); } }}
        />
        <div className="absolute top-3 right-3 z-20 flex flex-col gap-2">
          <button type="button" aria-label="Ближе" onClick={() => zoom(1.5)} className="flex size-11 items-center justify-center rounded-lg border border-line bg-surface"><Plus className="size-5" /></button>
          <button type="button" aria-label="Дальше" onClick={() => zoom(1 / 1.5)} className="flex size-11 items-center justify-center rounded-lg border border-line bg-surface"><Minus className="size-5" /></button>
          <button type="button" onClick={() => { setCard(null); chosen.current = null; flyTo(0, 0, wholeZoom()); }} className="h-11 rounded-lg border border-line bg-surface px-2 font-display text-xs">Вся</button>
        </div>
        {card && visible ? (
          <section data-sector-card={`${card.x},${card.y}`} className="absolute z-30 overflow-y-auto rounded-xl border border-brass-dim bg-surface p-3 shadow-2xl" style={cardStyle}>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <h2 className="font-display text-xl leading-tight font-semibold" style={card.faction ? { color: FACTION_TONE[card.faction] } : undefined}>{card.title}</h2>
                <p className="font-mono text-xs text-muted">[{card.x}, {card.y}]{card.faction ? " · " + card.faction : ""}</p>
              </div>
              <button type="button" aria-label="Закрыть" onClick={() => { chosen.current = null; setCard(null); }} className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-line"><X className="size-4" /></button>
            </div>
            {card.facts.length ? <p className="mt-2 text-sm text-fg">{card.facts.join(" · ")}</p> : null}
            <p className="mt-2 text-sm text-muted">{card.about}</p>
            <p className="mt-3 font-display text-xs tracking-wide text-brass">Рядом</p>
            <div className="mt-1 flex flex-wrap gap-1.5">
              {card.near.map((n) => (
                <button key={n.title} type="button" onClick={() => { show(n.x, n.y); flyTo(n.x, n.y, Math.max(cam.current.k, NEAR)); }} className="rounded-md border border-line px-2 py-1.5 text-sm">
                  {n.title} <span className="text-faint">{n.cells}</span>
                </button>
              ))}
            </div>
            {onSector && (card.star || card.lore || card.mark || card.css) ? (
              <button type="button" data-sector-open onClick={() => look(card)} className="mt-3 h-11 w-full rounded-lg border border-brass-dim bg-surface-2 font-display">Заглянуть в сектор</button>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
