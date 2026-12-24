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
const api=new Function("tactics","ship","tacticalFleetSelection",orderCode+";return {tacticalPoint,tacticalClearOrders,tacticalStartOrder}")(state,{position:a},()=>null);
assert.ok(api.tacticalPoint(20,0));assert.ok(api.tacticalPoint(40,0,0,false,true));
assert.equal(state.target.x,20);assert.equal(state.orders[0].x,40);
api.tacticalStartOrder(state.orders.shift());assert.equal(state.target.x,40);
api.tacticalClearOrders();assert.equal(state.target,null);assert.equal(state.orders.length,0);
console.log("multi-obstacle routes and order queue pass");

const {tacticalTrackMotion,tacticalFollowGoal,tacticalFollowDesired}=new Function(pure+";return {tacticalTrackMotion,tacticalFollowGoal,tacticalFollowDesired}")();
const old={id:"sector",objects:[{id:"t",kind:"traffic",x:0,y:0,z:0,radius:5}]};
const fresh={id:"sector",objects:[{id:"t",kind:"traffic",x:1,y:0,z:0,radius:5}]};
tacticalTrackMotion(old,fresh,.2);assert.equal(fresh.objects[0].motion.x,5);
const follow=tacticalFollowGoal({x:50,y:0,z:0},fresh.objects[0],22);
assert.equal(follow.point.x,-23);assert.equal(follow.velocity.x,5);
assert.ok(Math.abs(tacticalFollowGoal(a,{...fresh.objects[0],motion:{x:200,y:0,z:0}},20).velocity.x-14)<1e-8);
const moving={...fresh.objects[0],x:50};
let escort={x:0,y:0,z:0},ev={x:0,y:0,z:0};
for(let i=0;i<2400;i++){
 moving.x+=5*dt;
 const g=tacticalFollowGoal(escort,moving,22),acc=tacticalFollowDesired(escort,ev,g,22,.1);
 const decay=Math.exp(-.1*dt),impulse=(1-decay)/.1,distance=(dt-impulse)/.1;
 for(const k of ["x","y","z"]){const c=Math.max(-12,Math.min(12,acc[k]));escort[k]+=c*distance+ev[k]*impulse;ev[k]=ev[k]*decay+c*impulse;}
}
assert.ok(Math.abs(moving.x-escort.x-24)<1);assert.ok(Math.abs(ev.x-5)<.1);
const waitApi=new Function("tactics","ship","tacticalFleetSelection",orderCode+";return {tacticalPoint,tacticalWait,tacticalAdvanceOrder}")(state,{position:a},()=>null);
waitApi.tacticalPoint(20,0);waitApi.tacticalPoint(40,0,0,false,true);waitApi.tacticalWait("blocked",1000);
assert.equal(state.target.x,20);assert.equal(state.orders.length,1);assert.equal(state.waiting,true);assert.equal(state.planAfter,1900);
assert.ok(waitApi.tacticalAdvanceOrder("done"));assert.equal(state.target.x,40);assert.equal(state.waiting,false);
waitApi.tacticalPoint(50,0,0,true,false,null,"t");assert.equal(state.followId,"t");
console.log("moving escort and blocked-order preservation pass");

const fleetPure=source.slice(source.indexOf("  function tacticalFleetStep("),source.indexOf("  function updateTacticalFleet("));
const flightPure=source.slice(source.indexOf("  function flightCoefficients("),source.indexOf("  // Tactical sector view"));
const {tacticalFleetStep}=new Function(pure.slice(0,pure.indexOf("  function tacticalFleetStep("))+flightPure+fleetPure+";return {tacticalFleetStep}")();
const unit={velocity:{x:0,y:0,z:0},target:{x:90,y:0,z:0},queue:[{x:110,y:0,z:0}],route:[],retry:0,state:""};
let unitPos={x:0,y:0,z:0};const cover={x:45,y:0,z:0,radius:8,solid:true};
for(let i=0;i<4200;i++){
 unitPos=tacticalFleetStep(unit,unitPos,[cover],1/60,5);
 assert.ok(Math.hypot(unitPos.x-cover.x,unitPos.y-cover.y,unitPos.z-cover.z)>=13-1e-6);
}
assert.ok(Math.hypot(unitPos.x-110,unitPos.y,unitPos.z)<1.3,JSON.stringify({unit,unitPos}));
assert.equal(unit.target,null);assert.equal(unit.queue.length,0);
const blocked={velocity:{x:0,y:0,z:0},target:{x:45,y:0,z:0},queue:[{x:90,y:0,z:0}],route:[],retry:0};
let stopped={x:0,y:0,z:0};
for(let i=0;i<120;i++)stopped=tacticalFleetStep(blocked,stopped,[cover],1/60,5);
assert.equal(blocked.target.x,45);assert.equal(blocked.queue.length,1);assert.equal(blocked.waiting,true);
const eligibility=source.slice(source.indexOf("  function tacticalFleetEligible("),source.indexOf("  function tacticalFleetSelection("));
const eligible=new Function("shipKey",eligibility+";return tacticalFleetEligible")(v=>String(v||"").toLowerCase());
const makeDock=(id,parked=false)=>({id,name:id,pivot:{visible:true,userData:{playerParked:parked}}});
const a1=makeDock("opal"),a2=makeDock("opal"),b1=makeDock("solos"),parked=makeDock("opal",true);
const allowed=eligible([a1,a2,b1,parked],[{name:"opal",quantity:3},{name:"solos",quantity:0}],{id:"opal",name:"opal"});
assert.equal(allowed.size,2);assert.ok(allowed.has(parked)&&allowed.has(a1));assert.ok(!allowed.has(b1)&&!allowed.has(a2));
console.log("physical fleet orders, obstacle clearance, queue preservation and fleet allocation pass");

