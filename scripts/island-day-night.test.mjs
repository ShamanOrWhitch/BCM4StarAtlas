import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { playIsland } from "./lib/first-planet-sim.mjs";
const { pearceSolarSample, islandNightAmount, islandNightPalette, ISLAND_DAY_SECONDS, islandSkyFiles, islandLandingPadFile, islandGroundFiles, islandGroundWeights, ISLAND_SKY_CLOCK } = await import("../mini-sim/first-planet/src/game/island/planet.ts");
test("active island play advances a smooth 12-minute day; dance pauses it", () => {
  const {sim,hold}=playIsland(7,"fable");
  assert.equal(sim.daySeconds,0); hold([],1); assert.ok(Math.abs(sim.daySeconds-1)<1e-6);
  assert.equal(ISLAND_DAY_SECONDS,720); assert.equal(islandNightAmount(0),0); assert.equal(islandNightAmount(360),1); assert.equal(islandNightAmount(720),0);
  assert.ok(islandNightAmount(180) > islandNightAmount(90));
  assert.ok(islandNightPalette("fable").sun < islandNightPalette("first").sun);
  assert.ok(islandNightPalette("akenat").hemi < islandNightPalette("pearce").hemi);
});

test("T10/T23: all six islands resolve their own day and night maps, no Orbis override", () => {
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const pair=islandSkyFiles(id);
    assert.deepEqual(pair,{day:"sky/"+id+".png",night:"sky_night/"+id+".png"});
    for(const file of Object.values(pair)) assert.ok(existsSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url)),file);
  }
  assert.equal(islandSkyFiles("orbis"),null);
});

test("T22: every island selects its existing authored landing pad, not Orbis", () => {
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const file=islandLandingPadFile(id);
    assert.equal(file,"landing_pad/"+id+"/landing_pad.glb");
    assert.ok(existsSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url)),file);
  }
  assert.equal(islandLandingPadFile("orbis"),null);
});


test("T10/T23: actual sky PNGs remain within the low-resolution budget",()=>{
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    for(const file of Object.values(islandSkyFiles(id))){
      const png=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
      assert.equal(png.readUInt32BE(0),0x89504e47,file);
      assert.ok(png.readUInt32BE(16)<=512&&png.readUInt32BE(20)<=256,file);
      assert.ok(png.length<=24000,file);
    }
  }
});

test("T08: all 24 maps are physically light and terrain blend weights sum to one",()=>{
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const files=islandGroundFiles(id);assert.equal(files.length,4);
    for(const file of files){
      const png=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
      assert.equal(png.readUInt32BE(0),0x89504e47,file);
      assert.ok(png.readUInt32BE(16)<=256&&png.readUInt32BE(20)<=256,file);
      assert.ok(png.length<=35000,file);
    }
  }
  assert.deepEqual(islandGroundFiles("orbis"),[]);
  assert.deepEqual(islandGroundWeights(0,0,0),[1,0,0,0]);
  assert.deepEqual(islandGroundWeights(1,0,0),[0,1,0,0]);
  assert.deepEqual(islandGroundWeights(1,1,0),[0,0,1,0]);
  assert.deepEqual(islandGroundWeights(1,1,1),[0,0,0,1]);
  for(const w of [0,.2,.5,1])for(const r of [0,.5,1])for(const g of [0,.5,1]){
    const weights=islandGroundWeights(w,r,g);assert.ok(weights.every(x=>x>=0&&x<=1));
    assert.ok(Math.abs(weights.reduce((a,b)=>a+b,0)-1)<1e-8);
  }
});


