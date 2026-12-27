import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";
const src=readFileSync(new URL("../mini-sim/assets/js/calico-deck-core.js",import.meta.url),"utf8");

function check(core,assert){
  assert.equal(typeof core.walkPath,"function","physical deck path missing");
  const a=core.roomCell("medbay"),b=core.roomCell("cargo"),route=core.walkPath(a,b);
  assert.ok(route.length>0);
  assert.ok(route.some(c=>c.door&&c.x===4&&c.y===7));
  assert.ok(route.some(c=>c.door&&c.x===5&&c.y===16));
  let last=a;
  for(const c of route){assert.equal(Math.abs(c.x-last.x)+Math.abs(c.y-last.y),1);assert.equal(core.walkCell(c.x,c.y),c);last=c;}
  assert.equal(last,b);
  assert.equal(core.walkPath(a,b,c=>c.x===4&&c.y===7),null,"sealed room cannot be crossed through wall");
  assert.equal(core.walkPath(a,{x:0,y:0}),null);
  const [actor,partner]=core.createWalkCrew([{id:"p1",room:"medbay"},{id:"p2",room:"power"}]);
  const initial=actor.cell,partnerStart=partner.cell;
  assert.ok(core.orderWalk(actor,b));
  const visited=new Set();
  for(let i=0;i<600&&actor.moving;i++){core.stepWalk(actor,1/60);visited.add(actor.cell.x+","+actor.cell.y);}
  assert.ok(visited.size>4,"crew changes cells");assert.notEqual(actor.cell,initial);assert.equal(actor.cell,b);
  assert.equal(actor.moving,false);assert.equal(partner.cell,partnerStart);
  assert.ok(core.orderWalk(actor,a));core.stepWalk(actor,.1);
  const x=actor.x,y=actor.y;
  assert.ok(core.orderWalk(actor,b));assert.equal(actor.x,x);assert.equal(actor.y,y);
  for(let i=0;i<600&&actor.moving;i++)core.stepWalk(actor,1/60);
  assert.equal(actor.cell,b);
  return {length:route.length,visited:visited.size};
}

test("Calico deck: BFS through real door cells, tick movement and independent crew",()=>{const scope={};vm.runInNewContext(src,scope);check(scope.BCMCalicoDeckCore,assert);});


function livingLayout(core,assert){
  assert.ok(Array.isArray(core.DECK_PROPS),"missing actual deck furnishings");
  for(const room of Object.keys(core.WALK_ROOMS)){
    // Owner 17.12: every object is something in the game — a fixed prop outside storage is a ship system.
    const props=core.DECK_PROPS.filter(p=>p.room===room);
    for(const p of props)if(room!=="cargo")assert.ok(["helm","radar","gun","engine","life"].includes(p.system),room+":"+p.kind);
    for(const p of props){const cell=core.walkCell(p.x,p.y);assert.equal(cell.room,room);assert.equal(cell.door,false);assert.ok(p.file.endsWith(".glb"));assert.equal(core.propBlocked(cell),true);}
    const start=core.roomCell(room),finish=core.roomCell("bridge");
    assert.ok(core.walkPath(start,finish,core.propBlocked)!==null,"door path "+room);
  }
  assert.ok(core.crewScreenScale(8)*8>=30);
  assert.equal(core.crewScreenScale(36),1);
  assert.ok(core.livingCameraSpan(375,812,10,18)<18);
  return core.DECK_PROPS.length;
}

test("living deck furnishings leave every room connected and crew scale readable",()=>{const scope={};vm.runInNewContext(src,scope);livingLayout(scope.BCMCalicoDeckCore,assert);});


function checkHullFit(core,assert){
  assert.equal(typeof core.fitDeckSection,"function","missing actual hull section fit");
  // Calico central body is tapered at the bow and widens toward the stern;
  // lateral drone/wing bounds are much larger than the actual hull.
  const bounds={minX:-7.6,maxX:7.6,minZ:-26.5,maxZ:25.18};
  const sample=z=>{if(z<-24||z>24)return null;const half=z< -16?2.5+(z+24)*.13:4.1+(z+16)*.065;return {minX:-half,maxX:half};};
  const fit=core.fitDeckSection(bounds,sample);assert.ok(fit&&fit.cellX>0);
  for(const c of core.WALK_CELLS){
    const b=core.deckCellBounds(fit,c);
    for(let k=0;k<=4;k++){const z=b.minZ+(b.maxZ-b.minZ)*k/4,s=sample(z);assert.ok(s&&b.minX>s.minX&&b.maxX<s.maxX,"cell outside section "+c.x+","+c.y);}
  }
  assert.ok(core.deckMaterialBrightness(core.DECK_FINISH.floor)<.35);
  assert.ok(core.propScreenScale(10)*10>=22);
  assert.equal(core.propScreenScale(26),1);
  assert.equal(core.fitDeckSection(bounds,()=>null),null);
  return {cellX:fit.cellX,cellZ:fit.cellZ,brightness:core.deckMaterialBrightness(core.DECK_FINISH.floor)};
}

test("Calico deck fits the central hull cross-section and dark finish",()=>{const scope={};vm.runInNewContext(src,scope);checkHullFit(scope.BCMCalicoDeckCore,assert);});

const assets = new URL("../mini-sim/assets/", import.meta.url);
const catalog = JSON.parse(readFileSync(new URL("mesh/ships/catalog.json", assets), "utf8"));
const hullScope = vm.createContext({ console, TextDecoder, TextEncoder });
for (const file of ["three.min.js", "GLTFLoader.js", "calico-deck-core.js"])
  vm.runInContext(readFileSync(new URL("js/" + file, assets), "utf8"), hullScope);
