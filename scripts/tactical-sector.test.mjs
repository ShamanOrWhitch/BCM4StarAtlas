import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../mini-sim/assets/js/mini-sim.js",import.meta.url),"utf8");
const pure=source.slice(source.indexOf("  function tacticalBlock"),source.indexOf("  function tacticalAcceleration"));
const {tacticalBlock,tacticalDetour,tacticalRoute,tacticalDesired,tacticalApproachPoint}=new Function(pure+";return {tacticalBlock,tacticalDetour,tacticalRoute,tacticalDesired,tacticalApproachPoint}")();
const a={x:0,y:0,z:0}, b={x:100,y:0,z:0}, rock={x:50,y:0,z:0,radius:8,solid:true};
assert.equal(tacticalBlock(a,b,[]),null);
assert.equal(tacticalBlock(a,b,[rock]),rock);
assert.equal(tacticalBlock(a,b,[{...rock,y:100}]),null);
assert.equal(tacticalBlock(a,b,[{...rock,solid:false}]),null);
const detour=tacticalDetour(a,b,[rock]);
assert.ok(detour && detour!==b);
assert.equal(tacticalBlock(a,detour,[rock]),null);
assert.ok(tacticalDesired(a,{x:0,y:0,z:0},b,20,.5).x>0);
assert.ok(tacticalDesired(b,{x:5,y:0,z:0},b,20,.5).x<0);
assert.equal(tacticalBlock(a,b,[{...rock,y:100}]),null);
assert.equal(tacticalDetour(a,{x:50,y:0,z:0},[rock]),null);
assert.equal(tacticalBlock(detour,b,[rock]),null);
const vertical={x:0,y:100,z:0}, overhead={x:0,y:50,z:0,radius:8,solid:true};
assert.equal(tacticalBlock(a,vertical,[overhead]),overhead);
assert.ok(tacticalDetour(a,vertical,[overhead]));
// Integrate the real drag equation with capped acceleration for a 100m order.
let p={x:0,y:0,z:0},v={x:0,y:0,z:0},dt=1/60;
for(let i=0;i<1800;i++){
  const acc=tacticalDesired(p,v,b,22,.1);
  const clamp=x=>Math.max(-12,Math.min(12,x)),decay=Math.exp(-.1*dt),impulse=(1-decay)/.1,distance=(dt-impulse)/.1;
  for(const k of ["x","y","z"]){p[k]+=clamp(acc[k])*distance+v[k]*impulse;v[k]=v[k]*decay+clamp(acc[k])*impulse;}
}
assert.ok(Math.abs(p.x-100)<1 && Math.abs(v.x)<.65,JSON.stringify({p,v}));
const dock={x:100,y:0,z:0,radius:8,dock:true};
assert.equal(tacticalApproachPoint(a,dock).x,88);
assert.equal(tacticalApproachPoint({x:95,y:0,z:0},dock).x,95);
assert.equal(tacticalApproachPoint(a,{x:100,y:0,z:0,kind:"station",radius:10}).x,80);
assert.equal(tacticalApproachPoint(a,{...dock,entry:{x:14,y:2,z:1}}).y,2);
console.log("tactical routing / braking / approach: 18 checks passed");

const larger={x:65,y:0,z:0,radius:30,solid:true};
assert.equal(tacticalBlock(a,b,[rock,larger]),larger,"first contact, not closest center");
for(const obstacles of [
 [rock,{x:76,y:0,z:0,radius:8,solid:true}],
 [{x:28,y:0,z:0,radius:9,solid:true},{x:55,y:0,z:0,radius:12,solid:true},{x:77,y:0,z:0,radius:8,solid:true}],
 [{x:35,y:0,z:0,radius:13,solid:true},{x:65,y:0,z:0,radius:12,solid:true},{x:50,y:20,z:0,radius:9,solid:true}]
]){
 const route=tacticalRoute(a,b,obstacles);
 assert.ok(route&&route.length>=2);
 assert.equal(route.at(-1),b);
 let p=a;
 for(const q of route){assert.equal(tacticalBlock(p,q,obstacles),null);p=q;}
}
assert.equal(tacticalRoute(a,{x:50,y:0,z:0},[rock]),null);
const orderCode=source.slice(source.indexOf("  function tacticalClearOrders("),source.indexOf("  // Segment/sphere clearance"));
const state={active:true,snapshot:{objects:[{kind:"player",id:"own"}]},selected:"own",orders:[],route:[],appendOrder:false};
const api=new Function("tactics","ship",orderCode+";return {tacticalPoint,tacticalClearOrders,tacticalStartOrder}")(state,{position:a});
assert.ok(api.tacticalPoint(20,0));assert.ok(api.tacticalPoint(40,0,0,false,true));
assert.equal(state.target.x,20);assert.equal(state.orders[0].x,40);
api.tacticalStartOrder(state.orders.shift());assert.equal(state.target.x,40);
api.tacticalClearOrders();assert.equal(state.target,null);assert.equal(state.orders.length,0);
console.log("multi-obstacle routes and order queue pass");
