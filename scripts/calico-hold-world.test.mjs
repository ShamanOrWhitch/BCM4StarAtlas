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
  assert.match(D.buildPropFile({type:"hydro_bed",crop:{watered:true,elapsed:30}},30),/hydro_bed_3/);
});

test("the hold receives the deck world on entry",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const hold=readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8");
  assert.match(voyage,/world:holdWorld\(actor\)/);
  assert.match(hold,/const world=fromCalico\?entry\.world:null;/);
  for(const kind of ["hold-prop:","hold-build:","hold-crew:"])assert.ok(hold.includes('"'+kind+'"'),kind);
});

test("deck builds draw the same model the hold shows",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  assert.match(voyage,/function syncSiteModel\(v\)\{\s*const def=builds\.CATALOG\[v\.s\.type\],file=deck\.buildPropFile\?\.\(v\.s,def\.growSeconds\)/);
  assert.match(voyage,/syncSiteModel\(v\);/);
});

test("the hero enters the hold as its deck race model",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const hold=readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8");
  assert.match(voyage,/return \{props,sites,crew,hero:heroModel\};/);
  assert.match(hold,/const heroModel=fromCalico\?entry\.world\?\.hero:null;/);
  assert.match(hold,/if\(index===0&&poseHeroModel\(player,dt\)\)return;/);
});