const {planetPropPlan,desertSettlementPlan,desertScatterVariant,scatterVariantFits}=await import("../mini-sim/first-planet/src/game/island/planet-props.ts");
test("planet scenery: 37 real GLBs, distinct per-planet selection, low budget",()=>{
  let count=0;
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const p=planetPropPlan(id);assert.equal(p.scatter.length,4);
    const files=[...p.scatter,...p.landmarks.map(x=>x.file)];
    const stock=JSON.parse(readFileSync(new URL("../mini-sim/first-planet/mesh/library/planet_"+id+"/manifest.json",import.meta.url),"utf8"));
    assert.deepEqual(files.map(f=>f.split("/")[1].replace(".glb","")).sort(),Object.keys(stock).sort());
    for(const file of files){
      const glb=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
      assert.equal(glb.readUInt32LE(0),0x46546c67,file);assert.ok(glb.length<=102400,file);
      const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
      assert.equal(d.images?.length??0,0,file);
      const tris=d.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
      assert.ok(tris<=1500,file);count++;
    }
  }
  assert.equal(count,37);assert.equal(planetPropPlan("orbis"),null);
});

test("T20: five distinct Twinsun ruins are lightweight and do not occupy other planet slots",()=>{
  const p=desertSettlementPlan("first");
  assert.deepEqual(p.map(x=>x.slot),[3,4,5,6,7]);
  assert.equal(new Set([...planetPropPlan("first").landmarks,...p].map(x=>x.slot)).size,7);
  for(const id of ["akenat","ioki","pearce","fable","opus","orbis"])assert.deepEqual(desertSettlementPlan(id),[]);
  for(const x of p){
    const glb=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+x.file,import.meta.url));
    assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=100000,x.file);
    const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
    assert.equal(d.images?.length??0,0);
    const tris=d.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
    assert.ok(tris<=1500,x.file);
    if(x.file.endsWith("glow_obelisk.glb"))assert.ok(d.materials.some(m=>m.emissiveFactor?.some(c=>c>0)));
  }
});

test("Twinsun stock scatter alternatives keep existing slots and the combined per-role triangle budget",()=>{
  const files=Array.from({length:4},(_,i)=>desertScatterVariant("first",i));
  assert.equal(new Set(files).size,4);
  for(const id of ["akenat","ioki","pearce","fable","opus","orbis"])for(let i=0;i<4;i++)assert.equal(desertScatterVariant(id,i),undefined);
  assert.equal(desertScatterVariant("first",4),undefined);
  const primary=[124,136,250,84],maxSpots=[8,6,12,8];
  for(const [i,file] of files.entries()){
    const glb=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
    assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=40000);
    const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
    assert.equal(d.images?.length??0,0);
    const tris=d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
    assert.ok(scatterVariantFits(maxSpots[i],primary[i],tris));
    assert.ok(scatterVariantFits(maxSpots[i],primary[i],1500));
  }
  assert.equal(scatterVariantFits(1,100,300),false);
  assert.equal(scatterVariantFits(6,800,600),false);
  assert.equal(scatterVariantFits(2,100,1501),false);
  assert.equal(scatterVariantFits(5,800,1300),true);
});

const {oasisFlowerPlan}=await import("../mini-sim/first-planet/src/game/island/planet-props.ts");
test("Twinsun oasis flowers replace four existing non-quest plants without texture cost",()=>{
  const plan=oasisFlowerPlan("first");assert.equal(plan.length,4);
  assert.equal(new Set(plan.map(p=>p.file)).size,4);
  for(const id of ["akenat","fable","ioki","pearce","opus","orbis"])assert.deepEqual(oasisFlowerPlan(id),[]);
  let total=0;
  for(const spec of plan){
    const glb=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+spec.file,import.meta.url));
    assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=40000);
    const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
    assert.equal(d.images?.length??0,0);
    const triangles=d.meshes.flatMap(m=>m.primitives).reduce((s,p)=>s+d.accessors[p.indices??p.attributes.POSITION].count/3,0);
    assert.ok(triangles<=500);total+=triangles;assert.ok(spec.height<=.85);
  }
  assert.ok(total<=1050);
});

