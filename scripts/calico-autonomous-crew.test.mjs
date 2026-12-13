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


test("crew evacuates an unsafe compartment, preserves the actual assignment and returns after stable air",()=>{
 const {C,F,s,storage}=fixture();
 s.command("gunner","turret");
 const rooms=[{id:"nose",air:1},{id:"hold",air:0},{id:"stern",air:1}];
 const damage={ship:()=>({rooms}),effects:()=>({hull:100}),crewSurvival:()=>({incapacitated:false})};
 const opts={...opt,damage};
 s.tick(opts);
 assert.equal(s.voyage().crew.gunner.at,"bridge");
 assert.equal(s.emergency("gunner").returnTarget,"turret");
 assert.ok(s.emergency("quartermaster"));
 assert.equal(s.voyage().crew.quartermaster.at,"aft");
 assert.equal(C.staffed(s.voyage().crew,"cargo",damage),false);
 const fresh=C.createSession(storage,"calico-evac",F);
 assert.equal(fresh.emergency("gunner").returnTarget,"turret");
 for(let i=0;i<5;i++)fresh.tick(opts);
 assert.equal(fresh.voyage().crew.quartermaster.at,"power");
 rooms[1].air=1;
 fresh.tick(opts);fresh.tick(opts);assert.ok(fresh.emergency("gunner"));
 rooms[1].air=0;fresh.tick(opts);assert.equal(fresh.emergency("gunner").stable,0);
 rooms[1].air=1;
 for(let i=0;i<10;i++)fresh.tick(opts);
 assert.equal(fresh.emergency("gunner"),null);assert.equal(fresh.voyage().crew.gunner.at,"turret");
 assert.equal(fresh.voyage().crew.quartermaster.at,"cargo");
});
test("hazard pauses repair without charging, manual reassignment changes return order without sending crew into fire",()=>{
 const {s}=fixture();s.setVoyage({...s.voyage(),hull:5});
 const rooms=[{id:"nose",air:1},{id:"hold",air:1,fire:0},{id:"stern",air:1}];
 const damage={ship:()=>({rooms}),effects:()=>({hull:60}),hp:()=>60,maxHp:()=>100,crewSurvival:()=>({incapacitated:false})};
 const opts={...opt,damage};const credits=s.voyage().credits;
 assert.ok(s.orderRepair("gunner",opts));for(let i=0;i<4;i++)s.tick(opts);
 assert.equal(s.maintenance().progress,1);
 rooms[1].fire=.9;s.tick(opts);
 assert.equal(s.maintenance().phase,"paused");assert.equal(s.maintenance().progress,1);
 assert.ok(s.emergency("gunner"));assert.equal(s.voyage().credits,credits);
 s.command("gunner","turret");assert.equal(s.maintenance(),null);
 assert.equal(s.emergency("gunner").returnTarget,"turret");
 for(let i=0;i<5;i++)s.tick(opts);
 assert.notEqual(s.voyage().crew.gunner.at,"turret");
 assert.equal(s.voyage().credits,credits);
});

test("Voyager shares physical sealed bulkheads with Hull Dive, waits and resumes orders",()=>{
 const {C,s}=fixture();
 const rooms=[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}];
 const bulkheads=[{open:false},{open:true}];
 const damage={ship:()=>({rooms,bulkheads}),effects:()=>({hull:100}),crewSurvival:()=>({incapacitated:false})};
 const opts={...opt,damage};
 s.command("gunner","turret");
 for(let i=0;i<5;i++)s.tick(opts);
 assert.equal(s.voyage().crew.gunner.at,"bridge");
 assert.equal(C.nextNode("bridge","turret",damage),"bridge");
 assert.ok(s.beginControl("gunner",damage));assert.ok(s.moveControlled("spine",damage));s.tick(opts);
 assert.equal(s.moveControlled("starboard",damage),false);
 assert.equal(s.neighbours("gunner",damage).includes("starboard"),false);
 s.endControl();bulkheads[0].open=true;
 for(let i=0;i<4;i++)s.tick(opts);
 assert.equal(s.voyage().crew.gunner.at,"turret");
 rooms[1].water=.8;
 assert.equal(C.staffed(s.voyage().crew,"turret",damage),false);
 s.tick(opts);assert.ok(s.emergency("gunner"));
});


