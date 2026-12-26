import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const coreSource = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
const towerSource = readFileSync(new URL("../mini-sim/tower/assets/js/tower.js", import.meta.url), "utf8");
const clearance = 0.30;

function towerSection(start, end) {
  const from = towerSource.indexOf(start);
  const to = towerSource.indexOf(end, from + start.length);
  assert.ok(from >= 0 && to > from, `Missing Tower source section: ${start.trim()}`);
  return towerSource.slice(from, to);
}

// Run Tower's controls, frame update and landing against Crew Core, with two
// static platforms in the same sector. Rendering, media and hazards are out of scope.
const towerPhysics = new vm.Script(`
  const CONFIG = {};
  const status = {};
  const doorTransit = [null, null];
  const platformMeshes = [];
  const towerTiltTurn = () => 0;
  ${towerSection("  function mulberry32(", "  function configAssets(")}
  ${towerSection("  function angleDelta(", "  // Crew background cutout")}
  ${towerSection("  function crewShieldSize(", "  // A separate shield oval")}
  ${towerSection("  function generateTower(", "  function boot(")}
  ${towerSection("    const radius =", "    const cameras =")}
  ${towerSection("    function cellBaseY(", "    function cellWorldPosition(")}
  ${towerSection("    function surfaceCandidates(", "    function collectObject(")}
  ${towerSection("    function syncLiftRide(", "    function updatePlayerVisual(")}

  const tower = generateTower(1);
  const start = { level: 1, sector: 0, surface: "platform" };
  const next = { ...start, level: start.level + 1 };
  tower.cells = new Map([["1:0", start], ["2:0", next]]);

  const profile = window.BCMCrewCore.readCrewProfile({ species });
  const playerCrewProfiles = [profile];
  const player = players[0];
  Object.assign(player, {
    y: cellWorldY(start) + 0.72,
    radial: playerWallRadius,
    currentCell: start,
    grounded: true,
  });
  const control = controls[0];
  const startY = player.y;
  let peak = 0;
  let landed = null;
  let jumps = 0;
  let nextPoll = 0;

  for (let frame = 0; frame * dt < 2; frame++) {
    const elapsed = firstFrameAt + frame * dt;
    if (input === "Space") control.key("Space", elapsed < holdSeconds);
    else {
      while (elapsed >= nextPoll) {
        control.gamepad({ connected: true, axes: [0, 0], buttons: [{ pressed: nextPoll < holdSeconds }] });
        nextPoll += 0.06;
      }
    }
    updatePlayer(0, dt);
    if (player.grounded) {
      landed = player.currentCell.level;
      break;
    }
    peak = Math.max(peak, player.y - startY);
    jumps = Math.max(jumps, player.parkour.airJumpsUsed);
  }
  ({ peak, landed, jumps, stepY: tower.stepY, nextLevel: next.level, shieldHeight: crewShieldSize(profile).h });
`, { filename: "tower-jump-fixture.js" });

function measureJump(species, ascentMode, holdSeconds, input, dt, firstFrameAt = 0) {
  const context = vm.createContext({ window: {}, performance, species, ascentMode, holdSeconds, input, dt, firstFrameAt });
  vm.runInContext(coreSource, context, { filename: "crew-core.js" });
  return towerPhysics.runInContext(context);
}

test("Tower keeps a 90 ms gamepad tap when both press and release are polled before the first physics frame", (t) => {
  const { peak, landed, jumps, stepY, nextLevel } = measureJump("Profound Punaab", false, 0.09, "gamepad A", 0.034, 0.12);
  const minimum = stepY + clearance;
  const result = `gamepad tap between physics frames: peak ${peak.toFixed(2)}, required >= ${minimum.toFixed(2)}`;
  assert.ok(peak >= minimum, result);
  assert.equal(jumps, 1, "the buffered tap must use one jump");
  assert.equal(landed, nextLevel, "the buffered tap must land on the next platform");
  t.diagnostic(result);
});