const {showcaseShip,pilotShip,shipNose,islandBerthShip}=await import("../mini-sim/first-planet/src/game/ships.ts");
test("Jetjet showroom selects five verified color pairs without altering the selected pilot ship",()=>{
  const base=pilotShip("jetjet");
  assert.deepEqual(showcaseShip("jetjet",0),base);
  assert.deepEqual(showcaseShip("maxhog",7),pilotShip("maxhog"));
  const seen=new Set();
  for(let seed=1;seed<=5;seed++){
    const p=showcaseShip("jetjet",seed);
    assert.equal(p.id,base.id);assert.equal(p.show,base.show);
    assert.equal(p.file.replace("_parked.glb",""),p.flightFile.replace("_flight.glb",""));
    assert.equal(shipNose(p.flightFile),base.nose);
    assert.deepEqual(showcaseShip("jetjet",seed+6),p);
    for(const path of [p.file,p.flightFile]){
      seen.add(path);
      const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
      assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=32000);
      const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
      assert.equal(d.images?.length??0,0);
      assert.ok(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0)<=1100);
    }
  }
  assert.equal(seen.size,10);
  assert.deepEqual(pilotShip("jetjet"),base);
});

test("five families use only paired existing berth colorways, unchanged pilot defaults and no extra textures",()=>{
  const pairs={"busan-pulse":[{"file":"ships/xxsmall/busan_pulse/busan_pulse_graphite_folded.glb","flightFile":"ships/xxsmall/busan_pulse/busan_pulse_graphite_flight.glb"},{"file":"ships/xxsmall/busan_pulse/busan_pulse_silver_folded.glb","flightFile":"ships/xxsmall/busan_pulse/busan_pulse_silver_flight.glb"}],"ruch":[{"file":"ships/xxsmall/ruch/ruch_white_off.glb","flightFile":"ships/xxsmall/ruch/ruch_white_flight.glb"}],"opal":[{"file":"ships/xxsmall/opal_jet/opal_jet_white_off.glb","flightFile":"ships/xxsmall/opal_jet/opal_jet_white_flight.glb"},{"file":"ships/xxsmall/opal_jet/opal_jet_yellow_off.glb","flightFile":"ships/xxsmall/opal_jet/opal_jet_yellow_flight.glb"}],"solos":[{"file":"ships/xxsmall/solos/solos_red_off.glb","flightFile":"ships/xxsmall/solos/solos_red_flight.glb"},{"file":"ships/xxsmall/solos/solos_silver_off.glb","flightFile":"ships/xxsmall/solos/solos_silver_flight.glb"}],"niruch":[{"file":"ships/xsmall/niruch/niruch_gold_off.glb","flightFile":"ships/xsmall/niruch/niruch_gold_flight.glb"},{"file":"ships/xsmall/niruch/niruch_silver_off.glb","flightFile":"ships/xsmall/niruch/niruch_silver_flight.glb"}]};
  let count=0;
  for(const [id,variants] of Object.entries(pairs)){
    const base=pilotShip(id);
    assert.deepEqual(islandBerthShip(base,"first",0),base);
    assert.deepEqual(islandBerthShip(base,"orbis",1),base);
    for(const [i,v] of variants.entries()){
      const spec=islandBerthShip(base,"first",i+1);
      assert.deepEqual(spec,{...base,...v});
      assert.equal(shipNose(spec.flightFile),base.nose);
      for(const path of [spec.file,spec.flightFile]){
        const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
        assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=90000);
        const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
        assert.equal(d.images?.length??0,0);
        assert.ok(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0)<=5000);
        count++;
      }
    }
    assert.deepEqual(pilotShip(id),base);
  }
  assert.equal(count,18);
});

test("IDEA-059b-1: Twinsun remains in daylight while the event clock still advances",()=>{
  const {sim,hold}=playIsland(7,"first");
  hold([],1);assert.ok(Math.abs(sim.daySeconds-1)<1e-6);
  for(let t=0;t<=1440;t+=15){
    assert.equal(islandNightAmount(t,"first"),0);
    assert.equal(islandNightAmount(t,"twinsun"),0);
    assert.equal(islandNightAmount(t,"pearce"),islandNightAmount(t));
  }
  assert.equal(islandNightAmount(360,"pearce"),1);
});