test("manual ration order travels, survives reload, consumes once and returns to the original duty",()=>{
 const {C,F,s,storage}=fixture();s.command("gunner","bridge");
 const before=s.supplies().water;
 assert.ok(s.useSupply("gunner","water"));assert.equal(s.supplies().water,before);
 assert.equal(s.job("gunner").manualNeed,true);assert.equal(s.useSupply("gunner","water"),false);
 s.tick(opt);const restored=C.createSession(storage,"calico-evac",F);
 assert.equal(restored.job("gunner").manualNeed,true);
 for(let i=0;i<15;i++)restored.tick(opt);
 assert.equal(restored.supplies().water,before-1);
 assert.equal(restored.voyage().crew.gunner.at,"bridge");assert.equal(restored.job("gunner").auto,false);
 assert.equal(restored.job("gunner").manualNeed,false);
});
test("sealed hold rejects a manual ration order and automated needs do not abandon duty for an unreachable room",()=>{
 const {s}=fixture();
 const damage={ship:()=>({rooms:[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}],bulkheads:[{open:false},{open:true}]}),effects:()=>({hull:100}),crewSurvival:()=>({incapacitated:false})};
 const before=s.supplies().water;
 assert.equal(s.useSupply("gunner","water",damage),false);
 for(let i=0;i<5;i++)s.tick({...opt,damage});
 assert.equal(s.voyage().crew.gunner.at,"bridge");assert.equal(s.job("gunner").task,"duty");assert.equal(s.supplies().water,before);
});
test("switching auto off during a ration task restores the real duty, not the temporary cargo target",()=>{
 const {s}=fixture();s.tick(opt);assert.equal(s.job("gunner").task,"water");
 assert.ok(s.setAuto("gunner",false));assert.equal(s.job("gunner").duty,"bridge");assert.equal(s.voyage().crew.gunner.target,"bridge");
});
test("critical crew can take turns if another working crew remains at the same post",()=>{
 const {C,s}=fixture();
 s.command("gunner","turret");s.command("quartermaster","turret");s.setAuto("gunner",true);
 for(let i=0;i<4;i++)s.tick({...opt,crewActive:false});
 const v=s.voyage();s.setVoyage({...v,sector:C.PORTS.opus,pirate:{hp:4,turn:0},ore:1});
 s.tick({...opt,encounterActive:true});
 assert.equal(s.job("gunner").task,"water");assert.equal(s.voyage().crew.quartermaster.at,"turret");
});

