import { useEffect, useRef, useState } from "react";
import { Flag, Gauge, Pause, RotateCcw, Volume2, VolumeX } from "lucide-react";
import { activeKeys, bindKeyboard, readDrive, setForced, tiltEnabled, toggleTilt } from "@/game/input";
import { bindGamepad } from "@/game/gamepad";
import { pitWork, createRace, type Hud, type ItemKind, type Race, type RaceCourse } from "@/game/sim";
import { ROOF_ID } from "@/game/race-open-world";
import { KIND_NAMES, MAX_RACE_LEVEL, RACE_KINDS, loadRaceKind, loadRaceLevel, raceModeFor, recordRaceWin, saveRaceKind, type RaceKind } from "@/game/race-modes";
import { createWorld, paintMap, type Phase, type FleetStatus } from "@/game/world";
import { TouchPad, useTouchDevice } from "./touch-pad";
import { useInputKind } from "./use-input-kind";
import { raceControlText, raceItemControlText, requestPandaControls } from "@/game/island/control-hints";

const ITEM_CARD: { id: ItemKind; name: string; use: string; mark: string }[] = [
  { id: "solar", name: "Солнце", use: "рывок", mark: "●" },
  { id: "slick", name: "Плёнка", use: "масло назад", mark: "▬" },
  { id: "pulse", name: "Импульс", use: "тормоз впереди", mark: "✦" },
];
/** Derby pickups (owner 29.11.2026): shown on the panel in the derby. */
const DERBY_CARD: { id: ItemKind; name: string; use: string; mark: string }[] = [
  { id: "repair", name: "Починка", use: "+35 корпуса", mark: "✚" },
  { id: "armour", name: "Броня", use: "10 с урон вдвое меньше", mark: "◆" },
  { id: "ram", name: "Таранный нос", use: "10 с удар сильнее", mark: "▲" },
];

function formatTime(t: number) {
  if (!(t > 0)) return "0:00.0";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  const tenth = Math.floor((t % 1) * 10);
  return `${m}:${s.toString().padStart(2, "0")}.${tenth}`;
}

const EMPTY: Hud = {
  lap: 1,
  time: 0,
  lapTime: 0,
  bestLap: 0,
  storedBest: 0,
  speed: 0,
  place: 1,
  total: 4,
  item: null,
  drift: 0,
  boosting: false,
  wrong: false,
  rows: [],
  go: 0,
  mode: "laps",
  timeLeft: 0,
  wrecked: 0,
  result: null,
  title: "",
  map: "",
  rules: "",
  level: 1,
  laps: 3,
  penalty: 0,
  missed: 0,
  out: false,
  nextGate: -1,
  hazard: null,
  hull: 100,
  engine: 100,
  misfire: false,
  pitting: false,
  pitNear: false,
};

type FleetFrame = FleetStatus & { time: number; go: number; phase: Phase };
export type RaceFailure = { message: string; phase: Phase; frame: number };
function raceFailure(phase: Phase, frame: number): RaceFailure {
  return { message: "Не удалось продолжить гонку. Вернитесь на остров.", phase, frame };
}