for (const species of ["Profound Punaab", "High Punaab", "Human"]) {
  for (const ascentMode of [false, true]) {
    for (const [hold, holdSeconds] of [["90 ms tap", 0.09], ["hold", Infinity]]) {
      for (const input of ["Space", "gamepad A"]) {
        const scenario = `${species}, ${ascentMode ? "ascent" : "descent"}, ${hold}, ${input}`;
        test(scenario, (t) => {
          for (const dt of [1 / 60, 0.034]) {
            const { peak, landed, jumps, stepY, nextLevel, shieldHeight } = measureJump(species, ascentMode, holdSeconds, input, dt);
            assert.equal(shieldHeight, species === "Human" ? 2.42 : 2.42 * 0.48);
            const minimum = stepY + clearance;
            const result = `${scenario}, ${(dt * 1000).toFixed(2)} ms frame: peak ${peak.toFixed(2)}, required >= ${minimum.toFixed(2)}`;
            t.diagnostic(result);
            assert.ok(peak >= minimum, result);
            assert.equal(jumps, 1, `${scenario}: one press must use one jump`);
            assert.equal(landed, nextLevel, `${scenario}: must land on the next platform`);
          }
        });
      }
    }
  }
}

test("swept Tower contact catches a fast fall without snapping through a platform underside",()=>{
  const source=towerSection("    function landingContact(","    function findLanding(");
  const land=new Function(source+";return landingContact")();
  const low={y:0,cell:{id:"low"}}, high={y:4,cell:{id:"high"}};
  assert.equal(land([low,high],6,-1,false,null),high);
  assert.equal(land([high],4.5,4.1,false,null),null);
  assert.equal(land([low],1.0,.5,false,null),low);
  assert.equal(land([low],.9,.9,true,low.cell),low);
  assert.equal(land([],2,-3,false,null),null);
});

test("moving floors resolve relative crossings instead of a final-height teleport",()=>{
  const land=new Function(towerSection("    function landingContact(","    function findLanding(")+";return landingContact")();
  const rising={y:2,priorY:0,cell:{}};
  assert.equal(land([rising],1.5,1.7,false,null),rising);
  const retreat={y:0,priorY:2,cell:{}};
  assert.equal(land([retreat],3,2,false,null),null);
  assert.equal(land([rising],.2,.4,false,null),null);
  const early={y:1,priorY:4,cell:{}},late={y:2,priorY:1,cell:{}};
  assert.equal(land([early,late],6,0,false,null),early);
});
test("riders retain their own offset and follow the same platform transform",()=>{
  const sync=new Function("platformMeshes","angleDelta",
    towerSection("    function syncLiftRide(","    function updatePlayer(")+";return syncLiftRide");
  const cell={surface:"lift",motion:"orbit"},mesh={userData:{cell},position:{x:0,y:4,z:10}};
  const ride=sync([mesh],(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b)));
  const p={grounded:true,currentCell:cell,y:4.72,radial:10.4,angle:.12,liftRide:null};
  ride(p);
  assert.equal(p.angle,.12);assert.equal(p.radial,10.4);
  mesh.position={x:Math.sin(.2)*11,y:5,z:Math.cos(.2)*11};ride(p);
  assert.ok(Math.abs(p.angle-.32)<1e-8);assert.ok(Math.abs(p.radial-11.4)<1e-8);
  assert.ok(Math.abs(p.y-5.72)<1e-8);
  p.grounded=false;ride(p);assert.equal(p.liftRide,null);
  cell.motion="retract";p.grounded=true;ride(p);assert.equal(p.liftRide,null);
});
test("lift meshes and attached objects share rotation and preserve last contact height",()=>{
  const cell={surface:"lift",motion:"orbit",motionSpeed:1,phase:0,sector:0};
  const mesh={userData:{cell},position:{x:0,y:0,z:8.8},rotation:{y:0}};
  const object={userData:{cell,liftBound:true,objectType:"box"},geometry:{parameters:{height:1}},
    position:{set(x,y,z){Object.assign(this,{x,y,z})}},rotation:{y:0}};
  const update=new Function("platformMeshes","objectMeshes","radius","sectorWidth","cellBaseY",
    towerSection("    function updateLiftMotion(","    function syncLiftRide(")+";return updateLiftMotion")([mesh],[object],8.4,()=>1,()=>0);
  update(1000);const y=mesh.position.y;
  assert.ok(Math.abs(mesh.rotation.y-.22*Math.sin(1))<1e-8);
  assert.equal(object.rotation.y,mesh.rotation.y);
  assert.ok(Math.abs(object.position.y-y-.5)<1e-8);
  update(1100);assert.equal(mesh.userData.liftPreviousY,y);
});

