import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
const source=fs.readFileSync(new URL("../mini-sim/assets/js/ring-panels.js",import.meta.url),"utf8");
const sandbox={};vm.runInNewContext(source,sandbox);
const M=sandbox.BCMRingPanels;
test("jet corridor inertia, braking and combat-speed clamp",()=>{
  const F=M.FLIGHT;
  let v=M.flightVelocity(0,1,.1,F);
  assert.ok(v>0&&v<F.airSpeed);
  assert.equal(M.flightVelocity(30,1,.1,F),F.airSpeed);
  for(let i=0;i<10;i++)v=M.flightVelocity(v,0,.1,F);
  assert.equal(v,0);
  assert.ok(M.flightVelocity(1,-1,.05,F)>0);
});
test("swept gates stop crossing from both directions, but allow the open gap",()=>{
  const g={x:0,width:.8,gap:3.2,base:2.7,amp:0,period:3,phase:0,ceilingY:5.4};
  assert.equal(M.flightGateHit(g,-3,0,3,0,0,.1,0),true);
  assert.equal(M.flightGateHit(g,3,0,-3,0,0,.1,0),true);
  assert.equal(M.flightGateHit(g,-3,1.5,3,1.5,0,.1,0),false);
  assert.equal(M.flightGateHit(g,-4,0,-3,0,0,.1,0),false);
});
test("generated flight corridor supports held thrust and reverse traversal",()=>{
  const p=M.buildFlightPanel(123,{x:1,y:2,z:3},{run:1});
  for(const t of [0,1.1,2.2,3.3])for(const direction of [-1,1]){
    const r=M.flightCrossable(p,t,{direction});
    assert.ok(r.ok&&r.presses>0,`time ${t}, direction ${direction}`);
  }
  assert.equal(M.flightCrossable(p,0,{noJet:true}).ok,false);
});

const RING_SRC=fs.readFileSync(new URL("../mini-sim/assets/js/ring-platformer.js",import.meta.url),"utf8");

test("Ring bounded room cache preserves both active pilots' physics and disposes retired geometries once",()=>{
 const code=RING_SRC.slice(RING_SRC.indexOf("      const RING_PANEL_CACHE_LIMIT"),RING_SRC.indexOf("      function buildCellPanel("));
 const {detachRingPanel,activateCachedRingPanel,rememberRingPanel}=new Function(code+";return {detachRingPanel,activateCachedRingPanel,rememberRingPanel}")();
 let disposed=0;const room={remove(){},add(){}};
 const base={cellRoom:true},world={platforms:[base]},path={room},cache=new Map();
 const make=n=>{const geo={dispose(){disposed++}},group={traverse(fn){fn({geometry:geo});fn({geometry:geo});}};
   return {group,grid:[String(n)],spikes:[],crumbles:[{crumbleAt:10}],slicers:[],timedSpikes:[],flight:{startedAt:n,bubbles:[{taken:true}]},platforms:[{cellPanel:true,n}]};};
 const a=make(1),b=make(2);
 rememberRingPanel(cache,"a",a);activateCachedRingPanel(world,path,a);
 detachRingPanel(world,path);rememberRingPanel(cache,"b",b);activateCachedRingPanel(world,path,b);
 assert.equal(path.panelGrid,b.grid);assert.equal(world.platforms[1],b.platforms[0]);
 detachRingPanel(world,path);activateCachedRingPanel(world,path,a);rememberRingPanel(cache,"a",a);
 assert.equal(path.flight.startedAt,1);assert.equal(path.flight.bubbles[0].taken,true);
 assert.equal(path.crumbles[0].crumbleAt,10);assert.equal(world.platforms[1],a.platforms[0]);assert.equal(disposed,0);
 rememberRingPanel(cache,"c",make(3));rememberRingPanel(cache,"d",make(4));
 assert.equal(cache.size,3);assert.equal(cache.has("b"),false);assert.equal(cache.has("a"),true);assert.equal(disposed,1);
 detachRingPanel(world,path);assert.equal(world.platforms.length,1);assert.equal(path.panelGrid,null);assert.equal(path.flight,null);
});