test("IDEA-059b-1: the five night islands keep different day lengths and start hours",()=>{
  const ids=["pearce","fable","akenat","ioki","opus"];
  assert.equal(new Set(ids.map(id=>ISLAND_SKY_CLOCK[id].period)).size,5);
  assert.equal(new Set(ids.map(id=>islandNightAmount(0,id).toFixed(6))).size,5);
  for(const id of ids){
    const {period,phase}=ISLAND_SKY_CLOCK[id];
    assert.ok(period>=480&&period<=1440,id);
    const night=(0.5-phase+1)%1*period;
    assert.ok(Math.abs(islandNightAmount(night,id)-1)<1e-9,id);
    assert.ok(Math.abs(islandNightAmount(night+period,id)-1)<1e-9,id);
  }
});


test("IDEA-059b Pearce solar day: east sunrise, zenith at noon, west sunset, no direct light at midnight",()=>{
  const sample=pearceSolarSample, near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8,`${a} != ${b}`);
  for(const [seconds,hour,east,up] of [[0,12,0,1],[180,18,-1,0],[360,0,0,-1],[540,6,1,0],[720,12,0,1]]){
    const s=sample(seconds);near(s.localHour,hour);near(s.east,east);near(s.up,up);
    near(Math.hypot(s.east,s.up,s.north),1);near(s.daylight,Math.max(0,up));
  }
  near(sample(0,45).altitude,45);near(sample(0,0,90).localHour,18);
  near(sample(0,45,0,23.4).altitude,68.4);
  near(sample(-180).localHour,6);
  const {sim,hold}=playIsland(7,"pearce");hold([],1);
  near(sim.daySeconds,1);near(sample(sim.daySeconds).localHour,12+1/30);
  assert.equal(islandNightAmount(360,"first"),0);
});


test("Airbike berth uses six additional matched colors at the original geometry and draw-call budget",()=>{
 const base=pilotShip("airbike"),colors=["blue","gray","orange","red","white","yellow"];
 const seen=new Set();
 const cost=(path)=>{
  const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=116000);
  const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);
  const ps=d.meshes.flatMap(m=>m.primitives);
  return {triangles:ps.reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),primitives:ps.length};
 };
 const parked=cost(base.file),full=cost(base.flightFile);
 assert.deepEqual(parked,{triangles:1536,primitives:46});
 assert.deepEqual(full,{triangles:1680,primitives:50});
 for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
  assert.deepEqual(islandBerthShip(base,planet,0),base);
  for(const [i,c] of colors.entries()){
   const p=islandBerthShip(base,planet,i+1);
   const stem="ships/xxsmall/fimbul Airbike/airbike_"+c;
   assert.deepEqual(p,{...base,file:stem+"_off.glb",flightFile:stem+"_full.glb"});
   assert.deepEqual(islandBerthShip(base,planet,i+8),p);
   assert.equal(shipNose(p.flightFile),base.nose);
   if(!seen.has(p.file)){assert.deepEqual(cost(p.file),parked);seen.add(p.file);}
   if(!seen.has(p.flightFile)){assert.deepEqual(cost(p.flightFile),full);seen.add(p.flightFile);}
  }
 }
 assert.equal(seen.size,12);
 assert.deepEqual(islandBerthShip(base,"orbis",1),base);
 assert.deepEqual(pilotShip("airbike"),base);
});


