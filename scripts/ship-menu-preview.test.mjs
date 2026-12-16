// Owner 26.11.2026: "По умолчанию дай нам Calico Evac" (in the menu, the choice stays); "к выбору нужно справа
// бы ещё модельку отобразить"; "Armstrong Imp семейство mining кораблей, а не Heavy combat". Browser check of
// the crew menu (standalone, Edge): default calico-evac with its picture; Armstrong Imp under "Mining" with its.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync, statSync } from "node:fs";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const catalog = JSON.parse(read("mini-sim/assets/mesh/ships/catalog.json"));

test("every flight hull declares its starting crew posts", () => {
  for (const ship of catalog.families) {
    assert.ok(Array.isArray(ship.crewPosts), ship.id + " must declare its posts");
    assert.equal(ship.crewPosts[0], "pilot", ship.id + " must start with a pilot");
    for (const post of ship.crewPosts) assert.match(post, /^[a-z]+$/);
  }
});

test("the IMP family of Armstrong is a mining family, not heavy combat", () => {
  const cat = (id) => catalog.families.find((f) => f.id === id).category;
  for (const id of ["armstrong", "imp-tap", "imp-tip"]) assert.match(cat(id), /^Mining/, `${id} is filed as ${cat(id)}`);
});

test("the crew menu picks Calico Evac first and the choice stays", () => {
  const src = read("mini-sim/assets/js/mini-sim.js");
  const take = (from,to) => {
    const a=src.indexOf(from),b=src.indexOf(to,a+from.length);
    assert.ok(a>=0&&b>a,from);return src.slice(a,b);
  };
  const pick = Function("window","pendingLocalReturn","FLIGHT_SHIPS","catalogShips",
    take("function shipKey(","function applyFleetShip(") +
    take("function resolveFlightHull(","let surfaceFlight =") +
    take("let chosenFlight =","// BUG-015:") + ";return chosenFlight");
  const flight=[{id:"opal",name:"Opal",file:"mesh/ships/opal.glb",parkedFile:"mesh/ships/opal.glb"},{id:"calico-evac",name:"Calico Evac",file:"mesh/ships/calico.glb"}];
  const families=[{id:"opal",variants:["opal-variant.glb"]}];
  assert.equal(pick({},null,flight,families).id,"calico-evac","the menu does not start on Calico Evac");
  assert.equal(pick({BCMMiniCrewSelection:{shipId:"opal"}},null,flight,families).id,"opal","a chosen ship no longer wins over the default");
  const saved={shipId:"opal",shipFile:"mesh/ships/opal-variant.glb",shipParkedFile:"invalid"};
  const restored=pick({GALIA_FLEET:{ships:[{name:"Calico Evac",quantity:1}]}},{crewSelection:saved},flight,families);
  assert.equal(restored.id,"opal");assert.equal(restored.file,saved.shipFile);assert.equal(restored.parkedFile,flight[0].parkedFile);
  assert.equal(pick({GALIA_FLEET:{ships:[{name:"Opal",quantity:1}]}},null,flight,families).id,"opal");
  assert.ok(catalog.families.some((f) => f.id === "calico-evac"));
});

test("a 3/4 picture of the chosen hull stands beside the list, without a second WebGL context", () => {
  const src = read("mini-sim/assets/js/mini-sim.js");
  assert.match(src, /data-flight-ship-preview/);
  assert.match(src, /byName\[\("mesh\/ships\/previews\/" \+ ship\.id \+ "\.webp"\)\.toLowerCase\(\)\]/);
  assert.match(src, /renderShipPreview\(preview, chosenFlight, english\)/);
  const menu = src.slice(src.indexOf("data-flight-ship-preview"), src.indexOf("function parkDeepSpaceFleet"));
  assert.doesNotMatch(menu, /WebGLRenderer/, "the menu preview opens its own WebGL context");
  let pictures = 0;
  for (const fam of catalog.families) {
    const file = new URL(`../mini-sim/assets/mesh/ships/previews/${fam.id}.webp`, import.meta.url);
    if (!existsSync(file)) continue;
    pictures += 1;
    assert.ok(statSync(file).size < 40000, `${fam.id} preview is heavy`);
  }
  assert.ok(pictures >= catalog.families.length - 4, `only ${pictures} ships have a picture`);
  assert.ok(existsSync(new URL("../mini-sim/assets/mesh/ships/previews/calico-evac.webp", import.meta.url)), "the default ship has no picture");
});

