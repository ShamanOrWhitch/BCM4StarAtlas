import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../mini-sim/assets/js/scene-transition.js",import.meta.url),"utf8");
const scope={};vm.runInNewContext(src,scope);
const T=scope.BCMSceneTransition;
test("V1: transition data retains exact crew, location and arrival, and interpolates actual camera angles",()=>{
 const input={id:"hatch-1",from:"deck",to:"side",label:"Трюм",crewId:"pilot",position:{x:5,y:16},arrival:{room:1,x:-.2}};
 const p=T.point(input);input.position.x=8;assert.equal(p.position.x,5);assert.equal(p.crewId,"pilot");assert.equal(p.arrival.x,-.2);
 const track=T.track(p,100);
 const start=T.sample(track,100),mid=T.sample(track,460),end=T.sample(track,820);
 assert.equal(start.x,17);assert.equal(start.y,21);assert.equal(start.zoom,1.45);
 assert.equal(mid.progress,.5);assert.equal(mid.x,25.5);assert.equal(mid.y,13);assert.equal(mid.done,false);
 assert.equal(end.x,34);assert.equal(end.y,5);assert.equal(end.zoom,2.1);assert.equal(end.done,true);
 assert.equal(T.sample(track,1e5).x,end.x);assert.equal(T.sample(track,-5).x,start.x);
});
test("V1: room door and reverse side track have exact endpoints; reduced motion never delays ownership",()=>{
 const point=(from,to)=>T.point({id:"door",from,to,label:"Лазарет",position:{x:3,y:7},arrival:{room:0}});
 const initial={...T.views.deck,zoom:1.2},door=T.track(point("deck","room"),10,{initial});
 assert.equal(T.sample(door,10).zoom,1.2);assert.equal(T.sample(door,730).zoom,1.72);
 const back=T.track(point("side","deck"),100,{reduced:true});assert.equal(T.sample(back,100).done,true);
 assert.equal(T.sample(back,100).x,17);assert.equal(T.sample(back,100).zoom,1.45);
 assert.throws(()=>T.point({id:"invalid",from:"unknown",to:"side"}),/Incomplete/);
});

test("C5: retained origin lease hides and disables exactly one view, restores prior state once",()=>{
 const attributes=new Set(),node={inert:false,hasAttribute:k=>attributes.has(k),setAttribute:k=>attributes.add(k),removeAttribute:k=>attributes.delete(k)};
 let releases=0;const lease=T.claimOrigin(node,()=>releases++);
 assert.equal(node.inert,true);assert.ok(attributes.has("data-bcm-deck-underlay"));
 assert.equal(lease.release(),true);assert.equal(node.inert,false);assert.equal(attributes.size,0);
 assert.equal(lease.release(),false);assert.equal(releases,1);
 node.inert=true;attributes.add("data-bcm-deck-underlay");T.claimOrigin(node).release();
 assert.equal(node.inert,true);assert.ok(attributes.has("data-bcm-deck-underlay"));
});
test("C5: live flight pause lease restores prior clock without deleting velocity or strategy orders",()=>{
 const source=readFileSync(new URL("../mini-sim/assets/js/mini-sim.js",import.meta.url),"utf8");
 const start=source.indexOf("    window.BCMiniSimAPI.claimDeckPause = "),end=source.indexOf("    window.BCMiniSimAPI.getRuntime",start);
 assert.ok(start>=0&&end>start);
 const build=new Function("initial","window","tactics","clearStoredInputState","performance",
  "let externalPause=initial;"+source.slice(start,end)+"return ()=>externalPause;");
 for(const initial of [false,true]){
  const api={},tactics={orders:[{x:42}],selected:"own",sampled:0};let clears=0;
  const paused=build(initial,{BCMiniSimAPI:api},tactics,()=>clears++,{now:()=>100});
  const release=api.claimDeckPause();assert.equal(paused(),true);
  assert.deepEqual(tactics.orders,[{x:42}]);assert.equal(tactics.selected,"own");
  release();assert.equal(paused(),initial);assert.equal(tactics.sampled,100);assert.equal(clears,2);
  release();assert.equal(clears,2);
 }
});