test("Voyager casualties cannot walk alone, rescuers must reach and carry them along open edges, saved rescue resumes",()=>{
 const {C,F,s,storage}=fixture();
 s.command("gunner","turret");s.command("quartermaster","cargo");s.setAuto("quartermaster",true);
 for(let i=0;i<5;i++)s.tick({...opt,crewActive:false});
 const rooms=[{id:"nose",air:1},{id:"hold",air:1},{id:"stern",air:1}],bulkheads=[{open:false},{open:true}];
 const hp={gunner:0,engineer:100,quartermaster:100};
 const D={ship:()=>({rooms,bulkheads}),effects:()=>({hull:100}),crewSurvival:id=>({health:hp[id],incapacitated:hp[id]===0,airSeconds:60}),
   advanceCrewSurvival(id,ms,room,rest){if(rest&&id==="gunner"){hp[id]=Math.min(100,hp[id]+5);return true;}return false;},save(){}};
 // A closed nose hatch prevents the medbay route, but an accessible safe
 // local room can still be used as a refuge.
 const opts={...opt,damage:D};
 const at=s.voyage().crew.gunner.at;
 s.setAuto("quartermaster",false);
 for(let i=0;i<5;i++)s.tick(opts);
 assert.equal(s.voyage().crew.gunner.at,at);assert.equal(hp.gunner,0);
 s.setAuto("quartermaster",true);bulkheads[0].open=true;
 s.tick(opts);assert.ok(s.rescue("gunner"));assert.equal(s.voyage().crew.gunner.at,at);
 const restored=C.createSession(storage,"calico-evac",F);
 assert.ok(restored.rescue("quartermaster"));
 let carried=false,treated=false;
 for(let i=0;i<40;i++){
   restored.tick(opts);
   const r=restored.rescue("gunner");
   if(r?.phase==="carry"){carried=true;assert.equal(restored.voyage().crew.gunner.at,restored.voyage().crew.quartermaster.at);}
   if(r?.phase==="aid")treated=true;
   if(!r&&hp.gunner>=25)break;
 }
 assert.ok(carried);assert.ok(treated);assert.ok(hp.gunner>=25);assert.equal(restored.rescue("gunner"),null);
 assert.equal(restored.job("quartermaster").duty,"cargo");
 assert.equal(restored.job("gunner").duty,"turret");
});
test("Voyager rescue does not spend a helper's final suit air on an unsafe compartment",()=>{
 const {s}=fixture();
 s.command("gunner","turret");s.command("quartermaster","cargo");s.setAuto("quartermaster",true);
 for(let i=0;i<5;i++)s.tick({...opt,crewActive:false});
 const rooms=[{id:"nose",air:1},{id:"hold",air:0},{id:"stern",air:1}];
 const D={ship:()=>({rooms}),effects:()=>({hull:100}),crewSurvival:id=>({health:id==="gunner"?0:100,incapacitated:id==="gunner",airSeconds:1})};
 const at=s.voyage().crew.gunner.at;
 for(let i=0;i<5;i++)s.tick({...opt,damage:D});
 assert.equal(s.rescue("gunner"),null);assert.equal(s.voyage().crew.gunner.at,at);
});

test("filter production physically collects supplies, pauses without power, resumes after reload, and returns to duty",()=>{
 const {C,F,s,storage}=fixture();
 s.command("gunner","bridge");s.setVoyage(C.locate(s.voyage(),C.PORTS.oni));
 assert.ok(s.buyScrap(opt));const before=s.supplies().water;
 assert.ok(s.craftFilter(opt,"gunner"));assert.equal(s.workshopStock().filter,0);assert.equal(s.supplies().water,before);
 assert.equal(s.craftFilter(opt,"gunner"),false);assert.equal(s.canOrderRepair("gunner",opt),false);
 for(let i=0;i<12&&!s.production().loaded;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"cargo");assert.equal(s.supplies().water,before-1);assert.equal(s.workshopStock().scrap,0);
 for(let i=0;i<12&&s.production().progress<2;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"workshop");assert.equal(s.production().progress,2);
 const resumed=C.createSession(storage,"calico-evac",F);
 assert.equal(resumed.production().progress,2);
 for(let i=0;i<20;i++)resumed.tick({...opt,powered:false});
 assert.equal(resumed.production().progress,2);assert.equal(resumed.workshopStock().filter,0);
 for(let i=0;i<20;i++)resumed.tick(opt);
 assert.equal(resumed.production(),null);assert.equal(resumed.workshopStock().filter,1);
 assert.equal(resumed.supplies().water,before-1);assert.equal(resumed.voyage().crew.gunner.at,"bridge");
});
test("cancelling a loaded production order returns actual ingredients to the cargo room once",()=>{
 const {s}=fixture();s.command("gunner","bridge");s.setVoyage({ ...s.voyage(),sector:{x:-40,y:30} });
 assert.ok(s.buyScrap(opt));const before=s.supplies().water;
 assert.ok(s.craftFilter(opt,"gunner"));
 for(let i=0;i<12&&!s.production().loaded;i++)s.tick(opt);
 for(let i=0;i<4;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"workshop");
 assert.ok(s.cancelProduction());assert.equal(s.supplies().water,before-1);
 assert.equal(s.workshopStock().scrap,0);
 for(let i=0;i<20;i++)s.tick(opt);
 assert.equal(s.production(),null);assert.equal(s.supplies().water,before);assert.equal(s.workshopStock().scrap,1);
 assert.equal(s.workshopStock().filter,0);assert.equal(s.voyage().crew.gunner.at,"bridge");
});

