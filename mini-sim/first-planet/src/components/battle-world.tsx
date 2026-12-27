import { useEffect, useRef, useState } from "react";
import { activeKeys, bindKeyboard } from "@/game/input";
import { TouchPad, useTouchDevice } from "./touch-pad";
import { useInputKind } from "./use-input-kind";
import { bindGamepad } from "@/game/gamepad";
import { FACTIONS, createBattle, type FactionId, type Standing } from "@/game/battle/battle";
import { createBattleScene } from "@/game/battle/battle-scene";

/**
 * The faction battle at the centre of the map (IDEA-035/036). First the fight is watched from outside;
 * "Влететь" puts the player in it on the one ship core: W/S thrust, A/D turn, R/F nose up/down,
 * Q/E strafe, Space fire, Shift boost, G by a wreck to take it apart.
 */
type Hud = {
  phase: "watch" | "fly";
  hp: number;
  hpMax: number;
  standing: Record<FactionId, Standing>;
  debt: Record<FactionId, number>;
  kills: Record<FactionId, number>;
  alive: Record<FactionId, number>;
  downs: number;
  note: string;
  salvage: { metal: number; parts: number };
  salvaging: number | null;
};

const STANDING_TEXT: Record<Standing, string> = {
  neutral: "нейтрал",
  angry: "мстит",
  forgiven: "отошёл, помнит",
  war: "война до конца",
};
const STANDING_COLOUR: Record<Standing, string> = {
  neutral: "text-slate-300",
  angry: "text-amber-300",
  forgiven: "text-sky-300",
  war: "text-red-400",
};

