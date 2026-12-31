import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {checkWarpCourse} from "./warp-course-contract.mjs";
// 0.16.x: the Ring runtime moved out of deep-space-warp.js into ring-platformer.js (Dr Arena); read both.

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");

test("First-person flight exposes Hull Interior with touch, U and edge-triggered R3", async () => {
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const hull = await read("mini-sim/assets/js/hull-dive.js");
  assert.match(warp, /hullEnterButton\.textContent = "РАЗРЕЗ КОРАБЛЯ · U \/ R3"/);
  assert.match(warp, /hullEnterButton\.addEventListener\("click", \(\) => openHullInterior\(\)\)/);
  assert.match(warp, /function openHullInterior\(\)/);
  const interior = warp.slice(warp.indexOf("function openHullInterior()"), warp.indexOf("window.BCMDeepSpaceWarpPoll"));
  assert.match(interior, /state\.hullOpen = true/);
  assert.doesNotMatch(interior, /engine\.pauseForWarp\(true\)/);
  assert.match(interior, /BCMHullHelmState/);
  assert.match(interior, /whoever is standing at the helm keeps flying it/);
  assert.doesNotMatch(interior, /ship\.position\.copy\(maze\.beacon\.position\)/);
  assert.match(mini, /window\.BCMDeepSpaceWarpPoll\(\{ dt, running, paused: externalPause, root \}\)/);
  assert.match(warp, /const wasDown = hullEntryPadWasDown\.get\(pad\.index\) \|\| false/);
  assert.match(hull, /data-hull-exit/);
  assert.match(hull, /say\("НАЗАД В ПОЛЁТ · U \/ R3", "BACK TO FLIGHT · U \/ R3"\)/);
});

test("Flight starts in Room 1 and does not teleport into the asteroid", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const begin = mini.slice(mini.indexOf("function beginFlight()"), mini.indexOf("const byName = Object.create(null)"));
  assert.doesNotMatch(begin, /BCMDeepSpaceWarpEnterAsteroid\s*\(/);
  assert.match(mini, /ship\.position = new THREE\.Vector3\(0, 0, 2\)/);
  const miniPhp = await read("mini-sim/bcm-mini-sim.php");
  const miniVersion = miniPhp.match(/Version:\s+([0-9.]+)/)?.[1];
  assert.ok(miniVersion, "Mini-Sim plugin header exposes its version");
  assert.ok(mini.includes(`КОСМИЧЕСКИЙ ЛАБИРИНТ — ${miniVersion}`), "in-game label matches the plugin version");
});

test("Asteroid walls are resolved from the prepared asterwall asset family", async () => {
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  assert.match(location, /function asteroidWallAssetPool\(\)/);
  assert.match(location, /asterwall/);
  assert.ok(location.includes("asterwall[^.]*"), "include every asterwall filename suffix");
  assert.match(location, /const chosenWallAssets = availableWallAssets;/);
  assert.ok(location.includes('const wallAssetOrderRng = randomFrom(hashSeed(String(seed) + "|wall-assets"));'));
  assert.ok(location.includes("Math.floor(wallAssetOrderRng() * (i + 1))"));
  assert.doesNotMatch(location, /availableWallAssets\.slice\(0, 4\)/);
  assert.match(location, /wallMesh\.name = "asteroid-maze-wall-panels-" \+ key\.replace\(":", "-"\)/);
  assert.match(location, /wallMaterials\[index\]\.map = fallbackTexture/);
  assert.match(location, /for \(const texture of new Set\(\[\.\.\.\(maze\.textures \|\| \[maze\.texture\]\), \.\.\.\(maze\.wallVariantTextures \|\| \[\]\)\]\)\)/);
});

test("Room 0 uses speed level 3 temporarily and restores its previous setting", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  assert.match(mini, /1: \{ thrust: 8\.5, maxSpeed: 18 \}/);
  assert.match(mini, /2: \{ thrust: 13\.5, maxSpeed: 31 \}/);
  assert.match(mini, /3: \{ thrust: 18, maxSpeed: 45 \}/);
  assert.match(mini, /function beginRoom0Speed\(\)/);
  assert.match(mini, /setSpeedMode\(3\)/);
  assert.match(mini, /ROOM 0 · SPEED 3/);
  assert.match(mini, /function restoreRoom0Speed\(\)/);
  const returnPath = mini.slice(mini.indexOf("function returnFromSlipstream"), mini.indexOf("function isInsideCorridor"));
  assert.match(returnPath, /restoreRoom0Speed\(\)/);
  const home = mini.slice(mini.indexOf("function returnToStart"), mini.indexOf("function resetCurrentRoom"));
  assert.match(home, /restoreRoom0Speed\(\)/);
});

