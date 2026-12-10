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
  const pick = src.slice(src.indexOf("let chosenFlight = FLIGHT_SHIPS.find"), src.indexOf("chosenFlight = pickFleetFlight("));
  assert.ok(pick.indexOf('"calico-evac"') > 0 && pick.indexOf('"calico-evac"') < pick.indexOf('"opal"'), "the menu does not start on Calico Evac");
  assert.match(pick, /BCMMiniCrewSelection\.shipId/, "a chosen ship no longer wins over the default");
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
  assert.equal(Object.keys(mapping).length, 7);
  for (const [id, stem] of Object.entries(mapping)) {
    const ship = catalog.families.find(f => f.id === id);
    assert.ok(ship && ship.parked.endsWith("/" + stem + ".glb"));
    for (const level of [1, 2]) {
      const file = new URL("../mini-sim/assets/mesh/ships/lod/" + stem + "_lod" + level + ".glb", import.meta.url);
      const bytes = readFileSync(file);
      assert.equal(bytes.toString("ascii", 0, 4), "glTF");
      const gltf = JSON.parse(bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)));
      const triangles = gltf.meshes.flatMap(m => m.primitives).reduce((n,p) => n + gltf.accessors[p.indices ?? p.attributes.POSITION].count / 3, 0);
      assert.ok(triangles > 0 && triangles <= (level === 1 ? 3000 : 800), stem);
      assert.equal(gltf.images?.length || 0, 0);
    }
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
    ${body}
    return {mountFlightHull,release(){miniSimReleased=true;},camo:()=>activeCamoHull};
  `)(THREE,scene,ship,rainbowHulls,mounted);
  const mount=id=>input.mountFlightHull({id,file:id,name:id});
  mount("old");mount("new");
  const newest=model("new");requests.get("new")({scene:newest});
  assert.equal(ship.visual.userData.flightShipId,"new");assert.equal(ship.visual.at,ship.position);
  assert.equal(ship.visual.rot,ship.quaternion);assert.equal(scene.children.length,2);
  assert.ok(scene.children.includes(parked));assert.equal(rainbowHulls.length,0);assert.equal(input.camo(),null);
  const current=ship.visual,stale=model("old");requests.get("old")({scene:stale});
  assert.equal(ship.visual,current);assert.equal(stale.parent,null);assert.deepEqual(mounted,[newest]);
  for(const id of ["old","placeholder"])for(const kind of ["geo","mat","tex"])assert.equal(disposals.get(id+"-"+kind),1);
  assert.equal(disposals.has("parked-geo"),false);assert.equal(disposals.has("new-geo"),false);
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
