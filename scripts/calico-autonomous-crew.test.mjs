import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function fixture(){
 const window={};for(const name of ["calico-deck-core","calico-voyage-core"])new Function("window",readFileSync(new URL("../mini-sim/assets/js/"+name+".js",import.meta.url),"utf8"))(window);
 const C=window.BCMCalicoVoyageCore,F=window.BCMCalicoDeckCore,store=new Map(),storage={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)};
 let s=C.createSession(storage,"calico-evac",F);s.start({auto:true});s.command("engineer","power");s.command("quartermaster","cargo");
 const saved=JSON.parse(store.get(s.key));saved.ticks=3000;saved.needsTicks=3000;saved.waterTicks.gunner=1800;store.set(s.key,JSON.stringify(saved));
 s=C.createSession(storage,"calico-evac",F);return {C,F,s,storage};
}
const opt={crewActive:true,powered:true,encounterActive:false};
test("autonomous crew travels to cargo, consumes one actual ration and returns to duty",()=>{
 const {s}=fixture(),initial=s.supplies().water;let visited=false;
 for(let i=0;i<12;i++){s.tick(opt);visited||=s.voyage().crew.gunner.at==="cargo";}
 assert.ok(visited);assert.equal(s.supplies().water,initial-1);assert.equal(s.voyage().crew.gunner.at,"bridge");assert.equal(s.job("gunner").task,"duty");
});
test("manual orders interrupt autonomous tasks and survive reload",()=>{
 const {C,F,s,storage}=fixture();s.tick(opt);assert.equal(s.job("gunner").task,"water");s.command("gunner","turret");
 for(let i=0;i<8;i++)s.tick(opt);
 const restored=C.createSession(storage,"calico-evac",F);
 assert.equal(restored.voyage().crew.gunner.at,"turret");assert.equal(restored.job("gunner").auto,false);assert.equal(restored.job("gunner").duty,"turret");
});


test("direct control takes the same crew, walks only adjacent nodes and resumes autonomous work",()=>{
 const {C,F,s,storage}=fixture();
 s.tick(opt);const original=s.voyage().crew.gunner.target;
 assert.ok(s.beginControl("gunner"));const at=s.voyage().crew.gunner.at;
 assert.equal(s.moveControlled("turret"),false);
 const neighbour=s.neighbours("gunner")[0];assert.ok(s.moveControlled(neighbour));
 assert.equal(s.voyage().crew.gunner.at,at);
 s.tick(opt);assert.equal(s.voyage().crew.gunner.at,neighbour);
 assert.equal(s.controlled(),"gunner");assert.ok(s.job("gunner").auto);
 const restored=C.createSession(storage,"calico-evac",F);
 assert.equal(restored.voyage().crew.gunner.at,neighbour);
 assert.equal(restored.voyage().crew.gunner.target,original);
 assert.equal(restored.controlled(),null);
 assert.ok(s.endControl());assert.equal(s.voyage().crew.gunner.target,original);
 for(let i=0;i<15;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"bridge");assert.equal(s.job("gunner").task,"duty");
});


test("repair order walks to workshop, saves progress, pauses under possession and charges once",()=>{
 const {C,F,s,storage}=fixture();
 s.setVoyage({...s.voyage(),hull:5});
 const credits=s.voyage().credits;
 assert.ok(s.orderRepair("gunner",opt));
 assert.equal(s.voyage().crew.gunner.at,"bridge");
 for(let i=0;i<3;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"workshop");assert.equal(s.maintenance().progress,0);
 s.tick(opt);assert.equal(s.maintenance().progress,1);assert.equal(s.voyage().hull,5);
 const restored=C.createSession(storage,"calico-evac",F);
 assert.equal(restored.maintenance().progress,1);
 assert.ok(restored.beginControl("gunner"));restored.tick(opt);assert.equal(restored.maintenance().progress,1);
 restored.endControl();for(let i=0;i<4;i++)restored.tick(opt);
 assert.equal(restored.maintenance(),null);assert.equal(restored.voyage().hull,7);
 assert.equal(restored.voyage().credits,credits-2);
 assert.equal(restored.voyage().crew.gunner.target,"bridge");
 for(let i=0;i<6;i++)restored.tick(opt);
 assert.equal(restored.voyage().credits,credits-2);
});
