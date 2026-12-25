// The hold really opens and draws its frames (24.12.2026: 0.17.675 threw while building the gas pump, the deck swallowed the
// error and nothing opened; the tests that only read the source were green). A small stand-in for the page, no browser.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
// The ladders and sliding bulkheads of every hold: a cabinet stands between them, not behind one.
const BEFORE_WALL=[[-4.1,.2025],[-2,.18],[0,.2025],[2,.18],[4.1,.2025]];
const cabinetBacks=o=>{const p=o.geometry.attributes.position,out=[];for(let i=0;i<p.count;i+=6)if(p.getZ(i)===0)out.push([p.getX(i),p.getX(i+1)]);return out;};
const hidden=b=>BEFORE_WALL.some(([x,half])=>b[0]<x+half-1e-4&&b[1]>x-half+1e-4);
const J=new URL("../mini-sim/assets/js/",import.meta.url);
async function hold({inset=0,pad=null,mode=null,plain=false,side="port",ship=null,info=null}={}){
const mk=(tag='div')=>{const kids=[];const st={};const e={tagName:tag.toUpperCase(),children:kids,childNodes:kids,dataset:{},style:new Proxy(st,{get:(t,k)=>k==='setProperty'?()=>{}:t[k]??'',set:(t,k,v)=>(t[k]=v,true)}),classList:{add(){},remove(){},toggle(){},contains:()=>false},attrs:{},
 setAttribute(k,v){this.attrs[k]=v},getAttribute(k){return this.attrs[k]??null},removeAttribute(){},hasAttribute(){return false},append(...x){kids.push(...x)},appendChild(x){kids.push(x);x.parentNode=e;return x},before(){},after(){},replaceChildren(...x){kids.length=0;kids.push(...x)},remove(){},removeChild(){},addEventListener(){},removeEventListener(){},
 getBoundingClientRect:()=>({left:0,top:0,right:1280,bottom:720,width:1280,height:720}),clientWidth:1280,clientHeight:720,focus(){},contains:()=>false,closest:()=>null,querySelectorAll:()=>[],textContent:'',hidden:false,
 getContext:()=>new Proxy({},{get:(t,k)=>k==='canvas'?e:k==='getImageData'?()=>({data:new Uint8ClampedArray(4)}):k==='measureText'?()=>({width:10}):/Gradient/.test(String(k))?()=>({addColorStop(){}}):t[k]??(()=>{}),set:(t,k,v)=>(t[k]=v,true)}),
 querySelector(s){return (this._q??={})[s]??=mk()}};return e};
const errs=[];const w={console:{...console,warn:(...a)=>errs.push(a),error:(...a)=>errs.push(a)},Math,JSON,Object,Array,Map,Set,WeakMap,Promise,Number,String,Date,Proxy,Symbol,Float32Array,Uint8Array,Uint8ClampedArray,Uint16Array,Uint32Array,Int8Array,Int16Array,Int32Array,Float64Array,ArrayBuffer,DataView,Error,TypeError,RegExp,parseInt,parseFloat,isFinite,isNaN,URL,setTimeout,clearTimeout,performance,TextDecoder,queueMicrotask,
 requestAnimationFrame:f=>(w._f=f,1),cancelAnimationFrame(){},addEventListener(){},removeEventListener(){},dispatchEvent(){},CustomEvent:class{},Event:class{},innerWidth:1280,innerHeight:720,devicePixelRatio:1,matchMedia:()=>({matches:false,addEventListener(){}}),navigator:{getGamepads:()=>[pad]},location:{href:'http://x/',search:''},getComputedStyle:()=>({}),
 localStorage:{getItem:()=>null,setItem(){}},Image:class{},ResizeObserver:class{observe(){}disconnect(){}}};
w.window=w;w.self=w;w.globalThis=w;const body=mk('body');let root=null;
w.document={createElement:t=>mk(t),createElementNS:(n,t)=>mk(t),body,head:mk(),documentElement:mk(),currentScript:{src:'http://x/assets/js/a.js'},getElementById:id=>id==='bcm-hull-dive'?root:null,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){},removeEventListener(){},hidden:false,fullscreenElement:null};
const ap=body.appendChild;body.appendChild=x=>{if(x.id==='bcm-hull-dive')root=x;return ap(x)};
vm.createContext(w);const load=f=>vm.runInContext(fs.readFileSync(new URL(f,J),'utf8'),w,{filename:f});
load('three.min.js');w.THREE.WebGLRenderer=class{constructor(){this.domElement=mk('canvas')}getContext(){return {getExtension:()=>null,getParameter:()=>''}}setClearColor(){}setDrawingBufferSize(){}setPixelRatio(){}setSize(){}render(s){w._scene=s}dispose(){}};
w.THREE.GLTFLoader=class{load(u,ok){const g=new w.THREE.Group();const m=new w.THREE.Mesh(new w.THREE.BoxGeometry(1,1,1),new w.THREE.MeshStandardMaterial());g.add(m);setTimeout(()=>ok({scene:g}),0)}loadAsync(u){return new Promise(r=>this.load(u,r))}};
w.THREE.TextureLoader=class{load(u,ok){return new w.THREE.Texture()}setCrossOrigin(){}};
w.BCMMiniSimConfig={shipCatalog:[{id:'calico-evac',crewPosts:['pilot','navigator','medical','rig']}]};
for(const f of ['crew-rig.js','crew-core.js','ship-damage-core.js','ship-deck-items.js','ship-deck-builds.js','calico-deck-core.js','calico-deck-items.js','calico-voyage-core.js','calico-voyage-host.js','hold-kits-atlas.js','hold-kits.js','hull-dive.js'])load(f)
const D=w.BCMShipDamage,C=w.BCMCalicoDeckItems,K=w.BCMCalicoDeckCore;D.setShip({id:'calico-evac',size:'medium'});
const items=C.initialItems();C.ensureToolbox?.(items);const crew=K.createWalkCrew([{id:'pilot',room:'bridge'},{id:'navigator',room:'medbay'}]),t=C.createTransport(crew,items),sideRef={value:side};
D.setPartySource(()=>[{id:'navigator',x:-1}]);D.hit({z:-1,power:50,side:'low'});D.hit({z:-1,power:50,side:'low'});D.part('life').condition=30;
const entry={shipId:'calico-evac',crewId:'pilot',profile:null,name:'x',room:0,padIndex:null,avatarCanvas:null,cargo:C.createHoldCargo(crew[0],items,t,()=>{},()=>sideRef.value),sideRef,cargoEntry:true,world:{props:[],sites:[],crew:[{id:'navigator',side:null,name:'n',url:'http://x/a.glb',height:1.7,x:-1}],hero:{url:'http://x/h.glb',height:1.78,species:'human'}},...(inset?{inset:true,companion:inset===2}:{})};
if(mode)w.BCMMiniSimSession={mode};const flying=ship?.(w.THREE);if(flying){w.BCMiniSimAPI={getRuntime:()=>({ship:flying})};if(plain)D.setShip({id:"other-ship",size:"medium"});else w.BCMCalicoVoyageHost={...w.BCMCalicoVoyageHost,helmStatus:()=>({ready:true})};}
if(info)D.setShip(info);
let closed=0;w.BCMHullDive.open(()=>{closed++;},plain?undefined:entry);assert.ok(root,"the hold is not on the page");
const frames=async n=>{let now=performance.now();for(let i=0;i<n;i++){const f=w._f;w._f=null;assert.ok(f,"the hold stopped drawing at frame "+i);f(now+=50);if(i%10===9)await new Promise(ok=>setTimeout(ok,0));}};
await new Promise(ok=>setTimeout(ok,20));await frames(80);
assert.deepEqual(errs.map(a=>a.map(x=>x?.stack||String(x)).join(" ")),[]);
return {w,root,D,flying,frames,closed:()=>closed,crew:w.BCMHullDive.crew()};}
for(const [name,inset] of [["from the deck",0],["as a window over the flight",1],["for the second player",2]])
 test("the Calico hold opens and draws "+name,async()=>{const h=await hold({inset});assert.equal(h.crew.length,1);assert.equal(h.crew[0].holds,null);assert.ok(h.w.BCMHullDive.cargoState().some(i=>i.type==="airpump"));});