test("Tower generated route has safe reciprocal door pairs and physical landing endpoints",()=>{
 const generate=new Function("CONFIG",towerSection("  function mulberry32(","  function configAssets(")+towerSection("  function generateTower(","  function boot(")+";return generateTower")({});
 for(let seed=0;seed<192;seed++){
   const tower=generate(seed);
   const route=tower.path.map((sector,i)=>tower.cells.get((tower.levels-1-i)+":"+sector));
   assert.equal(route.length,tower.levels);assert.equal(route[0].object,"landing");assert.equal(route.at(-1).object,"landing");
   for(const cell of route){assert.ok(cell.route);assert.ok(["upper","platform","ice","lift"].includes(cell.surface));assert.notEqual(cell.object,"dangerbox");}
   for(const cell of tower.cells.values())if(cell.object==="door"){
     assert.ok(tower.doors.includes(cell));assert.equal(cell.surface,"platform");
     assert.equal(cell.doorPair?.doorPair,cell);assert.equal(cell.doorPair.level,cell.level);
     assert.equal((cell.doorPair.sector-cell.sector+tower.sectors)%tower.sectors,tower.sectors/2);
   }
 }
});
test("Tower success requires the grounded endpoint, while missing the bottom resets",()=>{
 const source=towerSection("    function updatePlayer(","    function updatePlayerVisual(");
 const boundary=source.slice(source.indexOf("      const bottomY ="),source.indexOf("      const wasGrounded ="));
 const exit=source.slice(source.indexOf("      const reachedExit ="),source.indexOf("      const surface ="));
 let resets=0,wins=0;
 const run=new Function("p","tower","ascentMode","resetAfterHazard","showEndLevelMarker","status","players","mode","index",boundary+exit);
 const tower={levels:46,stepY:4};
 const simulate=(p,ascent=false)=>run(p,tower,ascent,()=>resets++,()=>wins++,{},[p],"single",0);
 simulate({y:-185,grounded:false,currentCell:null});assert.equal(resets,1);assert.equal(wins,0);
 simulate({y:-179.28,grounded:true,currentCell:{level:0,object:"landing"}});assert.equal(wins,1);
 simulate({y:-179.28,grounded:false,currentCell:{level:0,object:"landing"}});assert.equal(wins,1);
 simulate({y:.72,grounded:true,currentCell:{level:45,object:"landing"}},true);assert.equal(wins,2);
});

test("accepted second jump rebases five-floor fall budget; third jump cannot refresh it",()=>{
 const source=towerSection("    function beginFallBudget(","    function resetAfterHazard(");
 const window={},performance={now:()=>0},status={};
 const players=[{y:100,vy:-23,grounded:false,fallStartY:116,maxFallSpeed:23,jetCharges:0,parkour:{airJumpsUsed:1}}];
 window.BCMCrewCore={motion:{airJump:(state,max)=>state.airJumpsUsed<max?++state.airJumpsUsed:0}};
 const {doJump,fallBudgetExceeded}=new Function("players","doorTransit","window","performance","status","ascentMode","fallResetLevels","doubleJumpVelocity","ascentDoubleJumpVelocity",source+";return {doJump,fallBudgetExceeded}")(
 players,[null],window,performance,status,false,5,11.25,13.6);
 const p=players[0];
 assert.equal(doJump(0),true);assert.equal(p.fallStartY,100);assert.equal(p.maxFallSpeed,0);assert.ok(p.vy>0);
 p.y=82;p.vy=-23;p.maxFallSpeed=23;
 assert.equal(fallBudgetExceeded(p,p.y,4),false);assert.equal(doJump(0),false);assert.equal(p.fallStartY,100);
 assert.equal(fallBudgetExceeded(p,80.001,4),false);assert.equal(fallBudgetExceeded(p,80,4),true);
 assert.equal(fallBudgetExceeded(p,79.9,4),true);
});