function exerciseLocalRescue(C,F,assert){
 const s=C.createSession(null,"calico-evac",F);s.start();s.setAuto("engineer",true);
 const hp={engineer:100,quartermaster:0,gunner:100};
 const rooms=[{id:"nose",air:1},{id:"hold",air:0},{id:"stern",air:1}];
 const D={ship:()=>({rooms}),effects:()=>({hull:100}),crewSurvival:id=>({health:hp[id],incapacitated:hp[id]===0,airSeconds:id==="engineer"?4.5:60}),
 advanceCrewSurvival(id,ms,room,rest){if(rest&&id==="quartermaster"){hp[id]=Math.min(100,hp[id]+5);return true;}return false;},save(){}};
 const opts={crewActive:true,powered:true,damage:D};let aid=false,carried=false;
 for(let i=0;i<25;i++){
   s.tick(opts);const r=s.rescue("quartermaster"),crew=s.voyage().crew;
   if(r?.phase==="carry"){carried=true;assert.equal(crew.engineer.at,crew.quartermaster.at);}
   if(r?.phase==="aid"){aid=true;assert.equal(crew.quartermaster.at,"power");rooms[1].air=1;}
   if(aid&&!r)break;
 }
 assert.ok(carried);assert.ok(aid);assert.ok(hp.quartermaster>=25);
}

test("Rescue selects a reachable refuge within remaining air and finishes first aid there",()=>{const {C,F}=fixture();exerciseLocalRescue(C,F,assert);});

function exerciseWorkshopResume(C,F,assert){
 const opt={crewActive:true,powered:true,encounterActive:false};
 const s=C.createSession(null,"calico-evac",F);s.start();s.command("gunner","bridge");s.setVoyage({...s.voyage(),hull:5});
 assert.ok(s.orderRepair("gunner",opt));
 for(let i=0;i<10&&s.maintenance().progress<1;i++)s.tick(opt);
 const progress=s.maintenance().progress,credits=s.voyage().credits;assert.ok(progress>0);
 assert.ok(s.beginControl("gunner"));
 const next=s.neighbours("gunner").find(x=>x!=="workshop");assert.ok(next);
 assert.ok(s.moveControlled(next));s.tick(opt);
 assert.notEqual(s.voyage().crew.gunner.at,"workshop");assert.equal(s.maintenance().progress,progress);
 s.endControl();
 for(let i=0;i<20&&s.maintenance();i++)s.tick(opt);
 assert.equal(s.maintenance(),null);assert.equal(s.voyage().hull,7);assert.ok(s.voyage().credits<credits);
 for(let i=0;i<8;i++)s.tick(opt);
 assert.equal(s.voyage().crew.gunner.at,"bridge");
 const p=C.createSession(null,"calico-evac",F);p.start();p.command("gunner","bridge");p.setVoyage(C.locate(p.voyage(),C.PORTS.oni));
 assert.ok(p.buyScrap(opt));assert.ok(p.craftFilter(opt,"gunner"));
 const water=p.supplies().water;
 for(let i=0;i<12&&!p.production().loaded;i++)p.tick(opt);
 assert.ok(p.production().loaded);assert.equal(p.supplies().water,water-1);
 assert.ok(p.command("gunner","turret"));
 assert.equal(p.voyage().crew.gunner.target,"workshop");
 for(let i=0;i<20&&p.production();i++)p.tick(opt);
 assert.equal(p.production(),null);assert.equal(p.supplies().water,water);assert.equal(p.workshopStock().scrap,1);
 for(let i=0;i<8;i++)p.tick(opt);assert.equal(p.voyage().crew.gunner.at,"turret");
}

test("Workshop repair resumes after direct movement and canceled production returns ingredients before new duty",()=>{const {C,F}=fixture();exerciseWorkshopResume(C,F,assert);});