test("evicted Ring rooms retain physical clocks without retaining GPU objects",()=>{
 const code=RING_SRC.slice(RING_SRC.indexOf("      const RING_PANEL_CACHE_LIMIT"),RING_SRC.indexOf("      function buildCellPanel("));
 const {rememberRingPanel,restoreRingPanel}=new Function(code+";return {rememberRingPanel,restoreRingPanel}")();
 const make=()=>({flightCell:true,group:{traverse(){}},crumbles:[{minX:1,maxX:3,mesh:{visible:true}}],
   flight:{startedAt:100,bubbles:[{taken:false,respawnAt:0,mesh:{visible:true}}]}});
 const cache=new Map(),states=new Map(),a=make();
 a.crumbles[0].crumbleAt=1000;
 a.flight.bubbles[0].taken=true;a.flight.bubbles[0].respawnAt=7000;
 rememberRingPanel(cache,"a",a,states);
 for(const k of ["b","c","d"])rememberRingPanel(cache,k,make(),states);
 assert.equal(cache.has("a"),false);assert.equal(cache.size,3);
 const saved=states.get("a");assert.equal(saved.group,undefined);assert.equal(saved.flight.bubbles[0].mesh,undefined);
 const rebuilt=make();restoreRingPanel(rebuilt,saved,2000);
 assert.equal(rebuilt.flight.startedAt,100);
 assert.equal(rebuilt.flight.bubbles[0].mesh.visible,false);
 assert.equal(rebuilt.crumbles[0].gone,true);assert.equal(rebuilt.crumbles[0].minX,-9999);
 assert.equal(rebuilt.crumbles[0].homeMinX,1);
 const early=make();restoreRingPanel(early,saved,1200);
 assert.equal(early.crumbles[0].crumbleAt,1000);assert.equal(early.crumbles[0].mesh.visible,true);
 const late=make();restoreRingPanel(late,saved,8000);
 assert.equal(late.crumbles[0].minX,1);assert.equal(late.flight.bubbles[0].taken,false);
 const changed=make();changed.flightCell=false;restoreRingPanel(changed,saved,2000);
 assert.equal(changed.crumbles[0].gone,undefined);
});

test("Ring exits retain the real entrance and require physical contact",()=>{
 const dirs=["xp","xn","zp","zn"];
 for(let mask=1;mask<16;mask++){
  const open=Object.fromEntries(dirs.map((d,i)=>[d,!!(mask&(1<<i))]));
  const enabled=dirs.filter(d=>open[d]);
  for(const incoming of enabled)for(const route of enabled)for(const side of ["left","right"]){
   const doors=M.panelDoors(open,route,incoming,side),other=side==="left"?"right":"left";
   assert.equal(doors[side],incoming);
   if(route!==incoming)assert.equal(doors[other],route);
   assert.notEqual(doors.left,doors.right);
   let next=doors;const reached=new Set([doors[other]]);
   for(let i=0;i<4;i++){next=M.cyclePanelDoor(open,next,other);assert.equal(next[side],incoming);reached.add(next[other]);}
   for(const d of enabled.filter(d=>d!==incoming))assert.ok(reached.has(d));
  }
 }
 for(const side of ["left","right"]){
  const sign=side==="left"?-1:1;
  assert.equal(M.doorContact(sign*8.7,0,9,side),true);
  assert.equal(M.doorContact(sign*8.7,1,9,side),false);
  assert.equal(M.doorContact(0,0,9,side),false);
 }
 const h=M.panelHatch({flight:{islands:[{minX:1,maxX:3,y:1.2}]}});
 assert.equal(M.hatchContact(2,1.2,h,true),true);
 assert.equal(M.hatchContact(2,0,h,true),false);
 assert.equal(M.hatchContact(2,1.2,h,false),false);
 for(let seed=1;seed<=512;seed++){
  for(const open of [{yp:true},{yn:true},{yp:true,yn:true}]){
   const panel=M.buildPanel(seed,{x:1,y:1,z:2,open},{run:3});
   assert.ok(panel.grid.every(row=>row.slice(7,10)==="..."),"clear P1/P2 vertical shaft, seed "+seed);
   assert.ok(M.crossable(panel.grid));
  }
 }
});

