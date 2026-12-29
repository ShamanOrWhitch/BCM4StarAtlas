// BUG-076: real readPad() and pilotShot(), with a synthetic standard pad and clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
test("RT fires at the pilot cooldown, releases, and leaves other controls intact", () => {
  const poll = src.slice(src.indexOf("  function holdHasFlight() {"), src.indexOf("  function tiltLook()"));
  const gun = src.slice(src.indexOf("  let pilotShotCd = 0;"), src.indexOf("  window.BCMiniSimPilotShot = pilotShot;"));
  const run = new Function(poll + gun + `
    return (function() {
      let shots = 0, opened = 0, settings = 0, hold = false;
      const pad = {index:-1, prev:[]}, running = true, tactics={active:false,padBlocked:false};
      const buttons = Array.from({length:17},()=>({pressed:false,value:0}));
      const navigator = {getGamepads:()=>[{axes:[0,0,0,0],buttons}]};
      const window = {BCMDeepSpaceWarpToggle:()=>opened++};
      const document = {getElementById:()=>hold?{}:null};
      const root={classList:{contains:()=>false}};
      const tryTransferDock=()=>false;
      const dz = x=>x, openDoor=()=>{},returnToStart=()=>{},toggleCinemaFocus=()=>{},tryPortal=()=>{},toggleSettings=()=>settings++,resetCurrentRoom=()=>{};
      const shipBolt=()=>{shots++; return true;};
      // Rebind the extracted functions inside the harness' lexical scope.
      ` + poll + gun + `
      const set=(n,v)=>{buttons[n]={pressed:v,value:+v}};
      const step=dt=>{pilotShotCd=Math.max(0,pilotShotCd-dt); readPad()};
      set(7,true);step(0); const first=shots, vertical=pad.vert;
      step(0.1);step(0.1); const early=shots;
      step(0.16);const repeated=shots;
      set(7,false);step(1);const released=shots;
      set(12,true);set(5,true);set(3,true);set(9,true);step(0);const up=pad.vert,roll=pad.roll;
      set(12,false);set(6,true);step(0);const down=pad.vert;
      hold=true;set(7,true);step(1);
      return {first,vertical,early,repeated,released,up,roll,down,opened,settings,holdShots:shots};
    })();
  `);
  assert.deepEqual(run(), {first:1,vertical:0,early:1,repeated:2,released:2,up:1,roll:1,down:-1,opened:1,settings:1,holdShots:2});
});

// Owner 09.12.2026 (live on 0.17.16): A fires as RT does (not on the open Warp map, where A is START WARP);
// B no longer sends the ship home, only Back restarts; a left-stick press swaps into a parked craft, else the portal;
// the door remote moves to D-pad down.
test("A fires, B stays, Back restarts, L3 swaps craft before the portal", () => {
  const poll = src.slice(src.indexOf("  function holdHasFlight() {"), src.indexOf("  function tiltLook()"));
  const gun = src.slice(src.indexOf("  let pilotShotCd = 0;"), src.indexOf("  window.BCMiniSimPilotShot = pilotShot;"));
  const run = new Function(`
    let shots = 0, homes = 0, resets = 0, doors = 0, portals = 0, swaps = 0, dockNear = false, warpOpen = false;
    const pad = {index:-1, prev:[]}, running = true, tactics={active:false,padBlocked:false};
    const buttons = Array.from({length:17},()=>({pressed:false,value:0}));
    const navigator = {getGamepads:()=>[{axes:[0,0,0,0],buttons}]};
    const window = {BCMDeepSpaceWarpToggle:()=>{}};
    const document = {getElementById:()=>null};
    const root = {classList:{contains:(c)=>c === "bcm-warp-open" && warpOpen}};
    const dz = x=>x, toggleCinemaFocus=()=>{}, toggleSettings=()=>{};
    const openDoor=()=>doors++, returnToStart=()=>homes++, resetCurrentRoom=()=>resets++, tryPortal=()=>portals++;
    const tryTransferDock=()=>{ if (!dockNear) return false; swaps++; return true; };
    const shipBolt=()=>{shots++; return true;};
    ` + poll + gun + `
    const set=(n,v)=>{buttons[n]={pressed:v,value:+v}};
    const tap=(n)=>{pilotShotCd=0; set(n,true); readPad(); set(n,false); readPad();};
    tap(0); const aShot = shots;
    warpOpen = true; tap(0); const aOnMap = shots - aShot; warpOpen = false;
    tap(1); const bHome = homes, bReset = resets;
    tap(8); const backReset = resets;
    tap(10); const l3Far = {portals, swaps};
    dockNear = true; tap(10); const l3Near = {portals, swaps};
    tap(13); const dpadDoor = doors;
    return {aShot, aOnMap, bHome, bReset, backReset, l3Far, l3Near, dpadDoor};
  `);
  assert.deepEqual(run(), {aShot:1, aOnMap:0, bHome:0, bReset:0, backReset:1, l3Far:{portals:1, swaps:0}, l3Near:{portals:1, swaps:1}, dpadDoor:1});
});

