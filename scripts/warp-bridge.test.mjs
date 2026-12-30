import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";
const read = (path) => readFile(new URL("../" + path, import.meta.url), "utf8");
const plain = (value) => JSON.parse(JSON.stringify(value));

test("Warp bridge keeps hover preview, selected destination and arrived location separate", async () => {
  const source = await read("mini-sim/assets/js/warp-bridge.js");
  const sandbox = { window: {} };
  runInNewContext(source, sandbox);
  const changes = [];
  const bridge = sandbox.window.BCMWarpBridge.create({ onCurrentLocationChange: (location) => changes.push(plain(location)) });
  const node = { id: "oni-neuno", name: "ONI · NEUNO", x: -40, y: 30, z: 999, raw: { gameLocations: [{ name: "ONI" }] } };
  const preview = bridge.previewDestination(node);
  assert.deepEqual(plain({ id: preview.id, name: preview.name, x: preview.x, y: preview.y }),
    { id: "oni-neuno", name: "ONI · NEUNO", x: -40, y: 30 });
  assert.equal(bridge.getDestination(), null, "hover does not select a destination");
  preview.x = 100;
  assert.equal(bridge.getDestination(), null, "mutating preview cannot write state");
  assert.equal(bridge.previewDestination(node).raw, node.raw, "preview retains source metadata for the menu panel");
  bridge.selectDestination(node);
  assert.deepEqual(plain(bridge.getDestination()), { id: "oni-neuno", name: "ONI · NEUNO", x: -40, y: 30 });
  bridge.previewDestination({ id: "other", name: "Other", x: 2, y: 3 });
  assert.equal(bridge.getDestination().id, "oni-neuno", "another hover cannot replace selection");
  const current = bridge.commitArrival({ id: "asteroid", label: "ASTEROID · X -40 / Y 30", sectorX: -40, sectorY: 30 });
  assert.equal(current.id, "asteroid");
  assert.deepEqual(plain(current.galaxyNode), { id: "oni-neuno", name: "ONI · NEUNO", x: -40, y: 30 });
  assert.equal("z" in current.galaxyNode, false, "SAGE node stays two-dimensional");
  assert.equal(bridge.getDestination().id, "oni-neuno");
  assert.equal(bridge.getCurrentLocation().id, "asteroid");
  assert.equal(changes.length, 1);
  bridge.clearDestination();
  assert.equal(bridge.getDestination(), null);
  assert.equal(bridge.getCurrentLocation().id, "asteroid", "clearing destination preserves current location");
  bridge.setCurrentLocation({ id: "asteroid", label: "ASTEROID" }, node);
  assert.equal(bridge.getCurrentLocation().galaxyNode.id, "oni-neuno");
  bridge.clearCurrentLocation();
  assert.equal(bridge.getCurrentLocation(), null);
  assert.equal(changes.length, 3);
});

test("Warp bridge rejects incomplete arrivals without committing a false current location", async () => {
  const source = await read("mini-sim/assets/js/warp-bridge.js");
  const sandbox = { window: {} };
  runInNewContext(source, sandbox);
  const bridge = sandbox.window.BCMWarpBridge.create();
  assert.throws(() => bridge.commitArrival(null), /cannot commit an empty location/);
  assert.equal(bridge.getCurrentLocation(), null);
});

