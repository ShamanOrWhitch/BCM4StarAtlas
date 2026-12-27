import { useEffect, useRef, useState } from "react";
import { TouchPad, useTouchDevice } from "./touch-pad";
import { useInputKind } from "./use-input-kind";
import { activeKeys, bindKeyboard } from "@/game/input";
import { bindGamepad } from "@/game/gamepad";
import { createSectorScene, type SectorInfo, type SectorNeighbour } from "@/game/sector/sector-scene";

/**
 * An open space sector of its own kind (sector-kinds.js, owner 29.11.2026). The ship flies in it on the one
 * ship core: W/S thrust, A/D turn, R/F nose up/down, Q/E strafe, Shift boost. The Warp will open this for far
 * sectors instead of the test asteroid once its files are back from the owner and Dr Arena.
 */
type ShipCore = {
  create: (profile: string, opts: object) => Body;
  step: (ship: Body, intent: object, dt: number, world: unknown) => Body;
  openWorld: () => unknown;
};
type Body = { position: { x: number; y: number; z: number }; velocity: { x: number; y: number; z: number }; forward: { x: number; y: number; z: number }; up: { x: number; y: number; z: number }; bank: number; speed: number };

type Kinds = { at: (x: number, y: number) => SectorInfo; neighbours: (x: number, y: number, span?: number) => SectorNeighbour[] };
const kinds = () => (globalThis as unknown as { BCMSectorKinds?: Kinds }).BCMSectorKinds ?? null;
export function sectorInfo(x: number, y: number): SectorInfo | null {
  const k = kinds();
  return k ? k.at(x, y) : null;
}

export function SectorWorld({
  sector,
  onReady,
  onLoadError,
}: {
  sector: { x: number; y: number };
  onReady?: () => void;
  onLoadError?: (error: unknown) => void;
}) {
  const kind = useInputKind(true);
  const touch = useTouchDevice() && kind === "touch";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [info] = useState(() => sectorInfo(sector.x, sector.y));
  const [error, setError] = useState(info ? "" : "sector-kinds.js не загружен на странице");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !info) return;
    const core = (globalThis as unknown as { BCMShipCore?: ShipCore }).BCMShipCore;
    if (!core) { setError("ship-core.js не загружен на странице"); return; }
    const world = core.openWorld();
    const ship = core.create("space", { position: { x: 0, y: 60, z: 950 }, forward: { x: 0, y: -0.05, z: -1 }, up: { x: 0, y: 1, z: 0 } });
    let view: ReturnType<typeof createSectorScene>;
    try {
      view = createSectorScene(canvas, info, () => ship, kinds()?.neighbours(info.x, info.y, 2) ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть сектор");
      onLoadError?.(err);
      return;
    }
    (window as unknown as { __BCM_SECTOR_QA__?: unknown }).__BCM_SECTOR_QA__ = { info, ship };
    const unbindKeys = bindKeyboard(window);
    const unbindPad = bindGamepad(window, "sector");
    let frame = 0;
    let last = performance.now();
    let readySent = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = activeKeys();
      const has = (...codes: string[]) => codes.some((c) => k.has(c));
      core.step(ship, {
        thrust: has("KeyW", "ArrowUp") ? 1 : has("KeyS", "ArrowDown") ? -0.6 : 0,
        yaw: (has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0),
        pitch: (has("KeyR") ? 1 : 0) - (has("KeyF") ? 1 : 0),
        strafe: (has("KeyE") ? 1 : 0) - (has("KeyQ") ? 1 : 0),
        boost: has("ShiftLeft", "ShiftRight") ? 1 : 0,
      }, dt, world);
      view.frame(now);
      if (!readySent) { readySent = true; onReady?.(); }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      unbindKeys();
      unbindPad();
      view.dispose();
    };
  }, [info]);

  const panel = "rounded-2xl bg-slate-900/80 px-4 py-3 text-slate-100 shadow-lg backdrop-blur";
  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-bcm-planet="sector" data-sector-kind={info?.kind}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {error ? <div className={`${panel} absolute left-4 top-4`}>{error}</div> : null}
      {info ? (
        <div className={`${panel} absolute left-4 top-4 ${touch ? "max-w-[55%] !py-2 text-xs" : "max-w-sm text-sm"}`} data-sector-card>
          <div className="text-xs uppercase tracking-widest text-slate-400">Сектор [{info.x}, {info.y}]</div>
          <div className="text-lg font-bold">{info.title}</div>
          <div className="mt-1 leading-snug text-slate-300">{info.note}</div>
          {info.maze ? (
            <div className="mt-2 text-xs text-amber-200">Учебный астероид у старта: здесь Warp открывает лабиринт с Ring.</div>
          ) : (
            <div className="mt-2 text-xs text-slate-400">
              Пираты «Жанжак»: {info.pirates < 0.15 ? "редко" : info.pirates < 0.35 ? "бывают" : "часто"}
            </div>
          )}
          <div data-sector-hint={kind} className="mt-2 text-xs text-slate-300">
            {kind === "pad" ? "Левый стик — тяга и поворот · правый вверх/вниз — наклон носа · LB/X — вбок · RB — форсаж"
              : touch ? "Стик — тяга и поворот · Нос ↑/↓ — наклон · Сдвиг ←/→ — вбок"
              : "W/S — тяга · A/D — поворот · R/F — нос · Q/E — вбок · Shift — форсаж"}
          </div>
        </div>
      ) : null}
      {touch && info && !error ? (
        <TouchPad row stick={{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"}}
          buttons={[{code:"ShiftLeft",label:"Форсаж",primary:true},{code:"KeyR",label:"Нос ↑"},{code:"KeyF",label:"Нос ↓"}]}
          extras={[{code:"KeyQ",label:"Сдвиг ←"},{code:"KeyE",label:"Сдвиг →"}]} />
      ) : null}
    </div>
  );
}
