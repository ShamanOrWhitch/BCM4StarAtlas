import * as THREE from "three";

// Reuse Crew Core's decoded, transparent silhouette, never the raw NFT card.
// Each renderer owns its own CanvasTexture; the source pixels and segmentation are shared.
type Cutout = (image: string) => Promise<{ canvas: HTMLCanvasElement }>;
export type CrewPerson = { species?: string; name?: string; image?: string; shipSeat?: number; shipDuty?: string };

export function portraitRegion(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2 || Math.max(width,height)>512) return null;
  // Provisional central head crop of the tightly cropped full-body silhouette.
  const h = Math.max(1, Math.round(height * .24));
  const w = Math.min(width, Math.max(1, Math.round(h * 1.05)));
  return { x: Math.floor((width-w)/2), y: 0, w, h };
}

type PaletteRole = "hair" | "body" | "upper" | "lower" | "accent";
type Palette = Partial<Record<PaletteRole, number>>;
const paletteCache = new WeakMap<HTMLCanvasElement, Palette>();

// Sample opaque pixels from four distinct regions, with bounded work (<=4096 samples).
export function crewPalette(canvas: HTMLCanvasElement): Palette {
  const cached=paletteCache.get(canvas);
  if(cached) return cached;
  const palette: Palette={};
  if(!portraitRegion(canvas.width,canvas.height)) return palette;
  try {
    const ctx=canvas.getContext("2d");
    if(!ctx) return palette;
    const {width:w,height:h}=canvas;
    const pixels=ctx.getImageData(0,0,w,h).data;
    const step=Math.max(1,Math.ceil(Math.sqrt(w*h/4096)));
    const bands: Array<[PaletteRole,number,number,number,number]>=[
      ["body",.30,.70,.04,.24], ["upper",.25,.75,.28,.49],
      ["lower",.25,.75,.55,.78], ["accent",.22,.78,.80,.96]
    ];
    for(const [role,x0,x1,y0,y1] of bands){
      const bins=new Map<number,{n:number,r:number,g:number,b:number}>();
      for(let y=Math.floor(y0*h);y<y1*h;y+=step)for(let x=Math.floor(x0*w);x<x1*w;x+=step){
        const i=(y*w+x)*4;
        if(pixels[i+3]<220) continue;
        const r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        const key=(r>>5)*64+(g>>5)*8+(b>>5);
        const bin=bins.get(key)??{n:0,r:0,g:0,b:0};
        bin.n++;bin.r+=r;bin.g+=g;bin.b+=b;bins.set(key,bin);
      }
      let best: {n:number,r:number,g:number,b:number}|undefined;
      for(const bin of bins.values())if(!best||bin.n>best.n)best=bin;
      if(best&&best.n>=3)palette[role]=(Math.round(best.r/best.n)<<16)|(Math.round(best.g/best.n)<<8)|Math.round(best.b/best.n);
    }
    paletteCache.set(canvas,palette);
  } catch { /* unavailable pixels: keep the authored materials */ }
  return palette;
}
/** Skin and hair of a person on the picture: the commonest skin tone of the face, the commonest colour above it.
 * A tone that is not found stays out, and the model keeps its own. */
export function crewFaceTones(canvas: HTMLCanvasElement): Palette {
  const tones: Palette={};
  if(!portraitRegion(canvas.width,canvas.height))return tones;
  try{
    const {width:w,height:h}=canvas,ctx=canvas.getContext("2d");
    if(!ctx)return tones;
    const pixels=ctx.getImageData(0,0,w,h).data;
    const skinny=(r:number,g:number,b:number)=>r>60&&r>g*1.12&&g>b*1.02&&r-b>24&&r<g*2.1&&r<b*3;
    const common=(y0:number,y1:number,skin:boolean)=>{
      const bins=new Map<number,number[]>();
      for(let y=Math.floor(y0*h);y<y1*h;y++)for(let x=Math.floor(.3*w);x<.7*w;x++){
        const i=(y*w+x)*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];
        if(pixels[i+3]<220||skinny(r,g,b)!==skin)continue;
        const key=(r>>5)*64+(g>>5)*8+(b>>5),bin=bins.get(key)??[0,0,0,0];
        bin[0]++;bin[1]+=r;bin[2]+=g;bin[3]+=b;bins.set(key,bin);
      }
      const best=[...bins.values()].sort((a,b)=>b[0]-a[0])[0];
      return best&&best[0]>=12?(Math.round(best[1]/best[0])<<16)|(Math.round(best[2]/best[0])<<8)|Math.round(best[3]/best[0]):undefined;
    };
    tones.body=common(.04,.17,true);tones.hair=common(0,.05,false);
  }catch{ /* unavailable pixels: keep the authored materials */ }
  return tones;
}