test("C5/T4: carried boarding buttons must be released before the new view owns them",()=>{
 const pad=(id,value)=>({buttons:Array.from({length:17},(_,i)=>({pressed:i===id&&value===1,value:i===id?value:0}))});
 for(const id of [0,2,3,8,11])assert.equal(T.neutralPad(pad(id,1)),false);
 assert.equal(T.neutralPad(pad(2,.8)),false);
 assert.equal(T.neutralPad(pad(-1,0)),true);assert.equal(T.neutralPad(null),true);
});

 test("V1 QA publishes real intermediate camera frames after render and keeps original entry assertions",()=>{
 const runtime=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
 const branch=runtime.slice(runtime.indexOf("if(viewTurn){"),runtime.indexOf("const damage=window.BCMCalicoVoyageHost?.damage(session.shipId);",runtime.indexOf("if(viewTurn){")));
 assert.ok(branch.indexOf("renderer.render(scene,camera)")>=0);
 assert.ok(branch.indexOf('"bcm:calico-turn-frame"')>branch.indexOf("renderer.render(scene,camera)"));
 assert.ok(branch.indexOf('"bcm:calico-turn-frame"')<branch.indexOf("if(t.done)"));
 assert.match(branch,/progress:t.progress,canvas/);
 });

 test("C5/T4 hold is mounted inside the active fullscreen layer and cleans up its listener",()=>{
 const src=readFileSync(new URL("../mini-sim/assets/js/hull-dive.js",import.meta.url),"utf8");
 const block=src.slice(src.indexOf("function mountHold(){"),src.indexOf("mountHold();document.addEventListener"));
 const root={},body={appendChild(n){n.parentNode=this;}},fs={appendChild(n){n.parentNode=this;}};
 const document={body,fullscreenElement:null};const mount=new Function("root","document",block+";return mountHold;")(root,document);
 mount();assert.equal(root.parentNode,body);document.fullscreenElement=fs;mount();assert.equal(root.parentNode,fs);
 document.fullscreenElement=null;mount();assert.equal(root.parentNode,body);
 assert.match(src,/removeEventListener\("fullscreenchange",mountHold\)/);
 });

test("V1: both visible turns paint exactly 50% once, including missed frames; reduced motion is immediate",()=>{
 for(const [from,to] of [["deck","side"],["side","deck"]]){
  const p=T.point({id:"hatch",from,to,label:"Hatch",position:{x:5,y:16},arrival:{room:1}});
  const t=T.track(p,100);
  for(const times of [[100,300,460,600,820],[100,210,900,916],[900,916]]){
   let previous=0;const frames=times.map(now=>{const f=T.sampleRenderedTurn(t,now,previous);previous=f.progress;return f;});
   assert.equal(frames.filter(f=>f.progress===.5).length,1);
   const mid=frames.find(f=>f.progress===.5);
   for(const axis of ["x","y","z","zoom"])assert.equal(mid[axis],(t.from[axis]+t.to[axis])/2);
   assert.equal(mid.done,false);assert.equal(frames.at(-1).done,true);
   assert.ok(frames.every((f,i)=>!i||f.progress>=frames[i-1].progress));
  }
  assert.equal(T.sampleRenderedTurn(T.track(p,100,{reduced:true}),100).done,true);
 }
});

test("C5: Warp menu consumes B for its closing frame; only a fresh B belongs to strategy",()=>{
 const source=readFileSync(new URL("../mini-sim/assets/js/mini-sim.js",import.meta.url),"utf8");
 const from=source.indexOf("  function tacticalPoll("),to=source.indexOf("  function tacticalRender(",from);
 const tactics={active:false,padB:false,button:null};let pressed=-1,toggles=0;
 const navigator={getGamepads:()=>[{connected:true,buttons:Array.from({length:17},(_,i)=>({pressed:i===pressed,value:Number(i===pressed)}))}]};
 const document={querySelector:()=>null};
 const poll=new Function("navigator","document","tactics","tacticalToggle",source.slice(from,to)+"\nreturn tacticalPoll;")(navigator,document,tactics,()=>toggles++);
 pressed=1;poll(.016,1,true);assert.equal(toggles,0);assert.equal(tactics.padB,true);
 poll(.016,2,false);assert.equal(toggles,0,"held B after closing Warp");
 pressed=-1;poll(.016,3,false);assert.equal(tactics.padB,false);
 pressed=1;poll(.016,4,false);assert.equal(toggles,1,"fresh B toggles strategy");
 assert.match(source,/const menuOwnsPad=pollGamepadMenu\(\);[\s\S]*?tacticalPoll\(dt,now,menuOwnsPad\);/);
});

test("V1 exact midpoint cannot stall on fractional animation timestamps",()=>{
 for(const [from,to] of [["deck","side"],["side","deck"]]){
  const p=T.point({id:"hatch",from,to,label:"Hatch",position:{x:5,y:16},arrival:{room:1}});
  const t=T.track(p,152.3);
  assert.ok(T.sample(t,t.start+t.duration/2).progress<.5,"fractional clock exposes rounding");
  const half=T.sampleRenderedTurn(t,1000,.2);
  assert.equal(half.progress,.5);
  assert.equal(half.done,false);
  const finish=T.sampleRenderedTurn(t,1016,half.progress);
  assert.equal(finish.progress,1);
  assert.equal(finish.done,true);
 }
});
