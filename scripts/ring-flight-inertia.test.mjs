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