const {tacticalHeading:turnHull}=new Function(pure+";return {tacticalHeading}")();
let heading={yaw:0,pitch:0};for(let i=0;i<100;i++)heading=turnHull(heading,{x:0,y:0,z:1},1/60);assert.ok(heading.aligned);assert.ok(Math.abs(Math.cos(heading.yaw)+1)<.02);
const turnUnit={heading:{yaw:0,pitch:0},velocity:{x:0,y:0,z:0},target:{x:0,y:0,z:50},queue:[],route:[],retry:0};let turnPos={x:0,y:0,z:0};
for(let i=0;i<30;i++)turnPos=tacticalFleetStep(turnUnit,turnPos,[],1/60,5);assert.ok(Math.hypot(turnPos.x,turnPos.y,turnPos.z)<.01,"hull must rotate before moving backwards");
for(let i=0;i<1800;i++)turnPos=tacticalFleetStep(turnUnit,turnPos,[],1/60,5);assert.ok(Math.hypot(turnPos.x,turnPos.y,turnPos.z-50)<1.3,JSON.stringify(turnPos));assert.equal(turnUnit.target,null);
console.log("fleet pre-turn and arrival pass");

// BUG-090: the flown hull turns to its course in the strategy view.
const {tacticalOwnHeading}=new Function(pure+";return {tacticalOwnHeading}")();
const nose=h=>({x:-Math.sin(h.yaw)*Math.cos(h.pitch),y:Math.sin(h.pitch),z:-Math.cos(h.yaw)*Math.cos(h.pitch)});
const still={x:0,y:0,z:0};
let own={yaw:0,pitch:0,roll:0},banked=0;
own=tacticalOwnHeading(own,{x:80,y:0,z:0},still,1/60);assert.ok(Math.abs(own.yaw)<.06,"the turn is smooth, not a jump");
for(let i=0;i<240;i++){own=tacticalOwnHeading(own,{x:80,y:0,z:0},still,1/60);banked=Math.min(banked,own.roll);}
assert.ok(nose(own).x>.98,"nose to the order on the right");assert.ok(banked<-.15,"banks into a right turn");assert.ok(Math.abs(own.roll)<.01,"levels out");
for(let i=0;i<240;i++)own=tacticalOwnHeading(own,{x:0,y:0,z:80},{x:9,y:0,z:0},1/60);
assert.ok(nose(own).z>.98,"an order behind turns the hull round while it still drifts");
for(let i=0;i<240;i++)own=tacticalOwnHeading(own,{x:.5,y:0,z:0},{x:-5,y:0,z:0},1/60);
assert.ok(nose(own).x<-.98,"with no far order the nose follows the motion");
const kept=own.yaw;for(let i=0;i<120;i++)own=tacticalOwnHeading(own,still,still,1/60);
assert.equal(own.yaw,kept,"a stopped hull keeps its course");
for(let i=0;i<240;i++)own=tacticalOwnHeading(own,{x:0,y:90,z:0},still,1/60);
assert.equal(own.yaw,kept);assert.ok(Math.abs(own.pitch)<.65,"a climb does not stand the hull on its tail");
assert.match(source,/tacticalOwnHeading\(\{yaw:now\.y,pitch:now\.x,roll:now\.z\}, tactics\.course, ship\.velocity, dt\)/);
console.log("own hull heading pass");
