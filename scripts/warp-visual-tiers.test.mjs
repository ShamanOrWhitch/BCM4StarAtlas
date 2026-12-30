import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { Script } from "node:vm";

const warp = await readFile(new URL("../mini-sim/assets/js/deep-space-warp.js", import.meta.url), "utf8");
const plugin = await readFile(new URL("../mini-sim/bcm-mini-sim.php", import.meta.url), "utf8");
const qa = await readFile(new URL("../scripts/minisim-local-qa.test.mjs", import.meta.url), "utf8");
const css = await readFile(new URL("../mini-sim/assets/css/mini-sim.css", import.meta.url), "utf8");

function section(source, startMarker, endMarker) {
  const start = source.indexOf(startMarker);
  assert.notEqual(start, -1, `missing source marker: ${startMarker}`);
  const end = source.indexOf(endMarker, start + startMarker.length);
  assert.notEqual(end, -1, `missing source marker: ${endMarker}`);
  return source.slice(start, end);
}


test("Warp Drive slot sizes map the intense rail look to XX-Small", () => {
  const start = warp.indexOf("function warpVisualClassForSlotSize(slotSize)");
  const end = warp.indexOf("\n    function currentWarpDriveSlotSize()", start);
  assert.ok(start >= 0 && end > start, "slot-to-class mapper should exist");
  const mapper = new Script(warp.slice(start, end) + "\nwarpVisualClassForSlotSize;").runInNewContext();

  assert.equal(mapper("XX-Small"), 2);
  assert.equal(mapper("XXS"), 2);
  assert.equal(mapper("X-Small"), 1);
  assert.equal(mapper("Small"), 1);
  assert.equal(mapper("MEDIUM"), 3);
  assert.equal(mapper("Large"), 3);
  assert.equal(mapper("Class 8"), 3);
  assert.equal(mapper("unknown"), 1);
  assert.match(warp, /config\.warpDriveSlotSize \|\| root\.dataset\.warpDriveSlotSize \|\| "x-small"/);
});

test("Tube view exposes three selectable visual classes; Class IV remains disabled", () => {
  for (const tier of [1, 2, 3]) assert.ok(warp.includes('data-warp-tier="' + tier + '"'));
  assert.match(warp, /data-warp-tier="4"[^>]*disabled/);
  assert.match(warp, /data-warp-tier-preview aria-label="Выбор оформления Warp"/);
  assert.match(warp, /Keep the established 12 longitudinal frame lines/);
  assert.doesNotMatch(warp, /Circumferential rings and seams make the enclosing cylinder legible/);
  assert.match(warp, /window\.BCMDeepSpaceWarpPreviewClass = setWarpVisualPreviewClass/);
  assert.match(warp, /function activeWarpVisualClass\(\)[\s\S]*?Number\(state\.warpPreviewClass\) \|\| Number\(state\.warpVisualClass\)/);
  const orderCode=section(warp,"const WARP_VIEW_ORDER =","    const state = {");
  const previewCode=section(warp,"function activeWarpVisualClass()","    function hashSeed(");
  const fixture=new Function("const window={};const state={warpVisualClass:1};let effects=0;const warpApplyEffectLevel=()=>effects++;const warpTierButtons=[1,2,3,4].map(n=>({n,style:{},attrs:{},getAttribute(){return n},setAttribute(k,v){this.attrs[k]=v},addEventListener(k,fn){this.click=fn}}));"+orderCode+previewCode+";return {window,state,buttons:warpTierButtons,effects:()=>effects};")();
  for(const [view,cls] of [[1,2],[2,3],[3,1]]){
    fixture.buttons[view-1].click();
    assert.equal(fixture.window.BCMDeepSpaceWarpViewOrder().visualClass,cls);
    assert.equal(fixture.window.BCMDeepSpaceWarpViewOrder().view,view);
    assert.equal(fixture.state.warpPreviewClass,cls);
    assert.equal(fixture.buttons.filter(b=>b.attrs["aria-pressed"]==="true").length,1);
    assert.equal(fixture.buttons[view-1].attrs["aria-pressed"],"true");
  }
  for(const bad of [4,0,99,NaN]){
    assert.equal(fixture.window.BCMDeepSpaceWarpPreviewClass(bad),1);
    assert.equal(fixture.state.warpPreviewClass,1);
  }
  assert.equal(fixture.effects(),3,"invalid views must not change effects");
  assert.match(warp, /state\.warpPreviewClass = null;\s*updateWarpTierPreviewButtons\(\);\s*tubeResult\.hidden/);
});

