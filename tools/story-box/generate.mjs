#!/usr/bin/env node
/** T-25 IDEA-061a story terminal and cassette. Pure Node.js built-ins; deterministic, no network/packages. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
const rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const M={case:{c:rgb(0x8a8577),e:[0,0,0]},bezel:{c:rgb(0x2a2724),e:[0,0,0]},panel:{c:rgb(0x3c3833),e:[0,0,0]},metal:{c:rgb(0x9a9a95),e:[0,0,0]},dark:{c:rgb(0x161412),e:[0,0,0]},screen:{c:rgb(0x101c22),e:[0,0,0]},knob:{c:rgb(0xb03a2e),e:[0,0,0]},key:{c:rgb(0x6d685c),e:[0,0,0]},shell:{c:rgb(0x2b2f36),e:[0,0,0]},window:{c:rgb(0x8fb8c8),e:[0,0,0]},reel:{c:rgb(0xd8d4c8),e:[0,0,0]},hub:{c:rgb(0x44484e),e:[0,0,0]},label:{c:rgb(0xc0342a),e:[0,0,0]}};
const v=(x,y,z)=>[x,y,z];
const q=(m,a,b,c,d,mat)=>{m.tri(a,b,c,mat);m.tri(a,c,d,mat)};
const quad=(m,a,b,c,d,mat,uv)=>{m.tri(a,b,c,mat,uv?[uv[0],uv[1],uv[2]]:null);m.tri(a,c,d,mat,uv?[uv[0],uv[2],uv[3]]:null)};
class Model{constructor(name){this.name=name;this.parts=[];this.current=null}
 part(name,opts={}){const p={name,groups:new Map(),uvs:new Map(),...opts};this.parts.push(p);this.current=p;return p}
 tri(a,b,c,mat,uv){const p=this.current;if(!p.groups.has(mat)){p.groups.set(mat,[]);p.uvs.set(mat,[])}p.groups.get(mat).push([a,b,c]);p.uvs.get(mat).push(uv||null)}}
function box(m,x,y,z,sx,sy,sz,mat){const x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2,p=[v(x0,y0,z0),v(x1,y0,z0),v(x1,y1,z0),v(x0,y1,z0),v(x0,y0,z1),v(x1,y0,z1),v(x1,y1,z1),v(x0,y1,z1)];q(m,p[0],p[3],p[2],p[1],mat);q(m,p[5],p[6],p[7],p[4],mat);q(m,p[4],p[7],p[3],p[0],mat);q(m,p[1],p[2],p[6],p[5],mat);q(m,p[3],p[7],p[6],p[2],mat);q(m,p[4],p[0],p[1],p[5],mat)}
function cylinder(m,x,y,z,r,h,n,mat,rTop=r){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,p0=v(x+r*Math.cos(a),y,z+r*Math.sin(a)),p1=v(x+r*Math.cos(b),y,z+r*Math.sin(b)),p2=v(x+rTop*Math.cos(b),y+h,z+rTop*Math.sin(b)),p3=v(x+rTop*Math.cos(a),y+h,z+rTop*Math.sin(a));q(m,p0,p3,p2,p1,mat);m.tri(v(x,y,z),p0,p1,mat);m.tri(v(x,y+h,z),p2,p3,mat)}}
function beam(m,a,b,w,d,mat){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||1,ux=dx/len,uy=dy/len,uz=dz/len,ax=Math.abs(uy)<.9?[0,1,0]:[1,0,0];let vx=uy*ax[2]-uz*ax[1],vy=uz*ax[0]-ux*ax[2],vz=ux*ax[1]-uy*ax[0],vl=Math.hypot(vx,vy,vz)||1;vx/=vl;vy/=vl;vz/=vl;const wx=uy*vz-uz*vy,wy=uz*vx-ux*vz,wz=ux*vy-uy*vx,P=[];for(const t of [-1,1])for(const s of [-1,1])for(const r of [-1,1])P.push(v((a[0]+b[0])/2+ux*len*t/2+vx*w*s/2+wx*d*r/2,(a[1]+b[1])/2+uy*len*t/2+vy*w*s/2+wy*d*r/2,(a[2]+b[2])/2+uz*len*t/2+vz*w*s/2+wz*d*r/2));for(const [i,j,k,l] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])q(m,P[i],P[j],P[k],P[l],mat)}
function discZ(m,x,y,z,r,n,mat){const c=v(x,y,z),p=[];for(let i=0;i<n;i++){const a=i*2*Math.PI/n;p.push(v(x+r*Math.cos(a),y+r*Math.sin(a),z))}for(let i=0;i<n;i++){const j=(i+1)%n;m.tri(c,p[j],p[i],mat)}}
/* retro video terminal: cabinet 0.92 x 0.62 x 0.28 m at y=0.72, pedestal 0.34 x 0.42 x 0.34, screen 0.70 x 0.42 */
function terminal(){const m=new Model('terminal');
 m.part('stand');box(m,0,.21,0,.34,.42,.34,'case');box(m,0,.02,0,.44,.04,.44,'dark');
 m.part('cabinet');box(m,0,.72,0,.92,.62,.28,'case');
 box(m,-.385,.76,-.137,.07,.56,.016,'bezel');box(m,.385,.76,-.137,.07,.56,.016,'bezel');
 box(m,0,.995,-.137,.84,.05,.016,'bezel');box(m,0,.525,-.137,.84,.05,.016,'bezel');
 for(let i=0;i<5;i++)box(m,-.3+i*.15,.66,-.132,.1,.02,.012,'dark');
 for(let i=0;i<3;i++)box(m,.462,.62+i*.09,0,.012,.05,.22,'dark');
 box(m,.462,.85,0,.014,.1,.2,'panel');
 m.part('screen');
 quad(m,v(.35,.55,-.142),v(-.35,.55,-.142),v(-.35,.97,-.142),v(.35,.97,-.142),'screen',[[0,0],[1,0],[1,1],[0,1]]);
 m.part('keyboard');box(m,0,.47,-.16,.62,.05,.06,'panel');
 for(let r=0;r<2;r++)for(let c=0;c<4;c++)box(m,-.225+c*.15,.497,-.163,.11,.014,.045,'key');
 m.part('controls');cylinder(m,-.33,.45,-.15,.035,.05,8,'knob');cylinder(m,-.24,.45,-.15,.03,.05,8,'metal');box(m,.3,.455,-.15,.14,.03,.05,'panel');
 m.part('antenna');cylinder(m,.18,1.03,.09,.05,.05,6,'metal');beam(m,[.18,1.06,.09],[.2,1.3328,.15],.028,.028,'metal');
 return m}
