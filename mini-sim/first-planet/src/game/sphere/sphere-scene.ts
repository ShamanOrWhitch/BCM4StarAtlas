/**
 * The scene of Orbis (orbis.ts): a sphere planet with rolling hills, the home base and the captain's
 * ships on the north pole, the castle tiers, six pirate towers, two villages, the shielded fortress on
 * the south pole, the loot on the ground and the bolts. The camera follows the ship over the curve of
 * the sphere. One WebGL context.
 *
 * Owner 26.11.2026: "мы разработали кучу моделек, а ты генеришь простейшие модели … старайся
 * использовать готовые решения по glb в репозитории". The ships are the catalogue's own GLBs
 * (game/ships.ts), the captain a Crew model, the crate the island's chest; a simple shape stands in
 * only while a model loads (or where the repository has none yet: boards, barrels, backpacks).
 */
import { cubeSphere } from "./cube-sphere";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { meshUrl, propUrl } from "@/game/mesh-url";
import { pilotShip, shipUrl } from "@/game/ships";
import { aimNose, settleNose, releaseBakedSource } from "@/game/island/bake";
import { createOrbisModelLifetime } from "./model-lifetime";
import { freePerson, personBody } from "@/game/island/crew-person";
import { captainPerson } from "./captain";
import {
  CAPTAIN_MODEL,
  CASTLE_TIERS,
  FLEET,
  FORTRESS,
  HAULER,
  HOME,
  SPELL,
  type SpellId,
  ORBIS,
  VILLAGES,
  orbisHeight,
  orbisVisible,
  type LootKind,
  type Orbis,
} from "./orbis";

type V = { x: number; y: number; z: number };
const Y = new THREE.Vector3(0, 1, 0);
/** She looks at the camera of the briefing, her back to the ships. */
const CAPTAIN_TURN = Math.PI - 0.17;

