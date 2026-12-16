#!/usr/bin/env node
/** T-19 ship LOD generator. Built-in GLB reader and deterministic voxel clustering; no packages/network. */
import {buildMikSweep} from './mik-sweep.mjs';
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
const SHIPS=[['calico_hero','mini-sim/assets/mesh/ships/medium/calico_hero_v1/calico_hero.glb','T19'],['fimbul_mamba','mini-sim/assets/mesh/ships/medium/mamba/fimbul_mamba.glb','T19'],['pearce_f4','mini-sim/assets/mesh/ships/medium/pearce_f4/pearce_f4.glb','T19'],['fimbul_mamba_ex','mini-sim/assets/mesh/ships/medium/mamba_ex/fimbul_mamba_ex.glb','T21'],['armstrong_imp','mini-sim/assets/mesh/ships/Large/imp_bur_v1/imp_bur_v1/armstrong_imp.glb','T21'],['imp_tap','mini-sim/assets/mesh/ships/medium/imp_tap_v1/imp_tap_v1/imp_tap.glb','T21'],['calico_enforcer','mini-sim/assets/mesh/ships/medium/calico_enforcer/calico_enforcer.glb','T21'],['calico_evac','mini-sim/assets/mesh/ships/medium/calico_evac_v1/calico_evac.glb','T21'],["unibomba_blue_off","mini-sim/assets/mesh/ships/xxsmall/unibomba/unibomba_blue_off.glb","STATION"],["mik_emerald_off","mini-sim/assets/mesh/ships/small/mik/mik_emerald_off.glb","STATION"]];const SOURCE_ROOT=process.env.SHIP_LOD_SOURCE_DIR||ROOT,BATCH=(process.argv[4]||'all').toUpperCase();
function parseGLB(buf){if(buf.toString('ascii',0,4)!=='glTF'||buf.readUInt32LE(4)!==2||buf.readUInt32LE(8)!==buf.length)throw Error('invalid GLB header');let o=12,j=null,bin=null;while(o<buf.length){const n=buf.readUInt32LE(o),t=buf.readUInt32LE(o+4),b=buf.subarray(o+8,o+8+n);if(t===0x4e4f534a)j=JSON.parse(b.toString('utf8').trim());else if(t===0x004e4942)bin=b;o+=8+n}if(!j||!bin)throw Error('missing GLB JSON/BIN');return{j,bin}}
const compSize={5120:1,5121:1,5122:2,5123:2,5125:4,5126:4},typeSize={SCALAR:1,VEC2:2,VEC3:3,VEC4:4,MAT2:4,MAT3:9,MAT4:16};
function accessor(model,index){const a=model.j.accessors[index],v=model.j.bufferViews[a.bufferView],size=compSize[a.componentType],n=typeSize[a.type],stride=v.byteStride||size*n,base=(v.byteOffset||0)+(a.byteOffset||0),out=[];for(let i=0;i<a.count;i++){const ar=[];for(let k=0;k<n;k++){const o=base+i*stride+k*size;let x;if(a.componentType===5126)x=model.bin.readFloatLE(o);else if(a.componentType===5125)x=model.bin.readUInt32LE(o);else if(a.componentType===5123)x=model.bin.readUInt16LE(o);else if(a.componentType===5121)x=model.bin[o];else if(a.componentType===5122)x=model.bin.readInt16LE(o);else x=model.bin.readInt8(o);ar.push(x)}out.push(ar)}return out}
function nodeMatrix(n){if(n.matrix)return n.matrix;const t=n.translation||[0,0,0],s=n.scale||[1,1,1],q=n.rotation||[0,0,0,1],[x,y,z,w]=q;const r=[1-2*y*y-2*z*z,2*x*y+2*z*w,2*x*z-2*y*w,0,2*x*y-2*z*w,1-2*x*x-2*z*z,2*y*z+2*x*w,0,2*x*z+2*y*w,2*y*z-2*x*w,1-2*x*x-2*y*y,0,t[0],t[1],t[2],1];return[r[0]*s[0],r[1]*s[0],r[2]*s[0],0,r[4]*s[1],r[5]*s[1],r[6]*s[1],0,r[8]*s[2],r[9]*s[2],r[10]*s[2],0,t[0],t[1],t[2],1]}
function point(m,p){return[m[0]*p[0]+m[4]*p[1]+m[8]*p[2]+m[12],m[1]*p[0]+m[5]*p[1]+m[9]*p[2]+m[13],m[2]*p[0]+m[6]*p[1]+m[10]*p[2]+m[14]]}function transformNormal(m,n){const v=[m[0]*n[0]+m[4]*n[1]+m[8]*n[2],m[1]*n[0]+m[5]*n[1]+m[9]*n[2],m[2]*n[0]+m[6]*n[1]+m[10]*n[2]],l=Math.hypot(...v)||1;return v.map(x=>x/l)}
function sourceGeometry(file){const raw=fs.readFileSync(file),src=parseGLB(raw),j=src.j,materials=(j.materials||[]).map(m=>({name:m.name||'material',pbrMetallicRoughness:{baseColorFactor:m.pbrMetallicRoughness?.baseColorFactor||[1,1,1,1],metallicFactor:m.pbrMetallicRoughness?.metallicFactor??0,roughnessFactor:m.pbrMetallicRoughness?.roughnessFactor??1},emissiveFactor:m.emissiveFactor||[0,0,0],alphaMode:m.alphaMode||'OPAQUE',doubleSided:!!m.doubleSided})),nodes=(j.nodes||[]).map(n=>({name:n.name||'node',mesh:n.mesh,mat:nodeMatrix(n),children:n.children||[]}));if(j.animations?.length)throw Error(`${file} has animations; unsupported for static LOD export`);if(nodes.some(n=>n.children.length))throw Error(`${file} hierarchy not flat; would require recursive transform evaluation`);const nodeByMesh=new Map();for(let ni=0;ni<nodes.length;ni++)if(nodes[ni].mesh!==undefined)nodeByMesh.set(nodes[ni].mesh,ni);const geom=nodes.map(n=>({name:n.name,groups:new Map()}));for(let mi=0;mi<(j.meshes||[]).length;mi++){const ni=nodeByMesh.get(mi);if(ni===undefined)continue;for(const pr of j.meshes[mi].primitives||[]){if(pr.mode!==undefined&&pr.mode!==4)continue;if(pr.extensions?.KHR_draco_mesh_compression)throw Error('Draco mesh unsupported');const pos=accessor(src,pr.attributes.POSITION),nor=pr.attributes.NORMAL!==undefined?accessor(src,pr.attributes.NORMAL):null,idx=pr.indices!==undefined?accessor(src,pr.indices).flat():pos.map((_,i)=>i),mat=pr.material??0;if(!geom[ni].groups.has(mat))geom[ni].groups.set(mat,[]);const g=geom[ni].groups.get(mat),M=nodes[ni].mat;for(let k=0;k+2<idx.length;k+=3){const tri=[];for(let z=0;z<3;z++){const id=idx[k+z],p=point(M,pos[id]),normal=nor?transformNormal(M,nor[id]):[0,0,0];tri.push({p,n:normal})}g.push(tri)}}}const all=geom.flatMap(n=>[...n.groups.values()].flat(2).map(v=>v.p));if(!all.length)throw Error('no triangle positions in source');const bounds=bbox(all);return{source:src,j,materials,nodes,geom,bounds}}
function bbox(ps){const mn=[Infinity,Infinity,Infinity],mx=[-Infinity,-Infinity,-Infinity];for(const p of ps)for(let k=0;k<3;k++){mn[k]=Math.min(mn[k],p[k]);mx[k]=Math.max(mx[k],p[k])}return{min:mn,max:mx}}
function clusterLevel(g,cell,target){
 const globalMin=g.bounds.min,globalMax=g.bounds.max,extremes=new Map();
 for(let axis=0;axis<3;axis++)for(const [which,value] of [['min',globalMin[axis]],['max',globalMax[axis]]]){
  const tag=`${axis}${which}`;outer:for(const node of g.geom)for(const tris of node.groups.values())for(const tri of tris)if(tri.some(a=>Math.abs(a.p[axis]-value)<1e-6)){extremes.set(tri,(extremes.get(tri)||[]).concat(tag));break outer}
 }
 const protectedFaces=new Set(extremes.keys());let triCount=0,out=[];
 for(let ni=0;ni<g.geom.length;ni++){
  const node=g.geom[ni],groups=[];
  for(const [mat,tris] of node.groups){
   const verts=[],faces=[],map=new Map();
   function key(p){const pins=[];for(let k=0;k<3;k++){if(Math.abs(p[k]-globalMin[k])<1e-6)pins.push(`${k}min`);if(Math.abs(p[k]-globalMax[k])<1e-6)pins.push(`${k}max`)}return p.map((x,k)=>Math.floor((x-globalMin[k])/cell)).join(',')+'#'+pins.join(':')}
   for(let ti=0;ti<tris.length;ti++){
    const tri=tris[ti],keep=protectedFaces.has(tri),face=[];
    for(let corner=0;corner<3;corner++){
     const a=tri[corner],keyv=keep?`protected:${ti}:${corner}`:key(a.p);let id=map.get(keyv);
     if(id===undefined){id=verts.length;map.set(keyv,id);verts.push({p:[0,0,0],n:[0,0,0],count:0,pin:[null,null,null]})}
     const v=verts[id];for(let k=0;k<3;k++){v.p[k]+=a.p[k];v.n[k]+=a.n[k]}v.count++;
     for(let k=0;k<3;k++)if(Math.abs(a.p[k]-globalMin[k])<1e-6||Math.abs(a.p[k]-globalMax[k])<1e-6)v.pin[k]=a.p[k];face.push(id)
    }
    if(face[0]!==face[1]&&face[1]!==face[2]&&face[2]!==face[0])faces.push(face)
   }
   for(const v of verts){v.p=v.p.map((x,k)=>v.pin[k]===null?x/v.count:v.pin[k]);const len=Math.hypot(...v.n)||1;v.n=v.n.map(x=>x/len)}
   const seen=new Set(),clean=[];for(const f of faces){const a=verts[f[0]].p,b=verts[f[1]].p,c=verts[f[2]].p,u=b.map((x,k)=>x-a[k]),v=c.map((x,k)=>x-a[k]),cr=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]];if(Math.hypot(...cr)<1e-10)continue;const sig=f.slice().sort((x,y)=>x-y).join(':');if(seen.has(sig))continue;seen.add(sig);clean.push(f)}
   if(clean.length){groups.push({mat,verts,faces:clean});triCount+=clean.length}
  }
  out.push({name:node.name,groups})
 }
 const actual=out.flatMap(n=>n.groups.flatMap(g=>g.faces.flatMap(f=>f.map(i=>g.verts[i].p)))),bounds=actual.length?bbox(actual):g.bounds;return{nodes:out,triCount,bounds}
}
function simplify(g,target){const dims=g.bounds.max.map((x,i)=>x-g.bounds.min[i]),max=Math.max(...dims);let lo=max/2000,hi=max/3,best=null;for(let i=0;i<32;i++){const mid=(lo+hi)/2,q=clusterLevel(g,mid,target);if(q.triCount<=target){best=q;hi=mid}else lo=mid}if(!best){for(let c=max/5000;c<=max/3;c*=1.14){const q=clusterLevel(g,c,target);if(q.triCount<=target){best=q;break}}}if(!best)throw Error(`cannot satisfy ${target} triangles on model`);const ratios=dims.map((d,k)=>d?(best.bounds.max[k]-best.bounds.min[k])/d:1);if(ratios.some(x=>x<.98))throw Error(`bbox tolerance missed: ${ratios.map(x=>x.toFixed(4))}`);return best}
function makeGLB(source,lod){const bin=[],views=[],accessors=[],meshes=[],nodes=source.nodes.map(n=>({name:n.name})),materials=source.materials;function writeArray(arr,type,component,target,min,max){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);const vi=views.length;views.push({buffer:0,byteOffset:off,byteLength:b.length,target});const ac={bufferView:vi,componentType:component,count:arr.length/typeSize[type],type};if(min)ac.min=min;if(max)ac.max=max;accessors.push(ac);return accessors.length-1}for(let ni=0;ni<lod.nodes.length;ni++){const n=lod.nodes[ni],prims=[];for(const group of n.groups){const pos=[],norm=[],indices=[];for(const face of group.faces)for(const ix of face)indices.push(ix);for(const v of group.verts){pos.push(...v.p);norm.push(...v.n)}const pmin=[0,1,2].map(k=>Math.min(...group.verts.map(v=>v.p[k]))),pmax=[0,1,2].map(k=>Math.max(...group.verts.map(v=>v.p[k])));prims.push({attributes:{POSITION:writeArray(pos,'VEC3',5126,34962,pmin,pmax),NORMAL:writeArray(norm,'VEC3',5126,34962)},indices:writeArray(indices,'SCALAR',indices.length>65535?5125:5123,34963),material:group.mat,mode:4})}const mesh={name:n.name,primitives:prims};meshes.push(mesh);nodes[ni].mesh=meshes.length-1}const data=Buffer.concat(bin),j={asset:{version:'2.0',generator:'Pure Node T-19 ship LOD'},scene:0,scenes:[{name:source.j.scenes?.[0]?.name||'ship',nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};const jb=Buffer.from(JSON.stringify(j)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);const len=12+8+jp.length+8+bp.length,out=Buffer.alloc(len);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(len,8);out.writeUInt32LE(jp.length,12);out.writeUInt32LE(0x4e4f534a,16);jp.copy(out,20);const o=20+jp.length;out.writeUInt32LE(bp.length,o);out.writeUInt32LE(0x004e4942,o+4);bp.copy(out,o+8);return out}

// Preserve the source parts and vertex colours of static COLOR_0 ships.
// A separate export keeps the previous T19/T21 generator byte-identical.
function buildColoredLod(raw,target){
 const v=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),jl=v.getUint32(12,true),bin=28+jl;
 if(v.getUint32(0,true)!==0x46546c67||v.getUint32(4,true)!==2||v.getUint32(8,true)!==raw.length)throw Error('bad GLB');
 let json='';for(let i=20;i<20+jl;i+=4096)json+=String.fromCharCode(...raw.subarray(i,Math.min(i+4096,20+jl)));
 const s=JSON.parse(json);
 if(s.animations?.length||s.skins?.length||s.images?.length||s.extensionsUsed?.length)throw Error('unsupported colour model');
 const read=(index,component,n)=>{
  const a=s.accessors[index],b=s.bufferViews[a.bufferView],size=component===5121?1:4;
  if(a.componentType!==component||a.sparse||b.buffer!==0)throw Error('bad accessor');
  return Array.from({length:a.count},(_,i)=>Array.from({length:n},(_,k)=>{
   const o=bin+(b.byteOffset||0)+(a.byteOffset||0)+i*(b.byteStride||n*size)+k*size;
   return component===5126?v.getFloat32(o,true):component===5125?v.getUint32(o,true):v.getUint8(o);
  }));
 };
 const parts=s.meshes.map(m=>m.primitives.map(p=>{
  if((p.mode!==undefined&&p.mode!==4)||p.targets||Object.keys(p.attributes).sort().join(',')!=='COLOR_0,POSITION')throw Error('unsupported primitive');
  const pos=read(p.attributes.POSITION,5126,3),color=read(p.attributes.COLOR_0,5121,4),idx=read(p.indices,5125,1).flat(),bounds=bbox(pos),span=bounds.max.map((x,k)=>x-bounds.min[k]);
  const faces=[];for(let i=0;i<idx.length;i+=3){const f=idx.slice(i,i+3);if(f.length!==3||f.some(x=>x>=pos.length))throw Error('bad triangle');faces.push(f)}
  const area=f=>{const a=pos[f[0]],u=pos[f[1]].map((x,k)=>x-a[k]),w=pos[f[2]].map((x,k)=>x-a[k]);return Math.hypot(u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0])};
  const pins=new Set();for(let k=0;k<3;k++)for(const side of ['min','max']){const i=faces.findIndex(f=>f.some(j=>pos[j][k]===bounds[side][k])&&area(f)>1e-10);if(i>=0)pins.add(i)}
  const palettes=new Set();for(let i=0;i<faces.length;i++)if(area(faces[i])>1e-10){const k=faces[i].map(j=>color[j].join(',')).sort().join('|');if(!palettes.has(k)){palettes.add(k);pins.add(i)}}
  return {pos,color,faces,bounds,span,pins,area,p};
 }));
 function level(grid){
  let triangles=0;const meshes=parts.map(ps=>ps.map(part=>{
   const {pos,color,faces,bounds,span,pins,area}=part,clusters=new Map(),ids=[];
   for(let i=0;i<pos.length;i++){const key=pos[i].map((x,k)=>Math.round((span[k]>1e-8?(x-bounds.min[k])/span[k]:0)*grid)).join(',')+'|'+color[i].join(',');if(!clusters.has(key))clusters.set(key,[]);clusters.get(key).push(i);ids.push(key)}
   const reps=new Map();for(const [key,vertices] of clusters){
    const mean=[0,1,2].map(k=>vertices.reduce((sum,i)=>sum+pos[i][k],0)/vertices.length);let best=vertices[0],dist=Infinity;
    for(const i of vertices){const d=pos[i].reduce((sum,x,k)=>sum+((x-mean[k])/(span[k]||1))**2,0);if(d<dist){dist=d;best=i}}reps.set(key,best);
   }
   const seen=new Set(),out=[];const add=f=>{if(new Set(f).size!==3||area(f)<=1e-10)return;const k=f.slice().sort((a,b)=>a-b).join(',');if(!seen.has(k)){seen.add(k);out.push(f)}};
   faces.forEach((f,i)=>{if(pins.has(i)||faces.length<=12)add(f);else add(f.map(j=>reps.get(ids[j])))});
   if(!out.length)throw Error('empty part');triangles+=out.length;return {part,faces:out};
  }));return {meshes,triangles};
 }
 let best=null;for(let grid=2;grid<=24;grid++){const q=level(grid);if(q.triangles<=target)best=q}if(!best)throw Error('cannot meet coloured LOD budget');
 const accessors=[],bufferViews=[],chunks=[];let offset=0;
 function write(rows,type,component,target,normalized=false){
  const n=rows[0].length,size=component===5121?1:component===5123?2:4,pad=(4-offset%4)%4;
  if(pad){chunks.push(new Uint8Array(pad));offset+=pad}
  const data=new Uint8Array(rows.length*n*size),d=new DataView(data.buffer);
  rows.forEach((row,i)=>row.forEach((x,k)=>{const o=(i*n+k)*size;if(component===5126)d.setFloat32(o,x,true);else if(component===5123)d.setUint16(o,x,true);else d.setUint8(o,x)}));
  const a={bufferView:bufferViews.length,componentType:component,count:rows.length,type};if(normalized)a.normalized=true;if(type==='VEC3'){const b=bbox(rows);a.min=b.min;a.max=b.max}
  bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,target});chunks.push(data);offset+=data.length;accessors.push(a);return accessors.length-1;
 }
 const meshes=best.meshes.map((ps,mi)=>({name:s.meshes[mi].name,primitives:ps.map(({part,faces})=>{
  const used=[...new Set(faces.flat())],remap=new Map(used.map((j,i)=>[j,i])),pos=used.map(i=>part.pos[i]),col=used.map(i=>part.color[i]),b=bbox(pos);
  if(used.length>65535)throw Error('index overflow');
  for(let k=0;k<3;k++)if(Math.abs(b.min[k]-part.bounds.min[k])>1e-6||Math.abs(b.max[k]-part.bounds.max[k])>1e-6)throw Error('part bounds changed');
  return {attributes:{POSITION:write(pos,'VEC3',5126,34962),COLOR_0:write(col,'VEC4',5121,34962,true)},indices:write(faces.flat().map(i=>[remap.get(i)]),'SCALAR',5123,34963),...(part.p.material!==undefined?{material:part.p.material}:{}),mode:4};
 })}));
 const bl=(offset+3)&~3,output={asset:{version:'2.0',generator:'BCM coloured source LOD'},scene:s.scene??0,scenes:s.scenes,nodes:s.nodes,meshes,...(s.materials?{materials:s.materials}:{}),accessors,bufferViews,buffers:[{byteLength:bl}]};
 const jb=Uint8Array.from(JSON.stringify(output),c=>{const n=c.charCodeAt(0);if(n>127)throw Error('non-ASCII model');return n}),jp=(jb.length+3)&~3,bytes=new Uint8Array(28+jp+bl),d=new DataView(bytes.buffer);
 d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,bytes.length,true);d.setUint32(12,jp,true);d.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+jp);bytes.set(jb,20);d.setUint32(20+jp,bl,true);d.setUint32(24+jp,0x004e4942,true);let cursor=28+jp;for(const c of chunks){bytes.set(c,cursor);cursor+=c.length}
 return {bytes,triangles:best.triangles,bounds:bbox(parts.flat().flatMap(p=>p.pos))};
}