test("T19/T21 parked hull LODs have bounded geometry and exact catalogue source mapping", () => {
  const src = read("mini-sim/assets/js/mini-sim.js");
  const mappingText = src.match(/const YARD_LOD_MODELS = Object\.freeze\((\{[\s\S]*?\})\);/);
  assert.ok(mappingText, "the yard must actually register the stock LODs");
  const mapping = Function("return (" + mappingText[1] + ")")();
  const expected = {
    armstrong: "armstrong_imp", "calico-evac": "calico_evac",
    "calico-hero": "calico_hero", mamba: "fimbul_mamba",
    "mamba-ex": "fimbul_mamba_ex", "imp-tap": "imp_tap", "pearce-f4": "pearce_f4",
    unibomba: "unibomba_blue_off", mik: "mik_emerald_off"
  };
  assert.deepEqual(mapping, expected, "exact seven T19/T21 families plus accepted Unibomba and Mik sweep");
  const start = src.indexOf("function singleYardLod("), end = src.indexOf("function attachYardLod(", start);
  assert.ok(start >= 0 && end > start);
  const {singleYardLod:single,yardMikLodFile} = Function(src.slice(start,end) + ";return {singleYardLod,yardMikLodFile}")();
  for (const [id, stem] of Object.entries(expected)) {
    const ship = catalog.families.find(f => f.id === id);
    assert.ok(ship && ship.parked.endsWith("/" + stem + ".glb"));
    const oneLevel = id === "unibomba" || id === "mik";
    assert.equal(single(stem), oneLevel, stem + " exact supported LOD tiers");
    for (const level of oneLevel ? [1] : [1, 2]) {
      const rel=id==="mik"?yardMikLodFile(stem,level):"mesh/ships/lod/"+stem+"_lod"+level+".glb";
      if(id==="mik")assert.equal(rel,"mesh/ships/lod/mik_emerald_off_sweep_candidate.glb");
      const file = new URL("../mini-sim/assets/" + rel, import.meta.url);
      const bytes = readFileSync(file);
      assert.equal(bytes.toString("ascii", 0, 4), "glTF");
      assert.equal(bytes.readUInt32LE(4),2);
      assert.equal(bytes.readUInt32LE(8),bytes.length);
      assert.ok(bytes.length <= (level === 1 ? 150000 : 50000), stem + " byte cap");
      const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
      const triangles = gltf.meshes.flatMap(m => m.primitives).reduce((n,p) => n + gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
      assert.ok(triangles > 0 && triangles <= (level === 1 ? 3000 : 800), stem);
      assert.equal(gltf.images?.length || 0, 0);
      if (oneLevel) assert.equal(triangles,id==="mik"?2965:2165,"exact visually accepted hull");
    }
    if (oneLevel) assert.equal(existsSync(new URL("../mini-sim/assets/mesh/ships/lod/" + stem + "_lod2.glb", import.meta.url)),false,"do not invent an unreviewed second LOD");
  }
  assert.match(src, /updateYardLods\(dt\);/);
  assert.match(src, /cost\.calls > entry\.cost\.calls/);
  assert.match(src, /mountFlightHull\(transfer\)/);
  assert.match(src, /entry\.pivot\.add\(model\)/);
});
test("T19/T21 actual distance selector has hysteresis and restores full detail", () => {
  const src = read("mini-sim/assets/js/mini-sim.js");
  const body = src.slice(src.indexOf("  function yardLodTier("), src.indexOf("  function yardModelCost("));
  assert.ok(body.includes("function yardLodTier"), "missing runtime selector");
  const tier = Function(body + "; return yardLodTier;")();
  assert.equal(tier(0, 2, 12), 0);
  assert.equal(tier(70, 0, 12), 0);
  assert.equal(tier(74, 0, 12), 1);
  assert.equal(tier(60, 1, 12), 1);
  assert.equal(tier(56, 1, 12), 0);
  assert.equal(tier(163, 1, 12), 2);
  assert.equal(tier(145, 2, 12), 2);
  assert.equal(tier(137, 2, 12), 1);
  assert.equal(tier(150, 0, 100), 0);
});


test("BUG-066: actual flight loader callback rejects stale hulls, retires owned geometry once, keeps parked hulls",()=>{
  const src=read("mini-sim/assets/js/mini-sim.js");
  const body=src.slice(src.indexOf("  function disposeFlightVisual("),src.indexOf("  function nearestDock("));
  assert.ok(body.includes("function mountFlightHull"));
  const bitmapStart=src.indexOf("const ownedTextureBitmaps ="),bitmapEnd=src.indexOf("function makeTextureSource(",bitmapStart);
  assert.ok(bitmapStart>=0&&bitmapEnd>bitmapStart);
  const bitmapHelpers=src.slice(bitmapStart,bitmapEnd);
  const requests=new Map(),disposals=new Map();
  const resource=(id,texture=false)=>({isTexture:texture,dispose(){disposals.set(id,(disposals.get(id)||0)+1);}});
  class Node {
    constructor(){this.children=[];this.parent=null;this.userData={};this.position={copy:v=>{this.at=v;}};this.quaternion={copy:v=>{this.rot=v;}};}
    add(child){if(child.parent)child.parent.remove(child);this.children.push(child);child.parent=this;}
    remove(child){this.children=this.children.filter(v=>v!==child);child.parent=null;}
    traverse(fn){fn(this);this.children.forEach(c=>c.traverse(fn));}
  }
  const model=id=>{
    const root=new Node(),a=new Node(),b=new Node();
    const geo=resource(id+"-geo"),mat=resource(id+"-mat"),tex=resource(id+"-tex",true);
    mat.map=mat.normalMap=tex;a.geometry=b.geometry=geo;a.material=mat;b.material=[mat];root.add(a);root.add(b);return root;
  };
  const scene=new Node(),parked=model("parked"),initial=model("placeholder");
  scene.add(parked);scene.add(initial);
  const ship={visual:initial,position:{x:1},quaternion:{w:1}};
  const THREE={Group:Node,GLTFLoader:class{load(url,done){requests.set(url,done);}}};
  const mounted=[],rainbowHulls=[initial],input=Function("THREE","scene","ship","rainbowHulls","mounted",`
    let miniSimReleased=false,shipRigGeneration=0,activeCamoHull=ship.visual;
    const window={THREE},assetUrl=v=>v,clearShipRig=()=>{shipRigGeneration++;};
    const tagRainbow=()=>{},seatCockpit=()=>{},syncCamoPanel=()=>{},setStatus=()=>{};
    const attachShipScripts=(hull)=>mounted.push(hull);
    ${bitmapHelpers}
    ${body}
    return {mountFlightHull,release(){miniSimReleased=true;},camo:()=>activeCamoHull,own:source=>ownedTextureBitmaps.add(source)};
  `)(THREE,scene,ship,rainbowHulls,mounted);
  const mount=id=>input.mountFlightHull({id,file:id,name:id});
  const bitmap={close(){disposals.set("owned-bitmap",(disposals.get("owned-bitmap")||0)+1);}};
  const sharedBitmap={close(){disposals.set("shared-bitmap",1);}};
  initial.children[0].material.map.image=bitmap;input.own(bitmap);
  parked.children[0].material.map.image=sharedBitmap;
  mount("old");mount("new");
  const newest=model("new");requests.get("new")({scene:newest});
  assert.equal(ship.visual.userData.flightShipId,"new");assert.equal(ship.visual.at,ship.position);
  assert.equal(ship.visual.rot,ship.quaternion);assert.equal(scene.children.length,2);
  assert.ok(scene.children.includes(parked));assert.equal(rainbowHulls.length,0);assert.equal(input.camo(),null);
  const current=ship.visual,stale=model("old");requests.get("old")({scene:stale});
  assert.equal(ship.visual,current);assert.equal(stale.parent,null);assert.deepEqual(mounted,[newest]);
  for(const id of ["old","placeholder"])for(const kind of ["geo","mat","tex"])assert.equal(disposals.get(id+"-"+kind),1);
  assert.equal(disposals.has("parked-geo"),false);assert.equal(disposals.has("new-geo"),false);
  assert.equal(disposals.get("owned-bitmap"),1);assert.equal(disposals.has("shared-bitmap"),false);
  mount("replacement");const replacement=model("replacement");requests.get("replacement")({scene:replacement});
  assert.equal(ship.visual.userData.flightShipId,"replacement");
  for(const kind of ["geo","mat","tex"])assert.equal(disposals.get("new-"+kind),1);
  mount("after-release");input.release();requests.get("after-release")({scene:model("after-release")});
  assert.equal(ship.visual.userData.flightShipId,"replacement");assert.equal(scene.children.length,2);
  for(const kind of ["geo","mat","tex"])assert.equal(disposals.get("after-release-"+kind),1);
});


test("ship previews use only exact assets and ignore a stale failed image",()=>{
  const src=read("mini-sim/assets/js/mini-sim.js");
  const body=src.slice(src.indexOf("  function renderShipPreview("),src.indexOf("  function renderFlightPicker("));
  const make=Function("byName","document",body+";return renderShipPreview");
  const preview={child:null,value:"",appendChild(img){this.child=img;img.parentNode=this;},
    set textContent(s){if(this.child)this.child.parentNode=null;this.child=null;this.value=s;},get textContent(){return this.value;}};
  const render=make({"mesh/ships/previews/opal.webp":"/opal","other/missing.webp":"/wrong","mesh/ships/previews/jetjet.webp":"/jetjet"},{createElement(){return {style:{},addEventListener(_event,fn){this.fail=fn;}};}});
  render(preview,{id:"missing",name:"Missing"},true);assert.equal(preview.textContent,"Missing · No preview");
  render(preview,{id:"opal",name:"Opal"},true);const first=preview.child;assert.equal(first.src,"/opal");assert.equal(first.decoding,"async");
  render(preview,{id:"jetjet",name:"Jetjet"},false);const second=preview.child;
  first.fail();assert.equal(preview.child,second);assert.equal(second.src,"/jetjet");
  second.fail();assert.equal(preview.textContent,"Jetjet · нет превью");assert.equal(preview.child,null);
});