export function crewPaletteRole(name: string): PaletteRole | null {
  const n=name.toLowerCase();
  if(/^face_(eyelid|mouth)/.test(n))return "body";
  if(/^hair/.test(n))return "hair";
  // Keep eyes, visor, lights and facial detail authored.
  if(/eye|iris|visor|glow|light|mouth|nose|stripe|ridge|pattern|trim|seam/.test(n))return null;
  if(/^(head(?:_|$)|helmet|face|lower_face|muzzle|neck|ear|fur|cheek_fur)/.test(n))return "body";
  if(/boot|foot|paw|glove|belt|pouch|strap|armor|armour|plate/.test(n))return "accent";
  if(/thigh|shin|knee|leg|hip|trouser|skirt/.test(n))return "lower";
  if(/torso|chest|vest|sleeve|arm|elbow|hand|shoulder|coat|clothing|fabric|backpack/.test(n))return "upper";
  return null;
}

// Replace only resources owned by this avatar, retaining original shading and draw count.
export function applyCrewPalette(body: THREE.Object3D,palette: Palette): () => void {
  const restore: Array<() => void>=[];
  body.traverse(obj=>{
    const mesh=obj as THREE.Mesh;
    if(!mesh.isMesh)return;
    const role=crewPaletteRole(mesh.name);
    const hex=role?palette[role]:undefined;
    if(hex===undefined)return;
    const target=new THREE.Color(hex);
    const src=mesh.geometry;
    const color=src?.getAttribute("color");
    if(color&&color.itemSize>=3){
      const geo=src.clone();
      const out=new Float32Array(color.count*color.itemSize);
      for(let i=0;i<color.count;i++){
        const r=color.getX(i),g=color.getY(i),b=color.getZ(i);
        const luminance=.2126*r+.7152*g+.0722*b;
        const shade=.55+.65*Math.max(0,Math.min(1,luminance));
        out[i*color.itemSize]=Math.min(1,r*.35+target.r*shade*.65);
        out[i*color.itemSize+1]=Math.min(1,g*.35+target.g*shade*.65);
        out[i*color.itemSize+2]=Math.min(1,b*.35+target.b*shade*.65);
        if(color.itemSize===4)out[i*4+3]=color.getW(i);
      }
      geo.setAttribute("color",new THREE.BufferAttribute(out,color.itemSize));
      mesh.geometry=geo;
      restore.push(()=>{if(mesh.geometry===geo)mesh.geometry=src;geo.dispose();});
    }else{
      const original=mesh.material;
      const source=Array.isArray(original)?original:[original];
      const changed=source.map(mat=>{
        if(!("color" in mat)||!(mat.color instanceof THREE.Color))return mat;
        const copy=mat.clone() as THREE.MeshStandardMaterial;
        copy.color.lerp(target,.65);return copy;
      });
      mesh.material=Array.isArray(original)?changed:changed[0];
      restore.push(()=>{mesh.material=original;changed.forEach((mat,i)=>{if(mat!==source[i])mat.dispose();});});
    }
  });
  return ()=>{restore.splice(0).forEach(fn=>fn());};
}