export function createOrbisScene(canvas: HTMLCanvasElement, game: Orbis) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false });
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x1b2440);
  scene.fog = new THREE.Fog(0x1b2440, 160, 560);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.3, 6000);
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x3a2c1e, 0.9));
  const sun = new THREE.DirectionalLight(0xfff0d8, 1.25);
  sun.position.set(260, 320, 180);
  scene.add(sun);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const keepG = <T extends THREE.BufferGeometry>(g: T) => { geos.push(g); return g; };
  const keepM = <T extends THREE.Material>(m: T) => { mats.push(m); return m; };
  const R = ORBIS.radius;
  const ground = (n: V, lift = 0) => game.state.ground(n, lift);
  /** Stand an object on the sphere at unit direction n, its +Y along the normal. */
  const stand = (obj: THREE.Object3D, n: V, lift = 0) => {
    const p = ground(n, lift);
    obj.position.set(p.x, p.y, p.z);
    const u = new THREE.Vector3(n.x, n.y, n.z).normalize();
    obj.quaternion.setFromUnitVectors(Y, u);
    return obj;
  };

  const focus = new THREE.Vector3(HOME.x, HOME.y, HOME.z);
  const nextFocus = new THREE.Vector3();
  function terrain() {
    const { vertices, indices } = cubeSphere(focus);
    const planetGeo = new THREE.BufferGeometry();
    const pos = new THREE.Float32BufferAttribute(new Float32Array(vertices.length * 3), 3);
    planetGeo.setAttribute("position", pos);
    planetGeo.setIndex(indices);
    const colors: number[] = [];
    const c = new THREE.Color(), low=new THREE.Color(0x344f59), high=new THREE.Color(0xbb9b71), bandColor=new THREE.Color(0x8d6850);
    for (const [i,n] of vertices.entries()) {
      const h = orbisHeight(n);
      const r = R + h;
      pos.setXYZ(i, n.x * r, n.y * r, n.z * r);
      // Atmospheric bands, ochre ridges and dark condensate basins; no additional texture fetch.
      if (Math.abs(n.y) > 0.93) c.setHex(0x9a958a);
      else {
        const band=.5+.5*Math.sin(n.y*21+n.x*3+n.z*2);
        c.copy(low).lerp(high,Math.max(0,Math.min(1,h/16)));
        c.lerp(bandColor,band*.22);
      }
      colors.push(c.r, c.g, c.b);
    }
    planetGeo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    planetGeo.computeVertexNormals();
    return planetGeo;
  }
  const planetGeo = keepG(terrain());
  const planet = new THREE.Mesh(planetGeo, keepM(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: false })));
  scene.add(planet);

  const box = keepG(new THREE.BoxGeometry(1, 1, 1));
  const cyl = keepG(new THREE.CylinderGeometry(0.5, 0.5, 1, 12));
  const cone = keepG(new THREE.ConeGeometry(0.5, 1, 10));
  const ball = keepG(new THREE.SphereGeometry(0.5, 12, 8));
  const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => keepM(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra }));
  const part = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx: number, sy: number, sz: number) => {
    const mesh = new THREE.Mesh(geo, m);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    return mesh;
  };

  // Ready GLBs from the repository. A model is fitted to a length (ships) or a height (people) and
  // turned so its nose looks along +Z, the way the ship group flies.
  const loader = new GLTFLoader();
  let alive = true;
  const lifetime = createOrbisModelLifetime<THREE.Object3D, THREE.Object3D>(model => {
    const skeletons = new Set<THREE.Skeleton>();
    model.traverse(node => {
      const mesh = node as THREE.SkinnedMesh;
      if (mesh.isSkinnedMesh && mesh.skeleton) skeletons.add(mesh.skeleton);
    });
    skeletons.forEach(skeleton => skeleton.dispose());
    releaseBakedSource(model);
  });
  function retireTree(root: THREE.Object3D) {
    root.traverse(node => lifetime.retire(node));
  }
  function clearOwned(holder: THREE.Group) {
    holder.children.forEach(retireTree);
    holder.clear();
  }
  function dressWith(holder: THREE.Group, url: string, fit: { length?: number; height?: number; arrival?: boolean }, nose = "") {
    if (!url) return;
    loader.load(url, (gltf) => {
      const model = gltf.scene;
      lifetime.attach(holder, model, () => {
      // A hull's nose is found as the island finds it (bake.ts aimNose: the catalogue axis, else the
      // part names) and then turned to +Z, the way the Orbis ship flies.
      if (fit.length) {
        // Incoming space hulls may be stored nose-up; normalize pitch before the Orbis +Z turn.
        if (fit.arrival) settleNose(model, nose);
        else aimNose(model, nose);
        model.rotation.y += Math.PI;
      }
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const size = box.getSize(new THREE.Vector3());
      const k = fit.height ? fit.height / Math.max(0.01, size.y) : (fit.length ?? 6) / Math.max(0.01, Math.max(size.x, size.z));
      const pivot = new THREE.Group();
      const centre = box.getCenter(new THREE.Vector3());
      model.position.sub(new THREE.Vector3(centre.x, fit.height ? box.min.y : centre.y, centre.z));
      pivot.add(model);
      pivot.scale.setScalar(k);
      holder.clear();
      holder.add(pivot);
      });
    }, undefined, () => { /* keep the stand-in shape */ });
  }
  const shipModel = (id: string, length: number) => {
    const ship = pilotShip(id);
    const holder = new THREE.Group();
    holder.add(makeShip());
    dressWith(holder, shipUrl(ship.flightFile), { length }, ship.nose);
    return holder;
  };

  // Home base: a stone apron, the captain, three parked ships, and the castle that grows.
  const stone = mat(0xd9ccb0);
  const dark = mat(0x8c8070);
  const home = new THREE.Group();
  home.add(part(cyl, dark, 0, 0, 0, 26, 0.6, 26));
  const captain = new THREE.Group();
  captain.add(part(cyl, mat(0x2d4a7a), 0, 0.9, 0, 0.7, 1.8, 0.7), part(ball, mat(0xe7c7a5), 0, 2.1, 0, 0.6, 0.6, 0.6));
  captain.position.set(4, 0.3, 6);
  captain.rotation.y = CAPTAIN_TURN;
  dressWith(captain, propUrl(CAPTAIN_MODEL), { height: 1.85 });
  home.add(captain);
  // The same door as the deck, the islands and the Ring (IDEA-160, D5): a figure made of a Crew NFT card.
  // Until it is built, or without Crew Core, the model of the race stands there.
  let captainBody: THREE.Group | null = null;
  void captainPerson().then((person) => personBody(THREE, person, () => alive)).then((body) => {
    if (!body) return;
    if (!alive) { freePerson(body); return; }
    lifetime.retire(captain);
    captain.clear();
    const tall = new THREE.Box3().setFromObject(body).getSize(new THREE.Vector3()).y;
    body.scale.setScalar(1.85 / Math.max(0.01, tall));
    captain.add(body);
    captainBody = body;
  });
  const fleetColors: Record<string, number> = { skiff: 0x3fb4ff, barge: 0xc7903a, lancer: 0xd84a4a };
  const fallbackHullMat = mat(0x9aa4b2);
  const fallbackWingMat = mat(0x2a2f38);
  const fallbackEngineMat = mat(0xffd27a, { emissive: 0x553300 });
  const makeShip = () => {
    const g = new THREE.Group();
    g.add(part(box, fallbackHullMat, 0, 0, 0, 1.6, 0.6, 3.6));
    g.add(part(box, fallbackWingMat, 0, 0, 0.4, 4.6, 0.18, 1.2));
    g.add(part(cone, fallbackEngineMat, 0, 0, 2.1, 0.5, 0.9, 0.5).rotateX(Math.PI / 2));
    return g;
  };
  const parked: THREE.Group[] = [];
  FLEET.forEach((make, i) => {
    const s = shipModel(make.model, make.length);
    s.position.set(-9 + i * 9, 1.4, 10);
    home.add(s);
    parked.push(s);
  });
  void fleetColors;
  const castle = new THREE.Group();
  castle.position.set(-6, 0.3, -6);
  const H = 3.6;
  const tiers = [new THREE.Group(), new THREE.Group(), new THREE.Group(), new THREE.Group()];
  tiers[0].add(part(box, dark, 0, 0.2, 0, H * 2 + 0.6, 0.5, H * 2 + 0.6));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => tiers[0].add(part(box, stone, sx * H, 0.6, sz * H, 0.9, 0.8, 0.9)));
  tiers[1].add(part(box, stone, 0, 1.3, -H, H * 2, 2.2, 0.45), part(box, stone, -H, 1.3, 0, 0.45, 2.2, H * 2), part(box, stone, 0, 1.3, H, H * 2, 2.2, 0.45));
  tiers[1].add(part(box, stone, H, 1.3, -H * 0.55, 0.45, 2.2, H * 0.9), part(box, stone, H, 1.3, H * 0.55, 0.45, 2.2, H * 0.9));
  [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => tiers[2].add(part(box, stone, sx * H, 2.1, sz * H, 1.4, 3.6, 1.4)));
  tiers[3].add(part(box, stone, 0, 2.9, 0, 2.6, 5.2, 2.6), part(box, dark, 0, 5.7, 0, 3, 0.4, 3), part(box, dark, 0, 7, 0, 0.12, 2.4, 0.12));
  const flag = new THREE.Mesh(keepG(new THREE.PlaneGeometry(1.4, 0.8)), mat(0xffb347, { side: THREE.DoubleSide }));
  flag.position.set(0.72, 7.8, 0);
  tiers[3].add(flag);
  castle.add(...tiers);
  home.add(castle);
  stand(home, HOME, 0);
  scene.add(home);

  // Villages: a few houses around a well.
  const villageMeshes: THREE.Group[]=[];
  const villageBeacons: THREE.Mesh[]=[];
  const villageStockMeshes: THREE.Mesh[][]=[];
  const villageGreen=mat(0x54d69a,{emissive:0x1c7446});
  const villageRed=mat(0xe77956,{emissive:0x692810});
  const villageNeutral=mat(0xe3bd66,{emissive:0x61451c});
  const villageCargo=mat(0xb6a078);
  for (const v of VILLAGES) {
    const g = new THREE.Group();
    for (let k = 0; k < 5; k += 1) {
      const a = (k / 5) * Math.PI * 2;
      g.add(part(box, mat(0xe3d2b0), Math.cos(a) * 7, 1.2, Math.sin(a) * 7, 3, 2.4, 3));
      g.add(part(cone, mat(0x9a4f35), Math.cos(a) * 7, 3, Math.sin(a) * 7, 4.4, 1.6, 4.4));
    }
    g.add(part(cyl, dark, 0, 0.5, 0, 1.6, 1, 1.6));
    const beacon=part(box,villageNeutral,0,4.1,0,.55,.65,.55);
    g.add(part(box,dark,0,2.2,0,.18,3.5,.18),beacon);
    villageBeacons.push(beacon);
    const stock=[0,1,2].map(i=>part(box,villageCargo,-2+i*1.3,.5,2.5,1.1,1,1.1));
    stock.forEach(m=>{m.visible=false;g.add(m);});villageStockMeshes.push(stock);
    stand(g, v.n, 0);
    scene.add(g);villageMeshes.push(g);
  }

  // Pirate towers: a dark shaft with a red crown; rubble when down.
  const towerMat = mat(0x3a3740);
  const crownMat = mat(0xff4a3a, { emissive: 0x661010 });
  // A tower hacked with SupaFlex is ours: a blue crown and a light per level over the crown. No ship on the roof (owner
  // 03.12.2026: "убери Maxhog с крыши башни — это грузовой транспорт, по планете грузы возить").
  const ownMat = mat(0x3aa0ff, { emissive: 0x103a66 });
  const lampMat = mat(0x9fe8ff, { emissive: 0x6fd8ff });
  const towers = game.state.towers.map((t) => {
    const g = new THREE.Group();
    const up = new THREE.Group();
    const crown = part(cone, crownMat, 0, 9, 0, 3, 2.4, 3);
    up.add(part(cyl, towerMat, 0, 4, 0, 2.2, 8, 2.2), crown);
    const lamps = [0, 1, 2].map((k) => { const l = part(box, lampMat, (k - 1) * 1.1, 11, 0, 0.6, 0.6, 0.6); l.visible = false; up.add(l); return l; });
    const rubble = new THREE.Group();
    for (let k = 0; k < 6; k += 1) rubble.add(part(box, towerMat, (k % 3) - 1, 0.4, Math.floor(k / 3) - 0.5, 1.2, 0.8, 1.1));
    rubble.visible = false;
    g.add(up, rubble);
    stand(g, t.n, -0.2);
    scene.add(g);
    return { g,up, rubble, crown, lamps };
  });

  // The fortress on the south pole and its shield.
  const fortress = new THREE.Group();
  fortress.add(part(cyl, mat(0x2c2a33), 0, 4, 0, 16, 8, 16), part(cone, crownMat, 0, 10, 0, 10, 5, 10));
  const hatch = part(cyl, mat(0x0d0d12), 0, 8.2, 0, 5, 0.3, 5);
  hatch.visible = false;
  fortress.add(hatch);
  const shield = new THREE.Mesh(ball, keepM(new THREE.MeshBasicMaterial({ color: 0x7fd8ff, transparent: true, opacity: 0.22, depthWrite: false })));
  shield.scale.setScalar(30);
  shield.position.y = 4;
  fortress.add(shield);
  stand(fortress, FORTRESS, 0);
  scene.add(fortress);

  // Loot on the ground: boards, crates, barrels, backpacks.
  const lootMats = { board: mat(0xa0703c), crate: mat(0xc69a52), barrel: mat(0x6b4a2e), backpack: mat(0x5f7d3a) };
  const lootLook: Record<LootKind, () => THREE.Object3D> = {
    board: () => { const g = new THREE.Group(); [0, 0.22, 0.44].forEach((y) => g.add(part(box, lootMats.board, 0, y, 0, 2.4, 0.18, 0.5))); return g; },
    crate: () => { const g = new THREE.Group(); g.add(part(box, lootMats.crate, 0, 0.5, 0, 1.1, 1.1, 1.1)); dressWith(g, meshUrl("chest.glb"), { height: 1.1 }); return g; },
    barrel: () => part(cyl, lootMats.barrel, 0, 0.65, 0, 1, 1.3, 1),
    backpack: () => part(box, lootMats.backpack, 0, 0.45, 0, 0.9, 1, 0.6),
  };
  const dropMeshes: Array<THREE.Object3D | null> = [];
  // Marked loot (ours, a hauler will fetch it): a blue ring over it.
  const markMat = mat(0x6fd8ff, { emissive: 0x2a7fbf });
  const markGeo = keepG(new THREE.TorusGeometry(1.3, 0.12, 6, 20));

  // Haulers: Maxhog cargo ships (owner 03.12.2026), ours with a blue beacon, the pirates' with a red one; the cargo hangs under.
  const beaconOurs = mat(0x6fd8ff, { emissive: 0x3fa8ff });
  const beaconPirate = mat(0xff5a3a, { emissive: 0xaa2010 });
  const haulerMeshes: Array<{ g: THREE.Group; cargo: THREE.Group; kind: string }> = [];

  // The player's ship (the model of the ship the captain lent) and the bolts.
  const shipMesh = new THREE.Group();
  scene.add(shipMesh);
  let shipMeshFor = "";
  const boltGeo = keepG(new THREE.SphereGeometry(0.35, 8, 6));
  const ours = keepM(new THREE.MeshBasicMaterial({ color: 0x8ff8ff }));
  const theirs = keepM(new THREE.MeshBasicMaterial({ color: 0xff5a3a }));
  const boltMeshes: THREE.Mesh[] = [];
  // Spells (IDEA-057 step 4): the missile a bigger orange bolt; the blast a fading dome on the ground; the shield a
  // bubble round the ship; spell orbs glowing balls in each spell's colour, bobbing over the ground.
  const missileMat = keepM(new THREE.MeshBasicMaterial({ color: 0xffa23a }));
  const spellColor: Record<SpellId, number> = { missile: 0xffa23a, blast: 0xff4fd8, shield: 0x6fd8ff, repair: 0x7dff8a };
  const blastMat = keepM(new THREE.MeshBasicMaterial({ color: 0xff4fd8, transparent: true, opacity: 0.5, depthWrite: false }));
  const blastMeshes: THREE.Mesh[] = [];
  const shieldBubble = new THREE.Mesh(ball, keepM(new THREE.MeshBasicMaterial({ color: 0x6fd8ff, transparent: true, opacity: 0.25, depthWrite: false })));
  shieldBubble.visible = false;
  scene.add(shieldBubble);
  const orbMats = Object.fromEntries(Object.entries(spellColor).map(([k, c]) => [k, mat(c, { emissive: c, emissiveIntensity: 0.8 })])) as unknown as Record<SpellId, THREE.Material>;
  const orbMeshes: THREE.Mesh[] = [];

  let w = 1, h = 1;
  const renderSize=new THREE.Vector2();
  function resize() {
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    renderer.getSize(renderSize);
    if (cw === w && ch === h && renderSize.x===cw && renderSize.y===ch) return;
    w = cw; h = ch;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  // PLANET-CORE-1: the real displaced Orbis mesh, in the existing renderer.
  // Markers use two untextured draw calls, not a second canvas or planet mesh.
  const orbitMarkers = new THREE.BufferGeometry();
  const markerPositions:number[]=[], markerColors:number[]=[];
  for(const mark of [{n:HOME,color:0x8fe5ff},{n:FORTRESS,color:0xed766a},
    ...game.state.towers.map(t=>({n:t.n,color:0xed766a})),...VILLAGES.map(v=>({n:v.n,color:0xb5ed9c}))]){
    const p=ground(mark.n,2.5);
    markerPositions.push(p.x,p.y,p.z);
    const c=new THREE.Color(mark.color);
    markerColors.push(c.r,c.g,c.b);
  }
  orbitMarkers.setAttribute("position",new THREE.Float32BufferAttribute(markerPositions,3));
  orbitMarkers.setAttribute("color",new THREE.Float32BufferAttribute(markerColors,3));
  keepG(orbitMarkers);
  const points=new THREE.Points(orbitMarkers,keepM(new THREE.PointsMaterial({vertexColors:true,size:7,sizeAttenuation:false})));
  points.visible=false;scene.add(points);
  const markerGeo=keepG(new THREE.BufferGeometry());
  markerGeo.setAttribute("position",new THREE.Float32BufferAttribute([0,0,0],3));
  const markerMat=keepM(new THREE.PointsMaterial({color:0xffd23a,size:13,sizeAttenuation:false}));
  const marker=new THREE.Points(markerGeo,markerMat);
  marker.visible=false;scene.add(marker);
  const ray=new THREE.Raycaster();
  let orbitRendered=false;
  let lastRender={mode:"briefing",calls:0,triangles:0,textures:0,maxTextureSide:0,contexts:1};
  function orbitStats(){
    let maxTextureSide=0;
    if(lastRender.mode!=="orbit"){
      scene.traverseVisible(o=>{
        const mesh=o as THREE.Mesh;
        if(!mesh.material)return;
        for(const m of Array.isArray(mesh.material)?mesh.material:[mesh.material]){
          for(const value of Object.values(m)){
            if(value instanceof THREE.Texture){
              const im=value.image as {width?:number;height?:number}|undefined;
              maxTextureSide=Math.max(maxTextureSide,im?.width||0,im?.height||0);
            }
          }
        }
      });
    }
    return {...lastRender,maxTextureSide};
  }
  function recordRender(mode:string){
    lastRender={mode,calls:renderer.info.render.calls,triangles:renderer.info.render.triangles,textures:renderer.info.memory.textures,maxTextureSide:0,contexts:1};
  }
  function pickOrbit(clientX:number,clientY:number){
    if(game.state.orbit?.stage!=="select"||!orbitRendered)return false;
    const rect=canvas.getBoundingClientRect();
    if(rect.width<1||rect.height<1)return false;
    const ndc=new THREE.Vector2(2*(clientX-rect.left)/rect.width-1,1-2*(clientY-rect.top)/rect.height);
    if(Math.abs(ndc.x)>1||Math.abs(ndc.y)>1)return false;
    ray.setFromCamera(ndc,camera);
    const hit=ray.intersectObject(planet,false)[0];
    if(!hit)return false;
    const p=hit.point.normalize();
    return game.selectOrbitPoint({x:p.x,y:p.y,z:p.z});
  }
  function drawOrbit(){
    const o=game.state.orbit!;
    const n=o.view;
    const half=Math.atan(Math.tan(THREE.MathUtils.degToRad(camera.fov/2))*Math.min(1,camera.aspect));
    const distance=(R+8)/Math.sin(half*.82);
    camera.position.set(n.x,n.y,n.z).multiplyScalar(distance);
    camera.up.set(0,1,0);camera.lookAt(0,0,0);camera.updateMatrixWorld(true);
    const p=ground(o.candidate.n,4);
    marker.position.set(p.x,p.y,p.z);
    markerMat.color.setHex(o.candidate.safe?0xffd23a:0xff5656);
    const oldBg=scene.background,oldFog=scene.fog;
    const keep=new Set<THREE.Object3D>([planet,points,marker,sun]);
    const visible=scene.children.map(obj=>[obj,obj.visible] as const);
    try{
      for(const [obj] of visible)obj.visible=keep.has(obj)||(obj as THREE.Light).isLight===true;
      scene.background=new THREE.Color(0x080f20);scene.fog=null;
      renderer.render(scene,camera);
      recordRender("orbit");
      orbitRendered=true;
    }finally{
      for(const [obj,v] of visible)obj.visible=v;
      scene.background=oldBg;scene.fog=oldFog;
    }
  }

  const basis = new THREE.Matrix4();
  const patrolMeshes=game.state.patrols.map(()=>{const g=shipModel(FLEET[2].model,FLEET[2].length);scene.add(g);return g;});
  const mobUp=new THREE.Vector3(),mobForward=new THREE.Vector3(),mobRight=new THREE.Vector3();
  function frame(time: number) {
    if (!alive) return;
    resize();
    const s = game.state;
    if(s.orbit?.stage==="select"){drawOrbit();return;}
    orbitRendered=false;
    const at = s.ship?.position ?? HOME;
    nextFocus.set(at.x, at.y, at.z).normalize();
    // Move the fine patch every ~18 m. Reuse the mesh and its raycast target.
    if (focus.distanceToSquared(nextFocus) > 0.03 ** 2) {
      focus.copy(nextFocus);
      const old = planet.geometry;
      planet.geometry = terrain();
      geos[geos.indexOf(old)] = planet.geometry;
      old.dispose();
    }
    tiers.forEach((tier, i) => { tier.visible = i <= s.castle; });
    flag.rotation.y = Math.sin(time * 0.0013) * 0.25;
    s.towers.forEach((t, i) => {
      const tw = towers[i];
      tw.up.visible = t.hp > 0;
      tw.rubble.visible = t.hp <= 0;
      tw.crown.material = t.captured ? ownMat : crownMat;
      tw.lamps.forEach((l, k) => { l.visible = !!t.captured && k < (t.level ?? 1); });
    });
    villageBeacons.forEach((beacon,i)=>{
      beacon.material=!s.villages[i].rewarded?villageNeutral:game.villageOperational(i)?villageGreen:villageRed;
      const pending=game.villagePending(i);
      villageStockMeshes[i].forEach((m,k)=>{m.visible=k<pending;});
    });
    shield.visible = game.shieldUp();
    hatch.visible = s.fortress.open;

    while (dropMeshes.length < s.drops.length) {
      const d = s.drops[dropMeshes.length];
      if (d.taken) { dropMeshes.push(null); continue; }
      const m = lootLook[d.kind]();
      const n = { x: d.at.x, y: d.at.y, z: d.at.z };
      stand(m, n, 0);
      scene.add(m);
      dropMeshes.push(m);
    }
    s.drops.forEach((d, i) => {
      const m = dropMeshes[i];
      if (!m) return;
      if (d.taken) {
        retireTree(m);
        scene.remove(m);
        dropMeshes[i] = null;
        return;
      }
      m.rotateY(0.01);
      if (d.ours && !m.userData.mark) {
        const ring = new THREE.Mesh(markGeo, markMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.y = 2.2;
        m.add(ring);
        m.userData.mark = ring;
      }
    });

    while (haulerMeshes.length < s.haulers.length) {
      const h = s.haulers[haulerMeshes.length];
      const g = new THREE.Group();
      g.add(shipModel(HAULER.model, HAULER.length));
      g.add(part(ball, h.pirate ? beaconPirate : beaconOurs, 0, 2.2, 0, 0.7, 0.7, 0.7));
      const cargo = new THREE.Group();
      cargo.position.y = -2.4;
      g.add(cargo);
      scene.add(g);
      haulerMeshes.push({ g, cargo, kind: "" });
    }
    s.haulers.forEach((h, i) => {
      const hm = haulerMeshes[i];
      hm.g.visible = h.task !== "down";
      if (!hm.g.visible) return;
      const u = new THREE.Vector3(h.n.x, h.n.y, h.n.z);
      const f = new THREE.Vector3(h.fwd.x, h.fwd.y, h.fwd.z);
      f.addScaledVector(u, -f.dot(u));
      if (f.lengthSq() < 1e-6) f.set(1, 0, 0).addScaledVector(u, -u.x);
      f.normalize();
      const r = new THREE.Vector3().crossVectors(u, f).normalize();
      hm.g.quaternion.setFromRotationMatrix(basis.makeBasis(r, u, f));
      hm.g.position.set(h.at.x, h.at.y, h.at.z);
      const kind = h.cargo ?? "";
      if (kind !== hm.kind) {
        hm.kind = kind;
        clearOwned(hm.cargo);
        if (h.cargo) hm.cargo.add(lootLook[h.cargo]());
      }
    });

    while (boltMeshes.length < s.bolts.length) { const m = new THREE.Mesh(boltGeo, ours); scene.add(m); boltMeshes.push(m); }
    boltMeshes.forEach((m, i) => {
      const b = s.bolts[i];
      m.visible = !!b;
      if (!b) return;
      m.material = b.enemy ? theirs : b.seek ? missileMat : ours;
      m.scale.setScalar(b.seek ? 2 : 1);
      m.position.set(b.at.x, b.at.y, b.at.z);
    });

    while (blastMeshes.length < s.blasts.length) { const m = new THREE.Mesh(ball, blastMat); scene.add(m); blastMeshes.push(m); }
    blastMeshes.forEach((m, i) => {
      const b = s.blasts[i];
      m.visible = !!b;
      if (!b) return;
      const k = 1 - b.life / SPELL.blastLife;
      m.position.set(b.at.x, b.at.y, b.at.z);
      m.scale.setScalar(2 * SPELL.blastRadius * (0.3 + 0.7 * k));
    });
    while (orbMeshes.length < s.orbs.length) {
      const o = s.orbs[orbMeshes.length];
      const m = new THREE.Mesh(ball, orbMats[o.spell]);
      m.scale.setScalar(1.6);
      scene.add(m);
      orbMeshes.push(m);
    }
    s.orbs.forEach((o, i) => {
      const m = orbMeshes[i];
      m.visible = !o.taken;
      const r = Math.hypot(o.at.x, o.at.y, o.at.z) || 1;
      const bob = 0.4 * Math.sin(time * 0.003 + i);
      m.position.set(o.at.x + (o.at.x / r) * bob, o.at.y + (o.at.y / r) * bob, o.at.z + (o.at.z / r) * bob);
    });

    const ship = s.ship;
    shieldBubble.visible = !!ship && s.shieldFor > 0;
    if (ship && shieldBubble.visible) {
      shieldBubble.position.set(ship.position.x, ship.position.y, ship.position.z);
      shieldBubble.scale.setScalar(11 + 0.4 * Math.sin(time * 0.01));
    }
    const hullKey = s.arrivalShip?.file ?? s.fleetId ?? "";
    if (ship && hullKey !== shipMeshFor) {
      shipMeshFor = hullKey;
      const make = game.activeMake();
      clearOwned(shipMesh);
      if (s.arrivalShip) {
        const holder = new THREE.Group();
        holder.add(makeShip());
        dressWith(holder, shipUrl(s.arrivalShip.file.replace(/^mesh\//,"")), { length: make.length, arrival: true }, s.arrivalShip.nose ?? "");
        shipMesh.add(holder);
      } else shipMesh.add(shipModel(make.model, make.length));
      // The ship taken leaves its berth.
      parked.forEach((p, i) => { p.visible = FLEET[i].id !== s.fleetId; });
    }
    if (ship) {
      shipMesh.visible = true;
      const f = new THREE.Vector3(ship.forward.x, ship.forward.y, ship.forward.z);
      const u = new THREE.Vector3(ship.up.x, ship.up.y, ship.up.z);
      const r = new THREE.Vector3().crossVectors(u, f).normalize();
      // The hull and the chase camera follow the nose; at nose 0 both are as over level flight.
      const nose=(ship.nose||0)+(ship.liftTilt||0), cosNose=Math.cos(nose), sinNose=Math.sin(nose);
      const pf=f.clone().multiplyScalar(cosNose).addScaledVector(u,sinNose), pu=u.clone().multiplyScalar(cosNose).addScaledVector(f,-sinNose);
      basis.makeBasis(r, pu, pf);
      shipMesh.quaternion.setFromRotationMatrix(basis);
      shipMesh.rotateZ(ship.bank);
      shipMesh.position.set(ship.position.x, ship.position.y, ship.position.z);
      const p = new THREE.Vector3(ship.position.x, ship.position.y, ship.position.z);
      // Owner 19.12: looking up with the ship showed only hull. Chase distance follows the hull size and the
      // camera aims far ahead, so the ship sits in the lower third and the way ahead stays visible.
      const hull=game.activeMake().length;
      const chaseBack=Math.max(15,hull*1.9), chaseUp=Math.max(7,hull*0.95);
      // Owner 19.12 (live): high over the small planet (R 140 then, arrival 60 m) the ground lies ~45° below the
      // nose line, so aiming along the nose showed only sky. Aim at the ground ahead of the ship instead.
      const ahead=p.clone().addScaledVector(f,Math.max(40,hull*4));
      const aheadN=ahead.clone().normalize();
      const g=ground({x:aheadN.x,y:aheadN.y,z:aheadN.z},hull*0.35);
      // A rigid chase rig cancels all visible pitch. Keep part of the horizon
      // stable, while following enough of the turn to see the flight path.
      const follow = -nose * .45;
      const aim=new THREE.Vector3(g.x,g.y,g.z).sub(p).applyAxisAngle(r,follow).add(p);
      const chaseForward=f.clone().applyAxisAngle(r,follow);
      const chaseUpAxis=u.clone().applyAxisAngle(r,follow);
      camera.position.copy(p).addScaledVector(chaseForward, -chaseBack).addScaledVector(chaseUpAxis, chaseUp);
      // The chase camera must not dive below a newly introduced ridge.
      const cameraNormal=mobUp.copy(camera.position).normalize();
      const minCameraRadius=R+orbisHeight(cameraNormal)+2.5;
      if(camera.position.length()<minCameraRadius)camera.position.copy(cameraNormal).multiplyScalar(minCameraRadius);
      camera.up.copy(chaseUpAxis);
      camera.lookAt(aim);
      // Keep the tail in frame even when the terrain lifts the camera.
      const localShip=p.clone().sub(camera.position).applyQuaternion(camera.quaternion.clone().invert());
      const elevation=Math.atan2(localShip.y,-localShip.z);
      if(elevation < -.16) camera.rotateX(elevation + .16);
      if(s.orbit?.stage==="descent"){
        const t=Math.min(1,s.orbit.elapsed/2);
        camera.position.addScaledVector(u,75*(1-t));
        camera.lookAt(aim);
      }
    } else {
      // The captain's word: face to face with her, the ships behind. The panel takes the right side of a wide
      // screen and the bottom of a tall one, so she is moved out of its way.
      shipMesh.visible = false;
      const tall = camera.aspect < 0.9, halfV = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      camera.up.set(0, 1, 0);
      home.updateMatrixWorld();
      camera.position.copy(home.localToWorld(new THREE.Vector3(4.6, 1.95, tall ? 1.7 : 2.4)));
      camera.lookAt(home.localToWorld(new THREE.Vector3(4, tall ? 1.7 : 1.45, 6)));
      if (tall) camera.rotateX(-Math.atan(0.7 * halfV));
      else camera.rotateY(-Math.atan(0.6 * halfV * camera.aspect));
      if (captainBody) captainBody.rotation.y = 0.05 * Math.sin(time * 0.0006);
    }
    // Horizon rejection applies to whole object groups before Three traverses their children.
    const eye=camera.position;
    home.visible=orbisVisible(eye,home.position,28);
    fortress.visible=orbisVisible(eye,fortress.position,24);
    villageMeshes.forEach(g=>{g.visible=orbisVisible(eye,g.position,15);});
    towers.forEach(t=>{t.g.visible=orbisVisible(eye,t.g.position,15);});
    dropMeshes.forEach(g=>{if(g)g.visible=orbisVisible(eye,g.position,3);});
    s.haulers.forEach((h,i)=>{haulerMeshes[i].g.visible=h.task!=="down"&&orbisVisible(eye,h.at,14);});
    s.patrols.forEach((mob,i)=>{
      const g=patrolMeshes[i];g.visible=mob.hp>0&&orbisVisible(eye,mob.at,9);
      if(!g.visible)return;
      g.position.set(mob.at.x,mob.at.y,mob.at.z);
      mobUp.set(mob.n.x,mob.n.y,mob.n.z);mobForward.set(mob.fwd.x,mob.fwd.y,mob.fwd.z);
      mobRight.crossVectors(mobUp,mobForward).normalize();
      g.quaternion.setFromRotationMatrix(basis.makeBasis(mobRight,mobUp,mobForward));
    });
    renderer.render(scene, camera);
    recordRender(s.orbit?.stage==="descent"?"descent":s.phase);
  }

  function dispose() {
    if (!alive) return;
    alive = false;
    lifetime.close();
    freePerson(captainBody);
    scene.clear();
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
    renderer.dispose();
  }

  /** The castle's next tier and what it still needs (for the HUD). */
  function nextTier() {
    const t = CASTLE_TIERS[game.state.castle];
    return t ? t : null;
  }

  /** Where the captain's face is on the screen, and whether she is the figure from the card (for the probe). */
  function captainSeen() {
    const at = home.localToWorld(new THREE.Vector3(4, 1.9, 6)).project(camera);
    return { solid: !!captainBody, face: { x: at.x, y: at.y } };
  }

  /** The renderer, for the SupaFlex board to draw with while a tower is hacked (one WebGL context). */
  return { frame, dispose, captainSeen, nextTier, renderer, pickOrbit, orbitStats, netScene: scene, netShip: shipMesh };
}
