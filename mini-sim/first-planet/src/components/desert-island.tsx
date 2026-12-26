import { useEffect, useRef, useState } from "react";
import { Compass, Gauge, Pause, RotateCcw } from "lucide-react";
import { bindKeyboard, setForced, tiltEnabled, toggleTilt } from "@/game/input";
import { bindGamepad } from "@/game/gamepad";
import { registerPlanetPresence } from "@/game/net-presence";
import { createIsland, type IslandWorld, type Phase } from "@/game/island/scene";
import { planetContent } from "@/game/island/content";
import { planetLook } from "@/game/island/planet";
import type { IslandHud } from "@/game/island/sim";
import {analyzeRhythm,type RhythmChart} from "@/game/bboy/rhythm";
import {captureIslandReturn,restoreIslandReturn,type IslandRaceReturn} from "@/game/island/race-return";
import { TouchPad, useTouchDevice } from "./touch-pad";
import { islandControlText, islandPromptText, islandHallLabel, islandCameraText, islandDanceText, requestPandaControls, islandIntroContext, type IslandInputKind } from "@/game/island/control-hints";

import { useInputKind } from "./use-input-kind";

const MOOD_NAME = {
  walk: "Пешком",
  sport: "Спорт",
  fight: "Агрессия",
  stealth: "Стелс",
} as const;

function moodName(mood: IslandHud["mood"]) {
  return MOOD_NAME[mood] || "Пешком";
}

const EMPTY: IslandHud = {
  mode: "foot",
  flightMode: false,
  speed: 0,
  alt: 0,
  region: "Посадочная",
  prompt: "",
  dialogue: null,
  quests: [],
  questCard: null,
  escort:null,
  crewHealth:null,
  crewAir:null,
  airMode:null,
  crewRecovering:false,
  coins: 0,
  crystals: 0,
  fires: 0,
  x: 0,
  z: 0,
  yaw: 0,
  mood: "walk",
  depart: false,
  towerEnter: false,
  tape: "floor",
  tapes: [],
  inventory: [],
  selectedTape: "",
  nearTapeDeck: false,
  carpet: null,
  dance: null,
  hallReady: false,
  rules: { hint: "", heat: null, cool: "", warmth: null, breath: null, overheated: false, swimming: false, lowGravity: false, attention: null, vines: false, spores: "" },
};

