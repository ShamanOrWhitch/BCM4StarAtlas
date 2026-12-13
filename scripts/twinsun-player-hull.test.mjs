import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";


function landingState(source) {
  const start=source.indexOf('    if (boarded && sim.mode === "foot") {');
  const end=source.indexOf('    if (pressedG',start);
  if(start<0||end<0)throw Error("landing branch missing");
  // Execute the actual scene frame's touchdown/dismount ownership branch.
  // The only TypeScript annotation in this isolated branch is erased.
  const block=source.slice(start,end).replace(/ as Array<typeof landed> \| undefined/g,"");
  const visStart=source.indexOf("    if (bikeOff) bikeOff.visible = !boarded");
  const visEnd=source.indexOf("    // IDEA-006:",visStart);
  const visibility=source.slice(visStart,visEnd);
  return new Function(blockPrelude+block+"\n"+visibility+blockResult)();
}
const blockPrelude = [
  'const group=()=>({children:[],rotation:{y:0},add(o){o.parent?.remove(o);this.children.push(o);o.parent=this},remove(o){this.children=this.children.filter(x=>x!==o);o.parent=null},removeFromParent(){this.removed=true}});',
  'const hull=id=>({id,visible:true,rotation:{y:0},parent:null});',
  'const bike=group(),pivot=group(),a=hull("A"),b=hull("B"),bFlight=hull("B-flight");',
  'bike.add(a);bike.add(b);bike.add(bFlight);a.visible=false;bFlight.visible=false;',
  'let bikeOff=a,bikeFull=null,bikeDriveController=null,wantedShip="A",baseShip={id:"A",file:"A-park",flightFile:"A-flight"},playerHullClaimed=false;',
  'let boarded={id:"B",hull:b,flightHull:bFlight,pivot,parkedFile:"B-park",flightFile:"B-flight",x:0,z:0,y:0};',
  'const scene={userData:{parked:[boarded]}},sim={mode:"foot",x:3,z:4,y:0,bikeX:3,bikeZ:4,bikeYaw:0};',
  'const hullControllers=new Set(),released=[];const hullLifetime={release(h){h.parent?.remove(h);released.push(h.id)}};',
  'const pilotShip=id=>({id});const blazing=false,SKY={y:20},onSky=()=>false,sit=()=>0;'
].join("\n")+"\n";
const blockResult = [
  'const visible=[...bike.children,...pivot.children].filter(h=>h.visible).map(h=>h.id);',
  'return {visible,owner:baseShip.id,parkedFile:baseShip.file,flightFile:baseShip.flightFile,berths:scene.userData.parked.length,released,wantedShip,claimed:playerHullClaimed,parkedFlightHidden:!bFlight.visible,boarded:!!boarded};'
].join("\n");

const source=readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts",import.meta.url),"utf8");
test("Twinsun dismount after swapping A to B keeps exactly the actual player hull",()=>{
  const state=landingState(source);
  assert.deepEqual(state.visible,["B"],"old menu hull A must not reappear beside B");
  assert.equal(state.owner,"B");
  assert.equal(state.parkedFile,"B-park");
  assert.equal(state.flightFile,"B-flight");
  assert.equal(state.berths,0,"claimed ship is not a second parked object");
  assert.deepEqual(state.released,["A"]);
  assert.equal(state.wantedShip,"B");
  assert.equal(state.claimed,true);
  assert.equal(state.parkedFlightHidden,true);
  assert.equal(state.boarded,false);
});
