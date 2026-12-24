/* Настоящий прогон варпа в фейковом DOM: меню → цель → туннель → кадры.
 *
 * Зачем отдельный файл: текстовые сверки и `node --check` не ловят заморозку
 * цикла кадров. Здесь requestAnimationFrame, performance.now и setTimeout
 * под нашим контролем, поэтому можно прогнать 42 секунды полёта за секунду
 * реального времени и увидеть, идёт ли время варпа и живёт ли цикл.
 *
 * `faulty` подкладывает падающий 2D-контекст: так проверяется сторож кадра
 * (ревизия 31) — упавший кадр не должен замораживать полёт.
 */
import { readFileSync } from "node:fs";
import vm from "node:vm";

export function createHarness(options = {}) {
  const faulty = options.faulty || null;      // { op: "fillRect", every: 5 }
  const faultSwitch = { on: !!(faulty && faulty.fromStart) };
  const faultSpec = faulty || { op: null, every: 1 };  // включается setFaults(true)
  const code = readFileSync(new URL(options.file || "../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");
  const bridge = readFileSync(new URL("../mini-sim/assets/js/warp-bridge.js", import.meta.url), "utf8");

  let clock = 0;
  const timers = [];
  const frames = [];
  const seen = { exceptions: [], drawFaults: 0, ops: [] };

  function makeCtx() {
    const grad = () => ({ addColorStop() {} });
    const target = {};
    return new Proxy(target, {
      get(t, key, ...rest) {
        if (key === "createLinearGradient" || key === "createRadialGradient") {
          if (options.record !== false) seen.ops.push([String(key), []]);
          return grad;
        }
        if (key === "canvas") return { width: 800, height: 500 };
        if (key === "measureText") return () => ({ width: 10 });
        if (key === "getImageData") return () => ({ data: new Uint8ClampedArray(4) });
        if (key === "createPattern") return () => ({});
        if (typeof key === "symbol") return undefined;
        if (key in t) return t[key];
        return (...args) => {
          // Браузерный CanvasRenderingContext2D бросает TypeError на
          // нечисловых аргументах (arc/fillRect с NaN). Фейковый контекст без
          // этой проверки «прощает» NaN, и баг видно только на живом сайте —
          // ровно так и пропал корабль. Поэтому проверяем каждый аргумент.
          if (options.strict) {
            for (const arg of args) {
              if (typeof arg === "number" && !Number.isFinite(arg)) {
                const err = new Error("нечисловой аргумент ctx." + String(key) + "(): " +
                  args.map((a) => typeof a === "number" ? String(a) : typeof a).join(", "));
                err.nonFinite = { op: String(key), args };
                throw err;
              }
            }
          }
          if (options.record !== false) {
            seen.ops.push([key, args.slice(0, 6)]);
            // Trim in batches: a tunnel frame draws 5000+ operations, and shifting
            // the whole log on each of them made a frame last most of a second.
            if (seen.ops.length > 8000) seen.ops.splice(0, seen.ops.length - 4000);
          }
          if (faultSwitch.on && faultSpec.op && key === faultSpec.op) {
            seen.drawFaults += 1;
            if (seen.drawFaults % (faultSpec.every || 5) === 0) {
              throw new Error("подставной сбой отрисовки: " + String(key));
            }
          }
        };
      },
      set(t, key, value) { t[key] = value; return true; }
    });
  }

  function makeElement(tag, ev) {
    const listeners = {};
    const el = {
      tagName: String(tag).toUpperCase(),
      hidden: false, disabled: false, textContent: "", innerHTML: "", value: "",
      children: [], dataset: {}, style: {}, options: [], selectedIndex: 0,
      clientWidth: 800, clientHeight: 500, offsetWidth: 800, offsetHeight: 500,
      width: 800, height: 500,
      classList: {
        _set: new Set(),
        add(...v) { v.forEach((x) => this._set.add(x)); },
        remove(...v) { v.forEach((x) => this._set.delete(x)); },
        toggle(v, on) { if (on === undefined) { this._set.has(v) ? this._set.delete(v) : this._set.add(v); } else if (on) this._set.add(v); else this._set.delete(v); },
        contains(v) { return this._set.has(v); }
      },
      setAttribute(k, v) { this["attr:" + k] = v; },
      removeAttribute(k) { delete this["attr:" + k]; },
      getAttribute(k) { return this["attr:" + k] ?? null; },
      addEventListener(type, fn) { (listeners[type] = listeners[type] || []).push(fn); },
      removeEventListener() {},
      appendChild(c) { el.children.push(c); return c; },
      removeChild(c) { const i = el.children.indexOf(c); if (i >= 0) el.children.splice(i, 1); return c; },
      insertBefore(c) { el.children.push(c); return c; },
      replaceChildren(...kids) { el.children = [...kids]; },
      append(...kids) { kids.forEach((k) => el.children.push(k)); },
      remove() {},
      querySelector(sel) { return ev.query(sel, el); },
      querySelectorAll(sel) { return ev.queryAll(sel, el); },
      closest() { return null; },
      focus() {}, blur() {},
      click() { (listeners.click || []).forEach((fn) => fn({ preventDefault() {}, stopPropagation() {}, target: el })); },
      setPointerCapture() {}, releasePointerCapture() {},
      getBoundingClientRect() { return { left: 0, top: 0, width: 800, height: 500, right: 800, bottom: 500 }; },
      getContext() { return makeCtx(); },
      toDataURL() { return "data:image/png;base64,"; },
      cloneNode() { return el; },
      play() { return Promise.resolve(); }, pause() {}, load() {},
      _listeners: listeners
    };
    return el;
  }

  const cache = new Map();
  const byId = new Map();
  const ev = {
    query(sel, host) {
      const key = (host && host._key ? host._key : "doc") + "::" + sel;
      if (!cache.has(key)) {
        const el = makeElement(sel.includes("canvas") || sel.includes("backdrop") ? "canvas" : "div", ev);
        el._key = key;
        cache.set(key, el);
      }
      return cache.get(key);
    },
    queryAll(sel) {
      if (sel === "[data-warp-tier]") {
        return [1, 2, 3].map((n) => {
          const key = "tier::" + n;
          if (!cache.has(key)) {
            const el = makeElement("button", ev);
            el._key = key;
            el.setAttribute("data-warp-tier", String(n));
            cache.set(key, el);
          }
          return cache.get(key);
        });
      }
      return [];
    }
  };

  const root = makeElement("div", ev);
  root.dataset = {};
  root.classList.add("game-active");
  const status = makeElement("div", ev);
  const ship = {
    position: { x: 0, y: 0, z: 2, clone() { return { x: this.x, y: this.y, z: this.z, clone: this.clone }; } },
    quaternion: { clone() { return { clone: this.clone }; } },
    visual: null
  };
  const engine = {
    getRuntime: () => ({ running: true, THREE: null, scene: { add() {}, remove() {}, background: null }, ship, camera: { position: { copy() {} }, quaternion: { copy() {} } } }),
    pauseForWarp() {}, clearExternalHUD() {}, setExternalHUD() {}, teleport() {},
    getSpeedMode: () => "cruise", setSpeedMode() {}
  };

  const documentListeners = {};
  const document = {
    body: makeElement("body", ev), documentElement: makeElement("html", ev), head: makeElement("head", ev),
    hidden: false, readyState: "complete",
    currentScript: { src: "https://walkingyog.com/bcm4sa/mini-sim/assets/js/deep-space-warp.js" },
    getElementById(id) { if (!byId.has(id)) byId.set(id, makeElement("div", ev)); return byId.get(id); },
    querySelector(sel) {
      if (sel === ".bcm-mini-sim") return root;
      if (sel === ".bcm-mini-sim-status") return status;
      return ev.query(sel, null);
    },
    querySelectorAll() { return []; },
    createElement(tag) { return makeElement(tag, ev); },
    createElementNS(ns, tag) { return makeElement(tag, ev); },
    createTextNode(t) { return { textContent: t }; },
    activeElement: null,
    addEventListener(type, fn) { (documentListeners[type] = documentListeners[type] || []).push(fn); }, removeEventListener() {}
  };
  root.querySelector = (sel) => (sel === ".bcm-mini-sim-status" ? status : ev.query(sel, root));

  let asteroidState = null;
  const asteroid = {
    create(opts) {
      asteroidState = opts.state;
      return {
        enter() {
          if (options.asteroidThrows) throw new Error("подставной сбой локации астероида");
          if (options.asteroidRefuses) return;   // локация не открылась вообще
          // как настоящий модуль (asteroid-maze-location.js): фиксирует прибытие,
          // поднимает сцену, включает режим лабиринта и вешает кадровый хук
          opts.state.maze = { active: true, count: 0, ringCompleted: false };
          if (typeof opts.commitArrival === "function") {
            opts.commitArrival(
              { id: "asteroid-" + (opts.state.target ? opts.state.target.id : "complex"),
                label: "ASTEROID COMPLEX" },
              opts.state.target
            );
          }
          opts.state.mode = "maze";
          opts.state.ringApproachArmed = true;
          opts.state.ringDistance = 14;
          sandbox.BCMDeepSpaceWarpFrame = function () {};
          if (options.asteroidEnterThrowsAfterBuild) throw new Error("подставной сбой после постройки");
          return undefined;   // настоящий модуль ничего не возвращает
        },
        update() {}, publishChart() {},
        dispose() {
          if (opts.state.maze) { opts.state.maze.active = false; opts.state.maze = null; }
          sandbox.BCMDeepSpaceWarpFrame = null;
        }
      };
    }
  };

  const sandbox = {
    console, Math, Number, String, Object, Array, Set, Map, JSON, Date, Boolean, RegExp,
    Error, TypeError, RangeError, isFinite, isNaN, parseFloat, parseInt, Intl, URLSearchParams,
    Float32Array, Uint8Array, Uint8ClampedArray, Promise,
    requestAnimationFrame: (fn) => { frames.push(fn); return frames.length; },
    cancelAnimationFrame() {},
    setTimeout: (fn, ms) => { timers.push({ fn, at: clock + (Number(ms) || 0) }); return timers.length; },
    clearTimeout() {}, setInterval: () => 1, clearInterval() {},
    performance: { now: () => clock },
    devicePixelRatio: 1, innerWidth: 1440, innerHeight: 900,
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }),
    navigator: { hardwareConcurrency: 8, userAgent: "node", maxTouchPoints: 0 },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    Audio: function () { return { play: () => Promise.resolve(), pause() {}, addEventListener() {}, currentTime: 0, readyState: 4, muted: false }; },
    CSS: { escape: String }, HTMLElement: function () {}, HTMLCanvasElement: function () {},
    addEventListener() {}, removeEventListener() {},
    location: { href: "https://walkingyog.com/bcm4sa/", search: "", hash: "" },
    screen: { orientation: { angle: 0 } },
    Image: class {
      constructor() { this.naturalWidth = 128; this.naturalHeight = 96; this.width = 128; this.height = 96; }
      set src(v) { this._src = v; if (typeof this.onload === "function") this.onload(); }
      get src() { return this._src; }
    }
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox;
  sandbox.document = document;
  sandbox.BCMiniSimAPI = engine;
  sandbox.BCMAsteroidMazeLocation = asteroid;
  vm.createContext(sandbox);
  vm.runInContext(bridge, sandbox, { filename: "warp-bridge.js" });
  vm.runInContext(code, sandbox, { filename: "deep-space-warp.js" });

  function frameOnce() {
    for (let i = timers.length - 1; i >= 0; i -= 1) {
      if (timers[i].at <= clock) {
        const t = timers.splice(i, 1)[0];
        try { t.fn(); } catch (e) { seen.exceptions.push(e); }
      }
    }
    const batch = frames.splice(0, frames.length);
    for (const fn of batch) {
      try { fn(clock); } catch (e) { seen.exceptions.push(e); }
    }
  }

  function pump(seconds, stepMs = 16.7) {
    const until = clock + seconds * 1000;
    let guard = 0;
    while (clock < until) {
      clock += stepMs;
      frameOnce();
      guard += 1;
      if (guard > 200000) throw new Error("слишком много кадров");
    }
  }

  function targetButtons() {
    const list = ev.query("[data-warp-sectors]", null);
    const out = [];
    const walk = (node) => { (node.children || []).forEach((c) => { out.push(c); walk(c); }); };
    walk(list);
    return out;
  }

  function selectTarget(sectorId) {
    const hit = targetButtons().find((b) => b.dataset && b.dataset.sectorId === sectorId);
    if (!hit) return false;
    hit.click();
    return true;
  }

  const meta = ev.query("[data-tube-meta]", null);

  const tubeTitle = ev.query("[data-tube-title]", null);
  const tubeResult = ev.query("[data-tube-result]", null);

  return {
    sandbox, ev, root, status, meta, tubeTitle, tubeResult,
    title() { return String(tubeTitle.textContent || ""); },
    pump, selectTarget, targetButtons,
    clearOps() { seen.ops.length = 0; },
    // включить сбой конкретной операции контекста (например "ellipse")
    setFaultyOp(op) { faultSwitch.on = true; if (faulty) faulty.op = op; },
    setFaults(on) { faultSwitch.on = !!on; },
    // «старая ссылка»: сцена потеряна, а режим остался лабиринтом
    breakMaze() { if (asteroidState) asteroidState.maze = null; },
    rawState() { return asteroidState; },
    seen,
    get clock() { return clock; },
    openMap() { sandbox.BCMDeepSpaceWarpToggle(); },
    // A key as the page sees it: every document listener until one stops it.
    key(code, active = null, extra = {}) {
      document.activeElement = active;
      let stopped = false;
      const event = { code, key: code, repeat: false, target: active, ...extra, preventDefault() {}, stopPropagation() {}, stopImmediatePropagation() { stopped = true; } };
      for (const fn of documentListeners.keydown || []) { fn(event); if (stopped) break; }
      return stopped;
    },
    start() { ev.query("[data-warp-start]", null).click(); },
    retry() { ev.query("[data-tube-retry]", null).click(); },
    mode() { return sandbox.BCMDeepSpaceWarpGetRouteState().mode; },
    remaining() {
      const m = String(meta.textContent || "").match(/^(\d+)s/);
      return m ? Number(m[1]) : null;
    }
  };
}