test("Tower seed generation is gentler; keyboard/touch slow down without slowing gamepad", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  // Geometry, not a historical random-expression spelling, is the contract.
  const section=(a,b)=>tower.slice(tower.indexOf(a),tower.indexOf(b,tower.indexOf(a)+a.length));
  const generate=new Function("CONFIG",section("  function mulberry32(","  function configAssets(")+
    section("  function generateTower(","  function boot(")+";return generateTower")({});
  for(let seed=0;seed<128;seed++){
    const t=generate(seed);
    for(let i=1;i<t.path.length;i++){const d=(t.path[i]-t.path[i-1]+t.sectors)%t.sectors;assert.ok(Math.min(d,t.sectors-d)<=2);}
    assert.equal(t.servicePath.length,t.levels-4);
  }
  assert.match(tower, /temperament < 0\.28 \? 0\.87 : 0\.78/);
  assert.match(tower, /const sideCount = 1 \+ Math\.floor\(rand\(\) \* 2\)/);
  assert.match(tower, /objectRoll < 0\.22/);
  // 24.11.2026 (owner: "чувствительность в Tower на gamepad зашкаливает"): the pad is analog and softer.
  assert.match(tower, /const manualInputScale = c\.gamepad \? 0\.78 : 0\.84/);
  assert.match(tower, /const count = 38;/);
  assert.match(tower, /const platformWidth = 3\.23;/);
  assert.match(tower, /const footContactReach = 0\.32;/);
  assert.match(tower, /let width = platformWidth;/);
  assert.match(tower, /let depth = 1\.9;/);
  assert.match(tower, /const angularReach = Math\.atan2\(platformHalfWidth \+ footContactReach, Math\.max\(1, surfaceRadius\)\)/);
  const contact=new Function(section("  function angleDelta(","  // Crew background cutout")+
    section("    function landingContact(","    function findLanding(")+";return landingContact")();
  const platform={y:0,priorY:0,cell:{},angle:0,priorAngle:0,radial:10,priorRadial:10,angularReach:.2};
  const pose=radial=>({angle:0,radial});
  assert.equal(contact([platform],1.72,-.28,false,null,{from:pose(10.87),to:pose(10.87)}),platform);
  assert.equal(contact([platform],1.72,-.28,false,null,{from:pose(10.89),to:pose(10.89)}),null);
  assert.match(tower, /function makeJetFlameTexture\(color\)/);
  assert.match(tower, /function makeBoostCrateLidTexture\(boostType\)/);
  assert.match(tower, /for \(let level = 4; level < levels - 4; level \+= 5\)/);
  assert.match(tower, /boostTypes = \[\"jet\", \"shield\", \"spring\"\]/);
  assert.match(tower, /function triggerDoubleJump\(player(?:, powered = false)?\)/);
  assert.match(tower, /JET · \+2 ПРЫЖКА С ОГНЁМ В ВОЗДУХЕ/);
  assert.match(tower, /playerJetEffects\[index\]/);
  assert.match(tower, /controls\[i\]\.gamepad\(assignedPads\[i\] \|\| null\)/);
  assert.match(tower, /controls\[mousePlayer\]\?\.analog/);
  assert.match(tower, /motion\.horizontal\(p\.parkour\.horizontalVelocity/);
  assert.match(tower, /motion\.fall\(p\.parkour/);
  assert.match(tower, /\/ 11, -1, 1\)/);
});

test("Warp Tube speed multiplier climbs from 4x to 24x with shared scene and soundtrack state", async () => {
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  assert.match(warp, /const WARP_DURATION = 42/);
  assert.match(warp, /function warpSpeedMultiplier\(elapsed\)/);
  assert.match(warp, /const t = Math\.pow\(warpNormalizedTime\(elapsed\), 0\.60\)/);
  checkWarpCourse(warp);
  assert.match(warp, /return \(warpSpeedMultiplier\(elapsed\) - 4\) \/ 20/);
  assert.match(warp, /function warpCourseProgress\(elapsed\)/);
  assert.match(warp, /function warpObstacleProgress\(elapsed\)/);
  assert.match(warp, /state\.tubeTravel \+= dt \* speed \* 1\.48/);
  assert.match(warp, /state\.tubeShimmerTime = Number\(state\.tubeShimmerTime \|\| 0\) \+ dt \* Math\.min\(12, speed\)/);
  assert.match(warp, /state\.layers = buildWarpCourse\(randomFrom\(warpRunSeed\)\)/);
  assert.match(warp, /function buildWarpCourse\(rng\)/);
  assert.match(warp, /const warpRun = Number\(runCounters\.warp \|\| 0\) \+ 1/);
  assert.match(warp, /const warpBaseSeed = Number\.isSafeInteger\(Number\(locationSeeds\.warp\)\)/);
  assert.match(warp, /const warpRunSeed = hashSeed\(warpBaseSeed \+/);
  assert.match(warp, /localSession\.activeSeeds\.warp = warpRunSeed/);
  assert.match(warp, /const speed = warpPilotSpeed\(state\.elapsed, boosted,/);
  assert.match(warp, /Math\.max\(4, Math\.min\(24,/);
  assert.match(warp, /warpLayerGeometry\(layer,state\.elapsed\)/);
  // checkWarpCourse above validates the actual moving sweeper at contact.
  assert.match(location, /const runtime = engine\.getRuntime\(\)/);
  assert.match(location, /if \(engine\.setSpeedMode\) engine\.setSpeedMode\(2\)/);
});

test("Hull Dive exclusively owns key input and handles X across keyboard layouts", async () => {
  const hull = await read("mini-sim/assets/js/hull-dive.js");
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  assert.match(hull, /KeyX: "x"/);
  assert.match(hull, /down && !event\.repeat/);
  assert.match(hull, /event\.stopImmediatePropagation\(\)/);
  assert.match(mini, /document\.getElementById\("bcm-hull-dive"\)/);
  assert.match(mini, /Hull Dive owns keyboard input while its overlay is open/);
  assert.match(mini, /pointerLocked/);
  assert.match(mini, /two-handed control/);
});

test("Hull Dive uses crew-core Crew cut-outs and supplies working pilot, weapon, ammunition and repair stations", async () => {
  const hull = await read("mini-sim/assets/js/hull-dive.js");
  assert.match(hull, /window\.BCMMiniCrewSelection\?\.players/);
  assert.match(hull, /function makeCrewTexture\(THREE, crew\)/);
  assert.match(hull, /function makeFallbackChibiTexture\(THREE, suitColor, accentColor\)/);
  // Cutout moved to crew-core.js (owner directive, WORK LOCK #116).
  const crewCore = await read("mini-sim/assets/js/crew-core.js");
  assert.match(hull, /window\.BCMCrewCore\.loadCrewTexture\(THREE, crew\)/);
  assert.match(crewCore, /bcm-tower-crew-cutouts-v8/);
  assert.match(crewCore, /function officialCrewCutoutUrl\(url\)/);
  assert.match(hull, /new THREE\.Sprite\(new THREE\.SpriteMaterial/);
  assert.match(hull, /data-hull-control="shoot"/);
  assert.match(hull, /data-hull-control="reload"/);
  assert.match(hull, /data-hull-control="helm"/);
  assert.doesNotMatch(hull, /document\.exitPointerLock && document\.pointerLockElement/);
  const miniControlSource = await read("mini-sim/assets/js/mini-sim.js");
  assert.match(miniControlSource, /window\.BCMiniSimAPI\.requestFlightPointerLock =/);
  assert.match(miniControlSource, /window\.BCMiniSimAPI\.releaseFlightPointerLock =/);
  assert.match(hull, /releaseFlightPointerLock/);
  assert.match(hull, /requestFlightPointerLock/);
  assert.match(hull, /pilotMode = true/);
  assert.match(hull, /KeyX: "x"/);
  assert.match(hull, /down && !event\.repeat/);
  assert.match(hull, /\"KeyX\"/);
  assert.match(hull, /event\.stopImmediatePropagation\(\)/);
  assert.match(hull, /let helmTogglePending = false/);
  assert.match(hull, /let helmOwner = 0/);
  assert.match(hull, /const toggleRequester = inputs\.findIndex/);
  assert.match(hull, /index === helmOwner && atHelm/);
  assert.match(hull, /const activeHelmInput = helmOwner >= 0/);
  assert.match(hull, /helmToggleRequestedBy = helmOwner >= 0 \? helmOwner : -1/);
  assert.match(hull, /window\.addEventListener\(\"blur\", clearHeldKeys\)/);
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  assert.match(mini, /document\.getElementById\(\"bcm-hull-dive\"\)/);
  assert.match(hull, /enginePower = Math\.max\(0, Math\.min\(1, enginePower \+ input\.dy \* dt \* 0\.7\)\)/);
  assert.match(hull, /function makeHullSideTexture\(THREE, english = false\)/);
  // 30.11.2026: the wall captions are gone; the posts are the hold kit's pictures (hold-kits.js).
  assert.match(hull, /window\.BCMHoldKits/);
  assert.match(hull, /function fireWeapon\(player\)/);
  assert.match(hull, /const maxAmmo = 6/);
  assert.match(hull, /reloadProgress\[index\] >= 1\.05/);
  assert.match(crewCore, /window\.caches\.open\("bcm-tower-crew-cutouts-v8"\)/);
  assert.match(hull, /function readAssignedGamepads\((padIndex=null)?\)/);
  assert.match(hull, /function readGamepad\(gp\)/);
  assert.match(hull, /navigator\.getGamepads/);
  assert.match(hull, /shoot: !!\(keys\.space \|\| pad\.shoot\)/);
  assert.match(hull, /shoot: !!\(keys\.enter \|\| pad\.shoot\)/);
  assert.match(hull, /reload: !!\(keys\.r \|\| pad\.reload\)/);
  assert.match(hull, /repair: !!\(keys\.period \|\| pad\.repair\)/);
  assert.match(hull, /pump: !!\(keys\.shift \|\| pad\.pump\)/);
  assert.match(hull, /submergedRooms/);
  // 30.11.2026 (IDEA-045): the old centre-seam drill is gone; repair works at the part the crew stands at.
  // BUG-071: keep the reachable selected plate for the duration of F/A; scripts/hold-repair-state.test.mjs.
  const repair = hull.match(/const mending = \[\];[\s\S]*?(?=      \/\/ Pointer emergency work)/)?.[0];
  assert.ok(repair, "missing crew repair loop");
  assert.match(repair, /if \(!inputs\[index\]\.repair \|\| index === helmOwner \|\| postOf\(index\) \|\| !D\) \{ repairTargets\[index\] = null; return; \}/);
  assert.match(repair, /let target = repairTargets\[index\] && D\.part\(repairTargets\[index\]\)/);
  assert.match(repair, /if \(!D\.canReach\(target, player\.x, player\.y\)\) \{\s*target = D\.partAt\(player\.x, player\.y\);\s*if \(target && globalThis\.BCMHoldSide\?\.ok\?\.\(target\)===false\) target = null;\s*repairTargets\[index\] = target\?\.id \|\| null;/);
  assert.match(repair, /D\.repair\(target\.id, dt\*\(toolboxNear/);
  assert.match(repair, /if \(worked\.has\(target\.id\)\) return;/);
  assert.match(hull, /Object\.assign\(input,\{dx:0,dy:0,pump:false,shoot:false,reload:false,repair:false,helm:false\}\)/);
  assert.match(hull, /target && player && !player\.recovering && !player\.survival\?\.read\(\)\?\.incapacitated/);
  assert.match(hull, /let pilotMode = true/);
  assert.match(hull, /texture\.flipY = true/);
  assert.doesNotMatch(hull, /createImageBitmap\(cached\)/);
  assert.match(crewCore, /texture\.flipY = true/);
  assert.doesNotMatch(crewCore, /createImageBitmap/);
  assert.match(hull, /window\.BCMHullRepairState/);
  assert.match(hull, /repairState\.triggerExternalImpact =/);
  assert.match(hull, /repairState\.patchExternalHole =/);
  // 30.11.2026 (IDEA-045): E puts the fire out through the ship core (fire is the ship's own state now).
  assert.match(hull, /D\.douse\(room, dt\)/);
  assert.match(hull, /smokeParticles\.forEach/);
  // 30.11.2026: the hold can be closed from outside too (scripts/hold-closes.test.mjs).
  assert.match(hull, /BCMHullDive = \{ open: open, close: close,/);
});


test("Crew facing follows the Tower convention and 3D wall materials use each cell's Ring map data", async () => {
  const core = await read("mini-sim/assets/js/crew-core.js");
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  // One facing rule for every level (Tower convention), owned by crew-core.
  // BUG-001: the old Mierese exception in applyPlatformSprite is gone. WORK LOCK #117.
  // 0.15.1: every race faces where it moves (owner, live 0.15.0; D-027). WORK LOCK #119.
  assert.ok(core.includes("return Number(direction) < 0 ? -1 : 1;"));
  assert.doesNotMatch(core, /includes\("mierese"\) \? baseFacing : -baseFacing/);
  assert.match(core, /function facingFactor\(species\)/);
  assert.ok(tower.includes("if (turnInput !== 0) p.walkDirection = turnInput > 0 ? 1 : -1;"));
  assert.ok(tower.includes("p.visualFacing = crewPose.face;"));
  assert.ok(location.includes('function addWall(x, y, z, sx, sy, sz, cell)'));
  assert.ok(location.includes('walls.push({ x, y, z, sx, sy, sz, cell });'));
  assert.ok(location.includes('const wallLookRng = randomFrom(hashSeed(seed + "|wall-map"));'));
  assert.ok(location.includes('const resolved = wallVariant(wall.cell);'));
  assert.ok(location.includes('variantTexture.rotation = turn * (Math.PI / 2);'));
  assert.ok(location.includes('wallBatches.get(resolved.key).walls.push(wall)'));
  assert.doesNotMatch(location, /walls\.forEach\(\(wall, index\) => wallBatches\[index % wallBatches\.length\]\.push\(wall\)\)/);
  assert.ok(location.includes('maze.wallVariantTextures || []'));
  assert.ok(location.includes('copy.image = loadedTexture.image;'));
  assert.ok(warp.includes('wallTextureCopiesByAsset[index].push(copy)'));
  assert.ok(location.includes('(wallVariantsByAsset[index] || []).forEach((variant) => syncImage(variant.texture))'));
  assert.doesNotMatch(location, /const previousPosition = maze\.lastPosition/);
  assert.match(location, /flyRadius: 160/);
  assert.match(location, /ship\.velocity\.x \*= 0\.15/);
  assert.match(location, /const hx = w\.sx \/ 2 \+ radius/);
  assert.match(location, /const routeParent = new Map\(\[\[startNode, null\]\]\)/);
  assert.match(location, /scouted: true/);
});


test("Hydrogen unlock follows real screen playback and places the collectible in the asteroid start cell", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  assert.match(mini, /window\.BCMWorldMissionAPI = \{/);
  assert.match(mini, /function registerMissionScreen\(screenId, required = true\)/);
  assert.match(mini, /required\.every\(\(id\) => worldMission\.screenVisited\[id\]\)/);
  assert.match(mini, /video\.addEventListener\("playing", \(\) => markMissionScreenActive\(item\.screenId\)\)/);
  assert.match(mini, /registerMissionScreen\(item\.screenId, !item\.towerGate\)/);
  assert.match(location, /cell: \{ x: startNode\.x, y: startNode\.y, z: startNode\.z \}/);
  assert.match(warp, /hydrogenMesh\.name = "ring-hydrogen-pickup"/);
  assert.match(warp, /hydrogenNode: start/);
  assert.match(warp, /g\.fillText\("H"/);
  assert.match(warp, /playerNode !== path\.hydrogenNode/);
  assert.match(location, /new CustomEvent\("bcm:mission:hydrogen-shard-collected"/);
  assert.match(location, /hydrogen: hydrogen \?/);
});


test("Astral Y-cells are seed-deterministic and alter movement without rebuilding the maze", async () => {
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const location = await read("mini-sim/assets/js/asteroid-maze-location.js");
  assert.ok(warp.includes('const astralHash = hashSeed(String(maze.seed) + "|astral|" + cell.x + "|" + cell.y + "|" + cell.z)'));
  // 0.16.x Ring module: `const astralMode = astral ? …` (was an object field in Warp).
  assert.match(warp, /astralMode\s*[:=]\s*astral \? \["drift", "flux", "dense"\]\[astralHash % 3\] : "normal"/);
  assert.match(warp, /ringCurrent: worldState\.cellPath \? worldState\.cellPath\.current : null/);
  assert.match(warp, /player\.ringTurnQueued = true/);
  assert.match(warp, /const haveSeparateCells = !!\(p1\.ringCurrent && p2\.ringCurrent && p1\.ringCurrent !== p2\.ringCurrent\)/);
  assert.match(warp, /function nextDirectionTowardLarge\(startNode\)/);
  assert.match(warp, /BCMRingPanels\.doorContact\(player\.worldX-path\.homeX/);
  assert.match(location, /asteroid-crystal-pickup-impact/);
  assert.match(location, /bcm:mission:hydrogen-shard-collected/);
  assert.doesNotMatch(warp, /nextDirection = path\.nextDirectionTowardLarge\(node\) \|\|/);
  assert.match(warp, /if \(action === "floor"\)/);
  // 0.16.x: the key layout lives in crew-core; R changes floor for player 1.
  assert.match(readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8"), /KeyR: "floor"/);
  // 0.16.x: the gamepad layout lives in crew-core; LB (button 4) changes floor.
  assert.match(readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8"), /\[4, "floor"\]/);
  assert.doesNotMatch(warp, /const verticalDirection = input\.down \? "yn" : "yp"/);
  assert.match(warp, /sealedWallRight\.visible = !node\.large && !rightDoor/);
  assert.match(warp, /ring-cell-vertical-portal/);
  assert.match(warp, /const arrival=enterRingCell\(worldState,nextNode[\s\S]*?placeParty\(arrival,player\)/);
  assert.match(warp, /warpBlockedSpans\(geometry\.gaps\)/);
  assert.match(warp, /geometry\.blocked\.forEach\(\(\{angle,half\}/);
  checkWarpCourse(warp);
  assert.doesNotMatch(warp, /Broken radial bars instead of a circular hoop/);
  assert.doesNotMatch(warp, /placeParty\(enterRingCell\(worldState, right, "left"\)\);/);
  assert.ok(warp.includes('astralPhase: ((hashSeed(String(maze.seed) + "|phase|" + cell.x + "|" + cell.y + "|" + cell.z) / 0xffffffff) * Math.PI * 2)'));
  assert.match(warp, /gravity = 6\.0;[\s\S]*?jumpVelocity = 7\.8/);
  // 0.16.x jump-feel tuning (Dr Arena, docs 25fccb4/286c885): flux lighter and
  // softer, dense heavier with a short jump. The modes still differ by gravity.
  assert.match(warp, /gravity = 7\.0 \+ Math\.sin\(now \* 0\.0018 \+ \(astralNode\.astralPhase \|\| 0\)\) \* 1\.2/);
  // 26.11.2026: the heavy jump still clears a 1 m barrel (ring-gravity-jump.test.mjs).
  assert.match(warp, /gravity = 27\.0;[\s\S]*?jumpVelocity = 8\.2/);
  // 0.16.x: the HUD names the anomaly by colour and gravity, in Russian.
  assert.match(warp, /drift: "ФИОЛЕТОВОЕ · НИЗКАЯ G", flux: "ФИОЛЕТОВОЕ · НИЗКАЯ G", dense: "СИНЕЕ · ВЫСОКАЯ G"/);
  assert.match(warp, /drift: "≈", flux: "↕", dense: "◆"/);
  assert.match(location, /const anomalies = \(maze\.cells \|\| \[\]\)\.filter\(\(cell\) => cell\.y !== 1\)/);
});


test("Tower handoff preserves the arrival ship snapshot and active Tower seed for later return", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const warp = (await read("mini-sim/assets/js/deep-space-warp.js")) + "\n" + (await read("mini-sim/assets/js/ring-platformer.js"));
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  assert.match(mini, /function captureArrivalShipSnapshot\(\)/);
  assert.match(mini, /mission\.originShipSnapshot = snapshot/);
  assert.match(mini, /captureArrivalShipSnapshot\(\);[\s\S]*?ship\.velocity\.set\(0, 0, 0\)/);
  assert.match(mini, /originShipSnapshot:|mission\.originShipSnapshot/);
  assert.match(warp, /window\.BCMDeepSpaceWarpGetReturnSnapshot = \(\) =>/);
  assert.match(tower, /window\.BCMWorldMission\.towerSeed = seed/);
  assert.match(tower, /originShipSnapshot\.towerSeed = seed/);
  const towerVersion = towerPhp.match(/define\('BCM_TOWER_VERSION', '([^']+)'\)/)?.[1];
  assert.ok(towerVersion, "Tower PHP exposes its version");
  const expression = tower.match(/const TOWER_VERSION = ([^;]+);/)?.[1];
  assert.ok(expression, "Tower runtime has a version resolver");
  const resolveVersion = new Function("CONFIG", "window", "return (" + expression + ")");
  assert.equal(resolveVersion({version:towerVersion},{}),towerVersion);
  assert.equal(resolveVersion({}, {BCMMiniSimConfig:{towerVersion}}),towerVersion);
  assert.equal(resolveVersion({version:"99.1.2"},{}),"99.1.2","future Tower release needs no JS rewrite");
});

test("Tower shows short controls for the active device and a clear descent/fall objective", async () => {
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const towerPhp = await read("mini-sim/tower/bcm-tower.php");
  const towerCss = await read("mini-sim/tower/assets/css/tower.css");
  assert.match(tower, /function syncTowerInputHelp\(padCount\)/);
  assert.match(tower, /syncTowerInputHelp\(connectedPads\.length\)/);
  assert.match(tower, /ПОРА СПУСТИТЬСЯ ВНИЗ/);
  assert.match(tower, /КТО ПЕРВЫМ СПУСТИТСЯ ВНИЗ\?/);
  assert.match(tower, /ОСТОРОЖНО: ПАДЕНИЕ НА 5 ПРОЛЁТОВ — ВОЗВРАТ В НАЧАЛО/);
  assert.match(towerPhp, /class="bcm-tower-menu-help-keyboard"/);
  assert.match(towerPhp, /class="bcm-tower-menu-help-touch"/);
  assert.match(towerPhp, /class="bcm-tower-menu-help-gamepad"/);
  assert.match(towerPhp, /Осторожно: падение на 5 пролётов — возврат в начало/);
  assert.match(towerCss, /\.bcm-tower\.has-gamepad \.bcm-tower-help-gamepad/);
});

test("BUG-065 Tower last intentional input controls the actual hint selector, not pad presence",async()=>{
  const src=await read("mini-sim/tower/assets/js/tower.js");
  const a=src.indexOf('    let lastInputHelpSignature = ""'),b=src.indexOf("    // Owner 24.11.2026:",a);
  assert.ok(a>=0&&b>a);
  const classes=new Set(),nodes=new Map(),root={dataset:{},classList:{toggle:(n,v)=>v?classes.add(n):classes.delete(n)},querySelector:n=>{if(!nodes.has(n))nodes.set(n,{});return nodes.get(n);}};
  const inputDevice={kind:"pointer",now(){return this;}},win={matchMedia:()=>({matches:true})};
  const flashes=[];
  const sync=new Function("root","inputDevice","window","navigator","mode","flashControlHelp",src.slice(a,b)+";return syncTowerInputHelp;")(root,inputDevice,win,{},"multi",n=>flashes.push(n));
  sync(1);assert.equal(root.dataset.towerHintKind,"pointer");assert.equal(classes.has("has-gamepad"),false);
  inputDevice.kind="pad";sync(1);assert.equal(root.dataset.towerHintKind,"pad");assert.ok(classes.has("has-gamepad"));
  assert.match(nodes.get(".bcm-tower-help-gamepad").textContent,/P2 \(геймпад\)/);
  inputDevice.kind="touch";sync(1);assert.equal(root.dataset.towerHintKind,"touch");assert.equal(classes.has("has-gamepad"),false);
  inputDevice.kind="pointer";sync(1);assert.equal(root.dataset.towerHintKind,"pointer");assert.ok(flashes.includes(nodes.get(".bcm-tower-help-multi")));
  assert.match(nodes.get(".bcm-tower-help-multi").textContent,/Right Ctrl \+ Right Shift/);
  win.matchMedia=()=>({matches:false});inputDevice.kind="touch";sync(1);assert.equal(root.dataset.towerHintKind,"pointer");
});


test("Crew holds and physically pulls up a real ledge instead of teleporting", async () => {
  const core = await read("mini-sim/assets/js/crew-core.js");
  const source = core.slice(core.indexOf("  const HANG_DROP ="),core.indexOf("  /* One locomotion model"));
  const {crewLedgeStep:step,crewGripPose:grip}=new Function(source+"return {crewLedgeStep,crewGripPose};")();
  for (const dir of [-1,1]) {
    const ledge=()=>({top:2,edgeX:0});
    const actor={x:-dir*.34,y:.76,vy:-1,facing:dir,grounded:false};
    const a=step(actor,{dir},ledge,1/60);
    assert.ok(a.grabbed);
    assert.equal(step(a,{dir:0},ledge,1/60).y,a.y);
    let s=step(a,{dir,jumpEdge:true},ledge,1/60);
    assert.equal(s.grounded,false);
    assert.ok(s.y<2);
    let frames=1;
    while(s.hang&&frames<100) {
      if(s.x*dir>0)assert.ok(s.y>=2,"crosses solid lip before feet clear");
      s=step(s,{dir},ledge,1/60);frames++;
    }
    assert.ok(frames>=42 && frames<=45);
    assert.ok(s.climbed&&s.grounded);
    assert.equal(s.y,2);
    assert.equal(s.x,dir*.45);
    assert.ok(step(a,{dir:-dir},ledge,1/60).dropped);
    assert.ok(step(a,{dir},ledge,1/60,()=>false).dropped);
    assert.equal(step({...actor,regrab:.2},{dir},ledge,1/60),null);
    assert.equal(step(actor,{dir},ledge,1/60,()=>false),null);
  }
  assert.equal(grip(.3,.4,.5).length,.5);
  assert.equal(grip(10,10,.5).length,.625);
  const ring=await read("mini-sim/assets/js/ring-platformer.js");
  assert.match(ring,/motionDt, valid/);
  assert.match(ring,/grip: player\.hang \|\| null/);
  assert.match(ring,/mate\.hang = null/);
});


test("Ring combat uses world hitboxes, physical cover and a single nearest target", async () => {
  const core=await read("mini-sim/assets/js/crew-core.js");
  const source=core.slice(core.indexOf("  // Convert a panel-local hitbox once"),core.indexOf("  /* One locomotion model"));
  const {crewWorldHitbox:box,crewTraceHorizontal:trace}=new Function(source+"return {crewWorldHitbox,crewTraceHorizontal};")();
  const a={box:box({x0:1,x1:2,y0:0,y1:2},120)},b={box:{x0:124,x1:125,y0:0,y1:2}};
  assert.equal(a.box.x0,121);
  assert.equal(trace({x:120,y:1},1,10,[b,a]).target,a);
  assert.equal(trace({x:126,y:1},-1,10,[a,b]).target,b);
  assert.equal(trace({x:120,y:1},1,10,[a],x=>x>=120.4).blocked,true);
  assert.equal(trace({x:120,y:3},1,10,[a]).target,null);
  assert.equal(trace({x:120,y:1},1,.5,[a]).target,null);
  const ring=await read("mini-sim/assets/js/ring-platformer.js");
  assert.match(ring,/updateHeldWeapon\(player\)/);
  assert.match(ring,/player\.weaponMuzzle\?\.clone\(\)/);
  assert.match(ring,/const \{x0,x1,y0,y1\}=mobWorldBox\(mob\)/);
});


test("Rainbow camouflage fades actual materials, preserves hidden parts and restores source state", async () => {
  const mini=await read("mini-sim/assets/js/mini-sim.js");
  const source=mini.slice(mini.indexOf("  // Camouflage changes the actual render materials"),mini.indexOf("  function tagRainbow("));
  const {camoAdvance:advance,camoCapture:capture,camoMaterials:apply,camoRestore:restore}=new Function(source+"return {camoAdvance,camoCapture,camoMaterials,camoRestore};")();
  const color=v=>({v,clone(){return color(this.v)},copy(x){this.v=x.v}});
  const a={opacity:.72,transparent:false,depthWrite:true,visible:true,emissive:color(4),emissiveIntensity:.23};
  const b={opacity:.4,transparent:true,depthWrite:false,visible:false};
  const unrelated={opacity:.91,visible:true};
  const snapshot=capture({traverse(fn){fn({isMesh:true,material:[a,b]});fn({isMesh:true,material:a});}});
  assert.equal(snapshot.size,2);
  let level=0;
  for(let i=0;i<52;i++)level=advance(level,1,1/60);
  assert.equal(level,1);
  apply(snapshot,.5);
  assert.equal(a.opacity,.36);assert.equal(a.transparent,true);assert.equal(a.depthWrite,false);assert.equal(b.visible,false);
  apply(snapshot,1);
  assert.equal(a.opacity,0);assert.equal(a.visible,false);assert.equal(unrelated.opacity,.91);
  a.emissive.v=8;a.emissiveIntensity=1;
  restore(snapshot);
  assert.deepEqual([a.opacity,a.transparent,a.depthWrite,a.visible,a.emissive.v,a.emissiveIntensity,b.visible],[.72,false,true,true,4,.23,false]);
  for(let i=0;i<52;i++)level=advance(level,0,1/60);
  assert.equal(level,0);
  assert.match(mini,/if\(on.checked&&!state.on\)strength.value="100"/);
  assert.match(mini,/rainbowHulls\.forEach\(hull=>updateHullCamo\(hull,dt,now\)\)/);
});

test("Mamba and Mamba EX cloak follows current engine and light output in both render modes", async () => {
  for(const path of ["medium/mamba/fimbul_mamba_controls.js","medium/mamba_ex/fimbul_mamba_ex_controls.js"]){
    const src=await read("mini-sim/assets/mesh/ships/"+path);
    const material=()=>({opacity:1,transparent:false,depthWrite:true,visible:true,dispose(){}});
    const make=name=>({name,isMesh:true,position:{y:0,z:1},rotation:{},scale:{set(){}},material:material(),visible:true});
    const nodes=["gun_r","gun_l","turret_r","turret_l","leg_0","leg_1","leg_2","leg_3","leg_4","leg_5","bay_door","ramp","thrusters","lights","beacon","body"].map(make);
    const root={getObjectByName:n=>nodes.find(o=>o.name===n),traverse:fn=>nodes.forEach(fn)};
    nodes.forEach(n=>n.parent=root);
    const THREE={MeshBasicMaterial:function(){return material();},MeshLambertMaterial:function(){return material();}};
    const win={THREE};
    new Function("window","THREE",src)(win,THREE);
    const api=win.createFimbulMambaControls(root,{mode:"flight"});
    api.setThrust(1).setSpots(.8).update(1);
    const body=root.getObjectByName("body"),thruster=root.getObjectByName("thrusters");
    api.setCloak(1).update(1.1);
    assert.ok(nodes.every(n=>!n.material.visible&&n.material.opacity===0));
    api.setShaderMode(true);
    assert.ok(nodes.every(n=>!n.material.visible));
    api.setCloak(.5).update(1.2);
    assert.equal(body.material.opacity,.5);
    assert.ok(thruster.material.opacity>0&&thruster.material.opacity<=.5);
    api.setCloak(0).update(1.3);
    assert.equal(body.material.opacity,1);assert.equal(body.material.transparent,false);
    assert.equal(body.material.depthWrite,true);assert.equal(thruster.material.transparent,true);
    assert.ok(thruster.material.opacity>0&&thruster.material.visible);
    api.setEngines(false).update(1.4);
    assert.equal(thruster.visible,false);
    api.dispose();
  }
});

test("Hull Dive handrails, falling and waterline are physical rather than pointer teleportation",async()=>{
  const hull=await read("mini-sim/assets/js/hull-dive.js");
  const start=hull.indexOf("  const floor =");
  const end=hull.indexOf("  // Owner 30.11.2026",start);
  const {holdCrewStep,holdHeadSubmerged}=new Function(hull.slice(start,end)+";return {holdCrewStep,holdHeadSubmerged}")();
  const step=(p,input,water,dt=.05,wall=(_from,to)=>to)=>holdCrewStep(p,input,water,dt,wall);
  let p={x:-4.1,y:-1.43,vy:0};
  for(let i=0;i<25;i++)p=step(p,{dx:0,dy:1},0);
  assert.ok(p.y>.35&&p.climbing,"climbs the physical handrail");
  const at=p.y;p=step(p,{dx:0,dy:0},0);assert.equal(p.y,at);
  p=step(p,{dx:1,dy:0},0);assert.ok(!p.climbing&&p.vy<0&&p.y<at);
  for(let i=0;i<35;i++)p=step(p,{dx:0,dy:0},0);
  assert.ok(Math.abs(p.y+1.43)<1e-6,"falls back to floor");
  const flat=step({x:1,y:-1.43},{dx:0,dy:1},0);assert.ok(Math.abs(flat.y+1.43)<1e-9,"dry crew stays on the floor away from a rail");
  const wall=step({x:-2.3,y:-1.43},{dx:1,dy:0},0,.05,(from,to)=>Math.min(to,-2.3));assert.equal(wall.x,-2.3);
  let swimmer={x:0,y:-1.43};
  assert.equal(holdHeadSubmerged(swimmer.y,.8),true);
  for(let i=0;i<32;i++)swimmer=step(swimmer,{dx:0,dy:1},.8);
  assert.equal(holdHeadSubmerged(swimmer.y,.8),false);
  assert.ok(swimmer.y<=1.35);
});

test("Hull Dive evacuation chooses reachable safe compartments including fire and smoke hazards",async()=>{
 const hull=await read("mini-sim/assets/js/hull-dive.js");
 const source=hull.slice(hull.indexOf("  const rooms ="),hull.indexOf("  // Owner 30.11.2026"));
 const {recoveryDestination}=new Function(source+";return {recoveryDestination}")();
 const safe={air:1,water:0,fire:0,smoke:0};
 const rooms=[safe,{...safe,fire:.8},safe];
 assert.equal(recoveryDestination(-4,rooms,(_a,b)=>b),null);
 assert.equal(recoveryDestination(0,rooms,(_a,b)=>b).i,0);
 assert.equal(recoveryDestination(0,rooms,(_a,b)=>b<0?-1.78:b).i,2);
 assert.equal(recoveryDestination(0,rooms,(_a,b)=>b<0?-1.78:1.78),null);
 assert.equal(recoveryDestination(0,[safe,{...safe,smoke:.9},{...safe,water:.8}],(_a,b)=>b).i,0);
});

test("Hull Dive unconscious rescue requires a nearby conscious moving helper and an open passage",async()=>{
 const hull=await read("mini-sim/assets/js/hull-dive.js");
 const source=hull.slice(hull.indexOf("  const rooms ="),hull.indexOf("  // Owner 30.11.2026"));
 const {rescueTow,holdCrewStep}=new Function(source+";return {rescueTow,holdCrewStep}")();
 const patient={x:0,y:-1.43},helper={x:.6,y:-1.43},safe={x:4.1},open=(_a,b)=>b;
 const input={dx:1,dy:0};
 const tow=rescueTow(patient,helper,input,safe,open);
 assert.equal(tow.dx,.55);
 assert.equal(rescueTow(patient,{...helper,x:2},input,safe,open),null);
 assert.equal(rescueTow(patient,{...helper,y:0},input,safe,open),null);
 assert.equal(rescueTow(patient,{...helper,recovering:true},input,safe,open),null);
 assert.equal(rescueTow(patient,{...helper,survival:{read:()=>({incapacitated:true})}},input,safe,open),null);
 assert.equal(rescueTow(patient,helper,{dx:-1},safe,open),null);
 assert.equal(rescueTow(patient,helper,input,null,open),null);
 assert.equal(rescueTow(patient,helper,input,safe,()=>0),null);
 let a=patient,b=helper;
 for(let i=0;i<26;i++){ // the Crew walks 4 m/s now, 2.5 before
   const t=rescueTow(a,b,input,safe,open);assert.ok(t);
   a=holdCrewStep(a,t,0,.05,open);b=holdCrewStep(b,t,0,.05,open);
 }
 assert.ok(a.x>2.5);assert.ok(Math.abs(b.x-a.x-.6)<1e-8);
});


test("Ring comic page covers its diagonal seam with two bounded live camera targets", async () => {
  const ring=await read("mini-sim/assets/js/ring-platformer.js");
  const begin=ring.indexOf("function comicPageLayout(");
  const end=ring.indexOf("function disposeComicPage(",begin);
  assert.ok(begin>=0&&end>begin);
  const layout=Function(ring.slice(begin,end)+";return comicPageLayout;")();
  for(const [w,h] of [[1920,1080],[375,812],[320,180],[1,1]]) {
    for(const emphasis of [-1,0,1]){
      const p=layout(w,h,emphasis);
      assert.ok(p.upper.h>=1&&p.lower.h>=1);
      assert.equal(p.upper.y+p.upper.h,h);
      assert.ok(p.slope>0&&p.slope<=.115);
      for(const x of [0,.25,.5,.75,1]){
        const seam=p.center+p.slope*(x-.5);
        assert.ok(p.upper.y/h<=seam+p.gutter/2);
        assert.ok(p.lower.h/h>=seam-p.gutter/2);
      }
    }
    assert.ok(layout(w,h,-1).upper.h>=layout(w,h,1).upper.h);
  }
  assert.match(ring,/renderer\.setRenderTarget\(page\.targets\[index\]\)/);
  assert.match(ring,/renderer\.render\(page\.scene,page\.camera\)/);
  assert.match(ring,/disposeComicPage\(\);\s*splitDivider\.remove/);
});

function exerciseComicRenderer(ring, assert) {
  const begin=ring.indexOf("function comicPageLayout(");
  const end=ring.indexOf("function drawMiniMap()",begin);
  const calls=[], targets=[];
  class Target {
    constructor(w,h){this.width=w;this.height=h;this.texture={};this.resizes=0;targets.push(this);}
    setSize(w,h){this.width=w;this.height=h;this.resizes++;}
    dispose(){this.disposed=true;}
  }
  class Material {constructor(opts){Object.assign(this,opts);}dispose(){this.disposed=true;}}
  class Geometry {dispose(){this.disposed=true;}}
  class Mesh {constructor(geometry,material){Object.assign(this,{geometry,material});}}
  class Scene {add(mesh){this.mesh=mesh;}}
  const THREE={WebGLRenderTarget:Target,ShaderMaterial:Material,PlaneGeometry:Geometry,Mesh,Scene,Camera:class{}};
  const activeScene={}, cameras=[{},{}], players=[{sprite:{visible:true},ringCurrent:{}},{sprite:{visible:true},ringCurrent:{}}];
  const weaponShots=[{node:players[0].ringCurrent,mesh:{visible:true},glow:{visible:false}}];
  const divider={style:{},dataset:{}};
  const renderer={
    domElement:{clientWidth:1280,clientHeight:720},autoClear:true,target:null,
    getPixelRatio:()=>1,getRenderTarget(){return this.target;},setRenderTarget(t){this.target=t;},
    setScissorTest(){},setViewport(){},setScissor(){},clear(){},
    render(scene,camera){calls.push({scene,camera,target:this.target,visible:players.map(p=>p.sprite.visible)});}
  };
  const api=Function("THREE","players","weaponShots","splitDivider","root","cameraOne","cameraTwo",
    "configureCamera","cameraTargetFor","applyRingCellLook",
    "let comicPage=null,comicEmphasis=0,splitActive=true,mode='multi',done=false;"+
    "const state={ringPlatformer:true,ringRenderState:{}},worldState={cellPath:{}};"+
    ring.slice(begin,end)+
    ";return {renderRingViews,disposeComicPage,join:()=>{splitActive=false;}};"
  )(THREE,players,weaponShots,divider,renderer.domElement,...cameras,()=>{},()=>({}),()=>{});
  assert.ok(api.renderRingViews({renderer,scene:activeScene}));
  assert.equal(calls.length,3);
  assert.equal(calls[0].target,targets[0]);assert.equal(calls[1].target,targets[1]);
  assert.equal(calls[2].target,null);
  assert.deepEqual(calls[0].visible,[true,false]);assert.deepEqual(calls[1].visible,[false,true]);
  assert.deepEqual(players.map(p=>p.sprite.visible),[true,true]);
  assert.equal(weaponShots[0].mesh.visible,true);assert.equal(weaponShots[0].glow.visible,false);
  players[1].bossFrame=1;
  for(let n=0;n<30;n++)api.renderRingViews({renderer,scene:activeScene});
  assert.deepEqual(targets.map(t=>t.resizes),[1,1]);
  assert.equal(renderer.autoClear,true);assert.equal(renderer.target,null);
  api.join();const prev=calls.length;api.renderRingViews({renderer,scene:activeScene});
  assert.equal(calls.length,prev+1);assert.equal(calls.at(-1).target,null);
  api.disposeComicPage();assert.ok(targets.every(t=>t.disposed));
}

test("Ring compositor restores scene visibility and keeps its render targets stable during focus changes",async()=>{
  exerciseComicRenderer(await read("mini-sim/assets/js/ring-platformer.js"),assert);
});

function exerciseMantle(C,assert){
  for(const scale of [.48,1,1.12])for(const dir of [-1,1]){
    const d=C.crewBodyDimensions(scale),top=2,edge=0;
    const surfaces=[{minX:dir===1?0:-2,maxX:dir===1?2:0,y:top}];
    const actor={x:-dir*d.hangOffset,y:top-d.hangDrop,vy:-1,facing:dir,grounded:false,bodyScale:scale};
    const lookup=(x,y,side,s)=>C.crewFindLedge(surfaces,x-side*.5*s,y,side,s);
    const clear=(x,y,body)=>!(x*dir+body.halfWidth>.00001&&y+.06<top);
    let a=C.crewLedgeStep(actor,{dir},lookup,1/60,()=>true,clear);
    assert.ok(a?.grabbed);assert.equal(a.hang.scale,scale);
    assert.ok(C.crewLedgeStep(a,{dir,drop:true},lookup).dropped);
    let n=0;
    while(a.hang&&n++<60)a=C.crewLedgeStep(a,{dir,climb:true},lookup,1/60,()=>true,clear);
    assert.ok(a.climbed);assert.equal(a.y,top);
    assert.ok(Math.abs(a.x-dir*d.standOffset)<1e-9);
    const small=C.crewLedgeStep(actor,{dir},lookup);
    const blocked=C.crewLedgeStep(small,{dir,climb:true},lookup,.1,()=>true,()=>false);
    assert.ok(blocked.dropped);
    surfaces[0].gone=true;
    assert.equal(C.crewFindLedge(surfaces,actor.x,actor.y,dir,scale),null);
  }
  const d=C.crewBodyDimensions(1);
  assert.equal(C.crewFindLedge([{minX:-2,maxX:0,y:2},{minX:0,maxX:2,y:2}],-.34,2-d.hangDrop,1),null);
}

test("Crew mantle respects species reach, exposed supports, swept obstruction and explicit release",async()=>{
 const c=await read("mini-sim/assets/js/crew-core.js");
 const C=Function(c.slice(c.indexOf("  const HANG_DROP ="),c.indexOf("  // A cut-out's forearm"))+";return {crewBodyDimensions,crewFindLedge,crewLedgeStep};")();
 exerciseMantle(C,assert);
});

function exercisePanelSweep(P,assert){
  const grid=["......","..B...","......","...M.."];
  const large={halfWidth:.32,height:1.7},small={halfWidth:.16,height:.82};
  const near=(a,b)=>assert.ok(Math.abs(a-b)<.001);
  let hit=P.sweepPanelBody(grid,0,1,0,4,"x",large);
  assert.ok(hit.blocked);near(hit.value,2.68);
  hit=P.sweepPanelBody(grid,0,5,0,-4,"x",large);assert.ok(hit.blocked);near(hit.value,4.32);
  hit=P.sweepPanelBody(grid,0,2.5,0,3,"y",large);assert.ok(hit.blocked);near(hit.value,.3);
  hit=P.sweepPanelBody(grid,0,2.5,0,3,"y",small);assert.ok(hit.blocked);near(hit.value,1.18);
  assert.equal(P.panelBodyBlocked(grid,0,3.5,1,large),false);
  assert.equal(P.sweepPanelBody(["......","..K...","......"],0,2.5,0,2,"y",small).blocked,false);
  assert.equal(P.sweepPanelBody(grid,100,101,0,0,"x",large).value,101);
  const translated=P.sweepPanelBody(grid,100,101,0,4,"x",large);
  near(translated.value,102.68);
}

test("Ring tile sweep stops fast movement and head impacts without blocking one-way plates",async()=>{
 const source=await read("mini-sim/assets/js/ring-panels.js");const root={};Function("window","globalThis",source)(root,root);exercisePanelSweep(root.BCMRingPanels,assert);
 const ring=await read("mini-sim/assets/js/ring-platformer.js");assert.match(ring,/sweepPanelBody\(path\.panelGrid,path\.homeX-path\.half/);
});

function exerciseComicProjection(projection,assert){
 for(const [w,fullH] of [[1920,1080],[1280,720],[375,812],[812,375]]){
   const full=projection({w,h:fullH});
   const short=projection({w,h:fullH*.48,fullH});
   const long=projection({w,h:fullH*.62,fullH});
   assert.ok(short.halfHeight>=3.4&&short.halfHeight<full.halfHeight);
   assert.ok(short.halfHeight<=long.halfHeight);
   assert.ok(short.followOffset>0);
   // At the same screen width, split must display a larger character than
   // the old fixed-world-height split, yet retain enough ground context.
   assert.ok((.48*fullH)/short.halfHeight>(.48*fullH)/full.halfHeight);
   const flight=projection({w,h:fullH*.48,fullH},{flight:1,zoom:1.18});
   assert.ok(Math.abs(flight.halfHeight-full.halfHeight*1.18)<1e-9);
   assert.equal(flight.followOffset,0);
 }
 const left=projection({w:999,h:1000}),right=projection({w:1001,h:1000});
 assert.ok(Math.abs(left.halfHeight-right.halfHeight)<.02);
}

test("Ring comic cameras retain readable Crew scale while preserving flight arena framing",async()=>{
 const s=await read("mini-sim/assets/js/ring-platformer.js");const a=s.indexOf("function comicCameraProjection("),b=s.indexOf("function disposeComicPage(",a);exerciseComicProjection(Function(s.slice(a,b)+";return comicCameraProjection;")(),assert);
});