export type { IslandRaceReturn } from "@/game/island/race-return";
export function DesertIsland({
  context,
  live = true,
  onRace,
  returnPoint,
  onTowerEnter,
  onStartAudio,
  trainingTracks = [],
  selectedTrainingTrack = "",
  onTrainingActive,
  onTrainingCycle,
  onTrainingPlay,
  onTrainingNear,
  readTrainingMusic,
  onReady,
  onLoadError,
}: {
  context: { planetSeed?: number; sessionSeed?: number; planet?: string; entryMode?: "atmosphere" | "tower"; players?: Array<{ species?: string; name?: string }> };
  live?: boolean;
  onRace: (point?:IslandRaceReturn)=>void;
  returnPoint?:IslandRaceReturn|null;
  onTowerEnter: () => void;
  onStartAudio: () => void;
  trainingTracks?: Array<{ name: string; url: string }>;
  selectedTrainingTrack?: string;
  onTrainingActive?: (on: boolean) => void;
  onTrainingCycle?: (direction: number) => void;
  onTrainingPlay?: () => void;
  onTrainingNear?: () => void;
  readTrainingMusic?: () => { chart: RhythmChart; time: number } | null;
  onReady?: () => void;
  onLoadError?: (error: unknown) => void;
}) {
  const planetSeed = Number(context.planetSeed) >>> 0;
  const look = planetLook(context.planet);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const mapRef = useRef<HTMLCanvasElement>(null);
  const worldRef = useRef<IslandWorld | null>(null);
  const initialPhase = returnPoint || context.entryMode === "tower" ? "play" : "gate";
  const phaseRef = useRef<Phase>(initialPhase);
  const [phase, setPhase] = useState<Phase>(initialPhase);
  const [hud, setHud] = useState<IslandHud>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const [tilt, setTilt] = useState(false);
  // Touch controls are shown by the device, not by a CSS class (owner 23.11.2026).
  const touchDevice = useTouchDevice();
  const inputKind = useInputKind(live);
  const [inventoryOpen, setInventoryOpen] = useState(false);
  const left = useRef(false);
  const towerEntered = useRef(false);
  const liveRef = useRef(live);
  liveRef.current = live;

  const onRaceRef = useRef(onRace);
  onRaceRef.current = onRace;
  const onTowerEnterRef = useRef(onTowerEnter);
  onTowerEnterRef.current = onTowerEnter;
  const onStartAudioRef = useRef(onStartAudio);
  onStartAudioRef.current = onStartAudio;
  const onTrainingActiveRef = useRef(onTrainingActive);
  onTrainingActiveRef.current = onTrainingActive;
  const onTrainingCycleRef = useRef(onTrainingCycle);
  onTrainingCycleRef.current = onTrainingCycle;
  const trainingInHall = !!hud.dance && phase === "play";
  useEffect(() => { onTrainingActiveRef.current?.(trainingInHall); }, [trainingInHall]);
  // IDEA-156: the track is read while the pilot stands in the hall, so the first turn already has its beat.
  const readTrainingMusicRef = useRef(readTrainingMusic);
  readTrainingMusicRef.current = readTrainingMusic;
  const onTrainingNearRef = useRef(onTrainingNear);
  onTrainingNearRef.current = onTrainingNear;
  const nearHall = live && phase === "play" && !!hud.hallReady;
  useEffect(() => { if (nearHall) onTrainingNearRef.current?.(); }, [nearHall]);
  const [lessonStatus, setLessonStatus] = useState("");
  const [chart,setChart]=useState<RhythmChart|null>(null);
  const [chartNote,setChartNote]=useState("");
  const chartRef=useRef<RhythmChart|null>(null);
  async function analyzeFile(file:File){
    if(file.size>40*1024*1024){setChartNote("Файл больше 40 МБ");return;}
    setChartNote("Анализ первых 180 секунд…");
    let decoder:AudioContext|null=null;
    try{
      decoder=new AudioContext();
      const audio=await decoder.decodeAudioData(await file.arrayBuffer());
      const result=analyzeRhythm(audio.getChannelData(0),audio.sampleRate,file.name);
      if(!result||(!result.lanes.kick.length&&!result.lanes.melody.length)){setChartNote("Выраженные акценты не найдены");return;}
      chartRef.current=result;setChart(result);
      if(worldRef.current)worldRef.current.sim.rhythmChart=result;
      setChartNote("Карта готова для нового подхода · синхронизация с проигрывателем пока ручная");
    }catch{setChartNote("Не удалось прочитать аудиофайл");}
    finally{void decoder?.close().catch(()=>{});}
  }
  const lessonIndex = useRef(-1);
  const lessonMoves = ["toprock", "99", "freeze"] as const;
  const requestLesson = (move: typeof lessonMoves[number]) => {
    const world = worldRef.current;
    if (!world || !liveRef.current || phaseRef.current !== "play") return;
    const result = world.requestTeacherDemo(move);
    setLessonStatus(result);
  };
  const requestLessonRef = useRef(requestLesson);
  requestLessonRef.current = requestLesson;
  useEffect(() => { if (!trainingInHall) setLessonStatus(""); }, [trainingInHall]);
  const onReadyRef = useRef(onReady);
  onReadyRef.current = onReady;
  const onLoadErrorRef = useRef(onLoadError);
  onLoadErrorRef.current = onLoadError;

  useEffect(() => {
    if (!live) return;
    onStartAudioRef.current();
  }, [live]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let world: IslandWorld;
    try {
      world = createIsland(
        canvas,
        () => {
          setReady(true);
          onReadyRef.current?.();
        },
        (loadError) => onLoadErrorRef.current?.(loadError),
        { planetSeed, players: context.players, planet: look.id },
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть остров");
      onLoadErrorRef.current?.(err);
      return;
    }
    const releasePresence = registerPlanetPresence(look.id, world.sim.seed, world.netScene, () => {
      if (!liveRef.current || phaseRef.current !== "play") return null;
      const { x, y, z, yaw } = world.sim;
      return { position: [x, y + 1, z], quaternion: [0, Math.sin(yaw / 2), 0, Math.cos(yaw / 2)] };
    });
    worldRef.current = world;
    world.sim.rhythmChart=chartRef.current;
    world.sim.readMusic=()=>readTrainingMusicRef.current?.()??null;
    if(returnPoint&&!restoreIslandReturn(world.sim,returnPoint)){phaseRef.current="gate";setPhase("gate");}
    const probe = {
      getYaw: () => world.sim.yaw,
      getSpeed: () => world.sim.speed,
      setKeys: (codes: string[]) => setForced(codes),
      setSteer: (v: number) => {
        setForced(v > 0 ? ["KeyW", "KeyA"] : v < 0 ? ["KeyW", "KeyD"] : ["KeyW"]);
      },
    };
    window.__controlsTest = probe;
    if (import.meta.env.DEV) {
      window.__island = world.sim;
    }

    let frame = 0;
    let lastHud = 0;
    let lastWarm = 0;
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      // Tower is the game on screen. The island stays mounted so shaders and
      // meshes upload about twice a second. Play, music and the gate menu stay off.
      if (!liveRef.current) {
        if (now - lastWarm < 500) return;
        lastWarm = now;
      }
      world.frame(now, liveRef.current ? phaseRef.current : "gate");
      if (!liveRef.current) return;
      if (now - lastHud > 90) {
        lastHud = now;
        const next = world.sim.hud();
        setHud(next);
        const map = mapRef.current;
        if (map && phaseRef.current !== "gate" && !next.dance) world.paintMap(map);
        if (next.towerEnter && !towerEntered.current) {
          towerEntered.current = true;
          onTowerEnterRef.current();
        }
        if (next.depart && !left.current) {
          left.current = true;
          onRaceRef.current(captureIslandReturn(world.sim));
        }
      }
    };
    frame = requestAnimationFrame(loop);
    const unbindKeys = bindKeyboard(window);
    const unbindPad = bindGamepad(window, "island", () => !!world.sim.dance, () => {
      if (liveRef.current && phaseRef.current === "play" && !world.sim.dialogue &&
          (world.sim.dance || world.sim.onHallFloor())) onTrainingCycleRef.current?.(1);
    }, () => {
      if (!liveRef.current || phaseRef.current !== "play" || world.sim.dance?.mode !== "solo") return;
      if (world.sim.dance.over || world.sim.dance.bow) return;
      lessonIndex.current = (lessonIndex.current + 1) % lessonMoves.length;
      requestLessonRef.current(lessonMoves[lessonIndex.current]);
    });
    const unbind = () => { unbindKeys(); unbindPad(); };
    const onKey = (event: KeyboardEvent) => {
      if (!liveRef.current || event.repeat) return;
      // A short key tap may begin and end between two expensive WebGL frames.
      // Enter at the physical key edge, using the same guard as the hall buttons.
      if ((event.code === "Digit1" || event.code === "Digit2") && phaseRef.current === "play" &&
          !world.sim.crewRecovering && !world.sim.survival?.read()?.incapacitated) {
        if (world.sim.startDance(event.code === "Digit1" ? "solo" : "battle")) {
          event.preventDefault();
          setHud(world.sim.hud());
        }
        return;
      }
      // R/X leave the hall on a physical key edge too. Keep the opening/closing
      // bow and the existing simulation latch; outside the hall R still respawns.
      if (world.sim.dance && phaseRef.current === "play" &&
          (event.code === "KeyR" || event.code === "KeyX" || event.code === "Escape")) {
        event.preventDefault();
        world.sim.stepDance(0, new Set([event.code]));
        setHud(world.sim.hud());
        return;
      }
      if (event.code !== "Escape") return;
      if (phaseRef.current === "play") {
        phaseRef.current = "pause";
        setPhase("pause");
      } else if (phaseRef.current === "pause") {
        phaseRef.current = "play";
        setPhase("play");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      unbind();
      window.removeEventListener("keydown", onKey);
      if (window.__controlsTest === probe) delete window.__controlsTest;
      if (window.__island === world.sim) delete window.__island;
      releasePresence();
      world.dispose();
      worldRef.current = null;
    };
  }, [planetSeed, look.id]);

  function setPhaseBoth(next: Phase) {
    phaseRef.current = next;
    setPhase(next);
  }

  function advanceTalk() {
    const world = worldRef.current;
    if (!world) return;
    world.sim.advance();
    setHud(world.sim.hud());
  }

  const danceSource = hud.dance?.controls ?? null;
  const onCarpet = !!hud.carpet;
  useEffect(() => {
    const intro = islandIntroContext(live, phase === "play", ready && !!worldRef.current, hud.mode, danceSource, onCarpet, inputKind);
    if (intro) requestPandaControls(intro.level, intro.assignedKind);
  }, [live, phase, ready, hud.mode, danceSource, onCarpet, inputKind]);

  const talk = hud.dialogue;
  const lastPage = talk ? talk.i >= talk.pages.length - 1 : false;

  return (
    <main data-island-input={inputKind} data-island-planet={look.id} data-island-phase={phase} data-island-ready={ready && !!worldRef.current && live ? "true" : "false"} className="relative h-dvh w-full overflow-hidden bg-bg text-fg">
      <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />
      {error ? (
        <p className="absolute inset-x-4 top-6 z-20 rounded-xl bg-surface p-4 text-sm">{error}</p>
      ) : null}

      {phase === "gate" ? (
        <section data-gamepad-menu className="absolute inset-x-0 bottom-0 z-10 max-h-[70dvh] overflow-y-auto border-t border-line bg-surface/92 p-5 backdrop-blur-md md:inset-y-0 md:left-0 md:max-h-none md:w-96 md:border-t-0 md:border-r">
          <p className="text-xs font-medium tracking-widest text-primary uppercase">
            {look.kicker}
          </p>
          <h1 className="font-display mt-2 text-4xl leading-none font-medium" data-bcm-planet={look.id}>{look.title}</h1>
          {look.blurb ? <p className="mt-2 text-sm text-muted">{look.blurb}</p> : null}
          <p className="mt-3 text-sm text-muted">
            Корабль выбирается в меню экипажа до старта — в космосе на нём летишь из кабины.
            Здесь камера сзади и корпус виден целиком. Персонаж идёт спиной, раса как у выбранного Crew.
          </p>
          <button
            type="button"
            disabled={!live}
            onClick={() => {
              if (!liveRef.current) return;
              onStartAudioRef.current();
              worldRef.current?.applyShip();
              setPhaseBoth("play");
            }}
            className="mt-4 h-12 w-full rounded-xl bg-primary font-medium text-bg disabled:opacity-50"
          >
            Start
          </button>
          <button
            type="button"
            disabled={!live}
            onClick={() => {
              if (!liveRef.current) return;
              onRaceRef.current();
            }}
            className="mt-2 h-12 w-full rounded-xl border border-line text-fg disabled:opacity-50"
          >
            Сразу к гонке
          </button>
          <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Вход</dt>
              <dd className="font-medium">Байк на плите</dd>
            </div>
            <div className="rounded-xl border border-line bg-bg/50 p-3">
              <dt className="text-muted">Жители</dt>
              <dd className="font-medium">{planetContent(context.planet).people}</dd>
            </div>
          </dl>
          <p data-island-control-hint className="mt-4 text-sm text-muted">{islandControlText(inputKind)}</p>
          <p className="mt-2 text-xs text-muted">{ready ? "Меши на острове." : "Байк и жители ещё садятся…"}</p>
        </section>
      ) : null}

      {phase !== "gate" ? (
        <div className="pointer-events-none absolute inset-0 z-10 flex flex-col justify-between p-3 pb-36 md:p-5 md:pb-5">
          <div className="flex items-start justify-between gap-3">
            {/* Owner 17.12, training hall: the walk status and island quests covered the dance room.
                invisible (not hidden) keeps the flex layout, so the bag and map stay on the right. */}
            <div data-island-status className={`pointer-events-auto max-w-56 rounded-2xl border border-line bg-surface/88 px-3 py-2 backdrop-blur-md${hud.dance ? " invisible" : ""}`}>
              <p className="flex items-center gap-1 text-xs tracking-widest text-muted uppercase">
                <Compass className="size-3.5 text-primary" aria-hidden />
                {hud.region}
              </p>
              <p className="font-display text-2xl leading-none">
                {hud.mode === "bike" ? (hud.carpet ? "Корабль" : "Байк") : moodName(hud.mood)}
              </p>
              <p className="mt-1 flex items-center gap-1 text-sm">
                <Gauge className="size-4 text-primary" aria-hidden />
                {Math.round(Math.abs(hud.speed))} м/с
                {hud.mode === "bike" ? ` · ${Math.round(hud.alt)} м` : ""}
              </p>
              <p className="mt-1 text-xs text-muted">Монеты {hud.coins}</p>
              {hud.crewHealth !== null ? <p className="mt-1 text-xs text-muted" data-planet-crew-hp>HP {Math.ceil(hud.crewHealth)} / 100{hud.crewRecovering ? " · Медпункт" : ""}</p> : null}
              {hud.crewAir !== null || hud.airMode === "vacuum" ? <p className="mt-1 text-xs text-muted" data-planet-suit-air>
                O₂ {hud.crewAir === null ? "—" : Math.ceil(hud.crewAir) + " / 60 с"}{hud.airMode === "vacuum" ? " · В каньоне нет воздуха!" : hud.airMode === "refill" ? " · Пополнение" : ""}
              </p> : null}
              {hud.rules.heat !== null ? (
                <div className="mt-2 space-y-1 text-xs" data-planet-heat>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-bg/60">
                    <div className={hud.rules.overheated ? "h-full bg-red-500" : "h-full bg-orange-400"} style={{ width: `${Math.round(hud.rules.heat)}%` }} />
                  </div>
                  <p className="text-muted">{hud.rules.overheated ? (hud.rules.cool ? `Перегрев · ${hud.rules.cool}: остываешь` : "Перегрев — к дому, скале или оазису!") : `Жара ${Math.round(hud.rules.heat)}${hud.rules.cool ? ` · ${hud.rules.cool}: прохладно, силы возвращаются` : ""}`}</p>
                </div>
              ) : null}
              {hud.rules.warmth !== null ? (
                <div className="mt-2 space-y-1 text-xs" data-planet-warmth>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-bg/60">
                    <div className={hud.rules.warmth < 25 ? "h-full bg-blue-600" : "h-full bg-amber-400"} style={{ width: `${Math.round(hud.rules.warmth)}%` }} />
                  </div>
                  <p className="text-muted">{hud.rules.warmth < 25 ? "Переохлаждение — в укрытие!" : "Тепло " + Math.round(hud.rules.warmth)}</p>
                </div>
              ) : null}
              {hud.rules.breath !== null && hud.rules.swimming ? (
                <div className="mt-2 space-y-1 text-xs" data-planet-breath>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-bg/60">
                    <div className="h-full bg-sky-400" style={{ width: `${Math.round(hud.rules.breath)}%` }} />
                  </div>
                  <p className="text-muted">Дыхание {Math.round(hud.rules.breath)}</p>
                </div>
              ) : null}
              {hud.rules.lowGravity ? <p className="mt-1 text-xs text-muted">Низкая гравитация</p> : null}
              {hud.rules.attention !== null ? (
                <div className="mt-2 space-y-1 text-xs" data-planet-attention>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-bg/60">
                    <div className={hud.rules.vines ? "h-full bg-fuchsia-500" : "h-full bg-emerald-400"} style={{ width: `${Math.round(hud.rules.attention)}%` }} />
                  </div>
                  <p className="text-muted">{hud.rules.vines ? "Вьюны! Иди тише" : `Внимание планеты ${Math.round(hud.rules.attention)}`} · споры {hud.rules.spores}</p>
                </div>
              ) : null}
              {hud.carpet && hud.mode === "bike" ? (
                <div className="mt-2 space-y-1 text-xs" data-opus-carpet>
                  <div className="h-2 w-40 overflow-hidden rounded-full bg-bg/60">
                    <div
                      className={hud.carpet.hit ? "h-full bg-red-500" : "h-full bg-primary"}
                      style={{ width: `${Math.round((hud.carpet.energy / hud.carpet.energyMax) * 100)}%` }}
                    />
                  </div>
                  <p className="text-muted">
                    Энергия {Math.round(hud.carpet.energy)} · трюм {hud.carpet.hold}/{hud.carpet.holdCap} · накопитель {hud.carpet.store}
                  </p>
                  <p className="text-muted">Узлы наши: {hud.carpet.nodesOurs}/{hud.carpet.nodes} · стражи {hud.carpet.wardensUp}</p>
                  {hud.carpet.raid ? <p className="font-semibold text-red-400">Налёт на наш узел!</p> : null}
                </div>
              ) : null}
            </div>
            <div className="pointer-events-auto flex items-start gap-2">
              <canvas
                ref={mapRef}
                width={180}
                height={180}
                className="size-24 rounded-2xl border border-line bg-bg/40 md:size-36"
              />
              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  aria-expanded={inventoryOpen}
                  onClick={() => setInventoryOpen((open) => !open)}
                  className="min-h-11 min-w-20 rounded-xl border border-line bg-surface/92 px-3 text-xs font-semibold tracking-wide text-fg"
                >
                  СУМКА · {hud.inventory.length}
                </button>
                {phase === "play" && hud.mode === "bike" && !hud.carpet ? (
                  <button
                    type="button"
                    aria-label={hud.flightMode ? "Перейти в режим земли" : "Включить режим полёта"}
                    onClick={() => {
                      const sim = worldRef.current?.sim;
                      if (sim) {
                        sim.toggleFlightMode();
                        setHud(sim.hud());
                      }
                    }}
                    className="h-11 min-w-20 rounded-xl border border-primary bg-surface/92 px-3 text-xs font-semibold tracking-wide text-primary"
                  >
                    {hud.flightMode ? "ЗЕМЛЯ" : "ПОЛЁТ"}
                  </button>
                ) : null}
                {phase === "play" ? (
                  <button
                    type="button"
                    aria-label="Пауза"
                    onClick={() => setPhaseBoth("pause")}
                    className="grid size-11 place-items-center rounded-xl border border-line bg-surface/88"
                  >
                    <Pause className="size-5" />
                  </button>
                ) : null}
                <button
                  type="button"
                  aria-label="На посадочную"
                  onClick={() => worldRef.current?.sim.respawn()}
                  className="grid size-11 place-items-center rounded-xl border border-line bg-surface/88"
                >
                  <RotateCcw className="size-5" />
                </button>
              </div>
            </div>
          </div>

          {inventoryOpen ? (
            <section className="pointer-events-auto absolute right-3 top-24 z-20 w-[min(88vw,19rem)] rounded-2xl border border-line bg-surface/95 p-3 shadow-xl backdrop-blur-md">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="font-display text-xl">Инвентарь</h2>
                <button type="button" onClick={() => setInventoryOpen(false)} className="rounded-lg border border-line px-2 py-1 text-sm">Закрыть</button>
              </div>
              {hud.inventory.length ? (
                <ul className="max-h-64 space-y-2 overflow-auto">
                  {hud.inventory.map((item) => (
                    <li key={item.id} className="flex items-center justify-between gap-2 rounded-xl border border-line px-3 py-2">
                      <span className="min-w-0 text-sm">
                        {item.kind === "tape" ? "📼 " : item.kind === "crystal" ? "◆ " : "🗝 "}
                        {item.title}{item.count > 1 ? " × " + item.count : ""}
                      </span>
                      {item.kind === "tape" ? (
                        <button
                          type="button"
                          aria-pressed={hud.selectedTape === item.id}
                          onClick={() => {
                            const sim = worldRef.current?.sim;
                            if (sim?.selectTape(item.id)) setHud(sim.hud());
                          }}
                          className={hud.selectedTape === item.id
                            ? "shrink-0 rounded-full bg-primary px-3 py-1 text-xs font-semibold text-bg"
                            : "shrink-0 rounded-full border border-line px-3 py-1 text-xs"}
                        >
                          {hud.selectedTape === item.id ? "Выбрана" : "Выбрать"}
                        </button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted">Пока пусто. Найденные предметы появятся здесь.</p>
              )}
              <p className="mt-2 text-xs text-muted">Кристаллы и ключ исчезают из сумки после сдачи жителям.</p>
            </section>
          ) : null}

          <div className="flex flex-col items-center gap-2">
            {phase === "play" && hud.nearTapeDeck && hud.tapes.length > 0 ? (
              <div className="pointer-events-auto flex max-w-[min(92vw,28rem)] flex-wrap items-center justify-center gap-2 rounded-2xl border border-line bg-surface/92 px-3 py-2 shadow-lg backdrop-blur-md">
                <span className="px-1 text-xs font-semibold uppercase tracking-wider text-muted">Кассеты</span>
                {hud.tapes.map((tape) => (
                  <button
                    key={tape.id}
                    type="button"
                    aria-pressed={hud.selectedTape === tape.id}
                    onClick={() => {
                      const sim = worldRef.current?.sim;
                      if (sim?.selectTape(tape.id)) setHud(sim.hud());
                    }}
                    className={hud.selectedTape === tape.id
                      ? "rounded-full border border-primary bg-primary px-3 py-1.5 text-sm font-semibold text-bg"
                      : "rounded-full border border-line bg-surface px-3 py-1.5 text-sm text-fg"}
                  >
                    {tape.title}
                  </button>
                ))}
              </div>
            ) : null}
            {hud.prompt.includes("экран") ? (
              <button
                type="button"
                className="pointer-events-auto rounded-full bg-primary px-4 py-1 text-sm font-medium text-bg"
                onClick={() => worldRef.current?.toggleTapeScreen()}
              >
                {hud.tape === "paused" ? "На паузе · весь экран" : "Весь экран"}
              </button>
            ) : null}
            {hud.nearTapeDeck && (hud.tape === "playing" || hud.tape === "paused") ? (
              <button
                type="button"
                className="pointer-events-auto rounded-full border border-line bg-surface/95 px-4 py-1 text-sm font-medium"
                onClick={() => {
                  const sim = worldRef.current?.sim;
                  if (sim?.ejectTape()) setHud(sim.hud());
                }}
              >
                {inputKind === "pointer" ? "V · Извлечь кассету" : "Извлечь кассету"}
              </button>
            ) : null}
            {live && phase === "play" && !talk && (hud.hallReady || hud.dance) && trainingTracks.length ? (
              <div data-bcm-training-dj className={`pointer-events-auto fixed right-3 z-20 w-max max-w-[min(17rem,46vw)] rounded-lg bg-surface/80 px-2 py-1 text-xs text-text ${touchDevice ? "top-16" : "bottom-3"}`}>
                {/* BUG-112 (owner 26.12.2026): the track lay over the dancer in the middle of the screen. */}
                <p className="truncate font-medium">♪ {trainingTracks.find(track => track.url === selectedTrainingTrack)?.name || "MP3"}{hud.dance?.chart?.live ? <span data-track-bpm> · {Math.round(hud.dance.chart.bpm ?? 0)} BPM</span> : null}</p>
                <div className="flex items-center justify-center gap-2">
                  <button type="button" aria-label="Предыдущий трек" data-training-prev className="rounded border border-line px-3 py-1" onClick={() => onTrainingCycle?.(-1)}>‹</button>
                  <span>{Math.max(1, trainingTracks.findIndex(track => track.url === selectedTrainingTrack) + 1)}/{trainingTracks.length}</span>
                  <button type="button" aria-label="Следующий трек" data-training-next className="rounded border border-line px-3 py-1" onClick={() => onTrainingCycle?.(1)}>›</button>
                  {hud.dance ? <button type="button" aria-label="Воспроизвести трек" data-training-play className="rounded border border-line px-2 py-1" onClick={onTrainingPlay}>▶</button> : null}
                </div>
                {inputKind === "pad" ? <p>L3 · следующий трек</p> : null}
                <details data-training-own><summary className="cursor-pointer py-1 text-muted">Свой трек</summary>
                <label className="block mt-1">Файл с музыкой
                  <input className="block max-w-[220px] text-xs" type="file" accept="audio/*" onChange={e=>{const f=e.target.files?.[0];if(f)void analyzeFile(f);}}/>
                </label>
                {chart&&<p>{chart.name} · низ {chart.lanes.kick.length} · перкуссия {chart.lanes.percussion.length} · средние атаки {chart.lanes.melody.length}</p>}
                {chartNote&&<p>{chartNote}</p>}
                {chart&&<button type="button" onClick={()=>{chartRef.current=null;setChart(null);if(worldRef.current)worldRef.current.sim.rhythmChart=null;setChartNote("Учебная сетка со следующего подхода");}}>Учебный режим</button>}
                </details>
              </div>
            ) : null}
            {hud.dance && phase === "play" ? (
              <div data-bcm-bboy={hud.dance.mode} data-bcm-bow={hud.dance.bow ?? undefined} className="fixed inset-x-0 top-2 z-20 mx-auto w-max max-w-[92vw] rounded-xl bg-surface/75 px-3 py-1 text-center text-sm text-text">
                <p className="font-medium text-primary">
                  {hud.dance.mode === "solo" ? "Соло" : `Баттл · раунд ${Math.min(hud.dance.round, hud.dance.rounds)}/${hud.dance.rounds} · ход игрока ${hud.dance.player}`}
                  {hud.dance.over || hud.dance.bow ? "" : ` · ${hud.dance.timeLeft} с`}
                </p>
                <p>
                  {hud.dance.mode === "solo" ? `Очки ${hud.dance.scores[0]}` : `Игрок 1 — ${hud.dance.scores[0]} · Игрок 2 — ${hud.dance.scores[1]}`}
                </p>
                <p className="text-muted">{hud.dance.swap ? "Смена танцора…" : hud.dance.note}</p>
                {hud.dance.over&&<p className="text-xs" data-tutting-result>{hud.dance.tutTotals.map((s,i)=>i===1&&hud.dance?.mode==="solo"?null:`Игрок ${i+1}: Tutting ${s.hits}/${s.attempts} · Toprock ${hud.dance!.toprockTotals[i].hits}/${hud.dance!.toprockTotals[i].attempts}`).filter(Boolean).join(" · ")}</p>}
                {!hud.dance.over&&!hud.dance.swap&&!hud.dance.bow&&<div data-tutting-grid className="mt-1 text-xs">
                  <div className="flex items-center justify-center gap-2" data-beat-bar><b className="text-amber-400">шаг</b><div className="relative my-1 h-3 w-48 rounded bg-bg">
                    <span title="Toprock" className="absolute inset-y-0 w-1 bg-amber-400" style={{left:`${100*(1-hud.dance.toprock.prepare/.5)}%`}}/>
                    <span className="absolute inset-y-0 w-1 bg-cyan-400" style={{left:`${100*(1-hud.dance.tut.prepare/.5)}%`}}/>
                    <span className="absolute -top-0.5 h-3 w-2 rounded bg-primary" style={{left:`${Math.min(95,100*(1-(hud.dance.tut.until??.5)/.5))}%`}}/>
                  </div><b className="text-cyan-400">руки</b></div>
                  <details data-dance-more className="pointer-events-auto"><summary className="cursor-pointer text-muted">Подробно</summary>
                  <p>{hud.dance.chart?.live?`Удары трека · ${hud.dance.chart.bpm} BPM`:hud.dance.chart?"Карта акцентов · часы подхода":"Учебная сетка 120 BPM"} · Tutting {hud.dance.tut.hits}/{hud.dance.tut.attempts} · серия {hud.dance.tut.combo}</p>
                  <p data-toprock-timing>Toprock: {hud.dance.toprock.hits}/{hud.dance.toprock.attempts} · серия {hud.dance.toprock.combo}{hud.dance.toprock.last===null?"":` · ${Math.round(hud.dance.toprock.last*1000)} мс`}</p>
                  {hud.dance.chart?<p>Шаг: {hud.dance.toprock.until===null?"—":Math.round(hud.dance.toprock.until*1000)+" мс"} · Руки: {hud.dance.tut.until===null?"—":Math.round(hud.dance.tut.until*1000)+" мс"} · Перкуссия: {hud.dance.percussionUntil===null?"—":Math.round(hud.dance.percussionUntil*1000)+" мс"} · Срывы {hud.dance.stumbles[hud.dance.player-1]}</p>:null}
                  <p>{hud.dance.tut.error===null?"—":`Фиксация: ${Math.round(hud.dance.tut.error*1000)} мс`}</p>
                  <p data-island-camera-hint className="text-muted">{islandCameraText(inputKind)}</p>
                  </details>
                </div>}
                {hud.dance.bow ? (
                  <button type="button" className="pointer-events-auto rounded-full border border-line px-3 py-1 text-xs" onClick={()=>{
                    const sim=worldRef.current?.sim; if(sim){sim.skipDanceBow();setHud(sim.hud());}
                  }}>Пропустить поклон {inputKind === "pad" ? "(A / Start)" : inputKind === "pointer" ? "(Space / Esc)" : ""}</button>
                ) : null}
                {hud.dance.mode === "solo" && !hud.dance.over && !hud.dance.bow ? (
                  <div data-bcm-teacher-lessons className={`pointer-events-auto fixed left-3 z-20 w-max max-w-[46vw] rounded-lg bg-surface/80 px-2 py-1 text-left text-xs ${touchDevice ? "top-16" : "bottom-3"}`}>
                    <p className="text-muted">JahMan, покажи:</p>
                    <div className="flex flex-wrap gap-1">
                      {lessonMoves.map(move => <button key={move} type="button" data-teacher-move={move} className="rounded border border-line px-2 py-1" onClick={() => requestLesson(move)}>{move === "freeze" ? "Freeze" : move === "toprock" ? "Toprock" : "99"}</button>)}
                      <button type="button" className="rounded border border-line px-2 py-1" onClick={() => {worldRef.current?.stopTeacherDemo();setLessonStatus("");}}>Стоп</button>
                    </div>
                    {inputKind === "pad" ? <p>R3 · следующий учебный показ</p> : null}
                    {lessonStatus ? <p data-teacher-status role="status">{lessonStatus}</p> : null}
                  </div>
                ) : null}
                <p className="text-xs text-muted">
                  {hud.dance.mode === "solo" ? "" : (hud.dance.controls === "keyboard" ? (inputKind === "touch" ? "Касание" : "Клавиатура") : hud.dance.controls === "pad1" ? "Геймпад 1" : "Геймпад 2") + " · Игрок " + hud.dance.player + ": "}
                  {hud.dance.bow ? "Приветствие" : islandDanceText(hud.dance.controls, inputKind, hud.dance.over, hud.dance.mode === "solo").replace(/^Соло: [^·]*· /, "")}
                </p>
              </div>
            ) : null}
            {hud.hallReady && phase === "play" && !talk && !hud.dance ? (
              <div className="pointer-events-auto flex gap-2" data-bcm-hall-start>
                {(["solo", "battle"] as const).map((mode) => (
                  <button key={mode} type="button" data-bcm-hall-mode={mode}
                    className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-bg"
                    onClick={() => {
                      const sim = worldRef.current?.sim;
                      if (sim?.startDance(mode)) setHud(sim.hud());
                    }}>
                    {islandHallLabel(mode, inputKind)}
                  </button>
                ))}
              </div>
            ) : null}
            {hud.prompt && phase === "play" && !talk && !hud.dance ? (
              <p data-island-prompt className="rounded-full bg-surface/90 px-4 py-1 text-sm font-medium text-primary">
                {islandPromptText(hud.prompt, inputKind)}
              </p>
            ) : null}
          </div>

          <ul data-island-quests className={`pointer-events-none max-w-xs space-y-1 self-start${hud.dance ? " invisible" : ""}`}>
            {hud.escort&&hud.escort.phase!=="safe"&&<li data-island-escort={hud.escort.phase} className="rounded-xl border border-line bg-surface/88 px-3 py-1.5 text-sm"><span className="font-medium">Пропавший геодезист</span><span className="text-muted"> · {hud.escort.status}</span></li>}
            {hud.quests.map((quest) => (
              <li
                key={quest.id}
                className="rounded-xl border border-line bg-surface/88 px-3 py-1.5 text-sm backdrop-blur-md"
              >
                <span className="font-medium text-fg">{quest.title}</span>
                <span className="text-muted"> · {quest.status}</span>
                {hud.questCard?.slot === quest.id ? (
                  <div className="mt-1 text-xs text-muted" data-planet-quest-card={hud.questCard.id} data-quest-completed={hud.questCard.completed}>
                    <p>{hud.questCard.completed}/{hud.questCard.steps.length} · {hud.questCard.steps.find(step=>!step.done)?.label ?? "Завершено"}</p>
                    <p>Награда: {hud.questCard.reward}</p>
                    <p>{hud.questCard.hazard}</p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {talk && phase === "play" ? (
        <section data-gamepad-menu className="absolute inset-x-3 bottom-3 z-30 rounded-2xl border border-line bg-surface/95 p-4 md:inset-x-auto md:bottom-6 md:left-1/2 md:w-[28rem] md:-translate-x-1/2">
          <p className="text-xs tracking-widest text-primary uppercase">{talk.who}</p>
          <p className="mt-2 text-sm text-fg">{talk.pages[talk.i]}</p>
          <button
            type="button"
            onClick={advanceTalk}
            className="mt-3 h-12 w-full rounded-xl bg-primary font-medium text-bg"
          >
            {lastPage ? "Закрыть" : "Дальше"}
          </button>
        </section>
      ) : null}

      {phase === "play" && !talk && touchDevice && (!hud.dance || hud.dance.controls === "keyboard") ? (
        <TouchPad
          stick={{ up: "KeyW", down: "KeyS", left: "KeyA", right: "KeyD" }}
          buttons={hud.dance ? [
            { code: "Space", label: "99", primary: true },
            { code: "KeyW", label: "Топрок" },
            { code: "KeyQ", label: "Фриз" },
            { code: "KeyE", label: hud.dance.over ? "Готово" : "Ход" },
            { code: "KeyR", label: "Выход" },
          ] : hud.carpet && hud.mode === "bike" ? [
            { code: "KeyX", label: "Огонь", primary: true },
            { code: "Space", label: "Выше" },
            { code: "KeyQ", label: "Ниже" },
            { code: "KeyF", label: "Выйти" },
          ] : [
            { code: "Space", label: "Прыжок", primary: true },
            { code: "KeyE", label: "Взять" },
            { code: "KeyF", label: "Сесть" },
            { code: "ShiftLeft", label: "Форсаж" },
          ]}
          extras={hud.dance ? [] : [
            { code: "KeyV", label: "Кассета" },
            { code: "KeyC", label: "Настроение" },
            { code: "KeyQ", label: "Вниз" },
            ...(hud.carpet && hud.mode === "bike" ? [{ code: "KeyE", label: "Купить" }, { code: "ShiftLeft", label: "Форсаж" }] : []),
          ]}
          tilt={tilt}
          onTilt={() => void toggleTilt().then((on) => setTilt(on || tiltEnabled()))}
        />
      ) : null}

      {phase === "pause" ? (
        <section data-gamepad-menu className="absolute inset-0 z-30 grid place-items-center bg-bg/55 p-4">
          <div className="w-full max-w-sm rounded-2xl border border-line bg-surface p-5">
            <h2 className="font-display text-4xl leading-none">Пауза</h2>
            <p className="mt-2 text-sm text-muted">
              Посадка на юге, архив на западе, кольцо гонки на севере. {inputKind === "pointer" ? "R или кнопка компаса возвращает на плиту." : "Кнопка компаса возвращает на плиту."}
            </p>
            <button
              type="button"
              onClick={() => setPhaseBoth("play")}
              className="mt-4 h-12 w-full rounded-xl bg-primary font-medium text-bg"
            >
              Дальше
            </button>
            <button
              type="button"
              onClick={() => setPhaseBoth("gate")}
              className="mt-2 h-12 w-full rounded-xl border border-line"
            >
              К посадке
            </button>
          </div>
        </section>
      ) : null}
    </main>
  );
}
