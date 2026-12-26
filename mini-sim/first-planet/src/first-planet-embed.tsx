import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { DesertIsland, type IslandRaceReturn } from "@/components/desert-island";
import { ShoalRace, type RaceFailure } from "@/components/shoal-race";
import { SphereWorld } from "@/components/sphere-world";
import { BattleWorld } from "@/components/battle-world";
import { SectorWorld } from "@/components/sector-world";
import { resolvePlanetId } from "@/game/island/planet";
import { createTrackRhythm } from "@/game/bboy/track-rhythm";
import { createTrainingChannel, trainingTracks, type TrainingTrack } from "@/game/bboy/training-music";
import "./styles.css";

type PlanetContext = {
  sessionId?: string;
  sessionSeed?: number;
  seed?: number;
  planetSeed?: number;
  entryMode?: "atmosphere" | "tower";
  arrivalShip?: import("@/game/sphere/orbis").ArrivalShip;
  /** Optional: first | pearce (MUD) | ioki (Ustur). Otherwise from the Warp sector. */
  planet?: string;
  /** For planet "sector": which open space sector to show (sector-kinds.js); else the Warp's current one. */
  sector?: { x: number; y: number };
  raceSeed?: number;
  /** Open straight into the Shoal Race (Planet Lab, a future direct entry). Default: the island. */
  startMode?: "island" | "race";
  mode?: "single" | "multi";
  players?: Array<{ id?: string; name?: string; image?: string; species?: string }>;
  audioUrl?: string;
  raceAudioUrl?: string;
  /** SupaFlex, the tower hack on Orbis: plays while the hack lasts. */
  supaflexAudioUrl?: string;
  trainingTracks?: TrainingTrack[];
  live?: boolean;
};

declare global {
  interface Window {
    BCMMiniSimSession?: {
      currentLocation?: string;
      planetId?: string;
      locationSeeds?: Record<string, number>;
      [key: string]: unknown;
    };
    BCMDeepSpaceWarpGetReturnSnapshot?: () => { current?: { x?: number | null; y?: number | null } | null } | null;
    BCMSageMapCore?: {
      systemForSector?: (x: number, y: number) => { id?: string } | null;
      planetForSector?: (x: number, y: number) => { id?: string } | null;
    };
    BCMFirstPlanet?: {
      mount: (target: HTMLElement, context?: PlanetContext) => Promise<void>;
      unmount: (target: HTMLElement) => void;
      setLive?: (target: HTMLElement, live: boolean) => void;
    };
  }
}

const roots = new WeakMap<HTMLElement, Root>();
const readiness = new WeakMap<HTMLElement, Promise<void>>();
const liveSetters = new WeakMap<HTMLElement, (live: boolean) => void>();