// The press that opened the hold is still down on its first frames; only a second press of the same R3 closes it.
for(const [name,opts] of [["Calico, one player",{mode:"single"}],["Calico window over the flight",{mode:"single",inset:1}],["plain hold, one player",{mode:"single",plain:true}],["plain hold, two players",{mode:"multi",plain:true}]])
 test("R3 closes the hold it opened: "+name,async()=>{
  const pad={id:"QA pad",index:0,connected:true,mapping:"standard",timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},r3=on=>{pad.buttons[11]={pressed:on,value:on?1:0};pad.timestamp++;};
  r3(true);const h=await hold({pad,...opts});assert.equal(h.closed(),0,"the opening press closed the hold");
  r3(false);await h.frames(5);assert.equal(h.closed(),0);
  r3(true);await h.frames(1);assert.equal(h.closed(),1,"R3 did not close the hold");assert.ok(h.w.BCMHullDive.closedByPadRecently(),"the flight would open it again");
 });
test("in the open hold the Crew closes the breach and the picture keeps going",async()=>{const h=await hold();h.D.cargo().toolkits=80;await h.frames(700);assert.equal(h.D.part("nose-low").breach,0);});
test("a pilot without a separate forearm can hold a weapon (Ring drew no frame from 0.17.672)",()=>{
 const src=fs.readFileSync(new URL("crew-core.js",J),"utf8"),a=src.indexOf("    const both = layout"),b=src.indexOf("    const held = aim",a);assert.ok(a>0&&b>a);
 const lead=(arms,facing=1,holding=true)=>new Function("actor","layout",src.slice(a,b)+";return lead;")({holding,facing},{arms});
 const l={x:-.2},r={x:.2};assert.equal(lead([l,r]),1);assert.equal(lead([l,r],-1),0);assert.equal(lead([r,l]),0);
 assert.equal(lead([null,r]),1);assert.equal(lead([l,null]),0);assert.equal(lead([null,null]),1);assert.equal(lead(null),-1);assert.equal(lead([l,r],1,false),-1);
});
test("Crew colours are linear for the deck's sRGB renderer and stay as authored in the hold",()=>{
 const w={Math,Object,Array,Float32Array,Uint8Array,Uint16Array,Number,String,Map,Set,Promise,WeakMap,console};w.window=w;vm.createContext(w);
 for(const f of ["three.min.js","crew-rig.js","crew-core.js"])vm.runInContext(fs.readFileSync(new URL(f,J),"utf8"),w);
 const T=w.THREE,make=()=>{const g=new T.BufferGeometry();g.setAttribute("position",new T.BufferAttribute(new w.Float32Array(9),3));g.setAttribute("color",new T.BufferAttribute(new w.Uint8Array([48,52,49,255,200,20,20,255,0,0,0,255]),4,true));return new T.Mesh(g,new T.MeshStandardMaterial({metalness:1}));};
 const deck=make();w.BCMCrewCore.paintCrewModel(deck,true);const c=deck.geometry.attributes.color;
 assert.ok(Math.abs(c.getX(0)-Math.pow(48/255,2.2))<1e-6&&c.getX(0)<.03&&c.getX(1)>c.getY(1)*50);assert.equal(c.getW(0),1);assert.equal(deck.material.metalness,0);assert.equal(deck.material.vertexColors,true);
 const again=c;w.BCMCrewCore.paintCrewModel(deck,true);assert.equal(deck.geometry.attributes.color,again,"darkened twice");
 const cut=make(),raw=cut.geometry.attributes.color;w.BCMCrewCore.paintCrewModel(cut);assert.equal(cut.geometry.attributes.color,raw);
});
// Owner 24.12.2026: "корабль должен тухнуть". The room tiles are unlit pictures: they stayed bright with the reactor dead.
test("the hold goes dark when the reactor dies, a red light is left, and a fire lights its own room",async()=>{
 const h=await hold(),find=n=>{let o=null;h.w._scene.traverse(x=>{if(x.name===n)o=x;});assert.ok(o,"no "+n);return o;},bright=c=>c.r+c.g+c.b;
 const wall=()=>{const pool=find("hold-room-light:medbay"),g=pool.parent;return g.children[g.children.indexOf(pool)-2].material.color;};
 h.D.setPartySource(()=>[]);const engine=h.D.part("engine"),room=h.D.ship().rooms[engine.room];
 const set=async(condition,fire=0)=>{for(let i=0;i<4;i++){engine.condition=condition;h.D.ship().rooms.forEach(r=>{r.fire=fire;r.water=0;});await h.frames(1);}};
 await set(100);const lit=bright(wall()),lamp=find("hold-lamp:medbay").material.color.clone();
 await set(0);const dark=bright(wall()),red=find("hold-lamp:medbay").material.color;
 assert.ok(dark<lit*.4,`lit ${lit}, without power ${dark}`);assert.ok(red.r>red.g*3&&red.r>red.b*3&&lamp.g>.5);
 await set(0,1);assert.ok(bright(wall())>dark*1.5,"the fire gives no light");
 await set(100);assert.ok(Math.abs(bright(wall())-lit)<.01,"the light did not come back");assert.ok(room);
});
test("a weak bus makes the lamp unsteady, a healthy one keeps it steady",async()=>{
 const {D}=await hold(),range=c=>{D.part("engine").condition=c;const v=Array.from({length:80},(_,i)=>D.lampState(0,i*.1).main);return Math.max(...v)-Math.min(...v);};
 D.ship().rooms.forEach(r=>{r.water=0;});assert.equal(range(100),0);assert.ok(range(8)>.1);assert.equal(range(0),0);
});
// IDEA-150, hold-ref-cutaway.webp: pipes run through every room of the cut, inside the room, and go dark with it.
test("every room of the cut has pipes, they stay inside the room and go dark with the ship",async()=>{
 const h=await hold(),deck=h.w.BCMCalicoDeckCore,group=h.w._scene.getObjectByName("hold-side"),pipes=group.children.filter(o=>o.name.startsWith("hold-pipes:"));
 const segs=Object.values(deck.HOLD_SIDES).find(list=>list.every((s,i)=>pipes[i]?.name==="hold-pipes:"+s.room));
 assert.ok(segs,pipes.map(p=>p.name).join());assert.equal(pipes.length,segs.length);
 pipes.forEach((p,i)=>{
  const v=p.geometry.attributes.position,b=new h.w.THREE.Box3().setFromBufferAttribute(v),x0=deck.holdY(segs[i].y0),x1=deck.holdY(segs[i].y1);
  assert.ok(Array.from(v.array).every(Number.isFinite),p.name);assert.ok(b.min.x>=x0-1e-4&&b.max.x<=x1+1e-4,p.name+" leaves its room");
  assert.ok(b.max.y<1.55-.13-.0275&&b.min.y>-1.85,p.name+" covers the lamp or the floor");
  assert.equal(b.min.y<-1,segs[i].room!=="corridor",p.name+" drops");
 });
 h.D.setPartySource(()=>[]);const c=()=>pipes[0].material.color.r,set=async v=>{for(let i=0;i<4;i++){h.D.part("engine").condition=v;h.D.ship().rooms.forEach(r=>{r.fire=0;r.water=0;});await h.frames(1);}};
 await set(100);const lit=c();await set(0);assert.ok(c()<lit*.4,"the pipes shine in the dark");
});
// IDEA-150: each room shows what it is for; the pictures exist, stay inside the room, clear of the pipes above and the Crew below.
for(const [side,here] of [["port",["bridge","cargo","medbay","power"]],["starboard",["bridge","cargo","turret","workshop"]]])
 test("every room of the "+side+" cut has its own fittings on the wall and they go dark with the ship",async()=>{
 const h=await hold({side}),deck=h.w.BCMCalicoDeckCore,group=h.w._scene.getObjectByName("hold-side"),all=group.children.filter(o=>o.name.startsWith("hold-fitting:"));
 const segs=Object.values(deck.HOLD_SIDES).flat(),rooms=new Set(all.map(o=>o.name.split(":")[1]));
 assert.deepEqual([...rooms].sort(),here);
 for(const o of all){
  const [,room,key]=o.name.split(":"),seg=segs.find(s=>s.room===room),b=new h.w.THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position);
  assert.ok(b.min.x>=deck.holdY(seg.y0)+.03&&b.max.x<=deck.holdY(seg.y1)-.03,o.name+" leaves its room");
  assert.ok(b.min.y>-.43&&b.max.y<1.02,o.name+" is behind a head or over the pipes");
  assert.ok(o.position.z+b.max.z<.258,o.name+" is in front of the light");
  if(key!=="cabinet")assert.ok(fs.existsSync(new URL("../textures/deck/prop-"+key+".webp",J)),key);
 }
 const count={bridge:1,medbay:3,turret:3,power:2,workshop:2,cargo:1};
 for(const o of all.filter(o=>o.name.endsWith(":cabinet"))){const room=o.name.split(":")[1],backs=cabinetBacks(o);assert.equal(backs.length,count[room],room+" lost a cabinet");assert.ok(!backs.some(hidden),room+": a ladder or bulkhead covers a cabinet");}
 h.D.setPartySource(()=>[]);const c=()=>all.map(o=>o.material.color.r),set=async v=>{for(let i=0;i<4;i++){h.D.part("engine").condition=v;h.D.ship().rooms.forEach(r=>{r.fire=0;r.water=0;});await h.frames(1);}};
 await set(100);const lit=c();await set(0);c().forEach((v,i)=>assert.ok(v<lit[i]*.4,all[i].name+" shines in the dark"));
});
// BUG-097: the hold of any other ship is a window that fills the screen and back, with BACK, as the Calico's.
for(const [name,opts,want] of [["plain hold, one player",{mode:"single",plain:true},["full",""]],["plain hold, two players",{mode:"multi",plain:true},["full",""]],["Calico window",{mode:"single",inset:1},["full",""]],["Calico from the deck",{mode:"single"},[undefined,undefined]]])
 test("BACK changes the size of the hold: "+name,async()=>{
  const pad={id:"QA pad",index:0,connected:true,mapping:"standard",timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))},back=on=>{pad.buttons[8]={pressed:on,value:on?1:0};pad.timestamp++;};
  const h=await hold({pad,...opts}),got=[];
  for(let i=0;i<2;i++){back(true);await h.frames(3);got.push(h.root.dataset.hullInset);back(false);await h.frames(2);}
  assert.deepEqual(got,want);assert.equal(h.closed(),0);
 });