/* data cassette 0.28 x 0.16 x 0.05 m, red sticker label */
function cassette(){const m=new Model('cassette');
 m.part('cassette_body');box(m,0,.08,0,.28,.16,.05,'shell');
 for(const x of [-.07,.07]){box(m,x,.1,-.026,.09,.08,.003,'window');discZ(m,x,.1,-.0285,.035,8,'reel');discZ(m,x,.1,-.0295,.012,6,'hub')}
 box(m,0,.155,-.026,.24,.012,.004,'dark');
 m.part('label');
 quad(m,v(.11,.012,-.027),v(-.11,.012,-.027),v(-.11,.058,-.027),v(.11,.058,-.027),'label',[[0,0],[1,0],[1,1],[0,1]]);
 return m}
function exportGLB(m){const names=Object.keys(M),bin=[],views=[],accessors=[],meshes=[],nodes=[],materials=names.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...M[n].c,1],metallicFactor:n==='metal'?.5:.04,roughnessFactor:n==='metal'?.55:.78},emissiveFactor:M[n].e,doubleSided:false}));
 function put(arr,target,type,component=5126,min=null,max=null){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);views.push({buffer:0,byteOffset:off,byteLength:b.length,target});accessors.push({bufferView:views.length-1,componentType:component,count:arr.length/({VEC2:2,VEC3:3,VEC4:4}[type]||1),type,...(min?{min,max}:{})});return accessors.length-1}
 for(const p of m.parts){const primitives=[];
  for(const [mat,faces] of p.groups){const pos=[],norm=[],uvs=[],indices=[],dedup=new Map();let count=0;
   const uvsOf=p.uvs.get(mat)||[];const hasUV=uvsOf.some(u=>u);
   for(let fi=0;fi<faces.length;fi++){const f=faces[fi],uvf=uvsOf[fi];const[a,b,c]=f,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]),nn=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...nn)||1,n=nn.map(x=>x/l);
    for(let k=0;k<3;k++){const x=f[k],key=x.map(q2=>q2.toFixed(5)).join(',')+'|'+n.map(q2=>q2.toFixed(4)).join(',');let ix=dedup.get(key);if(ix===undefined){ix=count++;dedup.set(key,ix);pos.push(...x);norm.push(...n);uvs.push(uvf?uvf[k][0]:0,uvf?uvf[k][1]:0)}indices.push(ix)}}
   const min=[0,1,2].map(k=>Math.min(...pos.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...pos.filter((_,i)=>i%3===k)));
   const attributes={POSITION:put(pos,34962,'VEC3',5126,min,max),NORMAL:put(norm,34962,'VEC3')};
   if(hasUV)attributes.TEXCOORD_0=put(uvs,34962,'VEC2',5126);
   primitives.push({attributes,indices:put(indices,34963,'SCALAR',count>65535?5125:5123),material:names.indexOf(mat),mode:4})}
  meshes.push({name:p.name,primitives,extras:{triangleCount:[...p.groups.values()].reduce((s,a)=>s+a.length,0)}});
  const nd={name:p.name,mesh:meshes.length-1};if(p.translation)nd.translation=p.translation;if(p.rotation)nd.rotation=p.rotation;if(p.role)nd.extras={role:p.role};nodes.push(nd)}
 const data=Buffer.concat(bin),doc={asset:{version:'2.0',generator:'Pure Node T-25 story-box'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};
 const jb=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);
 const len=12+8+jp.length+8+bp.length,o=Buffer.alloc(len);o.writeUInt32LE(0x46546c67,0);o.writeUInt32LE(2,4);o.writeUInt32LE(len,8);o.writeUInt32LE(jp.length,12);o.writeUInt32LE(0x4e4f534a,16);jp.copy(o,20);
 const bo=20+jp.length;o.writeUInt32LE(bp.length,bo);o.writeUInt32LE(0x004e4942,bo+4);bp.copy(o,bo+8);
 return{bytes:o,triangles:meshes.reduce((s,x)=>s+x.extras.triangleCount,0),nodeNames:nodes.map(n=>n.name)}}
