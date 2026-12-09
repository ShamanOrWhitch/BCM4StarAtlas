#!/usr/bin/env node
/**
 * Deterministic, dependency-free Tower platform GLB generator.
 * Usage: node tools/tower-platforms/generate.mjs [seed]
 * Writes GLBs + a lossless 1024x1024 PNG atlas source beside this generator.
 * Transcode that PNG to the shared WebP game asset with a WebP encoder after generation.
 * (WebP encoding is intentionally not hidden behind a package/dependency.)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'mini-sim/tower/assets/mesh/platforms');
const SEED = Number.parseInt(process.argv[2] || '20261116', 10) >>> 0;
const W = 1024, H = 1024, CELL = 256, TOP = 0.23;
fs.mkdirSync(OUT, { recursive: true });
const rng = (seed) => { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = s; t = Math.imul(t ^ t >>> 15, t | 1); t ^= t + Math.imul(t ^ t >>> 7, t | 61); return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const rand = rng(SEED);
const clamp = (v, a=0, b=1) => Math.max(a, Math.min(b, v));
const rgba = new Uint8Array(W * H * 4);
const styles = [
  {base:[66,77,88],type:'stone'}, {base:[64,83,97],type:'metal'}, {base:[92,66,43],type:'wood'}, {base:[38,65,78],type:'grid'},
  {base:[98,161,191],type:'ice'}, {base:[59,47,47],type:'lava'}, {base:[77,54,43],type:'hot'}, {base:[111,78,49],type:'wood'},
  {base:[93,158,193],type:'ice'}, {base:[56,39,35],type:'lava'}, {base:[65,79,93],type:'metal'}, {base:[139,117,76],type:'upper'},
  {base:[126,102,64],type:'upper'}, {base:[83,88,91],type:'rock'}, {base:[70,83,91],type:'rock'}, {base:[97,88,77],type:'rock'}
];
function put(x,y,c) { const i=(y*W+x)*4; rgba[i]=c[0]; rgba[i+1]=c[1]; rgba[i+2]=c[2]; rgba[i+3]=255; }
function palettePixel(style,x,y,seed) {
  const b=style.base, cx=x%CELL, cy=y%CELL, t=style.type;
  let d=((Math.imul((x+1)^(seed+3), 0x45d9f3b) ^ Math.imul((y+7)^(seed*3+1),0x119de1f3))>>>0)%19-9;
  let c=b.map(v=>clamp(v+d,0,255));
  if (t==='metal') {
    const panel=(Math.floor(cx/64)+Math.floor(cy/64))%2; c=c.map(v=>v+(panel?8:-4));
    if(cx%64<3||cy%64<3) c=[Math.max(0,c[0]-19),Math.max(0,c[1]-19),Math.max(0,c[2]-18)];
    const fx=cx%64-5, fy=cy%64-5; if((fx*fx+fy*fy)<7) c=[168,174,172];
  } else if(t==='wood') {
    const band=Math.floor(cy/18)%2; c=c.map(v=>v+(band?-13:9));
    if(cy%18<2||cx%127===0) c=c.map(v=>v-20);
    if((cx+cy*2)%71<2) c=c.map(v=>v+18);
  } else if(t==='grid') {
    const line=(cx%24<4)||(cy%24<4); c=line?[87,133,145]:[31,48,59];
    if(cx%96<2||cy%96<2)c=[124,151,151];
  } else if(t==='ice') {
    const vein=((cx*13+cy*7+Math.floor(cx/23)*29)%131)<4; c=vein?[180,224,236]:c;
    if(cx%64<2||cy%64<2)c=c.map(v=>Math.min(255,v+24));
  } else if(t==='lava'||t==='hot') {
    const crack=((cx*5+cy*11+Math.floor(cx/31)*17)%157)<3 || ((cx+cy*3)%113)<2;
    if(crack)c=t==='lava'?[246,99,30]:[245,154,45];
    if((cx%64<2)||(cy%64<2))c=c.map(v=>v-13);
  } else if(t==='upper') {
    const inset=(cx%128<4)||(cy%128<4); c=inset?[57,48,38]:c;
    if((cx%64<3)&&(cy%64<3))c=[216,181,105];
  } else if(t==='rock') {
    const strata=(Math.floor((cy+Math.floor(cx/8))/23)%2); c=c.map(v=>v+(strata?10:-8));
    if((cx*7+cy*5)%101<4)c=c.map(v=>v-22);
  } else {
    if(((cx*7+cy*3)%97)<3)c=c.map(v=>v-18);
    if(cx%64<2||cy%64<2)c=c.map(v=>Math.max(0,v-16));
  }
  return c.map(v=>Math.round(clamp(v,0,255)));
}
for(let y=0;y<H;y++)for(let x=0;x<W;x++)put(x,y,palettePixel(styles[Math.floor(y/CELL)*4+Math.floor(x/CELL)],x,y,SEED));
function crc32(buf) { let c=0xffffffff; for(const b of buf){c^=b;for(let k=0;k<8;k++)c=(c>>>1)^((c&1)?0xedb88320:0);} return (c^0xffffffff)>>>0; }
function chunk(type,data) { const t=Buffer.from(type), b=Buffer.alloc(12+data.length); b.writeUInt32BE(data.length,0); t.copy(b,4); data.copy(b,8); b.writeUInt32BE(crc32(Buffer.concat([t,data])),8+data.length); return b; }
function writePNG(file) { const raw=Buffer.alloc((W*4+1)*H); for(let y=0;y<H;y++){let o=y*(W*4+1);raw[o]=0;Buffer.from(rgba.buffer,y*W*4,W*4).copy(raw,o+1);} const ih=Buffer.alloc(13);ih.writeUInt32BE(W,0);ih.writeUInt32BE(H,4);ih[8]=8;ih[9]=6;ih[10]=0;ih[11]=0;ih[12]=0; const png=Buffer.concat([Buffer.from([137,80,78,71,13,10,26,10]),chunk('IHDR',ih),chunk('IDAT',zlib.deflateSync(raw,{level:9})),chunk('IEND',Buffer.alloc(0))]);fs.writeFileSync(file,png);return png; }
const atlasPath=path.join(HERE,'tower-platforms-atlas.png');
writePNG(atlasPath);

const quadFaces=[
  {n:[0,1,0],p:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],shade:1.08},
  {n:[0,-1,0],p:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],shade:.55},
  {n:[0,0,1],p:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],shade:.88},
  {n:[0,0,-1],p:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],shade:.72},
  {n:[1,0,0],p:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],shade:.81},
  {n:[-1,0,0],p:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],shade:.76}
];
class Geo {
 constructor(tile=0){this.tile=tile;this.p=[];this.n=[];this.uv=[];this.c=[];this.idx=[];this.tris=0;}
 face(points,normal,tile=this.tile,shade=1,emissive=false){const x0=(tile%4)*CELL/W,y0=1-(Math.floor(tile/4)+1)*CELL/H,du=CELL/W,dv=CELL/H;const t=styles[tile%styles.length].base;const ao=clamp(shade,.35,1.2);const col=emissive?[1,.72,.38,1]:[ao,ao,ao,1];const uv=[[0,0],[0,1],[1,1],[1,0]];const base=this.p.length/3;for(let k=0;k<4;k++){this.p.push(...points[k]);this.n.push(...normal);this.uv.push(x0+uv[k][0]*du,y0+uv[k][1]*dv);this.c.push(...col);}this.idx.push(base,base+1,base+2,base,base+2,base+3);this.tris+=2;}
 box(x,y,z,sx,sy,sz,tile=this.tile,shade=1){for(const f of quadFaces){const pts=f.p.map(([a,b,c])=>[x+(a-.5)*sx,y+(b-.5)*sy,z+(c-.5)*sz]);this.face(pts,f.n,tile,shade*f.shade);}}
 plate(x,z,sx,sz,y0=-.23,y1=TOP,tile=this.tile){this.box(x,(y0+y1)/2,z,sx,y1-y0,sz,tile,1);}
 tri(points,normal,tile=this.tile,shade=1){if(!normal){const a=points[0],b=points[1],c=points[2],u=[b[0]-a[0],b[1]-a[1],b[2]-a[2]],v=[c[0]-a[0],c[1]-a[1],c[2]-a[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=Math.hypot(...n)||1;normal=n.map(x=>x/l);}const x0=(tile%4)*CELL/W,y0=1-(Math.floor(tile/4)+1)*CELL/H,du=CELL/W,dv=CELL/H,base=this.p.length/3;const uv=[[.5,.5],[0,1],[1,1]],ao=clamp(shade,.35,1.2),col=[ao,ao,ao,1];for(let k=0;k<3;k++){this.p.push(...points[k]);this.n.push(...normal);this.uv.push(x0+uv[k][0]*du,y0+uv[k][1]*dv);this.c.push(...col);}this.idx.push(base,base+1,base+2);this.tris++;}
 bolt(x,z,y,tile=this.tile,r=.055){const N=6;for(let i=0;i<N;i++){const a=i*2*Math.PI/N,b=(i+1)*2*Math.PI/N;this.tri([[x,y,z],[x+r*Math.cos(a),y,z+r*Math.sin(a)],[x+r*Math.cos(b),y,z+r*Math.sin(b)]],[0,1,0],tile,1.3);}}
}
function tileFor(kind,n=0){const map={platform:[0,1,2,3],stone:[0],metal:[1],wood:[2,7],grid:[3],ice:[4,8],lava:[5,9],hot:[6],lift:[7,8,9,10],upper:[11,12],rock:[13,14,15]};return map[kind][n%map[kind].length];}
function addGlowCracks(glow,tile,seed=0){const r=rng(SEED^seed);for(let i=0;i<5;i++){const z=-.68+i*.31;const x=(r()-.5)*.65;glow.box(x,0.155,z,.055,.012,.4+ r()*.18,tile,1.1);}}
function makeRock(g,variant){const seg=9, layers=[{y:-.6,rx:.58,rz:.67},{y:-.34,rx:.86,rz:.83},{y:-.03,rx:.91,rz:.96}];const jitter=rng(SEED+variant*197);const rings=layers.map((L,li)=>Array.from({length:seg},(_,i)=>{const a=i*2*Math.PI/seg, q=.88+jitter()*.21;return [Math.cos(a)*L.rx*q, L.y+(li===1?(jitter()-.5)*.13:0), Math.sin(a)*L.rz*q];}));
 for(let l=0;l<2;l++)for(let i=0;i<seg;i++){const a=rings[l][i],b=rings[l][(i+1)%seg],c=rings[l+1][(i+1)%seg],d=rings[l+1][i];g.tri([a,b,c],null,13+variant,.86);g.tri([a,c,d],null,13+variant,.95);}
 const center=[0,-.6,0];for(let i=0;i<seg;i++)g.tri([center,rings[0][(i+1)%seg],rings[0][i]],[0,-1,0],13+variant,.55);
 g.plate(0,0,3.23,1.9,.04,TOP,13+variant);
}
function buildVariant(kind,n){const materialTile=tileFor(kind,n);const main=new Geo(materialTile),glow=new Geo(kind==='lava'?9:kind==='hot'?6:materialTile),rail=new Geo(materialTile);const seed=SEED^(kind.length*131+n*0x9e3779b9);
 if(kind==='rock'){makeRock(main,n);return {main,glow:null,rail:null,hasGlow:false};}
 main.plate(0,0,3.23,1.9,-.23,.115,materialTile);
 // Raised full-area walking skin ensures collision top is exactly +0.23.
 main.plate(0,0,3.19,1.86,.115,.23,materialTile);
 if(kind==='platform'){
   if(n===0){for(let i=0;i<5;i++)main.box(-1.25+i*.62,-.005,0,.58,.12,1.72,0,.95);}
   if(n===1){for(let x of [-1.37,-.46,.46,1.37])main.bolt(x,.72,.23,1,.048);for(let i=0;i<3;i++)main.box(0,-.055,-.58+i*.58,3.06,.035,.035,1,.95);}
   if(n===2){for(let i=0;i<5;i++)main.box(-1.26+i*.63,.02,0,.59,.06,1.78,2,.9);main.box(0,-.14,.55,3.08,.18,.11,7,.8);}
   if(n===3){for(let i=0;i<7;i++)main.box(-1.34+i*.445,-.02,0,.07,.13,1.76,3,1.05);for(let j=0;j<4;j++)main.box(0,-.08,-.65+j*.43,3.06,.09,.07,3,.95);}
 }
 if(kind==='ice'){
   for(let i=0;i<3;i++)main.box(-.7+i*.7,.185,0,.055,.09,.72,4,.95);
 }
 if(kind==='lava'){
   addGlowCracks(glow,9,seed);for(let i=0;i<4;i++)main.box(-1.15+i*.76,-.04,.78,.14,.16,.08,5,.85);
 }
 if(kind==='hot'){
   for(let i=0;i<5;i++)glow.box(-1.1+i*.55,.164,0,.09,.02,1.66,6,1.1);
   for(let x of [-1.42,1.42])main.box(x,-.015,.08,.12,.08,1.72,6,1.05);
 }
 if(kind==='lift'){
   // Named rail node: paired guide rails at the long edges, kept inside the footprint.
   for(const x of [-1.45,1.45]){rail.box(x,.035,0,.09,.18,1.78,materialTile,1.12);rail.box(x,.14,0,.15,.045,1.8,materialTile,1.28);}
   if(n===0){for(let i=0;i<5;i++)main.box(-1.25+i*.62,.02,0,.58,.07,1.8,7,.9);}
   if(n===1){for(let i=0;i<3;i++)main.box(-.75+i*.75,.18,0,.06,.1,1.1,8,1.05);}
   if(n===2){addGlowCracks(glow,9,seed);}
   if(n===3){for(let i=0;i<4;i++)main.box(-1.15+i*.76,.18,0,.12,.08,1.75,10,1.15);for(let x of [-1.3,1.3])main.bolt(x,.72,.23,10,.045);}
 }
 if(kind==='upper'){
   main.box(0,.185,0,2.8,.07,.15,materialTile,1.1);for(let x of [-1.28,1.28])for(let z of [-.67,.67])main.bolt(x,z,.23,materialTile,.06);
   if(n===1){main.box(0,.16,0,.13,.05,1.72,12,1.05);}
 }
 const withGlow=kind==='lava'||kind==='hot'||(kind==='lift'&&n===2);
 return {main,glow:withGlow?glow:null,rail:kind==='lift'?rail:null,hasGlow:withGlow};
}
function accessorJSON(bufView,componentType,count,type,min,max,normalized=false){const a={bufferView:bufView,componentType,count,type};if(normalized)a.normalized=true;if(min)a.min=min;if(max)a.max=max;return a;}
function pad4(buf,fill=0){const pad=(4-buf.length%4)%4;return pad?Buffer.concat([buf,Buffer.alloc(pad,fill)]):buf;}
function writeGLB(file,name,parts){const buffers=[],views=[],accessors=[],meshes=[],materials=[{name:'tower_platform_shared',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.18,roughnessFactor:.82,baseColorTexture:{index:0}},doubleSided:false}];
 if(parts.hasGlow)materials.push({name:'tower_emissive_glow',pbrMetallicRoughness:{baseColorFactor:[1,.55,.2,1],metallicFactor:.05,roughnessFactor:.4,baseColorTexture:{index:0}},emissiveFactor:[1,.28,.04],doubleSided:false});
 const addGroup=(g,mat,name)=>{if(!g||!g.tris)return null;const pos=Buffer.alloc(g.p.length*4),nor=Buffer.alloc(g.n.length*4),uv=Buffer.alloc(g.uv.length*4),col=Buffer.alloc(g.c.length*4);g.p.forEach((v,i)=>pos.writeFloatLE(v,i*4));g.n.forEach((v,i)=>nor.writeFloatLE(v,i*4));g.uv.forEach((v,i)=>uv.writeFloatLE(v,i*4));g.c.forEach((v,i)=>col.writeFloatLE(v,i*4));const use16=g.p.length/3<65536,ix=Buffer.alloc(g.idx.length*(use16?2:4));g.idx.forEach((v,i)=>use16?ix.writeUInt16LE(v,i*2):ix.writeUInt32LE(v,i*4));const addView=(data,target)=>{const bb=pad4(data),off=buffers.reduce((s,b)=>s+b.length,0);buffers.push(bb);const vi=views.length;views.push({buffer:0,byteOffset:off,byteLength:data.length,target});return vi;};const pv=addView(pos,34962),nv=addView(nor,34962),uvv=addView(uv,34962),cv=addView(col,34962),iv=addView(ix,34963);const min=[0,1,2].map(k=>Math.min(...g.p.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...g.p.filter((_,i)=>i%3===k)));const ac=accessors.length;accessors.push(accessorJSON(pv,5126,g.p.length/3,'VEC3',min,max),accessorJSON(nv,5126,g.n.length/3,'VEC3'),accessorJSON(uvv,5126,g.uv.length/2,'VEC2'),accessorJSON(cv,5126,g.c.length/4,'VEC4'),accessorJSON(iv,use16?5123:5125,g.idx.length,'SCALAR'));const meshIndex=meshes.length;meshes.push({name,primitives:[{attributes:{POSITION:ac,NORMAL:ac+1,TEXCOORD_0:ac+2,COLOR_0:ac+3},indices:ac+4,material:mat,mode:4}]});return meshIndex;};
 const mainMesh=addGroup(parts.main,0,'surface');const glowMesh=parts.hasGlow?addGroup(parts.glow,1,'glow'):null;const railMesh=parts.rail?addGroup(parts.rail,0,'rail'):null;const nodes=[{name:name,children:[]}];for(const [nm,mi] of [['surface',mainMesh],['glow',glowMesh],['rail',railMesh]])if(mi!==null){const idx=nodes.length;nodes.push({name:nm,mesh:mi});nodes[0].children.push(idx);}
 const bin=Buffer.concat(buffers);const gltf={asset:{version:'2.0',generator:'tower-platforms pure Node generator'},scene:0,scenes:[{nodes:[0]}],nodes,meshes,materials,images:[{uri:'tower-platforms-atlas.webp'}],samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}],textures:[{sampler:0,source:0}],buffers:[{byteLength:bin.length}],bufferViews:views,accessors};let json=Buffer.from(JSON.stringify(gltf));json=pad4(json,0x20);const paddedBin=pad4(bin);const total=12+8+json.length+8+paddedBin.length;const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(total,8);const jh=Buffer.alloc(8);jh.writeUInt32LE(json.length,0);jh.writeUInt32LE(0x4e4f534a,4);const bh=Buffer.alloc(8);bh.writeUInt32LE(paddedBin.length,0);bh.writeUInt32LE(0x004e4942,4);fs.writeFileSync(file,Buffer.concat([head,jh,json,bh,paddedBin]));return parts.main.tris+(parts.glow?.tris||0)+(parts.rail?.tris||0);}
const specs=[['platform',4],['ice',2],['lava',2],['hot',1],['lift',4],['upper',2],['rock',3]];
const manifest={seed:SEED,atlas:'tower-platforms-atlas.webp',atlas_source:'tools/tower-platforms/tower-platforms-atlas.png',atlas_size:[W,H],top_y:TOP,models:{}};
for(const [kind,count] of specs)for(let n=0;n<count;n++){
 const id=`${kind}_${n+1}`, filename=`${id}.glb`, parts=buildVariant(kind,n);
 const tris=writeGLB(path.join(OUT,filename),id,parts);const data=fs.readFileSync(path.join(OUT,filename));
 const limit=kind==='rock'?250:kind==='lift'?500:300;if(tris>limit)throw Error(`${id}: ${tris} tris exceeds ${limit}`);
 manifest.models[filename]={file:filename,kind,tris,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex'),top_y:TOP};
}
const atlas=fs.readFileSync(atlasPath);manifest.atlas_source_bytes=atlas.length;manifest.atlas_source_sha256=crypto.createHash('sha256').update(atlas).digest('hex');manifest.files={};
for(const filename of Object.keys(manifest.models)){const d=fs.readFileSync(path.join(OUT,filename));manifest.files[filename]={bytes:d.length,sha256:crypto.createHash('sha256').update(d).digest('hex')};}
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`Generated ${Object.keys(manifest.models).length} GLBs; seed=${SEED}; atlas=${atlas.length} bytes (PNG source).`);
for(const [file,m] of Object.entries(manifest.models))console.log(`${file}\t${m.tris} tris\t${m.bytes} bytes\t${m.sha256}`);
