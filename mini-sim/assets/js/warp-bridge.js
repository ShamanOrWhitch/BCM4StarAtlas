/* BCM4SA Warp bridge — selected SAGE destination and committed local location are separate.
 * Плюс ПОЛЁТ: состояние и отрисовка кадра варпа живут здесь (решение владельца:
 * «наша часть полёта должна быть в bridge»). Ядро расчётов одно на страницу —
 * его публикует варп как window.BCMWarpSpace; мост берёт готовое.
 */
(function (window) {
  "use strict";
  function finiteCoordinate(value) {
    if (value === null || value === undefined || value === "") return null;
    const number = Number(value);
    return Number.isFinite(number) ? number : null;
  }
  function copyNode(node) {
    if (!node || typeof node !== "object" || !node.id) return null;
    return { id: String(node.id), name: String(node.name || node.id),
      x: finiteCoordinate(node.x), y: finiteCoordinate(node.y) };
  }
  function copyLocation(place, node) {
    if (!place || typeof place !== "object" || !place.id) return null;
    const result = { id: String(place.id), label: String(place.label || place.id) };
    const sectorX = finiteCoordinate(place.sectorX), sectorY = finiteCoordinate(place.sectorY);
    if (sectorX !== null) result.sectorX = sectorX;
    if (sectorY !== null) result.sectorY = sectorY;
    const galaxyNode = copyNode(node || place.galaxyNode);
    if (galaxyNode) result.galaxyNode = galaxyNode;
    return result;
  }
  function create(options) {
    const config = options || {};
    let destination = null, currentLocation = null;
    function notifyLocation() {
      if (typeof config.onCurrentLocationChange === "function") {
        config.onCurrentLocationChange(copyLocation(currentLocation));
      }
    }
    return Object.freeze({
      previewDestination(node) {
        // Hover previews are snapshots only. They never write either route state.
        const preview = copyNode(node);
        if (preview && node.raw && typeof node.raw === "object") preview.raw = node.raw;
        return preview;
      },
      selectDestination(node) {
        const selected = copyNode(node);
        if (!selected) return null;
        destination = selected;
        return copyNode(destination);
      },
      getDestination() { return copyNode(destination); },
      clearDestination() { destination = null; return null; },
      commitArrival(place, node) {
        if (!place || !place.id) throw new Error("Warp bridge cannot commit an empty location");
        currentLocation = copyLocation(place, node || destination);
        if (!currentLocation) throw new Error("Warp bridge received an invalid arrival location");
        notifyLocation();
        return copyLocation(currentLocation);
      },
      setCurrentLocation(place, node) {
        currentLocation = copyLocation(place, node || destination);
        notifyLocation();
        return copyLocation(currentLocation);
      },
      getCurrentLocation() { return copyLocation(currentLocation); },
      clearCurrentLocation() { currentLocation = null; notifyLocation(); return null; },
      snapshot() { return { destination: copyNode(destination), currentLocation: copyLocation(currentLocation) }; }
    });
  }
  window.BCMWarpBridge = Object.freeze({ create });


  "use strict";

  function core() {
    return window.BCMWarpSpace || null;
  }

  /* Состояние полёта. Дефолты — те, что владелец уже принял на сайте. */
  var FLIGHT_DEFAULTS = Object.freeze({
    visualClass: 1,      // класс I: только фиолетовый (радуга — с II)
    rainbow: false,
    lowMode: false,      // слабый Android
    seed: 20261116,
    density: 1,          // плотность астероидов 0..1
    anomalies: 1,        // аномалии-«полувраги» вкл/выкл
    variant: "auto",     // вид аномалии: auto | wall | gate | mid | coil | twin
    haptics: true,       // вибрация на близком проходе камня
    dangerous: true,     // камни ОПАСНЫ: попадание бьёт по корпусу
    flow: 0.115,         // скорость потока камней (долей глубины в секунду)
    panels: 18,          // панелей по окружности
    depthSteps: 23,      // колец по глубине
    cullScale: 1.6,      // порог отсечения субпиксельных панелей
    // Ревизия 36: сколько оборотов цвета делать ПО КРУГУ сечения. 1 — волна
    // обходит кольцо один раз (мягкий перелив), 2 — полосы вдвое чаще.
    colorTurns: 1,
    // Ревизия 37: спектр по спирали ОТ ЦЕНТРА (глубины) НАРУЖУ. 0 — выключено,
    // тогда всё считается как в рев. 36 (только круг + ход вдоль трубы).
    // 1 — полный оборот радуги от точки схода к ближнему кольцу.
    colorSpiral: 1,
    colorSpiralRate: 0.05,  // долей оборота в секунду: спираль медленно крутится
    /* Ревизия 38: «танцующие полосочки». Три вида лент на стенке трубы:
     *   wave  — синусоида вдоль трубы, полосы идут змейкой;
     *   braid — две встречные волны, полосы переплетаются;
     *   ring  — круговые перевязи, бегут навстречу и поворачиваются;
     *   auto  — вид выбирается от seed заезда (стабилен весь заезд);
     *   off   — выключено, остаётся ровно вид ревизии 37. */
    stripes: "off", // Owner D-135: decorative wall bands are not gameplay.
    stripeCount: 10,        // сколько полос (на слабом режиме урезается)
    stripeAmp: 1,           // размах «танца», 0…2
    stripeSpeed: 1          // скорость танца, 0…3
  });

  var flightState = {};
  Object.keys(FLIGHT_DEFAULTS).forEach(function (key) {
    flightState[key] = FLIGHT_DEFAULTS[key];
  });

  var lastHapticAt = 0;
  var lastDrawAt = -1;   // время прошлого кадра: из него считается шаг dt

  /* Состояние опасности. Держим отдельно от настроек: это «что случилось»,
   * а не «как настроено». */
  var impactState = {
    hits: 0,             // сколько попаданий за заезд
    damage: 0,           // суммарный урон
    integrity: null,     // последняя целостность от отсека (если хулл ответил)
    lastAt: -1e9,        // мс, для общего кулдауна
    last: null,          // последнее попадание (для HUD и тестов)
    flashUntil: -1e9,    // до какого времени рисуем вспышку
    log: []              // последние 8 попаданий: кто, куда, сколько
  };
  var IMPACT_COOLDOWN_MS = 800;   // один удар за 0.8 с — не «смерть за кадр»

  function configure(options) {
    var opts = options || {};
    Object.keys(FLIGHT_DEFAULTS).forEach(function (key) {
      if (opts[key] === undefined) return;
      if (key === "density") {
        var d = Number(opts.density);
        flightState.density = isFinite(d) ? Math.max(0, Math.min(1, d)) : FLIGHT_DEFAULTS.density;
      } else if (key === "visualClass") {
        var c = Math.trunc(Number(opts.visualClass));
        flightState.visualClass = [1, 2, 3].indexOf(c) >= 0 ? c : FLIGHT_DEFAULTS.visualClass;
      } else if (key === "panels" || key === "depthSteps") {
        var n = Math.trunc(Number(opts[key]));
        flightState[key] = isFinite(n) && n > 0 ? n : FLIGHT_DEFAULTS[key];
      } else if (key === "cullScale") {
        var s = Number(opts[key]);
        flightState.cullScale = isFinite(s) && s > 0 ? s : FLIGHT_DEFAULTS.cullScale;
      } else if (key === "colorTurns") {
        var turns = Number(opts.colorTurns);
        flightState.colorTurns = isFinite(turns) ? Math.max(0, Math.min(4, turns)) : FLIGHT_DEFAULTS.colorTurns;
      } else if (key === "colorSpiral") {
        var sp = Number(opts.colorSpiral);
        flightState.colorSpiral = isFinite(sp) ? Math.max(0, Math.min(3, sp)) : FLIGHT_DEFAULTS.colorSpiral;
      } else if (key === "colorSpiralRate") {
        var sr = Number(opts.colorSpiralRate);
        flightState.colorSpiralRate = isFinite(sr) ? Math.max(0, Math.min(0.5, sr)) : FLIGHT_DEFAULTS.colorSpiralRate;
      } else if (key === "stripes") {
        // Keep the legacy hook callable without reviving the rejected decoration.
        flightState.stripes = "off";
      } else if (key === "stripeCount") {
        var sc = Math.trunc(Number(opts.stripeCount));
        flightState.stripeCount = isFinite(sc) ? Math.max(3, Math.min(24, sc)) : FLIGHT_DEFAULTS.stripeCount;
      } else if (key === "stripeAmp") {
        var sa = Number(opts.stripeAmp);
        flightState.stripeAmp = isFinite(sa) ? Math.max(0, Math.min(2, sa)) : FLIGHT_DEFAULTS.stripeAmp;
      } else if (key === "stripeSpeed") {
        var ss = Number(opts.stripeSpeed);
        flightState.stripeSpeed = isFinite(ss) ? Math.max(0, Math.min(3, ss)) : FLIGHT_DEFAULTS.stripeSpeed;
      } else if (key === "flow") {
        var f = Number(opts.flow);
        flightState.flow = isFinite(f) && f >= 0 ? Math.min(1, f) : FLIGHT_DEFAULTS.flow;
      } else if (key === "seed") {
        flightState.seed = Number(opts.seed) >>> 0;
      } else if (key === "variant") {
        var wanted = String(opts.variant == null ? "auto" : opts.variant);
        flightState.variant = wanted || "auto";
      } else {
        flightState[key] = !!opts[key];
      }
    });
    // «warp medium включает радужный проход» — если класс поднят, радуга
    // включается сама; малый слот остаётся фиолетовым.
    if (flightState.visualClass >= 2) flightState.rainbow = true;
    else if (opts.rainbow === undefined) flightState.rainbow = false;
    return snapshot();
  }

  function snapshot() {
    var copy = {};
    Object.keys(flightState).forEach(function (key) { copy[key] = flightState[key]; });
    copy.hasCore = !!core();
    return copy;
  }

  /* Локальный перелив палитры. Раньше здесь стоял жёсткий 0.5 при t = 0 —
   * стенка получалась светлее, чем на сайте, где палитра по умолчанию
   * статична (mix = 0, тёмно-синий). Владелец: «сильно яркий». Поэтому mix
   * берём у варпа: он знает и режим перелива, и время. Свой расчёт остаётся
   * только запасным вариантом, если игра функцию не передала. */
  function localMix(spatialPhase, o, elapsed) {
    if (o && typeof o.mix === "function") {
      var value = Number(o.mix(spatialPhase));
      if (isFinite(value)) return Math.max(0, Math.min(1, value));
    }
    // Без варпа — статичная палитра (mix 0): так выглядит сайт по умолчанию.
    // Раньше запасной путь давал «среднюю» яркость, и стенка светлела.
    if (o && o.paletteFlow) {
      var api = core();
      if (api && typeof api.phatoliFlow === "function" &&
          typeof api.warpSpacePingPong === "function") {
        return api.phatoliFlow(api.warpSpacePingPong(elapsed, 11), spatialPhase, elapsed);
      }
    }
    return 0;
  }

  /* Один сломанный слой не должен стирать весь кадр.
   * Владелец: «переключаюсь на второй режим — всё пропадает кроме фоновых
   * картинок». Причина была именно такая: в радужном режиме мост звал
   * api.warpSpaceRainbowAt, которого в ядре нет, — исключение вылетало из
   * drawArt и уносило остаток кадра (кольца, линии, корабль, HUD). Теперь у
   * каждого слоя свой try: ошибка видна в консоли и в stats.error, а кадр
   * живёт дальше. */
  var drawErrors = {};
  function safeStage(name, stats, fn) {
    try {
      fn();
    } catch (error) {
      if (!stats.error) stats.error = name;
      drawErrors[name] = (drawErrors[name] || 0) + 1;
      if (drawErrors[name] === 1 && window.console && console.warn) {
        console.warn("warp-bridge: слой «" + name + "» не нарисован — " +
          (error && error.message ? error.message : String(error)));
      }
    }
  }

  /* Угловая разница -π..π: сравнивать углы «в лоб» нельзя, 0.02 и 6.26 — рядом. */
  /* null и undefined — это «угла нет», а не 0. Number(null) === 0, из-за этого
   * корабль без угла считался стоящим на нулевом угле кольца. */
  function hasNumber(value) {
    return value !== null && value !== undefined && value !== "" && isFinite(Number(value));
  }

  function angleDelta(a, b) {
    // Reduce each angle first: a malformed or very long-running angular
    // clock must never freeze the render loop in repeated subtraction.
    var turn = Math.PI * 2;
    var d = (Number(a) % turn) - (Number(b) % turn);
    if (!Number.isFinite(d)) return NaN;
    return ((d + Math.PI) % turn + turn) % turn - Math.PI;
  }

  /* Попадает ли камень в корабль.
   * Корабль висит на стенке внутри кольца, поэтому честный критерий — угловой:
   * камень проходит через тот же слот кольца, что и корабль, на его глубине.
   * Экранное расстояние оставлено запасным вариантом (если игра не передала
   * угол корабля). */
  function rockHitsShip(hit, ship) {
    if (!hit || !ship) return false;
    var ring = Number(hit.ring) > 1 ? Number(hit.ring) : 0;
    if (ring && hasNumber(hit.angle) && hasNumber(ship.angle)) {
      var rockHalf = (Number(hit.px) || 10) / (2 * ring);      // радианы
      var shipHalf = Math.max(0.02, (Number(ship.size) || 28) / (2 * ring));
      return Math.abs(angleDelta(hit.angle, ship.angle)) < shipHalf + rockHalf;
    }
    var reach = (Number(ship.size) || 28) * 0.55 + (Number(hit.px) || 10) * 0.45;
    var dx = Number(hit.x) - Number(ship.x);
    var dy = Number(hit.y) - Number(ship.y);
    return Math.sqrt(dx * dx + dy * dy) <= reach;
  }

  /* Попадание: камень прошёл вплотную к кораблю.
   * Урон по размеру камня, отсек — по стороне удара (лево / центр / право),
   * ровно как это делает лабиринт астероида, чтобы корпус вёл себя одинаково. */
  function applyImpact(hit, ship, nowMs) {
    if (!flightState.dangerous) return null;
    if (nowMs - impactState.lastAt < IMPACT_COOLDOWN_MS) return null;
    var dx = hit.x - ship.x;
    var compartment = dx < -ship.size * 0.35 ? 1 : (dx > ship.size * 0.35 ? 3 : 2);
    var damage = Math.max(2, Math.min(24, Math.round(Number(hit.damage) || 6)));
    var record = {
      at: nowMs, x: hit.x, y: hit.y, size: hit.size, damage: damage,
      compartment: compartment, depth: hit.depth
    };
    impactState.lastAt = nowMs;
    impactState.last = record;
    impactState.hits += 1;
    impactState.damage += damage;
    impactState.flashUntil = nowMs + 240;
    impactState.log.push(record);
    if (impactState.log.length > 8) impactState.log.shift();

    // Корпус: если модуль ремонта загружен — бьём по отсеку и забираем
    // целостность. Нет модуля — попадание всё равно считается (хук и событие).
    var hull = null;
    try {
      hull = window.BCMHullRepairState && typeof window.BCMHullRepairState.triggerExternalImpact === "function"
        ? window.BCMHullRepairState.triggerExternalImpact(compartment, damage) : null;
    } catch (error) { hull = null; }
    if (hull) {
      record.integrity = typeof hull.integrity === "number" ? hull.integrity : null;
      record.compartmentName = String(hull.name || "");
      if (record.integrity != null) impactState.integrity = record.integrity;
    }

    // Вибрация: короткий, но ощутимый удар.
    if (flightState.haptics && typeof window.navigator !== "undefined" &&
        typeof window.navigator.vibrate === "function") {
      try { window.navigator.vibrate([38, 26, 22]); } catch (error) { /* без вибрации */ }
    }
    // Событие для остальных систем (HUD, звук, миссии) — по-настоящему, а не «на глаз».
    try {
      if (typeof window.dispatchEvent === "function" && typeof window.CustomEvent === "function") {
        window.dispatchEvent(new window.CustomEvent("bcm:warp:asteroid-hit", { detail: record }));
      }
    } catch (error) { /* событие не обязательно */ }
    return record;
  }

  /* Вспышка попадания: кольцо в точке удара + красная заливка на кадр.
   * Дешево: два штриха и один прямоугольник. */
  function drawImpactFlash(g, w, h, nowMs) {
    if (!(nowMs < impactState.flashUntil) || !impactState.last) return 0;
    // Never more than one flash long: a stale flash must not grow the ring
    // below zero (arc() would throw and take the ship with it).
    var left = Math.min(1, (impactState.flashUntil - nowMs) / 240);
    if (!(left > 0)) return 0;
    var hit = impactState.last;
    g.save();
    g.globalAlpha = Math.max(0, Math.min(1, left));
    g.strokeStyle = "rgba(255,120,96,0.95)";
    g.lineWidth = 2 + 3 * left;
    g.beginPath();
    g.arc(hit.x, hit.y, 10 + 34 * (1 - left), 0, Math.PI * 2);
    g.stroke();
    g.strokeStyle = "rgba(255,232,214,0.75)";
    g.lineWidth = 1;
    g.beginPath();
    g.arc(hit.x, hit.y, 6 + 18 * (1 - left), 0, Math.PI * 2);
    g.stroke();
    g.globalAlpha = Math.max(0, Math.min(0.18, left * 0.18));
    g.fillStyle = "rgba(255,64,48,1)";
    g.fillRect(0, 0, Math.max(1, w), Math.max(1, h));
    g.restore();
    return 1;
  }

  /* --------------------------------------------------------------- полосочки
   * Ревизия 38. Цена: одна полилиния на полосу (9–16 точек), lineWidth 1–3,
   * без градиентов, теней, save/restore и drawImage. На слабом режиме полос
   * меньше и они тише. Палитра — та же, что у стенки (warpSpacePaletteAt),
   * поэтому в классе I полосы фиолетовые, в классе II — радуга.
   */
  var STRIPE_MODES = ["wave", "braid", "ring", "auto", "off"];
  var TAU = Math.PI * 2;

  function wrap01(value) {
    var v = Number(value);
    if (!isFinite(v)) return 0;
    var f = v - Math.floor(v);
    return f < 0 ? f + 1 : f;
  }

  /* Цвет полосы: берём у ядра акцент палитры того же класса. Без ядра —
   * спокойный фиолетовый, чтобы полоса не «выпадала» из вида. */
  function stripeCss(api, mix, phase, alpha) {
    var rgb = null;
    if (api && typeof api.warpSpacePaletteAt === "function") {
      var pal = api.warpSpacePaletteAt(flightState.visualClass, wrap01(mix), phase);
      var accent = pal && pal.accent;
      if (accent && accent.length === 3) rgb = accent;
    }
    if (!rgb) rgb = [132, 96, 238];
    return "rgba(" + Math.round(rgb[0]) + "," + Math.round(rgb[1]) + "," + Math.round(rgb[2]) + "," + alpha + ")";
  }

  function drawStripeBand(g, o, pts, width, css) {
    if (!pts.length) return 0;
    g.beginPath();
    g.moveTo(pts[0].x, pts[0].y);
    for (var i = 1; i < pts.length; i += 1) g.lineTo(pts[i].x, pts[i].y);
    g.lineWidth = width;
    g.lineCap = "round";
    g.lineJoin = "round";
    g.strokeStyle = css;
    g.stroke();
    return 1;
  }

  function drawStripes(g, o, api, stats, elapsed) {
    var mode = String(flightState.stripes || "wave");
    if (mode === "off") return 0;
    if (mode === "auto" || STRIPE_MODES.indexOf(mode) < 0) {
      // Стабильно на весь заезд: одна и та же seed -> один и тот же вид.
      var pool = ["wave", "braid", "ring"];
      mode = pool[(Number(flightState.seed) >>> 0) % pool.length];
    }
    var speed = isFinite(flightState.stripeSpeed) ? flightState.stripeSpeed : 1;
    var amp = (isFinite(flightState.stripeAmp) ? flightState.stripeAmp : 1) * 0.42;
    var count = isFinite(flightState.stripeCount) ? flightState.stripeCount : 10;
    if (flightState.lowMode) count = Math.max(4, Math.round(count * 0.6));
    var alpha = flightState.lowMode ? 0.34 : 0.5;
    var rainbow = flightState.rainbow;
    var t = elapsed * speed;
    var T = TAU;
    var bands = 0;

    if (mode === "wave") {
      // Змейка вдоль трубы: каждая полоса качается своей фазой, низкая частота
      // вторым слагаемым — «танец» идёт волнами, а не одной синусоидой.
      var steps = 9;
      for (var b = 0; b < count; b += 1) {
        var base = b / count * T;
        var ph = t * 1.25 + b * 0.85;
        var pts = [];
        for (var s = 0; s <= steps; s += 1) {
          var d = 0.10 + (s / steps) * 0.86;
          var theta = base + Math.sin(d * 6.2 + ph) * amp + Math.sin(d * 2.1 - ph * 0.6) * amp * 0.45 + d * 1.7;
          pts.push(o.point(d, theta));
        }
        var mix = b / count + t * 0.07;
        bands += drawStripeBand(g, o, pts, 1.1 + 1.4 * (0.5 + 0.5 * Math.sin(ph * 0.8)),
          stripeCss(api, mix, rainbow ? wrap01(mix) : null, alpha));
      }
    } else if (mode === "braid") {
      // Две встречные волны: полосы переплетаются, «косичка» на стенке.
      var brake = Math.max(4, Math.round(count / 2));
      var bsteps = 10;
      for (var family = 0; family < 2; family += 1) {
        var dirSign = family ? -1 : 1;
        for (var k = 0; k < brake; k += 1) {
          var bk = k / brake * T;
          var bph = t * 1.55 * dirSign + k * 1.1;
          var bpts = [];
          for (var bs = 0; bs <= bsteps; bs += 1) {
            var bd = 0.10 + (bs / bsteps) * 0.86;
            var bth = bk + Math.sin(bd * 4.4 + bph) * amp + bd * 2.1 * dirSign;
            bpts.push(o.point(bd, bth));
          }
          var bmix = k / brake + (family ? 0.5 : 0) + t * 0.05;
          bands += drawStripeBand(g, o, bpts, 1.2 + 1.2 * (0.5 + 0.5 * Math.sin(bph)),
            stripeCss(api, bmix, rainbow ? wrap01(bmix) : null, alpha));
        }
      }
    } else {
      // Круговые перевязи: бегут навстречу (глубина растёт) и поворачиваются
      // вокруг оси — «полосочки кружатся».
      var rings = Math.max(4, Math.round(count * 0.8));
      var segs = 16;
      for (var r = 0; r < rings; r += 1) {
        var kk = wrap01(r / rings + t * 0.09);
        var rd = 0.10 + kk * 0.86;
        var twist = Math.sin(t * 1.1 + r * 0.9) * amp + Math.min(0.9, (1 - kk) * 1.3);
        var rpts = [];
        for (var p2 = 0; p2 <= segs; p2 += 1) rpts.push(o.point(rd, twist + (p2 / segs) * T));
        var rmix = kk + t * 0.05;
        bands += drawStripeBand(g, o, rpts, 0.9 + 2.2 * kk,
          stripeCss(api, rmix, rainbow ? wrap01(rmix) : null, alpha * (0.55 + 0.45 * kk)));
      }
    }
    stats.stripes = bands;
    stats.stripeMode = mode;
    return bands;
  }

  /* Отрисовка кадра полёта.
   * opts: point(d, a, extra), maxRadius, elapsed, shimmerTime, playerAngle, w, h,
   *       images (карта id -> Image для камней), t (мс), haptic(fn).
   * Возвращает статистику: панели, камни, сегменты аномалии, ближние камни. */
  function drawArt(g, opts) {
    var o = opts || {};
    var api = core();
    var stats = { panels: 0, rocks: 0, near: 0, anomaly: 0, backdrop: 0, stripes: 0, stripeMode: "", error: "", errors: "" };
    if (!api || typeof o.point !== "function") return stats;

    var w = Math.max(1, Math.floor(Number(o.w) || 0));
    var h = Math.max(1, Math.floor(Number(o.h) || 0));
    var elapsed = Number(o.elapsed) || 0;
    var shimmerTime = o.shimmerTime == null ? elapsed : Number(o.shimmerTime);
    var playerAngle = Number(o.playerAngle) || 0;
    var rainbow = flightState.rainbow;
    var nowMs = Number(o.t) || 0;
    // A new jump restarts the tube clock at zero. Hits of the previous jump
    // (flash, cooldown) belong to the old clock: drop them, or the first
    // seconds of the next jump draw a flash with a negative radius and the
    // ship is never drawn (owner, live 0.15.22: "на второй прыжок игра не
    // показывает кораблик").
    if (lastDrawAt >= 0 && nowMs < lastDrawAt - 500) {
      impactState.last = null; impactState.lastAt = -1e9; impactState.flashUntil = -1e9;
    }
    // Шаг кадра в секундах: по нему ядро ловит момент касания (пересечение
    // глубины корабля), а не «попал в широкое окно».
    var frameDt = lastDrawAt < 0 ? 1 / 60 : (nowMs - lastDrawAt) / 1000;
    if (!isFinite(frameDt) || frameDt <= 0 || frameDt > 0.25) frameDt = 1 / 60;
    lastDrawAt = nowMs;
    // Где корабль: игра передаёт его точку и размер, иначе — центр снизу.
    var ship = o.ship && isFinite(Number(o.ship.x)) && isFinite(Number(o.ship.y))
      ? {
          x: Number(o.ship.x), y: Number(o.ship.y),
          size: Math.max(8, Number(o.ship.size) || 28),
          angle: hasNumber(o.ship.angle) ? Number(o.ship.angle) : null,
          depth: hasNumber(o.ship.depth) ? Number(o.ship.depth) : null
        }
      : { x: w * 0.5, y: h * 0.86, size: Math.max(8, Math.min(w, h) * 0.06), angle: null, depth: null };
    stats.hits = 0;
    stats.impacts = 0;

    // 0. Вспышка прошлого попадания (рисуется поверх всего в конце кадра).
    var flashPending = nowMs < impactState.flashUntil;

    // 1. Космос на фоне: одна плоская заливка звёзд на кадр.
    if (api.drawWarpSpaceBackdrop && w && h) {
      safeStage("backdrop", stats, function () {
        api.drawWarpSpaceBackdrop(g, w, h, elapsed);
        stats.backdrop = 1;
      });
    }

    // 2. Стенка: панели по окружности и по глубине. Отсечение — по полной
    // площади (иначе панели на 0°/180° выбрасывались и давали дыры), а соседей
    // сдвигаем на 1 px от центра, чтобы сглаживание не давало волосяных щелей.
    safeStage("wall", stats, function () {
    var panelCount = flightState.panels;
    var depthSteps = flightState.depthSteps;
    for (var step = 0; step < depthSteps; step += 1) {
      var d0 = 0.04 + (step / depthSteps) * 0.96;
      var d1 = 0.04 + ((step + 1) / depthSteps) * 0.96;
      for (var panel = 0; panel < panelCount; panel += 1) {
        var a0 = panel * Math.PI * 2 / panelCount;
        var a1 = (panel + 1) * Math.PI * 2 / panelCount;
        var p00 = o.point(d0, a0, 0), p01 = o.point(d0, a1, 0);
        var p11 = o.point(d1, a1, 0), p10 = o.point(d1, a0, 0);
        if (!api.warpSpacePanelVisible(p00, p01, p10, flightState.cullScale)) continue;
        var cxq = (p00.x + p01.x) / 2, cyq = (p00.y + p01.y) / 2;
        var push = function (p) {
          var dx = p.x - cxq, dy = p.y - cyq;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          return { x: p.x + (dx / len), y: p.y + (dy / len) };
        };
        var q00 = push(p00), q01 = push(p01), q11 = push(p11), q10 = push(p10);
        // Ревизия 36: «поменьше мерцал». Тот же темп 0.14.0, но волна мягче
        // (амплитуда 0.42 вместо 0.5) и без «ступеньки» в огоньках ниже.
        var shimmer = Math.sin(shimmerTime * 1.05 + panel * 1.72 + step * 0.77 + playerAngle) * 0.42 + 0.5;
        // Огоньки-подсветки: шаг 8 раз в секунду. На слабом режиме — вдвое реже,
        // чтобы не мигало и не стоило лишних вычислений.
        // Огоньки больше не мигают ступенькой раз в 1/8 с: волна по кругу,
        // плавная, на слабом режиме — тише. Мерцание ушло, движение света осталось.
        var lightWave = Math.sin(shimmerTime * 1.25 + panel * (Math.PI * 4 / panelCount) + step * 0.52);
        var light = lightWave > 0.72 ? (lightWave - 0.72) / 0.28 : 0;
        if (flightState.lowMode) light *= 0.6;
        // Фаза цвета непрерывна: colorTurns оборотов ПО КРУГУ сечения плюс
        // медленный ход вдоль трубы. Раньше зависела только от номера панели,
        // поэтому кольцо перекрашивалось целиком, а не переливалось.
        // Ревизия 37: сюда же добавлена спираль — доля глубины даёт обороты
        // спектра ОТ ТОЧКИ СХОДА (центр экрана) НАРУЖУ, к ближнему кольцу.
        // При colorSpiral = 1 у ближнего кольца весь спектр, у центра — один
        // цвет, между ними радуга «раскручивается» спиралью. 0 — как в рев. 36.
        var turns = isFinite(flightState.colorTurns) ? flightState.colorTurns : 1;
        var spiral = isFinite(flightState.colorSpiral) ? flightState.colorSpiral : 1;
        var spiralRate = isFinite(flightState.colorSpiralRate) ? flightState.colorSpiralRate : 0.05;
        var depthFraction = (d0 + d1) * 0.5;
        // Наружные кольца переливаются быстрее внутренних (0.055 -> 0.105
        // оборота в секунду), поэтому спираль не просто крутится, а
        // РАСКРУЧИВАЕТСЯ наружу. При spiral = 0 остаётся ровно рев. 36.
        var phase = panel / panelCount * turns
          + step * 0.012
          + depthFraction * spiral
          + shimmerTime * (0.055 + spiralRate * depthFraction * spiral);
        g.beginPath();
        g.moveTo(q00.x, q00.y);
        g.lineTo(q01.x, q01.y);
        g.lineTo(q11.x, q11.y);
        g.lineTo(q10.x, q10.y);
        g.closePath();
        if (typeof api.warpSpacePanelCss === "function") {
          // Радужная фаза — это сам phase (так красит база: warpSpacePanelCss
          // модулирует светлоту того же оттенка). Отдельной warpSpaceRainbowAt
          // в ядре нет — именно её вызов и ронял кадр на классах II/III.
          g.fillStyle = api.warpSpacePanelCss(
            flightState.visualClass, shimmer, light, localMix(phase, o, elapsed),
            rainbow ? phase : null
          );
          g.fill();
          stats.panels += 1;
        }
      }
    }
    });

    // 2б. Танцующие полосочки: поверх стенки, под аномалией и камнями.
    // Отдельная стадия — если полосы упадут, кадр останется целым (как у слоёв).
    // D-135 / #406: the decorative stripe stage must not render in the flight.

    // 3. Аномалия-«полувраг» перед камнями (её видно сквозь них как ленту).
    if (flightState.anomalies) safeStage("anomaly", stats, function () {
      var anchor = null;
      if (flightState.density > 0 && typeof api.warpSpaceAsteroidField === "function") {
        var slots = api.warpSpaceAsteroidField(flightState.seed, flightState.density);
        var best = 9;
        for (var i = 0; i < slots.length; i += 1) {
          var rs = slots[i];
          if (!rs || !(rs.depth > 0.22) || !(rs.depth < 0.66)) continue;
          var dist = Math.abs(rs.depth - 0.45);
          if (dist < best) { best = dist; anchor = { depth: rs.depth, angle: rs.angle }; }
        }
      }
      stats.anomaly = api.drawWarpSpaceAnomaly(g, o.point, elapsed, anchor, flightState.variant);
    });

    // 4. Камни: один drawImage на камень. `near` — те, что прошли рядом,
    // по ним дёргается вибрация геймпада/телефона.
    if (flightState.density > 0 && typeof api.drawWarpSpaceAsteroids === "function")
      safeStage("rocks", stats, function () {
      var res = api.drawWarpSpaceAsteroids(g, o.point, Number(o.maxRadius) || 0,
        flightState.seed, flightState.density, o.images || null, elapsed,
        { flow: flightState.flow, shipDepth: ship.depth, dt: frameDt });
      stats.rocks = (res && res.drawn) || 0;
      stats.near = (res && res.near) || 0;
      // ОПАСНОСТЬ: камень прошёл плоскость корабля — это удар, а не «мимо».
      var candidates = (res && res.hits) || [];
      for (var hi = 0; hi < candidates.length; hi += 1) {
        var hit = candidates[hi];
        // Угол камня переводим в угол кольца той же функцией, что и у корабля:
        // в кадре точка поворачивается на twist(depth), и без этого сравнение
        // углов было смещено на весь текущий крен трубы.
        if (typeof o.ringAngle === "function" && hasNumber(hit.depth)) {
          var ringAngle = Number(o.ringAngle(hit.angle, hit.depth));
          if (isFinite(ringAngle)) hit = Object.assign({}, hit, { angle: ringAngle });
        }
        // IDEA-154: while the ring is in pieces the rocks are behind the squares; an unseen rock does not hit.
        if (o.rocksHidden || !rockHitsShip(hit, ship)) continue;
        var record = applyImpact(hit, ship, nowMs);
        if (record) stats.impacts += 1;
      }
      if (stats.near > 0 && flightState.haptics && typeof o.haptic === "function") {
        o.haptic(stats.near);
      }
      // Вибрацию можно дёрнуть и здесь, если кадр рисует мост целиком.
      if (stats.near > 0 && flightState.haptics && typeof window.navigator !== "undefined" &&
          typeof window.navigator.vibrate === "function") {
        // ВАЖНО: имя не nowMs. Внутри колбэка var всплывает наверх и затенял бы
        // внешний nowMs, из-за чего попадания шли без кулдауна (проверено: 35
        // удара за 9 с вместо 11).
        var hapticMs = Number(o.t) || 0;
        if (hapticMs - lastHapticAt > 700) {
          lastHapticAt = hapticMs;
          try { window.navigator.vibrate(14); } catch (error) { /* без вибрации */ }
        }
      }
    });
    stats.errors = Object.keys(drawErrors).join(",");
    stats.hits = impactState.hits;
    stats.damage = impactState.damage;
    stats.integrity = impactState.integrity;
    stats.lastImpact = impactState.last;
    if (flashPending) stats.flash = drawImpactFlash(g, w, h, nowMs);
    return stats;
  }

  /* IDEA-154: the ring breaks into pixels and gathers as another ring.
   * Three times in a jump the near wall turns into squares of its own picture,
   * they fly past the pilot, and the tube behind them has another section.
   * Only the radius changes: obstacles, rocks and the ship meet by angle, so
   * every opening stays where it was. */
  var RING_BREAKS = [10, 21, 32], RING_BREAK_SECONDS = 2.2;
  var ringPictures = { live: null, old: null, oldFor: -1, liveAt: "" };

  function ringHash(n) {
    var x = Math.imul((n | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
    return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
  }
  function ringSmooth(v) { v = Math.max(0, Math.min(1, v)); return v * v * (3 - 2 * v); }

  // Which ring the pilot is in: { index, from, to, mix, k }. k runs 0..1 during a break and is -1 between them.
  function ringAt(elapsed, seed) {
    var t = Number(elapsed) || 0, s = Number(seed) | 0;
    var order = ["hexagon", "square", "petals"], first = Math.floor(ringHash(s) * 3), back = ringHash(s + 7) < 0.5 ? 2 : 1;
    var shapes = ["round", order[first], order[(first + back) % 3], order[(first + back * 2) % 3]];
    var state = { index: -1, from: "round", to: "round", mix: 1, k: -1 };
    for (var i = 0; i < RING_BREAKS.length; i += 1) {
      var start = RING_BREAKS[i] + (ringHash(s + 31 * (i + 1)) - 0.5) * 3;
      if (t < start) break;
      var k = (t - start) / RING_BREAK_SECONDS;
      state = { index: i, from: shapes[i], to: shapes[i + 1], mix: ringSmooth((k - 0.2) / 0.28), k: k < 1 ? k : -1 };
    }
    return state;
  }

  function ringSection(shape, angle) {
    if (shape === "petals") return 0.91 + 0.09 * Math.cos(angle * 5);
    var sides = shape === "hexagon" ? 6 : shape === "square" ? 4 : 0;
    if (!sides) return 1;
    var step = Math.PI * 2 / sides, a = ((angle % step) + step) % step;
    return 1 + (Math.cos(step / 2) / Math.cos(a - step / 2) - 1) * 0.88;
  }
  function ringFactor(ring, angle) {
    if (ring.mix >= 1) return ringSection(ring.to, angle);
    return ringSection(ring.from, angle) * (1 - ring.mix) + ringSection(ring.to, angle) * ring.mix;
  }

  function ringPicture(name, cols, rows, source, sw, sh) {
    var canvas = ringPictures[name];
    if (!canvas) canvas = ringPictures[name] = document.createElement("canvas");
    if (canvas.width !== cols || canvas.height !== rows) { canvas.width = cols; canvas.height = rows; }
    var c = canvas.getContext && canvas.getContext("2d");
    if (!c) return null;
    c.imageSmoothingEnabled = true;
    c.drawImage(source, 0, 0, sw, sh, 0, 0, cols, rows);
    return canvas;
  }

  /* o: ring, w, h, x, y (centre of the near ring), radius, low. Returns how many squares were drawn. */
  function drawRingBreak(g, o) {
    var ring = o.ring, k = ring ? ring.k : -1, source = g.canvas;
    if (!(k >= 0) || !source || !(source.width > 0) || !(o.radius > 0) || typeof document === "undefined") return 0;
    var tile = Math.max(8, Math.min(o.w, o.h) / (o.low ? 18 : 27));
    var cols = Math.ceil(o.w / tile), rows = Math.ceil(o.h / tile);
    var tw = o.w / cols, th = o.h / rows, burst = 0.2, p = (k - burst) / (1 - burst), drawn = 0;
    // Reading the frame back is the dear part: about 14 new pictures a second are enough for big squares.
    var stamp = ring.index + ":" + Math.floor(k * 30) + ":" + cols + "x" + rows, live = ringPictures.live;
    if (!live || ringPictures.liveAt !== stamp) {
      live = ringPicture("live", cols, rows, source, source.width, source.height);
      if (!live) return 0;
      ringPictures.liveAt = stamp;
    }
    // The old ring is remembered while it still stands; a slow computer may skip that part.
    if (p < 0 || ringPictures.oldFor !== ring.index) {
      if (!ringPicture("old", cols, rows, live, cols, rows)) return 0;
      ringPictures.oldFor = ring.index;
    }
    var old = ringPictures.old, near = [];
    for (var r = 0; r < rows; r += 1) for (var c = 0; c < cols; c += 1) {
      var x = (c + 0.5) * tw, y = (r + 0.5) * th, dx = (x - o.x) / o.radius, dy = (y - o.y) / o.radius;
      var far = Math.sqrt(dx * dx + dy * dy);
      // Only the foreground breaks: the far end of the tube stays, so the way ahead is always seen.
      if (far < 0.42 || far > 1.02) continue;
      near.push({ c: c, r: r, x: x, y: y, dx: dx / far, dy: dy / far, far: far, h: ringHash(c * 131 + r * 977 + ring.index * 7919) });
    }
    g.save();
    g.imageSmoothingEnabled = false;
    var square = function (picture, t, px, py, size, alpha) {
      if (alpha <= 0.02 || size <= 0.05) return;
      g.globalAlpha = Math.min(1, alpha);
      g.drawImage(picture, t.c, t.r, 1, 1, px - tw * size / 2, py - th * size / 2, tw * size + 0.6, th * size + 0.6);
      drawn += 1;
    };
    if (p < 0) {
      // 1. Squares run over the wall from the pilot inwards.
      var edge = 1.05 - 0.65 * k / burst;
      near.forEach(function (t) { if (t.far + t.h * 0.12 > edge) square(old, t, t.x, t.y, 1, 1); });
    } else {
      // 2. The new ring gathers out of the dark, 3. then the squares open one by one into the clear picture.
      g.fillStyle = "#040a14";
      near.forEach(function (t) {
        t.in = ringSmooth((p - 0.16 - t.h * 0.2) / 0.34);
        if (t.in < 1) g.fillRect(t.x - tw / 2, t.y - th / 2, tw + 0.6, th + 0.6);
      });
      near.forEach(function (t) {
        if (p > 0.74 + t.h * 0.24) return;
        var away = (1 - t.in) * o.radius * 0.45;
        square(live, t, t.x - t.dx * away, t.y - t.dy * away, 0.25 + 0.75 * t.in, t.in);
      });
      near.forEach(function (t) {
        var out = Math.max(0, Math.min(1, (p - t.h * 0.12) / 0.5));
        if (out >= 1) return;
        var go = out * out * o.radius * (0.9 + t.h * 0.8), turn = (t.h - 0.5) * out * o.radius * 0.5;
        square(old, t, t.x + t.dx * go - t.dy * turn, t.y + t.dy * go + t.dx * turn, 1 + out * 1.1, 1 - out * out);
      });
    }
    g.restore();
    return drawn;
  }

  /* Хуки полёта — те же имена, что были у варпа, чтобы старый код и QA не ломались. */
  var flight = {
    defaults: FLIGHT_DEFAULTS,
    configure: configure,
    snapshot: snapshot,
    drawArt: drawArt,
    ringAt: ringAt,
    ringFactor: ringFactor,
    drawRingBreak: drawRingBreak,
    core: core,
    setAnomalies: function (on) { flightState.anomalies = on ? 1 : 0; return flightState.anomalies; },
    setAnomalyVariant: function (id) {
      var api = core();
      var wanted = id == null ? "auto" : String(id);
      var list = api && typeof api.warpSpaceAnomalyVariantIds === "function"
        ? api.warpSpaceAnomalyVariantIds() : ["wall", "gate", "mid", "coil", "twin"];
      if (wanted === "auto" || list.indexOf(wanted) >= 0) flightState.variant = wanted;
      return flightState.variant;
    },
    stripeModes: function () { return STRIPE_MODES.slice(); },
    setStripes: function (mode) { return configure({ stripes: mode }).stripes; },
    stripes: function () {
      return { mode: flightState.stripes, count: flightState.stripeCount,
        amp: flightState.stripeAmp, speed: flightState.stripeSpeed };
    },
    anomalyVariants: function () {
      var api = core();
      return api && typeof api.warpSpaceAnomalyVariantIds === "function"
        ? api.warpSpaceAnomalyVariantIds().slice()
        : ["wall", "gate", "mid", "coil", "twin"];
    },
    setAsteroids: function (density, seed) {
      configure({ density: density });
      if (seed != null) flightState.seed = Number(seed) >>> 0;
      return flightState.density;
    },
    asteroidStats: function () {
      var api = core();
      var slots = api && typeof api.warpSpaceAsteroidField === "function"
        ? api.warpSpaceAsteroidField(flightState.seed, flightState.density) : [];
      var sizes = { small: 0, medium: 0, large: 0 };
      slots.forEach(function (slot) { if (sizes[slot.size] != null) sizes[slot.size] += 1; });
      return { density: flightState.density, seed: flightState.seed, slots: slots.length, sizes: sizes };
    },
    setHaptics: function (on) { flightState.haptics = !!on; return flightState.haptics; },
    // Опасность: true — камни бьют по корпусу, false — пролетают мимо.
    setDangerous: function (on) { flightState.dangerous = !!on; return flightState.dangerous; },
    dangerous: function () { return flightState.dangerous; },
    impacts: function () {
      return {
        dangerous: flightState.dangerous, hits: impactState.hits, damage: impactState.damage,
        integrity: impactState.integrity, last: impactState.last,
        log: impactState.log.slice()
      };
    },
    resetImpacts: function () {
      impactState.hits = 0; impactState.damage = 0; impactState.integrity = null;
      impactState.last = null; impactState.lastAt = -1e9; impactState.flashUntil = -1e9;
      lastDrawAt = -1;
      impactState.log.length = 0;
      return impactState.hits;
    },
    rockHitsShip: rockHitsShip,
    // Диагностика: какие слои кадра падали (после рев. 25 их ловит safeStage).
    drawErrors: function () {
      var copy = {};
      Object.keys(drawErrors).forEach(function (key) { copy[key] = drawErrors[key]; });
      return copy;
    },
    resetDrawErrors: function () {
      Object.keys(drawErrors).forEach(function (key) { delete drawErrors[key]; });
      return 0;
    },
    hitShip: function (hit, ship) {
      // для тестов и QA: посчитать попадание без кадра
      return applyImpact(hit || { x: 0, y: 0, px: 10, damage: 6, depth: 0.9, size: "small" },
        ship || { x: 0, y: 0, size: 28 }, Number(arguments[2]) || 0);
    },
    setRainbow: function (on) { flightState.rainbow = !!on; return flightState.rainbow; },
    getRainbow: function () { return flightState.rainbow; },
    effectLevel: function () {
      var api = core();
      if (api && typeof api.warpSpaceEffectLevel === "function") return api.warpSpaceEffectLevel(flightState.visualClass);
      return { id: flightState.visualClass >= 2 ? "medium+" : "small", rainbow: flightState.visualClass >= 2 };
    }
  };

  window.BCMWarpBridgeFlight = Object.freeze(flight);

  /* Основной фасад моста: маршрут (как был) + полёт. */
  var base = window.BCMWarpBridge && typeof window.BCMWarpBridge.create === "function"
    ? window.BCMWarpBridge : null;
  window.BCMWarpBridge = Object.freeze({
    create: base ? base.create : null,
    flight: flight
  });
})(window);
