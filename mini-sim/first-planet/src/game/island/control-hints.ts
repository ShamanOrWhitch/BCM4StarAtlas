/** BUG-065 step 3: presentation only, bindings stay in BCMCrewCore and IslandSim. */
export type IslandInputKind = "pointer" | "pad" | "touch";
export function islandInputKind(value: unknown, _coarse = false): IslandInputKind {
  return value === "pad" ? "pad" : value === "touch" ? "touch" : "pointer";
}
export function islandControlText(kind: IslandInputKind) {
  if (kind === "pad") return "Пешком: стик — движение, A — прыжок, Back — настроение. На байке: R3 — полёт/земля, A — вверх, LB — вниз. X — говорить и взаимодействовать, Y — сесть/спешиться, RB — форсаж. Кассета и посадочная — кнопками на экране.";
  if (kind === "touch") return "Пешком: экранный стик — движение, «Прыжок», «Настроение». На байке: «Полёт»/«Земля», «Выше», «Ниже». «Взять» — взаимодействовать, «Сесть» и «Выйти» — посадка и выход. Кассета и посадочная — кнопками на экране.";
  return "Пешком: W A S D, пробел — прыжок, C — настроение (обычный, спорт, агрессия, стелс). На байке: T или «Полёт» включает полёт; пробел — вверх, Q — вниз. «Земля» возвращает колёса на поверхность. E — говорить и взаимодействовать, F — сесть/спешиться, V — извлечь кассету, R — на плиту.";
}
const PAD: Record<string, string> = {E:"X",F:"Y",G:"Экран",Q:"LB",R:"Посадочная",T:"R3",V:"Кнопка кассеты",X:"B",Space:"A"};
const TOUCH: Record<string, string> = {E:"Взять",F:"Сесть",G:"Экран",Q:"Ниже",R:"Посадочная",T:"Полёт/Земля",V:"Кассета",X:"Огонь",Space:"Выше"};
export function islandPromptText(text: string, kind: IslandInputKind, riding = false, flight = false, carpet = false): string {
  if (text.startsWith("Тренировочный зал:")) return "Тренировочный зал: выбери соло или баттл";
  if (kind === "pointer") return text;
  if (kind === "touch" && riding && !carpet && text.includes("T —")) {
    return flight ? "«Выше» и «Ниже» — высота · «Земля» — посадка" : "«Полёт» — взлететь · «Выйти» — спешиться";
  }
  const labels: Record<string,string> = kind === "pad" ? PAD : {
    ...TOUCH, F: riding ? "Выйти" : "Сесть", T: flight ? "Земля" : "Полёт",
    E: riding && carpet ? "Действие" : "Взять", Space: riding ? "Выше" : "Прыжок"
  };
  return text.replace(/\b(Space|[EFGQRTVX])(?=\s*(?:—|,))/g, key => labels[key] ?? key);
}
export function islandHallLabel(mode: "solo" | "battle", kind: IslandInputKind): string {
  return mode === "solo" ? (kind === "pad" ? "Соло (A)" : "Соло") : (kind === "pad" ? "Баттл (Y)" : "Баттл");
}
export function islandCameraText(kind: IslandInputKind): string {
  return kind === "pad" ? "Камера: правый стик / LT RT · Back — ракурс" : kind === "touch" ? "Камера: касание / щипок" : "Камера: мышь / колесо · C — ракурс";
}
export function islandDanceText(controls: "keyboard" | "pad1" | "pad2", kind: IslandInputKind, over: boolean, solo = false): string {
  // Owner 17.12: solo showed battle text ("pass the turn") and no goal, so it was unclear how to play.
  if (solo && !over) {
    if (controls !== "keyboard") return "Соло: повторяй за JahMan в такт · стик вверх — топрок · влево/вправо — tutting · A — 99 · LB — фриз · B — выйти";
    if (kind === "touch") return "Соло: повторяй за JahMan в такт · Топрок · Tutting ←/→ · 99 · Фриз · Выход";
    return "Соло: повторяй за JahMan в такт · W — топрок · A/D — tutting · Space — 99 · Q — фриз · R — выйти";
  }
  // The battle's player-specific controller takes precedence over the shared
  // last-input signal: player 2 may be on keyboard while player 1 has a pad.
  if (controls !== "keyboard") return over ? "X — выйти из зала" : "Стик вверх — топрок · влево/вправо — tutting · A — 99 · LB — фриз · X — передать ход · B — выйти";
  if (kind === "touch") return over ? "Готово — выйти из зала" : "Топрок · Tutting ←/→ · 99 · Фриз · Ход — передать ход · Выход";
  return over ? "E — выйти из зала" : "W — топрок · A/D — tutting · Space — 99 · Q — фриз · E — передать ход · R — выйти";
}


