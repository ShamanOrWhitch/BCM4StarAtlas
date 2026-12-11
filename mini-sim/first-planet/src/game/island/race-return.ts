import type { Sim } from "./sim";
// Session handoff, not a second live scene or a new save database. Keep simulation
// data and cargo scheduler, never renderer, input, survival lease or boarding callbacks.
export function captureIslandReturn(sim:Sim){
  sim.persist();
  const {x,y,z,yaw,bikeX,bikeZ,bikeYaw,mode,flightMode,daySeconds,cargoEvent,cargoRewardFor,
    crystals,key,fires,quests,relay,coins,chest,tapes,selectedTape,tapeUrl,tapeTitle,
    body,carpet,mood,tale}=sim;
  return {seed:sim.seed,planetContent:sim.content,x,y,z,yaw,bikeX,bikeZ,bikeYaw,mode,flightMode,
    daySeconds,cargoEvent,cargoRewardFor,crystals:crystals.slice(),key,fires:fires.slice(),
    quests:{...quests},relay:{...relay},coins,chest,tapes:tapes.slice(),selectedTape,tapeUrl,tapeTitle,
    body,carpet,mood,tale,tapePhase:sim.tapePhase==="playing"?"paused" as const:sim.tapePhase};
}
export type IslandRaceReturn=ReturnType<typeof captureIslandReturn>;
export function restoreIslandReturn(sim:Sim,snapshot:IslandRaceReturn){
  if(sim.seed!==snapshot.seed||sim.content!==snapshot.planetContent)return false;
  const {seed,planetContent,carpet,...data}=snapshot;
  // Rebind the ground query to the new scene rather than carry an old scene callback.
  if(sim.carpet&&carpet)sim.carpet={...carpet,ground:sim.carpet.ground};
  Object.assign(sim,data,{depart:false,towerEnter:false,vx:0,vz:0,vy:0,speed:0,
    steer:0,engineForward:0,engineVertical:0,shipTouchdown:null});
  sim.rebuild();
  sim.refreshPrompt();
  return true;
}