function FirstPlanetApp({
  context,
  registerLive,
  onReady,
  onLoadError,
  onRuntimeError,
}: {
  context: PlanetContext;
  registerLive: (setter: (live: boolean) => void) => void;
  onReady: () => void;
  onLoadError: (error: unknown, detail?: RaceFailure) => void;
  onRuntimeError: (error: unknown, detail: RaceFailure) => void;
}) {
  const [mode, setMode] = useState<"island" | "race">(context.startMode === "race" ? "race" : "island");
  const [live, setLive] = useState(context.live !== false);
  const islandReturn=useRef<IslandRaceReturn|null>(null);
  const planetMusicRef = useRef<HTMLAudioElement | null>(null);
  const raceMusicRef = useRef<HTMLAudioElement | null>(null);
  const hackMusicRef = useRef<HTMLAudioElement | null>(null);
  // Owner 17.12: «в тренировочном зале первым треком пусть звучит SupaFlex». Its own track opens the list
  // (deduplicated by URL); the room's other tracks follow unchanged.
  const [tracks] = useState(() => trainingTracks([
    ...(context.supaflexAudioUrl ? [{ name: "SupaFlex", url: context.supaflexAudioUrl }] : []),
    ...(Array.isArray(context.trainingTracks) ? context.trainingTracks : []),
  ]));
  const [selectedTrack, setSelectedTrack] = useState(tracks[0]?.url || "");
  const selectedTrackRef = useRef(selectedTrack);
  const trainingActiveRef = useRef(false);
  const [trackRhythm] = useState(() => createTrackRhythm());
  const readTrackRhythm = () => {
    void trackRhythm.request(selectedTrackRef.current);
  };
  const readTrainingMusic = () => {
    const now = trainingActiveRef.current ? training.playing() : null;
    const chart = now ? trackRhythm.chart(now.url, now.duration) : null;
    return now && chart ? { chart, time: now.time } : null;
  };
  const [training] = useState(() => createTrainingChannel(url => new Audio(url)));
  // BUG-038 (owner 07.12 and 09.12.2026: A in the Tower started the First Planet track): the Tower preloads the
  // planet with live=false, and A reached its hidden Start. A planet in the background plays no music.
  // Checked in scripts/first-planet-background-music.test.mjs.
  const liveRef = useRef(live);
  liveRef.current = live;
  // P1 (owner 17.12: «музыка не играет … звук включается только после смены сцены»). On a mount that is live at
  // once, the island/sphere child runs its [live] effect before this component's effect creates the Audio
  // elements: startPlanetMusic() met an empty ref and the request was lost until the next scene. The scene's
  // wish is kept here and replayed once the tracks exist or the planet comes back from the background.
  const wantedTrackRef = useRef<"planet" | "race" | "hack" | null>(null);
  const resumeWantedTrack = () => {
    const wanted = wantedTrackRef.current;
    if (!wanted || !liveRef.current) return;
    if (wanted === "planet") startPlanetMusic();
    else playTrack(wanted === "race" ? raceMusicRef.current : hackMusicRef.current);
  };
  useEffect(() => {
    if (live) { resumeWantedTrack(); return; }
    [planetMusicRef.current, raceMusicRef.current, hackMusicRef.current].forEach((audio) => audio?.pause());
    training.pause();
  }, [live]);

  // Activate safely even when mount resolves on the first frame.
  useLayoutEffect(() => {
    registerLive(setLive);
  }, [registerLive]);

  useEffect(() => {
    const makeAudio = (url: string | undefined) => {
      if (!url) return null;
      const audio = new Audio(url);
      audio.preload = "none";
      audio.loop = true;
      audio.volume = 0.42;
      return audio;
    };
    const planetAudio = makeAudio(context.audioUrl);
    const raceAudio = makeAudio(context.raceAudioUrl);
    const hackAudio = makeAudio(context.supaflexAudioUrl);
    planetMusicRef.current = planetAudio;
    raceMusicRef.current = raceAudio;
    hackMusicRef.current = hackAudio;
    let tapeNear = 0;
    let tapeFocused = false;
    const syncAmbience = () => {
      // The character-to-TV proximity is a strong duck; fullscreen playback
      // owns the sound channel and silences the island/race soundtrack entirely.
      const level = tapeFocused ? 0 : 0.42 * (1 - 0.985 * tapeNear);
      if (planetAudio) planetAudio.volume = level;
      if (raceAudio) raceAudio.volume = level;
      if (hackAudio) hackAudio.volume = level;
      training.setVolume(level);
    };
    const duck = (event: Event) => {
      tapeNear = Math.max(0, Math.min(1, Number((event as CustomEvent<number>).detail) || 0));
      syncAmbience();
    };
    const focus = (event: Event) => {
      tapeFocused = Boolean((event as CustomEvent<boolean>).detail);
      syncAmbience();
    };
    window.addEventListener("bcm:tape-near", duck);
    window.addEventListener("bcm:tape-focus", focus);
    // BUG-033 (owner 18.12 lifted AUDIO FREEZE for it): the site's music switch reached only the training hall;
    // island, race and SupaFlex tracks read it once at play() and kept playing. Apply it to every live track.
    const trainingMute = (event: Event) => {
      const muted = !!(event as CustomEvent<{muted?: boolean}>).detail?.muted;
      training.setMuted(muted);
      [planetAudio, raceAudio, hackAudio].forEach((audio) => { if (audio) audio.muted = muted; });
    };
    window.addEventListener("bcm:game-music-mute", trainingMute);
    syncAmbience();
    resumeWantedTrack();
    return () => {
      window.removeEventListener("bcm:tape-near", duck);
      window.removeEventListener("bcm:tape-focus", focus);
      window.removeEventListener("bcm:game-music-mute", trainingMute);
      [planetAudio, raceAudio, hackAudio].forEach((audio) => {
        if (!audio) return;
        audio.pause();
        audio.removeAttribute("src");
        audio.load();
      });
      planetMusicRef.current = null;
      raceMusicRef.current = null;
      hackMusicRef.current = null;
      training.dispose();
    };
  }, [context.audioUrl, context.raceAudioUrl, context.supaflexAudioUrl]);

  const playTrack = (audio: HTMLAudioElement | null) => {
    if (!audio || !liveRef.current || (!audio.paused && !audio.ended)) return;
    // The site's music switch (Mini-Sim's mixer) is respected when there is one.
    audio.muted = !!(window as unknown as { BCMGameAudio?: { isMuted?: () => boolean } }).BCMGameAudio?.isMuted?.();
    if (audio.ended) {
      try { audio.currentTime = 0; } catch { /* metadata may not be ready */ }
    }
    const result = audio.play();
    if (result && typeof result.catch === "function") result.catch(() => {
      // Browser autoplay policy (P1, owner 17.12): the scene starts its music from an effect,
      // not a gesture, so it stayed silent until the next scene. Retry on the first input.
      const retry = () => {
        ["pointerdown", "keydown", "touchend"].forEach(type => window.removeEventListener(type, retry, true));
        if (liveRef.current && audio.paused) audio.play()?.catch(() => {});
      };
      ["pointerdown", "keydown", "touchend"].forEach(type => window.addEventListener(type, retry, { capture: true, once: true }));
    });
  };

  const startPlanetMusic = () => {
    wantedTrackRef.current = "planet";
    raceMusicRef.current?.pause();
    if (trainingActiveRef.current && tracks.length) {
      if (liveRef.current) training.play(playTrack);
      return;
    }
    playTrack(planetMusicRef.current);
  };
  const selectTrainingTrack = (url: string) => {
    if (!tracks.some(track => track.url === url)) return;
    selectedTrackRef.current = url;
    setSelectedTrack(url);
    training.select(url);
    if (trainingActiveRef.current) readTrackRhythm();
    if (trainingActiveRef.current && liveRef.current) training.play(playTrack);
  };
  const cycleTrainingTrack = (direction: number) => {
    if (!tracks.length) return;
    const index = tracks.findIndex(track => track.url === selectedTrackRef.current);
    selectTrainingTrack(tracks[(Math.max(0, index) + direction + tracks.length) % tracks.length].url);
  };
  const trainingActive = (on: boolean) => {
    const was = trainingActiveRef.current;
    trainingActiveRef.current = on;
    if (on && tracks.length) {
      planetMusicRef.current?.pause();
      raceMusicRef.current?.pause();
      hackMusicRef.current?.pause();
      training.select(selectedTrackRef.current);
      readTrackRhythm();
      if (liveRef.current) training.play(playTrack);
    } else {
      training.pause();
      if (was) startPlanetMusic();
    }
  };

  /** The tower hack began (true) or ended (false): its own track, then the planet's again. */
  const hackMusic = (on: boolean) => {
    const hack = hackMusicRef.current;
    wantedTrackRef.current = on ? "hack" : "planet";
    if (on) {
      training.pause();
      planetMusicRef.current?.pause();
      raceMusicRef.current?.pause();
      if (hack) { try { hack.currentTime = 0; } catch { /* not loaded yet */ } }
      playTrack(hack);
    } else {
      hack?.pause();
      playTrack(planetMusicRef.current);
    }
    window.dispatchEvent(new CustomEvent("bcm:supaflex-music", { detail: { playing: on && !!hack, url: context.supaflexAudioUrl || "" } }));
  };

  const startRaceMusic = () => {
    wantedTrackRef.current = "race";
    training.pause();
    planetMusicRef.current?.pause();
    playTrack(raceMusicRef.current);
  };

  const leaveRace = () => {
    raceMusicRef.current?.pause();
    setMode("island");
    startPlanetMusic();
  };

  const enterTower = () => {
    window.dispatchEvent(new CustomEvent("bcm:planet:tower-enter", {
      detail: {
        seed: Number(context.seed) >>> 0,
        mode: context.mode || "single",
        sessionSeed: context.sessionSeed,
        planetSeed: context.planetSeed,
        sessionId: context.sessionId,
      },
    }));
  };

  if (live && window.BCMMiniSimSession) window.BCMMiniSimSession.currentLocation = "first-planet";

  // Owner 26.11.2026 (IDEA-033): Orbis is a whole sphere planet to fly over, not an island.
  // Owner 29.11.2026: an open space sector of its own kind (sector-kinds.js) instead of the test asteroid.
  if (context.planet === "sector") {
    const snap = window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current;
    const at = context.sector ?? { x: Number(snap?.x ?? 0), y: Number(snap?.y ?? 0) };
    return <SectorWorld sector={at} onReady={onReady} onLoadError={onLoadError} />;
  }

  // Owner 29.11.2026 (IDEA-035/036): the centre of the map is a faction battle in open space.
  if (context.planet === "battle") {
    return <BattleWorld live={live} onReady={onReady} onLoadError={onLoadError} />;
  }
  if (context.planet === "orbis") {
    // Owner 09.12.2026: "нужна кнопка взлёта с Orbis в космос иначе мы там застряваем". Orbis has no Tower door; the
    // loader (mini-sim/assets/loader.js) takes the Tower's upper-exit road back to Space Labyrinth.
    const takeOff = (arrivalShip?: import("@/game/sphere/orbis").ArrivalShip) => {
      planetMusicRef.current?.pause();
      hackMusicRef.current?.pause();
      window.dispatchEvent(new CustomEvent("bcm:planet:space-return", { detail: { planet: "orbis", arrivalShip } }));
    };
    return <SphereWorld live={live} mode={context.mode ?? "single"} planetSeed={context.planetSeed} arrivalShip={context.entryMode === "atmosphere" ? context.arrivalShip : undefined} onReady={onReady} onLoadError={onLoadError} onStartAudio={startPlanetMusic} onHackAudio={hackMusic} onTakeoff={takeOff} />;
  }

  return mode === "race"
    ? <ShoalRace seed={Number(context.raceSeed) >>> 0} planet={context.planet} onLeave={leaveRace} onStartAudio={startRaceMusic} onReady={onReady} onLoadError={onLoadError} onRuntimeError={onRuntimeError} />
    : <DesertIsland
        context={context}
        live={live}
        returnPoint={islandReturn.current}
        onRace={(point) => {
          islandReturn.current=point??null;
          trainingActiveRef.current = false;
          training.pause();
          planetMusicRef.current?.pause();
          setMode("race");
        }}
        onTowerEnter={enterTower}
        onStartAudio={startPlanetMusic}
        trainingTracks={tracks}
        selectedTrainingTrack={selectedTrack}
        onTrainingActive={trainingActive}
        onTrainingCycle={cycleTrainingTrack}
        onTrainingNear={readTrackRhythm}
        readTrainingMusic={readTrainingMusic}
        onTrainingPlay={() => { if (trainingActiveRef.current && liveRef.current) training.play(playTrack); }}
        onReady={onReady}
        onLoadError={onLoadError}
      />;
}

