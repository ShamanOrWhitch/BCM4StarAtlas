import { nearestAccent, upcomingAccent } from "./rhythm";
import { beatClock, TOPROCK_PREP, type Battle } from "./battle";
import * as THREE from "three";
import type { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { libraryUrl } from "../mesh-url";
import { bake } from "../island/bake";

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
/** Camera bounds shared by mouse, pad and touch. scripts/bboy-room.test.mjs. */
export function roomCameraPosition(yaw: number, pitch: number, radius: number) {
  const p = clamp(pitch, -.25, 1.3), r = clamp(radius, 2, 9);
  return [clamp(Math.sin(yaw)*Math.cos(p)*r,-5.7,5.7),clamp(1.15+Math.sin(p)*r,.3,4.2),clamp(Math.cos(yaw)*Math.cos(p)*r,-4.7,4.7)] as const;
}
// Keep the teacher at x=-2.45 and the ends of the barre in the portrait frame.
// Widen the lens instead of moving the camera through the rear wall.
export function roomFov(aspect:number){
  return clamp(360/Math.PI*Math.atan(.54/Math.max(.01,aspect)),58,106);
}
// The authored ceiling uses metre UVs. Give its underside indirect light
// without adding point lights or hiding the trusses at steep camera angles.
function ceilingPanels(material:THREE.MeshStandardMaterial){
  const canvas=document.createElement("canvas");
  canvas.width=canvas.height=128;
  const g=canvas.getContext("2d")!;
  g.fillStyle="#393736";g.fillRect(0,0,128,128);
  const wash=g.createLinearGradient(0,0,0,128);
  wash.addColorStop(0,"#b6a88d");wash.addColorStop(1,"#817d75");
  g.fillStyle=wash;g.fillRect(2,2,124,124);
  g.fillStyle="#534f47";
  for(let x=8;x<128;x+=8)for(let y=8;y<128;y+=8)g.fillRect(x,y,2,2);
  const map=new THREE.CanvasTexture(canvas);
  map.colorSpace=THREE.SRGBColorSpace;
  map.wrapS=map.wrapT=THREE.RepeatWrapping;
  material.emissiveMap=map;
  material.emissive.set(0xffffff);
  material.emissiveIntensity=.66;
}

const PALETTES: Record<string,[number,number,number,number]> = {
  studio:[0xe5bd89,0xb56848,0x989796,0xffe5b0],
  street:[0x967252,0x714541,0x282429,0xff344a],
  loft:[0x79513a,0x583835,0x302e31,0xf9edda],
  gallery:[0xead1a2,0xaaa7a1,0x376499,0xffebba],
  base:[0x46545d,0x313a43,0x1c303f,0x58d6ff],
  first:[0xb69a73,0x8a654b,0x554037,0xf9ac51],
  akenat:[0x574568,0x35243d,0x294b58,0x64eddb],
  fable:[0xb99c78,0x675145,0x455969,0xffda8a],
  opus:[0xc5c3b8,0x8d9390,0x516371,0xc2e8ff],
  pearce:[0x947c57,0xb3b6b6,0x244e87,0x7fbfff],
  ioki:[0x596269,0x584b45,0x252d31,0xffb23e],
};
// Room source art remains available for editing. Upload a smaller canvas to
// the GPU: floor/wall repeat per metre, the atlas contains eight stickers.
export function roomTextureSize(name:string,width:number,height:number) {
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<1||height<1||width>1024||height>1024)return null;
  const maxW=name==="stickers"?512:256,maxH=256;
  const ratio=Math.min(1,maxW/width,maxH/height);
  return [Math.max(1,Math.floor(width*ratio)),Math.max(1,Math.floor(height*ratio))] as const;
}
function roomTexture(name:string,source:THREE.Texture) {
  // TextureLoader above produces an HTML image, not an arbitrary texture payload.
  const image=source.image as HTMLImageElement;
  const size=roomTextureSize(name,image?.width,image?.height);
  if(!size)return null;
  const canvas=document.createElement("canvas");
  [canvas.width,canvas.height]=size;
  const ctx=canvas.getContext("2d");
  if(!ctx)return null;
  ctx.imageSmoothingEnabled=true;
  ctx.imageSmoothingQuality="high";
  ctx.drawImage(image,0,0,canvas.width,canvas.height);
  const tex=new THREE.CanvasTexture(canvas);
  tex.name=source.name||name;
  tex.colorSpace=THREE.SRGBColorSpace;
  // The authored sticker UVs explicitly use vTop=1-row/2; preserve the
  // original TextureLoader orientation rather than flipping atlas rows.
  tex.flipY=true;
  if(name==="floor"||name==="wall"){tex.wrapS=tex.wrapT=THREE.RepeatWrapping;}
  return tex;
}
// T07: wall-side decoration only. The central 6m x 6m dance mat stays empty.
export const RETRO_ROOM_PROPS = [
  { file: "retro_props/arcade_machine.glb", x: -5, z: -2.8, yaw: Math.PI/2, height: 1.8 },
  { file: "retro_props/cassette_kiosk.glb", x: -5, z: .4, yaw: Math.PI/2, height: 1.75 },
  { file: "retro_props/retro_figurine.glb", x: -5, z: 2.7, yaw: Math.PI/2, height: 1.05 },
  { file: "retro_props/silent_jukebox.glb", x: 5, z: -2.8, yaw: -Math.PI/2, height: 1.75 },
  { file: "retro_props/video_rental_stand.glb", x: 5, z: .8, yaw: -Math.PI/2, height: 1.7 },
] as const;
export type DanceRoom = ReturnType<typeof createDanceRoom>;
const STUDIOS: Record<string,string> = {
  pearce: "gallery",
  akenat: "loft",
  ioki: "street",
  opus: "studio",
};
export function danceTheme(planet:string,mode:Battle["mode"]){
  return mode==="solo" && Object.hasOwn(STUDIOS,planet) ? STUDIOS[planet] : planet;
}

