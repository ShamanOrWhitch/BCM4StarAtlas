import { useEffect, useRef, useState } from "react";
import { activeKeys, bindKeyboard, clearTouchInput, readTouchStick } from "@/game/input";
import { bindGamepad, notePadAction } from "@/game/gamepad";
import { flightIntent, spaceInversion } from "@/game/sphere/flight-intent";
import { createFlightTilt, TILT_LABEL, type TiltStatus } from "@/game/sphere/flight-tilt";
import { createFlightMouse } from "@/game/sphere/flight-mouse";
import { useInputKind } from "./use-input-kind";
import { TouchPad, useTouchDevice } from "./touch-pad";
import { requestPandaControls } from "@/game/island/control-hints";
import { orbisHints, hintSuffix, orbisIntroContext } from "@/game/sphere/control-hints";
import { CAPTAIN, CASTLE_TIERS, FLEET, LOOT_NAMES, SPELLS, SPELL_ORDER, createOrbis, type FleetId, type LootKind, type SpellId, type OrbitState, type Orbis } from "@/game/sphere/orbis";
import { registerPlanetPresence } from "@/game/net-presence";
import { createOrbisScene } from "@/game/sphere/sphere-scene";
import { createSupaflexView } from "@/game/supaflex/view";
import { TOWER_LEVELS } from "@/game/supaflex/levels";
import type { Dir } from "@/game/supaflex/core";
import { formatWaveTime, type WaveState } from "@/game/supaflex/wave";
import { createDeadlockMonitor, createStepper, rebaseStepper, padDir, hackPadEdges, step as stepHack } from "@/game/supaflex/input";

/**
 * Orbis — the sphere planet (IDEA-033). The captain's briefing, then the flight over the whole
 * planet on the one ship core: W/S thrust, A/D slip, the mouse or Q/E turn, the mouse points the nose, R/F height, Space or the left button fire, Shift boost; spells: G (pad D-pad up)
 * casts, Z / C (D-pad left / right) choose, 1–4 choose at once.
 */
type Hud = {
  phase: "briefing" | "fly";
  orbit: OrbitState | null;
  hp: number;
  hpMax: number;
  hold: LootKind[];
  cap: number;
  materials: Record<LootKind, number>;
  castle: number;
  towers: number;
  own: number;
  shield: boolean;
  fortressOpen: boolean;
  /** Own Maxhog haulers: how many, how many on a run; loot the pirates took. */
  haulers: { all: number; out: number; down: number };
  stolen: number;
  rivalStock: number;
  rivalFleet: number;
  note: string;
  village: { name: string; ask: string } | null;
  patrolThreat: boolean;
  guide: ReturnType<Orbis["guide"]>;
  ship: string;
  /** SupaFlex: the hack in progress, or whether a tower is near enough to hack. */
  hack: ({ waveEnabled: boolean } & Pick<WaveState, "waveTimer" | "waveTarget" | "waveRooms" | "waveResult" | "wavePending" | "wavePaused"> & { stage: number; title: string; cores: number; need: number; state: string; side: number; room: number; rooms: number; got: number; roomNeed: number; cause: string | null; disks: number; power: number; stuck: boolean; deadlock: boolean }) | null;
  hackable: boolean;
  /** Spells: the chosen one, charges of each, the shield's time left. */
  spell: SpellId;
  spells: Record<SpellId, number>;
  shieldFor: number;
};

