import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
function core(){const ctx=vm.createContext({console});ctx.window=ctx;vm.runInContext(read("mini-sim/assets/js/crew-rig.js"),ctx);vm.runInContext(read("mini-sim/assets/js/crew-core.js"),ctx);return ctx.BCMCrewCore;}
for(const mode of ["crewStepCombat","stepCrewPlayer"]){
 test(mode+" preserves a combo press during hitstop",()=>{const C=core(),p=C.createCrewPlayer({x:2}),tick=(i={})=>C[mode](p,i,1/60,{});tick({meleeEdge:true});for(let i=0;i<5;i++)tick();assert.ok(p.hitbox);assert.equal(C.crewReportMeleeHit(p,"dummy"),true);const elapsed=p.attack.elapsed;tick({meleeEdge:true});assert.equal(p.attack.elapsed,elapsed);assert.equal(p.attack.bufferedCombo,true);for(let i=0;i<35&&p.attack?.stage===1;i++)tick();assert.equal(p.attack?.stage,2);});
 test(mode+" rejects an excessively early press",()=>{const C=core(),p=C.createCrewPlayer({x:2}),tick=(i={})=>C[mode](p,i,1/60,{});tick({meleeEdge:true});tick({meleeEdge:true});for(let i=0;i<30;i++)tick();assert.equal(p.attack,null);});
 test(mode+" melee hitboxes mirror around the actor",()=>{const C=core(),l=C.createCrewPlayer({x:5}),r=C.createCrewPlayer({x:5});l.facing=-1;r.facing=1;C[mode](l,{meleeEdge:true},1/60,{});C[mode](r,{meleeEdge:true},1/60,{});for(let i=0;i<5;i++){C[mode](l,{},1/60,{});C[mode](r,{},1/60,{});}assert.ok(l.hitbox&&r.hitbox);assert.ok(Math.abs((l.hitbox.x+l.hitbox.w-l.x)+(r.hitbox.x-r.x))<1e-9);assert.ok(Math.abs((l.hitbox.x-l.x)+(r.hitbox.x+r.hitbox.w-r.x))<1e-9);});
 test(mode+" damage clears a buffered attack",()=>{const C=core(),p=C.createCrewPlayer({x:2}),tick=(i={})=>C[mode](p,i,1/60,{});tick({meleeEdge:true});for(let i=0;i<5;i++)tick();tick({meleeEdge:true});C.crewReceiveHit(p,-2,1,1);for(let i=0;i<40;i++)tick();assert.equal(p.attack,null);});
}
