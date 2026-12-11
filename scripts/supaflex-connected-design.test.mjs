import "./lib/first-planet-sim.mjs";
import {test} from "node:test";
import assert from "node:assert/strict";
const core=await import("../mini-sim/first-planet/src/game/supaflex/core.ts");
const {connectedPrototype,CONNECTED_ROUTES}=await import("../mini-sim/first-planet/src/game/supaflex/levels-connected.ts");

test("connected SupaFlex prototype has real paths, not room-gate teleportation",()=>{
  const level=connectedPrototype();
  assert.equal(level.sides.length,2);
  for(const side of level.sides) {
    assert.equal(side.length,24);
    assert.ok(side.every(row=>row.length===60&&!row.includes("G")));
  }
  assert.equal(level.rooms,undefined);
  for(const route of CONNECTED_ROUTES) {
    const b=core.createBoard(connectedPrototype());
    const visited=new Set();
    for(const dir of route) {
      const old={...b.player};
      core.move(b,dir);
      assert.notEqual(b.state,"crushed");
      assert.ok(Math.abs(b.player.x-old.x)+Math.abs(b.player.y-old.y)<=1,"teleport");
      visited.add(b.player.side);
    }
    assert.equal(visited.size,2);
    assert.equal(b.state,"won");
    assert.equal(b.cores,6);
    assert.equal(b.sides[0].cells[18][49],"o");
    assert.equal(b.sides[1].cells[12][34]," ");
  }
});

test("the disk and plate are meaningful prerequisites, not decorations",()=>{
  const level=connectedPrototype();
  for(const [side,x,y,tile] of [[1,30,12,"."],[0,48,18,"."]]){
    const sides=level.sides.map(rows=>rows.slice());
    const row=sides[side][y];
    sides[side][y]=row.slice(0,x)+tile+row.slice(x+1);
    const b=core.createBoard({...level,sides});
    for(const dir of CONNECTED_ROUTES[0]) core.move(b,dir);
    assert.notEqual(b.state,"won");
  }
});