const { THREE, BCMCalicoDeckCore: hullDeck } = hullScope;
const hullLoader = new THREE.GLTFLoader();
// Use the shipped geometry and scene transforms without decoding render textures.
hullLoader.register(() => ({
  name: "deck-test-material",
  loadMaterial: () => Promise.resolve(new THREE.MeshBasicMaterial())
}));

for (const ship of catalog.families) {
  test("Calico living deck stays inside " + ship.id, async () => {
    const bytes = readFileSync(new URL("mesh/ships/" + ship.flight, assets));
    const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const hull = await new Promise((resolve, reject) => hullLoader.parse(glb, "", result => resolve(result.scene), reject));
    const { fit, deckY, sectionAt } = hullDeck.fitHullDeck(THREE, hull, ship.id);
    assert.ok(fit, "the hull must admit a deck");
    const cells = hullDeck.configureDeckSection(fit, z => sectionAt(deckY, z));
    assert.ok(cells.length > 0);
    for (const room of Object.keys(hullDeck.WALK_ROOMS))
      assert.ok(cells.some(cell => cell.room === room), "missing room " + room);
    for (const cell of cells) {
      assert.equal(hullDeck.walkCell(cell.x, cell.y), cell);
      const { minX, maxX, minZ, maxZ } = hullDeck.deckCellBounds(fit, cell);
      for (let i = 0; i <= 8; i++) {
        const section = sectionAt(deckY, minZ + (maxZ - minZ) * i / 8);
        assert.ok(section && minX >= section.minX && maxX <= section.maxX,
          (cell.room || "corridor") + " cell " + cell.x + "," + cell.y + " is outside the section");
      }
    }
  });
}

// PERF-FIT: the section index must answer exactly like a ray against the whole hull, with far fewer triangle tests.
test("Calico deck fitting measures the same hull section without testing every triangle", async () => {
  const ship = catalog.families.find(s => s.id === "mik");
  const bytes = readFileSync(new URL("mesh/ships/" + ship.flight, assets));
  const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
  const hull = await new Promise((resolve, reject) => hullLoader.parse(glb, "", result => resolve(result.scene), reject));
  const { bodyBox, deckY, sectionAt } = hullDeck.fitHullDeck(THREE, hull, ship.id);
  const direction = new THREE.Vector3(1, 0, 0), original = THREE.Ray.prototype.intersectTriangle;
  let tested = 0, indexed = 0, whole = 0, found = 0;
  THREE.Ray.prototype.intersectTriangle = function (...args) { tested++; return original.apply(this, args); };
  try {
    for (let i = 0; i < 24; i++) {
      const z = bodyBox.min.z + (bodyBox.max.z - bodyBox.min.z) * (i + .37) / 24;
      tested = 0;
      const section = sectionAt(deckY, z);
      indexed += tested; tested = 0;
      const hits = new THREE.Raycaster(new THREE.Vector3(bodyBox.min.x - 1, deckY, z), direction).intersectObject(hull, true);
      whole += tested;
      if (hits.length < 2) { assert.equal(section, null); continue; }
      found++;
      assert.equal(section.minX, hits[0].point.x);
      assert.equal(section.maxX, hits[hits.length - 1].point.x);
    }
  } finally { THREE.Ray.prototype.intersectTriangle = original; }
  assert.ok(found > 10, "the rays must cross the hull");
  assert.ok(indexed * 20 < whole, "indexed " + indexed + " of " + whole + " triangle tests");
});

function checkBlockedEdge(src) {
 const scope={};new Function("window",src)(scope);
 const core=scope.BCMCalicoDeckCore;
 const make=()=>{const [actor]=core.createWalkCrew([{id:"p1",room:"medbay"}]);const start=actor.cell;core.orderWalk(actor,core.roomCell("cargo"));core.stepWalk(actor,.1);return {actor,start,edge:actor.path[0]};};
 const a=make(),x=a.actor.x,y=a.actor.y,blocked=c=>c===a.edge;
 core.stepWalk(a.actor,1/60,blocked);
 const delta=Math.hypot(a.actor.x-x,a.actor.y-y);
 const smooth=delta>0&&delta<=3/60+1e-9&&a.actor.moving;
 for(let i=0;i<120&&a.actor.moving;i++)core.stepWalk(a.actor,1/60,blocked);
 const back=a.actor.cell===a.start&&a.actor.x===a.start.x&&a.actor.y===a.start.y&&!a.actor.moving;
 const b=make(),bx=b.actor.x,by=b.actor.y;
 const ok=core.orderWalk(b.actor,b.start,c=>c===b.edge);
 const redirect=ok&&b.actor.x===bx&&b.actor.y===by&&b.actor.path[0]===b.start;
 for(let i=0;i<120&&b.actor.moving;i++)core.stepWalk(b.actor,1/60,c=>c===b.edge);
 return [smooth,back,redirect,b.actor.cell===b.start&&!b.actor.moving];
}
test("Calico retreats at walking speed when a new obstacle blocks an entered edge",()=>{assert.deepEqual(checkBlockedEdge(src),[true,true,true,true]);});

test("Calico cargo retirement supports legacy Three parent.remove and carried sockets",()=>{
  const voyage=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
  const start=voyage.indexOf("        detach(p){");
  const end=voyage.indexOf("        destroy(p){",start);
  assert.ok(start>=0&&end>start);
  const source=voyage.slice(start,end);
  const makeParent=()=>({children:[],add(o){o.parent=this;this.children.push(o);},remove(o){assert.ok(this.children.includes(o));this.children.splice(this.children.indexOf(o),1);o.parent=null;}});
  const scene=makeParent(),socket=makeParent(),p={pivot:{},shadow:{},itemLabel:{remove(){this.removed=true;}}},props=[p];
  socket.add(p.pivot);scene.add(p.shadow);
  const adapter=Function("props","return ({"+source+"})")(props);
  adapter.detach(p);
  assert.equal(props.length,0);assert.equal(socket.children.length,0);assert.equal(scene.children.length,0);assert.equal(p.itemLabel.removed,true);
  adapter.detach(p);
});