test("real Tower update loop survives four floors after braking, resets at five even without landing",()=>{
 const fixture=`
  const CONFIG={},status={},doorTransit=[null,null],platformMeshes=[];
  const towerTiltTurn=()=>0;
  ${towerSection("  function mulberry32(", "  function configAssets(")}
  ${towerSection("  function angleDelta(", "  // Crew background cutout")}
  ${towerSection("  function generateTower(", "  function boot(")}
  ${towerSection("    const radius =", "    const cameras =")}
  ${towerSection("    function cellBaseY(", "    function cellWorldPosition(")}
  ${towerSection("    function surfaceCandidates(", "    function resetAfterHazard(")}
  function resetAfterHazard(index,message){resets++;players[index].finished=true;}
  ${towerSection("    function syncLiftRide(", "    function updatePlayerVisual(")}
  const tower=generateTower(1);let resets=0;
  const cell={level,sector:0,surface:"platform"};
  tower.cells=new Map([[level+":0",cell]]);
  const p=players[0];Object.assign(p,{y:cellWorldY({level:20})+.72,vy:-23,grounded:false,angle:0,radial:playerWallRadius,fallStartY:cellWorldY({level:24})+.72,maxFallSpeed:23});
  p.parkour.airJumpsUsed=1;p.parkour.sinceGround=1;
  const control=controls[0];
  control.key("Space",true);updatePlayer(0,dt);control.key("Space",false);
  const anchor=p.fallStartY;
  for(let i=0;i<500&&!p.grounded&&!p.finished;i++)updatePlayer(0,dt);
  ({resets,grounded:p.grounded,anchor,landed:p.currentCell?.level,y:p.y});
 `;
 for(const dt of [1/60,.034])for(const level of [16,14]){
  const context=vm.createContext({window:{},performance,dt,level,ascentMode:false});
  vm.runInContext(coreSource,context);
  const result=vm.runInContext(fixture,context);
  assert.ok(Math.abs(result.anchor-(-99.28))<1e-8);
  assert.equal(result.resets,level===16?0:1);
  if(level===16)assert.equal(result.landed,16);
  else assert.ok(result.anchor-result.y>=20&&result.anchor-result.y<21);
 }
});

test("Tower service route links real doors across all floors with bidirectional adjacent jumps",()=>{
 const generate=new Function("CONFIG",towerSection("  function mulberry32(","  function configAssets(")+towerSection("  function generateTower(","  function boot(")+";return generateTower")({});
 for(let seed=0;seed<1024;seed++){
   const tower=generate(seed),path=tower.servicePath;
   assert.equal(path.length,tower.levels-4,"route length: "+seed);
   assert.equal(path[0].level,2);assert.equal(path.at(-1).level,tower.levels-3);
   for(let i=0;i<path.length;i++){
     const node=path[i],cell=tower.cells.get(node.level+":"+node.sector);
     assert.ok(cell.serviceRoute);assert.equal(cell.surface,"platform");
     assert.ok([null,"door","safebox"].includes(cell.object));
     if(cell.object==="door"){assert.ok(cell.doorPair.route);assert.equal(cell.doorPair.doorPair,cell);}
     if(i){const d=(node.sector-path[i-1].sector+tower.sectors)%tower.sectors;
       assert.equal(node.level,path[i-1].level+1);
       assert.ok(Math.min(d,tower.sectors-d)>=1&&Math.min(d,tower.sectors-d)<=2);}
   }
 }
});
test("Tower contact tests the horizontal footprint at the actual relative crossing",()=>{
 const land=new Function(towerSection("  function angleDelta(","  // Crew background cutout")+towerSection("    function landingContact(","    function findLanding(")+";return landingContact")();
 const cell={},c={y:0,priorY:0,cell,angle:0,priorAngle:0,radial:10,priorRadial:10,angularReach:.2};
 const pose=(angle,radial=10)=>({angle,radial});
 assert.equal(land([c],1.72,-.28,false,null,{from:pose(-.4),to:pose(.4)}),c);
 assert.equal(land([c],1.72,-.28,false,null,{from:pose(.4),to:pose(.1)}),null);
 assert.equal(land([c],.72,.72,true,cell,{from:pose(.1),to:pose(.3)}),null);
 assert.equal(land([c],1.72,-.28,false,null,{from:pose(0,8),to:pose(0,12)}),c);
 assert.equal(land([c],1.72,-.28,false,null,{from:pose(0,8),to:pose(0,9.2)}),null);
 const moving={...c,priorAngle:-.4,angle:.4};
 assert.equal(land([moving],1.72,-.28,false,null,{from:pose(0),to:pose(0)}),moving);
});