test("Warp keeps uncluttered longitudinal strips and clearly visible collision hazards", () => {
  const start = warp.indexOf("function drawTubeTunnel");
  const end = warp.indexOf("function drawBackdrop", start);
  assert.ok(start >= 0 && end > start, "Tube drawing function should exist");
  const draw = warp.slice(start, end);
  const updateStart = warp.indexOf("function updateTube(dt, now)");
  const updateEnd = warp.indexOf("window.BCMDeepSpaceWarpToggle", updateStart);
  const update = warp.slice(updateStart, updateEnd);

  assert.match(draw, /for \(let seam = 0; seam < 12; seam \+= 1\)/);
  assert.match(draw, /theta \+ \(d - 0\.92\) \* 0\.36/);
  assert.doesNotMatch(draw, /for \(let seam = 0; seam < 24/);
  assert.doesNotMatch(draw, /for \(let ring = 0; ring < 17/);
  assert.doesNotMatch(draw, /railCount|railSpin|pulseDepth/);
  // Compare the real renderer's painted arcs/teeth with physical collision.
  const geometryCode=section(warp,"function warpLayerGeometry(","    // A finite depth obstacle");
  const angleCode=section(warp,"function angleDifference(","    // ---------------------------------------------------------------------");
  const paintCode=section(draw,"      const routeProgress = warpObstacleProgress(state.elapsed);","      // The ship rides the wall.");
  const sample=new Function("layer","time",angleCode+geometryCode+
    "const arcs=[],teeth=[];let path=[];const g={beginPath(){path=[]},moveTo(x,y){path.push([x,y])},lineTo(x,y){path.push([x,y])},closePath(){},fill(){teeth.push({path:path.slice(),color:this.fillStyle})},stroke(){},arc(){}};const state={elapsed:time,layers:[layer]};const warpObstacleProgress=()=>0;const radiusX=()=>100;const point=(d,a,extra=0)=>({x:(100+extra)*Math.cos(a),y:(100+extra)*Math.sin(a)});const centerX=()=>0,centerY=()=>0;const drawArc=(d,lo,hi,color,width)=>arcs.push({lo,hi,color,width});"+paintCode+
    ";return {arcs,teeth,geometry:warpLayerGeometry(layer,time),hit:a=>warpHazardHit(layer,a,time,0)};");
  for(const type of ["gate","splitGate","iris"]){
    const r=sample({type,at:5,progress:.1,safeAngle:0,alternateAngle:Math.PI,gapHalf:.8,motionAmp:.3,motionSpeed:1},5.2);
    const arcs=r.arcs.filter(a=>a.color!=="rgba(130,255,216,0.86)");
    assert.ok(arcs.length>0);
    assert.ok(arcs.every(a=>a.hi>a.lo&&a.hi-a.lo<=Math.PI*2/32+1e-9&&a.width>=5));
    for(const a of arcs)assert.ok(r.hit((a.lo+a.hi)/2),"painted wall must be blocked");
    for(const gap of r.geometry.gaps)assert.equal(r.hit(gap.angle),false,"rendered opening must be traversable");
    const span=r.geometry.gaps.reduce((sum,g)=>sum+2*g.half,0);
    const painted=arcs.reduce((sum,a)=>sum+a.hi-a.lo,0);
    assert.ok(painted>=Math.PI*2-span-arcs.length*.024-1e-8);
  }
  for(const type of ["spikes","driftSpikes"]){
    const r=sample({type,at:5,progress:.1,blockedAngles:[0,2],obstacleWidth:.2,motionAmp:.3,motionSpeed:1},5.2);
    assert.equal(r.teeth.length,2);
    for(const [i,t] of r.teeth.entries()){
      assert.equal(t.path.length,3);
      const tip=t.path[1],angle=Math.atan2(tip[1],tip[0]);
      assert.ok(Math.hypot(...tip)<Math.hypot(...t.path[0]));
      assert.ok(Math.abs(Math.atan2(Math.sin(angle-r.geometry.blocked[i].angle),Math.cos(angle-r.geometry.blocked[i].angle)))<1e-8);
      assert.ok(r.hit(angle));
      assert.ok(t.color.startsWith("rgba(255,"));
    }
  }
  const sweeper=sample({type:"sweeper",at:5,progress:.1,sweepAngle:0,sweepSpeed:.2,obstacleWidth:.2},5.2);
  assert.equal(sweeper.arcs.length,2);
  assert.ok(sweeper.arcs.every(a=>a.color==="rgba(255,112,86,0.98)"&&sweeper.hit((a.lo+a.hi)/2)));
  for(const type of ["boost","launcher"]){
    const r=sample({type,at:5,progress:.1,safeAngle:1},5.2);
    assert.equal(r.arcs.length,1);
    assert.equal(r.geometry.pickup.angle,1);
    assert.ok(!r.hit(1));
  }
  assert.doesNotMatch(draw, /Two longitudinal guide-lines mark the safe opening/);
  assert.doesNotMatch(draw, /const chevron = point\(/);
  assert.doesNotMatch(draw, /const gateMark = point\(/);
  assert.match(draw, /const routeProgress = warpObstacleProgress\(state\.elapsed\)/);
  assert.match(update, /advanceWarpLayer\(layer,previousElapsed,state.elapsed,previousAngle,playerAngle,angleAt\)/);
  const collide=new Function(angleCode+section(warp,"function warpLayerGeometry(","    function tubeSectionBlend(")+
    section(warp,"function warpLayerCrossing(","    function warpSteerStep(")+";return advanceWarpLayer;")();
  for(const layer of [
    {type:"gate",safeAngle:0,gapHalf:.8},
    {type:"sweeper",sweepAngle:0,sweepSpeed:0,obstacleWidth:.2},
    {type:"spikes",blockedAngles:[0],obstacleWidth:.2},
    {type:"boost",safeAngle:0},{type:"launcher",safeAngle:0}
  ]){
    const angle=layer.type==="gate"?Math.PI:0;
    const outcome=collide({...layer,at:5,halfWindow:.1},4.8,5.2,angle,angle);
    assert.ok(outcome);
    if(["boost","launcher"].includes(layer.type))assert.equal(outcome.collected,true);
    else assert.equal(outcome.hit,true);
  }
  assert.match(warp, /state\.tubeTravel \+= dt \* speed \* 1\.48/);
  assert.match(warp, /window\.BCMDeepSpaceWarpSetDriveSlot = \(slotSize\) =>/);
});

test("Warp starts at 4x, reaches 24x, boosts up to 30x and keeps the 42-second course", () => {
  const start = warp.indexOf("function warpNormalizedTime");
  const end = warp.indexOf("function tubeSectionBlend", start);
  assert.ok(start >= 0 && end > start, "Warp speed helpers should exist");
  const speed = new Script(warp.slice(start, end) + "\n({ warpSpeedMultiplier, warpCourseProgress, warpPilotSpeed, buildWarpCourse });")
    .runInNewContext({ WARP_DURATION: 42 });
  assert.equal(speed.warpSpeedMultiplier(0), 4);
  assert.equal(speed.warpSpeedMultiplier(42), 24);
  assert.equal(speed.warpPilotSpeed(0, false, 0.76), 4);
  assert.equal(speed.warpPilotSpeed(42, false, 1.14), 24);
  assert.equal(speed.warpPilotSpeed(42, true, 1.14), 30);
  assert.equal(speed.warpCourseProgress(0), 0);
  assert.equal(speed.warpCourseProgress(42), 1);
  assert.match(warp, /const WARP_DURATION = 42;/);
  for(let i=1;i<=42;i++) assert.ok(speed.warpSpeedMultiplier(i)>speed.warpSpeedMultiplier(i-1));
  const layers=speed.buildWarpCourse(()=>0.5);
  assert.equal(layers.length,24);
  assert.ok(layers.every((l,i)=>i===0 || l.at-layers[i-1].at>1.4));
  assert.match(warp, /const speed = warpPilotSpeed\(state.elapsed, boosted,/);
  assert.match(warp, /tubeMeta\.textContent[\s\S]{0,180}"SPEED " \+ speed\.toFixed\(1\)/);
  assert.match(warp, /if \(distance > 0\.36 \|\| distance <= 0\) return null/);
  assert.match(warp, /return Math\.min\(1, 0\.055 \/ \(distance \+ 0\.05\)\)/);
});

test("Warp directional flow animates the original longitudinal frame lines without adding marks", () => {
  const frame = warp.slice(warp.indexOf("function drawBackdrop(now)"), warp.indexOf("function updateTube(dt, now)"));
  assert.ok(!frame.includes("reverseStreaks"));
  assert.ok(!frame.includes("const length = 2 + star.z * 22"));

  const tunnel = section(warp, "function drawTubeTunnel", "function drawBackdrop");
  assert.ok(tunnel.includes("const flowDirection = warpSpace.warpSpaceDirectionFor(visualClass, spaceProfile)"));
  assert.ok(warp.includes("var reversedByClass = (Number(visualClass) || 1) === 2"));
  assert.ok(warp.includes("return reversedByClass !== reversedByProfile ? -1 : 1"));
  assert.ok(tunnel.includes("const t = Number(state.tubeTravel || 0) * flowDirection"));
  assert.ok(tunnel.includes("const shimmerTime = Number(state.tubeShimmerTime || 0) * flowDirection"));
  assert.ok(tunnel.includes("const flowPhase = ((t * 0.052 + 0.12) % 1 + 1) % 1"));
  assert.ok(tunnel.includes("const axialRoll = Number(state.tubeRoll || 0) + Math.sin(state.elapsed * 0.8) * 0.20")); // axial and longitudinal flow are independent
  assert.ok(tunnel.includes("const flowPulsePosition = 1 - flowPhase"));
  assert.ok(tunnel.includes("for (let seam = 0; seam < 12; seam += 1)"));
  assert.ok(tunnel.includes("const flowGradient = g.createLinearGradient(frameStart.x, frameStart.y, frameEnd.x, frameEnd.y)"));
  assert.ok(tunnel.includes("flowGradient.addColorStop(flowPulsePosition, pulseColor)"));
  assert.ok(tunnel.includes("g.strokeStyle = flowGradient"));
  assert.ok(!tunnel.includes("g.setLineDash"));
  assert.ok(!tunnel.includes("g.lineDashOffset"));
  assert.ok(!tunnel.includes("const bandCount = 14"));
  assert.ok(!tunnel.includes("bandFlowPhase"));
  assert.ok(!tunnel.includes("drawArc(depth, 0, Math.PI * 2, color"));
  assert.ok(!tunnel.includes("streakPhase"));
  assert.ok(!tunnel.includes("streakStart"));
  assert.ok(!tunnel.includes("axialFlowPhase"));
});
test("Warp draws a real 2D SAGE coordinate plane and a separate sector-location layer", () => {
  assert.match(warp, /class="bcm-warp-galaxy-map" data-warp-galaxy-map/);
  assert.match(warp, /function renderGalaxyMap\(\)/);
  assert.match(warp, /SAGE_STAR_REFERENCE_POINTS/);
  assert.match(warp, /SAGE_CSS_REFERENCE_POINTS/);
  assert.ok(warp.includes('{ id: "mud-css", name: "MUD"'));
  assert.ok(warp.includes('{ id: "oni-css", name: "ONI"'));
  assert.ok(warp.includes('{ id: "ustur-css", name: "Ustur"'));
  assert.ok(warp.includes('<i class="is-css"></i> ФРАКЦИИ'));
  assert.doesNotMatch(warp, /name: "(?:MUD|ONI|Ustur) CSS"/);
  assert.match(warp, /nav\.adapter\.sectors/);
  const renderCode=section(warp,"function renderGalaxyMap()","    function setGalaxyMapZoom(");
  const runMap=new Function("core","zoom", "const events=[];const noop=()=>{};const g={setTransform:noop,clearRect:noop,strokeRect:noop,save:noop,restore:noop,beginPath:noop,rect:noop,clip:()=>events.push({kind:'clip'}),moveTo:noop,lineTo:noop,stroke:noop,closePath:noop,fill:noop,fillRect(x,y,w,h){events.push({kind:'rect',x,y,w,h,color:this.fillStyle})},arc(x,y,r){events.push({kind:'arc',x,y,r})},fillText(label){events.push({kind:'label',label})}};const galaxyMap={getBoundingClientRect:()=>({width:375,height:300})},galaxyMapCtx=g,galaxyMapZoom=zoom,window={BCMSageMapCore:core},GALAXY_MAP_ZOOM_LEVELS=[1,2,4,8],galaxyMapZoomLevel={},galaxyMapZoomOut={},galaxyMapZoomIn={},galaxyMapStatus={};let galaxyMapPoints=[],galaxyCurrentPoint=null,mapBrowse=false;const current={id:'here',x:10,y:20},target={id:'there',x:12,y:20};const state={nav:{live:true,current,targets:[target],adapter:{sectors:[current,target]}},target};const normalizeSector=s=>s;const SAGE_STAR_REFERENCE_POINTS=[[1,2],[3,4]],SAGE_CSS_REFERENCE_POINTS=[{id:'mud-css',name:'MUD',x:-5,y:0,color:'#fff'}];const renderSectorLocations=s=>events.push({kind:'local',id:s.id});"+renderCode+";renderGalaxyMap();return {events,points:galaxyMapPoints,current:galaxyCurrentPoint,status:galaxyMapStatus.textContent};");
  for(const core of [null,{stars:[{x:1,y:2,name:"A"},{x:3,y:4,name:"B"}],css:[{id:"mud",faction:"MUD",x:-5,y:0}],starColor:()=>"#fff",starRadius:()=>2,factionTone:()=>"#fff"}]){
    const r=runMap(core,1),close=runMap(core,4);
    assert.equal(r.events.filter(e=>e.kind==="rect"&&e.w===2&&e.h===2).length,2,"both adapter sectors drawn");
    assert.equal(r.events.filter(e=>e.kind==="arc").length,5,"two stars, faction, target and current");
    assert.ok(r.events.some(e=>e.kind==="label"&&e.label==="MUD"));
    assert.ok(r.events.some(e=>e.kind==="clip"));
    assert.ok(r.events.some(e=>e.kind==="local"&&e.id==="there"));
    assert.equal(r.points.length,1,"only reachable targets selectable");
    assert.ok(close.points[0].x-close.current.x>r.points[0].x-r.current.x,"zoom increases spacing");
  }
  assert.match(warp, /SAGE XY/);
  assert.match(warp, /−50 … \+50/);
  assert.match(warp, /data-warp-map-zoom-in/);
  assert.match(warp, /const GALAXY_MAP_ZOOM_LEVELS = \[1, 2, 4, 8\]/);
  assert.match(warp, /const centerX = zoom > 1/);
  assert.match(warp, /g\.clip\(\)/);
  assert.match(warp, /galaxyMapZoom >= 4 \|\| currentDistance > 9/);
  const clickCode=section(warp,'galaxyMap?.addEventListener("click",','    let previewedSectorId');
  const click=new Function("zoom","browse","x","y","const calls=[];const state={nav:null},freeCellAt=()=>null,chooseFree=s=>calls.push('free:'+s.id);const galaxyMapZoom=zoom,mapBrowse=browse,galaxyCurrentPoint={x:0,y:0},galaxyMapPoints=[{x:5,y:0,sector:{id:'neighbor'}}];const selectTarget=s=>calls.push('warp:'+s.id),enterSectorFromMap=s=>calls.push('browse:'+s.id);const galaxyMap={getBoundingClientRect:()=>({left:0,top:0}),focus:()=>calls.push('focus'),addEventListener(_type,fn){fn({clientX:x,clientY:y})}};"+clickCode+";return calls[0];");
  assert.equal(click(1,false,5,0),"focus");
  assert.equal(click(8,false,0,0),"focus","the ship itself is not a jump target");
  assert.equal(click(8,false,2,0),"focus");
  assert.equal(click(8,false,2.5,0),"focus","ambiguous midpoint must not arm a jump");
  assert.equal(click(8,false,3,0),"warp:neighbor");
  assert.equal(click(8,true,0,0),"browse:neighbor","sector browser still lets the pilot inspect local landmarks");
  assert.equal(click(4,false,5,0),"warp:neighbor");
  assert.equal(click(4,false,21,0),"focus");
  assert.equal(click(1,true,26,0),"browse:neighbor");
  assert.equal(click(1,true,28,0),"focus");
  assert.match(warp, /function renderSectorLocations\(sector\)/);
  assert.match(warp, /local-asteroid-complex/);
  assert.match(warp, /akenat-planet/);
  assert.match(warp, /Pearce/);
  assert.match(warp, /Ioki/);
  assert.match(warp, /Deep Space · внешняя зона/);
  assert.doesNotMatch(warp.slice(warp.indexOf("function renderGalaxyMap"), warp.indexOf("galaxyMap?.addEventListener")), /for \(let arm = 0; arm < 4/);
  assert.match(warp, /renderGalaxyMap\(\);\s*focusInitialMapChoice\(\)/);
  assert.match(warp, /engine\.releaseFlightPointerLock\(\)/);
  assert.match(warp, /function focusInitialMapChoice\(\)/);
  assert.match(warp, /const step = MAP_KEY_STEPS\[event\.code\]/);
  assert.match(warp, /padStepTarget\(step\[0\], step\[1\]\)/);
  assert.match(css, /bcm-warp-galaxy-map-tools/);
  assert.match(css, /data-warp-map-zoom-level/);
});

test("Warp navigation preview exposes all eight adjacent SAGE XY sectors", () => {
  const start = warp.indexOf("const SAGE_SECTOR_NEIGHBOR_OFFSETS = [");
  const end = warp.indexOf("];", start);
  assert.ok(start >= 0 && end > start, "shared eight-way neighbor offsets should exist");
  const offsets = new Function("return " + warp.slice(start + "const SAGE_SECTOR_NEIGHBOR_OFFSETS = ".length, end + 1))();
  assert.equal(offsets.length, 8);
  assert.equal(new Set(offsets.map(([x, y]) => x + "," + y)).size, 8);
  assert.ok(offsets.some(([x, y]) => x !== 0 && y !== 0), "diagonal sectors must be included");
  assert.ok(offsets.every(([x, y]) => Math.abs(x) <= 1 && Math.abs(y) <= 1 && (x !== 0 || y !== 0)));
  const navigation = section(warp, "function readNavigation()", "function navigationAfterArrival(sector)");
  assert.match(navigation, /targets: withCoordinateRings\(current, \[\]\)/);
  assert.match(navigation, /withCoordinateRings\(current, targets\)/);
  assert.match(warp, /const SAGE_SECTOR_SPAN = 2/);
  const arrival = section(warp, "function navigationAfterArrival(sector)", "function sectorText(sector)");
  assert.match(arrival, /withCoordinateRings\(origin, \[\]\)/);
  assert.match(arrival, /withCoordinateRings\(current, targets\.filter/);
  assert.match(warp, /ring > 1 \? "NEXT" : "WARP →"/);
  assert.doesNotMatch(warp, /targets: \[\[-1, 0\], \[1, 0\], \[0, -1\], \[0, 1\]\]/);
});

test("Galaxy local map combines all supplied mechanics arrays instead of stopping at the first", () => {
  const local = section(warp, "function renderSectorLocations(sector)", "function renderGalaxyMap()");
  assert.match(local, /const provided = locationKeys\.flatMap\(\(key\) => Array\.isArray\(raw\[key\]\) \? raw\[key\] : \[\]\)/);
  assert.doesNotMatch(local, /if \(Array\.isArray\(raw\[key\]\)\) \{ provided = raw\[key\]; break; \}/);
  assert.match(local, /const seenProvidedLocations = new Set\(\)/);
  assert.match(local, /seenProvidedLocations\.has\(key\)/);

  const keys = ["gameLocations", "localLocations", "pointsOfInterest", "activities", "mechanics"];
  const raw = {
    gameLocations: ["A", "B", "C", "D"],
    mechanics: ["E", "F", "G", "H"]
  };
  const combine = new Function("keys", "raw", "return keys.flatMap((key) => Array.isArray(raw[key]) ? raw[key] : []);");
  assert.equal(combine(keys, raw).length, 8, "all eight adapter-provided entries must survive across separate arrays");
});

test("Mini-Sim doesn't relock the mouse or consume flight keys on the Warp map", async () => {
  const mini = await readFile(new URL("../mini-sim/assets/js/mini-sim.js", import.meta.url), "utf8");
  const pointer=section(mini,"function requestPointerFlight(","  function disarmPointerFallback(");
  const click=mini.match(/canvas\.addEventListener\("click", \(\) => \{ requestPointerFlight\(true\); \}\);/)?.[0];
  assert.ok(click,"canvas click must route through the guarded pointer helper");
  const press=section(mini,'window.addEventListener("keydown", (e) => {','    window.addEventListener("keyup"');
  const check=new Function("open","settingsOpen","touch","code",
    "let lock=0,prevent=0,warp=0;const holdHasFlight=()=>null;const root={classList:{contains:n=>n==='bcm-warp-open'&&open}},settings={open:settingsOpen},tactics={active:false},running=true,externalPause=false,transitionBusy=false,keys={},canvas={requestPointerLock(){lock++},addEventListener(_type,fn){fn()}},document={getElementById:()=>null},navigator={maxTouchPoints:touch?1:0},window={BCMDeepSpaceWarpToggle:()=>warp++,addEventListener(_type,fn){fn({code,preventDefault(){prevent++}})}},modeMenu=null;let pointerLocked=false,pointerLockBlocked=false,pointerFallbackArmed=false,pointerLockPending=false;"+pointer+click+press+";return {lock,prevent,warp,keys};");
  for(const key of ["KeyW","KeyA","KeyD","Space","KeyV","Enter","Escape"]){
    const r=check(true,false,false,key);
    assert.equal(r.lock,0);
    assert.equal(r.warp,0);
    assert.equal(Object.keys(r.keys).length,0);
    assert.equal(r.prevent,key==="Escape"?0:1);
  }
  assert.equal(check(false,true,false,"KeyW").lock,0);
  assert.equal(check(false,false,true,"KeyW").lock,0);
  assert.equal(check(false,false,false,"KeyW").lock,1,"normal flight click requests pointer lock");
});

test("Mini-Sim cache/version contracts are synchronized", () => {
  const miniVersion = plugin.match(/Version:\s+([0-9.]+)/)?.[1];
  assert.ok(miniVersion, "Mini-Sim PHP header exposes a version");
  assert.ok(plugin.includes(`BCM_MINI_SIM_VERSION', '${miniVersion}'`));
  assert.ok(plugin.includes(`SPACE LABYRINTH — ${miniVersion}`));
  assert.ok(qa.includes("const miniVersion = miniPhp.match"));
});


test("Dec09 Warp sketch resolver chooses canonical directory over duplicate basenames", () => {
 const source=section(warp,"    function warpSketchUrl(","    function warpSketchName(");
 const run=config=>new Script(source+"\nwarpSketchUrl('01-star-tunnel.svg')").runInNewContext({config,warpSketchBaseUrl:()=>config.warpSketchBaseUrl||"/canonical/"});
 const duplicate={name:"js/scetchs/01-star-tunnel.svg",url:"/wrong/"},canonical={name:"scetchs/01-star-tunnel.svg",url:"/right/"};
 assert.equal(run({assets:[duplicate,canonical]}),"/right/");
 assert.equal(run({assets:[canonical,duplicate]}),"/right/");
 assert.equal(run({assets:[duplicate]}),"/canonical/01-star-tunnel.svg");
 assert.equal(run({assets:[canonical],warpSketchBaseUrl:"/custom/"}),"/custom/01-star-tunnel.svg");
 assert.equal(run({assets:[{url:"https://example.test/plugin/assets/scetchs/01-star-tunnel.svg?cache=1"}]}),"https://example.test/plugin/assets/scetchs/01-star-tunnel.svg?cache=1");
});

test("successive Warp launches reverse axial roll without reversing forward travel", () => {
  const launchRoll = warp.match(/^\s*state\.tubeRollDirection = .*;$/m)?.[0] || "";
  const tickRoll = warp.match(/^\s*state\.tubeRoll = Number\(state\.tubeRoll.*;$/m)?.[0];
  assert.ok(tickRoll);
  const run = new Script(`((warpRun) => {
    const state = { tubeRoll: 0, elapsed: 0 };
    const dt = 1, rollRates = [1], tubeSectionBlend = () => ({ value: 1 });
    ${launchRoll}
    ${tickRoll}
    return state.tubeRoll;
  })`).runInNewContext();
  assert.ok(run(1) > 0);
  assert.equal(run(2), -run(1));
  assert.equal(run(3), run(1));
  assert.match(warp, /state\.tubeTravel \+= dt \* speed \* 1\.48/);
});

// Full launch and actual update/render geometry, with unrelated engine services stubbed.
function sampleWarpRoll(source, classes, profiles, hasSession=true) {
  const part=(a,b)=>{
    const start=source.indexOf(a),end=source.indexOf(b,start+a.length);
    if(start<0||end<0)throw Error("missing "+a+" / "+b);
    return source.slice(start,end);
  };
  const launch=part("    function showTube() {","    // ---- щит от камней");
  const tick=part("    function updateTube(dt, now) {","      const routeProgress = warpObstacleProgress(state.elapsed);")+"\n}";
  const render=part("    function drawTubeTunnel(g, w, h, now) {","      const drawArc =")+
    "\nreturn {axialRoll,twist:twistAt(0.92),point:point(0.92,0,0),center:{x:centerX(0.92),y:centerY(0.92)},rx:radiusX(0.92),ry:radiusY(0.92),flowDirection};\n}";
  const math=part("    function warpNormalizedTime(","    function warpObstacleProgress(")+
    part("    function tubeSectionBlend(","    function angleDifference(")+
    part("  function warpSpaceDirectionFor(","  /* Тир качества.")+
    part("    function warpTubeTurn(","    // Плотность поля:");
  const pre=`
    const WARP_DURATION=42;
    const window=hasSession?{BCMMiniSimSession:{locationSeeds:{warp:123},runCounters:{}}}:{};
    const performance={now:()=>0}, state={mode:"map",nav:{current:{id:"origin"}},target:{id:"next",x:1,y:2},tilt:{},touch:{}};
    let visualClass=1,profile={},warpAsteroidShieldAt;
    let fuelSpent=0;
    const noop=()=>{}, el={classList:{add:noop,remove:noop}};
    const root={querySelector:()=>null}, selectedElement=null,startButton={},tiltButton=el,tubeTitle={},tubeResult={},tubeView={},mapView={},overlay=el,mobileRenderTarget=false;
    const runtime={scene:{},ship:{position:{clone:()=>({})},quaternion:{clone:()=>({})}}};
    const api=()=>({getRuntime:()=>runtime}),warpFuelCost=()=>1,warpFuelEnough=()=>true,warpFuelNow=()=>100,warpSpendFuel=n=>fuelSpent+=n;
    const warpApplyEffectLevel=noop,hashSeed=s=>String(s).length,randomFrom=()=>()=>.5,buildWarpCourse=()=>[],updateWarpTierPreviewButtons=noop,syncWarpTouchControls=noop,warpSubscribeAsteroidShield=noop,enableWarpTilt=noop,resizeBackdrop=noop,startBackdropLoop=noop,warpPrepareNextLocation=noop,warpGuardShapes=noop;
    const activeWarpVisualClass=()=>visualClass,warpSpaceProfile=()=>profile;
    const warpSpace={warpSpaceDirectionFor,warpSpaceDirectionRamp:(_old,target)=>target};
  `;
  const post=`
    const results=[];
    for(let run=0;run<classes.length;run++){
      state.mode="map";state.arrivalPending=null;state.target={id:"next"+run,x:run+1,y:2};
      visualClass=classes[run];profile={reverseMotion:profiles[run]};
      showTube();
      if(state.mode!=="tube")throw Error("launch failed");
      const initial=drawTubeTunnel({},375,812,0);
      let last=initial,wrongFrames=0;
      for(let frame=1;frame<=60;frame++){
        updateTube(1/60,frame*1000/60);
        const next=drawTubeTunnel({},375,812,frame*1000/60);
        const direction=state.tubeRollDirection;
        if((next.twist-last.twist)*direction<=0)wrongFrames++;
        last=next;
      }
      const geometryAngle=Math.atan2((last.point.y-last.center.y)/last.ry,(last.point.x-last.center.x)/last.rx);
      const initialAngle=Math.atan2((initial.point.y-initial.center.y)/initial.ry,(initial.point.x-initial.center.x)/initial.rx);
      results.push({direction:state.tubeRollDirection,flow:last.flowDirection,axial:last.axialRoll-initial.axialRoll,geometry:geometryAngle-initialAngle,wrongFrames,travel:state.tubeTravel,counter:window.BCMMiniSimSession?.runCounters.warp??state.localRunCounters?.warp??null,fuelSpent});
    }
    return results;
  `;
  return new Function("classes","profiles","hasSession",pre+"\n"+math+"\n"+launch+"\n"+tick+"\n"+render+"\n"+post)(classes,profiles,hasSession);
}
test("successive real launches reverse the rendered tube seam even when class/profile flow reverses",()=>{
  for(const [classes,profiles,session] of [[[1,2,3],[false,false,true],true],[[2,2],[true,false],true],[[1,1],[false,false],false]]){
    const runs=sampleWarpRoll(warp,classes,profiles,session);
    for(const [i,run] of runs.entries()){
      const direction=i%2?-1:1;
      assert.equal(run.counter,i+1);
      assert.equal(run.fuelSpent,i+1);
      assert.equal(run.direction,direction);
      assert.equal(Math.sign(run.axial),direction);
      assert.equal(Math.sign(run.geometry),direction,"visible geometry must alternate");
      assert.equal(run.wrongFrames,0,"wobble must not reverse visible rotation in the first second");
      assert.ok(run.travel>0,"forward travel must stay positive");
    }
  }
});
