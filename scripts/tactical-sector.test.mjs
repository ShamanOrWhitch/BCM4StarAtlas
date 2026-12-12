import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const source=readFileSync(new URL("../mini-sim/assets/js/mini-sim.js",import.meta.url),"utf8");
const pure=source.slice(source.indexOf("  function tacticalBlock"),source.indexOf("  function tacticalAcceleration"));
const {tacticalBlock,tacticalDetour,tacticalDesired,tacticalApproachPoint}=new Function(pure+";return {tacticalBlock,tacticalDetour,tacticalDesired,tacticalApproachPoint}")();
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