export function createDanceRoom(canvas:HTMLCanvasElement, planet:string, loader:GLTFLoader) {
  const theme = Object.prototype.hasOwnProperty.call(PALETTES,planet) ? planet : "base";
  const [floorColor,wallColor,matColor,ledColor]=PALETTES[theme];
  const scene=new THREE.Scene();
  scene.background=new THREE.Color(0x151f27);
  const camera=new THREE.PerspectiveCamera(58,1,.08,30);
  const sun=new THREE.DirectionalLight(0xffffff,1.8);sun.position.set(2,4,3);
  const ambient=new THREE.AmbientLight(0xffffff,1.25);
  scene.add(ambient,sun);
  const fallback=new THREE.Group();scene.add(fallback);
  const material=(color:number,grid=false)=>{
    const c=document.createElement("canvas");c.width=c.height=256;
    const g=c.getContext("2d")!;
    g.fillStyle="#"+color.toString(16).padStart(6,"0");g.fillRect(0,0,256,256);
    g.strokeStyle="rgba(0,0,0,.23)";g.lineWidth=2;
    for(let i=0;i<=256;i+=grid?32:64){g.beginPath();g.moveTo(i,0);g.lineTo(i,256);g.stroke();g.beginPath();g.moveTo(0,i);g.lineTo(256,i);g.stroke();}
    const map=new THREE.CanvasTexture(c);map.colorSpace=THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({map,roughness:.92});
  };
  const floor=material(floorColor,true),wall=material(wallColor),mat=material(matColor,true);
  const led=new THREE.MeshBasicMaterial({color:ledColor}),trim=new THREE.MeshStandardMaterial({color:0x303840,roughness:.7});
  const mirror=new THREE.MeshStandardMaterial({color:0x92abb9,metalness:.65,roughness:.32});
  const box=(w:number,h:number,d:number,x:number,y:number,z:number,m:THREE.Material)=>{
    const mesh=new THREE.Mesh(new THREE.BoxGeometry(w,h,d),m);mesh.position.set(x,y,z);fallback.add(mesh);
  };
  box(12,.1,10,0,-.05,0,floor);box(6,.035,6,0,.018,0,mat);box(12,.1,10,0,4.55,0,wall);
  for(const s of [-1,1]){box(.1,4.5,10,s*6.05,2.25,0,wall);box(12,4.5,.1,0,2.25,s*5.05,wall);box(.06,.08,10,s*5.96,.32,0,led);box(12,.08,.06,0,.32,s*4.96,led);}
  box(6,2.4,.08,0,2.1,-4.94,mirror);box(6,.12,.12,0,.8,-4.86,trim);box(2.6,.85,.85,0,.43,4.45,trim);
  for(const x of [-4.6,4.6])box(.6,1.4,.6,x,.7,4.4,trim);
  for(const z of [-3,0,3])box(7,.08,.12,0,4.36,z,led);
  let alive=true,active=false,yaw=0,pitch=.24,radius=5,preset=0,cPrev=false;
  const pointers=new Map<number,{x:number;y:number}>();
  let model:THREE.Object3D|null=null;
  const appliedMaps=new Map<string,{name:string;width:number;height:number;repeat:boolean;alpha:boolean}>();
  function release(root:THREE.Object3D){
    const mats=new Set<THREE.Material>(),geos=new Set<THREE.BufferGeometry>(),textures=new Set<THREE.Texture>();
    root.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;if(m instanceof THREE.InstancedMesh)m.dispose();geos.add(m.geometry);for(const x of Array.isArray(m.material)?m.material:[m.material])mats.add(x);});
    geos.forEach(g=>g.dispose());mats.forEach(m=>{for(const v of Object.values(m))if(v instanceof THREE.Texture)textures.add(v);m.dispose();});textures.forEach(t=>t.dispose());
  }
  // Two concentric floor marks coincide at the scoring window.
  const cues=new THREE.Group();scene.add(cues);
  const ring=(r:number,color:number)=>{
    const m=new THREE.Mesh(new THREE.RingGeometry(r-.045,r,72),new THREE.MeshBasicMaterial({color,side:THREE.DoubleSide}));
    m.rotation.x=-Math.PI/2;m.position.y=.044;cues.add(m);return m;
  };
  const goal=ring(.94,0xffbd54),beat=ring(.94,0x71e5ff);
  beat.position.y=.048;
  const retro = new THREE.Group(); retro.name="retro-room-props"; scene.add(retro);
  const studio=Object.values(STUDIOS).includes(theme);
  if(studio) {
    furnishStudio(retro,theme);
    if(theme==="street")paintStreetWalls(retro);
  }
  else for (const spec of RETRO_ROOM_PROPS) {
    void loader.loadAsync(libraryUrl(spec.file)).then(gltf => {
      const source=gltf.scene;
      if(!alive){release(source);return;}
      let mesh:THREE.Mesh;
      try { mesh=bake(source,spec.height,"y"); }
      finally { release(source); }
      // bake uses a shared material; each room must own its copy on disposal.
      mesh.material=(mesh.material as THREE.Material).clone();
      const bounds=new THREE.Box3().setFromObject(mesh);
      const size=bounds.getSize(new THREE.Vector3());
      // Keep the wall-side footprint clear of the wall lights and benches even for a wide kiosk.
      const factor=Math.min(1,1.44/Math.max(size.x,size.z,.001));
      mesh.scale.setScalar(factor);
      mesh.position.set(spec.x,0,spec.z);mesh.rotation.y=spec.yaw;mesh.name=spec.file;
      // Use the rotated bounds, including models with off-centre origins.
      const placed=new THREE.Box3().setFromObject(mesh),center=placed.getCenter(new THREE.Vector3());
      mesh.position.add(new THREE.Vector3(spec.x-center.x,-placed.min.y,spec.z-center.z));
      retro.add(mesh);
    }).catch(()=>{/* optional silent decoration */});
  }
  // Optional Arena GLB; fallback is immediately playable.
  void loader.loadAsync(libraryUrl("bboy_hall/bboy_room.glb")).then(async gltf=>{
    const candidate=gltf.scene;let triangles=0;const mats=new Set<THREE.Material>();
    candidate.traverse(o=>{const m=o as THREE.Mesh;if(!m.isMesh)return;triangles+=(m.geometry.index?.count??m.geometry.attributes.position.count)/3;for(const x of Array.isArray(m.material)?m.material:[m.material])mats.add(x);});
    if(!alive||triangles>15000||mats.size>8){release(candidate);return;}
    try{
      const response=await fetch(libraryUrl("bboy_hall/themes/"+theme+"/theme.json"));
      if(response.ok){
        const manifest=await response.json();const tl=new THREE.TextureLoader();
        const light=manifest.lighting;
        const colorOK=(value:unknown):value is string=>typeof value==="string"&&/^#[0-9a-f]{6}$/i.test(value);
        if(alive&&light){
          if(colorOK(light.ambient))ambient.color.set(light.ambient);
          if(colorOK(light.directional))sun.color.set(light.directional);
          if(Number.isFinite(light.ambientIntensity))ambient.intensity=clamp(light.ambientIntensity,.5,1.5);
          if(Number.isFinite(light.directionalIntensity))sun.intensity=clamp(light.directionalIntensity,.5,2);
        }
        await Promise.all([...mats].map(async m=>{
          const name=m.name,standard=m as THREE.MeshStandardMaterial;
          const color=manifest.colors?.[name];
          if(typeof color==="string"&&/^#[0-9a-f]{6}$/i.test(color))standard.color?.set(color);
          if(studio && name==="ceiling")ceilingPanels(standard);
          if(name==="led"){standard.emissive?.set(ledColor);standard.emissiveIntensity=1;}
          if(!["floor","wall","mat","stickers"].includes(name))return;
          const file=manifest.materials?.[name]?.map??manifest.textures?.[name];
          const basename=typeof file==="string"&&/^[\w-]+\.(png|webp|jpg)$/i.test(file)?file:name+".png";
          try{
            const source=await tl.loadAsync(libraryUrl("bboy_hall/themes/"+theme+"/"+basename));
            try{
              if(!alive)return;
              const tex=roomTexture(name,source);
              if(!tex)return;
              if(studio)standard.color.set(0xffffff);
              standard.map=tex;
              if(name==="stickers"&&manifest.materials?.stickers?.alpha){
                standard.alphaTest=.25;
                standard.transparent=false;
              }
              standard.needsUpdate=true;
              appliedMaps.set(name,{name,width:tex.image.width,height:tex.image.height,
                repeat:tex.wrapS===THREE.RepeatWrapping,alpha:standard.alphaTest>0});
            }finally{source.dispose();}
          }catch{/* keep GLB material */}
        }));
      }
    }catch{/* optional theme */}
    if(!alive){release(candidate);return;}
    if(studio){const props=candidate.getObjectByName("props");if(props)props.visible=false;}
    model=candidate;scene.add(candidate);fallback.visible=false;
  }).catch(()=>{/* local fallback stays */});
  function position(){camera.position.set(...roomCameraPosition(yaw,pitch,radius));camera.lookAt(0,1.15,0);}
  const down=(e:PointerEvent)=>{if(!active||(e.pointerType==="mouse"&&e.button!==0))return;pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});try{canvas.setPointerCapture(e.pointerId);}catch{}e.preventDefault();};
  const move=(e:PointerEvent)=>{
    const prev=pointers.get(e.pointerId);if(!active||!prev)return;
    const other=[...pointers].find(([id])=>id!==e.pointerId)?.[1];
    if(other){const before=Math.hypot(prev.x-other.x,prev.y-other.y),after=Math.hypot(e.clientX-other.x,e.clientY-other.y);radius=clamp(radius+(before-after)*.025,2,9);}
    else{yaw-=(e.clientX-prev.x)*.012;pitch+=(e.clientY-prev.y)*.008;}
    pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});pitch=clamp(pitch,-.25,1.3);position();e.preventDefault();
  };
  const up=(e:PointerEvent)=>{pointers.delete(e.pointerId);};
  const wheel=(e:WheelEvent)=>{if(!active)return;radius=clamp(radius+e.deltaY*.008,2,9);position();e.preventDefault();};
  canvas.addEventListener("pointerdown",down);canvas.addEventListener("pointermove",move);canvas.addEventListener("pointerup",up);canvas.addEventListener("pointercancel",up);canvas.addEventListener("lostpointercapture",up);canvas.addEventListener("wheel",wheel,{passive:false});
  return{
    scene,camera,
    resize(w:number,h:number){camera.aspect=w/Math.max(1,h);camera.fov=roomFov(camera.aspect);camera.updateProjectionMatrix();},
    enter(){active=true;yaw=0;pitch=.24;radius=5;preset=0;cPrev=false;position();},
    leave(){active=false;pointers.clear();},
    distance:()=>radius,
    retroStats:()=>retro.children.map(m=>({file:m.name,at:m.position.toArray(),bounds:new THREE.Box3().setFromObject(m),meshes:1})),
    themeStats:()=>({theme,authored:!!model,maps:[...appliedMaps.values()]}),
    update(dt:number,c:boolean,hall?:Battle){
      cues.visible=!!hall&&!hall.bow&&!hall.over&&!hall.swap;
      if(hall&&cues.visible){
        cues.position.x=hall.mode==="solo"?0:hall.player===0?-1.6:1.6;
        const clock=beatClock(hall)+TOPROCK_PREP;
        const until=upcomingAccent(hall.chart,"kick",clock);
        const hit=Math.abs(nearestAccent(hall.chart,"kick",clock).error)<=.09;
        beat.visible=hit||until!==null;
        beat.scale.setScalar(hit?1:1+Math.min(.9,(until??0)*2));
        goal.material.color.setHex(hit?0x82ffad:0xffbd54);
        beat.material.color.setHex(hit?0x82ffad:0x71e5ff);
      }
      if(c&&!cPrev){preset=(preset+1)%4;[yaw,pitch,radius]=[[0,.24,5],[Math.PI/2,.18,5],[0,1.25,5],[Math.PI,.3,5]][preset];}cPrev=c;
      try{const pad=Array.from(navigator.getGamepads?.()??[]).find(p=>p?.connected);if(pad){const axis=(n:number)=>Math.abs(pad.axes[n]??0)>.16?pad.axes[n]:0;yaw-=axis(2)*dt*2.6;pitch+=axis(3)*dt*1.5;radius=clamp(radius+((pad.buttons[7]?.value??0)-(pad.buttons[6]?.value??0))*dt*4,2,9);}}catch{}
      pitch=clamp(pitch,-.25,1.3);position();
    },
    dispose(){alive=false;active=false;pointers.clear();canvas.removeEventListener("pointerdown",down);canvas.removeEventListener("pointermove",move);canvas.removeEventListener("pointerup",up);canvas.removeEventListener("pointercancel",up);canvas.removeEventListener("lostpointercapture",up);canvas.removeEventListener("wheel",wheel);release(cues);release(fallback);if(model)release(model);release(retro);}
  };
}

