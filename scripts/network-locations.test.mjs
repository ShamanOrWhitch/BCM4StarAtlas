import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { createContext, runInContext } from "node:vm";
import { LOCATIONS, LOCATION_IDS, isFlightLocation } from "../mini-sim/network/locations.mjs";

test("lab rooms use unique registry-safe IDs and distinguish orbit, surface and station", () => {
  assert.equal(new Set(LOCATION_IDS).size, LOCATION_IDS.length);
  assert.ok(LOCATION_IDS.every((id) => /^[a-z0-9._-]{1,64}$/.test(id)));
  assert.equal(LOCATIONS.constructor, undefined);
  assert.ok(Object.isFrozen(LOCATIONS));
  assert.ok(Object.isFrozen(LOCATION_IDS));

  const mapRooms = Object.values(LOCATIONS).filter((location) => !location.fixtureOnly);
  const keys = mapRooms.map(({ kind, sector: { x, y } }) => `${kind}:${x},${y}`);
  assert.equal(new Set(keys).size, keys.length);
  assert.deepEqual(LOCATIONS["warp-orbis"].sector, LOCATIONS.orbis.sector);
  assert.notDeepEqual(LOCATIONS.starbase.sector, LOCATIONS.orbis.sector);
  assert.notEqual(LOCATIONS["warp-orbis"].kind, LOCATIONS.orbis.kind);
});

test("lab sector anchors match the game's SAGE map and canonical landing IDs", () => {
  const window = {};
  const context = createContext({ window });
  for (const file of ["sage-map.js", "sage-map-core.js", "planet-ids.js", "planet-landing.js"]) {
    const source = readFileSync(new URL(`../mini-sim/assets/js/${file}`, import.meta.url), "utf8");
    runInContext(source, context, { filename: file });
  }
  const map = window.BCMSageMapCore;
  const oni = map.css.find(({ system }) => system === "oni");
  assert.deepEqual(LOCATIONS.starbase.sector, { x: oni.x, y: oni.y });
  for (const mark of map.landmarks) {
    const { id, planet, x, y } = mark;
    assert.ok(Number.isInteger(x) && Number.isInteger(y) && Math.abs(x)<=50 && Math.abs(y)<=50, id);
    if (mark.story === true) {
      // Story discovery is not a fabricated network landing room.
      assert.equal(planet, undefined, id);
      assert.equal(map.storyAt(x,y), mark, id);
      assert.equal(map.planetForSector(x,y), null, id);
      assert.equal(LOCATIONS[id], undefined, id);
      assert.ok(mark.locations.length > 0, id);
      continue;
    }
    assert.ok(planet && LOCATIONS[id], "missing canonical room: "+id);
    assert.equal(LOCATIONS[id].planetId, planet, id);
    assert.deepEqual(LOCATIONS[id].sector, { x, y }, id);
  }
  assert.ok(map.landmarks.some(mark => mark.story === true && mark.id === "sirius-school"), "story marker must be tested");
  for (const system of ["oni", "mud", "ustur"]) {
    const { x, y } = map.css.find((station) => station.system === system);
    const planetId = window.BCMPlanetLanding.planetId({ sector: { x, y }, core: map });
    assert.equal(LOCATIONS[planetId].planetId, planetId, system);
    assert.deepEqual(LOCATIONS[planetId].sector, { x, y }, system);
  }
});

test("scene examples without canonical entrances are fixture-only", () => {
  for (const id of ["tower", "ring", "hull", "asteroid", "race"]) {
    assert.equal(LOCATIONS[id].kind, id);
    assert.equal(LOCATIONS[id].fixtureOnly, true);
    assert.equal(LOCATIONS[id].sector, undefined);
  }
});

test("surface rooms include a bounded canonical sector and matching layout seed", () => {
  for (const id of ["tower--40-30-7", "planet-first--40-30-4294967295", "planet-orbis--39-29-0"]) {
    assert.equal(isFlightLocation(id), true, id);
  }
  for (const id of ["tower--51-30-7", "tower--40-30-07", "planet-first--40-30-4294967296", "planet-unknown--40-30-7"]) {
    assert.equal(isFlightLocation(id), false, id);
  }
});


function checkPeerSnapshot(src){
 const a=src.indexOf("  function applySnapshot("),b=src.indexOf("  function locationFor(",a);
 const run=new Function("THREE","scene",src.slice(a,b)+"; const peers=new Map(); let geometry,material; const pilotId='self',localRoom='flight-station',idle='flight-idle'; return {applySnapshot,peers};");
 const G=class{rotateX(){}rotateZ(){}translate(){}};
 const M=class{constructor(){this.userData={};this.position={fromArray(v){if(!v)throw Error('missing position');}};this.quaternion={fromArray(v){if(!v)throw Error('missing quaternion');}};}};
 const scene={add(m){m.parent=this},remove(m){m.parent=null}};
 const THREE={ConeGeometry:G,MeshBasicMaterial:G,Mesh:M};
 const r=run(THREE,scene);
 let failed=false;
 try{r.applySnapshot({locationId:"flight-station",pilots:[{id:"bad",position:[1,2]},{id:"zero",position:[0,0,0],quaternion:[0,0,0,0]},{id:"good",position:[1,2,3],quaternion:[0,0,0,1]}]},THREE);}catch{failed=true;}
 const valid=!failed&&r.peers.size===1&&r.peers.has("good");
 r.applySnapshot({locationId:"flight-station",pilots:[]},THREE);
 return [valid,r.peers.size===0];
}
test("Invalid peer poses cannot abort a valid room snapshot",()=>{assert.deepEqual(checkPeerSnapshot(readFileSync(new URL("../mini-sim/assets/js/net-adapter.js",import.meta.url),"utf8")),[true,true]);});
