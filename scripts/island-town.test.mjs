import test from "node:test";
import assert from "node:assert/strict";
import * as THREE from "../mini-sim/first-planet/node_modules/three/build/three.module.js";
import {townBoxes} from "../mini-sim/first-planet/src/game/island/town-boxes.ts";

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