const models=[terminal(),cassette()],limits={terminal:{tris:800,bytes:60000},cassette:{tris:200,bytes:60000}},files=[];
for(const m of models){const r=exportGLB(m),lim=limits[m.name];
 if(r.triangles>lim.tris||r.bytes.length>lim.bytes)throw Error(`${m.name} exceeds acceptance: ${r.triangles} tris, ${r.bytes.length} bytes`);
 const rel=`mini-sim/first-planet/mesh/library/story_box/${m.name}.glb`,full=path.join(OUT,rel);
 fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,r.bytes);
 files.push({file:rel,triangles:r.triangles,bytes:r.bytes.length,sha256:crypto.createHash('sha256').update(r.bytes).digest('hex'),nodes:r.nodeNames})}
const manifest={task:'T25-story-box',seed:SEED,coordinates:'Y-up, metres, floor y=0; front of both props faces -Z',
 dimensions:{cabinet:[.92,.62,.28],cabinetCenterY:.72,pedestal:[.34,.42,.34],screen:[.7,.42],antennaLength:.28,cassette:[.28,.16,.05]},
 screenUV:'u=0 at +X edge, u=1 at -X edge (viewer at -Z sees u increasing to the right), v=0 bottom, v=1 top; single quad 0.70 x 0.42 m, normal -Z',
 merge:'one GLTF primitive per material per named node',
 features:['terminal: node screen is a UV-mapped quad for a video texture','terminal: node label-free casing, bezel, keyboard, knobs, speaker grille, side vents, antenna','cassette: node label is a UV-mapped red sticker quad on the -Z face'],files};
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`T25: ${files.length} props`);for(const f of files)console.log(`${f.file}\t${f.triangles} tris\t${f.bytes}\t${f.sha256}\tnodes: ${f.nodes.join(',')}`);
