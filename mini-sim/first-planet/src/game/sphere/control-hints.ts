import type { IslandInputKind } from "../island/control-hints";
export function orbisHints(kind:IslandInputKind) {
  if(kind==="pad")return {flight:"Левый стик — тяга/сдвиг · правый — поворот и нос (на себя — вверх) · RT или A — огонь · LT — вниз · B — взлом · RB — форсаж",orbit:"Стик — обзор · LB/RB — корабль",land:"A / Start",back:"B",next:"A / Start",restart:"Y",stuck:"Y или A / Start",reset:"Back",leave:"Start",pause:"",resume:"Start",hack:"B",spells:"Крестовина ↑ — применить · ←/→ — выбор",move:"Крестовина / левый стик — ход",disk:"RB"};
  if(kind==="touch")return {flight:"Стик — тяга/поворот · Вверх/Вниз — высота · Огонь · Форсаж · Сдвиг · TILT — наклон телефона: поворот и нос",orbit:"Коснись точки на шаре · корабль через список",land:"",back:"",next:"",restart:"",stuck:"Кнопка «Комната заново»",reset:"",leave:"",pause:"",resume:"",hack:"",spells:"Выбери заклинание и нажми «Применить»",move:"Экранный стик — ход",disk:"Дискета"};
  return {flight:"Клик — мышь: поворот и нос, летим куда смотрим, ЛКМ — огонь, Esc — курсор · W/S — тяга · A/D — сдвиг · Q/E — поворот · R/F — высота · Пробел — огонь · Shift — форсаж",orbit:"Мышь — точка на шаре · WASD / стрелки — обзор",land:"Enter / Space",back:"Esc",next:"Enter / Space",restart:"R",stuck:"R или Enter",reset:"Backspace",leave:"Esc",pause:"P",resume:"P",hack:"H",spells:"G — применить · Z/C — выбор",move:"Стрелки / WASD — ход",disk:"Пробел"};
}
export function hintSuffix(label:string){return label?" ("+label+")":"";}

/** Only a real live flight, not briefing, orbital descent or puzzle, claims Panda. */
export function orbisIntroContext(live:boolean,phase:string|undefined,orbit:boolean,hack:boolean) {
  return live && phase==="fly" && !orbit && !hack;
}
