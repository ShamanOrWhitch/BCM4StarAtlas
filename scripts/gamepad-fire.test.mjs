// BUG-076: real readPad() and pilotShot(), with a synthetic standard pad and clock.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const src = readFileSync(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
test("RT fires at the pilot cooldown, releases, and leaves other controls intact", () => {
  const poll = src.slice(src.indexOf("  function readPad() {"), src.indexOf("  function tiltLook()"));
  const gun = src.slice(src.indexOf("  let pilotShotCd = 0;"), src.indexOf("  window.BCMiniSimPilotShot = pilotShot;"));
  const run = new Function(poll + gun + `
    return (function() {
      let shots = 0, opened = 0, settings = 0, hold = false;
      const pad = {index:-1, prev:[]}, running = true;
      const buttons = Array.from({length:17},()=>({pressed:false,value:0}));
      const navigator = {getGamepads:()=>[{axes:[0,0,0,0],buttons}]};
      const window = {BCMDeepSpaceWarpToggle:()=>opened++};
      const document = {getElementById:()=>hold?{}:null};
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
