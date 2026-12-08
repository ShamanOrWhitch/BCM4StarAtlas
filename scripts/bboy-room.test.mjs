// IDEA-075: camera bounds across full orbit and zoom. Real browser: scripts/bboy-room-probe.mjs.
import {test} from "node:test";
import assert from "node:assert/strict";
import "./lib/first-planet-sim.mjs";
const {roomCameraPosition} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
test("orbit, steep pitch and zoom stay in the room",()=>{
  for(let yaw=0;yaw<=Math.PI*4;yaw+=.05)for(const p of [-5,-.25,0,1.3,5])for(const r of [-100,2,5,9,100]){
    const [x,y,z]=roomCameraPosition(yaw,p,r);
    assert.ok(Math.abs(x)<=5.7&&y>=.3&&y<=4.2&&Math.abs(z)<=4.7,"camera escaped the room");
  }
  assert.deepEqual(roomCameraPosition(0,0,100),[0,1.15,4.7]);
  assert.deepEqual(roomCameraPosition(0,0,-100),[0,1.15,2]);
});
