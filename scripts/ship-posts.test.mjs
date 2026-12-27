// Owner 26.11.2026 (IDEA-032): "вставать за радар — это вставать за сонар, а кто-то за пушками, и тогда управляет
// вторым оружием, а может быть и за щитами, а если затопило тот сектор, где щиты, они не работают". 30.11.2026, after
// the ship's damage core (IDEA-045): "Сначала посты в трюме". A crew member standing at a post in the hold works that
// part of the ship outside, as well as its system and its compartment allow: shields soften hits from outside, the
// radar sees a jump further, the gun fires out of the ship. A broken system, or a compartment without air or under
// water, puts its post out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function page(extra = []) {
  const store = new Map();
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON, Map, Set, Promise, URLSearchParams,
    localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) } });
  ctx.window = ctx;
  for (const f of ["mini-sim/assets/js/ship-damage-core.js", ...extra]) vm.runInContext(read(f), ctx);
  return ctx;
}
const lost = (D, run) => {
  D.reset();
  run();
  D.hit({ z: 0, power: 30, side: "low" });
  return 100 - D.part("hold-low").condition;
};

test("a crew member at the shields softens hits from outside; nobody there, no shields", () => {
  const D = page().BCMShipDamage;
  assert.equal(typeof D.setPosts, "function", "the ship has no posts");
  const bare = lost(D, () => D.setPosts({}));
  const shielded = lost(D, () => D.setPosts({ shields: 0 }));
  assert.ok(D.postPower("shields") > 0.9 || shielded < bare, "the shields post does nothing");
  assert.ok(shielded <= bare * 0.6, `a hit took ${shielded} with the shields manned, ${bare} without`);
});

test("a broken shields system, or its compartment without air or under water, puts the post out", () => {
  const D = page().BCMShipDamage;
  D.reset();
  D.setPosts({ shields: 0 });
  const full = D.postPower("shields");
  D.part("shields").condition = 20;
  assert.ok(D.postPower("shields") < full * 0.6, "broken shields work as well as whole ones");
  D.part("shields").condition = 100;
  D.ship().rooms[1].water = 0.7;
  assert.equal(D.postPower("shields"), 0, "the shields work in a flooded compartment");
  D.ship().rooms[1].water = 0;
  D.ship().rooms[1].air = 0.1;
  assert.equal(D.postPower("shields"), 0, "the shields work in a compartment without air");
});

test("a crew member at the radar sees a jump further around the ship", () => {
  const ctx = page(["mini-sim/assets/js/sage-map.js", "mini-sim/assets/js/planet-ids.js", "mini-sim/assets/js/sage-map-core.js", "mini-sim/assets/js/sector-look.js"]);
  const D = ctx.BCMShipDamage, L = ctx.BCMSectorLook;
  D.reset();
  D.setPosts({});
  const plain = L.neighboursOf(-42, 31); // Fable and Orbis stand three jumps east of here
  D.setPosts({ radar: 0 });
  const radar = L.neighboursOf(-42, 31);
  assert.ok(Math.max(...radar.map((n) => n.ring)) === 3, "the radar post does not see three jumps out");
  assert.ok(Math.max(...plain.map((n) => n.ring)) === 2, "without the radar the ship sees more than two jumps");
  assert.ok(radar.length > plain.length);
});

