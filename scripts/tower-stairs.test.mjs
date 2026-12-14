import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import vm from "node:vm";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const source=read("mini-sim/tower/assets/js/tower.js");
const section=(a,b)=>{const i=source.indexOf(a),j=source.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,a);return source.slice(i,j)};
const generate=new Function("CONFIG",section("  function mulberry32(","  function configAssets(")+section("  function generateTower(","  function boot(")+";return generateTower")({});
test("Tower sometimes climbs physical stairs before continuing down to the landing",()=>{
 let climbs=0;
 for(let seed=0;seed<128;seed++){
  const t=generate(seed),route=t.route||t.path.map((sector,i)=>({level:t.levels-1-i,sector}));
  assert.equal(route[0].level,t.levels-1);assert.equal(route.at(-1).level,0);
  let up=0;
  for(let i=0;i<route.length;i++){
   const q=route[i],cell=t.cells.get(q.level+":"+q.sector);
   assert.ok(cell?.route);
   if(!i)continue;
   const p=route[i-1],d=(q.sector-p.sector+t.sectors)%t.sectors;
   assert.equal(Math.abs(q.level-p.level),1);
   assert.ok(Math.min(d,t.sectors-d)<=2);
   if(q.level>p.level){up++;assert.equal(Math.min(d,t.sectors-d),1);assert.equal(cell.surface,"platform");assert.ok(cell.stair);}
  }
  assert.ok(up<=2);if(up)climbs++;
 }
 assert.ok(climbs>0&&climbs<128,"mixed ascending and descending seeds");
});
test("A normal unboosted Crew jump can reach a neighboring stair in descent mode",()=>{
 const context=vm.createContext({window:{},performance});
 vm.runInContext(read("mini-sim/assets/js/crew-core.js"),context);
 const result=vm.runInContext(`
 const CONFIG={},status={},doorTransit=[null,null],platformMeshes=[],towerTiltTurn=()=>0,ascentMode=false;
 ${section("  function mulberry32(","  function configAssets(")}
 ${section("  function angleDelta(","  // Crew background cutout")}
 ${section("  function generateTower(","  function boot(")}
 ${section("    const radius =","    const cameras =")}
 ${section("    function cellBaseY(","    function cellWorldPosition(")}
 ${section("    function surfaceCandidates(","    function collectObject(")}
 ${section("    function syncLiftRide(","    function updatePlayerVisual(")}
 const tower=generateTower(1),start={level:10,sector:0,surface:"platform"},next={level:11,sector:1,surface:"platform"};
 tower.cells=new Map([["10:0",start],["11:1",next]]);
 const playerCrewProfiles=[window.BCMCrewCore.readCrewProfile({species:"Human"})];
 const p=players[0],control=controls[0],results=[];
 for(const dt of [1/60,.034]){
  Object.assign(p,{y:cellWorldY(start)+.72,radial:playerWallRadius,angle:0,currentCell:start,grounded:true,vy:0,finished:false,parkour:window.BCMCrewCore.motion.state(),springCharges:0,jetCharges:0});
  control.clear();let peak=0,jumps=0,landed=false;
  for(let i=0;i*dt<2;i++){
   const error=angleDelta(sectorWidth(),p.angle),v=p.parkour.horizontalVelocity||0;
   control.key("KeyD",error-v*.10>.025);control.key("KeyA",error-v*.10<-.025);
   control.key("Space",i*dt<.65);
   updatePlayer(0,dt);peak=Math.max(peak,p.y-cellWorldY(start)-.72);jumps=Math.max(jumps,p.parkour.airJumpsUsed);
   if(p.grounded){landed=p.currentCell===next;break;}
  }
  results.push({peak,jumps,landed,step:tower.stepY});
 }
 results;
 `,context);
 for(const r of result){assert.ok(r.peak>=r.step+.3);assert.equal(r.jumps,1);assert.ok(r.landed);}
});