// Drive the real Crew Core input adapter and Tower update loop; no per-leg pose writes.
const towerJourneyFixture = [
"const CONFIG={},status={},playerCrewProfiles=[null,null],doorTransit=[null,null],doorTransitLayers=[null,null],platformMeshes=[],objectMeshes=[],towerTiltTurn=()=>0;\nlet resets=0,won=0,mode=\"single\",clock=0;\nconst performance={now:()=>clock};",
towerSection("  function mulberry32(","  function configAssets("),
towerSection("  function angleDelta(","  // Crew background cutout"),
towerSection("  function generateTower(","  function boot("),
towerSection("    const radius =","    const cameras ="),
towerSection("    function cellBaseY(","    function cellWorldPosition("),
towerSection("    function resetPlayer(","    function surfaceCandidates("),
towerSection("    function surfaceCandidates(","    function resetAfterHazard("),
"function resetAfterHazard(index,msg){resets++;players[index].finished=true;}\nfunction showEndLevelMarker(){won++}\nfunction shieldActive(){return false}\nfunction breakShield(){}\nfunction collectObject(c){c.collected=true}\nfunction findObjectMesh(){return null}\nfunction clearControls(index){controls[index].clear()}",
towerSection("    function interact(","    function updateLiftMotion("),
towerSection("    function updateLiftMotion(","    function updatePlayerVisual("),
"const tower=generateTower(seed);\nfor(const cell of tower.cells.values()){\n const a=cell.sector*sectorWidth(),r=radius+.85;\n const mesh={userData:{cell},position:{x:Math.sin(a)*r,y:cellWorldY(cell),z:Math.cos(a)*r},rotation:{y:a}};\n if(cell.surface===\"lift\"){\n   cell.motion=cell.route?(cell.sector%2?\"orbit\":\"vertical\"):[\"vertical\",\"radial\",\"orbit\",\"retract\"][cell.sector%4];\n   cell.motionSpeed=.55+((cell.level+cell.sector)%3)*.15;\n   cell.motionAmp=.8+((cell.level+cell.sector)%2)*.7;\n   cell.carryPlayer=cell.motion!==\"retract\";\n }\n platformMeshes.push(mesh);\n (tower.meshByCell ||=new Map()).set(cell,mesh);\n}\nconst player=players[0],control=controls[0];\nconst primary=level=>tower.cells.get(level+\":\"+tower.path[tower.levels-1-level]);\nconst secondary=node=>tower.cells.get(node.level+\":\"+node.sector);\nconst branch=ascentMode?tower.servicePath:[...tower.servicePath].reverse();\nconst approach=ascentMode?[1,2]:[tower.levels-2,tower.levels-3];\nconst departure=ascentMode?[tower.levels-2,tower.levels-1]:[1,0];\nconst start=primary(ascentMode?0:tower.levels-1);\nconst apply=(dir,jump=false,activate=false)=>{\n if(device===\"pad\"){\n   const buttons=Array.from({length:16},()=>({pressed:false}));\n   buttons[0].pressed=jump;buttons[2].pressed=activate;\n   control.gamepad({connected:true,axes:[dir,0],buttons});\n }else{\n   control.key(\"KeyA\",dir<0);control.key(\"KeyD\",dir>0);\n   control.key(\"Space\",jump);control.key(\"KeyE\",activate);\n }\n};\nlet frames=0;\nfunction tick(index=0){\n clock+=dt*1000;\n updateLiftMotion(clock);\n updatePlayer(index,dt);\n frames++;\n}\nresetPlayer(0,-.075);resetPlayer(1,.075);\napply(0);tick(0);tick(1);\nconst spawnOk=players.every(p=>p.grounded&&p.currentCell===start);\nlet failure=null,reached=0,doors=0;\nfunction walk(target){\n const angle=target.sector*sectorWidth();\n for(let i=0;i<Math.ceil(4/dt);i++){\n  const error=angleDelta(angle,player.angle),v=player.parkour.horizontalVelocity||0;\n  const signal=error-v*(player.grounded?.025:.10);\n  const command=Math.abs(signal)<.035?0:Math.sign(signal);\n  apply(command,ascentMode&&i*dt<.65);\n  tick();\n  if(resets)break;\n  if(player.finished&&player.currentCell===target&&won===1){reached++;return true;}\n  if(player.grounded&&player.currentCell===target&&Math.abs(angleDelta(angle,player.angle))<.10&&Math.abs(player.parkour.horizontalVelocity)<.45){\n    apply(0);tick();reached++;return true;\n  }\n }\n failure={step:\"walk\",target:{level:target.level,sector:target.sector},at:player.currentCell?.level,sector:player.currentCell?.sector,y:player.y,angle:player.angle,vy:player.vy,grounded:player.grounded,resets};\n return false;\n}\nfunction door(target){\n for(let i=0;i<100&&player.doorCooldown>0;i++){apply(0);tick();}\n apply(0,false,true);tick();apply(0);\n if(doorTransit[0]?.destination!==target){failure={step:\"door-order\",level:player.currentCell?.level,target:target.level};return false;}\n for(let i=0;i<Math.ceil(2/dt);i++){\n   tick();\n   if(!doorTransit[0]&&player.currentCell===target&&player.grounded){doors++;return true;}\n }\n failure={step:\"door-arrival\",target:target.level};return false;\n}\nif(!spawnOk)failure={step:\"spawn\"};\nif(!failure)for(const level of approach){if(!walk(primary(level)))break;}\nif(!failure)door(secondary(branch[0]));\nif(!failure)for(const node of branch.slice(1)){if(!walk(secondary(node)))break;}\nif(!failure)door(primary(branch.at(-1).level));\nif(!failure)for(const level of departure){if(!walk(primary(level)))break;}\n({spawnOk,reached,doors,won,resets,frames,failure});"
].join("\n");

