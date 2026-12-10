import type { IslandInputKind } from "../island/control-hints";
export function orbisHints(kind:IslandInputKind) {
  if(kind==="pad")return {flight:"Левый стик — полёт · правый ↑/↓ — высота · A — огонь · B — взлом · RT/LT — тяга/назад · RB — форсаж · X/LB — сдвиг · Y — вниз",orbit:"Стик — обзор · LB/RB — корабль",land:"A / Start",back:"B",next:"A / Start",restart:"Y",stuck:"Y или A / Start",reset:"Back",leave:"Start",pause:"",resume:"Start",hack:"B",spells:"Крестовина ↑ — применить · ←/→ — выбор",move:"Крестовина / левый стик — ход",disk:"RB"};
  if(kind==="touch")return {flight:"Касанием доступны экранные действия; для полёта нужен геймпад или клавиатура.",orbit:"Коснись точки на шаре · корабль через список",land:"",back:"",next:"",restart:"",stuck:"Кнопка «Комната заново»",reset:"",leave:"",pause:"",resume:"",hack:"",spells:"Для заклинаний нужен геймпад или клавиатура",move:"Экранный стик — ход",disk:"Дискета"};
  return {flight:"W/S — тяга · A/D — поворот · R/F — высота · Пробел — огонь · Shift — форсаж · E/Q — сдвиг",orbit:"Мышь — точка на шаре · WASD / стрелки — обзор",land:"Enter / Space",back:"Esc",next:"Enter / Space",restart:"R",stuck:"R или Enter",reset:"Backspace",leave:"Esc",pause:"P",resume:"P",hack:"H",spells:"G — применить · Z/C — выбор",move:"Стрелки / WASD — ход",disk:"Пробел"};
}
export function hintSuffix(label:string){return label?" ("+label+")":"";}
