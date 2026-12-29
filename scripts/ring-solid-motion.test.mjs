import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js",import.meta.url),"utf8");
// The climb itself is Crew Core's own code, not a stand-in.
const game={console};game.window=game;runInNewContext(readFileSync(new URL("../mini-sim/assets/js/crew-core.js",import.meta.url),"utf8"),game);
const {mantleCrewSolid}=game.BCMCrewCore;
const animate=Function("window",code.slice(code.indexOf("function animateRingPilot("),code.indexOf("function makePlayerSprite("))+";return animateRingPilot")({
  BCMCrewCore:{mantleCrewSolid,crewBeamWeaponProfile:()=>null,poseCrewSolid(){}},
  BCMCrewRig:{stepPhase:()=>0,walkPose:()=>({bob:0,hipL:0,hipR:0,kneeL:0,kneeR:0,armL:0,armR:0,footL:0,footR:0})}
});
test("Ring Crew extends both legs before touchdown without changing physics",()=>{
  for(const facing of [-1,1]){
    const joints={shin_L:{rotation:{}},shin_R:{rotation:{}}};
    const p={body3D:{joints,model:{position:{set(){}},rotation:{}},stride:0},worldY:2,worldX:0,facing,sprite:{visible:true},rims:[]};
    function sample(vy){
      p.vy=vy;animate(p,1/60,0);
      assert.equal(p.vy,vy);assert.equal(p.worldY,2);
      return Object.values(joints).map(j=>j.rotation.x);
    }
    const up=sample(5),down=sample(-6);
    assert.ok(down.every((a,i)=>a>0&&a<up[i]-.3),"knees open during descent");
    p.grounded=true;
    assert.ok(sample(0).every(x=>x===0));
  }
});
test("the 3D firing arm recoils and returns for both facings",()=>{
  let back=0;
  const move=Function("window",code.slice(code.indexOf("function animateRingPilot("),code.indexOf("function makePlayerSprite("))+";return animateRingPilot")({
    BCMCrewCore:{mantleCrewSolid,crewBeamWeaponProfile:()=>({}),crewHeldWeaponPose:()=>({back,support:1}),poseCrewSolid(){}},
    BCMCrewRig:{stepPhase:()=>0,walkPose:()=>({bob:0})}
  });
  for(const facing of [-1,1]){
    const arm={rotation:{}},joint=facing>0?"upper_arm_R":"upper_arm_L";
    const p={body3D:{joints:{[joint]:arm},model:{position:{set(){}},rotation:{}},stride:0},grounded:true,worldY:0,worldX:0,facing,sprite:{visible:true},rims:[]};
    const sample=x=>{back=x;move(p,1/60,0);return arm.rotation.x;};
    const idle=sample(0);
    assert.ok(sample(.04)>idle+.05,"shoulder follows recoil");
    assert.equal(sample(0),idle);
  }
});

test("Ring 3D wrists meet the lip for both facings and body scales",()=>{
  const scope={};runInNewContext(readFileSync(new URL("../mini-sim/assets/js/three.min.js",import.meta.url),"utf8"),scope);
  const THREE=scope.THREE;
  for(const facing of [-1,1])for(const scale of [1,.48]){
    const model=new THREE.Group(),joints={};
    model.scale.setScalar(scale);
    for(const side of ["L","R"]){
      let parent=model;
      for(const [part,y] of [["upper_arm",1.38],["forearm",-.29],["hand",-.245]]){
        const bone=joints[part+"_"+side]=new THREE.Group();
        parent.add(bone);bone.position.y=y;parent=bone;
      }
    }
    for(const [name,y] of [["torso",.93],["head",1.55]]){joints[name]=new THREE.Group();model.add(joints[name]);joints[name].position.y=y;}
    for(const side of ["L","R"]){
      let parent=model;
      for(const [part,y] of [["thigh",.93],["shin",-.43],["foot",-.32]]){
        const bone=joints[part+"_"+side]=new THREE.Group();
        parent.add(bone);bone.position.y=y;parent=bone;
      }
    }
    const hang={edgeX:4+facing*.34*scale,top:2+1.24*scale,dir:facing};
    const p={body3D:{model,joints,phase:0,stride:0},hang,facing,worldX:4,worldY:2,sprite:{visible:true},rims:[]};
    animate(p,1/60,0);
    for(const side of ["L","R"]){
      const v=joints["hand_"+side].getWorldPosition(new THREE.Vector3());
      assert.ok(Math.hypot(v.x-hang.edgeX,v.y-hang.top)<.001,"wrist must touch ledge");
    }
  }
});
import {runInNewContext} from "node:vm";
