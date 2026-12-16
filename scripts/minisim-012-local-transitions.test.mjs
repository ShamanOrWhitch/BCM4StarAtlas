import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("Mini-Sim and Tower versions stay synchronized", async () => {
  const miniPhp = await read("mini-sim/bcm-mini-sim.php");
  const miniJs = await read("mini-sim/assets/js/mini-sim.js");
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  const towerJs = await read("mini-sim/tower/assets/js/tower.js");
  const miniVersion = miniPhp.match(/Version:\s+([0-9.]+)/)?.[1];
  assert.ok(miniVersion, "Mini-Sim PHP header exposes a version");
  assert.ok(miniPhp.includes(`BCM_MINI_SIM_VERSION', '${miniVersion}'`));
  assert.ok(miniJs.includes(`SPACE LABYRINTH — ${miniVersion}`));
  const towerVersion = towerPhp.match(/BCM_TOWER_VERSION', '([0-9.]+)'/)?.[1];
  assert.ok(towerVersion, "Tower PHP exposes a version");
  assert.match(miniPhp, /'towerVersion' => defined\('BCM_TOWER_VERSION'\) \? BCM_TOWER_VERSION : null/);
  assert.match(towerPhp, /'version' => BCM_TOWER_VERSION/);
  const resolveVersion = towerJs.match(/const TOWER_VERSION = ([^;]+);/)?.[1];
  assert.ok(resolveVersion, "Tower JS exposes the runtime version resolver");
  const runtimeVersion = new Function("CONFIG", "window", `return (${resolveVersion})`);
  assert.equal(runtimeVersion({ version: towerVersion }, {}), towerVersion);
  assert.equal(runtimeVersion({}, { BCMMiniSimConfig: { towerVersion } }), towerVersion);
  assert.match(towerJs, /function makeSpaceExit\(cell\)/);
  // The live exit must be a landed physical endpoint, not falling below the map.
  assert.match(towerJs, /const reachedExit = p\.grounded && p\.currentCell\?\.object==="landing"\s*&& p\.currentCell\.level === \(ascentMode \? tower\.levels-1 : 0\)/);
  assert.doesNotMatch(towerJs, /p\.y > topY \+ 4\.2/);
});

test("First Planet 0.12.4 faces the crew outward, rides the bike forward, and keeps the world light", async () => {
  const scene = await read("mini-sim/first-planet/src/game/island/scene.ts");
  const bake = await read("mini-sim/first-planet/src/game/island/bake.ts");
  const terrain = await read("mini-sim/first-planet/src/game/island/terrain.ts");
  const world = await read("mini-sim/first-planet/src/game/world.ts");
  const sim = await read("mini-sim/first-planet/src/game/island/sim.ts");
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  assert.match(scene, /renderer\.shadowMap\.enabled = false/);
  assert.match(scene, /lighthouse\.glb/);
  assert.match(scene, /МАЯК · ПОДЪЁМ/);
  assert.match(bake, /export function aimNose/);
  assert.match(terrain, /sera: \{ x: -5\.7, z: 17, yaw: Math\.PI \/ 2/);
  assert.match(terrain, /bulb: \{ x: 4\.6, z: 9\.4, yaw: Math\.PI/);
  assert.match(sim, /маяк · подъём в Tower/);
  assert.match(world, /renderer\.shadowMap\.enabled = false/);
  assert.match(world, /RACE_SHIP_FORMS/); // race ships have running and rest forms
  assert.match(world, /form\.length/); // race length per ship, from RACE_SHIP_FORMS
  assert.match(world, /barrier_redwhite\.glb/);
  assert.match(towerPhp, /propBase/);
  assert.match(towerPhp, /meshLibraryBase/);
});

test("one persistent local session derives independent deterministic location seeds", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const seed = await read("mini-sim/first-planet/src/game/seed.ts");
  assert.match(mini, /function deriveLocalLocationSeed\(baseSeed, label\)/);
  const seedFactory = mini.slice(mini.indexOf("function makeLabyrinthSeed()"), mini.indexOf("const labyrinthSeed = makeLabyrinthSeed()"));
  assert.ok(seedFactory.indexOf("fromReturn") < seedFactory.indexOf("fromUrl"), "the saved session seed outranks the URL seed on a return");
  assert.match(mini, /localOnly: true/);
  assert.match(mini, /spaceLabyrinth: labyrinthSeed/);
  assert.match(mini, /warp: deriveLocalLocationSeed\(labyrinthSeed, "warp"\)/);
  assert.match(mini, /asteroid: deriveLocalLocationSeed\(labyrinthSeed, "asteroid"\)/);
  assert.match(mini, /ring: deriveLocalLocationSeed\(labyrinthSeed, "ring"\)/);
  assert.match(mini, /firstPlanet: deriveLocalLocationSeed\(labyrinthSeed, "first-planet"\)/);
  assert.match(mini, /shoalRace: deriveLocalLocationSeed\(labyrinthSeed, "first-planet\|shoal-race"\)/);
  assert.match(seed, /export function deriveLocationSeed\(sessionSeed: number, locationId: string\)/);
  assert.match(seed, /export function createSeededRandom\(seed: number, salt = "", draws = 0\)/);
  assert.match(seed, /export function seededShuffle/);
  const warp = await read("mini-sim/assets/js/deep-space-warp.js");
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  assert.match(warp, /const warpRun = Number\(runCounters\.warp \|\| 0\) \+ 1/);
  assert.match(warp, /const warpBaseSeed = Number\.isSafeInteger\(Number\(locationSeeds\.warp\)\)/);
  assert.match(warp, /localSession\.activeSeeds\.warp = warpRunSeed/);
  assert.match(location, /const asteroidRun = Number\(runCounters\.asteroid \|\| 0\) \+ 1/);
  assert.match(location, /const asteroidBaseSeed = Number\.isSafeInteger\(Number\(locationSeeds\.asteroid\)\)/);
  assert.match(location, /localSession\.activeSeeds\.asteroid = seed/);
});

test("Tower returns through the original same-seed layout from bottom to top", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  assert.match(tower, /window\.BCMTowerAPI\.beginAscent = \(options = \{\}\) =>/);
  assert.match(tower, /const wantedSeed = Number\(options\.seed \?\? window\.BCMWorldMission\?\.towerSeed \?\? seed\)/);
  assert.match(tower, /ascentMode = true/);
  assert.match(tower, /buildTower\(wantedSeed >>> 0\)/);
  assert.match(tower, /const startLevel = ascentMode \? 0 : tower\.levels - 1/);
  assert.match(tower, /const topSector = ascentMode \? tower\.path\[tower\.path\.length - 1\] : tower\.path\[0\]/);
  assert.match(tower, /const reachedExit = p\.grounded && p\.currentCell\?\.object==="landing"\s*&& p\.currentCell\.level === \(ascentMode \? tower\.levels-1 : 0\)/);
  assert.match(tower, /ВОСХОЖДЕНИЕ · ТОТ ЖЕ SEED/);
  assert.match(tower, /window\.BCMWorldMission\.towerSeed = seed/);
  assert.match(tower, /window\.BCMMiniSimSession\.locationSeeds\.tower = seed/);
  assert.match(tower, /function getSessionTowerSeed\(\)/);
  assert.match(tower, /const candidate = Number\(window\.BCMWorldMission\?\.towerSeed \?\?/);
  assert.match(tower, /buildTower\(getSessionTowerSeed\(\)\)/);
  assert.match(tower, /function startNewTower\(\) \{\s*if \(!gameStarted\) return;\s*if \(planetHandoffFailed && !ascentMode\) \{\s*planetHandoffFailed = false;\s*planetHandoffStarted = false;\s*beginFirstPlanetHandoff\(\);\s*return;\s*\}\s*resetPlanetPreload\(\);\s*ascentMode = false/);
});

test("Tower reverse ONICSS transition reuses the existing landing clip and has a seek fallback", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const loader = await read("mini-sim/first-planet/loader.js");
  assert.match(tower, /function beginReverseSpaceLabyrinthReturn\(\)/);
  // 0.15.6: the clip is the landed planet's own (planet-landing.js); onicss.mp4 stays the default.
  assert.match(tower, /const url = departure \|\| landingClip\(\);/); // 24.11.2026: only the ascent plays the landing film
  assert.match(tower, /CONFIG\.planetTransition \|\| ""/);
  // Chromium cannot play a negative playbackRate. Exercise the actual
  // decoded-frame reverse driver rather than pinning the removed implementation.
  const a=tower.indexOf("function playDecodedReverseClip(");
  const b=tower.indexOf("function beginReverseSpaceLabyrinthReturn()",a);
  assert.ok(a>=0&&b>a);
  const reverse=tower.slice(a,b);
  const returnPath=tower.slice(b,tower.indexOf("function currentPlanetDetail(",b));
  assert.match(returnPath,/playDecodedReverseClip\(transitionVideo, showClip, finish\)/);
  assert.match(returnPath,/const play = departure \? playForward : playReverse/);
  assert.match(returnPath,/transitionVideo\.onerror = finish/);
  assert.match(returnPath,/if \(!fallbackStarted && !finish\.done\) finish\(\); \}, 15000\)/);
  const run=(stalled=false)=>{
    let now=0,readyAt=0,position=0,paused=0,finishCount=0;
    const seeks=[],shown=[],frames=[];
    const video={
      duration:3,playbackRate:0,pause(){paused++},
      get seeking(){return stalled||now<readyAt},
      get readyState(){return this.seeking?1:2},
      get currentTime(){return position},
      set currentTime(value){
        assert.ok(seeks.length===0||!this.seeking,"must not overwrite an outstanding seek");
        seeks.push({value,at:now});position=value;readyAt=now+120;
      }
    };
    const finish=()=>{finishCount++;finish.done=true};finish.done=false;
    const play=new Function("performance","requestAnimationFrame",reverse+"return playDecodedReverseClip")({now:()=>now},fn=>frames.push(fn));
    play(video,()=>{assert.equal(video.seeking,false);assert.ok(video.readyState>=2);shown.push({value:position,at:now})},finish);
    while(frames.length&&now<42000){now+=20;frames.shift()(now)}
    assert.equal(paused,1);assert.equal(video.playbackRate,1);
    assert.equal(finishCount,1);assert.equal(frames.length,0);
    if(stalled){assert.equal(seeks.length,1);assert.equal(shown.length,0);assert.ok(now<=40000);return}
    assert.ok(shown.length>=4,"multiple actual decoded frames");
    assert.equal(shown[0].value,2.96);assert.equal(shown.at(-1).value,0);
    assert.equal(shown.length,seeks.length);
    for(let i=1;i<shown.length;i++){
      assert.ok(shown[i].value<shown[i-1].value,"strictly reversed");
      assert.ok(shown[i-1].value-shown[i].value<=.75000001,"bounded stride");
      assert.ok(seeks[i].at-shown[i-1].at>=80,"previous decoded frame was displayed");
    }
    assert.ok(now-shown.at(-1).at>=80,"last decoded frame displayed before returning");
  };
  run();run(true);
  assert.match(tower, /bcm:tower:space-return/);
  assert.match(loader, /bcm:tower:space-return/);
  assert.match(loader, /window\.location\.reload\(\)/);
});