test("return from Ring exploration does not require defeating the bosses",()=>{
 const code=RING_SRC.slice(RING_SRC.indexOf("      function faceAsteroidRoute("),RING_SRC.indexOf("      function enterRingCell("));
 const home={x:0,y:1,z:0},other={x:1,y:1,z:0},maze={startCell:home};
 const path={nodes:new Map([["home",home]]),keyOf:()=>"home",objectiveNode:()=>null,nextDirectionToward:()=>null,visitedLarge:true,departed:true,routeCrystals:[]};
 const world={cellPath:path,defeatedBosses:0},window={};
 const face=new Function("maze","window",code+";return faceAsteroidRoute")(maze,window);
 face(world,other,{});assert.ok(!path.pendingReturn);
 face(world,home,{});assert.equal(path.pendingReturn,true);
 path.pendingReturn=false;path.visitedLarge=false;
 face(world,home,{});assert.equal(path.pendingReturn,false);
 window.BCMWorldMission={hydrogenUnlocked:true,hydrogenCount:1};path.routeCrystals=[{taken:false}];
 face(world,home,{});assert.equal(path.pendingReturn,false);
 path.routeCrystals[0].taken=true;
 face(world,home,{});assert.equal(path.pendingReturn,true);
});

test("BUG-129: a slow frame holds the flight room's clock back, so a pilot dropped on the balloon pops it at any frame rate",()=>{
 const code=RING_SRC.slice(RING_SRC.indexOf("      const RING_PANEL_CACHE_LIMIT"),RING_SRC.indexOf("      function buildCellPanel("));
 const {holdFlightClocks}=new Function(code+";return {holdFlightClocks}")();
 const drop=(fps,hold)=>{
  let pops=0;
  for(let i=0;i<60;i+=1){
   const b={x:0,y:1.35,radius:.42,ampX:.7,ampY:.12,period:5+(i%4)*.5,phase:i*.37};
   const flight={startedAt:0},cached={startedAt:0},path={flight,panelCache:new Map([["here",{flight}],["next",{flight:cached}],["plain",{flight:null}]])};
   const real=1000/fps,dt=Math.min(.05,real/1000);
   let now=i*713;
   const at=M.balloonAt(b,now/1000),x=at.x;
   let y=at.y+.7,vy=0,touch=null;
   while(!touch&&y>-1.2){
    now+=real;if(hold)holdFlightClocks(path,real-dt*1000);
    const t=(now-flight.startedAt)/1000,before=y;
    vy-=M.FLIGHT.gravity*dt;y+=vy*dt;
    touch=M.balloonTouch(b,t-dt,t,before,x,y);
   }
   assert.equal(cached.startedAt,flight.startedAt,"rooms kept for the other pilot are held as well, each once");
   if(touch==="pop")pops+=1;
  }
  return pops;
 };
 for(const fps of [60,20,10,5,3,2])assert.equal(drop(fps,true),60,fps+" frames a second");
 assert.ok(drop(5,false)<45,"on the wall clock the balloon ran away");
 const frame=RING_SRC.slice(RING_SRC.indexOf("      function frame(now) {"));
 assert.ok(frame.indexOf("holdFlightClocks(worldState.cellPath")>0&&frame.indexOf("holdFlightClocks(worldState.cellPath")<frame.indexOf("updatePlayers(dt)"));
});
