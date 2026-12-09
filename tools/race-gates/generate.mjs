#!/usr/bin/env node
/** T-28 Fable slalom race gates: energy post and beam module. Pure Node.js built-ins; deterministic, no network/packages. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
/* colours from mini-sim/first-planet/src/game/world.ts: gateMat 0x7df9ff, gateBeamMat 0xc89bff */
const POST=0x7df9ff,BEAM=0xc89bff;
const POST_H=4.2,BEAM_LEN=1;
const rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const v=(x,y,z)=>[x,y,z];
class Model{constructor(name){this.name=name;this.parts=[];this.current=null;this.mats={}}
 part(name,opts={}){const p={name,groups:new Map(),...opts};this.parts.push(p);this.current=p;return p}
 tri(a,b,c,mat){const p=this.current;if(!p.groups.has(mat))p.groups.set(mat,[]);p.groups.get(mat).push([a,b,c])}}
/* triangle/quad with an explicit outward direction: the winding follows dir */
function td(m,p0,p1,p2,dir,mat){const u=p1.map((x,i)=>x-p0[i]),w=p2.map((x,i)=>x-p0[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
 if(n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]>=0)m.tri(p0,p1,p2,mat);else m.tri(p0,p2,p1,mat)}
function qd(m,p0,p1,p2,p3,dir,mat){const u=p1.map((x,i)=>x-p0[i]),w=p2.map((x,i)=>x-p0[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
 if(n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]>=0){m.tri(p0,p1,p2,mat);m.tri(p0,p2,p3,mat)}else{m.tri(p0,p3,p2,mat);m.tri(p0,p2,p1,mat)}}
/* tapered cylinder along Y, base at y */
function cylinder(m,x,y,z,r,h,n,mat,rTop=r){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b);
 const p0=v(x+r*cA,y,z+r*sA),p1=v(x+r*cB,y,z+r*sB),p2=v(x+rTop*cB,y+h,z+rTop*sB),p3=v(x+rTop*cA,y+h,z+rTop*sA);
 qd(m,p0,p1,p2,p3,v((cA+cB)/2,0,(sA+sB)/2),mat);
 td(m,v(x,y,z),p0,p1,v(0,-1,0),mat);
 td(m,v(x,y+h,z),p2,p3,v(0,1,0),mat)}}
/* octagonal prism along X, centred on cx, exact length len */
function prismX(m,cx,len,r,n,mat){const x0=cx-len/2,x1=cx+len/2;
 for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b);
  const p0=v(x0,r*cA,r*sA),p1=v(x0,r*cB,r*sB),p2=v(x1,r*cB,r*sB),p3=v(x1,r*cA,r*sA);
  qd(m,p0,p1,p2,p3,v(0,(cA+cB)/2,(sA+sB)/2),mat);
  td(m,v(x0,0,0),p0,p1,v(-1,0,0),mat);
  td(m,v(x1,0,0),p2,p3,v(1,0,0),mat)}}
/* gate post: 4.2 m tall, stands on y=0, energy rings + lamp on the `glow` node */
function gatePost(){const m=new Model('gate_post'),N=8;
 m.mats={frame:{c:rgb(POST),a:.85,e:rgb(POST).map(x=>x*.55)},glow:{c:rgb(POST),a:1,e:rgb(POST)}};
 m.part('gate_post');
 cylinder(m,0,0,0,.36,.3,N,'frame');
 cylinder(m,0,.3,0,.3,3.6,N,'frame',.22);
 cylinder(m,0,3.9,0,.26,.12,N,'frame');
 m.part('glow',{role:'emissive-energy-nodes'});
 cylinder(m,0,.12,0,.14,3.5,N,'glow');
 for(const y of [.9,1.9,2.9])cylinder(m,0,y,0,.34,.16,N,'glow');
 cylinder(m,0,4.02,0,.24,.18,N,'glow');
 return m}
/* gate beam: exactly 1 m along X, centred on the origin, the game scales it on X */
function gateBeam(){const m=new Model('gate_beam'),N=8;
 m.mats={frame:{c:rgb(BEAM),a:.6,e:rgb(BEAM).map(x=>x*.4)},glow:{c:rgb(BEAM),a:.9,e:rgb(BEAM)}};
 m.part('gate_beam');prismX(m,0,BEAM_LEN,.09,N,'frame');
 m.part('glow',{role:'emissive-core'});prismX(m,0,BEAM_LEN,.045,N,'glow');
 return m}