test("Tower full alternate route: both pilots spawn on support, both doors work and ordinary input reaches the exit",()=>{
 for(let seed=0;seed<8;seed++)for(const ascentMode of [false,true])for(const dt of [1/60,.034])for(const device of ["keys","pad"]){
   const context=vm.createContext({window:{},seed,ascentMode,dt,device});
   vm.runInContext(coreSource,context);
   const r=vm.runInContext(towerJourneyFixture,context);
   const scenario=JSON.stringify({seed,ascentMode,dt,device,result:r});
   assert.equal(r.failure,null,scenario);assert.equal(r.spawnOk,true,scenario);
   assert.equal(r.reached,45,scenario);assert.equal(r.doors,2,scenario);
   assert.equal(r.won,1,scenario);assert.equal(r.resets,0,scenario);
 }
});

test("Tower ice and ice lifts retain momentum after release, while dry surfaces and air use their own traction",()=>{
  const traction=new Function(towerSection("    function towerTraction(","    function updatePlayer(")+";return towerTraction")();
  const context=vm.createContext({window:{}});
  vm.runInContext(coreSource,context);
  const horizontal=context.window.BCMCrewCore.motion.horizontal;
  const ice=traction({surface:"ice"},true,2.2),lift=traction({surface:"lift",liftHazard:"ice"},true,2.2);
  const dry=traction({surface:"platform"},true,2.2),air=traction({surface:"ice"},false,2.2);
  assert.equal(ice.decelGround,lift.decelGround);
  assert.equal(air.run,dry.run);
  for(const dt of [1/30,1/60]){
    let v=0;
    for(let i=0;i<Math.round(.5/dt);i++)v=horizontal(v,1,dt,true,ice);
    assert.ok(v>2.2,"ice permits a controlled glide");
    const initial=v;
    let dryV=v,liftV=v;
    for(let i=0;i<Math.round(.25/dt);i++){
      v=horizontal(v,0,dt,true,ice);dryV=horizontal(dryV,0,dt,true,dry);liftV=horizontal(liftV,0,dt,true,lift);
    }
    assert.ok(v>initial*.6,"ice keeps momentum when input is released");
    assert.equal(liftV,v);assert.equal(dryV,0);
    for(let i=0;i<Math.round(.5/dt);i++)v=horizontal(v,-1,dt,true,ice);
    assert.ok(v<0,"opposite input reverses the glide");
  }
  assert.match(towerSource,/motion\.horizontal\(p\.parkour\.horizontalVelocity \|\| 0, turn, dt, p\.grounded, traction\)/);
});