test("Calico deck plate UVs repeat per cell and join at shared edges",()=>{const scope={};vm.runInNewContext(src,scope);const core=scope.BCMCalicoDeckCore;
  const fit={originX:10,originZ:-3,cellX:2,cellZ:4};
  const a=core.deckPlateUV([8,0,-5,10,0,-5,10,0,-1],fit);
  const b=core.deckPlateUV([10,0,-5,12,0,-5,10,0,-1],fit);
  assert.equal(a.length,6);
  assert.equal(a[2],b[0]);assert.equal(a[3],b[1]);
  assert.equal(a[4],b[4]);assert.equal(a[5],b[5]);
  assert.equal(b[2]-b[0],.25);assert.equal(a[5]-a[3],1);
});

function pressurePickingFixture(source,check){
 const scope={};new Function("window",source)(scope);
 const pick=scope.BCMCalicoDeckCore.pickPressureControl;
 const a={kind:"duct",x:50,y:50,visible:true,hit:Infinity},b={kind:"fan",x:70,y:50,visible:true,hit:Infinity},c={kind:"hatch",x:90,y:50,visible:true,hit:Infinity};
 check(pick?.([a,b,c],56,50)===a,"small touch offset selects valve");
 check(pick([a,b,c],64,50)===b,"small stick offset selects fan");
 check(pick([a,b,c],60,50)===null,"no ambiguous midpoint");
 check(pick([a,b,c],50,68)===null,"floor remains floor");
 check(pick([a,b,c],50,50,1)===null,"foreground crew or cargo blocks fallback");
 const front={...b,hit:2},behind={...a,hit:5};
 check(pick([behind,front,c],50,50,3)===front,"actual nearest geometry wins");
 check(pick([behind,front,c],50,50,1)===null,"foreground geometry blocks direct hit");
 check(pick([{...a,visible:false},b,c],50,50)===null,"hidden marker cannot receive commands");
 check(pick([a,b,c],NaN,50)===null,"invalid input rejected");
}
test("Calico tiny pressure controls remain independent and cannot steal foreground or floor input",()=>pressurePickingFixture(src,(v,m)=>assert.ok(v,m)));

function cursorPrecisionFixture(source,check){
 const scope={};new Function("window",source)(scope);const axis=scope.BCMCalicoDeckCore.cursorAxis;
 const input=axis||((n)=>Math.abs(n)>.18?n:0);
 const target=645.4,width=1280;
 let cursor=640;
 for(let frame=0;frame<120&&Math.abs(cursor-target)>1.5;frame++){
  const delta=target-cursor,raw=Math.sign(delta)*(.18+.82*Math.min(1,Math.abs(delta)/(width*.12)));
  cursor+=input(raw)*.1*.65*width;
 }
 check(Math.abs(cursor-target)<=1.5,"slow 10fps cursor must converge on tiny controls");
 check(input(.18)===0&&input(-.18)===0&&input(0)===0,"drift suppressed");
 check(input(1)===1&&input(-1)===-1,"full speed unchanged");
 check(Math.abs(input(.19))<.02&&input(-.19)===-input(.19),"continuous reversible fine movement");
}
test("Calico analog cursor converges on small targets even at 10fps without sacrificing full speed",()=>cursorPrecisionFixture(src,(v,m)=>assert.ok(v,m)));

function pressureArrowFixture(source,check){
 const scope={};new Function("window",source)(scope);const arrow=scope.BCMCalicoDeckCore.pressureArrow;
 check(!!arrow,"actual flow arrow contract exists");
 for(const [dx,dy] of [[1,0],[0,1]])for(const orientation of [-1,1])for(const flow of [-.2,.2]){
  const a=arrow(flow,true,dx,dy,orientation),sign=Math.sign(flow)*orientation;
  check(a.visible&&a.sign===sign&&(dy?a.x===sign*Math.PI/2:a.z===-sign*Math.PI/2),"actual signed geometry direction");
 }
 for(const flow of [0,.005,-.005,NaN,Infinity])check(!arrow(flow,true,1,0,1).visible,"no arrow without physical flow");
 check(!arrow(.2,false,0,1,1).visible,"closed valve hides arrow");
}
test("Calico flow arrows follow measured signed gas flow, not the fan command",()=>pressureArrowFixture(src,(v,m)=>assert.ok(v,m)));

function preflightDamageFixture(hostSource,miniSource,check){
 const a=miniSource.indexOf("  function bindVoyageDamage("),b=miniSource.indexOf("  function updateShipPosts",a);
 check(a>=0&&b>a,"physical binder shared with flight");
 let info={id:""},calls=0;
 const D={shipInfo:()=>info,setShip:next=>{calls++;info=next;}};
 const scope={BCMShipDamage:D},chosen={id:"calico-evac",name:"Calico",size:"small",category:"rescue"};
 const bind=new Function("window","chosenFlight","location","URLSearchParams","let shipClassShared='';"+miniSource.slice(a,b)+"return bindVoyageDamage;")(scope,chosen,{search:""},function(){this.get=()=>"";});
 let rt={running:false,damageClockActive:false};
 scope.BCMiniSimAPI={getRuntime:()=>rt,getVoyageShip:()=>chosen,bindVoyageDamage:bind};
 new Function("window",hostSource)(scope);const H=scope.BCMCalicoVoyageHost;
 check(H.damage("calico-evac")===null,"unbound initial state");
 check(H.bindDamage?.("other")===null&&calls===0,"wrong ship cannot bind");
 check(H.bindDamage("calico-evac")===D&&H.damage("calico-evac")===D&&calls===1,"preflight binds physical hull");
 check(info.size==="small"&&info.category==="rescue","catalogue identity retained");
 bind();check(calls===1,"flight reuses same hull");
 check(H.damageIdle(true)&&!H.damageIdle(false),"preflight ticks only open deck");
 rt={running:true,damageClockActive:true};check(!H.damageIdle(true),"flight owns clock");
 rt={running:true,damageClockActive:false};check(H.damageIdle(false),"paused flight bridge");
 rt={running:false,damageClockActive:true};check(!H.damageIdle(true),"Hull Dive owns clock");
 info={id:"other"};check(bind()===D&&calls===2,"rebind stale external identity");
}
test("Calico preflight binds the real chosen hull and never double-steps its damage clock",()=>preflightDamageFixture(readFileSync(new URL("../mini-sim/assets/js/calico-voyage-host.js",import.meta.url),"utf8"),readFileSync(new URL("../mini-sim/assets/js/mini-sim.js",import.meta.url),"utf8"),(v,m)=>assert.ok(v,m)));