export function attachCrewPortrait(body: THREE.Object3D, person?: CrewPerson,
  cutout: Cutout | undefined = (globalThis as { BCMCrewCore?: { crewCutout?: Cutout } }).BCMCrewCore?.crewCutout): () => void {
  if (!person?.image || !cutout) return () => {};
  const heads: THREE.Object3D[] = [];
  body.traverse(obj => { if (/^(head|helmet)(?:_\d+)?$/i.test(obj.name)) heads.push(obj); });
  const head = heads[0];
  if (!head) return () => {};
  // Called in the model's neutral +Z facing pose, before parenting or rotation.
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(head);
  if (box.isEmpty()) return () => {};
  const size = box.getSize(new THREE.Vector3());
  if (size.x <= 0 || size.y <= 0) return () => {};
  const center = box.getCenter(new THREE.Vector3());
  // Freeze only the neutral transforms: the async cutout may arrive mid-stride.
  const surfaces:THREE.Mesh[]=[];
  let front = box.max.z;
  body.traverse(obj => {
    if((obj as THREE.Mesh).isMesh&&(obj===head||/^(head|helmet|face|lower_face|muzzle|cheek|nose|visor)(?:_|$)/i.test(obj.name))){
      const surface=new THREE.Mesh((obj as THREE.Mesh).geometry,(obj as THREE.Mesh).material);
      surface.matrixWorld.copy(obj.matrixWorld);surfaces.push(surface);
    }
    if (!/^(nose|face|lower_face|visor|eye)(?:_|$)/i.test(obj.name)) return;
    const detail = new THREE.Box3().setFromObject(obj);
    if (!detail.isEmpty() && detail.min.y <= box.max.y && detail.max.y >= box.min.y) front = Math.max(front, detail.max.z);
  });
  const anchor = new THREE.Group();
  anchor.name = "bcm_nft_portrait_anchor";
  anchor.position.set(center.x,center.y,front+size.y*.015);
  head.attach(anchor);
  let sculpted = false;
  body.traverse(obj => { if (/^face_eye_/.test(obj.name)) sculpted = true; });
  let cancelled = false;
  let restorePalette: (() => void) | undefined;
  let portrait: THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial> | undefined;
  Promise.resolve().then(() => cancelled ? null : cutout(person.image!)).then(result => {
    if (cancelled || !result) return;
    const canvas = result.canvas;
    const crop = portraitRegion(canvas.width, canvas.height);
    if (!crop) return;
    // A figure with a face of its own (tools/crew/finish-human.mjs) takes the person's colours; no picture is glued on it.
    // Owner 26.12.2026: "Приклеена к нему рожа отвратительно, не сочетается, не обтекает".
    if(sculpted){restorePalette=applyCrewPalette(body,{...crewPalette(canvas),...crewFaceTones(canvas)});return;}
    restorePalette=applyCrewPalette(body,crewPalette(canvas));
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.repeat.set(crop.w/canvas.width,crop.h/canvas.height);
    texture.offset.set(crop.x/canvas.width,1-(crop.y+crop.h)/canvas.height);
    const aspect = crop.w/crop.h;
    const height = Math.min(size.y*.84,size.x*.88/aspect);
    // Drape the portrait over the actual model. Discard missed rays and
    // corners instead of leaving a rectangular card beyond the silhouette.
    const vertices:number[]=[],uv:number[]=[],tri:number[]=[],valid:boolean[]=[];
    const ray=new THREE.Raycaster(),forward=new THREE.Vector3(0,0,-1);
    const n=20,depth=front+size.y*.015;
    for(let y=0;y<=n;y++)for(let x=0;x<=n;x++){
      const u=x/n,v=y/n,dx=(u-.5)*height*aspect,dy=(v-.5)*height;
      ray.set(new THREE.Vector3(center.x+dx,center.y+dy,depth+size.z),forward);
      const hit=ray.intersectObjects(surfaces,false)[0];
      valid.push(!!hit&&(u-.5)**2+(v-.5)**2<=.25);
      vertices.push(dx,dy,hit?hit.point.z-depth+size.y*.004:0);uv.push(u,v);
      const k=valid.length-1;
      if(x&&y)for(const t of [[k-n-2,k-n-1,k],[k-n-2,k,k-1]])if(t.every(i=>valid[i]))tri.push(...t);
    }
    if(!tri.length){texture.dispose();return;}
    const skin=new THREE.BufferGeometry();
    skin.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));
    skin.setAttribute("uv",new THREE.Float32BufferAttribute(uv,2));
    skin.setIndex(tri);skin.computeVertexNormals();
    portrait = new THREE.Mesh(skin,new THREE.MeshStandardMaterial({map:texture,alphaTest:.42,side:THREE.FrontSide,roughness:.87,polygonOffset:true,polygonOffsetFactor:-1,polygonOffsetUnits:-1}));
    portrait.name = "bcm_nft_portrait";
    anchor.add(portrait);
  }).catch(() => { /* Unavailable cutout: keep the authored race model. */ });
  return () => {
    if (cancelled) return;
    cancelled = true;
    restorePalette?.();
    anchor.removeFromParent();
    if (portrait) {
      portrait.geometry.dispose();
      portrait.material.map?.dispose();
      portrait.material.dispose();
      portrait = undefined;
    }
  };
}
