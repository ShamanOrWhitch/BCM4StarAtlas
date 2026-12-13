// Owner 30.11.2026: "какие ещё надписи, ставь нормальные текстуры, а не подсветки, вот на скрине листы с
// дополнительными текстурками для оформления трюмов разных кораблей" (six sheets put in art/hold-kits/: general,
// Fighter, Cargo, Science, Alien, Stealth). Cut by tools/hold-kits/cut.mjs into light atlases; the hold draws each
// post and system from its ship's kit, with no glowing zones or captions.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";
import vm from "node:vm";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");

function kits() {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON });
  ctx.window = ctx;
  ctx.document = { currentScript: { src: "https://x/wp-content/plugins/mini-sim/assets/js/hold-kits.js?ver=1" } };
  vm.runInContext(read("mini-sim/assets/js/hold-kits-atlas.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/hold-kits.js"), ctx);
  return ctx.BCMHoldKits;
}

test("six kits cut into light atlases, each with its items", () => {
  const K = kits();
  assert.deepEqual(Object.keys(K.atlas).sort(), ["alien", "cargo", "fighter", "general", "science", "stealth"]);
  for (const [name, a] of Object.entries(K.atlas)) {
    const file = new URL("mini-sim/assets/hold-kits/" + a.file, ROOT);
    assert.ok(existsSync(file), name + " has no atlas file");
    assert.ok(statSync(file).size < 1_200_000, name + " atlas is heavy");
    assert.ok(a.size[0] <= 1024 && a.size[1] <= 1024, name + " atlas is over 1024 px");
    assert.ok(a.items.length >= 15, `${name} has ${a.items.length} items`);
  }
});

test("every kit gives every post and system a picture from its own sheet or the general one", () => {
  const K = kits();
  for (const name of Object.keys(K.atlas)) {
    for (const role of ["helm", "radar", "gun", "shields", "engine", "life", "pump"]) {
      const pick = K.pick(name, role);
      assert.ok(pick && K.atlas[pick.kit] && K.atlas[pick.kit].items[pick.i], `${name} has no ${role}`);
    }
  }
});

test("the ship's category chooses its hold: fighters fight, freighters haul, rescue ships are clean", () => {
  const K = kits();
  assert.equal(K.kitFor({ category: "Fighter" }), "fighter");
  assert.equal(K.kitFor({ category: "Freighter" }), "cargo");
  assert.equal(K.kitFor({ category: "Mining" }), "cargo");
  assert.equal(K.kitFor({ category: "Transport / rescue" }), "science");
  assert.equal(K.kitFor({ category: "Bounty hunter" }), "stealth");
  assert.equal(K.kitFor({ category: "Racer" }), "general");
  assert.equal(K.kitFor({ category: "Racer", holdKit: "alien" }), "alien", "a ship cannot be given its own hold");
});

test("the hold draws its posts and systems from the kit, with no glowing zones or captions", () => {
  const hold = read("mini-sim/assets/js/hull-dive.js");
  assert.match(hold, /window\.BCMHoldKits/, "the hold does not use the kits");
  assert.doesNotMatch(hold, /function labelTexture\(/, "the hold still writes captions over the posts");
  assert.doesNotMatch(hold, /stationMarks\[st\.id\] = \{ zone, label/, "the hold still lights zones on the floor");
  assert.match(read("mini-sim/bcm-mini-sim.php"), /hold-kits\.js/, "the page does not load the kits");
  assert.match(read("tools/minisim-qa/standalone-shell.html"), /hold-kits\.js/, "the QA page does not load the kits");
});

// Owner 30.11.2026 on the live Galia page (/bcm4sa/#/market): "не вижу текстур в корабле" — the systems still stood as
// lamps, so the atlas never loaded. The atlas address comes from the plugin's own asset list first (the list the game
// finds every picture by), not from guessing the folder of the script.
test("the atlas address comes from the plugin's asset list, whatever the page does with its scripts", () => {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON });
  ctx.window = ctx;
  ctx.document = { currentScript: { src: "https://cdn.example/min/bundle-1234.js" }, querySelectorAll: () => [] };
  ctx.BCMMiniSimConfig = { assets: [{ name: "hold-kits/science.webp", url: "https://walkingyog.com/wp-content/plugins/mini-sim/assets/hold-kits/science.webp" }] };
  vm.runInContext(read("mini-sim/assets/js/hold-kits-atlas.js"), ctx);
  vm.runInContext(read("mini-sim/assets/js/hold-kits.js"), ctx);
  assert.equal(ctx.BCMHoldKits.url("science"), "https://walkingyog.com/wp-content/plugins/mini-sim/assets/hold-kits/science.webp");
  // Without a list, a Mini-Sim script on the page tells the folder.
  const ctx2 = vm.createContext({ console, Math, Number, String, Array, Object, JSON });
  ctx2.window = ctx2;
  ctx2.document = { currentScript: null, querySelectorAll: () => [{ src: "https://site/wp-content/plugins/mini-sim/assets/js/hull-dive.js?ver=1" }] };
  vm.runInContext(read("mini-sim/assets/js/hold-kits-atlas.js"), ctx2);
  vm.runInContext(read("mini-sim/assets/js/hold-kits.js"), ctx2);
  assert.equal(ctx2.BCMHoldKits.url("cargo"), "https://site/wp-content/plugins/mini-sim/assets/hold-kits/cargo.webp");
});