// One batch for the furniture. The GLB's mirror posts stay in place.
export function furnishStudio(group:THREE.Group,theme:string){
  const frames:THREE.Matrix4[]=[], colors:THREE.Color[]=[];
  const part=(x:number,y:number,z:number,w:number,h:number,d:number,color:number,tilt=0)=>{
    frames.push(new THREE.Matrix4().makeRotationZ(tilt).scale(new THREE.Vector3(w,h,d)).setPosition(x,y,z));
    colors.push(new THREE.Color(color));
  };
  const underground=theme==="street";
  const loft=theme==="loft";
  const gallery=theme==="gallery";
  const metal=0x29272a, wood=gallery?0xffc65b:loft?0xc5964d:underground?0x29262b:0xd29a64;
  const fabric=gallery?0x173666:loft?0x59372b:underground?0x352c32:0x575862;
  // Sectioned glass, reflected ceiling strips and double practice rail.
  for(let i=-2;i<=2;i++){
    const x=i*1.75;
    part(x,2.15,-4.84,1.73,2.16,.02,0x9eacaf);
    part(x,1.38,-4.82,1.73,.62,.02,0x828e91);
    part(x,2.96,-4.81,1.59,.045,.02,0xffefd0);
  }
  for(const y of [.91,1.32])part(0,y,-4.1,8,.065,.07,wood);
  // Cushion seats facing the floor along the left wall.
  part(-5.43,.62,-1.4,.25,1.06,2.64,fabric);
  part(-5,.24,-1.4,.98,.38,2.64,metal);
  for(const z of [-2.2,-1.4,-.6]){
    part(-4.95,.49,z,.89,.25,.77,fabric);
    part(-5.22,.85,z,.22,.54,.77,gallery?0x285590:loft?0x704939:0x74747b);
  }
  for(const z of [-2.67,-.13])part(-5,.61,z,1,.42,.19,fabric);
  if(gallery || theme==="studio"){
    for(const x of [-4.36,4.36])part(x,2.15,-4.73,.066,2.27,.05,0xffebb5);
    for(const y of [1.04,3.26])part(0,y,-4.73,8.78,.065,.05,0xffebb5);
  }
  if(gallery){
    // Glass table and a cooler by the sofa, booth on the opposite wall.
    part(-3.88,.26,-1.62,.07,.52,.07,wood);
    part(-3.88,.045,-1.62,.48,.06,.48,wood);
    part(-4.7,.52,.54,.5,1.04,.5,0xf6f2eb);
    part(-4.7,.78,.27,.35,.26,.04,metal);
    part(-4.7,1.28,.54,.39,.48,.39,0x8cb9dc);
    const glass=new THREE.Mesh(new THREE.CylinderGeometry(.46,.46,.04,32),
      new THREE.MeshStandardMaterial({color:0xa9e2f0,transparent:true,opacity:.57,roughness:.18}));
    glass.position.set(-3.88,.54,-1.62);group.add(glass);
    part(4.45,.56,-1.32,.7,1,2.12,0xfaf6ee);
    part(4.45,1.08,-1.32,.8,.08,2.24,0xffffff);
    part(4.08,.13,-1.32,.05,.08,2.12,0xffe095);
    part(4.45,1.16,-1.32,.54,.1,1.64,metal);
    for(const z of [-1.8,-.84])part(4.45,1.23,z,.37,.04,.37,0x82858a);
    for(const x of [-3.85,3.85])part(x,.71,-4.04,.064,1.42,.06,wood);
    part(0,.013,4,3,.023,1.8,0xb18860);
  }
  if(loft){
    // Brass fittings, vintage frame and dark steel changing lockers.
    for(const x of [-4.39,4.39])part(x,2.15,-4.7,.12,2.4,.13,wood);
    for(const y of [1.04,3.26])part(0,y,-4.7,8.9,.08,.13,wood);
    for(const x of [-3.85,0,3.85]){
      part(x,.72,-4.1,.065,1.44,.065,wood);
      for(const y of [.91,1.32])part(x,y,-4.1,.13,.12,.12,0x8b5832);
    }
    for(let i=0;i<5;i++){
      const z=-2.56+i*.57;
      part(5.35,1.01,z,.8,2.02,.56,0x343946);
      part(4.94,1.04,z,.04,1.89,.52,i%2?0x414754:0x50565b);
      part(4.89,1.09,z+.16,.07,.18,.045,wood);
      for(const y of [1.6,1.7,1.8])part(4.91,y,z,.035,.032,.32,metal);
    }
    for(const sign of [-1,1]){
      const x=sign*5.04;
      part(x,.51,-3.91,1,1,.79,0x674531);
      for(let i=0;i<6;i++){
        part(x+.36*Math.cos(i),1.56-i*.14,-3.46,.19,.28,.15,0x497049,i*.6);
      }
      part(x,1.22,-3.9,.65,.42,.63,0x494649);
    }
  }else if(underground){
    // Plywood turntable case, two decks, red latches and paired bass bins.
    part(5,.48,-1.35,1,.96,2.4,0xb5845a);
    for(const y of [.12,.9])part(4.49,y,-1.35,.04,.075,2.4,metal);
    for(const z of [-2,-.7]){
      part(5,1,z,.78,.12,.82,metal);
      part(5,1.08,z,.45,.04,.45,0x615957);
      part(4.45,.8,z,.07,.18,.12,0xfb4338);
    }
    for(const x of [-5,5]){
      part(x,.81,-3.85,.86,1.62,.74,0x242125);
      for(const y of [.43,1.18]){
        part(x,y,-3.46,.52,.52,.06,0x595456,Math.PI/4);
        part(x,y,-3.41,.34,.34,.055,0x191821,Math.PI/4);
      }
    }
  }else{
    for(const z of [-2.65,-.35]){
      part(5,.94,z,.06,1.88,.06,metal);
      part(5,.05,z,.85,.08,.08,metal);
    }
    part(5,1.86,-1.5,.07,.07,2.38,metal);
    for(const [i,color] of [0x354454,0xc76b43,0x525454].entries()){
      const z=-2.34+i*.49;
      part(5,1.74,z,.035,.2,.035,metal);
      part(5,1.18,z,.46,.99,.23,color);
      for(const s of [-1,1])part(5+s*.28,1.31,z,.135,.68,.19,color,s*.18);
    }
    for(const x of [-4.95,4.95]){
      part(x,.29,-3.7,.55,.58,.55,metal);
      for(let i=-3;i<=3;i++)part(x+i*.11,1.02-Math.abs(i)*.065,-3.7+.11*(i%2),.16,1.2,.13,i%2?0x548452:0x306545,-i*.28);
    }
  }
  const batch=new THREE.InstancedMesh(new THREE.BoxGeometry(),new THREE.MeshStandardMaterial(),frames.length);
  frames.forEach((frame,i)=>{batch.setMatrixAt(i,frame);batch.setColorAt(i,colors[i]);});
  group.add(batch);

}

