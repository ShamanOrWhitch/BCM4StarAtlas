import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { playIsland } from "./lib/first-planet-sim.mjs";
const { islandNightAmount, islandNightPalette, ISLAND_DAY_SECONDS, islandSkyFiles, islandLandingPadFile } = await import("../mini-sim/first-planet/src/game/island/planet.ts");
test("active island play advances a smooth 12-minute day; dance pauses it", () => {
  const {sim,hold}=playIsland(7,"fable");
  assert.equal(sim.daySeconds,0); hold([],1); assert.ok(Math.abs(sim.daySeconds-1)<1e-6);
  assert.equal(ISLAND_DAY_SECONDS,720); assert.equal(islandNightAmount(0),0); assert.equal(islandNightAmount(360),1); assert.equal(islandNightAmount(720),0);
  assert.ok(islandNightAmount(180) > islandNightAmount(90));
  assert.ok(islandNightPalette("fable").sun < islandNightPalette("first").sun);
  assert.ok(islandNightPalette("akenat").hemi < islandNightPalette("pearce").hemi);
});

test("T10/T23: all six islands resolve their own day and night maps, no Orbis override", () => {
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const pair=islandSkyFiles(id);
    assert.deepEqual(pair,{day:"sky/"+id+".png",night:"sky_night/"+id+".png"});
    for(const file of Object.values(pair)) assert.ok(existsSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url)),file);
  }
  assert.equal(islandSkyFiles("orbis"),null);
});

test("T22: every island selects its existing authored landing pad, not Orbis", () => {
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    const file=islandLandingPadFile(id);
    assert.equal(file,"landing_pad/"+id+"/landing_pad.glb");
    assert.ok(existsSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url)),file);
  }
  assert.equal(islandLandingPadFile("orbis"),null);
});


test("T10/T23: actual sky PNGs remain within the low-resolution budget",()=>{
  for(const id of ["first","akenat","ioki","pearce","fable","opus"]){
    for(const file of Object.values(islandSkyFiles(id))){
      const png=readFileSync(new URL("../mini-sim/first-planet/mesh/library/"+file,import.meta.url));
      assert.equal(png.readUInt32BE(0),0x89504e47,file);
      assert.ok(png.readUInt32BE(16)<=512&&png.readUInt32BE(20)<=256,file);
      assert.ok(png.length<=24000,file);
    }
  }
});