export function ShoalRace({
  onLeave,
  onStartAudio,
  onReady,
  onLoadError,
  onRuntimeError,
  seed = 0,
  planet,
}: { onLeave?: () => void; onStartAudio?: () => void; onReady?: () => void; onLoadError?: (error: unknown, detail?: RaceFailure) => void; onRuntimeError?: (error: unknown, detail: RaceFailure) => void; seed?: number; planet?: string } = {}) {
  const raceSeed = Number(seed) >>> 0;
  // Each planet has its own form of the race and its own level (race-modes.ts).
  const [level, setLevel] = useState(() => loadRaceLevel(planet));
  const [crewReward, setCrewReward] = useState(false);
  const [unlocked, setUnlocked] = useState(0);
  // Owner 20.11.2026 (#143): any mode on any planet, picked before the start; 29.11.2026: Fable's default is the derby.
  const [kind, setKind] = useState<RaceKind>(() => loadRaceKind(planet));
  const [course,setCourse]=useState<RaceCourse>(planet==="first"?"world":"classic");
  const look = raceModeFor(planet, level, kind);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const phaseRef = useRef<Phase>("gate");
  const viewRef = useRef(0);
  const camHeld = useRef(false);
  const raceRef = useRef<Race | null>(null);
  const [phase, setPhase] = useState<Phase>("gate");
  const [hud, setHud] = useState<Hud>(EMPTY);
  const fleetRef = useRef(false);
  const [fleet, setFleet] = useState<FleetStatus>({ready:false, failed:false, models:0, fallback:0, visibleShips:0, visibleFallback:0, loaded:0, total:0});
  const [runtimeError, setRuntimeError] = useState<string | null>(null);
  const errorButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (runtimeError === null) return;
    errorButton.current?.focus();
    // The race input loop has been unbound. Only the error menu owns the pad.
    const unbindMenu = bindGamepad(window, "race");
    const exit = (event: KeyboardEvent) => {
      if (event.code === "Escape" && !event.repeat) errorButton.current?.click();
    };
    window.addEventListener("keydown", exit);
    return () => { unbindMenu(); window.removeEventListener("keydown", exit); };
  }, [runtimeError]);
  const [muted, setMuted] = useState(false);
  const [tilt, setTilt] = useState(false);
  // Touch controls are shown by the device, not by a CSS class (owner 23.11.2026).
  const touchDevice = useTouchDevice();
  const inputKind = useInputKind(true);
  const touchRace = touchDevice && inputKind === "touch" && phase === "race";
  const mutedRef = useRef(false);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setRuntimeError(null);
    let race: Race, world: ReturnType<typeof createWorld>;
    try {
      race = createRace(raceSeed, planet, undefined, kind,course);
      world = createWorld(canvas, race);
    } catch (error) {
      const detail = raceFailure(phaseRef.current, 0);
      console.error("BCM race initialization failed", error);
      setRuntimeError(detail.message);
      onLoadError?.(error, detail);
      return;
    }
    raceRef.current = race;
    fleetRef.current = false;
    setFleet(world.fleetStatus());
    const unbindKeys = bindKeyboard(window);
    const unbindPad = bindGamepad(window, "race");
    const unbind = () => { unbindKeys(); unbindPad(); };
    let audio: { ctx: AudioContext; osc: OscillatorNode; gain: GainNode } | null = null;

    let renderedFrames = 0, readyCalls = 0;
    let firstFleetFrame: FleetFrame | null = null;
    const probe = {
      getYaw: () => race.cars[0].yaw,
      getCamera: () => viewRef.current,
      getSpeed: () => race.cars[0].speed,
      setKeys: (codes: string[]) => setForced(codes),
      // QA (derby, 29.11.2026): the race itself, to stage a ram in Planet Lab.
      race,
      getFleet: () => ({ ...world.fleetStatus(), time: race.time, go: race.go, phase: phaseRef.current, renderedFrames, readyCalls, firstFrame: firstFleetFrame }),
      getMemory: () => world.memoryStatus(),
      auditSharedResources: () => world.auditSharedResources(),
      hazardStatus: () => world.hazardStatus(),
      auditHazards: () => world.auditHazards(),
      gateStatus: () => world.gateStatus(),
      auditGates: () => world.auditGates(),
      landmarkStatus: () => world.landmarkStatus(),
      raceDecorStatus: () => world.raceDecorStatus(),
      raceShoreStatus: () => world.raceShoreStatus(),
      auditLandmark: () => world.auditLandmark(),
      auditPrograms: () => world.auditPrograms(),
      rebuildForProbe: () => world.rebuildForProbe(race),
      disposeForProbe: (failed = false) => { cleanup(failed); world.dispose(failed); return world.fleetStatus(); },
      setSteer: (v: number) => {
        setForced(v > 0 ? ["KeyW", "KeyA"] : v < 0 ? ["KeyW", "KeyD"] : ["KeyW"]);
      },
    };
    window.__controlsTest = probe;

    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let hudAt = 0;
    let rHeld = false;
    let elapsed = 0;
    const step = 1 / 60;

    let stopped = false;
    const loop = (now: number) => {
      if (stopped) return;
      try {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      elapsed += dt;
      acc += dt;
      if (acc > 0.2) acc = 0.2;
      const live = phaseRef.current === "race" && fleetRef.current;
      while (acc >= step) {
        race.step(step, readDrive(), live);
        acc -= step;
      }
      const keys = activeKeys();
      if (keys.has("KeyV")) {
        if (!camHeld.current) {
          viewRef.current = (viewRef.current + 1) % 3;
          camHeld.current = true;
        }
      } else camHeld.current = false;

      if (live && keys.has("KeyR")) {
        if (!rHeld) race.respawnYou();
        rHeld = true;
      } else rHeld = false;

      // CI-RACE-LOAD: the mount contract is a usable first frame, not GLB completion.
      // Regression: scripts/race-balance.test.mjs, scripts/first-planet-race-load-probe.mjs.
      world.update(race, phaseRef.current, viewRef.current, dt, elapsed);
      // update returns immediately after renderer.render. Mark the boundary
      // before any HUD/fleet/notification work can throw.
      const firstRendered = ++renderedFrames === 1;
      if (firstRendered) { readyCalls++; onReady?.(); }
      const nextFleet = world.fleetStatus();
      if (firstRendered) firstFleetFrame = { ...nextFleet, time: race.time, go: race.go, phase: phaseRef.current };
      if (nextFleet.ready !== fleetRef.current || !nextFleet.ready && now - hudAt > 100) setFleet(nextFleet);
      fleetRef.current = nextFleet.ready;
      const map = mapRef.current;
      if (map && phaseRef.current !== "gate") paintMap(map, race);

      if (audio && live && !mutedRef.current) {
        audio.osc.frequency.value = 48 + race.cars[0].speed * 1.5;
        audio.gain.gain.value = 0.012;
      } else if (audio) {
        audio.gain.gain.value = 0;
      }

      if (live && race.cars[0].finished) {
        // A first place opens the next level on this planet.
        const you = race.cars[0];
        // The first clean victory counts even on the last unlocked track.
        const firstWin = you.place === 1 && !you.out && !you.wrecked &&
          window.BCMCalicoVoyageCore?.recordFirstWin?.("shoal") === true;
        if (you.place === 1 && !you.out && race.level < MAX_RACE_LEVEL) {
          const next = recordRaceWin(planet);
          setLevel(next);
          setUnlocked(next);
        } else setUnlocked(0);
        setCrewReward(firstWin);
        window.BCMDialogue?.hideControlsFor?.("race");
        phaseRef.current = "finish";
        setPhase("finish");
        setHud(race.hud());
      } else if (now - hudAt > 100) {
        hudAt = now;
        setHud(race.hud());
      }
      frame = requestAnimationFrame(loop);
      } catch (error) {
        cleanup(true);
        fleetRef.current = false;
        setFleet(world.fleetStatus());
        const detail = raceFailure(phaseRef.current, renderedFrames);
        console.error("BCM race frame failed", error);
        setRuntimeError(detail.message);
        if (!renderedFrames) onLoadError?.(error, detail);
        else onRuntimeError?.(error, detail);
      }
    };
    frame = requestAnimationFrame(loop);

    const onKey = (event: KeyboardEvent) => {
      if (event.code !== "Escape" || event.repeat) return;
      if (phaseRef.current === "race") {
        phaseRef.current = "pause";
        setPhase("pause");
      } else if (phaseRef.current === "pause") {
        phaseRef.current = "race";
        setPhase("race");
      }
    };
    window.addEventListener("keydown", onKey);

    const unlock = () => {
      if (audio) return;
      const ctx = new AudioContext();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "triangle";
      gain.gain.value = 0;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      audio = { ctx, osc, gain };
      void ctx.resume();
    };
    window.addEventListener("pointerdown", unlock);

    function cleanup(failed = false) {
      if (stopped) return;
      stopped = true;
      cancelAnimationFrame(frame);
      unbind();
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", unlock);
      audio?.osc.stop();
      void audio?.ctx.close();
      world.dispose(failed);
    }
    return () => {
      cleanup();
      if (window.__controlsTest === probe) delete window.__controlsTest;
    };
  }, [raceSeed, planet]);

  function setPhaseBoth(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function start() {
    if (!fleetRef.current) return;
    onStartAudio?.();
    const race = raceRef.current;
    if (!race) return;
    setCrewReward(false);
    race.reset(kind,course);
    viewRef.current = 0;
    setHud(race.hud());
    setPhaseBoth("race");
    requestPandaControls("race");
  }

  function resume() {
    setPhaseBoth("race");
  }

  const best = hud.bestLap > 0 ? hud.bestLap : hud.storedBest;

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-bg text-fg">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {runtimeError !== null ? (
        <section role="alert" data-race-runtime-error data-gamepad-menu className="absolute inset-0 z-50 flex flex-col items-center justify-center gap-4 overflow-y-auto bg-bg p-6 text-center text-fg">
          <h2 className="text-xl font-medium">Гонка остановлена из-за ошибки</h2>
          <p className="max-w-xl break-words text-sm">{runtimeError}</p>
          <button ref={errorButton} type="button" onClick={() => onLeave ? onLeave() : window.history.back()} className="min-h-12 rounded-lg border border-line px-5 py-3">{onLeave ? "На остров" : "Назад"}</button>
        </section>
      ) : <>
      {phase === "gate" ? (
        <section data-gamepad-menu className="absolute inset-x-0 bottom-0 z-10 max-h-96 overflow-y-auto border-t border-line bg-surface/92 p-5 backdrop-blur-md md:inset-y-0 md:left-0 md:max-h-none md:w-96 md:border-t-0 md:border-r">
          <p className="text-xs font-medium tracking-widest text-primary uppercase">
            {look.kicker}
          </p>
          <h1
            className="font-display mt-2 text-4xl leading-none font-medium text-fg"
            data-race-mode={look.kind}
          >
            {look.title}
          </h1>
          <p className="mt-3 text-sm text-muted">{look.blurb}</p>
          <div className="mt-3 grid grid-cols-4 gap-1" role="radiogroup" aria-label="Режим гонки">
            {RACE_KINDS.map((k) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={k === kind}
                data-race-kind={k}
                onClick={() => { setKind(k); saveRaceKind(planet, k); if(planet==="first")raceRef.current?.reset(k,course); }}
                className={`h-9 rounded-lg border text-xs ${k === kind ? "border-primary bg-primary/20 text-fg" : "border-line text-muted"}`}
              >
                {KIND_NAMES[k]}
              </button>
            ))}
          </div>
          {planet==="first"&&<div className="mt-3 grid grid-cols-2 gap-1" role="radiogroup" aria-label="Трасса Twinsun">
            <button type="button" role="radio" aria-checked={course==="world"} data-twinsun-course="world" onClick={()=>{setCourse("world");raceRef.current?.reset(kind,"world");}} className={`min-h-11 rounded-lg border px-2 text-xs ${course==="world"?"border-primary bg-primary/20":"border-line"}`}>{kind==="derby"?"Открытое дерби · весь регион":"Экспедиция · города и каньоны"}</button>
            <button type="button" role="radio" aria-checked={course==="classic"} data-twinsun-course="classic" onClick={()=>{setCourse("classic");raceRef.current?.reset(kind,"classic");}} className={`min-h-11 rounded-lg border px-2 text-xs ${course==="classic"?"border-primary bg-primary/20":"border-line"}`}>Короткая трасса</button>
          </div>}
          <p className="mt-2 text-xs text-muted">{look.rules}</p>
          <button
            type="button"
            onClick={start}
            disabled={!fleet.ready}
            data-race-start
            className="mt-4 h-12 w-full rounded-xl bg-primary font-medium text-bg disabled:opacity-50"
          >
            Start
          </button>
          {fleet.failed ? <p role="status" data-race-fleet="failed" className="mt-2 text-sm text-muted">Гонка остановлена</p>
            : !fleet.ready ? <p role="status" data-race-fleet="loading" className="mt-2 text-sm text-muted">Загрузка кораблей… {fleet.loaded}/{fleet.total || "…"}</p>
            : fleet.fallback > 0 ? <p role="status" data-race-fleet="fallback" className="mt-2 text-sm text-muted">Модели недоступны · запасные машины ({fleet.fallback})</p>
            : <p data-race-fleet="ready" className="mt-2 text-xs text-muted">Корабли готовы · {fleet.models}</p>}
          {onLeave ? (
            <button
              type="button"
              onClick={onLeave}
              className="mt-2 h-12 w-full rounded-xl border border-line text-fg"
            >
              На остров
            </button>
          ) : null}
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Карта</dt>
              <dd className="font-medium text-fg">{look.map}</dd>
            </div>
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Уровень</dt>
              <dd className="font-medium text-fg">
                {level} из {MAX_RACE_LEVEL}
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Круги</dt>
              <dd className="font-medium text-fg">
                {planet==="first"&&course==="world"?Math.min(look.laps,2):look.laps} · {look.rules}
              </dd>
            </div>
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Лучший круг</dt>
              <dd className="font-medium text-fg">{best > 0 ? formatTime(best) : "ещё нет"}</dd>
            </div>
          </dl>
          <p className="mt-4 text-sm text-muted">
            Экипаж Kestrel, Brine и Halo. Победа открывает следующий уровень: соперники быстрее
            {look.kind === "slalom" ? ", ворота уже" : ""}. Если упёрся и держишь газ, машина возвращается на дорогу. На дороге ловушки и мобы — их объезжай.
          </p>
          <p data-race-control-hint className="mt-2 text-sm text-muted">{raceControlText(inputKind)}</p>
        </section>
      ) : null}

      {phase !== "gate" ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 pb-40 md:p-5">
          <div className="flex items-start justify-between gap-3">
            <div className="pointer-events-auto rounded-2xl border border-line bg-surface/88 px-3 py-2 backdrop-blur-md">
              <p className="text-xs tracking-widest text-muted uppercase">
                {hud.map || look.map} · ур. {hud.level}
              </p>
              <p className="font-display text-2xl leading-none">
                Круг {hud.lap}/{hud.laps}
              </p>
              {hud.mode === "slalom" ? (
                <p className="mt-1 text-sm text-fg" data-race-penalty>
                  Штраф +{hud.penalty} с · мимо ворот {hud.missed}
                </p>
              ) : null}
              {hud.mode === "derby" ? (
                <p className="mt-1 text-sm text-fg" data-race-clock>
                  Часы {Math.ceil(hud.timeLeft)} с · разбито {hud.wrecked}/{hud.total - 1} · груз {hud.smashed??0}
                </p>
              ) : null}
              {hud.mode === "elimination" ? (
                <p className="mt-1 text-sm text-fg">
                  Выбыли {hud.rows.filter((row) => row.out).length} · последний сходит
                </p>
              ) : null}
              <p className="mt-1 flex items-center gap-1 text-sm text-fg">
                <Flag className="size-4 text-primary" aria-hidden />
                {hud.place} / {hud.total}
              </p>
            </div>
            <div className="pointer-events-auto flex items-start gap-2">
              <canvas
                ref={mapRef}
                width={180}
                height={180}
                className="size-28 rounded-2xl border border-line bg-bg/40 md:size-40"
              />
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  aria-label={muted ? "Включить звук" : "Выключить звук"}
                  onClick={() => setMuted((v) => !v)}
                  className="grid size-11 place-items-center rounded-xl border border-line bg-surface/88 text-fg"
                >
                  {muted ? <VolumeX className="size-5" /> : <Volume2 className="size-5" />}
                </button>
                {phase === "race" ? (
                  <button
                    type="button"
                    aria-label="Пауза"
                    onClick={() => setPhaseBoth("pause")}
                    className="grid size-11 place-items-center rounded-xl border border-line bg-surface/88 text-fg"
                  >
                    <Pause className="size-5" />
                  </button>
                ) : null}
              </div>
            </div>
          </div>

          <div className={touchRace ? "absolute inset-x-0 top-1/2 flex flex-col items-center gap-2" : "flex flex-col items-center gap-2"}>
            {hud.wrong ? (
              <p className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-fg">
                Не туда
              </p>
            ) : null}
            {hud.hazard === "trap" ? (
              <p className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-fg">Ловушка</p>
            ) : null}
            {hud.hazard === "mob" ? (
              <p className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-fg">Моб</p>
            ) : null}
            {hud.hazard === "ram" ? (
              <p className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-fg">Удар</p>
            ) : null}
            {hud.pitNear ? (
              <p className="rounded-full bg-primary px-4 py-1 text-sm font-medium text-bg">Пит справа · сбрось скорость</p>
            ) : null}
            {hud.misfire ? (
              <p className="rounded-full bg-accent px-4 py-1 text-sm font-medium text-fg">Двигатель сбоит</p>
            ) : null}
            {hud.go > 0 && phase === "race" ? (
              <p className="font-display text-5xl text-primary">Go</p>
            ) : null}
          </div>

          {touchRace ? (
            <div data-race-touch-stats className="absolute top-28 left-4 rounded-xl bg-surface/90 px-2 py-1 text-xs">
              <p>Скорость {Math.round(hud.speed * 3.2)} · {formatTime(hud.lapTime)}</p>
              <p>Корпус {Math.round(hud.hull)} · Двигатель {Math.round(hud.engine)}</p>
              <p>{hud.boosting ? "Турбо" : "Дрифт " + Math.round(hud.drift * 100) + "%"}
                {hud.item && " · " + ([...ITEM_CARD, ...DERBY_CARD].find(card => card.id === hud.item)?.name ?? hud.item)}</p>
              {hud.ghostDelta != null && <p>{hud.ghostDelta > 0 ? "+" : ""}{hud.ghostDelta.toFixed(2)} с</p>}
            </div>
          ) : (
          <div className="flex items-end justify-between gap-3">
            <div className="pointer-events-auto rounded-2xl border border-line bg-surface/88 px-3 py-2 backdrop-blur-md">
              <p className="flex items-center gap-1 text-xs text-muted">
                <Gauge className="size-3.5" aria-hidden />
                Скорость
              </p>
              <p className="font-display text-3xl leading-none">{Math.round(hud.speed * 3.2)}</p>
              {hud.elevation&&<p data-race-elevation className="text-xs text-cyan-300">{Math.round(hud.elevation.height)} м · {hud.elevation.airborne?"в воздухе":hud.elevation.deck!==null&&hud.elevation.deck>=ROOF_ID?"крыша":hud.elevation.deck!==null?"эстакада "+hud.elevation.deck:"земля"}</p>}
              <p className="mt-2 text-xs text-muted">Корпус {Math.round(hud.hull)}</p>
              <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full bg-accent"
                  style={{ width: `${Math.round(hud.hull)}%` }}
                />
              </div>
              {hud.systems&&look.kind==="derby"&&<p className="mt-2 text-xs text-muted" data-race-systems>Стабилизаторы Л {Math.round(hud.systems.left)} · П {Math.round(hud.systems.right)} · тормоз {Math.round(hud.systems.brake)}</p>}
              <p className="mt-2 text-xs text-muted">Двигатель {Math.round(hud.engine)}</p>
              <div className="mt-1 h-1.5 w-28 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full"
                  style={{ width: `${Math.round(hud.engine)}%`, background: "#ff6a2a" }}
                />
              </div>
              <div className="mt-2 h-1.5 w-28 overflow-hidden rounded-full bg-bg">
                <div
                  className="h-full bg-primary"
                  style={{ width: `${Math.round(hud.drift * 100)}%` }}
                />
              </div>
              <p className="mt-1 text-xs text-muted">{hud.boosting ? "Турбо" : "Дрифт"}</p>
            </div>
            <div className="pointer-events-auto rounded-2xl border border-line bg-surface/88 px-3 py-2 text-right backdrop-blur-md">
              <p className="text-xs text-muted">Время круга</p>
              <p className="font-display text-2xl leading-none">{formatTime(hud.lapTime)}</p>
              <p className="mt-1 text-xs text-muted">
                Лучший {best > 0 ? formatTime(best) : "—"}
              </p>
              {Boolean(hud.ghostBest)&&<p data-race-ghost-time className="mt-1 text-xs text-cyan-300">Призрак {formatTime(hud.ghostBest||0)}</p>}
              {hud.ghostDelta!=null&&<p data-race-ghost-delta className={`text-xs ${hud.ghostDelta<=0?"text-emerald-300":"text-red-300"}`}>{hud.ghostDelta>0?"+":""}{hud.ghostDelta.toFixed(2)} с · контрольная точка</p>}
              <div className="mt-2 grid gap-1 text-left">
                {(look.kind === "derby" ? [...DERBY_CARD, ...ITEM_CARD] : ITEM_CARD).map((card) => {
                  const held = look.items && hud.item === card.id;
                  return (
                    <p
                      key={card.id}
                      className={
                        "rounded-lg border px-2 py-1 text-xs " +
                        (held
                          ? "border-primary bg-primary/15 font-medium text-primary"
                          : "border-line text-muted")
                      }
                    >
                      <span className="mr-1">{card.mark}</span>
                      {card.name}
                      <span className="mt-0.5 block">{held ? "у тебя · " : ""}{card.use}</span>
                    </p>
                  );
                })}
              </div>
              <p className="mt-1 text-xs text-muted">
                {look.items ? raceItemControlText(inputKind) : "На этой трассе ящиков нет"}
              </p>
            </div>
          </div>
          )}
        </div>
      ) : null}

      {touchRace && !hud.pitting ? (
        <TouchPad
          stick={{ left: "KeyA", right: "KeyD" }}
          buttons={[
            { code: "KeyW", label: "Газ", primary: true },
            { code: "KeyS", label: "Тормоз" },
            { code: "ShiftLeft", label: "Дрифт" },
            { code: "ControlLeft", label: "Предмет" },
          ]}
          tilt={tilt}
          onTilt={() => void toggleTilt().then((on) => setTilt(on || tiltEnabled()))}
          extras={[
            { code: "KeyZ", label: "Ручник" },
            { code: "KeyV", label: "Камера", onTap: () => { viewRef.current = (viewRef.current + 1) % 3; } },
            { code: "KeyR", label: "На трассу", onTap: () => raceRef.current?.respawnYou() },
          ]}
          row
          spacedActions
        />
      ) : null}

      {phase === "race" && hud.pitting ? (
        <RepairPit
          work={pitWork(hud)}
          inputKind={inputKind}
          onWeld={(good) => {
            const race = raceRef.current;
            if (!race || !good) return;
            race.patch();
            setHud(race.hud());
          }}
          onLeave={() => {
            const race = raceRef.current;
            if (!race) return;
            race.leavePit();
            setHud(race.hud());
          }}
        />
      ) : null}

      {phase === "pause" ? (
        <Overlay
          title="Пауза"
          text={inputKind === "pad" ? "A — выбрать · Start — продолжить заезд" :
            inputKind === "touch" ? "Нажми «Дальше», чтобы продолжить заезд." :
            "Экипаж ждёт на берегу. Esc или кнопка возвращает в заезд."}
          primary="Дальше"
          onPrimary={resume}
          secondary={onLeave ? "На остров" : "К башне"}
          onSecondary={() => (onLeave ? onLeave() : setPhaseBoth("gate"))}
        />
      ) : null}

      {phase === "finish" ? (
        <section data-gamepad-menu data-race-finish className="absolute inset-0 z-20 grid place-items-center overflow-y-auto bg-bg/55 p-3">
          <div className="w-full max-w-md rounded-2xl border border-line bg-surface p-5 text-fg">
            <div>
              <p className="text-xs tracking-widest text-primary uppercase">Финиш</p>
              <h2 className="font-display mt-1 text-4xl leading-none">
                {hud.result === "wrecked" ? "Разгром!" : hud.result === "timeout" ? "Время вышло" : hud.result === "lost" ? "Разбит" : hud.out ? "Выбыл" : `${hud.place} место`}
              </h2>
              <p className="mt-2 text-sm text-muted">
                Время {formatTime(hud.time)} · лучший круг{" "}
                {hud.bestLap > 0 ? formatTime(hud.bestLap) : "—"}
                {hud.mode === "slalom" ? ` · штраф +${hud.penalty} с` : ""}
              </p>
              {unlocked ? (
                <p className="mt-2 text-sm font-medium text-primary">Открыт уровень {unlocked}</p>
              ) : null}
              {crewReward ? (
                <p data-crew-reward className="mt-2 text-sm font-medium text-fg">
                  Первая победа! Забери 2 кредита для команды на палубе Calico.
                </p>
              ) : null}
            </div>
            <ol className="mt-4 space-y-2">
              {hud.rows.map((row) => (
                <li
                  key={row.name}
                  className="flex items-center justify-between rounded-xl border border-line bg-bg/40 px-3 py-2 text-sm"
                >
                  <span className={row.you ? "font-medium text-primary" : "text-fg"}>
                    {row.place}. {row.name}
                  </span>
                  <span className="text-muted">
                    {row.out ? "выбыл" : row.done ? formatTime(row.time) : "на круге"}
                  </span>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={start}
                className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary font-medium text-bg"
              >
                <RotateCcw className="size-4" />
                {unlocked ? `Уровень ${unlocked}` : "Новый заезд"}
              </button>
              <button
                type="button"
                onClick={() => (onLeave ? onLeave() : setPhaseBoth("gate"))}
                className="h-12 rounded-xl border border-line text-fg"
              >
                {onLeave ? "На остров" : "К башне"}
              </button>
            </div>
          </div>
        </section>
      ) : null}
      </>}
    </main>
  );
}

