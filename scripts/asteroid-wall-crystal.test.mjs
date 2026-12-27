import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

const [warp, php, standaloneRunner, localQa, gltfLoader, gltfLicense] = await Promise.all([
  read("mini-sim/assets/js/asteroid-maze-location.js"),
  read("mini-sim/bcm-mini-sim.php"),
  read("scripts/minisim-standalone-qa.mjs"),
  read("scripts/minisim-local-qa.mjs"),
  read("mini-sim/assets/js/GLTFLoader.js"),
  read("mini-sim/assets/js/GLTFLoader-LICENSE.txt")
]);

test("Separate Twinsun rock and color crystal parts are exposed as local GLB model assets", () => {
  assert.match(php, /'glb'\s*\)/);
  assert.match(php, /\$extension === 'glb'[\s\S]{0,80}\$type = 'model'/);
  assert.match(php, /'gltfLoaderUrl'\s*=>\s*BCM_MINI_SIM_URL\s*\.\s*'assets\/js\/GLTFLoader\.js/);
  assert.match(gltfLoader, /THREE\.GLTFLoader = GLTFLoader/);
  assert.match(gltfLicense, /Copyright © 2010-2021 three\.js authors/);
  assert.match(gltfLoader, /SPDX-License-Identifier: MIT/);
  assert.ok(warp.includes('const asteroidWallCrystalAssetRoot = "mesh/twinsun_pack01/twinsun_pack01/parts/"'));
  assert.ok(warp.includes('asteroidWallCrystalAssetRoot + "rock_cluster.glb"'));
  assert.ok(warp.includes('const assetName = asteroidWallCrystalAssetRoot + "crystal_" + part + "_" + selectedColor + ".glb"'));
  for (const part of ["main", "side", "small"]) {
    assert.ok(warp.includes('getPart("' + part + '")'), "loads a separate " + part + " crystal");
  }
  for (const color of ["cyan", "violet", "amber", "green"]) {
    assert.ok(warp.includes('"' + color + '"') || warp.includes("'" + color + "'"), "supports " + color + " crystals");
  }
});