test("strategy owns A/RT and a held trigger after returning to pilot is consumed",()=>{
 const poll=src.slice(src.indexOf("  function holdHasFlight() {"),src.indexOf("  function tiltLook()"));
 const gun=src.slice(src.indexOf("  let pilotShotCd = 0;"),src.indexOf("  window.BCMiniSimPilotShot = pilotShot;"));
 const run=new Function(`
  let shots=0,portals=0;
  const running=true,tactics={active:true,padBlocked:false},pad={index:-1,prev:[]};
  const buttons=Array.from({length:17},()=>({pressed:false,value:0}));
  const navigator={getGamepads:()=>[{axes:[0,0,0,0],buttons}]},window={},document={getElementById:()=>null};
  const root={classList:{contains:()=>false}},dz=x=>x,shipBolt=()=>{shots++;return true;};
  const openDoor=()=>{},toggleCinemaFocus=()=>{},tryPortal=()=>portals++,tryTransferDock=()=>false,toggleSettings=()=>{},resetCurrentRoom=()=>{};
  `+poll+gun+`
  buttons[0].pressed=true;buttons[7].value=.8;buttons[10].pressed=true;readPad();
  const strategy=shots,portal=portals;
  tactics.active=false;tactics.padBlocked=true;readPad();const held=shots;
  buttons[0].pressed=false;buttons[7].value=0;buttons[10].pressed=false;tactics.padBlocked=false;readPad();
  buttons[7].value=.8;readPad();return {strategy,portal,held,resumed:shots};
 `);
 assert.deepEqual(run(),{strategy:0,portal:0,held:0,resumed:1});
});

// BUG-128: T, the mouse and a pad tap made while the gun rests give their shot once it is ready.
test("a press during the cooldown waits for the gun, once, and is dropped by the hold, the map and strategy", () => {
  const poll = src.slice(src.indexOf("  function holdHasFlight() {"), src.indexOf("  function tiltLook()"));
  const gun = src.slice(src.indexOf("  let pilotShotCd = 0;"), src.indexOf("  window.BCMiniSimPilotShot = pilotShot;"));
  const run = new Function(`
    let shots = 0, hold = false, warpOpen = false;
    const pad = {index:-1, prev:[]}, running = true, tactics = {active:false,padBlocked:false};
    const buttons = Array.from({length:17},()=>({pressed:false,value:0}));
    const navigator = {getGamepads:()=>[{axes:[0,0,0,0],buttons}]}, window = {};
    const document = {getElementById:()=>hold?{}:null}, root = {classList:{contains:()=>warpOpen}};
    const dz = x=>x, shipBolt=()=>{shots++; return true;};
    const openDoor=()=>{},toggleCinemaFocus=()=>{},tryPortal=()=>{},tryTransferDock=()=>false,toggleSettings=()=>{},resetCurrentRoom=()=>{};
    ` + poll + gun + `
    const rest = (n) => { for (let i=0;i<n;i+=1) stepPilotGun(0.033); };
    const count = (work) => { rest(60); shots = 0; work(); return shots; };
    return {
      single: count(()=>{pilotTrigger();rest(60);}),
      twoTaps: count(()=>{pilotTrigger();rest(2);pilotTrigger();rest(60);}),
      manyTaps: count(()=>{pilotTrigger();for(let i=0;i<4;i+=1)pilotTrigger();rest(60);}),
      early: count(()=>{pilotTrigger();pilotTrigger();rest(9);}),
      padTap: count(()=>{pilotTrigger();buttons[7].value=1;readPad();buttons[7].value=0;readPad();rest(60);}),
      padHeld: count(()=>{buttons[7].value=1;for(let i=0;i<5;i+=1){rest(1);readPad();}buttons[7].value=0;readPad();rest(60);}),
      hold: count(()=>{pilotTrigger();pilotTrigger();hold=true;rest(60);hold=false;}),
      map: count(()=>{pilotTrigger();pilotTrigger();warpOpen=true;rest(60);warpOpen=false;}),
      strategy: count(()=>{pilotTrigger();pilotTrigger();tactics.active=true;rest(60);tactics.active=false;})
    };
  `);
  assert.deepEqual(run(), {single:1, twoTaps:2, manyTaps:2, early:1, padTap:2, padHeld:1, hold:1, map:1, strategy:1});
});
