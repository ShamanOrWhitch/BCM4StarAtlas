import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function core(){const ctx=vm.createContext({console});ctx.window=ctx;vm.runInContext(read("mini-sim/assets/js/crew-rig.js"),ctx);vm.runInContext(read("mini-sim/assets/js/crew-core.js"),ctx);return ctx.BCMCrewCore;}
test("turn and shoot on the same frame uses the new facing",()=>{const C=core(),p=C.createCrewPlayer({x:2});C.crewStepCombat(p,{moveX:-1,fire:true},1/60);assert.ok(p.events.some(e=>e.type==="beam-fired"));assert.equal(p.beamVisualImpulse.facing,-1);});
test("dodge wins over beam and melee in the same frame",()=>{const C=core(),p=C.createCrewPlayer({x:2}),ammo=C.crewBeamWeaponState(p).ammo;C.crewStepCombat(p,{moveX:1,dodgeEdge:true,fire:true,meleeEdge:true},1/60);assert.equal(p.state,"dodge");assert.equal(C.crewBeamWeaponState(p).ammo,ammo);assert.equal(p.attack,null);});
test("hit reaction cancels weapon pose and blocks combat input",()=>{const C=core(),p=C.createCrewPlayer({x:2});C.crewStepCombat(p,{fire:true},1/60);C.crewReceiveHit(p,-2,1,1);const ammo=C.crewBeamWeaponState(p).ammo;C.crewStepCombat(p,{fire:true,meleeEdge:true,moveY:1},1/60);assert.equal(p.state,"hitstun");assert.equal(C.crewBeamWeaponState(p).ammo,ammo);assert.equal(p.attack,null);assert.equal(p.downwardActive,false);});
test("projectile adapter also prevents fire during dodge",()=>{const C=core(),p=C.createCrewPlayer({x:2}),ammo=C.crewWeaponState(p).ammo;C.stepCrewPlayer(p,{dodgeEdge:true,fire:true},1/60,{});assert.equal(p.state,"dodge");assert.equal(C.crewWeaponState(p).ammo,ammo);assert.equal(p.projectiles.length,0);});
test("zero HP blocks new attacks and dodges",()=>{const C=core(),p=C.createCrewPlayer({x:2});p.hp=0;C.crewStepCombat(p,{fire:true,meleeEdge:true,dodgeEdge:true},1/60);assert.equal(p.attack,null);assert.equal(p.dodgeRemaining,0);assert.ok(!p.events.some(e=>e.type==="beam-fired"));});


function checkBeamEndpoint(C) {
 const box={x0:1.01,x1:1.2,y0:0,y1:2};
 const start={x:0,y:1},target={box};
 const blocked=C.crewTraceHorizontal(start,1,1.01,[target],x=>x>=1.005);
 const open=C.crewTraceHorizontal(start,1,1.01,[target],()=>false);
 const left=C.crewTraceHorizontal(start,-1,1.01,[],x=>x<=-1.005);
 const short=C.crewTraceHorizontal(start,1,.02,[],x=>x>=.019);
 return [blocked.blocked&&blocked.target===null,open.target===target,left.blocked,short.blocked];
}
test("Crew beams sample their exact endpoint, including short rays and both directions",()=>{assert.deepEqual(checkBeamEndpoint(core()),[true,true,true,true]);});