const api = {
  mount(target: HTMLElement, context: PlanetContext = {}) {
    let ready = readiness.get(target);
    if (ready) return ready;

    let root = roots.get(target);
    if (!root) {
      root = createRoot(target);
      roots.set(target, root);
    }

    // The planet follows the SAGE sector the Warp left the ship in (planet.ts).
    let sector: { x?: number | null; y?: number | null } | null = null;
    try {
      sector = window.BCMDeepSpaceWarpGetReturnSnapshot?.()?.current ?? null;
    } catch {
      sector = null;
    }
    const sage = window.BCMSageMapCore;
    // An open space sector (sector-kinds.js) is not a planet: it keeps its own name past the planet list.
    const planet = context.planet === "sector" ? "sector" : resolvePlanetId({
      contextPlanet: context.planet,
      search: window.location.search,
      sessionPlanet: window.BCMMiniSimSession?.planetId,
      sector,
      systemForSector: sage && typeof sage.systemForSector === "function" ? sage.systemForSector.bind(sage) : null,
      planetForSector: sage && typeof sage.planetForSector === "function" ? sage.planetForSector.bind(sage) : null,
    });
    const safeContext: PlanetContext = {
      ...context,
      planet,
      audioUrl: String(context.audioUrl || ""),
      raceAudioUrl: String(context.raceAudioUrl || ""),
      live: context.live !== false,
    };
    const registerLive = (setter: (live: boolean) => void) => {
      liveSetters.set(target, setter);
    };
    delete target.dataset.raceRuntimeError;
    ready = new Promise<void>((resolve, reject) => {
      let settled = false;
      let lastRaceFailure: RaceFailure | null = null;
      const publishRaceFailure = (detail: RaceFailure) => {
        if (lastRaceFailure === detail || roots.get(target) !== root) return;
        lastRaceFailure = detail;
        target.dataset.raceRuntimeError = detail.message;
        target.dispatchEvent(new CustomEvent("bcm:planet:race-error", {
          bubbles: true, detail: { message: detail.message, phase: detail.phase, frame: detail.frame },
        }));
      };
      root!.render(
        <FirstPlanetApp
          context={safeContext}
          registerLive={registerLive}
          onReady={() => { if (!settled) { settled = true; resolve(); } }}
          onLoadError={(error, detail) => {
            if (detail) publishRaceFailure(detail);
            if (!settled) { settled = true; reject(error); }
            else if (!detail) target.dataset.raceRuntimeError = String(error);
          }}
          onRuntimeError={(_error, detail) => publishRaceFailure(detail)}
        />,
      );
    });
    readiness.set(target, ready);
    return ready;
  },
  unmount(target: HTMLElement) {
    const root = roots.get(target);
    if (!root) return;
    root.unmount();
    delete target.dataset.raceRuntimeError;
    roots.delete(target);
    readiness.delete(target);
    liveSetters.delete(target);
  },
  setLive(target: HTMLElement, live: boolean) {
    liveSetters.get(target)?.(live);
  },
};

window.BCMFirstPlanet = api;
export default api;