function RepairPit({
  work,
  inputKind,
  onWeld,
  onLeave,
}: {
  work: ReturnType<typeof pitWork>;
  inputKind: ReturnType<typeof useInputKind>;
  onWeld: (good: boolean) => void;
  onLeave: () => void;
}) {
  const [needle, setNeedle] = useState(0);
  const [miss, setMiss] = useState(false);
  const needleRef = useRef(0);
  useEffect(() => {
    window.BCMDialogue?.hideControlsFor?.("race");
    let frame = 0;
    let last = performance.now();
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      needleRef.current = (needleRef.current + dt * 0.62) % 1;
      setNeedle(needleRef.current);
    };
    frame = requestAnimationFrame(loop);
    const onKey = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (event.code === "KeyF" || event.code === "Space") {
        event.preventDefault();
        weld();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("keydown", onKey);
    };
  }, []);
  function weld() {
    const good = needleRef.current > 0.4 && needleRef.current < 0.6;
    setMiss(!good);
    onWeld(good);
  }
  const action = inputKind === "touch" ? "Нажми «Варить»" : inputKind === "pad" ? "Выбери «Варить» и нажми A" : "Нажми F или пробел";
  return (
    <section data-gamepad-menu className="absolute inset-0 z-30 grid place-items-center overflow-y-auto bg-bg/50 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-primary bg-surface p-5 text-fg">
        <p className="text-xs tracking-widest text-primary uppercase">Пит</p>
        <h2 className="font-display mt-1 text-4xl leading-none">Почини сам</h2>
        <p className="mt-2 text-sm text-muted">{action}, когда метка в зелёной зоне. Шов чинит все детали.</p>
        <div className="relative mt-4 h-10 overflow-hidden rounded-xl border border-line bg-bg">
          <div className="absolute inset-y-0 left-[40%] w-[20%] bg-emerald-500/80" />
          <div className="absolute inset-y-0 w-1 bg-fg" style={{ left: `${needle * 100}%` }} />
        </div>
        <p className="mt-2 text-sm">{miss ? "Мимо шва" : `${work.part} · ${Math.floor(work.health)}% · швов ещё ${work.welds}`}</p>
        <div className="mt-4 grid grid-cols-2 gap-2">
          <button type="button" onClick={weld} className="h-12 rounded-xl bg-primary font-medium text-bg">
            Варить
          </button>
          <button type="button" onClick={onLeave} className="h-12 rounded-xl border border-line">
            Выехать
          </button>
        </div>
      </div>
    </section>
  );
}

