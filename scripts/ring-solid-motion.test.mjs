import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const code=readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js",import.meta.url),"utf8");
const animate=Function("window",code.slice(code.indexOf("function animateRingPilot("),code.indexOf("function makePlayerSprite("))+";return animateRingPilot")({
  BCMCrewCore:{crewBeamWeaponProfile:()=>null,poseCrewSolid(){}},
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
