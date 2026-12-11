import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
function fixture(){
 const window={};for(const name of ["ship-damage-core","calico-voyage-core"])new Function("window",readFileSync(new URL("../mini-sim/assets/js/"+name+".js",import.meta.url),"utf8"))(window);
 const C=window.BCMCalicoVoyageCore,D=window.BCMShipDamage;D.setShip({id:"calico-evac",size:"medium"});
 const make=()=>{let s=C.createState();return {...s,crew:{...s.crew,gunner:{at:"port",target:"turret"}}}};
 return {C,D,make,nose:D.ship().rooms.find(r=>r.id==="nose")};
}
test("crew chooses the short route normally and a longer breathable route through the actual ship graph",()=>{const {C,D,make,nose}=fixture();assert.equal(C.step(make(),{damage:D}).crew.gunner.at,"spine");nose.air=0;let s=C.step(make(),{damage:D});assert.equal(s.crew.gunner.at,"power");for(let i=0;i<8&&s.crew.gunner.at!=="turret";i++){s=C.step(s,{damage:D});assert.notEqual(s.crew.gunner.at,"spine");}assert.equal(s.crew.gunner.at,"turret");assert.equal(nose.air,0);});
test("fire and smoke affect navigation and unsafe rooms cannot staff a station",()=>{const {C,D,make,nose}=fixture();nose.fire=.8;assert.equal(C.step(make(),{damage:D}).crew.gunner.at,"power");assert.equal(C.staffed(C.createState().crew,"bridge",D),false);nose.fire=0;nose.smoke=.8;assert.equal(C.step(make(),{damage:D}).crew.gunner.at,"power");assert.equal(C.staffed(C.createState().crew,"bridge",D),false);nose.smoke=0;assert.equal(C.staffed(C.createState().crew,"bridge",D),true);});
test("a crew member can escape a hazardous compartment even when all immediate exits are hazardous",()=>{const {C,D,nose}=fixture();nose.air=0;let s=C.order(C.createState(),"gunner","turret");for(let i=0;i<5;i++)s=C.step(s,{damage:D});assert.equal(s.crew.gunner.at,"turret");});
