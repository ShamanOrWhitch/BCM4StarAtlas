/* PLANET-CORE: independent, event-driven planetary world phases.
   Phase numbers identify states, never a required order. No wall-clock auto-advance.
   Storage is local expedition history, not shared multiplayer authority. */
(function(root){
  "use strict";
  const KEY="bcm-planet-phases-v1";
  const PLANETS=["first","akenat","pearce","ioki","fable","opus","orbis","sirius"];
  const common={labels:{1:"Открытый мир",2:"Исследование планеты",3:"Связи с жителями и станциями"},
    edges:[
      {from:[1,3],to:2,event:"surface-explored"},
      {from:[1,3],to:2,event:"tower-route-completed"},
      {from:[1,2],to:3,event:"local-milestone"}
    ]};
  // Provisional gameplay graph, not the author's exact future plot.
  const sirius={labels:{1:"Мир детей и игр",2:"Помощь детям",3:"Школа магов",4:"Зомби-апокалипсис",5:"Развитие игрового мира"},
    edges:[
      {from:[1,3,5],to:2,event:"help-children"},
      {from:[1,2,5],to:3,event:"school-lesson"},
      {from:[2,3],to:4,event:"story-outbreak"},
      {from:[2,3],to:5,event:"world-game-restored"},
      {from:[4],to:5,event:"story-recovery"}
    ]};
  function idFor(value){
    const id=String(value??"").toLowerCase().trim();
    if(id==="sirius-school"||id==="сириус")return "sirius";
    const canonical=root.BCMPlanetIds?.idFrom?.(id)||id;
    return PLANETS.includes(canonical)?canonical:null;
  }
  function profile(id){return id==="sirius"?sirius:common;}
  let memory={};
  function load(){
    try{const raw=root.localStorage?.getItem(KEY);if(raw){const data=JSON.parse(raw);if(data&&typeof data==="object"&&!Array.isArray(data))memory=data;}}catch{}
    return memory;
  }
  function save(data){memory=data;try{root.localStorage?.setItem(KEY,JSON.stringify(data));}catch{}}
  function clean(id,r){
    const p=profile(id),valid=v=>Object.hasOwn(p.labels,v);
    const phase=valid(r?.phase)?Number(r.phase):1;
    const history=Array.isArray(r?.history)?r.history.filter(v=>valid(v)).map(Number).slice(-128):[1];
    if(history[history.length-1]!==phase)history.push(phase);
    return {phase,visited:r?.visited===true,history,
      events:Array.isArray(r?.events)?r.events.filter(v=>typeof v==="string").slice(-256):[]};
  }
  function read(value){
    const id=idFor(value);if(!id)return null;
    const r=clean(id,load()[id]);
    return {id,...r,label:profile(id).labels[r.phase]};
  }
  function visit(value){
    const id=idFor(value);if(!id)return false;
    const all=load(),r=clean(id,all[id]);if(r.visited)return false;
    r.visited=true;all[id]=r;save(all);return true;
  }
  function signal(value,event,occurrence=event){
    const id=idFor(value);if(!id||typeof event!=="string"||typeof occurrence!=="string"||!occurrence||occurrence.length>128)return false;
    const all=load(),r=clean(id,all[id]),key=event+":"+occurrence;
    const edge=profile(id).edges.find(e=>e.event===event&&e.from.includes(r.phase));
    if(!r.visited||!edge||r.events.includes(key))return false;
    r.phase=edge.to;r.history.push(edge.to);r.history=r.history.slice(-128);
    r.events.push(key);r.events=r.events.slice(-256);all[id]=r;save(all);return true;
  }
  function available(value){
    const r=read(value);return r?profile(r.id).edges.filter(e=>e.from.includes(r.phase)).map(e=>({event:e.event,to:e.to})): [];
  }
  root.BCMPlanetPhases=Object.freeze({idFor,read,visit,signal,available});
})(typeof window!=="undefined"?window:globalThis);