test("T03: exact plate URLs, active kit only, real material binding and stale texture disposal", () => {
  const K = kits();
  const base = "https://x/wp-content/plugins/mini-sim/assets/hold-kits/plates/";
  for (const kit of Object.keys(K.atlas)) {
    for (const role of ["floor", "wall", "trim"]) {
      const dir = kit === "general" ? "common" : kit;
      assert.equal(K.plateUrl(kit, role), base + dir + "/" + role + ".png");
      assert.ok(existsSync(new URL("mini-sim/assets/hold-kits/plates/" + dir + "/" + role + ".png", ROOT)));
    }
  }
  assert.equal(K.plateUrl("invalid", "floor"), "");
  assert.equal(K.plateUrl("alien", "../wall"), "");
  const requests = [];
  const fallback = {};
  const materials = Object.fromEntries(["floor", "wall", "trim"].map(r => [r, {map: fallback}]));
  class Loader { load(url, ok, progress, fail) { requests.push({url, ok, fail}); } }
  const makeTexture = () => ({disposed: 0, repeat: {set() {}}, dispose() { this.disposed++; }});
  const d = K.createPlateDressing({TextureLoader: Loader, RepeatWrapping: 1000, sRGBEncoding: 3001}, materials);
  d.set("general");
  d.set("general");
  assert.equal(requests.length, 3);
  const old = makeTexture(); requests[0].ok(old);
  assert.equal(materials.floor.map, old);
  assert.equal(old.encoding, 3001);
  d.set("alien");
  assert.equal(requests.length, 6);
  assert.equal(old.disposed, 1);
  assert.equal(materials.floor.map, fallback);
  const stale = makeTexture(); requests[1].ok(stale);
  assert.equal(stale.disposed, 1);
  requests[3].fail();
  assert.equal(materials.floor.map, fallback);
  const wall = makeTexture(); requests[4].ok(wall);
  assert.equal(materials.wall.map, wall);
  assert.equal(d.current().wall, "hold-plate:alien/wall");
  d.dispose(); d.dispose();
  assert.equal(wall.disposed, 1);
  assert.equal(materials.wall.map, fallback);
  const late = makeTexture(); requests[5].ok(late);
  assert.equal(late.disposed, 1);
});

test("T03: manifest URLs distinguish identical filenames in different kits", () => {
  const ctx = vm.createContext({ console, Math, Number, String, Array, Object, JSON });
  ctx.window = ctx;
  ctx.document = { currentScript: { src: "https://cdn.example/combined.js" }, querySelectorAll: () => [] };
  ctx.BCMMiniSimConfig = { assets: [
    {name: "hold-kits/plates/alien/floor.png", url: "https://cdn.example/alien-floor"},
    {name: "hold-kits/plates/cargo/floor.png", url: "https://cdn.example/cargo-floor"}
  ] };
  vm.runInContext(read("mini-sim/assets/js/hold-kits.js"), ctx);
  assert.equal(ctx.BCMHoldKits.plateUrl("cargo", "floor"), "https://cdn.example/cargo-floor");
});


test("T03 actual plate PNGs obey low-resolution budget",()=>{
  for(const id of ["alien","cargo","common","fighter","science","stealth"]){
    for(const role of ["floor","wall","trim"]){
      const png=readFileSync(new URL("../mini-sim/assets/hold-kits/plates/"+id+"/"+role+".png",import.meta.url));
      assert.equal(png.readUInt32BE(0),0x89504e47);
      assert.ok(png.readUInt32BE(16)<=256&&png.readUInt32BE(20)<=(role==="trim"?32:256));
      assert.ok(png.length<=(role==="trim"?13000:110000));
    }
  }
});

test("six hold atlases share a bounded 512px GPU map and preserve atlas UVs",()=>{
  const K=kits();
  assert.equal(K.kitFor({id:"feist",category:"Fighter"}),"alien");
  assert.equal(K.kitFor({id:"feist",holdKit:"fighter"}),"fighter");
  for(const a of Object.values(K.atlas)){
    assert.deepEqual(Array.from(K.atlasSize(...a.size)),[512,512]);
    for(const r of a.items){
      assert.deepEqual(Array.from(K.spriteUV(r,0,0)),[r[0],1-r[3]]);
      const uv=K.spriteUV(r,1,1);assert.ok(Math.abs(uv[0]-r[2])<1e-9&&Math.abs(uv[1]-(1-r[1]))<1e-9);
    }
  }
  assert.equal(K.atlasSize(2048,512),null);
  const src=read("mini-sim/assets/js/hull-dive.js");
  assert.doesNotMatch(src.slice(src.indexOf("function kitSprite"),src.indexOf("function dressHold")),/tex\.clone/);
  assert.match(src,/kitMaps\.forEach\(map=>map\.dispose\(\)\)/);
  assert.match(src,/generation===kitGeneration/);
  assert.match(src,/\(stationFallbacks\[key\]\|\|\[\]\)\.forEach/);
  assert.match(src,/finally\{source\.dispose\(\);\}/);
});