export function BattleWorld({
  live = true,
  onReady,
  onLoadError,
}: {
  live?: boolean;
  onReady?: () => void;
  onLoadError?: (error: unknown) => void;
}) {
  const inputKind = useInputKind(live);
  const touch = useTouchDevice() && inputKind === "touch";
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<ReturnType<typeof createBattle> | null>(null);
  const liveRef = useRef(live);
  const [hud, setHud] = useState<Hud | null>(null);
  const [error, setError] = useState("");
  liveRef.current = live;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let view: ReturnType<typeof createBattleScene>;
    const game = createBattle(Date.now() >>> 0);
    gameRef.current = game;
    try {
      view = createBattleScene(canvas, game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть бой фракций");
      onLoadError?.(err);
      return;
    }
    (window as unknown as { __BCM_BATTLE_QA__?: unknown }).__BCM_BATTLE_QA__ = { game };
    const unbindKeys = bindKeyboard(window);
    const unbindPad = bindGamepad(window, "battle");
    let frame = 0;
    let last = performance.now();
    let lastHud = 0;
    let readySent = false;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const k = activeKeys();
      const has = (...codes: string[]) => codes.some((c) => k.has(c));
      if (liveRef.current) {
        game.step(dt, {
          thrust: has("KeyW", "ArrowUp") ? 1 : has("KeyS", "ArrowDown") ? -0.6 : 0,
          yaw: (has("KeyD", "ArrowRight") ? 1 : 0) - (has("KeyA", "ArrowLeft") ? 1 : 0),
          pitch: (has("KeyR") ? 1 : 0) - (has("KeyF") ? 1 : 0),
          strafe: (has("KeyE") ? 1 : 0) - (has("KeyQ") ? 1 : 0),
          boost: has("ShiftLeft", "ShiftRight") ? 1 : 0,
          fire: has("Space"),
          salvage: has("KeyG"),
        });
      }
      view.frame(now);
      if (!readySent) { readySent = true; onReady?.(); }
      if (now - lastHud > 120) {
        lastHud = now;
        const s = game.state;
        const alive = { mud: 0, oni: 0, ustur: 0 } as Record<FactionId, number>;
        s.ships.forEach((x) => { if (x.hp > 0) alive[x.faction] += 1; });
        setHud({
          phase: s.phase,
          hp: s.hp,
          hpMax: s.hpMax,
          standing: { ...s.standing },
          debt: { ...s.debt },
          kills: { ...s.kills },
          alive,
          downs: s.downs,
          note: s.noteFor > 0 ? s.note : "",
          salvage: { ...s.salvage },
          salvaging: s.salvaging ? s.salvaging.done : null,
        });
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      unbindKeys();
      unbindPad();
      view.dispose();
    };
  }, []);

  const panel = "rounded-2xl bg-slate-900/80 px-4 py-3 text-slate-100 shadow-lg backdrop-blur";
  const ids = Object.keys(FACTIONS) as FactionId[];

  return (
    <div className="relative h-full w-full overflow-hidden bg-black" data-bcm-planet="battle" data-battle-input={inputKind}>
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {error ? <div className={`${panel} absolute left-4 top-4`}>{error}</div> : null}
      {hud ? (
        <div className={`${panel} absolute right-4 top-4 text-sm`} data-battle-factions>
          <div className="text-xs uppercase tracking-widest text-slate-400">Центр карты · [0, 0]</div>
          {ids.map((id) => (
            <div key={id} className="mt-1 flex items-center gap-2">
              <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: "#" + FACTIONS[id].color.toString(16).padStart(6, "0") }} />
              <span className="w-12 font-semibold">{FACTIONS[id].name}</span>
              <span className="text-xs text-slate-400">в строю {hud.alive[id]} · сбил {hud.kills[id]}</span>
              <span className={`text-xs ${STANDING_COLOUR[hud.standing[id]]}`} data-battle-standing={id}>
                {STANDING_TEXT[hud.standing[id]]}{hud.standing[id] === "angry" ? ` (ещё ${hud.debt[id]})` : ""}
              </span>
            </div>
          ))}
        </div>
      ) : null}
      {hud && hud.phase === "watch" ? (
        <div className={`${panel} absolute bottom-6 left-1/2 w-[min(92vw,560px)] -translate-x-1/2`} data-battle-watch data-gamepad-menu>
          <div className="text-lg font-bold">Бой фракций у астероидной сборки</div>
          <p className="mt-1 text-sm leading-snug">
            MUD, ONI и Ustur дерутся друг с другом. Тебя не трогают, пока ты не стреляешь. Первый выстрел в фракцию — вызов: её корабли возьмут
            четверть твоего корпуса и отойдут. Второй выстрел — война до конца.
          </p>
          <button type="button" data-battle-launch
            className="mt-3 rounded-xl border border-amber-300/60 bg-slate-800 px-4 py-2 font-semibold hover:bg-slate-700 focus:outline focus:outline-2 focus:outline-amber-300"
            onClick={() => gameRef.current?.launch()}>
            {inputKind === "pad" ? "A · Влететь" : "Влететь"}
          </button>
          <div className="mt-2 text-xs text-slate-400" data-battle-hint>{inputKind === "pad"
            ? "Левый стик — тяга и поворот · правый вверх/вниз — наклон носа · LB/X — вбок · A — огонь · RB — форсаж · удерживай R3 у обломка"
            : touch ? "Стик — тяга и поворот · Нос ↑/↓ — наклон · Сдвиг ←/→ — вбок · удерживай «Разбор» у обломка"
            : "W/S — тяга · A/D — поворот · R/F — нос вверх/вниз · Q/E — вбок · Пробел — огонь · Shift — форсаж · G у обломка — разобрать"}</div>
        </div>
      ) : null}
      {hud && hud.phase === "fly" ? (
        <div className={`${panel} absolute left-4 top-4 text-sm`} data-battle-hud>
          <div className="font-semibold">Корпус {hud.hp}/{hud.hpMax}</div>
          <div className="mt-1 h-1.5 w-40 overflow-hidden rounded bg-slate-700">
            <div className="h-full bg-emerald-400" style={{ width: `${(100 * hud.hp) / Math.max(1, hud.hpMax)}%` }} />
          </div>
          {hud.downs ? <div className="mt-1 text-xs text-slate-400">Сбит раз: {hud.downs}</div> : null}
          <div className="mt-1 text-xs text-slate-300" data-battle-salvage>Металл {hud.salvage.metal} · детали {hud.salvage.parts}</div>
          {hud.salvaging != null ? (
            <div className="mt-1 h-1.5 w-40 overflow-hidden rounded bg-slate-700" data-battle-salvaging>
              <div className="h-full bg-amber-300" style={{ width: `${Math.round(hud.salvaging * 100)}%` }} />
            </div>
          ) : null}
        </div>
      ) : null}
      {live && touch && hud?.phase === "fly" ? (
        <TouchPad row stick={{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"}}
          buttons={[{code:"Space",label:"Огонь",primary:true},{code:"KeyR",label:"Нос ↑"},{code:"KeyF",label:"Нос ↓"}]}
          extras={[{code:"KeyQ",label:"Сдвиг ←"},{code:"KeyE",label:"Сдвиг →"},
            {code:"ShiftLeft",label:"Форсаж"},{code:"KeyG",label:"Разбор"}]} />
      ) : null}
      {hud && hud.note ? <div className={`${panel} absolute pointer-events-none ${touch ? "top-24 left-4 w-[32%] !px-2 !py-1 text-xs" : "bottom-24 left-1/2 -translate-x-1/2 max-w-xl text-sm"}`}>{hud.note}</div> : null}
    </div>
  );
}
