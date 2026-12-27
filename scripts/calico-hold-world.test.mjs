// Owner 17.12: deck and hold are one ship at two angles — what stands on the deck stands in the hold.
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync,existsSync} from "node:fs";
import vm from "node:vm";
const scope={};
for(const file of ["ship-deck-items.js","calico-deck-core.js","calico-deck-items.js","ship-deck-builds.js"]){
  const source=readFileSync(new URL("../mini-sim/assets/js/"+file,import.meta.url),"utf8");
  vm.runInThisContext("(function(window){\n"+source+"\n})",{filename:file})(scope);
}
const D=scope.BCMCalicoDeckCore,C=scope.BCMCalicoDeckItems,B=scope.BCMShipDeckBuilds;
const exists=f=>existsSync(new URL("../mini-sim/"+f,import.meta.url));

test("every room's furniture is a real T-36 model and has a place along the hold",()=>{
  for(const p of C.fixedProps){
    assert.ok(exists(p.file),p.file);
    const x=C.holdCellX(p);
    assert.ok(Number.isFinite(x)&&x>=-6.4&&x<=6.4,p.kind+" x="+x);
  }
  const bridge=C.holdCellX(C.fixedProps.find(p=>p.room==="bridge")),power=C.holdCellX(C.fixedProps.find(p=>p.room==="power"));
  assert.ok(bridge<power,"nose is left of the stern in the side view");
});

test("every build type has a model, and a hydro bed shows its crop stage",()=>{
  for(const type of Object.keys(B.CATALOG)){const f=D.buildPropFile({type});assert.ok(f&&exists(f),type);}
  assert.match(D.buildPropFile({type:"hydro_bed",crop:null}),/hydro_bed_1/);
  assert.match(D.buildPropFile({type:"hydro_bed",crop:{watered:true,elapsed:5}}),/hydro_bed_2/);
  assert.match(D.buildPropFile({type:"hydro_bed",crop:{watered:true,elapsed:19.999}},30),/hydro_bed_2/);
  assert.match(D.buildPropFile({type:"hydro_bed",crop:{watered:true,elapsed:20}},30),/hydro_bed_3/);
  assert.match(D.buildPropFile({type:"hydro_bed",crop:{watered:true,elapsed:30}},30),/hydro_bed_3/);
});

test("the hold receives the deck world on entry",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const hold=readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8");
  assert.match(voyage,/world:holdWorld\(actor\)/);
  assert.match(hold,/const world=friendHost\?\{props:\[\],sites:\[\],crew:\[\]\}:fromCalico\?entry\.world:meshBase&&window\.BCMHoldLife\?\{props:\[\],sites:\[\],crew:lifeRoster\(\)\}:null;/);   // IDEA-157: the other ships bring their Crew, no deck
  for(const kind of ["hold-prop:","hold-build:","hold-crew:"])assert.ok(hold.includes('"'+kind+'"'),kind);
});

test("deck builds draw the same model the hold shows",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  assert.match(voyage,/function syncSiteModel\(v\)\{\s*const def=builds\.CATALOG\[v\.s\.type\],file=deck\.buildPropFile\?\.\(v\.s,def\.growSeconds\)/);
  assert.match(voyage,/syncSiteModel\(v\);/);
});

test("the hero enters the hold as the selected NFT cut-out, the race model only without a picture (owner 24.12.2026)",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const hold=readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8");
  assert.match(voyage,/return \{props,sites,crew,hero:heroModel\};/);
  assert.match(hold,/const heroModel=fromCalico\?entry\.world\?\.hero:null;/);
  assert.match(hold,/if\(index===0&&poseHeroModel\(player,dt\)\)return;/);
  assert.match(hold,/if\(fromCalico&&players\[0\]\.crew\?\.image\)makeCrewTexture\(THREE,players\[0\]\.crew\)/);
  assert.match(hold,/\.catch\(showHeroModel\);\s*else showHeroModel\(\);/);
  assert.match(hold,/if\(!bunk&&c\.profile\)/);
  assert.match(voyage,/profile:prof\?\.image\?prof:null/);
});

test("the side view is a cut through one side: rooms in deck order, systems on their side",()=>{
  const port=D.HOLD_SIDES.port.map(s=>s.room).filter(r=>r!=="corridor"),star=D.HOLD_SIDES.starboard.map(s=>s.room).filter(r=>r!=="corridor");
  assert.deepEqual(port,["bridge","medbay","power","cargo"]);
  assert.deepEqual(star,["bridge","turret","workshop","cargo"]);
  for(const s of D.HOLD_SIDES.port)assert.ok(D.holdY(s.y0)<D.holdY(s.y1));
  assert.ok(D.holdY(6.99)<-2&&D.holdY(7)>-2&&D.holdY(10.99)<2&&D.holdY(11)>2,"deck compartments meet the hold bulkheads");
  assert.equal(D.holdSideOf({x:1,y:6}),"port");assert.equal(D.holdSideOf({x:9,y:6}),"starboard");assert.equal(D.holdSideOf({x:5,y:2}),null);
  assert.equal(D.SYSTEM_SIDE.gun,"starboard");assert.equal(D.SYSTEM_SIDE.engine,"port");
});

test("R4 existing pump and shield GLBs occupy free measured cells without invalidating saved sites",()=>{
 const fit=D.refineDeckFit({originX:0,originZ:0,cellX:1,cellZ:3}),sample=()=>({minX:-6,maxX:6});
 try{
  D.configureDeckSection(fit,sample);
  const reserved=[{x:1,y:14},{x:10,y:32}];D.configureSystemProps(reserved);
  const pump=C.fixedProps.find(p=>p.system==="pump"),shield=C.fixedProps.find(p=>p.system==="shields");
  for(const p of [pump,shield]){
   assert.ok(p&&exists(p.file));assert.equal(D.walkCell(p.x,p.y).room,p.room);
   assert.ok(!reserved.some(c=>c.x===p.x&&c.y===p.y));assert.ok(C.fixedBlocked(p));assert.ok(Number.isFinite(C.holdCellX(p)));
   assert.ok(D.walkPath(D.roomCell(p.room),D.roomCell("bridge"),C.fixedBlocked));
  }
  assert.equal(D.holdSideOf(pump),"port");assert.equal(D.holdSideOf(shield),"starboard");
  assert.notEqual(pump.file,shield.file);
 }finally{D.configureDeckSection(null,null);}
});
