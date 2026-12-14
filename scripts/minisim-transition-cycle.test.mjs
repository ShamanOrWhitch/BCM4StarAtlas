import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");

test("standalone transition-cycle Playwright runner is loopback-only and disables audio", async () => {
  const runner = await read("scripts/minisim-local-transitions-playwright.mjs");
  const standalone = await read("scripts/minisim-standalone-qa.mjs");
  const shell = await read("tools/minisim-qa/standalone-shell.html");
  assert.match(runner, /127\.0\.0\.1/);
  assert.match(runner, /audio requests are blocked/i);
  assert.match(runner, /requestUrl\.origin !== target\.origin/);
  assert.match(runner, /blockedExternalRequests/);
  assert.match(runner, /externalResponses/);
  assert.match(standalone, /--transitions-only/);
  assert.match(standalone, /const firstPlanetConfig/);
  assert.match(standalone, /audioUrl: transitionsOnly \? ""/);
  assert.match(shell, /__BCM_FIRST_PLANET_CONFIG__/);
  assert.match(shell, /bcm-first-planet-host/);
  assert.match(shell, /first-planet\/loader\.js/);
  assert.doesNotMatch(runner, /https:\/\/walkingyog\.com|https:\/\/raw\.githubusercontent\.com/i);
});

test("transition-cycle browser check is wired to the real Tower, First Planet and return contracts", async () => {
  const runner = await read("scripts/minisim-local-transitions-playwright.mjs");
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const tower = await read("mini-sim/tower/assets/js/tower.js");
  const loader = await read("mini-sim/first-planet/loader.js");
  const warp = await read("mini-sim/assets/js/deep-space-warp.js");
  assert.match(runner, /BCMiniSimAPI\.teleport/);
  assert.match(runner, /BCMDeepSpaceWarpGetReturnSnapshot/);
  assert.match(runner, /bcm:tower:planet-ready/);
  assert.match(runner, /bcm:planet:tower-enter/);
  assert.match(runner, /currentLocation === "tower-ascent"/);
  assert.match(runner, /bcm:tower:space-return/);
  assert.match(runner, /page\.waitForNavigation/);
  assert.match(runner, /restored\.savedNavigationId === baseline\.navigationId/);
  assert.match(mini, /function captureArrivalShipSnapshot\(\)/);
  assert.match(mini, /window\.BCMPrepareMiniSimReturn = \(arrivalShip\) =>/);
  assert.match(mini, /if \(arrivalShip && \(arrivalShip\.id !== chosenFlight\.id \|\| arrivalShip\.file !== chosenFlight\.file\)\) return false/);
  assert.match(mini, /function restoreShipFromLocalReturn\(\)/);
  assert.match(mini, /function resumeLocalSessionAfterReturn\(\)/);
  assert.match(tower, /window\.BCMTowerAPI\.beginAscent = \(options = \{\}\) =>/);
  assert.match(tower, /buildTower\(wantedSeed >>> 0\)/);
  assert.match(loader, /window\.BCMPrepareMiniSimReturn\(event\.detail\?\.arrivalShip\)/);
  assert.match(loader, /window\.location\.reload\(\)/);
  assert.match(warp, /window\.BCMDeepSpaceWarpRestoreReturnSnapshot = \(snapshot\) =>/);
});
test("transition probe reads actual Tower detail and verifies a live rendered island",async()=>{
  const tower=await read("mini-sim/tower/assets/js/tower.js");
  const runner=await read("scripts/minisim-local-transitions-playwright.mjs");
  assert.match(tower,/getPlanetHandoffDetail = \(\) => gameStarted && !ascentMode\s*\? currentPlanetDetail\(false\)/);
  assert.match(runner,/planetContext\?\.planet === "akenat"/);
  assert.match(runner,/baseline\.crewIds\.every\(id => planetContext\.crew\.some/);
  assert.match(runner,/!!towerRoot\?\.hidden/);
  assert.match(runner,/canvas\.width > 0 && canvas\.height > 0/);
  assert.match(runner,/getByText\("Меши на острове\."/);
  assert.match(runner,/getByRole\("button", \{name:"Start", exact:true\}\)\.click/);
  assert.match(runner,/getByText\(\/Монеты/);
});

test("surface cache follows effective Crew identities, not Tower progress or unused reserves", async () => {
  const loader=await read("mini-sim/first-planet/loader.js");
  const a=loader.indexOf("    function surfaceContext(context) {"),b=loader.indexOf("    function prepare(context) {",a);
  assert.ok(a>=0&&b>a);
  const {surfaceContext,contextKey}=new Function(loader.slice(a,b)+"\nreturn {surfaceContext,contextKey};")();
  const source={entryMode:"tower",mode:"multi",seed:7,sessionId:"s",sessionSeed:9,planet:"akenat",players:[{player:1,finished:true},{player:2,finished:true}],crew:[{mint:"a",displayName:"A",spec:"MUD"},{id:"b",name:"B",species:"Ustur"},{id:"reserve"}]};
  const c=surfaceContext(source);
  assert.deepEqual(c.players.map(p=>[p.id,p.name,p.species,p.finished]),[["a","A","MUD",true],["b","B","Ustur",true]]);
  assert.equal(source.players[0].id,undefined,"input context remains unchanged");
  assert.equal(contextKey(c),contextKey(surfaceContext({...source,preload:true,players:[{player:1,finished:false},{player:2}],crew:[...source.crew.slice(0,2),{id:"different-reserve"}]})));
  assert.notEqual(contextKey(c),contextKey(surfaceContext({...source,crew:[{...source.crew[0],spec:"Punaab"},source.crew[1]]})));
  assert.notEqual(contextKey(c),contextKey(surfaceContext({...source,mode:"single"})));
  const direct={entryMode:"atmosphere",planet:"orbis",sessionId:"s",players:[{id:"a",name:"A",species:"Human"}],arrivalShip:{id:"ship",file:"ship.glb",length:10}};
  assert.notEqual(contextKey(surfaceContext(direct)),contextKey(surfaceContext({...direct,players:[{id:"b",name:"B",species:"Ustur"}]})));
  assert.notEqual(contextKey(direct),contextKey({...direct,arrivalShip:{...direct.arrivalShip,length:20}}));
  assert.match(loader,/const nextContext = surfaceContext\(context\);\s*const key = contextKey\(nextContext\);/);
  assert.match(loader,/if \(nextContext && typeof nextContext === "object"\) planetContext = nextContext;/);
});