test("X4 and Scud berth colors preserve original model geometry budgets and paired state",()=>{
 const configurations=[{"id":"pearce-x4","colors":["blue","red","white","yellow"],"stem":"ships/xxsmall/pearce x 4/spacebike_","active":"on","parked":{"triangles":504,"primitives":24},"flight":{"triangles":528,"primitives":26},"limit":47000},{"id":"scud","colors":["orange","silver","teal"],"stem":"ships/xsmall/scud/scud_","active":"flight","parked":{"triangles":3856,"primitives":15},"flight":{"triangles":3920,"primitives":16},"limit":66000}];
 const seen=new Set();
 const cost=(path,limit)=>{
  const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=limit);
  const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);
  const ps=d.meshes.flatMap(m=>m.primitives);
  return {triangles:ps.reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),primitives:ps.length};
 };
 for(const c of configurations){
  const base=pilotShip(c.id);
  assert.deepEqual(cost(base.file,c.limit),c.parked);
  assert.deepEqual(cost(base.flightFile,c.limit),c.flight);
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
   assert.deepEqual(islandBerthShip(base,planet,0),base);
   for(const [i,color] of c.colors.entries()){
    const p=islandBerthShip(base,planet,i+1);
    assert.deepEqual(p,{...base,file:c.stem+color+"_off.glb",flightFile:c.stem+color+"_"+c.active+".glb"});
    assert.deepEqual(islandBerthShip(base,planet,i+2+c.colors.length),p);
    assert.equal(shipNose(p.flightFile),base.nose);
    if(!seen.has(p.file)){assert.deepEqual(cost(p.file,c.limit),c.parked);seen.add(p.file);}
    if(!seen.has(p.flightFile)){assert.deepEqual(cost(p.flightFile,c.limit),c.flight);seen.add(p.flightFile);}
   }
  }
  assert.deepEqual(islandBerthShip(base,"orbis",1),base);
  assert.deepEqual(pilotShip(c.id),base);
 }
 assert.equal(seen.size,14);
});


test("Ruch prototype, Jetjet teal and Thrill berth colors match original geometry budgets",()=>{
 const configurations=[{"id":"ruch-prototype","colors":["white"],"stem":"ships/xxsmall/ruch_prototype/ruch_","park":"off","active":"flight","parked":{"triangles":2472,"primitives":14},"flight":{"triangles":2512,"primitives":15},"limit":63000},{"id":"jetjet","colors":["teal"],"stem":"ships/xsmall/jetjet/jetjet_","park":"parked","active":"flight","parked":{"triangles":960,"primitives":9},"flight":{"triangles":1024,"primitives":11},"limit":27000},{"id":"busan-thrill","colors":["obsidian","red","silver"],"stem":"ships/small/busan_thrill/thrill_","park":"off","active":"flight","parked":{"triangles":5040,"primitives":15},"flight":{"triangles":5080,"primitives":16},"limit":107000}];
 const seen=new Set();
 const cost=(path,limit)=>{
  const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=limit);
  const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);
  const ps=d.meshes.flatMap(m=>m.primitives);
  return {triangles:ps.reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),primitives:ps.length};
 };
 for(const c of configurations){
  const base=pilotShip(c.id);
  assert.deepEqual(cost(base.file,c.limit),c.parked);
  assert.deepEqual(cost(base.flightFile,c.limit),c.flight);
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
   assert.deepEqual(islandBerthShip(base,planet,0),base);
   for(const [i,color] of c.colors.entries()){
    const p=islandBerthShip(base,planet,i+1);
    assert.deepEqual(p,{...base,file:c.stem+color+"_"+c.park+".glb",flightFile:c.stem+color+"_"+c.active+".glb"});
    assert.deepEqual(islandBerthShip(base,planet,i+2+c.colors.length),p);
    assert.equal(shipNose(p.flightFile),base.nose);
    if(!seen.has(p.file)){assert.deepEqual(cost(p.file,c.limit),c.parked);seen.add(p.file);}
    if(!seen.has(p.flightFile)){assert.deepEqual(cost(p.flightFile,c.limit),c.flight);seen.add(p.flightFile);}
   }
  }
  assert.deepEqual(islandBerthShip(base,"orbis",1),base);
  assert.deepEqual(pilotShip(c.id),base);
 }
 assert.equal(seen.size,10);
 assert.deepEqual(showcaseShip("jetjet",6),pilotShip("jetjet"),"existing showroom sequence stays unchanged");
});