test("First Planet is a seeded local location with a walk-up same-seed Tower gate", async () => {
  const terrain = await read("mini-sim/first-planet/src/game/island/terrain.ts");
  const island = await read("mini-sim/first-planet/src/game/island/sim.ts");
  const scene = await read("mini-sim/first-planet/src/game/island/scene.ts");
  const component = await read("mini-sim/first-planet/src/components/desert-island.tsx");
  const loader = await read("mini-sim/first-planet/loader.js");
  assert.match(terrain, /export const TOWER_GATE =/);
  assert.match(island, /export function createSim\(seed = 0, planet\?: string\)/); // IDEA-021: content and save per planet
  assert.match(island, /const storageKey = \(locationSeed \? SAVE_KEY \+ "-"/);
  assert.match(island, /this\.towerEnter = true/);
  assert.match(island, /E — маяк · подъём в Tower/);
  assert.match(scene, /createSim\(Number\(context\.planetSeed\) >>> 0, planetLook\(context\.planet\)\.id\)/);
  assert.match(scene, /МАЯК · ПОДЪЁМ/);
  assert.match(component, /next\.towerEnter/);
  assert.match(loader, /api\.unmount\(mount\)/);
  assert.match(loader, /towerApi\.beginAscent\(/);
  assert.match(loader, /seed: Number\(detail\.seed/);
});

test("Shoal Race receives its own seed without changing the established track route", async () => {
  const race = await read("mini-sim/first-planet/src/game/sim.ts");
  const track = await read("mini-sim/first-planet/src/game/track.ts");
  const component = await read("mini-sim/first-planet/src/components/shoal-race.tsx");
  const embed = await read("mini-sim/first-planet/src/first-planet-embed.tsx");
  // 19.11.2026 (race modes per planet): createRace(seed, planet, level); the seed still leads.
  assert.match(race, /export function createRace\(seed = 0, planet\?: string, level\?: number, kind\?: RaceKind,course:RaceCourse="classic"\)/);
  assert.match(race, /layoutBoxes\(track, locationSeed\)/);
  assert.match(race, /createSeededRandom\(seed, "shoal-race-boxes"\)/);
  assert.match(track, /export function buildTrack\(seed = 0, planet\?: string, level = 1\)/);
  assert.match(component, /createRace\(raceSeed, planet, undefined, kind,course\)/);
  assert.match(embed, /<ShoalRace seed=\{Number\(context\.raceSeed\) >>> 0\}/);
});

test("FP and Desert Race soundtracks are separate, optional and resume across location switches", async () => {
  const php = await read("mini-sim/tower/bcm-tower.php");
  const loader = await read("mini-sim/first-planet/loader.js");
  const embed = await read("mini-sim/first-planet/src/first-planet-embed.tsx");
  const island = await read("mini-sim/first-planet/src/components/desert-island.tsx");
  const race = await read("mini-sim/first-planet/src/components/shoal-race.tsx");
  assert.ok(php.includes("'firstPlanetAudio' => bcm_tower_pick_asset"));
  assert.ok(php.includes("'desertRaceAudio' => bcm_tower_pick_asset"));
  assert.ok(php.includes("'audioUrl' => bcm_tower_pick_asset"));
  assert.ok(php.includes("'raceAudioUrl' => bcm_tower_pick_asset"));
  assert.ok(php.includes("first-planet/audio/FP.mp3"));
  assert.ok(php.includes("first-planet/audio/desertrace.mp3"));
  assert.ok(loader.includes('audioUrl: config.audioUrl || ""'));
  assert.ok(loader.includes('raceAudioUrl: config.raceAudioUrl || ""'));
  assert.ok(embed.includes("const planetMusicRef = useRef"));
  assert.ok(embed.includes("const raceMusicRef = useRef"));
  assert.ok(embed.includes('audio.preload = "none"'));
  assert.ok(embed.includes("audio.loop = true"));
  assert.ok(embed.includes("const startPlanetMusic = () =>"));
  assert.ok(embed.includes("const startRaceMusic = () =>"));
  assert.ok(embed.includes("raceMusicRef.current?.pause()"));
  assert.ok(embed.includes("planetMusicRef.current?.pause()"));
  assert.ok(embed.includes("const leaveRace = () =>"));
  assert.ok(embed.includes("onStartAudio={startRaceMusic}"));
  assert.ok(race.includes("onStartAudio?.()"));
  assert.ok(island.includes("onStartAudioRef.current()"));
});

test("return snapshot preserves Crew, ship pose, mission, local seeds and internal repair compartments", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const loader = await read("mini-sim/first-planet/loader.js");
  assert.match(mini, /mission\.originShipSnapshot = snapshot/);
  assert.match(mini, /crew: Array\.isArray\(window\.BCMMiniCrewSelection\?\.players\)/);
  assert.match(mini, /hullRepair: \{/);
  assert.match(mini, /window\.BCMHullRepairState\?\.compartments/);
  assert.match(mini, /window\.BCMPrepareMiniSimReturn = \(arrivalShip\) =>/);
  assert.match(mini, /sessionStorage\.setItem\(LOCAL_RETURN_STORAGE_KEY/);
  assert.match(mini, /function restoreShipFromLocalReturn\(\)/);
  assert.match(mini, /function resumeLocalSessionAfterReturn\(\)/);
  assert.match(mini, /currentRepair\.compartments = JSON\.parse/);
  assert.match(mini, /BCMDeepSpaceWarpRestoreReturnSnapshot\(snapshot\.navigation\)/);
  const warp = await read("mini-sim/assets/js/deep-space-warp.js");
  assert.match(warp, /current: compactSector\(state\.nav\?\.current\)/);
  assert.match(warp, /targets: \(state\.nav\?\.targets \|\| \[\]\)\.map\(compactSector\)/);
  assert.match(warp, /window\.BCMDeepSpaceWarpRestoreReturnSnapshot = \(snapshot\) =>/);
  assert.match(warp, /state\.sectorProgressed = !!snapshot\.sectorProgressed/);
  assert.match(warp, /live: !!snapshot\.live && !!adapter && !!current\.raw/);
  assert.match(loader, /window\.BCMPrepareMiniSimReturn\(event\.detail\?\.arrivalShip\)/);
});

test("0.12.4 package workflow builds and includes the First Planet WordPress bundle", async () => {
  const workflow = await read(".github/workflows/minisim-test-package.yml");
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /npm ci/);
  assert.match(workflow, /npm run build:wordpress/);
  assert.match(workflow, /first-planet\/wp-dist\/first-planet\.js/);
  assert.match(workflow, /first-planet\/wp-dist\/first-planet\.css/);
  assert.match(workflow, /Require the committed First Planet bundle/);
});

test("Tower preloads First Planet during the descent and the bundle exports mount", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const loader = await read("mini-sim/first-planet/loader.js");
  const embed = await read("mini-sim/first-planet/src/first-planet-embed.tsx");
  const vite = await read("mini-sim/first-planet/vite.wordpress.config.ts");
  const start = tower.slice(tower.indexOf("function startMode(nextMode)"), tower.indexOf("function showMenu()"));
  assert.match(tower, /function queuePlanetPreload\(\)/);
  assert.match(start, /queuePlanetPreload\(\)/);
  assert.match(tower, /bcm:tower:planet-preload/);
  assert.match(loader, /context\.preload === true/);
  assert.match(loader, /BCMFirstPlanet\.setLive\(mount, true\)/);
  assert.match(embed, /export default api/);
  assert.match(embed, /setLive\(target: HTMLElement, live: boolean\)/);
  assert.match(vite, /external: \[\]/);
  assert.match(vite, /exports: "default"/);
});


test("First Planet has one standalone module folder and Tower only loads it", async () => {
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  const moduleLoader = await read("mini-sim/first-planet/loader.js");
  const meshUrls = await read("mini-sim/first-planet/src/game/mesh-url.ts");
  const vite = await read("mini-sim/first-planet/vite.config.ts");
  assert.match(towerPhp, /BCM_MINI_SIM_URL \. 'first-planet\/loader\.js'/);
  assert.match(towerPhp, /BCM_MINI_SIM_URL \. 'first-planet\/wp-dist\/first-planet\.js/);
  assert.match(towerPhp, /'meshBase' => BCM_MINI_SIM_URL \. 'first-planet\/mesh\//);
  assert.match(towerPhp, /'meshLibraryBase' => BCM_MINI_SIM_URL \. 'first-planet\/mesh\/library\//);
  assert.match(moduleLoader, /function loadBundle\(\)/);
  assert.match(meshUrls, /function libraryUrl\(path: string\)/);
  assert.match(vite, /emitMeshes\(meshRoot\)/);
  await assert.rejects(read("mini-sim/tower/first-planet/loader.js"));
});

test("seed stream resumes at exactly the next draw, independent from unrelated salts", async () => {
  const source=await read("mini-sim/first-planet/src/game/seed.ts");
  const body=source.slice(0,source.indexOf("export function seededPick"))
    .replaceAll("export function","function").replace("sessionSeed: number, locationId: string): number","sessionSeed, locationId)")
    .replace('seed: number, salt = "", draws = 0): () => number','seed, salt = "", draws = 0)');
  const {createSeededRandom,deriveLocationSeed}=Function(body+";return {createSeededRandom,deriveLocationSeed}")();
  for(const seed of [0,1,42,4294967295]){
    const rng=createSeededRandom(seed,"race"),other=createSeededRandom(seed,"decor");
    const values=Array.from({length:40},()=>rng());
    assert.notEqual(deriveLocationSeed(seed,"race"),deriveLocationSeed(seed,"decor"));
    assert.notEqual(values[0],other());
    for(const n of [0,1,9,39])assert.equal(createSeededRandom(seed,"race",n)(),values[n]);
  }
});
test("Tower exit requires landing at the correct end, not falling below the world",async()=>{
  const tower=await read("mini-sim/tower/assets/js/tower.js");
  const expr=tower.match(/const reachedExit = ([\s\S]*?);/);
  assert.ok(expr);const exit=Function("p","ascentMode","tower","return "+expr[1]);
  for(const ascent of [false,true]){
    const level=ascent?9:0;
    assert.equal(exit({grounded:true,currentCell:{object:"landing",level}},ascent,{levels:10}),true);
    assert.equal(exit({grounded:false,currentCell:{object:"landing",level},y:-100},ascent,{levels:10}),false);
    assert.equal(exit({grounded:true,currentCell:{object:"landing",level:ascent?0:9}},ascent,{levels:10}),false);
    assert.equal(exit({grounded:true,currentCell:{object:"platform",level}},ascent,{levels:10}),false);
  }
});
test("return snapshot rejects a different Orbis hull and preserves the actual ship and compartments",async()=>{
  const mini=await read("mini-sim/assets/js/mini-sim.js");
  const start=mini.indexOf("window.BCMPrepareMiniSimReturn ="),end=mini.indexOf("function restoreShipFromLocalReturn",start);
  assert.ok(start>=0&&end>start);
  const hull={id:"opal",file:"opal.glb",name:"Opal"},stored=[];
  const window={BCMMiniCrewSelection:{shipId:"stale",players:[{id:"p1"}]},BCMWorldMission:{originShipSnapshot:{ship:{position:{x:7}}}},BCMMiniSimSession:{locationSeeds:{tower:42}},BCMHullRepairState:{compartments:[{hp:17}]}};
  Function("window","chosenFlight","surfaceFlight","labyrinthSeed","sessionStorage","LOCAL_RETURN_STORAGE_KEY",mini.slice(start,end))(window,hull,{id:"stale",file:"stale.glb"},42,{setItem:(k,v)=>stored.push([k,JSON.parse(v)])},"return");
  assert.equal(window.BCMPrepareMiniSimReturn({id:"other",file:hull.file}),false);
  assert.equal(window.BCMPrepareMiniSimReturn({id:hull.id,file:"wrong.glb"}),false);
  assert.equal(stored.length,0);
  assert.equal(window.BCMPrepareMiniSimReturn(hull),true);assert.equal(stored.length,1);
  const data=stored[0][1];assert.equal(data.crewSelection.shipId,"opal");assert.equal(data.crewSelection.players[0].id,"p1");assert.equal(data.session.locationSeeds.tower,42);assert.equal(data.mission.originShipSnapshot.ship.position.x,7);assert.equal(data.hullRepair.compartments[0].hp,17);
});
