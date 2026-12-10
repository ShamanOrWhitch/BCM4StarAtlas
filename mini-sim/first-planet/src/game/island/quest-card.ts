import { planetIdFrom } from "./planet";
import { planetContent, type Slot } from "./content";
import { TAPES } from "./terrain";

// One card per requested planet; the existing quest and reward remain authoritative.
export const QUEST_CARD_PLANETS = ["akenat","pearce","ioki","fable","opus"] as const;
type CardPlanet = typeof QUEST_CARD_PLANETS[number];
const PLAN: Record<CardPlanet,{id:string;slot:Slot;hazard:string;moral:string}> = {
  akenat:{id:"akenat-archive",slot:"orr",hazard:"Безопасный порт",moral:"Внимание открывает путь"},
  pearce:{id:"pearce-archive",slot:"orr",hazard:"Ночной холод и вода",moral:"Сохраняй память и доверие"},
  ioki:{id:"ioki-archive",slot:"orr",hazard:"Низкая гравитация",moral:"Сдержи обещание"},
  fable:{id:"fable-archive",slot:"orr",hazard:"Реакция живой планеты",moral:"Наблюдай, не разрушая"},
  opus:{id:"opus-archive",slot:"orr",hazard:"Пустыня",moral:"Помогай восстанавливать"}
};
export type QuestCardState = {
  quests: Record<Slot,"new"|"go"|"done">;
  ready:(slot:Slot)=>boolean;
  tapes:readonly string[];
};
export function planetQuestCard(planet:unknown,state:QuestCardState) {
  const id=planetIdFrom(planet);
  if(!id||!Object.hasOwn(PLAN,id))return null;
  const plan=PLAN[id as CardPlanet],resident=planetContent(id).residents[plan.slot];
  const tape=TAPES.find(t=>t.source==="quest"&&t.planet===id&&t.quest===plan.slot);
  const status=state.quests[plan.slot],done=status==="done";
  const acquired=done||state.ready(plan.slot);
  const steps=[
    {label:"Поговорить: "+resident.name,done:status!=="new"||done},
    {label:(resident.kind==="relay"?"Передать: ":resident.kind==="light"?"Зажечь: ":"Найти: ")+resident.item,done:acquired},
    {label:"Вернуться: "+resident.name,done},
    ...(tape?[{label:"Кассета: "+tape.title,done:done&&state.tapes.includes(tape.id)}]:[])
  ];
  return {id:plan.id,planet:id,slot:plan.slot,title:resident.title,hazard:plan.hazard,moral:plan.moral,
    item:resident.item,reward:tape?.title??resident.closed,steps,completed:steps.filter(s=>s.done).length};
}