test("Earp, Meditech, X6, Rayfam and Shipit berth variants match original budgets",()=>{
 const configurations=[{"id":"earp","colors":["red","silver","white"],"stem":"ships/small/earp/earp_","parked":{"triangles":3872,"primitives":8},"flight":{"triangles":4016,"primitives":10},"limit":92000},{"id":"meditech","colors":["red","turquoise","white"],"stem":"ships/small/meditech/medtech_","parked":{"triangles":4252,"primitives":6},"flight":{"triangles":4228,"primitives":7},"limit":93000},{"id":"pearce-x6","colors":["graphite","red","white"],"stem":"ships/small/pearce_x6/x6_","parked":{"triangles":3644,"primitives":6},"flight":{"triangles":3724,"primitives":7},"limit":84000},{"id":"rayfam","colors":["purple","teal","yellow"],"stem":"ships/small/rayfam/rayfam_","parked":{"triangles":2808,"primitives":6},"flight":{"triangles":2840,"primitives":6},"limit":68000},{"id":"shipit","colors":["blue","red","white"],"stem":"ships/small/calico_shipit/shipit_","parked":{"triangles":1144,"primitives":15},"flight":{"triangles":1288,"primitives":20},"limit":36000}];
 const seen=new Set();
 const cost=(path,limit)=>{
  const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=limit);
  const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);
  const ps=d.meshes.flatMap(m=>m.primitives);
  return {triangles:ps.reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),primitives:ps.length};
 };
 for(const c of configurations){
  const base=pilotShip(c.id);
  assert.deepEqual(cost(base.file,c.limit),c.parked);
  assert.deepEqual(cost(base.flightFile,c.limit),c.flight);
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
   assert.deepEqual(islandBerthShip(base,planet,0),base);
   for(const [i,color] of c.colors.entries()){
    const p=islandBerthShip(base,planet,i+1);
    assert.deepEqual(p,{...base,file:c.stem+color+"_off.glb",flightFile:c.stem+color+"_flight.glb"});
    assert.deepEqual(islandBerthShip(base,planet,i+2+c.colors.length),p);
    assert.equal(shipNose(p.flightFile),base.nose);
    if(!seen.has(p.file)){assert.deepEqual(cost(p.file,c.limit),c.parked);seen.add(p.file);}
    if(!seen.has(p.flightFile)){assert.deepEqual(cost(p.flightFile,c.limit),c.flight);seen.add(p.flightFile);}
   }
  }
  assert.deepEqual(islandBerthShip(base,"orbis",1),base);
  assert.deepEqual(pilotShip(c.id),base);
 }
 assert.equal(seen.size,30);
});


test("X5 compact, Lowbie and Imp berth colors retain original parked/flight budgets",()=>{
 const configurations=[{"id":"pearce-x5","colors":["neon","red","white"],"stem":"ships/xsmall/pearce_x5/x5_","park":"_compact_off","fly":"_compact_flight","parked":[4344,19],"flight":[4392,20],"limit":91000},{"id":"lowbie","colors":["orange","violet"],"stem":"ships/xsmall/Fimbul Lowbie/hovercar_red_","park":"off","fly":"","shared":true,"parked":[3276,20],"flight":[3916,22],"limit":212000},{"id":"imp-tip","colors":["white","yellow"],"stem":"ships/small/imp_tip_wings/imp_","park":"_mech","fly":"_flight","parked":[2992,73],"flight":[2992,73],"limit":62000}];
 const seen=new Set();
 const cost=(path,limit)=>{
  const glb=readFileSync(new URL("../mini-sim/assets/mesh/"+path,import.meta.url));
  assert.equal(glb.readUInt32LE(0),0x46546c67);assert.ok(glb.length<=limit,path);
  const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
  assert.equal(d.images?.length??0,0);const ps=d.meshes.flatMap(m=>m.primitives);
  assert.ok(ps.every(p=>(p.mode??4)===4));
  return [ps.reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),ps.length];
 };
 for(const c of configurations){
  const base=pilotShip(c.id);
  assert.deepEqual(cost(base.file,c.limit),c.parked);assert.deepEqual(cost(base.flightFile,c.limit),c.flight);
  for(const planet of ["first","akenat","ioki","pearce","fable","opus"]){
   assert.deepEqual(islandBerthShip(base,planet,0),base);
   for(const [i,color] of c.colors.entries()){
    const p=islandBerthShip(base,planet,i+1);
    assert.deepEqual(p,{...base,file:c.stem+(c.shared?c.park:color+c.park)+".glb",flightFile:c.stem+color+c.fly+".glb"});
    assert.deepEqual(islandBerthShip(base,planet,i+2+c.colors.length),p);
    assert.equal(shipNose(p.flightFile),base.nose);
    for(const [path,budget] of [[p.file,c.parked],[p.flightFile,c.flight]]){
     if(!seen.has(path)){assert.deepEqual(cost(path,c.limit),budget);seen.add(path);}
    }
   }
  }
  assert.deepEqual(islandBerthShip(base,"orbis",1),base);assert.deepEqual(pilotShip(c.id),base);
 }
 assert.equal(seen.size,13); // 12 new GLBs and Lowbie's shared original off
});