function exportGLB(m){const names=Object.keys(m.mats),bin=[],views=[],accessors=[],meshes=[],nodes=[],materials=names.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...m.mats[n].c,m.mats[n].a??1],metallicFactor:0,roughnessFactor:n==='glow'?.3:.45},emissiveFactor:m.mats[n].e,...((m.mats[n].a??1)<1?{alphaMode:'BLEND'}:{}),doubleSided:false}));
 function put(arr,target,type,component=5126,min=null,max=null){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);views.push({buffer:0,byteOffset:off,byteLength:b.length,target});accessors.push({bufferView:views.length-1,componentType:component,count:arr.length/({VEC2:2,VEC3:3,VEC4:4}[type]||1),type,...(min?{min,max}:{})});return accessors.length-1}
 for(const p of m.parts){const primitives=[];
  for(const [mat,faces] of p.groups){const pos=[],norm=[],indices=[],dedup=new Map();let count=0;
   for(const f of faces){const[a,b,c]=f,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]),nn=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...nn)||1,n=nn.map(x=>x/l);
    for(const x of f){const key=x.map(q2=>q2.toFixed(5)).join(',')+'|'+n.map(q2=>q2.toFixed(4)).join(',');let ix=dedup.get(key);if(ix===undefined){ix=count++;dedup.set(key,ix);pos.push(...x);norm.push(...n)}indices.push(ix)}}
   const min=[0,1,2].map(k=>Math.min(...pos.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...pos.filter((_,i)=>i%3===k)));
   const mi=names.indexOf(mat);if(mi<0)throw Error('unknown material '+mat+' in node '+p.name);
   primitives.push({attributes:{POSITION:put(pos,34962,'VEC3',5126,min,max),NORMAL:put(norm,34962,'VEC3')},indices:put(indices,34963,'SCALAR',count>65535?5125:5123),material:mi,mode:4})}
  meshes.push({name:p.name,primitives,extras:{triangleCount:[...p.groups.values()].reduce((s,a)=>s+a.length,0)}});
  const nd={name:p.name,mesh:meshes.length-1};if(p.role)nd.extras={role:p.role};nodes.push(nd)}
 const data=Buffer.concat(bin),doc={asset:{version:'2.0',generator:'Pure Node T-28 race-gates'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};
 const jb=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);
 const len=12+8+jp.length+8+bp.length,o=Buffer.alloc(len);o.writeUInt32LE(0x46546c67,0);o.writeUInt32LE(2,4);o.writeUInt32LE(len,8);o.writeUInt32LE(jp.length,12);o.writeUInt32LE(0x4e4f534a,16);jp.copy(o,20);
 const bo=20+jp.length;o.writeUInt32LE(bp.length,bo);o.writeUInt32LE(0x004e4942,bo+4);bp.copy(o,bo+8);
 return{bytes:o,triangles:meshes.reduce((s,x)=>s+x.extras.triangleCount,0),nodeNames:nodes.map(n=>n.name)}}
const files=[];
for(const m of [gatePost(),gateBeam()]){
 const r=exportGLB(m);
 if(r.triangles>300||r.bytes.length>30000)throw Error(`${m.name} exceeds acceptance: ${r.triangles} tris, ${r.bytes.length} bytes`);
 const rel=`mini-sim/first-planet/mesh/library/race_gates/${m.name}.glb`,full=path.join(OUT,rel);
 fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,r.bytes);
 files.push({file:rel,model:m.name,triangles:r.triangles,bytes:r.bytes.length,sha256:crypto.createHash('sha256').update(r.bytes).digest('hex'),nodes:r.nodeNames})}
const manifest={task:'T28-race-gates',seed:SEED,coordinates:'Y-up, metres; gate_post stands on y=0, gate_beam is centred on the origin with exactly 1 m along X',
 colors:{source:'mini-sim/first-planet/src/game/world.ts gateMat / gateBeamMat',post:POST,beam:BEAM,postOpacity:.85,beamOpacity:.6},
 placement:{post:'post.position.y = gy(cx, cz) (model stands on the ground)',beam:'beam.position = (cx, gy + 4.2, cz); beam.scale.x = gate.half * 2 + 0.5'},
 replaces:{post:'THREE.CylinderGeometry(0.22, 0.3, 4.2, 8)',beam:'THREE.BoxGeometry(gate.half * 2 + 0.5, 0.18, 0.18)'},
 merge:'one GLTF primitive per material per named node',files};
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`T28: ${files.length} gate models`);for(const f of files)console.log(`${f.file}\t${f.triangles} tris\t${f.bytes}\t${f.sha256}\tnodes: ${f.nodes.join(',')}`);
