(() => {
  "use strict";

  const config = window.BCMFirstPlanetConfig || {};
  let bundlePromise = null;

  function loadBundle() {
    if (window.BCMFirstPlanet && typeof window.BCMFirstPlanet.mount === "function") {
      return Promise.resolve(window.BCMFirstPlanet);
    }
    if (bundlePromise) return bundlePromise;

    if (config.styleUrl && !document.querySelector("link[data-bcm-first-planet-style]")) {
      const link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = config.styleUrl;
      link.dataset.bcmFirstPlanetStyle = "1";
      document.head.appendChild(link);
    }

    bundlePromise = new Promise((resolve, reject) => {
      if (!config.bundleUrl) {
        reject(new Error("Не задан URL сборки First Planet"));
        return;
      }
      window.process = window.process || { env: { NODE_ENV: "production" } };
      const script = document.createElement("script");
      script.src = config.bundleUrl;
      script.async = true;
      script.onload = () => {
        const raw = window.BCMFirstPlanet;
        const api = raw && typeof raw.mount === "function"
          ? raw
          : raw && raw.default && typeof raw.default.mount === "function"
            ? raw.default
            : null;
        if (api) {
          window.BCMFirstPlanet = api;
          resolve(api);
        } else {
          reject(new Error("Сборка не создала BCMFirstPlanet.mount"));
        }
      };
      script.onerror = () => reject(new Error("Не найдена wp-dist/first-planet.js"));
      document.head.appendChild(script);
    });

    bundlePromise = bundlePromise.catch(error => { bundlePromise = null; throw error; });
    return bundlePromise;
  }

  function attach(root) {
    const host = root.parentElement && root.parentElement.querySelector(".bcm-first-planet-host");
    if (!host) return;
    const mount = host.querySelector(".bcm-first-planet-root");
    const status = host.querySelector(".bcm-first-planet-load-status");
    if (!mount || !status) return;

    let preparePromise = null;
    let mounted = false;
    let planetContext = null;
    let preparedKey = null;
    // A cached surface renderer is bound to the effective party and incoming
    // hull, not just its terrain seed. Compare the same data that mount reads.
    function surfaceContext(context) {
      if (!context || typeof context !== "object") return context;
      if (context.entryMode !== "tower" || !Array.isArray(context.crew) || !context.crew.length) return context;
      const players = context.crew.slice(0, context.mode === "multi" ? 2 : 1).map((member, index) => ({
        ...context.players?.[index], ...member,
        id: member.id || member.mint,
        name: member.name || member.displayName || member.crewName,
        species: member.species || member.spec
      }));
      return { ...context, players };
    }
    const contextKey = c => JSON.stringify([
      c?.planet, c?.seed, c?.sessionId, c?.sessionSeed, c?.planetSeed, c?.raceSeed, c?.mode,
      c?.entryMode, c?.startMode, c?.sector?.x, c?.sector?.y,
      c?.arrivalShip?.id, c?.arrivalShip?.file, c?.arrivalShip?.name, c?.arrivalShip?.length, c?.arrivalShip?.nose,
      c?.arrivalShip?.parkedFile, c?.arrivalShip?.flightFile,
      (Array.isArray(c?.players) ? c.players : []).map(p => [p?.id, p?.mint, p?.name, p?.image, p?.species, p?.spec])
    ]);

    function prepare(context) {
      const nextContext = surfaceContext(context);
      const key = contextKey(nextContext);
      if (preparePromise) {
        if (key === preparedKey) return preparePromise;
        const pending = preparePromise;
        return pending.then(() => {
          if (preparePromise && preparePromise !== pending) return prepare(context);
          if (mounted) { window.BCMFirstPlanet?.unmount(mount); mounted = false; }
          preparePromise = null;
          return prepare(context);
        }).catch(error => { status.hidden = false; status.textContent = String(error?.message || error); return false; });
      }
      if (nextContext && typeof nextContext === "object") planetContext = nextContext;
      preparedKey = key;
      const live = !(context && context.preload === true);
      host.hidden = false;
      host.classList.add("is-preloading");
      status.hidden = true;
      preparePromise = loadBundle().then(async (api) => {
        if (!mounted) {
          try {
            await api.mount(mount, Object.assign({}, planetContext || {}, { audioUrl: config.audioUrl || "", raceAudioUrl: config.raceAudioUrl || "", supaflexAudioUrl: config.supaflexAudioUrl || "", trainingTracks: config.trainingTracks || [], live: live }));
            mounted = true;
          } catch (error) {
            try { api.unmount(mount); } catch (ignore) { /* already torn down */ }
            throw error;
          }
        }
        if (live && typeof api.setLive === "function") api.setLive(mount, true);
        status.hidden = true;
        return true;
      }).catch((error) => {
        preparePromise = null;
        mounted = false;
        status.hidden = false;
        status.textContent = "First Planet не собрана: " + (error && error.message ? error.message : "ошибка загрузки");
        return false;
      });
      return preparePromise;
    }

    // Only a committed, live arrival is a visit. A finished mountain route is
    // a milestone distinct from completing quests on the surface.
    function recordPlanetArrival(detail, fromTower) {
      const phases = window.BCMPlanetPhases;
      const id = phases?.idFor(detail?.planet);
      if (!id || id === "sirius") return;
      phases.visit(id);
      if (!fromTower || id === "orbis" || detail.entryMode !== "tower" || detail.preload === true) return;
      const count = detail.mode === "multi" ? 2 : detail.mode === "single" ? 1 : 0;
      if (!count || !Array.isArray(detail.players) || detail.players.length !== count ||
          !detail.players.every((p, i) => p?.player === i + 1 && p.finished === true) ||
          !Number.isInteger(detail.seed) || detail.seed < 0 || detail.seed > 0xffffffff) return;
      phases.signal(id, "tower-route-completed", "tower:" + detail.seed);
    }

    // Tower DOM is a host anchor only; do not start Tower gameplay.
    window.BCMEnterPlanetDirect = async (context, commitArrival) => {
      if (context?.planet !== "orbis" || context.entryMode !== "atmosphere" ||
          !context.arrivalShip || typeof commitArrival !== "function" || mounted || preparePromise) return false;
      const session = window.BCMMiniSimSession;
      const previousLocation = session?.currentLocation;
      const ok = await prepare({ ...context, preload: true });
      const api = window.BCMFirstPlanet;
      let committed = false;
      try { committed = ok && commitArrival() === true; } catch (e) { /* preserve the prior flight if handoff rejected */ }
      if (!committed) {
        if (mounted) { try { api?.unmount(mount); } catch (e) {} }
        mounted = false;
        preparePromise = null;
        host.hidden = true;
        host.classList.remove("is-preloading");
        if (session) session.currentLocation = previousLocation;
        return false;
      }
      api?.setLive?.(mount, true);
      root.hidden = true;
      host.classList.remove("is-preloading");
      host.hidden = false;
      if (session) session.currentLocation = "first-planet";
      recordPlanetArrival(context, false);
      document.querySelectorAll(".bcm-mini-sim").forEach(element => { element.style.pointerEvents = "none"; });
      return true;
    };

    // Tower clears its entry video before planet-ready. Keep this silent cover
    // independent of that decoder and never gate control on media events.
    let landingFilm = null;
    function stopLandingFilm() {
      if (!landingFilm) return;
      const film = landingFilm;
      landingFilm = null;
      film.onerror = null;
      film.pause();
      film.removeAttribute("src");
      film.load();
      film.remove();
    }

    function prepareLandingFilm(detail) {
      if (detail.entryMode !== "tower" || !detail.players?.length) return;
      const warm = detail.preload === true;
      if (!warm && !detail.players.every(player => player.finished)) return;
      const cover = root.querySelector(".bcm-tower-transition");
      const url = window.BCMPlanetLanding?.clipFor?.(window.BCMTowerConfig || {}, detail.planet);
      if (!cover || !url) return;
      // A warm island can be ready in 350 ms. Decode the first frame offscreen
      // during the descent, but only show it once the last pilot has landed.
      if (landingFilm?.getAttribute("src") !== url) {
        stopLandingFilm();
        const film = document.createElement("video");
        landingFilm = film;
        film.className = "bcm-landing-film";
        film.style.cssText = "position:absolute;inset:0;pointer-events:none";
        film.muted = true;
        film.playsInline = true;
        film.loop = true;
        film.preload = "auto";
        film.onerror = () => { if (landingFilm === film) stopLandingFilm(); };
        film.src = url;
      }
      if (warm) return;
      const film = landingFilm;
      cover.prepend(film);
      film.play().catch(() => { if (landingFilm === film) stopLandingFilm(); });
    }

    root.addEventListener("bcm:tower:planet-preload", (event) => {
      const detail = event.detail || {};
      if (detail.assetsOnly) {
        loadBundle().catch(() => { /* A failed warmup is retried at landing. */ });
        return;
      }
      prepare(detail);
      prepareLandingFilm(detail);
    });

    root.addEventListener("bcm:tower:planet-ready", async (event) => {
      const detail = event.detail || {};
      const ok = await prepare(detail);
      stopLandingFilm();
      if (!ok) {
        host.hidden = true;
        host.classList.remove("is-preloading");
        // Tower kept its landing cover up for the load; take it down to show the error.
        const cover = root.querySelector(".bcm-tower-transition");
        if (cover) cover.hidden = true;
        const towerStatus = root.querySelector(".bcm-tower-status");
        if (towerStatus) towerStatus.textContent = status.textContent;
        const restart = root.querySelector(".bcm-tower-restart");
        if (restart) restart.hidden = false;
        window.BCMTowerAPI?.planetLoadFailed?.();
        return;
      }
      if (window.BCMFirstPlanet && typeof window.BCMFirstPlanet.setLive === "function") {
        window.BCMFirstPlanet.setLive(mount, true);
      }
      root.hidden = true;
      host.classList.remove("is-preloading");
      host.hidden = false;
      if (window.BCMMiniSimSession) window.BCMMiniSimSession.currentLocation = "first-planet";
      recordPlanetArrival(detail, true);
      document.querySelectorAll(".bcm-mini-sim").forEach((element) => {
        element.style.pointerEvents = "none";
      });
    });

    // A Tower entrance on First Planet is a local location transfer, not a new game/session.
    const enterTowerFromPlanet = async (event) => {
      const detail = event?.detail || planetContext || {};
      const api = await loadBundle().catch(() => null);
      if (!api || !mounted) return;
      try {
        api.unmount(mount);
      } catch (error) {
        status.hidden = false;
        status.textContent = "Не удалось закрыть First Planet: " + (error?.message || "ошибка");
        return;
      }
      mounted = false;
      preparePromise = null;
      host.classList.remove("is-preloading");
      host.hidden = true;
      root.hidden = false;
      root.style.pointerEvents = "";
      if (window.BCMMiniSimSession) window.BCMMiniSimSession.currentLocation = "tower-ascent";
      const towerApi = window.BCMTowerAPI;
      let ok = false;
      try {
        ok = !!(towerApi && typeof towerApi.beginAscent === "function" &&
          towerApi.beginAscent({
            seed: Number(detail.seed ?? planetContext?.seed ?? window.BCMWorldMission?.towerSeed),
            mode: detail.mode || planetContext?.mode || window.BCMWorldMission?.towerMode || "single"
          }));
      } catch (error) { /* restore the planet when Tower cannot start */ }
      if (!ok) {
        root.hidden = true;
        host.hidden = false;
        status.hidden = false;
        status.textContent = "Не удалось открыть тот же seed Tower. Планета остаётся доступной.";
        const restored = await prepare(planetContext || detail);
        if (restored) {
          host.hidden = false;
          host.classList.remove("is-preloading");
          window.BCMFirstPlanet?.setLive?.(mount, true);
          if (window.BCMMiniSimSession) window.BCMMiniSimSession.currentLocation = "first-planet";
        }
      }
    };

    window.addEventListener("bcm:planet:tower-enter", enterTowerFromPlanet);

    window.addEventListener("bcm:planet:space-return", (event) => {
      if (!mounted || host.hidden) return;
      const arrivalShip = planetContext?.entryMode === "atmosphere" ? planetContext.arrivalShip : undefined;
      const reported = event.detail?.arrivalShip;
      if (arrivalShip && reported && (reported.id !== arrivalShip.id || reported.file !== arrivalShip.file)) {
        status.hidden = false;
        status.textContent = "Корабль возвращения не совпадает с кораблём прибытия.";
        return;
      }
      root.dispatchEvent(new CustomEvent("bcm:tower:space-return", { detail: { from: "planet", arrivalShip } }));
    });
    let returning = false;
    root.addEventListener("bcm:tower:space-return", (event) => {
      if (returning) return;
      const session = window.BCMMiniSimSession;
      const previousLocation = session?.currentLocation;
      if (session) session.currentLocation = "space-labyrinth";
      const saved = typeof window.BCMPrepareMiniSimReturn === "function"
        ? window.BCMPrepareMiniSimReturn(event.detail?.arrivalShip)
        : false;
      if (!saved) {
        if (session) session.currentLocation = previousLocation;
        status.hidden = false;
        status.textContent = "Не удалось сохранить корабль для возвращения. Повтори переход.";
        return;
      }
      // Queue O1: after an atmosphere landing the space scene is only asleep. Close the planet and wake it in place.
      const sleep = window.BCMSpaceFlightSleep;
      const arrivalShip = event.detail?.arrivalShip;
      if (event.detail?.from === "planet" && mounted && sleep?.canResume?.(arrivalShip)) {
        try {
          window.BCMFirstPlanet?.unmount(mount);
          mounted = false;
          preparePromise = null;
          if (sleep.resume(arrivalShip)) {
            host.hidden = true;
            host.classList.remove("is-preloading");
            document.querySelectorAll(".bcm-mini-sim").forEach(element => { element.style.pointerEvents = ""; });
            return;
          }
        } catch (error) { /* the saved return below still brings the ship back */ }
      }
      returning = true;
      // The original Mini-Sim WebGL scene was intentionally released at Tower entry.
      // Rebuild it from the compact saved session snapshot instead of keeping two renderers alive.
      window.location.reload();
    });
  }

  function boot() {
    document.querySelectorAll(".bcm-tower").forEach(attach);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
})();