test("Asteroid maze is a separate seeded location loaded before Warp in PHP and standalone QA", async () => {
  const [php, warp, location, shell] = await Promise.all([
    read("mini-sim/bcm-mini-sim.php"), read("mini-sim/assets/js/deep-space-warp.js"),
    read("mini-sim/assets/js/asteroid-maze-location.js"), read("tools/minisim-qa/standalone-shell.html")
  ]);
  assert.match(php, /bcm-warp-bridge[\s\S]*?warp-bridge\.js/);
  assert.match(php, /bcm-asteroid-maze-location[\s\S]*?asteroid-maze-location\.js/);
  assert.match(php, /bcm-asteroid-maze-location[\s\S]{0,180}bcm-warp-bridge/);
  assert.match(warp, /window\.BCMWarpBridge\.create/);
  assert.match(warp, /function selectTarget\(sector\)[\s\S]{0,120}setWarpDestination\(sector\)/);
  assert.match(warp, /function enterAsteroidMaze(?:Impl)?\(\) \{[\s\S]{0,200}location\.enter\(\)/);
  assert.doesNotMatch(warp, /const NX = 7, NY = 3, NZ = 7/);
  assert.match(location, /const NX = 7, NY = 3, NZ = 7/);
  assert.match(location, /Seeded depth-first carve guarantees a connected route/);
  assert.match(location, /function updateMazeFrame\(frame\)/);
  assert.match(location, /function disposeMaze\(\)/);
  assert.match(warp, /window\.BCMDeepSpaceWarpPreviewDestination = previewWarpDestination/);
  assert.match(warp, /pointermove/);
  const bridgeTag = shell.indexOf('id="bcm-warp-bridge-js"');
  const locationTag = shell.indexOf('id="bcm-asteroid-maze-location-js"');
  const warpTag = shell.indexOf('id="bcm-deep-space-warp-js"');
  assert.ok(bridgeTag >= 0 && bridgeTag < locationTag && locationTag < warpTag);

  const browserQa = await read("scripts/minisim-local-qa.mjs");
  assert.match(browserQa, /confirmed sector selection writes destination to Warp bridge/);
  assert.match(browserQa, /cancelling an unarrived Tube clears the pending destination/);
  assert.match(browserQa, /asteroid entry commits currentLocation through the existing BCMMiniSimAPI place contract/);
  assert.match(browserQa, /returning to the Warp map clears the next destination but preserves the current asteroid location/);
});

test("Warp rock contacts use screen fallback without a rock angle and wrap the ring seam", async () => {
  const source=await read("mini-sim/assets/js/warp-bridge.js");
  const start=source.indexOf("  function hasNumber("),end=source.indexOf("  /* Попадание:",start);
  const {rockHitsShip,angleDelta}=new Function(source.slice(start,end)+";return {rockHitsShip,angleDelta}")();
  const ship={x:0,y:0,angle:0,size:28};
  assert.equal(rockHitsShip({x:500,y:500,ring:100,angle:null,px:10},ship),false);
  assert.equal(rockHitsShip({x:1,y:1,ring:100,angle:undefined,px:10},ship),true);
  assert.equal(rockHitsShip({ring:100,angle:Math.PI-.01,px:10},{...ship,angle:-Math.PI+.01}),true);
  assert.equal(rockHitsShip({ring:100,angle:Math.PI,px:10},ship),false);
  assert.ok(Math.abs(angleDelta(1e20,0))<=Math.PI);
  assert.ok(Number.isNaN(angleDelta(Infinity,0)));
});

test("Warp launch remains in a separate command row above scrolling sector details",async()=>{
  const source=await read("mini-sim/assets/js/deep-space-warp.js"), css=await read("mini-sim/assets/css/mini-sim.css");
  const map=source.slice(source.indexOf("'<section class=\"bcm-warp-view bcm-warp-map-view\""),source.indexOf("'<section class=\"bcm-warp-view bcm-warp-tube-view\""));
  const command=map.indexOf('class="bcm-warp-command"'), card=map.indexOf('class="bcm-warp-card"');
  assert.ok(command>=0&&command<card);
  assert.ok(map.indexOf("data-warp-start")>command&&map.indexOf("data-warp-start")<card);
  assert.ok(map.indexOf("data-warp-selected")>command&&map.indexOf("data-warp-selected")<card);
  assert.equal((map.match(/data-warp-start/g)||[]).length,1);
  assert.match(css,/\.bcm-warp-map-view:not\(\[hidden\]\)\s*\{[^}]*display:\s*flex;[^}]*flex-direction:\s*column;[^}]*overflow:\s*hidden;/);
  assert.match(css,/\.bcm-warp-map-view > \.bcm-warp-card\s*\{[^}]*min-height:\s*0;[^}]*overflow:\s*auto;/);
  assert.match(css,/\.bcm-warp-command\s*\{[^}]*flex:\s*0 0 auto;/);
  assert.match(css,/\.is-map-only \.bcm-warp-command\s*\{\s*display:\s*none;/);
});

test("A7: landscape Warp shortcuts also cover wide phones without the two-column desktop grid", async () => {
  const css = await read("mini-sim/assets/css/mini-sim.css");
  assert.match(css, /@media \(min-width:640px\) and \(max-height:480px\)\s*\{[^@]*\.bcm-warp-near\s*\{[^}]*grid-template-rows:repeat\(4,44px\)/);
  assert.match(css, /@media \(min-width:900px\) and \(height > 480px\)\s*\{[^@]*\.bcm-warp-map-view:not\(\[hidden\]\)\{display:grid/);
  assert.match(css, /@media \(max-width:899px\), \(max-height:480px\)\s*\{[^@]*\.bcm-warp-map-view>\.bcm-warp-command\{position:sticky/);
});
