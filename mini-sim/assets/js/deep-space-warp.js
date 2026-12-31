(() => {
  "use strict";

  function bootWarpModule() {
    const root = document.querySelector(".bcm-mini-sim");
    if (!root || root.dataset.warpModuleReady === "1") return;
    root.dataset.warpModuleReady = "1";

    const api = () => window.BCMiniSimAPI || null;
    const config = window.BCMMiniSimConfig || {};
    const levelAudio = root.querySelector(".bcm-mini-sim-music-audio");
    const WARP_DURATION = 42;
    // Reduce repeated canvas work on touch devices without changing elapsed-time gameplay.
    const mobileRenderTarget = !!(
      (window.matchMedia && window.matchMedia("(pointer: coarse)").matches) ||
      (navigator.maxTouchPoints > 0 && window.innerWidth < 900)
    );
    const warpFrameInterval = mobileRenderTarget ? 1000 / 30 : 1000 / 60;
    let levelAudioWasPlaying = false;
    const warpAudio = document.createElement("audio");
    warpAudio.preload = "none";
    warpAudio.loop = true;
    warpAudio.volume = 0.72;
    warpAudio.setAttribute("playsinline", "");
    let warpAudioSrcLoaded = false;

    // ==========================================================================
    // БЛОК 01 · ЗВУК: OST варпа и кольца, переходное видео
    // метка [block:audio] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function startWarpAudio(restartSession) {
      if (!config.warpMusicUrl) return;
      try {
        if (!warpAudioSrcLoaded) {
          warpAudio.src = config.warpMusicUrl;
          warpAudio.load();
          warpAudioSrcLoaded = true;
        }
        // Map -> Tube -> asteroid maze is one Warp level; never reset between screens.
        if (restartSession && warpAudio.readyState > 0) {
          try { warpAudio.currentTime = 0; } catch (e) {}
        }
        if (!warpAudio.paused && !warpAudio.ended) return;
        if (window.BCMGameAudio?.register) window.BCMGameAudio.register(warpAudio, "warp");
        warpAudio.muted = !!window.BCMGameAudio?.isMuted?.();
        const playing = window.BCMGameAudio?.playExclusive
          ? window.BCMGameAudio.playExclusive(warpAudio, "warp")
          : warpAudio.play();
        if (playing && typeof playing.catch === "function") playing.catch(() => {});
      } catch (e) {}
    }

    function stopWarpAudio() {
      try {
        warpAudio.pause();
        warpAudio.currentTime = 0;
      } catch (e) {}
    }

    let ringPlatformerInstance = null;
    function getRingPlatformer() {
      if (ringPlatformerInstance) return ringPlatformerInstance;
      const module = window.BCMRingPlatformer;
      if (!module || typeof module.create !== "function") {
        console.error("Mini-Sim Ring platformer module is unavailable.");
        return null;
      }
      ringPlatformerInstance = module.create({
        state, api, config, root, hullEnterButton, ringEnterButton,
        startWarpAudio, warpAudio, setMazeStatus,
        syncHullButtonVisibility() {
          // finishRingPlatformer updates completedRuns before handing control back.
          window.BCMCalicoVoyageCore?.recordRingRuns?.(window.BCMRingWeaponProgress);
          syncHullButtonVisibility();
        },
        syncRingButtonVisibility, attemptOpenRingPlatformer, hashSeed,
        publishAsteroidChart
      });
      return ringPlatformerInstance;
    }
    function stopRingAudio(resumeWarp) { return getRingPlatformer()?.stopAudio(resumeWarp) || false; }
    function setRingAudioMuted(muted) {
      if (ringPlatformerInstance) ringPlatformerInstance.setMuted(muted);
    }
    function pauseLevelOst() {
      levelAudioWasPlaying = !!(levelAudio && !levelAudio.paused && !levelAudio.ended);
      if (levelAudioWasPlaying) {
        try { levelAudio.pause(); } catch (e) {}
      }
    }

    /* BUG-139 (owner 30.12.2026: "this soundtrack is out of our first Starbase, it was written for some places only and not for all of them in a row"):
       it plays by the star bases and in the first corridor; elsewhere it waits until the ship is by a base again. */
    let ostWaits = false;
    function starbaseHere() { const c = state.nav && state.nav.current; if (!c || c.x == null || c.y == null) return true; const core = window.BCMSageMapCore; return !core || !core.cssAt || !!core.cssAt(Number(c.x), Number(c.y)); }
    window.BCMStarbaseMusicHere = starbaseHere;
    function settleOst() {
      if (!levelAudio) return;
      if (!starbaseHere()) { if (!levelAudio.paused) { ostWaits = true; try { levelAudio.pause(); } catch (e) {} } return; }
      if (ostWaits) { ostWaits = false; levelAudioWasPlaying = true; resumeLevelOst(); }
    }
    function resumeLevelOst() {
      if (!levelAudioWasPlaying || !levelAudio) return;
      if (!starbaseHere()) { ostWaits = true; levelAudioWasPlaying = false; return; }
      levelAudioWasPlaying = false;
      try {
        const resumed = window.BCMGameAudio?.playExclusive
          ? window.BCMGameAudio.playExclusive(levelAudio, "starbase")
          : levelAudio.play();
        if (resumed && typeof resumed.catch === "function") resumed.catch(() => {});
      } catch (e) {}
    }

    // Warp visuals are keyed to the actual Warp Drive slot size, not the ship hull's own size.
    // Small is the staged Class 2 preview for Opal Jetjet. When the selected ship's Galaxy
    // metadata is wired in, pass its slots.componentSlots Warp Drive size here.
    function warpVisualClassForSlotSize(slotSize) {
      const size = String(slotSize || "").trim().toLowerCase().replace(/[ _]+/g, "-");
      // Deliberately map the intense rail look to XX-Small; X-Small / Opal Jetjet
      // stays on the previously preferred standard shell until live slot data is wired.
      if (/^(xx-small|xxs)$/.test(size)) return 2;
      if (/^(x-small|xs|extra-small|small|s)$/.test(size)) return 1;
      if (/^(medium|m)$/.test(size)) return 3;
      if (/^(large|x-large|xx-large|capital|class-8|xl|xxl)$/.test(size)) return 3;
      return 1;
    }

    function currentWarpDriveSlotSize() {
      return String(config.warpDriveSlotSize || root.dataset.warpDriveSlotSize || "x-small").trim();
    }

    window.addEventListener("bcm:game-music-mute", (event) => {
      warpAudio.muted = !!event.detail?.muted;
      setRingAudioMuted(!!event.detail?.muted);
    });
    window.addEventListener("keydown", (event) => {
      if (event.code !== "KeyU" || event.repeat ||
          !root.classList.contains("game-active") ||
          state.mode === "map" || state.mode === "tube" || state.mode === "result" ||
          state.ringPlatformer || state.ringTransitionActive || (state.hullOpen && !state.hullLoading)) return;
      const towerRoot = document.querySelector(".bcm-tower");
      if (towerRoot && !towerRoot.hidden) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      openHullInterior();
    }, true);

    /* ═══ КАРТА ФАЙЛА (ревизия 26) ═══════════════════════════════════════
     * Полёт (космос, стенка, камни, аномалия, вибрация, урон камней) живёт
     * в warp-bridge.js. Здесь остаётся всё остальное, и у каждого куска есть
     * метка [block:<id>] — по ней ищут grep, тесты и BCMDeepSpaceWarpBlocks().
     *
     *   [block:audio]        ЗВУК: OST варпа и кольца, переходное видео
     *   [block:hud]          HUD И КНОПКИ: корпус, кольцо, панели управления
     *   [block:menu]         МЕНЮ: карта галактики, выбор цели, оверлей
     *   [block:sector]       СЕКТОР: карточка системы, описания и цифры, «что рядом»
     *   [block:maze]         ВХОД В ЛАБИРИНТ: передача управления asteroid-maze-location.js
     *   [block:dissolve]     ЯДРО ПЕРЕХОДА: сетка и рассыпание между кадрами фона
     *   [block:transition]   ПЕРЕХОДЫ: вид перехода и его сила
     *   [block:backdrop]     ФОНОВЫЕ СЦЕНЫ: обои, пул кадров, ритм 142 BPM
     *   [block:ship]         КОРАБЛЬ СЗАДИ: размер, крен, точка на кольце для попаданий
     *   [block:rings]        КОЛЬЦА И ИМПУЛЬС: глубинные кольца и расходящийся импульс
     *   [block:flight]       ПОЛЁТ, ГЕОМЕТРИЯ КАДРА: труба, завороты, делегирование в мост
     *   [block:flightmove]   ПОЛЁТ, ДВИЖЕНИЕ: скорость, тайминг, ввод
     * ══════════════════════════════════════════════════════════════════════ */
    const WARP_BLOCKS = [
      { id: "audio", title: "ЗВУК: OST варпа и кольца, переходное видео" },
      { id: "hud", title: "HUD И КНОПКИ: корпус, кольцо, панели управления" },
      { id: "menu", title: "МЕНЮ: карта галактики, выбор цели, оверлей" },
      { id: "sector", title: "СЕКТОР: карточка системы, описания и цифры, «что рядом»" },
      { id: "maze", title: "ВХОД В ЛАБИРИНТ: передача управления asteroid-maze-location.js" },
      { id: "dissolve", title: "ЯДРО ПЕРЕХОДА: сетка и рассыпание между кадрами фона" },
      { id: "transition", title: "ПЕРЕХОДЫ: вид перехода и его сила" },
      { id: "backdrop", title: "ФОНОВЫЕ СЦЕНЫ: обои, пул кадров, ритм 142 BPM" },
      { id: "ship", title: "КОРАБЛЬ СЗАДИ: размер, крен, точка на кольце для попаданий" },
      { id: "rings", title: "КОЛЬЦА И ИМПУЛЬС: глубинные кольца и расходящийся импульс" },
      { id: "flight", title: "ПОЛЁТ, ГЕОМЕТРИЯ КАДРА: труба, завороты, делегирование в мост" },
      { id: "flightmove", title: "ПОЛЁТ, ДВИЖЕНИЕ: скорость, тайминг, ввод" },
    ];
    // Ревизия 26: список блоков файла — не искать глазами в 1 МБ.
    window.BCMDeepSpaceWarpBlocks = () => WARP_BLOCKS.map((b) => ({ id: b.id, title: b.title }));

    // Порядок видов в интерфейсе (ревизия 28).
    // Вид 1 = класс II, вид 2 = класс III, вид 3 = класс I — так попросил
    // владелец после теста. Внутренние классы остаются своими: палитры,
    // радуга и профили фона привязаны к ним, а не к номеру кнопки.
    const WARP_VIEW_ORDER = [2, 3, 1];
    const warpClassForView = (view) => {
      const n = Math.trunc(Number(view));
      if (!(n >= 1 && n <= WARP_VIEW_ORDER.length)) return WARP_VIEW_ORDER[0];
      return WARP_VIEW_ORDER[n - 1];
    };
    const warpViewForClass = (cls) => {
      const at = WARP_VIEW_ORDER.indexOf(Math.trunc(Number(cls)));
      return at >= 0 ? at + 1 : 1;
    };
    // Хук QA: какой вид сейчас, какой класс за ним и весь порядок.
    window.BCMDeepSpaceWarpViewOrder = () => ({
      order: WARP_VIEW_ORDER.slice(),
      view: warpViewForClass(activeWarpVisualClass()),
      visualClass: activeWarpVisualClass()
    });

    const state = {
      mode: "closed",
      openedAt: 0,
      nav: null,
      target: null,
      destination: null,
      currentLocation: null,
      savedPosition: null,
      savedQuaternion: null,
      // Launch pose is immutable during a trip. A returned asteroid-run pose
      // is separate so cancelling after comeback cannot restore Room 1.
      returnPosition: null,
      returnQuaternion: null,
      launchNav: null,
      launchSectorProgressed: false,
      // Explicit locale. Z alone cannot tell the asteroid (z ≈ 150) from Room 1.
      place: null,
      savedSpeedMode: null,
      sectorProgressed: false,
      warpGridExterior: false,
      elapsed: 0,
      tubeTravel: 0,
      tubeShimmerTime: 0,
      warpDriveSlotSize: currentWarpDriveSlotSize(),
      // Ревизия 28: заезд стартует с вида 1 — это прежний класс II.
      warpVisualClass: warpClassForView(1),
      warpPreviewClass: null,
      // Seed, из которого строится декоративный фон (не влияет на курс).
      tubeBackdropSeed: 0,
      // Перелив палитры: по умолчанию выключен, вид 0.14.0 сохраняется.
      warpPaletteFlow: false,
      warpPaletteMix: 0,
      warpPaletteTarget: 0,
      warpPalettePeriod: 11,
      // Качество рисуемой стенки: null = авто по замеру кадра.
      warpQualityTier: null,
      warpFrameMs: 0,
      warpSlowStreak: 0,
      // Сглаженный множитель направления: 1 = вперёд, -1 = назад.
      warpDirMix: 1,
      // Цикл фоновых сцен: выровнен по тактам, ~18 с (2 с переход + 16 с пауза).
      // 142 BPM — точный темп от владельца; такт 1.6901 с, цикл 11 тактов.
      warpBgBpm: 142,
      // Ритм сцены: случайный по умолчанию — пауза ~2 с, переход ~6.75 с
      // (в 7.5 раза длиннее прежних 0.9 с, чтобы переход можно было смотреть).
      // Каждый переход свой (вид, сила, следующая сцена). Тактовая сетка
      // осталась вторым режимом: BCMDeepSpaceWarpSetRandomCycle(false).
      warpBgRandom: true,
      warpBgHold: 2,
      warpBgSeed: 0x5F3A21C7,
      warpBgPower: 1.6,
      // Астероиды на стенке: плотность 0..1 (0 — выключить), seed поля.
      warpAsteroids: 1,
      warpAsteroidSeed: 20261116,
      // Аномалии-«полувраги» в трубе (змейка): 1 — есть, 0 — выключить.
      warpAnomalies: 1,
      warpAnomalyVariant: "auto",
      // Вибрация геймпада при близком проходе камня: 1 — включена.
      warpHaptics: true,
      warpHapticAt: 0,
      warpBgCycle: true,
      warpBgIndex: 0,
      warpBgCells: null,
      // Обои seed: 'mix' — программный фон и скетч из assets/scetchs вместе,
      // 'sketch' — только скетч, 'procedural' — только генерация.
      // Если файла нет, остаётся программный фон.
      // Радужный перелив вместо перехода между двумя наборами цветов.
      warpRainbow: true,
      // Чем сменяется кадр фона: 'dissolve' — рассыпание (по умолчанию),
      // либо другой вид двери: iris / doors / blinds / spiral / sweep.
      warpTransition: "iris",
      warpTransitionAuto: false,
      warpTransitionStep: 0,
      warpTransitionFrom: -1,
      // Корабль: вид сзади. Спрайт (если игра его запечёт) важнее силуэта.
      warpShipSprite: null,
      // Ревизия 35: топливо моста, подготовка следующей локации, откуда
      // открыли карту (чтобы вернуть туда же при отмене).
      fuel: 100,
      warpFuelSpent: 0,
      warpLoading: null,
      mapOrigin: null,
      warpShipSpec: "pearce-f4",
      // Ручной крен корабля (Q/E в третьем лице): радианы сверх кольцевого.
      warpShipRoll: 0,
      warpShipScale: 1,
      // Пиксель перехода: "auto" — по профилю устройства (ПК мельче, телефон крупнее).
      warpCellSize: "auto",
      warpArtMode: "mix",
      warpSketch: null,
      startedAt: 0,
      shields: 100,
      playerX: 0,
      playerY: 0,
      pointerDown: false,
      pointerX: 0,
      pointerY: 0,
      lastFrame: 0,
      stars: [],
      animationRunning: false,
      layers: [],
      maze: null,
      ringPlatformer: false,
      ringTransitionActive: false,
      ringRenderState: null,
      ringDistance: Infinity,
      ringApproachArmed: true,
      ringEntryFailed: false,
      hullOpen: false,
      rightStickWasDown: false,
      warpCollisionCount: 0,
      statusText: "",
      lastStatusAt: 0,
      keys: Object.create(null),
      touch: { left: false, right: false, up: false, down: false },
      tilt: { enabled: false, bound: false, permissionGranted: false, available: false, filterReady: false, filtered: 0, neutral: 0, calibrating: false, samples: 0, sum: 0, value: 0 }
    };

    const warpBridge = window.BCMWarpBridge && typeof window.BCMWarpBridge.create === "function"
      ? window.BCMWarpBridge.create({
          onCurrentLocationChange(place) {
            state.currentLocation = place;
            state.place = place;
            const engine = api();
            if (engine && typeof engine.setPlace === "function") engine.setPlace(place);
          }
        })
      : null;

    window.addEventListener("bcm:mission:hydrogen-unlocked", () => {
      const maze = state.maze;
      if (!maze || !maze.active) return;
      maze.hydrogen = maze.hydrogen || { cell: { ...maze.startCell }, taken: false, scouted: false };
      maze.hydrogen.unlocked = true;
      publishAsteroidChart(maze);
    });
    window.addEventListener("bcm:mission:hydrogen-collected", () => {
      const maze = state.maze;
      if (!maze) return;
      maze.hydrogen = maze.hydrogen || { cell: { ...maze.startCell }, unlocked: true, scouted: false };
      maze.hydrogen.unlocked = true;
      maze.hydrogen.taken = true;
      publishAsteroidChart(maze);
    });
    window.addEventListener("bcm:mission:hydrogen-shard-collected", (event) => {
      const maze = state.maze;
      if (!maze) return;
      const detail = event.detail || {};
      if (detail.type === "ring") {
        maze.hydrogen = maze.hydrogen || { cell: { ...maze.startCell }, unlocked: true, scouted: false };
        maze.hydrogen.unlocked = true;
        maze.hydrogen.taken = true;
      }
      publishAsteroidChart(maze);
    });

    const compactSector = (sector) => sector ? {
      id: String(sector.id || ""),
      name: String(sector.name || ""),
      x: sector.x != null && Number.isFinite(Number(sector.x)) ? Number(sector.x) : null,
      y: sector.y != null && Number.isFinite(Number(sector.y)) ? Number(sector.y) : null
    } : null;

    window.BCMDeepSpaceWarpGetReturnSnapshot = () => ({
      mode: state.mode,
      currentSectorId: state.nav?.current?.id ?? null,
      targetSectorId: state.target?.id ?? null,
      current: compactSector(state.nav?.current),
      targets: (state.nav?.targets || []).map(compactSector).filter(Boolean),
      live: !!state.nav?.live,
      localPreview: !!state.nav?.localPreview,
      label: String(state.nav?.label || ""),
      sectorProgressed: !!state.sectorProgressed,
      launchSectorProgressed: !!state.launchSectorProgressed,
      ringCompleted: !!state.maze?.ringCompleted,
      hydrogenCollected: !!window.BCMWorldMission?.hydrogenCollected
    });

    window.BCMDeepSpaceWarpGetRockSector = () => {
      const location = state.currentLocation;
      const current = location?.galaxyNode || (location?.sectorX != null && location?.sectorY != null
        ? { x: location.sectorX, y: location.sectorY }
        : (state.nav || (state.nav = readNavigation())).current);
      const x = current?.x, y = current?.y;
      // Route IDs can differ for the same coordinates, so key the grid by coordinates.
      return { id: Number.isFinite(x) && Number.isFinite(y) ? x + "," + y : current?.id, x, y, exterior: state.warpGridExterior };
    };

    window.BCMDeepSpaceWarpGetNetFlightSector = () => {
      if (state.mode === "tube" || state.mode === "result" || state.mode === "maze") return null;
      const { x, y } = state.nav?.current || {};
      return Number.isInteger(x) && Number.isInteger(y) ? { x, y } : null;
    };

    // Rebind the saved local expedition location after Space Labyrinth is rebuilt.
    // Saved preview coordinates remain preview data; they are never promoted to live SAGE data.
    // Что видно в меню сектора: планета и окрестности (номер, прыжки).
    window.BCMDeepSpaceWarpNearbyPlanets = (sector) => {
      const raw = sector && typeof sector === "object" ? sector
        : { x: state.nav?.current?.x, y: state.nav?.current?.y };
      const card = warpSectorPlanetCard(window.BCMSageMapCore || null,
        raw && raw.x, raw && raw.y, 2);
      return { x: raw && raw.x, y: raw && raw.y, planet: card.planet,
        nearby: card.nearby, planetLine: card.planetLine, lines: card.nearbyLines };
    };

    window.BCMDeepSpaceWarpRestoreReturnSnapshot = (snapshot) => {
      if (!snapshot || typeof snapshot !== "object") return false;
      const savedCurrent = snapshot.current && typeof snapshot.current === "object"
        ? snapshot.current
        : null;
      const savedId = String(snapshot.currentSectorId || savedCurrent?.id || "");
      if (!savedId) return false;

      const currentNavigation = readNavigation();
      const adapter = snapshot.live && currentNavigation && currentNavigation.adapter
        ? currentNavigation.adapter
        : null;
      const compact = (row) => {
        if (!row || typeof row !== "object" || !row.id) return null;
        if (adapter && Array.isArray(adapter.sectors)) {
          const match = adapter.sectors.find((item, index) => {
            const normalized = normalizeSector(item, index);
            return normalized && normalized.id === String(row.id);
          });
          if (match) return normalizeSector(match, 0);
        }
        return {
          id: String(row.id),
          name: String(row.name || row.id),
          x: row.x != null && Number.isFinite(Number(row.x)) ? Number(row.x) : null,
          y: row.y != null && Number.isFinite(Number(row.y)) ? Number(row.y) : null,
          raw: null
        };
      };

      const current = compact(savedCurrent || { id: savedId });
      if (!current) return false;
      const targets = (Array.isArray(snapshot.targets) ? snapshot.targets : [])
        .map(compact)
        .filter((row) => row && row.id !== current.id);
      state.nav = {
        current,
        targets,
        live: !!snapshot.live && !!adapter && !!current.raw,
        localPreview: !!snapshot.localPreview || !snapshot.live,
        adapter: adapter || null,
        label: String(snapshot.label || (snapshot.localPreview
          ? "LOCAL TEST · RESTORED EXPEDITION"
          : "SAVED EXPEDITION")),
        coordsKnown: current.x != null && current.y != null
      };
      clearWarpDestination();
      rememberPlace(null);
      state.sectorProgressed = !!snapshot.sectorProgressed;
      state.launchSectorProgressed = !!snapshot.launchSectorProgressed;
      state.mode = "closed";
      // Owner 19.12 (live): after Orbis takeoff the restored sector kept the default ONI CSS look, and with no
      // Orbis gate in the scene the ship was not pushed off it. Dress the restored sector as an arrival would.
      restoreSectorDress(current);
      return true;
    };
    function restoreSectorDress(sector) {
      try {
        const x = Number(sector && sector.x), y = Number(sector && sector.y);
        if (!Number.isFinite(x) || !Number.isFinite(y) || (x === -40 && y === 30)) return false;
        const mark = planetLandmarkFor(sector);
        if (mark) { dressSector(mark.planet, sector); return "planet"; }
        const lore = loreSectorFor(sector);
        if (lore) { dressSector(lore.id, sector); buildLoreGround(lore, sector); return "lore"; }
        const info = window.BCMSectorKinds && window.BCMSectorKinds.at ? window.BCMSectorKinds.at(x, y) : null;
        const story = storyLookFor(sector);
        if (story) { dressSector(story.id, sector); const runtime = api()?.getRuntime?.(); if (runtime && info && window.BCMSectorSpace) window.BCMSectorSpace.build(runtime, storyGround(story, Object.assign({}, info, { pirates: 0 }))); return "story"; }
        if (info && !info.maze) { dressSector("open-" + info.kind, sector); return "open"; }
      } catch (error) { try { console.warn("BCM restore sector dress", error); } catch (e) {} }
      return false;
    }

    // Small public bridge for the later NFT/Galaxy selection integration.
    // It only changes decorative rendering; route, collision, speed and controls stay untouched.
    window.BCMDeepSpaceWarpSetDriveSlot = (slotSize) => {
      state.warpDriveSlotSize = String(slotSize || "").trim();
      state.warpVisualClass = warpVisualClassForSlotSize(state.warpDriveSlotSize);
      state.warpPreviewClass = null;
      if (typeof updateWarpTierPreviewButtons === "function") updateWarpTierPreviewButtons();
      return state.warpVisualClass;
    };
    function qaNoDamage() {
      try { return new URLSearchParams(window.location.search).get("bcm_qa_warp_nodamage") === "1"; } catch (e) { return false; }
    }
    window.BCMDeepSpaceWarpGetVisualClass = () => state.warpVisualClass;
    window.BCMDeepSpaceWarpGetSpeedMode = () => api()?.getSpeedMode?.() ?? null;
    window.BCMDeepSpaceWarpGetPreviewClass = () => Number(state.warpPreviewClass) || null;
    // Перелив палитры A <-> B: вкл/выкл и период в секундах.
    window.BCMDeepSpaceWarpSetPaletteFlow = (on, period) => {
      state.warpPaletteFlow = !!on;
      if (period) state.warpPalettePeriod = Math.max(2, Number(period) || 11);
    };
    window.BCMDeepSpaceWarpSetPaletteTarget = (value) => {
      state.warpPaletteTarget = Math.max(0, Math.min(1, Number(value) || 0));
      if (!state.warpPaletteFlow) state.warpPaletteMix = state.warpPaletteTarget;
    };
    window.BCMDeepSpaceWarpGetPaletteMix = () => Number(warpSpaceGlobalMix());
    // Радужный перелив: полный цветовой круг вместо одного перехода A <-> B.
    window.BCMDeepSpaceWarpSetRainbow = (on) => { state.warpRainbow = !!on; };
    // Кластер перелива «PHATOLI»: выключатель без правки рисования.
    window.BCMDeepSpaceWarpSetPhatoli = (on) => {
      warpSpace.WARP_FX_PHATOLI.enabled = !!on;
      return warpSpace.WARP_FX_PHATOLI.enabled;
    };
    window.BCMDeepSpaceWarpPhatoliStats = () => ({
      enabled: !!warpSpace.WARP_FX_PHATOLI.enabled,
      period: warpSpace.WARP_FX_PHATOLI.period,
      amplitude: warpSpace.WARP_FX_PHATOLI.amplitude
    });
    // Способ смены кадра: id вида, либо 'auto' — по кругу, как двери в первой комнате.
    window.BCMDeepSpaceWarpSetTransition = (kind) => {
      const want = String(kind || "dissolve");
      if (want === "auto") {
        state.warpTransitionAuto = true;
      } else if (warpSpace.warpSpaceTransitionIds().indexOf(want) >= 0) {
        state.warpTransitionAuto = false;
        state.warpTransition = want;
      }
      state.warpBgCells = null;
      return warpSpaceTransitionNow();
    };
    window.BCMDeepSpaceWarpGetTransition = () => warpSpaceTransitionNow();
    window.BCMDeepSpaceWarpGetTransitions = () => warpSpace.warpSpaceTransitionIds();
    // Корабль сзади: настоящий запечённый спрайт важнее процедурного силуэта.
    window.BCMDeepSpaceWarpSetShipSprite = (source) => {
      if (!source) { state.warpShipSprite = null; return false; }
      if (typeof source === "string") {
        if (typeof Image !== "function") return false;
        const img = new Image();
        img.onload = () => { state.warpShipSprite = img; };
        img.onerror = () => { state.warpShipSprite = null; };
        img.src = source;
        return true;
      }
      state.warpShipSprite = source;
      return true;
    };
    window.BCMDeepSpaceWarpSetShip = (spec, scale) => {
      if (spec != null) state.warpShipSpec = warpSpace.warpSpaceShipSpec(spec).id;
      if (scale) state.warpShipScale = Math.max(0.5, Math.min(2.2, Number(scale) || 1));
      return warpShipInfo();
    };
    window.BCMDeepSpaceWarpShipStats = () => warpShipInfo();
    // Ручной крен, как Q/E в третьем лице. Абсолютный поворот = положение
    // на кольце минус 90° плюс этот крен, поэтому на верхней точке кольца
    // корабль честно оказывается вверх тормашками.
    window.BCMDeepSpaceWarpSetShipRoll = (radians) => {
      const r = Number(radians);
      state.warpShipRoll = isFinite(r) ? r : 0;
      return state.warpShipRoll;
    };
    window.BCMDeepSpaceWarpAddShipRoll = (delta) => {
      const d = Number(delta);
      if (isFinite(d)) state.warpShipRoll = Number(state.warpShipRoll || 0) + d;
      return state.warpShipRoll;
    };
    window.BCMDeepSpaceWarpGetRainbow = () => !!state.warpRainbow;
    window.BCMDeepSpaceWarpRainbowAt = (phase, mix) => {
      // clampUnit живёт внутри замыкания ядра, снаружи его нет — считаем здесь.
      const m = mix == null ? warpSpaceGlobalMix() : Number(mix);
      const k = !isFinite(m) ? 0 : m < 0 ? 0 : m > 1 ? 1 : m;
      return warpSpace.warpSpacePaletteAt(
        activeWarpVisualClass(), k, state.warpRainbow ? Number(phase || 0) : null);
    };
    // Качество: 'auto' по замеру кадра, либо принудительно high/low.
    window.BCMDeepSpaceWarpSetQuality = (tier) => {
      state.warpQualityTier = tier === 'low' ? 'low' : tier === 'high' ? 'high' : null;
    };
    // Астероиды на стенке: плотность 0..1 и seed поля. 0 — выключить.
    window.BCMDeepSpaceWarpSetAsteroids = (density, seed) => {
      const d = Number(density);
      state.warpAsteroids = isFinite(d) ? Math.max(0, Math.min(1, d)) : 1;
      if (seed != null) state.warpAsteroidSeed = Number(seed) >>> 0;
      return state.warpAsteroids;
    };
    // Аномалии-«полувраги»: 1 — есть, 0 — выключить совсем.
    window.BCMDeepSpaceWarpSetAnomalies = (on) => {
      state.warpAnomalies = on ? 1 : 0;
      return state.warpAnomalies;
    };
    window.BCMDeepSpaceWarpAnomalyStats = (t) => {
      const plan = warpSpace.warpSpaceAnomalyPlan(Number(t) || 0, null,
        state.warpAnomalyVariant || "auto");
      return { enabled: Number(state.warpAnomalies) > 0, alive: plan.alive,
        phase: plan.phase, head: plan.head, length: plan.length,
        thickness: plan.thickness, spec: warpSpace.WARP_SPACE_ANOMALIES.id,
        variant: plan.variant, index: plan.index, depth: plan.depth,
        gap: plan.gapWidth, gapCenter: plan.gapCenter };
    };
    // Список видов аномалии (для QA и будущего меню).
    window.BCMDeepSpaceWarpGetAnomalyVariants = () =>
      warpSpace.warpSpaceAnomalyVariantIds().slice();
    // Принудительный вид: "auto" — по номеру жизни, иначе id вида.
    window.BCMDeepSpaceWarpSetAnomalyVariant = (id) => {
      const wanted = id == null ? "auto" : String(id);
      if (wanted === "auto" || warpSpace.warpSpaceAnomalyVariantIds().indexOf(wanted) >= 0) {
        state.warpAnomalyVariant = wanted;
      }
      return state.warpAnomalyVariant;
    };
    // Вибрация при близком проходе камня (джойстик/телефон).
    window.BCMDeepSpaceWarpSetHaptics = (on) => {
      state.warpHaptics = !!on;
      return state.warpHaptics;
    };
    window.BCMDeepSpaceWarpAsteroidStats = () => ({
      density: Math.max(0, Math.min(1, Number(state.warpAsteroids) || 0)),
      seed: Number(state.warpAsteroidSeed || 0) >>> 0,
      slots: warpSpace.warpSpaceAsteroidField(
        Number(state.warpAsteroidSeed || 0) >>> 0, warpAsteroidDensityNow()).length,
      art: Object.keys(warpAsteroidArt()).length,
      sizes: (() => {
        const out = { small: 0, medium: 0, large: 0 };
        warpSpace.warpSpaceAsteroidField(
          Number(state.warpAsteroidSeed || 0) >>> 0, warpAsteroidDensityNow())
          .forEach((slot) => { out[slot.size] = (out[slot.size] || 0) + 1; });
        return out;
      })()
    });
    window.BCMDeepSpaceWarpGetQuality = () => warpSpaceTierNow();
    // Цикл фоновых сцен и диагностика памяти.
    window.BCMDeepSpaceWarpSetBgCycle = (on) => { state.warpBgCycle = !!on; state.warpBgCells = null; };
    // Ритм сцены: true — случайный (~2 с пауза), false — тактовая сетка.
    window.BCMDeepSpaceWarpSetRandomCycle = (on) => {
      state.warpBgRandom = !!on;
      state.warpBgCells = null;
      state.warpBgIndex = 0;
      return state.warpBgRandom;
    };
    window.BCMDeepSpaceWarpGetRandomCycle = () => !!state.warpBgRandom;
    // Длина паузы в случайном ритме (по умолчанию 2 с) и seed порядка.
    window.BCMDeepSpaceWarpSetBgHold = (sec) => {
      state.warpBgHold = Math.max(0.6, Math.min(8, Number(sec) || 2));
      state.warpBgCells = null;
      return state.warpBgHold;
    };
    window.BCMDeepSpaceWarpSetBgSeed = (seed) => {
      state.warpBgSeed = Number(seed) >>> 0;
      state.warpBgCells = null;
      state.warpBgIndex = 0;
      return state.warpBgSeed;
    };
    window.BCMDeepSpaceWarpSetBgBpm = (bpm, power) => {
      state.warpBgBpm = Math.max(40, Math.min(220, Number(bpm) || 142));
      if (power) state.warpBgPower = Math.max(1, Math.min(3, Number(power) || 1.6));
      state.warpBgCells = null;
    };
    window.BCMDeepSpaceWarpBgStats = () => ({
      cached: warpBgStore.size,
      pool: WARP_BG_POOL,
      created: warpBgCreated,
      index: Number(state.warpBgIndex || 0),
      cycle: !!state.warpBgCycle,
      random: !!state.warpBgRandom,
      hold: Number(state.warpBgHold || 2),
      kind: String(state.warpBgKind || "iris")
    });
    // Обои seed: скетчи из assets/scetchs, иначе генерация.
    window.BCMDeepSpaceWarpSetArtMode = (mode) => {
      const name = String(mode || "");
      state.warpArtMode = name === "procedural" || name === "sketch" ? name : "mix";
      warpBgReset();
      return state.warpArtMode;
    };
    window.BCMDeepSpaceWarpSetSketch = (name) => {
      state.warpSketch = name ? String(name) : null;
      warpBgReset();
    };
    window.BCMDeepSpaceWarpGetSketches = () => warpSpace.WARP_SPACE_SKETCHES.slice();
    // Пиксель перехода: ступень ('coarse'...'micro') либо 'auto' по устройству.
    window.BCMDeepSpaceWarpSetCellSize = (size) => {
      const key = String(size || "auto");
      state.warpCellSize = warpSpace.WARP_SPACE_CELL_PRESETS[key] ? key : "auto";
      state.warpBgCells = null;
      return state.warpCellSize;
    };
    // Профиль устройства и фактическая сетка перехода — для QA на живом сайте.
    window.BCMDeepSpaceWarpDevice = (w, h) => ({
      id: warpDevice.id,
      label: warpDevice.label,
      dprCap: warpDevice.dprCap,
      cellBudget: warpCellBudget(),
      dissolveBudget: warpDissolveBudget(),
      dissolveFrameCap: warpDissolveFrameCap(),
      effectLevel: warpSpace.warpSpaceEffectLevel(activeWarpVisualClass()).id,
      rainbow: !!state.warpRainbow,
      // Ревизия 39: щит и попадания от КАМНЕЙ видны в QA-хуке устройства.
      shields: Number(state.shields || 0),
      asteroidShieldHits: Number(state.warpAsteroidShieldHits || 0),
      grid: (() => {
        const g = warpCellGrid(
          Number(w || (typeof window !== "undefined" ? window.innerWidth : 800)) || 800,
          Number(h || (typeof window !== "undefined" ? window.innerHeight : 500)) || 500);
        return g.cols + "x" + g.rows;
      })()
    });
    window.BCMDeepSpaceWarpArtStats = () => ({
      mode: state.warpArtMode,
      sketch: state.warpSketch,
      loaded: Array.from(warpSketchImages.keys()).filter((k) => warpSketchImages.get(k)),
      failed: Array.from(warpSketchImages.keys()).filter((k) => !warpSketchImages.get(k)),
      scenes: warpSketchScenes.size
    });

    const hullEnterButton = document.createElement("button");
    hullEnterButton.className = "bcm-warp-hull-enter";
    hullEnterButton.type = "button";
    hullEnterButton.hidden = true;
    hullEnterButton.style.cssText = "position:fixed;left:14px;right:auto;top:62px;bottom:auto;transform:none;z-index:1001100;min-height:40px;padding:7px 11px;border:1px solid #70d9ee;border-radius:9px;background:rgba(7,27,42,.96);color:#e8fbff;font:700 11px system-ui;letter-spacing:.03em;touch-action:manipulation;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.38);pointer-events:auto;cursor:pointer";
    document.body.appendChild(hullEnterButton);
    hullEnterButton.addEventListener("click", () => openHullInterior());

    // ==========================================================================
    // БЛОК 02 · HUD И КНОПКИ: корпус, кольцо, панели управления
    // метка [block:hud] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function syncHullButtonVisibility() {
      const towerRoot = document.querySelector(".bcm-tower");
      const towerOwnsScreen = !!(towerRoot && !towerRoot.hidden);
      const busy = state.mode === "map" || state.mode === "tube" || state.mode === "result" ||
        state.ringPlatformer || state.ringTransitionActive || state.hullOpen || towerOwnsScreen ||
        !!document.getElementById("bcm-hull-dive") ||
        !!document.getElementById("bcm-ring-platformer") ||
        !!document.getElementById("bcm-ring-transition");
      const hidden = !root.classList.contains("game-active") || busy;
      if (hullEnterButton.hidden !== hidden) hullEnterButton.hidden = hidden;
      return !hidden;
    }

    const ringEnterButton = document.createElement("button");
    ringEnterButton.className = "bcm-warp-ring-enter";
    ringEnterButton.type = "button";
    ringEnterButton.textContent = "ВХОД В ЛАБИРИНТ RING";
    ringEnterButton.setAttribute("aria-label", "Войти в большой лабиринт Ring Frontier");
    ringEnterButton.hidden = true;
    ringEnterButton.style.cssText = "position:fixed;left:auto;right:14px;top:108px;bottom:auto;transform:none;z-index:1001101;min-height:40px;max-width:calc(100vw - 28px);padding:7px 11px;border:1px solid #d5bd73;border-radius:9px;background:rgba(31,25,10,.96);color:#fff0bd;font:800 11px system-ui;letter-spacing:.04em;touch-action:manipulation;white-space:nowrap;box-shadow:0 4px 18px rgba(0,0,0,.38);pointer-events:auto;cursor:pointer";
    document.body.appendChild(ringEnterButton);
    ringEnterButton.addEventListener("click", () => {
      const maze = state.maze;
      if (!maze || !maze.active || state.mode !== "maze") return;
      if (attemptOpenRingPlatformer(maze)) ringEnterButton.hidden = true;
      syncHullButtonVisibility();
      syncRingButtonVisibility();
    });

    function syncRingButtonVisibility() {
      const maze = state.maze;
      const towerRoot = document.querySelector(".bcm-tower");
      const towerOwnsScreen = !!(towerRoot && !towerRoot.hidden);
      const blocked = state.mode !== "maze" || !maze || !maze.active || maze.ringCompleted ||
        !state.ringApproachArmed || state.ringDistance >= 18 || state.ringPlatformer ||
        state.ringTransitionActive || state.hullOpen || towerOwnsScreen ||
        !!document.getElementById("bcm-hull-dive") ||
        !!document.getElementById("bcm-ring-platformer") ||
        !!document.getElementById("bcm-ring-transition");
      const visible = root.classList.contains("game-active") && !blocked;
      ringEnterButton.hidden = !visible;
      const english = window.BCMDialogue?.language === "en";
      ringEnterButton.textContent = english ? "ENTER RING LABYRINTH" : "ВХОД В ЛАБИРИНТ RING";
      ringEnterButton.setAttribute("aria-label", english ? "Enter the large Ring Frontier level" : "Войти в большой лабиринт Ring Frontier");
      return visible;
    }

    function attemptOpenRingPlatformer(maze, afterTransition = false) {
      state.ringEntryFailed = false;
      const engine = api();
      const runtime = engine && engine.getRuntime ? engine.getRuntime() : null;
      const scene = runtime && runtime.scene;
      const snapshot = {
        mazeGroup: maze && maze.group ? maze.group : null,
        mazeVisible: maze && maze.group ? maze.group.visible : null,
        shipVisual: runtime && runtime.ship ? runtime.ship.visual : null,
        shipVisible: runtime && runtime.ship && runtime.ship.visual ? runtime.ship.visual.visible : null,
        scene,
        sceneBackground: scene ? scene.background : null,
        sceneChildren: new Set(scene && scene.children ? scene.children : []),
        customRenderer: window.BCMDeepSpaceWarpRender
      };

      // Ring setup creates a sizeable 3D world in the shared scene. If any
      // texture/world/UI setup step throws, roll it back as one transaction:
      // never strand the pilot with a hidden asteroid and ship but no Ring level.
      function restoreEntrySnapshot() {
        try {
          if (snapshot.mazeGroup) snapshot.mazeGroup.visible = snapshot.mazeVisible;
        } catch (e) {}
        try {
          if (snapshot.shipVisual) snapshot.shipVisual.visible = snapshot.shipVisible;
        } catch (e) {}
        try {
          if (snapshot.scene) {
            [...snapshot.scene.children].forEach((child) => {
              if (!snapshot.sceneChildren.has(child)) snapshot.scene.remove(child);
            });
            snapshot.scene.background = snapshot.sceneBackground;
          }
        } catch (e) {}
        try { window.BCMDeepSpaceWarpRender = snapshot.customRenderer; } catch (e) {}
        state.ringRenderState = null;
      }

      try {
        const opened = getRingPlatformer()?.open(maze, afterTransition) || false;
        if (!opened && !state.ringPlatformer && !state.ringTransitionActive) {
          restoreEntrySnapshot();
        }
        return opened;
      } catch (error) {
        const partialCleanup = state.ringPlatformerCleanup;
        state.ringPlatformerCleanup = null;
        try {
          if (typeof partialCleanup === "function") partialCleanup();
        } catch (cleanupError) {
          try { console.error("Mini-Sim Ring partial cleanup failed:", cleanupError); } catch (e) {}
        }
        restoreEntrySnapshot();
        state.ringPlatformer = false;
        state.ringTransitionActive = false;
        state.ringApproachArmed = true;
        state.ringEntryFailed = true;
        try { document.getElementById("bcm-ring-transition")?.remove(); } catch (e) {}
        try { document.getElementById("bcm-ring-platformer")?.remove(); } catch (e) {}
        try { document.getElementById("bcm-ring-platformer-old")?.remove(); } catch (e) {}
        try { if (engine && engine.pauseForWarp) engine.pauseForWarp(false); } catch (e) {}
        try { stopRingAudio(true); } catch (e) {}
        try {
          setMazeStatus("RING ENTRY FAILED · ASTEROID RESTORED · PRESS RING BUTTON TO RETRY");
        } catch (e) {}
        try { console.error("Mini-Sim Ring entry failed; restored asteroid scene:", error); } catch (e) {}
        try { syncHullButtonVisibility(); syncRingButtonVisibility(); } catch (e) {}
        return false;
      }
    }

    if (typeof MutationObserver === "function") {
      const hullButtonObserver = new MutationObserver(syncHullButtonVisibility);
      hullButtonObserver.observe(root, { attributes: true, attributeFilter: ["class"] });
    }
    syncHullButtonVisibility();

    const launchButton = document.createElement("button");
    launchButton.className = "bcm-warp-launch";
    launchButton.type = "button";
    function syncCockpitLabels() {
      const kind = window.BCMInputDevice?.kind;
      const en = window.BCMDialogue?.language === "en";
      const suffix = (key, pad) => kind === "touch" ? "" : " · " + (kind === "pad" ? pad : key);
      if (!kind && !en) hullEnterButton.textContent = "РАЗРЕЗ КОРАБЛЯ · U / R3";
      else hullEnterButton.textContent = (en ? "SHIP SECTION" : "РАЗРЕЗ КОРАБЛЯ") + suffix("U","R3");
      hullEnterButton.setAttribute("aria-label", hullEnterButton.textContent);
      launchButton.textContent = "WARP" + (kind ? suffix("V","Y") : "");
      launchButton.setAttribute("aria-label", (en ? "Open Warp navigation" : "Открыть навигацию Warp") + (kind ? suffix("V","Y") : ""));
    }
    syncCockpitLabels();
    window.addEventListener("bcm:input-device", syncCockpitLabels);
    window.addEventListener("bcm:flight-language", syncCockpitLabels);
    root.appendChild(launchButton);

    const exitButton = document.createElement("button");
    exitButton.className = "bcm-warp-exit";
    exitButton.type = "button";
    exitButton.textContent = "СЛЕДУЮЩИЙ ПЕРЕХОД · V";
    exitButton.hidden = true;
    root.appendChild(exitButton);

    const overlay = document.createElement("div");
    overlay.className = "bcm-warp-overlay";
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "WARP — карта Галактики и выбор сектора назначения");
    overlay.tabIndex = -1;
    overlay.hidden = true;
    overlay.innerHTML =
      '<canvas class="bcm-warp-backdrop" aria-hidden="true"></canvas>' +
      '<div class="bcm-warp-topbar"><div><div class="bcm-warp-brand">BCM 4 STAR ATLAS</div><div class="bcm-warp-heading">WARP NAVIGATION</div></div><button type="button" data-warp-close class="bcm-warp-close" aria-label="Закрыть">×</button></div>' +
      '<section class="bcm-warp-view bcm-warp-map-view" data-warp-view="map">' +
        '<div class="bcm-warp-command">' +
          '<div class="bcm-warp-selected" data-warp-selected>Назначение не выбрано</div>' +
          '<div class="bcm-warp-actions"><button type="button" data-warp-start disabled>START WARP</button><button type="button" data-warp-cheat disabled>⚡ СРАЗУ</button><button type="button" data-warp-cancel class="bcm-warp-secondary">ОТМЕНА</button></div>' +
        '</div>' +
        '<div class="bcm-warp-card">' +
          '<section class="bcm-warp-ready" data-warp-ready aria-label="Готовые сектора"></section>' +
          '<div class="bcm-warp-kicker">SECTOR NAVIGATION</div><h2>Выберите сектор назначения</h2>' +
          '<div data-warp-tier-preview aria-label="Выбор оформления Warp" style="display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin:8px 0 12px;padding:6px;border:1px solid rgba(102,190,210,.45);border-radius:9px;background:rgba(2,12,21,.74)">' +
            '<span style="font:700 10px system-ui;color:#a9cbd7;margin-right:3px">ВАРП</span>' +
            '<button type="button" data-warp-tier="1" aria-pressed="false" title="Вид 1 — спиральные рельсы (класс II)" style="min-width:32px;height:28px;padding:0 6px;font:700 11px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">I</button>' +
            '<button type="button" data-warp-tier="2" aria-pressed="false" title="Class II — мягкое оформление" style="min-width:32px;height:28px;padding:0 6px;font:700 11px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">II</button>' +
            '<button type="button" data-warp-tier="3" aria-pressed="false" title="Вид 3 — полосы (класс I)" style="min-width:32px;height:28px;padding:0 6px;font:700 11px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">III</button>' +
            '<button type="button" data-warp-tier="4" aria-pressed="false" aria-disabled="true" disabled title="Class IV выключен" style="min-width:32px;height:28px;padding:0 6px;font:700 11px system-ui;border:1px solid #3a444a;border-radius:6px;background:rgba(19,25,30,.82);color:#64737b;opacity:.58;cursor:not-allowed">IV ×</button>' +
          '</div>' +
          '<p class="bcm-warp-explainer" data-warp-current></p>' +
          '<div class="bcm-warp-source" data-warp-source></div>' +
          '<div class="bcm-warp-galaxy-panel">' +
            '<div class="bcm-warp-galaxy-heading"><strong>GALAXY MAP</strong><span data-warp-galaxy-status>СХЕМА ГАЛАКТИКИ · ТЕКУЩИЙ СЕКТОР</span></div>' +
            '<div class="bcm-warp-galaxy-map-tools" aria-label="Масштаб карты">' +
              '<button type="button" data-warp-map-zoom-out aria-label="Уменьшить масштаб карты" disabled>−</button>' +
              '<button type="button" data-warp-map-zoom-reset aria-label="Общий обзор галактики">ОБЗОР</button>' +
              '<span data-warp-map-zoom-level>ОБЗОР 1×</span>' +
              '<button type="button" data-warp-map-zoom-in aria-label="Приблизить текущий сектор">+</button>' +
            '</div>' +
            '<div class="bcm-warp-plot"><div class="bcm-warp-near"></div>' +
            '<canvas class="bcm-warp-galaxy-map" data-warp-galaxy-map tabindex="0" role="application" aria-label="Координатная карта SAGE X/Y. Приближайте карту, чтобы различать соседние секторы; выбирайте доступную точку для прокладки Warp-маршрута."></canvas></div>' +
            '<div class="bcm-warp-galaxy-legend"><span><i class="is-current"></i> ТЕКУЩИЙ СЕКТОР</span><span><i class="is-link"></i> WARP-ДОСТУПЕН</span><span><i class="is-route"></i> МАРШРУТ</span><span><i class="is-star"></i> ЗВЁЗДЫ</span><span><i class="is-css"></i> ФРАКЦИИ</span><small>Координаты X/Y −50…50. Доступные переходы берутся из адаптера; недостающие секторы не выдумываются.</small></div>' +
            '<div class="bcm-warp-local-area"><div class="bcm-warp-galaxy-heading"><strong>ЛОКАЦИИ ВЫБРАННОГО СЕКТОРА</strong><span data-warp-local-status>Выберите сектор</span></div><div class="bcm-warp-local-locations" data-warp-local-locations></div><div class="bcm-warp-location-kinds"><span><i>◈</i> Астероиды · локальный комплекс</span><span><i>◎</i> Планета · Tower / внутренние мини-игры</span><span><i>✦</i> Deep Space · внешняя зона с отдельной визуальной темой</span></div></div>' +
          '</div>' +
          '<div class="bcm-warp-grid" data-warp-grid hidden aria-label="Соседние клетки вокруг ONI"></div>' +
          '<div class="bcm-warp-sector-list" data-warp-sectors></div>' +
          '<form class="bcm-warp-manual" data-warp-manual><label>Доп. тестовая клетка <span>X</span><input name="x" type="number" step="1" value="-39" inputmode="numeric"></label><label><span>Y</span><input name="y" type="number" step="1" value="30" inputmode="numeric"></label><button type="submit">ВЫБРАТЬ</button></form>' +
          '<div class="bcm-warp-pad-hint" data-warp-key-hint>КЛАВИАТУРА · стрелки / WASD — сектор · Enter / пробел — START WARP · Esc — отмена · колесо над картой — масштаб</div>' +
          '<div class="bcm-warp-pad-hint" data-warp-pad-hint>ГЕЙМПАД · стик / крестовина — сектор на карте · A — START WARP · X — на борт · B / Back — отмена · LB / RB — другие кнопки</div>' +
          '<div class="bcm-warp-pad-hint" data-warp-touch-hint>Коснись сектора на карте, затем нажми START WARP. Кнопки + и − меняют масштаб.</div>' +
          '<p class="bcm-warp-footnote" data-warp-footnote></p>' +
        '</div>' +
      '</section>' +
      '<section class="bcm-warp-view bcm-warp-tube-view" data-warp-view="tube" hidden>' +
        '<div class="bcm-warp-tube-hud"><div class="bcm-warp-kicker">SUBSPACE TUNNEL</div><h2 data-tube-title>WARP IN PROGRESS</h2><div class="bcm-warp-tube-meta" data-tube-meta></div><div class="bcm-warp-shield"><span data-tube-shield></span></div><div class="bcm-warp-tube-help" data-tube-help>A/D или ← → — движение по кольцу</div></div>' +
        '<div data-warp-tier-preview aria-label="Временно посмотреть визуальный класс Warp" style="position:absolute;z-index:8;display:flex;align-items:center;gap:3px;padding:4px;border:1px solid rgba(102,190,210,.45);border-radius:9px;background:rgba(2,12,21,.74);pointer-events:auto;max-width:calc(100vw - 24px)">' +
          '<span style="font:700 9px system-ui,sans-serif;color:#a9cbd7;letter-spacing:.04em;margin-right:2px">ВИД</span>' +
          '<button type="button" data-warp-tier="1" aria-pressed="false" title="Вид 1 — спиральные рельсы (класс II)" style="min-width:25px;height:26px;padding:0 5px;font:700 10px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">I</button>' +
          '<button type="button" data-warp-tier="2" aria-pressed="false" title="Вид 2 — фиолетовые полосы (класс III)" style="min-width:25px;height:26px;padding:0 5px;font:700 10px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">II</button>' +
          '<button type="button" data-warp-tier="3" aria-pressed="false" title="Вид 3 — полосы (класс I)" style="min-width:25px;height:26px;padding:0 5px;font:700 10px system-ui;border:1px solid #426779;border-radius:6px;background:rgba(16,35,45,.96);color:#e8fbff">III</button>' +
          '<button type="button" data-warp-tier="4" aria-pressed="false" aria-disabled="true" disabled title="Class IV выключен" style="min-width:25px;height:26px;padding:0 5px;font:700 10px system-ui;border:1px solid #3a444a;border-radius:6px;background:rgba(19,25,30,.82);color:#64737b;opacity:.58;cursor:not-allowed">IV ×</button>' +
        '</div>' +
        // Ревизия 39: стрелочки ◀ ▶ убраны — вместо них аккуратные шевроны
        // (один SVG-путь). data-warp-control прежние, поэтому обработчики,
        // aria и логика руления не меняются. Кнопка наклона — значок ↻.
        '<div class="bcm-warp-touch-controls">' +
          '<button type="button" data-warp-control="left" aria-label="Рулить влево">' + warpSteerChevron(-1) + '</button>' +
          '<button type="button" data-warp-control="tilt" aria-label="Включить или откалибровать управление наклоном">' +
            '<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">' +
            '<path d="M20 12a8 8 0 1 1-2.4-5.7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
            '<path d="M20.5 4.5V10h-5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>' +
            '</svg>' +
          '</button>' +
          '<button type="button" data-warp-control="right" aria-label="Рулить вправо">' + warpSteerChevron(1) + '</button>' +
        '</div>' +

        '<div class="bcm-warp-result" data-tube-result hidden><h2 data-tube-result-title></h2><p data-tube-result-text></p><div class="bcm-warp-actions"><button type="button" data-tube-retry>ПОВТОРИТЬ WARP</button><button type="button" data-tube-abort class="bcm-warp-secondary">ОТМЕНА</button></div></div>' +
      '</section>';
    /* BUG-111 (owner 26.12.2026: «кнопка старт пропала, все пункты сбиты в одну секцию»): the whole menu was one column
       2.5 screens long. Now the map stands by itself, beside it what is chosen and the big start; the rest is folded. */
    {
      const card = overlay.querySelector(".bcm-warp-card"), panel = overlay.querySelector(".bcm-warp-galaxy-panel"), more = document.createElement("details");
      if (typeof card?.before === "function" && panel) {
      card.before(panel);
      card.querySelector("[data-warp-current]").after(overlay.querySelector(".bcm-warp-local-area"));
      more.className = "bcm-warp-more";
      more.innerHTML = '<summary data-warp-more>Ещё</summary>';
      for (const part of ["[data-warp-tier-preview]", "[data-warp-source]", "[data-warp-grid]", "[data-warp-sectors]", "[data-warp-manual]", "[data-warp-key-hint]", "[data-warp-pad-hint]", "[data-warp-touch-hint]", "[data-warp-footnote]"]) { const node = card.querySelector(part); if (node) more.append(node); }
      card.append(more);
      more.addEventListener("toggle", () => {
        if (more.open && state.mode === "map") window.BCMDialogue?.hideControlsFor?.("warp");
      });
      }
    }
    root.appendChild(overlay);

    const backdrop = overlay.querySelector(".bcm-warp-backdrop");
    const ctx = backdrop.getContext("2d", { alpha: false });
    const mapView = overlay.querySelector('[data-warp-view="map"]');
    const tubeView = overlay.querySelector('[data-warp-view="tube"]');
    const mapHints = {
      pointer: overlay.querySelector("[data-warp-key-hint]"),
      pad: overlay.querySelector("[data-warp-pad-hint]"),
      touch: overlay.querySelector("[data-warp-touch-hint]")
    };
    function syncMapHints() {
      const kind = window.BCMInputDevice?.kind ?? (mobileRenderTarget ? "touch" : "pointer");
      for (const [source, hint] of Object.entries(mapHints)) {
        if (hint) hint.hidden = source !== kind;
      }
    }
    window.addEventListener("bcm:input-device", syncMapHints);
    syncMapHints();
    const closeButton = overlay.querySelector("[data-warp-close]");
    const cancelButton = overlay.querySelector("[data-warp-cancel]");
    const startButton = overlay.querySelector("[data-warp-start]");
    const cheatButton = overlay.querySelector("[data-warp-cheat]"), readyElement = overlay.querySelector("[data-warp-ready]");
    const listElement = overlay.querySelector("[data-warp-sectors]");
    const gridElement = overlay.querySelector("[data-warp-grid]");
    const currentElement = overlay.querySelector("[data-warp-current]");
    const sourceElement = overlay.querySelector("[data-warp-source]");
    const galaxyMap = overlay.querySelector("[data-warp-galaxy-map]");
    const galaxyMapStatus = overlay.querySelector("[data-warp-galaxy-status]");
    const galaxyMapZoomOut = overlay.querySelector("[data-warp-map-zoom-out]");
    const galaxyMapZoomReset = overlay.querySelector("[data-warp-map-zoom-reset]");
    const galaxyMapZoomIn = overlay.querySelector("[data-warp-map-zoom-in]");
    const galaxyMapZoomLevel = overlay.querySelector("[data-warp-map-zoom-level]");
    const galaxyMapCtx = galaxyMap ? galaxyMap.getContext("2d") : null;
    const galaxyLocalStatus = overlay.querySelector("[data-warp-local-status]");
    const galaxyLocalLocations = overlay.querySelector("[data-warp-local-locations]");
    const GALAXY_MAP_ZOOM_LEVELS = [1, 2, 4, 8];
    let galaxyMapZoom = 1;
    let galaxyMapPoints = [], galaxyCell = null;   // galaxyCell: which cell lies under a point of the drawn map
    let galaxyCurrentPoint = null;
    let mapBrowse = false;
    let galaxyWheelAt = -Infinity;
    const selectedElement = overlay.querySelector("[data-warp-selected]");
    // Existing SAGE snapshot points reused from src/data/sage-plane.ts.
    // These are reference stars, not fabricated sector coordinates.
    const SAGE_STAR_REFERENCE_POINTS = [
      [-2,-44],[10,-41],[0,-39],[-10,-37],[2,-34],[-15,-33],[12,-31],[21,-26],
      [-22,-25],[-8,-24],[0,-24],[2,-23],[31,-19],[-30,-16],[-14,-16],[11,-16],
      [23,-12],[-36,-7],[16,-5],[39,-1],[-16,0],[-40,3],[-23,4],[22,5],[44,10],
      [-35,12],[25,14],[-45,15],[-25,15],[0,16],[35,16],[49,20],[-28,21],[17,21],
      [28,21],[-18,23],[-9,24],[-38,25],[38,25],[2,26],[30,28],[-47,30],[-40,30],
      [-30,30],[40,30],[22,31],[-22,32],[48,32],[-42,35],[-8,35],[42,35],[13,37],
      [-19,40],[5,44]
    ];
    const SAGE_CSS_REFERENCE_POINTS = [
      { id: "mud-css", name: "MUD", x: 0, y: -39, color: "#e7a18c" },
      { id: "oni-css", name: "ONI", x: -40, y: 30, color: "#7eb6ff" },
      { id: "ustur-css", name: "Ustur", x: 40, y: 30, color: "#e6c15a" }
    ];
    const footnoteElement = overlay.querySelector("[data-warp-footnote]");
    const manualForm = overlay.querySelector("[data-warp-manual]");
    const tubeHelp = overlay.querySelector("[data-tube-help]");
    const tubeTitle = overlay.querySelector("[data-tube-title]");
    const tubeMeta = overlay.querySelector("[data-tube-meta]");
    const tubeShield = overlay.querySelector("[data-tube-shield]");
    const tubeResult = overlay.querySelector("[data-tube-result]");
    const tubeResultTitle = overlay.querySelector("[data-tube-result-title]");
    const tubeResultText = overlay.querySelector("[data-tube-result-text]");
    const tubeRetry = overlay.querySelector("[data-tube-retry]");
    const tubeAbort = overlay.querySelector("[data-tube-abort]");
    const touchControls = overlay.querySelector(".bcm-warp-touch-controls");
    // Ревизия 39: плашка руления — компактная и тише, чтобы не спорить с
    // кораблём на нижней точке кольца. Кнопки и их обработчики прежние.
    if (touchControls && touchControls.style) {
      touchControls.style.alignItems = "center";
      touchControls.style.gap = "12px";
      touchControls.style.opacity = "0.9";
    }
    const tiltButton = overlay.querySelector('[data-warp-control="tilt"]');
    const warpTierButtons = [...overlay.querySelectorAll("[data-warp-tier]")];

    // Ревизия 39: шеврон вместо текстовых стрелок ◀ ▶ — тот же размер кнопки,
    // вектор вместо глифа, поэтому не «лесенка» на слабом экране.
    // dir = -1 влево, +1 вправо (зеркалим через scaleX).
    function warpSteerChevron(dir) {
      const flip = Number(dir) > 0 ? 1 : -1;
      return '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false" ' +
        'style="transform:scaleX(' + flip + ')">' +
        '<path d="M15 5 8 12l7 7" fill="none" stroke="currentColor" stroke-width="2.6" ' +
        'stroke-linecap="round" stroke-linejoin="round"/></svg>';
    }
    function activeWarpVisualClass() {
      const selected = Number(state.warpPreviewClass) || Number(state.warpVisualClass) || 1;
      return [1, 2, 3].includes(selected) ? selected : 1;
    }

    function updateWarpTierPreviewButtons() {
      const active = activeWarpVisualClass();
      // Кнопка показывает НОМЕР ВИДА, а класс за ним берётся из порядка.
      const activeView = warpViewForClass(active);
      warpTierButtons.forEach((button) => {
        const selected = Number(button.getAttribute("data-warp-tier")) === activeView;
        button.setAttribute("aria-pressed", selected ? "true" : "false");
        button.style.background = selected ? "rgba(28,92,113,.98)" : "rgba(16,35,45,.96)";
        button.style.borderColor = selected ? "#7be4f4" : "#426779";
        button.style.boxShadow = selected ? "0 0 0 1px rgba(123,228,244,.3)" : "none";
      });
    }

    function setWarpVisualPreviewClass(value) {
      // На вход приходит номер ВИДА (data-warp-tier), а класс — из порядка.
      const view = Math.trunc(Number(value));
      if (![1, 2, 3].includes(view)) return activeWarpVisualClass();
      const selected = warpClassForView(view);
      state.warpPreviewClass = selected;
      state.warpVisualClass = selected;
      warpApplyEffectLevel();
      updateWarpTierPreviewButtons();
      return selected;
    }

    warpTierButtons.forEach((button) => {
      button.addEventListener("click", () => setWarpVisualPreviewClass(button.getAttribute("data-warp-tier")));
    });
    window.BCMDeepSpaceWarpPreviewClass = setWarpVisualPreviewClass;
    updateWarpTierPreviewButtons();

    function hashSeed(value) {
      let h = 2166136261 >>> 0;
      const s = String(value || "deep-space");
      for (let i = 0; i < s.length; i += 1) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return h >>> 0;
    }

    function randomFrom(seed) {
      let value = seed >>> 0;
      return function () {
        value += 0x6D2B79F5;
        let t = value;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    function parseCoords(value) {
      if (Array.isArray(value) && value.length >= 2) {
        const x = Number(value[0]);
        const y = Number(value[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
      }
      if (value && typeof value === "object") {
        const x = Number(value.x != null ? value.x : value[0]);
        const y = Number(value.y != null ? value.y : value[1]);
        if (Number.isFinite(x) && Number.isFinite(y)) return { x, y };
      }
      return null;
    }

    function normalizeSector(value, index) {
      if (value == null) return null;
      if (typeof value === "string" || typeof value === "number") {
        return { id: String(value), name: "Сектор " + value, x: null, y: null, raw: value };
      }
      const coords = parseCoords(value.coordinates || value.coords || value.sectorCoordinates || value.subCoordinates || value);
      const xVal = value.x != null ? Number(value.x) : coords ? coords.x : NaN;
      const yVal = value.y != null ? Number(value.y) : coords ? coords.y : NaN;
      const id = String(value.id || value.pubkey || value.publicKey || value.address || value.key || (Number.isFinite(xVal) && Number.isFinite(yVal) ? xVal + "," + yVal : "sector-" + index));
      return {
        id,
        name: String(value.name || value.sectorName || value.label || (Number.isFinite(xVal) && Number.isFinite(yVal) ? "[" + xVal + ", " + yVal + "]" : "Сектор " + (index + 1))),
        x: Number.isFinite(xVal) ? xVal : null,
        y: Number.isFinite(yVal) ? yVal : null,
        raw: value
      };
    }

    // Eight adjacent cells, plus the next ring out. A short adapter list must
    // not switch the diagonals or the next ring off.
    const SAGE_SECTOR_NEIGHBOR_OFFSETS = [
      [-1, 1], [0, 1], [1, 1],
      [-1, 0],          [1, 0],
      [-1, -1], [0, -1], [1, -1]
    ];
    const SAGE_SECTOR_SPAN = 2;

    function coordinateSector(origin, dx, dy, known) {
      const x = Number(origin.x) + dx;
      const y = Number(origin.y) + dy;
      const match = (known || []).find((sector) => sector && sector.x === x && sector.y === y);
      if (match) return match;
      const ring = Math.max(Math.abs(dx), Math.abs(dy));
      // Real SAGE sector from the Galia map (star, station or empty), IDEA-014.
      const sageTitle = window.BCMSageMapCore ? window.BCMSageMapCore.sectorTitle(x, y) : "[" + x + ", " + y + "]";
      return {
        id: "coord-" + x + "-" + y,
        name: (ring > 1 ? "NEXT · " : "") + sageTitle,
        x: x,
        y: y,
        raw: { coordinateStep: true }
      };
    }

    function withCoordinateRings(current, targets) {
      if (!current || current.x == null || current.y == null) return targets || [];
      const known = Array.isArray(targets) ? targets : [];
      const cells = [];
      for (let dy = SAGE_SECTOR_SPAN; dy >= -SAGE_SECTOR_SPAN; dy -= 1) {
        for (let dx = -SAGE_SECTOR_SPAN; dx <= SAGE_SECTOR_SPAN; dx += 1) {
          if (!dx && !dy) continue;
          cells.push(coordinateSector(current, dx, dy, known));
        }
      }
      cells.sort((a, b) => {
        const ra = Math.max(Math.abs(a.x - current.x), Math.abs(a.y - current.y));
        const rb = Math.max(Math.abs(b.x - current.x), Math.abs(b.y - current.y));
        return ra - rb;
      });
      const extras = [];
      known.forEach((sector) => {
        if (!sector || cells.some((row) => row.id === sector.id)) return;
        if (sector.x == null || sector.y == null ||
          Math.abs(sector.x - current.x) > SAGE_SECTOR_SPAN ||
          Math.abs(sector.y - current.y) > SAGE_SECTOR_SPAN) extras.push(sector);
      });
      return cells.concat(extras);
    }

    function readNavigation() {
      // After a local sector arrival, keep that session's current sector when
      // the player closes and reopens the Warp menu. The global adapter often
      // still points to the original ONI CSS launch point.
      if (state.sectorProgressed && state.nav) return state.nav;
      const galia = window.GALIA_PLAY_STATE || {};
      const nav = window.BCM_SAGE_NAVIGATION || window.GALIA_SAGE_NAVIGATION || galia.sageNavigation || galia.navigation || null;
      if (nav && typeof nav === "object") {
        const currentRaw = nav.currentSector || nav.current || nav.sector || nav.current_sector || null;
        const current = normalizeSector(currentRaw, 0);
        if (current) {
          let list = nav.connectedSectors || nav.neighbors || (currentRaw && (currentRaw.connections || currentRaw.neighbors)) || null;
          if (Array.isArray(nav.sectors) && Array.isArray(nav.connections) && nav.connections.length) {
            const ids = new Set(nav.connections.map((item) => String(typeof item === "object" ? (item.id || item.pubkey || item.publicKey || item.connectionSector || item.connection_sector || item.sector || item.key || "") : item)));
            const matched = nav.sectors.filter((item) => {
              const sector = normalizeSector(item, 0);
              return sector && ids.has(sector.id);
            });
            if (matched.length) list = matched;
            else if (!Array.isArray(list)) list = nav.connections;
          }
          if (!Array.isArray(list)) list = Array.isArray(nav.sectors) ? nav.sectors : (Array.isArray(nav.connections) ? nav.connections : []);
          const targets = [];
          list.forEach((item, index) => {
            const sector = normalizeSector(item, index + 1);
            if (sector && sector.id !== current.id && !targets.some((row) => row.id === sector.id)) targets.push(sector);
          });
          const hasCoords = current.x != null && current.y != null;
          return {
            current,
            targets: withCoordinateRings(current, targets),
            live: true,
            label: String(nav.source || nav.provider || "SAGE NAVIGATION ADAPTER"),
            adapter: nav,
            coordsKnown: hasCoords
          };
        }
      }

      // The prototype starts at the known ONI CSS position on the NEUNO sector grid.
      // Show the eight adjacent cells and the next ring, not only the four cardinals.
      const current = { id: "oni-css-neuno--40-30", name: window.BCMSageMapCore ? window.BCMSageMapCore.sectorTitle(-40, 30) : "ONI · NEUNO", x: -40, y: 30, raw: null };
      return {
        current,
        targets: withCoordinateRings(current, []),
        live: false,
        localPreview: true,
        adapter: null,
        label: "SAGE · КАРТА GALIA · ONI CSS · X -40, Y 30",
        coordsKnown: true
      };
    }

    function navigationAfterArrival(sector) {
      const previous = state.nav || readNavigation();
      const current = normalizeSector(sector, 0) || sector;
      const raw = current && current.raw && typeof current.raw === "object" ? current.raw : {};
      const adapter = previous.adapter || null;
      const isManualTest = !!current && /^manual-test-/.test(String(current.id || ""));
      const isLocalTest = !!current && (/^local-test-/.test(String(current.id || "")) || isManualTest || !current.raw);

      const makeLocalTargets = (origin) => withCoordinateRings(origin, []);

      // A generated preview can continue for interaction testing, but it remains
      // explicitly test-only and never becomes live SAGE navigation.
      if (previous.localPreview || isLocalTest) {
        const sage = typeof window !== "undefined" ? window.BCMSageMapCore : null;
        const titled = sage && current && current.x != null && current.y != null
          ? sage.sectorTitle(Number(current.x), Number(current.y))
          : "";
        return {
          current: titled ? Object.assign({}, current, { name: titled }) : current,
          targets: makeLocalTargets(current),
          live: false,
          localPreview: true,
          adapter: null,
          label: sage
            ? "SAGE · КАРТА GALIA · локальная симуляция"
            : (isManualTest
              ? "LOCAL TEST COORDINATE · NOT A LIVE SAGE SECTOR"
              : (previous.label || "LOCAL TEST · SAGE DATA UNAVAILABLE")),
          coordsKnown: current.x != null && current.y != null
        };
      }

      let list = null;
      const neighborKeys = ["connectedSectors", "connected_sectors", "neighbors", "connections", "connected"];
      for (const key of neighborKeys) {
        if (Array.isArray(raw[key])) {
          list = raw[key];
          break;
        }
      }
      if (!Array.isArray(list) && adapter) {
        const lookup = adapter.getNeighbors || adapter.getNeighborsForSector || adapter.neighborsForSector;
        if (typeof lookup === "function") {
          try {
            const candidate = lookup.call(adapter, current.raw || current);
            if (Array.isArray(candidate)) list = candidate;
          } catch (e) {}
        }
      }

      // Resolve references against a full adapter sector list when available.
      // If no neighbors were supplied for this sector, do not reuse the previous
      // sector's links and do not invent live connections.
      const references = Array.isArray(list) ? list : [];
      const refId = (item) => {
        if (item == null) return "";
        if (typeof item !== "object") return String(item);
        return String(item.id || item.pubkey || item.publicKey || item.address ||
          item.key || item.connectionSector || item.connection_sector ||
          item.connectedSector || item.connected_sector || item.sector || "");
      };
      const ids = new Set(references.map(refId).filter(Boolean));
      const candidates = adapter && Array.isArray(adapter.sectors) && adapter.sectors.length
        ? adapter.sectors
        : references;
      const targets = candidates.map((item, index) => {
        const id = refId(item);
        const known = id && adapter && Array.isArray(adapter.sectors)
          ? adapter.sectors.find((row) => {
              const normalized = normalizeSector(row, 0);
              return normalized && normalized.id === id;
            })
          : null;
        return normalizeSector(known || item, index + 1);
      }).filter((candidate) =>
        candidate &&
        candidate.id !== current.id &&
        (ids.has(candidate.id) || references.some((item) => item === candidate.raw))
      );

      return {
        current,
        targets: withCoordinateRings(current, targets.filter((candidate, index, rows) =>
          rows.findIndex((row) => row.id === candidate.id) === index
        )),
        live: !!previous.live,
        localPreview: false,
        adapter,
        label: previous.label || "SAGE NAVIGATION ADAPTER",
        coordsKnown: current.x != null && current.y != null
      };
    }

    function sectorText(sector) {
      if (!sector) return "—";
      if (sector.x != null && sector.y != null) return sector.name + " · X " + sector.x + " / Y " + sector.y;
      return sector.name + " · " + sector.id;
    }

    function asteroidPlace(sector) {
      const source = sector || null;
      const x = source && source.x != null ? source.x : "—";
      const y = source && source.y != null ? source.y : "—";
      return {
        id: "asteroid",
        label: "ASTEROID · X " + x + " / Y " + y,
        sectorX: source ? source.x : null,
        sectorY: source ? source.y : null
      };
    }

    function clearWarpDestination() {
      state.target = null;
      state.destination = null;
      if (warpBridge) warpBridge.clearDestination();
    }
    function setWarpDestination(sector) {
      state.target = sector || null;
      state.destination = warpBridge ? warpBridge.selectDestination(sector) :
        (sector ? { id: String(sector.id || ""), name: String(sector.name || sector.id || ""),
          x: sector.x == null ? null : Number(sector.x), y: sector.y == null ? null : Number(sector.y) } : null);
      return state.destination;
    }
    function rememberPlace(place, sector) {
      if (warpBridge) return warpBridge.setCurrentLocation(
        place, sector || state.destination || state.target || (state.nav && state.nav.current)
      );
      state.currentLocation = state.place = place && place.id ? place : null;
      const engine = api();
      if (engine && typeof engine.setPlace === "function") engine.setPlace(state.place);
      return state.currentLocation;
    }
    function commitAsteroidArrival(place, sector) {
      // Ревизия 33: мост бросает на пустой локации. Раньше исключение
      // вылетало посреди построения лабиринта: сцена уже создана, а
      // состояние осталось от прошлого перехода.
      const safePlace = place && place.id ? place : {
        id: "asteroid-" + String((sector && (sector.id || sector.name)) || "complex"),
        label: String((sector && (sector.name || sector.id)) || "ASTEROID COMPLEX"),
        sectorX: sector && sector.x != null ? Number(sector.x) : null,
        sectorY: sector && sector.y != null ? Number(sector.y) : null
      };
      try {
        if (warpBridge) return warpBridge.commitArrival(safePlace, sector || state.destination || state.target);
        return rememberPlace(safePlace, sector);
      } catch (error) {
        try { console.error("deep-space-warp: мост не принял локацию —", String((error && error.message) || error)); } catch (e) {}
        return rememberPlace(safePlace, sector);
      }
    }
    function previewWarpDestination(sector) {
      if (!sector) return null;
      if (warpBridge) return warpBridge.previewDestination(sector);
      return { id: String(sector.id || ""), name: String(sector.name || sector.id || ""),
        x: sector.x == null ? null : Number(sector.x), y: sector.y == null ? null : Number(sector.y) };
    }
    window.BCMDeepSpaceWarpPreviewDestination = previewWarpDestination;
    window.BCMDeepSpaceWarpGetRouteState = function () {
      return warpBridge ? warpBridge.snapshot() : {
        destination: state.destination || null, currentLocation: state.currentLocation || null
      };
    };

    // One step in SAGE coordinates. Never offer a jump absent from navigation.
    function nearbyChoices(current, targets) {
      if (current?.x == null || current.y == null) return [];
      const directions = [[0,1,"↑"],[-1,1,"↖"],[-1,0,"←"],[-1,-1,"↙"],
        [1,1,"↗"],[1,0,"→"],[1,-1,"↘"],[0,-1,"↓"]];
      return directions.flatMap(([dx,dy,arrow],slot) => {
        const sector = targets.find(t => t.x != null && t.y != null &&
          t.x - current.x === dx && t.y - current.y === dy);
        if (!sector) return [];
        const name = String(sector.name || "").split(" · ")[0].trim();
        const xy = sector.x + ", " + sector.y;
        const label = name && !name.startsWith("[") ? name + " · " + xy : xy;
        return [{ sector, slot, arrow, label, turn: Math.atan2(-dy, dx) }];
      });
    }
    const near = overlay.querySelector(".bcm-warp-near");
    function listNearby(nodes) {
      if (!near) return;
      near.replaceChildren();
      nearbyChoices(state.nav.current, nodes).forEach(({sector,slot,arrow,label,turn}) => {
        const button = document.createElement("button");
        button.type = "button";
        button.dataset.sectorId = sector.id;
        button.style.gridArea = (slot % 4 + 1) + " / " + (slot < 4 ? 1 : 3);
        // Keep a plain-text direction for unstyled buttons. Paint one rotated shape in game.
        button.textContent = arrow;
        const icon = document.createElement("i");
        icon.style.transform = "rotate(" + turn + "rad)";
        button.appendChild(icon);
        const caption = document.createElement("span");
        caption.textContent = label;
        button.appendChild(caption);
        button.setAttribute("aria-label", sectorText(sector));
        button.setAttribute("aria-pressed", "false");
        button.addEventListener("click", () => selectTarget(sector));
        near.appendChild(button);
      });
    }

    function listSectorTargets() {
      listElement.replaceChildren();
      const nodes = state.nav.targets || [];
      listNearby(nodes);
      nodes.forEach((sector, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "bcm-warp-sector";
        button.dataset.sectorId = sector.id;
        button.innerHTML = '<span class="bcm-warp-sector-dot"></span><span class="bcm-warp-sector-copy"><strong></strong><small></small></span><span class="bcm-warp-sector-arrow">→</span>';
        button.querySelector("strong").textContent = sector.name;
        button.querySelector("small").textContent = sector.x != null && sector.y != null ? "X " + sector.x + " · Y " + sector.y : "Sector key " + sector.id.slice(0, 16);
        button.addEventListener("click", () => selectTarget(sector));
        listElement.appendChild(button);
      });
      if (!nodes.length) {
        const note = document.createElement("p");
        note.className = "bcm-warp-no-sectors";
        note.textContent = "Адаптер не передал соседние секторы. Введите тестовые координаты ниже.";
        listElement.appendChild(note);
      }
    }

    // ==========================================================================
    // БЛОК 03 · МЕНЮ: карта галактики, выбор цели, оверлей
    // метка [block:menu] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function renderSectorGrid() {
      gridElement.replaceChildren();
      if (!state.nav || !state.nav.current || state.nav.current.x == null || state.nav.current.y == null) {
        gridElement.hidden = true;
        return;
      }
      const current = state.nav.current;
      const targets = state.nav.targets || [];
      const localTargets = targets.filter((sector) =>
        sector.x != null && sector.y != null &&
        Math.abs(sector.x - current.x) <= SAGE_SECTOR_SPAN && Math.abs(sector.y - current.y) <= SAGE_SECTOR_SPAN &&
        !(sector.x === current.x && sector.y === current.y)
      );
      if (!state.nav.localPreview && !localTargets.length) {
        gridElement.hidden = true;
        return;
      }
      gridElement.hidden = false;
      const span = SAGE_SECTOR_SPAN;
      const size = span * 2 + 1;
      for (let row = 0; row < size; row += 1) {
        for (let col = 0; col < size; col += 1) {
          const dx = col - span;
          const dy = span - row;
          const x = current.x + dx;
          const y = current.y + dy;
          const ring = Math.max(Math.abs(dx), Math.abs(dy));
          const isCurrent = dx === 0 && dy === 0;
          const target = isCurrent ? null : targets.find((sector) => sector.x === x && sector.y === y);
          const cell = document.createElement(target ? "button" : "div");
          if (target) {
            cell.type = "button";
            cell.dataset.sectorId = target.id;
            cell.addEventListener("click", () => selectTarget(target));
          }
          cell.className = "bcm-warp-grid-cell" +
            (isCurrent ? " is-current" : target ? " is-connected" : " is-unavailable") +
            (target && state.target && target.id === state.target.id ? " is-selected" : "");
          const title = document.createElement("strong");
          title.textContent = isCurrent ? (current.name || "CURRENT SECTOR") : target ? (ring > 1 ? "NEXT" : "WARP →") : "—";
          const sub = document.createElement("small");
          sub.textContent = isCurrent
            ? (current.x != null && current.y != null ? "X " + current.x + " · Y " + current.y + " · CURRENT" : "CURRENT SECTOR")
            : (window.BCMSageMapCore ? window.BCMSageMapCore.sectorTitle(x, y) : "[" + x + ", " + y + "]");
          cell.appendChild(title);
          cell.appendChild(sub);
          gridElement.appendChild(cell);
        }
      }
    }

    // The look of a station sector on the Galia map: the planet with its
    // atmosphere and the CSS station on orbit, plus the system lore.
    // ==========================================================================
    // БЛОК 04 · СЕКТОР: карточка системы, описания и цифры, «что рядом»
    // метка [block:sector] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function buildSystemCard(system) {
      if (!document.getElementById("bcm-warp-system-card-style")) {
        const style = document.createElement("style");
        style.id = "bcm-warp-system-card-style";
        style.textContent =
          ".bcm-warp-system-card{display:flex;gap:12px;align-items:center;margin:0 0 8px;padding:10px;border:1px solid rgba(126,182,255,.35);border-radius:10px;background:rgba(7,11,18,.85)}" +
          ".bcm-warp-system-card .sys-orbit{position:relative;flex:0 0 96px;height:96px}" +
          ".bcm-warp-system-card .sys-planet{position:absolute;inset:14px;border-radius:50%;background-size:cover;background-position:center}" +
          ".bcm-warp-system-card .sys-ring{position:absolute;inset:2px;border:1px dashed rgba(200,220,255,.28);border-radius:50%;animation:bcm-sys-orbit 14s linear infinite}" +
          ".bcm-warp-system-card .sys-station{position:absolute;top:-4px;left:50%;width:9px;height:9px;margin-left:-4px;border-radius:2px;background:#f4fbff;box-shadow:0 0 8px #9fd4ff}" +
          ".bcm-warp-system-card b{display:block;font:700 13px system-ui,sans-serif;color:#f4fbff}" +
          ".bcm-warp-system-card small{display:block;font:600 10px system-ui,sans-serif;letter-spacing:.04em;margin:2px 0 4px}" +
          ".bcm-warp-system-card p{margin:0;font:11px/1.35 system-ui,sans-serif;color:#b9cdda}" +
          "@keyframes bcm-sys-orbit{to{transform:rotate(360deg)}}" +
          "@media (prefers-reduced-motion:reduce){.bcm-warp-system-card .sys-ring{animation:none}}";
        document.head.appendChild(style);
      }
      const card = document.createElement("div");
      card.className = "bcm-warp-system-card";
      const orbit = document.createElement("div");
      orbit.className = "sys-orbit";
      const planet = document.createElement("div");
      planet.className = "sys-planet";
      planet.style.backgroundImage = "url('" + sageAssetUrl(system.texture) + "')";
      planet.style.boxShadow = "inset -14px -10px 22px rgba(0,0,0,.65), 0 0 18px " + system.atmosphere;
      const ring = document.createElement("div");
      ring.className = "sys-ring";
      const station = document.createElement("i");
      station.className = "sys-station";
      station.title = "CSS";
      ring.appendChild(station);
      orbit.append(planet, ring);
      const copy = document.createElement("div");
      const title = document.createElement("b");
      title.textContent = system.name;
      const sub = document.createElement("small");
      sub.textContent = "СТАНЦИЯ · ОРБИТА · " + system.planet;
      sub.style.color = window.BCMSageMapCore ? window.BCMSageMapCore.factionTone(system.faction) : "#9fb6c7";
      const lore = document.createElement("p");
      lore.textContent = system.lore;
      copy.append(title, sub, lore);
      card.append(orbit, copy);
      return card;
    }

    // Plugin asset URL next to the SAGE map script (textures ship in mini-sim/assets/sage).
    function sageAssetUrl(path) {
      const script = document.querySelector('script[src*="sage-map-core.js"]');
      const base = script ? script.src.replace(/js\/sage-map-core\.js.*$/, "") : "";
      return base + String(path || "");
    }

/* Планеты и ориентиры сектора — наш слой меню.
 *
 * Границы по архитектуре владельца (17.11.2026):
 *   • ring / лабиринт астероида — `asteroid-maze-location.js` (чужая механика);
 *   • сам полёт в варпе и маршрут «куда летим / где мы» — `warp-bridge.js`;
 *   • меню, подгрузка экранов локаций, карточка сектора с описанием и цифрами —
 *     `deep-space-warp.js` (этот блок).
 *
 * Поэтому «планета рядом» считается здесь, а не в астероидном модуле: он про
 * кольца и кристаллы, а не про описание сектора.
 *
 * Данные берутся из `BCMSageMapCore` (Galia + лендмарки Mini-Sim), готовность
 * посадки — из `BCMPlanetLanding`, если он подключён на странице. Шорткод мини-сима
 * подключает его вместе с файлами Tower (`bcm_tower_enqueue_assets`), если папка
 * `tower/` есть в плагине; зеркало списка — на случай неполной загрузки без неё.
 */

/* Зеркало `planet-ids.js` (имя → id планеты). Нужно ровно в одном случае:
 * модуля посадки нет на странице (папки `tower/` нет в плагине или файл не
 * загрузился), а карточка сектора всё равно должна честно сказать, можно ли здесь сесть.
 * Совпадение с настоящим модулем проверяет scripts/station-planet-alias-parity.test.mjs
 * (с 07.12.2026; раньше этот комментарий обещал тест, которого не было): каждый
 * псевдоним здесь обязан давать ту же планету, что `BCMPlanetLanding.idFrom`. */
var WARP_NEARBY_LANDING_ALIASES = {
  first: "first", desert: "first", twinsun: "first", akenat: "akenat", oni: "akenat",
  pearce: "pearce", mud: "pearce", earth: "pearce",
  ioki: "ioki", ustur: "ioki", mars: "ioki",
  fable: "fable",
  opus: "opus",
  focus: "opus"
};

function warpNearbyLandingIds() {
  var seen = [];
  Object.keys(WARP_NEARBY_LANDING_ALIASES).forEach(function (alias) {
    var id = WARP_NEARBY_LANDING_ALIASES[alias];
    if (seen.indexOf(id) < 0) seen.push(id);
  });
  return seen;
}

/* Готовность посадки: "in-game" — планета есть в списке посадок (Tower умеет
 * проиграть клип и показать остров), "needs-binding" — планета есть, механики нет. */
function warpNearbyLandingStatus(planetId) {
  var id = String(planetId == null ? "" : planetId).trim().toLowerCase();
  if (!id) return "unknown";
  var resolved = WARP_NEARBY_LANDING_ALIASES[id] || "";
  return resolved ? "in-game" : "needs-binding";
}

/* Планета самого сектора. landmark === true — это лендмарк Mini-Sim (тестовая
 * планета владельца), иначе система Galia, к которой привязана станция. */
function warpPlanetForSector(core, x, y) {
  var cx = Number(x), cy = Number(y);
  if (!core || !isFinite(cx) || !isFinite(cy)) return null;
  var own = null;
  if (typeof core.planetForSector === "function") {
    own = core.planetForSector(cx, cy);
  } else if (typeof core.landmarkAt === "function") {
    var mark = core.landmarkAt(cx, cy);
    own = mark && mark.planet ? { id: mark.planet, name: mark.name, landmark: true } : null;
  }
  if (!own || !own.id) return null;
  return {
    id: String(own.id),
    name: String(own.name || own.id),
    landmark: !!own.landmark,
    planet: String(own.planet || own.id),
    x: cx,
    y: cy,
    landing: warpNearbyLandingStatus(own.planet || own.id)
  };
}

/* «Что рядом»: лендмарки-планеты и станции CSS в пределах jumps прыжков.
 * Прыжок — шахматная клетка по сетке SAGE (max(|dx|,|dy|)), как ходит карта.
 * Возвращает список от ближнего к дальнему; сам сектор в список не попадает. */
function warpNearbySectors(core, x, y, jumps) {
  var cx = Number(x), cy = Number(y);
  if (!core || !isFinite(cx) || !isFinite(cy)) return [];
  var limit = Math.max(1, Math.min(8, Math.trunc(Number(jumps)) || 2));
  var out = [];
  var push = function (node, kind) {
    if (!node) return;
    var nx = Number(node.x), ny = Number(node.y);
    if (!isFinite(nx) || !isFinite(ny)) return;
    var step = Math.max(Math.abs(nx - cx), Math.abs(ny - cy));
    if (!(step > 0) || step > limit) return;
    var planet = String(node.planet || node.id || "");
    out.push({
      id: String(node.id || node.name || (nx + "," + ny)),
      name: String(node.name || node.id || ""),
      kind: kind,
      x: nx,
      y: ny,
      jumps: step,
      planet: planet,
      landing: kind === "planet" ? warpNearbyLandingStatus(planet) : "n/a"
    });
  };
  (core.landmarks || []).forEach(function (mark) { push(mark, mark.story?"story":"planet"); });
  (core.css || []).forEach(function (css) {
    push({ id: css.id || css.faction, name: css.name || css.faction, x: css.x, y: css.y }, "station");
  });
  out.sort(function (a, b) {
    if (a.jumps !== b.jumps) return a.jumps - b.jumps;
    return a.name.localeCompare(b.name);
  });
  return out;
}

/* Одна готовая «карточка» для меню: описание + цифры. Текст собирается здесь,
 * чтобы и игра, и тесты видели один и тот же вид. */
function warpSectorPlanetCard(core, x, y, jumps) {
  var planet = warpPlanetForSector(core, x, y);
  var nearby = warpNearbySectors(core, x, y, jumps);
  var line = function (item) {
    var where = "[" + item.x + ", " + item.y + "]";
    var dist = item.jumps === 1 ? "1 прыжок" : item.jumps + " прыжка";
    var tail = item.kind === "planet"
      ? (item.landing === "in-game" ? "посадка в игре" : "нужна привязка")
      : item.kind === "story" ? "сюжетный маршрут" : "станция";
    return item.name + " · " + where + " · " + dist + " · " + tail;
  };
  return {
    planet: planet,
    nearby: nearby,
    planetLine: planet
      ? planet.name + " · [" + planet.x + ", " + planet.y + "] · " +
        (planet.landmark ? "лендмарк Mini-Sim" : "система Galia") + " · " +
        (planet.landing === "in-game" ? "посадка в игре" : "нужна привязка")
      : "",
    nearbyLines: nearby.map(line)
  };
}
    function renderSectorLocations(sector) {
      if (!galaxyLocalLocations || !galaxyLocalStatus) return;
      // The cells stand below this list. It may grow while the map is open but never shrinks, or the cells
      // would jump from under the mouse on its way to them (BUG-102: the press took the next row).
      const height = Math.max(parseFloat(galaxyLocalLocations.style.minHeight) || 0, galaxyLocalLocations.offsetHeight || 0);
      if (height) galaxyLocalLocations.style.minHeight = height + "px";
      galaxyLocalLocations.replaceChildren();
      const raw = sector && sector.raw && typeof sector.raw === "object" ? sector.raw : {};
      const locationKeys = [
        "gameLocations", "game_locations", "localLocations", "local_locations",
        "locations", "pointsOfInterest", "points_of_interest", "activities", "mechanics"
      ];
      // Some adapters split local POIs, mechanics and activities across separate arrays.
      // Merge every available list instead of silently discarding everything after the first.
      const provided = locationKeys.flatMap((key) => Array.isArray(raw[key]) ? raw[key] : []);
      const seenProvidedLocations = new Set();
      const locations = provided.map((item, index) => {
        if (typeof item === "string") return { id: "location-" + index, name: item, kind: "location", detail: "", status: "adapter" };
        if (!item || typeof item !== "object") return null;
        return {
          id: String(item.id || item.key || "location-" + index),
          name: String(item.name || item.title || item.label || item.type || "Локация"),
          kind: String(item.kind || item.type || item.category || "location").toLowerCase(),
          detail: String(item.description || item.blurb || item.mechanic || item.game || ""),
          status: "adapter"
        };
      }).filter(Boolean).filter((location) => {
        const id = String(location.id || "").trim().toLowerCase();
        const nameKind = String(location.name || "").trim().toLowerCase() + "|" +
          String(location.kind || "").trim().toLowerCase();
        const key = /^location-\d+$/.test(id) ? "name:" + nameKind : "id:" + id;
        if (seenProvidedLocations.has(key)) return false;
        seenProvidedLocations.add(key);
        return true;
      });

      const x = sector && sector.x != null ? Number(sector.x) : NaN;
      const y = sector && sector.y != null ? Number(sector.y) : NaN;
      const id = String((sector && sector.id) || "").toLowerCase();
      const name = String((sector && sector.name) || "").toLowerCase();
      const isOniCss = (x === -40 && y === 30) || id.includes("oni-css") || name.includes("oni css");
      const isMudCss = (x === 0 && y === -39) || id.includes("mud-css") || name.includes("mud css");
      const isUsturCss = (x === 40 && y === 30) || id.includes("ustur-css") || name.includes("ustur css");
      const hasKind = (pattern) => locations.some((item) => pattern.test(item.name + " " + item.kind));
      const addKnownLocation = (location) => {
        if (!locations.some((item) => item.id === location.id || (item.name === location.name && item.kind === location.kind))) {
          locations.push(location);
        }
      };
      // A station sector opens its Galia system: planet, station on orbit, places (IDEA-014).
      const sageSystem = window.BCMSageMapCore && Number.isFinite(x) && Number.isFinite(y)
        ? window.BCMSageMapCore.systemForSector(x, y)
        : null;
      const storyMark=window.BCMSageMapCore?.storyAt?.(x,y);
      if(storyMark){
        const visited=window.BCMSageMapCore.storyDiscoveries()[storyMark.id]===true;
        if (storyMark.id === "sirius-school") addKnownLocation({
          id:"sirius-route",name:"Сириус · путь в школу",kind:"story",
          detail:(visited?"Сектор посещён. ":"Сектор доступен для перелёта. ")+
            "Сядь на площадку с фонариками. Выйди из корабля и пройди через фиолетовую арку к трём урокам.",
          status:"implemented"
        });
        // Keep directions and playable lessons together, ahead of story notes.
        const school = storyMark.locations.find(place => place.id === "sirius-school");
        if (school) {
          const progress = window.BCMSectorSpace?.schoolProgress?.();
          const next = progress ? (progress.replay ? "Повтор" : "Дальше") + " · «" + progress.name + "». " : "";
          addKnownLocation({ ...school, kind: "story",
            name: progress ? school.name + " · пройдено " + progress.completed + "/" + progress.total : school.name,
            detail: next + school.detail });
        }
        storyMark.locations.forEach(location => {
          if (location !== school) addKnownLocation({...location,kind:"story"});
        });
      }
      if (sageSystem) {
        sageSystem.markers.forEach((marker) => addKnownLocation({
          id: marker.id,
          name: marker.name,
          kind: marker.kind === "station" || marker.placement === "orbit" ? "station" : marker.placement === "surface" ? "planet" : marker.kind,
          detail: marker.blurb,
          status: "reference"
        }));
      }
      if (isOniCss) {
        if (!hasKind(/asteroid|астероид/i)) {
          locations.unshift({
            id: "local-asteroid-complex",
            name: "Астероидный комплекс",
            kind: "asteroid",
            detail: "Локальная игровая зона рядом с ONI; существующая механика астероидного прохода.",
            status: "implemented"
          });
        }
        addKnownLocation({ id: "oni-css-station", name: "ONI", kind: "station", detail: "Орбитальная станция и локальный ориентир сектора.", status: "reference" });
        addKnownLocation({ id: "akenat-planet", name: "Akenat", kind: "planet", detail: "Планетарная локация системы ONI; Tower и внутренние механики здесь пока требуют привязки запуска.", status: "planned" });
      } else if (isMudCss) {
        addKnownLocation({ id: "mud-css-station", name: "MUD", kind: "station", detail: "Орбитальная станция системы MUD.", status: "reference" });
        addKnownLocation({ id: "pearce-planet", name: "Pearce", kind: "planet", detail: "Планетарная локация системы MUD; Tower и внутренние механики требуют привязки запуска.", status: "planned" });
      } else if (isUsturCss) {
        addKnownLocation({ id: "ustur-css-station", name: "Ustur", kind: "station", detail: "Орбитальная станция системы Ustur.", status: "reference" });
        addKnownLocation({ id: "ioki-planet", name: "Ioki", kind: "planet", detail: "Планетарная локация системы Ustur; Tower и внутренние механики требуют привязки запуска.", status: "planned" });
      }

      galaxyLocalStatus.textContent = sector
        ? ((sector.x != null && sector.y != null) ? "X " + sector.x + " · Y " + sector.y : "КООРДИНАТЫ НЕ ПЕРЕДАНЫ")
        : "СЕКТОР НЕ ВЫБРАН";

      const kindInfo = (kind) => {
        if (kind==="story") return {icon:"✧",label:"СЮЖЕТ · СКАЗКИ ДЖА"};
        if (/asteroid|rock|астероид/i.test(kind)) return { icon: "◈", label: "АСТЕРОИДЫ" };
        if (/planet|surface|tower|планет/i.test(kind)) return { icon: "◎", label: "ПЛАНЕТА / TOWER" };
        if (/deep.?space|void|внешн/i.test(kind)) return { icon: "✦", label: "DEEP SPACE" };
        if (/station|css|orbit|станц/i.test(kind)) return { icon: "⌖", label: "СТАНЦИЯ / ОРБИТА" };
        return { icon: "•", label: "ЛОКАЦИЯ СЕКТОРА" };
      };
      if (sageSystem) galaxyLocalLocations.appendChild(buildSystemCard(sageSystem));
      // Планета сектора и «что рядом» (номер, прыжки, готовность посадки).
      renderSectorPlanetExtras(x, y);
      if (locations.length) {
        locations.forEach((location) => {
          const info = kindInfo(location.kind);
          const item = document.createElement("div");
          item.className = "bcm-warp-local-location" +
            (location.status === "implemented" ? " is-implemented" : location.status === "planned" ? " is-planned" : "");
          const symbol = document.createElement("strong");
          symbol.className = "bcm-warp-local-icon";
          symbol.textContent = info.icon;
          const copy = document.createElement("span");
          copy.className = "bcm-warp-local-copy";
          const title = document.createElement("b");
          title.textContent = location.name;
          const subtitle = document.createElement("small");
          subtitle.textContent = location.detail || info.label;
          const stateText = document.createElement("em");
          stateText.textContent = location.status === "implemented" ? "В ИГРЕ"
            : location.status === "planned" ? "НУЖНА ПРИВЯЗКА"
              : location.status === "reference" ? "ОРИЕНТИР"
                : "ДАННЫЕ АДАПТЕРА";
          copy.append(title, subtitle);
          item.append(symbol, copy, stateText);
          galaxyLocalLocations.appendChild(item);
        });
      } else {
        const note = document.createElement("p");
        note.className = "bcm-warp-local-empty";
        note.textContent = "Навигационный адаптер не передал дополнительные локальные точки для этого сектора. Астероидные комплексы, планеты / Tower и внешние Deep Space-механики остаются отдельными типами локаций, пока их привязка не задана.";
        galaxyLocalLocations.appendChild(note);
      }
    }

    // Описание сектора с цифрами: планета самого сектора и что рядом.
    // Живёт в варпе, потому что это меню и подгрузка экрана локации, а не
    // механика астероида (та — в asteroid-maze-location.js).
    function renderSectorPlanetExtras(x, y) {
      if (!galaxyLocalLocations) return null;
      const core = window.BCMSageMapCore || null;
      const card = warpSectorPlanetCard(core, x, y, 2);
      state.warpSectorCard = card;
      const phaseId=core?.storyAt?.(x,y)?.id||card.planet?.id;
      const phase=window.BCMPlanetPhases?.read(phaseId);
      if(phase)galaxyLocalLocations.appendChild(warpSectorRow("◇","Фаза мира · "+phase.label,"Фаза "+phase.phase+" · "+(phase.visited?"сектор посещён":"сектор ещё не посещён"),"reference"));
      if (card.planetLine) {
        galaxyLocalLocations.appendChild(warpSectorRow("\u25c9", card.planet.name,
          card.planetLine, card.planet.landing === "in-game" ? "in-game" : "planned"));
      }
      card.nearbyLines.forEach((line, index) => {
        const item = card.nearby[index];
        galaxyLocalLocations.appendChild(warpSectorRow(
          item.kind === "story" ? "✧" : item.kind === "planet" ? "\u25c9" : "\u2316", item.name, line,
          item.landing === "in-game" ? "in-game" : "reference"));
      });
      return card;
    }

    function warpSectorRow(icon, title, detail, status) {
      const item = document.createElement("div");
      item.className = "bcm-warp-local-location is-nearby" +
        (status === "in-game" ? " is-implemented" : status === "planned" ? " is-planned" : "");
      const symbol = document.createElement("strong");
      symbol.className = "bcm-warp-local-icon";
      symbol.textContent = icon;
      const copy = document.createElement("span");
      copy.className = "bcm-warp-local-copy";
      const name = document.createElement("b");
      name.textContent = title;
      const note = document.createElement("small");
      note.textContent = detail;
      const stateText = document.createElement("em");
      stateText.textContent = status === "in-game" ? "В ИГРЕ"
        : status === "planned" ? "НУЖНА ПРИВЯЗКА" : "ОРИЕНТИР";
      copy.append(name, note);
      item.append(symbol, copy, stateText);
      return item;
    }

    function renderGalaxyMap() {
      if (!galaxyMap || !galaxyMapCtx) return;
      const rect = galaxyMap.getBoundingClientRect();
      const w = Math.max(240, Math.floor(rect.width || 760));
      const h = Math.max(150, Math.floor(rect.height || 380));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      if (galaxyMap.width !== Math.round(w * dpr) || galaxyMap.height !== Math.round(h * dpr)) {
        galaxyMap.width = Math.round(w * dpr);
        galaxyMap.height = Math.round(h * dpr);
      }
      const g = galaxyMapCtx;
      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, w, h);
      g.fillStyle = "#070b12";
      g.fillRect(0, 0, w, h);

      const nav = state.nav;
      const current = nav && nav.current;
      const targets = nav && Array.isArray(nav.targets) ? nav.targets : [];
      const adapterSectors = nav && nav.adapter && Array.isArray(nav.adapter.sectors) ? nav.adapter.sectors : [];
      const zoom = galaxyMapZoom;
      // Overview is centered on SAGE (0,0). Zoom recenters on current sector,
      // making adjacent coordinates readable and selectable without false geography.
      const centerX = zoom > 1 && current && current.x != null && Number.isFinite(Number(current.x)) ? Number(current.x) : 0;
      const centerY = zoom > 1 && current && current.y != null && Number.isFinite(Number(current.y)) ? Number(current.y) : 0;
      const side = Math.max(100, Math.min(w - 28, h - 34));
      const left = (w - side) / 2;
      const top = (h - side) / 2;
      const scale = side / 100;
      // On short screens the side buttons already name the immediate neighbours.
      const compact = zoom >= 4 && galaxyMap.previousElementSibling?.offsetWidth > 0;
      const inCluster = p => compact && Math.abs(p.x - w / 2) < 3 * scale * zoom &&
        Math.abs(p.y - h / 2) < 3 * scale * zoom;
      const toPoint = (x, y) => ({
        x: left + side / 2 + (Number(x) - centerX) * scale * zoom,
        y: top + side / 2 - (Number(y) - centerY) * scale * zoom
      });
      galaxyCell = (px, py) => (px < left || py < top || px > left + side || py > top + side ? null : { x: Math.round(centerX + (px - left - side / 2) / (scale * zoom)), y: Math.round(centerY - (py - top - side / 2) / (scale * zoom)) });
      galaxyCell.point = toPoint;
      g.fillStyle = "rgba(18,31,45,0.92)";
      g.fillRect(left, top, side, side);
      g.strokeStyle = "rgba(176,199,217,0.52)";
      g.lineWidth = 1;
      g.strokeRect(left + 0.5, top + 0.5, side - 1, side - 1);

      // Clip content to the map viewport. Zoom changes the camera, not SAGE data.
      g.save();
      g.beginPath();
      g.rect(left + 1, top + 1, side - 2, side - 2);
      g.clip();
      const halfSpan = 50 / zoom;
      const gridStep = zoom >= 4 ? 1 : zoom >= 2 ? 5 : 10;
      const minGridX = Math.max(-50, Math.ceil((centerX - halfSpan) / gridStep) * gridStep);
      const maxGridX = Math.min(50, Math.floor((centerX + halfSpan) / gridStep) * gridStep);
      const minGridY = Math.max(-50, Math.ceil((centerY - halfSpan) / gridStep) * gridStep);
      const maxGridY = Math.min(50, Math.floor((centerY + halfSpan) / gridStep) * gridStep);
      g.strokeStyle = "rgba(119,156,184,0.20)";
      g.lineWidth = 1;
      for (let x = minGridX; x <= maxGridX; x += gridStep) {
        const a = toPoint(x, centerY - halfSpan);
        const b = toPoint(x, centerY + halfSpan);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      for (let y = minGridY; y <= maxGridY; y += gridStep) {
        const a = toPoint(centerX - halfSpan, y);
        const b = toPoint(centerX + halfSpan, y);
        g.beginPath(); g.moveTo(a.x, a.y); g.lineTo(b.x, b.y); g.stroke();
      }
      const origin = toPoint(0, 0);
      g.strokeStyle = "rgba(196,163,90,0.55)";
      g.beginPath(); g.moveTo(origin.x - 5, origin.y); g.lineTo(origin.x + 5, origin.y);
      g.moveTo(origin.x, origin.y - 5); g.lineTo(origin.x, origin.y + 5); g.stroke();

      const sectorByCoord = new Set();
      let knownSectorCount = 0;
      adapterSectors.forEach((item, index) => {
        const sector = normalizeSector(item, index);
        if (!sector || sector.x == null || sector.y == null) return;
        const x = Number(sector.x), y = Number(sector.y);
        if (!Number.isFinite(x) || !Number.isFinite(y) || x < -50 || x > 50 || y < -50 || y > 50) return;
        const key = x + "," + y;
        if (sectorByCoord.has(key)) return;
        sectorByCoord.add(key);
        knownSectorCount += 1;
      });
      if (knownSectorCount) {
        adapterSectors.forEach((item, index) => {
          const sector = normalizeSector(item, index);
          if (!sector || sector.x == null || sector.y == null) return;
          const x = Number(sector.x), y = Number(sector.y);
          if (!Number.isFinite(x) || !Number.isFinite(y) || x < -50 || x > 50 || y < -50 || y > 50) return;
          const p = toPoint(x, y);
          g.fillStyle = "rgba(111,149,179,0.50)";
          g.fillRect(p.x - 1, p.y - 1, 2, 2);
        });
      }
      // Keep known star locations as orientation landmarks even with live
      // sector coordinates; the two data layers are separate on the map.
      const sageCore = window.BCMSageMapCore || null;
      if (sageCore && sageCore.stars.length) {
        // Galia palette: colour by spectral kind, radius by star size, names when zoomed in.
        sageCore.stars.forEach((star) => {
          const p = toPoint(star.x, star.y);
          g.fillStyle = sageCore.starColor(star);
          g.globalAlpha = 0.9;
          g.beginPath(); g.arc(p.x, p.y, sageCore.starRadius(star, zoom), 0, Math.PI * 2); g.fill();
          g.globalAlpha = 1;
          // Owner 24.11.2026: the Star Atlas lore sectors are named on the map at every zoom
          // (galia-lore.js); a station keeps its own label below.
          const lore = typeof sageCore.loreAt === "function" && !sageCore.cssAt(star.x, star.y)
            ? sageCore.loreAt(star.x, star.y) : null;
          if (inCluster(p)) return;
          if (lore) {
            g.fillStyle = lore.faction ? sageCore.factionTone(lore.faction) : "rgba(210,232,240,0.9)";
            g.font = (zoom >= 4 ? "600 9px" : "600 8px") + " system-ui,sans-serif";
            g.textAlign = star.x > 25 ? "right" : "left"; g.textBaseline = "middle";
            g.fillText(zoom >= 4 ? lore.name + " · " + (lore.place || lore.code) : lore.name,
              p.x + (star.x > 25 ? -5 : 5), p.y);
          } else if (zoom >= 4) {
            g.fillStyle = "rgba(230,226,214,0.78)"; g.font = "8px system-ui,sans-serif";
            g.textAlign = "left"; g.textBaseline = "middle";
            g.fillText(star.name, p.x + 5, p.y);
          }
        });
      } else {
        SAGE_STAR_REFERENCE_POINTS.forEach(([x, y]) => {
          const p = toPoint(x, y);
          g.fillStyle = "rgba(230,193,120,0.72)";
          g.beginPath(); g.arc(p.x, p.y, zoom >= 4 ? 2.2 : 1.8, 0, Math.PI * 2); g.fill();
        });
      }

      const cssPoints = sageCore && sageCore.css.length
        ? sageCore.css.map((css) => ({ id: css.id + "-css", name: css.faction, x: css.x, y: css.y, color: sageCore.factionTone(css.faction) }))
        : SAGE_CSS_REFERENCE_POINTS;
      cssPoints.forEach((css) => {
        const p = toPoint(css.x, css.y);
        g.beginPath(); g.arc(p.x, p.y, zoom >= 4 ? 4.8 : 4.2, 0, Math.PI * 2);
        g.fillStyle = css.color; g.fill();
        g.strokeStyle = "#f3f6f9"; g.lineWidth = 1; g.stroke();
        g.fillStyle = css.color; g.font = "600 9px system-ui,sans-serif";
        g.textAlign = css.x > 25 ? "right" : "left"; g.textBaseline = "bottom";
        if (!inCluster(p) && !(zoom > 1 && current && css.x === Number(current.x) && css.y === Number(current.y))) {
          g.fillText(css.name, p.x + (css.x > 25 ? -6 : 6), p.y - 5);
        }
      });

      // Mini-Sim landmarks (planet Fable): a small diamond, named when zoomed in.
      if (sageCore && sageCore.landmarks) {
        sageCore.landmarks.forEach((mark) => {
          const p = toPoint(mark.x, mark.y);
          const r = zoom >= 4 ? 4.2 : 3.2;
          g.beginPath(); g.moveTo(p.x, p.y - r); g.lineTo(p.x + r, p.y); g.lineTo(p.x, p.y + r); g.lineTo(p.x - r, p.y); g.closePath();
          g.fillStyle = mark.color || "#b48cff"; g.fill();
          g.strokeStyle = "#f3f6f9"; g.lineWidth = 0.8; g.stroke();
          if (!inCluster(p) && (zoom >= 4 || mark.story)) {
            g.font = "600 9px system-ui,sans-serif"; g.textAlign = "left"; g.textBaseline = "top";
            g.fillText(String(mark.name).split(" · ")[0], p.x + 6, p.y + 3);
          }
        });
      }

      galaxyMapPoints = [];
      if (mapBrowse) {
        const visit = (sector, x, y) => {
          const p = toPoint(x, y);
          galaxyMapPoints.push({ sector, x: p.x, y: p.y });
        };
        if (sageCore && sageCore.stars.length) {
          sageCore.stars.forEach((star) => visit({
            id: "star-" + star.x + "-" + star.y, name: star.name, x: star.x, y: star.y, raw: null
          }, star.x, star.y));
          sageCore.css.forEach((css) => visit({
            id: css.id + "-css", name: css.faction, x: css.x, y: css.y, raw: null
          }, css.x, css.y));
          (sageCore.landmarks || []).forEach((mark) => visit({
            id: mark.id, name: mark.name, x: mark.x, y: mark.y, raw: null
          }, mark.x, mark.y));
        } else {
          SAGE_STAR_REFERENCE_POINTS.forEach(([x, y]) => visit({
            id: "star-" + x + "-" + y, name: x + "," + y, x, y, raw: null
          }, x, y));
          SAGE_CSS_REFERENCE_POINTS.forEach((css) => visit(css, css.x, css.y));
        }
      }
      galaxyCurrentPoint = null;
      const hasPoint = (node) => node && node.x != null && node.y != null &&
        Number.isFinite(Number(node.x)) && Number.isFinite(Number(node.y)) &&
        Number(node.x) >= -50 && Number(node.x) <= 50 && Number(node.y) >= -50 && Number(node.y) <= 50;
      if (current && hasPoint(current)) {
        const p = toPoint(current.x, current.y);
        galaxyCurrentPoint = p;
        g.strokeStyle = "rgba(111,176,211,0.55)";
        g.lineWidth = 1.1;
        targets.filter(hasPoint).forEach((target) => {
          const q = toPoint(target.x, target.y);
          g.beginPath(); g.moveTo(p.x, p.y); g.lineTo(q.x, q.y); g.stroke();
        });
      }
      targets.forEach((target) => {
        if (!hasPoint(target)) return;
        const p = toPoint(target.x, target.y);
        const selected = !!(state.target && state.target.id === target.id);
        if (selected && galaxyCurrentPoint) {
          g.strokeStyle = "#56f0d0"; g.lineWidth = 2.5;
          g.beginPath(); g.moveTo(galaxyCurrentPoint.x, galaxyCurrentPoint.y); g.lineTo(p.x, p.y); g.stroke();
          const angle = Math.atan2(p.y - galaxyCurrentPoint.y, p.x - galaxyCurrentPoint.x);
          g.beginPath();
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - Math.cos(angle - 0.48) * 7, p.y - Math.sin(angle - 0.48) * 7);
          g.moveTo(p.x, p.y);
          g.lineTo(p.x - Math.cos(angle + 0.48) * 7, p.y - Math.sin(angle + 0.48) * 7);
          g.stroke();
        }
        g.beginPath(); g.arc(p.x, p.y, selected ? 5.5 : 4, 0, Math.PI * 2);
        g.fillStyle = selected ? "#56f0d0" : "#8bb8d0"; g.fill();
        g.strokeStyle = selected ? "#e1fff8" : "#b7d5e5"; g.lineWidth = 1; g.stroke();
        galaxyMapPoints.push({ sector: target, x: p.x, y: p.y });
      });
      if (galaxyCurrentPoint) {
        // Keep CURRENT visible above adjacent target markers in overview mode.
        g.beginPath(); g.arc(galaxyCurrentPoint.x, galaxyCurrentPoint.y, zoom >= 4 ? 5.4 : 6.2, 0, Math.PI * 2);
        g.fillStyle = "#f4fbff"; g.fill();
        g.strokeStyle = "#56f0d0"; g.lineWidth = 2; g.stroke();
        g.fillStyle = "#f4fbff"; g.font = "700 9px system-ui,sans-serif";
        g.textAlign = galaxyCurrentPoint.x > left + side * 0.72 ? "right" : "left";
        g.textBaseline = "top";
        if (compact) {
          g.textAlign = "center";
          g.fillText("◉  " + centerX + ", " + centerY, w / 2, h / 2 + 3 * scale * zoom + 2);
        } else g.fillText("YOU · " + String(current.name || current.id || "CURRENT").slice(0, 20),
          galaxyCurrentPoint.x + (galaxyCurrentPoint.x > left + side * 0.72 ? -7 : 7), galaxyCurrentPoint.y + 7);
      }
      g.restore();

      if (galaxyMapZoomLevel) galaxyMapZoomLevel.textContent = zoom === 1 ? "ОБЗОР 1×" : "ОКРЕСТНОСТЬ " + zoom + "×";
      if (galaxyMapZoomOut) galaxyMapZoomOut.disabled = zoom === GALAXY_MAP_ZOOM_LEVELS[0];
      if (galaxyMapZoomIn) galaxyMapZoomIn.disabled = zoom === GALAXY_MAP_ZOOM_LEVELS[GALAXY_MAP_ZOOM_LEVELS.length - 1];
      g.fillStyle = "rgba(190,211,225,0.9)";
      g.font = "9px ui-monospace,Consolas,monospace";
      g.textAlign = "left"; g.textBaseline = "top";
      g.fillText(zoom === 1 ? "SAGE XY · −50 … +50" : "SAGE XY · " + zoom + "× · CENTER " + centerX + "," + centerY, 8, 8);
      const statusText = knownSectorCount
        ? knownSectorCount.toLocaleString() + " СЕКТОРОВ В АДАПТЕРЕ"
        : "ПОЛНЫЕ ТОЧКИ СЕКТОРОВ НЕ ДОСТУПНЫ · ЗВЁЗДЫ И ФРАКЦИИ — ОРИЕНТИРЫ";
      if (galaxyMapStatus) {
        galaxyMapStatus.textContent = nav && nav.live
          ? statusText
          : (window.BCMSageMapCore
            ? "SAGE · КАРТА GALIA · " + window.BCMSageMapCore.stars.length + " ЗВЁЗД · " + window.BCMSageMapCore.css.length + " CSS"
            : "SAGE · КООРДИНАТЫ −50…50");
      }
      renderSectorLocations(state.target || current);
    }

    function setGalaxyMapZoom(direction) {
      const index = GALAXY_MAP_ZOOM_LEVELS.indexOf(galaxyMapZoom);
      const nextIndex = direction === "reset" ? 0 : Math.max(0, Math.min(
        GALAXY_MAP_ZOOM_LEVELS.length - 1,
        index + (direction === "in" ? 1 : -1)
      ));
      galaxyMapZoom = GALAXY_MAP_ZOOM_LEVELS[nextIndex];
      renderGalaxyMap();
    }
    galaxyMapZoomOut?.addEventListener("click", () => setGalaxyMapZoom("out"));
    galaxyMapZoomReset?.addEventListener("click", () => setGalaxyMapZoom("reset"));
    galaxyMapZoomIn?.addEventListener("click", () => setGalaxyMapZoom("in"));

    galaxyMap?.addEventListener("click", (event) => {
      const rect = galaxyMap.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      let nearest = null, best = Infinity;
      galaxyMapPoints.forEach((p) => {
        const d = Math.hypot(p.x - x, p.y - y);
        if (d < best) { best = d; nearest = p; }
      });
      const currentDistance = galaxyCurrentPoint
        ? Math.hypot(galaxyCurrentPoint.x - x, galaxyCurrentPoint.y - y)
        : Infinity;
      // Adjacent dots overlap at overview scale. Zoom in or use the sector list
      // rather than accidentally selecting a hidden neighbor under CURRENT.
      // CURRENT has no Warp destination. Give it its own nearest-point region
      // even when the small landscape map puts a neighbour within 15 px.
      const targetCanBePicked = mapBrowse || (best < currentDistance && (galaxyMapZoom >= 4 || currentDistance > 9));
      const reach = mapBrowse ? 22 : 15;
      if (nearest && best <= reach && targetCanBePicked) {
        if (mapBrowse) enterSectorFromMap(nearest.sector);
        else selectTarget(nearest.sector);
      } else {
        const free = !mapBrowse && currentDistance > 6 && state.nav ? freeCellAt(x, y) : null;
        if (free) chooseFree(free); else galaxyMap.focus({ preventScroll: true });
      }
    });
    let previewedSectorId = "";
    const releaseSectorLocationsHeight = () => { if (galaxyLocalLocations) galaxyLocalLocations.style.minHeight = ""; };
    window.addEventListener("resize", releaseSectorLocationsHeight);
    function previewMenuDestination(sector) {
      const preview = previewWarpDestination(sector);
      if (!preview || previewedSectorId === preview.id) return;
      previewedSectorId = preview.id;
      renderSectorLocations(sector);
    }
    function clearMenuDestinationPreview() {
      if (!previewedSectorId) return;
      previewedSectorId = "";
      renderSectorLocations(state.target || (state.nav && state.nav.current));
    }
    galaxyMap?.addEventListener("pointermove", (event) => {
      const rect = galaxyMap.getBoundingClientRect();
      const x = event.clientX - rect.left, y = event.clientY - rect.top;
      let nearest = null, best = Infinity;
      galaxyMapPoints.forEach((point) => {
        const distance = Math.hypot(point.x - x, point.y - y);
        if (distance < best) { best = distance; nearest = point; }
      });
      if (nearest && best <= 15) previewMenuDestination(nearest.sector);
      else if (previewedSectorId) clearMenuDestinationPreview();
    });
    galaxyMap?.addEventListener("pointerleave", clearMenuDestinationPreview);
    listElement?.addEventListener("pointerover", (event) => {
      const button = event.target && event.target.closest ? event.target.closest(".bcm-warp-sector") : null;
      if (!button) return;
      const sector = (state.nav && state.nav.targets || []).find((item) => item.id === button.dataset.sectorId);
      if (sector) previewMenuDestination(sector);
    });
    listElement?.addEventListener("pointerleave", clearMenuDestinationPreview);

    // The sector card above the cells changes height with a preview, so a cell can leave from under the
    // mouse between press and release. The click then goes to their common parent: a press that has not
    // moved counts for the cell it began on.
    let pressedSector = null;
    mapView.addEventListener("pointerdown", (event) => {
      const cell = event.button || !event.target.closest ? null : event.target.closest("button[data-sector-id]");
      pressedSector = cell ? { id: cell.dataset.sectorId, x: event.clientX, y: event.clientY } : null;
    }, true);
    mapView.addEventListener("click", (event) => {
      const pressed = pressedSector;
      pressedSector = null;
      if (!pressed || !event.detail || event.target.closest("button,input,a,canvas")) return;
      if (Math.hypot(event.clientX - pressed.x, event.clientY - pressed.y) > 10) return;
      const sector = (state.nav && state.nav.targets || []).find((item) => item.id === pressed.id);
      if (sector) selectTarget(sector);
    }, true);

    // The wheel over the map zooms it. At the last step the page scrolls on, so the list stays reachable.
    galaxyMap?.addEventListener("wheel", (event) => {
      if (event.ctrlKey || !event.deltaY) return;
      const last = event.deltaY < 0 ? GALAXY_MAP_ZOOM_LEVELS.length - 1 : 0;
      if (GALAXY_MAP_ZOOM_LEVELS.indexOf(galaxyMapZoom) === last) return;
      event.preventDefault();
      if (event.timeStamp - galaxyWheelAt < 120) return;
      galaxyWheelAt = event.timeStamp;
      setGalaxyMapZoom(event.deltaY < 0 ? "in" : "out");
    }, { passive: false });

    // Enter / Space: with a sector already chosen, the same key on the map or on that sector starts the jump.
    function launchFromKey(active) {
      if (!state.target) return false;
      const onChosen = active === galaxyMap || active === overlay || active === document.body ||
        !!(active && active.dataset && active.dataset.sectorId && active.dataset.sectorId === state.target.id);
      if (!onChosen) return false;
      if (startButton.disabled) selectedElement.textContent = (window.BCMDialogue?.language === "en" ? "NOT ENOUGH WARP CHARGE · " : "НЕ ХВАТАЕТ ЗАРЯДА WARP · ") + sectorText(state.target) + " · " + warpFuelNote(state.target);
      else startButton.click();
      return true;
    }
    const MAP_KEY_STEPS = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
      KeyW: [0, 1], KeyS: [0, -1], KeyA: [-1, 0], KeyD: [1, 0] };

    /* Owner 30.12.2026: "a cheat warp into any sector, just choose on the map; and the main sectors are ready, add them as separate panels
       for now, here in the menu of warps". No charge and no tunnel: the ship is there at once. A press on any cell of the map chooses it;
       START WARP goes to the same place the usual way. */
    const READY_SECTORS = [
      [-9, 24, "🎄 Девочка и Новый год", "Free Harbors · сказка, поезд", "🎄 The girl and the New Year", "Free Harbors · the tale, the train", "is-feast"],
      [-36, 30, "☀ Планета трёх солнц", "живой мир: река, луг, храм", "☀ The planet of three suns", "a living world: river, meadow, temple", "is-feast"],
      [-40, 30, "Старт · ONI", "станция, посадка на Akenat", "Start · ONI", "station, landing on Akenat"],
      [-39, 34, "Сириус", "школа магов, дети", "Sirius", "school of magicians, children"],
      [-39, 31, "Fable", "планета Dr Fable", "Fable", "the planet of Dr Fable"],
      [-40, 31, "Twinsun", "пустынный остров", "Twinsun", "the desert island"],
      [-41, 30, "Opus", "планета фокуса", "Opus", "the planet of focus"],
      [-39, 29, "Орбис", "планета-шар, облететь", "Orbis", "a whole globe to fly over"],
      [0, 0, "Бой фракций", "центр карты", "Battle of the factions", "the centre of the map"],
      [0, -39, "MUD", "станция людей", "MUD", "the station of the humans"],
      [40, 30, "Ustur", "станция роботов, Ioki", "Ustur", "the station of the robots, Ioki"]
    ];
    const freeSector = (x, y) => ({ id: "free-" + x + "-" + y, name: (window.BCMSageMapCore?.sectorTitle?.(x, y) || "[" + x + ", " + y + "]").replace(/ \[-?\d+, -?\d+\]/, ""), x, y, raw: null });
    function cheatWarp(sector) {
      if (!sector || state.mode !== "map" || sector.x == null || sector.y == null) return false;
      window.BCMDeepSpaceWarpForceArrival(sector);
      return true;
    }
    function renderReadySectors() {
      if (!readyElement || typeof readyElement.replaceChildren !== "function") return;
      const en = window.BCMDialogue?.language === "en", here = state.nav && state.nav.current, title = document.createElement("strong"), grid = document.createElement("div");
      title.textContent = en ? "READY SECTORS · JUMP AT ONCE" : "ГОТОВЫЕ СЕКТОРА · ПРЫЖОК СРАЗУ"; grid.className = "bcm-warp-ready-grid";
      const add = (x, y, name, note, extra) => { const b = document.createElement("button"), n = document.createElement("b"), s = document.createElement("small"); b.type = "button"; b.dataset.warpReady = x + "," + y; if (extra) b.className = extra; n.textContent = name; s.textContent = note; b.append(n, s); b.disabled = !!here && Number(here.x) === x && Number(here.y) === y; b.addEventListener("click", () => cheatWarp(freeSector(x, y))); grid.append(b); };
      for (const [x, y, ru, ruNote, eng, engNote, extra] of READY_SECTORS) add(x, y, en ? eng : ru, en ? engNote : ruNote, extra);
      const more = document.createElement("details"), sum = document.createElement("summary"), rest = grid.cloneNode(false); sum.textContent = en ? "More skies and stations" : "Ещё сектора: небо и станции"; more.append(sum, rest);
      for (const lore of window.BCMGaliaLore?.sectors || []) if (!READY_SECTORS.some(([x, y]) => x === lore.x && y === lore.y)) { const main = grid.childElementCount; add(lore.x, lore.y, lore.name, "X " + lore.x + " · Y " + lore.y); rest.append(grid.children[main]); }
      readyElement.replaceChildren(title, grid, ...(rest.childElementCount ? [more] : []));
      if (cheatButton) cheatButton.textContent = en ? "⚡ JUMP NOW" : "⚡ ПРЫГНУТЬ СРАЗУ";
    }
    cheatButton?.addEventListener("click", () => cheatWarp(state.target));
    // The words of the Panda must not lie over the panels: the first press or turn of the wheel in the menu takes them away.
    for (const kind of ["pointerdown", "wheel"]) mapView.addEventListener(kind, () => { if (state.mode === "map") window.BCMDialogue?.hideControlsFor?.("warp"); }, { passive: true });
    /** Any cell of the map: a named place beside the finger is taken before the empty one under it. */
    function freeCellAt(px, py) {
      const at = galaxyCell && galaxyCell(px, py), core = window.BCMSageMapCore; if (!at) return null;
      const places = [...(core?.landmarks || []), ...(core?.css || []), ...(window.BCMGaliaLore?.sectors || []), ...(core?.stars || [])]; let cell = null, best = 9;
      for (const p of places) { const q = galaxyCell.point(p.x, p.y), d = Math.hypot(q.x - px, q.y - py); if (d < best) { best = d; cell = p; } }
      const x = cell ? Number(cell.x) : at.x, y = cell ? Number(cell.y) : at.y, here = state.nav && state.nav.current; if (Math.abs(x) > 50 || Math.abs(y) > 50 || here && Number(here.x) === x && Number(here.y) === y) return null; return freeSector(x, y);
    }
    function chooseFree(sector) {
      // One free cell at a time, or the list would fill with them.
      state.nav.targets = state.nav.targets.filter((item) => !/^free-/.test(item.id)); const known = state.nav.targets.find((item) => Number(item.x) === sector.x && Number(item.y) === sector.y); if (!known) state.nav.targets.push(sector);
      listSectorTargets(); renderSectorGrid(); selectTarget(known || sector);
    }

    function selectTarget(sector) {
      setWarpDestination(sector);
      previewedSectorId = "";
      listElement.querySelectorAll(".bcm-warp-sector").forEach((button) => {
        button.classList.toggle("is-selected", button.dataset.sectorId === sector.id);
      });
      gridElement.querySelectorAll(".bcm-warp-grid-cell[data-sector-id]").forEach((button) => {
        button.classList.toggle("is-selected", button.dataset.sectorId === sector.id);
      });
      near?.querySelectorAll("button").forEach(button =>
        button.setAttribute("aria-pressed", String(button.dataset.sectorId === sector.id)));
      refreshLaunch(sector);
      renderGalaxyMap();
    }

    // BUG-039 / BUG-025: the gamepad picks a sector on the map, not a button in the list. The stick
    // points north/south/west/east (map y grows up); the nearest sector that way from the current pick
    // (or from where the ship stands) becomes the destination, lit in the list and kept on screen.
    function padStepTarget(dx, dy) {
      const targets = (state.nav && state.nav.targets || []).filter((sector) => sector.x != null && sector.y != null);
      const here = state.nav && state.nav.current;
      const from = (state.target && state.target.x != null && state.target.y != null) ? state.target : here;
      if (!from || from.x == null || from.y == null || (!dx && !dy)) return null;
      const len = Math.hypot(dx, dy);
      const ux = dx / len, uy = dy / len;
      let best = null, bestScore = Infinity;
      for (const sector of targets) {
        if (here && sector.x === here.x && sector.y === here.y) continue;
        const vx = Number(sector.x) - Number(from.x), vy = Number(sector.y) - Number(from.y);
        const along = vx * ux + vy * uy;
        if (along <= 0.01) continue;
        const across = Math.abs(vx * uy - vy * ux);
        if (across > along * 1.5) continue;
        const score = along + across * 2;
        if (score < bestScore) { bestScore = score; best = sector; }
      }
      if (!best) return null;
      selectTarget(best);
      mapView.querySelectorAll(".bcm-gamepad-focused").forEach((node) => node.classList.remove("bcm-gamepad-focused"));
      // Stay on the chart when the selected destination already has a visible
      // shortcut. A second-ring sector still needs the full grid below.
      const shortcut = near?.offsetParent && Array.from(near.children).find(node =>
        node.dataset.sectorId === best.id && node.offsetWidth > 0);
      if (shortcut) {
        shortcut.classList.add("bcm-gamepad-focused");
        shortcut.focus({ preventScroll: true });
        mapView.scrollTop = 0;
        return best.id;
      }
      // BUG-111 folded the grid. Directional navigation must reveal its selection.
      const details = listElement.closest?.("details.bcm-warp-more");
      if (details) details.open = true;
      const button = listElement.querySelector('.bcm-warp-sector[data-sector-id="' + CSS.escape(best.id) + '"]');
      if (button) {
        button.classList.add("bcm-gamepad-focused");
        try { button.focus({ preventScroll: true }); } catch (e) { button.focus(); }
      }
      const cell = gridElement.hidden ? null : gridElement.querySelector('.bcm-warp-grid-cell[data-sector-id="' + CSS.escape(best.id) + '"]');
      const shown = cell && cell.getBoundingClientRect().width > 0 ? cell : button;
      if (shown && shown.scrollIntoView) shown.scrollIntoView({ block: "nearest" });
      return best.id;
    }
    window.BCMDeepSpaceWarpPadStep = (dx, dy) => (overlay.hidden || state.mode !== "map" ? null : padStepTarget(Number(dx) || 0, Number(dy) || 0));

    // Reset only on entry. Selecting or previewing a sector must not move a reader.
    function resetMapScroll() {
      mapView.scrollTop = 0;
      const card = overlay.querySelector(".bcm-warp-card");
      if (card) card.scrollTop = 0;
    }

    function focusInitialMapChoice() {
      const first = listElement.querySelector(".bcm-warp-sector") || manualForm.elements.x || closeButton;
      if (first && typeof first.focus === "function") first.focus({ preventScroll: true });
      else overlay.focus({ preventScroll: true });
    }

    // ==========================================================================
    // МОСТ ПЕРЕД УРОВНЕМ (ревизия 35): топливо и загрузка следующей локации
    // ==========================================================================
    // Топливо — единственное условие работы моста. Одна заправка = несколько
    // переходов; дом (ONI CSS) заправляет бак полностью.
    const WARP_FUEL = { max: 100, base: 10, perCell: 3, minLaunch: 4 };
    function warpFuelNow() {
      const value = Number(state.fuel);
      if (!isFinite(value)) return WARP_FUEL.max;
      return Math.max(0, Math.min(WARP_FUEL.max, Math.round(value)));
    }
    function warpFuelDistance(sector) {
      const from = state.nav && state.nav.current ? state.nav.current : null;
      if (!sector || !from) return 1;
      const dx = Number(sector.x) - Number(from.x);
      const dy = Number(sector.y) - Number(from.y);
      if (!isFinite(dx) || !isFinite(dy)) return 1;
      return Math.max(1, Math.max(Math.abs(dx), Math.abs(dy)));
    }
    function warpFuelCost(sector) {
      const cells = warpFuelDistance(sector);
      const cost = WARP_FUEL.base + WARP_FUEL.perCell * Math.min(5, cells - 1);
      return Math.max(WARP_FUEL.minLaunch, Math.min(WARP_FUEL.max, Math.round(cost)));
    }
    function warpFuelEnough(sector) {
      return warpFuelNow() >= warpFuelCost(sector);
    }
    function warpFuelNote(sector) {
      const cost = sector ? warpFuelCost(sector) : null;
      // The ship's own charge, 0–100. It is not the Star Atlas Fuel token (DATA_SOURCES.md).
      const en = window.BCMDialogue?.language === "en";
      return (en ? "WARP CHARGE " : "ЗАРЯД WARP ") + warpFuelNow() + "%" + (cost == null ? "" : (en ? " · JUMP −" : " · ПЕРЕХОД −") + cost + "%");
    }
    function warpSpendFuel(amount) {
      const cost = Math.max(0, Number(amount) || 0);
      state.fuel = Math.max(0, warpFuelNow() - cost);
      state.warpFuelSpent = cost;
      return state.fuel;
    }
    function refreshLaunch(sector) {
      const empty = window.BCMDialogue?.language === "en" ? "No destination · " : "Куда летим? · ";
      selectedElement.textContent = (sector ? "DESTINATION · " + sectorText(sector) + " · " : empty) + warpFuelNote(sector);
      startButton.disabled = !sector || !warpFuelEnough(sector);
      if (cheatButton) cheatButton.disabled = !sector;
    }
    function warpRefuel(amount) {
      const add = amount == null ? WARP_FUEL.max : Math.max(0, Number(amount) || 0);
      state.fuel = Math.min(WARP_FUEL.max, warpFuelNow() + add);
      if (state.mode === "map") refreshLaunch(state.target);
      return state.fuel;
    }
    // Варп — это экран загрузки следующей локации: пока идёт миниигра,
    // тяжёлая часть (модуль лабиринта, его сцена) готовится заранее, а не в
    // момент прилёта. На слабом Android это убирает рывок на стыке.
    function warpPrepareNextLocation(elapsed) {
      const loading = state.warpLoading || (state.warpLoading = { target: "", at: 0, ready: false });
      loading.elapsed = Number(elapsed) || 0;
      loading.target = state.target ? String(state.target.id || "") : "";
      if (loading.ready) return true;
      if (loading.elapsed < 6) return false;   // первые секунды — только полёт
      try {
        if (isOniCssDestination(state.target)) {
          loading.mode = "home";
        } else {
          loading.mode = "asteroid";
          if (typeof getAsteroidMazeLocation === "function") getAsteroidMazeLocation();
        }
        loading.ready = true;
        loading.at = loading.elapsed;
        loading.error = "";
        try { console.info("deep-space-warp: следующая локация готова —", loading.mode, loading.target); } catch (e) {}
      } catch (error) {
        loading.ready = false;
        loading.error = String((error && error.message) || error);
      }
      return loading.ready;
    }

    function openMap() {
      // BUG-084: the sector browser hides START WARP by its is-map-only class. Warp opened over it kept
      // the class, and there was no start button on the screen.
      if (mapBrowse || overlay.classList.contains("is-map-only")) hideMapBrowse();
      // Ревизия 35: карта доступна из ЛЮБОЙ локации — в полёте, в астероиде,
      // на станции. Раньше при активном лабиринте вход в меню был запрещён,
      // и «мост перед уровнем» оказывался заперт внутри уровня.
      if (!root.classList.contains("game-active")) return;
      if (state.mode === "map" || state.mode === "tube" || state.mode === "result") return;
      // Экраны, которые владеют кадром (ring-уровень, корпус), сначала честно
      // закрываются своим же cleanup — иначе карта рисовалась бы под ними.
      if (state.ringPlatformer || state.ringTransitionActive || state.hullOpen) {
        try {
          if (state.ringPlatformer && typeof state.ringPlatformerCleanup === "function") {
            const ringCleanup = state.ringPlatformerCleanup;
            state.ringPlatformerCleanup = null;
            ringCleanup();
          }
        } catch (error) {
          try { console.error("deep-space-warp: ring-уровень не закрылся —", String((error && error.message) || error)); } catch (e) {}
        }
        try {
          // BUG-100: the closing hold hands the mouse back to the flight; under the map that lock left a dead cursor.
          state.hullToMap = true;
          if (state.hullOpen && window.BCMHullDive && typeof window.BCMHullDive.close === "function") window.BCMHullDive.close();
        } catch (e) {} finally { state.hullToMap = false; }
        state.ringPlatformer = false;
        state.ringTransitionActive = false;
        state.hullLoading = null;
        state.hullOpen = false;
        state.ringApproachArmed = true;
        root.classList.remove("bcm-hull-interior-active");
        try { document.getElementById("bcm-ring-platformer")?.remove(); } catch (e) {}
        try { document.getElementById("bcm-ring-transition")?.remove(); } catch (e) {}
      }
      state.mapOrigin = { mode: String(state.mode || ""), maze: !!(state.maze && state.maze.active) };
      const engine = api();
      if (!engine || !engine.getRuntime || !engine.getRuntime().running) {
        const s = root.querySelector(".bcm-mini-sim-status");
        if (s) s.textContent = "WARP · Сначала запустите симуляцию.";
        return;
      }
      pauseLevelOst();
      startWarpAudio(true);
      if (engine.releaseFlightPointerLock) engine.releaseFlightPointerLock();
      if (document.pointerLockElement && document.exitPointerLock) document.exitPointerLock();
      state.nav = readNavigation();
      clearWarpDestination();
      previewedSectorId = "";
      state.mode = "map";
      window.BCMDialogue?.showControls("warp");
      state.openedAt = performance.now();
      state.elapsed = 0;
      state.savedPosition = engine.getRuntime().ship.position.clone();
      state.savedQuaternion = engine.getRuntime().ship.quaternion.clone();
      state.returnPosition = null;
      state.returnQuaternion = null;
      engine.pauseForWarp(true);
      currentElement.textContent = "CURRENT · " + sectorText(state.nav.current);
      sourceElement.textContent = state.nav.label;
      sourceElement.classList.toggle("is-preview", !state.nav.live);
      footnoteElement.textContent = state.nav.live
        ? "Имена известных секторов берёт SAGE-адаптер. Сетка не режется до 4 сторон: открыты 8 соседей и следующее кольцо. Сам Warp локальный и не двигает корабль в SAGE."
        : "ONI CSS, X -40, Y 30: станция над Akenat, родиной Punaab. Fable — к северо-востоку, X -39, Y 31. Пустыня Twinsun — сосед на севере, X -40, Y 31. На карте 8 соседей и следующее кольцо. Warp локальный и не двигает флот в блокчейне.";
      // The sectors in reach are one dot in the overview: the map opens at the pilot, close enough to press them (BUG-111).
      galaxyMapZoom = GALAXY_MAP_ZOOM_LEVELS[GALAXY_MAP_ZOOM_LEVELS.length - 1];
      renderReadySectors();
      listSectorTargets();
      renderSectorGrid();
      renderGalaxyMap();
      releaseSectorLocationsHeight();
      refreshLaunch(null);
      mapView.hidden = false;
      tubeView.hidden = true;
      tubeResult.hidden = true;
      touchControls.hidden = true;
      overlay.hidden = false;
      root.classList.add("bcm-warp-open");
      launchButton.classList.add("is-active");
      overlay.style.pointerEvents = "auto";
      resetMapScroll();
      resizeBackdrop();
      renderGalaxyMap();
      focusInitialMapChoice();
      // IDEA-159, N3: a friend has left for this sector, so the map opens with it already chosen.
      const follow = window.BCMDeepSpaceWarpFollow;
      const beside = follow && (state.nav.targets || []).find((sector) => sector.x === follow.x && sector.y === follow.y);
      if (beside) selectTarget(beside);
      startBackdropLoop();
    }

    // BUG-138: the ship is flown again as before the map was opened.
    function handBack() { setTimeout(() => { settleOst(); if (state.mode !== "map" && state.mode !== "tube") api()?.resumeFlightInput?.(); }, 0); }
    function closeOverlay(restoreMain) {
      window.BCMDialogue?.hideControlsFor?.("warp");
      handBack();
      state.arrivalPending=null;
      state.tubeSucceeded=false;
      const keepAsteroid = !!(state.maze && state.maze.active);
      if (!keepAsteroid) stopWarpAudio();
      overlay.hidden = true;
      overlay.classList.remove("is-tubing");
      state.tilt.value = 0;
      root.classList.remove("bcm-warp-open", "is-tubing");
      launchButton.classList.remove("is-active");
      state.pointerDown = false;
      if (keepAsteroid) {
        // CANCEL KEEPS THE ASTEROID LOCALE. The rock stays in the scene and
        // the ship stays at the coordinates where Warp was opened. Do not
        // rewind launchNav to Room 1 / ONI CSS and do not teleport.
        root.classList.add("bcm-warp-maze-active");
        exitButton.hidden = false;
        exitButton.textContent = nextWarpDestinationLabel();
        state.mode = "maze";
        window.BCMDeepSpaceWarpFrame = updateMazeFrame;
        const engine = api();
        if ((!state.place || state.place.id !== "asteroid") && (state.target || (state.nav && state.nav.current))) {
          rememberPlace(asteroidPlace(state.target || state.nav.current));
        }
        if (engine) {
          const placeLabel = state.place && state.place.label
            ? state.place.label
            : asteroidPlace(state.target || (state.nav && state.nav.current)).label;
          engine.setExternalHUD(placeLabel, "EXPEDITION · CORE SHARDS " + (state.maze.count || 0) + "/3 · ASTEROID COMPLEX");
          engine.pauseForWarp(false);
        }
        clearWarpDestination();
        state.returnPosition = null;
        state.returnQuaternion = null;
        return;
      }
      state.mode = "closed";
      resumeLevelOst();
      state.layers = [];
      clearWarpDestination();
      window.BCMDeepSpaceWarpFrame = null;
      const engine = api();
      if (engine) {
        engine.clearExternalHUD();
        const anchorPosition = state.returnPosition || state.savedPosition;
        const anchorQuaternion = state.returnQuaternion || state.savedQuaternion;
        // Cancelling a tube that never committed a new locale restores the
        // sector the launch started from. An asteroid place is never that path:
        // the keepAsteroid branch already returned.
        if (restoreMain && state.launchNav && !(state.place && state.place.id === "asteroid")) {
          state.nav = state.launchNav;
          state.sectorProgressed = state.launchSectorProgressed;
        }
        if (restoreMain && anchorPosition && anchorQuaternion) {
          engine.teleport(anchorPosition, anchorQuaternion);
        }
        engine.pauseForWarp(false);
      }
      state.returnPosition = null;
      state.returnQuaternion = null;
      state.launchNav = null;
      state.launchSectorProgressed = false;
    }

    function showTube() {
      if (!state.target || state.mode === "tube" || state.arrivalPending) return;
      // Ревизия 35: мост — это переход на топливе, а не отдельный уровень.
      const fuelCost = warpFuelCost(state.target);
      if (!warpFuelEnough(state.target)) {
        const fuelStatus = root.querySelector(".bcm-mini-sim-status");
        if (fuelStatus) fuelStatus.textContent = window.BCMDialogue?.language === "en"
          ? "NOT ENOUGH WARP CHARGE · NEED " + fuelCost + "% · HAVE " + warpFuelNow() + "%"
          : "НЕ ХВАТАЕТ ЗАРЯДА WARP · НУЖНО " + fuelCost + "% · ЕСТЬ " + warpFuelNow() + "%";
        if (selectedElement) selectedElement.textContent = warpFuelNote(state.target);
        startButton.disabled = true;
        try { console.warn("deep-space-warp: не хватает топлива", fuelCost, warpFuelNow()); } catch (e) {}
        return;
      }

      // Класс корабля задаёт уровень эффектов: medium+ — радуга,
      // small — только фиолетовый проход (дешевле и делит нагрузку).
      warpApplyEffectLevel();
      const engine = api();
      if (!engine || !engine.getRuntime) return;
      const startRuntime = engine.getRuntime();
      if (!startRuntime || !startRuntime.scene || !startRuntime.ship ||
          !startRuntime.ship.position || !startRuntime.ship.quaternion) return;
      warpSpendFuel(fuelCost);
      state.warpLoading = { target: String(state.target.id || ""), at: 0, ready: false, elapsed: 0, mode: "" };
      state.tubeSucceeded=false;
      // Each new Tube launch snapshots its own origin sector and ship pose.
      // A previous asteroid comeback must not bleed into this Warp attempt.
      state.savedPosition = startRuntime.ship.position.clone();
      state.savedQuaternion = startRuntime.ship.quaternion.clone();
      state.returnPosition = null;
      state.returnQuaternion = null;
      state.launchNav = state.nav;
      state.launchSectorProgressed = state.sectorProgressed;
      state.mode = "tube";
      window.BCMDialogue?.hideControlsFor?.("warp");
      state.elapsed = 0;
      state.tubeTravel = 0;
      state.tubeShimmerTime = 0;
      state.startedAt = performance.now();
      state.keys = {};
      state.arrivalPending=null;
      state.shields = 100;
      // X/Y are the pilot's position on the tube cross-section, held at a
      // stable radius so input moves around the wall, sides and ceiling.
      state.playerX = 0;
      state.playerY = 0;
      state.playerAngle = Math.PI / 2;
      state.steerVelocity = 0;
      state.pointerTarget = null;
      state.pointerDown = false;
      state.steerBank = 0;
      state.tubeRoll = 0;
      state.tilt.value = 0;
      state.tilt.enabled = false;
      state.tilt.calibrating = false;
      tiltButton?.classList.remove("active");
      state.tubeBoostUntil = 0;
      state.statusText = "";
      state.touch.left = state.touch.right = state.touch.up = state.touch.down = false;
      // Each Tube run gets its own seed derived from this local session's Warp
      // stream and a per-session run counter. A future server can authoritatively
      // supply the same counter/seed to every client in one party.
      const localSession = window.BCMMiniSimSession || null;
      const locationSeeds = localSession && localSession.locationSeeds
        ? localSession.locationSeeds
        : {};
      const runCounters = localSession
        ? (localSession.runCounters || (localSession.runCounters = {}))
        : (state.localRunCounters || (state.localRunCounters = {}));
      const warpRun = Number(runCounters.warp || 0) + 1;
      runCounters.warp = warpRun;
      state.tubeRollDirection = warpRun % 2 === 1 ? 1 : -1;
      const warpBaseSeed = Number.isSafeInteger(Number(locationSeeds.warp))
        ? Number(locationSeeds.warp) >>> 0
        : hashSeed(String(state.nav.current.id) + "|warp");
      const warpRunSeed = hashSeed(warpBaseSeed + "|" + warpRun + "|" +
        state.nav.current.id + ">" + state.target.id + ":" + state.target.x + ":" + state.target.y);
      if (localSession) {
        localSession.activeSeeds = localSession.activeSeeds || {};
        localSession.activeSeeds.warp = warpRunSeed;
      }
      state.tubeBackdropSeed = warpRunSeed;
      state.layers = buildWarpCourse(randomFrom(warpRunSeed));
      state.warpCollisionCount = 0;
      state.warpAsteroidShieldHits = 0;
      warpAsteroidShieldAt = -1e9;
      state.warpCleanPasses = 0;
      state.warpPickups = 0;
      state.warpCombo = 0;
      state.warpBestCombo = 0;
      tubeTitle.textContent = "WARP IN PROGRESS";
      state.warpPreviewClass = null;
      updateWarpTierPreviewButtons();
      tubeResult.hidden = true;
      syncWarpTouchControls();
      // Ревизия 39: «щит должен слетать, если кораблик налетает на астероид».
      // Мост уже бьёт корпус и шлёт bcm:warp:asteroid-hit — здесь подписка.
      warpSubscribeAsteroidShield();
      tubeView.hidden = false;
      mapView.hidden = true;
      overlay.classList.add("is-tubing");
      if (mobileRenderTarget) enableWarpTilt(true);
      state.animationRunning = false;
      state.lastFrame = 0;
      state.warpDrawErrors = 0;
      state.warpDrawError = "";
      // Ревизия 33: всё, что могло остаться от прошлого перехода.
      state.warpShipError = "";
      state.warpShipErrorLogged = false;
      state.ringApproachArmed = false;
      state.ringEntryFailed = false;
      state.ringDistance = 0;
      if (state.maze && state.maze.active !== true) state.maze = null;
      resizeBackdrop();
      startBackdropLoop();
    }

    // ---- щит от камней (ревизия 39) --------------------------------------
    // Одно попадание камня = 25% щита (столько же, сколько от ворот), но не
    // чаще 400 мс: в мосте урон идёт с кулдауном 800 мс, здесь — страховка от
    // двойного события. Ноль щита — переход сорван, как и у препятствий:
    // «щит слетел» должно что-то значить, а не быть косметикой.
    let warpAsteroidShieldAt = -1e9;
    let warpAsteroidShieldBound = false;
    function warpAsteroidShieldHit() {
      if (state.mode !== "tube") return 0;
      const now = Number(state.elapsed || 0) * 1000;
      if (now - warpAsteroidShieldAt < 400) return 0;
      warpAsteroidShieldAt = now;
      state.shields = Math.max(0, Number(state.shields || 0) - 25);
      state.warpAsteroidShieldHits = Number(state.warpAsteroidShieldHits || 0) + 1;
      state.warpCombo = 0;
      tubeShield.style.width = state.shields + "%";
      tubeMeta.textContent = "SHIELDS " + state.shields + "% · HULL HITS " +
        Number(state.warpCollisionCount || 0) + " · АСТЕРОИД";
      if (state.shields <= 0) {
        // Боевое попадание, а не таймер: переход прерывается.
        finishTube(false);
        return 1;
      }
      return 1;
    }
    function warpSubscribeAsteroidShield() {
      if (warpAsteroidShieldBound) return false;
      warpAsteroidShieldBound = true;
      window.addEventListener("bcm:warp:asteroid-hit", () => {
        try { warpAsteroidShieldHit(); } catch (error) {}
      });
      return true;
    }
    function finishTube(success) {
      if (state.mode !== "tube") return;
      // Прибытие — настоящее событие, а не таймер: гасим цикл фонов здесь.
      stopWarpBackgroundCycle();
      // Keep the same Warp OST running through retries, arrival and the asteroid maze.
      state.mode = "result";
      state.tubeSucceeded=!!success;
      touchControls.hidden = true;
      tubeResult.hidden = false;
      overlay.classList.remove("is-tubing");
      tubeTitle.textContent = success ? "WARP STABLE" : "WARP DISTURBED";
      tubeResultTitle.textContent = success ? "Переход завершён" : "Защита туннеля перегружена";
      tubeResultText.textContent = success
        ? "Координаты " + sectorText(state.target) + " подтверждены. Чистых проходов: " +
          (state.warpCleanPasses||0) + " · бонусы: " + (state.warpPickups||0) +
          " · серия: " + (state.warpBestCombo||0) + ". Автоматический вход в сектор…"
        : "Пилот получил слишком много попаданий. Повторите короткий участок или отмените переход — корабль останется на прежнем месте.";
      tubeRetry.hidden = success;
      tubeAbort.textContent = "ОТМЕНА";
      if (success) {
        // Give the arrival status one short beat, then enter the selected sector.
        // Cancel changes the mode first, so this callback cannot override the pilot.
        const ticket=state.arrivalPending={target:state.target,run:state.warpLoading};
        window.setTimeout(() => {
          if (canConfirmWarpArrival(state,ticket)) confirmTubeArrival();
        }, 700);
      }
    }

    function warpRouteLabel() {
      const target = state.target;
      if (!target) return "";
      const name = String(target.name || target.id || "");
      // если в имени уже есть координаты — не дублируем их
      const coords = target.x != null && target.y != null && name.indexOf("[") < 0
        ? " [" + target.x + "," + target.y + "]" : "";
      return (name + coords).trim();
    }
    function isOniCssDestination(sector) {
      if (!sector) return false;
      // Ревизия 32: не только по координатам. Второй переход мог прийти с
      // другой записью того же сектора (id/имя), и возврат домой не узнавал
      // свой адрес — игрок оставался в астероиде вместо ONI CSS.
      // Owner 29.11.2026: Twinsun [-40, 31] is "пустыня, ушедшая с ONI" — its name says ONI and its x is
      // -40, so it was taken for home and looked like ONI CSS. Coordinates decide when they are known;
      // the name only helps a record that has none.
      const sx = Number(sector.x), sy = Number(sector.y);
      if (Number.isFinite(sx) && Number.isFinite(sy) && sector.x != null && sector.y != null) return sx === -40 && sy === 30;
      const key = String(sector.id || "") + " " + String(sector.name || "");
      return /(^|[^a-z])oni([^a-z]|$)/i.test(key) && /css|central/i.test(key + " " + String(sector.id || ""));
    }

    // A Mini-Sim planet (Fable, Opus …) in the target sector, or null.
    function planetLandmarkFor(sector) {
      const core = window.BCMSageMapCore;
      if (!sector || !core || typeof core.landmarkAt !== "function") return null;
      const mark = core.landmarkAt(Number(sector.x), Number(sector.y));
      return mark && mark.planet ? mark : null;
    }

    // The look of a story place that has a planet of its own (Sirius, BUG-085), or null.
    function storyLookFor(sector) {
      const mark = window.BCMSageMapCore?.storyAt?.(Number(sector?.x), Number(sector?.y));
      const look = mark?.look ? window.BCMSectorLook?.lookFor?.(mark.look) : null;
      return look?.planet ? look : null;
    }

    // A named sector of the Star Atlas lore (galia-lore.js) that is not a station sector, or null.
    function loreSectorFor(sector) {
      const lore = window.BCMGaliaLore;
      if (!sector || !lore || typeof lore.at !== "function") return null;
      const hit = lore.at(Number(sector.x), Number(sector.y));
      return hit && !/CSS/.test(hit.code) ? hit : null;
    }

    function arrivalRadio(kind, name) {
      const dialogue = window.BCMDialogue;
      if (!dialogue?.transit) return;
      const en = dialogue.language === "en";
      const title = String(name || "");
      const phrases = {
        station: en ? "Docking sector reached. Warp charge restored." : "Сектор базы достигнут. Заряд Warp пополнен.",
        atmosphere: en ? "Gas giant ahead. Stay aboard; atmospheric flight." : "Впереди газовый гигант. Оставайтесь в корабле: атмосферный полёт.",
        planet: en ? "Planet ahead." : "Впереди планета.",
        lore: en ? "Local sector reached. Check the station and its surroundings." : "Сектор достигнут. Исследуйте станцию и окрестности.",
        danger: en ? "Hostile contacts nearby. Check your scanner." : "Рядом враждебные контакты. Проверьте сканер.",
        story: en ? "Planet ahead. You may land on the pad with the lamps." : "Планета прямо по курсу. Сесть можно на площадку с фонариками.",
        open: en ? "Sector reached. Continue exploration." : "Сектор достигнут. Продолжайте исследование.",
        helm: en ? "Back at the helm. Flight controls restored." : "Возвращение к штурвалу. Управление полётом восстановлено."
      };
      if (phrases[kind]) dialogue.transit(en ? "RADIO" : "РАДИО", (title ? title + " · " : "") + phrases[kind]);
    }

    function confirmTubeArrival() {
      if (state.mode !== "result" || !state.tubeSucceeded) return;
      state.arrivalPending=null;
      state.tubeSucceeded=false;
      // Фиксируем выбранную цель в мосте прямо перед прилётом: мост должен
      // знать, куда именно прилетели, а не помнить прошлый переход.
      if (warpBridge && state.target) {
        try { warpBridge.selectDestination(state.target); } catch (e) {}
      }
      try { console.info("deep-space-warp: прилёт → " + (warpRouteLabel() || "без цели")); } catch (e) {}
      // Station contracts (galia-quests.js): a Warp arrival at a CSS hands in or takes a contract.
      const contractCss = window.BCMSageMapCore && state.target
        ? window.BCMSageMapCore.cssAt(Number(state.target.x), Number(state.target.y)) : null;
      if (contractCss && window.BCMGaliaQuests) window.BCMGaliaQuests.arriveStation(contractCss.system);
      const phaseTarget=state.target?{x:state.target.x,y:state.target.y}:null;
      try {
        if (isOniCssDestination(state.target)) returnToOniCss();
        else if (loreSectorFor(state.target)) arriveAtLoreSector(state.target);
        else if (planetLandmarkFor(state.target)) arriveAtPlanetSector(state.target);
        else enterOpenSector(state.target);
        if(phaseTarget){const m=window.BCMSageMapCore;const id=m?.storyAt?.(phaseTarget.x,phaseTarget.y)?.id||m?.planetForSector?.(phaseTarget.x,phaseTarget.y)?.id;window.BCMPlanetPhases?.visit(id);}
      } catch (error) {
        // Возврат или вход упал: игрок не остаётся на экране результата.
        try { console.error("deep-space-warp: прилёт не обработан —", String((error && error.message) || error)); } catch (e) {}
        try { closeOverlay(true); } catch (e) {}
        state.mode = "closed";
        state.animationRunning = false;
        const status = root.querySelector(".bcm-mini-sim-status");
        if (status) status.textContent = "WARP · ARRIVAL FAILED · SHIP STAYS HERE";
      }
    }

    /* Owner 18.11.2026: "у позиции Fable тот же астероид со случайным
     * лабиринтом внутри". A planet sector is not an asteroid: the ship arrives
     * in open space at the station gate, and the sector becomes the current
     * one, so the Tower descent lands on that planet (planet-landing.js reads
     * this sector). */
    function arriveAtPlanetSector(sector) {
      const engine = api();
      const mark = planetLandmarkFor(sector);
      disposeMaze();
      rememberPlace(null);
      state.nav = navigationAfterArrival(sector);
      if (state.nav && state.nav.current) {
        state.nav.current.x = Number(sector.x);
        state.nav.current.y = Number(sector.y);
        state.nav.current.name = mark ? mark.name : state.nav.current.name;
      }
      state.sectorProgressed = true;
      closeOverlay(false);
      if (engine && typeof engine.teleport === "function") {
        // Owner 24.11.2026: arriving at (0, 0, 2) put the ship back in the start hangar, so every
        // planet sector looked like the same room. It arrives in open space before the landing gate
        // (z = -260), with the sector's planet ahead.
        engine.teleport({ x: 0, y: 0, z: -140, yaw: 0 }, null);
      }
      dressSector(mark && mark.planet, sector);
      const status = root.querySelector(".bcm-mini-sim-status");
      const atmosphere = window.BCMPlanetLanding?.entryMode?.(mark?.planet || mark?.id) === "atmosphere";
      arrivalRadio(atmosphere ? "atmosphere" : "planet", mark?.name);
      if (status) {
        status.textContent = "ARRIVED · " + String(mark ? mark.name : "PLANET").toUpperCase() + (atmosphere ? " · ВХОД В АТМОСФЕРУ" : " · ВХОД В TOWER — ПОСАДКА НА ПЛАНЕТУ");
      }
    }

    /* BUG-054 (owner 30.11.2026: "сколько бы я ни отлетал в сторону, мне всегда даются одни и те же gummy asteroid
     * seed-локации … они только вблизи ONI CSS должны встречаться"). An empty sector is what sector-kinds.js says it
     * is: the test asteroid (maze) near ONI CSS only; farther out open space of its kind (sector-space.js). */
    function enterOpenSector(sector) {
      const kinds = window.BCMSectorKinds;
      const space = window.BCMSectorSpace;
      const info = kinds && sector && Number.isFinite(Number(sector.x)) ? kinds.at(Number(sector.x), Number(sector.y)) : null;
      const storyMark=window.BCMSageMapCore?.storyAt?.(sector?.x,sector?.y);
      if (!info || info.maze || !space) { enterAsteroidMaze(); return; }
      const engine = api();
      disposeMaze();
      rememberPlace(null);
      state.nav = navigationAfterArrival(sector);
      if (state.nav && state.nav.current) {
        state.nav.current.x = Number(sector.x);
        state.nav.current.y = Number(sector.y);
        state.nav.current.name = storyMark?.name || info.title;
      }
      state.sectorProgressed = true;
      closeOverlay(false);
      if (engine && typeof engine.teleport === "function") engine.teleport({ x: 0, y: 0, z: -140, yaw: 0 }, null);
      // The kind's own sky (sector-look.js "open-<kind>"): no planet, the ONI CSS home and station hidden (BUG-054/055).
      // A story planet has its own sky instead.
      const storyLook = storyLookFor(sector);
      if (storyLook) dressSector(storyLook.id, sector);
      else dressSector("open-" + info.kind, sector);
      const runtime = engine && typeof engine.getRuntime === "function" ? engine.getRuntime() : null;
      const built = runtime && !state.warpGridExterior ? space.build(runtime, storyLook ? storyGround(storyLook, info) : info) : null;
      const status = root.querySelector(".bcm-mini-sim-status");
      if(storyMark)window.BCMSageMapCore.discoverStory(sector.x,sector.y);
      arrivalRadio(built && built.pirates ? "danger" : storyLook ? "story" : "open", storyMark?.name || info.title);
      if (status) status.textContent = storyMark?"ARRIVED · "+storyMark.name.toUpperCase()+(storyLook?" · ПЛАНЕТА ПО КУРСУ":" · ШКОЛА В РАЗРАБОТКЕ"):"ARRIVED · " + String(info.title).toUpperCase() + (built && built.pirates ? " · ЖАНЖАК РЯДОМ" : "");
    }

    function storyGround(look, info) {
      const p = look.planet;
      return Object.assign({}, info, { planet: { name: look.title, x: p.at[0], y: p.at[1], z: p.at[2], r: p.radius, site: p.site, tale: p.tale } });
    }

    /* Owner 24.11.2026: "сектора со звёздными базами… прорабатывай сектора" (lore). A named lore
     * sector is open space with its own sky and its own star base (sector-look.js + star-base.js),
     * not the asteroid maze. Unnamed stars keep the maze. */
    // A named planet one can land on (Free Harbors, the tale of the golden ticket): the same ground and light column as on Sirius.
    function buildLoreGround(lore, sector) {
      const ground = window.BCMSectorLook?.lookFor?.(lore.id)?.planet, space = window.BCMSectorSpace, runtime = api()?.getRuntime?.();
      if (!ground?.site || !space || !runtime || state.warpGridExterior) return false;
      return !!space.build(runtime, Object.assign({}, window.BCMSectorKinds?.at?.(Number(sector.x), Number(sector.y)), { maze: false, pirates: 0, rocks: [], features: {}, palette: {},
        planet: { name: lore.name, x: ground.at[0], y: ground.at[1], z: ground.at[2], r: ground.radius, site: ground.site, tale: ground.tale } }));
    }
    function arriveAtLoreSector(sector) {
      const engine = api();
      const lore = loreSectorFor(sector);
      disposeMaze();
      rememberPlace(null);
      state.nav = navigationAfterArrival(sector);
      if (state.nav && state.nav.current) {
        state.nav.current.x = Number(sector.x);
        state.nav.current.y = Number(sector.y);
        state.nav.current.name = lore ? lore.name : state.nav.current.name;
      }
      state.sectorProgressed = true;
      closeOverlay(false);
      if (engine && typeof engine.teleport === "function") {
        engine.teleport({ x: 0, y: 0, z: -140, yaw: 0 }, null);
      }
      dressSector(lore.id, sector);
      const landing = buildLoreGround(lore, sector);
      arrivalRadio(landing ? "planet" : "lore", lore.name);
      const status = root.querySelector(".bcm-mini-sim-status");
      if (status) status.textContent = "ARRIVED · " + String(lore.name).toUpperCase() + " · " + lore.code + " · " + (landing ? "СКАЗКА · ВХОД ЧЕРЕЗ TOWER" : lore.faction || "MRZ");
    }

    function returnToOniCss() {
      const engine = api();
      disposeMaze();
      rememberPlace(null);
      // Owner 24.11.2026: ONI CSS stays as it was — its own station and planet, no sector dress;
      // its neighbours (Twinsun north, Opus west …) stand in its sky.
      dressSector(null, { x: -40, y: 30 });
      const previous = state.nav || readNavigation();
      const adapter = previous && previous.adapter;
      let homeRecord = null;

      if (adapter && Array.isArray(adapter.sectors)) {
        homeRecord = adapter.sectors.find((item) => {
          const candidate = normalizeSector(item, 0);
          return candidate && candidate.x === -40 && candidate.y === 30;
        }) || null;
      }
      if (!homeRecord && state.target && state.target.raw && typeof state.target.raw === "object") {
        const candidate = normalizeSector(state.target.raw, 0);
        if (candidate && candidate.x === -40 && candidate.y === 30) homeRecord = state.target.raw;
      }

      if (homeRecord) {
        state.nav = navigationAfterArrival(homeRecord);
        if (state.nav && state.nav.current) {
          state.nav.current.name = "ONI · NEUNO";
          state.nav.current.x = -40;
          state.nav.current.y = 30;
        }
      } else {
        const home = { id: "oni-css-neuno--40-30", name: "ONI · NEUNO", x: -40, y: 30, raw: null };
        state.nav = {
          current: home,
          targets: withCoordinateRings(home, []),
          live: false,
          localPreview: true,
          adapter: null,
          label: "LOCAL TEST · RETURNED TO ONI / NEUNO · X -40, Y 30",
          coordsKnown: true
        };
      }
      state.sectorProgressed = true;
      // Ревизия 35: ONI CSS — база. Прибытие домой заправляет бак полностью,
      // поэтому «мост работает, пока есть топливо» не превращается в тупик.
      warpRefuel();
      state.warpLoading = null;

      // A destination of ONI CSS is the end of this local Warp trip. Do not
      // launch another asteroid maze; restore the Mini-Sim home pose instead.
      closeOverlay(false);
      if (engine && typeof engine.teleport === "function") {
        engine.teleport({ x: 0, y: 0, z: 2, yaw: 0 }, null);
      }
      const status = root.querySelector(".bcm-mini-sim-status");
      if (status) status.textContent = "ARRIVED · ONI / NEUNO · LOCAL SIMULATION";
      arrivalRadio("station", "ONI / NEUNO");
    }

    let asteroidMazeLocation = null;
    function getAsteroidMazeLocation() {
      if (asteroidMazeLocation) return asteroidMazeLocation;
      const module = window.BCMAsteroidMazeLocation;
      if (!module || typeof module.create !== "function") {
        console.error("Mini-Sim asteroid-maze location module is unavailable.");
        return null;
      }
      asteroidMazeLocation = module.create({
        state, api, config, root, overlay, exitButton, launchButton,
        hashSeed, randomFrom, commitArrival: commitAsteroidArrival,
        setMazeStatus, syncHullButtonVisibility, syncRingButtonVisibility,
        attemptOpenRingPlatformer, asteroidPlace, nextWarpDestinationLabel
      });
      return asteroidMazeLocation;
    }
    function publishAsteroidChart(maze) {
      const location = getAsteroidMazeLocation();
      if (location) return location.publishChart(maze);
    }
    // ==========================================================================
    // БЛОК 05 · ВХОД В ЛАБИРИНТ: передача управления asteroid-maze-location.js
    // метка [block:maze] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    // Owner 24.11.2026: each planet sector has its own space (sector-look.js).
    // Owner 26.11.2026: "перемещение в warp между секторами должно реально отображаться соседние
    // локации, как сейчас из asteroid секторов видно как будто мы рядом с oni css". Every arrival
    // dresses its own sector and puts the neighbouring sectors of the Warp map in its sky.
    function dressSector(planetId, sector) {
      state.warpGridExterior = planetId === "open-asteroid-field";
      // Every arrival takes the last open sector away first (sector-space.js); enterOpenSector builds a new one.
      if (window.BCMSectorSpace) { try { window.BCMSectorSpace.clear(); } catch (e) {} }
      // Arriving anywhere ends the asteroid's screen mode; entering the maze sets it again (asteroid-maze-location.js).
      root.classList.remove("bcm-warp-maze-active");
      const look = window.BCMSectorLook;
      const engine = api();
      if (!look || !engine || typeof engine.getRuntime !== "function") return;
      const runtime = engine.getRuntime();
      if (planetId) look.apply(runtime, planetId);
      else look.clear();
      if (typeof look.showNeighbours === "function" && sector && Number.isFinite(Number(sector.x)) && Number.isFinite(Number(sector.y))) {
        look.showNeighbours(runtime, Number(sector.x), Number(sector.y));
      } else if (typeof look.clearNeighbours === "function") look.clearNeighbours();
    }

    // An asteroid sector is not ONI CSS: no landing screen, no station; its neighbours around it.
    function enterAsteroidMazeImpl() {
      const location = getAsteroidMazeLocation();
      if (!location) return false;
      dressSector("asteroid", state.target);
      const entered = location.enter();
      // Owner 02.12.2026: the ONI bears and stars belong to the near locations (within 3 sectors of ONI CSS): a ring of
      // graffiti boulders around this test asteroid (sector-space.js, nearLayout).
      const kinds = window.BCMSectorKinds;
      const engine = api();
      const target = state.target;
      if (kinds && window.BCMSectorSpace && window.BCMSectorSpace.buildNear && engine && typeof engine.getRuntime === "function" &&
          target && Number.isFinite(Number(target.x)) && Number.isFinite(Number(target.y))) {
        window.BCMSectorSpace.buildNear(engine.getRuntime(), kinds.at(Number(target.x), Number(target.y)));
      }
      return entered;
    }
    function updateMazeFrame(frame) {
      const location = getAsteroidMazeLocation();
      if (location) return location.update(frame);
    }

    function openHullInterior() {
      if(document.querySelector&&document.querySelector("dialog[data-calico-deck][open]"))return false;
      // The same key while the hold still loads: the player changed their mind.
      if(state.hullLoading){state.hullLoading.cancel();return true;}
      const engine = api();
      const runtime = engine && engine.getRuntime ? engine.getRuntime() : null;
      const maze = state.maze && state.maze.active && state.mode === "maze" ? state.maze : null;
      if (state.hullOpen || state.ringPlatformer || state.ringTransitionActive ||
          !root.classList.contains("game-active") || !runtime || !runtime.ship ||
          !window.BCMHullDive || typeof window.BCMHullDive.open !== "function") return false;

      // The hold is the crew's station, not a cutscene. Do not pause the ship:
      // whoever is standing at the helm keeps flying it.
      state.hullOpen = true;
      root.classList.add("bcm-hull-interior-active");
      window.dispatchEvent(new Event("resize"));
      window.BCMHullHelmState = { engaged: true, thrust: 0, yaw: 0 };
      window.BCMRingWindowState = null;
      syncHullButtonVisibility();
      // The inset needs a free cursor for its controls. The helm can still
      // request pointer lock explicitly when a crew member takes the post.
      // Two at one screen: the first player keeps flying with everything they fly with, the second one is in the window.
      const pads=[...(navigator.getGamepads?.()||[])].filter(p=>p&&p.connected),companion=window.BCMMiniSimSession?.mode==="multi";
      const padIndex=companion?(pads.length>1?pads.find(p=>p.index!==(engine.getFlightPadIndex?.()??pads[0].index)):pads[0])?.index??-1:null;
      if(!companion)window.BCMiniSimAPI?.releaseFlightPointerLock?.();

      const closed=() => {
        window.BCMDialogue?.hideControlsFor?.("hull");
        state.hullLoading = null;
        state.hullOpen = false;
        root.classList.remove("bcm-hull-interior-active");
        window.dispatchEvent(new Event("resize"));
        window.BCMRingWindowState = null;
        window.BCMHullHelmState = { engaged: false, thrust: 0, yaw: 0 };
        arrivalRadio("helm");
        syncHullButtonVisibility();
        if(!companion&&!state.hullToMap)window.BCMiniSimAPI?.requestFlightPointerLock?.();
      };
      // IDEA-159, N5: a friend's hold is the plain one, whatever ship the guest came from.
      const calico=!window.BCMShipDamage?.visiting?.()&&runtime.ship&&window.BCMCalicoVoyageHost?.selectedShip?.()?.id==="calico-evac"&&window.BCMCalicoCockpitHold;
      if(calico){
        // Until the window is up the ship is flown as before; on a failure the plain hold opens instead of nothing.
        window.BCMHullHelmState={engaged:false,thrust:0,yaw:0};
        const load=state.hullLoading={cancelled:false,cancel(){this.cancelled=true;closed();}};
        const line=root.querySelector(".bcm-mini-sim-status");if(line)line.textContent=window.BCMDialogue?.language==="en"?"OPENING THE HOLD…":"ОТКРЫВАЮ ТРЮМ…";
        calico.open(closed,{slot:companion?1:0,padIndex,companion,cancelled:()=>load.cancelled||state.hullLoading!==load}).catch(error=>{console.warn("Calico hold from the cockpit",error);return false;}).then(up=>{
          if(load.cancelled||state.hullLoading!==load)return;
          state.hullLoading=null;
          if(up)window.BCMDialogue?.showControls("hull");
          if(up||!state.hullOpen||document.getElementById("bcm-hull-dive"))return;
          window.BCMHullDive.open(closed);if(!document.getElementById("bcm-hull-dive"))closed();
        });
        syncHullButtonVisibility();
        return true;
      }
      window.BCMHullDive.open(closed);
      // Hull Dive may build and upload the whole cabin synchronously. Start Panda's
      // short reading interval only after its first frame, never during that work.
      const mountedHull = document.getElementById("bcm-hull-dive");
      if (mountedHull) requestAnimationFrame(() => {
        if (state.hullOpen && document.getElementById("bcm-hull-dive") === mountedHull) {
          window.BCMDialogue?.showControls("hull");
        }
      });
      syncHullButtonVisibility();
      return true;
    }

    window.BCMDeepSpaceWarpOpenHold = openHullInterior;
    const hullEntryPadWasDown = new Map();
    const ringEntryPadWasDown = new Map();
    window.BCMDeepSpaceWarpPoll = () => {
      syncHullButtonVisibility();
      syncRingButtonVisibility();
      const pads = navigator.getGamepads ? [...navigator.getGamepads()] : [];
      let pressed = false;
      let ringPressed = false;
      for (const pad of pads) {
        if (!pad || !pad.connected) continue;
        const down = !!pad.buttons?.[11]?.pressed;
        const wasDown = hullEntryPadWasDown.get(pad.index) || false;
        hullEntryPadWasDown.set(pad.index, down);
        if (down && !wasDown) pressed = true;
        const ringDown = !!pad.buttons?.[0]?.pressed;
        const ringWasDown = ringEntryPadWasDown.get(pad.index) || false;
        ringEntryPadWasDown.set(pad.index, ringDown);
        if (ringDown && !ringWasDown) ringPressed = true;
      }
      for (const index of [...hullEntryPadWasDown.keys()]) {
        if (!pads.some((pad) => pad && pad.connected && pad.index === index)) hullEntryPadWasDown.delete(index);
      }
      for (const index of [...ringEntryPadWasDown.keys()]) {
        if (!pads.some((pad) => pad && pad.connected && pad.index === index)) ringEntryPadWasDown.delete(index);
      }
      if(document.querySelector?.("dialog[data-calico-deck][open]"))return;
      if (ringPressed && state.mode === "maze" && state.maze && state.maze.active &&
          state.ringApproachArmed && state.ringDistance < 18 && !state.ringPlatformer &&
          !state.ringTransitionActive && !state.hullOpen) {
        attemptOpenRingPlatformer(state.maze);
        return;
      }
      if (!pressed || state.mode === "map" || state.mode === "tube" || state.mode === "result" ||
          state.ringPlatformer || state.ringTransitionActive || (state.hullOpen && !state.hullLoading) ||
          document.getElementById("bcm-hull-dive") ||
          document.getElementById("bcm-ring-platformer") ||
          document.getElementById("bcm-ring-transition")) return;
      const towerRoot = document.querySelector(".bcm-tower");
      if (towerRoot && !towerRoot.hidden) return;
      if (window.BCMHullDive && window.BCMHullDive.closedByPadRecently && window.BCMHullDive.closedByPadRecently()) return;
      openHullInterior();
    };

    function setMazeStatus(message) {
      const engine = api();
      const placeLabel = state.place && state.place.id === "asteroid" && state.place.label
        ? state.place.label
        : asteroidPlace(state.target).label;
      if (engine && engine.setExternalHUD) engine.setExternalHUD(placeLabel, message);
    }

    function disposeMazeImpl() {
      if (asteroidMazeLocation) {
        asteroidMazeLocation.dispose();
        return;
      }
      if (state.maze) {
        state.maze.active = false;
        state.maze = null;
      }
    }

    // Ревизия 33: старый лабиринт убирается в любом случае. Если модуль
    // бросил исключение, состояние всё равно очищается — иначе следующая
    // ссылка остаётся «живой» и повторный варп приходит в мёртвую сцену.
    function disposeMaze() {
      try {
        disposeMazeImpl();
      } catch (error) {
        try { console.error("deep-space-warp: лабиринт не убрался —", String((error && error.message) || error)); } catch (e) {}
      }
      if (state.maze) {
        try { state.maze.active = false; } catch (e) {}
        state.maze = null;
      }
      state.ringApproachArmed = false;
      state.ringEntryFailed = false;
      state.ringDistance = 0;
      if (window.BCMDeepSpaceWarpFrame === updateMazeFrame) window.BCMDeepSpaceWarpFrame = null;
    }

    function enterAsteroidMaze() {
      const location = getAsteroidMazeLocation();
      if (!location) return false;
      // Ревизия 33: чистим прошлый заход. Флаги кольца и мёртвый handle иначе
      // переезжают в новую локацию — это и есть «старые ссылки».
      try { disposeMaze(); } catch (e) {}
      state.ringApproachArmed = false;
      state.ringEntryFailed = false;
      state.ringDistance = 0;
      let entered = false;
      try {
        entered = enterAsteroidMazeImpl();
      } catch (error) {
        try { console.error("deep-space-warp: вход в лабиринт упал —", String((error && error.message) || error)); } catch (e) {}
        entered = false;
      }
      const alive = !!(state.maze && state.maze.active);
      if (!alive) {
        // Локация не поднялась: закрываем экран результата и возвращаем
        // управление карте, чтобы игрок мог выбрать другую цель.
        try { closeOverlay(true); } catch (e) {}
        state.mode = "closed";
        state.animationRunning = false;
        const status = root.querySelector(".bcm-mini-sim-status");
        if (status) status.textContent = "WARP · LOCATION DID NOT OPEN · TRY ANOTHER TARGET";
        try { console.error("deep-space-warp: локация прибытия не открылась"); } catch (e) {}
        return false;
      }
      return entered === undefined ? true : entered;
    }

    function nextWarpDestinationLabel() {
      let language = "ru";
      try {
        const saved = window.localStorage.getItem("bcm-mini-sim-language");
        if (saved === "ru" || saved === "en") language = saved;
      } catch (e) {}
      const coarse = !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
      const touch = ("ontouchstart" in window) || navigator.maxTouchPoints > 0;
      const narrow = Math.min(window.innerWidth || 0, window.innerHeight || 0) < 900;
      const phone = coarse || (touch && narrow);
      return language === "en"
        ? (phone ? "WARP" : "NEXT WARP DESTINATION · V")
        : (phone ? "WARP" : "СЛЕДУЮЩИЙ ПЕРЕХОД · V");
    }

    function returnToWarpMap() {
      let maze = state.maze;
      // Ревизия 33: «с астероида не вышел». Раньше функция молча выходила,
      // если ссылка на лабиринт пустая или старая (модуль пересоздавал
      // сцену) — игрок оставался в астероиде без какой-либо кнопки.
      // Теперь выход работает всегда: карта открывается даже без лабиринта.
      if (!maze || maze.active !== true) {
        if (state.ringPlatformer || state.ringTransitionActive || state.hullOpen) return;
        try { disposeMaze(); } catch (e) {}
        state.maze = null;
        state.mode = "closed";
        state.ringApproachArmed = false;
        state.ringEntryFailed = false;
        state.ringDistance = 0;
        window.BCMDeepSpaceWarpFrame = null;
        root.classList.remove("bcm-warp-maze-active", "is-tubing");
        exitButton.hidden = true;
        const engine0 = api();
        if (engine0) {
          if (engine0.clearExternalHUD) engine0.clearExternalHUD();
          if (engine0.pauseForWarp) engine0.pauseForWarp(false);
        }
        openMap();
        return;
      }

      // Leaving the asteroid run makes that location the new return anchor.
      // Never restore the older Room 1 pose saved before the outward Warp.
      const engine = api();
      const runtime = engine && engine.getRuntime ? engine.getRuntime() : null;
      if (runtime && runtime.ship && runtime.ship.position && runtime.ship.quaternion) {
        state.returnPosition = runtime.ship.position.clone();
        state.returnQuaternion = runtime.ship.quaternion.clone();
      }

      // Keep the asteroid in the scene. Cancelling the map returns to this
      // same locale and these coordinates; disposing here made cancel look like Room 1.
      const arrivedSector = state.target || (state.nav && state.nav.current);
      window.BCMDeepSpaceWarpFrame = null;
      root.classList.remove("bcm-warp-maze-active", "is-tubing");
      exitButton.hidden = true;

      if (arrivedSector) {
        state.nav = navigationAfterArrival(arrivedSector);
        state.sectorProgressed = true;
      }
      clearWarpDestination();

      if (engine) {
        if (state.savedSpeedMode != null && engine.setSpeedMode) {
          engine.setSpeedMode(state.savedSpeedMode);
        }
        state.savedSpeedMode = null;
        engine.clearExternalHUD();
        // Keep the live ship pose where it is: this is the next-destination handoff,
        // not a reset to the pre-Warp launch point.
        // The map is a paused navigation overlay. Keep Warp OST running without
        // overlapping it with Starbase; closing the map resumes the normal zone.
        engine.pauseForWarp(true);
      }

      overlay.hidden = false;
      root.classList.add("bcm-warp-open");
      launchButton.classList.add("is-active");
      state.mode = "map";
      state.openedAt = performance.now();
      state.elapsed = 0;
      mapView.hidden = false;
      tubeView.hidden = true;
      tubeResult.hidden = true;
      touchControls.hidden = true;
      currentElement.textContent = "CURRENT · " + sectorText(state.nav && state.nav.current);
      sourceElement.textContent = state.nav ? state.nav.label : "SAGE NAVIGATION";
      sourceElement.classList.toggle("is-preview", !state.nav || !state.nav.live);
      footnoteElement.textContent = state.nav && state.nav.live
        ? "Соседние сектора показаны только если их передал SAGE-адаптер. Warp остаётся локальной симуляцией и не перемещает флот в блокчейне."
        : (window.BCMSageMapCore
          ? "Карта Galia подключена. ONI CSS — X -40, Y 30, посадка на Akenat. Fable — X -39, Y 31. Пустыня Twinsun — один шаг на север: X -40, Y 31. Warp локальный и не двигает флот в блокчейне."
          : "LOCAL TEST GRID · координаты и соседние клетки тестовые, не данные SAGE. Полная карта и реальные связи секторов ещё не подключены.");
      listSectorTargets();
      renderSectorGrid();
      selectedElement.textContent = "CURRENT SECTOR · " + sectorText(state.nav && state.nav.current) + " · SELECT NEXT DESTINATION";
      startButton.disabled = true;
      resetMapScroll();
      renderGalaxyMap();
      resizeBackdrop();
      startBackdropLoop();

      const status = root.querySelector(".bcm-mini-sim-status");
      if (status) status.textContent = "WARP MAP · CURRENT " + sectorText(state.nav && state.nav.current) + " · LOCAL SIMULATION";
    }

    function resizeBackdrop() {
      const rect = backdrop.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, mobileRenderTarget ? 1 : 1.25);
      const width = Math.max(1, Math.floor(rect.width));
      const height = Math.max(1, Math.floor(rect.height));
      backdrop.width = Math.floor(width * dpr);
      backdrop.height = Math.floor(height * dpr);
      if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!state.stars.length) {
        const rng = randomFrom(0x53414745);
        const count = Math.min(150, Math.max(70, Math.floor(width * height / 5500)));
        for (let i = 0; i < count; i += 1) {
          state.stars.push({ x: rng(), y: rng(), z: rng(), size: 0.3 + rng() * 1.1, phase: rng() * Math.PI * 2 });
        }
      }
    }

    let backdropFrameId=null;
    function queueBackdropFrame() {
      if(backdropFrameId!==null||overlay.hidden||document.hidden)return;
      backdropFrameId=requestAnimationFrame(now=>{
        backdropFrameId=null;
        drawBackdrop(now);
      });
    }
    function startBackdropLoop() {
      if (overlay.hidden || !ctx || document.hidden) return;
      state.animationRunning = true;
      queueBackdropFrame();
    }
    document.addEventListener("visibilitychange",()=>{
      state.lastFrame=0;
      if(document.hidden){
        if(backdropFrameId!==null)cancelAnimationFrame(backdropFrameId);
        backdropFrameId=null;
        state.animationRunning=false;
        state.keys={};
        state.touch.left=state.touch.right=false;
      }else startBackdropLoop();
    });
    window.addEventListener("blur",()=>{
      state.keys={};
      state.touch.left=state.touch.right=false;
      state.pointerDown=false;state.pointerTarget=null;
    });

    // The course, steering and collisions run on the same active clock.
    // Ordinary slow frames advance their full interval; long suspensions
    // are capped so an inactive pilot cannot cross a series of obstacles.
    function warpActiveStep(last,now,hidden=false) {
      if(hidden)return 0;
      if(!last)return 0;
      return Math.max(0,Math.min(.12,(now-last)/1000));
    }
    function canConfirmWarpArrival(state,ticket){
      return !!ticket&&state.mode==="result"&&state.tubeSucceeded===true&&
        state.arrivalPending===ticket&&state.target===ticket.target&&state.warpLoading===ticket.run;
    }
    function warpNormalizedTime(elapsed) {
      return Math.max(0, Math.min(1, Number(elapsed || 0) / WARP_DURATION));
    }

    // Owner 11.12.2026: 12x is not enough; start faster, keep 42 seconds.
    // These are game multipliers, not physical velocities in the Star Atlas map.
    function warpSpeedMultiplier(elapsed) {
      const t = Math.pow(warpNormalizedTime(elapsed), 0.60);
      return 4 * Math.pow(6, t);
    }

    function warpCourseProgress(elapsed) {
      return (warpSpeedMultiplier(elapsed) - 4) / 20;
    }

    function warpPilotSpeed(elapsed, boosted, sectionFactor) {
      const base = warpSpeedMultiplier(elapsed);
      const envelope = Math.sin(Math.PI * warpNormalizedTime(elapsed));
      const factor = 1 + (Math.max(0.85,Math.min(1.15,Number(sectionFactor)||1))-1)*envelope;
      const cruise = Math.max(4, Math.min(24, base*factor));
      return boosted ? Math.min(30,cruise*1.4) : cruise;
    }

    function warpObstacleProgress(elapsed) {
      // Hazards approach a little more briskly than the underlying tube. Keep
      // the same endpoints and use this curve for both drawing and collisions.
      return Math.pow(warpCourseProgress(elapsed), 0.86);
    }

    // A course is composed in pilot-time, then projected onto the accelerated
    // tunnel distance. No late-game compression of the steering windows.
    function buildWarpCourse(rng) {
      const phrases = [
        ["gate", "driftSpikes", "splitGate", "boost"],
        ["sweeper", "iris", "spikes", "launcher"],
        ["splitGate", "gate", "sweeper", "boost"],
        ["spikes", "driftSpikes", "iris", "launcher"],
        ["gate", "iris", "sweeper", "boost"],
        ["sweeper", "splitGate", "driftSpikes", "launcher"]
      ];
      const startPhrase = Math.floor(rng()*phrases.length);
      const layers = [];
      let safeAngle = Math.PI/2;
      const wrap = a => Math.atan2(Math.sin(a),Math.cos(a));
      for (let section=0; section<phrases.length; section++) {
        const phrase = phrases[(section+startPhrase)%phrases.length];
        const direction = rng()<0.5 ? -1 : 1;
        for (let j=0;j<phrase.length;j++) {
          const type=phrase[j], i=layers.length;
          const at=3.0+i*(WARP_DURATION-6)/23+(rng()-0.5)*0.16;
          const delta=direction*(j===2?-1:1)*(0.42+rng()*0.48);
          safeAngle=wrap(safeAngle+delta);
          const sweepSpeed=(rng()<0.5?-1:1)*(0.55+rng()*0.38);
          // The sweep is safely perpendicular to the suggested lane at
          // contact; spikes leave that same lane clear. No forced collision.
          const sweepAngle=wrap(safeAngle+Math.PI/2-at*sweepSpeed);
          const blockedAngles=["spikes","driftSpikes"].includes(type)
            ? [-1.4,1.4,Math.PI].map(a=>wrap(safeAngle+a+(rng()-0.5)*0.18)) : [];
          const motionSpeed=0.85+rng()*.65;
          layers.push({progress:warpObstacleProgress(at),at,type,safeAngle,
            gapHalf:section===0?1.05:0.94,blockedAngles,sweepAngle,sweepSpeed,
            alternateAngle:wrap(safeAngle+direction*2.15),
            motionAmp:type==="iris"?.42:.34,motionSpeed,
            halfWindow:type==="sweeper"?.15:type==="iris"?.14:.10,
            obstacleWidth:type==="sweeper"?0.20:0.15,resolved:false});
        }
      }
      return layers;
    }

    function warpLayerCrossing(layer, elapsed, previousElapsed, previousAngle, angle) {
      if(layer.resolved || elapsed < layer.at) return null;
      const ratio=elapsed>previousElapsed ? Math.max(0,Math.min(1,(layer.at-previousElapsed)/(elapsed-previousElapsed))) : 1;
      return previousAngle+angleDifference(angle,previousAngle)*ratio;
    }

    // A bounded angular motor shared by every input source. Integrate the
    // acceleration ramp analytically so 10 and 60 FPS cover the same arc.
    function warpSteerStep(angle,velocity,steer,dt) {
      const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
      const v=clamp(Number(velocity)||0,-2.2,2.2);
      const target=-clamp(Number(steer)||0,-1,1)*2.2;
      const duration=Math.max(0,Number(dt)||0);
      const rate=Math.abs(target)<Math.abs(v)||target*v<0?14:10;
      const sign=Math.sign(target-v),ramp=Math.min(duration,Math.abs(target-v)/rate);
      const delta=v*ramp+sign*rate*ramp*ramp*.5+target*(duration-ramp);
      const next=v+sign*rate*ramp;
      return {angle:Math.atan2(Math.sin(angle+delta),Math.cos(angle+delta)),velocity:next};
    }

    // Drawing and collision use these same moving gaps and hazard edges.
    function warpLayerGeometry(layer,time) {
      const phase=(time-layer.at)*(layer.motionSpeed||1);
      const move=Math.sin(phase)*(layer.motionAmp||0);
      if(layer.type==="gate")return {gaps:[{angle:layer.safeAngle,half:layer.gapHalf}]};
      if(layer.type==="splitGate")return {gaps:[
        {angle:layer.safeAngle,half:layer.gapHalf*.88},
        {angle:layer.alternateAngle,half:.61}]};
      if(layer.type==="iris")return {gaps:[
        {angle:layer.safeAngle+move,half:layer.gapHalf-.18*Math.abs(Math.sin(phase))}]};
      if(layer.type==="sweeper"){
        const angle=layer.sweepAngle+time*layer.sweepSpeed;
        return {blocked:[{angle,half:layer.obstacleWidth},{angle:angle+Math.PI,half:layer.obstacleWidth}]};
      }
      if(layer.type==="spikes"||layer.type==="driftSpikes")return {blocked:layer.blockedAngles.map(angle=>({
        angle:angle+(layer.type==="driftSpikes"?move:0),half:layer.obstacleWidth}))};
      return {pickup:{angle:layer.safeAngle,half:layer.type==="launcher"?.68:.72}};
    }

    function warpBlockedSpans(gaps) {
      const tau=Math.PI*2,arcs=[];
      for(const gap of gaps){
        const angle=((gap.angle%tau)+tau)%tau,lo=angle-gap.half,hi=angle+gap.half;
        if(lo<0)arcs.push([lo+tau,tau],[0,hi]);
        else if(hi>tau)arcs.push([lo,tau],[0,hi-tau]);
        else arcs.push([lo,hi]);
      }
      arcs.sort((a,b)=>a[0]-b[0]);
      const result=[];let cursor=0;
      for(const [lo,hi] of arcs){if(lo>cursor)result.push([cursor,lo]);cursor=Math.max(cursor,hi);}
      if(cursor<tau)result.push([cursor,tau]);
      return result;
    }

    function warpHazardHit(layer,angle,time,shipHalf=.085) {
      const geometry=warpLayerGeometry(layer,time);
      if(geometry.gaps)return !geometry.gaps.some(g=>Math.abs(angleDifference(angle,g.angle))<=g.half-shipHalf);
      return (geometry.blocked||[]).some(g=>Math.abs(angleDifference(angle,g.angle))<g.half+shipHalf);
    }

    // A finite depth obstacle contacts the ship before and after its centre.
    // Fixed sample positions (60 Hz along the obstacle, not render frames)
    // prevent a slow frame or a late dodge from skipping an occupied interval.
    function advanceWarpLayer(layer,previousElapsed,elapsed,previousAngle,angle,angleAt) {
      if(layer.resolved)return null;
      const sample=typeof angleAt==="function"?angleAt:t=>{
        const f=elapsed>previousElapsed?Math.max(0,Math.min(1,(t-previousElapsed)/(elapsed-previousElapsed))):1;
        return previousAngle+angleDifference(angle,previousAngle)*f;
      };
      if(layer.type==="boost"||layer.type==="launcher"){
        if(warpLayerCrossing(layer,elapsed,previousElapsed,previousAngle,angle)===null)return null;
        const at=sample(layer.at),pad=warpLayerGeometry(layer,layer.at).pickup;
        layer.resolved=true;
        return {hit:false,collected:Math.abs(angleDifference(at,pad.angle))<=pad.half,angle:at};
      }
      const half=Number(layer.halfWindow)||.10,start=layer.at-half,end=layer.at+half;
      if(elapsed<start)return null;
      const intervals=Math.max(1,Math.ceil((end-start)*60));
      let index=Number(layer.sampleIndex)||0;
      while(index<=intervals){
        const t=start+(end-start)*index/intervals;
        if(t>elapsed+1e-9)break;
        const at=sample(t);
        index++;layer.sampleIndex=index;
        if(warpHazardHit(layer,at,t)){
          layer.resolved=true;
          return {hit:true,collected:false,angle:at};
        }
      }
      if(index>intervals){
        layer.resolved=true;
        return {hit:false,collected:false,angle:sample(end)};
      }
      return null;
    }

    function tubeSectionBlend(values, elapsed) {
      const count = values.length;
      const sectionDuration = WARP_DURATION / count;
      const position = Math.max(0, elapsed) / sectionDuration;
      const integer = Math.floor(position);
      const current = integer % count;
      const next = (current + 1) % count;
      const t = position - integer;
      const eased = t * t * (3 - 2 * t);
      return {
        value: values[current] + (values[next] - values[current]) * eased,
        phase: position * Math.PI * 2 / count
      };
    }

    function angleDifference(a, b) {
      return Math.atan2(Math.sin(a - b), Math.cos(a - b));
    }


    // ---------------------------------------------------------------------
    // WARP SPACE — декоративный слой Canvas 2D (фон космоса, кольца, ленты,
    // пульс). Ничего не читает и не меняет в курсе, столкновениях, скорости,
    // щитах, тайминге, управлении и звуке. Удаление блока = только пиксели.
    // ---------------------------------------------------------------------
    const warpSpace = (() => {
  /* ---------------------------------------------------------------- profiles
   * Five looks, five sets of numbers, one drawing path. `rings: 0` reproduces
   * the accepted 0.14.0 look exactly, so Class I is never forced to change.
   */
  /* Порядок = порядок в меню. «Ленты» стоят первыми и включены по умолчанию:
   * это выбор владельца, поэтому первый пункт списка и стартовый вид — одно и то же. */
  var WARP_SPACE_PROFILES = [
    { id: "ribbon",  label: "Ленты",   spokes: 12, rings: 5,  ringAlpha: 0.20, ringStep: 2, ribbon: true,  pulse: false, nebula: 0.70, planets: 2 },
    { id: "grid",    label: "Сетка",   spokes: 12, rings: 0,  ringAlpha: 0.00, ringStep: 0, ribbon: false, pulse: false, nebula: 0.55, planets: 1 },
    { id: "lattice", label: "Решётка", spokes: 12, rings: 7,  ringAlpha: 0.30, ringStep: 1, ribbon: false, pulse: false, nebula: 0.55, planets: 2 },
    { id: "dense",   label: "Плотная", spokes: 24, rings: 21, ringAlpha: 0.13, ringStep: 1, ribbon: false, pulse: false, nebula: 0.45, planets: 1 },
    { id: "pulse",   label: "Пульс",   spokes: 12, rings: 9,  ringAlpha: 0.26, ringStep: 1, ribbon: false, pulse: true,  nebula: 0.55, planets: 1, seedShift: 1, reverseMotion: true }
  ];

  var WARP_SPACE_PROFILE_INDEX = (function () {
    var map = {};
    for (var i = 0; i < WARP_SPACE_PROFILES.length; i += 1) map[WARP_SPACE_PROFILES[i].id] = i;
    return map;
  })();

  /* Which look a live Warp run gets.
   * Only visual classes I..III are live: `activeWarpVisualClass()` clamps to
   * [1,2,3] and the Class IV button ships disabled. So the variation axis is
   * "which of the five looks inside this class", seeded by the run seed that
   * the course already derives — not a new menu and not a fourth axis.
   */
  function warpSpaceProfileFor(visualClass, seed) {
    var cls = Math.max(1, Math.min(3, Number(visualClass) || 1));
    // Пулы заданы идентификаторами, а не номерами: перестановка пунктов меню
    // («Ленты» первыми) не должна менять то, какой вид выпадает заезду.
    var idx = WARP_SPACE_PROFILE_INDEX;
    var pool = cls === 1 ? ["grid", "lattice"]
      : cls === 2 ? ["lattice", "dense", "ribbon"]
        : ["dense", "ribbon", "pulse"];
    var roll = (Number(seed) >>> 0) % pool.length;
    return WARP_SPACE_PROFILES[idx[pool[roll]]];
  }

  /* ------------------------------------------------------------------ seeds */
  function makeRandom(seed, hashSeed) {
    if (typeof hashSeed === "function") return null; // caller's RNG wins
    var value = (Number(seed) >>> 0) || 1;
    return function () {
      value += 0x6D2B79F5;
      var t = value;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* -------------------------------------------------------------- cache size
   * The backdrop is painted once into an offscreen canvas and then blitted.
   * Repainting gradients and 140 stars every frame is what kills a weak
   * Android, not the blit. Scale is capped so the cache stays ~0.5 MB at 800px.
   */
  function warpSpaceQuality(w, h) {
    var px = Math.max(1, w) * Math.max(1, h);
    if (px > 1100000) return 0.34;
    if (px > 620000) return 0.45;
    return 0.55;
  }

  /* --------------------------------------------------------- backdrop painter
   * Deterministic: same seed + same size => identical pixels. Draws, in order:
   * deep gradient, galaxy band, nebula blobs, far/mid/near star layers,
   * one or two planets with a terminator and an optional thin ring.
   */
  function paintSpaceBackdrop(g, w, h, seed, profile, hashSeed) {
    var rnd = makeRandom(seed, null);
    var neb = profile && profile.nebula != null ? profile.nebula : 0.55;
    var planets = profile && profile.planets != null ? profile.planets : 1;

    var deep = g.createLinearGradient(0, 0, w * 0.35, h);
    deep.addColorStop(0, "#01030a");
    deep.addColorStop(0.45, "#050b1c");
    deep.addColorStop(1, "#01020a");
    g.fillStyle = deep;
    g.fillRect(0, 0, w, h);

    /* galaxy band: a soft diagonal wash with dust dashes */
    g.save();
    g.translate(w * 0.5, h * 0.5);
    g.rotate(-0.42);
    var band = g.createLinearGradient(0, -h * 0.34, 0, h * 0.34);
    band.addColorStop(0, "rgba(24,52,120,0)");
    band.addColorStop(0.34, "rgba(66,104,190," + (0.16 * neb) + ")");
    band.addColorStop(0.5, "rgba(150,196,255," + (0.22 * neb) + ")");
    band.addColorStop(0.66, "rgba(78,92,190," + (0.16 * neb) + ")");
    band.addColorStop(1, "rgba(24,52,120,0)");
    g.fillStyle = band;
    g.fillRect(-w, -h * 0.34, w * 2, h * 0.68);
    for (var dash = 0; dash < 90; dash += 1) {
      var dx = (rnd() - 0.5) * w * 1.9;
      var dy = (rnd() - 0.5) * h * 0.40;
      var dl = 6 + rnd() * 46;
      g.fillStyle = "rgba(198,222,255," + (0.05 + rnd() * 0.16) + ")";
      g.fillRect(dx, dy, dl, 1);
    }
    g.restore();

    /* nebula blobs */
    var tint = [[64, 140, 255], [150, 84, 220], [64, 208, 220], [230, 140, 190]];
    for (var n = 0; n < 4; n += 1) {
      var bx = (0.12 + rnd() * 0.76) * w;
      var by = (0.12 + rnd() * 0.76) * h;
      var br = (0.16 + rnd() * 0.30) * Math.min(w, h);
      var c = tint[n % tint.length];
      var blob = g.createRadialGradient(bx, by, 0, bx, by, br);
      blob.addColorStop(0, "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (0.20 * neb) + ")");
      blob.addColorStop(0.55, "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + (0.07 * neb) + ")");
      blob.addColorStop(1, "rgba(" + c[0] + "," + c[1] + "," + c[2] + ",0)");
      g.fillStyle = blob;
      g.beginPath();
      g.arc(bx, by, br, 0, Math.PI * 2);
      g.fill();
    }

    /* stars: three depth layers, one flat rect per star (no arcs: cheaper) */
    var layers = [
      { count: 150, size: 1, alpha: 0.36 },
      { count: 70, size: 1.6, alpha: 0.62 },
      { count: 22, size: 2.4, alpha: 0.92 }
    ];
    layers.forEach(function (layer) {
      for (var i = 0; i < layer.count; i += 1) {
        var sx = rnd() * w;
        var sy = rnd() * h;
        g.fillStyle = "rgba(226,240,255," + (layer.alpha * (0.55 + rnd() * 0.45)).toFixed(3) + ")";
        g.fillRect(sx, sy, layer.size, layer.size);
      }
    });

    /* planets */
    var palette = [
      ["#5b8ec9", "#11213c"],
      ["#c98a5b", "#2a1508"],
      ["#7bc9a6", "#0d2a24"]
    ];
    for (var p = 0; p < planets; p += 1) {
      var px2 = (0.10 + rnd() * 0.80) * w;
      var py2 = (0.10 + rnd() * 0.80) * h;
      var pr = (0.045 + rnd() * 0.075) * Math.min(w, h);
      var pal = palette[Math.floor(rnd() * palette.length)];
      var pl = g.createRadialGradient(px2 - pr * 0.32, py2 - pr * 0.34, pr * 0.1, px2, py2, pr);
      pl.addColorStop(0, pal[0]);
      pl.addColorStop(0.72, pal[1]);
      pl.addColorStop(1, "#02040b");
      g.fillStyle = pl;
      g.beginPath();
      g.arc(px2, py2, pr, 0, Math.PI * 2);
      g.fill();
      if (rnd() > 0.55) {
        g.strokeStyle = "rgba(190,224,255,0.22)";
        g.lineWidth = Math.max(1, pr * 0.10);
        g.beginPath();
        g.ellipse(px2, py2, pr * 1.7, pr * 0.42, -0.35, 0, Math.PI * 2);
        g.stroke();
      }
    }
    return g;
  }

  /* Build (or reuse) the offscreen cache. Returns { canvas, w, h, scale }. */
  function createSpaceBackdropCache(w, h, seed, profile, makeCanvas, hashSeed) {
    var scale = warpSpaceQuality(w, h);
    var cw = Math.max(2, Math.round(w * scale));
    var ch = Math.max(2, Math.round(h * scale));
    var canvas = makeCanvas(cw, ch);
    var g = canvas.getContext("2d");
    paintSpaceBackdrop(g, cw, ch, seed, profile, hashSeed);
    return { canvas: canvas, w: cw, h: ch, scale: scale, seed: seed, id: profile && profile.id };
  }

  /* One blit + a slow sine drift. Sine, not modulo: a wrapped nebula would
   * jump at the seam, a bounded sine never does. */
  function drawSpaceBackdrop(g, cache, w, h, t) {
    if (!cache || !cache.canvas) return;
    var drift = Math.sin(t * 0.045) * w * 0.008;
    var rise = Math.cos(t * 0.031) * h * 0.006;
    g.drawImage(cache.canvas, drift - w * 0.004, rise - h * 0.003, w * 1.008, h * 1.008);
  }

  /* --------------------------------------------------------------- palettes
   * Two colour sets per visual class: A is the approved 0.14.0 look, B is the
   * "перевёрнутая" variant. Between them is a continuous parameter `mix`.
   *
   * Hard requirement: at mix = 0 the produced strings are byte-identical to
   * what 0.14.0 draws, INCLUDING the moving light pattern. The wall animation
   * lives in `shimmer` and `light`, so both sets carry the same modulation
   * terms and the modulation is added AFTER blending — that keeps the panels
   * moving exactly as approved at every point of the transition.
   */
  var WARP_SPACE_PALETTES = {
    /* Classes I and II share the same wall formula in 0.14.0. */
    1: {
      a: {
        fillBase: [8, 20, 31], fillShim: [8, 18, 22], fillLight: [2, 12, 18],
        seamThick: [110, 239, 246], seamThickA: 0.72,
        seamThin: [110, 191, 210], seamThinA: 0.25,
        accent: [190, 255, 255], accentA: 1,
        ring: [122, 232, 255]
      },
      b: {
        fillBase: [86, 196, 214], fillShim: [8, 18, 22], fillLight: [2, 12, 18],
        seamThick: [235, 252, 255], seamThickA: 0.72,
        seamThin: [214, 240, 250], seamThinA: 0.25,
        accent: [255, 255, 255], accentA: 1,
        ring: [240, 252, 255]
      }
    },
    /* Второй режим носит ФИОЛЕТОВЫЕ настройки третьего — прямое указание
     * владельца («сделай ему фиолетовые настройки третьего»). Значения взяты
     * один в один из набора класса III, поэтому «второй» и «третий» отличаются
     * не цветом, а ходом коридора: класс II разворачивает видимое движение.
     * Исключение из правила «mix 0 = 0.14.0 бит в бит» — только для класса II;
     * класс I остаётся эталоном, по нему и сверяется совместимость. */
    2: {
      a: {
        fillBase: [17, 12, 34], fillShim: [12, 8, 28], fillLight: [3, 5, 12],
        seamThick: [189, 139, 246], seamThickA: 0.86,
        seamThin: [131, 96, 184], seamThinA: 0.36,
        accent: [230, 205, 255], accentA: 1,
        ring: [189, 139, 246]
      },
      b: {
        fillBase: [124, 86, 186], fillShim: [12, 8, 28], fillLight: [3, 5, 12],
        seamThick: [244, 232, 255], seamThickA: 0.86,
        seamThin: [222, 206, 250], seamThinA: 0.36,
        accent: [255, 248, 255], accentA: 1,
        ring: [244, 232, 255]
      }
    },
    3: {
      a: {
        fillBase: [17, 12, 34], fillShim: [12, 8, 28], fillLight: [3, 5, 12],
        seamThick: [189, 139, 246], seamThickA: 0.86,
        seamThin: [131, 96, 184], seamThinA: 0.36,
        accent: [230, 205, 255], accentA: 1,
        ring: [189, 139, 246]
      },
      b: {
        fillBase: [124, 86, 186], fillShim: [12, 8, 28], fillLight: [3, 5, 12],
        seamThick: [244, 232, 255], seamThickA: 0.86,
        seamThin: [222, 206, 250], seamThinA: 0.36,
        accent: [255, 248, 255], accentA: 1,
        ring: [244, 232, 255]
      }
    }
  };

  /* B inverts the WALL, not the lines. Inverting both cannot be animated
   * continuously: a line that starts brighter than the wall and ends darker
   * must equal the wall colour at some instant and would vanish there. */

  /* Положительный остаток.
   * Под «Пульсом» стенка идёт назад, поэтому `t` отрицательное, а `% 1` в JS
   * сохраняет знак: получались отрицательные фазы, отрицательные радиусы и
   * `ctx.arc()` с ними — в браузере это IndexSizeError и мёртвый кадр.
   * Именно это и было «пульс сломан». Теперь фаза всегда 0..1. */
  function wrap01(v) {
    var n = Number(v);
    if (!isFinite(n)) return 0;
    var m = n % 1;
    return m < 0 ? m + 1 : m;
  }

  function clampUnit(v) {
    var n = Number(v);
    if (!isFinite(n)) return 0;
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  function lerpChannel(a, b, k) {
    return a + (b - a) * k;
  }

  function mixRgb(from, to, k) {
    return [
      Math.round(lerpChannel(from[0], to[0], k)),
      Math.round(lerpChannel(from[1], to[1], k)),
      Math.round(lerpChannel(from[2], to[2], k))
    ];
  }

  /* Rec. 709 luminance, 0..255 */
  function relativeLuminance(rgb) {
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  }

  /* ------------------------------------------------------- радужный перелив
   * «Зачем ограничиваться одним цветом» — незачем. Технология перелива та же,
   * что уже работает (непрерывный ping-pong + волна по поверхности), но
   * отображается она не в отрезок A->B, а в цветовой круг.
   *
   * Как это читается на стенке: панель берёт свой оттенок из hue-круга, сдвиг
   * вдоль поверхности (`spread`) даёт диагональные полосы, а общий mix гонит
   * всю радугу по кругу за период перелива. Получается то же «переливание»,
   * что на Rainbow Photoli: цвет течёт по поверхности, а не переключается.
   *
   * Порядок цветов — натуральный спектральный (красный -> жёлтый -> зелёный ->
   * голубой -> синий -> фиолетовый), а не два конца. Числа подобраны так, чтобы
   * стенка оставалась тёмной (иначе она перестаёт читаться как коридор), а шов
   * и акцент — светлыми: контраст «линия ярче стенки» обязан сохраняться.
   */
  var WARP_SPACE_RAINBOW = {
    // Классы различаются насыщенностью и стартовой точкой круга, а не одним цветом.
    1: { hue: 0.50, sat: 0.78, spread: 0.55, wallL: 0.115, seamL: 0.66, accentL: 0.90 },
    2: { hue: 0.74, sat: 0.74, spread: 0.62, wallL: 0.125, seamL: 0.66, accentL: 0.90 },
    3: { hue: 0.90, sat: 0.80, spread: 0.48, wallL: 0.130, seamL: 0.68, accentL: 0.92 }
  };

  function rainbowPhaseIsSet(value) {
    return value != null && isFinite(Number(value));
  }

  function normalizeHue(h) {
    var v = Number(h);
    if (!isFinite(v)) return 0;
    v = v % 1;
    return v < 0 ? v + 1 : v;
  }

  /* HSL -> RGB. Без зависимостей и без hsla-строк: цвет нужен массивом,
   * потому что к нему ещё прибавляется модуляция огоньков. */
  function hslToRgb(h, s, l) {
    var hue = normalizeHue(h);
    var sat = clampUnit(s);
    var light = clampUnit(l);
    var a = sat * Math.min(light, 1 - light);
    function channel(n) {
      var k = (n + hue * 12) % 12;
      var v = light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
      return Math.round(v * 255);
    }
    return [channel(0), channel(8), channel(4)];
  }

  /* Полный набор цветов на заданной фазе. `shade` — сдвиг оттенка внутри
   * набора, чтобы шов не сливался со стенкой в один тон. */
  function warpSpaceRainbowPalette(visualClass, mix, rainbowPhase) {
    var cls = Math.max(1, Math.min(3, Number(visualClass) || 1));
    var cfg = WARP_SPACE_RAINBOW[cls];
    var phase = Number(rainbowPhase);
    if (!isFinite(phase)) phase = 0;
    var hue = normalizeHue(cfg.hue + clampUnit(mix) + phase * cfg.spread);
    var sat = cfg.sat;
    return {
      fill: hslToRgb(hue, sat * 0.92, cfg.wallL),
      seamThick: hslToRgb(hue + 0.035, sat, cfg.seamL),
      seamThin: hslToRgb(hue - 0.035, sat * 0.82, Math.max(0.16, cfg.seamL - 0.34)),
      accent: hslToRgb(hue + 0.09, Math.min(1, sat + 0.12), cfg.accentL),
      ring: hslToRgb(hue + 0.02, sat * 0.9, cfg.seamL - 0.08),
      hue: hue
    };
  }

  function paletteSet(visualClass) {
    var cls = Math.max(1, Math.min(3, Number(visualClass) || 1));
    return WARP_SPACE_PALETTES[cls];
  }

  /* Wall panel colour.
   * `shimmer` and `light` are the 0.14.0 animation inputs (0..1 each), passed
   * through untouched, so the moving light cells and the continuous shimmer
   * keep their approved tempo and phase at every mix value.
   *
   * Пятый аргумент — фаза радуги. Если она задана, базовый цвет берётся из
   * цветового круга (см. WARP_SPACE_RAINBOW), а модуляция shimmer/light
   * остаётся прежней: огоньки на стенке продолжают ходить с тем же темпом. */
  function warpSpacePanelRgb(visualClass, shimmer, light, mix, rainbowPhase) {
    var set = paletteSet(visualClass);
    var k = clampUnit(mix);
    var sh = isFinite(shimmer) ? shimmer : 0;
    var li = isFinite(light) ? light : 0;
    var out = [0, 0, 0];
    if (rainbowPhaseIsSet(rainbowPhase)) {
      // Радуга модулируется по СВЕТЛОТЕ того же оттенка, а не прибавкой
      // фиксированных RGB: иначе огоньки уводили бы красную стенку в бирюзу.
      // Огоньки от этого не исчезают — они идут как более светлые пятна
      // своего же оттенка, с прежним темпом shimmer/light.
      var cfg = WARP_SPACE_RAINBOW[Math.max(1, Math.min(3, Number(visualClass) || 1))];
      var pal = warpSpaceRainbowPalette(visualClass, k, rainbowPhase);
      var lit = cfg.wallL + sh * 0.042 + li * 0.055;
      return hslToRgb(pal.hue, Math.min(1, cfg.sat * (0.90 + sh * 0.10 + li * 0.05)),
        lit > 0.34 ? 0.34 : lit);
    }
    var base = warpSpacePaletteAt(visualClass, k).fill;
    for (var i = 0; i < 3; i += 1) {
      var value = base[i] + sh * set.a.fillShim[i] + li * set.a.fillLight[i];
      var v = Math.round(value);
      out[i] = v < 0 ? 0 : v > 255 ? 255 : v;
    }
    return out;
  }

  function warpSpacePanelCss(visualClass, shimmer, light, mix, rainbowPhase) {
    return "rgba(" + rgbCss(warpSpacePanelRgb(visualClass, shimmer, light, mix, rainbowPhase)) + ",0.98)";
  }

  function warpSpaceSeamRgb(visualClass, kind, mix) {
    var set = paletteSet(visualClass);
    var k = clampUnit(mix);
    var key = kind === "thin" ? "seamThin" : "seamThick";
    return mixRgb(set.a[key], set.b[key], k);
  }

  function warpSpaceSeamCss(visualClass, kind, mix, rainbowPhase) {
    var set = paletteSet(visualClass);
    var alpha = kind === "thin" ? set.a.seamThinA : set.a.seamThickA;
    if (rainbowPhaseIsSet(rainbowPhase)) {
      var pal = warpSpaceRainbowPalette(visualClass, clampUnit(mix), rainbowPhase);
      return rgbaCss(kind === "thin" ? pal.seamThin : pal.seamThick, alpha);
    }
    return rgbaCss(warpSpaceSeamRgb(visualClass, kind, mix), alpha);
  }

  function warpSpaceAccentCss(visualClass, mix, rainbowPhase) {
    var set = paletteSet(visualClass);
    if (rainbowPhaseIsSet(rainbowPhase)) {
      return rgbaCss(warpSpaceRainbowPalette(visualClass, clampUnit(mix), rainbowPhase).accent, set.a.accentA);
    }
    return rgbaCss(mixRgb(set.a.accent, set.b.accent, clampUnit(mix)), set.a.accentA);
  }

  function warpSpaceRingRgb(visualClass, mix, rainbowPhase) {
    var set = paletteSet(visualClass);
    if (rainbowPhaseIsSet(rainbowPhase)) {
      return warpSpaceRainbowPalette(visualClass, clampUnit(mix), rainbowPhase).ring;
    }
    return mixRgb(set.a.ring, set.b.ring, clampUnit(mix));
  }

  /* Blended base colours without modulation, for rings and for tests.
   * Если задана фаза радуги — возвращается цвет с цветового круга: радужный
   * перелив вместо перехода между двумя наборами. */
  function warpSpacePaletteAt(visualClass, mix, rainbowPhase) {
    if (rainbowPhaseIsSet(rainbowPhase)) {
      return warpSpaceRainbowPalette(visualClass, clampUnit(mix), rainbowPhase);
    }
    var set = paletteSet(visualClass);
    var k = clampUnit(mix);
    return {
      fill: mixRgb(set.a.fillBase, set.b.fillBase, k),
      seamThick: warpSpaceSeamRgb(visualClass, "thick", k),
      seamThin: warpSpaceSeamRgb(visualClass, "thin", k),
      accent: mixRgb(set.a.accent, set.b.accent, k),
      ring: warpSpaceRingRgb(visualClass, k)
    };
  }

  /* Spatial wave: at a given point of the surface the local mix runs ahead of
   * the global one, so the colour change travels along the tunnel instead of
   * fading everywhere at the same instant. */
  function warpSpaceFlowMix(mix, spatialPhase, t, amplitude) {
    var amp = amplitude == null ? 0.20 : amplitude;
    var wave = Math.sin((spatialPhase || 0) * Math.PI * 2 - (t || 0) * 0.9);
    return clampUnit(clampUnit(mix) + wave * amp * 0.5);
  }

  /* Ease for the transition itself: soft start and stop. */
  function warpSpaceEase(k) {
    var v = clampUnit(k);
    return v * v * (3 - 2 * v);
  }

  /* Ping-pong 0..1..0 so an unattended flow breathes between A and B. */
  function warpSpacePingPong(t, period) {
    var p = period && period > 0 ? period : 9;
    return 0.5 - 0.5 * Math.cos(((t || 0) / p) * Math.PI * 2);
  }

  function rgbCss(rgb) {
    return Math.round(rgb[0]) + "," + Math.round(rgb[1]) + "," + Math.round(rgb[2]);
  }

  function rgbaCss(rgb, alpha) {
    var a = alpha == null ? 1 : alpha;
    return "rgba(" + rgbCss(rgb) + "," + a + ")";
  }

  /* Под «Пульсом» космос другой и стенка идёт в обратную сторону.
   * Направление берётся как XOR с классовым: класс II в 0.14.0 уже разворачивает
   * видимый ход коридора, а профиль с reverseMotion разворачивает его ещё раз,
   * поэтому «два разворота» дают нормальный ход, а не двойное отрицание вслепую. */
  function warpSpaceSeedFor(seed, profile) {
    var base = Number(seed) >>> 0;
    if (!profile || !profile.seedShift) return base;
    return (base + Math.imul(profile.seedShift, 0x9E3779B1)) >>> 0;
  }

  function warpSpaceDirectionFor(visualClass, profile) {
    var reversedByClass = (Number(visualClass) || 1) === 2;
    var reversedByProfile = !!(profile && profile.reverseMotion);
    return reversedByClass !== reversedByProfile ? -1 : 1;
  }

  /* Тир качества.
   *
   * Две поправки после наблюдения в браузере:
   *  1. Панели НЕ урезаются. Уменьшение panelCount с 18 до 13 превращало
   *     круглое сечение в гранёную «бочку» — это читалось как баг, а не как
   *     экономия. Режем только глубину и сэмплы, силуэт остаётся прежним.
   *  2. Решение принимается по устойчивому замеру: одиночный медленный кадр
   *     (переключение вкладки, первый кадр после кэша) не должен понижать
   *     качество. Нужно не меньше 45 подряд медленных кадров подряд.
   */
  function warpSpaceTier(avgFrameMs, slowStreak) {
    var ms = Number(avgFrameMs);
    if (!isFinite(ms) || ms <= 0) return "high";
    var streak = Number(slowStreak) || 0;
    if (ms > 26 && streak >= 45) return "low";
    return "high";
  }

  /* Геометрия НЕ зависит от тира.
   *
   * История: сначала я резал число панелей (18 -> 13), и круглое сечение
   * становилось гранёной «бочкой». Потом резал глубину (23 -> 18) — на классе III
   * с его 12 панелями это дало «купол» из крупных плоских граней. Оба раза
   * экономия ломала силуэт.
   *
   * Теперь силуэт одинаков во всех тирах: глубина 23, панелей 18 (III тоже 18).
   * Экономия берётся только там, где не видно: отсечение субпиксельных панелей,
   * меньше точек у колец, фон в кэше мельче.
   */
  function warpSpaceTierParams(tier) {
    return tier === "low"
      ? { ringAlphaScale: 0.8, backdropScale: 0.34, cullScale: 3.2 }
      : { ringAlphaScale: 1, backdropScale: null, cullScale: 1.6 };
  }

  /* Плавная смена направления: без этого переключение вида разворачивает
   * стенку за один кадр, и она «телепортируется». */
  function warpSpaceDirectionRamp(current, target, dt) {
    var cur = Number(current);
    if (!isFinite(cur)) cur = target >= 0 ? 1 : -1;
    var tgt = target >= 0 ? 1 : -1;
    var k = Math.min(1, (Number(dt) || 0) * 3.2);
    var next = cur + (tgt - cur) * k;
    if (Math.abs(next - tgt) < 0.02) next = tgt;
    return next;
  }

  /* ------------------------------------------------------------- sketches
   * Шесть векторных обоев из mini-sim/assets/scetchs. Они статические: в каждом
   * 300–620 элементов и по три feGaussianBlur, поэтому растеризация стоит
   * заметно дороже процедурного фона. Отсюда правила:
   *  - растеризуем ОДИН раз в offscreen-кэш, как и процедурный фон;
   *  - делаем это в паузе (предзагрузка), а не в кадре перехода;
   *  - пока картинка не готова, показываем процедурный фон — экран не пустует;
   *  - если загрузка не удалась, остаёмся на процедурном без ошибок.
   */
  var WARP_SPACE_SKETCHES = [
    "01-star-tunnel.svg",
    "02-particle-seed.svg",
    "03-energy-waves.svg",
    "04-scan-transition.svg",
    "05-deep-parallax.svg",
    "06-portal-shift.svg"
  ];

  function warpSpaceSketchFor(index) {
    var n = Math.max(0, Math.floor(Number(index) || 0));
    return WARP_SPACE_SKETCHES[n % WARP_SPACE_SKETCHES.length];
  }

  /* Cover-подгонка: картинка заполняет кадр целиком без полей, лишнее режется. */
  function warpSpaceCoverRect(iw, ih, cw, ch) {
    var sw = Math.max(1, Number(iw) || 1);
    var sh = Math.max(1, Number(ih) || 1);
    var scale = Math.max(cw / sw, ch / sh);
    var w = sw * scale;
    var h = sh * scale;
    return { x: (cw - w) * 0.5, y: (ch - h) * 0.5, w: w, h: h };
  }

  /* Готовит кэш из уже загруженной картинки. Возвращает объект той же формы,
   * что и процедурный кэш, поэтому растворение работает с любым источником. */
  function createSketchCache(image, w, h, makeCanvas, scale) {
    var q = isFinite(scale) && scale > 0 ? Number(scale) : warpSpaceQuality(w, h);
    var cw = Math.max(2, Math.round(w * q));
    var ch = Math.max(2, Math.round(h * q));
    var canvas = makeCanvas(cw, ch);
    var g = canvas.getContext("2d");
    g.fillStyle = "#01030a";
    g.fillRect(0, 0, cw, ch);
    var iw = image && (image.naturalWidth || image.width) || 1600;
    var ih = image && (image.naturalHeight || image.height) || 900;
    var rect = warpSpaceCoverRect(iw, ih, cw, ch);
    g.drawImage(image, rect.x, rect.y, rect.w, rect.h);
    return { canvas: canvas, w: cw, h: ch, scale: q, id: "sketch" };
  }

  /* ------------------------------------------------------- cycling seeds
   * Фон не меняется «сам по себе» и не режется жёстким срезом: он проходит
   * цикл из спецификации — 3 с переход частицами, 4,5 с пауза, 7,5 с полный
   * цикл. Порядок seed детерминированный, производный от seed заезда, поэтому
   * повторный вход в тот же заезд даёт тот же ряд фонов.
   */
  /* Полный цикл 18 с: 3 с переход частицами + 15 с паузы.
   * Переход укоротить нельзя без потери читаемости (3 с — минимум, при котором
   * разлёт успевает прочитаться как движение, а не как рябь), поэтому растёт
   * именно пауза. Значения вынесены в конфиг, а не зашиты в цикл. */
  /* Полный цикл 18 с. По умолчанию границы переходов сидят на тактовой сетке:
   * при 120 BPM такт = 2 с, значит переход 2 с = 1 такт и пауза 16 с = 8 тактов,
   * итого ровно 9 тактов. Переход, который начинается на сильной доле, читается
   * как часть музыки, а не как случайная вспышка.
   *
   * ВАЖНО про AUDIO FREEZE: звук здесь не трогается вообще. Мы только выравниваем
   * ФАЗУ КАРТИНКИ по постоянному BPM, взятого как константа. Ни одного аудиофайла
   * не создаётся, не меняется и не запускается.
   */
  /* 142 BPM — точный показатель, названный владельцем. При нём такт = 240/142 =
   * 1.6901 с, переход = ровно 1 такт, а весь цикл ложится в 11 тактов =
   * 18.59 с (по-прежнему «около 18 секунд», но теперь сетка не «примерно»,
   * а точно по темпу). Значение 120 остаётся доступным и даёт прежние
   * 2.00 / 16.00 / 18.00 — сетка от этого не меняется. */
  var WARP_SPACE_CYCLE = { transition: 2, hold: 16, period: 18, bpm: 142 };

  /* Длина такта в секундах для 4/4. */
  function warpSpaceBarSeconds(bpm) {
    var b = Number(bpm);
    if (!isFinite(b) || b <= 0) b = 120;
    return 240 / b;
  }

  /* Подгоняет длительности под целое число тактов, сохраняя общий период 18 с. */
  function warpSpaceBeatAligned(total, bpm) {
    var bar = warpSpaceBarSeconds(bpm);
    var bars = Math.max(1, Math.round((Number(total) || 18) / bar));
    var period = bars * bar;
    var transitionBars = Math.max(1, Math.round(1));
    return {
      bar: bar,
      bars: bars,
      period: period,
      transition: bar * transitionBars,
      hold: period - bar * transitionBars
    };
  }

  function warpSpaceCycleConfig(transition, hold, bpm) {
    var t = Number(transition);
    var h = Number(hold);
    var bars = Number(bpm);
    if (isFinite(bars) && bars > 0) {
      var aligned = warpSpaceBeatAligned(
        (isFinite(t) && t > 0 ? t : WARP_SPACE_CYCLE.transition) +
        (isFinite(h) && h >= 0 ? h : WARP_SPACE_CYCLE.hold), bars);
      return {
        transition: aligned.transition,
        hold: aligned.hold,
        period: aligned.period,
        bpm: bars,
        bar: aligned.bar,
        bars: aligned.bars
      };
    }
    return {
      transition: isFinite(t) && t > 0 ? t : WARP_SPACE_CYCLE.transition,
      hold: isFinite(h) && h >= 0 ? h : WARP_SPACE_CYCLE.hold,
      period: (isFinite(t) && t > 0 ? t : WARP_SPACE_CYCLE.transition) +
              (isFinite(h) && h >= 0 ? h : WARP_SPACE_CYCLE.hold)
    };
  }

  /* Фаза внутри такта 0..1 — для синхронизации вспышек и скорости разлёта. */
  function warpSpaceBeatPhase(elapsed, bpm) {
    var bar = warpSpaceBarSeconds(bpm);
    var e = Math.max(0, Number(elapsed) || 0);
    var v = (e / bar) % 1;
    return v < 0 ? v + 1 : v;
  }

  /* N-й seed ряда. Не «случайная картинка»: чистая функция от базового seed. */
  function warpSpaceNextSeed(seed, index) {
    var base = (Number(seed) >>> 0) || 1;
    var n = Math.max(0, Math.floor(Number(index) || 0));
    var v = base + Math.imul(n + 1, 0x9E3779B1);
    v >>>= 0;
    v ^= v >>> 15;
    v = Math.imul(v, 0x85EBCA6B) >>> 0;
    v ^= v >>> 13;
    return v >>> 0;
  }

  /* Состояние цикла в момент elapsed.
   * remaining — сколько секунд осталось до прибытия; переход, который не успеет
   * дорисоваться, не начинается. Это и есть «не использовать произвольный
   * таймер вместо реального события прибытия»: окно закрывается по времени
   * заезда, а событие прибытия просто обнуляет remaining.
   */
  function warpSpaceCycleAt(elapsed, config, remaining) {
    var cfg = config || WARP_SPACE_CYCLE;
    var e = Math.max(0, Number(elapsed) || 0);
    var left = remaining == null ? Infinity : Math.max(0, Number(remaining) || 0);
    var index = Math.floor(e / cfg.period);
    var within = e - index * cfg.period;
    if (within < cfg.hold) {
      return { phase: "hold", from: index, to: index, k: 0, index: index, remaining: left };
    }
    var k = (within - cfg.hold) / cfg.transition;
    if (k > 1) k = 1;
    // Переход не стартует, если до прибытия меньше его длительности.
    if (left < cfg.transition * (1 - k)) {
      return { phase: "hold", from: index, to: index, k: 0, index: index, remaining: left };
    }
    return { phase: "transition", from: index, to: index + 1, k: k, index: index, remaining: left };
  }

  /* ---------- случайный ритм: пауза ~2 с, дальше сам разнообразит ----------
   * Владельцу не нужна привязка к тактам: «сама разнообразность эффективно».
   * Поэтому ритм больше не выровнен по музыке, а идёт короткими отрезками —
   * ~2 с паузы и ~6.75 с перехода (прежние 0.9 с, растянутые в 7.5 раза),
   * каждый раз чуть разные (±джиттер), и каждый
   * переход берёт СЛУЧАЙНЫЙ способ из всех шести, случайную силу и следующую
   * по порядку сцену. Способ выбирается «мешком»: все шесть видов выпадают по
   * одному разу за круг, но в случайном порядке, и подряд два одинаковых не
   * встают — так разнообразие видно сразу, без повторов и без залипания.
   *
   * Всё это по-прежнему ЧИСТАЯ функция от elapsed: таблица отрезков строится
   * детерминированно из seed, поэтому кадр можно пересчитать с любого момента,
   * а тест — сравнить два прогона.
   */
  var WARP_SPACE_RANDOM = {
    hold: 2, holdJitter: 0.4,
    transition: 6.75, transitionJitter: 1.875,
    powerMin: 1, powerMax: 2.5,
    seed: 0x5F3A21C7
  };

  var randomCycleCache = { key: "", segs: [], bag: null, prevKind: null, rnd: null, upto: 0 };

  function randomCycleOpts(opts) {
    var o = opts || {};
    function num(v, fallback, min) {
      var n = Number(v);
      return isFinite(n) && n >= min ? n : fallback;
    }
    return {
      hold: num(o.hold, WARP_SPACE_RANDOM.hold, 0.1),
      holdJitter: num(o.holdJitter, WARP_SPACE_RANDOM.holdJitter, 0),
      transition: num(o.transition, WARP_SPACE_RANDOM.transition, 0.1),
      transitionJitter: num(o.transitionJitter, WARP_SPACE_RANDOM.transitionJitter, 0),
      powerMin: num(o.powerMin, WARP_SPACE_RANDOM.powerMin, 0),
      powerMax: num(o.powerMax, WARP_SPACE_RANDOM.powerMax, 0),
      seed: (Number(o.seed) >>> 0) || WARP_SPACE_RANDOM.seed
    };
  }

  function randomCycleKey(o) {
    return [o.hold, o.holdJitter, o.transition, o.transitionJitter,
      o.powerMin, o.powerMax, o.seed].join("|");
  }

  function randomCycleStep(cache, o) {
    var ids = warpSpaceTransitionIds();
    var n = ids.length;
    var index = cache.segs.length;
    var rnd = cache.rnd;
    if (index % n === 0) {
      var bag = ids.slice();
      for (var a = bag.length - 1; a > 0; a -= 1) {
        var b = Math.floor(rnd() * (a + 1));
        if (b < 0) b = 0;
        if (b > a) b = a;
        var tmp = bag[a]; bag[a] = bag[b]; bag[b] = tmp;
      }
      // два одинаковых подряд на стыке кругов — единственный заметный «сбой»
      if (cache.prevKind && bag[0] === cache.prevKind && bag.length > 1) {
        var first = bag[0]; bag[0] = bag[1]; bag[1] = first;
      }
      cache.bag = bag;
    }
    var kind = cache.bag[index % n];
    if (ids.indexOf(kind) < 0) kind = ids[0];
    cache.prevKind = kind;

    var hold = o.hold + (rnd() * 2 - 1) * o.holdJitter;
    if (hold < 0.25) hold = 0.25;
    var trans = o.transition + (rnd() * 2 - 1) * o.transitionJitter;
    if (trans < 0.3) trans = 0.3;
    var power = o.powerMin + rnd() * (o.powerMax - o.powerMin);

    var prev = cache.segs[index - 1];
    var start = prev ? prev.start + prev.hold + prev.transition : 0;
    cache.segs.push({
      index: index, from: index, to: index + 1,
      start: start, hold: hold, transition: trans,
      kind: kind, power: power
    });
    cache.upto = start + hold + trans;
    return cache.segs[index];
  }

  function randomCycleReady(opts, upto) {
    var o = randomCycleOpts(opts);
    var key = randomCycleKey(o);
    if (randomCycleCache.key !== key) {
      randomCycleCache = {
        key: key, segs: [], bag: null, prevKind: null,
        rnd: makeRandom(o.seed, null), upto: 0
      };
    }
    // Потолок на перебор: даже если elapsed пришёл абсурдно большой, кадр
    // не должен зависнуть в цикле на тысячу отрезков.
    var guard = 0;
    while (randomCycleCache.upto <= upto && guard < 20000) {
      randomCycleStep(randomCycleCache, o);
      guard += 1;
    }
    return randomCycleCache;
  }

  function warpSpaceRandomCycleAt(elapsed, opts, remaining) {
    var o = randomCycleOpts(opts);
    var e = Math.max(0, Number(elapsed) || 0);
    var left = remaining == null ? Infinity : Math.max(0, Number(remaining) || 0);
    var cache = randomCycleReady(o, e);
    var segs = cache.segs;
    var at = segs.length - 1;
    for (var i = 0; i < segs.length; i += 1) {
      var end = segs[i].start + segs[i].hold + segs[i].transition;
      if (e < end) { at = i; break; }
    }
    var seg = segs[at];
    var within = e - seg.start;
    var isHold = within < seg.hold;
    var k = isHold ? 0 : (within - seg.hold) / seg.transition;
    if (k > 1) k = 1;
    if (!isHold && left < seg.transition * (1 - k)) isHold = true, k = 0;
    return {
      phase: isHold ? "hold" : "transition",
      from: seg.from,
      to: seg.to,
      k: k,
      index: seg.from,
      kind: seg.kind,
      power: seg.power,
      start: seg.start,
      hold: seg.hold,
      transition: seg.transition,
      period: seg.hold + seg.transition,
      remaining: left
    };
  }

  /* Раскладка ближайших переходов — для панели и для тестов. */
  function warpSpaceRandomCyclePlan(opts, count) {
    var o = randomCycleOpts(opts);
    var n = Math.max(1, Math.floor(Number(count) || 1));
    var cache = randomCycleReady(o, 0);
    while (cache.segs.length < n) randomCycleStep(cache, o);
    return cache.segs.slice(0, n).map(function (seg) {
      return {
        index: seg.index, start: seg.start, hold: seg.hold,
        transition: seg.transition, kind: seg.kind, power: seg.power
      };
    });
  }

  /* Прямоугольники ячеек для растворения. Считаются один раз на переход. */
  function warpSpaceCellField(cols, rows, seed) {
    var n = Math.max(1, cols | 0) * Math.max(1, rows | 0);
    var rnd = makeRandom(((Number(seed) >>> 0) || 1) ^ 0x51ED270B, null);
    var cells = new Array(n);
    for (var i = 0; i < n; i += 1) {
      var cx = i % cols;
      var cy = Math.floor(i / cols);
      var nx = (cx + 0.5) / cols - 0.5;
      var ny = (cy + 0.5) / rows - 0.5;
      var len = Math.sqrt(nx * nx + ny * ny) || 0.0001;
      cells[i] = {
        col: cx,
        row: cy,
        ux: nx / len,
        uy: ny / len,
        spin: (rnd() * 2 - 1) * 0.9,
        delay: rnd() * 0.35,
        spread: 0.55 + rnd() * 0.9
      };
    }
    return cells;
  }

  /* ------------------------------------------------------- пиксель перехода
   * Раньше сетка перехода была зашита: 12x7 / 18x10 / 26x15. Это одинаково
   * плохо с двух сторон: на телефоне с DPR 3 клетка 18x10 — это всё равно
   * крупный «конфетти», а на нормальном ПК та же сетка — заведомо грубая
   * мозаика, хотя железо тянет на порядок мельче.
   *
   * Теперь сетка задаётся БЮДЖЕТОМ КЛЕТОК, а не готовой парой чисел.
   * Клетки держим квадратными и ограничиваем снизу 3 пикселями кадра:
   * мельче всё равно не видно, а blit стоит столько же.
   *
   * Стоимость кадра перехода = 2 * (cols * rows) drawImage (уходящая +
   * приходящая картинка). Отсюда все числа ниже: 84 клетки на слабом
   * устройстве, 5184 на обычном ПК.
   */
  var WARP_SPACE_ASTEROIDS = {
    large: { px: 160, minPx: 26, maxPx: 92, scale: 0.30, damage: 15 },
    medium: { px: 112, minPx: 14, maxPx: 46, scale: 0.20, damage: 8 },
    small: { px: 80, minPx: 7, maxPx: 20, scale: 0.12, damage: 3 },
    // Поток камней НА игрока. В геометрии трубы БОЛЬШИЙ радиус — это КАМЕРА,
    // а малый — точка схода (radiusX растёт с глубиной, корабль висит на 0.92).
    // Поэтому «на нас» = глубина РАСТЁТ: камень выходит из точки схода, растёт
    // и уходит за камеру. Ревизия 24 гнала глубину вниз — визуально это «внутрь
    // воронки», ровно то, на что указал владелец.
    flow: 0.115,     // долей глубины в секунду: весь путь ≈ 8.3 с
    spinMax: 0.35,   // радиан в секунду, верхняя граница вращения камня
    shipDepth: 0.92  // глубина корабля: на ней камень проходит мимо (касание)
  };

  var WARP_SPACE_ASTEROID_SLOTS = 30;
  var asteroidSlotCache = {};
  /* Когда камень последний раз коснулся корабля (по слоту, в секундах).
   * Нужно из-за дробления кадра: шаг dt приходит от игры, а фактический шаг
   * кадров чуть другой — у самой границы 0.92 пересечение засчитывалось два
   * кадра подряд, то есть ОДИН камень «бил» дважды. За 12 с это давало
   * двойные касания — те самые «не корректные касания».
   * Камень проходит плоскость корабля раз в оборот потока (~8.3 с), поэтому
   * порог 1 с ничего настоящего не съедает. */
  var asteroidCrossCache = { key: "", at: {} };
  var ASTEROID_CROSS_GAP = 1.0;

  function warpSpaceAsteroidArt() {
    var art = typeof window !== "undefined" ? window.BCM_WARP_ASTEROID_ART : null;
    return art && typeof art === "object" ? art : null;
  }

  function warpSpaceAsteroidIds() {
    var art = warpSpaceAsteroidArt();
    if (!art) return [];
    return Object.keys(art).sort();
  }

  /* Размер-класс по префиксу id. Печка (bake_asteroids.py) сама обходит папки
   * репозитория, поэтому id приходят из разных наборов:
   *   variety      — small_XX / medium_XX / large_XX
   *   giants       — giant_XX      (крупные)
   *   clusters_v2  — cluster_XX    (скопление, читается как крупный камень)
   *   strange_*    — strange_* / strange2_* (средние) */
  function warpSpaceAsteroidSizeOf(id) {
    var name = String(id || "");
    if (name.indexOf("small") === 0) return "small";
    if (name.indexOf("large") === 0) return "large";
    if (name.indexOf("giant") === 0) return "large";
    if (name.indexOf("cluster") === 0) return "large";
    return "medium";
  }

  /* Раскладка поля. depth 0..1 (0 — у камеры, 1 — точка схода), как у стенки.
   * Отдаёт массив слотов: угол, глубина, размер-класс, id спрайта, поворот. */
  function warpSpaceAsteroidField(seed, density) {
    var s = (Number(seed) >>> 0) || 1;
    var d = Number(density);
    var count = isFinite(d) && d >= 0 ? Math.round(d * WARP_SPACE_ASTEROID_SLOTS) : WARP_SPACE_ASTEROID_SLOTS;
    count = Math.max(0, Math.min(WARP_SPACE_ASTEROID_SLOTS, count));
    var key = s + "|" + count;
    if (asteroidSlotCache[key]) return asteroidSlotCache[key];
    var ids = warpSpaceAsteroidIds();
    var rnd = makeRandom(s ^ 0x2C1B3C6D, null);
    var slots = [];
    for (var i = 0; i < count; i += 1) {
      var deep = 0.06 + rnd() * 0.94;
      var sizeRoll = rnd();
      var size = sizeRoll > 0.72 ? "large" : sizeRoll > 0.38 ? "medium" : "small";
      var pool = ids.filter(function (id) { return warpSpaceAsteroidSizeOf(id) === size; });
      var id = pool.length ? pool[Math.floor(rnd() * pool.length) % pool.length] : (ids[0] || null);
      slots.push({
        angle: rnd() * Math.PI * 2,
        depth: deep,
        size: size,
        id: id,
        spin: (rnd() * 2 - 1) * 0.35
      });
    }
    // Ближние рисуются последними: порядок фиксирован, чтобы кадр был стабилен.
    slots.sort(function (a, b) { return b.depth - a.depth; });
    asteroidSlotCache[key] = slots;
    return slots;
  }

  function warpSpaceAsteroidRadius(size, wallRadius) {
    var spec = WARP_SPACE_ASTEROIDS[size] || WARP_SPACE_ASTEROIDS.medium;
    var wall = Number(wallRadius);
    if (!isFinite(wall) || wall <= 0) wall = 320;   // запас: кадр без размеров
    var px = wall * spec.scale;
    if (!isFinite(px)) px = spec.minPx;
    return Math.max(spec.minPx, Math.min(spec.maxPx, px));
  }

  /* Глубина камня в момент t: камень идёт из точки схода к камере.
   * Чистая функция — состояния нет, любой кадр воспроизводим. */
  function warpSpaceAsteroidDepthAt(slotDepth, t, flow) {
    var d = Number(slotDepth);
    if (!isFinite(d)) d = 0.5;
    var speed = flow == null ? WARP_SPACE_ASTEROIDS.flow : Number(flow);
    if (!isFinite(speed) || speed < 0) speed = 0;
    var time = Number(t);
    if (!isFinite(time)) time = 0;
    var span = 0.96;
    // ПЛЮС: камень идёт из точки схода к камере (см. комментарий у flow).
    var moved = d + speed * time;
    moved = moved - Math.floor(moved / span) * span;
    return 0.04 + moved;
  }

  function drawWarpSpaceAsteroids(g, point, wallRadius, seed, density, images, t, opts) {
    var slots = warpSpaceAsteroidField(seed, density);
    var drawn = 0;
    var near = 0;
    var hits = [];
    var o = opts || {};
    var flow = o.flow == null ? WARP_SPACE_ASTEROIDS.flow : Number(o.flow);
    if (!isFinite(flow) || flow < 0) flow = WARP_SPACE_ASTEROIDS.flow;
    // Глубина корабля: ровно на ней камень проходит мимо игрока.
    var shipDepth = Number(o.shipDepth);
    if (!isFinite(shipDepth) || shipDepth <= 0 || shipDepth >= 1) shipDepth = WARP_SPACE_ASTEROIDS.shipDepth;
    // Шаг кадра: по нему ловится ПЕРЕСЕЧЕНИЕ глубины корабля, а не «попал в окно».
    var dt = Number(o.dt);
    if (!isFinite(dt) || dt <= 0) dt = 1 / 60;
    if (dt > 0.25) dt = 0.25;
    if (!slots.length) return { drawn: 0, near: 0, hits: hits };
    var crossKey = (Number(seed) >>> 0) + "|" + slots.length;
    if (asteroidCrossCache.key !== crossKey) {
      asteroidCrossCache = { key: crossKey, at: {} };
    }
    var time = Number(t) || 0;
    for (var i = 0; i < slots.length; i += 1) {
      var slot = slots[i];
      // Глубина С УЧЁТОМ ПОТОКА: камни летят на игрока, а не стоят на месте.
      var depthNow = warpSpaceAsteroidDepthAt(slot.depth, t, flow);
      var depthPrev = warpSpaceAsteroidDepthAt(slot.depth, (Number(t) || 0) - dt, flow);
      // Гасим камень на обоих концах пути: на дальнем он «рождается» в точке
      // схода, на ближнем уходит за камеру. Без этого в кадре щёлкал край.
      var edgeFade = 1;
      if (depthNow < 0.04) continue;
      if (depthNow < 0.12) edgeFade = (depthNow - 0.04) / 0.08;
      if (depthNow > 0.97) edgeFade = Math.max(0, (1 - depthNow) / 0.03);
      if (edgeFade <= 0) continue;
      var spec = WARP_SPACE_ASTEROIDS[slot.size] || WARP_SPACE_ASTEROIDS.medium;
      var p = point(depthNow, slot.angle);
      if (!p || !isFinite(p.x) || !isFinite(p.y)) continue;
      // Радиус кольца на этой глубине: два зонда по противоположным углам.
      // Нужен и для размера камня, и чтобы перевести пиксели в угловую ширину
      // (корабль висит внутри кольца, «расстояние по экрану» не сходится).
      var qa = point(depthNow, 0, 0);
      var qb = point(depthNow, Math.PI, 0);
      var ring = 0;
      if (qa && qb && isFinite(qa.x) && isFinite(qb.x)) {
        var qdx = qa.x - qb.x, qdy = qa.y - qb.y;
        ring = Math.sqrt(qdx * qdx + qdy * qdy) * 0.5;
      }
      // Размер камня пропорционален радиусу трубы на его глубине: в точке
      // схода мелкий, у камеры крупный. Раньше считался от «постоянного»
      // радиуса с обратным зумом — камни уменьшались, подлетая.
      var size;
      if (ring > 1) {
        size = Math.max(spec.minPx * 0.9, Math.min(spec.px * 0.85, ring * spec.scale));
      } else {
        var radius = warpSpaceAsteroidRadius(slot.size, wallRadius);
        size = Math.max(spec.minPx * 0.9, Math.min(spec.px * 0.85, radius));
      }
      var image = images && slot.id ? images[slot.id] : null;
      var alpha = (0.45 + depthNow * 0.55) * edgeFade;
      g.save();
      g.globalAlpha = Math.max(0.12, Math.min(1, alpha));
      g.translate(p.x, p.y);
      g.rotate(slot.angle * 1.7 + (Number(t) || 0) * Math.min(WARP_SPACE_ASTEROIDS.spinMax, slot.spin) + depthNow);
      if (image) {
        g.drawImage(image, -size * 0.5, -size * 0.5, size, size);
      } else {
        // Фолбэк без картинки: гранёный камень, чтобы поле не исчезало.
        g.beginPath();
        for (var k = 0; k < 7; k += 1) {
          var a = (k / 7) * Math.PI * 2;
          var rr = size * (k % 2 ? 0.34 : 0.5);
          if (!k) g.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
          else g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
        }
        g.closePath();
        g.fillStyle = "rgba(58,62,70,0.92)";
        g.fill();
        g.strokeStyle = "rgba(150,160,170,0.55)";
        g.lineWidth = 1;
        g.stroke();
      }
      g.restore();
      drawn += 1;
      // Камень прошёл мимо камеры — сигнал для вибрации геймпада.
      if (depthNow > shipDepth && depthNow < 0.99) near += 1;
      // КАСАНИЕ считается по ПЕРЕСЕЧЕНИЮ глубины корабля: камень ровно в этот
      // кадр прошёл плоскость, где висит корабль. Раньше бралось широкое окно
      // 0.86…0.98 и первый же кадр в нём объявлялся ударом — удар «прилетал»
      // за несколько процентов глубины до касания, это и было «не корректные
      // касания». Пересечение даёт один удар на один пролёт, в точке касания.
      // Пересечение ловит и большой шаг кадра (просадка fps): камень «перепрыгнул»
      // плоскость — всё равно одно касание. Широкое окно допуска не нужно: пока
      // оно стояло, камень объявлялся ударом каждый кадр внутри окна (1729
      // «касаний» за 12 с вместо 43) — это и были некорректные касания.
      var crossed = depthPrev < shipDepth && depthNow >= shipDepth;
      var hitKey = "s" + i;
      var lastHit = asteroidCrossCache.at[hitKey];
      var tooSoon = lastHit != null && (time - lastHit) < ASTEROID_CROSS_GAP;
      if (crossed && ring > 0 && !tooSoon) {
        asteroidCrossCache.at[hitKey] = time;
        hits.push({
          // slot — номер слота в поле: по нему видно, что один камень не бьёт дважды
          slot: i, id: slot.id, size: slot.size, depth: depthNow,
          x: p.x, y: p.y, px: size, angle: slot.angle, ring: ring,
          damage: spec.damage || 6, crossed: crossed
        });
      }
    }
    return { drawn: drawn, near: near, hits: hits };
  }

  function warpSpaceQuadArea(p00, p01, p10) {
    if (!p00 || !p01 || !p10) return 0;
    var dx1 = (Number(p01.x) || 0) - (Number(p00.x) || 0);
    var dy1 = (Number(p01.y) || 0) - (Number(p00.y) || 0);
    var dx2 = (Number(p10.x) || 0) - (Number(p00.x) || 0);
    var dy2 = (Number(p10.y) || 0) - (Number(p00.y) || 0);
    var area = Math.abs(dx1 * dy2 - dx2 * dy1);
    return isFinite(area) ? area : 0;
  }

  function warpSpacePanelVisible(p00, p01, p10, minArea) {
    var m = Number(minArea);
    if (!isFinite(m) || m < 0) m = 0;
    return warpSpaceQuadArea(p00, p01, p10) >= m;
  }

  /* Рассыпание: насколько мельче базовая сетка.
   *   fineness   — во сколько раз больше клеток ПО ПЛОЩАДИ (указание владельца:
   *                «частицы в 23 раза мельче»);
   *   pixelScale — во сколько раз крупнее сама клетка на экране. Владелец
   *                отдельно указал «пиксели в том эффекте надо увеличить в 2
   *                раза» — рассыпание заметно жрало кадр на ПК.
   * Итог по площади: fineness / pixelScale² = 23 / 4 = 5.75 раза больше клеток,
   * чем в базовой сетке (было 23 — то есть теперь в 4 раза дешевле, чем в
   * прошлой сборке, и всё ещё в 5.75 раза мельче, чем до ревизии 19). */
  var WARP_SPACE_DISSOLVE = { fineness: 23, pixelScale: 2, maxDraws: 24000 };

  /* Потолок клеток на кадр по тиру: ПК держит больше, слабому хватает малого.
   * Это не «мельчесть», а предохранитель — сама сетка считается отдельно.
   * Вместе с pixelScale 2 потолок тоже снижен: раньше за кадр уходило 12 000
   * fillRect, теперь 8 000 — это и есть та экономия, которую просил владелец. */
  function warpSpaceDissolveFrameCap(tier) {
    if (tier === "low") return 2000;
    return 8000;
  }

  function warpSpaceDissolveBudget(baseBudget) {
    var b = Number(baseBudget);
    if (!isFinite(b) || b <= 0) b = 180;
    var scale = Number(WARP_SPACE_DISSOLVE.pixelScale);
    if (!isFinite(scale) || scale < 1) scale = 1;
    var cells = (b * WARP_SPACE_DISSOLVE.fineness) / (scale * scale);
    return Math.round(cells);
  }

  /* ------------------------------------------------------------- аномалии
   * «Полу-враги» уровня: простые формы, которые живут в трубе вместе с игроком,
   * но НИ НА ЧТО не влияют (курс, столкновения, тайминг не трогаются).
   *
   * Рев. 21: владелец попросил разнообразия — «не только прямо, а ещё закрывать
   * некоторые проходы и иногда из середины вместе с препятствиями». Поэтому у
   * аномалии теперь несколько ВИДОВ, а вид выбирается детерминированно по
   * номеру жизни. Состояния нет: план — чистая функция от t, поэтому любой
   * момент воспроизводится, а кадр не копит ошибку.
   *
   *   wall — ползёт по стенке, растёт, ходит туда-обратно (как в рев. 20);
   *   gate — ПЕРЕКРЫВАЕТ проход: тело идёт по всему сечению, оставляя щель,
   *          и надвигается из глубины на игрока, а щель уезжает вбок;
   *   mid  — лезет из СЕРЕДИНЫ трубы и обвивает ближний камень, то есть
   *          двигается вместе с препятствиями;
   *   coil — спираль вокруг оси: закрывает сектор, но не всё сечение;
   *   twin — две змейки навстречу друг другу.
   *
   * Экономика кадра одна на все виды: тело рисуется ОДНОЙ ломаной и двумя
   * штрихами (тело + ядро), twin — одной ломаной из двух кусков и теми же
   * двумя штрихами. В паузе не рисуется ничего.
   */
  var WARP_SPACE_ANOMALIES = {
    id: "snake",
    // Ревизия 29: владелец — «слишком поздно запускается, ближе к началу уровня».
    // Ревизия 30: «пусть рисуют весь оставшийся уровень» + «движутся к уровню,
    // как другие препятствия». Поэтому пауза почти убрана (0.6 с — только чтобы
    // смена вида не выглядела склейкой), а глубина каждой жизни идёт от дальней
    // стенки к камере ровно как у камней: тело летит на игрока, а не висит.
    appearAt: 2,        // с — первое появление
    active: 8,          // с — сколько длится одна жизнь
    rest: 0.6,          // с — короткая склейка между рисунками
    segments: 30,       // сегментов в теле на максимуме
    growTo: 1,          // секунды роста 0..1 от длины
    span: 0.34,         // какая доля глубины трубы занята телом
    speed: 0.22,        // ход по глубине, долей в секунду
    thickness: 1.6,     // px в начале
    thicknessTo: 5.2,   // px к концу жизни
    gap: 0.25,          // доля оборота, которую gate оставляет свободной
    inset: 0.46         // насколько глубоко внутрь трубы уходит mid/coil (доля радиуса)
  };

  /* Виды аномалии. weight — сколько раз вид попадает в «мешок» одной серии:
   * за девять жизней встречаются все, но порядок каждый раз перемешан. */
  var WARP_SPACE_ANOMALY_VARIANTS = [
    { id: "wall", weight: 2, color: "178,255,230", label: "По стенке" },
    { id: "gate", weight: 3, color: "198,214,255", label: "Перекрывает проход" },
    { id: "mid", weight: 2, color: "216,198,255", label: "Из середины" },
    { id: "coil", weight: 2, color: "255,228,172", label: "Спираль" },
    { id: "twin", weight: 1, color: "170,255,208", label: "Две змейки" },
    // Ревизия 28: «танец змеек» — две сразу, водят друг с другом и в конце
    // сворачиваются в ЗЕРКАЛЬНЫЕ спирали по обе стороны кольца. Одна жизнь
    // аномалии = один танец, весь номер укладывается в один варп.
    { id: "dance", weight: 4, color: "255,206,232", label: "Танец двух змеек" }
  ];

  function warpSpaceAnomalyVariantIds() {
    return WARP_SPACE_ANOMALY_VARIANTS.map(function (v) { return v.id; });
  }

  /* Детерминированный выбор вида по номеру жизни.
   * Раскладываем виды «мешками» по сумме весов и перемешиваем каждый мешок
   * 32-битным хэшем номера мешка: повторный вход в тот же заезд даёт ту же
   * последовательность, но «по кругу» она не выглядит. */
  function warpSpaceAnomalyVariantFor(index) {
    var list = WARP_SPACE_ANOMALY_VARIANTS;
    var n = Math.trunc(Number(index));
    if (!isFinite(n) || n < 0) n = 0;
    // Первые ДВЕ аномалии заезда — «танец»: владелец увидел его один раз за
    // варп и попросил чаще и ближе к началу. Дальше танец идёт из мешка с
    // повышенным весом, чтобы не пропадал совсем.
    if (n < 2) return "dance";
    var bag = [];
    var total = 0;
    var i, k;
    for (i = 0; i < list.length; i += 1) {
      var w = Math.max(1, Math.round(list[i].weight || 1));
      total += w;
      for (k = 0; k < w; k += 1) bag.push(i);
    }
    var block = Math.floor(n / total);
    var pos = n % total;
    var seed = (Math.imul(block + 1, 2654435761) >>> 0) || 1;
    for (i = bag.length - 1; i > 0; i -= 1) {
      seed = (Math.imul(seed, 1103515245) + 12345) >>> 0;
      var j = seed % (i + 1);
      var tmp = bag[i]; bag[i] = bag[j]; bag[j] = tmp;
    }
    return list[bag[pos]].id;
  }

  function warpSpaceAnomalySpec(id) {
    for (var i = 0; i < WARP_SPACE_ANOMALY_VARIANTS.length; i += 1) {
      if (WARP_SPACE_ANOMALY_VARIANTS[i].id === id) return WARP_SPACE_ANOMALY_VARIANTS[i];
    }
    return WARP_SPACE_ANOMALY_VARIANTS[0];
  }

  function warpSpaceAnomalyDead(phase) {
    return {
      alive: false, phase: phase, variant: "", index: -1, grow: 0,
      head: 0, length: 0, thickness: 0, depth: 0, angle0: 0,
      gapWidth: 0, gapCenter: 0, turns: 0, insetMax: 0, color: ""
    };
  }

  /* Существует ли аномалия в момент t, каким видом и в какой фазе.
   * anchor — необязательная точка { depth, angle } ближнего камня: к ней
   * цепляется вид mid, чтобы змейка шла вместе с препятствиями.
   * forced — принудительный вид (QA: BCMDeepSpaceWarpSetAnomalyVariant). */
  function warpSpaceAnomalyPlan(t, anchor, forced) {
    var spec = WARP_SPACE_ANOMALIES;
    var time = Number(t);
    if (!isFinite(time)) time = 0;
    var cycle = spec.active + spec.rest;
    var sinceFirst = time - spec.appearAt;
    if (sinceFirst < 0) return warpSpaceAnomalyDead(0);
    var index = Math.floor(sinceFirst / cycle);
    var lifeStart = sinceFirst - index * cycle;
    var phase = lifeStart / spec.active;
    // Пауза: аномалии нет вообще, кадр о ней ничего не рисует.
    if (lifeStart >= spec.active) return warpSpaceAnomalyDead(1);
    var forcedId = forced ? String(forced) : "";
    var variant = (forcedId && forcedId !== "auto" && warpSpaceAnomalyVariantIds().indexOf(forcedId) >= 0)
      ? forcedId
      : warpSpaceAnomalyVariantFor(index);
    var vspec = warpSpaceAnomalySpec(variant);
    // Полёт на игрока, как у камней: голова идёт от дальней стенки к камере.
    // Ревизия 30: раньше каждый вид жил по своему закону по глубине, и «рисунки»
    // читались висящими на месте. Теперь общий ход: 0.96 -> 0.10 за жизнь.
    var travel = 0.96 - 0.86 * Math.max(0, Math.min(1, phase));
    var grow = Math.min(1, lifeStart / Math.max(0.2, spec.growTo));
    var thickness = spec.thickness + (spec.thicknessTo - spec.thickness) * grow;
    var plan = {
      alive: true, phase: phase, variant: variant, index: index, grow: grow,
      head: 0, length: 0, thickness: thickness, depth: 0, angle0: 0,
      gapWidth: 0, gapCenter: 0, turns: 0, insetMax: 0, color: vspec.color
    };
    if (variant === "gate") {
      // Надвигается из глубины: издалека к камере, потом уходит за неё.
      plan.depth = travel;
      plan.gapWidth = spec.gap;
      // Щель уезжает вбок — проход всё время в другом месте.
      plan.gapCenter = 0.5 + 0.30 * Math.sin(phase * Math.PI * 2.6);
      plan.head = plan.depth;
      plan.length = spec.span * (0.6 + 0.4 * grow);
      plan.insetMax = 0.03;
    } else if (variant === "mid") {
      // Из середины: держится ближе к оси и медленно дрейфует по глубине.
      var baseDepth = anchor && isFinite(anchor.depth) ? Number(anchor.depth) : 0.45;
      baseDepth = Math.max(0.18, Math.min(0.72, baseDepth));
      plan.depth = baseDepth + 0.10 * Math.sin(phase * Math.PI * 2);
      plan.angle0 = anchor && isFinite(anchor.angle) ? Number(anchor.angle) : 0.5 + phase * 0.6;
      // mid цепляется за камень, но всё равно едет на игрока вместе с потоком.
      plan.depth = baseDepth + (travel - 0.45) * 0.35;
      plan.head = plan.depth;
      plan.length = spec.span * (0.85 + 0.55 * grow);
      plan.insetMax = spec.inset;
    } else if (variant === "coil") {
      plan.depth = travel;
      plan.angle0 = 0.4 + phase * 1.2;
      plan.head = plan.depth;
      plan.length = spec.span * (0.55 + 0.45 * grow);
      plan.turns = 1.15;
      plan.insetMax = spec.inset * 0.8;
    } else if (variant === "twin") {
      plan.depth = travel;
      plan.angle0 = 0.35 + 0.5 * Math.sin(phase * Math.PI * 1.6);
      plan.head = plan.depth;
      plan.length = spec.span * (0.8 + 0.5 * grow);
      plan.insetMax = 0;
    } else if (variant === "dance") {
      // Танец: обе змейки идут из глубины на игрока, встречаются в середине
      // кадра, кружат друг с другом и в конце уходят в зеркальные спирали.
      // Фазы заданы долями жизни аномалии, поэтому номер всегда доигрывается
      // до конца — «за один варп».
      plan.depth = 0.86 - 0.50 * (phase * phase * (3 - 2 * phase));
      plan.angle0 = 0;
      plan.head = plan.depth;
      plan.length = spec.span * (0.9 + 0.7 * grow);
      plan.turns = 2.6;          // витков в финальной спирали (рев. 29: было 2.2)
      plan.insetMax = spec.inset * 0.55;
      plan.depth = travel;
    } else {
      // wall — как было в рев. 20: ход вперёд-назад, местами быстрее игрока.
      var swing = 0.5 - 0.5 * Math.cos(phase * Math.PI * 2);
      // wall ходит туда-обратно ПО СТЕНКЕ (угол), а по глубине едет на игрока —
      // ревизия 30: «пусть реально движутся к уровню, как другие препятствия».
      plan.head = Math.max(0.08, Math.min(0.95, travel + swing * 0.06));
      plan.length = spec.span * (0.35 + 0.65 * grow);
      plan.depth = plan.head;
    }
    return plan;
  }

  /* Где сидит k-й сегмент тела: k=0 — голова. Возвращает глубину, угол,
   * насколько глубоко внутрь трубы ушёл сегмент (доля радиуса) и долю вдоль
   * тела. Раньше здесь был только «wiggle» по углу — теперь угол считается для
   * всех видов, поэтому змейка умеет идти и вдоль, и поперёк сечения. */
  function warpSpaceAnomalyPoint(plan, k, segments, t, dir) {
    var spec = WARP_SPACE_ANOMALIES;
    var n = Math.max(1, segments | 0);
    var s = Math.max(0, Math.min(n, Number(k) || 0));
    var along = s / n;
    var time = Number(t) || 0;
    // Направление нужно только танцу: +1 и -1 — две змейки, зеркальные друг другу.
    var sign = Number(dir) < 0 ? -1 : 1;
    var out = { depth: plan.depth, angle: 0, inset: 0, along: along, wiggle: 0 };
    if (plan.variant === "gate") {
      // Всё сечение, кроме щели: идём «длинным путём» от одного края щели к другому.
      var halfGap = plan.gapWidth * 0.5;
      var from = plan.gapCenter + halfGap;
      var to = plan.gapCenter + 1 - halfGap;
      out.angle = from + (to - from) * along;
      // Лёгкая «провислость»: идеально ровное кольцо читается как графика.
      out.depth = plan.depth + Math.sin(along * Math.PI * 3 + time * 1.7) * 0.012;
      out.inset = plan.insetMax * (0.4 + 0.6 * Math.sin(along * Math.PI));
    } else if (plan.variant === "mid") {
      // «Из середины»: тело тянется вдоль трубы (а не висит точкой) и сидит
      // глубоко внутри, обвивая ближний камень.
      out.depth = plan.depth - along * plan.length
        + Math.sin(along * 3.4 + time * 1.9) * 0.02;
      out.angle = plan.angle0 + Math.sin(along * 3.1 - time * 2.4) * 0.26;
      out.inset = plan.insetMax * (0.72 + 0.28 * Math.sin(along * 4.1 + time * 1.1));
    } else if (plan.variant === "coil") {
      out.depth = plan.head - along * plan.length;
      out.angle = plan.angle0 + along * plan.turns * Math.PI * 2 + time * 0.55;
      out.inset = plan.insetMax * (1 - along * 0.85);
    } else if (plan.variant === "twin") {
      out.depth = plan.head - along * plan.length;
      out.angle = plan.angle0 + Math.sin(along * 4.2 - time * 2.2) * 0.22;
      out.inset = 0;
    } else if (plan.variant === "dance") {
      /* Хореография на доли жизни (plan.phase). Ревизия 29 — «доработай танец»:
       * сделал три ЧИТАЕМЫХ акта и настоящую спираль в финале.
       *   0.00–0.28  ВЫХОД: обе змейки идут из глубины камере навстречу,
       *              каждая в своей половине кольца, тело вытянуто.
       *   0.28–0.60  ТАНЕЦ: сходятся к центру кадра и водят друг с другом —
       *              идут в противофазе и ПЕРЕСЕКАЮТСЯ (одна проходит над
       *              другой по глубине, чтобы читалось «вдвоём»).
       *   0.60–1.00  СПИРАЛИ: расходятся каждая на своё зеркальное место
       *              (π/2 ± 0.5) и наматываются в спираль: угол крутится, а
       *              тело уходит внутрь трубы — на экране это улитка.
       * Зеркальность честная: точки второй змейки — отражение первой
       * относительно вертикали кольца, закрутка в разные стороны. */
      var phase = Math.max(0, Math.min(1, Number(plan.phase) || 0));
      var smooth = function (v) {
        var x = Math.max(0, Math.min(1, v));
        return x * x * (3 - 2 * x);
      };
      var exit0 = smooth(phase / 0.28);                 // выход из глубины
      var meet = smooth((phase - 0.22) / 0.22);         // сход к центру
      var dance = smooth((phase - 0.28) / 0.20) * (1 - smooth((phase - 0.52) / 0.14));
      var coil = smooth((phase - 0.60) / 0.28);         // финальные спирали
      var u = along;                                    // 0 — голова, 1 — хвост
      var side = sign > 0 ? 0 : Math.PI;                // своя половина кольца
      var home = Math.PI * 0.5 - sign * 0.5;            // зеркальная пара мест
      // Положение «центра фигуры»: от своей половины к центру кадра и обратно.
      var base = side + (home - side) * meet;
      // Танец: противофаза + пересечение — вторая змейка идёт по той же дуге,
      // но с обратным знаком, поэтому на середине акта они встречаются.
      base += Math.sin(phase * Math.PI * 5 + (sign > 0 ? 0 : Math.PI)) * 0.55 * dance;
      // Волна вдоль тела: живая змейка, а не труба.
      // Знак обязателен: без него волна у обеих змеек одинаковая и финальная
      // пара перестаёт быть зеркальной (проверено: отклонение 0.33 рад).
      base += sign * Math.sin(u * 5.2 - time * 3.1) * (0.06 + 0.16 * dance) * (1 - coil * 0.7);
      // Финал: спираль. Угол крутится вокруг своего места, а тело уходит внутрь:
      // u в квадрате — витки сгущаются к хвосту, как у настоящей улитки.
      var wind = sign * u * u * plan.turns * Math.PI * 2;
      out.angle = base + wind * coil;
      // Глубина: выходит из глубины на камеру, в танце покачивается, при
      // намотке немного отступает — спираль читается объёмной.
      out.depth = plan.head - along * plan.length * (1 - 0.30 * coil)
        + sign * Math.sin(phase * Math.PI * 3) * 0.018 * dance;
      // Внутрь трубы уходим только в спирали: 0 -> insetMax.
      out.inset = plan.insetMax * coil * (0.35 + 0.65 * u * u);
      // Выход: в первые доли секунды тело ещё далеко и тонкое — его догоняет свет.
      if (phase < 0.28) out.inset *= exit0;
    } else {
      out.depth = Math.max(0.05, plan.head - along * plan.length);
      out.angle = Math.sin(along * 7.5 + time * 2.1) * 0.22 * (0.35 + along);
      out.inset = 0;
    }
    if (out.depth < 0.05) out.depth = 0.05;
    out.wiggle = out.angle;
    return out;
  }

  /* Радиус кольца в пикселях: усредняем два противоположных зонда. Нужен,
   * чтобы «внутрь трубы» считалось в долях радиуса, а не в пикселях — ядро
   * не знает размеров кадра. */
  function warpSpaceAnomalyRadius(point, depth) {
    var a = point(depth, 0, 0);
    var b = point(depth, Math.PI, 0);
    if (!a || !b || !isFinite(a.x) || !isFinite(b.x)) return 0;
    var dx = Number(a.x) - Number(b.x);
    var dy = Number(a.y) - Number(b.y);
    return Math.sqrt(dx * dx + dy * dy) * 0.5;
  }

  function drawWarpSpaceAnomaly(g, point, t, anchor, forced) {
    var plan = warpSpaceAnomalyPlan(t, anchor, forced);
    if (!plan.alive) return 0;
    var spec = WARP_SPACE_ANOMALIES;
    var base = Math.max(6, Math.round(spec.segments * (0.45 + 0.55 * plan.phase)));
    var segments = plan.variant === "gate" ? Math.round(base * 1.5)
      : plan.variant === "twin" ? Math.round(base * 0.6)
        // у танца два тела, но спираль требует плавности — сегментов больше
        : plan.variant === "dance" ? Math.round(base * 1.0) : base;
    var radius = warpSpaceAnomalyRadius(point, plan.depth);
    var drawn = 0;
    var started = false;

    var place = function (k, angleShift) {
      // У танца две змейки: angleShift +0 / π и знак ±1 (зеркальные спирали).
      // У остальных видов знак не влияет — они односторонние.
      var dir = plan.variant === "dance" ? (angleShift > 0.5 ? -1 : 1) : 1;
      var part = warpSpaceAnomalyPoint(plan, k, segments, t, dir);
      var angle = part.angle + (plan.variant === "dance" ? 0 : (angleShift || 0));
      var p = point(part.depth, angle, -part.inset * radius);
      if (!p || !isFinite(p.x) || !isFinite(p.y)) return null;
      return p;
    };

    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    // Всё тело (у twin — оба куска) в ОДНОМ пути: два штриха на кадр, а не
    // по два на каждую змейку.
    g.beginPath();
    var bodies = (plan.variant === "twin" || plan.variant === "dance") ? [0, Math.PI] : [0];
    for (var b = 0; b < bodies.length; b += 1) {
      started = false;
      for (var k = 0; k <= segments; k += 1) {
        var p = place(k, bodies[b]);
        if (!p) continue;
        if (!started) { g.moveTo(p.x, p.y); started = true; } else { g.lineTo(p.x, p.y); }
        drawn += 1;
      }
    }
    if (drawn > 1) {
      g.strokeStyle = "rgba(" + plan.color + ",0.85)";
      g.lineWidth = plan.thickness;
      g.stroke();
      // Ядро линии — тоньше и ярче: на слабом экране читается, на сильном не мылит.
      g.strokeStyle = "rgba(240,255,252,0.95)";
      g.lineWidth = Math.max(0.8, plan.thickness * 0.38);
      g.stroke();
      // Голова — точка, чтобы было видно направление движения (у gate — у края щели).
      var head = place(0, bodies[0]);
      if (head) {
        g.beginPath();
        g.arc(head.x, head.y, Math.max(1, plan.thickness * 0.9), 0, Math.PI * 2);
        g.fillStyle = "rgba(255,255,255,0.95)";
        g.fill();
      }
    }
    g.restore();
    return drawn;
  }

  /* Ревизия 20: уровень эффектов по классу корабля.
   * Владелец: «warp medium уровни включают радужный проход, а обычные проходы в
   * кораблях с warp small — только фиолетовый». Это дешевле (радуга считается на
   * каждый сегмент) и делит игроков по нагрузке. */
  function warpSpaceEffectLevel(visualClass) {
    var cls = Math.max(1, Math.min(3, Number(visualClass) || 1));
    return {
      id: cls >= 2 ? "medium+" : "small",
      rainbow: cls >= 2,      // малый слот — фиолетовый, без цветового круга
      panels: 18,
      anomalies: 1,           // аномалии есть на всех уровнях
      rings: true
    };
  }

  /* ---------------------------------------------------------- ПЕРЕЛИВ «PHATOLI»
   * Перелив палитры (тот самый приём «как в Fatoli») вынесен в отдельный
   * кластер переменных: всё, что нужно для волны цвета, живёт здесь, а не
   * размазано по вызовам. Владелец просил «засунуть модуль в отдельный кластер
   * и пользоваться попозже» — поэтому у кластера есть выключатель: при
   * enabled = false слой просто возвращает закреплённый цвет, ни одна строка
   * рисования не меняется. Это же даёт «разные уровни варпа»: кластер можно
   * включать по уровню эффектов, не трогая геометрию. */
  var WARP_FX_PHATOLI = {
    enabled: true,
    period: 11,      // с — полный проход A -> B -> A
    amplitude: 0.22, // насколько локальная волна опережает общий микс
    speed: 0.9       // фазовая скорость волны вдоль стенки
  };

  function phatoliFlow(mix, spatialPhase, t) {
    if (!WARP_FX_PHATOLI.enabled) return clampUnit(mix);
    return warpSpaceFlowMix(mix, spatialPhase, t, WARP_FX_PHATOLI.amplitude);
  }

  /* Ease for the transition itself: soft start and stop. */

  var WARP_SPACE_CELL_PRESETS = {
    coarse: 84,      // 12x7   — крупные осколки, самый дешёвый
    fine: 180,       // 18x10  — прежний вид по умолчанию
    small: 390,      // 26x15
    tiny: 1100,      // 44x25  — «очень мелкий»
    micro: 5184      // 96x54  — «микро», только для теста на ПК
  };

  function warpSpaceCellGrid(budget, w, h) {
    var width = Math.max(2, Number(w) || 2);
    var height = Math.max(2, Number(h) || 2);
    var b = Number(budget);
    if (!isFinite(b) || b < 12) b = WARP_SPACE_CELL_PRESETS.fine;
    // Не мельче 3 px на клетку: дальше растёт только счётчик вызовов.
    var maxByPixels = Math.max(12, Math.floor((width / 3) * (height / 3)));
    if (b > maxByPixels) b = maxByPixels;
    var aspect = width / height;
    var cols = Math.max(4, Math.round(Math.sqrt(b * aspect)));
    var rows = Math.max(3, Math.round(b / cols));
    return { cols: cols, rows: rows, cells: cols * rows, budget: b };
  }

  /* Профиль устройства: насколько мелкий пиксель и какое разрешение канвы
   * заслуживает это железо.
   *
   * Смысл — не «урезать всем», а не требовать с телефона то, что он не может:
   * на телефоне DPR 3 при экране 390x844 — это канва 1170x2532, то есть
   * 3 млн пикселей на кадр только на заливку. Поэтому у телефона потолок
   * DPR 1.25 и крупный пиксель перехода, у ПК — мелкий пиксель и полный DPR.
   *
   * info: { cores, dpr, shortSide (css px), coarsePointer, tier }
   */
  function warpSpaceDeviceProfile(info) {
    var i = info || {};
    var tier = i.tier === "low" ? "low" : "high";
    var cores = Number(i.cores) || 0;
    var dpr = Number(i.dpr) || 1;
    if (!isFinite(dpr) || dpr <= 0) dpr = 1;
    var shortSide = Number(i.shortSide) || 0;
    var coarse = !!i.coarsePointer;

    if (tier === "low") {
      return { id: "weak", label: "слабое устройство", dprCap: 1, cellBudget: 84, backdropScale: 0.34 };
    }
    if (coarse || (shortSide && shortSide <= 600)) {
      return { id: "touch", label: "телефон", dprCap: 1.25, cellBudget: 180, backdropScale: 0.40 };
    }
    if (shortSide && shortSide <= 1000 && cores > 0 && cores < 8) {
      return { id: "tablet", label: "планшет / ноутбук", dprCap: 1.35, cellBudget: 1100, backdropScale: 0.45 };
    }
    return { id: "desktop", label: "ПК", dprCap: Math.max(1, Math.min(1.5, dpr)), cellBudget: 5184, backdropScale: 0.55 };
  }

  /* --------------------------------------------------- корабль, вид сзади
   * «Активную модельку можно крепить от вида сзади конкретного корабля в
   * режиме полёт, только таким же маленьким, удобно управляемым внутри
   * кольца». В варпе корабль — это 2D-слой, поэтому здесь два пути:
   *
   *  1. Готовый спрайт (обязательный случай для игры): если передан
   *     `sprite` — Image или canvas с запечённым видом сзади настоящей модели,
   *     рисуется он. Печётся он в игре один раз (WebGL-рендер в offscreen),
   *     поэтому в кадре это один drawImage, а не второй WebGL-контекст.
   *  2. Процедурный силуэт сзади: если спрайта нет, рисуется маленький
   *     корабль по параметрам силуэта — двигатели, крылья, огни. Это фолбэк,
   *     который обязан выглядеть прилично, потому что спрайта может не быть.
   *
   * Размер сознательно маленький: корабль живёт ВНУТРИ кольца и не должен
   * закрывать собой коридор. Размер задаётся в пикселях кадра и ограничен
   * сверху, чтобы на 4K он не вырос в полэкрана.
   */
  var WARP_SPACE_SHIP_SPECS = [
    { id: "pearce-f4", label: "Pearce F4", span: 1.00, engines: 2, engineSpread: 0.34,
      hullW: 0.30, hullL: 1.00, fin: 0.34, hull: "#26424f", accent: "#8eeaf4", glow: "99,222,255" },
    { id: "fimbul-mamba", label: "Fimbul Mamba", span: 1.34, engines: 4, engineSpread: 0.52,
      hullW: 0.42, hullL: 0.92, fin: 0.22, hull: "#3b2a24", accent: "#ffcf8e", glow: "255,166,92" },
    { id: "chi", label: "Chi", span: 0.86, engines: 2, engineSpread: 0.26,
      hullW: 0.34, hullL: 0.86, fin: 0.46, hull: "#1f3a52", accent: "#b8f0ff", glow: "140,226,255" },
    { id: "om", label: "Om", span: 1.12, engines: 3, engineSpread: 0.44,
      hullW: 0.38, hullL: 0.98, fin: 0.28, hull: "#40323f", accent: "#f0c4ff", glow: "214,150,255" },
    { id: "packlite", label: "Packlite", span: 1.20, engines: 2, engineSpread: 0.60,
      hullW: 0.52, hullL: 0.80, fin: 0.18, hull: "#2c3a2c", accent: "#d8f5b0", glow: "180,240,140" }
  ];

  function warpSpaceShipSpec(idOrIndex) {
    if (typeof idOrIndex === "number") {
      var byIndex = WARP_SPACE_SHIP_SPECS[Math.abs(Math.trunc(idOrIndex)) % WARP_SPACE_SHIP_SPECS.length];
      return byIndex;
    }
    var want = String(idOrIndex || "").toLowerCase();
    for (var i = 0; i < WARP_SPACE_SHIP_SPECS.length; i += 1) {
      if (WARP_SPACE_SHIP_SPECS[i].id === want) return WARP_SPACE_SHIP_SPECS[i];
    }
    return WARP_SPACE_SHIP_SPECS[0];
  }

  /* Размер корабля в пикселях кадра: маленький, но не точка. */
  function warpSpaceShipSize(w, h) {
    var minDim = Math.min(Number(w) || 0, Number(h) || 0) || 500;
    var size = minDim * 0.075;
    if (size < 22) size = 22;
    if (size > 46) size = 46;
    return size;
  }

  /* Вид сзади. (cx, cy) — центр силуэта, size — его высота в пикселях,
   * bank — крен (-1..1), thrust — 0..1 (насколько горят двигатели).
   * Всё считается от size, поэтому силуэт одинаков на любом разрешении. */
  function paintShipRear(g, cx, cy, size, spec, bank, thrust, rollAbs) {
    var s0 = warpSpaceShipSpec(spec && spec.id ? spec.id : spec) || WARP_SPACE_SHIP_SPECS[0];
    var height = Number(size) || 32;
    var width = height * (s0.span || 1);
    var bankAmount = isFinite(bank) ? Math.max(-1, Math.min(1, Number(bank))) : 0;
    var fire = isFinite(thrust) ? clampUnit(Number(thrust)) : 0.7;
    var halfW = width * 0.5;
    var halfH = height * 0.5;
    // rollAbs — абсолютный поворот в экранных радианах (кольцо + Q/E).
    // Если он не задан, остаётся старое поведение: лёгкий крен от руля.
    var absolute = isFinite(rollAbs) ? Number(rollAbs) : null;

    g.save();
    g.translate(cx, cy);
    if (absolute == null) {
      g.rotate(bankAmount * 0.28);
      g.translate(bankAmount * width * 0.10, 0);
    } else {
      g.rotate(absolute);
    }

    // 1. факелы двигателей — за корпусом, чтобы свет шёл из-под него
    var engines = Math.max(1, s0.engines | 0);
    var spread = halfW * (s0.engineSpread || 0.4);
    var engineY = halfH * 0.62;
    var engineR = Math.max(1.2, height * 0.085);
    for (var e = 0; e < engines; e += 1) {
      var t = engines === 1 ? 0 : (e / (engines - 1)) * 2 - 1;
      var ex = t * spread;
      var flareH = height * (0.22 + fire * 0.30);
      var grad = g.createLinearGradient(ex, engineY, ex, engineY + flareH);
      grad.addColorStop(0, "rgba(" + s0.glow + "," + (0.55 * fire + 0.15).toFixed(3) + ")");
      grad.addColorStop(1, "rgba(" + s0.glow + ",0)");
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(ex - engineR, engineY);
      g.lineTo(ex + engineR, engineY);
      g.lineTo(ex, engineY + flareH);
      g.closePath();
      g.fill();
    }

    // 2. крылья: два сужения к краям, с навигационными огнями на концах
    g.fillStyle = s0.hull;
    g.strokeStyle = "rgba(200,240,255,0.45)";
    g.lineWidth = Math.max(0.8, height * 0.022);
    var wingReach = halfW * (0.86 + s0.fin * 0.1);
    g.beginPath();
    g.moveTo(-halfW * 0.30, -halfH * 0.34);
    g.lineTo(-wingReach, halfH * (0.10 + s0.fin * 0.18));
    g.lineTo(-halfW * 0.34, halfH * 0.30);
    g.closePath();
    g.fill();
    g.stroke();
    g.beginPath();
    g.moveTo(halfW * 0.30, -halfH * 0.34);
    g.lineTo(wingReach, halfH * (0.10 + s0.fin * 0.18));
    g.lineTo(halfW * 0.34, halfH * 0.30);
    g.closePath();
    g.fill();
    g.stroke();

    // 3. корпус: сверху уже (нос уходит вдаль), снизу шире (корма к камере)
    g.fillStyle = s0.hull;
    g.beginPath();
    g.moveTo(-halfW * (0.16 + s0.hullW * 0.10), -halfH * s0.hullL * 0.52);
    g.lineTo(halfW * (0.16 + s0.hullW * 0.10), -halfH * s0.hullL * 0.52);
    g.lineTo(halfW * s0.hullW * 0.62, halfH * 0.30);
    g.lineTo(-halfW * s0.hullW * 0.62, halfH * 0.30);
    g.closePath();
    g.fill();
    g.stroke();

    // 4. двигатели: сопла с ярким ядром
    for (var p = 0; p < engines; p += 1) {
      var u = engines === 1 ? 0 : (p / (engines - 1)) * 2 - 1;
      var px = u * spread;
      g.fillStyle = "rgba(12,18,26,0.95)";
      g.beginPath();
      g.arc(px, engineY, engineR * 1.55, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = s0.accent;
      g.globalAlpha = 0.55 + fire * 0.45;
      g.beginPath();
      g.arc(px, engineY, engineR, 0, Math.PI * 2);
      g.fill();
      g.globalAlpha = 1;
    }

    // 5. фонарь кабины и огни
    g.fillStyle = "rgba(190,240,255,0.75)";
    g.beginPath();
    g.ellipse(0, -halfH * s0.hullL * 0.30, Math.max(1, height * 0.055), Math.max(1.6, height * 0.10), 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(255,86,86,0.95)";
    g.fillRect(-wingReach, halfH * (0.06 + s0.fin * 0.18), Math.max(1.4, height * 0.05), Math.max(1.4, height * 0.035));
    g.fillStyle = "rgba(120,255,140,0.95)";
    g.fillRect(wingReach - Math.max(1.4, height * 0.05), halfH * (0.06 + s0.fin * 0.18),
      Math.max(1.4, height * 0.05), Math.max(1.4, height * 0.035));

    g.restore();
    return { width: width, height: height, engines: engines };
  }

  /* Точка входа для игры и демо: спрайт, если он есть, иначе силуэт.
   * В кадре это ровно один drawImage либо один paintShipRear — не цикл. */
  function drawWarpShip(g, cx, cy, size, spec, bank, thrust, sprite, rollAbs) {
    var height = Number(size) || 32;
    var bankAmount = isFinite(bank) ? Math.max(-1, Math.min(1, Number(bank))) : 0;
    var absolute = isFinite(rollAbs) ? Number(rollAbs) : null;
    if (sprite && (sprite.naturalWidth || sprite.width)) {
      var iw = sprite.naturalWidth || sprite.width;
      var ih = sprite.naturalHeight || sprite.height;
      var scale = height / Math.max(1, ih);
      var dw = iw * scale;
      g.save();
      g.translate(cx, cy);
      g.rotate(absolute == null ? bankAmount * 0.28 : absolute);
      g.drawImage(sprite, -dw * 0.5, -height * 0.5, dw, height);
      g.restore();
      return { width: dw, height: height, sprite: true };
    }
    return paintShipRear(g, cx, cy, height, spec, bank, thrust, absolute);
  }

  /* Поворот корабля на кольце.
   *
   * Просьба владельца: «должен вращаться, как будто я кнопками Q/E его кручу,
   * чтобы по кольцу красиво ходить и вверх тормашками в том числе».
   *
   * Корабль висит на стенке трубы: «верх» силуэта всегда смотрит к центру
   * кольца. Поэтому поворот считается из положения на кольце:
   *   низ кольца (θ = π/2)  -> 0        (стоит как обычно)
   *   верх кольца (θ = 3π/2) -> π       (вверх тормашками)
   *   правый борт (θ = 0)   -> -π/2     (лёг на бок)
   * Q/E добавляют ручной крен сверху — как обзор в третьем лице.
   */
  function warpSpaceShipRollFor(ringAngle, manualRoll) {
    var a = Number(ringAngle);
    if (!isFinite(a)) a = Math.PI / 2;
    var m = Number(manualRoll);
    if (!isFinite(m)) m = 0;
    var roll = a - Math.PI / 2 + m;
    // держим в -π..π, чтобы поворот не накапливался бесконечно
    var turns = Math.round(roll / (Math.PI * 2));
    return roll - turns * Math.PI * 2;
  }

  /* ------------------------------------------------------ виды переходов
   * «Переход между кадрами, кроме рассыпания, может быть и другой — как двери
   * в первой комнате открываются разными способами». Поэтому способ смены
   * фона — список, а не одна функция. Приоритет остаётся за рассыпанием:
   * оно по умолчанию, остальные — варианты на выбор.
   *
   * Все варианты на Canvas 2D, без шейдеров: каждый — это clip плюс 1–2
   * drawImage на кадр, то есть дешевле рассыпания (там 2 * клеток blit-ов).
   * Ни один не читает и не меняет игровое состояние.
   */
  var WARP_SPACE_TRANSITIONS = [
    { id: "iris",     label: "Диафрагма",  cost: "2 blit" },
    { id: "doors",    label: "Створки",    cost: "2 blit" },
    { id: "blinds",   label: "Жалюзи",     cost: "полосы" },
    { id: "spiral",   label: "Спираль",    cost: "2 blit" },
    { id: "sweep",    label: "Сектор",     cost: "2 blit" }
  ];

  function warpSpaceTransitionIds() {
    return WARP_SPACE_TRANSITIONS.map(function (t) { return t.id; });
  }

  /* Детерминированный выбор способа для номера перехода: «по кругу» в
   * настройках означает именно это, а не случайность — повторный вход в тот
   * же заезд даёт ту же последовательность дверей. */
  function warpSpaceTransitionFor(index) {
    var list = warpSpaceTransitionIds();
    var n = Number(index);
    if (!isFinite(n)) n = 0;
    var i = ((Math.trunc(n) % list.length) + list.length) % list.length;
    return list[i];
  }

  function easeInOutCubic(v) {
    var t = clampUnit(v);
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  /* Переход, кроме рассыпания. Возвращает число сделанных blit-ов, чтобы
   * вызывающий код мог честно показать стоимость кадра. */
  function drawSpaceWipe(g, prevCache, nextCache, k, w, h, kind) {
    var t = clampUnit(k);
    var e = easeInOutCubic(t);
    var prev = prevCache && prevCache.canvas;
    var next = nextCache && nextCache.canvas;
    if (!next && !prev) return 0;
    var blits = 0;

    function drawFull(canvas) {
      if (!canvas) return;
      g.drawImage(canvas, 0, 0, w, h);
      blits += 1;
    }

    if (kind === "iris") {
      // Круглая диафрагма: новый кадр раскрывается из центра.
      drawFull(prev);
      if (next) {
        var radius = e * Math.sqrt(w * w + h * h) * 0.55;
        g.save();
        g.beginPath();
        g.arc(w * 0.5, h * 0.5, Math.max(0.5, radius), 0, Math.PI * 2);
        g.closePath();
        g.clip();
        g.drawImage(next, 0, 0, w, h);
        g.restore();
        blits += 1;
        // светящаяся кромка: читается как дверь, а не как «просто проявилось»
        g.save();
        g.globalAlpha = 0.5 * Math.sin(Math.PI * t);
        g.strokeStyle = "#dff2ff";
        g.lineWidth = Math.max(1.5, Math.min(w, h) * 0.006);
        g.beginPath();
        g.arc(w * 0.5, h * 0.5, Math.max(0.5, radius), 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }
      return blits;
    }

    if (kind === "doors") {
      // Створки расходятся от центра: две половины нового кадра выезжают
      // наружу, старый остаётся под ними.
      drawFull(prev);
      if (next) {
        var half = (w * 0.5) * e;
        if (half > 0.5) {
          g.save();
          g.beginPath();
          g.rect(w * 0.5 - half, 0, half, h);
          g.rect(w * 0.5, 0, half, h);
          g.clip();
          g.drawImage(next, 0, 0, w, h);
          g.restore();
          blits += 1;
        }
        // стык створок
        g.save();
        g.globalAlpha = 0.45 * (1 - t);
        g.fillStyle = "#eaf7ff";
        g.fillRect(w * 0.5 - 1, 0, 2, h);
        g.restore();
      }
      return blits;
    }

    if (kind === "blinds") {
      // Жалюзи: горизонтальные полосы нового кадра открываются по очереди,
      // сверху вниз. Число полос фиксировано, поэтому цена постоянная.
      drawFull(prev);
      if (next) {
        var strips = 14;
        var sh = h / strips;
        for (var i = 0; i < strips; i += 1) {
          var delay = (i / strips) * 0.35;
          var local = clampUnit((t - delay) / 0.65);
          if (local <= 0) continue;
          var open = sh * local;
          g.save();
          g.beginPath();
          g.rect(0, i * sh, w, open + 0.5);
          g.clip();
          g.drawImage(next, 0, i * sh, w, sh);
          g.restore();
          blits += 1;
        }
      }
      return blits;
    }

    if (kind === "spiral") {
      // Спираль: новый кадр вкручивается — растёт круг и проворачивается.
      drawFull(prev);
      if (next) {
        var scale = 0.25 + e * 0.75;
        var angle = (1 - e) * Math.PI * 1.6;
        g.save();
        g.beginPath();
        g.arc(w * 0.5, h * 0.5, Math.max(0.5, e * Math.sqrt(w * w + h * h) * 0.55), 0, Math.PI * 2);
        g.clip();
        g.translate(w * 0.5, h * 0.5);
        g.rotate(angle);
        g.globalAlpha = Math.min(1, 0.35 + e);
        g.drawImage(next, -w * 0.5 * scale, -h * 0.5 * scale, w * scale, h * scale);
        g.restore();
        g.globalAlpha = 1;
        blits += 1;
      }
      return blits;
    }

    if (kind === "sweep") {
      // Сектор: как радар — новый кадр заливается по кругу от верхней точки.
      drawFull(prev);
      if (next) {
        var end = -Math.PI / 2 + e * Math.PI * 2;
        g.save();
        g.beginPath();
        g.moveTo(w * 0.5, h * 0.5);
        g.arc(w * 0.5, h * 0.5, Math.sqrt(w * w + h * h) * 0.55, -Math.PI / 2, end);
        g.closePath();
        g.clip();
        g.drawImage(next, 0, 0, w, h);
        g.restore();
        blits += 1;
        // бегущая кромка
        g.save();
        g.globalAlpha = 0.35;
        g.strokeStyle = "#dff2ff";
        g.lineWidth = 2;
        g.beginPath();
        g.moveTo(w * 0.5, h * 0.5);
        g.lineTo(w * 0.5 + Math.cos(end) * Math.sqrt(w * w + h * h), h * 0.5 + Math.sin(end) * Math.sqrt(w * w + h * h));
        g.stroke();
        g.restore();
      }
      return blits;
    }

    // Неизвестный вид — не падаем и не оставляем пустой кадр: диафрагма.
    drawFull(prev);
    drawFull(next);
    return blits;
  }

  /* Единая точка входа: способ + общие входные данные. «Рассыпание» идёт
   * прежним путём (клетки), остальные — через drawSpaceWipe. */
  function drawSpaceTransition(g, prevCache, nextCache, k, w, h, kind, cells, cols, rows, quality, intensity) {
    if (!kind || kind === "dissolve") {
      drawSpaceDissolve(g, prevCache, nextCache, k, w, h, cells, cols, rows, quality, intensity);
      return;
    }
    drawSpaceWipe(g, prevCache, nextCache, k, w, h, kind);
  }

  /* ------------------------------------------------- dissolve transition
   * Растворение одного фона в другой «частицами» на Canvas 2D.
   *
   * Почему не Three.js-шейдер из референса: в варпе уже есть единственный
   * Canvas 2D на слой фона, и второй WebGL-рендерер был бы и дублирующим
   * циклом, и лишним контекстом на слабом Android. Тот же эффект даётся
   * нарезкой кэша на ячейки: уходящая картинка разлетается, приходящая
   * собирается из тех же клеток. Никаких новых зависимостей.
   *
   * Стоимость: 2 * (cols * rows) drawImage за кадр перехода и 1 за кадр паузы.
   * На 12x7 это 168 blit-ов только в переходе; в паузе — один.
   */
  /* Положение клетки в кадре, 0 = центр, 1 = угол. Нужен для радиальной
   * волны распада; считается на месте, без дополнительных полей в клетке. */
  function cellRadius(cell) {
    var nx = (cell.col + 0.5) * 2 - 1;
    var ry = (cell.row + 0.5) * 2 - 1;
    var r = Math.sqrt(nx * nx + ry * ry) / 1.4142;
    return r > 1 ? 1 : r;
  }

    // ==========================================================================
    // БЛОК 06 · ЯДРО ПЕРЕХОДА: сетка и рассыпание между кадрами фона
    // метка [block:dissolve] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
  function drawSpaceDissolve(g, prevCache, nextCache, k, w, h, cells, cols, rows, quality, intensity, frame, maxDraws) {
    var t = clampUnit(k);
    var eased = t * t * (3 - 2 * t);
    var q = quality == null ? 1 : quality;
    var power = isFinite(intensity) && intensity > 0 ? Number(intensity) : 1;
    var cw = w / cols;
    var ch = h / rows;
    var prev = prevCache && prevCache.canvas;
    var next = nextCache && nextCache.canvas;
    var prevW = prev ? prev.width : 0;
    var prevH = prev ? prev.height : 0;
    var nextW = next ? next.width : 0;
    var nextH = next ? next.height : 0;
    var throwScale = (0.55 + 0.45 * q) * power;
    var spinScale = (0.6 + 0.4 * q) * power;

    /* Мелкий пиксель ведёт себя иначе, чем крупный.
     * При клетке меньше 8 px вращение превращается в мерцание: поворот
     * квадрата 5x5 px — это субпиксельный шум, а не «осколок». Поэтому у
     * мелкой сетки вращение гасится, а разлёт становится волной по радиусу:
     * картинка распадается кольцом от центра, как в референсах с шейдером,
     * вместо случайного конфетти. Крупная сетка (12x7) остаётся как была. */
    var cellSide = Math.min(cw, ch);
    var tiny = cellSide < 8;
    // Гашение поворота квадратичное: 6 px — уже почти без вращения, 9–10 px —
    // как раньше, 3 px — вращения практически нет (иначе субпиксельное мерцание).
    var spinFactor = Math.min(1, (cellSide / 10) * (cellSide / 10));
    spinScale *= Math.max(0.06, spinFactor);
    if (tiny) throwScale *= 1.15;

    // Уходящая картинка: клетки уезжают от центра, растут и гаснут.
    // На мелкой сетке добавляется радиальная волна: клетки с большим |u|
    // уходят позже, поэтому распад идёт кольцом, а не пятном.
    // Предохранитель кадра (см. WARP_SPACE_DISSOLVE): если клеток больше
    // maxDraws, каждый кадр рисует свою долю, а соседние доли берут следующие
    // кадры. Порядок детерминированный, от seed не зависит.
    var total = cells.length;
    // Потолок кадра задаёт вызывающий (по тиру устройства): на слабом ему
    // незачем столько же, сколько на ПК.
    var cap = Number(maxDraws);
    if (!isFinite(cap) || cap <= 0) cap = WARP_SPACE_DISSOLVE.maxDraws;
    var stride = total > cap ? Math.ceil(total / cap) : 1;
    var offset = stride > 1 ? (((Number(frame) || 0) % stride) + stride) % stride : 0;
    var drawn = 0;

    if (prev) {
      for (var i = offset; i < cells.length; i += stride) {
        var c = cells[i];
        // На мелкой сетке разлёт идёт кольцом от центра: радиус добавляет
        // задержку, поэтому картинка «раскрывается», а не рябит случайно.
        var delayEff = tiny ? c.delay * 0.45 + cellRadius(c) * 0.40 : c.delay;
        var local = (t - delayEff) / Math.max(0.001, 1 - delayEff);
        if (local <= 0) local = 0;
        if (local >= 1) continue;               // уже улетела
        var alpha = 1 - local;
        if (alpha <= 0.02) continue;
        var sx = c.col * cw;
        var sy = c.row * ch;
        var dist = local * c.spread * throwScale;
        var dx = sx + c.ux * dist * w * 0.55;
        var dy = sy + c.uy * dist * h * 0.55;
        var scale = 1 + local * 0.45;
        var side = cw * scale;
        var sideY = ch * scale;
        g.save();
        g.globalAlpha = alpha;
        g.translate(dx + cw * 0.5, dy + ch * 0.5);
        g.rotate(c.spin * spinScale * local);
        g.drawImage(
          prev,
          c.col * (prevW / cols), c.row * (prevH / rows),
          prevW / cols, prevH / rows,
          -side * 0.5, -sideY * 0.5, side, sideY
        );
        g.restore();
        drawn += 1;
      }
    }

    // Приходящая картинка: те же клетки слетаются на своё место.
    if (next) {
      for (var j = offset; j < cells.length; j += stride) {
        var c2 = cells[j];
        var local2 = eased;
        var delay2 = tiny ? c2.delay * 0.45 + (1 - cellRadius(c2)) * 0.30 : c2.delay * 0.3;
        var appear = clampUnit((local2 - delay2) / 0.7);
        if (appear <= 0) continue;
        var alpha2 = appear;
        var back = 1 - appear;
        var sx2 = c2.col * cw;
        var sy2 = c2.row * ch;
        var dist2 = back * c2.spread * throwScale;
        var dx2 = sx2 + c2.ux * dist2 * w * 0.55;
        var dy2 = sy2 + c2.uy * dist2 * h * 0.55;
        var scale2 = 1 + back * 0.45;
        var side2 = cw * scale2;
        var sideY2 = ch * scale2;
        g.save();
        g.globalAlpha = alpha2;
        g.translate(dx2 + cw * 0.5, dy2 + ch * 0.5);
        g.rotate(c2.spin * spinScale * back);
        g.drawImage(
          next,
          c2.col * (nextW / cols), c2.row * (nextH / rows),
          nextW / cols, nextH / rows,
          -side2 * 0.5, -sideY2 * 0.5, side2, sideY2
        );
        g.restore();
        drawn += 1;
      }
    }
    // Вспышка на пике перехода: короткая, только в середине, чтобы стык
    // «разошлось / собралось» читался как один удар, а не как два.
    if (power > 1.05) {
      var flare = Math.sin(t * Math.PI);
      if (flare > 0.02) {
        g.globalAlpha = 0.20 * flare * (power - 1);
        g.fillStyle = "#bfe6ff";
        g.fillRect(0, 0, w, h);
      }
    }
    g.globalAlpha = 1;
    return drawn;
  }

  /* ------------------------------------------------------------------ rings
   * Rings ride the same `point(depth, angle, extra)` the wall and obstacles
   * use, so they cannot desync from the corridor. They are thin, uniformly
   * coloured and never segmented, to avoid reading as a collision gate.
   */
  function drawWarpSpaceRings(g, point, profile, t, palette) {
    if (!profile || !profile.rings) return 0;
    var col = palette || "122,232,255";
    var drawn = 0;
    for (var i = 0; i < profile.rings; i += 1) {
      var phase = wrap01((i / profile.rings) + t * 0.028);
      var d = 0.06 + phase * 0.86;
      if (profile.ringStep > 1 && i % profile.ringStep !== 0) continue;
      var depthFade = Math.sin(phase * Math.PI);
      var alpha = profile.ringAlpha * depthFade;
      if (alpha <= 0.012) continue;
      // Число сэмплов по видимому радиусу: дальние кольца всё равно занимают
      // считанные пиксели, рисовать их 26 точками — чистая трата кадра.
      var edge = point(d, 0, 0);
      var midP = point(d, Math.PI, 0);
      var rx = Math.abs(edge.x - midP.x) * 0.5;
      var samples = Math.max(8, Math.min(26, Math.round(rx / 5)));
      g.beginPath();
      for (var s = 0; s <= samples; s += 1) {
        var p = point(d, (s / samples) * Math.PI * 2, 0);
        if (!s) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      }
      g.strokeStyle = "rgba(" + col + "," + alpha.toFixed(3) + ")";
      g.lineWidth = 0.8 + depthFade * 1.1;
      g.stroke();
      drawn += 1;
    }
    return drawn;
  }

  /* Outward-travelling pulse rings for the "pulse" profile. */
  function drawWarpSpacePulse(g, px, py, rBase, t, profile, palette) {
    if (!profile || !profile.pulse) return 0;
    var col = palette || "190,255,255";
    var base = Math.abs(Number(rBase) || 0);
    var time = Number(t);
    if (!isFinite(time)) time = 0;
    var drawn = 0;
    for (var i = 0; i < 3; i += 1) {
      // Фаза нормализована: при обратном ходе (t < 0) раньше выходил
      // отрицательный радиус, и arc() ронял весь кадр.
      var phase = wrap01(time * 0.11 + i / 3);
      var r = base * (0.12 + phase * 1.05);
      if (!(r > 0.5)) continue;                 // страховка: никогда не 0 и не минус
      var alpha = 0.26 * (1 - phase) * (1 - phase);
      if (alpha <= 0.01) continue;
      g.strokeStyle = "rgba(" + col + "," + alpha.toFixed(3) + ")";
      g.lineWidth = 0.8 + (1 - phase) * 1.2;
      g.beginPath();
      g.arc(px, py, r, 0, Math.PI * 2);
      g.stroke();
      drawn += 1;
    }
    return drawn;
  }

  /* Ribbon seams: same path as the frame lines, three stacked wide strokes.
   * No shadowBlur — it is the single most expensive 2D effect on low-end GPUs. */
  function drawWarpSpaceRibbon(g, pathPoints, baseColor, thickness) {
    var k = isFinite(thickness) && thickness > 0 ? Number(thickness) : 1;
    var widths = [7 * k, 4 * k, 1.6 * k];
    var alphas = [0.10, 0.16, 0.95];
    for (var i = 0; i < widths.length; i += 1) {
      g.beginPath();
      pathPoints.forEach(function (p, index) {
        if (!index) g.moveTo(p.x, p.y);
        else g.lineTo(p.x, p.y);
      });
      g.strokeStyle = i === 0 || i === 1
        ? "rgba(122,232,255," + (alphas[i] * k) + ")"
        : baseColor;
      g.lineWidth = widths[i];
      g.lineCap = "round";
      g.stroke();
    }
  }

      return {
        WARP_SPACE_PROFILES,
        warpSpaceProfileFor,
        warpSpaceQuality,
        paintSpaceBackdrop,
        createSpaceBackdropCache,
        drawSpaceBackdrop,
        drawWarpSpaceRings,
        drawWarpSpacePulse,
        warpSpacePaletteAt,
        warpSpaceFlowMix,
        warpSpacePingPong,
        warpSpacePanelCss,
        warpSpacePanelRgb,
        warpSpaceSeamCss,
        warpSpaceAccentCss,
        warpSpaceRingRgb,
        warpSpaceSeedFor,
        warpSpaceNextSeed,
        warpSpaceDirectionFor,
        warpSpaceDirectionRamp,
        warpSpaceTier,
        warpSpaceTierParams,
        warpSpaceCycleConfig,
        warpSpaceCycleAt,
        WARP_SPACE_RANDOM,
        warpSpaceRandomCycleAt,
        warpSpaceRandomCyclePlan,
        warpSpaceCellField,
        drawSpaceDissolve,
        WARP_SPACE_TRANSITIONS,
        warpSpaceTransitionIds,
        warpSpaceTransitionFor,
        drawSpaceWipe,
        drawSpaceTransition,
        WARP_SPACE_SHIP_SPECS,
        warpSpaceShipSpec,
        warpSpaceShipSize,
        paintShipRear,
        drawWarpShip,
        warpSpaceShipRollFor,
        warpSpaceCellGrid,
        warpSpaceDeviceProfile,
        WARP_SPACE_CELL_PRESETS,
        WARP_SPACE_DISSOLVE,
        warpSpaceDissolveBudget,
        warpSpaceDissolveFrameCap,
        WARP_SPACE_ASTEROIDS,
        WARP_SPACE_ASTEROID_SLOTS,
        warpSpaceAsteroidIds,
        warpSpaceAsteroidSizeOf,
        warpSpaceAsteroidField,
        warpSpaceAsteroidRadius,
        warpSpaceAsteroidDepthAt,
        drawWarpSpaceAsteroids,
        warpSpaceQuadArea,
        warpSpacePanelVisible,
        WARP_SPACE_ANOMALIES,
        warpSpaceAnomalyPlan,
        warpSpaceAnomalyPoint,
        warpSpaceAnomalyVariantIds,
        warpSpaceAnomalyVariantFor,
        warpSpaceAnomalySpec,
        WARP_SPACE_ANOMALY_VARIANTS,
        drawWarpSpaceAnomaly,
        warpSpaceEffectLevel,
        WARP_FX_PHATOLI,
        phatoliFlow,
        WARP_SPACE_SKETCHES,
        warpSpaceSketchFor,
        warpSpaceCoverRect,
        createSketchCache,
        rgbCss,
        rgbaCss
      };
    })();

    // Ядро расчётов одно на страницу: им пользуется и полёт в мосте.
    window.BCMWarpSpace = warpSpace;

    let warpSpaceCache = null;

    function warpSpaceProfile() {
      return warpSpace.warpSpaceProfileFor(
        activeWarpVisualClass(),
        Number(state.tubeBackdropSeed || 0) >>> 0
      );
    }

    function warpSpaceRingTint() {
      const cls = activeWarpVisualClass();
      return cls === 3 ? "189,139,246" : cls === 2 ? "115,193,206" : "122,232,255";
    }

    function warpSpacePulseTint() {
      return activeWarpVisualClass() === 3 ? "230,205,255" : "190,255,255";
    }

    // Фон рисуется один раз в offscreen-canvas и потом только копируется:
    // перерисовка градиентов и 240 звёзд каждый кадр — это и есть просадка
    // на слабом Android, а не сам blit.
    // Палитра: не переключение, а непрерывный перелив A <-> B. В каждой точке
    // стенки локальный mix опережает общий, поэтому смена цвета бежит волной —
    // тот же приём, что перелив текстуры на Rainbow Photoli.
    function warpSpaceGlobalMix() {
      if (!state.warpPaletteFlow) return Number(state.warpPaletteMix || 0);
      return warpSpace.warpSpacePingPong(state.elapsed, Number(state.warpPalettePeriod) || 11);
    }

    function warpSpaceLocalMix(spatialPhase) {
      // Волна только в режиме перелива. При закреплённой палитре mix равен цели
      // ровно, поэтому вид A воспроизводит 0.14.0 бит в бит.
      if (!state.warpPaletteFlow) return warpSpaceGlobalMix();
      // Перелив вынесен в кластер WARP_FX_PHATOLI: его можно выключить
      // одной строкой (BCMDeepSpaceWarpSetPhatoli(false)), не трогая кадр.
      return warpSpace.phatoliFlow(warpSpaceGlobalMix(), spatialPhase, state.elapsed);
    }

    function warpSpacePalette(spatialPhase) {
      // Радуга включена по умолчанию: цвет берётся с цветового круга, фаза
      // сдвигается вдоль поверхности — полосы переливаются по стенке, а не
      // переключаются в один момент. Выключенная радуга возвращает переход
      // A <-> B, то есть при mix 0 — ровно вид 0.14.0.
      return warpSpace.warpSpacePaletteAt(
        activeWarpVisualClass(),
        warpSpaceLocalMix(spatialPhase),
        state.warpRainbow ? spatialPhase : null
      );
    }

    // Тир качества: если кадр стабильно дороже 22 мс, режем глубину стенки.
    // Порог и параметры — в ядре, здесь только сглаживание замера.
    function warpSpaceTierNow() {
      if (state.warpQualityTier) return state.warpQualityTier;
      return warpSpace.warpSpaceTier(Number(state.warpFrameMs || 0), Number(state.warpSlowStreak || 0));
    }

    // Глубина и число панелей НЕ зависят от тира: урезание ломало силуэт
    // (гранёная «бочка», потом «купол» на классе III). Экономия — только
    // отсечением субпиксельных панелей и разрешением фона.
    // ------------------------------------------------ астероиды на стенке
    // Спрайты уже вкомпилированы (window.BCM_WARP_ASTEROID_ART) — это печёные
    // кадры настоящих GLB из mini-sim/assets/mesh/asteroid_*. Здесь их только
    // декодируем один раз: в кадре остаётся один drawImage на камень.
    const warpAsteroidImageCache = new Map();
    let warpAsteroidReadyMap = null;

    function warpAsteroidArt() {
      return (typeof window !== "undefined" && window.BCM_WARP_ASTEROID_ART) || {};
    }

    function warpAsteroidImages() {
      const art = warpAsteroidArt();
      const ids = Object.keys(art);
      if (!ids.length) return null;
      let allReady = true;
      ids.forEach((id) => {
        let img = warpAsteroidImageCache.get(id);
        if (!img) {
          img = new Image();
          img.src = art[id];
          warpAsteroidImageCache.set(id, img);
        }
        if (!(img.complete && img.naturalWidth > 0)) allReady = false;
      });
      if (allReady && !warpAsteroidReadyMap) {
        warpAsteroidReadyMap = {};
        warpAsteroidImageCache.forEach((img, id) => {
          if (img && img.complete && img.naturalWidth > 0) warpAsteroidReadyMap[id] = img;
        });
      }
      return warpAsteroidReadyMap;
    }

    // ------------------------------------------------- завороты трубы
    // Вернули изгиб: амплитуда была срезана «на глаз» до 0.05, и стенка
    // читалась ровным цилиндром. Медленная волна даёт длинные завороты
    // (период ~14 с), вторая — короткое «дыхание» сечения.
    function warpTubeTurn(elapsed) {
      const e = Number(elapsed) || 0;
      const slow = Math.sin(e * 0.45) * 0.6 + Math.sin(e * 0.19 + 1.7) * 0.4;
      // Ревизия 36: «раскачивался побольше». Качка камеры — медленная, двумя
      // периодами, чтобы не читалась как тряска; дыхание сечения — заметнее.
      const swayX = Math.sin(e * 0.21) * 0.055 + Math.sin(e * 0.077 + 2.1) * 0.03;
      const swayY = Math.sin(e * 0.17 + 0.8) * 0.045 + Math.sin(e * 0.061 + 3.3) * 0.022;
      const swayRoll = Math.sin(e * 0.13 + 1.2) * 0.06 + Math.sin(e * 0.047) * 0.028;
      return {
        curve: 1.8 + 1.1 * slow,
        wobble: 1 + 0.10 * Math.sin(e * 0.33 + 0.6) + 0.035 * Math.sin(e * 0.11),
        swayX: swayX,
        swayY: swayY,
        swayRoll: swayRoll
      };
    }

    // Плотность поля: на слабом тире камней вдвое меньше (они дороже панелей —
    // это drawImage 80–160 px, а не заливка полигона).
    function warpAsteroidDensityNow() {
      const base = Math.max(0, Math.min(1, Number(state.warpAsteroids) || 0));
      return warpSpaceTierNow() === "low" ? base * 0.55 : base;
    }

    // Ревизия 20: уровень эффектов по классу корабля. Владелец: «warp medium
    // включает радужный проход, а обычные проходы в кораблях с warp small —
    // только фиолетовый». Так дешевле и делит игроков по нагрузке.
    function warpApplyEffectLevel() {
      const level = warpSpace.warpSpaceEffectLevel(activeWarpVisualClass());
      state.warpRainbow = level.rainbow;
      return level;
    }

    // Вибрация на близком проходе камня. Ничего не рисует и не влияет на курс;
    // если API нет или вибрация выключена — молча ничего не делает.
    function warpAsteroidHaptic(near, now) {
      if (!state.warpHaptics || !(Number(near) > 0)) return 0;
      const stamp = Number(now) || 0;
      if (stamp - Number(state.warpHapticAt || 0) < 700) return 0;
      state.warpHapticAt = stamp;
      try {
        if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
          navigator.vibrate(14);
          return 14;
        }
      } catch (e) {}
      return 0;
    }

    // Ревизия 19: частицы рассыпания мельче в 23 раза ПО ПЛОЩАДИ, но клетка
    // крупнее в 2 раза (владелец: эффект жрал кадр на ПК). Итог — 23 / 2² = 5.75.
    function warpDissolveBudget() {
      return warpSpace.warpSpaceDissolveBudget(warpCellBudget());
    }

    // Потолок отрисовки за кадр: переполненная сетка дорисовывается долями по
    // номеру кадра, на слабом тире доля меньше — иначе кадр не влезает.
    function warpDissolveFrameCap() {
      return warpSpace.warpSpaceDissolveFrameCap(warpSpaceTierNow());
    }

    function warpSpaceDepthSteps() {
      return 23;
    }

    function warpSpaceCullScale() {
      return warpSpace.warpSpaceTierParams(warpSpaceTierNow()).cullScale;
    }

    // ---------------------------------------------------------- устройство
    // Пиксель перехода и разрешение канвы подбираются под железо, а не
    // выдаются всем одинаково: телефон с DPR 3 — это 3 млн пикселей на кадр
    // ни за что, а ПК зря получал грубую мозаику 18x10.
    const warpDevice = (() => {
      let cores = 0;
      let coarse = false;
      try {
        if (typeof navigator !== "undefined" && navigator.hardwareConcurrency) {
          cores = Number(navigator.hardwareConcurrency) || 0;
        }
        if (typeof window !== "undefined" && window.matchMedia) {
          coarse = !!window.matchMedia("(pointer: coarse)").matches;
        }
      } catch (e) {}
      const dpr = typeof window !== "undefined" && window.devicePixelRatio ? window.devicePixelRatio : 1;
      const shortSide = typeof window !== "undefined"
        ? Math.min(Number(window.innerWidth) || 0, Number(window.innerHeight) || 0)
        : 0;
      return warpSpace.warpSpaceDeviceProfile({ cores, dpr, shortSide, coarsePointer: coarse });
    })();

    // Ручная ступень из хука; null = авто по профилю устройства.
    function warpCellBudget(w) {
      const preset = warpSpace.WARP_SPACE_CELL_PRESETS[String(state.warpCellSize || "")];
      let budget = typeof preset === "number" ? preset : warpDevice.cellBudget;
      if (warpSpaceTierNow() === "low") {
        budget = Math.min(budget, warpSpace.WARP_SPACE_CELL_PRESETS.coarse);
      }
      return budget;
    }

    function warpCellGrid(w, h) {
      return warpSpace.warpSpaceCellGrid(warpDissolveBudget(), w, h);
    }

    // ------------------------------------------------- способ смены кадра
    // Приоритет — рассыпание (по указанию владельца). Остальные виды — как
    // двери в первой комнате: каждый переход может открываться по-своему.
    // ==========================================================================
    // БЛОК 07 · ПЕРЕХОДЫ: вид перехода и его сила
    // метка [block:transition] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function warpSpaceTransitionNow(randomKind) {
      if (state.warpTransitionAuto) {
        // Случайный ритм уже выбрал вид за нас — главнее «по кругу».
        if (state.warpBgRandom && randomKind &&
            warpSpace.warpSpaceTransitionIds().indexOf(randomKind) >= 0) {
          return randomKind;
        }
        // step начинается с 1 (первый переход), индекс — с 0
        return warpSpace.warpSpaceTransitionFor(Math.max(0, Number(state.warpTransitionStep || 1) - 1));
      }
      const want = String(state.warpTransition || "dissolve");
      return warpSpace.warpSpaceTransitionIds().indexOf(want) >= 0
        ? want
        : warpSpace.warpSpaceTransitionIds()[0];
    }

    // -------------------------------------------------- корабль, вид сзади
    // Маленький силуэт внутри кольца. Если игра передала запечённый спрайт
    // настоящей модели (BCMDeepSpaceWarpSetShipSprite), рисуется он: в кадре
    // это один drawImage, второй WebGL-контекст не создаётся.
    // Размеры кадра: во время отрисовки они приходят из drawTubeTunnel, а при
    // вызове хука снаружи берутся из window. Без этого хук падал бы с
    // ReferenceError на w/h — ровно тот класс ошибки, что ловят новые стражи.
    function warpFrameSize() {
      const fw = Number(state.warpW || (typeof window !== "undefined" ? window.innerWidth : 800)) || 800;
      const fh = Number(state.warpH || (typeof window !== "undefined" ? window.innerHeight : 500)) || 500;
      return { w: fw, h: fh };
    }

    function warpShipInfo() {
      const spec = warpSpace.warpSpaceShipSpec(state.warpShipSpec);
      const frame = warpFrameSize();
      const size = warpSpace.warpSpaceShipSize(frame.w, frame.h) * (Number(state.warpShipScale) || 1);
      return {
        spec: spec.id,
        engines: spec.engines,
        sprite: !!state.warpShipSprite,
        roll: Number(state.warpShipRollShown || 0),
        manualRoll: Number(state.warpShipRoll || 0),
        size: Math.round(size)
      };
    }

    // ==========================================================================
    // БЛОК 09 · КОРАБЛЬ СЗАДИ: размер, крен, точка на кольце для попаданий
    // метка [block:ship] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function drawWarpShipLayer(g, x, y, bank, thrust, roll) {
      const frame = warpFrameSize();
      const size = warpSpace.warpSpaceShipSize(frame.w, frame.h) * (Number(state.warpShipScale) || 1);
      // Точку корабля запоминаем для полёта в мосте: по ней считается
      // попадание камня (задержка в один кадр, ~16 мс, на глаз не видно).
      state.warpShipPoint = { x: Number(x) || 0, y: Number(y) || 0, size: size };
      warpSpace.drawWarpShip(g, x, y, size, state.warpShipSpec, bank, thrust,
        state.warpShipSprite || null, roll);
      return size;
    }

    // Кэш фоновых сцен. Ритм смены кадра быстрый (~2 с пауза), поэтому сцены
    // идут по кругу из пула: строить полноэкранный фон на каждый переход —
    // заметный рывок на слабом Android. Пул 4: текущая, следующая и две под
    // переиспользование. Разнообразие даёт способ перехода и сила, а не
    // бесконечная генерация новых звёзд.
    const WARP_BG_POOL = 4;
    const warpBgStore = new Map();
    const warpBgOrder = [];
    let warpBgCreated = 0;

    function warpBgSceneSlot(index) {
      const i = Number(index) || 0;
      return ((i % WARP_BG_POOL) + WARP_BG_POOL) % WARP_BG_POOL;
    }

    function warpBgKey(index, w, h) {
      const profile = warpSpaceProfile();
      const seed = warpSpace.warpSpaceSeedFor(Number(state.tubeBackdropSeed || 0) >>> 0, profile);
      return warpBgSceneSlot(index) + "|" + seed + "|" + profile.id + "|" + Math.round(w) + "x" + Math.round(h) +
        "|" + warpSpaceTierNow();
    }

    function warpBgTouch(key) {
      const at = warpBgOrder.indexOf(key);
      if (at >= 0) warpBgOrder.splice(at, 1);
      warpBgOrder.push(key);
    }

    // ---------------------------------------------------------------------
    // Обои seed из mini-sim/assets/scetchs (векторные скетчи 1600x900).
    // Путь берётся из config.assets — тем же способом, что и GLB для астероидной
    // стенки (loadAsteroidWallAssetTemplate) — с запасным путём рядом со скриптом.
    // Пока картинки нет или файл не найден, на экране процедурный фон: кадр не
    // пустует, исключений нет, повторных запросов к отсутствующему файлу нет.
    // SVG тяжёлый (300-600 элементов + feGaussianBlur), поэтому растеризация
    // делается один раз в offscreen-кэш, а не каждый кадр.
    // ---------------------------------------------------------------------
    const warpSketchImages = new Map();      // имя -> Image | null (null = отказ)
    const warpSketchLoading = new Set();
    const warpSketchScenes = new Map();      // "имя|WxH" -> готовая сцена
    const warpSketchSceneOrder = [];

    function warpSketchBaseUrl() {
      const explicit = String(config.warpSketchBaseUrl || "").trim();
      if (explicit) return explicit.charAt(explicit.length - 1) === "/" ? explicit : explicit + "/";
      try {
        const doc = typeof document !== "undefined" ? document : null;
        const script = doc && (doc.currentScript ||
          (doc.querySelector && doc.querySelector('script[src*="deep-space-warp"]')));
        const src = script && script.src ? String(script.src) : "";
        // assets/js/deep-space-warp.js -> assets/scetchs/
        if (src) return src.split(/[?#]/)[0].replace(/[^/]*$/, "") + "../scetchs/";
      } catch (e) {}
      return "assets/scetchs/";
    }

    function warpSketchUrl(name) {
      const assets = Array.isArray(config.assets) ? config.assets : [];
      const wanted = String(name || "").toLowerCase();
      // An intentional caller override is authoritative; otherwise choose
      // the canonical assets/scetchs directory, not assets/js/scetchs copies.
      if (String(config.warpSketchBaseUrl || "").trim()) return warpSketchBaseUrl() + name;
      const asset = assets.find((item) => {
        if (!item || typeof item.url !== "string" || !item.url) return false;
        const path = String(item.name || item.filename || item.path || item.url)
          .split(/[?#]/)[0].replace(/\\/g, "/").replace(/^\.\//, "").toLowerCase();
        return path === "scetchs/" + wanted || path.endsWith("/assets/scetchs/" + wanted) ||
          path === "assets/scetchs/" + wanted;
      });
      if (asset) return asset.url;
      return warpSketchBaseUrl() + name;
    }


    function warpSketchName(index) {
      if (state.warpSketch) return String(state.warpSketch);
      return warpSpace.warpSpaceSketchFor(index);
    }

    function loadWarpSketch(name) {
      if (!name || warpSketchImages.has(name) || warpSketchLoading.has(name)) return;
      if (typeof Image !== "function") return;
      const img = new Image();
      warpSketchLoading.add(name);
      img.onload = () => {
        warpSketchLoading.delete(name);
        warpSketchImages.set(name, img);
        warpSketchDropPending();
      };
      img.onerror = () => {
        warpSketchLoading.delete(name);
        warpSketchImages.set(name, null);   // запоминаем отказ: фолбэк постоянный
      };
      try {
        if ("decoding" in img) img.decoding = "async";
        img.src = warpSketchUrl(name);
      } catch (e) {
        warpSketchLoading.delete(name);
        warpSketchImages.set(name, null);
      }
    }

    // Сбрасываем ТОЛЬКО сцены, ждавшие картинку: соседний фон валиден и не
    // перестраивается (иначе лишняя растеризация прямо посреди паузы).
    function warpSketchDropPending() {
      const stale = [];
      warpBgStore.forEach((value, key) => {
        if (value && value.pendingSketch) stale.push(key);
      });
      for (let i = 0; i < stale.length; i += 1) {
        warpBgStore.delete(stale[i]);
        const at = warpBgOrder.indexOf(stale[i]);
        if (at >= 0) warpBgOrder.splice(at, 1);
      }
    }

    function warpSketchScene(name, w, h) {
      if (!name) return null;
      if (!warpSketchImages.has(name)) loadWarpSketch(name);
      const img = warpSketchImages.get(name);
      if (!img) return null;
      const key = name + "|" + Math.round(w) + "x" + Math.round(h);
      const hit = warpSketchScenes.get(key);
      if (hit) return hit;
      const made = warpSpace.createSketchCache(img, w, h, (cw, ch) => {
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        return canvas;
      });
      if (!made) return null;
      warpSketchScenes.set(key, made);
      warpSketchSceneOrder.push(key);
      while (warpSketchSceneOrder.length > 3) {
        warpSketchScenes.delete(warpSketchSceneOrder.shift());
      }
      return made;
    }

    function warpArtModeNow() {
      const mode = String(state.warpArtMode || "mix");
      return mode === "procedural" || mode === "sketch" ? mode : "mix";
    }

    function mixWarpBackdrop(procedural, sketch, makeCanvas) {
      const canvas = makeCanvas(procedural.w, procedural.h);
      const g = canvas.getContext("2d");
      g.drawImage(procedural.canvas, 0, 0);
      g.save();
      // Screen keeps the generated stars in the dark of the sketch and adds its bright lines.
      g.globalCompositeOperation = "screen";
      g.globalAlpha = 0.85;
      g.drawImage(sketch.canvas, 0, 0, procedural.w, procedural.h);
      g.restore();
      return {
        canvas: canvas,
        w: procedural.w,
        h: procedural.h,
        scale: procedural.scale,
        seed: procedural.seed,
        id: "mix"
      };
    }

    function warpBgGet(index, w, h) {
      const mode = warpArtModeNow();
      const key = warpBgKey(index, w, h) + "|" + mode;
      const cached = warpBgStore.get(key);
      if (cached) { warpBgTouch(key); return cached; }
      const profile = warpSpaceProfile();
      const makeCanvas = (cw, ch) => {
        const canvas = document.createElement("canvas");
        canvas.width = cw;
        canvas.height = ch;
        return canvas;
      };
      const sketchName = mode === "procedural" ? null : warpSketchName(index);
      const sketch = sketchName ? warpSketchScene(sketchName, w, h) : null;
      let built = null;
      if (mode === "sketch" && sketch) {
        built = sketch;
      } else {
        const base = warpSpace.warpSpaceSeedFor(Number(state.tubeBackdropSeed || 0) >>> 0, profile);
        const seed = warpSpace.warpSpaceNextSeed(base, index);
        const procedural = warpSpace.createSpaceBackdropCache(w, h, seed, profile, makeCanvas);
        if (mode === "mix" && sketch) built = mixWarpBackdrop(procedural, sketch, makeCanvas);
        else {
          built = procedural;
          // Пока SVG в пути — программный фон уже на экране. Когда картинка
          // дойдёт, сцена с pendingSketch пересобирается уже смешанной.
          if (sketchName && warpSketchLoading.has(sketchName)) built.pendingSketch = true;
        }
      }
      built.key = key;
      warpBgCreated += 1;
      warpBgStore.set(key, built);
      warpBgTouch(key);
      while (warpBgOrder.length > WARP_BG_POOL) {
        const oldest = warpBgOrder.shift();
        if (oldest !== key) warpBgStore.delete(oldest);
      }
      return built;
    }

    function warpBgReset() {
      warpBgStore.clear();
      warpBgOrder.length = 0;
      state.warpBgCells = null;
    }

    // Текущий отрезок ритма: случайный (по умолчанию) либо тактовая сетка.
    // Обе ветки возвращают одинаковый набор полей, поэтому кадр ниже один.
    function warpBgCycleState(remaining) {
      const elapsed = Number(state.elapsed || 0);
      if (state.warpBgRandom) {
        return warpSpace.warpSpaceRandomCycleAt(elapsed, {
          seed: Number(state.warpBgSeed || 0),
          hold: Number(state.warpBgHold) || 2
        }, remaining);
      }
      const cfg = warpSpace.warpSpaceCycleConfig(3, 15, Number(state.warpBgBpm) || 142);
      const cs = warpSpace.warpSpaceCycleAt(elapsed, cfg, remaining);
      cs.kind = null;
      cs.power = Number(state.warpBgPower) || 1.6;
      return cs;
    }

    // Сила перехода: в случайном ритме она тоже своя на каждый переход, но
    // общий регулятор игры (warpBgPower) остаётся главным — он множитель.
    function warpBgPowerNow(cs) {
      const base = Number(state.warpBgPower) || 1.6;
      if (!state.warpBgRandom || !cs || !isFinite(cs.power)) return base;
      const scaled = Number(cs.power) * (base / 1.6);
      return Math.max(0.6, Math.min(3, scaled));
    }

    // Декоративный фон живёт своим циклом: 3 с переход частицами, 4,5 с пауза.
    // Переход не начинается, если до прибытия он не успеет дорисоваться.
    // ==========================================================================
    // БЛОК 08 · ФОНОВЫЕ СЦЕНЫ: обои, пул кадров, ритм 142 BPM
    // метка [block:backdrop] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    function drawWarpSpaceBackdrop(g, w, h, t) {
      const remaining = Math.max(0, WARP_DURATION - Number(state.elapsed || 0));
      // Номер кадра нужен рассыпанию: при переполненной сетке оно рисует долю
      // клеток, и без счётчика одна и та же доля повторялась бы каждый кадр.
      state.warpFrameNo = (Number(state.warpFrameNo || 0) + 1) % 100000;

      if (!state.warpBgCycle) {
        warpSpace.drawSpaceBackdrop(g, warpBgGet(Number(state.warpBgIndex || 0), w, h), w, h, t);
        return;
      }

      // Ритм сцены. По умолчанию — СЛУЧАЙНЫЙ: пауза ~2 с, переход ~6.75 с, и
      // каждый переход берёт свой способ из всех шести (случайный «мешок» без
      // повторов подряд) и свою силу. Тактовую сетку (142 BPM) владелец оставил
      // вторым режимом: BCMDeepSpaceWarpSetRandomCycle(false).
      const cs = warpBgCycleState(remaining);
      const current = warpBgGet(cs.from, w, h);

      if (cs.phase === "hold") {
        warpBgGet(cs.from + 1, w, h);            // предзагрузка в паузе
        warpSpace.drawSpaceBackdrop(g, current, w, h, t);
        state.warpBgIndex = cs.from;
        state.warpBgCells = null;
        return;
      }

      const incoming = warpBgGet(cs.to, w, h);
      const low = warpSpaceTierNow() === "low";
      // Шаг «по кругу» считается по входу в переход: каждый новый переход —
      // следующая дверь, как в первой комнате. Последовательность детерминированная.
      if (state.warpTransitionFrom !== cs.to) {
        state.warpTransitionFrom = cs.to;
        state.warpTransitionStep = Number(state.warpTransitionStep || 0) + 1;
      }
      const kind = warpSpaceTransitionNow(cs.kind);
      state.warpBgKind = kind;
      if (kind !== "dissolve") {
        // Остальные виды — clip + 1–2 drawImage: дешевле рассыпания.
        warpSpace.drawSpaceTransition(g, current, incoming, cs.k, w, h, kind);
        state.warpBgIndex = cs.to;
        state.warpBgCells = null;
        return;
      }
      if (!state.warpBgCells) {
        // Пиксель перехода считается под кадр и под устройство: на ПК это
        // ~96x54 клетки, на телефоне ~18x10, на слабом — 12x7. Сетка
        // пересчитывается на каждый переход, поэтому смена размера окна или
        // тира не оставляет старую.
        // Ревизия 19: сетка перехода мельче в 5.75 раза по площади (23 по
        // указанию владельца, но с поправкой на клетку ×2 — она жрала кадр).
        const grid = warpCellGrid(w, h);
        state.warpBgCells = warpSpace.warpSpaceCellField(grid.cols, grid.rows, cs.from * 7919 + cs.to);
        state.warpBgCols = grid.cols;
        state.warpBgRows = grid.rows;
      }
      warpSpace.drawSpaceDissolve(g, current, incoming, cs.k, w, h,
        state.warpBgCells, state.warpBgCols, state.warpBgRows, low ? 0.35 : 1,
        warpBgPowerNow(cs), state.warpFrameNo, warpDissolveFrameCap());
      state.warpBgIndex = cs.to;
    }

    // Остановка по РЕАЛЬНОМУ событию прибытия: finishTube() переводит режим из
    // tube, после чего фон больше не цикличный и таймер не запускается.
    function stopWarpBackgroundCycle() {
      state.warpBgCycle = false;
      state.warpBgCells = null;
      warpBgReset();
    }

    // Спрайты астероидов: испечены из настоящих GLB репозитория
    // (bake_asteroids.py сам обходит все папки mesh/asteroid_*:
    // variety, giants, clusters_v2, strange_shapes, strange_shapes_2).
    // Печём заранее, потому что слой варпа — Canvas 2D и второй
    // WebGL-контекст на слабом Android не нужен.
    window.BCM_WARP_ASTEROID_ART = window.BCM_WARP_ASTEROID_ART || {};
    Object.assign(window.BCM_WARP_ASTEROID_ART, {
      "small_01": "data:image/png;base64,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",
      "small_02": "data:image/png;base64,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",
      "small_03": "data:image/png;base64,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",
      "small_04": "data:image/png;base64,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",
      "medium_01": "data:image/png;base64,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",
      "medium_02": "data:image/png;base64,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",
      "medium_03": "data:image/png;base64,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",
      "medium_04": "data:image/png;base64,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",
      "strange2_bitten": "data:image/png;base64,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",
      "strange2_broken_plate": "data:image/png;base64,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",
      "strange2_crooked": "data:image/png;base64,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",
      "strange2_pitted": "data:image/png;base64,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",
      "strange2_saddle": "data:image/png;base64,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",
      "strange_bent": "data:image/png;base64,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",
      "strange_bilobed": "data:image/png;base64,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",
      "strange_crater": "data:image/png;base64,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",
      "strange_shard": "data:image/png;base64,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",
      "cluster_01": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAAxoklEQVR42u2de2xbZ3rmf7QuJMVzSFmibqRkSZYvcez42rTdJM44yTbTLurNBE0z2O5qm+20WWwzRbbpABMPFl7Vf+QCTJ0G21lgjUk7hTCDnTRAMmO0yWTHiSdyPEkzju3YjuMLJcsiKYmkZPFcdEhJNPePc75PpCQ7tmNnbOs8gGGLN9E8D9/b977P68HFl4qenl3sW1JFR3MrXckBYpFOep/sXrSfh8elxJdHvAur1vPyH31t3n0v7t1HUteJqCrhiTG23HcPGztbXQK6uDF44OvdVIWbaItGaJsy6OnZuWg/iyUuHW48HnvupTLyKZ1deFWFQkAh09q14HN2Hz7JkYG4awFdfPF4r2/nDh74ejfrH/kDIqpaTOo62XQKJRCgral53nXY/73dvPnWPwPwSu+rfKP7cdcCurh6tHXdQd/OHby4dx/rH/kDgGJVa4SIqqIEAlTUBMRDi6V/tj31DC/u3QdAprb+tv6MKl2a3Bh07+mVliup68WIqpLUdfoPfcwd0zk2KSpWdgyyY5itHfJ5Va0RQUjPkYE4Gztb2X34JNpP/um2jBVdF3wDiGes6uT1bfexddfzNFX6iHZ0FgGy6RQto3G81ZWEm6IY2hQ5K024KYpfUcnU1gsCAjAdT3omfvkLGv7wPzAdT3J8OHnblWxcC3idUWFZvL7tPnp6dnG80gdQTJwbIK9l6ZjO4VVrADh19gyKt5pQqAVDm8LQxsjFPqP4aQOeO1dJS6gvX+15ftMaAJ54eY/rgl1cGk+8vIcfPP0kAMerVZRAoGiYJmNHP6a+CPV3rpSWD30QgJyVJj81QyaTcV5lhIsFi1WOO25z3DHAmuVd7D58kul4km9vf8gloAsbj+4/wOvb7gNg05bfpPV3/h3+cLhYAMYO9jFx9hS+hgZ8/gZJunq1Rv48pg9yYUKXr7f03FmKFX5w3LFISIqfnuYZh3i3S3bsZsHXAcrpAQB+8PST1K5YLZIIJvpjTJw9RT5nEQjWkbPSJIYGyU/NEG6K0hCppyFST71aw9JaFYCWtig+NUg2O8zgyVNlWbLnzlXyd94u2bFrAa8D1rXYlmrrruept+M+KiwLYyBGOjVCMBiSBCtFOBQCIO1vAEZYWquieKvxVtuXxXv6E9hyb2liUnRcsEe4YJEpuxZwEePA+30A9O3cgT8cRgkEGBtOYiTPy8eUulhvdSV+ZZaQSrCaaKQZnxose9381AyB+Dm6huzXedAhcVVrhBf37qOnZ5dteV0X7EKgziGWMRBj+NwAwWAIr8+PqY2TSI5g5KfKrB9AW7SVcFOUaGO7tH6CqAIPllvQIiBjyKU//dkt+3m5dcAviO49vcT3vY3SaZ/peoOhIsDgm2+UEbCyxk84oADQuqydDZu20BaddZ2ZbBbLmLWSwkIKorbftVbe945jTZ/ZtMYD9rnxM06pxo0BFyHe/XEv3Xt6sTKZIoCWSGCOj8+60pwFgFlRKd1xYmgQv6KWWUK/omIZ+rzbF8J0PMnTP3qDwqTpZsGLufwisOnu30AJ2Ge7uROHL/mcgM9OUoz8FEOxzxhKxMlkswBlFrAUmWyWwWMnym5L6jqFSbMI0JcdA5AxoUvARYC7t35F1v4efupbHHzzrWLB7yevZdF1m0gNjc14fX68Pn8Z+QTG9EkSQ4Okk2NlbtcydEnKUhKWWr9Syyfeh2sBFxGUyDIAep/sxqvasZ2VyWAMxKTLrazx09zQgKqqNDc0EAjW2a5YGyenayjeaoz8FInUIEOxz+YRUcAydNLJMQ4dODjPEpZavuAjf+jGgIsF7fdshR/3AlDfEikapomWSJSVXmYmLQgoNDZGWFqr4lODDA/ZBBSoV2sY0yc5/ukZ4Ay/seUe/Mps8nHyZD+x2DEAYjEnO/7Ne2USaZgm2UinSEpcAi5GFPx+ME2mM6NlyUdljV/+26cGiTa2o3iryWRUWWbx+RtQpoYxtXHMXI5fHTrIOmslVlMUgERq9phOPGZlxwqUjuVk0ymSp08TWbXKdcEuoDCaRNPsWM3r8+N3sl7hcgFCoRbC4XBZ0dlbXUnrsnaswgyDw+c5/ukZTp09Q2LIblgQpyhmLlceBgQCxWA0KhsgbsUkxLWADp54eQ+hhkb5c0RVqWqNlJ7Hytu/vf0hxoaT8rYKy475KpoiNOg6lTV+ZiYtrMIMzCFNzkrLYnR+agafXxSUR/BXVGIVZjC1cYaHYOWKTlm2MbVxdOe1xftIAs2Ns+85+Mgfwi3WtLqoCdi9p5c6RZWkulLsPnySE2++KX82TNOT17JFAFW1rZUOmOPjmCXlF2H1hDVUvGFyVrq8RJPLYeZyBILlJyFmLifPlUu/DKjqLX0NFjUBS7uLv/n9H5K9eFH+LBoMqlojTMdnrV1Va4RnNq1h+7M9C75mwOeTrlK4Y4CRdJrAUKLMpQrkp2YWfL5w2UtrM5iaT56q3E5YdAR87PFuQhs3oXQsLxsSr6gJFOsWePx0PEnSqetFVJXpeNIDsPeFHjk2+Re9vdQCVeEmyI7LOmAwGJIkTKdG7LasujpMTaF1Wft88ooyTS4pM2UlWE1X11341KC839/YBMhidNl7vdWwqM+Cn/7RG7YbY3ZwqNTSzb2oJbd5/m/PDg4f+lcAYQ2L3mCIsaMfM3HWjhvzOavMCgpSen12fbB1WTvhcNh24/kp6Zrj5wcJBOtYd+dK2rrusAmcHCMWO4ZPDbJky28TUVWGRkc8VmqUqXADvU9235KtWYvKAj66/wDLkhnGDZ3QkiUUJs1iqc1I6jrrC3aCwMSYvN0y9LLJNaB4/199x/MP/+Y32NjZSl43ZDG6KtwEDgG9Pj84BCyN3dKpEdKpEelqBQnnWsJS1zw3EQJYvmUzz2xaIzumb8W+wEVAQI2enr9l35IqZt76OYlgiObGxmJFTYBsOoWRShGyu5tYWeEn7bg9QE6tATCaKBsY+i+1alF4kbe/9122P9vjUQKBosZs84HX5y8j3lz0x87IGqHirSY35yg4k8kQSo6hBKvl+8jpmtSRuVU7YBYVAbfu+h6x5k76nITjsedeKgorkk2naBkblfMZgniyzhasRgnaBeFTZ8+APkgU5KwGUCaf8bc//ZdZ2mtZgpd4T6WxYSad4uyJY6xYa8d5OV2T8d/SWpVsdpicVcmYPsmFCX3Bzurjw0mXgDcrwvdvZeKtnwvyiYSD8MQYd+QKKCtWlvXlzUX7XWvl+WtmNIESrKZt6DzUruWdCZ0HHUv4TmnHs89fRj6RuS4UE2palkGn47l1Wbtd88vlyrpmMpkM8fPlRemkrt/SfYCLgoDbn+2RnSJOmaUo6n5W/ByJ1CC5mEZmNEG4KXpZIrZFW+X9ojm0a+g877BsXrIiaoHCFedzliRhqfUT7lmQMGMa8vREIKdrxM8PkjENOz6c0PFOmlTUBOg/9DF/8VfPMlFijW+1OLDidibg6vu2sfq+baz/d48AFItVVUxls3SYdrY5Nj7OieOf8Mmx42hZg4szFlU1KjUlbVPZVHre69Y2NTJ47ARDiTifHDtO61ia6WAt+aOHGBkZpqYwTY4iS4pQmLETCfE3gNfrI5/Pk8/n8Xp9eL0+NC2LMTFBoVDA4/NSU11NMFRrEzSbRctmsXSdIhcJNkeorl3Kkqrqnou1S//6+3/2nwBoXlrL/v3vuhbw142enl0c//QMr73QI9xu0TBN8sNJjIEYHWtWsmnzbwFw9sQxmQyIzHPIaRJoiNSXdSaLtvmhRFwmKG0AhCh+epqzJ45hmAZEluHP5cg4FvByceBCLlnTstDRScA5gjNzOSpr/ORzFrquk9I0/I4VdNS1AIg5XTEuAX/N+Nof/wn849/j39NLdSZNFo8HZ5Cnvjj7OL+i8lu//Vsy9lpaq+KtriSRHCF+/kMAVqy9i9UrVsoYMJEckZlrtLGdhkg9lqGTSA0u6ELn5eQl7rfUBc/F8LkBzPFx6bpVVWVGxJK6gWGaKMBQSSG6KzngEvBmgIiDuvf08sp3npH/VgIBqsZTJJIj+Pz9NpH8DWzYZMtlCIvn8/cTPz/IsRPHGEmnyemarNWJ89x6tQYlWE04FOKz2nrODQ6hRJbZdUDszphLkW9uchK8BAk1LQtatqyUo6qqLW7p92OYZlnsJ4rWLgFvEoSWzHab1SkqKCr9dY3MHPmIU6dPlTWKRhvbCYdCMsHIWbaLHkmniZ8fJBwOs2LNOsKhEJlslnRyDEOb4rPWSpK6TmMwSD7cRDBql20uNxcyN1lxAr3LWs2gQ9iAz0d9S4QCoAQCHis1yj/88lcAt6RUx21NQCs1Kq3fuDPw4w2GmAHZ9gRgnh9keChBzkqTyWYJh0K0dd3BmD4JJ47JckhpPChEhfRRWXDxADQ3NhazFy9S0RRBK4kt5xakF5oTSadG5sWJpXFhECh0raHg91NhWfyd0wdYKgHsEvAmQs1YCrC7Xh577iUZB+ZCdfidYzBTGydjGgwOnSeVSrI6OUI4HMbITzHsdK+IcsjJk/0owWoyownG9Ekm6xuZuniRCsviB46rX/OjNzx1UKzesMkmbvJ8WZf0XJR2vpSWaAACdXX4Kyrx+uwEpGndRoLRKFYmQ17L0r2nl3UtEfa99aZLwJsR/+tvXmDrruf5/U2/yYH3+6hviXgM0yxWhZs4c/AXZe1NXp8fqzDDqdOnOHX6FLquyzpeuKGRCxM6vzp00E4ClndRv2w5Bb9fkkGWbdIpCn4/dR3LWe+0zQ86ClkLnQsvlB0L8i1dfzdeVcGn2zXApg0bqFNUxg3dk9eyGKs6KX54jLe/912XgDczjg8n2ftCD4/uP0Do6KcQjdLSMVuymJmcLZcI4s21RGMeu9HAqyrULu+igN0J7ZDP82dP/jmftbbJ7BSn4A2w9nd+lxMLuNjS3ym+BKJorUSWyVmPMZLUt0QI2eRj092/wTNPdsMLPcxcoi/xVsFt344lLKB16H3OLW3GMM2iEA8SJY3pzKjMWkVDqFWwC8f+ikoqmiJUOQmG38mGKyzLI2YxLoVvPLcbf2OTbHw48doPGT5nl0oaGptRVdWORcfHpbvNpFME6upovvcBapd3UWFZjA0nPY1BO9YUWf32Z3vY+0LPLX99bnsL2LdzB+H9B1AinWJ2w+MkI0UlEIAWMKJRtIRdPqlUFUJAYzAklQ4M05RutsKyUAIBD4HA5/7uV77zDN/8/g89QHHN8i4qfu8RePMnDJ8bQFVVAj4fejotra2/oVFaP28whCVVU8tjWoAtviXsvQ2uz6JpSO3p2SVV5jdt+U02/Oc/BSiKjBK7rIFhmrK+FnXc9Lihi1jP4+2P8dqrvTK7nuiPscW3RL52T88uYpFO6hRVdlw7A09FgP5PjjDy/rvMTFrzXH1LRydKZBnLN2xiKtyAlcmgJRKe0hjvm9//IeF47LZRzF90HdHde3o5NxKnb+cOQG4uKta3RMqSirxueC4V3Hfv6eWvfueBzz3437rreTqaW+l9spsnXt5Dwe8v1imqJKFwx8FgiEBdHUpkGUpnl3S9Bb/fI57bcWHktlzTsOhmQrqSA/SWXMh3f9zLw099y1NYPjvsk9cNPv3pq5d9jb8e/Pxz14cuTkNyVr73iZf3eApLlhSXr99oW1xH3kNIu8n6ZSaDPxz2iKGpjgsjt+31WJQzIY/uP8CG/e8Qi3TaGeUleurEWgQRAzYGg2SPHJYu+Erxze//kL/70/8I2EVjUawW1tbrxJtC3uPCJx95Pur7BWALH93KZRaXgFdBSoEboTZ1ZCDOX/T20rdzB994bjcFW6yyKMhd6vIfe7ybwp//11ta9epK4UpzOImDcnoA5fQAFf/7/9wwiYuO5laZHd+RK6AEAp4QRc/cePO1V3ul8v7tDtcCfsl44uU9ZDfcuaB1e+y5l8hr2bKs2oULF64FvD3dfvnPO38t7yEW6aQ6Y48dTIUbWNcSkaJMEVXl+HCStRcMqh/exnQ8yQeqd1HEpi5uEI4MxOnp2cXuwyfdJMTFl5/pv/GPf39TzY64LngRYPfhkwyePFUmxgR2uUe5d2sRHJVXkHJ1gGdodISRVIrmxkYqagJEVJWvrlvNxs5WXty7T/77i6DyRnzL3Bjh5sHWXc/LQvv92x5i/X/6E9qammWcV6quJW4HmI4ni21NzZJ4QqbuH375K8/dW7/CV9etBuAnP/0Zj/z7r948Llg5PXBLSsXerqidzMt/h357K0AxqevF6XiyCBTFaOcmbxXhiTGm40mm40lJREE+sNXBCpNmsfneB6QSxFAi/utzwaLXTojlCPFGsKXP2tesltmUeMztsmj5Voj3hCd6ce8+krpuu1rH4hmmSYVpUDOWol6tIeyIopeuiBBrI5RgNWZrh7SCQ6MjHnG0uHXX8zy6/Ws8WKtekzv+Qi64b+cO+ubc9thzL6ElEvPijVlocEnZHhfXC8uSGR57vButoUmSD2AklUJLJKiI2VlwIFgHbVF8fkeWDh1DmyKbHZZb3H1qkKg2xbRjBZe3RopHBuLSeAniXYs0yDW54CMDcXlQX4o7196FEggU26KRSz736R+9U6Yo5eL6W77uPb0sPf0JWkMTQFFMBPZ/coSxox+TO3GYQLCOFWvvYt2dK+31EcFqGiL2EmwhBRcOh4lGmqlXa0ikBpn45S9KNXCKzp8vNwnp3tMrWe4ojBZFfCAV5Rsai6LONEc21vPt7Q/xsuMWXHd8/ZF5rw9zdIze732Xh5/6Fl5VsTc4ZdJ0TOcYLsLSVauJRpoJN0XnLUbMAD6tgXBTtbwvk80yduRjMpkM0fg5plrLDExx9+GTHuGChXG5Ukt41QQ0VnXS07OLc0ubyxVGHfIVJs0yvRIBJ34oPv2jNzwv/9HXsA6977LlBqBv5w627noeAK+q4A2G0BIJNOCehiDRLfeQs9Jy17CAkKETZCwlZTgUItrYTk5N41dU2kpUwQQJ35nQPdfi2TxXY/mMVZ28vu0+uvf0UmFZxdIO4o7p2flWEdSK9aOfVfkkKR1hbRnEvtL76i050X+zllxEp/djj3eTX253eo8NJ2keT9HVdRcAsdgxuX1p5YpOqfhQqoU4z7I6yxJL1SMESrQRPdPxJF9dt5qfHT91RR7uiizgo/sP0LX/HY6u6uThp74l2sWZ6I+R/aCPgM/HcLBuVr1TrcHQpgB7L24+k+G0s17K2W1RfHHvPk9Va4RMPFk2r+Hi2tF0/FPAHjNgw+ZivdPkKiDUHOLnB6UopqmN2/tIuu6AOeQrJd1Ci7MBBo+dYNpTKUo1xW9vf8jzbSfEum5JSOa9Pnp6dsq03jDtPbV53cAqzBAI1tHSFpVBa7gpKgNab3UlPjVIzViKbDol3TFQfGbTGr69/SEurFrvsucLQWPrrud57dVeHvh6N1XhpqISCFDw+9ESCbz9MSmq5K2ulCLompYlYxokkiOcPXmckyf7562JLXXRgnCl5BtKxDnZH5Ox/tM/euOqkswrsoD+0TG+8dxuAFKaVgSozqRpn56kfc1awuEwoVBL2XPE8uW2rjvY5ASyB4finD52lLWtEVncFMVOF9eOnp6/5fhxW4dGzJcIPcT4/p/h9flZuaJT1vpa9ElSKXuvnTk+zoUJnXA4TDY7TDY7zJCzoalUNVYQ7+TJfvl7hxJxTp09gwqwvIvpeJKIqvIPv/wV7WtWX1Fp5ooI2LRhA6/MinwLIiJSjUwmg5GfKito2i4Y/MpsILvJsF2yqLTvPnyyrIB5O2ge30wwBmKzylrVlZJMhjZFbpWtEitUGSi5lvHzg5i5HKtXrXauoR3LZ0YT5KdmOPyxncSIco3iLRN3LwIecR3f+Me//+IWcKI/Rk/PLvYtqZLD2hz5mAtODDGStt9Ic0MDGzdvIdrWLkV8hmJpLOeb1BZtxa+oZOZkT24M+EUt4H9n667vwat2WAR4vMFQsSrcJBUYhMUSsWA0YpuPUmFOsIvOZi5Hf+wM/bEzXJjQ5dLETCaDTw06BeoRopFmWUM0SxLbq/Fonkv/p2ZJ8fBT3xKyFEWwxwY58rGUj82kU/Y3LRjizrUbWbmik1CoBSVYXbZro7Tu1H6XrTLvxA6epK7TvmY10/GkWx+8Rjzx8h6M9/sY80D7PXaXi/F+H6Y2TqAkSRR7ScTWTqH0CjAU+4wPP/iQY44sXek1BaRqmKmNs3HzFlasWWeTs7ZeHLd6xGqzS5+GXYEF3LekSqb2XvtAu+jolGAMxKhndq2ACGg1LUssZtcDW9qmqLdqZL0pPzVjq9EThVDIjinalsn64PlI2PPypjV88/s/dJl0jSj4/XJk9OlH/oDCpElVrYqpjcvrUlnjJxxQZCKytFZFWVEts1yrKUrrsnYypiEH5+1MeSXhpqgMrbA3pmAZOm3RVrKtETg5W3q50iz4kgQUXRQdza1M9MeKAGPDSTnR71t7FytXdBKNNJOonRXZAUil7IxoGFhaOyKTlJyVJjE0iKFNoQSrqU7E5QqsraF6XocFi9gurgylirCFSZPsxYuMVtWQy+WkDIiQfzOlPqKPaKRZxodt0VYSQ4OEAwozjfa1yJgG+akZ+zFRpC52ZjSBoU2RUbJMe65tWc7nlmHOjdhxgzO7Kkkm/gM+fwM+NcjGNWtpb1sm4w1TGyeVSvKrQ7/i/YPvE4sds61gJkMsdoxTZ8+QGU3I4vTgyVN88/s/lNmx29J19RCKsGA3HVRYFsFolIom+zNtaGwm3NBoW0CfD13XGRw6z4cffMjhjz+UJZhQqIVAsI6urtU0NzTI+E9grlJsOjnG0OhI2XUTP1+zBcx+YPe5hO/fivlPb3i8qlL0qgqBujo0LYuu65w5O0BL25SMK0rV5n1qUK5AmKuLd2FChwkd2qKsjp8j0tohOjZk9uTfcq/LqKvE6Rnbaz26/wD5t37uAYr+cFgKp1fW2BrTgWCdlCcGZFF6TJ8k2thONjssjQjM6icOJeK0RVsZSsRJDA3KpGSy2qJgVoBp8rKTN5R+Ga6JgO/t38fWXc/z+rb7eODr3URWrfIYpllUIssIOlZwcPi8DHBFPNHSFmW1s/5K8VYzkk6TTo2QSadobIzQ0ha1yTc/fS/Dyf6Yy6irRN/OHRwZiPO3P/0XBgdi1D70sJQlBnuD+8ykBU7VIl+yx8TM5Th74phMMDKmIYmXz1lcmLBLaKfOniGna/ZKMW2cQtcagnhQ5ryXlKZ98UJ05Qn7aOfdH/fyxD1bAajfsJnCaJJMOmWvHA2G8PrSqKqKqfloXdaOX1Fpv2stmWyWrrMDpFMjUoasXq2BtqjcjetXVEynGF0aRdzOgjw3En89eI6Qc80e/W//1VaELUF+geU5QqbYzOXImLamdek+E3G/yIBFjB/w+fCqCv5wmAJQnUl7hO4OcEX6hZeNAVsfelhmwuJMUQkE8K3dtOBei4xpcOr0Kc6ePC47K1raoizvWlmmi7x6xUq6uu7CW10pT0yg/ETkVtx5cTNh+7M9ZfIec7cyCVKVQij2L3RtTW2csyeOSfJVNEUodK2hviUihT+Femss0nnFdd3LElDIg22ILCOvZRmdyXkKfj/BaFQSSmz/Dvh8zExaZNIp3j/4Pj//xbsMJeJEG9tpbIw4q+rHpdUr3ck7NDpCUtdJllTlM7X1LouuAdL6vNBDnaJS8PvxqsqCW5lKSSjI56+oLDMWmpYln7M4duIYx04cQ9d1Kpoi1G/YTNOGDRimSfL0aeL73gZsYSeRuH5hFyyD1LNnpB5xxx67zhSoq5OBbemqAZjdgSvcrNzHkcs5W4pma4Nj+iBWoVGoRUl8oHpdNn1BjBs6FZZFfUuE/LavMp0ZxUiel+qsArJy4VxHsW5WkFWUb5rWbUTp7KK+xc6qC/bTPeJ1xeGFaAm7bgRsDAbp6dnFodzF+aZ5fLz0GEb+BzKmgXn6FFZhRv6H/c66g1jsmMyG88u78OIhP2fpcua9PpdB14Cj2x6UrneiP4bXsWaRVaswolHqN2wWGoQL7i8R4uwi/hPXs3bFauo3bJbxnpXJYL75E8+bb/0zcO2rYq+4I1r49O49veS1LDOTs4VNbc4+M4G5Kw/CDY2SeIPDduq/tKFJfkjOOSYw29vm4upQOpM9UeOlyTluLfj9KE5G3LxpEyPRKGNHP7b3l5S64VwO3SFdZY2/TDbYEU331CkqRibNaw75gGseUL8iAs51j95giHzOIj50nta2ZfNftMaPv6ISfU7MYXdeJGUHRu2K1fY30zTxBkMekfD07dzB77/ay2sun75wWaYU33hut0esjfCHw9Rv2CxrhK3TkwCczerUNs22dc11tyIvEMZooj9GqXD7DbOApVACAZrWbSwjV2na7q+oJODzYRVmytZPpVMjpFMjMp5ov2crBb+f/HCSxmCQV2b3+/KEy5/rAmd8glh2TOwY8QA89txLRSUQwL9hAxWWxUXTIKVpVFXVyFkSfzgMzvm/ENEUr1fw+ykl47Xiijqix0riM7G7on7DZu7894+XbRy6FErdcyn5gLIUfuuu5xmdybmsuY7ofbKbWHZsnjXMa1mPYZqeCsvCME1SmkZeN0rJ56lTVE/B7/cAnvj+n8nXu17ku2ILOFHjlUFmXsvKIx4lECCyahVLT58m/cF7ZUduZi4nK+nCArZ0dLJ0/d0Eo1G5EkHswejp2UXMWWng4sa44u49vfNKbA8/9S2PV1XkxiiB177zlwvWFve+0HNdr9EVT8WVZjk7vrOTlFJLIaAUlUDA7ro4epQLn3zEzKQl03qRhIgsqjSFN0yT177zlx4nNpErqFx8Oejp2cXRbQ9eUkiqlKwT/TEqf/ff3hDRqSuOAUuznOef28X2Z3uoDygex40WmzZsIBiNStmHjGlQWVNOvJItRB4tMbsKdSrc4DLi11CuuRyhupIlIum+JfTcIMWzqxYn2rrreWon82WL8h577iWUQECuvUqePi3Nef2GzYgJrbmrpx577iXWTeluO/6vCY/uP0DmvT5WVXo5PZOndjJvl26Of3rNWe0NJ+BcMor4Yru9NrQoa3rOApbS3yXiCncGxMVVZcGX+vaUYu8LPeR1w+OQ2uMNhjz+cNgDePJa1lMa1Pb07HQbTl18cQsoiBg6+imftzv30f0HqDj4EaMzuas6K3ThwoWLm9cCzk3t9y2pEoNM1C6f3QLp1vduLXTv6aXOUUttX7OaT97ru64F6BtCQBe3GjRe3PuRlN4Vf19O/f7IQJx3JnS0n/zTdUkk3T0hixiP7v+E48NJHqxVCU/YetDhibFSubV5+Jv/9y4P1qrXbdeIawEXKR57vPuytb6Hn/oWa+69TyjgesAetRS6jmCX4TavWPOFxOddAi46qzerni8W2AglK7AllY8PJ6mwrGKoobFsRwhAVWtEcuZ6CEm5LniRoXRKztH0ljtDpuPJYlLXi3WKWpQiVA5KF9jgCJRfqfyGawFdSJfZ0dyK9fO3GfNA/YbNxajTTie0vZO6jnGun5Sm0RgMck9bK+FQiM88lfPIKCxmUtelIpa9TXM9V7qKo9K9LIsHlSc+pXfnDv7syT8nX9dYBEicG0BLJGifnmQiHKYGmMxk8E7oNK7oxDJCDBk61miCMd3ump6sb0TpWE77mtVUtUaI2FbR8+3tD9lbOPd/wuvbXBfsYg7qN2wG4ELHSnlOL8gnBKSEpPK6O1cSbWsv25wEkNM1lpw7y8VDH3DizTelRSy1iltDVz5S61rARQQR1732nb+ke08voSVLCFGkq8Iv9QHTSVCmbG0YQ5vCryDFRTPZLOnkGLGYLeGxVNdk/fDBWrV4ZCDuuVq1W5eAiwjr77fHIMTcDUDblEFDV+usPqChk81iz2+rtssVgqLtzGpFJ1KDtiTzxJitDWijuPvwSc8zm9bwYO2VqaS6BFwEEN3Nz2xaw91bv0JeyxaVQADLNDj+6RnyUzPgKJ0a2pRUTs3pGjk1TSZbD8dO2CR01PIbIvWzS22GzkPtWlHALr64d98VW0KXgLc5enp20eOc325/tgdvMGRL95omY0cPMxE7hamNY+SnpGyvULQQsAydIUOXGtOl670EIX92/FTpWlfHHQeZjn902aF1l4CLAE+8vEfEf0UhMiUmHfM5yxaZP3GsTEd6IQhptmikGbruKBOqDMTP8dnoiFx6/c6Ezot7bcner15mb4ibBd/GpAP42h//iYzPKmoCknwd0zlWhFTa25ZJFVRTs3eGXLjEWXC9WmPHf8kRjhz5mJ//4l0OvPUzDh04yNHDh8j/q73/zzk1KYrz5cudLbsW8DaFsHQbO1t54uU9xYqaANl0isGDfRRGk7Dlbrq67iIcDs8+x3G/goRLa1USyRHyUzNli4guTOiY5wfnEbP0teZsSXUJuNiQL9f48yTODRTHjn7M6PEjZY/zVlfS5rjTTDbLUOwzfGpQxoGzZMzIdV9iPUfA52N4KAFtUVvovOsOwsUZPvNUktR1jlu2ZLBc4+sScPFAzF8LaziHkOR0jQS2FWtzkol2p+Qikg0hIi9JKOK9YB1mLln2Wr7GdsKhELG2ZRBPMm7orgV0UW4NheDQ6PEjnDp9SopSShfqJBViZYNfUfH5G0ikBssy46W1KktrV0s3HQ6HpeCoQIVlsf7+rfS6BFycGDw4q6+Y1w2x6QqAibOnyKRTZLBl2D784EMSyZFZN7rA0uqsd1jWB8EWmA+Hw/bRnb/BVrolzrTjfgGPKEa3DA27WfBiw8zaOwHk9nSczidvMETtitn+P5EBnzp9inf2/4I39+4t2xkSDoVQgtX26jVvtV2cdqyhIB9ANjvM4QtZsR/EU2EabOxsZfuzPfzu49tdC7jYIEZfayfz7C1RogCoCjcRbmgs25Sp67pcp2Fq44zpk6xesXJeM8LcEo04rsvpGii1ZC9eBEOn19H6aQwGv/i6Vhe3LrzOvpUHvt6NlkjIhUMVzqakjGmr0uZzlpTRG0mnMQ99RE7XZGklk8lI8pnaeFkmHAjWoTU02ftCHO1AAbE8xyXgYk1AnNFYpbNLSiDndYMLpkE+Zy24NwRsoXld16msscnkr7CpEvD5MHM5qXym+/w0A97lXSiBgFyULfB5UstuDLgI8Oj+A9Qu75Lik15VkRrf8yymz4+qqgTq6sjnLIbPDTB8boD+2Bky6RSDQ+fJpFNlxM2F6qT6mZZIeIyBmIw9/8eLz7sEXMzY+0IPy5IZep/spjEYJNrRSX1LRFo2AUFGsU8uHLD3As7dGTL3j1DPL601vvvjXrlt9fPEy10CLgL0f3IEgFe+8wzjhu4BaL73AVo6Oss2KGnO9gOwi80LkbAUd629S8rvOa5dSu9N1FzZnhc3BlwE2OJbwl5mVe1FOab53gfwV1TKjfciGRGJCcxuyoT5e0MCzt4QI5NBCQQ8r33vu1Jz8EoFqFwCLgKUSmg4QuQeJRAoNjc2YrRECDmLyEsX12RMo2xpYSnxhOKtECQFPD94+slrWlbjEnARwVjVydtOc+o3ntvtyfr9xVAgAC0RvL/3NbREgunMKIVRe5eL1+enpa4OJbKMqnATXlWR1lOQb2w46RFquX/Re/Wqqu5c8CKDyE77du7g4ae+RTAaLQLymM6RUZYSy0pnF95gSJZYwD5bLo33tj/bc80i5i4Bb6jr28W5pc1UmIaco52OJznZH2NrXS37rTxdyQH8W+6Vt32j+/Eb/K40SofGtz/bU7q5oFj6yNIOGkfxVlg9sh/08d7+fZLU1yo66hLwOhHNv+Ve+bNYO/vyH33tql/r0f0H+J/tHde8e+1K8cTLe+bp/T3w9W7qN2wulorK57WsxxiI8e6Pexd8jYWW4LgEvMlcXkdzK8aqTn5bt2tjQ6MjtI5p/OrQQUbX3cnmFWsoTJps8lZ9CRZw/pcnFunkr37ngcuS/tH9B+QWzq7kwOeuebhSuHXAL2hFnv7RG5e8/+6tX6Gp0lessKzismRGivpU1AQYbmshtHETXY6KQFtTc9mS7hf37rNlLm4wjm57kK7kwOda3Ne33UdXcuC6ks+1gNeI7j29Za7rld5XF9zwntT1YmHSpKImME/mTLhqIeoj7hsaHfG889ILfHrimHztL8sqih0wpas2REE5fP/WG7IpySXgF7B+HRfs7e+eO1fhWLcFkdR11hemFiSpgCBgUtcpTJqetqZmvr39IV7cu++axR9vBbh1wGu0fFUnjjDUsYKppUqxTp8//7C+MIVl6BjaFC2AFaxGzIyJ2wGUYDV+RSXj3BdRVbBVSbl761ek4tT10mS+2eBawKvITjPv9bExm2WyvpFCQCmW9r1N9MfomJ5dNat47RkJ0TWsBKsxtClyVpr81AwZZ+2tTw2ieJ2O42A1ZmuHVBh4sFb1gH2gv/vwSR6sVW94duxawJu0zBI7PcDrO3fQZQ98yy2hE/0xjIEYvuw4w8E6Wtqi8nne6krCTVH8iorlTInlp2Yw8lNyxNFucbdncqO00+CI/TjzFFKfuS875rrgxYpYpJPqTNp2rfdvpf/Qx1TUBJj45Aje/hheYOmydqKRZjkjIabEREu7X1HxK0gZNIB0cowEg3LOIqemgfq5ylJS9ux14OkfvcH6wtSXXq5xXfCv0frZf9vx12PPvURzo60u6jlpZ6r1ak3ZNJmAGOwB5on5gC11dvJkP4nUIIq3mmhbuxyJjLUt48FalXcmdEFI6Y7hyvX3bna4dcDPwaHcRXnK8cDXu8lr2SLAJm8Vq1estDXymqKXJd/l0BCpZ/WKlaxYs06SD6Br6Dw/O24rCgjZs9LnXan+nmsBb1HMbS0S0mZKIIASCNA6ppGz0iSSIzKZEGScO0k21wpeDsJCCusIUP3wNnm/U0f0iG1Gt/rqWzcGvETGK+As40YJBMosUDY7TCaTIX5+kJF0mnzOItzQyOpVq4lGmgk3RctiQEG+uZbxUqTMZLPEYraL73obPHeuKtNhFl+Otq473CTkdkSJ9bM3wdcEGDd0qjNp2qYMxLBhIFgH6bRs3BRyF/mpmbJMmBK1gUw2i2Xodv3PIaQ1R0tlKPZZGdmj8WpMNwteHBCH7gKhJUvIplPED/bhy46z8oHfp62rnlByjGx2VnZCiD0GgnXSLRv5Kcb0MySGBgmFWqS0bYbZgnQiNSiTGbBlcvNTM9Kti8w6uUDBe7+Vdwl4u2MklUJLJDhz8Bc0NDajBKsJh0KOklQ13upKWtqiDA8lMLXxec8fHkqQSiVpbIywMtuJ1dZuu1ln98bwkK1CRVuURPIQPjVItLGdELMnJWAvk3Et4CLAuZFZSVktkfCIDLShsRlVVedlups2/5btNhNxEkOD0vX6/A3SQuq6jq6fcog4QEtbVGqtgK04JcQhW9RgWR1RbioaHWEklSprFLV+/rZLwNsZ05lROQ9Ru2I1vuw4p86eITOakHGebbxa8SsqUce6CeIMJWzhb1MbZySdJpNOScIp3jDhcFgex3mrK6XilDgrBt0+J66tJ3vxYlm7vGsBFwEE+RqDQZpDKqdGk5w9cYyzJUlIJpMhMTRYdvQmdmuUIuC4YpGoyATFgXC1aSe29FZXkrPApzXgqa0ntGQJo+Axkufl1svRdXfCqy4Bbyv07XyK3Ye/Rl92DPOf3qB2eZdnCooTmoZVOIGeto/lVFUlELQVo+LnBwkE61gHtCl3lJHPr6hEG9ul5StVmJpbM7QMnZyVxsjP7uuYrLZQShKQ4XMDtB/8yHmvO1wLePshyOt7nyd8/1be/t53eXHvPo4PJ/EGQ4QDCiOTFqqq0tgYkWsNTG2cVCrJh9o4+akZWWYRyYpl6CjZanIOjy5M6PjUIGGn/CKIWJqYmNq4nVHXNzFl6FRYFmISzV8iCO4S8DaE0DYBjY+OvSJvL3StodI0CPh8ZTs1AsE6RtKO8qhp0N6yjJUrOkk7bVaZ0cQ8ibOcrnLq7BkZ/wGSfKlUEqswQ6FrDU3hsBiX9IgJNNEc4RLwNsVEjZc+pwU9r/XYMZujLOWvqLQ19HI5rMIM/opKrMKMVIyambRIpZKzFoxZZXlAauqB3Y41PDTrXk1tXEpjLF1/N00bNkj1gYrYSWi6j+49vbzy5CPAMy4Bb9840I6tHnu8G61EziKvZaWaqCDc3OqcUJ4yczlG0qfk4zQtSzAYwqqrK3t8KpWUaqWqqkolgmA0SoVlYZgmSiDAa2/9M48+u4NNoXp6r3AhtEvAWxyhjZt4zZGb7d7TKwd25sLr85PPWXh9fvwVlVLIsbLGvr1UgUpYSZwzZEHMQF0dFU0Rqb1imCbJ06fLFAhe33Yfr99Gn69LwM/BUGL+xh9h4QSZGhqbJQmFvp5wteRy4Fi8MhIuIA65dP3dUs3ecIbCL3zy0Wxc6qid4hJw8aAtGpHWz7JlyGi+9wGUyDKM5HlpzUoVQ03HAgoSWiVyZ/PybcfyLV1/N5FVq6ToT17L8gcv9PAEdkeOPxwuGwV1CbhIkNLso7LeJ7vZ/qydjNS3RKSLzGtZjIEYo8eP2K7UieNEZmxq41Jjr1Rfr7LGXxbr+cNhsCwR83m2+JbwBPNnkF0CLjIIcUewFUCFUhTO+bA/HKa+xY7bjIEYhdFkWZZr5nKoqip19WTMWBJLKoEABftvj5UaxXxvHz1v/fOi+HzdjuhrxGOPdxPauKk4FW6gTlEZN3Qh5iMfk9cNeZYcjEYRoj8CIsPNa1lP/P/9C4cP/at09xWWxQ+eftIloIuF0b2nl+pMGqVjOdl0SkqblZKslJDC4oUoepSO5WXL/EaPHpUnHIsNLgGvAkLcsStUP886OTMj4MwMO/JmZZ9vXssi1EQXwkKSaS4BXSyIUvHJtilDDgY98PVuqsJNl7RoIpsuJaUxEOMra1beltIbLn4NuHvrV9wPwbWAX35SMrruTnmEd2QgPk+0u+n4p7z2aq/7Ybm4sa65e08vthazi8/D/wfWI+GsANaobAAAAABJRU5ErkJggg==",
      "cluster_02": "data:image/png;base64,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",
      "cluster_03": "data:image/png;base64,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",
      "cluster_04": "data:image/png;base64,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",
      "cluster_05": "data:image/png;base64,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",
      "cluster_06": "data:image/png;base64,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",
      "giant_01": "data:image/png;base64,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",
      "giant_02": "data:image/png;base64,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",
      "giant_03": "data:image/png;base64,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",
      "giant_04": "data:image/png;base64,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",
      "large_01": "data:image/png;base64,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",
      "large_02": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAABidUlEQVR42u29a3Ab55km+uDSDaBxa4AAQRAkQZGgKFISZd1s2fItdhzbuUxS2cmMJ3Myu1t1zlZl4q2kXKnN2UvNsae2Zipbe7KZczKbmd2Zncqc2WxmJpN4Ejt2LnYcX2WLkixZIkURlAhQJEBcyMatge7G5fzo/j5+DYKynTi2k+FbxRJFiSDR/fT7vZfnfV5g13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt13Zt134Os+xegvenfe7zX0Sx1UY8MdHz31PJRQBAPDGBL3/hs7sA/HW3Uqlm+rvf735HXvdLX/06BRMAfOtrX/m5Afunf/KfdwH46wC0P/qrv6Z/PzQ6io984M5tgCuVajhzcZ7+/YenT+Pf/cvfe0vgJKDrs1l7gob8ezwx0Xkr95D1gJ/7/Bfh2TP+K+MVdwHIgO7Q6Cg+/YkHdwQNC8qd/h+xbz7+FM4vL1MgkCO128MZr3tDoNmLeQCA1mzCEomis57Rb14kavp/nfWM5T/98R+aXvv9DsR/8gDsvklf+urXcWh0FJVCruMN9dOvD46NAwDalTL9WjavA2MgHEY2n7ew/+/umb0AgHvvewDP/PjptwQ6chRr2TUMxIbA2+0AALXZRFNVAADlchkbNZl+T2BoGCNezzYwfvkLn7WQB+HNHpZdAL7H4Pvzv/gGvKH+Hb3Q0X37en49o2r0817AHBwbt9w9sxf33vcAjn3k4z1BV722hI2C/v83NjcAAKPxUYRCYWjNJv1/NVnGRiFvAh9rHrsN3MAg4okJHBodpQ/Fpz/xIL75+FMA8L4EouWfKvAML0FuTgcAKoUciNfryDWoqoqR4WEMxYZ6vs5AtB+zs2eRvHYVw4MxCEMjFIhWrw8AsHZ1CQBwfnnZ5Oksm0XTa/l8PpTLZaiKAt7hgKooyOfWUVcUBPv6AN75pu/r0NQUotEoBEHA5M23ol0pUxCy3v39BETLrwOY7j9+vOe/Wb0+HI7HTElBqVSjf//m409Rj3R+eRlCuQRVUzEYHYQoigiIIsaNI7WXLV1dwsraKjyCG1W5ZgJhoyRhZW0Vsqx7LE1VkVpZQXb1OgCAdzgo8MjRCgCqokAqSdAUBaWSBL9fhCsY2ubtqAdttjAaHcD4eAIcz0NTVXA8j8jIKA0djIfABMR/9y9/7x3L5P/JAZD1YG+nhHIutYq7Z/aajlxF2kQ6nd72PS7BhaOHj8DidPV8zUZJwnout+3ralNDSZJQl+vbXq8u11Gry6gZoGyqCuy8g8Z3AOjfCSAJKHmHAwMDUWSzGaiKQsG3kVnFyPAIbr/zLgp0jufRHwrDIrjZGJXecxaI73WS8isHwO6g+puPP9UZ7PJS7UqZHoGH4zEL+6SzR25HrkGSJNTkGjie1z2TnYPa1CD6/BgZHkby2lU0mVjPznMoSRIKxSI97mRZhqaqAECB5xJc9O8s6Hi7HSoT27HgK5fLehzIOxF0C6b3NDY2Dp7jsZZZNXlMNna87cRJhEIh1OQawqEwHGJg2/UbHBs3Hc3vNQgtv0rAI/U4FkSDY+OQr6fh9IsUdAAQ5TlTkkD+TmIyAsCqXDOAoJm82GRiAk6/iE6jjvTKCmRZhp3n0FQ1rGXWtt/Y6CCTMNRQKpUglcsUYILghiDooJJl2eTJyJG8sbmBerUKVzBEAagqCkbioxD9oh5TGgBkQQuAJifT4+MYicch+vzbALh44TwmZg5tO5bfSxDaf9W8Hhu3VQo5PLW8jL6m7n38ogjeziHS3w+MjSPKc6aEYYB5zVZ+HclCbpt3a6oa+kNhOI0bbnG6EJ/Yi2w+j821VRQKBZqdEq+XGE/AbvyskiRhaSkJvxiA6PNBazbhdm15M1VTIfpFyHINhXyexoKqoqBereoPQ60CuIVt4GOPaFNJRm2gqenv48zpVyEIAvpDYfo9Is9hU5JQq8u4nrwCceu6dL75+FPvKQh/JQDIlBIo+K4nr+ieRa6jpKlGrFeiHkxSNYg8B6dfRKyvD9lMDgPRfhyOx/QXMP7Mrq+jKtf0uK1QN7yVgEZJMv0OIs9hvamZgAcAol9ETa6hsFJESdpEwYi17rzjLqiqiuRS0gQ+8qdfDGxLPIhpioKNmoxEPI5oNGo61vmSHRuFPFRFQbXZMtynE9A02DkdWLNnTiMUDmMyIUIyHjDi6UulEjYl/WcZMSIFIZug7QKQKRuwwFOkTUjlkim4R1dpzCO40ZFrWJdUqGuryAhuBEQRq8UiYn19GIj2I5vJYSg2hKHYEK6vXoeiKJBUDZVCDul0GsmlJAajg9SzEWAKgkATCqkk4fLCPAWDx25DtdnCbUeOwiK44RDcCIXDuqfjeNPv6HYJ8Pl8KOTzqMo1aMZxzDkc0BQFQbcA0edDobhVrqnVZajN5o61QBpXahpee/UUylIJEzOH6LFPbHVtFeFQGLIkITAYA4DOn//FNyx+v/td94T29zP4jDodrdE1VY3GUWyWSQChair8fv9WXGUkFlUS662tYtE4JjmehyAIGB6MUW8p8hwie8bgEdzIFfKoyTXUC3XquQDQ49ftEjASj+teNJsBmjKqcg3BQJDe9I5cQ38ojLKkl3cICMnrhUJhLGeyetzn8VDwTO0/gPHxBJaWkiiXy7RUY+cdhitt9KwLNjUNol/EQGwIbkGAqqnYXFuFODpq8tqFYhHhUBiiKNLEBGPjnVKpZnnyp8+/q57wfZuElEo1/NY//xe46e57OoDeDyU3cGAwCt6+5ZmIR9RUFX5RhDfUj468xV5RjYvP8zySySRyxYIpC7XzDrgFASVpE+VyGcFQGKLPB6lcNh13xMNNj49D9ItIJBI4duQorq9eR3Z9Hatrq/CLIjxG+cMiuPWjO5fD/MJlCgKSBfN2O40FyXGaiMeRGNez+rJUokmHXwyAM1pzl+fnIJUk2N1e0zUbjQ4gZMR+sixDEARa05ybn9N/JscjFApBEATEJ/aaaqYAcPfMXsuzL83inpPH/ul5QPbJ8/vduPe+BwAAfU0V5NDNFQuYmDmEgXCYXji2DfbCMz9BSZJoQsLzvMkTqpoK0eczeTRNVVGSNgEAwyNxmjQ0VYV6H97oUhyamkKorw+FYhFz83NQVRV7jhzDsdgQjh05iudefB7JZBKqpiIUDqMiCGiqGqLRKAUU8WoE/KFwGMjnMT6xF9FolALVJ/ohlSRT2YbneITCYT1mVBs05Bif2AvObje176RyGX6/H3aeg9/vp9eEPLQjjTqtc5IqwXMXruDumb3vmhd8XwCwu8RyfnkZh0ZH8b2f/JgGzjzHI1csoKkqiHg96DT0I7hlXMRYXx9mz57BWmYVguBGoViE2yXQepxfFJFdy+AqU4YhnQhBcGMwGqNHOQCaFLD1tlA4jEMHZxCNj26Vchp1tCtlXG/UcebcWXA8D5/oRyGfRzqVorGjVC6jvy+EmYOH9KOd+TluQUAoFIbf76fHtdZVK1wx+sBBtx47in6Res1qs4WStAl/j7pfJpOBW3AjzGTFalODpqpQFAVO49oNRPuRSa0CQGfh8rV37Si2v9ce74/+6q/ZEoupyHz/Jz5FGcG1ut6MHxsbh8LUz/TMRMF1A5Dj44mt4m9dpvFWJpOBLNdMgf9ofJQebaqmmpIZWa5R8Pl8Pth5B+LDw1BVFdl8nnpgi9MFq9eHS+dfR6FYRHx4BHaew2B0EIVCAbW6TI/ypqpgYDAKPy8iHAojX8ijVpcR6uszxbMXTr2ue0Wm9BIMheHzbXVIQuEweKYGuJzJIsE7aOmHeE212URNrkEQBKhNDbydo6WnTUlClCnxHI7HcC61ioyqdT79iQctz740++sbA7I0pe4SC7Hzy8tIJRehZdcwEh+FIAg0DmQ9W2LPmKllRryjoihYWVulrTHSJWATmO4Ew+0SsJZZ1W9oPA63IEBTVajNJhLj4xB9fqhNDd5QPwbCYVi9Piy89gqWlpbA2e3gOR4Dg1HGe2lIraSxkta94c23nIAgCChJEjKZDC3lkPd07txZ5HLrSCQmTDU/4t1IqECK2wAwt7QEj90G3qEDlfzOol+ES3CZ4lJVVSGVS9BUFW7BjalDN+HogSnTdT+ne0LL4XgMT/70+V8qeeE98YCEPr4T8Ehmdn55GfmFORps8xxvanERAJKjhICPglFRkNgzRl/TFo7gZ49/B2uZVVNQz5ZGLi/MY3VF7w1frlWQSExAENxwCwJEn5+26yqFHESeg5TPU/CRY5MkAOT4PXRwBtFoFJfn55BOpTASj1Pw0VBA9CO5tIRcbh12jqPJEAEaZ7ebSil23gHRL5oSKlVRkEylMBodwL6padpW9Ahu2hd2CG5ohTw4nkdNriHGeN8u6/j9bkv3KMI7bdb3wvP96Z/8Z9z/iU/h/PIyLbFUCjko0iY6cg0duYYoz0FamEO5XIbHboMs17CWWaV1MQJEcpRkUssm8HUadaznclAUhX6tXSljZGQE5XIZJWmT3lCe46E1m3j+hecwd/ECOKM7US6XcfbsGcwtLdHERJZl5At5ZNcyWEguYnNtFePj4xiMDiIajeqvRbJuAwCqqqI/FMaJW25FNBpFIZ83JRYAkE6lkFxcMGW2TVUxtfBMhXEmkSJxIMnUu4vlrA2Ew5Q1A5g5jWzbEgCeu3Cl4/e78csEof3dBt+xj3wc4clp6vnW08u0fMKWLr71d3+L5dQyXA4Hqs0WCCGpJG2iJsvo7wvBJbggyzI8gluPzdbXMRCJwOJ0weJ0ged5XFtehiiKGIhEaCmGZLayUaqRmmW8duplVCslDMaGdQ+rKHA5HKgrCjYyq7i8IFBvw9vtOtjs5iJ1QAxgMqG3vapyjcZcqtFB4XkescGYHjbYOeQLeRSKRUglCRcuvG7EARo0RYEquCn4tGbT5K1DTEJBjCQn5FgmrUVy7PLGtY319aGz/wDOnDur95avLm11hwBkM7ltcXp3heKdNNu7CcBQuB9/95d/hgM339oBAKFWhaZp8Pp8CPhF2Gw2BNxunJ6dxRNPfg8uQQDH8/A4HBDcW2++3WqhUq2g3enA6/XCLbhhs9mgqirqjQY8Tgcsdg7VkoRmuwVV072QVxSxkc9hbn4ODsPLFYtFvHHhPNRGHRGGUKAoCpotPcscGR5BIBjE1eurCIoiDh+6CRzPw2qzwWrTL6HSUNCoVHQPEh+Fm+dRrlRQqVbBcRxsVhtsNhskSUJuPYeDBw4gtmcMnkAQPreAPWPj2LNnDJzDiUh0EE6nA4Lbg3a7rd8oqxWwWOB0uvTPAbTaLbRbLbidDgQCQXBMtyXY1wdLR894rTYbIuF+OG02yLKModgQNjY2oDWb6GgqDuyf3vKkVR1wXpsN1VYb2VLl0X3x6GMzJ+7AP3zrf/7qArBUqmH/4eMYmDkMMdj3qBjsg7VRR7vdhtfrRQeAXJMhSRK+/73vYnAwBp7joVpsUNsdiF4PjX2sNjvarRaUhl4Hc7kFoKN7GBaEtQ6gyjXwdg51pQFVlmH3+pC9nqZHbC63jmIhB5vNBs7OwWZ4GiuAZquFYF8fPB4vriYXEQmFcMfJO4yb3wZv5+ifHKd/kJ9zYHo/RkfiKGtN5NdWYYEF5WoFmxt6EuEIBOEbiMJtt8PN8wgF+zA8NIypyX0IiAHYOQ6lUgntlg4yTdNMn2uaRgmrx44eRwcdtNtt1Op12KxW+EURDqcTY/FRRIZGwIf7kS8UsJFbx3pOf78dI6SIRqLweN3U+2VUDbnUMvKFAryBIP7t5x957MjBaXQGhvHS00/+6h3BX/rq12H0GTuHRkdxfnkZ9mIesqpCMIJ7hxjAQDiMF575CfKFHGLDI9ioyZRwSQDT3ZbSmk1k1zI02yN1rvTKChxiwHQEVuUaeCP2IfT3Qm4dtZqMGmRsShICogje6YLaqIN3utDUNCSTizhy5ChO3HIr1KZGyxjkz6WlJaykUxgbG4ff74csy3j51Cu47cSt+MgH7kR23z6cuXwZipHBlqUS/dzq9QElCRfnLiEcCtMMlbQKpXKZDiexRmJIySjFDCX2Ima0HLNrGURGRmmW3q6U0a6UdVYMz5t65rydw5JRG72+eh3rlSptexp9YqwWi53JfXss33z8qXf8KH5XAEimvcif1WtLtAuQvbqE/UePY9CgTz3/wnOo1WRs1GTUNwpwORwm+np3bY4kByQrJsTSphFjcTxPs1cAyBfyWM5k4bHbkF5JU2YIm9C43UYS4XSZCtGyLFMw09KNqqImy8jl1rG6kgbncOisFN6JH/34h/jYpx7C0X37cHTfPixdXaJdGZIAydf136Eu15FcStJMX1P13nEv8MlMm5GUaQi3UZZluAQX1tPLOhuI+T4SdtAanOBGRNQZM+QBIe9PFEVEvB5K7n32pdnOPSePveMgfFcAmF+Yo8PWqeQiRrwelFQF2dXrSK+ksXjhPAbCYcymlrF4ZQEPfvijAIBkTY+pNjY3KFN4NDqw1ZQ3WnNuQdCLySX9pvlEPwVlXa7TJMcjuHXKltpAfqOK9Wxmx9+Z53i4jBvGORyYv3QRdt6B6cl9JhCWSiW4BQGJxASSxgPW1DRo1So2VA9Ov/AzrKeXERkZxeDYOJx+ERaDrSNfT2M9lwPP66BTS1tFc1IfZJMQ8id5yMjXVtdW4RbctMPhNpKX9VwOEQZ82fV15Ap5zOw/AEVRsClJ2JSBgCjC4XBA4TlIqoaOXENAFGFxuvROj+Gpn7twpXP3zN53FIS/VACSthrr/fILc7D0R7C6kkbd6GhcXpjHHfd+EE88+X1EBqIYjMbgE/0YjMb0onBq2WAKOyn4eONGEA9EgWN0Nfx+/xb/rqTSQvTVq0vYKBahNuo3/N39TIcAAFweDy7PXYRbEBAfHqE3m3gyvxiA3e1FfaMAzuGAy+NBYmKSHrll6TyuJ6/QY5YQRnnmSOQ5HrW6DFmuQRDctCXndgkYGIya6oDEJhMT2JQkCupcIQ+1qWFP/9ZMs6Rq2FxexlpmDSdvvQ3Hjh3pmfVmVA3jRua8WiyiUZLgcDjQadSxls9jcGwc33z8KdoleSdA+I4BkKTr/+4P/i949oxvm7q6/xOfQmBoGHaOw823nIB43/30BuQKefzpf/nPSK+kEezro0eQS3BhfDyBwWgMlxfmTUdOU1VgbzZ172fcRNKxEDle93zNJmqyTL/nwoXXkc+tbxWeDdp7jR30FsVt4CNeDQDOzL5mtPzGkZVKpv+TiMdxuVaBpijo74/Q+Q+WJpZcSkKWZZSlEnyinw4PuQU3Uisr9HfleL02GerrQ2wwBlVVIRu1xZpcQ6FYBGe3IzIyioAoYj2XQ75AB4/otJ4kSSgUCvRhPHnyVnNd0OBGEq4k202SVA2iAeCOXMPCa69g8uZbqSd85pkX3j8esPtJ+PIXPksIpaZOh8h/GMLQCC14zp49gye+/49bsRbv3DZRBgCHD289tXW5TokJJYZOxfE8stkMNgp5HD58BD7RD03Vvd9aZhXplfQN30NkIKrHlhxH6fEAYOc4CkAAOH/+HNwugTJVeLsdNVnWuyUGSWBgIEoTBVmWKQBZkoHuGUsYGRnZVmzWVBUj8biJWg+AgonUBRVpEyvGJB65Nqqm0mtIeIhas4mpSfOAPfF+q8UiOo26CYRsv13kOTi8en2VxIQEhIQ9854BkLTViAc0hH06BpPZZJVCDoqdA29crJ8lk9uGbDx2G43r2FkKAHAbRdbYYAyJRII+3bW6bKr8q4qCc+fOYmxsHCGj8i+VJCQSE/To550uUx84MhClMR+J+zRFoV0RAkRCBJVKEqLRqKmrwPE8OLudZqZsxkoYPSRcIF6xLtchyzL2jI7iI/c/gGvLy0itpBGNRreBjzBl2L61LMtm2n+zCdHno8we0jvn7HbcduLWnsVm0jvvNOq4vnodtnAEDocDEYfD1GM/emCKekur14dvPv4UBSFbzH47x7LlF43xjHmNDjPuR1s+AJBJLaMq12jJont4hzTc5y9dRF1RkEhMIBgK0zYUaaiTIHurFaWXbgjxlIAxVyxQEikAjMRHMRKPo5DPo2AcUcnkIgq5dZoBE8/HAo71emLXkcwOCrHkWKlcojMhLPuZJA9sDMfxvE7LF/3g7RwdhAdz5FFQGQQClqrF2e04eettGB8bx5nLl3HpzGnag2ZZ4W7BDTvPIbFnrKfCA/F+BGixvj5kVM3EsSTgYz0naeGtXV2ydJMV3o4ezS8EwOO33IZ7fucz1NspDFMDACL9/XA4HFivVKkHvDw/j3RKT0wGjAvC2+3IZjNYXUljav+BbcPaLFeP5eyRbJccsyylicxsZLMZynAuMDESSWxiwyNUBoOUUAjw2DkNAjje4cCYMYdMjlMyH0z4f6ZM2vhdCMPGY7dRqtX4eAJ+UaQP5x7jOpKkgpleo18nA1R+UcTwYIzWLjclCclk0sR+IQSEiNezo7xId+xHkhEWgIQv2G0Ga4aGUwPRfgthz7xV8YCfC4D33vcARL9IxHA6ADDCc3TGwNQkl2tYWloyMsYtjt3Y2Pi2o2qjkKeFZrZYPDNzk2nOgmR8VbkGjzFwRLyGJEm0B0vGLMkxXep6QMjPIMc2kcTYyVzBEB645x46jM4SDgr5PP0aWyYBoGfeNVmn9Ms1vUyjKAj3R/DJT/4m9eCiuFWiYWt1Is/RGh55mBVpE/lCnnIfCZuHfQhZb0v61d5QPyJeD/V4Vq/PNL7KEhTalfKO4CNekHxvF6nBQuLCZ1+aRTaf39EjviUAEuLo/cePI5vPU927L3316x1SWL7tlhOwCG4qdcFSybtlxgajMYyMjCC5lKReyc47kEylALWB0fgoPcqIl3QbtCbytKt0vkKnG3WzlMmNihgtPGJnzp3FEhMzsQAkE2xspswSE1zBEEajA7jzjrvoz+sYTOhSqQRZlk1FYlIy2mA8LwDa4alWSgiH+vG7v/cvMDwYw0JyEbydw77JSTqlR0ZLTTc/n8f15BVT9t8rcSNG6GcEoAScscEYYgdmTADsHubvBT4AmJ09C0VRcPLkrchmcri+ep2Sc3sBkeQI3fGh5ReJ/widiggm3nTLrfTplGWZZmy06i/XaDGXxINLS0soSZuw8w68duplrGczOH78FhP4WGpSYjwBURQpAOlxx/MmT0hiJ4cYoE/8+TOnkU6lDC6cbBo4Go0OwC8G6NdzuXUKTpfDgXB/hNKeAOC2I0dx/NgxXJy7RBMMEvMRz04K5N3loOVMFvWNAgW3z+fDnXfcjVpdBme3w+/348D0fghDI9u8EwCcuXwZ6+ll07gnG5p0g6+QzyMUDmN8PLEtoRNFEceOHKXlmLcDwKHYEP131iN2U7zYOLG7dmh5K97vXGqVpN+dbh281199BSvpFD76kY9hIBLZRpcngCCxC+lxsooEqZU0StImTr38IninSycAGDO13bacWsaxo8ex/+jxbUcV8Xikgm9xuuiA+bXlZSSXkrTcQYq+5+fnaVxGEwhGraAq1wDeSSfi6ANhkFV3LC/wjm1tNLXZRHb1On3NbioV+R6STZO5ZN7OUZm4patLNEasFHLIrmVMXo0FIRmAIubz+aiKFkmcSGI3mZjYUQlspyO4++vZTA5nLl82SZ54Q/1gtHss3QNPOwLw3/zbP8BNt9yK88vL20oqJDg+PTuLywvz+NinHkLE69k+q3EDI8AknuxHP/4h5i5ewEBsCBvFItazGYzGRzG1/4DpuCT6KVP7D+DOO+6iwGMDdodRPiASadm1DK2HdVPwySgme5O2OH5uva5oyF+YXa4T0+Pj2yQ2SOvQI7gxEBsyJVOEq8ce0+TrJCtmY7dCsWjynOT/ksoA6aqUpZLp+/SHeqVnTO3z+eAXA9sIqxzPY2pyny5rAlBFiRsBkCQxJBSxhSNYvXiBJkN1uY477v0gfZ2MquGpZ5+xsFraPeuADz38CIjW8Je++nVUCjnwdo4epetGG+qZn/wQv/3Q71L5L7HHcUHA1g3giNcDGPGZoijYNzmFuYsXkF6+SrsU+UIO9bNnkEhMwOfzQVUUNDUNLo9HL6Xk87jnng9CFEWsSyolC5AuA0lEepVKZFkGx/MYjMZo649o+LFNf1VRdO8HpwmEo9EB3ZsDCIXNsSSpE5IZDUK8IN5XbTYpOAgoNVWFZIDCJbhQKpXA2e2U+UyEjkhNUypJdPKP9XzkezcKeUrpJyGMquhDTeRnkiI6K5pE4uu4EXeuFovbAHjm4vw26RKHw4HD8RgOx2P48//+F6jLdRw/dmxbhn1odLTj97vpwFNPAH7ra18x6RiXJGlbHY5Q47/z3W/jzkIBt588SQP/biB2/520eEhpYXVtFT7Rj0/+s9/Gd/7hbw1Gin5RqpUS5i5eQGJiEtVmi+qf2N1epFfSuPDGeQxGYzQT5Ox2fWLMAB9bjujINYg+P0Sfn8ao7PHF8Tz6+0KmOQtCczeBkHdCENzUi7DkCJLl2jkOudw6PVpZCn03nZ7VgJblGsbHE6aOCfkeKu/h2k7R7z6CVUWhIGSlfT1QmDhQoJm6ZkzPBQZjuM2ICXsdt2cuziO1eAUjw8NQFEUnMSiKqcwzlNiLS2dOb0ueiJHCdalU205IfejhR/CRT/9eB8CjJMHIZNawnlvXdfA0DU2tCZ7jUK1WkcvncPbsa7DxDuwbG4PTZoOkanAaTGFJ1eAXBNjtdvrhcfCw2+0oFItIJpPgOA59gSAOHjiAQzcdQblcxvLyMngDuK12C/l8Dn6vV+ewcTxKhTxG94whFhtCQ1XA2e0IBgLoC/bB4XSi3Wqj3Wqj0WjA2mohe30FlUrFyFS33gcAyrbWVBWC2w2vx4NSuYxcNgveujU2w1utUDUNo0NDOlu51dLjKY4DOh1kNjaBVpOypK02G6R6AwOhEGCxQGk0KJm01W7rwCgWoaoKKuUyZFlGIrEXo/FRWG1WVJl2oMvhhEtwUeIr+SDvgeM4+EURTocTgT6dHW2x2dE0Xpu3Wul7cXk88Ho8lFkN6IzrTruD8eFhKG4v1q6vIpMroFKvo2bnEBV9yGZyOHt2Fi6nCx6PB3YDvK1WC4rbi6ioP1g+pwuz584idXUJm+US7DYbak4Xrp2dhd3pQmVz89HjN00/9qGPfXIrBnzo4UfIDC7t3aorKaRTy6ZhF/I5SRCSyUWUy2WsZzM4efud+MzvfmbbscvWsbqNCECS0gOxJ3/4NJ798VMmosDE3kmIfhH53DpiwyMYGxunpY9QKIwEk+WxtufIMZx77hm89uqpbTHe8TvuonMpptKLXMfLZ89sj/0ABANBswczSjhsWYctuXjstm3xYHetk0h+HDt6TCfO2jmk02nU6vK22NDk6ZjWXKivD35RREmSkFpZgejzwe/3024ICaNq8vYhI9JD7k78eDsHQRAwMqzPymTX1yl9izVy7xwOB5LXruLCG2+YvPf01DRefvUUPHvGSYHa8qWvfn3LA1587RU4Wy0M7t1HPZ/T4YA/EIBWl1FSVPBWKzwuFwLBIOy8A06HE0qjAVVpwGIBVldXcPHSJYyPJxDy+dBotenxa7f3bjsHAwHI9Tqe+dlzmJ+/hNOzp3HhjQuoyzKqtRpqjBfwebzoWCwIiAEEgkFks1lsFItotlqI9A/ocZPhGYjFJ/Zi0OvBxHgCsFmRMcQl7bwDJ+76ACJeD0S/H5sG/X2L/dJEUBSxvp5FU9PQbrfRbrdhtdlQb9TpR6VSRtPOQfR6YOcd4Ox2KEZpRVEU1DUNarsDNDW4vT7TzyA3TJZlJPaMYebgDFqtFlrtNlrtNoKBIOoGwbTbBLcbDqcTgtute22vFzabDZYOkMlmYel0UKvX0Ww2MRqPIxLux2ZJQsWYW+kGn67Q4IbX44XNaoPD6YTbJYDj9EJ7X3QQx26awd69E8iXq0CzqQ9/2TkotRo2JQmFjSJUVcX85cvgOU4/ZVQF0eggJg/MwNJsotRqA4DlpaefhLPV0mNAQigwVgmgs56BpqqUGu7z+RAMhdHfF9pWZVebTVTlGu2haoqCfCGPSH8/Bd9O3o8FCQCcevUVKjfrEdxwORwIiCJUTUWtJqNUksA5HJTVQjLP4ZG4iS3iE/0QBAGJPWOmIPju2+/E8GAM//j9f8T05D6IPEef3MnEBM2YXYJOVHC7BBw6dBjn5+fRrFVMZAT9zTdg5zhKkiUejjC3yXsB76Sfk6SELdWEwnq/mRVZIkYUHrq7HJGR0Z5J33ouh7gxwlBj6qHjY+PYlCSkUylTi7CbyEF69ezEH2/nTNexUZKoeix7avF2DgFRRDQapaRavxjAsVtPAgD2334nAleXwGoR2gGgqKNy602zqb/xJking5RO0uk0VE1Ff19oq6Ar1yD6RQwl9r4p6ACYmBbxib2IT+zF4vwlPPfTZ7GxuUFBzXM8eFEvoZTLZVQrJSQXFzAQG8JofHTbzSlLOuGzV//z5MlbaZmGVO1beb3zkdgzBt7OUXYJKQwfmprC+fPn9OSiSxbNI7hN4GM/J0c1OfaXjR44K4CkF+pruLwwT0skRKqjUCxScNSYVlvMmNUgYQ4BIiFXEBkOP78lRjR79gwCooiReJxSt8jxTbJgn+jfahr0uF+ECbMpSRhgevzU0YgBOBwOzOw/QNUfhhJbVK12pYzBsXE8d+FK54/+6q8t33z8qa0YkHhB0l5LvvgzUzxw5OgxKs5NZCYGBqK6Qmhdxko6RUH4yU/+JoYHY2+rs0IAS0B5/sxpPP30D5BdvQ7e6aJUqbqiQG1safbdedc9OHL0GJqqRp9e0h8GcMM1CzvVt2bPnoEkSbSXTITJ2RYeG0f2ajmyrG3ObsfVq0tUcYFzONDfH8HwSHxbHZIFLOE5sl5xJB5HZGTUVIQnhXhCBmEHp0jsR5jXZPdJt/p/wxiMYgUxaY3QYN44HA4cO3YE51KrkK+nTU6GjQFvZLZwxNQdoYHZ5bmLbHekww0MYv7COUztP4ByuYwfPf2UaTiIFE+lkgRB0Cv5y6llBANBlCSJUoO8of6eZZhKIWdy3SYwigFMJiYgfPI38Z0nntg6/gwAEguH+jF/6SLK5TI+ZDCsCauZ2NLVJVNLi20TZVKrPYeyWc0/CFv6guPjCVocZssYnCHx1q1+T1jbTVVBzmDbUBaKAUZfV0kGANULJHovdADLmCBkgUYeuIFwGDAcBuH3rVeqpmI/6UbxPI9jR46aqPebkkRrj93GczwFH6CLGGW7W26GUHw3z5CUapi2XG9C6jM/fhqf+/wX8eUvfJZmxJbNIs6ePUMVAo4YvzRbPKWMXzEAT14/ikmrR5ZlNNdWoQgC7ckqikIL2zsZIa42VQ3HDh5EoZDHcmqZ0qR4pwt+v0hJo8nkIlRFwe133oXIyCilLQFAdi0DX3IRstE2I3Ur8udL19M9e65DsSFYnC4szl+iRxYAhPr6TANCPMdT/l2pVEKhkN+246Mq1+gDRN5DbHiEForZuJD+HCZLJh2M8YMHKfB4O0eZOAORCB2/tHp9iBpH+FBXp0JRFKoiwQLPxMTuqj+y16PbCFuGtAcDRgel18lGMmi2bdqzFffQw4/gW1/7Ch56+JEOACydPkWPvJsOH8O+ySkauLJsDPL50uIV3HLi1p5MDZfgoktUyHGwk6lNjdK4SIxyeX4O6ZW0yWsQ+hTxjEeOHIUguGm7yy8GcOjgzLaeMVseUhQF42PjPY9kUnglN510U8j0Wa/yxtJSkrbntuk5G4Xs0ejAtrIN2xlhKfpas0l1CbP5PNbTy/R3IT+T9NiJOmw0Pmoil5IBI9InJ++ZOrDV61Suo9vcghv7Jid7KpARYLFLcciR3m2kh01uxac/8aBehvnSV7+O4cQkLr72Ci6+9grxgI+WNjawuXYd9bqsz+oW8wj2hXD40GFEIhH4RT+CwSBC4TCCwSDUhoJWu4XFKwvIZrOoKwqKhTxW11ahaipSqWWsrl5HuVLRp94GomhyPGztNmw2G/2we31wCG64nQ4MRgcxtW8f6kpDf81aDQ6XC0q9TksaJC6s12WkUtfA8w6Ewv3gOB5HbjpsvgqahoDbDafNRp9Ou92OfCGPXC6PQUNaLZvJYXFDwqDXA3v/AJTNTbRaLdp7bWpNXZfG60Wr3TaVN4LBIJwuAcvL19Bs1NHWVLQ1FUq1gqaqgrNZ0dQ0Kv1Bb7TXR0sw7VYLsFjQbrcRHx7Bnsl96DTq8Pr96GgaytUKWu02crkc8sUiqpUKCoUC1tIprGXW0FZV8DwPq9uDjqqgqTRgt9tp2URSNbSVBvZOJuDxurG2lkG5XNYTPuNDcLvhNIr6LYcTHrdbBx7jJRWjvVevViBLElo2GzxuN+xO57YPj9OB2pbTeSxx4nZY2E3b3WtEO+sZ/PTZn6BaKZkKwqPxUXz0Nz5BVTdlWcaFN86jkM9jZuYmqJqKJ773XYT6I+jvj2yLc1hSamI8YVqowpIlCaV/9sws5uYv6V0QZqEL4enlC+YZh1pNxvHjt+CjH/0NU0Bek2sYSuzF4Ng4Vi9eoAXfbhb3TonLcy8+j8vz89Q7sfO63frPTVUx0a5olu7xmDJoElcHQ+GeW5RCoTDuufsDpnKHw+FAemWFTthxvFmBP9TXR1un7FA+y1AXjRngASbRXJy/BFmWt10TdnPUTsYqKuy//c6ex3Vq8QocYgDf+8mPLd/62lfwuc9/UT+Ce+2vlRbmKFgIN65aKdEbDAAPffozGB8fR0mS8OqpV8A7HLj95B1Qmxq+++2/Q76Q0zWNGSD2yvjGxxOIDcaoghVLxlzP5fDEE98zKZqWpE0kk4uUVZzPrZtAWKvJiAxEcfvtd5oGh9yC23Rx1q4u0WTII7jpz+8V85DZiQuXLlJOIQkx2F6unXfQshTZekmY1iz4CCuaZMTdnZVuWti2xMBITrrJrwAo35Kt7RHa1sTMIRqLkxOAjYnfSvmsu5TWKEm4tryMmlyDW3Bjz+goxsfG6fBSu1Km4DaWKNI1shZSdgH04XEiCJkwVhA0VYXy5KpyDenlq6jVZEztP4BjR4/ToiZhBO+bmoIsy7SEwlpiYhIfeuBBGjyTUs3FuUuoy3UkEoltsRrZ8vPEk9+n2SBZ5rexuYFgIEhlPAgIazUZo/FRuDwejMZHsW9KV386dPS4iRoE6NIYhH5EOIQkvrGFI4jyHA3kWa98/o0L29p3hOXCLhMkrTx2zJPN5GnJxe01bcHspnd11x75HkAhr7Vvapp6aVJG4g2pEqKKSmY9uin47Nd7zYiQa0Ou0+WFBSSXktRzuwUBob4+etK0K2XMn3+dxtCBrfKc5fzyMuzp06doT9fFdDM2mF1lbA/00KHDiA+P0PkPtuSxKUnIFfLg7ToLhYj8EJub0/uDn/zkbyI+sZe+AbLhiMx4EOYKAGzKOhg/87ufwY+f+Qk9igHoADfIok2HAzzH06yOczjgEdxYTi1T2hYpyKqqCrWp0SWDHM/jwx96gLKCSY2Q1AR7sa/Zaj85hgVBQHb1OpKLC+CNMIKIHJFKQi/AEIIrmMGn7t4z2yFi/52cKuThJGWcxHiClmnIRBzJVk0qstgSpERfH1aLRZy5fJlq9XQ/fMTjrRshABFPYuuVmUwGdbmOzbVVXXyKwUhHriF2YAZrV5c6X/7CZy22Vqv5aLVWM+mg2Ox2KLDCxetyZS0jWG61Wjh802F88J57YekLw9cfwUgohHq7g6bSgMvpRKWsB+N1VcVGPoeOxYJCoQCbzQqe45FdzyC5tASt0UClVsO1a9egaRrcghvBQBCtVgs2g02iqipsNhsGgkFwHi8mp6bhdbuRTqUglSSsrq6ikF2D2+OBpijoWCzg7XbYbFYMD8dRlWuoV6vIrK3ijUsXsZHPwc7pGavSaKDdaqFUKmEtm8W1a9cwGt+DgWg/lSp7+dQrKG5uoKEoJiZNpVKB1+uF0+nckohzOGGz2RCJDMBisyG7topWs/mWwEeLwUoDzXYL9XYH9VoFNquVysXZrFZ4PF4EgsFt8aDD4YAguGGzWmkC4/V60W61sW9yEkOxIWRUDTaLBTVNg8fBw2Ln4OuhvOoTBKylU7j8+llwdjvsTueW52s2YbFzaCoNzM/Pw2azIRTqg9frpVukvF4vgn19CASDsNpsaLXbUDUNPKePTLicTvxkdhbrkoTbH/joYzZB8DzK2+0IhEJ639frg8/vh4upi7VaLUglCU6nE5VqBblCHrFxva5WlqRtKbcr2IfjMzMIhsNYXVtFIZ+DpmloGHQkjuOxtJSk44WCIGDPnj1QmzpNCR3QbDg6GIOFCYoHJ6dwbHoaC1euoFou4eDBQ2jaOTTrMpqtFmx2Dn6fH8WNDZQ2N1CplmGz2WiGrCoqhoaGwfE82q0WqrUaeI6DLNcwe/YMODsPnnNg9uwZHWgeL5wOJzieh91qAywWeL1eNFVNb9gL7m1M8OGREbg9HjTtPFwOHpzHh9jAAILBPgSDffC4PaiUdfKDzW6Hpiiw2e0ol8vI57IoFfMoSZsoSZIe3+bWUZVlbGxsIJPJYGNjg34oqgqr1YqNYhEcz8Fqs0Np1OHxenHo2M0YiujlHq/NBp8goK0Y7J5mExVN6wlCS18YyTfewNraGlSlDjfPg/N4KQD5cD/6PfqSblKJ4HgeLocTol+Ez+szZdPkfh6Y3o/vfu8fkc5mIQb7AOAxy0h8T4elOpF1U72C4lA4TGts4+MJHJjeb5r5IC0wNqBdr1TxD3/zDZw+/SplOvMcTz3DiZN3YKpLcYrELoIgmMR7uttOs+fO0hhVKkm6sHdfH5qaptOceggQqZqKcKgfJ07eQRfOkIIyadCTDUg7Hckke2Zrg2REkn2NgCji9OwscsUCbdOR+mS5XDa15nb6fdnfu9ZjR5yb2SvM7qObPjCDfZNT20YQQn19ODC935RsEA/JFuNXi0UqKsDeVzY5y6gaFl57hYYGO/7uqorbTtyKgWg/XnrpFfzsyiJhR1tsfjHwKAAojTpcbg/q1SoaSsOkFkqOYMHtRsdi1Z9co45W2dhAo9GAz+uj8SB7ZDttNhw5fAQev4hquYympoF3uuDz6dQkonDvMbxKQ1GotGxuPYd6o06JpeSjvLmBdqsNC4Br167StVXhQACqpkvS1ut12OwcbHYOLUMgiNQZFaWBpcUrcHs8mJyYhNfrhZ3n4HI4Yec5ZNYyyK6voz8cMR3Jq8UivKIIN8+jVqvBZrWB53nYvT54nU5YrVaUS2X4RD88oX40Wm30RQagVCrY2CyiWCxCURTqMYnn3twool6X0Wq3TB8kFAFg/O5W8Dxn+iDAs9ls9D3yThdgsWDl+grWMmtYy6yhXCrBZrOiUqvBb/AEFUVBq9XC5uYmbBYLKvU69Yg+QUCHd0CVZVgEN+qVCqq1Gix9YUwMRVGt1jAxFIXSsUCVb7w8sdVqweoSYG11MD29D55gCMlr1yyP/Ivfge3EB+57NBwdxFo6hUAgQEHXUBpQVJWyZqvNFpqNOpxOB/xiAJMTeyHLMkRRxO23ncSRIzeB5xyotzuwoYNivWFiRe8bG8PE3n2A1YpMJgNFUTA4GENVruH0q6+gJssYGBzUV6Uqip4cGO0rzYgh2P5no9GA4HbjwoXzKJfLmNq7F75AEGqjocd4zLFos3PgHU4KSPKhH2dFeL0+BIJBCvSm1oRUkrCcTsHicMHa6uD66nW9ANtsgvN4Ua9WUFca+u9ltNecBgj3T03D6/fDbbPC4+AR3zuJRHwUwVAIo3v2YHTPHgzFhnDL0WP42D/7LXA2OxJ792Fy3zQOHJhBuD+C4sYGPG4POhYLjSVVtffQFwGqy+2Bx+1Bs9UCx3H0KBwcjCEaG9K5fjYbOF7fqdxqtSCpGhqtNuxNDTZ0TLGpTxDQbrdRZQb6K7l1VNQm9o7rg2qZXAE1TaPXgPV6daUBuabTya6nlnF1+RoWFhehKircTfWxJ773OOyBoWHEExMIDA0jb6xFIEeBqqnweP00QWk6HJBKEu6842493Z+cNGnNDUT7TXOipN/YkWvYlHWSwcc/9nEcOXoMP3r6KUglCaJfl8R9/dwsVlfSOHr8FrqFkp3YWsusmY4Yl+DSOX+GMCRhpQzEhsAbPWJSqCbHXHfry2VwC/O5dRw8fJTWz1yCCz5e5xTOvvISXugxb0s4eqFQiLJm2KLsUWNmlgoB9fXR2hjJQoneitXrw7Wzs1TjGtCF0atyjdYO69Uq1IZ5qs88pOfaVuLhHQ7KWCL3k7Pb6ZquXnM6bNZr9fr0UtT2gXM6qttp1BHxerBuZLikwsBeD0EQ0DRk5dL5PJpVmdSdLbbY4NBjSrP5aDwxAc1qo623VttoE3U66FgsaLZasALo6wvh5Mnbccvxm7F3MrGj2/V43RjsD2NkZBg+rx8d3kFbNOGxBD5x34dw+swsFi7P6U+tpkFRGlhYmIfb7cHw0DBgscDlcGJ9fR1SuQyOs8Nms8En+uFy6C2iSGQAWlNDsVhEXZZRMlpmWrNpWoLSbrXgcLngEgSg3da9hN1O2R+p1DKqtSqOHT0GfyQKN8fB4Q+gvFGELOvXo6Eq0Jqa3gvWNF3uoyRBcLths24dl+XNDaRSKaiqti3b9QkCKppmEvuJij4sXb2Gufk5XFlc0EkcrRbqhiOoV6soGYke27K02WxwuT2w9SB2KIoCWCzIF/JYub6CWq2GVquFbDYLWa4hEAhCI57L+Gg0GuAs2Mp8VQUdVUGsrw9em830UZYkpBavwO/3w+J0obi2ildnT6NQyKNQKKDdbqODDjRNg7SxCakkYT2fR7VShlPvoFleevpJ2H/4+N8DgIV0Q8aPn8DL3/8uDXBVTaVPF+fQNzsGRPEtV8rZiSpS0GxXylg1WnGvn5tFuD8CzuFAwZDEmL90EePjCbgFN9Yya7TWRFaPsrSrTUnCiVtuxalXX8H8pYtbXtNQKWWFhsi0GtuRYL3h6koa3/nOt/GhBx6EN9SPSiFHkxTKhGHk2ExTa6JIGTiEl3jh0kVk19cRjY+atno2ShLOXJw3FXyj8VFIkoRQOIx0KgVBcGN1JW3q8HQvve4Z8LMkAaYRwH7OO120ucB6y2AojJmDB+ExBI9uxKWM9fWh09hqzeULedMccjaboUwgtm0aGx4Bix4LoKtcnX71ZaJi2gFAQUhudMhoF91//4P6tm2D7xfp76dDzN2jfL3In4TMSNz+Sz99hmqnbGxuUPncE7fdjlAoTLVjQqEwBqODVEGKfD/hxvE8D0mS8OJLL5jFwrvnH5iLQQDava3c5fHg3ns+CLfg1tdZDcZMN6Rb0oywS7p5jqTQTdpTwtCIScKOFHt7kWOzmRz+7L//OR18B4Dk4sK2I7cX8HY6ntmHjX0Ig4EgBgZ0EgZpXRbyeUxPTVO1C7ZtR+qP65Uqbes998LzlKi8UZPRNJRiu8OC8eMn6ALKL3/hsxZKx7r/E5/CDx//exMIN6+vIH1lDrWaDLdbwJ133UNXFXRLO/B2jjbyd9ITYRnHFsGtrzAw/v78Cz/DcmoZHsFNPUkwEKQ0dbdL98YsCLu5bLTjMj+H2TOnt4cFRqkgn1unmixEjo3VBiTx46d/9zP48IceoN67u0zRTTsi5SfCRySNfXKN+kNhql9DSLo7Xa8nf/o8be4DurTvsz/5oWlm+s28Yjfw2CK46BcRCodNK141VUU0GjWNA5Ced/c6WFZbh72m3SKfbMxNwGfohVvyC3NmPiDZYPnQw49sIyecf/aHeOihz+D4sWPbxi675xJiB2ZMTONuY4VtyBGdzeTwgx89jRef/xllvAQDQdP8BAmkyeA5EQpnRxQJoZJ9GtnFzt0EAVaQknhH1qvc/+GP4cO/87/1rJGtrq1SRlB3TZB4vW4+HKkhkoRjZHjYlMgBwEsvvYL1nO5J0+k0Li/MU0IIUfbfCYREguRGxjtdCEZjCBqvwTJx+vtCVCWCtEgLhTyVBJFKEq1lkvoreWBvFA4AwAP/8l8hlVzEt772FcuOhFR2jSrrDQlyN68uYnpqP2YOzlB6D8teIRc6Gh+lgXb3cbxToztm9CKfefoHOHXqZeybPoD+vpAp85NlGdFoFOFQuKcMHMfzFHzsbC7UBgUgIX7Kco2yalweD4KBoEkVS23UsSlJePDDH8XHP/ZxLCQXkU6ldL0YgxIWGx7Bzbec2EpApBJVVujvC5nYJ+u5nKngTgBLhIcIMfTywsJWHPnGG9TT5HPrWE4tbwNfd2bcDUDy770K2d02Gh9FbHikp6YMW0Uge5dJA4Cd0+n1c07efic+9qmHMDg2brl7Zi9VUd1RnKgbiDfdfU8HAF5/7lnMn5uF2y1gMDaMRGICMwcPbXvau+nYJHZw+kWa0nfLwLJB+Vf+5CtUCYvl23E8TxnOpCNC9F6Ifgo7MEQka8nANptUEIWsM7Ovwc5xtAO0sblBg3be6UK1UoLH66cbmyjTWW2gqWkQ/SJuMfSX2TWsRHtl39QUVay38+ZxR+IJ4xN7Eevrw8unXoFULpk6LazQJtkW4PP5kEwuYm11pecMx9sBHetRCXj9fpFK0uVz6zQL7/ak3VxR1kiyOn1gBv/H7/9rVr7Zcs/JY3juwpU3l2cjFH2DN9gBgGf/1/9nWvISEEV86bE/6skzY8FI6E07KWuygPzbv/kGnvrBExiNj+Lo8VuoKinRB+xuzbFa0d2TYOzFWM/lkFxKmmY6QqEQLrxxnsrDkafZ4/VTNovaqNObQkIENrHhHA7smz5Al0WTh6Umy4gPD2MosdeUoJCQgNT9yKqy+fOvm4igLPWfzLiQOuTS4hVTYrJTu+7NQGcun/np8UwexG4Pu1NLkLRY2dha9Iv4/c9+DkOxIZy5fHmrpz82bnnq2WfefFnhRaPX99DDj+DP//A/PHb7Ax991OoSoJZLQKcNj9uNTUmC3+PB5MFDsDGhI6sHw4IPAKqtNqqtNtqVMiwOB+TraV3BvloBZwGyuRwuvnEBUklCOnUNDqcLExN7MTmxF4rVBgvHw8LxlF7vcjpxYHo/brvtBJSOBfVqhbJpLIIbjVZbr/g7XfALAvyiLgI5tmcPwkPDSMRHUavXsXjlMlrtln6RO2243B4ay1SqZdQbCprNJpR6HZVKBfV6HXKtCs5YWIhOh26tbLda8Ho8OHbkKPyCgGq1qpMtoOvmRQdjKG0UdS9Yq6FeraDZbtEtnJYOAIsFNuvWVs5Wq4WLF99AwYgRNzb0OV1C9Hg7RnRqyAfPcxgYjCFoHLcbhTwq1XLP7yOg87jd8IsB8A4nAsE+WI333VRV2Ox23HX3BzAYjaJcKcM/NIzCtauwO1148dy5Rw+Njj72lrZlfu7zX8Rf/b//N102KNr1Xms2uwaX2wN02pDrdUzsGUOtA1SlTWxsbiKTzaLZasEbCqOjKqjU67AY3rFdKdMiZy61TIPuVqsFj9uNxeQi5ucuISCKaLVb2CgWUK/X0TL6qxGvBx4HT9tJwfgeTAzpGdxgfxg+rx+qqg+ytxoNHZByDbIkoWMxlBecTtjtdig13XsemjkEp+DG7Oxp6h1UVaG92VpNRq1axUaxCItFb/ERDzk4GIPNbkelXAbHc+A4fUiIzNMqioImx0M1PPVIJIKhyAD9HYnCq9/rQ8fhAg+gXK1AEARYbTYqymS12eB0ODG6Zw/6giGsra3qv4vN+rYByJ4OA5EBWmqrN+qIRCKIDg1jeHgE8dE99KPjcGEykdBnYVpttJpNtJpNeNweOFwuBMQA4qN7kNg7iZmDMwiHwiiVyyiVy5CLBcQGB1FTVbw2e9ry2CMPv/kRzA6smzZdyjL+4dt/qz8FRruOczhw4sRtCIXDKBtbhI4fO7aN7k1UCaK8vqmR7EuzCG69rVOp4hv/7b9SVgub2pPyyb7pA5g5eBDDgzGTmCJbpyOBf/eKK3bizCEGqKQwOfKeefYnmL90secmpV4xDhk56GYP3XPPB2lsTN47GU2MHZihD2KGbA0wRgLIPG8ymUQoFOrJClKNoaPVtVU6MF8ulxEMhanWNsnqSTLV/buT0dbueulofLSL0q/PJJMh+l5jpILgpjVEtqzDLoskYQaTA1huCMAvffXrdOMRKctUry1Rqv5TP3jC9Gb02VgJt999LxLj4+gPhU1zFt1xIYBtM7kD0X78j2/8Nb777b/D1P4DVDSc1Ji4rj5vuD+CmZmbcMe9H6Ti5N1SFYRt3U3xIgr07IoDcjOXU8smEN4o9hkZHTPR7klJ4gMGC5uoW/lF0SS3S2JhsiaVFVRPXrtKdVxGRkbo4FYv9YO5hct0gIk8/N0LgLrBwm4soLo1gSCCoTCl1bNUNaJ9zepes6pdrKIC+R69gRCiG+tJps/G/W8KQMKkBnS5tu4yBylbsAQGQJfMuOv+D5uke9m5ULJm4MD0frq/LJvJYenqEk7PzuLChde3zUWwcxWsR1zPZjC1/wAe+q3focKJ3cteSKLSvX+D9Uzn37iAlXSK0tsJvX5HAoBxkbtHD8jXbu+aDhMEPVA/fuzYtgHu7oJ2emUF8wuXt3EVCRjZ98bqb7OryViqPqHMk+U4bDuRSLNNT03TU6i7NskSEIjHliQJNblG1bXYzJ8kYW6XQPmV3UNejZK0cxLyuc9/Ef/lsX+P4cQkxGDfo0K5BKvNikq1itTyNbjdHtx8ywns2TOGsT3j6IsMUParLNeQSl3D2ddexXIqBZvdDs6gZDdabXTkmj5Ha7Egm81CaSgodqxYOP86FKsNF18/i9TyNfj8fgRDYdRlGZFIBBaLBVqzaZoHJvW/jY0CTr/2KmqKir2JBJw2GxSrDQG3G6LfD4+DR62jMzZcTqcpUdKTgjA6raZB8/LA7XLp8859Ici1Gi2+hkP9sNrsQKdjonuxH61mEzY7h5GRODieh9PhQCgUgtPpBMdx6A/3m6ju65sSpa6ROFjTNKzn1tFut8FznB5DyTUMDw8j4HZDsdoATVdFCO/dh2h/BKLbDd4fQF9kAH2iH1arFaI/QN2MpqpoKA1YYEFTa9IPl+BCp91BMBhEwO3GiRM3956AqzfgEwRcMfYa75nch2g4jEgkAqvVikqtCrdL32rldDp14U4A2fUsmrwDRw5Oo1qtUVKGTt3bwU6/+rLeN7RYsOfgoUeTKyuwaiqSiwvIZTO45cRt+op6gwXs4HhEIgNwulzoWCyo12qo12Vks2t4/dwZzM/Nobi5iT7RD3R0DWUCpMVkEmdPvYz19Sw6mgqX04Wf/vQZ3HzzCdxy/Ga4PR5sbm6g2WpBMeIKjufhEnT9OrlWo4nCxTcu4OLFN7D/wAxik1OwWSxAs6lr9RnD442GPr/i9Iuw2DlY7BysXh9URYXPLUBtKGioCpRGAx2LFcPDI/B4fdgoFqAoDXjcHjidTsrV62ajkL+PjMTh83gR6AtS9kq71aIAbBg6z9A0KFabiT9p4XhUNjYAdBDoC6LTaqPVaWNqUl8BW69UUJVr+pHo82PQ69EH5R08vH4/+sL9GAyHYbfbqYAAx3EYGh7G1OQ+nSLVbsFqtaJUKqHVbkHVVIwk9mKwP7wjw8njdaMklfDq6dfgCQTh9ftRqFRQXM8iXywa3MSOiUzbareQWkrCP5rAxFAUHq8b1WoNL774/I3LMA89/Ah+9N2/w3Bi8lEAOPXM0yhJmzh46DBGR/dQ160oW5miLMuwWq0I90dQrdWAToeykK+vpHFl4TKcRoG4LtfR1JpYz2V1uVuOx0BkAIODg0ivpDE0PIKpyUlwHI94fBRujwclSYLNqg84eTxeuN0e2DgOrVYbm5t6fCSVJJw9cxrSehaJ+Cg4jxf59ayJKFmuVODmefDhfgx6PShLEjLpZeNC6wNHcr2Oeq0KTdPgcDjg84voGH1QompAwOZyOCi9i3xk1lZx7eoSUtl1ZFfSUJstlMpl+H0+1KsVNBoNOqhDlBoIi9wvCJAqZTS1JhwG0VUQBPSH++lDJNdkqKqKQHQQXkMGtyPXYLFz6DTq4DxeNNptmnmHgn247ZZbMT29D3v3TuDwTYcwNDiEUGwIg+EwOI7H3bffug0HZy7O4+zpWVTUJqytDq6t51DZ2EC9UkZpYwMLc5cg1+vQNA31WtWgr+kPDM9xsNlsaHXaECxAuVzBV/+fP8Gffv1reOONCzeOAUkGbEh1dF5/7lk0axWcOHEb7bl2qyld7VI/IgEuoUI1NQ39/RG6fjWTydAFNonxcZoxpdNpGriXjJX2pM9J5pCJEBCRuG3WKijk1un/25QkjMZHccddH8BgdHAbeUJtalTI0uJ0mTRgSIdifuEyzp8/R4vNhNxJWlAEfL2MZKDd7TCWzkaWWvMOBw4fPrIti2TnTMhqBpJREju6b9+22IqtOGTzeXTkGj76kQd/rjLNmYvz20Sa9BngrS3tvTZFkQyat9sRjUZRl+v4y7/8c0wdPobA0PCbJyEsU4b0hKMOnq6RNxUnmV1w3ZP9pDRBFOQBYGbmJgiCQOlWg1F9BSspL5Bk5XryCjKZDFUfCIXCGInHaQZI1jKQjUAEHIQKRFpIISNb7qUjzba8uodryKbK5NISlbAjIGS5br2ASH72TknMtg4EU0oiRAw2s/T7/VTciQgVDYTDphJURtWwevHCtuSLzUJ70b/ezGZnzyK9smJahUG2mJJrmFxaoispzANmCh2YzzJaqKnkouUtAZApx9DVXKwWCvkBBHy9JCWkkkT7raSPyiqI7puaJrINJnYNpbnnckin0zS1J8RP4q1W11ZNTyH1jF0gGRkewb6paQxGB+nTSzJBckFJq4/Qy4nHzBfySK2s6HU26BuOyPslXEYWiL08IJtBs8Kb+jhrCEG3QGn07GpWIgHnFtz44D33AtC1DwlHkaX/E7YOeUjYxYqkDEWm3EiH6s0A2b0FiZxK5H4kl5JIp5YxM3MTLQGxu/I6gT7KA3z9uWctBhH6zVtxBHwPPfwIjowMP7qpaqjlc1Aa+pnPim4rxnwrCz7e4UCpUoYkSShtbqBULsPl4FGvVuF0OmGz29EfGUCn1QZvs8JhPFFsVggAHrceN3o8HrjdblitVkqDb7X02NPpdOoD2Z0OyqUSihtFfVrPmMXtoIPrKyksp1JI53IQPXoyAYAOQJVLZdQbdTgdTr1e2AFcThdCfX0YHhrGffd8EHvHxrC+torMxiZ4qxXhgajeSQiFoKgqmqpqAh/vdIF3OOH36Yr1Vpudxo7NVgvNVguC2429E3sRH44jEAygqTX1CTeOo0lMrVJFLDGBwVAIq8UiHSK6vnoda2sZVDQNlbr+M2uaBrVWQ6vdhqUDeq06FkDVNGwUNyBVyhA6HdTbHVhbHVSrNVSrNXi87p4JSH5tDdlsFlabDYoxvKXX6DrYkCQMDQ0hEonAY9wDS6eDVruN8P4ZMgcMAJZvfPU/4aGHH8Fdt558843pBnkQADpXqzJe/9EPSKGL8sm6vV33TDFbv6tWSrSxT7wf4ftl1zKU2EqyQXbQhSUYsJ0BSZKQyWSQzWZoXZKoEZDPw/0RJBITEP0i0itpZK8l8cJGAbHhEeybnKK1MRJvpdNp+EQ/JhMT22p2J0/eivGxcfzk2Wfw4ksvoKkqxsYhN6an9lOaV5nxhlxXN6eboUxo84SFQ/bJNWsVylfcKBaBJ79H3xv5vlJJoiQAchKR9zwQG4Lo81EOJbmGgUGRdpBWi0UTQWQnNvv42Diee+F5Op7AitWTBT9kUWNTVbCcWsZNH/owPW4JqeXe+x6gBJe3vC2TULJSyUUsGXoyLMOWXfRsIqoaN3wnVu7MzE3byKb9oTBlRXdTl7bVpoylfelUClK5rC9/2dygbTyi6EXiLLL2q5DPI72Spg/D1P4DCBkBPptgkU4EUfLvHj04c3EeLzzzE1Phlw3A2fCELdyTrg7LuSMsnJ1af73YK4StTroV5Hu7OYMEoOSaHz92bMdtnN3Gvt//8Y2/RiaToRJwRCAzk8ng6ae+b/r5Nx0+ho996iF8+hMPWvQHRV/7yy6xfksAZFVT44kJvP7cs6hvFLb6iPzWHjUWhP39EQRDYVyeu2gieZKNmKPxUQxGY6ZYZyQe30b37wVAdv1Wt84fz/MYiETw4ksv4cKF16l8G5FtIz/bzjuQXFxAevkqlZHbN30Aos9nomupmgq/34/YYMykrZzN51Ep5JDYMwZFUXBx7hKWlpL0vRKmsU6krZkYxCxtXVMUlErSNvB1A87j9b/lgaSdkh8WICyfk2jIsGO13SAkejmE8U3U+GVZNi0BIuxptoX40k+fsZz8wL3bFle/ZQ/4uc9/Ea+dehn3/M5nKDHVeNfmjMcot5AbDADJVArpK3P0Agb7+mgCwmZ60WjUJKjIZqhs2YE1MjdBBqSEoREcjsdw5uI8Zl95iZYKCvk8CoW8vuTQmL6bPjCDgYEostmMrjNtPByJxATGxsZ7UtvJSMLFuUv0a2S3L5mTTV67Svcgd/eye5VpWKCw7b3u+Qp2XoUNY9h/t3NbmTxLl2dPgl6ADIgiBmJDOHToMA4dnMFAJEITFBaAS1eX8NwLz6Mmy7S9t5JOYWNzA4cOHaaekfA3iRzbpz/xoIXkEz8XAO+97wF859v/gD/6q7+mvWEKwq1H0DT4Q2McQ6cP0DWbObsdUrmM7Op1DMSG4BYEuF0CRkZGev5sMoFHyjNE3VORNnWpNEMPmbWfPPuMST+ZADtfyCOTySCdWqZ60/39EUp5JzeXlG1G4nFT3/To4SMYig1tmwshcnMWp4v+LqQmd3p2Fqqm4vL8HKSSRFnM3UdtL1InO6RVr1axnFpGOnUNI/E9pnoiAXE41L+d4WLEkix4d/KOhN1EjuuB2BAS4+N0kc+Pnn4K6ZW0CdDT0wexb2oaPMcjVyygvy9EN5QSx/ELA3AndkzyxZ+ZYzWmBJNeSWM9m0FkIIoPGdNlrFchtbuZmZtMK1XZo5ak/PRJN8BEvB0pIbAiQrOzZ3Hm3FkTk5gAmZACmqpGSwekROQR3NtmHKanD1LR9bJUwvFjx7aJe2fX103N9huVNMjvRt4LS1vqLpCTpTmzb7yB+kYBy6llBEQRJ267HeVyGcnkoomZzlLEur0o1+V9dwIjz/H6XjtjUrD7/xCQErCzShaX5+doTRfQF9+Q0tpOALS/HQCScgz5kwCELd6y2fDI8AhcDgdKJQmFQp4G+cRCoTCNixKJhIlaT4u5XeBjY71Wfh3XsTUiGevrQzaTQ3plZRv4yM2tyTVkpRJUTVffH4mPImTEZ9VmC/39ETohly/kMDf3BtIradx84jbEh4dph4EMU1mcLgREEddXr5tiqJ1qaUOxIbqshfAh2VmZVn4dlxcW4BHcyBXymD1zGk1NA+dw4OF//QW69op0N3KGR19Jp2gYQZdzN+o0rGDpbHaOMw3os2AjnpYtI7Ex6GBsGP39Earvza69BfRdKmxz4s3sbQEQAPILc/jc579I13vVq9Vt24zYp428yXK5TJ8MCsBwGCPyKF588XlcuPA67r//QQwl9lIQ5owuCfF6LI/PxC00/pxNLUNV9cXV3eAjQz1kr3A3P24gtqXtHAwEgUCQqjVUKyU8++OnMDI6hthgzNTeMgHM2CTJeuZeAT2ZfZlNLUOS9EU/Iw4H1vJ5XE9egdsYYHrx+Z/RZO7w4SN07RXR2wH0WePJxASuLS/ry4IMYXSS1LDHc7Wy5eVYMmo3IOk99PkoMKcPzCAYCus79lgva6yHyBujm4ViEZZIlP47q7RNuKQ/9xHcqz+cPn0Kr5+bNblmNtNi44mZmZtMfU2SILB60omJSdxzzwcRGIzRGG8nJjIxsuW7m6jZncyw/VUCxO6nlCVqUnKo4VnIzZyePkh/x06P1af0KI5EqHpCN2ObaO8Rj+4QA6b9Hy++9ALtspA6JduCY39uMpmk3Qe2FVpttkxgvFHMSdqAxBuSNuKmJOH48VvwR//xj/HyqVdw6tVX6PUZGNAZ0Czg2Nrx5vUV2vHYyWxvF4CnX30Zn/v8F/HV//iHeOH184/6Y0NYOPMa1aojXQuXU5esbTWb4OwctGYTLo++GrWpNWk/1eF0oi7LuHo1CZvNhux6BnPz87iytIRGvQ6r1QKf1weL4KaDSKRLsinp8VqL7cY0lG3Aa7Xb4O2crudnzGoIbgGdVhsNpbFt4IbI3pK1q9HoIJrtNqqVMlrtFpaXl/HSSy+As1oQj4/qHtkoP6mqikqlguJGEYWNIjqahmpJwlomg7VMBu12G0qthkajQXX9Qn19KBWLdN4jlU7pmn1EkyYUhsPpxNBgDE2lQWllgK4CsZi8QkMDsv4V0BdsB4J98PtFuAIhTCYSGIgMgOc4OFwuKlnncjhQqVRQ2tyAXKtBURpQNRWtts5LvPeDH8L999+H8xcvQtM0WGx2hEJh2AeHYPF4KehKGxsWMdj32J//4X947OJrrzy2dHkOpVINnYFhvPT0k+/MEQzoe+X8fjceevgRSzwx0RnZO430lTnz8dq1egDQtU3iw8Pwif4tVYNCHYPRGG46fEz3NJqKaqWE9WwG8+dm6YxCuD+CfVPTmJ6axrqkmjLjXp6OeEFWGoMddSR9TLbnSrwhKSCzReXpqf0IBoKYu3gBNWOX5FM/eAJnz57B7bffiX1TU6ZEp3v2hHhEWzgCR37dVM8UhkbASxKtqRUMkR8yf0E7PqqG0y/8jDJOCNOkW4GLqD+wMbnHbqMyJyPxUajNpj7SyTvxyY9+FN5QP+3Bs313ALjj3g8im8nBG+pHsyrD0xc2EQo2r6+A9XQkRMsvzMHvd98QSxb8nNZdnJ598h9N5YXIQNRU7SeB/dT+AxgfT1AAAFtrUbVmk8669ppFdbsFhENbQT6Z0aUMEuNmEfoPSxsCQOnj5LVJRs7Su8hKVVZVK9wfMckTz1+6aFoJAQCRgShGhkcwM3MTJUuQBS9kGIf2NBt1OpxESkhnLl+mHR3CECqXyyZpEnbOo1wuY2AgipF4nLJQWGOPYhaYpDhOylC3337nNpULh8OB7Po6coU8NFXFxz/6GxiI9uNcahV//Af/3gIAh6am8J/++A9NoANAlx69Vfu5AUh+6OW5iwhPTneIdMf5Z3+4lQUbwzpsLapcLuPmE7fR5desnguhdJEbTAbDWTCy3YCdWlcktiGvz7bgQqGwqRSUKxb09h2jIdNrpwepF7LLdrrl08hDMhgbxr7pA4gPD9O6IUuXInMVRLaNDCZduHSRljIIiMbGxuH3+1EoFlFilEpJucMn+mmRnRhba+1mKoXCYdqGHBkewYceeBBNVYMoittia+IJH/qt30ZG1bB2dQl/+ad/YiGKGQ89/AiWTp+i7Pmfx34hAHaxZWibjhydVPjcWD1alWvIrl6H3y/ijrs+AJ7jqdhNIZ/f6v/yTmwYTzspyHaXBm7EsbuRmDdJikjx2dRzNnaO9OL6US/b12fa1bFRk5G9ljR5VfL5yOgYbjtxEqqmIjGeoEVzMjLaTXJ45ukf4OrVJVNLixA5c8WCycv5xQDiwyM0pEitrKCpKlRJjHRCWN0cQp1jVa7YoaehxN6eNLh8IY+inSelOAurlvGLmuWdeJHuDZvzL/xUv0hdFxjY2hoeEEUkJiYpk5lW7slGcrVBtzKxY5+96lPd3YA3U5NnK/5UK48BHy0bNFvYyKxuW1FG2lZs/bMXYAkjpdrcSpIIg6g7bmOJC+Tv/X0huAQX3VFM/n05k0XQLVCRpWg0SsciQ319NLyp1WW625jw8jZqMo4Za18LhTz9uYQQ3O0FiQ7g+eVldNYzFkskiuq1pbd91L5jdcBe1mez4t77HkA8MWEB0LFsFrdKAcaNIZQht1tArSZjU5Jw+vSr+kqtYIiuMWW9kR7v5aBqKi0L0A1EXXEc+7lnwN/TU7L/zpJGCWiaRrmIHvd2G2CUJ9jW06ak79klwp2iX0QwEIRqtM0IEMnrBnuwWLrXtHbHcKIB0Lpch6aq2CjkTSOw80yBnu1MhPsjGImPQjDam3rsK1OWELnGeq3UQb0pWZNG3hcLPgC4//hxyz0nj+FLX/36Owa+d8wDkl5xeHIa8cREh6Tlm1cXKS3qRjEb8SjdpAZ2AL27of52RHi6PSCJI7sH3cnXXMGQ6SimHqRY3Nb6Ill6bHjE1A0i4weiX+y5162XF2SPVwqeuozz589t27u3kzgn+35HRsf0B4OEGgb4yK5i4mmPHT5i4mCSY9jhcODywgLSqoZDusKDxWirvWMAtOMdNCMRsQDoEPr1/As/3abqSbLGXiusWDpXvYfEK3uB3woIe3HoqpUSbVWRjgD7M+uZVZM3JL9TsK+PthZZACynlrGcWqZUL4/gpsdzVa4BXe1KtmfeC3yc3U5j42RyUdeOYVS7bvT+SWhBkqmcpsHu9gK8kxalu0tmb5w7g9jwCE14OoYksX5MFwCfH+eXl0GkWUql2puWV951D9gjLqSZcX5hzqRjR+I60vQmXoL1HN2qm2zc91a077pv0E43LCCKtI3YLSnb3Vrs1pImXrlXFs6ut2DZKSy7pTvxYeNJAnpCqqXXbE8CHrsNofD22V1WL5ANTfx+0aSH3Yue1d29SiQmMDAQBT8cp/W+b33tKybdyPctAInoOZH6ZXSBqe40OQpZbiB7hBG2sslrMJrHvQR33sz73Sg5IS0p0rzv9pasp2SByP59J54fee2eiVPXzyPA7374BmJDJuH0etfuEtLivLwwT1ujO10TtkRFYkdXMETjXrJmtptO34vN8r71gN2b2A0AUjBuXl/B/LlZ2uXo9gC9GBnkRt1IlfMXNbY/yv6s7jKOKY5huHeEkNtd0uk1rkCkgVk1KkFwm1atlqUSLlx4nfLy2H42eyKwRfVMJoO5+Uv09yG8vu6a4EBsCP19Ici+GzKtLYT99E6VXt4VAJLEpNtds1zCVHKRxoikZgiYyaxsDPhOAo+QOm8EQlL6IaWj7mOb1CjZOJEsnu7eaE7AxbbneI5HIpGgtUGyi9fhcFASw9NPfA9Li1cwEh+lvDt2lLS7DEWG9cnPXk4t44EHPgzR5zftD05eu4q7b7+TpY9Z2Lju3/zbP8CZ2dfwzI+f/qV4vncFgN1gLJfLtGrefTyTNWHBvr5tMmfdMeBbjQPfTna80+tEBqLw+XxYW10xxUnbaolM5swmGkSdilWMIjY1uY/O6LLZLZnZTa+s4IknvodQOAw770B8eNi0KKcbgOxwPm8s3vnob3xi23IdIvD+0G/9Nm2xAcCf/bc/s/zGB+8zZbm/TPC9qwBki9YAWN1p6hEBneZPuiDsXC37+U62k1I78WhszEi82FspapMeNKE1se1AkryQzgprpH/cy4jWtaqqtA9Lam4iz8HhcOCJHzxJZyuArSUyvQBIRiRJr/vUqZcxM3MTPvbJ38Ti/CVk1zKmMcpCsYibbrmV7VFb7jl5DAuXr2Fy3553DQ/vOgB7xYjE5VsiUQpE1iu+Gfh6UcbZuI3ERwSAvcDXXdgmP4t4v171QzYGZMssvMOB4ZE4JUR0cxDjwyPbVo6RGhwB4KYkYXVtFRzPm/rD4+MJ6kWJCi0LQI7nkU6lMDd/CZ9/+PMU2IsXzptAWqvLCPX14ditJ5HN5/HpTzxoIasT3k2zv1cAJOAjLAqDWWFhj2Y2YalvFHrWBNk2mdstUNCxGTABFwEem33uNKBDvu7z+TAyOkaL0AFRpN/bDUR2OyW52YIgAIIAvyiiqWpQmxrsPEeZ0L2KypuynriEQ2G6A4/sMTl37iwGBqKIRqMmj0ZIviRp+ejHPk7ZLSLPIRQKoVAowCW46PslQD6/vGwBgM211XcdB++ZB+x1NPfZrBSYLBCJR1y7cG5bcrJTPWun4uyNvCfrAcnXWNEg0lLs/v9ksJ14J+KZWPEeANu2wtPX6NIXJNN8bsGN73z32/qRbVwHVn+HpWr5RP39vfbqKWxsbuCf/6vfN0n+ZtfXkUwmaXdFU1Ucv+MuGJ0Ny5/+17/A537/f3/X77v9/QJAVrYhPDlN/m4hYIwnJjqkdGOq3XUpAuxUaH6r1u0NyTFNBoNI8Xzxir6fowa9r10qSVjOZJGIxxEfHjZ5mJ2AR8DH7hu28xzqBd2bJZeS0BTF1OZjuyg//MH3TT3p/v6IvupCUfCXf/onpiVCA5EIcoU8ylIJbpcA2aDRn19etpRKNfzN//xf78l9t+F9ZteuJuluks99/osYP34C3/raVzCcmHx035FjyC9fxebmJjRjv+2N9mNEBqI9d+my1mo26W5kj9cPdDpbu5Kh7+d1urYAbLXZEAqF9TUFmopGQ+cQNhoNFLJruHJ5Hql0CqqqwuFwwOv1otVuQ1NVtFstk3IoAR8AtFtt2HkOsiyjUqnA6XQimVxE084hNjgIq82OdqsFRVGgKgreeON1lA1qvsvpRLPVxsbGBhXHbLdaKORzuHTxDSxcuQJF1WC1WpFOp2CL6Q/IuiThy1/47GOVuopH/+D/fE/utwW/AkY2eRK6F7tKtld9D4CpxtdLJ6X7CCZHdM852T0JKhIEgLYOCRdws4uZQrzxxN5JJBITVL1+J+8HbI0QkC7H5YV5zBk6f2RDUygcRrlcpp0OUiKyu/W5DHb4nO2mkPppZCCKe37nM6TaYPnh43+/LRncBeAONUS720tUNd8UhG9WaO5uSfUCJC0UT0xu61OzAOxWHGCN5QySmI1IVxBtQ/Z4bqoaUitpnJl9DYtXFnpOGbIPEbt7l7VUchGWzSLdLJAv5DAYG8axj3z8l95a+7UEINtVIfFgKrn4piB8q9YdJ5LlhCTw7yU9t41Ia8SJrKrCyOhYTxZMd/JAPOHZM7N4/mfPvmlCNbJ3GoGhYdPuXQOInRu9T/J/v/W1r7znnu9XDoDdR3E3/f8XNeJdBmPDsLu9SMTjaKrKFpeRASHxhDttZAd0zb6B2NA2ogV5LXYpN7A1X9JrvprEs8FoDDfdfQ+r2Wh5s/4s2fVi7Ok1PczvB/uVAmAvEHZv7vxFjBXPZo+29OlTJoZ3L2IBFZDs6pDY3V5KnydlFAAmyVoGUDtaF6OIDnx/7vNfhGfPOKrXlqhaBTG2rPV+tV85AAImuhf1hOkrcz9XX5g90oybix8+/veWe+97gMRMHTauynURJVgAkjohG1cGDTmSwNAwRrwek4oA68mYl9rpGDV5u3vv08We3qone78cub8WAGQvKMmMiYdYOn3qTT0iGZ0MT06bvk48Cxuck5izRyyF/MKcKTPmBgZNHqsH0Oi/zT75j5af5xgkD9+vi1l+Hd4E6Zq8GRBJHEW8Xfdx1n2D36xf/VYC/m7VgO6HiKx+eObHT9MifC/7RedvdwH4S86Oe4HxRnYj4L2V46vbM3bWM5bz8/M9wcYM8NOv/TLInbsAfI+Tk2atQsFoLNfB5vUVGoN1e6O3G0cRZveNgntCN9sF2T8xAL6dGOmdKEMwYwY0rnuvi7q7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmu7tmvvhv3/8OaoVZSbN1IAAAAASUVORK5CYII=",
      "large_03": "data:image/png;base64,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",
      "large_04": "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAKAAAACgCAYAAACLz2ctAAA59klEQVR42u19e3Bb93XmB4rEg8SLACgSAEWCtAySpkxRFB1Jlh+KO7XrRkmdOM8mbeK2W2W7q+zUuzNJu9MNtztNnZ3UnsS7HXumHdfdtMkmafOS7djb2LJsWVJMUxIlihREkwANAnwAIPEiLgCJ3D9wz4/n/ghKsuNHHvfMZCLzAQL3fvc8vvOd8wN000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNNNN91000033XTTTTfddNPt3TKDfgmq2198+Sto6uzc8PVUoQAAGPr8A/pF0gH49ln/3v2473N/hMLyEix792PowJ5Nf3bo6Clg4gIKy0sYm57Gkccfrf5zjz0BACgsLwEAkjMRzF1ZRW9HByzORs3P0s/IZtm7v+rX76gBjl24gF63Cx/72AUAf6YD8JfNho6eQuHkcXGjOei++NDD8Ht9SLV3AABckWmk2jvgikxjcWoK/+O///kGQKL7po1/4ypAfrs+A5krMo09t98OANjT6dcB+AsLvMeeQHT0DFr7+jWh9IsPPQyLs3ENQFUwCZu4wL2W4atferC6lzrwG9j3Wx/Y6NXob1zFCstLFS95lfdROHl80799ampW/PsXGYy/cgBMp3OYSKarfu+ZmSgyR74P+8EPC88kQEc3Wg2tAFBOLCCUzQMAWrbUYO7KKoK2Buzbsw9jTS0CiBrA8q/R19lrqgDUgKywvIRyYgGZlQLs9RZkVgpwt7XD4myEy2KBt94Ck9mMcGr9Ncgz84fCZbEYdnR0oKG1VQM6fk1+0cD4KwPAU1OzeGYmCgC4t631qhf69z/3h/B2964Db+ICMpMXEcrm4SquwOdrRalURCKxiMRiAgBgNpsAAD6fHzffvBMD/f1Y9TQhH42K182llzEyG0NheQmGTBprdscGIPd2dMBduwXZbB75fEbzN/jfcTV7Yd5Sg0w2g1w2C0Upwmw2IdDRCaOx8jPmtgBkb31vW+uGe0zXYujoqWteGx2AbzEH4rnWqz87g1VPk9YRuR147ewYjl24IEAHAJnJi5gYHwcAeJo8aG+/ATZbA1KpFHLZDJQrqyit5JDLZmG12dDefgMAwGZrwM6+ndi7ZxATyTRCJ44jHo8jqwINgAAYAOSyWQCA1WZbB6wKLBl8AMTXY8kKODv9fg34SqUijEYTXC4XHHYHAoEA6swWAEBDa2vVa9XtdhgcDiuGjp7Cn+7qhcNhfc/vX+0vM/i+8eS38QUVeM8fO4VjqwCAtadWirhXTtuSafq+CInxiTEkFhMwm00IdvXA5XLBWGdEqVxCqVQBgL3eggwAZLOw2+yw2RpQ+c88zo6eBQAsLC5gbGwMdXXrALLZGmCzNaDOsxXGgiJA7XK50NEe0FI7S0uYDk+jVCois1JAaSUHq82GXDaLTr8frmYv7PUWlIqV7wOAx+lES3MLLJYK6IrFdSDno1HYzCZklSIaWlvR7XZgIpnGRDK9dmpq1rCn0497WY6oe8C36PmGDuzBN578NlLtHWtETZAHqEksIqsUkUsvi9xpNh4TuVbownkAQPCmHdjR1Q2LxYJ0Zj13nJuLI7NSgHlL5UWVK6vwOJ0a70NWV2cSwCQz1hkr+Z7FgvqGegDASn4FhUIBPT09cG6/UfMe4/E4CoUCSuUSUqkU6upMKJeL4rVDU1OIRcLwNHlgrLfC43SiI1DJAwuFAtweN7Y2bYVLfY+p5WUUi0WYTCY4t98oQLhemPyj4dTU7+OZmeg7Xqn/ygFw6OgpuCLTmI3HYNm7fw0AehfnEFe9w+ryEkrlEhx2h7ipDrsD6UwaJ08cx9TsLOxmM/pu7kOjqwmtft96ZVkoIJlawlJqEcqVVQ0ASys5GOut8DY1i9/xer0oKgpGz48BAFr9PhQKBeGZAKC+oV6AL5lagtvViP379iGrFDH7RkS8t1BoEkupRRhNJjQ0VLytw+5AfUO9+B4A8X23q1LMuD1uOOwOFBUFJrMZVocTyfk5AIDJbIbJZILL6URWDesNra3IR6MGCtXvZU74SxeCDx46DExcwBc+/wCGjp5aI/5renEe2Wwe5XJRhE9jnRFujxsr+RUAwEwkDEUpotPvFyE3m80LD0LmdkF4tFQqhcTyMsxbamD3NKGhwY6+Hb1wN7egrBTgcjoxcSkkgBOdrfxuqVwS+aDb1QiLxQKLxYJWv0V4KJfTCf+2dpSVAsxGkwBUPp+p5Gxd3TCZTFhYXECr34dgcDuSiSSSqkcn4FkdFa+XzkSQWlpCfWYjC0AeMR6P40YAx1axNtTpNzx/7JQegmUa5WsPfwNNnZ1IFQooLC9h8IYb8Fd/8z9xz333w+JsxNDnH8DQY0+sofsmuCLTaKyt0dwYACiXi3C5XCJfs9kaYKwzoqenB5l0GtOR8AaAVG5iWnydwEzeiF7H6/XCYXfA29yM1PIyXj7+CpZSi7Da7HC5XPB6vZrPtLVpq8jRioqC1NKSJmxSDldUFCilIpKJJADA7/PB7nAgk06L36GvLSwuiJCbVYooKwWEw2ER7s0sRQCAQHs7Vj1NWJ68hDqzBcdWgX2lguGeuw8IzvC98ITvqQcceuyJDUTrI6fHcPCzn9VcjIOHDuOe++4Hka5ffOhh8XuNtTXi51r9Pk01WFYK4sbaHQ64nE6seppQHDuvqVZL5VIl75ufQywWRS6b1dAglcS/WYREAIjH44jH40hn0iiXizCaTCiVishm88hmJ0X+1ur3YQELwgunM2mkUinx98YwhpbmFo2ntlgsKBQKmI3FoKjenB4Mt8cNt9kCs9EkPqfNbEJKKWiuI/0e94BOT5O4BvdWeNG1bzz5bcOeTj8OHjosgJiPRlFWCiJ3fCer5ffUA1IhsRk4h0+PoLejA3cNDOCeuw/gwf/yJdi3dwnSuH74pMa78ZBkM5uw6mlCt9uB0MVJpJaXUWe2iOpw+GcnN6VM7DY7rDa74AKJgrHb7GhrD4hKmYf5eDyO8+dHNZwep3XIE+fzGZSKRfH6RqMJdXUm4YULhXUg0X9TekAApZzS6/XC29ysySWtDidy6eVK/mcyiQfQZDbjzjv2YyKZRk1isRpNZZCBRnQNFS/5aBTHVvG2UjjvCQD/4stfwem5OALGWgQH9xCrv6E9dUcNKtSJ1EkgcpeqVKPJBKPRJHK/tm3t8Pt8IgHPpNNQSkWs5FdEiKKknvN8RPZabTZ41Bskk9FWmw07dvShoz0Au6PiDTPpNGZjMZTKJZw/P4pwOAyP241gV4+mSs5m8yJXpCqaqBt6iAjYBG6LxQJXY6PwamajSYRjAmk6k4bD7sAnP/FRDe1EQFuevIRMOg27wyEewmDX9s06RgbuBe+5+0BV0p+q6p83bBvebeBtef9vwBWZxhc++0l848lvr21oKalsfrfbgZOnhvH8yAjKiQUYjSZRDBhNpg2/09BgRz6fQXh6SnQsGl1NmvzuYmhCeDQyq82GxGICuXwO1garhgwmLo4DE4CGBnE1NgpAkMeanAyJfJB7WQI88YstLV7xfQrvsgfk+STPHyl14Hns/n37KiyA5N2I7rGpny3YtX3Te7RZG5O85IvHjuNDH7xHpEZ/fPAgRmxOjRjjzdA67woA0+kcHvnWd3Hv3XdjefIS7rn7AA4eOozBT31GUChKqSjoCP+2dtjMJvz1V78ivFFJTeLpxlLoI1vJr4g8iarIUrGSm7W0VIqG6GwM+Xwlp0vNx6EoRcGrlVZyG1pirubKzS+t5ATwyFtSuyzY2akBWbmszb3q6kwivPPORy6fw+DgLdi1a0BQNADQ2dmJoqJUQKrmrWThSETQPZzwJs6xVC5hJhIWn9nr9cK/rV3kidcC35sEpaFafkidqXvbWvHMTPSa4drwToDtyR8cwZ7bbxe9Wfmp+OJDDwPAmsXZCG+NAdHZGNyuRvh9PiilIvzb2nFpYhxf/vKf4+577kV7+w0CVFSR8hBF/BqFOboxnJbhIZrAGYvNatpjHFhEOueylb+byWaEpwQAa4MVniaPeD1q0fEQS79Lv0+vryhFhELjsLqb8Lsf/Tg62gMCWH07emF3OASJTEXD8uQlhMNhAEB0NiY+I7eZSFh4WIoUBERekVNx8WYBmI9GNZ0VsmdmogZqbd5ga8DvffrjmnCt/kxVz/i2AvCLDz28qZhT/Z4mz1OeexqJ5WXs6OpGT0+Pppf5v//yv+G5Z59BS3sHOv1+4QkpbMmA5J0H2QigsncigHHiVw6ZBJxEMomMosBuNmvARxVzUFVPE+gBILG8jNR8HIGOTpEikPel1+v0+9G7o188KC0tXnR3dcPqcKKsFFBntgiKhRcgBEJOF2VWCvA4naKLkliuFCPepmYEg9thNppgMpsrD5DDid07e9+U5+OhnIf5Z2aiG/SQd9TAwHPIzQrOtw2A/A/86MfPwupw4tiqtrAgpUY+GkUuvSw6CLcM7kZz7w7UJBYR7NqO0MVJPPCHn8X5c2fR4vXBarXC6m6C3WyGx+2Gz+fH9u1BTQimMFzfUI+tTVvFjaszW5BLL4tEnSpDk8mEcDgsvs5vLN1QCpuJZLJqfsi9H3VGqPMSmppCaj4uftbnaxUFBwFbVMueJlEN8/YbAbqatyMqhxcy+XxGEyEcdofo1LibW0QYBiCAtFlIrgY++j0BfJX64Rzm6/52cZ+fmYlydY6hmiesfbs839CBPYIcHgGA1Y0VLX0Im9kEm7kZq54mQZDWJBaRWl7Gc8/9FC8eOwoAaPGut8gu53MIRaYRs1phtdk2dAPSmTQKhQIKhQJW8itwNTaKbgX1eAls5F0oJ8xm82j1+5DOpIWX4rleIBComidSuLbZGsRrUa5q3lKjySETy8vwNjXD7WoUvV3yThxc2WwFSJHI6yLvtNdbkM9nBEjl6pm6NdwjtjS3IBAIaHLI1PIyMum0aNEBle+FLk6K4oVCM6dqOPgIxByIJpMJJpMJdgCO7DKWJyscIpeGPTMTXRs6sMfAFdxviwekF7zywk+xxetdIwEl9WVNRQXpTFpTNBD7z3k58lKnT48gPD0lQlQuuaj5e2azBQO7B2Gst4pqkvqiFH4poXd73JqwQ8m9u7kFlybGNWGM0yQUdq02m/g7AEThIsJ3PgeP270hh6QKnLcFScXibWre0GWpZvQg2OstG/JXAEKKRekIByfvIZuNJkEXLSwubIgULqdTtOmIsN+7Z1BD5cgWn58X7T8NNcY8IgB4m5s1VXk+GjXs3tmLR771XaFE//k94MQFao0B3TchfOT7WFQBUSqXoKjhoiPQge4bg+INzY+dF3kNpx4aGuwIdvVAOXsGGUWB1d2Ey2rirygFuNweAYrSSg6JlRwSiUVEIpVQ1ratXXQViLilBr232ST+djqT1uSOydRS5aaroZEkUFSwKFdWoShFUYSQJZJJAUqqnAl8BJRcNiPCMQdhqVhEIvG6COM2W4OoYhsa7GhosAugkmfl+aqxzgi3y6jxoDI7oJSKMBWL8DY3a7whecSsUhRfn7gUQiochsvpRLBre4XElwAYn59HOpPWCByo48TNZDIJ8j83dl6kZMe+9V0DzxV/LgCm0zk8cnoM//Hwn1aI5IkLFeI2sYhW/+0CCF6vF1ubtgq3bUsswmQyCVKY8i8ACAbdOH16RBN6axussJvNiM2+gYyiaGgRAmIum0ViMYFEYhE+Xytamlvg9/mE5ysqc8iZzTAtV6RP3CwWixAg8Oq1JF1UUXjkc5qChIOPwMW1gVabHYEOk3g9yvOsNjsy2QzsNjtuGdxd4flSKZRKRZYDQvS0qeqXjSRf5O0IDAQSmRvkXq2sFAA1rG5t2oqivYjU8rIIyxys5EG5N+WAo6gGAMn5OczGYoJIH1FT5ivxOOKjZ95cCE6nc3jx2HE09+5YDxFqW6Zw8ji++qUHMfTYE2vR0TOaxLu9/QZRfdHTSO6fQiN/knLpZUxcnMCRIz8SxcbU1BRmZsKa99PWFhAFAYVJnrORByPZFJdD8RYa1+oRKGUekRcL65VzdkMxQjKta9lSahGx2Kym22I0mtAR6EB9Qz2SiSTm5ueqhtNq104UImaLqGoJPPH5eU1Ljv5NBRoHDC9Q5EKF/p2cn0Nqab0jNdDfvyEkk7aROFlSjp8wWjD8rW8ajjz+qKZgrb1WfjeQXcZEMi3Yb9l+9ONnidfT2OjEBOw2Oxz23RqhJ3FSdCFy6WVMXAqJC59YXkZGUeBRw01nZyfMZhNCoYuiV1vbYEWn378OBiZ3JzCWVnKIRHKIRF7Hjh19QkQgexLyvKlUSggRqMoulUtCmEpaQKI5eB5HvV2ZxuG5HBUmBGgCscfThFKpiFfPnBYhn36+8jeccNgdSCaSKJVLopCqZtQDplx3NhYT/Cg9XLftvxW7d/YidHFSow8MqtweLz5sUvhNLS2JfN7v82kqaArNNJZgszWINGxhcQHwt+PBT39m7cjjjxruqLlKEUJFBbXLONBMJhNOGC1V+7aFk8cRnxgTyXtiMQFfewC39O8STzZ5n8H37QUAXJoYh6uxUVwoTjfQjSSBJ6lHQhfHBS3CjWYnfG6P6G6k5uNwNXs1iudsNq9p/JfKJXS0B2Aym/Hq8GsYO38GgY5O7No1IEIayaHoQZKpEeL+aD6D84+kcCZOUORmanvP5/MLYQLlwLya7Qh0YKC/X1Sws7EY5ubnNhQl1O3hPWLqIaeWloSn774xKPrAFIo5kGT6JR+N4tLEuEbFQ+KJnp4eUbD86MjTG8QS0+Fp0T713P9JqhkMheUloWy6agj+7nd/WBk/BNaqTFtppDvPj4zg0qsnNRUhJeeeJo/gwfL5DFpavMITEQFdluRERBeQyw8EApV2VDiM6fA0ctmM6E4AwMxMGInEIjyeJrjcHsHb9e7o11AVVDVzruzG7h4RaiYuhWA2mhBob68akniIoc9AIOO5HyeHqYKmB4f3nclre5xOzUwKGYVfznXyVIL/nKuxUUM0U9eCQjKFVE6hyFxgtcr3+IkTGk/KO1AWiwUD/f2YuBQSAIzOxhBfnBe5usfTBPv2LtJ2Gp78t38T2yRqeZ7ncFhFYQFgjXcdT730ErxqiIivFGAqKhq5u7GgaCgKAmIimcTMTBjhcBiBQAAeTxOOvvA8unt68KmPf5LxK+t0DJGaZqNJXNTx8XHx5BuNJjS6mmC12WFXE3lRVamecWYmjNoGq0ZIYLfZN4hLXY2NmvyHFMpUwfH8yGY2oaF1h5BAJefncOLUCYSnpzTCBd5P5r1f+n9OalceoARKKx6VgIZG+Er5KXlut8cNV2OjyKfJ43ANoN3hqLznxCJeU8dGKTyXFW2uF1e/ThxgNdpl/759CEciwpNSDprOpGE2qrI3AD966mnBX/IpQALfk1//muFEVw/sXVIVfPDQYUEoP3J6TBNeXZFpxC6OY7HOBIWV+woLPTORMEbPjYrKkIcYj9sNj9uNqdlZvHL8Jfj825BRFGB8HC8cexE7+3aKG03gM5nNQjpEcwtWhxN+tbKam58TIY+8RjK1BLPZhEQyiVSyUg0jsaipoq0NVux2NcHr9aKjff1GkNfjN5WMbi51V6DeUJvZhLLDgZYWr0ayJdM0/GsZNTeTv+5xV2iTSOR10W502B3C2xnrjLDZKmIDuYIngl3DETIPJRddvC9Mv2d1OGFLLArKhRoD3FMSl2gym1FUKtwuUV2msfPwNjdX2n/qdYglE/C5Pbjxlr20Q8cwF49h8EP3a3bpbAGA4OAe/MFH70NPsBv2LVuGCpMhNCUTyI9fwOuhCayWS9i6deuGD24yGXH58ioWFuZwuXwZtvp6GI1G2O021NbWQlGKuHz5Ci5fvgJbfT3y+TwKhRWslkt4/fVLOHfuLFq3tcHnb0VZKaC2thZWZyOMZjO21NbBZjbBsLICw8oKTLW1cDqdaNu2DfWWehRLRRjrjLBarWhra0NRUSohpqEeXp8PW2rrYDAYhEcsXr6MpcQCJmcimJ+NYg1bcPnyZYxdOI+5uTguX7mCeHwedXW1uPHGG2GxWJDL5VAul1FnrENtbS1KRQUGrGFLbR1SySSi0SjMJjOaPFuxtraKpaXKMJS1wQqj0YhcPoe5uRiWlpLIZjMoFVZQKqygXC4jf/kyTLW18LjdcDV7saXOiCvlElZWVrCcy6OkKIi+MYNUKok11KBUKmNpKYlcLodSqYx0eln8+/LlVZRKZfG/QkHBGlaxZcsWWK1WmE1m1NXVVbyXqVI9p5ZS60XYlStwqkyEqbYWXdt8SCZTSCWTMGANhXwetbW18La0wGa1wul0YuaNN1AoFBCdjeL0+XM48crLmJ6aQiyZwFJiAa1eH26+/U4AwNj0tOHI44/i4KHDGxY5aXJAdZfJ2rmXXhRT+FejI7hyWObN6OeN9VbEImHMzIShKAWYzRYkEos4+OGP4Zb+XRvaRURsykb9W8oPueTcbDThxKkTmBgfh689AI/TiVw2g1hsFlOzFTWG3WwWntFqtcLn3yZULbsH94j8ZmffTjEySZVd941B4RWIE6M5ECKHAWg6OBQJeDeH+tn0d7nGkCtl5LyZi1V5D1jmG4lfvJbxlqHRVOEnSTtZKpc0FBWfLeHysJEzZ3AxNCHEFVOzs8glF2FWo1ng1jvQ29FxVfBpckAKwwDgaw8gNR8XFZnRWNwgKbLabOLCU1HB102QfN1hdyDd2Ym5uTgSiUWEw2EEg1049LkHRDWWVQsZ3saRCU6S2aeWl0WizcWZDQ129O3sR12dCZHI66LLQmR2Rs0Pg24PPG43EskkYrNv4Nb9t6PV7xOSsDqzRSiIlVJlimwlv4Ibu3vEvPHZ0bMCfJlsBrlYpfJ3NXsFAyDIa7cbUNU8nD/knKKr2Yugug6Ewi8AUcXyroZsdF1lvSLPRXlOykHOudRMNoP4olWzBYK3IUsrOdhtds3DRg83AOSSi8jlcuJBG9w1gOjomQrv99gTm+5TNHBBwVe/9CC++NDDaxZnI5SZMFqaWzZUW6GpKXicTvT29op8icudctkMrDa7IFZlo5tJYCKKg+dc9NTJZCsRp9T64cPcvPc5G4th5o2I8EipZAJt6h4VnqNlFAW33fI+NLqaMHb+jFCtcDqF6AfaaEA5EJf7E0XD51OSqSWRkNNrcpKbr9UY6O8XKiBO+q6LBiA+K1dCVxsp4HpFGWQEeE6eC3BuqRGvVc0jywAOhSrrTAh0AGC1Vl7vt37rA4J2+cGB+wxnEBcr7GQgCg946dWTNGthsDgb19bsDszNz6GluUV8aIfdgVgkjNS8Cb29vRrg8erU7WrU9Hf5qGAykcRzP3lao2qWxxipCqZKmG6CbCQ1ksUGnZ2d6OnpwcLigmYgPL44j5MvHRXdFACIxWYxem5UgJQPINFn6e3tFcQu8YbUaKfQRBwd8W9uj1uE9Y72gIbWoeSeJs+CqgKFIkKDWuTwYiBgWp+CGz09gqVUpWdsBBBmIgmieajapq/Lu2bsVa4pTx04iLnoIpfNIpZMIJfLweNpEiGXCr2+m/uwZ+8+LKn7FO87+oO1P4hMG75wYI+YvONzJJoccMfNO3H+3FkcPHR4rbejA5QL8vmKf/3+92BtsKK7p0c8yXIuwklaavaTTU6GcPTo83CpoZCGfPgQNoGGbmY1TwhgQ5+Tr7ogYHKgTFwK4Vv//E+Cormcz8Hl9mjDpUod0c0g6oiLHCg8Uojmc8QANDtb6GepipQVQLwrRLxdNW0efT10cVLwcuVyEbFYVJNupFSAKVIezT0VN6vVuh46VQ+Wy+WEBpOEIFTMXc7noCgFWN1N8KnXjm/0uqV/l4hK5qZmzRq5xL982+C5/5OaJocGgP1796N15wBWozO4+fY718ampxF+5Zj4g6RMJu6NUwY83PLeL3VAOA3wD//w92I9Bl2wgd2DGNg1KF6DdH4bK+91QSndzM0IYy5pr0ksYuJSCKHQJCKR1zHy2jAUpSCKEfnp19wkVQHd3n6D2IogN9s175F5ZKJ2iPLg14pTPvUN9aJLwQlhIeBgRDm9XmhqCqWVHMLhMFLJhADdZmDjICNpG4HVbLaIh5L+WwYyfc3l9iAQCIgilFIJ6nhx0nrFaofLYhFA/NNdvWJD19CBPdpe8JmTx9G6cwBPP/VD1LS2rSNfKWAuMg2f2wOfzy8q3MxKAUa1KuPzq/JFp96hrMql188lK8rj8xcnsKOrW0z/y0VJRdWiaLols1UScwJusVhEfH4exUgE05GwyOUGdg2ivf0GxBfnRYWeSCzistpF4R6Ri0ojkdeRz2fQFexGIBBA2+7BDR6LZpA1ZK/K3Xm9XjFWST1V3rYbyZ/BxKWQGCS6NDGumbajytTV2Ij6hnp0tAeQWlqqpA1q6E0lEwIo622/QpWCZB1wZrNFfO5UPqd5KK1qaOUPIqmNyKFQdKJ75ff5MB1RRwhyGSzG49hSKADdN+GR02Nr3/3uDw1javOjdsPchrMRR9T/7u3oQPTsCMxmC8xmC3L5HEbPjYrQaa+3qHRHFMZ6K8yTNWJwmxh7UiWTRCdnNldyieQifMGeyoVTvxaLhEVDngoT3l4iqREHYjWlTTWy1mF3CGDWN9Sjs7Oz4kWamtHZ2YmpqSkNYUwXnUQIAvQrBZw7dxbpTBqDZgvAQmM4EsGJUydQKhbXGYBMGjPqzUilUhvCMy+gVvIrYi0HdYGUKoUcTRBaHU6klpbgavYiNR8XVNdmoZe8HwcfOQHyoARea4NV3Gcqoojp4Muc4vG4pnAkkavJbMbExQnMzVXuReLk6+gEgO6bMJZMrQ197HcMw4cOV0Jw/979YvVFP7xoPfTRtcFdAwCAqZMvY3RiApfzOVHuU791cPCWSkKvDoLz9Rd8copCSXJ+TiTsLx47qlGGKEoRsWQCfd3dYsJMziUp3FXzjuRtq0mWeOVMuSEx+dwDccGDPKTOqSbKvfg8Bw04yVQVURekmOnt7RXApFyXogOpwmmkgGv7ioqC2VhMo/SmFIe/52qdGF4Rywsy+fsk7aI8qMWjijy3LF/rTDotcu/4/DxeHX4N8cV5uNs0vXWDsaDg9FwctV986GGMTU/jq196cH31BSr7i5MzEdhtdtx2y/sEWEZeGxai01QygQ9/5BPYv2+fZp6APEKNRCxTCK4zW/DBD/4OxsfHcezYC+pT5tcM/VBSPze3TpqSjo50hrSSjLwlvzh8MGn2jcgGsPFFRqS583q98Pt86Ah0iJ+hQZ/1Sj2Omcj61lMqAGR1Difr6cFtUxdTkocmaZXd4UBZKQhNHZfRi/CmKIgXCjAWFI3axe1xw2KxCIUKzQZbbfYNJLXwuipjQTtpeO7JFTHkRJYnL+Hl469oVqCQur2aLSwuiM9YLhdFVAOAEz95ynDs6E/xF1/+Co48/qiWB6Tt7VFVsUq/yOcNiMqgBH7oL78iqjqb2SSS5EAgsGExInlCmlazmU2igc1JVOrA8O6K0WQSvB6FBqpO5b4nWUd7QFOpcv0e7f6z2uziRvAiinvZoqJgOhLG3FxcdIXIexDPqCgFEe4oQgQCAQ0p7GsPiH2D5GGCwe2a7Vm8WKHhKZHvSrI16o7wwoZmqvmOwmp8LP3stUYzyU6eGhYbYY11RvTtGhC/SwVTWM21KezWebainFhAnWcrnadioKaHUMNw4NHBK6vRmYo3UhNws3px6KYFg10YHT2DW2+9TaMUSS0vI5lIanRi9CRVXGBFGpRlMu/b9t8Kt6sRI6eHEQ6HkVEUJJJJ9N3ct95cVwe9fT6/UDpHIq/juWefQTDYhb379msSelKOkKiBJ/7ZbB5GYxFtrHKjcU2SgLmbWzZQIqGLkxg5cwbnzp3VhC5FKSKl8mKCbkgsQlEKosInjqy0koNZDclGY0WalkwkxZAWTws4A1AsFmEym+H3+TTiAmrNOewO+Le1Izk/h7JSEPpBYgv4vXgz9uKx4+KBMBtNgmAH8njhpz9FWSlgYXEBp0+PiBHWkqcZQVsD7Nu7xOuMTU8boo9/D0NHT2H4W9/UtORqSVwaHT2DWCSsITApAadpewKh1WaDz78No2fPIBaLani8Bz73e1f9UMT4U581uG8/HtgziP379mHiUkhsmaJZCfKCDQ12xtQ3CxBMzc7CFwmj0bU+80BiSQrB7uYWASryxHSDeEVNxLfNbBLkMH/fFL5598FsNqGtLaBJ6mW7nM8hxToUPE8bHn4VwYs7RMEjRjFDE2IIX+7x8rzY5XJp5FjK4gLqzBYx5lCNprpeszqcIpRSccTt7OhZnD8/ipHXhhEMdiHQ0Yk6z7popbC8pD3H5EsP4ox6MJBIBg8eOrwGAJmLFzQNcppXKDHvx9s0e/ftF62l4eFXcfDghzD4vr3XvYPk5KlhMX0lGwGUOD/yDOlMGkdfeF6w89S98Km5FYXU3t5esV+GrFqOSg8BJ755Uk0kNoGVJOe8TUcAIcUzD8kyf0aUiMzT0bWuZXkkDeHzNhrxbnKLlMSoVATS9lVZeHqtYfRq94B7Za4IpxRgbn4O55Mp9HZ0aDweeTnyegCqixHCrxwTF8bn3yYKAa6A4SEnHA6j7+Y+7OzbKRTKxHEl5+cwq3qR+Py8mMjneQblg1QtV1PhrnqacKd0kahPmkqlcOTHP0BtgxW16gPDZymMas6XTCQFmW0ymeBU/xafheA0Dg/FFLrohlHHpagoYjsqqbSpJ+3KpJFyOuFjKhxq0MudBpkS4dwjr1ypOiWytxrXSYWXPM8bVNMdAhFtdL3e5UQpNj04HZ4W3S7a/k8UUiwWBUwVD/zk179mmIvHhMD5P//Zf8UPqng9DQA5GUk9Q0r0q8mDqJo7O3pWyNxv6d+l2cJEnQilVKFeQhdNG3qgLqcTNaoIskZ6UzVMHCn3T1uaW7D39gMiXVCUIsLTU2KjKSl4kqklTaXbGg5jXl3oyBXCVJlnJfUIPSB8wYObtc8obPPcsqW5BW61b0wee24urhFFKEpBeDy5fSb3ZbmwYLO1INS7TmfSoo0JACG1KzFyelgobnZ0dQvHIEus5Am4cDgsmgu0MoR2WFMVHp2NIZfNoqXeCouzEXPxGIhVufOee64KPAHA1p0Vvm81OqORjAtFs9qCavX74GpsRF2dSbSA6MM/++zTOHfurNg47/V6hVzb7nBogMd7uJsZPbVyVZpJpzE3P4dgZyeCnZ0ITU0hdOE8ZmbCcLGHRq4S5+biOHduEdHZmFjj621u1mj8NHOyklElT98jusRkKlRCtdoN4L1pTV96zz6klpbE+g7adUhtNFkpTfKmuau01OQQzvvBcp5pbagwDMeOvYDnnvvJhllnzkBQH1xOAyo0WFQDfHJUrX39YjGRxdmII48/eN15poFWpY1NTyN6dkRI1zs7O7F9e1AQzHVmCy5NjOPVM6dFcWLeUoNYbFYzMunxNOHDH/kEbhncLUhgurFFdUL/Wq6fyEzSAHKlyMxrw5iOhEXVK8uuahusYjKOk8T8EBiPpwm7dg1ohKbUPuN/m/dgOX3E8yo5t6zWkuMUC1FC8qYsrjyR5fvUn62WU1JvlvOQfHCeq1j4qAT//1gyIf4GCRF4L7hab9lqtSIY7EF3T0+l4q2cPmUYPj2Cli01+Lu//fr1AZCJUdcyFy8gdHEct956Gz78kY+KnMjldCIcieDZF54Xu0r4U2GstyJ04bxQHAe7enD4P3yh6oZ3tyrv0ihnpK1Nm6lCKL+ZHzuPiYsToi3k9XoRj8dxMTSBifFxMchOYORDSbygInEBVZCUD9IDx7snsj5R3t9H73cimUY+GhVdH1JXy96dRBqpVErTxeDeh4C4WXVdrXChn+d5pfya15UDstYcByGpyftu7hPEOgCsDFZGbYcO7DFcTYC6AYBEClI1vBqdwYH331UpKpiSZXIyBACavSeyBGvs/BmhkqWzzdrU3NBisQghKg/JvNVEN1leMk5FCuUvJAqdjoQ156TR5H50NiZU0ZyLI89IQCSqhygczvTLxxwQ+PgqMv4zVDXLAz1Xe5g4v0hEukx2y56Kg032lCSJp80RBGp+DfjvVvOa3OMS+Og1KVzz0VaqiDUAvMry+aoAJODVtLatDX7qM7hhNqJZVRFfnBdD3kR3NLqaNizFmZwM4Xvf+79oae8QH6Kvrx/Brh7s3jWg6S7wdRGyEFWeTJOn1Kp1Kuj3iI6gzsHkZEgITrnX4EsveZimtb7U/ZF7ofJ7EdNyV5mx3SxMV5vF5TtY+N+Mx+OIzsY0uS1t5TebTZoHn4+IysCq5jl5qOdhncL3wK5B0Smi7WW9O/rFQ7titUM9s8Xw2fsO4pHTY9cPQAD4yP0fx7/+y3fw6s/O4KmR0xVecPKi5tiC9QpMSwnQxchm86I7QTlEgoWeu++5V7PruRqA+a4WXknS9+lglzopB+LtKnl4JrW8jHA4LLzi6MSEZkiIh2hBArOVaHzQigOT95A5jUNUB4lI+RER1Tg5Mpq75eCmGWWqbunhWlhcELpGKgYA4NO/+3twNTbitdMjCF0c3yA0iMVmxdYvGiWlUVbKGQmsnX4/9u7bL4a0aKkoKVzatrVj2WTWaP3erPfTCFJlT6hONCH8yjHR1+SyHAIFNezphtEHoyePD6sMDNyyYUaBbjqtraD9zCRy5HMQRLhy6kTO03gORxIwGuaJx+OYiYQ3rN2Vp9Y47cHfp5210fi2UzrIkEuW3K5GdHZ2in4u99Scf6SHhQ9+8++TAob6utPh6Q1qnVw2izvueL84f+7SxDjOnTurGRoz1hkx80YE+/bsQ6C9XaMcp/4t30kDAB+697dx5x37NcuOTCYTTkxNM4qgUv26ItOGxakptPp9OPTHn3vzANQoo1VJFoFQBSXuuFFLYtKHokWKXcFuzR4YWbEbDHaJC8afTMrH5OMS+JIg7m1J4EqyKi7D4of2AcDU1BQmJ0MCdDReQEqNWCyqeWB4KOL6OApLJFTl3Ql+HMR0eFoUZvwoBr7lisIrX+BIzXzOTZL35rtWOBVit9nFqmL/tnbBUdKiT2ooWNXrXFdnQjC4fYPYgQouPg5RKpfQ3dWNO+/Yryn+RmZj4gChselpw2p0Bk8/9cO33O7bsB1LPT4BQwf2GHDoMHo7OtYsuwaA7ptgjkxjdXlJhMpQaFI0oYP79oueIc1O2OstQL0FdpsdsdisILnlJj3nq2gHTC6bxcuv/gzKlVXs6OrWvMdSuaTxFrJwlWvTLBYLGl1NMJpMIt/bsKO5yYPOzk5RHfNt+LwKjc2+gVwuh5jUxSDlNHVkPOqhhiSPIlkZ3x/DRZ1WaQMBhWaX04mi11tZUac+6HwnYqOrSXjGyu84NdIzo1Hrrd2uRk1PV+j31DTDYVeFG6rmkG9B7XY7gN4dcKWWcOTxRw1H2P0YOnoKd9QAd93x5o99re4B1dkQ6t39n3/6Dl7P5kVuSOGW+LdAIKCZ5yCWnA9u00wwl47zHJFaUz7/NnFDQxfOi9FJ8oREvfA5DKpIqTARcnym1iWvMnLmjNjaJO8UlAWdnJurRods5iFJus7naDkQZI1eteXkfMaCPLjdti7IIClaqVwSC0DHx8cxORkSUi++tJxv9CI5lcxIiHw0HIarsRFtuwc1aiZqo+7p9BuGjp5C9Dv/DHdbO/783//xWz6666rbsSgvpMn2wV0Da8OnR5C5eEHckLa2AA68/64Ne/H4qUD0xNIRVrxK4zJymWuiAXIOQnlin6ubKQRzWoeAR4XBmX/7f5o5C74+jcQWnO2Xd0LLU2cyKcynxzjtQZ+bFzm88qZrJb8HuQhUrqyK0M77wbRbsbSSg8/Xio5Ah9iBTQvY6RyRYGenRorGha9UsAEQol/qagGobEubuGC49+6735aDDK+6oJI8IA2t96qLKClXcrk92D24Z8MTTdJ0+WZSg93jaRIX1dPkqRryMooCqNXd5XwOL7/6M2SyGey/9XYh4KTZEKqWqWBx2B1i+z6nP2ZeG9YseCS+T55L5tU3z3cp/Auyli21FNvA6LOoFSUVNYlkUlSrcn+XgGneUgOzBDb5aLJG6SDrZCKJmTciQkBc2lIjJFpuVyOSqUoTwGF3wGqzw6gWQa+eOa0RHcvHhgGV8/Ra/T4UTWbgsrZA2dP5jxg6ehd+XruuFb2qVB/Dp0eEdCujKLjrttuFq9c00tWWVzVvQruUaRKfeEWam+CnlFNxwr2ly+3BwYMf0swRJxNJDYVDgzGktiE6hNTaskKYy42qnSHM1ca0noP4Os5ZpjNpzYmZuU06GJw8lrsT1eY3+GZWCqckDKB1viQJozZptW2rtF6De1uudKIijfb91Hm2wuJspDabBjPDapFTTWL1tgOQFA7qpNza2PQ0MhcvaBrVnLKQd6DIvchqF5hARxUbbU4gS6aW8OKLP0Xo4jisVisO/Oa9uHP/fk0opmMGeP9ZFpzKxqs+qlY5L8kBSJ5zampKzL5ywQM9QPwkpLnIdFUJVrXOxKbCUDWnlHdTk4hA43k3+X0aPeXvpVr+au+6CUFbA0Lqg0g6P67xezvtus8JYS07AULyhtUkQ2Q+n1/Mc8h7RmRKhA/McAASC//i8eMYHhkWNzXY1YPBwVvQFewWipRqh1VvtveP77aRzxjZjBSXFcq0D4eKrcxKQUjFZLkV7z7IBc21wHg9PWHaVCAXUlREdfr9Gu5TFhm0tHegdecABx0AaMSlLnXlxpshm98WAHIQ/vYHfqfStts1gOHTIzAm5quO+5E7ByDCg8yb8Zu+2QZ7ykdo8xbvZhCB3NfdLc7xlXu4XM272QJKDjL+9/kWAp4z8SKC/psrbsir80Nv5OsjV98cZLLIoJrMqprIgMBO9BD1kD94zwfQt6NXM8pJK+xIjfO+D94HdN+Eb/673zNMXgppImA5sYDnX37pujR+7xgAOQgBVI7mQmWeRD7SlMIC93i9O/o16hN5bYcMCB4iiQczb6kRvV26SbyTQb1QvuWKH3FQzbgnlAfFOfnLz3vjp3HmshnNnMiGEMjAx7s/cu4r52SJxYSQSvEwWc0zUlXu829DIBDAjh19okiiMVbKlfm+HZrrOPwnhwVTQDTL1aT07xkAOVmtnpC45opMYzYegyGTFokyKYH5gkg6RbyXqYbJ+EwGBwT3jCSMoLFQvvBRXgrJvYfY5KB6X/mMXZlCoqXmvMLlwJBFmbI3kpdPalOSVlE0yCcgUcuMq3GoTUYHcXP9nhy66fxhvqKO6Bq+CoQf4P38yy9hcGAQf/PXfyW4vv/x1YcMajMC77S95bPiyBPSAYVA5aiGcmJBU82Si+dP68DuQc1iI+75eFHAN8bz5ZfhcFg021vaO+BzezaEJrmdVi2kXa1C5TdYFoRyYSh/fRl8FA2oiqX5Y9nj8lYdfxj53hUqouhET34trA1W9O3sFzsbaaje7WpE364BjJ4ewcwbEc2mg2w2j7HzZwAAn/rkp3H33b+hIZqfP3bqLXU23jUAAsAf/cl/wt/97dcFSU3heO7KKqJnRzRJM7+BlPzSWcCBjk7N0Q285cblYHIDfnT0jNhT53J7Nk3UKXTxcEW/JwOMK4I3A91mxPNm7UVSZ8uHbcvtRfnrVHzxlXBErMfn53H0xRfEPAydV8z75fv37RMi39HTI2JGhlb00oQdH6WlEPxLAUBOUqv/Fhv2z730okaZzNW6PGzIoYtL6eXDXeQQSDnS1arKat+T22lXA9hmP6fhOKvs15OpF947pv2K/NBBeauDTAXxnndqaQnHX3lJc/QFhW8ZzDRSUSwW8erwa5oTPGk39Ic+8NsaAS3lgL/QIVgGIT8p/YsPPbw2Nj2Nieef3RD+5Nxss4U6MsdYzXhngbfIyIvJgLrezVHX8/P890hXyE9R5zMq1T47V/zIeancceG5G99ZA0BzOCO3kdPDeO7ZZ0R06Lu5T7M4nndYiHAuLC/B7/UZvvDZT6J/7/63veJ9xwDI+8aDn/oMhr/1zbXejg6c+MlTGya+NguRHHDVkncaZSQylXs/vuiSg/BaJm8E3cxzbQa+YFePOMxalqlzxQ0vVvgDJpPy3JMR2LjRQT1dwYo66NlnnxZiEDqNyGWxIFUoYPj0iGbS0d51k5DVAUDLlhq429oF8OITY4Z//Ie/x7tthrfzxYYeewKUB7b29a/Rug95OztxXkQoU85F4YkrSUhFQrwhLQ0fPXtGUw3y0CsXDVcD1tU8G//eXDwmTnCn3NHn9oitDNRSpDaWvLKNA5FPrMlcoLXBCl97QJykLp9nTCT9+fOjQn3u82+Dvesm0Eq9alZYruR/cmstOnrG8Hd/+3UMHT2Fwsnj+MjHP6HZ4fxLBUCeE9K2ff4kVgMiD528muQaO/IspKcjAlUeutlstey1crfrNQ/boErhta+7WzNoTjMl9P80eslbklOzs5qihcYCZK2kHNY5PxgKjQveM9DRKZYB/ezHPzBwgShXNF0rer2TfN+7BkD6MOqGJFEZ8+Pu5TYVlzbxf8s3gUKd3NaLJROazki1wuCtgo57aLnibWsLoG9nv+iIcPqJZPoAxAmfFHpdzV7N4T1ygUJhkh7cmtY28W+ymtY2BG0N64KBikDAcOTxRzW9e65oGpue1uxwAYDkTOS6Z3h/KQBIoXjo8w/gI/d/HH2/ea9Y/cYrYzlP40VAtTM9gPUTM7mE/lpUjwxC+etX2x4vFyR8tS1tiKUWHADNucB8wyhxbopS3CAqIGAS8GSAiLDJQin9N4VVoHK8xsNfe0jTsz/yuA9Dj7UgMTaK//XoI/hFNMM79cJDjz0BdN+EHxy4D/c99pU1dN+EzJHvY3j41Q3tI159ViOMq82rVuPgqoFQBt/1eET+MMgemWiku267HS0tXk1aIKpWNXflOSAvmug9czl/a1+/ONRvs1B48NBhXG0Gg1NivyxmeCdfXCWoMfT5B0ROWFheQjmxgFA2j9XojGYYSK6U5bMpZLDwM9/k7sdbDbXVjG+wyigKBgcG4W1q3rDnhedqPD+VuzFcXEBeTx3+Mjz91A9l+VvFC2ppLk0Idbe1v+eh9BcSgOQJ6YRsWgEihxm62BoSNjGPkke7R4aPAsicH+8Ly7nl9eR/1cDHiyLuiUn2tFk6sRmvyF/L43aj5GkW4OPra6sVBPT1N7N3RQfgVcJDi9eHwQ/dXxWQEjgN8s9wwBIoOcFLSTwl8jxfTFQ5kPlq3u+tgFf2mPTe+EHNstd7LyvRXwsAApXe8ZwqB38ragu6Sb0dHWvX+zuyd12Nzmjad/JwkezNaOEicYDc23JAXct6OzoE6UsPljExj3/9l+/g4KHDiJ4deVc6D7/WANTaX+PgoRh6OzpEHrMZeIjBf7PeQRXObuplq4V+UnhrvqYooD2KsgeTryNRI/T6TD2+objo37sfPrfn5xrs1gH4Lln/3v2467bbEcrmsVk45uAAcNWKkJ+PzOx6PKuBvOib9VhUlNFpBEce9wH4M/w6m+FX+cPxkN+ypQb2eosgbq93f931vj556RY20UffY4UGdPs1AuC1wj/PC3nhcjWjosbaYP21Dp266aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm2666aabbrrppptuuummm266vSn7/wjKhjc+Il46AAAAAElFTkSuQmCC"
    });

    // Ревизия 34: браузерный CanvasRenderingContext2D бросает исключение,
    // если в arc/ellipse пришёл NaN или Infinity. Один такой вызов убивал
    // остаток кадра, и корабль (он рисуется последним) исчезал. Фильтр
    // ставится на сам контекст один раз и действует для всех слоёв сразу.
    const WARP_SHAPE_ARG_MAX = 8;
    function warpGuardShapes(g) {
      if (!g || typeof g !== "object" || g.__bcmShapesGuarded) return g;
      try { g.__bcmShapesGuarded = true; } catch (e) { return g; }
      ["arc", "ellipse", "arcTo", "fillRect", "strokeRect"].forEach((name) => {
        const original = g[name];
        if (typeof original !== "function") return;
        g[name] = function () {
          const args = Array.prototype.slice.call(arguments, 0, WARP_SHAPE_ARG_MAX);
          for (let i = 0; i < args.length; i += 1) {
            const value = args[i];
            if (typeof value === "number" && !isFinite(value)) {
              state.warpShapeFaults = Number(state.warpShapeFaults || 0) + 1;
              state.warpDrawError = name + "(" + args.map((v) =>
                (typeof v === "number" ? String(v) : typeof v)).join(", ") + ")";
              if (!state.warpShapeStack) {
                try { state.warpShapeStack = String(new Error("shape").stack || "").split("\n").slice(1, 6).join(" | "); } catch (e) {}
                try { console.error("deep-space-warp: нечисловой аргумент ctx." + name + " — вызов пропущен", args.join(", ")); } catch (e) {}
              }
              return undefined;
            }
          }
          return original.apply(g, arguments);
        };
      });
      return g;
    }

    function drawTubeTunnel(g, w, h, now) {
      state.warpW = w;
      state.warpH = h;
      warpGuardShapes(g);
      const visualClass = activeWarpVisualClass();
      // Профиль нужен до расчёта направления: под «Пульсом» стенка идёт назад.
      const spaceProfile = warpSpaceProfile();
    // ==========================================================================
    // БЛОК 11 · ПОЛЁТ, ГЕОМЕТРИЯ КАДРА: труба, завороты, делегирование в мост
    // метка [block:flight] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
      // Class II reverses visible corridor motion, not just its colour pulse.
      // Course timing and obstacle collision remain on the same forward clock.
      // Профиль с reverseMotion разворачивает ход ещё раз, поэтому два
      // разворота дают нормальный ход — XOR, а не двойное отрицание вслепую.
      const flowDirection = warpSpace.warpSpaceDirectionFor(visualClass, spaceProfile);
      const t = Number(state.tubeTravel || 0) * flowDirection;
      const shimmerTime = Number(state.tubeShimmerTime || 0) * flowDirection;
      const flowPhase = ((t * 0.052 + 0.12) % 1 + 1) % 1;
      const flowPulsePosition = 1 - flowPhase;
      // Restore a clear but controlled roll so the pilot can feel the corridor moving.
      // Material flow may reverse by class/profile; axial roll belongs to the jump.
      // Clock-based wobble peaks at 0.16 rad/s, below the slowest roll (0.2232).
      const axialRoll = Number(state.tubeRoll || 0) + Math.sin(state.elapsed * 0.8) * 0.20;
      const mid = w * 0.5;
      const minDim = Math.min(w, h);
      const maxRadius = minDim * 0.435;
      const widths = [0.92, 0.78, 1.02, 0.87, 1.08, 0.95];
      const curves = [0.10, 0.85, -0.72, 1.18, -0.45, 0.62];
      const liftShape = [0, -0.55, 0.25, -0.1, 0.9, 0.05];
      const widthScale = tubeSectionBlend(widths, state.elapsed).value;
      const curveScale = tubeSectionBlend(curves, state.elapsed).value;
      const liftScale = tubeSectionBlend(liftShape, state.elapsed).value;
      const phase = tubeSectionBlend(curves, state.elapsed).phase;
      const playerAngle = Number(state.playerAngle || 0);
      const loopMix = Math.max(0, Math.min(1,
        Math.min((state.elapsed - 20) / 2.5, (34 - state.elapsed) / 2.5)));
      const loopPhase = ((state.elapsed + 5) / 10.5) * Math.PI * 2;
      // Завороты трубы: медленная волна изгиба плюс «дыхание» сечения.
      // Раньше амплитуда была 0.05, и стенка читалась ровным цилиндром.
      const tubeTurn = warpTubeTurn(state.elapsed);

      // The near ring stays on screen. Depth only shifts the far vanishing point,
      // so a bend cannot unwind the cylinder into the spiral seen in 0.9.90.
      const swayX = tubeTurn.swayX * minDim;
      const swayY = tubeTurn.swayY * minDim;
      const centerX = (d) => mid + swayX * (0.45 + 0.55 * (1 - d)) +
        (Math.sin(t * 0.19 + d * 4.3) * 0.045 +
         Math.sin(t * 0.11 + d * 7.1) * 0.02 +
         Math.sin(d * Math.PI * 1.55 + phase) * curveScale * 0.05 * tubeTurn.curve +
         Math.sin(loopPhase + d * Math.PI * 2.4) * loopMix * 0.06) * minDim * (1 - d);
      const centerY = (d) => h * 0.5 + swayY * (0.45 + 0.55 * (1 - d)) +
        (Math.sin(t * 0.15 + d * 3.6) * 0.035 +
         Math.sin(t * 0.09 + d * 7.7) * 0.018 +
         Math.sin(d * Math.PI * 1.25 + phase) * liftScale * 0.04 * tubeTurn.curve +
         Math.sin(loopPhase + d * Math.PI * 2.4) * loopMix * 0.05) * minDim * (1 - d);
      const radiusX = (d) => 4 + maxRadius * Math.pow(Math.max(0, d), 1.20) * widthScale * tubeTurn.wobble;
      const radiusY = (d) => radiusX(d) * 0.91;
      // Twist stays small and is zero at the ship, so the opening on screen is
      // the opening that collides. A large depth twist was hitting empty space.
      const courseTwist = (d) => {
        const ahead = d - 0.92;
        const swayRoll = Number(tubeTurn.swayRoll) || 0;
return axialRoll + swayRoll + ahead * 0.12 +
          (Math.sin(d * Math.PI * 2 + phase) - Math.sin(0.92 * Math.PI * 2 + phase)) * curveScale * 0.04 +
          (Math.sin(loopPhase + d * Math.PI * 2.4) - Math.sin(loopPhase + 0.92 * Math.PI * 2.4)) * loopMix * 0.10;
      };
      const twistAt = (d) => courseTwist(d);
      // IDEA-154: the section of the tube changes a few times in a jump (warp-bridge.js, ringAt).
      const ringApi = window.BCMWarpBridge?.flight?.ringAt ? window.BCMWarpBridge.flight : null;
      const ring = ringApi ? ringApi.ringAt(state.elapsed, Math.round((Number(state.layers?.[0]?.safeAngle) || 0) * 1e6)) : null;
      const point = (d, theta, extra) => {
        const angle = theta + twistAt(d);
        const section = ring ? ringApi.ringFactor(ring, theta) : 1;
        const rx = radiusX(d) * section + (extra || 0);
        const ry = radiusY(d) * section + (extra || 0) * 0.91;
        return {
          x: centerX(d) + Math.cos(angle) * rx,
          y: centerY(d) + Math.sin(angle) * ry
        };
      };
      const drawArc = (depth, from, to, stroke, width) => {
        const samples = Math.max(3, Math.ceil(Math.abs(to - from) * 13));
        g.beginPath();
        for (let i = 0; i <= samples; i += 1) {
          const a = from + (to - from) * (i / samples);
          const p = point(depth, a, 0);
          if (!i) g.moveTo(p.x, p.y);
          else g.lineTo(p.x, p.y);
        }
        g.strokeStyle = stroke;
        g.lineWidth = width;
        g.lineCap = "round";
        g.stroke();
      };

      const bg = g.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, "#02060d");
      bg.addColorStop(0.46, "#071b2a");
      bg.addColorStop(1, "#02040a");
      g.fillStyle = bg;
      g.fillRect(0, 0, w, h);

      // Космос виден вокруг силуэта трубы и в дальнем отверстии.
      // Рисуется до стенки: стенка непрозрачна, значит препятствия не перекрываются.
      drawWarpSpaceBackdrop(g, w, h, t);

      // ПОЛЁТ ЖИВЁТ В warp-bridge.js (решение владельца): космос, панели
      // стенки, завороты, камни, аномалия-«полувраг» и вибрация рисуются
      // оттуда. Здесь остаётся только геометрия кадра и меню/HUD.
      const bridgeFlight = window.BCMWarpBridge && window.BCMWarpBridge.flight;
      if (bridgeFlight) {
        bridgeFlight.configure({
          visualClass: activeWarpVisualClass(),
          rainbow: !!state.warpRainbow,
          lowMode: !!state.warpLowMode,
          density: warpAsteroidDensityNow(),
          seed: Number(state.warpAsteroidSeed || 0) >>> 0,
          anomalies: Number(state.warpAnomalies) > 0 ? 1 : 0,
          variant: state.warpAnomalyVariant || "auto",
          haptics: !!state.warpHaptics,
          // Отсечение панелей — как у варпа: оно зависит от тира качества.
          cullScale: warpSpaceCullScale()
        });
        bridgeFlight.drawArt(g, {
          point, w, h, maxRadius,
          elapsed: Number(state.elapsed || 0) + Number(t || 0) * 0.001,
          shimmerTime, playerAngle,
          images: warpAsteroidImages(),
          // Угол камня -> угол кольца: в кадре точка повёрнута на twist(d).
          // Без этого сравнение с углом корабля смещено на крен трубы.
          ringAngle: (theta, depth) => theta + courseTwist(depth),
          // Перелив палитры берём у варпа: у него есть и режим, и время.
          // Жёсткий mix в мосте делал стенку заметно светлее сайта.
          mix: warpSpaceLocalMix,
          // Корабль — чтобы камни могли попасть, а не просто пролететь.
          ship: state.warpShipPoint || null,
          rocksHidden: !!ring && ring.k >= 0,
          t: Number(state.elapsed || 0) * 1000
        });
      } else if (window.console && console.warn) {
        console.warn("deep-space-warp: warp-bridge.js не загружен, панели стенки не рисуются");
      }

      // Аномалия-«полувраг»: змейка ползёт по трубе вместе с игроком.
      // Ни на что не влияет — это декор, как и камни. Появляется ~8-й с,
      // потом на время «выключает существование», чтобы не грузить кадр.
      if (Number(state.warpAnomalies) > 0) {
        // Якорь — ближний к середине трубы камень: вид «из середины»
        // цепляется за него и идёт вместе с препятствиями.
        let anomalyAnchor = null;
        if (Number(state.warpAsteroids) > 0) {
          const rockSlots = warpSpace.warpSpaceAsteroidField(
            Number(state.warpAsteroidSeed || 0) >>> 0, warpAsteroidDensityNow());
          let best = 9;
          for (let ri = 0; ri < rockSlots.length; ri += 1) {
            const rs = rockSlots[ri];
            if (!rs || !(rs.depth > 0.22) || !(rs.depth < 0.66)) continue;
            const dist = Math.abs(rs.depth - 0.45);
            if (dist < best) { best = dist; anomalyAnchor = { depth: rs.depth, angle: rs.angle }; }
          }
        }
        warpSpace.drawWarpSpaceAnomaly(g, point,
          Number(state.elapsed || 0) + Number(t || 0) * 0.001,
          anomalyAnchor, state.warpAnomalyVariant || "auto");
      }
      // Астероиды на стенке: настоящие меши, испечённые в спрайты. Рисуются
      // после панелей (стенка уже залита) и до колец, чтобы кольца и пульс
      // остались поверх — иначе поле перекрывает ориентиры глубины.
      if (Number(state.warpAsteroids) > 0) {
        const fieldDrawn = warpSpace.drawWarpSpaceAsteroids(g, point, maxRadius,
          Number(state.warpAsteroidSeed || 0) >>> 0,
          warpAsteroidDensityNow(), warpAsteroidImages(),
          Number(state.elapsed || 0));
        // Камень прошёл рядом — короткая вибрация (джойстик/телефон).
        warpAsteroidHaptic(fieldDrawn && fieldDrawn.near, Number(state.elapsed || 0) * 1000);
      }

      // Глубинные кольца и (опционально) расходящийся пульс. Тонкие, одного
      // цвета, без разрывов — чтобы не читались как ворота столкновения.
    // ==========================================================================
    // БЛОК 10 · КОЛЬЦА И ИМПУЛЬС: глубинные кольца и расходящийся импульс
    // метка [block:rings] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
      const seamPalette = warpSpacePalette(0.25);
      warpSpace.drawWarpSpaceRings(g, point, spaceProfile, t, warpSpace.rgbCss(seamPalette.ring));
      warpSpace.drawWarpSpacePulse(g, centerX(0.5), centerY(0.5),
        maxRadius * 0.9, t, spaceProfile, warpSpace.rgbCss(seamPalette.accent));

      // Keep the established 12 longitudinal frame lines. Their geometry and
      // width stay unchanged; only a colour pulse moves along each same path.
      for (let seam = 0; seam < 12; seam += 1) {
        const theta = seam * Math.PI * 2 / 12;
        g.beginPath();
        let frameStart = null;
        let frameEnd = null;
        for (let step = 0; step <= 35; step += 1) {
          const d = 0.04 + (step / 35) * 0.96;
          const p = point(d, theta + (d - 0.92) * 0.36, -1.5);
          if (!step) {
            frameStart = p;
            g.moveTo(p.x, p.y);
          } else {
            if (step === 35) frameEnd = p;
            g.lineTo(p.x, p.y);
          }
        }

        const seamPalette = warpSpacePalette(seam / 12);
        const baseColor = seam % 3 === 0
          ? warpSpace.rgbaCss(seamPalette.seamThick, 0.80)
          : warpSpace.rgbaCss(seamPalette.seamThin, 0.26);
        const pulseColor = warpSpace.rgbaCss(seamPalette.accent, 1);
        const flowGradient = g.createLinearGradient(frameStart.x, frameStart.y, frameEnd.x, frameEnd.y);
        const pulseWidth = 0.085;
        const pulseStart = Math.max(0, flowPulsePosition - pulseWidth);
        const pulseEnd = Math.min(1, flowPulsePosition + pulseWidth);
        flowGradient.addColorStop(0, baseColor);
        if (pulseStart > 0) flowGradient.addColorStop(pulseStart, baseColor);
        flowGradient.addColorStop(flowPulsePosition, pulseColor);
        if (pulseEnd < 1) flowGradient.addColorStop(pulseEnd, baseColor);
        flowGradient.addColorStop(1, baseColor);
        g.strokeStyle = flowGradient;
        if (spaceProfile.ribbon && seam % 3 === 0) {
          // Лента: широкий мягкий проход под чёткой линией. Без shadowBlur —
          // это самый дорогой 2D-эффект на слабых GPU.
          g.globalAlpha = 0.16;
          g.lineWidth = 6;
          g.stroke();
          g.globalAlpha = 0.28;
          g.lineWidth = 2.6;
          g.stroke();
          g.globalAlpha = 1;
        }
        g.lineWidth = seam % 3 === 0 ? 1.25 : 0.65;
        g.stroke();
      }

      // Class II is a quieter tint of the same tunnel, not a second set of rails.
      // Class III has a distinct violet identity without circular geometry.
      if (visualClass === 3) {
        g.fillStyle = "rgba(30,11,54,0.34)";
        g.fillRect(0, 0, w, h);
      }

      // Under the obstacles and the ship: they stay sharp while the wall falls apart.
      // A player who asked the system for less motion gets the new ring without flying squares.
      if (ring && ring.k >= 0 && !window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) {
        try {
          ringApi.drawRingBreak(g, { ring, w, h, x: centerX(0.9), y: centerY(0.9), radius: maxRadius * widthScale * tubeTurn.wobble, low: !!state.warpLowMode });
        } catch (error) { state.warpRingError = String(error?.message || error); }
      }

      const routeProgress = warpObstacleProgress(state.elapsed);
      const obstacleDepth = (distance) => {
        // Keep only the next section of the course visible at once. The earlier
        // 0.68 window placed too many gates on screen together and flattened depth.
        if (distance > 0.36 || distance <= 0) return null;
        return Math.min(1, 0.055 / (distance + 0.05));
      };
      state.layers.forEach((layer) => {
        if(layer.resolved)return;
        const distance = layer.progress - routeProgress;
        // Draw the entire physical contact interval at the ship rim, not just its trailing half.
        const contactHalf = layer.type === "boost" || layer.type === "launcher" ? 0 : (Number(layer.halfWindow)||.1);
        const d = state.elapsed>=layer.at-contactHalf&&state.elapsed<=layer.at+contactHalf
          ? 1 : obstacleDepth(distance);
        if (d == null) return;
        const rx = radiusX(d);
        const strokeWidth = Math.max(5, rx * 0.065);
        const geometry=warpLayerGeometry(layer,state.elapsed);
        if (geometry.gaps) {
          // Segment the exact complement of the physical safe openings.
          // Iris: animated aperture. Split gate: two genuinely usable lanes.
          const iris=layer.type==="iris";
          for(const [lo,hi] of warpBlockedSpans(geometry.gaps)){
            const pieces=Math.max(1,Math.ceil((hi-lo)*32/(Math.PI*2)));
            for(let i=0;i<pieces;i++){
              const from=lo+(hi-lo)*i/pieces,to=lo+(hi-lo)*(i+1)/pieces;
              const trim=Math.min(.012,(to-from)*.15);
              drawArc(d,from+trim,to-trim,
                iris?"rgba(231,160,255,0.96)":i%4===0?"rgba(255,191,119,0.98)":"rgba(117,204,222,0.92)",strokeWidth);
            }
          }
          if(layer.type==="iris"){
            const next=warpLayerGeometry(layer,layer.at).gaps[0];
            drawArc(d,next.angle-.16,next.angle+.16,"rgba(130,255,216,0.86)",Math.max(2,rx*.022));
          }
        } else if (layer.type === "sweeper") {
          const angle = geometry.blocked[0].angle;
          const p0 = point(d, angle, -rx * 0.02);
          const p1 = point(d, angle + Math.PI, -rx * 0.02);
          g.beginPath();
          g.moveTo(p0.x, p0.y);
          g.lineTo(centerX(d), centerY(d));
          g.lineTo(p1.x, p1.y);
          g.strokeStyle = "rgba(255,112,86,0.98)";
          g.lineWidth = Math.max(5, rx * 0.095);
          g.lineCap = "round";
          g.stroke();
          g.strokeStyle = "rgba(255,231,200,0.96)";
          g.lineWidth = Math.max(1.6, rx * 0.025);
          g.stroke();
          for(const hazard of geometry.blocked)drawArc(d,hazard.angle-hazard.half,hazard.angle+hazard.half,
            "rgba(255,112,86,0.98)",Math.max(3,rx*.045));
        } else if (layer.type === "spikes" || layer.type === "driftSpikes") {
          // Moving teeth share the exact positions and widths of their collision volumes.
          geometry.blocked.forEach(({angle,half}, index) => {
            const tip = point(d, angle, -rx * 0.28);
            const sideA = point(d, angle - half, -rx * 0.035);
            const sideB = point(d, angle + half, -rx * 0.035);
            g.beginPath();
            g.moveTo(sideA.x, sideA.y);
            g.lineTo(tip.x, tip.y);
            g.lineTo(sideB.x, sideB.y);
            g.closePath();
            g.fillStyle = index % 2 ? "rgba(255,104,75,0.95)" : "rgba(255,177,112,0.95)";
            g.strokeStyle = "rgba(255,226,194,0.98)";
            g.lineWidth = 1.4;
            g.fill();
            g.stroke();
          });
        }
        else if (layer.type === "boost" || layer.type === "launcher") {
          // A luminous short pad on the wall, not an obstructing hoop/checkmark.
          const color=layer.type==="launcher"?"rgba(255,206,112,0.9)":"rgba(95,240,185,0.9)";
          const pad=geometry.pickup;
          drawArc(d,pad.angle-pad.half,pad.angle+pad.half,color,Math.max(3,rx*0.075));
          const marker=point(d,pad.angle,-rx*0.11);
          g.fillStyle=color; g.beginPath(); g.arc(marker.x,marker.y,Math.max(2,rx*0.025),0,Math.PI*2); g.fill();
        }
      });

      // The ship rides the wall. Right decreases the angle so it moves screen-right
      // from the bottom; the tunnel itself stays put.
      // Корабль: вид СЗАДИ, маленький, внутри кольца. Раньше здесь был
      // плоский глиф сверху и он был крупным; теперь силуэт сзади (двигатели
      // к камере), размер ограничен, управление то же — он едет по стенке.
      // Owner 29.11.2026: "самолётик надо сместить к краю цветного варпа, потому что по факту там
      // фиксируется урон". A layer is hit or passed when it reaches the rim (obstacleDepth = 1), so the
      // ship sits on the rim too, just inside the coloured wall.
      const nearDepth = 1;
      let craftPoint = point(nearDepth, playerAngle, -radiusX(nearDepth) * 0.05);
      // Ревизия 34: если геометрия кадра дала NaN, корабль уезжал в никуда.
      // Тогда он честно возвращается в нижний центр экрана, а не исчезает.
      if (!isFinite(craftPoint.x) || !isFinite(craftPoint.y)) {
        state.warpShapeFaults = Number(state.warpShapeFaults || 0) + 1;
        craftPoint = { x: w * 0.5, y: h * 0.86 };
      }
      const craftThrust = 0.55 + (Math.sin(now * 0.006) + 1) * 0.22;
      // Корабль висит на стенке: «верх» силуэта смотрит к центру кольца,
      // поэтому при ходе по кольцу он честно переворачивается (на верхней
      // точке — вверх тормашками). Ручной крен Q/E добавляется сверху.
      const craftRing = playerAngle + courseTwist(nearDepth);
      const craftRoll = warpSpace.warpSpaceShipRollFor(craftRing, Number(state.warpShipRoll) || 0);
      state.warpShipRollShown = craftRoll;
      // Ревизия 32: «кораблика в этом нету». Причина видна на скриншоте:
      // силуэт тёмно-синий, а стенка на классе III яркая (зелёно-жёлтая) —
      // корабль в ней просто тонет. Поэтому под силуэт идёт тёмная подложка
      // и светлый ореол: корабль читается на любой палитре.
      const shipFrame = warpFrameSize();
      const shipPx = warpSpace.warpSpaceShipSize(shipFrame.w, shipFrame.h) * (Number(state.warpShipScale) || 1);
      state.warpShipPoint = { x: craftPoint.x, y: craftPoint.y, size: shipPx,
        angle: craftRing, depth: nearDepth, drawn: false };
      try {
        const haloR = Math.max(10, shipPx * 1.35);
        const halo = g.createRadialGradient(craftPoint.x, craftPoint.y, 0, craftPoint.x, craftPoint.y, haloR);
        halo.addColorStop(0, "rgba(120,235,255,0.30)");
        halo.addColorStop(0.55, "rgba(20,70,95,0.34)");
        halo.addColorStop(1, "rgba(4,12,20,0)");
        g.fillStyle = halo;
        g.beginPath();
        g.arc(craftPoint.x, craftPoint.y, haloR, 0, Math.PI * 2);
        g.fill();
      } catch (e) {}
      let craftSize = 0;
      try {
        craftSize = drawWarpShipLayer(g, craftPoint.x, craftPoint.y,
          (state.steerBank || 0) * 1.4, craftThrust, craftRoll);
        if (craftSize > 0) state.warpShipPoint.drawn = true;
      } catch (error) {
        state.warpShipError = String((error && error.message) || error);
        if (!state.warpShipErrorLogged) {
          state.warpShipErrorLogged = true;
          try { console.error("deep-space-warp: силуэт корабля упал, рисую метку —", state.warpShipError); } catch (e) {}
        }
      }
      // Страховка: корабль обязан быть виден всегда. Если силуэт не нарисовался
      // (или нарисовался нулевым), на его месте появляется неоновый шеврон, и
      // точка для попаданий камней всё равно выставляется.
      if (!(craftSize > 0)) {
        const frame = warpFrameSize();
        craftSize = warpSpace.warpSpaceShipSize(frame.w, frame.h) * (Number(state.warpShipScale) || 1);
        state.warpShipPoint = { x: craftPoint.x, y: craftPoint.y, size: craftSize };
        g.save();
        g.translate(craftPoint.x, craftPoint.y);
        g.rotate(Number(craftRoll) || 0);
        g.fillStyle = "rgba(150,240,255,0.95)";
        g.strokeStyle = "rgba(10,30,45,0.95)";
        g.lineWidth = Math.max(1, craftSize * 0.08);
        g.beginPath();
        g.moveTo(0, -craftSize * 0.55);
        g.lineTo(craftSize * 0.55, craftSize * 0.35);
        g.lineTo(0, craftSize * 0.12);
        g.lineTo(-craftSize * 0.55, craftSize * 0.35);
        g.closePath();
        g.fill();
        g.stroke();
        g.restore();
      }
      // Положение корабля на кольце — вторая половина попадания камня.
      if (state.warpShipPoint) {
        state.warpShipPoint.angle = craftRing;
        state.warpShipPoint.depth = nearDepth;
      }
      // Кольцо вокруг корабля: видно, что он маленький и летит по стенке,
      // а не «висит» на экране. Тонкое, декоративное, на столкновения не влияет.
      g.save();
      g.globalAlpha = 0.20 + 0.10 * Math.sin(now * 0.004);
      g.strokeStyle = "rgba(200,245,255,0.85)";
      g.lineWidth = 1;
      g.beginPath();
      g.arc(craftPoint.x, craftPoint.y, craftSize * 0.95, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      const progress = warpObstacleProgress(state.elapsed);
      g.fillStyle = "rgba(255,255,255,.15)"; g.fillRect(w * 0.18, h - 17, w * 0.64, 3);
      g.fillStyle = "#56f0d0"; g.fillRect(w * 0.18, h - 17, w * 0.64 * progress, 3);
      if (state.shields < 100) {
        g.fillStyle = "rgba(255,77,66," + ((100 - state.shields) / 100 * 0.10) + ")";
        g.fillRect(0, 0, w, h);
      }
      // ---- Ревизия 32: маяк корабля, поверх всего кадра ----------------
      const shipMark = state.warpShipPoint;
      if (shipMark && Number(shipMark.size) > 0) {
        const markSize = Math.max(10, Number(shipMark.size));
        g.save();
        g.translate(Number(shipMark.x) || 0, Number(shipMark.y) || 0);
        g.globalAlpha = 0.42 + 0.18 * Math.sin(now * 0.006);
        g.strokeStyle = "rgba(190,250,255,0.95)";
        g.lineWidth = Math.max(1.2, markSize * 0.05);
        g.beginPath();
        g.arc(0, 0, markSize * 0.85, 0, Math.PI * 2);
        g.stroke();
        // четыре засечки: видно даже на светлой радужной стенке
        g.beginPath();
        [-1, 1].forEach((side) => {
          g.moveTo(side * markSize * 0.70, -markSize * 0.16);
          g.lineTo(side * markSize * 1.02, 0);
          g.lineTo(side * markSize * 0.70, markSize * 0.16);
        });
        g.stroke();
        g.restore();
      }
    }

    function drawBackdropFrame(now) {
      if (overlay.hidden || !ctx || document.hidden) {
        state.animationRunning = false;
        return;
      }
      if (state.lastFrame && now - state.lastFrame < warpFrameInterval) {
        queueBackdropFrame();
        return;
      }
      const w = backdrop.clientWidth || root.clientWidth || 800;
      const h = backdrop.clientHeight || root.clientHeight || 500;
      const dt = warpActiveStep(state.lastFrame,now);
      state.lastFrame = now;
      // Gameplay is advanced before any Canvas work. A failed draw cannot
      // skip the collision checks or grant an automatic arrival.
      if(state.mode==="tube"&&dt>0) updateTube(dt,now);
      ctx.fillStyle = "#02050b";
      ctx.fillRect(0, 0, w, h);
      const cx = w / 2, cy = h / 2;
      // Keep stars as static atmosphere outside the tube; the tube wall itself
      // carries the animated directional cue through circumferential bands below.
      if (state.mode !== "tube" && state.mode !== "result") {
        state.stars.forEach((star) => {
          star.phase += dt * 0.1;
          ctx.fillStyle = "rgba(225,239,255," + (0.35 + Math.sin(star.phase) * 0.15) + ")";
          ctx.fillRect(star.x * w, star.y * h, star.size, star.size);
        });
      }

      if (state.mode === "map") {
        // Sector navigation is rendered in the real X/Y coordinate canvas inside the menu.
        // Keep this full-screen backdrop purely atmospheric so it cannot imply a second,
        // radial or fabricated sector layout behind the actual map.
      } else if (state.mode === "tube" || state.mode === "result") {
        drawTubeTunnel(ctx, w, h, now);
      }

      if (!overlay.hidden) queueBackdropFrame();
      else state.animationRunning = false;
    }

    // ---- Ревизия 31: один упавший кадр не убивает цикл ----------------
    // Раньше исключение в отрисовке обрывало цепочку requestAnimationFrame:
    // экран замирал на первом кадре («42 s · SPEED 1.0×»), и любой следующий
    // варп выглядел зависшим навсегда до перезагрузки страницы.
    function drawBackdrop(now) {
      try {
        drawBackdropFrame(now);
      } catch (error) {
        const message = String((error && error.message) || error);
        state.warpDrawErrors = Number(state.warpDrawErrors || 0) + 1;
        state.warpDrawError = message;
        if (state.warpDrawErrors <= 3) {
          try { console.error("deep-space-warp: кадр варпа упал, цикл продолжается —", message); } catch (e) {}
        }
        state.lastFrame = now;
        // Never advance game time or grant success from the render exception
        // handler. The next frame resumes the same active course.
        if (!overlay.hidden) queueBackdropFrame();
        else state.animationRunning = false;
      }
    }

    // Сторож: если цикл встал, а флаг «анимация запущена» остался true,
    // поднимаем его сами, а не ждём перезагрузки.
    function warpFrameWatchdog() {
      if (overlay.hidden || document.hidden || state.mode !== "tube") return;
      const nowMs = performance.now();
      const last = Number(state.lastFrame || 0);
      if (!state.animationRunning || !last || nowMs - last > 1200) {
        state.animationRunning = false;
        if(backdropFrameId!==null)cancelAnimationFrame(backdropFrameId);
        backdropFrameId=null;
        state.lastFrame = 0;
        state.warpStallGuard = Number(state.warpStallGuard || 0) + 1;
        try { console.warn("deep-space-warp: цикл кадров встал, перезапускаю"); } catch (e) {}
        startBackdropLoop();
      }
    }
    if (typeof window.setInterval === "function") {
      window.setInterval(warpFrameWatchdog, 1000);
    }

    // ==========================================================================
    // БЛОК 12 · ПОЛЁТ, ДВИЖЕНИЕ: скорость, тайминг, ввод
    // метка [block:flightmove] — по ней ищут grep и BCMDeepSpaceWarpBlocks()
    // ==========================================================================
    // Owner 0.17.138: no touch arrows beside the ship during keyboard/pad play.
    function syncWarpTouchControls() {
      const kind = window.BCMInputDevice?.kind ?? (mobileRenderTarget ? "touch" : "pointer");
      if (tubeHelp && state.mode === "tube" && tubeHelp.dataset.input !== kind) {
        tubeHelp.dataset.input = kind;
        tubeHelp.textContent = kind === "pad" ? "Стик или крестовина ← → — движение по кольцу"
          : kind === "touch" ? "Веди пальцем по кольцу или нажимай ◄ ►"
          : "A/D, ← → или перетаскивание мышью — по кольцу";
      }
      const hidden = state.mode !== "tube" || kind !== "touch";
      if (touchControls.hidden !== hidden) touchControls.hidden = hidden;
      if (hidden) state.touch.left = state.touch.right = false;
    }

    function updateTube(dt, now) {
      syncWarpTouchControls();
      // Сглаженный замер кадра. Понижение качества — только по устойчивому
      // ряду медленных кадров: один тяжёлый кадр не должен менять вид.
      state.warpFrameMs = state.warpFrameMs
        ? state.warpFrameMs * 0.94 + dt * 1000 * 0.06
        : dt * 1000;
      state.warpSlowStreak = state.warpFrameMs > 26
        ? Number(state.warpSlowStreak || 0) + 1
        : 0;
      // Направление хода стенки меняется плавно, а не за один кадр.
      state.warpDirMix = warpSpace.warpSpaceDirectionRamp(
        state.warpDirMix, warpSpace.warpSpaceDirectionFor(activeWarpVisualClass(), warpSpaceProfile()), dt);
      // При выключенном переливе mix плавно догоняет цель: переключение
      // A -> B занимает около секунды, а не происходит мгновенно.
      if (!state.warpPaletteFlow) {
        const mixNow = Number(state.warpPaletteMix || 0);
        const mixTarget = Number(state.warpPaletteTarget || 0);
        if (Math.abs(mixTarget - mixNow) > 0.001) {
          state.warpPaletteMix = mixNow + (mixTarget - mixNow) * Math.min(1, dt * 1.6);
        }
      }
      const previousElapsed = state.elapsed;
      const previousAngle = state.playerAngle;
      const previousVelocity=Number(state.steerVelocity)||0;
      state.elapsed = Math.min(WARP_DURATION,previousElapsed+Math.max(0,dt));
      // Ревизия 35: пока идёт миниигра, следующая локация уже готовится.
      warpPrepareNextLocation(state.elapsed);
      const speedBySection = [0.76, 1.24, 0.84, 1.34, 0.68, 1.14];
      const rollRates = [0.42, 0.82, 0.55, 1.12, 0.31, 0.72];
      const boosted = state.elapsed < Number(state.tubeBoostUntil || 0);
      const speed = warpPilotSpeed(state.elapsed, boosted,
        tubeSectionBlend(speedBySection, state.elapsed).value);
      // Give the tube geometry a modestly faster sense of forward movement,
      // while keeping its established material shimmer tempo independent.
      state.tubeTravel += dt * speed * 1.48;
      state.tubeShimmerTime = Number(state.tubeShimmerTime || 0) + dt * Math.min(12, speed);
      state.tubeRoll = Number(state.tubeRoll || 0) + dt * tubeSectionBlend(rollRates, state.elapsed).value * 0.72 * (state.tubeRollDirection || 1);
      const routeProgress = warpObstacleProgress(state.elapsed);

      let padX = 0;
      try {
        const pads = navigator.getGamepads ? navigator.getGamepads() : [];
        const gp = pads && [...pads].find((p) => p && p.connected);
        if (gp) {
          const axes = gp.axes || [];
          const button = (n) => !!(gp.buttons && gp.buttons[n] && gp.buttons[n].pressed);
          const leftStickX = Number(axes[0] || 0);
           const alternateStickX = Number(axes[2] || 0);
           const axis = Math.abs(leftStickX) > 0.18 ? leftStickX : alternateStickX;
           padX = Math.abs(axis) > 0.18 ? axis : 0;
          padX += (button(15) ? 1 : 0) - (button(14) ? 1 : 0);
        }
      } catch (e) {}

      // Left/right is the only steering axis and always changes the same angle.
      // Adding up/down into X/Y made "up" continue a right turn after the ship
      // left the bottom of the circle.
      let steer = Math.max(-1, Math.min(1,
        ((state.keys.ArrowRight || state.keys.KeyD || state.touch.right ? 1 : 0) -
         (state.keys.ArrowLeft || state.keys.KeyA || state.touch.left ? 1 : 0)) + padX + (state.tilt.enabled ? state.tilt.value * 0.9 : 0)));
      if(Math.abs(steer)>.025)state.pointerTarget=null;
      else if(Number.isFinite(state.pointerTarget)){
        const error=angleDifference(state.pointerTarget,previousAngle);
        if(Math.abs(error)<.012&&Math.abs(previousVelocity)<.035)state.pointerTarget=null;
        else steer=Math.max(-1,Math.min(1,-error*3));
      }
      const steerDuration=state.elapsed-previousElapsed;
      const next=warpSteerStep(previousAngle,previousVelocity,steer,steerDuration);
      state.playerAngle=next.angle;
      state.steerVelocity=next.velocity;
      const angleAt=t=>warpSteerStep(previousAngle,previousVelocity,steer,
        Math.max(0,Math.min(steerDuration,t-previousElapsed))).angle;
      const bankTarget = state.steerVelocity / 2.2 * 0.42;
      state.steerBank = Number(state.steerBank || 0) + (bankTarget - Number(state.steerBank || 0)) * Math.min(1, dt * 10);
      const playerAngle = state.playerAngle;

      for (const layer of state.layers) {
        const outcome=advanceWarpLayer(layer,previousElapsed,state.elapsed,previousAngle,playerAngle,angleAt);
        if(!outcome)continue;
        let hit=outcome.hit;
        if(outcome.collected){
          state.warpPickups += 1;
          state.tubeBoostUntil = state.elapsed + (layer.type === "launcher" ? 4.2 : 3.5);
          state.shields = Math.min(100, state.shields + (layer.type === "launcher" ? 4 : 8));
        }

        // QA only (browser probes cannot steer): ?bcm_qa_warp_nodamage=1 lets a jump finish.
        if (hit && qaNoDamage()) hit = false;
        if (hit) {
          state.shields = Math.max(0, state.shields - 25);
          state.warpCombo=0;
          // Each obstacle is resolved exactly once; repeated hits progressively
          // damage a different compartment and can open an external breach.
          state.warpCollisionCount = Math.min(99, Number(state.warpCollisionCount || 0) + 1);
          const damage = Math.min(24, 4 + state.warpCollisionCount * 1.6);
          const compartmentId = ((state.warpCollisionCount - 1) % 3) + 1;
          const repair = window.BCMHullRepairState;
          if (repair && typeof repair.triggerExternalImpact === "function") {
            repair.triggerExternalImpact(compartmentId, damage);
          }
          tubeShield.style.width = state.shields + "%";
          tubeMeta.textContent = "SHIELDS " + state.shields + "% · HULL HITS " + state.warpCollisionCount;
          if (state.shields <= 0) {
            finishTube(false);
            return;
          }
        } else if (layer.type !== "boost" && layer.type !== "launcher") {
          state.warpCleanPasses += 1;
          state.warpCombo=(state.warpCombo||0)+1;
          state.warpBestCombo=Math.max(state.warpBestCombo||0,state.warpCombo);
        }
      }

      if (state.elapsed >= WARP_DURATION && state.layers.every(layer=>layer.resolved)) finishTube(state.shields > 0);
      const nextLayer=state.layers.find(layer=>!layer.resolved);
      const labels={gate:"GATE",splitGate:"SPLIT",iris:"IRIS",sweeper:"SWEEP",spikes:"SPIKES",driftSpikes:"DRIFT",boost:"BOOST",launcher:"LAUNCH"};
      tubeMeta.textContent = Math.ceil(Math.max(0, WARP_DURATION - state.elapsed)) + "s · " +
        "SPEED " + speed.toFixed(1) + "× · " +
        "PASS " + state.warpCleanPasses + " · BONUS " + state.warpPickups +
        " · ×" + (state.warpCombo||0) + " · " +
        Math.round(playerAngle * 180 / Math.PI) + "°" +
        (nextLayer?" · "+labels[nextLayer.type]+" "+Math.max(0,nextLayer.at-state.elapsed).toFixed(1)+"s":"") +
        (warpRouteLabel() ? " · КУРС → " + warpRouteLabel() : "") +
        (state.warpDrawError ? " · ⚠ " + String(state.warpDrawError).slice(0, 48) : "");
      tubeShield.style.width = state.shields + "%";
    }

    function hideMapBrowse() {
      mapBrowse = false;
      overlay.classList.remove("is-map-only");
      overlay.hidden = true;
      root.classList.remove("bcm-warp-open");
      launchButton.classList.remove("is-active");
      const heading = overlay.querySelector(".bcm-warp-heading");
      if (heading) heading.textContent = "WARP NAVIGATION";
    }

    function enterSectorFromMap(sector) {
      hideMapBrowse();
      state.target = sector;
      if (isOniCssDestination(sector)) returnToOniCss();
      else if (loreSectorFor(sector)) arriveAtLoreSector(sector);
      else if (planetLandmarkFor(sector)) arriveAtPlanetSector(sector);
      else enterOpenSector(sector);
    }

    window.BCMDeepSpaceWarpShowMap = function () {
      if (root.classList.contains("bcm-warp-maze-active")) return false;
      if (state.mode === "tube" || state.mode === "maze") return false;
      mapBrowse = true;
      state.nav = readNavigation();
      state.target = null;
      overlay.classList.add("is-map-only");
      const heading = overlay.querySelector(".bcm-warp-heading");
      if (heading) heading.textContent = "КАРТА СЕКТОРОВ";
      mapView.hidden = false;
      tubeView.hidden = true;
      tubeResult.hidden = true;
      touchControls.hidden = true;
      overlay.hidden = false;
      overlay.style.pointerEvents = "auto";
      root.classList.add("bcm-warp-open");
      resetMapScroll();
      renderGalaxyMap();
      return true;
    };

    window.BCMDeepSpaceWarpToggle = function () {
      if (state.mode === "closed") {
        openMap();
      } else if (state.mode === "maze" &&
          !state.ringPlatformer && !state.ringTransitionActive && !state.hullOpen) {
        // Ревизия 33: не требуем живого handle лабиринта — иначе при старой
        // ссылке кнопка перехода «ничего не делает».
        returnToWarpMap();
      }
    };

    window.BCMDeepSpaceWarpState = () => ({
      mode: String(state.mode || ""),
      overlayHidden: !!overlay.hidden,
      mazeActive: !!(state.maze && state.maze.active),
      mazeHandle: state.maze ? "alive" : "empty",
      moduleCreated: !!asteroidMazeLocation,
      frameHook: window.BCMDeepSpaceWarpFrame ? "set" : "empty",
      ringApproachArmed: !!state.ringApproachArmed,
      ringEntryFailed: !!state.ringEntryFailed,
      ringPlatformer: !!state.ringPlatformer,
      ringTransitionActive: !!state.ringTransitionActive,
      place: state.place ? String(state.place.id) : "",
      navCurrent: state.nav && state.nav.current ? String(state.nav.current.id) : "",
      target: state.target ? String(state.target.id) : "",
      tubeSeeded: !!state.tubeBackdropSeed,
      drawError: String(state.warpDrawError || "")
    });
    // Read-only runtime diagnostics for the standalone course acceptance gate.
    window.BCMDeepSpaceWarpCourseStats = () => ({
      mode: state.mode, elapsed: Number(state.elapsed || 0), success: !!state.tubeSucceeded,
      drawError: String(state.warpDrawError || ""),
      layers: (state.layers || []).map(layer => ({ at: layer.at, type: layer.type, resolved: !!layer.resolved }))
    });
    window.BCMDeepSpaceWarpLastError = () => ({
      draw: String(state.warpDrawError || ""),
      drawCount: Number(state.warpDrawErrors || 0),
      ship: String(state.warpShipError || ""),
      stallGuard: Number(state.warpStallGuard || 0),
      shape: String(state.warpDrawError || ""),
      shapeFaults: Number(state.warpShapeFaults || 0),
      shapeStack: String(state.warpShapeStack || ""),
      mode: String(state.mode || ""),
      route: warpRouteLabel()
    });
    // Хук для проверки фильтра форм на любом 2D-контексте.
    window.BCMDeepSpaceWarpShapeGuard = (context) => warpGuardShapes(context);
    // Топливо моста: чтение, установка, заправка.
    window.BCMDeepSpaceWarpFuel = () => ({
      fuel: warpFuelNow(),
      max: WARP_FUEL.max,
      lastSpent: Number(state.warpFuelSpent || 0),
      costTo: state.target ? warpFuelCost(state.target) : null,
      canLaunch: state.target ? warpFuelEnough(state.target) : warpFuelNow() >= WARP_FUEL.minLaunch
    });
    window.BCMDeepSpaceWarpSetFuel = (value) => {
      const amount = Number(value);
      state.fuel = isFinite(amount) ? Math.max(0, Math.min(WARP_FUEL.max, Math.round(amount))) : warpFuelNow();
      if (state.mode === "map") refreshLaunch(state.target);
      return state.fuel;
    };
    window.BCMDeepSpaceWarpRefuel = (amount) => warpRefuel(amount);
    // Готовность следующей локации: видно, что варп — это загрузка.
    window.BCMDeepSpaceWarpLoading = () => {
      const loading = state.warpLoading;
      if (!loading) return { active: false, ready: false, target: "" };
      return {
        active: state.mode === "tube",
        ready: !!loading.ready,
        mode: String(loading.mode || ""),
        target: String(loading.target || ""),
        elapsed: Number(loading.elapsed || 0),
        preparedAt: Number(loading.at || 0),
        error: String(loading.error || "")
      };
    };
    window.BCMDeepSpaceWarpShipPoint = () => (state.warpShipPoint ? {
      x: Number(state.warpShipPoint.x), y: Number(state.warpShipPoint.y),
      size: Number(state.warpShipPoint.size),
      angle: Number(state.warpShipPoint.angle), depth: Number(state.warpShipPoint.depth),
      drawn: !!state.warpShipPoint.drawn
    } : null);
    // Ручной прилёт по выбранной цели: если переход «дошёл», но не переехал.
    window.BCMDeepSpaceWarpForceArrival = function (sector) {
      if (sector) setWarpDestination(sector);
      // маршрут снимаем ДО прилёта: возврат домой очищает цель
      const route = warpRouteLabel();
      state.mode = "result";
      state.tubeSucceeded=true;
      confirmTubeArrival();
      return { mode: String(state.mode || ""), route: route };
    };
    window.BCMDeepSpaceWarpEnterAsteroid = function () {
      if (state.ringPlatformer || state.ringTransitionActive || state.hullOpen) return false;
      if (state.mode === "maze" && state.maze && state.maze.active) return true;
      enterAsteroidMaze();
      return !!(state.mode === "maze" && state.maze && state.maze.active);
    };

    // Standalone QA can place the ship in the exit cell, but normal maze
    // physics must still detect the beacon and open the actual Ring transition.
    if (window.location?.hostname === "127.0.0.1" &&
        new URLSearchParams(window.location.search).get("bcm_qa_ring_boss") === "1") {
      window.BCMDeepSpaceWarpQAApproachRing = function () {
        const maze = state.maze;
        const engine = api();
        const ship = engine?.getRuntime?.()?.ship;
        if (state.mode !== "maze" || !maze?.active || !maze.beacon || !maze.lastPosition ||
            !ship || !state.ringApproachArmed || state.ringPlatformer || state.ringTransitionActive || state.hullOpen) return null;
        const destination = maze.beacon.getWorldPosition(ship.position.clone());
        if (!engine.teleport(destination, ship.quaternion)) return null;
        // This is a fixture relocation, not a flight across the intervening rock
        // plugs. Start the next swept collision segment at the actual new position.
        maze.lastPosition.copy(ship.position);
        return { distance: ship.position.distanceTo(destination), armed: state.ringApproachArmed };
      };
    }

    function enableWarpTilt(recalibrate) {
      const orientation = window.DeviceOrientationEvent;
      if (!orientation) return;

      const begin = () => {
        if (!state.tilt.bound) {
          window.addEventListener("deviceorientation", (event) => {
            if (typeof event.gamma !== "number" || typeof event.beta !== "number") return;
            state.tilt.available = true;
            let horizontal = event.gamma;
            const angleRaw = screen.orientation && typeof screen.orientation.angle === "number"
              ? screen.orientation.angle
              : (typeof window.orientation === "number" ? window.orientation : 0);
            const angle = ((angleRaw % 360) + 360) % 360;
            if (angle === 90) horizontal = -event.beta;
            else if (angle === 270) horizontal = event.beta;
            else if (angle === 180) horizontal = -event.gamma;

            if (!state.tilt.filterReady) {
              state.tilt.filtered = horizontal;
              state.tilt.filterReady = true;
            } else {
              state.tilt.filtered += (horizontal - state.tilt.filtered) * 0.22;
            }

            if (state.tilt.calibrating) {
              state.tilt.sum += state.tilt.filtered;
              state.tilt.samples += 1;
              if (state.tilt.samples >= 10) {
                state.tilt.neutral = state.tilt.sum / state.tilt.samples;
                state.tilt.calibrating = false;
                state.tilt.enabled = true;
                state.tilt.value = 0;
                tiltButton?.classList.add("active");
              }
              return;
            }
            if (!state.tilt.enabled) return;
            const delta = state.tilt.filtered - state.tilt.neutral;
            const dead = 2.5;
            state.tilt.value = Math.abs(delta) <= dead
              ? 0
              : Math.max(-1, Math.min(1, (delta - Math.sign(delta) * dead) / 16));
          }, true);
          state.tilt.bound = true;
        }

        state.tilt.permissionGranted = true;
        if (recalibrate || !state.tilt.enabled) {
          state.tilt.calibrating = true;
          state.tilt.samples = 0;
          state.tilt.sum = 0;
          state.tilt.value = 0;
          state.tilt.enabled = false;
          tiltButton?.classList.add("active");
        }
      };

      if (typeof orientation.requestPermission === "function" && !state.tilt.permissionGranted) {
        orientation.requestPermission().then((permission) => {
          if (permission === "granted") begin();
          else {
            state.tilt.enabled = false;
            tiltButton?.classList.remove("active");
          }
        }).catch(() => {
          state.tilt.enabled = false;
          tiltButton?.classList.remove("active");
        });
      } else {
        begin();
      }
    }

    function bindWarpInput() {
      overlay.addEventListener("pointerdown", (event) => {
        if (state.mode !== "tube") return;
        if (event.target.closest(".bcm-warp-touch-controls,button,input,label")) return;
        state.pointerDown = true;
        state.pointerTarget=state.playerAngle;
        state.pointerX = event.clientX;
        state.pointerY = event.clientY;
        if (overlay.setPointerCapture) {
          try { overlay.setPointerCapture(event.pointerId); } catch (e) {}
        }
      });
      overlay.addEventListener("pointermove", (event) => {
        if (!state.pointerDown || state.mode !== "tube") return;
        const rect = backdrop.getBoundingClientRect();
        const dx = event.clientX - state.pointerX;
        const target=(Number.isFinite(state.pointerTarget)?state.pointerTarget:state.playerAngle)-
          dx / Math.max(1, rect.width) * Math.PI * 1.25;
        state.pointerTarget=Math.atan2(Math.sin(target),Math.cos(target));
        state.pointerX = event.clientX;
        state.pointerY = event.clientY;
      });
      overlay.addEventListener("pointerup", () => { state.pointerDown = false; });
      overlay.addEventListener("pointercancel", () => { state.pointerDown = false; });

      document.addEventListener("keydown", (event) => {
        if (overlay.hidden||overlay.inert) return;
        if (state.mode === "map") {
          const typing = document.activeElement && /^(INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName || "");
          const step = MAP_KEY_STEPS[event.code];
          // Arrows and WASD pick the sector lying that way, as the gamepad stick does; Tab walks the buttons.
          if (step && !event.ctrlKey && !event.altKey && !event.metaKey && !(typing && event.code.startsWith("Key"))) {
            event.preventDefault(); event.stopImmediatePropagation();
            padStepTarget(step[0], step[1]);
            return;
          }
          if (event.code === "Enter" || event.code === "Space") {
            const active = document.activeElement;
            if (active && active.closest && active.closest("[data-warp-manual]") && event.code === "Enter") return;
            if (event.repeat) { event.preventDefault(); event.stopImmediatePropagation(); return; }
            if (launchFromKey(active)) { event.preventDefault(); event.stopImmediatePropagation(); return; }
            if (active && active.matches && active.matches("button:not([disabled])")) {
              event.preventDefault(); event.stopImmediatePropagation();
              active.click();
              return;
            }
          }
        }
        if (event.code === "Escape" || event.code === "Backspace") {
          if (state.mode !== "map") return;
          event.preventDefault(); event.stopImmediatePropagation();
          closeOverlay(true);
          return;
        }
        if (state.mode === "tube") {
          const allowed = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "KeyA", "KeyD", "KeyW", "KeyS"];
          if (allowed.indexOf(event.code) >= 0) {
            state.keys[event.code] = true;
            event.preventDefault(); event.stopImmediatePropagation();
          }
        }
      }, true);
      document.addEventListener("keyup", (event) => {
        if (overlay.hidden) return;
        state.keys[event.code] = false;
        if (state.mode === "tube") event.stopImmediatePropagation();
      }, true);
      document.querySelectorAll("[data-warp-control]").forEach((button) => {
        const direction = button.dataset.warpControl;
        const down = (event) => {
          event.preventDefault();
          if (state.mode !== "tube") return;
          if (direction === "tilt") { enableWarpTilt(true); return; }
          state.touch[direction] = true;
        };
        const up = (event) => {
          event.preventDefault();
          state.touch[direction] = false;
        };
        button.addEventListener("pointerdown", down);
        button.addEventListener("pointerup", up);
        button.addEventListener("pointercancel", up);
        button.addEventListener("lostpointercapture", up);
      });
    }

    launchButton.addEventListener("click", openMap);
    closeButton.addEventListener("click", () => {
      if (mapBrowse) hideMapBrowse();
      else closeOverlay(true);
    });
    cancelButton.addEventListener("click", () => closeOverlay(true));
    function startTubeSafely() {
      try {
        showTube();
      } catch (error) {
        try { console.error("deep-space-warp: запуск варпа упал —", String((error && error.message) || error)); } catch (e) {}
        try { closeOverlay(true); } catch (e) {}
        state.mode = "closed";
        state.animationRunning = false;
        const status = root.querySelector(".bcm-mini-sim-status");
        if (status) status.textContent = "WARP · LAUNCH FAILED · BACK TO START";
      }
    }
    startButton.addEventListener("click", startTubeSafely);
    // The start says in words what it waits for.
    const nameStart = () => {
      const en = window.BCMDialogue?.language === "en", text = !startButton.disabled ? (en ? "START WARP" : "СТАРТ") : state.target ? (en ? "NOT ENOUGH CHARGE" : "НЕ ХВАТАЕТ ЗАРЯДА") : (en ? "CHOOSE A SECTOR" : "ВЫБЕРИ СЕКТОР НА КАРТЕ");
      if (startButton.textContent !== text) startButton.textContent = text;
    };
    if (typeof MutationObserver === "function" && startButton.nodeType) new MutationObserver(nameStart).observe(startButton, { attributes: true, attributeFilter: ["disabled"] });
    if (typeof MutationObserver === "function" && selectedElement.nodeType) new MutationObserver(nameStart).observe(selectedElement, { childList: true, characterData: true, subtree: true });
    nameStart();
    tubeRetry.addEventListener("click", startTubeSafely);
    tubeAbort.addEventListener("click", () => closeOverlay(true));
    exitButton.addEventListener("click", returnToWarpMap);
    manualForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const x = Number(manualForm.elements.x.value);
      const y = Number(manualForm.elements.y.value);
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      const target = {
        id: "manual-test-" + x + "-" + y,
        name: (state.nav.live ? "LOCAL TEST COORDINATE" : "TEST SECTOR") + " [" + x + ", " + y + "]",
        x, y, raw: null
      };
      if (!state.nav.targets.some((sector) => sector.id === target.id)) {
        state.nav.targets.push(target);
        listSectorTargets();
        renderSectorGrid();
      }
      selectTarget(target);
    });
    bindWarpInput();
    window.addEventListener("resize", () => {
      if (!overlay.hidden) {
        resizeBackdrop();
        if (state.mode === "map") renderGalaxyMap();
      }
    });

    // In the asteroid maze, keep the main game's requestAnimationFrame loop and WebGL context.
    // The hook is installed only while the maze is active, avoiding idle per-frame work.
    window.BCMDeepSpaceWarpFrame = null;
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", bootWarpModule, { once: true });
  } else {
    bootWarpModule();
  }
})();