test("Calico Chromium duct gate checks actual preflight hull identity before visible controls and retains reload evidence",()=>{
 const probe=readFileSync(new URL("calico-duct-valve-probe.mjs",import.meta.url),"utf8");
 const view=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
 assert.ok(probe.indexOf('":living-deck"')<probe.indexOf('":bound-hull"'));
 assert.ok(probe.indexOf('":bound-hull"')<probe.indexOf('":visible-ducts"'));
 assert.ok(probe.includes('q.physicalShipId===q.sessionShipId')&&probe.includes('!H.running()'));
 assert.ok(probe.includes('assert.equal(reopened.q.physicalShipId,ship)')&&probe.includes('sealed gas state survives reload'));
 assert.ok(view.includes('physicalShipId:window.BCMCalicoVoyageHost?.damage(session.shipId)'));
});

function deckClockFixture(source,check){
 const a=source.indexOf("    function cycle() {"),b=source.indexOf("    // A single timer",a);
 check(a>=0&&b>a,"actual voyage cycle extracted");
 let running=false,open=false,hidden=false,id="calico",started=true,owner=false,ticks=0,advances=0,suspends=0;
 const D={step(dt,medium){check(dt===.05&&medium==="space","exact fixed step");ticks++;}};
 const session={shipId:"calico",started:()=>started,suspend:()=>suspends++,advanceTo(now,options){advances++;options.beforeTick();return {}; }};
 const host={running:()=>running,selectedShip:()=>({id}),damage:()=>D,damageIdle:p=>!owner&&(running||p)};
 const hooks={powered:()=>true,preflightActive:()=>open};
 const document={get hidden(){return hidden;}};
 const cycle=new Function("session","host","hooks","document","performance","refreshLocation","let state,active=false;"+source.slice(a,b)+"return cycle;")(session,host,hooks,document,{now:()=>1000},()=>null);
 cycle();check(advances===0&&suspends===1&&ticks===0,"closed preflight cannot accrue simulation");
 open=true;cycle();check(advances===1&&ticks===17,"open preflight advances physical atmosphere");
 hidden=true;cycle();check(advances===1&&suspends===2,"hidden tab suspended");
 hidden=false;id="other";cycle();check(advances===1&&suspends===3,"other hull suspended");
 id="calico";open=false;running=true;owner=true;cycle();check(advances===2&&ticks===17,"flight simulation continues without double stepping");
 owner=false;cycle();check(advances===3&&ticks===34,"idle running host bridge preserved");
 running=false;started=false;open=true;cycle();check(advances===3&&suspends===4,"unstarted session suspended");
}
test("Calico actual voyage cycle suspends closed preflight without interrupting the running ship",()=>deckClockFixture(readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8"),(v,m)=>assert.ok(v,m)));

function realPreflightFixture(mini,host,view,damage,check){
 const store=new Map(),scope={localStorage:{getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v)}};
 new Function("window",damage)(scope);
 const bindStart=mini.indexOf("  function bindVoyageDamage("),bindEnd=mini.indexOf("  function updateShipPosts",bindStart);
 check(bindStart>=0&&bindEnd>bindStart,"shared binder exists");
 let selected={id:"calico-real-a",name:"A",size:"medium",category:"transport"},rt={running:false,damageClockActive:false};
 const bind=new Function("window","location","URLSearchParams","getSelected","let shipClassShared='';"+mini.slice(bindStart,bindEnd).replaceAll("chosenFlight","getSelected()")+"return bindVoyageDamage;")(scope,{search:""},function(){this.get=()=>"";},()=>selected);
 scope.BCMiniSimAPI={getRuntime:()=>rt,getVoyageShip:()=>selected,bindVoyageDamage:bind};
 new Function("window",host)(scope);
 const H=scope.BCMCalicoVoyageHost,D=H.bindDamage(selected.id);
 check(D===scope.BCMShipDamage&&D.shipInfo().id===selected.id,"actual persisted hull bound from menu");
 D.setEquipment("life",false);D.setEquipment("pump",false);D.setBulkhead(0,false);D.setBulkhead(1,false);D.setDuct(0,true);D.setDuctFan(0,1);
 D.ship().rooms[1].air=.65;D.save();
 const p=D.gasAt(1).pressureKPa;
 const a=view.indexOf("    function cycle() {"),b=view.indexOf("    // A single timer",a);
 const session={shipId:selected.id,started:()=>true,suspend(){},advanceTo(now,opt){opt.beforeTick();return {};}};
 let open=true;
 const cycle=new Function("session","host","hooks","document","performance","refreshLocation","let state,active=false;"+view.slice(a,b)+"return cycle;")(session,H,{powered:()=>true,preflightActive:()=>open},{hidden:false},{now:()=>1000},()=>null);
 cycle();check(D.gasAt(1).pressureKPa>p&&D.ship().ducts[0].flow>0,"actual preflight atmosphere flows through powered duct");
 const after=D.gasAt(1).pressureKPa;open=false;cycle();check(D.gasAt(1).pressureKPa===after,"closed preflight cannot advance gas");
 rt={running:true,damageClockActive:true};cycle();check(D.gasAt(1).pressureKPa===after,"flight owned clock cannot double step");
 check(bind()===D&&D.gasAt(1).pressureKPa===after,"same hull reused on takeoff");
 D.setDuct(0,false);D.setDuctFan(0,0);D.save();
 selected={id:"calico-real-b",name:"B",size:"small"};check(H.bindDamage(selected.id)===D&&!D.ship().ducts[0].open&&D.gasAt(1).pressureKPa>after,"other hull has its own atmosphere");
 selected={id:"calico-real-a",name:"A",size:"medium"};H.bindDamage(selected.id);
 check(Math.abs(D.gasAt(1).pressureKPa-after)<1e-8&&!D.ship().ducts[0].open,"same hull restores sealed pressure");
 new Function("window",damage)(scope);
 const restored=H.bindDamage(selected.id);check(restored.shipInfo().id===selected.id&&Math.abs(restored.gasAt(1).pressureKPa-after)<1e-8,"reload restores real gas state");
}
test("Calico preflight uses real shared gas physics across close, takeoff, hull swap and reload",()=>{const read=name=>readFileSync(new URL("../mini-sim/assets/js/"+name,import.meta.url),"utf8");realPreflightFixture(read("mini-sim.js"),read("calico-voyage-host.js"),read("calico-voyage.js"),read("ship-damage-core.js"),(v,m)=>assert.ok(v,m));});

function firstDeckFixture(source,check){
 const start=source.indexOf("    if(!network)dialog.show();else dialog.showModal();");
 const old=source.indexOf("    if(!network&&living)dialog.show();else dialog.showModal();");
 const a=start>=0?start:old;
 const b=source.indexOf("    if (network) connect();",a);
 check(a>=0&&b>a,"actual entry selection");
 const entry=new Function("network","living","dialog","showTab","source","transition","shipForVoyage",source.slice(a,b));
 for(const network of [false,true])for(const living of [null,{}]){
  let surface,mode;
  const dialog={dataset:{},show(){mode="plain";},showModal(){mode="modal";}};
  entry(network,living,dialog,tab=>surface=tab,"warp",null,()=>({name:"Calico"}));
  if(!network)check(dialog.dataset.calicoOrigin==="warp","retains entry origin");
  check(surface===(network?"fit":"living")&&mode===(network?"modal":"plain"),"entry never falls back to menu");
 }
}
test("Calico solo entry always selects living deck even when its module is late",()=>firstDeckFixture(readFileSync(new URL("../mini-sim/assets/js/calico-deck.js",import.meta.url),"utf8"),(v,m)=>assert.ok(v,m)));

function roomTileFixture(source,kit,check){
 const scope={};new Function("window",source)(scope);const C=scope.BCMCalicoDeckCore;
 check(typeof C.roomDressing==="function","shared room dressing");
 const floors=new Set(),walls=new Set();
 for(const id of [...Object.keys(C.WALK_ROOMS),"corridor"]){
  const d=C.roomDressing(id);check(kit[d.floor]?.use.startsWith("floor:")&&kit[d.wall]?.use.startsWith("wall:"),"actual room tiles "+id);
  floors.add(d.floor);walls.add(d.wall);
 }
 check(floors.size>=4&&walls.size>=5,"distinct room identity");
 const fit={originX:0,originZ:0,cellX:2,cellZ:4};
 const uv=C.roomTileUV([0,0,0,2,0,4,4,0,8],fit);
 check(JSON.stringify(uv)==="[0,0,1,1,2,2]","one tile per cell, continuous UV");
}
test("owner deck kit dresses each actual walkable room using repeated floor and wall tiles",()=>roomTileFixture(src,JSON.parse(readFileSync(new URL("../mini-sim/assets/textures/deck/deck-kit.json",import.meta.url),"utf8")),(v,m)=>assert.ok(v,m)));

function sharedSectionFixture(source,voyageSource,check){
 const scope={};new Function("window",source)(scope);const D=scope.BCMCalicoDeckCore;
 new Function("window",voyageSource)(scope);const V=scope.BCMCalicoVoyageCore;
 check(typeof D.holdDressing==="function","shared hold map");
 const seen=new Set();
 for(let i=0;i<3;i++){const s=D.holdDressing(i);for(const room of s.rooms){
  check(V.DECK_COMPARTMENTS[room]===s.id&&D.compartment(D.roomCell(room))===i,"same compartment "+room);
  check(!seen.has(room),"unique room");seen.add(room);
 }}
 check(seen.size===Object.keys(D.WALK_ROOMS).length,"all actual rooms mapped");
}
test("Hull Dive and Calico map every named living room to the same physical compartment",()=>sharedSectionFixture(src,readFileSync(new URL("../mini-sim/assets/js/calico-voyage-core.js",import.meta.url),"utf8"),(v,m)=>assert.ok(v,m)));

test("direct hero: one cardinal edge, no detour through walls, closed hatch or occupied target",()=>{
 const scope={};vm.runInNewContext(src,scope);const D=scope.BCMCalicoDeckCore;
 const [a]=D.createWalkCrew([{id:"pilot",room:"bridge"}]);
 assert.equal(D.manualStep(a,0,1,()=>true),false);
 assert.equal(D.manualStep(a,0,1,()=>false,()=>false),false);
 assert.equal(D.manualStep(a,.1,.1),false);
 assert.equal(D.manualStep(a,0,1),true);assert.equal(a.path.length,1);
 assert.equal(D.manualStep(a,1,0),false);
 for(let i=0;i<20;i++)D.stepWalk(a,.05);
 assert.equal(a.cell.y,3);assert.equal(a.cell.x,5);assert.equal(a.moving,false);
 assert.equal(D.manualStep(a,0,1),true);for(let i=0;i<20;i++)D.stepWalk(a,.05);
 assert.equal(a.cell.door,true);assert.equal(a.cell.y,4);
 assert.equal(D.manualStep(a,1,0),false,"no diagonal or path detour at hatch");
});


test("T2 shared compartment damage and return mapping identify physical plates without a second damage state",()=>{
 const scope={};vm.runInNewContext(src,scope);const D=scope.BCMCalicoDeckCore;
 const ship={rooms:[{fire:0,water:0},{fire:.4,water:.3},{fire:0,water:0}],parts:[
  {kind:"plate",room:0,condition:35,breach:.2,patched:false},{kind:"plate",room:0,condition:100,breach:0},
  {kind:"plate",room:1,condition:100,breach:0},{kind:"plate",room:2,condition:100,breach:0}]};
 const damage={ship:()=>ship};
 assert.equal(D.compartmentDamage(damage,0).breach,true);assert.equal(D.compartmentDamage(damage,0).integrity,67.5);
 assert.equal(D.compartmentDamage(damage,1).damaged,true);assert.equal(D.compartmentDamage(damage,2).damaged,false);
 ship.parts[0].condition=100;ship.parts[0].breach=0;
 assert.equal(D.compartmentDamage(damage,0).damaged,false);
 const start=D.roomCell("bridge");assert.equal(D.holdReturnCell(0,start),start);
 const end=D.holdReturnCell(2,start,c=>c.x===2&&c.y===12);assert.equal(D.compartment(end),2);assert.notEqual(end,start);
 assert.equal(D.holdReturnCell(1,start,()=>true),null);
});


test("C1 colony mode must return a nullable hero, never a false value that crashes room lookup",()=>{
 const scope={};vm.runInNewContext(src,scope);const D=scope.BCMCalicoDeckCore,actors=D.createWalkCrew([{id:"pilot",room:"bridge"}]);
 assert.equal(D.followedActor(actors,true,"pilot"),actors[0]);assert.equal(D.followedActor(actors,false,"pilot"),null);
 assert.equal(D.followedActor(actors,true,"absent"),null);assert.equal(D.followedActor(actors,true,null),null);
 assert.equal(D.followedActor(actors,false,"pilot")?.cell?.room,undefined);
});

test("R2 crew name anchor follows the head or helmet, not whole body projection",()=>{
 const src=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
 const a=src.indexOf("  function crewHeadAnchor("),b=src.indexOf("  function voyageCrewYaw(",a);
 const anchor=new Function(src.slice(a,b)+"\nreturn crewHeadAnchor;")();
 class Vec{constructor(x=0,y=0,z=0){Object.assign(this,{x,y,z});}copy(v){Object.assign(this,v);return this;}}
 class Box{setFromObject(o){this.max={y:o.top};this.o=o;return this;}isEmpty(){return false;}getCenter(){return new Vec(this.o.x,0,0);}}
 class Obj{constructor(){this.position=new Vec();}}
 const node=(name,x,top)=>({name,x,top,worldToLocal:v=>new Vec(v.x-x,v.y,0),add(o){this.anchor=o;}});
 for(const name of ["head","head_016","helmet"]){
  const head=node(name,7,3),body=node("body",2,10);
  body.traverse=f=>[body,node("head_ridge_0",99,99),head].forEach(f);body.updateWorldMatrix=()=>{};
  const result=anchor({Vector3:Vec,Box3:Box,Object3D:Obj},body);
  assert.equal(head.anchor,result);assert.equal(result.position.x,0);assert.equal(result.position.y,3);
 }
 assert.match(src,/m.headAnchor.getWorldPosition/);
});

test("R3 water uses the authored barrel and bunk occupancy is exclusive and adjacent",()=>{
 const src=readFileSync(new URL("../mini-sim/assets/js/calico-voyage.js",import.meta.url),"utf8");
 const core=readFileSync(new URL("../mini-sim/assets/js/calico-deck-core.js",import.meta.url),"utf8");assert.match(core,/water:Object.freeze\(\{file:DECK_PROP_FILES.barrel/);
 const start=src.indexOf("      function useBunk("),end=src.indexOf("      function pick(",start);
 const a={id:"a",cell:{x:2,y:3}},b={id:"b",cell:{x:2,y:5}},actors=[a,b];
 const site={id:"bunk-1",type:"bunk",status:"built",cells:[{x:2,y:4}]};
 const use=new Function("actors","deck","construction","transport",src.slice(start,end)+"return useBunk;")(actors,{walkCell:(x,y)=>({x,y})},{job:()=>null},{task:()=>null});
 assert.equal(use(a,site),true);assert.equal(a.restingBunk,site.id);assert.deepEqual(a.cell,{x:2,y:4});
 assert.equal(use(b,site),false);assert.equal(use(a,site),true);assert.equal(a.restingBunk,null);
 assert.equal(use(b,site),false,"standing actor still blocks the physical bunk");
 a.cell={x:1,y:3};assert.equal(use(b,site),true);assert.equal(b.restingBunk,site.id);
 assert.match(src,/v.solid.scale.y=progress/);assert.match(src,/v.label.dataset.siteWait=reason/);
});

test("Calico software shading keeps Standard material state and maps while moving lighting to vertices", () => {
  const voyage = readFileSync(new URL("js/calico-voyage.js", assets), "utf8");
  const paintFactory = voyage.slice(voyage.indexOf("function softwareDeckPaint("), voyage.indexOf("function mountLivingDeck("));
  const createPaint = vm.runInNewContext(paintFactory + "\nsoftwareDeckPaint");
  const map = new THREE.Texture(), alphaMap = new THREE.Texture(), emissiveMap = new THREE.Texture();
  const material = new THREE.MeshStandardMaterial({
    color: 0x467f9f, emissive: 0x147653, emissiveIntensity: .8, metalness: .3,
    map, alphaMap, emissiveMap, transparent: true, opacity: .6, depthWrite: false,
    side: THREE.DoubleSide, clippingPlanes: [new THREE.Plane()], vertexColors: true
  });
  const originalHook = material.onBeforeCompile;
  const originalKey = material.customProgramCacheKey();
  assert.equal(createPaint(THREE, false)(material), material);
  assert.equal(material.onBeforeCompile, originalHook);
  assert.equal(material.version, 0);

  const paint = createPaint(THREE, true);
  assert.equal(paint(material), material);
  assert.equal(material.type, "MeshStandardMaterial");
  assert.notEqual(material.customProgramCacheKey(), originalKey);
  assert.equal(material.version, 1);
  paint(material);
  assert.equal(material.version, 1);
  for (const [name, texture] of Object.entries({map, alphaMap, emissiveMap})) assert.equal(material[name], texture);
  assert.equal(material.transparent, true);
  assert.equal(material.depthWrite, false);
  assert.equal(material.side, THREE.DoubleSide);
  assert.equal(material.vertexColors, true);
  assert.equal(material.clippingPlanes.length, 1);
  assert.equal(material.emissiveIntensity, .8);
  material.color.setHex(0xffb642);
  material.emissive.setHex(0x9e5008);
  material.opacity = .4;
  assert.equal(material.color.getHex(), 0xffb642);
  assert.equal(material.emissive.getHex(), 0x9e5008);
  assert.equal(material.opacity, .4);

  const shader = { ...THREE.ShaderLib.standard };
  material.onBeforeCompile(shader);
  assert.equal(shader.uniforms, THREE.ShaderLib.standard.uniforms);
  assert.match(shader.vertexShader, /<lights_lambert_vertex>/);
  assert.doesNotMatch(shader.fragmentShader, /<lights_physical_fragment>/);
  for (const chunk of ["map", "alphamap", "alphatest", "emissivemap", "clipping_planes"])
    assert.ok(shader.fragmentShader.includes("<" + chunk + "_fragment>"), chunk);
  assert.match(shader.fragmentShader, /diffuseColor\.rgb \*= 1\.0 - metalness/);

  const clone = material.clone();
  assert.equal(clone.onBeforeCompile, originalHook);
  assert.equal(paint(clone).customProgramCacheKey(), material.customProgramCacheKey());
  const mapped = new THREE.MeshStandardMaterial({ normalMap: new THREE.Texture() });
  const physical = new THREE.MeshPhysicalMaterial();
  const custom = new THREE.MeshStandardMaterial();
  const customHook = () => {};
  custom.onBeforeCompile = customHook;
  for (const excluded of [mapped, physical, custom]) {
    const hook = excluded.onBeforeCompile;
    paint(excluded);
    assert.equal(excluded.onBeforeCompile, hook);
    assert.equal(excluded.version, 0);
  }
});

test("Calico releases a site GLB loaded after closing, including its shared texture", async () => {
  const voyage = readFileSync(new URL("js/calico-voyage.js", assets), "utf8");
  const disposal = voyage.slice(voyage.indexOf("function free(root)"), voyage.indexOf("release=()=>{releaseCargo"));
  const siteLoader = voyage.slice(voyage.indexOf("const siteModelAssets="), voyage.indexOf("function fitSiteModel("));
  const map = new THREE.Texture();
  const geometry = new THREE.BoxGeometry();
  const material = new THREE.MeshStandardMaterial({ map });
  const scene = new THREE.Group();
  scene.add(new THREE.Mesh(geometry, material), new THREE.Mesh(geometry, material));
  const disposed = [];
  for (const resource of [map, geometry, material])
    resource.addEventListener("dispose", () => disposed.push(resource));
  let open = true;
  let finishLoad;
  const load = () => new Promise(resolve => { finishLoad = resolve; });
  const scope = { URL, voyageBase: () => assets.href, resources: new Set(), valid: () => open, load };
  const { siteModel, flush } = vm.runInNewContext(disposal + siteLoader + "\n({ siteModel, flush })", scope);
  const pending = siteModel("late.glb");
  assert.equal(siteModel("late.glb"), pending);
  open = false;
  flush();
  finishLoad({ scene });
  assert.equal(await pending, null);
  assert.equal(disposed.length, 3);
  assert.deepEqual(new Set(disposed), new Set([map, geometry, material]));
  assert.equal(scope.resources.size, 0);
});

// Exercise the shipped model loader callback and the per-frame reveal without WebGL.
test("Calico assembly keeps real GLBs full-size and the blueprint above the cut", async () => {
  const voyage = readFileSync(new URL("js/calico-voyage.js", assets), "utf8");
  const functions = voyage.slice(voyage.indexOf("function fitSiteModel("), voyage.indexOf("function syncSites()"));
  const update = voyage.slice(voyage.indexOf("v.ghost.visible=!built"), voyage.indexOf("const occupied=actors.some", voyage.indexOf("v.ghost.visible=!built")));
  assert.ok(hullDeck.BUILD_PROP_FILES.hydro_bed && Object.keys(hullDeck.BUILD_PROP_FILES).length >= 6);
  for (const [type, file] of Object.entries(hullDeck.BUILD_PROP_FILES)) {
    const bytes = readFileSync(new URL("../" + file, assets));
    const glb = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const source = await new Promise((resolve, reject) => hullLoader.parse(glb, "", result => resolve(result.scene), reject));
    const v = {s:{type}, group:new THREE.Group(), solid:new THREE.Group(), ghost:new THREE.Group(),
      models:new Map(), sprouts:[], label:{dataset:{}}};
    new THREE.Scene().add(v.group);
    v.group.position.y = 2.25;
    v.group.add(v.solid, v.ghost);
    const scope = vm.createContext({T:THREE, deck:hullDeck, v, cellX:.376, cellZ:.312,
      builds:{CATALOG:{[type]:{width:2,height:3}}}, siteModel:async () => source, paintModel:() => {}});
    const frame = vm.runInContext(functions + "\nsyncSiteModel(v); (progress)=>{const built=progress===1;" + update + "}", scope);
    await new Promise(resolve => setImmediate(resolve));
    const model = v.models.get(file);
    assert.ok(model?.height > 0, type);
    for (const fraction of [0, .35, .75, 1]) {
      frame(fraction);
      assert.equal(v.solid.scale.y, 1, type);
      assert.equal(v.ghost.visible, fraction < 1);
      assert.equal(v.solid.visible, fraction > 0);
      const cut = v.group.position.y + model.height * fraction;
      for (const [part, direction] of [[model.solid, -1], [model.ghost, 1]]) {
        part.traverse(mesh => {
          if (!mesh.isMesh) return;
          const [plane] = mesh.material.clippingPlanes;
          assert.equal(plane.normal.y, direction, type);
          const distance = plane.distanceToPoint(new THREE.Vector3(0,cut,0));
          if (fraction < 1) assert.ok(Math.abs(distance) < 1e-6, type);
          else if (part === model.solid) assert.ok(distance >= 0, type);
        });
      }
    }
    source.traverse(mesh => { if (mesh.isMesh) assert.equal(mesh.material.clippingPlanes, null, type); });
  }
});

test("P2 first stick protects busy Crew and never takes P1 when nobody is free",()=>{
  const code=readFileSync(new URL("js/calico-voyage.js",assets),"utf8");
  const part=(a,b)=>code.slice(code.lastIndexOf("function "+a+"("),code.lastIndexOf("function "+b+"("));
  const selected=["pilot",null],cancelled=[],steps=[];
  const actors=["pilot","sleep","cargo","build","delivery","repair","eva","hurt","claimed","walking"].map(id=>({id}));
  actors[1].restingBunk="bunk";actors[2].carrying={id:"crate"};actors[9].moving=true;
  const damage={crewSurvival:id=>({incapacitated:id==="hurt"}),isCrewSurvivalClaimed:id=>id==="claimed"};
  const steer=vm.runInNewContext(part("assignPadCrew","requestPadHold")+part("steer","cancelCrewOrder")+";steer",{
    selected,actors,manualActors:[null,null],eva:null,screenToDeck:(x,y)=>[x,y],deck:{manualDirection:(x,y)=>x||y},
    window:{BCMCalicoVoyageHost:{damage:()=>damage}},session:{shipId:"calico-evac"},
    repairOrder:{actor:actors[5]},evaApproach:{actor:actors[6]},construction:{job:a=>a.id==="build"},
    transport:{task:a=>a.id==="delivery",manualStep:a=>steps.push(a.id)},models:new Map(),crewTitle:id=>id,status:{},
    cancelCrewOrder:a=>cancelled.push(a.id)
  });
  steer(1,1,0);
  assert.deepEqual(selected,["pilot",null],"No free Crew: leave P2 unassigned");
  assert.deepEqual(cancelled,[]);assert.deepEqual(steps,[]);
  assert.equal(actors[1].restingBunk,"bunk");
  actors.push({id:"free"});
  steer(1,1,0);
  assert.deepEqual(selected,["pilot","free"]);
  assert.deepEqual(steps,["free"]);assert.deepEqual(cancelled,["free"]);
  actors[1].restingBunk=null;
  steer(1,0,1);
  assert.deepEqual(selected,["pilot","free"],"Keep the assigned role when another Crew wakes");
});

test("EVA full hold lets P2 return without crediting scrap or consuming the sector",()=>{
  const code=readFileSync(new URL("js/calico-voyage.js",assets),"utf8");
  const slice=(from,to)=>code.slice(code.indexOf(from),code.indexOf(to,code.indexOf(from)));
  let released=0,credits=0;
  const ctx={eva:{x:0,y:1,loot:true,sectorKey:"rock",actor:{id:"navigator"},cell:{x:1,y:1},
    lease:{read:()=>({incapacitated:false}),release:()=>released++}},
    menu:{disabled:true},holdButton:{disabled:true},buildButton:{disabled:true},controlButton:{disabled:true},
    evaGroup:{visible:true},helmet:{visible:true},evaButton:{},status:{},items:[],
    currentEvaOptions:()=>({sectorKey:"rock"}),hooks:{},cargoCells:[{x:1,y:1},{x:2,y:1}],freeEvaCell:c=>c.x===1,cellEqual:(a,b)=>a.x===b.x&&a.y===b.y,
    session:{completePhysicalSalvage:()=>{credits++;return true;}}};
  const act=vm.runInNewContext(slice("function endEva()","const oldRelease")+slice("function evaAct()","evaButton.onclick=")+";evaAct",ctx);
  act();
  assert.equal(released,0,"No return until the airlock");
  ctx.eva.y=0;
  act();
  assert.equal(released,1,"Full cargo must not strand the crew outside");
  assert.equal(ctx.eva,null);
  assert.equal(ctx.holdButton.disabled,false);
  assert.equal(ctx.evaGroup.visible,false);
  assert.equal(credits,0);
  assert.equal(ctx.items.length,0);
  assert.match(ctx.status.textContent,/полон/);
  assert.equal(act(),false);
  assert.equal(released,1);
});
