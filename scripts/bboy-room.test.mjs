// IDEA-075: camera bounds across full orbit and zoom. Real browser: scripts/bboy-room-probe.mjs.
import {test} from "node:test";
import assert from "node:assert/strict";
import {existsSync,readFileSync} from "node:fs";
import "./lib/first-planet-sim.mjs";
const {roomCameraPosition,RETRO_ROOM_PROPS,roomTextureSize} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
test("orbit, steep pitch and zoom stay in the room",()=>{
  for(let yaw=0;yaw<=Math.PI*4;yaw+=.05)for(const p of [-5,-.25,0,1.3,5])for(const r of [-100,2,5,9,100]){
    const [x,y,z]=roomCameraPosition(yaw,p,r);
    assert.ok(Math.abs(x)<=5.7&&y>=.3&&y<=4.2&&Math.abs(z)<=4.7,"camera escaped the room");
  }
  assert.deepEqual(roomCameraPosition(0,0,100),[0,1.15,4.7]);
  assert.deepEqual(roomCameraPosition(0,0,-100),[0,1.15,2]);
});

test("T07: five authored props have wall-side positions outside the dance mat",()=>{
  assert.equal(RETRO_ROOM_PROPS.length,5);
  assert.equal(new Set(RETRO_ROOM_PROPS.map(p=>p.file)).size,5);
  for(const p of RETRO_ROOM_PROPS){
    assert.ok(existsSync(new URL("../mini-sim/first-planet/mesh/library/"+p.file,import.meta.url)));
    assert.ok(Math.abs(p.x)-.9>3&&Math.abs(p.x)+.9<6&&Math.abs(p.z)+.9<5);
  }
});

test("seven authored hall themes fit the GPU texture budget and reference real material maps",()=>{
  assert.deepEqual(roomTextureSize("floor",512,512),[256,256]);
  assert.deepEqual(roomTextureSize("stickers",1024,512),[512,256]);
  assert.deepEqual(roomTextureSize("mat",64,64),[64,64]);
  assert.equal(roomTextureSize("floor",2048,512),null);
  assert.equal(roomTextureSize("floor",0,0),null);
  for(const id of ["base","first","akenat","fable","opus","pearce","ioki"]){
    const base=new URL("../mini-sim/first-planet/mesh/library/bboy_hall/themes/"+id+"/",import.meta.url);
    const manifest=JSON.parse(readFileSync(new URL("theme.json",base),"utf8"));
    for(const role of ["floor","wall","mat","stickers"]){
      const png=readFileSync(new URL(manifest.materials[role].map,base));
      assert.deepEqual(roomTextureSize(role,png.readUInt32BE(16),png.readUInt32BE(20)),role==="stickers"?[512,256]:[256,256]);
    }
    assert.equal(manifest.materials.stickers.alpha,true);
  }
});