export function hallActions(controls: "keyboard" | "pad1" | "pad2", kind: IslandInputKind, solo: boolean, over: boolean) {
  if (over) return islandDanceText(controls, kind, true, solo);
  if (controls !== "keyboard") return "Стик ↑ шаг · ← → руки · A 99 · LB фриз · " + (solo ? "R3 показ" : "X ход") + " · B выход";
  if (kind === "touch") return "Касание · стик ← → руки · кнопки движений";
  return "W шаг · A/D руки · Space 99 · Q фриз · " + (solo ? "" : "E ход · ") + "R выход";
}

// The embedded host owns persistence and Panda; standalone has local HUD.
export type PlanetControlIntro = "island" | "bike" | "dance" | "race" | "supaflex" | "orbis";
export function requestPandaControls(level: PlanetControlIntro, assignedKind?: IslandInputKind) {
  const host = (window as Window & { BCMDialogue?: { hideControlsFor?: (level: string) => void; showControls?: (level: string, kind?: IslandInputKind) => boolean } }).BCMDialogue;
  // The hall keeps its own live instructions. Only dismiss a previous
  // island tutorial, never a dialogue or a manual Settings request.
  if (level === "dance") {
    host?.hideControlsFor?.("island");
    host?.hideControlsFor?.("bike");
    return false;
  }
  return host?.showControls?.(level, assignedKind) ?? false;
}
export function islandIntroContext(live: boolean, playing: boolean, ready: boolean,
  mode: "foot" | "bike", dance: "keyboard" | "pad1" | "pad2" | null, carpet: boolean, input: IslandInputKind) {
  if (!live || !playing || !ready) return null;
  if (dance) return { level: "dance" as const, assignedKind: (dance === "keyboard" ? input === "touch" ? "touch" : "pointer" : "pad") as IslandInputKind };
  if (carpet && mode === "bike") return null;
  return { level: mode === "bike" ? "bike" as const : "island" as const, assignedKind: undefined };
}
export function raceControlText(kind: IslandInputKind) {
  if (kind === "pad") return "Гонка: стик — руль, RT — газ, LT — тормоз, A/RB — дрифт, B — ручник, X — предмет, Y — камера, R3 — на трассу, Start — пауза.";
  if (kind === "touch") return "Гонка: стик — руль, TILT — наклоны. «Ручник» — резкий поворот, «На трассу» — возврат.";
  return "Гонка: WASD — газ, тормоз и руль, Shift — дрифт, Z — ручник, E — предмет, V — камера, R — на трассу, Esc — пауза.";
}
export function raceItemControlText(kind: IslandInputKind) {
  return kind === "pad" ? "X — использовать" : kind === "touch" ? "«Предмет» — использовать" : "E или Ctrl — использовать";
}

// Keep actions that have a meaning in the current mode. The carpet climbs
// immediately, whereas the bike needs flight mode before it can climb.
export function islandTouchActions(riding: boolean, flight: boolean, carpet: boolean) {
  const tape = { code: "KeyV", label: "Кассета" };
  const boost = { code: "ShiftLeft", label: "Форсаж" };
  const exit = { code: "KeyF", label: "Выйти" };
  const up = { code: "Space", label: "Выше" };
  const down = { code: "KeyQ", label: "Ниже" };
  if (!riding) return {
    buttons: [{code:"Space",label:"Прыжок",primary:true},{code:"KeyE",label:"Взять"},{code:"KeyF",label:"Сесть"}],
    extras: [tape,{code:"KeyC",label:"Настроение"}]
  };
  if (carpet) return {
    buttons: [{code:"KeyX",label:"Огонь",primary:true},up,down,exit],
    extras: [tape,{code:"KeyE",label:"Действие"},boost]
  };
  return {
    buttons: [{...boost,primary:true},...(flight ? [up,down] : []),exit],
    extras: [tape]
  };
}

export function danceTouchButtons(solo: boolean, over: boolean) {
  if (over) return [{ code:"KeyE", label:"Готово", primary:true }];
  return [
    { code:"Space", label:"99", primary:true },
    { code:"KeyW", label:"Топрок" },
    { code:"KeyQ", label:"Фриз" },
    ...(solo ? [] : [{ code:"KeyE", label:"Ход" }]),
    { code:"KeyR", label:"Выход" },
  ];
}
