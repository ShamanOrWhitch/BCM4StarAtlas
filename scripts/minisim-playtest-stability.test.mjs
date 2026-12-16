import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { Script } from "node:vm";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [warp, mini, php, tower, towerPhp, ring, crew] = await Promise.all([
  read("mini-sim/assets/js/deep-space-warp.js"),
  read("mini-sim/assets/js/mini-sim.js"),
  read("mini-sim/bcm-mini-sim.php"),
  read("mini-sim/tower/assets/js/tower.js"),
  read("mini-sim/tower/bcm-tower.php"),
  read("mini-sim/assets/js/ring-platformer.js"),
  read("mini-sim/assets/js/crew-core.js")
]);

test("Hydrogen mission counter counts each unique shard once", () => {
  const start = mini.indexOf("function recordHydrogenShard(detail) {");
  const end = mini.indexOf("\n  window.BCMWorldMissionAPI =", start);
  assert.ok(start >= 0 && end > start, "authoritative mission recorder exists");
  const recorderSource = mini.slice(start, end);
  const events = [];
  const sandbox = {
    worldMission: {
      hydrogenUnlocked: true, medusaUnlocked: false, hydrogenCount: 0,
      hydrogenCollected: false, hydrogenCollectedIds: {}
    },
    window: { dispatchEvent: (event) => events.push(event) },
    CustomEvent: class { constructor(type, options = {}) { this.type = type; this.detail = options.detail || {}; } },
    interfaceLanguage: "en",
    labyrinthSeed: 909,
    updateHydrogenMissionLabel: () => {},
    showOperatorDialog: () => {}
  };
  const record = new Script(recorderSource + "\nrecordHydrogenShard;").runInNewContext(sandbox);
  const shard = (crystalId, x) => ({
    crystalId, asteroidSeed: 909, cell: { x, y: 1, z: 0 }, type: "asteroid-crystal"
  });
  record(shard("909:0,1,0", 0));
  assert.equal(sandbox.worldMission.hydrogenCount, 1);
  record(shard("909:0,1,0", 0));
  assert.equal(sandbox.worldMission.hydrogenCount, 1, "duplicate IDs must not increment Hydrogen");
  record(shard("909:1,1,0", 1));
  record(shard("909:2,1,0", 2));
  assert.equal(sandbox.worldMission.hydrogenCount, 3);
  assert.equal(sandbox.worldMission.hydrogenCollected, true);
  assert.equal(sandbox.worldMission.medusaUnlocked, true);
  assert.ok(events.some((event) => event.type === "bcm:mission:medusa-unlocked"));
});

test("Ring route-crystal state is independent from flight pickups and HUD reads mission count", () => {
  assert.match(ring, /const routeCrystals = \(maze\.crystals \|\| \[\]\)\.filter\(\(crystal\) => crystal && crystal\.cell\)\.map/);
  assert.match(ring, /taken: !!routeMission\.hydrogenCollectedIds\?\.\[id\]/);
  assert.match(ring, /objectiveNode, routeCrystals/);
  assert.match(ring, /\(path\.routeCrystals \|\| \[\]\)\.length \|\| !path\.hydrogenMesh/);
  const start = ring.indexOf("function collectRouteCrystal(player)");
  const end = ring.indexOf("function collectAt(player)", start);
  assert.ok(start >= 0 && end > start);
  const node={x:1,y:2,z:3,large:false}, cell={x:1,y:2,z:3};
  const crystal={id:"91:1,2,3",cell,taken:false}, other={id:"91:2,2,3",cell:{x:2,y:2,z:3},taken:false};
  const path={current:node,routeCrystals:[crystal,other],hydrogenPickupX:5,hydrogenMesh:{visible:true}};
  const mission={hydrogenUnlocked:false,hydrogenCount:1}, events=[], hud=[];
  const window={BCMWorldMission:mission,BCMDialogue:{language:"en"},dispatchEvent(event){events.push(event);mission.hydrogenCount++}};
  const fn=new Function("worldState","window","maze","CustomEvent","publishAsteroidChart","updateHud","faceAsteroidRoute",ring.slice(start,end)+"return collectRouteCrystal")({cellPath:path},window,{seed:91},class{constructor(type,options){this.type=type;this.detail=options.detail}},()=>{},s=>hud.push(s),()=>{});
  const player={ringCurrent:node,worldX:5};
  assert.equal(fn(player),false);assert.equal(crystal.taken,false);
  mission.hydrogenUnlocked=true;player.worldX=8;assert.equal(fn(player),false);
  player.worldX=5;assert.equal(fn(player),true);assert.equal(crystal.taken,true);assert.equal(other.taken,false);
  assert.equal(path.hydrogenMesh.visible,false);assert.equal(events.length,1);
  assert.equal(events[0].detail.crystalId,crystal.id);assert.equal(events[0].detail.type,"asteroid-crystal");
  assert.equal(mission.hydrogenCount,2);assert.match(hud[0],/HYDROGEN 2\/3/);
  assert.equal(fn(player),false);assert.equal(events.length,1);
  mission.hydrogenCount=3;player.ringCurrent={...other.cell,large:false};assert.equal(fn(player),false);assert.equal(other.taken,false);
});

