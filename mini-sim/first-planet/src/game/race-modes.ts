// Forms of the Shoal Race per First Planet planet (owner 19.11.2026: "Виды гонок
// на планетах", "разные игры вместо гонок"). The same road maths, other rules:
//   laps         — Twinsun: three laps, item boxes and drift (the race as it was);
//   slalom       — Fable: gates of light down the road, a missed gate costs seconds;
//   elimination  — Opus: a narrow mountain road, the last car is out after each lap.
//   derby        — Fable (owner 29.11.2026, IDEA-044; Carmageddon 2 genre only): cars ram each other, a wreck
//                  stays on the road, a clock that hits extend; win by the laps, by wrecking everyone.
// Levels 1..3 per planet: a win opens the next level (faster rivals, tighter gates).
// Owner 20.11.2026 (WORK LOCK #143): one choice of mode on every planet. Each planet has its default; any mode can
// be picked before the start, and the pick is remembered per planet.

export type RaceKind = "laps" | "slalom" | "elimination" | "derby";
export const RACE_KINDS: readonly RaceKind[] = ["laps", "slalom", "elimination", "derby"];

/** The mode a planet races when nothing was picked. */
export function defaultKindFor(planet?: string): RaceKind {
  if (planet === "fable" || planet === "akenat") return "derby";
  if (planet === "opus") return "elimination";
  return "laps";
}

const KIND_KEY = "galia-shoal-kind-v1";
/** The mode picked on this planet before (or its default). */
export function loadRaceKind(planet?: string): RaceKind {
  try {
    const raw = JSON.parse(localStorage.getItem(KIND_KEY) || "{}");
    const k = raw && raw[planet || "first"];
    if (RACE_KINDS.includes(k)) return k;
  } catch {
    /* no storage: the default */
  }
  return defaultKindFor(planet);
}
export function saveRaceKind(planet: string | undefined, kind: RaceKind) {
  try {
    const raw = JSON.parse(localStorage.getItem(KIND_KEY) || "{}") || {};
    raw[planet || "first"] = kind;
    localStorage.setItem(KIND_KEY, JSON.stringify(raw));
  } catch {
    /* private window: not remembered */
  }
}
/** The short name of a mode for the choice buttons. */
export const KIND_NAMES: Record<RaceKind, string> = { laps: "Круги", slalom: "Слалом", elimination: "Выбывание", derby: "Таран" };

export type RaceMode = {
  kind: RaceKind;
  planet: string;
  level: number;
  title: string;
  map: string;
  kicker: string;
  blurb: string;
  rules: string;
  laps: number;
  items: boolean;
  halfWidth: number;
  /** Added to the rivals' target speed (m/s). */
  rivalPace: number;
  /** Slalom: gates per lap, half-width of a gate, seconds for a miss. */
  gatesPerLap: number;
  gateHalf: number;
  penalty: number;
  /** Derby: seconds on the clock at the start (0 = no clock), and how hard ramming hurts. */
  timeLimit?: number;
  ramDamage?: number;
};

export const MAX_RACE_LEVEL = 3;

const LEVEL_KEY = "galia-shoal-level-v1";

function clampLevel(level: unknown) {
  const n = Math.floor(Number(level));
  return Number.isFinite(n) ? Math.min(MAX_RACE_LEVEL, Math.max(1, n)) : 1;
}

function readLevels(): Record<string, number> {
  try {
    const raw = JSON.parse(localStorage.getItem(LEVEL_KEY) || "{}");
    return raw && typeof raw === "object" ? raw : {};
  } catch {
    return {};
  }
}

/** The level open on this planet (1 until the first win). */
export function loadRaceLevel(planet?: string) {
  return clampLevel(readLevels()[planet || "first"] || 1);
}

/** A first place on this planet opens the next level; returns the level now open. */
export function recordRaceWin(planet?: string) {
  const levels = readLevels();
  const key = planet || "first";
  const next = clampLevel((Number(levels[key]) || 1) + 1);
  levels[key] = next;
  try {
    localStorage.setItem(LEVEL_KEY, JSON.stringify(levels));
  } catch {
    /* private window: the level just is not remembered */
  }
  return next;
}

const PLANET_NAMES: Record<string, string> = { first: "Twinsun", fable: "Fable", opus: "Opus", pearce: "Pearce", ioki: "Ioki" };

const localCourses: Record<string, {map:string; region:string; route:string}> = {
  ioki: {
    map: "Ржавая чаша Ioki", region: "Ustur · Ioki",
    route: "Короткая трасса над пылевой котловиной. На крутых виражах берегись мин у внутренней кромки.",
  },
  pearce: {
    map: "Зелёный мыс Pearce", region: "MUD · Pearce",
    route: "Длинная дуга вдоль синего моря. Мины чередуются слева и справа — меняй полосу заранее.",
  },
};

