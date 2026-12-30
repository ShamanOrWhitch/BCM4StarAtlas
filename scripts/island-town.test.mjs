import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../mini-sim/first-planet/node_modules/three/build/three.module.js";
import {dressFacade,townBoxes} from "../mini-sim/first-planet/src/game/island/town-boxes.ts";

test("town batches keep dimensions, materials and separate doors and release instance buffers",()=>{
  const scene=new THREE.Scene(), wall=new THREE.MeshBasicMaterial(), path=new THREE.MeshBasicMaterial();
  const door=new THREE.Mesh(new THREE.BoxGeometry(),wall);
  scene.add(door);
  const town=townBoxes(scene);
  town.addBox(-4,1,5,2,4,.5,wall);
  town.addBox(4,1,5,2,4,.5,wall);
  town.addBox(0,0,-6,5,.06,3.6,path);
  town.build();
  const [,walls,road]=scene.children;
  assert.equal(scene.children.length,3);
  assert.equal(walls.count,2);
  assert.equal(walls.material,wall);
  assert.equal(road.material,path);
  const bounds=new THREE.Box3().setFromObject(walls);
  assert.deepEqual(bounds.min.toArray(),[-5,-1,4.75]);
  assert.deepEqual(bounds.max.toArray(),[5,3,5.25]);
  let releases=0;
  for(const batch of [walls,road])batch.addEventListener("dispose",()=>releases++);
  town.dispose();
  assert.equal(releases,2);
  assert.deepEqual(scene.children,[door]);
});

test("Fable and Twinsun façades clear the door and roof on every side",()=>{
  const home={id:"home",x:2,z:4,w:7.4,d:6.6,h:3.2,door:"w"};
  function panels(house,relief) {
    const out=[];
    dressFacade((...args)=>out.push(args),house,0,relief,"wood","shade","glass");
    return out;
  }
  assert.deepEqual(panels(home,"opus"),[]);
  assert.deepEqual(panels({...home,id:"hall"},"fable"),[]);
  for(const door of ["n","s","e","w"]){
    const house={...home,door};
    const valley=panels(house,"fable"),desert=panels(house,"twinsun");
    assert.equal(valley.filter(p=>p[6]==="glass").length,2);
    assert.equal(desert.filter(p=>p[6]==="glass").length,4);
    const coast=panels(house,"pearce");
    assert.equal(coast.filter(p=>p[6]==="glass").length,2);
    const vents=panels(house,"ioki");
    assert.equal(vents.filter(p=>p[4]===.12).length,8);
    for(const [x,y,z,w,h,d] of [...valley,...desert,...coast,...vents]){
      const alongX=door==="n"||door==="s";
      const face={n:z-4,s:4-z,e:x-2,w:2-x}[door];
      const depth=alongX?house.d:house.w;
      assert.ok(face>depth/2 && face+(alongX?d:w)/2<=depth/2+.35);
      assert.ok(y+h/2<=house.h+.001);
      assert.ok(y-h/2>=2.42 || (alongX?Math.abs(x-2)-w/2:Math.abs(z-4)-d/2)>1);
    }
  }
});

test("Kobalt scans until delivery, Orr's lock clears on turn-in, other worlds keep the base model",async()=>{
  const {equipOrr}=await import("../mini-sim/first-planet/src/game/island/orr-tools.ts");
  const root=new THREE.Group(), tracked=new Set();
  const track=mesh=>tracked.add(mesh);
  assert.equal(equipOrr(root,"opus",track),undefined);
  assert.equal(root.children.length,0);
  const scan=equipOrr(root,"fable",track);
  const key=equipOrr(root,"first",track);
  const dial=root.getObjectByName("cobalt-survey");
  const pack=root.getObjectByName("orr-archive");
  assert.ok([...dial.children,...pack.children].every(mesh=>tracked.has(mesh)));
  scan(1,false);
  assert.equal(dial.children.filter(mesh=>mesh.rotation.z!==0).length,1);
  scan(2,true);
  assert.ok(dial.children.every(mesh=>mesh.rotation.z===0));
  key(2,true);
  assert.equal(pack.children.filter(mesh=>!mesh.visible).length,2);
  key(3,false);
  assert.ok(pack.children.every(mesh=>mesh.visible));
  for(const mesh of tracked){mesh.geometry.dispose();mesh.material.dispose();}
});
