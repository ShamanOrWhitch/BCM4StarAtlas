/** BUG-065 step 3: presentation only, bindings stay in BCMCrewCore and IslandSim. */
export type IslandInputKind = "pointer" | "pad" | "touch";
export function islandInputKind(value: unknown, coarse = false): IslandInputKind {
  return value === "pad" ? "pad" : value === "touch" && coarse ? "touch" : "pointer";
}
export function islandControlText(kind: IslandInputKind) {
  if (kind === "pad") return "Пешком: стик — движение, A — прыжок, Back — настроение. На байке: R3 — полёт/земля, A — вверх, LB — вниз. X — говорить и взаимодействовать, Y — сесть/спешиться, RB — форсаж. Кассета и посадочная — кнопками на экране.";
  if (kind === "touch") return "Пешком: экранный стик — движение, «Прыжок», «Настроение». На байке: «Полёт»/«Земля», «Прыжок» — вверх, «Вниз» — вниз. «Взять» — взаимодействовать, «Сесть» — сесть/спешиться. Кассета и посадочная — кнопками на экране.";
  return "Пешком: W A S D, пробел — прыжок, C — настроение (обычный, спорт, агрессия, стелс). На байке: T или «Полёт» включает полёт; пробел — вверх, Q — вниз. «Земля» возвращает колёса на поверхность. E — говорить и взаимодействовать, F — сесть/спешиться, V — извлечь кассету, R — на плиту.";
}
const PAD: Record<string, string> = {E:"X",F:"Y",G:"Экран",Q:"LB",R:"Посадочная",T:"R3",V:"Кнопка кассеты",X:"B",Space:"A"};
const TOUCH: Record<string, string> = {E:"Взять",F:"Сесть/Выйти",G:"Экран",Q:"Вниз",R:"Посадочная",T:"Полёт/Земля",V:"Кассета",X:"Огонь",Space:"Прыжок/Выше"};
export function islandPromptText(text: string, kind: IslandInputKind): string {
  if (text.startsWith("Тренировочный зал:")) return "Тренировочный зал: выбери соло или баттл";
  if (kind === "pointer") return text;
  const labels = kind === "pad" ? PAD : TOUCH;
  return text.replace(/\b(Space|[EFGQRTVX])(?=\s*(?:—|,))/g, key => labels[key] ?? key);
}
export function islandHallLabel(mode: "solo" | "battle", kind: IslandInputKind): string {
  return mode === "solo" ? (kind === "pad" ? "Соло (A)" : "Соло") : (kind === "pad" ? "Баттл (Y)" : "Баттл");
}
export function islandCameraText(kind: IslandInputKind): string {
  return kind === "pad" ? "Камера: правый стик / LT RT · Back — ракурс" : kind === "touch" ? "Камера: касание / щипок" : "Камера: мышь / колесо · C — ракурс";
}
export function islandDanceText(controls: "keyboard" | "pad1" | "pad2", kind: IslandInputKind, over: boolean): string {
  // The battle's player-specific controller takes precedence over the shared
  // last-input signal: player 2 may be on keyboard while player 1 has a pad.
  if (controls !== "keyboard") return over ? "X — выйти из зала" : "Стик вверх — топрок · A — 99 · LB — фриз · X — передать ход · B — выйти";
  if (kind === "touch") return over ? "Готово — выйти из зала" : "Топрок · 99 · Фриз · Ход — передать ход · Выход";
  return over ? "E — выйти из зала" : "W — топрок · Space — 99 · Q — фриз · E — передать ход · R — выйти";
}