const {twinsunDecorCrystal}=await import("../mini-sim/first-planet/src/game/island/planet-props.ts");
test("Twinsun green crystal replaces only an existing decorative slot; the stock rock stays the rock of the island",()=>{
 const path="twinsun_pack01/twinsun_pack01/assembled/crystal_rock_green.glb";
 for(const id of ["first","akenat","ioki","pearce","fable","opus","orbis"])for(const seed of [0,1,2,3,4294967295])assert.equal(twinsunDecorCrystal(id,seed),id==="first"&&seed%2===1?path:undefined);
 const readShared=p=>readFileSync(new URL("../mini-sim/assets/mesh/"+p,import.meta.url));
 const budget=b=>{assert.equal(b.readUInt32LE(0),0x46546c67);const d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());const p=d.meshes.flatMap(m=>m.primitives);return [p.reduce((n,x)=>n+d.accessors[x.indices??x.attributes.POSITION].count/3,0),p.length,d.images?.length??0];};
 const green=readShared(path);assert.ok(green.length<=51000);assert.deepEqual(budget(green),[786,9,0]);
 // IDEA-006: the island's crystal props are crab houses now. The rock inside
 // them is still the stock rock, node for node and vertex for vertex; only the
 // crab was added under it.
 const SHELL=["Crystal_small","Crystal_side","Crystal_main","Pebble_right","Pebble_left","Rock_front","Rock_right","Rock_left","Main_rock"];
 const rockOf=buf=>{const d=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString());const out={};for(const node of d.nodes){if(!SHELL.includes(node.name))continue;const prim=d.meshes[node.mesh].primitives[0];out[node.name]={position:d.accessors[prim.attributes.POSITION],color:d.accessors[prim.attributes.COLOR_0],rotation:(node.matrix??[]).slice(0,12)};}return out;};
 for(const c of ["amber","cyan","violet"]){
  const preview=readFileSync(new URL("../mini-sim/first-planet/mesh/crystal_"+c+".glb",import.meta.url));
  const stock=readShared("twinsun_pack01/twinsun_pack01/assembled/crystal_rock_"+c+".glb");
  assert.notDeepEqual(preview,stock,"the island's crystal is still a copy of the stock file");
  assert.deepEqual(rockOf(preview),rockOf(stock),"the rock of the crab house is not the stock rock");
  assert.deepEqual(budget(preview),[1420,32,0]);
 }
});