function main(){const rows=[];for(const [id,rel,batch] of SHIPS){if(BATCH!=='ALL'&&BATCH!==batch)continue;const file=path.join(SOURCE_ROOT,rel),src=sourceGeometry(file),original=src.geom.reduce((s,n)=>s+[...n.groups.values()].reduce((a,t)=>a+t.length,0),0);for(const [suffix,target,cap] of (batch==='STATION'?[['lod1',3000,150000]]:[['lod1',3000,150000],['lod2',800,50000]])){const coloured=batch==='STATION'?buildColoredLod(fs.readFileSync(file),target):null;const simp=coloured?{triCount:coloured.triangles,bounds:coloured.bounds}:simplify(src,target);if(simp.triCount>target)throw Error(`${id} ${suffix} triangles overflow`);const data=coloured?Buffer.from(coloured.bytes):makeGLB(src,simp);if(data.length>cap)throw Error(`${id} ${suffix} exceeds byte cap: ${data.length}`);const rel=id==="mik_emerald_off"?`art/qa/station-lod/mik_emerald_off_rejected.glb`:`mini-sim/assets/mesh/ships/lod/${id}_${suffix}.glb`;fs.mkdirSync(path.dirname(path.join(OUT,rel)),{recursive:true});fs.writeFileSync(path.join(OUT,rel),data);rows.push({file:rel,ship:id,lod:suffix,triangles:simp.triCount,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex'),bbox:simp.bounds,originalTriangles:original,bboxDeltaPercent:src.bounds.min.map((x,k)=>{const od=src.bounds.max[k]-x,nd=simp.bounds.max[k]-simp.bounds.min[k];return od?Math.abs(nd/od-1)*100:0})})}}if(BATCH==='ALL'||BATCH==='STATION'){const source=path.join(SOURCE_ROOT,SHIPS.find(x=>x[0]==='mik_emerald_off')[1]),sweep=buildMikSweep(fs.readFileSync(source)),data=Buffer.from(sweep.bytes),rel='mini-sim/assets/mesh/ships/lod/mik_emerald_off_sweep_candidate.glb';fs.mkdirSync(path.dirname(path.join(OUT,rel)),{recursive:true});fs.writeFileSync(path.join(OUT,rel),data);rows.push({file:rel,ship:'mik_emerald_off',lod:'sweep-candidate',triangles:sweep.triangles,bytes:data.length,sha256:crypto.createHash('sha256').update(data).digest('hex'),coverage:sweep.coverage});}const manifest={task:`${BATCH==='ALL'?'T19+T21+STATION':BATCH}-ship-lod`,batch:BATCH,seed:SEED,sourceFiles:SHIPS.filter(x=>BATCH==='ALL'||BATCH===x[2]).map(x=>x[0]),method:'built-in GLB v2 reader, deterministic vertex clustering per node/material, pinned source extrema, texture references removed; node names and material color factors kept',coordinates:'Y-up, original ship local axes and metre coordinates retained; static source node transforms baked into positions',files:rows};fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log(`${BATCH}: ${rows.length} LOD files`);for(const r of rows)console.log(`${r.file}\t${r.triangles} tris\t${r.bytes}\t${r.sha256}\tbbox delta ${(r.bboxDeltaPercent||[]).map(x=>x.toFixed(3)).join('/')}`)}main();
