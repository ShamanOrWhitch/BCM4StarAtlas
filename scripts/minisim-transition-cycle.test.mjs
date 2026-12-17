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
  const island=await read("mini-sim/first-planet/src/components/desert-island.tsx");
  const bundle=await read("mini-sim/first-planet/wp-dist/first-planet.js");
  assert.match(island,/returnPoint \|\| context\.entryMode === "tower" \? "play" : "gate"/);
  assert.match(island,/data-island-planet=\{look\.id\} data-island-phase=\{phase\} data-island-ready=\{ready && !!worldRef\.current && live \? "true" : "false"\}/);
  // Verify emitted behavior independently of the minifier's local names and
  // redundant boolean coercion: Vite emits world.current instead of !!world.current.
  const emitted=bundle.match(/"data-island-planet":([\w$]+)\.id,\s*"data-island-phase":([\w$]+),\s*"data-island-ready":([\w$]+)&&(?:!!)?([\w$]+)\.current&&([\w$]+)\?\x60true\x60:\x60false\x60/);
  assert.ok(emitted,"rebuilt bundle must emit the complete readiness conjunction");
  const [,planetVar,phaseVar,readyVar,worldVar,liveVar]=emitted;
  const evaluate=new Function(planetVar,phaseVar,readyVar,worldVar,liveVar,"return ({"+emitted[0]+"});");
  for(const planet of ["akenat","opus"])for(const phase of ["gate","play"])for(const ready of [false,true])for(const world of [null,{}])for(const live of [false,true]){
    assert.deepEqual(evaluate({id:planet},phase,ready,{current:world},live),{
      "data-island-planet":planet,"data-island-phase":phase,"data-island-ready":ready&&world&&live?"true":"false"
    });
  }
  assert.match(runner,/data-island-planet="akenat"\]\[data-island-phase="play"\]\[data-island-ready="true"/);
  assert.match(runner,/const startGateState = await page\.waitForFunction/);
  assert.match(runner,/gateProof\.startCount === 0 && gateProof\.phase === "play"/);
  assert.match(runner,/getByRole\("button", \{name:"Start", exact:true\}\)\.count\(\) === 0/);
  assert.doesNotMatch(runner,/host\.getByRole\("button", \{name:"Start", exact:true\}\)\.click/);
  assert.match(runner,/getByText\(\/Монеты/);
});