test("Dec09 stock: three original desert details enter the normal seed-selected Twinsun scatter",()=>{
 const specs=[[1,"rocks_gray",400,136,6,25888],[2,"cactus_branching",412,250,12,27888],[3,"shrub_dry",360,84,8,37236]];
 for(const [slot,name,tris,primary,spots,bytes] of specs){
   const file="desert_details/"+name+".glb";
   for(const seed of [32,33,63,96,0xffffffff])assert.equal(desertScatterVariant("first",slot,seed),file);
   for(const seed of [0,1,31,64,95])assert.notEqual(desertScatterVariant("first",slot,seed),file);
   for(const id of ["akenat","ioki","pearce","fable","opus","orbis"])assert.equal(desertScatterVariant(id,slot,32),undefined);
   const glb=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
   assert.equal(glb.readUInt32LE(0),0x46546c67);assert.equal(glb.length,bytes);
   const d=JSON.parse(glb.subarray(20,20+glb.readUInt32LE(12)).toString());
   assert.equal(d.images?.length??0,0);
   assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),tris);
   assert.ok(scatterVariantFits(spots,primary,tris));
 }
 const scene=readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts",import.meta.url),"utf8");
 assert.match(scene,/if\(variant&&variantFile&&!batchOf\(variant,placed\.slice\(primaryCount\),primaryCount,variantFile\)\)\s*\{[\s\S]*?batchOf\(mesh,placed\.slice\(primaryCount\),primaryCount,usedStock\?stockFile:undefined\)/);
});


test("Dec09 original desert_pack01 variants occupy the existing Twinsun slots within budget",()=>{
 const rows=[[0,128,"cactus_tall",404,27508],[0,192,"cactus_cluster",888,57140],[1,128,"sandstone_boulders",240,14944]];
 for(const [slot,seed,name,triangles,bytes] of rows){
  const file="desert_pack01/"+name+".glb";
  assert.equal(desertScatterVariant("first",slot,seed),file);
  assert.equal(desertScatterVariant("first",slot,seed+256),file);
  for(const id of ["pearce","akenat","ioki","fable","opus"])assert.equal(desertScatterVariant(id,slot,seed),undefined);
  const b=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
  assert.equal(b.length,bytes);assert.equal(b.readUInt32LE(0),0x46546c67);
  const d=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(d.images?.length??0,0);
  assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),triangles);
  assert.ok(scatterVariantFits(6,300,triangles));assert.equal(scatterVariantFits(9,600,triangles),false);
 }
 assert.equal(desertScatterVariant("first",1,160),"desert_details/rocks_gray.glb");
});

test("IDEA-059b-1: each night island's sun follows its own clock and sets when night is full",async()=>{
  const { islandSolarSample } = await import("../mini-sim/first-planet/src/game/island/planet.ts");
  for(const id of ["pearce","fable","akenat","ioki","opus"]){
    const {period,phase}=ISLAND_SKY_CLOCK[id];
    const noon=((1-phase)%1)*period, night=(0.5-phase+1)%1*period;
    assert.ok(Math.abs(islandSolarSample(noon,id).up-1)<1e-9,id);
    assert.ok(islandSolarSample(night,id).up< -0.99,id);
  }
  assert.deepEqual(islandSolarSample(100,"pearce"),pearceSolarSample(100));
});

test("software renderer culls unlit and distant lamps but keeps light reaching into the frame",async()=>{
  const THREE=await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
  const {islandLights}=await import("../mini-sim/first-planet/src/game/island/light-volume.ts");
  const set=islandLights(), camera=new THREE.PerspectiveCamera(90,1,.1,100);
  const parent=new THREE.Group(), lamp=new THREE.PointLight(0xffffff,0,3);
  parent.add(lamp);
  set.lights.push(lamp);
  const visible=x=>{
    parent.position.set(x,0,-10);
    parent.updateMatrixWorld(true);
    set.update(camera);
    return lamp.visible;
  };
  assert.equal(visible(0),false);
  lamp.intensity=2;
  assert.equal(visible(30),false);
  assert.equal(visible(12),true);
  assert.equal(visible(16),true);
  assert.equal(visible(18),false);
  lamp.distance=0;
  assert.equal(visible(100),true);
  lamp.intensity=0;
  assert.equal(visible(0),false);
});
