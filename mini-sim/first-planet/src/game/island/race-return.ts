import type { Sim } from "./sim";
import { createCrabHerd } from "./crab";
// Session handoff, not a second live scene or a new save database. Keep simulation
// data and cargo scheduler, never renderer, input, survival lease or boarding callbacks.
export function captureIslandReturn(sim:Sim){
  sim.persist();
  const {x,y,z,yaw,bikeX,bikeZ,bikeYaw,mode,flightMode,daySeconds,cargoEvent,cargoRewardFor,
    crystals,key,fires,quests,relay,coins,chest,tapes,selectedTape,tapeUrl,tapeTitle,
    body,carpet,mood,tale}=sim;
  return {seed:sim.seed,journeyKey:sim.journeyKey,planetContent:sim.content,herd:sim.herd.snapshot(),escort:sim.escort?{...sim.escort}:null,x,y,z,yaw,bikeX,bikeZ,bikeYaw,mode,flightMode,
    daySeconds,cargoEvent,cargoRewardFor,crystals:crystals.slice(),key,fires:fires.slice(),
    quests:{...quests},relay:{...relay},coins,chest,tapes:tapes.slice(),selectedTape,tapeUrl,tapeTitle,
    body,carpet,mood,tale,tapePhase:sim.tapePhase==="playing"?"paused" as const:sim.tapePhase};
}
export type IslandRaceReturn=ReturnType<typeof captureIslandReturn>;
export function restoreIslandReturn(sim:Sim,snapshot:IslandRaceReturn){
  if(sim.seed!==snapshot.seed||sim.journeyKey!==snapshot.journeyKey||sim.content!==snapshot.planetContent)return false;
  const {seed,journeyKey,planetContent,carpet,herd,escort,...data}=snapshot;
  sim.herd=createCrabHerd(seed,data.crystals,herd);
  sim.escort=escort?{...escort}:null;
  // Rebind the ground query to the new scene rather than carry an old scene callback.
  if(sim.carpet&&carpet)sim.carpet={...carpet,ground:sim.carpet.ground};
  Object.assign(sim,data,{depart:false,towerEnter:false,vx:0,vz:0,vy:0,speed:0,
    steer:0,engineForward:0,engineVertical:0,shipTouchdown:null});
  sim.rebuild();
  sim.refreshPrompt();
  return true;
}