function testStartGate(runner,assert){
  const marker="const startGateState = await page.waitForFunction(() => {";
  const start=runner.indexOf(marker)+marker.length;
  const end=runner.indexOf("\n  }, null, { timeout: 20000, polling: 150 });",start);
  assert.ok(start>=marker.length&&end>start,"actual 20s gate predicate must exist");
  const gate=new Function("document",runner.slice(start,end));
  const button=(text="",attrs={},value="")=>({textContent:text,value,getAttribute:k=>attrs[k]??null});
  const read=({buttons=[],hidden=false,missing=false,planet="akenat",phase="play",ready="true",labels={}}={})=>{
    const island={dataset:{islandPhase:phase}};
    const host={hidden,querySelector:s=>s.includes('data-island-planet="'+planet+'"')&&s.includes('data-island-phase="'+phase+'"')&&s.includes('data-island-ready="'+ready+'"')?island:null,
      querySelectorAll:s=>{assert.equal(s,'button, [role="button"], input[type="button"], input[type="submit"]');return buttons;}};
    return gate({querySelector:s=>s===".bcm-first-planet-host"&&!missing?host:null,getElementById:id=>labels[id]});
  };
  assert.deepEqual(read(),{startCount:0,phase:"play"});
  assert.deepEqual(read({buttons:[button("Restart"),button("Start mission"),button("Continue")]}),{startCount:0,phase:"play"});
  for(const scenario of [
    {buttons:[button(" Start ")]},{buttons:[button("",{"aria-label":"Start"})]},
    {buttons:[button("",{},"Start")]},{buttons:[button("",{"aria-labelledby":"a b"})],labels:{a:{textContent:"Start"},b:{textContent:""}}},
    {buttons:[button("Continue"),button("Start",{hidden:""})]},
    {hidden:true},{missing:true},{planet:"orbis"},{phase:"gate"},{ready:"false"}
  ])assert.equal(read(scenario),false,JSON.stringify(scenario));
}
test("Tower Start gate predicate rejects hidden, labelled and duplicate controls and non-play islands",async()=>{
  testStartGate(await read("scripts/minisim-local-transitions-playwright.mjs"),assert);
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


async function phaseArrivalFixture(loader, phaseSource, check) {
  const callbacks = {};
  const mount = {};
  const status = {hidden:true};
  const host = {hidden:true,classList:{add(){},remove(){}},querySelector(s){return s.includes("root")?mount:status;}};
  const root = {hidden:false,parentElement:{querySelector:()=>host},querySelector:()=>null,
    addEventListener(name,fn){callbacks[name]=fn;}};
  let failMount=false;
  const window = {BCMMiniSimSession:{currentLocation:"tower"},BCMFirstPlanet:{
    async mount(){if(failMount)throw Error("fixture mount failure");},
    unmount(){},setLive(){}},addEventListener(){}};
  const document = {readyState:"complete",querySelectorAll:s=>s===".bcm-tower"?[root]:[]};
  new Function("window",phaseSource)(window);
  new Function("window","document",loader)(window,document);
  const P=window.BCMPlanetPhases;
  const detail={planet:"akenat",entryMode:"tower",mode:"multi",seed:77,players:[{player:1,finished:true},{player:2,finished:true}]};
  callbacks["bcm:tower:planet-preload"]({detail:{...detail,preload:true}});
  check(P.read("akenat").visited===false,"preload cannot visit");
  failMount=true;
  await callbacks["bcm:tower:planet-ready"]({detail});
  check(P.read("akenat").visited===false,"failed mount cannot visit");
  failMount=false;
  await callbacks["bcm:tower:planet-ready"]({detail:{...detail,players:[detail.players[0],{player:2,finished:false}]}});
  check(P.read("akenat").phase===1,"unfinished second player cannot advance");
  await callbacks["bcm:tower:planet-ready"]({detail});
  check(P.read("akenat").visited && P.read("akenat").phase===2,"completed route must advance after live mount");
  check(P.read("akenat").events.includes("tower-route-completed:tower:77"),"stable route identity");
  P.signal("akenat","local-milestone","contract");
  await callbacks["bcm:tower:planet-ready"]({detail});
  check(P.read("akenat").phase===3,"replaying completed route cannot advance again");
  await callbacks["bcm:tower:planet-ready"]({detail:{...detail,seed:78}});
  check(JSON.stringify(P.read("akenat").history)==="[1,2,3,2]","different route can branch back");
  check(P.read("ioki").phase===1 && !P.read("ioki").visited,"other planets independent");
}

test("committed Tower arrival records a nonlinear world phase, never preload or failed mount",async()=>{
  await phaseArrivalFixture(await read("mini-sim/first-planet/loader.js"),await read("mini-sim/assets/js/planet-phases.js"),(value,message)=>assert.ok(value,message));
});

function testReadiness(runner, assert) {
  const start=runner.indexOf('    const towerRoot = document.querySelector',runner.indexOf("// A private steering probe"));
  const end=runner.indexOf("\n  }, null",start);
  assert.ok(start>=0 && end>start);
  const ready=new Function("document","window",runner.slice(start,end));
  const check=(overrides={})=>{
    const state={planet:"akenat",phase:"play",ready:"true",hostHidden:false,towerHidden:true,preloading:false,location:"first-planet",width:800,height:600,...overrides};
    const island={querySelector:sel=>sel==="canvas"?{width:state.width,height:state.height}:null};
    const host={hidden:state.hostHidden,classList:{contains:()=>state.preloading},querySelector:sel=>sel.includes('data-island-planet="'+state.planet+'"')&&sel.includes('data-island-phase="'+state.phase+'"')&&sel.includes('data-island-ready="'+state.ready+'"')?island:null};
    return ready({querySelector:sel=>sel===".bcm-tower"?{hidden:state.towerHidden}:host},{BCMMiniSimSession:{currentLocation:state.location}});
  };
  assert.equal(check(),true);
  for(const state of [{phase:"gate"},{ready:"false"},{planet:"orbis"},{hostHidden:true},{towerHidden:false},{preloading:true},{location:"tower"},{width:0},{height:0}]) assert.equal(check(state),false,JSON.stringify(state));
}
test("Tower readiness rejects a wrong, loading, gated or hidden surface", async () => {testReadiness(await read("scripts/minisim-local-transitions-playwright.mjs"),assert);});

test("transition staging is loopback-only and leaves completion to real Tower physics",async()=>{
  const tower=await read("mini-sim/tower/assets/js/tower.js"),runner=await read("scripts/minisim-local-transitions-playwright.mjs");
  const start=tower.indexOf("      window.BCMTowerAPI.stageTransitionFinalDrop ="),end=tower.indexOf("      window.BCMTowerAPI.getTransitionState",start);
  assert.ok(start>0&&end>start);
  assert.match(tower.slice(start-650,start),/\["127\.0\.0\.1", "localhost"\]\.includes\(location\.hostname\)/);
  assert.match(tower.slice(start-650,start),/bcm_qa_transition_cycle/);
  const source=tower.slice(start,end);
  const window={BCMTowerAPI:{}};
  const players=[{finished:false,grounded:true},{finished:false,grounded:true}];
  const landing={level:0,object:"landing",sector:3};
  new Function("window","players","tower","mode","gameStarted","ascentMode","towerInputSuppressed","doorTransit","clearControls","sectorWidth","playerWallRadius","cellWorldY",source)
    (window,players,{cells:new Map([["landing",landing]])},"multi",true,false,()=>false,[null,null],()=>{},()=>.5,12,()=>-20);
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(0,true),false,"descent cannot use upper exit");
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(0),true);
  assert.equal(players[0].finished,false);
  assert.equal(players[0].grounded,false);
  assert.equal(players[0].angle,1.5);
  assert.equal(players[0].y,-18.6);
  assert.equal(players[0].fallStartY,players[0].y);
  assert.equal(players[1].grounded,true);
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(2),false);
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(-1),false);
  players[0].finished=true;
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(0),false);
  assert.equal(window.BCMTowerAPI.stageTransitionFinalDrop(1),true);
  assert.equal(players[1].finished,false);
  const upper={level:12,object:"landing",sector:7};
  const ascentPlayers=[{finished:false,grounded:true},{finished:false,grounded:true}];
  const ascentWindow={BCMTowerAPI:{}};
  new Function("window","players","tower","mode","gameStarted","ascentMode","towerInputSuppressed","doorTransit","clearControls","sectorWidth","playerWallRadius","cellWorldY",source)
    (ascentWindow,ascentPlayers,{levels:13,cells:new Map([["landing",landing],["upper",upper]])},"multi",true,true,()=>false,[null,null],()=>{},()=>.5,12,cell=>cell.level*2);
  assert.equal(ascentWindow.BCMTowerAPI.stageTransitionFinalDrop(0),false,"ascent cannot use lower exit");
  assert.equal(ascentWindow.BCMTowerAPI.stageTransitionFinalDrop(0,true),true);
  assert.equal(ascentPlayers[0].y,25.4);
  assert.equal(ascentPlayers[0].angle,3.5);
  assert.equal(ascentPlayers[0].finished,false);
  assert.equal(ascentPlayers[1].grounded,true);
  assert.equal(ascentWindow.BCMTowerAPI.stageTransitionFinalDrop(1,true),true);
  assert.equal(ascentPlayers[1].finished,false);
  assert.doesNotMatch(source,/\.finished\s*=|dispatchEvent|beginFirstPlanetHandoff/);
  assert.doesNotMatch(runner,/dispatchEvent\(new CustomEvent\("bcm:tower:planet-(?:preload|ready)"/);
  assert.match(runner,/state\.finished\[0\] && !state\.finished\[1\] && !state\.handoff/);
  assert.match(runner,/state\.finished\.every\(Boolean\) && state\.handoff && !state\.framePending/);
  assert.match(runner,/ascent\.planetChildren === 0/);
  assert.doesNotMatch(runner,/dispatchEvent\(new CustomEvent\("bcm:tower:space-return"/);
  assert.match(runner,/stageTransitionFinalDrop\(0,true\)/);
  assert.match(runner,/stageTransitionFinalDrop\(1,true\)/);
  assert.match(runner,/physicalReturn\.state\.exitLevels\.every\(level=>level===physicalReturn\.state\.levels-1\)/);
  assert.match(runner,/physicalReturn\.video\.rewind>\.25/);
  assert.match(runner,/physicalReturn\.video\.width>0/);
});