function Overlay({
  title,
  text,
  primary,
  onPrimary,
  secondary,
  onSecondary,
}: {
  title: string;
  text: string;
  primary: string;
  onPrimary: () => void;
  secondary: string;
  onSecondary: () => void;
}) {
  return (
    <section data-gamepad-menu className="absolute inset-0 z-20 grid place-items-center bg-bg/55 p-4">
      <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
        <h2 className="font-display text-4xl leading-none">{title}</h2>
        <p className="mt-2 text-sm text-muted">{text}</p>
        <button
          type="button"
          onClick={onPrimary}
          className="mt-4 h-12 w-full rounded-xl bg-primary font-medium text-bg"
        >
          {primary}
        </button>
        <button
          type="button"
          onClick={onSecondary}
          className="mt-2 h-12 w-full rounded-xl border border-line text-fg"
        >
          {secondary}
        </button>
      </div>
    </section>
  );
}
declare global {
  interface Window {
    BCMDialogue?: { hideControlsFor?: (level: string) => void };
    BCMCalicoVoyageCore?: { recordFirstWin: (id: "shoal") => boolean };
    __controlsTest?: {
      getYaw: () => number;
      getSpeed: () => number;
      getFleet?: () => FleetFrame & { renderedFrames: number; readyCalls: number; firstFrame: FleetFrame | null };
      getMemory?: () => ReturnType<ReturnType<typeof createWorld>["memoryStatus"]>;
      auditSharedResources?: ReturnType<typeof createWorld>["auditSharedResources"];
      hazardStatus?: ReturnType<typeof createWorld>["hazardStatus"];
      auditHazards?: ReturnType<typeof createWorld>["auditHazards"];
      gateStatus?: ReturnType<typeof createWorld>["gateStatus"];
      auditGates?: ReturnType<typeof createWorld>["auditGates"];
      landmarkStatus?: ReturnType<typeof createWorld>["landmarkStatus"];
      raceDecorStatus?: ReturnType<typeof createWorld>["raceDecorStatus"];
      raceShoreStatus?: ReturnType<typeof createWorld>["raceShoreStatus"];
      auditLandmark?: ReturnType<typeof createWorld>["auditLandmark"];
      auditPrograms?: ReturnType<typeof createWorld>["auditPrograms"];
      rebuildForProbe?: () => void;
      disposeForProbe?: (failed?: boolean) => FleetStatus;
      setKeys?: (codes: string[]) => void;
      setSteer?: (v: number) => void;
    };
    __island?: {
      x: number;
      y: number;
      z: number;
      yaw: number;
      mode: "foot" | "bike";
      prompt: string;
    };
  }
}