test("Tower planetary fauna has distinct flight cadence, silhouette and contact response",()=>{
 const {towerFauna,towerFaunaHeight}=new Function(towerSection("    function towerFauna(","    function buildBirds(")+";return {towerFauna,towerFaunaHeight}")();
 const ids=["first","pearce","ioki","fable","opus"],profiles=ids.map(towerFauna);
 assert.equal(new Set(profiles.map(p=>p.name)).size,5);
 assert.equal(new Set(profiles.map(p=>p.frequency)).size,5);
 for(const p of profiles){
   assert.ok(p.count<=38&&p.reach<=.44&&p.pass>=8000);
   assert.equal(towerFaunaHeight({baseY:10,phase:0,fauna:p},0),10);
   assert.ok(Math.abs(towerFaunaHeight({baseY:10,phase:0,fauna:p},Math.PI/(2*p.frequency))-10-p.bob)<1e-8);
 }
 assert.deepEqual(towerFauna("unknown"),towerFauna("first"));
 assert.ok(towerFauna("opus").knock>towerFauna("first").knock);
 assert.ok(towerFauna("ioki").span<towerFauna("pearce").span);
});

test("Tower lift GLB textures are tracked once and included in GPU eviction",()=>{
  const src=readFileSync(new URL("../mini-sim/tower/assets/js/tower.js",import.meta.url),"utf8");
  const block=src.slice(src.indexOf("    function collectLiftTextures("),src.indexOf("    function cachedTowerTexture("));
  const liftTextures=new Set(),towerCanvasTextures=new Map(),assetTexture={cache:new Map()};
  const {collectLiftTextures,evictTowerTextures}=new Function("liftTextures","towerCanvasTextures","assetTexture",block+";return {collectLiftTextures,evictTowerTextures}")(liftTextures,towerCanvasTextures,assetTexture);
  const tex=()=>({isTexture:true,disposed:0,dispose(){this.disposed++;}}),a=tex(),b=tex(),crew=tex();
  // Tower owns the texture requestCrewTexture made for it; hiding frees the body and every cut part, and keeps the pictures.
  const parts={bodyTexture:tex(),shinTextures:[tex(),tex()],arms:[{texture:tex()},null]};
  crew.userData={bcmLegParts:parts};
  assetTexture.cache.set("crew|cutout",crew);
  collectLiftTextures({traverse(fn){fn({isMesh:true,material:[{map:a,normalMap:b},{map:a}]});}});
  assert.equal(liftTextures.size,2);
  evictTowerTextures();assert.equal(a.disposed,1);assert.equal(b.disposed,1);
  for(const t of [crew,parts.bodyTexture,...parts.shinTextures,parts.arms[0].texture])assert.equal(t.disposed,1);
  assert.equal(crew.userData.bcmLegParts,parts,"the cut parts stay for the return");
});

test("first descent gives one jet on solid ground, never on hazards, in the air or on a retry", () => {
  const award = Function("tower","mode","ascentMode","status",
    towerSection("    function awardFirstLanding(", "    function updateHud(") + "return awardFirstLanding;"
  )({levels:46}, "single", false, {});
  const p = {currentCell:{level:45}, grounded:true, jetCharges:0};
  award(p);
  p.grounded = false;
  p.currentCell = {level:44};
  award(p);
  p.grounded = true;
  for (const hazard of [{surface:"lava"},{surface:"hot"},{liftHazard:"lava"},{object:"fire"},{object:"dangerbox"}]) {
    p.currentCell = {level:44,...hazard};
    award(p);
  }
  assert.equal(p.jetCharges,0);
  p.currentCell = {level:44};
  award(p);
  assert.equal(p.jetCharges,1);
  assert.deepEqual(p.firstLanding,{depth:1,charges:1});
  p.jetCharges = 0;
  award(p);
  assert.equal(p.jetCharges,0);
});