test("the hold mans the posts from where the crew stands; the flight shows the shields and the gun's shots", () => {
  const hold = read("mini-sim/assets/js/hull-dive.js");
  assert.match(hold, /D\.setPosts\(/, "the hold never tells the ship who stands at which post");
  assert.match(hold, /BCMiniSimGunShot\?\.\(\{ yaw: gunAim\.yaw, pitch: gunAim\.pitch \}, gunPower\)/, "a shot from the hold's gun never leaves the ship");
  const sim = read("mini-sim/assets/js/mini-sim.js");
  assert.match(sim, /postPower\("shields"\)/, "the ship outside shows no shields");
  assert.match(sim, /window\.BCMiniSimGunShot = gunnerShot;/, "the exterior never registers the hold gun");
  assert.match(sim, /return !!shipBolt\(aim, Math\.max\(0\.2, Math\.min\(1, Number\(power\)\)\), 0x74efff, "ship-gun-bolt"\)/);
  assert.match(sim, /new CustomEvent\("bcm:ship-shot", \{ detail: \{ from:/, "the exterior does not dispatch physical shot data");
});

test("manned shields remain visible during the hold's paused flight and follow the final pose", () => {
  const sim = read("mini-sim/assets/js/mini-sim.js");
  const from = sim.indexOf("function updateShipShieldVisual()"), to = sim.indexOf("function updateShipPosts(dt)",from);
  assert.ok(from>=0&&to>from);
  const renderFrom=sim.indexOf("function render(now)"), renderTo=sim.indexOf("function toggleSettings()",renderFrom);
  const frame=sim.slice(renderFrom,renderTo);
  assert.match(frame,/if \(running\) updateShipShieldVisual\(\);/);
  assert.ok(frame.indexOf("updateShipShieldVisual();")>frame.indexOf("updatePhysics(dt)"));
  assert.ok(frame.indexOf("updateShipShieldVisual();")<frame.indexOf("BCMDeepSpaceWarpRender("));
  const D=page().BCMShipDamage, nodes=[];
  const ship={position:{x:1,y:2,z:3}};
  class Mesh {
    constructor(geometry,material){this.geometry=geometry;this.material=material;this.position={copy(p){Object.assign(this,p);}};this.visible=true;}
  }
  class Material {constructor(opts){Object.assign(this,opts);}}
  const THREE={Mesh,SphereGeometry:class{},MeshBasicMaterial:Material,DoubleSide:2};
  const tick=Function("window","THREE","ship","scene","let shieldBubble=null;"+sim.slice(from,to)+";return updateShipShieldVisual;")({BCMShipDamage:D},THREE,ship,{add:n=>nodes.push(n)});
  D.reset(); D.setPosts({}); tick(); assert.equal(nodes.length,0);
  D.setPosts({shields:0}); tick(); assert.equal(nodes.length,1); assert.equal(nodes[0].name,"ship-shields"); assert.equal(nodes[0].visible,true); assert.equal(nodes[0].position.z,3);
  ship.position.z=-21; tick(); assert.equal(nodes[0].position.z,-21); assert.equal(nodes.length,1);
  D.ship().rooms[1].water=.7; tick(); assert.equal(nodes[0].visible,false);
  D.ship().rooms[1].water=0; tick(); assert.equal(nodes[0].visible,true);
  D.setPosts({}); tick(); assert.equal(nodes[0].visible,false); assert.equal(nodes.length,1);
});

test("IDEA-160, D4: the abilities of the Crew at a post change how the post works", () => {
  const ctx = page(["mini-sim/assets/js/hold-life.js", "mini-sim/assets/js/sage-map.js", "mini-sim/assets/js/planet-ids.js", "mini-sim/assets/js/sage-map-core.js", "mini-sim/assets/js/sector-look.js"]);
  const D = ctx.BCMShipDamage, L = ctx.BCMHoldLife;
  const major = { aptitudes: [{ name: "Engineering", xp: 50 }] }, minor = { aptitudes: { Engineering: "minor" } };
  assert.deepEqual([L.postSkill(major, "shields"), L.postSkill(minor, "shields"), L.postSkill(major, "gun"), L.postSkill(null, "helm")], [2, 1, 0, 0]);
  const by = (skill) => lost(D, () => { D.setPosts({ shields: 0 }, { shields: skill }); D.setShieldFocus(1); });
  assert.ok(by(2) < by(1) && by(1) < by(0), "an engineer at the shields holds no better");
  // Nobody at the post: the skill of the one who left does not stay.
  D.setPosts({ shields: -1 }, { shields: 2 });
  assert.equal(D.postSkill("shields"), 0);
  // An operator still sees three jumps out with a radar the others cannot use.
  const reach = (skill) => { D.reset(); D.setPosts({ radar: 0 }, { radar: skill }); D.part("radar").condition = 30; return Math.max(...ctx.BCMSectorLook.neighboursOf(-42, 31).map((n) => n.ring)); };
  assert.equal(reach(0), 2);
  assert.equal(reach(2), 3);
});