test("wall crystal placement uses an independent seeded stream and existing vertical side panels only", () => {
  const start = warp.indexOf("function attachAsteroidWallCrystals()");
  const end = warp.indexOf("attachAsteroidWallCrystals();", start);
  assert.ok(start >= 0 && end > start, "wall crystal placement helper exists");
  const source = warp.slice(start, end);
  assert.ok(source.includes('randomFrom(hashSeed(String(seed) + "|wall-crystal-layout"))'), "wall decorations use a separate deterministic seed");
  assert.doesNotMatch(source, /\brng\s*\(/, "decoration must not consume the maze RNG stream");
  assert.match(source, /walls\.forEach\(/);
  assert.doesNotMatch(source, /cell\.y !== 1/, "vertical wall panels may be decorated at any maze height");
  assert.match(source, /wall\.sy <= Math\.min\(wall\.sx, wall\.sz\)/, "floor and ceiling panels are excluded");
  assert.match(source, /endpoint\(cell, maze\.startCell\)/);
  assert.match(source, /endpoint\(cell, maze\.exitCell\)/);
  assert.match(source, /group\.add\(decorationGroup\)/);
  assert.match(source, /wall\.sy <= Math\.min\(wall\.sx, wall\.sz\)/);
  assert.doesNotMatch(source, /walls\.(?:push|splice|pop|sort)\(/, "the collision wall array is read-only");
  assert.doesNotMatch(source, /maze\.walls\s*=|maze\.satellites\s*=/);
  assert.match(source, /wallThickness \* 0\.5 - 0\.08/, "model base is embedded into the wall face");
  assert.match(source, /template\.clone\(true\)/);
  assert.match(source, /model\.quaternion\.copy\(placement\.quaternion\)/);
  assert.match(source, /const tangent = up\.clone\(\)\.cross\(inward\)\.normalize\(\)/);
  assert.match(source, /makeBasis\(tangent, up, inward\)/, "new pack local +Z growth axis points out from the wall");
  assert.match(source, /model\.scale\.setScalar\(placement\.scale\)/);
  assert.match(source, /const placementCount = Math\.min\(12, candidates\.length\)/);
  assert.match(source, /routePriority: onRoute \? 0 : 1/);
  assert.match(source, /const scale = 0\.60 \+ placementRng\(\) \* 0\.07/);
  assert.match(source, /model\.userData\.bcmWallScale = placement\.scale/);
  assert.match(source, /const paletteOffset = Math\.floor\(placementRng\(\) \* asteroidWallCrystalColors\.length\)/);
  assert.match(source, /asteroidWallCrystalColors\[\(index \+ paletteOffset\) % asteroidWallCrystalColors\.length\]/, "four deposits cycle through all four colours");
  assert.match(source, /state\.maze !== maze/, "late loader callbacks cannot attach to a disposed maze");
});

test("GLTFLoader is lazy and its template is cached without disposing shared geometry", () => {
  assert.match(warp, /function ensureAsteroidGltfLoader\(THREE\)/);
  assert.match(warp, /if \(THREE && THREE\.GLTFLoader\) return Promise\.resolve/);
  assert.match(warp, /document\.createElement\("script"\)/);
  assert.match(warp, /function loadAsteroidWallCrystalTemplate\(THREE, color\)/);
  assert.match(warp, /function loadAsteroidWallRockTemplate\(THREE\)/);
  assert.match(warp, /asteroidWallCrystalTemplatePromises/);
  assert.match(warp, /asteroidWallCrystalPartPromises/);
  assert.match(warp, /const deposit = new THREE.Group\(\)/);
  assert.match(warp, /\[rock, main, side, small\]\.forEach/);
  assert.match(warp, /const crystalGlow = \{/);
  assert.match(warp, /copy\.emissiveIntensity = 0\.42/);
  const disposeStart = warp.indexOf("function disposeMaze()");
  const disposeEnd = warp.indexOf("function nextWarpDestinationLabel()", disposeStart);
  const dispose = warp.slice(disposeStart, disposeEnd);
  assert.match(dispose, /maze\.group\.parent\.remove\(maze\.group\)/);
  assert.doesNotMatch(dispose, /wallCrystalGroup[\s\S]{0,200}geometry\.dispose/);
  assert.match(php, /wp_enqueue_script\('bcm-warp-bridge'[\s\S]*?warp-bridge\.js/);
  assert.match(php, /wp_enqueue_script\('bcm-asteroid-maze-location'[\s\S]*?asteroid-maze-location\.js/);
  assert.match(php, /'bcm-asteroid-maze-location'[,)]/);
});

test("standalone QA serves the GLB and exercises the actual asteroid scene with Chromium", () => {
  assert.match(standaloneRunner, /"\.glb"/);
  assert.match(standaloneRunner, /"\.glb": "model\/gltf-binary"/);
  assert.match(standaloneRunner, /extension === "glb" \? "model"/);
  assert.match(standaloneRunner, /gltfLoaderUrl:/);
  assert.match(localQa, /"\.glb":"model\/gltf-binary"/);
  assert.match(localQa, /BCMDeepSpaceWarpEnterAsteroid/);
  assert.match(localQa, /asteroid-wall-crystal-decorations/);
  assert.match(localQa, /ten to twelve GLB mineral deposits load on asteroid wall panels/);
  assert.match(localQa, /all four authored crystal colours appear in the expanded deposit set/);
  assert.match(localQa, /every crystal deposit uses the larger readable planetary-mineral scale/);
  assert.match(localQa, /07-asteroid-wall-crystal-closeup\.png/);
  assert.match(localQa, /inspection camera can render a mounted crystal without moving the ship/);
});


test("BUG-075: same temporary rubble edge and HP in flight and Ring; two hits reopen both directions", async()=>{
  const ring=await read("mini-sim/assets/js/ring-platformer.js");
  const same=warp.slice(warp.indexOf("    function rockPlugBetween("),warp.indexOf("    function publishAsteroidChart("));
  const damage=warp.slice(warp.indexOf("    function damageRockPlug("),warp.indexOf('    window.addEventListener("bcm:ship-shot"'));
  const chart=warp.slice(warp.indexOf("    function publishAsteroidChart("),warp.indexOf("    function enterAsteroidMaze("));
  const state={},window={},notices=[];
  const made=Function("state","window","mazeShotTell","hashSeed","spawnRockPlugDebris",same+chart+damage+";return {rockPlugBetween,damageRockPlug,publishAsteroidChart}")(state,window,(_m,t)=>notices.push(t),()=>0,()=>{});
  const a={x:1,y:1,z:1},b={x:2,y:1,z:1},other={x:1,y:2,z:1};
  let removed=0;
  const plug={a,b,hp:2,broken:false,rocks:[{}],holder:{position:{clone:()=>({})},parent:{remove(){removed++}}}};
  const maze=state.maze={active:true,seed:7,cells:[],rockPlugs:[plug]};
  made.publishAsteroidChart(maze);assert.equal(window.BCMAsteroidChart.rockPlugs[0].hp,2);
  assert.equal(made.rockPlugBetween(maze,a,b),plug);assert.equal(made.rockPlugBetween(maze,b,a),plug);
  assert.equal(made.rockPlugBetween(maze,a,other),null);
  assert.equal(made.damageRockPlug(maze,plug),true);assert.equal(window.BCMAsteroidChart.rockPlugs[0].hp,1);
  assert.equal(made.rockPlugBetween(maze,a,b),plug);
  assert.equal(made.damageRockPlug(maze,plug),true);assert.equal(removed,1);assert.equal(maze.rockPlugsBroken,1);
  assert.equal(made.rockPlugBetween(maze,b,a),null);assert.equal(window.BCMAsteroidChart.rockPlugs.length,0);
  assert.equal(made.damageRockPlug(maze,plug),false);
  const enter=ring.slice(ring.indexOf("      function enterRingCell("),ring.indexOf("      const oldBackground"));
  const player={ringCurrent:a,worldX:430,vx:4},path={current:a,homeX:420,half:9};
  const world={cellPath:path,spawnX:-49};
  const enterCell=Function("maze","window","updateHud","faceAsteroidRoute","applyRingCellLook",enter+";return enterRingCell")({rockPlugBetween:()=>plug},{},()=>{},()=>{},()=>{});
  assert.equal(enterCell(world,b,"left",player),null);assert.equal(player.ringCurrent,a);assert.equal(path.current,a);
  assert.equal(player.vx,0);assert.equal(player.worldX,428.45);
  assert.match(ring,/if \(!Number\.isFinite\(x\)\) return;/);
  // Test the current Ring targeting path against a real shared rubble edge.
  const beamSource=ring.slice(ring.indexOf("      function ringBeamRubbleTarget("),ring.indexOf("      function renderCrewBeamShot("));
  const getTarget=Function("maze",beamSource+";return ringBeamRubbleTarget;")({rockPlugBetween:(from,to)=>made.rockPlugBetween(maze,from,to)});
  const facingPath={homeX:420,half:9,heading:"xp",opposite:{xp:"xn",xn:"xp",yp:"yn",yn:"yp"},neighbor:(node,dir)=>node===a&&dir==="xp"?b:node===b&&dir==="xn"?a:null};
  plug.broken=false;plug.hp=2;
  assert.equal(getTarget(facingPath,a,{worldX:425,facing:1},8).plug,plug);
  assert.equal(getTarget(facingPath,b,{worldX:415,facing:-1},8).plug,plug);
  assert.equal(getTarget(facingPath,a,{worldX:425,facing:-1},8),null);
  plug.broken=true;
  assert.equal(getTarget(facingPath,a,{worldX:425,facing:1},8),null);
  assert.match(ring,/maze\.damageRockPlug\?\.\(plug\.plug\)/);
  assert.match(ring,/rightNeighbor && !maze\.rockPlugBetween/);
});


test("Dec09 wall decode shares bounded image and never mutates a retired maze",()=>{
 const start=warp.indexOf("    function boundedWallImage("),end=warp.indexOf("    function asteroidWallAssetPool(",start);
 assert.ok(start>=0&&end>start);
 const helper=warp.slice(start,end);
 const a=warp.indexOf("          const texture = loader.load(asset.url, (loadedTexture) => {"),b=warp.indexOf("          texture.generateMipmaps = false;",a);
 assert.ok(a>=0&&b>a);
 const handler=warp.slice(a,b);
 function fixture(live){
  const image={naturalWidth:2048,naturalHeight:1024},loaded={image,needsUpdate:false},copy={image:null},maze={active:live},state={maze:live?maze:null};
  const document={createElement:()=>({getContext:()=>({drawImage(){}})})};
  const build=Function("maze","state","document","loaded","copy",helper+`
const wallVariantsByAsset=[[]],wallTextureCopiesByAsset=[[copy]],wallTextures=[loaded],wallMaterials=[],fallbackTexture={image:{}},wallVariantTextures=[],asset={url:"a"},index=0;
let success,failure;
const loader={load(_url,on,_,off){success=on;failure=off;return loaded;}};
`+handler+`
return {success,failure,wallTextures,fallbackTexture};`);
  const result=build(maze,state,document,loaded,copy);
  result.success(loaded);const first=copy.image;result.failure();
  return {first,loaded,changed:result.wallTextures[0]===result.fallbackTexture};
 }
 const dead=fixture(false);assert.equal(dead.first,null);assert.equal(dead.changed,false);assert.equal(dead.loaded.image,null);
 const active=fixture(true);assert.equal(active.first.width,512);assert.equal(active.first.height,256);assert.equal(active.changed,true);
});

test("a ship teleported past a heap stays where it was put, and flying into it is still blocked",async()=>{
 const vec=(x,y,z)=>({x,y,z,set(a,b,c){this.x=a;this.y=b;this.z=c;},copy(v){this.set(v.x,v.y,v.z);}});
 const sweep=warp.slice(warp.indexOf("    function rayBox("),warp.indexOf("    function mazeShotTell("));
 const from=warp.indexOf("      // A teleport is not a flight"),step=warp.slice(from,warp.indexOf("      (maze.rockPlugs || []).forEach((plug) => {",from));
 const frame=new Function("maze","ship","pos","radius",sweep+step+"maze.lastPosition.copy(pos);");
 const plug={box:{x:0,y:0,z:0,sx:1.6,sy:8,sz:8},hp:2,broken:false};
 const maze={rockPlugs:[plug],lastPosition:vec(9,0,0)},ship={position:vec(9,0,0),velocity:{x:0,y:0,z:0},teleports:1};
 frame(maze,ship,ship.position,.7);
 ship.position.set(-3,0,0);ship.teleports++;
 frame(maze,ship,ship.position,.7);
 assert.equal(ship.position.x,-3,"the heap threw the ship to its far side");
 ship.position.set(5,0,0);frame(maze,ship,ship.position,.7);
 assert.ok(Math.abs(ship.position.x+1.515)<1e-6,"flight goes through the heap");
 assert.match(await read("mini-sim/assets/js/mini-sim.js"),/ship\.teleports = \(ship\.teleports \|\| 0\) \+ 1;/);
});

test("intact rubble sweeps whole ship movement in both directions and breaks cleanly",()=>{
 const code=warp.slice(warp.indexOf("    function rayBox("),warp.indexOf("    function mazeShotTell("));
 const {sweepRockPlugs}=new Function(code+";return {sweepRockPlugs}")();
 const plug={box:{x:0,y:0,z:0,sx:1.6,sy:8,sz:8},hp:2,broken:false};
 const maze={rockPlugs:[plug]};
 for(const side of [-1,1]){
   const hit=sweepRockPlugs(maze,{x:side*8,y:0,z:0},{x:-side*8,y:0,z:0},.7);
   assert.equal(hit.plug,plug);assert.equal(hit.axis,"x");assert.ok(Math.abs(hit.x-side*1.515)<1e-6);
 }
 assert.equal(sweepRockPlugs(maze,{x:-8,y:6,z:0},{x:8,y:6,z:0},.7),null);
 assert.equal(sweepRockPlugs(maze,{x:1.5,y:0,z:0},{x:4,y:0,z:0},.7),null);
 plug.broken=true;
 assert.equal(sweepRockPlugs(maze,{x:-8,y:0,z:0},{x:8,y:0,z:0},.7),null);
});


function checkPlugOcclusion(src) {
 const ray=src.slice(src.indexOf("    function rayBox("),src.indexOf("    // Continuous collision against the inflated rubble volume."));
 const shot=src.slice(src.indexOf("    function onMazeShot("),src.indexOf("    function damageRockPlug("));
 const plug={box:{x:10.03,y:0,z:0,sx:2,sy:2,sz:2}};
 const maze={active:true,walls:[{x:10,y:0,z:0,sx:2,sy:2,sz:2}],rockPlugs:[plug]};
 let hits=0;const fire=new Function("state","damageRockPlug",ray+shot+";return onMazeShot")({maze},()=>hits++);
 const event={detail:{from:{x:0,y:0,z:0},dir:{x:1,y:0,z:0}}};
 fire(event);const blocked=hits===0;
 maze.walls=[];fire(event);
 return [blocked,hits===1];
}
test("Solid maze panels occlude rubble even at nearly coincident ray intersections",()=>{assert.deepEqual(checkPlugOcclusion(warp),[true,true]);});

test("only software asteroid panels use matte lighting and single-sample texture filtering",()=>{
  const source=warp.slice(warp.indexOf("    function softwareWalls("),warp.indexOf("    function enterAsteroidMaze("));
  const {softwareWalls,panelMaterial}=Function(source+";return {softwareWalls,panelMaterial}")();
  const T={MeshLambertMaterial:class Lambert {constructor(p){Object.assign(this,p);}},
    MeshStandardMaterial:class Standard {constructor(p){Object.assign(this,p);}}};
  for(const [driver,soft] of [["SwiftShader",true],["llvmpipe",true],["Microsoft Basic Render Driver",true],["Radeon",false],["",false]]){
    const renderer={getContext:()=>({getExtension:()=>driver?{UNMASKED_RENDERER_WEBGL:1}:null,getParameter:()=>driver})};
    assert.equal(softwareWalls(renderer),soft);
    const map={anisotropy:4,rotation:Math.PI/2};
    const material=panelMaterial(T,map,soft);
    assert.ok(material instanceof (soft?T.MeshLambertMaterial:T.MeshStandardMaterial));
    assert.equal(material.map,map);
    assert.equal(map.anisotropy,soft?1:4);
    assert.equal(map.rotation,Math.PI/2);
    assert.equal(material.emissive,0x07121a);
    if(!soft)assert.equal(material.metalness,.24);
  }
  assert.equal(softwareWalls({getContext(){throw Error("lost")}}),false);
});
