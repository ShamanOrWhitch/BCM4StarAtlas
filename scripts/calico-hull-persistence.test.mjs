import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

function fixture(store = new Map()) {
  const reads = [];
  const storage = { getItem(k) { reads.push(k); return store.get(k) ?? null; }, setItem(k,v) { store.set(k,v); } };
  const window = { localStorage: storage };
  for (const name of ["ship-damage-core", "calico-deck-core", "calico-voyage-core", "calico-voyage-host"])
    new Function("window", readFileSync(new URL("../mini-sim/assets/js/"+name+".js", import.meta.url), "utf8"))(window);
  const C = window.BCMCalicoVoyageCore, D = window.BCMShipDamage, H = window.BCMCalicoVoyageHost;
  const session = () => C.createSession(storage, "calico-evac", window.BCMCalicoDeckCore);
  return { C, D, H, store, reads, session };
}
function loaded(f, buys = 1) {
  const { C, H } = f, s = f.session();
  s.start();
  let v = C.locate(s.voyage(), C.PORTS.oni);
  for (let i=0; i<buys; i++) v = C.trade(v, "buy", { powered:true, damage:H.damage() });
  s.setVoyage(C.locate(v, C.PORTS.opus));
  return s;
}
function advance(f, s, count, encounterActive = true) {
  for (let i=0; i<count; i++) s.tick({ powered:true, damage:f.H.damage(), encounterActive });
}
test("CALICO-HULL: pirate hit without physical adapter survives ticks and reload", () => {
  const f = fixture(), s = loaded(f);
  assert.equal(f.H.damage(), null);
  assert.equal(s.voyage().hull, 8);
  advance(f,s,4);
  assert.equal(s.voyage().hull, 7, "pirate hit must reduce fallback hull to 7");
  advance(f,s,2);
  assert.equal(s.voyage().hull, 7, "non-hit ticks must retain hull 7");
  const next = fixture(f.store), resumed = next.session();
  assert.equal(resumed.voyage().hull, 7, "reload must retain pirate-damaged fallback hull 7");
  advance(next,resumed,2);
  assert.equal(resumed.voyage().hull, 6, "next pirate hit must continue from saved hull 7");
});
test("CALICO-HULL: destroyed fallback and free emergency repair survive reload", () => {
  const f = fixture(), s = loaded(f,4);
  s.setVoyage(f.C.order(s.voyage(),"gunner","workshop"));
  advance(f,s,32);
  assert.equal(s.voyage().hull,0);
  assert.equal(s.voyage().credits,0);
  const next = fixture(f.store), resumed = next.session();
  assert.equal(resumed.voyage().hull,0,"reload must not resurrect destroyed fallback hull");
  const repaired = next.C.repair(resumed.voyage(),{damage:next.H.damage(),powered:true});
  assert.equal(repaired.hull,2);
  assert.equal(repaired.credits,0,"emergency repair must not spend nonexistent credits");
  resumed.setVoyage(repaired);
  assert.equal(fixture(f.store).session().voyage().hull,2);
});
test("CALICO-HULL: keyed fallback beats legacy; physical hull always overrides projection", () => {
  const f = fixture(), s = loaded(f);
  advance(f,s,4);
  const legacy = "bcm-mini-sim-calico-voyage-1";
  f.store.set(legacy,JSON.stringify({hull:1}));
  const next = fixture(f.store), resumed = next.session();
  assert.equal(resumed.voyage().hull,7,"keyed fallback must survive despite conflicting legacy hull");
  assert.ok(!next.reads.includes(legacy),"keyed session must not read legacy voyage again");
  next.D.setShip({id:"calico-evac",size:"medium"});
  const hp = next.D.hp();
  advance(next,resumed,1,false);
  assert.equal(resumed.voyage().hull,8,"physical adapter must override stale fallback hull");
  assert.equal(next.D.hp(),hp,"fallback must not overwrite physical HP");
  next.D.hit({z:-1,power:40,side:"high"});
  const damaged = next.D.hp();
  assert.ok(damaged<hp);
  advance(next,resumed,1,false);
  const reloaded = fixture(f.store), latest = reloaded.session();
  reloaded.D.setShip({id:"calico-evac",size:"medium"});
  advance(reloaded,latest,1,false);
  assert.equal(reloaded.D.hp(),damaged,"physical damage must survive keyed reload unchanged");
  assert.equal(latest.voyage().hull,Math.ceil(reloaded.D.effects().hull*8/100));
  assert.equal(JSON.parse(f.store.get(s.key)).voyage.hull,undefined,"voyage payload must not duplicate physical hull");
});