export function raceModeFor(planet?: string, level?: number, kind?: RaceKind): RaceMode {
  const mode = baseMode(planet, level, kind);
  const course = planet && localCourses[planet];
  if (!course) return mode;
  const goal = {
    laps: "Пройди три круга с дрифтом и предметами.",
    derby: "Тарань соперников носом, чтобы продлить заезд.",
    elimination: "После каждого круга последний выбывает.",
    slalom: "Проходи все ворота. За пропуск получишь штраф ко времени.",
  };
  return { ...mode, title: course.map, map: course.map,
    kicker: course.region + " · " + KIND_NAMES[mode.kind],
    blurb: course.route + " " + goal[mode.kind] };
}

function baseMode(planet?: string, level?: number, kind?: RaceKind): RaceMode {
  const lv = clampLevel(level ?? 1);
  const up = lv - 1;
  const want: RaceKind = kind && RACE_KINDS.includes(kind) ? kind : defaultKindFor(planet);
  const where = PLANET_NAMES[planet || "first"] || "Galia";
  if (want === "derby") {
    return {
      kind: "derby",
      planet: planet || "first",
      level: lv,
      title: "Таран под ураганами",
      map: planet === "fable" ? "Штормовое кольцо Fable" : planet === "akenat" ? "Вечерние плато Akenat" : "Арена " + where,
      kicker: where + " · таран",
      blurb:
        "Гонка, где машины бьют друг друга. Таран носом бьёт сильнее, чем достаётся тебе. Разбитая машина остаётся на дороге обломком. Удары прибавляют секунды на часах.",
      rules: "пройди круги, разбей всех или держись до конца отсчёта",
      laps: 3,
      items: true,
      // Owner 29.11.2026 "ближе к Кармагеддону": an arena band, not a road.
      halfWidth: 16,
      rivalPace: up * 1.8,
      gatesPerLap: 0,
      gateHalf: 0,
      penalty: 0,
      timeLimit: 300 - up * 30,
      ramDamage: 1 + up * 0.15,
    };
  }
  if (want === "slalom") {
    return {
      kind: "slalom",
      planet: planet || "first",
      level: lv,
      title: "Слалом сияния",
      map: "Тёмная гора ONI",
      kicker: planet === "fable" ? "Fable · планета Dr Fable" : planet === "akenat" ? "Akenat · ONI CSS" : where + " · слалом",
      blurb:
        "Ночью над ураганами Fable дорогу отмечают ворота сияния. Пройти надо каждые: промах — штраф ко времени. Предметов нет, только линия и дрифт.",
      rules: "ворота сияния, промах +" + (3 + up) + " с",
      laps: 2,
      items: false,
      halfWidth: 7.4,
      rivalPace: up * 2.2,
      gatesPerLap: 10 + up,
      gateHalf: 3.3 - up * 0.4,
      penalty: 3 + up,
    };
  }
  if (want === "elimination") {
    return {
      kind: "elimination",
      planet: planet || "first",
      level: lv,
      title: "Серпантин на выбывание",
      map: "Снежный серпантин Opus",
      kicker: planet === "opus" ? "Opus · планета фокуса" : where + " · выбывание",
      blurb:
        "Узкая горная дорога под снежной вершиной. После каждого круга последний сходит с трассы — до финиша доезжают двое. Импульс и масло помогают удержаться.",
      rules: "после круга последний выбывает",
      laps: 3,
      items: true,
      halfWidth: 5.9,
      rivalPace: 0.8 + up * 2,
      gatesPerLap: 0,
      gateHalf: 0,
      penalty: 0,
    };
  }
  // Twinsun races through its desert (race-scenery.ts); Galia without a planet keeps the coast.
  const twinsun = planet === "first";
  return {
    kind: "laps",
    planet: planet || "first",
    level: lv,
    title: "Спуск с Башни",
    map: twinsun ? "Пески Twinsun" : "Берег Цитадели",
    kicker: twinsun ? "Twinsun · пустыня" : "Galia · Tower exit",
    blurb: twinsun
      ? "Башня отпустила в пески. Дорога вьётся между пирамид и обелисков под двумя солнцами: три круга, предметы и дрифт."
      : "Башня отпустила на воду. Внизу берег цитадели под двумя солнцами: три круга, предметы и дрифт.",
    rules: "предметы и дрифт",
    laps: 3,
    items: true,
    halfWidth: 7.4,
    rivalPace: up * 2,
    gatesPerLap: 0,
    gateHalf: 0,
    penalty: 0,
  };
}