export function SphereWorld({
  live = true,
  mode = "single",
  arrivalShip,
  planetSeed,
  onReady,
  onLoadError,
  onStartAudio,
  onHackAudio,
  onTakeoff,
}: {
  live?: boolean;
  mode?: "single" | "multi";
  arrivalShip?: import("@/game/sphere/orbis").ArrivalShip;
  planetSeed?: number;
  /** Owner 09.12.2026: "нужна кнопка взлёта с Orbis в космос иначе мы там застряваем". Leaves the planet for space. */
  onTakeoff?: (arrivalShip?: import("@/game/sphere/orbis").ArrivalShip) => void;
  onReady?: () => void;
  onLoadError?: (error: unknown) => void;
  onStartAudio?: () => void;
  /** The SupaFlex hack began (true) or ended (false): the planet switches its music. */
  onHackAudio?: (on: boolean) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameRef = useRef<ReturnType<typeof createOrbis> | null>(null);
  const orbitViewRef = useRef<ReturnType<typeof createOrbisScene> | null>(null);
  const landRef = useRef<HTMLButtonElement | null>(null);
  const takeoffRef = useRef<HTMLButtonElement | null>(null);
  const takeoffArmed = useRef(false);
  const orbitShip = useRef<FleetId>("lancer");
  const [chosenShip,setChosenShip]=useState<FleetId>("lancer");
  const liveRef = useRef(live);
  liveRef.current = live;
  const waveContinueRef = useRef<HTMLButtonElement | null>(null);
  const restartRef = useRef<HTMLButtonElement | null>(null);
  const rulesRef=useRef<HTMLDetailsElement|null>(null);
  const hackAudioRef = useRef(onHackAudio);
  hackAudioRef.current = onHackAudio;
  const inputKind=useInputKind(live);
  const touchDevice=useTouchDevice();
  const touchDiskPending=useRef(false);
  const [tiltStatus,setTiltStatus]=useState<TiltStatus>("off");
  const tiltRef=useRef<ReturnType<typeof createFlightTilt> | null>(null);
  useEffect(() => () => { tiltRef.current?.dispose(); tiltRef.current=null; }, []);
  const toggleTilt=() => { void (tiltRef.current ??= createFlightTilt(window,setTiltStatus)).toggle(); };
  const hints=orbisHints(inputKind);
  const [hud, setHud] = useState<Hud | null>(null);
  const [error, setError] = useState("");
  const hackActive=!!hud?.hack;
  const flightActive=orbisIntroContext(live,hud?.phase,!!hud?.orbit,hackActive);
  const touchFlight=flightActive && touchDevice && inputKind==="touch";
  useEffect(() => { if (flightActive) requestPandaControls("orbis"); }, [flightActive]);
  useEffect(() => {
    if (live && hackActive) requestPandaControls("supaflex");
    if (!live || !hackActive) touchDiskPending.current=false;
  }, [live,hackActive]);
  useEffect(() => { if (hud?.hack?.wavePending) waveContinueRef.current?.focus(); }, [hud?.hack?.wavePending]);
  useEffect(() => { if(hud?.hack?.stuck&&!hud.hack.wavePending&&!hud.hack.wavePaused)restartRef.current?.focus({preventScroll:true}); },[hud?.hack?.stuck,hud?.hack?.wavePending,hud?.hack?.wavePaused]);
  useEffect(() => { if(hud?.orbit?.stage==="select")landRef.current?.focus({preventScroll:true}); },[hud?.orbit?.stage]);

  useEffect(() => {
    if (live) onStartAudio?.();
  }, [live]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    let view: ReturnType<typeof createOrbisScene>;
    const worldSeed = (Number(planetSeed) >>> 0) || (Date.now() >>> 0);
    const game = createOrbis(worldSeed, mode);
    gameRef.current = game;
    try {
      if (arrivalShip && !game.enterAtmosphere(arrivalShip)) throw new Error("Неверный корабль для входа в атмосферу");
      game.importColony(window.BCMMiniSimSession?.orbisColony);
      view = createOrbisScene(canvas, game);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось открыть Орбис");
      onLoadError?.(err);
      return;
    }
    const releasePresence = registerPlanetPresence("orbis", worldSeed, view.netScene, () => {
      if (!liveRef.current || game.state.phase !== "fly" || game.state.orbit || game.state.hack || !game.state.ship) return null;
      return { position: view.netShip.position.toArray(), quaternion: view.netShip.quaternion.toArray() };
    });
    orbitViewRef.current=view;
    (window as unknown as { __BCM_ORBIS_QA__?: unknown }).__BCM_ORBIS_QA__ = { game, orbitStats:view.orbitStats, captain:view.captainSeen };
    const unbindKeys = bindKeyboard(window);
    const mouse = createFlightMouse(canvas, () => liveRef.current && !document.hidden && game.state.phase === "fly" && !!game.state.ship && !game.state.orbit && !game.state.hack);
    const unbindPad = bindGamepad(window, () => game.state.phase === "fly" && !game.state.orbit && !game.state.hack ? "orbis" : "island");
    // SupaFlex draws with Orbis's own renderer (one WebGL context).
    const board = createSupaflexView(view.renderer);
    // The hack's stepper (owner 04.12.2026: "управление на джойстике какое-то тугое"): a new direction at once, a held one
    // repeats after a short delay; the pad's stick by its dominant axis.
    const stepper = createStepper();
    let stepBoard: NonNullable<typeof game.state.hack>["board"] | null = null;
    let stepPhase = -1, stepRoom = -1, stepActive = false;
    const deadlockMonitor = createDeadlockMonitor();
    let hackTime=0;
    let warning={warning:false,deadlock:false};
    let wasDown = new Set<string>();
    let padWas = [false, false, false];
    let frame = 0;
    let last = performance.now();
    let hackClockWasActive=false;
    const resetHackClock=()=>{hackClockWasActive=false;};
    document.addEventListener("visibilitychange",resetHackClock);
    let lastHud = 0;
    let readySent = false;
    let hacking = false;
    let announcedWave: typeof game.state.hack = null;
    let physicalWas:boolean[]=[];
    let previousContext="";
    let fireBlocked=false;
    let orbitButtons=[false,false,false,false,false];
    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      const elapsed=Math.max(0,now-last);
      const dt = Math.min(0.05, elapsed / 1000);
      last = now;
      // Physical pad actions are read below in their own game context. The
      // shared menu reader still drives the captain menu, not the puzzle.
      let k = activeKeys(false);
      const has = (...codes: string[]) => codes.some((c) => k.has(c));
      const pressed = (...codes: string[]) => codes.some((c) => k.has(c) && !wasDown.has(c));
      const hack = game.state.hack;
      // Warning analysis tracks real active elapsed time, not the physics
      // delta cap. No time accumulates across hidden or paused intervals.
      const clockActive=!!hack&&liveRef.current&&!document.hidden&&!hack.wavePending&&!hack.wavePaused;
      if(clockActive&&hackClockWasActive)hackTime+=elapsed;
      hackClockWasActive=clockActive;
      const wavePad = typeof navigator !== "undefined" && navigator.getGamepads ? Array.from(navigator.getGamepads()).find(Boolean) : null;
      const context=hack?"hack":game.state.orbit?"orbit":game.state.phase;
      const sameContext=context===previousContext;
      // A touch disk tap belongs to this hack only. Release prior context
      // touch holds before the new context can read them.
      const touchDiskEdge=sameContext && context==="hack" && touchDiskPending.current;
      touchDiskPending.current=false;
      if(!sameContext && liveRef.current) { clearTouchInput(); k=activeKeys(false); }
      const physical=hackPadEdges(wavePad,physicalWas,sameContext);
      physicalWas=physical.down;
      // A and RT both fire, as in space; one held from another context must be let go first.
      const padFire=physical.down[0]||physical.down[7];
      if(!sameContext)fireBlocked=padFire;
      if(!padFire)fireBlocked=false;
      previousContext=context;
      if (context!=="fly" || !liveRef.current || document.hidden) mouse.release();
      const dir: Dir = padDir(wavePad) ?? (has("ArrowUp", "KeyW") ? "U" : has("ArrowDown", "KeyS") ? "D" : has("ArrowLeft", "KeyA") ? "L" : has("ArrowRight", "KeyD") ? "R" : "W");
      const currentRoom = hack?.board.rooms?.at ?? 0;
      const canStep = !!hack && clockActive && hack.board.state === "play";
      if (hack && (stepBoard !== hack.board || stepPhase !== hack.board.phase || stepRoom !== currentRoom || !stepActive)) {
        rebaseStepper(stepper, now, dir);
      }
      stepBoard = hack?.board ?? null;
      stepPhase = hack?.board.phase ?? -1;
      stepRoom = currentRoom;
      stepActive = canStep;
      const hackStartEdge=physical.start;
      const wavePadEdge=physical.start||physical.confirm;
      if(hack&&wavePadEdge&&liveRef.current&&!document.hidden)notePadAction(window);
      // Track spell edges in every context so a held menu/hack direction is not a new flight command.
      const dpadNow = [12, 14, 15].map(i => !!wavePad?.buttons[i]?.pressed);
      const dpadEdges = dpadNow.map((down,i) => down && !padWas[i]);
      padWas = dpadNow;
      // The hack's own music while it lasts.
      if (!!hack !== hacking) { hacking = !!hack; hackAudioRef.current?.(hacking); }
      const orbit=game.state.orbit;
      const orbitNow=[0,1,9,4,5].map(i=>!!wavePad?.buttons[i]?.pressed);
      // Capture edges before replacing the previous frame (PLANET-CORE-1, #282).
      const orbitEdges=orbitNow.map((down,i)=>down&&!orbitButtons[i]);
      const orbitEdge=(i:number)=>orbitEdges[i];
      orbitButtons=orbitNow;
      if(orbit){
        if(liveRef.current&&!document.hidden){
          if(orbit.stage==="select"){
            const axis=(i:number)=>{const v=wavePad?.axes[i]??0;return Math.abs(v)>.2?v:0;};
            const yaw=axis(0)||((has("ArrowRight","KeyD")?1:0)-(has("ArrowLeft","KeyA")?1:0));
            const pitch=-axis(1)||((has("ArrowUp","KeyW")?1:0)-(has("ArrowDown","KeyS")?1:0));
            if(yaw||pitch)game.rotateOrbit(yaw*dt*.9,pitch*dt*.9);
            if(orbitEdge(3)||orbitEdge(4)){
              const at=FLEET.findIndex(f=>f.id===orbitShip.current);
              const id=FLEET[(at+(orbitEdge(3)?-1:1)+FLEET.length)%FLEET.length].id;
              orbitShip.current=id;setChosenShip(id);
            }
            if(orbitEdge(1)||pressed("Escape"))game.cancelOrbit();
            else if(orbitEdge(0)||orbitEdge(2)||pressed("Enter","Space"))game.confirmOrbit(orbitShip.current);
          }else game.step(dt,{});
        }
        wasDown=new Set(k);
        view.frame(now);
      } else if (hack) {
        const active = liveRef.current && !document.hidden;
        const wasPending = hack.wavePending;
        if (active) game.step(dt, {});
        if (hack.waveResult && announcedWave !== hack) {
          announcedWave = hack;
          window.dispatchEvent(new CustomEvent("bcm:supaflex:wave-result", { detail: { result: hack.waveResult, rooms: hack.waveRooms, target: hack.waveTarget, tower: hack.tower } }));
        }
        if (active && hack.wavePending) {
          if (wasPending && (wavePadEdge || pressed("Escape", "Enter", "Space"))) game.dismissHackWave();
        } else if (active && hack.wavePaused) {
          if (hackStartEdge || pressed("KeyP", "Escape", "Enter")) game.setHackPaused(false);
        } else if (active) {
        warning=deadlockMonitor(hack.board,hackTime,256,8);
        // A/Start confirms a signalled restart before the usual diskette/leave
        // mappings. Wave result and pause retain their existing priority.
        if(warning.warning&&(wavePadEdge||pressed("Enter"))){
          game.hackRestart();
          warning=deadlockMonitor(hack.board,hackTime,0);
        } else {
        // The hack: one move per step while a direction is held (at once when it changes); gravity goes on meanwhile.
        // SupaFlex has its own actions: RB disk, Y retry, Back reset,
        // Start leave, R3 rules. B, triggers and LB never exit or mutate the board.
        if (hackStartEdge || pressed("Escape")) game.leaveHack();
        else if (physical.rules && rulesRef.current) rulesRef.current.open=!rulesRef.current.open;
        else if (hack.waveEnabled && pressed("KeyP")) game.setHackPaused(true);
        else if (physical.reset || pressed("Backspace")) game.hackResetBoard();
        else if (physical.restart || pressed("KeyR")) game.hackRestart();
        else if (hack.board.state === "play" && hack.board.disks>0 && (physical.disk || touchDiskEdge || pressed("Space"))) {
          game.hackMove("B");
          rebaseStepper(stepper, now, dir);
        }
        else if (hack.board.state === "play" && !warning.deadlock) {
          if (stepHack(stepper, dir, now)) game.hackMove(dir);
        }
        }
        }
        wasDown = new Set(k);
        if (game.state.hack) board.render(game.state.hack.board, now);
        else view.frame(now);
      } else {
      warning=deadlockMonitor(null,hackTime,0);
      // B is an explicit flight action; it cannot leak into the puzzle.
      let takeoffInput = false;
      if (context==="fly" && liveRef.current && !document.hidden && onTakeoff && takeoffRef.current) {
        if (takeoffArmed.current) {
          takeoffInput = true;
          if (physical.confirm || physical.start) {
            fireBlocked = padFire;
            takeoffRef.current.click();
          } else if (physical.back || pressed("Escape")) {
            takeoffArmed.current = false;
            takeoffRef.current.blur();
          }
        } else if (physical.start) {
          takeoffArmed.current = true;
          takeoffInput = true;
          takeoffRef.current.focus({preventScroll:true});
        }
      }
      if (context==="fly" && liveRef.current && !document.hidden && !takeoffInput && !takeoffArmed.current) {
      if ((physical.back || pressed("KeyH", "KeyX")) && game.hackable() != null) game.startHack();
      // Spells (IDEA-057 step 4): G or the pad's D-pad up casts; Z / C or D-pad left / right choose; 1–4 choose at once.
      if (pressed("KeyG") || dpadEdges[0]) game.castSpell();
      if (pressed("KeyZ") || dpadEdges[1]) game.chooseSpell(-1);
      if (pressed("KeyC") || dpadEdges[2]) game.chooseSpell(1);
      SPELL_ORDER.forEach((id, i) => { if (pressed(`Digit${i + 1}`)) game.chooseSpell(id); });
      }
      wasDown = new Set(k);
      if (context==="fly" && !game.state.hack && liveRef.current && !document.hidden && !takeoffInput && !takeoffArmed.current) game.step(dt, flightIntent(k, wavePad, !fireBlocked && padFire, readTouchStick(), tiltRef.current?.read(), mouse.read(dt), spaceInversion()));
      view.frame(now);
      }
      if (!readySent) { readySent = true; onReady?.(); }
      if (now - lastHud > 100) {
        lastHud = now;
        const s = game.state;
        const stuck = warning.warning, deadlock=warning.deadlock;
        const make = s.ship ? game.activeMake() : null;
        setHud({
          phase: s.phase,
          orbit: s.orbit ? {...s.orbit,view:{...s.orbit.view},candidate:{...s.orbit.candidate,n:{...s.orbit.candidate.n}}}:null,
          hp: s.hp,
          hpMax: make ? make.hp : 0,
          hold: s.hold.slice(),
          cap: make ? make.cap : 0,
          materials: { ...s.materials },
          castle: s.castle,
          towers: s.towers.filter((t) => t.hp > 0 && !t.captured).length,
          own: s.towers.filter((t) => t.captured).length,
          guide: game.guide(),
          shield: game.shieldUp(),
          fortressOpen: s.fortress.open,
          haulers: {
            all: s.haulers.filter((h) => !h.pirate).length,
            out: s.haulers.filter((h) => !h.pirate && (h.task === "out" || h.task === "back")).length,
            down: s.haulers.filter((h) => !h.pirate && h.task === "down").length,
          },
          stolen: s.stolen,
          rivalStock: Object.values(s.rival.stock).reduce((a,b)=>a+b,0),
          rivalFleet: s.haulers.filter(h=>h.pirate).length,
          note: s.noteFor > 0 ? s.note : "",
          village: game.villageNear(),
        patrolThreat:s.patrols.some(p=>p.mode==="warn"||p.mode==="chase"),
          ship: make ? make.name : "",
          hack: s.hack ? { stage: s.hack.stage, title: s.hack.title, cores: s.hack.board.cores, need: s.hack.board.need, state: s.hack.board.state, side: s.hack.board.player.side, room: (s.hack.board.rooms?.at ?? 0) + 1, rooms: s.hack.board.rooms?.count ?? 1, got: s.hack.board.rooms ? s.hack.board.rooms.got[s.hack.board.rooms.at] : s.hack.board.cores, roomNeed: s.hack.board.rooms ? s.hack.board.rooms.need[s.hack.board.rooms.at] : s.hack.board.need, cause: s.hack.board.cause, disks: s.hack.board.disks, power: s.hack.board.power, stuck, deadlock, waveEnabled: s.hack.waveEnabled, waveTimer: s.hack.waveTimer, waveTarget: s.hack.waveTarget, waveRooms: s.hack.waveRooms, waveResult: s.hack.waveResult, wavePending: s.hack.wavePending, wavePaused: s.hack.wavePaused } : null,
          hackable: !s.hack && game.hackable() != null,
          spell: s.spell,
          spells: { ...s.spells },
          shieldFor: s.shieldFor,
        });
      }
    };
    frame = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(frame);
      document.removeEventListener("visibilitychange",resetHackClock);
      unbindKeys();
      mouse.dispose();
      unbindPad();
      board.dispose();
      orbitViewRef.current=null;
      releasePresence();
      view.dispose();
    };
  }, []);

  const take = (id: FleetId) => gameRef.current?.takeShip(id);
  const takeoff = () => {
    const g=gameRef.current;
    if(!g||!liveRef.current||g.state.phase!=="fly"||!g.state.ship||g.state.hack||g.state.orbit)return;
    takeoffArmed.current=false;
    takeoffRef.current?.blur();
    const session=window.BCMMiniSimSession;
    if(session)session.orbisColony=g.exportColony();
    onTakeoff?.(g.state.arrivalShip ?? undefined);
  };
  const touchSpell=(id?:SpellId)=>{
    const g=gameRef.current;
    if(!g || document.hidden || !orbisIntroContext(liveRef.current,g.state.phase,!!g.state.orbit,!!g.state.hack)) return;
    if(id) g.chooseSpell(id); else g.castSpell();
  };
  const next = hud ? CASTLE_TIERS[hud.castle] : null;
  const panel = "rounded-2xl bg-slate-900/80 px-4 py-3 text-slate-100 shadow-lg backdrop-blur";

  return (
    <div className="relative h-full w-full overflow-hidden bg-slate-950" data-bcm-planet="orbis" data-orbis-input={inputKind}>
      <canvas ref={canvasRef} className={hud?.hack?"absolute left-0 top-0 h-[60%] w-full sm:h-full sm:w-[64%]":"absolute inset-0 h-full w-full"} style={hud?.orbit?.stage==="select"?{touchAction:"none",cursor:"crosshair"}:undefined} onPointerDown={e=>{if(hud?.orbit?.stage==="select")orbitViewRef.current?.pickOrbit(e.clientX,e.clientY);}} />
      {error ? <div className={`${panel} absolute left-4 top-4`}>{error}</div> : null}
      {hud && hud.phase === "briefing" && !hud.orbit ? (
        <div className={`${panel} absolute bottom-2 left-2 right-2 max-h-[72%] overflow-y-auto sm:left-auto sm:right-4 sm:bottom-auto sm:top-1/2 sm:max-h-[96%] sm:w-[min(58vw,520px)] sm:-translate-y-1/2`} data-orbis-briefing data-gamepad-menu>
          <div className="text-xs uppercase tracking-widest text-amber-300">Орбис · база на северном полюсе</div>
          <div className="mt-1 text-lg font-bold">{CAPTAIN.name}</div>
          {CAPTAIN.lines.map((line) => <p key={line} className="mt-2 text-sm leading-snug">{line}</p>)}
          <button type="button" data-orbis-open-orbit className="mt-3 min-h-11 w-full rounded-xl bg-sky-700 px-3 py-2 font-semibold focus:outline focus:outline-2 focus:outline-amber-300" onClick={()=>gameRef.current?.openOrbit()}>Орбита · выбрать место посадки</button>
          <div className="mt-3 grid gap-2 sm:grid-cols-3">
            {FLEET.map((make) => (
              <button key={make.id} type="button" data-orbis-ship={make.id}
                className="rounded-xl border border-amber-300/50 bg-slate-800 px-3 py-2 text-left hover:bg-slate-700 focus:outline focus:outline-2 focus:outline-amber-300"
                onClick={() => take(make.id)}>
                <div className="font-semibold">{make.name}</div>
                <div className="text-xs text-slate-300">{make.note}</div>
              </button>
            ))}
          </div>
          <div className="mt-3 text-xs text-slate-400">{hints.flight}</div>
        </div>
      ) : null}
      {hud?.orbit?.stage==="select" ? <>
        <div className={`${panel} absolute left-2 right-2 top-2 text-xs sm:left-4 sm:right-auto sm:top-4`} data-orbis-orbit>
          <div className="font-bold text-sm text-amber-300">Орбис · орбита</div>
          <div>{hints.orbit}</div>
          <div>Голубой — база · красный — пираты · зелёный — посёлки</div>
        </div>
        <div className={`${panel} absolute bottom-2 left-2 right-2 text-sm sm:left-1/2 sm:right-auto sm:w-96 sm:-translate-x-1/2`} data-orbis-landing-panel>
          <div data-orbis-coordinate className="font-semibold tabular-nums">{hud.orbit.candidate.latitude.toFixed(2)}° шир. · {hud.orbit.candidate.longitude.toFixed(2)}° долг.</div>
          <div className={hud.orbit.candidate.safe?"text-green-200":"text-red-300"} data-orbis-safety>{hud.orbit.candidate.safe?"Свободный участок · низкие холмы":hud.orbit.candidate.reason} · {hud.orbit.candidate.height.toFixed(1)} м</div>
          <label className="mt-1 flex items-center justify-between gap-2 text-xs">Корабль
            <select className="min-h-10 rounded bg-slate-800 px-2 text-sm" value={chosenShip} onChange={e=>{const id=e.target.value as FleetId;orbitShip.current=id;setChosenShip(id);landRef.current?.focus({preventScroll:true});}}>
              {FLEET.map(f=><option key={f.id} value={f.id}>{f.name}</option>)}
            </select>
          </label>
          <div className="mt-1 grid grid-cols-2 gap-2">
            <button type="button" ref={landRef} data-orbis-land aria-disabled={!hud.orbit.candidate.safe} className="min-h-11 rounded-lg bg-sky-700 px-2 py-2 font-bold focus:outline focus:outline-2 focus:outline-amber-300 aria-disabled:opacity-50" onClick={()=>gameRef.current?.confirmOrbit(orbitShip.current)}>Посадка{hintSuffix(hints.land)}</button>
            <button type="button" data-orbis-orbit-back className="min-h-11 rounded-lg bg-slate-700 px-2 py-2 focus:outline focus:outline-2 focus:outline-amber-300" onClick={()=>gameRef.current?.cancelOrbit()}>Назад{hintSuffix(hints.back)}</button>
          </div>
        </div>
      </> : null}
      {hud?.orbit?.stage==="descent" ? <div className={`${panel} absolute left-2 right-2 top-2 text-center text-sm`} data-orbis-descent>Спуск к выбранной площадке · {Math.round(hud.orbit.elapsed/2*100)}%</div> : null}
      {hud && hud.hack ? (
        <div className={`${panel} absolute bottom-0 left-0 right-0 h-[40%] overflow-y-auto rounded-none text-sm sm:left-[64%] sm:top-0 sm:h-full`} data-supaflex-hud>
          <div className="text-xs uppercase tracking-widest text-sky-300">SupaFlex · взлом терминала башни</div>
          {hud.hack.waveEnabled && <div data-supaflex-wave-hud className="mt-1 flex flex-wrap items-center gap-3 font-semibold tabular-nums">
            <span>Волна: <span data-supaflex-wave-timer>{formatWaveTime(hud.hack.waveTimer)}</span></span>
            <span data-supaflex-wave-rooms>Комнаты {hud.hack.waveRooms}/{hud.hack.waveTarget}</span>
          </div>}
          {hud.hack.wavePending && <div data-supaflex-wave-result role="status" className="mt-2 rounded-lg border border-sky-300 bg-slate-800 p-2">
            <div className="font-bold">{hud.hack.waveResult === "success" ? "Волна отбита!" : "Волна пришла!"}</div>
            <button ref={waveContinueRef} type="button" data-supaflex-wave-continue className="mt-1 min-h-11 w-full rounded-lg bg-sky-700 px-3 py-2 font-semibold focus:outline focus:outline-2 focus:outline-amber-300" onClick={() => gameRef.current?.dismissHackWave()}>Дальше{hintSuffix(hints.next)}</button>
          </div>}
          <div className="mt-1 font-semibold">{TOWER_LEVELS > 1 ? `Плата ${hud.hack.stage + 1}/${TOWER_LEVELS} · ` : ""}{hud.hack.title} · сторона {hud.hack.side ? "синяя" : "зелёная"}</div>
          {hud.hack.rooms > 1 ? (
            <div data-supaflex-room>Комната {hud.hack.room}/{hud.hack.rooms} · чипы {hud.hack.got}/{hud.hack.roomNeed}{hud.hack.got >= hud.hack.roomNeed ? (hud.hack.room < hud.hack.rooms ? " — шлюз открыт" : " — выход открыт") : ""}</div>
          ) : null}
          <div>Чипы {hud.hack.cores}/{hud.hack.need}{hud.hack.cores >= hud.hack.need ? " — выход открыт" : ""}</div>
          {hud.hack.stuck && <div data-supaflex-stuck role="status" className="mt-1 rounded border border-amber-400 p-2 text-amber-300">{hud.hack.deadlock?"Тупик: из этой позиции выхода нет.":"Нет прогресса. Можно начать комнату заново."} — {hints.stuck}.</div>}
          <div data-supaflex-buffs className="text-xs">Дискеты: {hud.hack.disks}{hud.hack.disks>0?hintSuffix(hints.disk):""}{hud.hack.power > 0 ? ` · пилюля ещё ${hud.hack.power} ходов — ешь мобов` : ""}</div>
          {hud.hack.state === "crushed" ? <div className="mt-1 text-amber-300">{hud.hack.cause === "mob" ? "Колобка поймал моб" : hud.hack.cause === "blast" ? "Колобка накрыло взрывом дискеты" : "Колобка придавило камнем"} — комната заново{hintSuffix(hints.restart)}.</div> : null}
          <div className="mt-2 flex flex-wrap gap-2">
            {hud.hack.waveEnabled && !hud.hack.wavePending && <button type="button" data-supaflex-wave-pause className="min-h-11 rounded-lg bg-slate-700 px-3 py-2 text-xs font-semibold" onClick={() => gameRef.current?.setHackPaused(!gameRef.current?.state.hack?.wavePaused)}>{hud.hack.wavePaused ? "Продолжить"+hintSuffix(hints.resume) : "Пауза"+hintSuffix(hints.pause)}</button>}
            <button type="button" disabled={hud.hack.wavePending || hud.hack.wavePaused} ref={restartRef} data-supaflex-restart-room className="min-h-11 rounded-lg bg-sky-700/80 px-3 py-2 text-xs font-semibold hover:bg-sky-600 focus:outline focus:outline-2 focus:outline-amber-300" onClick={() => gameRef.current?.hackRestart()}>Комната заново{hintSuffix(hud.hack.stuck?hints.stuck:hints.restart)}</button>
            <button type="button" disabled={hud.hack.wavePending || hud.hack.wavePaused} data-supaflex-reset-board className="rounded-lg bg-amber-700/80 px-3 py-2 text-xs font-semibold hover:bg-amber-600" onClick={() => gameRef.current?.hackResetBoard()}>Уровень с начала{hintSuffix(hints.reset)}</button>
            {/* Owner 09.12.2026: "отмена взлома в supaflex" — the hack could only be left with Esc / Start. */}
            <button type="button" data-supaflex-leave className="min-h-11 rounded-lg bg-slate-600/80 px-3 py-2 text-xs font-semibold hover:bg-slate-500" onClick={() => gameRef.current?.leaveHack()}>Отменить взлом{hintSuffix(hints.leave)}</button>
          </div>
          {live && touchDevice && inputKind==="touch" && hud.hack.state==="play" && !hud.hack.wavePending && !hud.hack.wavePaused && !hud.hack.deadlock ? (
            <div data-supaflex-touch-controls className="mt-2">
              <TouchPad inline stick={{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"}}
                buttons={hud.hack.disks>0?[{code:"Space",label:"Дискета",primary:true,onTap:()=>{touchDiskPending.current=true;}}]:[]}/>
            </div>
          ) : null}
          <details ref={rulesRef} className="mt-2 text-xs text-slate-300"><summary className="cursor-pointer">Управление и правила</summary>
            {hints.move}:  колобок ест плату и толкает камни вбок. Падающий камень давит. Дырка — на другую сторону.
            Камни на все красные платформы — дверцы открыты. Чипы комнаты собраны — шлюз в следующую. Плата держит камни: съешь её — камень упадёт. Мобы: жук идёт вдоль стены, дрон ходит по ряду, слизень ползёт к колобку, кусач бродит и видит только впереди — замри, и он пройдёт мимо, шар-бот катится до стены и сверяет путь, червь выныривает там, где кочка. Касание ловит, камень давит моба. Пилюля — колобок на время ест мобов. Дискета: подбери, {hints.disk+" — оставить"}; через три хода взрыв 3×3 ломает плату, камни, треснувшие чипы и мобов — отойди на две клетки. Кнопки выше: комната заново, уровень с начала, выход.
          </details>
        </div>
      ) : null}
      {hud && hud.phase === "fly" && !hud.hack && !hud.orbit ? (
        <>
          <div className={touchFlight?"absolute inset-x-2 top-2 max-h-[40%] overflow-y-auto":"absolute left-4 top-4 z-10"} style={{maxWidth:touchFlight?undefined:"min(32%, 320px)"}}>
          <div className={panel} style={{padding:"6px 10px",fontSize:12}} data-orbis-hud>
            {onTakeoff ? (
              <button type="button" ref={takeoffRef} data-orbis-takeoff onClick={takeoff}
                style={{ minHeight: 44, fontSize: 12, color:"white" }}
                className="mb-2 w-full rounded-lg bg-sky-700/80 px-3 py-2 font-semibold hover:bg-sky-600 focus:outline focus:outline-2 focus:outline-amber-300">
                Взлёт в космос{inputKind==="pad" ? " · Start, A" : ""}
              </button>
            ) : null}
            <details style={{maxHeight:"45vh",overflowY:"auto"}} data-orbis-info>
              <summary style={{cursor:"pointer"}}>Корпус {hud.hp}/{hud.hpMax} · Трюм {hud.hold.length}/{hud.cap}</summary>
            <div className="font-semibold">{hud.ship} · корпус {hud.hp}/{hud.hpMax}</div>
            <div>Трюм {hud.hold.length}/{hud.cap}{hud.hold.length ? ": " + hud.hold.map((k) => LOOT_NAMES[k]).join(", ") : ""}</div>
            <div data-orbis-haulers>
              Грузовики: {hud.haulers.all}{hud.haulers.out ? ` · в пути ${hud.haulers.out}` : ""}{hud.haulers.down ? ` · сбито ${hud.haulers.down}` : ""}
              {hud.stolen ? ` · пираты увезли ${hud.stolen}` : ""}
            </div>
            <div data-orbis-rival className="text-xs text-slate-400">
              Пираты: грузовики {hud.rivalFleet} · склад {hud.rivalStock}
            </div>
            <div data-orbis-control-hint className="text-xs text-slate-400">{hints.flight} · {hints.spells}</div>
            <div className="text-xs text-slate-400">Выстрел мимо добычи помечает её — грузовик с базы заберёт</div>
            <div>Пиратских башен: {hud.towers}{hud.own ? ` · наших ${hud.own}` : ""} · крепость {hud.fortressOpen ? "пала" : hud.shield ? "под щитом" : "без щита"}</div>
            <div className="font-semibold">Замок: {hud.castle}/{CASTLE_TIERS.length}</div>
            <div className="text-xs text-slate-300">
              На складе: доски {hud.materials.board}, ящики {hud.materials.crate}, бочки {hud.materials.barrel}, рюкзаки {hud.materials.backpack}
            </div>
            {next ? (
              <div className="text-xs text-amber-200">
                Дальше «{next.title}»: {Object.entries(next.cost).map(([k, n]) => `${LOOT_NAMES[k as LootKind]} ${n}`).join(", ")}
              </div>
            ) : <div className="text-xs text-amber-200">Замок достроен</div>}
            </details>
          </div>
          </div>
          <div className={touchFlight?"absolute inset-x-2 bottom-2 z-10 flex max-h-[58%] flex-col gap-1 overflow-y-auto":"contents"}>
          <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute bottom-4 right-4 text-sm"}`} data-orbis-spell={hud.spell}>
            {touchFlight && <div className="mb-1 text-xs text-slate-400">Заклинания · {hints.spells}</div>}
            <div className={touchFlight?"grid grid-cols-4 gap-1":"flex gap-2"}>
              {SPELL_ORDER.map((id, i) => touchFlight ? (
                <button type="button" key={id} data-orbis-touch-spell={id} aria-pressed={id===hud.spell} className={`min-h-9 rounded px-1 ${id===hud.spell?"bg-sky-500/40 ring-1 ring-sky-300":"bg-slate-800/60"}`} onClick={()=>touchSpell(id)}>{SPELLS[id].name} ×{hud.spells[id]}</button>
              ) : (
                <div key={id} hidden={id!==hud.spell} title={hints.spells} className={`rounded px-2 py-1 ${id === hud.spell ? "bg-sky-500/40 ring-1 ring-sky-300" : "bg-slate-800/60"} ${hud.spells[id] ? "" : "opacity-40"}`}>
                  {i + 1}. {SPELLS[id].name} ×{hud.spells[id]}
                </div>
              ))}
            </div>
            {touchFlight && <button type="button" data-orbis-touch-cast className="mt-1 min-h-9 w-full rounded bg-sky-700 font-semibold" onClick={()=>touchSpell()}>Применить заклинание</button>}
            {hud.shieldFor > 0 ? <div className="mt-1 text-xs text-sky-200">Щит: {hud.shieldFor.toFixed(1)} с</div> : null}
          </div>
          {hud.guide.length ? <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute left-1/2 top-4 -translate-x-1/2 text-xs"} pointer-events-none flex gap-3`} data-orbis-guide>
            {hud.guide.map((m) => <span key={m.id} data-orbis-mark={m.id} className={`whitespace-nowrap ${m.id==="enemy"?"text-rose-300":m.id==="village"?"text-amber-200":"text-sky-200"}`}>
              <span aria-hidden="true" className="inline-block font-bold" style={{transform:`rotate(${m.turn}deg)`}}>↑</span> {m.name} {m.metres} м</span>)}
          </div> : null}
          {hud.patrolThreat && <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute top-20 left-1/2 -translate-x-1/2 text-sm"} !text-amber-200`} data-orbis-patrol-warning>⚠ Пиратский патруль рядом</div>}
          {hud.note ? <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute left-4 max-w-[45%] text-xs pointer-events-none"}`} style={touchFlight?undefined:{bottom:hud.village?112:16}}>{hud.note}</div> : null}
          {hud.hackable ? (
            <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute bottom-36 left-1/2 -translate-x-1/2 text-sm"}`} data-supaflex-prompt>
              <button type="button" data-supaflex-start className="min-h-11 rounded-lg bg-sky-700 px-3 py-2 font-semibold focus:outline focus:outline-2 focus:outline-amber-300" onClick={() => gameRef.current?.startHack()}>Взломать терминал{hintSuffix(hints.hack)}</button>
            </div>
          ) : null}
          {hud.village ? (
            <div className={`${panel} ${touchFlight?"!px-2 !py-1 text-xs":"absolute bottom-4 left-4 max-w-md text-sm"}`}>
              <div className="font-semibold">{hud.village.name}</div>
              <div>{hud.village.ask}</div>
            </div>
          ) : null}
          {touchFlight && <div data-orbis-touch-flight className="shrink-0">
            <TouchPad inline stick={{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"}} analog
              buttons={[{code:"Space",label:"Огонь",primary:true},{code:"KeyR",label:"Вверх"},{code:"KeyF",label:"Вниз"}]}
              extras={[{code:"ShiftLeft",label:"Форсаж"},{code:"KeyA",label:"Сдвиг ←"},{code:"KeyD",label:"Сдвиг →"}]}
              tilt={tiltStatus==="on"} tiltLabel={TILT_LABEL[tiltStatus]} onTilt={toggleTilt}/>
          </div>}
          </div>
        </>
      ) : null}
    </div>
  );
}