test("Ring jump is not a floor transition; E/R and gamepad LB have separate actions", () => {
  const a=crew.indexOf("function createCrewControls(options)"),b=crew.indexOf("/* Ledge grab",a);
  assert.ok(a>=0&&b>a);
  const create=new Function("const PAD_TRIGGER=.5;const controlHintKind=()=> 'pointer';"+crew.slice(a,b)+"return createCrewControls")();
  for(const [index,jump,door,floor] of [[0,"Space","KeyE","KeyR"],[0,"KeyW","KeyE","KeyR"],[1,"KeyP","KeyO","KeyI"]]){
    const c=create({playerIndex:index});
    c.key(jump,true,false);let i=c.intent();assert.equal(i.jumpEdge,true);assert.equal(i.floor,false);assert.equal(i.activate,false);
    c.key(door,true,false);i=c.intent();assert.equal(i.activate,true);assert.equal(i.floor,false);
    c.key(floor,true,false);i=c.intent();assert.equal(i.floor,true);assert.equal(i.activate,false);
    c.key(floor,true,true);assert.equal(c.intent().floor,false);
    c.clear();
    const pad={connected:true,axes:[0,0],buttons:Array.from({length:16},()=>({pressed:false,value:0}))};
    pad.buttons[0].pressed=true;c.gamepad(pad);i=c.intent();assert.equal(i.jumpEdge,true);assert.equal(i.floor,false);
    pad.buttons[4].pressed=true;c.gamepad(pad);i=c.intent();assert.equal(i.floor,true);assert.equal(i.jumpEdge,false);
    c.gamepad(pad);assert.equal(c.intent().floor,false);
    pad.buttons[4].pressed=false;c.gamepad(pad);pad.buttons[4].pressed=true;c.gamepad(pad);assert.equal(c.intent().floor,true);
    c.clear();c.touch("floor",true);i=c.intent();assert.equal(i.floor,true);assert.equal(i.jumpEdge,false);
    // Match the Ring's actual extra action binding: F/H is melee, Q/K is fire.
    const combat=create({playerIndex:index,extraActions:{melee:{keys:[index===0?"KeyF":"KeyH"],buttons:[7],touch:["melee"],output:"meleeEdge"}}});
    combat.key(index===0?"KeyF":"KeyH",true,false);i=combat.intent();assert.equal(i.meleeEdge,true);assert.equal(i.fire,false);
    combat.key(index===0?"KeyF":"KeyH",false,false);combat.key(index===0?"KeyQ":"KeyK",true,false);i=combat.intent();assert.equal(i.fire,true);assert.equal(i.meleeEdge,false);
    combat.key(index===0?"KeyQ":"KeyK",false,false);assert.equal(combat.intent().fire,false);
  }
  assert.match(ring,/BCMCrewCore\.createCrewControls\(\{/);
  assert.match(ring,/if\s*\(action === "floor"\)/);
  assert.match(ring,/const preferred=route==="yp"\|\|route==="yn"\?route:\(player\.ringFloorDirection\|\|"yp"\)/);
  assert.match(ring,/if\(playerInput\.floor&&beforeActionNode===player\.ringCurrent\)triggerAction\(player\.index,"floor"\)/);
  assert.match(ring,/data-ring-action="floor"/);
  assert.doesNotMatch(ring,/const verticalDirection = input\.down \? "yn" : "yp"/);
  assert.match(ring,/Space \/ W only jumps/);
});

test("Room 2 central return opening is passable without making side walls noclip", () => {
  assert.match(mini, /const centralFrontOpening = !!frontPoint &&[\s\S]{0,160}Math\.abs\(frontPoint\.x\) <= room\.xEdge - 0\.15[\s\S]{0,100}Math\.abs\(frontPoint\.y\) <= room\.yEdge - 0\.05/);
  assert.match(mini, /if \(pointOnCap\(frontPoint, room\) && !centralFrontOpening\)/);
  assert.match(mini, /const throughCentralReturn = crossingT >= 0 && crossingT <= 1 &&[\s\S]{0,150}Math\.abs\(crossingX\) <= 5\.85 && Math\.abs\(crossingY\) <= 3\.45/);
  assert.match(mini, /if \(crossedFront && inCorridorMouth && !centralFrontOpening\)/);
  assert.match(mini, /function pointOnSideWall\(point, room\)/);
});

test("Warp keeps 24 seeded layers and the owner-approved 4x to 24x speed curve in 42s", () => {
  const start=warp.indexOf("function warpNormalizedTime("),end=warp.indexOf("// ---------------------------------------------------------------------\n    // WARP SPACE",start);
  assert.ok(start>=0&&end>start);
  const api=new Function("const WARP_DURATION=42;\n"+warp.slice(start,end)+"\nreturn {buildWarpCourse,warpSpeedMultiplier,warpCourseProgress,warpPilotSpeed,warpObstacleProgress};")();
  assert.equal(api.warpSpeedMultiplier(0),4);
  assert.equal(api.warpSpeedMultiplier(42),24);
  assert.equal(api.warpCourseProgress(0),0);assert.equal(api.warpCourseProgress(42),1);
  assert.equal(api.warpObstacleProgress(0),0);assert.equal(api.warpObstacleProgress(42),1);
  let prev=0;
  for(let i=0;i<=420;i++){
    const t=i/10,value=api.warpSpeedMultiplier(t);
    assert.ok(value>=prev&&value>=4&&value<=24);
    assert.ok(Math.abs(value-4*Math.pow(6,Math.pow(t/42,.6)))<1e-9);
    for(const section of [.5,1,2]){
      const cruise=api.warpPilotSpeed(t,false,section),boost=api.warpPilotSpeed(t,true,section);
      assert.ok(cruise>=4&&cruise<=24&&boost>=cruise&&boost<=30);
    }
    prev=value;
  }
  const fingerprints=new Set();
  for(let seed=1;seed<=32;seed++){
    let n=seed;const rng=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296);
    const layers=api.buildWarpCourse(rng);assert.equal(layers.length,24);
    assert.equal(layers.filter(q=>["boost","launcher"].includes(q.type)).length,6);
    assert.ok(layers.every((q,i)=>q.at>=2.9&&q.at<=39.1&&(!i||q.at>layers[i-1].at)));
    fingerprints.add(JSON.stringify(layers));
  }
  assert.equal(fingerprints.size,32);
  assert.match(warp,/const WARP_DURATION = 42/);
  assert.match(warp,/state\.tubeTravel \+= dt \* speed \* 1\.48/);
  assert.match(warp,/const speed = warpPilotSpeed\(state\.elapsed, boosted,/);
});

test("Tower Panda dialogue describes real controls and the descent objective", () => {
  assert.match(mini, /Башня: A\/D — движение по площадке; W\/S — смещение; Space — прыжок; E — действие; R — новый спуск/);
  assert.match(mini, /Цель — добраться до низа/);
  assert.match(mini, /Tower: A\/D move around the platform; W\/S shift; Space jumps; E acts; R starts a new descent/);
  assert.match(mini, /Tower: left stick moves\/shifts; A jumps; X acts; Y starts a new descent/);
  assert.match(tower, /ПОРА СПУСТИТЬСЯ ВНИЗ/);
  assert.match(tower, /ОСТОРОЖНО: ПАДЕНИЕ НА 5 ПРОЛЁТОВ — ВОЗВРАТ В НАЧАЛО/);
});

test("Hidden Tower does not steal Ring's R floor action", () => {
  const a=tower.indexOf("function towerInputSuppressed()"),b=tower.indexOf('window.addEventListener("blur"',a);
  assert.ok(a>=0&&b>a);
  const listeners={}, blocked=new Set(), cleared=[], keys=[];
  const root={hidden:false,closest:()=>null};
  const document={getElementById:id=>blocked.has(id)?{}:null};
  new Function("root","document","window","clearControls","controls","let planetHandoffStarted=false,gameStarted=true,mode='single';"+tower.slice(a,b))(root,document,{addEventListener:(name,fn)=>listeners[name]=fn},i=>cleared.push(i),[{key:(...args)=>{keys.push(args);return true}}]);
  for(const id of ["bcm-ring-platformer","bcm-ring-transition","bcm-hull-dive"]){
    blocked.add(id);let prevented=0;const event={code:"KeyR",repeat:false,preventDefault:()=>prevented++};
    listeners.keydown(event);listeners.keyup(event);assert.equal(keys.length,0);assert.equal(prevented,0);assert.deepEqual(cleared.splice(0),[0,1,0,1]);blocked.delete(id);
  }
  root.hidden=true;listeners.keydown({code:"KeyR"});assert.equal(keys.length,0);root.hidden=false;
  let prevented=0;const event={code:"KeyR",repeat:false,preventDefault:()=>prevented++};
  listeners.keydown(event);listeners.keyup(event);assert.deepEqual(keys,[["KeyR",true,false],["KeyR",false,false]]);assert.equal(prevented,2);
  assert.match(tower,/restart:\s*\{ keys: playerIndex === 0 \? \["KeyR"\]/);
});

test("Mini-Sim and Tower version sources agree across PHP and UI", () => {
  const miniVersion=php.match(/Version:\s*(\d+\.\d+\.\d+)/)?.[1];
  const towerVersion=towerPhp.match(/define\('BCM_TOWER_VERSION', '(\d+\.\d+\.\d+)'\)/)?.[1];
  assert.ok(miniVersion&&towerVersion);
  assert.ok(php.includes("define('BCM_MINI_SIM_VERSION', '"+miniVersion+"')"));
  assert.ok(php.includes("SPACE LABYRINTH — "+miniVersion));
  assert.ok(mini.includes("КОСМИЧЕСКИЙ ЛАБИРИНТ — "+miniVersion));
  assert.ok(mini.includes("SPACE LABYRINTH — "+miniVersion));
  assert.ok(mini.includes('config.version || "'+miniVersion+'"'));
  assert.match(towerPhp, /'version' => BCM_TOWER_VERSION/);
  assert.match(towerPhp, /BCM TOWER — v<\?php echo esc_html\(BCM_TOWER_VERSION\); \?>/);
  assert.match(php, /'towerVersion' => defined\('BCM_TOWER_VERSION'\) \? BCM_TOWER_VERSION : null/);
  const versionLine=tower.match(/const TOWER_VERSION = [^;]+;/)?.[0];assert.ok(versionLine);
  const resolve=(CONFIG,window)=>new Function("CONFIG","window",versionLine+"return TOWER_VERSION")(CONFIG,window);
  assert.equal(resolve({version:towerVersion},{}),towerVersion);
  assert.equal(resolve({},{BCMMiniSimConfig:{towerVersion}}),towerVersion);
  assert.match(tower,/root\.dataset\.bcmTowerVersion = TOWER_VERSION/);
});

test("Dec09 station texture loader bounds desktop/mobile and closes late owned bitmaps", async () => {
 const start=mini.indexOf("  const ownedTextureBitmaps = new WeakSet();");
 const end=mini.indexOf("  function textured(",start);
 assert.ok(start>=0&&end>start);
 const source=mini.slice(start,end);
 const img={naturalWidth:2048,naturalHeight:1024};
 const document={createElement:()=>({getContext:()=>({drawImage(){}})})};
 const load=(mobile,window,released=false)=>new Script(source+"\n({makeTextureSource,acceptTextureSource,retiredTextureMaterials})").runInNewContext({window,document,isMobileTextureMode:()=>mobile,miniSimReleased:released});
 for(const [mobile,window,cap] of [[false,{},1024],[true,{},640],[false,{createImageBitmap:()=>Promise.reject(Error("decode"))},1024]]){
  const api=load(mobile,window);
  const out=await new Promise(resolve=>api.makeTextureSource(img,resolve));
  assert.equal(out.width,cap);assert.equal(out.height,cap/2);
 }
 const bitmap={closed:0,close(){this.closed++;}};
 const api=load(false,{createImageBitmap:(_img,opts)=>{assert.equal(opts.imageOrientation,"flipY");return Promise.resolve(bitmap);}});
 const decoded=await new Promise(resolve=>api.makeTextureSource(img,resolve));
 const material={};api.retiredTextureMaterials.add(material);
 assert.equal(api.acceptTextureSource(material,decoded),false);
 assert.equal(api.acceptTextureSource(material,decoded),false);
 assert.equal(bitmap.closed,1);
 const small={naturalWidth:256,naturalHeight:128};
 assert.equal(await new Promise(resolve=>api.makeTextureSource(small,resolve)),small);
 const course=mini.slice(mini.indexOf("function buildRoom0Labyrinth("),mini.indexOf("const parentNode = race.parent;"));
 assert.match(course,/releaseRoom0Racers\(\);[\s\S]*disposeFlightVisual\(race\.group\)/);
});


test("Dec09 Mini-Sim exact asset paths fail closed and unique aliases are order-independent",()=>{
 const a=mini.indexOf("  const byName = Object.create(null);"),b=mini.indexOf("  function parseLabyrinthSeed(",a);
 assert.ok(a>=0&&b>a);
 const assets=[{name:"mesh/ships/alpha/flight.glb",url:"/alpha"},{name:"mesh/ships/beta/flight.glb",url:"/beta"},{name:"wall1.png",url:"/root-wall"},{name:"other/wall1.png",url:"/other-wall"},{name:"music/only.mp3",url:"/only"},{name:"legacy\\folder\\one.png",url:"/one"}];
 for(const list of [assets,[...assets].reverse()]){
  const lookup=new Script(mini.slice(a,b)+"\nassetUrl").runInNewContext({assets:list});
  for(const [name,expected] of [["mesh/ships/missing/flight.glb",""],["flight.glb",""],["mesh/ships/BETA/flight.glb","/beta"],["wall1.png","/root-wall"],["only.mp3","/only"],["./legacy/folder/one.png","/one"],["missing/only.mp3",""],["absent.png",""]]) assert.equal(lookup(name),expected,name);
 }
});


test("Dec09 backside doors use real hysteresis and reverse without snapping",()=>{
 const a=mini.indexOf("  function updateBacksideDoors("),z=mini.indexOf("  function updateBacksideCamouflage(",a);
 assert.ok(a>=0&&z>a);
 const ship={position:{x:13,y:0,z:0}},panel={doorEligible:true,normalAxis:"x",normalSign:1,tangentA:"y",tangentB:"z",halfA:3,halfB:3,base:{x:0,y:0,z:0},doorState:"OPEN",doorProgress:1,doorStyle:"slide"};
 const fn=Function("ship","backside","applyBacksideDoorPose",mini.slice(a,z)+";return updateBacksideDoors")(ship,{panels:[panel]},()=>{});
 fn(.1,0);assert.equal(panel.doorState,"OPEN");assert.equal(panel.doorProgress,1);
 ship.position.x=15;fn(.1,0);assert.equal(panel.doorState,"CLOSING");const partial=panel.doorProgress;
 ship.position.x=11;fn(.02,0);assert.equal(panel.doorState,"OPENING");assert.ok(panel.doorProgress>partial&&panel.doorProgress<1);assert.equal(panel.doorStyle,"slide");
 ship.position.y=10;fn(.1,0);assert.equal(panel.doorState,"CLOSING");
});
test("Dec09 station gate reverses on approach and stays open while approaching",()=>{
 const a=mini.indexOf("  function updateDoorUnit("),z=mini.indexOf("  function updateDoor(dt)",a);
 assert.ok(a>=0&&z>a);
 let distance=7;
 const unit={mesh:{position:{distanceTo:()=>distance,clone:()=>({sub(){return this},length:()=>distance,normalize(){return this}})}},state:"CLOSING",style:"wipe",progress:.5,speed:1,away:3};
 const THREE={Vector3:class{applyQuaternion(){return this}dot(){return 1}}};
 const fn=Function("THREE","ship","returnDoor","applyDoorUnit","setStatus",mini.slice(a,z)+";return updateDoorUnit")(THREE,{position:{z:0},quaternion:{}},{},()=>{},()=>{});
 fn(unit,.1,"door");assert.equal(unit.state,"OPENING");assert.equal(unit.progress,.6);assert.equal(unit.style,"wipe");
 fn(unit,1,"door");assert.equal(unit.state,"OPEN");
 fn(unit,5,"door");assert.equal(unit.state,"OPEN");
 distance=9;fn(unit,4,"door");assert.equal(unit.state,"CLOSED");
});
