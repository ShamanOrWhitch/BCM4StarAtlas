import { readFileSync } from "node:fs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
// 0.16.x: the Ring runtime moved out of deep-space-warp.js into ring-platformer.js (Dr Arena); read both.

const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const [mini, warp, location, hull, css, php, qa, browserWorkflow, regressionWorkflow] = await Promise.all([
  read("mini-sim/assets/js/mini-sim.js"),
  Promise.all([read("mini-sim/assets/js/deep-space-warp.js"), read("mini-sim/assets/js/ring-platformer.js")]).then((parts) => parts.join("\n")),
  read("mini-sim/assets/js/asteroid-maze-location.js"),
  read("mini-sim/assets/js/hull-dive.js"),
  read("mini-sim/assets/css/mini-sim.css"),
  read("mini-sim/bcm-mini-sim.php"),
  read("scripts/minisim-local-qa.test.mjs"),
  read(".github/workflows/minisim-browser-qa.yml"),
  read(".github/workflows/minisim-regression.yml")
]);

test("RU/EN menu and Enter language toggle are wired to a persistent selection", () => {
  assert.match(mini, /const uiText = \{\s*ru:/);
  assert.match(mini, /en:\s*\{/);
  assert.match(mini, /data-language-option="ru"/);
  assert.match(mini, /data-language-option="en"/);
  assert.match(mini, /localStorage\.setItem\("bcm-mini-sim-language", language\)/);
  assert.match(mini, /if \(!running\)\s*\{\s*setInterfaceLanguage\(interfaceLanguage === "ru" \? "en" : "ru"\)/);
  assert.match(mini, /applyLanguage\(\)/);
});

test("Panda dialogue carries flight and Warp controls without a separate right-side panel", () => {
  assert.match(mini, /id = "bcm-comic-dialogs"/);
  assert.match(mini, /data-dialog-box="operator"/);
  assert.doesNotMatch(mini, /data-dialog-box="controls"|bcm-comic-dialog-controls/);
  assert.match(mini, /window\.BCMDialogue = \{/);
  assert.match(mini, /showControls\("flight"\)/);
  assert.match(mini, /showControls\("tower"\)/);
  assert.match(warp, /showControls\("ring"\)/);
  assert.match(warp, /showControls\("hull"\)/);
  assert.match(warp, /showControls\("warp"\)/);
  assert.match(mini, /WASD — полёт; U — трюм/);
  assert.match(mini, /колёсико \(среднюю кнопку\), чтобы освободить курсор/);
  assert.match(mini, /Warp: V — открыть карту\./);
  assert.match(mini, /V — карта Warp/);
  assert.match(mini, /START WARP/);
  assert.match(mini, /warpControlChoice\("V"\)/);
  assert.match(mini, /warpControlChoice\("WARP"\)/);
  assert.match(mini, /BCMDeepSpaceWarpToggle/);
  assert.match(mini, /сбрасывает калибровку/);
  assert.match(mini, /чинится тапом/);
  assert.match(mini, /Phone: tilt the device to fly/);
  assert.match(mini, /function phonePrimaryControls\(\)/);
  assert.match(mini, /showOperatorDialog\("ПАНДА", message, choices, "panda\.mp4", controlIntroDuration\(message\)\)/);
  assert.match(css, /\.bcm-comic-dialog-operator/);
  assert.doesNotMatch(css, /\.bcm-comic-dialog-controls/);
  assert.match(css, /width:min\(450px,calc\(42vw - 9px\)\)/);
  assert.match(css, /width:min\(410px,calc\(50vw - 8px\)\)/);
  assert.match(css, /\.bcm-comic-dialog-avatar\{display:flex;flex:0 0 30px/);
  assert.match(css, /\.bcm-mini-sim\.game-active \.bcm-mini-sim-hud[\s\S]*?visibility:hidden/);
});

test("Crew chooser displays the selected image and uses wider cards with visible character portraits", () => {
  assert.match(mini, /crew\?\.image[\s\S]*?bcm-mini-sim-crew-slot-image/);
  assert.match(css, /width: min\(94vw, 900px\)/);
  assert.match(css, /\.bcm-mini-sim-crew-slot-image\{[\s\S]*?width:70px[\s\S]*?height:70px[\s\S]*?object-fit:contain/);
  assert.match(css, /\.bcm-mini-sim-crew-slot-card\{[\s\S]*?grid-template-columns:58px minmax\(0,1fr\)/);
});

test("Hull Dive is an inset cabin, leaves pilot screen space, and keeps bounded visible smoke/bubbles", () => {
  // Keep the hold kit pictures and the pilot's corner inset after compacting the panel.
  assert.match(hull, /width:min\(720px,58vw\)/);
  // BUG-071: preserve room for the pilot; live bounds checked in scripts/hold-repair-probe.mjs.
  assert.match(hull, /height:min\(365px,56vh\)/);
  assert.match(hull, /const TOP_PX = Math\.max\(24, header\.bottom - bounds\.top \+ 4\)/);
  assert.match(hull, /new ResizeObserver\(resizeCabinView\)/);
  assert.match(hull, /if \(viewResizeObserver\)\s*\{\s*try \{ viewResizeObserver\.disconnect\(\)/);
  assert.match(hull, /const puffCount = 54/);
  assert.match(hull, /const bubbleCount = 96/);
  assert.match(hull, /level > 0\.012 \? Math\.min\(puff\.particleCount/);
  assert.match(hull, /level > 0\.01 \? Math\.min\(bubble\.particleCount/);
  assert.match(warp, /root\.classList\.add\("bcm-hull-interior-active"\)/);
  assert.match(warp, /root\.classList\.remove\("bcm-hull-interior-active"\)/);
  assert.match(css, /\.bcm-mini-sim\.bcm-hull-interior-active \.bcm-mini-sim-canvas[\s\S]*?height:100%/);
  assert.match(css, /\.bcm-helm-instruments/);
});

test("Ring beam profiles, cadence and visual rendering are owned by Crew Core", () => {
  const core = readFileSync(new URL("../mini-sim/assets/js/crew-core.js", import.meta.url), "utf8");
  assert.match(warp, /data-ring-action="fire"/);
  assert.match(core, /\[3, "fire"\]/);
  assert.match(core, /KeyQ: "fire"/);
  assert.match(core, /KeyK: "fire"/);
  assert.match(core, /const CREW_BEAM_WEAPONS =/);
  assert.match(core, /pointer: Object\.freeze/);
  assert.match(core, /pulse: Object\.freeze/);
  assert.match(core, /spectrum: Object\.freeze/);
  assert.match(core, /function crewBeamWeaponProfile\(player\)/);
  assert.match(core, /function crewFireBeamWeapon\(player, input\)/);
  assert.match(warp, /function renderCrewBeamShot\(player, shot, now\)/);
  assert.match(warp, /new THREE\.CylinderGeometry\(shot\.width/);
  assert.match(warp, /window\.BCMDialogue\?\.showOperator\(lang === "en" \? "WEAPON MASTER" : "МАСТЕР ОРУЖИЯ"/);
  assert.match(warp, /"Spectrum · rainbow"/);
  assert.match(warp, /"Спектр · радуга"/);
  assert.match(warp, /progress\.completedRuns >= progress\.nextUpgradeAt/);
  assert.match(warp, /weaponProgress\.nextUpgradeAt = weaponProgress\.completedRuns \+ 2/);
  assert.match(warp, /offerWeaponChoice\(true\)/);
  assert.match(warp, /if \(worldState\.defeatedBosses === 1 && !masterOfferedThisRun\)/);
});

test("Ring two-player split is top/bottom; caption clutter is removed", () => {
  assert.match(warp, /views = \[\s*\{ \.\.\.\(page\?layout\.upper:[^\n]+player: players\[0\], camera: cameraOne \},\s*\{ \.\.\.\(page\?layout\.lower:[^\n]+player: players\[1\], camera: cameraTwo \}/);
  assert.match(warp, /const half=Math\.max\(1,Math\.floor\(viewH\/2\)\)/);
  assert.match(warp, /setComicFrame\(true,views\.length>1&&!page\)/);
  const from=warp.indexOf("function comicPageLayout("),to=warp.indexOf("\n      function ",from+1);
  assert.ok(from>=0&&to>from);
  const layout=Function(warp.slice(from,to)+"\n;return comicPageLayout")();
  for(const [w,h] of [[1280,720],[375,812],[641,481]]){
    for(const emphasis of [-1,0,1]){
      const p=layout(w,h,emphasis);
      assert.equal(p.upper.y+p.upper.h,h);assert.equal(p.lower.y,0);
      assert.equal(p.upper.w,w);assert.equal(p.lower.w,w);
      assert.ok(p.upper.h>h*.35&&p.lower.h>h*.35,"both pilots retain playable height");
      assert.ok(p.lower.h>=p.upper.y,"gutter must not expose unrendered world");
    }
    assert.ok(layout(w,h,-1).upper.h>layout(w,h,1).upper.h);
  }
  const s=warp.indexOf("function setComicFrame("),e=warp.indexOf("function renderRingViews(",s);
  const divider={dataset:{},style:{}};
  const frame=Function("splitDivider",warp.slice(s,e)+"\n;return setComicFrame")(divider);
  frame(true,true);assert.match(divider.style.background,/linear-gradient\(to bottom/);
  frame(true,false);assert.equal(divider.style.background,"transparent");
  frame(false);assert.equal(divider.hidden,true);
  assert.doesNotMatch(warp, /fillText\("ПРОГРЕСС ПО ЗОНАМ"/);
});

test("ONICSS keeps its station poster during preload, X releases camera focus, and Bearhead is optional", () => {
  assert.ok(mini.includes("const posterMaterial = null;"));
  assert.ok(mini.includes("zone.preloadRadius > 0"));
  assert.ok(mini.includes('video.addEventListener("loadeddata", () => {'));
  assert.ok(mini.includes('video.addEventListener("playing", () => {'));
  assert.ok(mini.includes("item.mesh.material = item.videoMaterial"));
  assert.ok(mini.includes("video.pause();"));
  assert.ok(mini.includes('assetUrl("panda.mp4")'));
  { const at=mini.indexOf("function faceFor("),face=new Function(mini.slice(at,mini.indexOf("\n  }",at)+4)+";return faceFor;")();
    // BUG-121: the owner's three videos speak, in Russian too; a star is only for a video that cannot be shown.
    assert.deepEqual(["МЕДУЗА","Medusa","ПРОВОДНИК","GUIDE","ЗОМБИ","ТРЕВОГА","РАДИО","ПАНДА",""].map(face),["medusa.mp4","medusa.mp4","medusa.mp4","medusa.mp4","zombie.mp4","zombie.mp4","panda.mp4","panda.mp4","panda.mp4"]); }
  assert.ok(true);
  assert.ok(mini.includes('video data-operator-avatar-video hidden muted autoplay playsinline loop preload="auto"'));
  assert.ok(mini.includes('e.code === "KeyX" && cinema.focus'));
  assert.ok(css.includes(".bcm-comic-dialog-avatar video{display:block;width:100%;height:100%;object-fit:cover;border-radius:inherit}"));
});

test("Hydrogen mission unlocks only after required screens really play and is anchored to the first Ring cell", () => {
  assert.match(mini, /window\.BCMWorldMissionAPI = \{/);
  assert.match(mini, /function registerMissionScreen\(screenId, required = true\)/);
  assert.match(mini, /function markMissionScreenActive\(screenId\)/);
  assert.match(mini, /required\.every\(\(id\) => worldMission\.screenVisited\[id\]\)/);
  assert.match(mini, /video\.addEventListener\("playing", \(\) => markMissionScreenActive\(item\.screenId\)\)/);
  assert.match(mini, /registerMissionScreen\(item\.screenId, !item\.towerGate\)/);
  assert.match(location, /cell: \{ x: startNode\.x, y: startNode\.y, z: startNode\.z \}/);
  assert.match(warp, /hydrogenMesh\.name = "ring-hydrogen-pickup"/);
  assert.match(warp, /hydrogenNode: start/);
  assert.match(warp, /g\.fillText\("H"/);
  assert.match(warp, /function collectHydrogenAt\(player\)/);
  assert.match(warp, /playerNode !== path\.hydrogenNode/);
  assert.match(location, /new CustomEvent\("bcm:mission:hydrogen-shard-collected"/);
});

test("ONICSS faces the ship and keeps a companion sphere beside the planet", () => {
  assert.ok(mini.includes("spacePlanet.mesh = null"));
  assert.ok(mini.includes('companion.name = "onicss-companion-sphere"'));
  assert.ok(mini.includes("mesh.userData.facePlayer = true"));
  assert.ok(mini.includes("zone.mesh.lookAt(camera.position)"));
  assert.ok(mini.includes('const posterMaterial = null;'));
  assert.ok(mini.includes('video.addEventListener("loadeddata", () => {'));
  assert.ok(mini.includes('if (item.towerGate && item.url)'));
  assert.ok(mini.includes('video.pause();'));
  assert.ok(warp.includes('copy.image = tex.image;'));
});

test("Hydrogen requires three unique shards and switches from Panda to Medusa", () => {
  assert.match(mini, /hydrogenRequired = 3/);
  assert.match(mini, /hydrogenCollectedIds\[id\]/);
  assert.match(mini, /worldMission\.hydrogenCount = Math\.min\(3, worldMission\.hydrogenCount \+ 1\)/);
  assert.match(mini, /"panda\.mp4"/);
  assert.match(mini, /"medusa\.mp4"/);
  assert.match(mini, /bcm:mission:medusa-unlocked/);
  assert.match(location, /asteroid-crystal-pickup-impact/);
});

test("Explicit screen focus persists until its own radius expires and mission progress stays visible", () => {
  assert.ok(mini.includes("const focusedZone = cinema.focus && cinema.zones.includes(cinema.focus)"));
  assert.ok(mini.includes("const focusedPanel = cinema.focus && !cinema.zones.includes(cinema.focus)"));
  assert.ok(mini.includes("const nearest = focusedZone || (focusedPanel ? null"));
  assert.ok(mini.includes("A nearby different video must not steal focus."));
  assert.ok(mini.includes("if (!cinema.zones.length) {"));
  const noZones = mini.slice(mini.indexOf("if (!cinema.zones.length) {"), mini.indexOf("const candidates = [];"));
  assert.doesNotMatch(noZones, /cinema\.focus = null/);
  assert.ok(mini.includes('label.textContent = interfaceLanguage === "en"'));
  assert.ok(mini.includes("SCREENS ONLINE: "));
  assert.ok(mini.includes("RETURN TO ONI CSS · X -40 / Y 30"));
});

test("SafeMode, animated faces, readable dialog timing and flight pointer-lock handoff are wired", () => {
  assert.ok(php.includes('data-setting="safeMode"'));
  assert.ok(mini.includes('localStorage.setItem("bcm-mini-sim-safe-mode"'));
  assert.ok(mini.includes('if (safeModeEnabled)'));
  assert.ok(mini.includes('video data-operator-avatar-video hidden muted autoplay playsinline loop preload="auto"'));
  assert.match(mini, /defaultDuration = [^\n]+\? 6500 : 13000/);
  assert.match(mini, /setTimeout\(hideOperatorDialog,[\s\S]{0,140}13000[\s\S]{0,35}defaultDuration/);
  assert.ok(mini.includes("requestFlightPointerLock"));
  assert.ok(mini.includes("releaseFlightPointerLock"));
  assert.match(css, /width:min\(450px,calc\(42vw - 9px\)\)/);
  assert.match(css, /\.bcm-comic-dialog-copy p\{[\s\S]{0,150}font-size:19px/);
});

test("Mini-Sim asset version, regression assertions and long-operation timeout budgets are synchronized", () => {
  const miniVersion = php.match(/Version:\s+([0-9.]+)/)?.[1];
  assert.ok(miniVersion, "Mini-Sim PHP header exposes a version");
  assert.ok(php.includes(`BCM_MINI_SIM_VERSION', '${miniVersion}'`));
  assert.ok(php.includes(`SPACE LABYRINTH — ${miniVersion}`));
  assert.ok(qa.includes("const miniVersion = miniPhp.match"));
  assert.match(browserWorkflow, /timeout-minutes: 45/);
  assert.match(browserWorkflow, /timeout-minutes: 20/);
  assert.match(browserWorkflow, /timeout-minutes: 25/);
  assert.match(regressionWorkflow, /timeout-minutes: 25/);
});

test("BCM4SA product copy is bilingual, read-only and does not advertise unimplemented price/guild feeds", async () => {
  const product = await read("mini-sim/PRODUCT.md");
  assert.match(php, /INSPIRED BY STAR ATLAS/);
  assert.match(php, /POWERED FOR ALL CREATURES/);
  assert.match(php, /NO SIGNATURE REQUIRED/);
  assert.match(php, /data-product-note/);
  assert.match(mini, /productNote: "BCM4SA — независимый цифровой бортовой аркадный картридж-компаньон/);
  assert.match(mini, /productNote: "BCM4SA is an independent Star Atlas-inspired arcade cartridge companion/);
  assert.match(mini, /productNote\.textContent = textForLanguage\("productNote"\)/);
  assert.match(product, /ручную/);
  assert.match(product, /Подписание сообщения или транзакции для чтения Crew не требуется/);
  assert.match(product, /не предоставляет подтверждённую рыночную оценку/);
  assert.match(product, /не отслеживает события вступления в гильдию/);
  assert.match(product, /не является официальным клиентом Star Atlas/);
});

test("DOS attract ticker and Crew preflight visual motion are responsive and honor reduced motion", () => {
  assert.match(php, /bcm-mini-sim-attract-marquee/);
  assert.match(php, /bcm-mini-sim-readonly-stamp/);
  assert.match(css, /@keyframes bcm4sa-marquee-scroll/);
  assert.match(css, /@keyframes bcm4sa-preflight-enter/);
  assert.match(css, /@keyframes bcm4sa-crew-slot-enter/);
  assert.match(css, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(css, /\.bcm-mini-sim\.game-active \.bcm-mini-sim-attract-marquee/);
});


test("Ship systems panels stay out of the flight view until explicitly opened", () => {
  assert.match(mini, /function minimizeShipPanel\(panel\)/);
  assert.match(mini, /element\.hidden = true/);
  assert.match(mini, /data-ship-panel-toggle/);
  assert.match(mini, /aria-expanded/);
  assert.match(mini, /minimizeShipPanel\(typeof createPanel === "function"/);
});

// BUG-065 / BUG-021a: preserve the short Panda interval but start it after the mounted cabin's first frame.
test("Hull control hint waits for actual cabin mount and rejects stale cabin callbacks", () => {
  const begin=warp.indexOf("    function openHullInterior()");
  const end=warp.indexOf("    const hullEntryPadWasDown",begin);
  assert.ok(begin>=0 && end>begin);
  const source=warp.slice(begin,end);
  assert.ok(source.indexOf("window.BCMHullDive.open(")<source.lastIndexOf('showControls("hull")'));
  const node={}, state={hullOpen:false};let current=null, pending=[], shown=0;
  const window={BCMHullDive:{open(){current=node;}},BCMDialogue:{showControls(level){assert.equal(level,"hull");shown++;}}};
  const document={getElementById(){return current;}};
  const root={classList:{contains:()=>true,add(){},remove(){}}};
  window.dispatchEvent=()=>{};
  const open=new Function("window","document","state","root","api","syncHullButtonVisibility","requestAnimationFrame",source+"\nreturn openHullInterior;")(window,document,state,root,()=>({getRuntime:()=>({ship:{}})}),()=>{},fn=>pending.push(fn));
  assert.equal(open(),true);assert.equal(shown,0);
  pending.shift()();assert.equal(shown,1);
  state.hullOpen=false;assert.equal(open(),true);
  current={};pending.shift()();assert.equal(shown,1,"stale cabin must not reopen Panda");
});


test("Panda control introduction is once per mechanic even after reload; timing is bounded",()=>{
  const src=mini.slice(mini.indexOf("  const CONTROL_INTRO_LEVELS"),mini.indexOf("  function showControlsDialog("));
  const build=Function("window",src+";return {createControlIntroGate,controlIntroDuration};")({});
  const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
  let gate=build.createControlIntroGate(storage);
  assert.equal(gate("flight"),true);assert.equal(gate("flight"),false);
  assert.equal(gate("warp"),true);assert.equal(gate("unknown"),false);
  gate=build.createControlIntroGate(storage);
  assert.equal(gate("flight"),false);assert.equal(gate("warp"),false);assert.equal(gate("hull"),true);
  assert.equal(build.controlIntroDuration("short"),3000);
  assert.equal(build.controlIntroDuration("word ".repeat(15)),5000);
  assert.equal(build.controlIntroDuration("word ".repeat(100)),8000);
  const blocked=build.createControlIntroGate({getItem(){throw Error("blocked")},setItem(){throw Error("blocked")}});
  assert.equal(blocked("ring"),true);assert.equal(blocked("ring"),false);
});
test("Panda controls and settings reference show only active input",()=>{
  const src=mini.slice(mini.indexOf("  function phonePrimaryControls("),mini.indexOf("  const CONTROL_INTRO_LEVELS"));
  const window={BCMInputDevice:{kind:"touch"},matchMedia:()=>({matches:false})};
  const make=Function("window","interfaceLanguage",src+";return controlsCopy;");
  for(const lang of ["ru","en"]){
    const copy=make(window,lang);
    for(const kind of ["touch","pad","pointer"]){
      window.BCMInputDevice.kind=kind;
      for(const level of ["flight","warp","hull","ring","tower","island","bike","dance","race","supaflex","orbis"]){
        const m=copy(level).message;
        if(kind==="touch")assert.doesNotMatch(m,/WASD|gamepad|геймпад|клавиш|keyboard|\bRT\b/i);
        if(kind==="pointer")assert.doesNotMatch(m,/gamepad|геймпад/i);
        if(kind==="pad")assert.doesNotMatch(m,/WASD|keyboard|клавиатур/i);
      }
    }
  }
  assert.match(mini,/copy\.textContent = controlsCopy\(select\.value\)\.message/);
  assert.match(mini,/if \(!operatorDialog \|\| !claimControlIntro\(level\)\) return false/);
});


test("planet Panda entry routes to real live foot, bike, dance and race only; assigned dancer takes precedence",async()=>{
  const hints=await read("mini-sim/first-planet/src/game/island/control-hints.ts");
  const island=await read("mini-sim/first-planet/src/components/desert-island.tsx");
  const race=await read("mini-sim/first-planet/src/components/shoal-race.tsx");
  const helper=hints.slice(hints.indexOf("export function islandIntroContext"),hints.indexOf("export function raceControlText"));
  const js=helper.replace("export function","function").replace("live: boolean, playing: boolean, ready: boolean","live, playing, ready").replace('mode: "foot" | "bike", dance: "keyboard" | "pad1" | "pad2" | null, carpet: boolean, input: IslandInputKind',"mode, dance, carpet, input").replaceAll(" as const","").replace(" as IslandInputKind","");
  const context=Function(js+";return islandIntroContext;")();
  for(const args of [[false,true,true],[true,false,true],[true,true,false]]) assert.equal(context(...args,"foot",null,false,"pad"),null);
  assert.equal(context(true,true,true,"foot",null,false,"pad").level,"island");
  assert.equal(context(true,true,true,"bike",null,false,"touch").level,"bike");
  assert.equal(context(true,true,true,"bike",null,true,"pad"),null);
  assert.deepEqual(context(true,true,true,"foot","pad2",false,"pointer"),{level:"dance",assignedKind:"pad"});
  assert.deepEqual(context(true,true,true,"foot","keyboard",false,"pad"),{level:"dance",assignedKind:"pointer"});
  assert.deepEqual(context(true,true,true,"foot","keyboard",false,"touch"),{level:"dance",assignedKind:"touch"});
  assert.match(island,/if \(intro\) requestPandaControls\(intro\.level, intro\.assignedKind\)/);
  const start=race.slice(race.indexOf("  function start()"),race.indexOf("  function resume()"));
  assert.ok(start.indexOf("if (!fleetRef.current) return")<start.indexOf('requestPandaControls("race")'));
  assert.match(race,/raceItemControlText\(inputKind\)/);
  const src=mini.slice(mini.indexOf("  function phonePrimaryControls("),mini.indexOf("  const CONTROL_INTRO_LEVELS"));
  const copy=Function("window","interfaceLanguage",src+";return controlsCopy;")({BCMInputDevice:{kind:"pad"}},"ru");
  assert.match(copy("dance","pointer").message,/W — топрок/);
  assert.doesNotMatch(copy("dance","touch").message,/\bW\b|\bLB\b/);
});


test("BUG-065 physical pad menu intent precedes its synthetic Escape and hybrid touch is retained",async()=>{
  const input=await read("mini-sim/assets/js/input-device.js");
  let now=0, id=0;
  const events=new Map(),timers=new Map(),changes=[];
  const window={
    matchMedia:()=>({matches:false}),
    addEventListener:(name,fn)=>{const list=events.get(name)||[];list.push(fn);events.set(name,list)},
    dispatchEvent:e=>{for(const fn of events.get(e.type)||[])fn(e)},
    clearTimeout:i=>timers.delete(i),
    setTimeout:(fn,ms)=>{timers.set(++id,{fn,at:now+ms});return id}
  };
  const document={};const navigator={getGamepads:()=>[]};
  Function("window","document","navigator","performance","CustomEvent",input)(window,document,navigator,{now:()=>now},class {constructor(type,opts){this.type=type;this.detail=opts.detail}});
  window.addEventListener("bcm:input-device",e=>changes.push(e.detail.current));
  const d=window.BCMInputDevice;
  assert.equal(d.kind,"pointer");d.noteGamepadAction();assert.equal(d.kind,"pad");
  window.dispatchEvent({type:"keydown",key:"Escape",bcmInputSource:"gamepad"});
  now=300;
  for(const [i,t] of [...timers])if(t.at<=now){timers.delete(i);t.fn()}
  assert.equal(d.kind,"pad");assert.deepEqual(changes,["gamepad"]);
  window.dispatchEvent({type:"keydown",key:"j"});assert.equal(d.kind,"pointer");
  now=600;window.dispatchEvent({type:"pointerdown",pointerType:"touch"});assert.equal(d.kind,"touch");
  d.noteGamepadAction();assert.equal(d.kind,"pad");
  window.dispatchEvent({type:"blur"});d.noteGamepadAction();assert.equal(d.kind,"pad");
  const hints=await read("mini-sim/first-planet/src/game/island/control-hints.ts");
  const kind=Function(hints.slice(hints.indexOf("export function islandInputKind"),hints.indexOf("export function islandControlText")).replace("export function","function").replace("value: unknown, _coarse = false): IslandInputKind","value, _coarse = false)")+";return islandInputKind")();
  assert.equal(kind("touch",false),"touch");
  const pad=await read("mini-sim/first-planet/src/game/gamepad.ts");
  assert.match(pad,/notePadAction\(win\); focused\.click\(\)/);
  assert.match(pad,/Object\.defineProperty\(event, "bcmInputSource"/);
});


test("SupaFlex phone has actual in-flow touch input, a one-shot disk and a context-specific Panda",async()=>{
 const sphere=await read("mini-sim/first-planet/src/components/sphere-world.tsx");
 const touch=await read("mini-sim/first-planet/src/components/touch-pad.tsx");
 const hints=await read("mini-sim/first-planet/src/game/sphere/control-hints.ts");
 assert.match(sphere,/if \(live && hackActive\) requestPandaControls\("supaflex"\)/);
 assert.match(sphere,/sameContext && context==="hack" && touchDiskPending.current/);
 assert.match(sphere,/touchDiskPending.current=false;\s*if\(!sameContext && liveRef.current\) \{ clearTouchInput\(\); k=activeKeys\(false\); \}/);
 assert.match(sphere,/physical.disk \|\| touchDiskEdge \|\| pressed\("Space"\)/);
 assert.match(sphere,/data-supaflex-touch-controls[\s\S]*?<TouchPad inline stick=\{\{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"\}\}/);
 assert.match(sphere,/!hud.hack.wavePending && !hud.hack.wavePaused && !hud.hack.deadlock/);
 assert.match(touch,/onClick=\{button.onTap\}/);
 assert.match(touch,/if \(!button.onTap\)/);
 assert.match(hints,/move:"Экранный стик — ход",disk:"Дискета"/);
});


test("Orbis flight Panda and touch dock enter only a real flight, not briefing, orbit or hack",async()=>{
 const sphere=await read("mini-sim/first-planet/src/components/sphere-world.tsx");
 const hints=await read("mini-sim/first-planet/src/game/sphere/control-hints.ts");
 const context=Function(hints.slice(hints.indexOf("export function orbisIntroContext")).replace("export function","function").replace("live:boolean,phase:string|undefined,orbit:boolean,hack:boolean","live,phase,orbit,hack")+";return orbisIntroContext;")();
 assert.equal(context(true,"fly",false,false),true);
 for(const args of [[false,"fly",false,false],[true,"briefing",false,false],[true,"fly",true,false],[true,"fly",false,true]]) assert.equal(context(...args),false);
 assert.match(sphere,/if \(flightActive\) requestPandaControls\("orbis"\)/);
 assert.match(sphere,/touchFlight && <div data-orbis-touch-flight/);
 assert.match(sphere,/data-orbis-touch-flight[\s\S]*?<TouchPad inline stick=\{\{up:"KeyW",down:"KeyS",left:"KeyA",right:"KeyD"\}\}/);
 for(const code of ["Space","KeyR","KeyF","ShiftLeft","KeyA","KeyD"]) assert.ok(sphere.slice(sphere.indexOf("data-orbis-touch-flight")).includes('code:"'+code+'"'));
 assert.match(sphere,/data-orbis-touch-cast[\s\S]*?onClick=\{\(\)=>touchSpell\(\)\}/);
 assert.match(sphere,/if\(!g \|\| document.hidden \|\| !orbisIntroContext/);
 assert.doesNotMatch(hints,/для полёта нужен геймпад/i);
 const src=mini.slice(mini.indexOf("  const CONTROL_INTRO_LEVELS"),mini.indexOf("  function showControlsDialog("));
 const build=Function("window",src+";return createControlIntroGate;")({});
 const data=new Map(),storage={getItem:k=>data.get(k),setItem:(k,v)=>data.set(k,v)};
 assert.equal(build(storage)("orbis"),true);assert.equal(build(storage)("orbis"),false);
});


test("Hull gunner uses actual exterior simulation, never a synthetic target or fake hit", () => {
  assert.doesNotMatch(hull, /gunTarget|targetArmor/);
  assert.match(hull, /if \(!window\.BCMiniSimGunShot\?\.\(\{ yaw: gunAim\.yaw, pitch: gunAim\.pitch \}, gunPower\)\)/);
  assert.match(mini, /function gunnerShot\(aim, power\)[\s\S]*?return !!shipBolt\(aim,/);
  assert.match(mini, /window\.BCMiniSimGunShot = gunnerShot/);
  assert.match(css, /#bcm-hull-dive:not\(\[data-hull-input="touch"\]\) \[data-hull-controls\]\{display:none!important\}/);
});
test("manual Settings hint is explicit and automatic intros still use the once gate",()=>{
  assert.match(mini,/if \(!operatorDialog \|\| !claimControlIntro\(level\)\) return false;\s*return presentControlsDialog\(level, assignedKind\)/);
  assert.match(mini,/show\.setAttribute\("data-setting", "showControlHint"\)/);
  assert.match(mini,/show\.addEventListener\("click", \(\) => \{[\s\S]*?presentControlsDialog\(level\)/);
  const src=mini.slice(mini.indexOf("  function hideControlsFor("),mini.indexOf("  function renderOperatorCopy("));
  let hidden=0;
  const check=new Function("hideOperatorDialog",src+"\nlet activeControlsLevel='hull';return {hideControlsFor,set:v=>activeControlsLevel=v};")(()=>hidden++);
  check.hideControlsFor("warp");assert.equal(hidden,0);
  check.hideControlsFor("hull");assert.equal(hidden,1);
  check.set(null);check.hideControlsFor("hull");assert.equal(hidden,1);
  assert.match(warp,/function closeOverlay\(restoreMain\) \{\s*window\.BCMDialogue\?\.hideControlsFor\?\.\("warp"\)/);
  assert.match(warp,/const closed=\(\) => \{\s*window\.BCMDialogue\?\.hideControlsFor\?\.\("hull"\)/);
});

test("routine arrivals show who speaks and do not overwrite a control/story-choice dialog",()=>{
 const start=mini.indexOf("function showTransitNotice("),end=mini.indexOf("function phonePrimaryControls(",start);
 assert.ok(start>0&&end>start);
 const dialog={hidden:false},choices={childElementCount:1},speaker={dataset:{}},video={hidden:false,pause(){this.paused=true;}},fallback={hidden:true};
 let hidden=0,rendered=0,timer=0;
 const faces=[];const run=new Function("faceFor","prepareOperatorAvatar","operatorDialog","operatorChoices","operatorSpeaker","operatorAvatarVideo","operatorAvatarFallback","hideOperatorDialog","renderOperatorCopy","window","textForLanguage", "let activeControlsLevel=null,operatorTextOnly=false,operatorDialogTimer=0;"+mini.slice(start,end)+";return showTransitNotice;")((x)=>x+".mp4",(x)=>faces.push(x),dialog,choices,speaker,video,fallback,()=>{hidden++;dialog.hidden=true;},()=>rendered++,{setTimeout(fn,ms){timer=ms;return 1;}},()=> "Operator");
 assert.equal(run("Radio","Arrived"),false);assert.equal(hidden,0);assert.equal(rendered,0);
 choices.childElementCount=0;assert.equal(run("Radio","Arrived"),true);assert.deepEqual(faces,["Radio.mp4"],"the speaker has no face");assert.equal(dialog.hidden,false);assert.equal(timer,3000);
 // BUG-085: a line of 118 signs went away in the same 3 s as one word.
 run("Radio","x".repeat(118));assert.equal(timer,118*65);run("Radio","x".repeat(900));assert.equal(timer,9000);
 assert.match(warp,/arrivalRadio\(atmosphere \? "atmosphere" : "planet"/);assert.match(warp,/arrivalRadio\("helm"\)/);assert.match(warp,/arrivalRadio\("station", "ONI \/ NEUNO"\)/);
});

test("settings search is bilingual AND matching, and typing cannot trigger flight",()=>{
 const start=mini.indexOf("function settingMatches("),end=mini.indexOf("function toggleSettings(",start);
 assert.ok(start>0&&end>start);
 const match=new Function(mini.slice(start,end)+";return settingMatches;")();
 assert.equal(match("  ГРАФИКА нагрузка ","graphics графика нагрузка"),true);
 assert.equal(match("controls audio","controls keyboard"),false);assert.equal(match("",""),true);
 assert.match(mini,/settings\.open && e\.target\?\.matches\?\.\("input,textarea,select,\[contenteditable=true\]"\) && e\.code !== "Escape"/);
 assert.match(mini,/item\.node\.hidden=!match/);
});

test("hold particle pools spread even a small visible subset across the room and skip invisible transforms",()=>{
 const start=hull.indexOf("function particleLane("),end=hull.indexOf("smokeParticles.forEach",start);
 assert.ok(start>0&&end>start);
 const lane=new Function(hull.slice(start,end)+";return particleLane;")();
 const room={x0:-2,x1:2};for(const n of [6,7,54,96]){const first=lane(room,0,n,.22),last=lane(room,n-1,n,.22);assert.ok(first<-1.4&&last>1.4);assert.ok(first>-2&&last<2);}
 const smoke=hull.slice(end,hull.indexOf("waterBubbles.forEach",end));
 assert.ok(smoke.indexOf("if (!puff.mesh.visible) return;")<smoke.indexOf("puff.mesh.position.x"));
 assert.match(smoke,/particleLane\(rooms\[puff\.roomIndex\]/);assert.match(hull,/particleLane\(rooms\[bubble\.roomIndex\]/);
});

test("BUG-065 only the island, bike and race instructions move above the touch controls",()=>{
  const rule=css.match(/body:has\(\[data-bcm-touch-pad\]\) \.bcm-comic-dialog-operator:is\(([^)]+)\) \{([\s\S]*?)\n\}/);
  assert.ok(rule);
  assert.deepEqual(rule[1].split(","),["island","bike","race"].map(level=>'[data-controls-level="'+level+'"]'));
  assert.match(rule[2],/top: max\(8px, env\(safe-area-inset-top\)\)/);
  assert.match(rule[2],/bottom: auto/);
  assert.match(rule[2],/left: 50%/);
  assert.match(rule[2],/translateX\(-50%\)/);
});

test("BUG-065 hall intro follows solo and battle on all inputs", async () => {
  const mini = await read("mini-sim/assets/js/mini-sim.js");
  const src = mini.slice(mini.indexOf("  function phonePrimaryControls("),mini.indexOf("  const CONTROL_INTRO_LEVELS"));
  let solo = true;
  const document = {querySelector: s => solo && s === '[data-bcm-bboy="solo"]' ? {} : null};
  const copy = Function("window","interfaceLanguage",src+";return controlsCopy;")({document},"ru");
  for (const kind of ["touch","pad","pointer"]) {
    const m = copy("dance",kind).message;
    assert.match(m,/Соло/);
    assert.doesNotMatch(m,/передать ход|«Ход»/i);
  }
  solo = false;
  assert.match(copy("dance","touch").message,/«Ход»/);
});

test("ONI limb and both docking bands leave with the home sphere", () => {
  const block = mini.slice(mini.indexOf('companion.name = "onicss-companion-sphere"'), mini.indexOf("spacePlanet.mesh = companion"));
  assert.match(block, /companion\.add\(limb\)/);
  assert.match(block, /for \(const sign of \[-1, 1\]\)[\s\S]*companion\.add\(band\)/);
  assert.match(mini, /spacePlanet\.mesh\.visible = visible/);
});