// A single transparent mural per wall so the lettering never tiles with the bricks.
function paintStreetWalls(group:THREE.Group){
  const canvas=document.createElement("canvas");
  canvas.width=512; canvas.height=256;
  const g=canvas.getContext("2d")!;
  g.lineJoin="round";
  g.lineCap="round";
  const strokes=[
    "M36 177 L112 54 L63 197 M88 120 L20 143 L150 89",
    "M115 197 L179 52 L186 158 L254 40 M143 151 L226 80",
    "M199 199 L315 79 L267 194 L353 110 M238 144 L333 97",
    "M308 175 L428 48 L387 151 L483 77 M332 214 L476 139"
  ].map(d=>new Path2D(d));
  for(const [i,path] of strokes.entries()){
    for(const [width,color] of [[42,"#101120"],[31,i%2?"#fd485f":"#18cbd7"],[5,"#ffecb4"]] as const){
      g.strokeStyle=color;g.lineWidth=width;g.stroke(path);
    }
    g.fillStyle=i%2?"#fc4467":"#18cbd7";
    for(let j=0;j<3;j++)g.fillRect(51+i*96+j*7,174,3,28+((i+j)*17)%48);
  }
  const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
  const paint=new THREE.MeshBasicMaterial({map,transparent:true,depthWrite:false});
  const neon=new THREE.MeshBasicMaterial({color:0xff2652});
  for(const sign of [-1,1]){
    const mural=new THREE.Mesh(new THREE.PlaneGeometry(4.4,2.22),paint);
    mural.rotation.y=-sign*Math.PI/2;mural.position.set(sign*5.86,2.03,-2.32);
    const tube=new THREE.Mesh(new THREE.BoxGeometry(.065,3.56,.065),neon);
    tube.position.set(sign*5.68,2.15,-4.72);
    group.add(mural,tube);
  }
}
