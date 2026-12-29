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

test("Solo on opus opens studio with four bounded maps and keeps the battle hall", async () => {
  const {danceTheme} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  assert.equal(danceTheme("opus","solo"),"studio");
  assert.equal(danceTheme("opus","battle"),"opus");
  await checkStudio("studio");
});

async function checkStudio(id){
  const {furnishStudio}=await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  const {Group,Box3,Matrix4,Vector3}=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const group=new Group();
  furnishStudio(group,id);
  const batch=group.children.find(child=>child.isInstancedMesh);
  for(const child of group.children.filter(child=>child!==batch)){
    const bounds=new Box3().setFromObject(child);
    assert.ok(bounds.max.x<=-3||bounds.min.x>=3||bounds.max.z<=-3||bounds.min.z>=3);
  }
  assert.ok(batch.isInstancedMesh && batch.count>30);
  for(let i=0;i<batch.count;i++){
    const matrix=new Matrix4();
    batch.getMatrixAt(i,matrix);
    const bounds=new Box3(new Vector3(-.5,-.5,-.5),new Vector3(.5,.5,.5)).applyMatrix4(matrix);
    assert.ok(bounds.max.x<=-3||bounds.min.x>=3||bounds.max.z<=-3||bounds.min.z>=3,"furniture inside mat");
  }
  const base=new URL("../mini-sim/first-planet/mesh/library/bboy_hall/themes/"+id+"/",import.meta.url);
  const manifest=JSON.parse(readFileSync(new URL("theme.json",base),"utf8"));
  for(const role of ["floor","wall","mat","stickers"]){
    const png=readFileSync(new URL(manifest.materials[role].map,base));
    assert.deepEqual(roomTextureSize(role,png.readUInt32BE(16),png.readUInt32BE(20)),role==="stickers"?[512,256]:[256,256]);
  }
}

test("Solo on ioki opens street with four bounded maps and keeps the battle hall", async () => {
  const {danceTheme} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  assert.equal(danceTheme("ioki","solo"),"street");
  assert.equal(danceTheme("ioki","battle"),"ioki");
  await checkStudio("street");
});

test("Solo on akenat opens loft with four bounded maps and keeps the battle hall", async () => {
  const {danceTheme} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  assert.equal(danceTheme("akenat","solo"),"loft");
  assert.equal(danceTheme("akenat","battle"),"akenat");
  await checkStudio("loft");
});

test("Solo on pearce opens gallery with four bounded maps and keeps the battle hall", async () => {
  const {danceTheme} = await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  assert.equal(danceTheme("pearce","solo"),"gallery");
  assert.equal(danceTheme("pearce","battle"),"pearce");
  await checkStudio("gallery");
});

test("portrait keeps the teacher and mirror in frame without changing the landscape lens",async()=>{
  const {roomFov}=await import("../mini-sim/first-planet/src/game/bboy/room.ts");
  assert.equal(roomFov(812/375),58);
  const aspect=375/812, halfWidth=aspect*Math.tan(roomFov(aspect)*Math.PI/360);
  const [,y,z]=roomCameraPosition(0,.24,5);
  for(const [x,height,depth] of [[-2.45,1.9,-2.2],[4.39,3.26,-4.7],[-4.39,3.26,-4.7]]){
    const pitch=Math.atan2(y-1.15,z);
    assert.ok(((z-depth)*Math.cos(pitch)+(y-height)*Math.sin(pitch))*halfWidth>Math.abs(x));
  }
});

test("JahMan leaves the outside name tag behind and gets it back after dancing",()=>{
  const scene=readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts",import.meta.url),"utf8");
  assert.match(scene,/jahmanLabel = makeLabel\(JAHMAN.name\)/);
  assert.match(scene,/danceRoom.scene.add\(jahmanPivot\);\s*if \(jahmanLabel\) jahmanLabel.visible = false/);
  assert.match(scene,/scene.add\(jahmanPivot\);\s*if \(jahmanLabel\) jahmanLabel.visible = true/);
});