// BUG-097: the helm is left, the ship keeps the speed it had. Flown here by the game's own drag step for a minute.
{
 const src=fs.readFileSync(new URL("mini-sim.js",J),"utf8"),a=src.indexOf("  function flightCoefficients("),b=src.indexOf("\n  }",a)+4,step=new Function(src.slice(a,b)+";return flightCoefficients;")();
 const ship=v=>T=>({velocity:new T.Vector3(...v),quaternion:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.PI/2),position:new T.Vector3(),thrust:8.5,maxSpeed:18,linearDrag:.1});
 const minute=(f,thrust)=>{let v=f.velocity.length();for(let i=0;i<3600;i++){const m=step(f.linearDrag,1/60);v=Math.min(f.maxSpeed,v*m.decay+thrust*f.thrust*m.impulse);}return v;};
 const quiet=()=>({id:"QA pad",index:0,connected:true,mapping:"standard",timestamp:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))});
 test("a plain hold: the ship keeps its speed when the helm is left, and obeys the helm again when it is taken",async()=>{
  const pad=quiet(),x=on=>{pad.buttons[2]={pressed:on,value:on?1:0};pad.timestamp++;},h=await hold({pad,mode:"single",plain:true,ship:ship([-9,0,0])}),helm=()=>h.w.BCMHullHelmState;
  assert.equal(h.w.BCMHullDive.crew()[0].holds,"helm");assert.equal(helm().thrust,0);
  x(true);await h.frames(2);x(false);await h.frames(2);
  assert.equal(h.w.BCMHullDive.crew()[0].holds,null);assert.ok(helm().engaged&&helm().thrust>0);
  assert.ok(Math.abs(minute(h.flying,helm().thrust)-9)<.05,"after a minute "+minute(h.flying,helm().thrust));
  const kept=helm().thrust;h.flying.velocity.set(-2,0,0);await h.frames(3);assert.equal(helm().thrust,kept,"the course is taken once");
  assert.match(h.root.querySelector("[data-hull-flight]").textContent,/50%/);
  x(true);await h.frames(2);x(false);await h.frames(2);
  assert.equal(h.w.BCMHullDive.crew()[0].holds,"helm");assert.equal(helm().thrust,0);
 });
 test("a ship that drifts backwards is not pushed forward",async()=>{
  const pad=quiet(),h=await hold({pad,mode:"single",plain:true,ship:ship([9,0,0])});pad.buttons[2]={pressed:true,value:1};pad.timestamp++;await h.frames(3);
  assert.equal(h.w.BCMHullDive.crew()[0].holds,null);assert.equal(h.w.BCMHullHelmState.thrust,0);
 });
 test("the Calico window keeps the speed too: it does not run up to the top speed",async()=>{
  const h=await hold({mode:"single",inset:1,ship:ship([-9,0,0])}),helm=h.w.BCMHullHelmState;
  assert.ok(helm.engaged,"the pilot is ready");assert.ok(Math.abs(minute(h.flying,helm.thrust)-9)<.05,"after a minute "+minute(h.flying,helm.thrust));
 });
}
// BUG-097: the hold of every other ship has the lamps and pipes of the Calico cut, and goes dark with the ship.
test("a plain hold has a lamp and pipes in every room and goes dark without power",async()=>{
 const h=await hold({mode:"single",plain:true}),all=[];h.w._scene.traverse(o=>all.push(o));
 const of=p=>all.filter(o=>o.name?.startsWith(p)),rooms=["bridge","medbay","turret","workshop","cargo","power"],pipes=of("hold-pipes:"),lamps=of("hold-lamp:");
 assert.deepEqual(pipes.map(o=>o.name.split(":")[1]),rooms);assert.deepEqual(lamps.map(o=>o.name.split(":")[1]),rooms);
 let end=null;for(const p of pipes){const b=new h.w.THREE.Box3().setFromBufferAttribute(p.geometry.attributes.position);if(end!==null)assert.ok(b.min.x-end>-1e-3&&b.min.x-end<.101,p.name+" leaves a gap wider than the bulkhead (0.1), which its door frame covers");end=b.max.x;}
 const walls=all.filter(o=>o.material?.userData?.base&&!o.name);assert.equal(walls.length,12,"a wall and a floor in each room");
 h.D.setPartySource(()=>[]);const shaded=[...pipes,...walls],c=()=>shaded.map(o=>o.material.color.r),set=async v=>{for(let i=0;i<4;i++){h.D.part("engine").condition=v;h.D.ship().rooms.forEach(r=>{r.fire=0;r.water=0;});await h.frames(1);}};
 await set(100);const lit=c();await set(0);c().forEach((v,i)=>assert.ok(v<lit[i]*.4,"it shines in the dark"));
 assert.ok(lamps.every(l=>l.material.color.r>l.material.color.b*3),"the emergency light is red");
});
// BUG-097: and the cabinets of each room, all inside it, none over another, above the posts and below the pipes.
test("a plain hold has cabinets with things in every room and they go dark without power",async()=>{
 const h=await hold({mode:"single",plain:true}),all=[];h.w._scene.traverse(o=>all.push(o));
 const of=p=>all.filter(o=>o.name?.startsWith(p)),rooms=["bridge","medbay","turret","workshop","cargo","power"],fit=of("hold-fitting:"),box=o=>new h.w.THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position);
 for(const room of rooms){
  const mine=fit.filter(o=>o.name.split(":")[1]===room),cabinet=mine.find(o=>o.name.endsWith(":cabinet")),r=box(of("hold-pipes:"+room)[0]);
  assert.ok(cabinet&&mine.length>1,room+" has no cabinet with things");
  for(const o of mine){const b=box(o);assert.ok(b.min.x>=r.min.x+.029&&b.max.x<=r.max.x-.029,o.name+" leaves its room");assert.ok(b.min.y>-.03&&b.max.y<1.02,o.name+" is behind a post or over the pipes");}
  const backs=cabinetBacks(cabinet);   // the back frame of every cabinet lies in layer 0
  if(room!=="workshop")assert.ok(!backs.some(hidden),room+": a ladder or bulkhead covers a cabinet");   // the ladder stands in the middle of the narrow workshop
  backs.sort((a,b)=>a[0]-b[0]).forEach((b,i)=>assert.ok(!i||b[0]>=backs[i-1][1],room+": one cabinet stands in another"));
 }
 h.D.setPartySource(()=>[]);const c=()=>fit.map(o=>o.material.color.r),set=async v=>{for(let i=0;i<4;i++){h.D.part("engine").condition=v;h.D.ship().rooms.forEach(r=>{r.fire=0;r.water=0;});await h.frames(1);}};
 await set(100);const lit=c();await set(0);c().forEach((v,i)=>assert.ok(v<lit[i]*.4,fit[i].name+" shines in the dark"));
});
// BUG-097: every ship but the Calico has rooms of its own, by its size and trade in the real catalogue.
const FLEET=JSON.parse(fs.readFileSync(new URL("../mesh/ships/catalog.json",J),"utf8")).families;
const planOf=(()=>{const w={};w.window=w;vm.createContext(w);vm.runInContext(fs.readFileSync(new URL("calico-deck-core.js",J),"utf8"),w);return s=>JSON.parse(JSON.stringify(w.BCMCalicoDeckCore.holdPlan(s)));})();
const flat=s=>planOf(s).flatMap(z=>z.rooms),ship=id=>FLEET.find(s=>s.id===id);
test("the room plan of a ship follows its size and trade",()=>{
 assert.equal(FLEET.length,37);
 const count={xxsmall:3,xsmall:4,small:5,medium:7,large:7,titan:7};
 for(const s of FLEET){
  const zones=planOf(s),all=zones.flatMap(z=>z.rooms);
  assert.deepEqual(zones.map(z=>z.id),["nose","hold","stern"],s.id);
  assert.equal(all[0],"bridge",s.id+": the helm is not on the bridge");assert.equal(all.at(-1),"power",s.id+": the engine is not in power");
  assert.equal(new Set(all).size,all.length,s.id+" has a room twice: "+all);
  assert.equal(all.length,s.id==="calico-evac"?6:count[s.size.toLowerCase()],s.id+": "+all);
  for(const z of zones)assert.ok(z.ru&&z.en&&!/undefined/.test(z.ru+z.en),s.id);
 }
 assert.deepEqual(flat(ship("calico-evac")),["bridge","medbay","turret","workshop","cargo","power"],"the Calico keeps the rooms of its deck");
 assert.deepEqual(flat(ship("pearce-x4")),["bridge","turret","power"]);
 assert.ok(flat(ship("packlite")).includes("cargo")&&flat(ship("packlite")).includes("turret"));
 assert.ok(flat(ship("meditech")).includes("medbay"));
 assert.ok(new Set(FLEET.map(s=>flat(s).join())).size>=10,"the ships share too few plans");
});
for(const id of ["busan-pulse","pearce-x5","meditech","packlite","imp-tap","armstrong","rainbow-phi"])test("the hold of "+id+" is built by its own plan, with lamps, pipes and cabinets in every room",async()=>{
 const s=ship(id),h=await hold({mode:"single",plain:true,info:{id:s.id,name:s.name,size:s.size,category:s.category}}),all=[];h.w._scene.traverse(o=>all.push(o));
 const plan=flat(s),of=p=>all.filter(o=>o.name?.startsWith(p)),box=o=>new h.w.THREE.Box3().setFromBufferAttribute(o.geometry.attributes.position);
 assert.deepEqual(Array.from(h.w.BCMHullDive.kit().sections,r=>r.room),plan);
 assert.deepEqual(of("hold-lamp:").map(o=>o.name.split(":")[1]),plan);assert.deepEqual(of("hold-pipes:").map(o=>o.name.split(":")[1]),plan);
 for(const room of plan){
  const r=box(of("hold-pipes:"+room)[0]),mine=of("hold-fitting:"+room+":"),cabinet=mine.find(o=>o.name.endsWith(":cabinet"));
  assert.ok(cabinet&&mine.length>1,room+" has no cabinet with things");
  for(const o of mine){const b=box(o);assert.ok(b.min.x>=r.min.x+.029&&b.max.x<=r.max.x-.029,o.name+" leaves its room");}
  const backs=cabinetBacks(cabinet).sort((a,b)=>a[0]-b[0]);backs.forEach((b,i)=>assert.ok(!i||b[0]>=backs[i-1][1],room+": one cabinet stands in another"));
 }
 const at=x=>of("hold-pipes:").find(o=>{const b=box(o);return x>=b.min.x&&x<=b.max.x;})?.name.split(":")[1];
 assert.equal(at(-4.75),"bridge","the helm");assert.equal(at(4.45),"power","the engine");
});
