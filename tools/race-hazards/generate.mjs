#!/usr/bin/env node
/** T-26 Shoal Race hazards and boost box. Pure Node.js built-ins; deterministic, no network/packages. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
const rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const shade=(n,f)=>rgb(n).map(c=>Math.max(0,Math.min(1,c*f)));
/* hazardColor() from mini-sim/first-planet/src/game/world.ts */
const HAZ={fable_akenat:{trap:0xff5a2a,mob:0xffd27a},opus:{trap:0x9fd7ff,mob:0xe7f6ff},first:{trap:0xc47a32,mob:0xe6c15a},other:{trap:0x3d7a88,mob:0xd4573a}};
const BOOST=0xe4a322;
const v=(x,y,z)=>[x,y,z],q=(m,a,b,c,d,mat)=>{m.tri(a,b,c,mat);m.tri(a,c,d,mat)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
class Model{constructor(name){this.name=name;this.parts=[];this.current=null;this.mats={}}
 part(name,opts={}){const p={name,groups:new Map(),...opts};this.parts.push(p);this.current=p;return p}
 tri(a,b,c,mat){const p=this.current;if(!p.groups.has(mat))p.groups.set(mat,[]);p.groups.get(mat).push([a,b,c])}}
function box(m,x,y,z,sx,sy,sz,mat){const x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2,p=[v(x0,y0,z0),v(x1,y0,z0),v(x1,y1,z0),v(x0,y1,z0),v(x0,y0,z1),v(x1,y0,z1),v(x1,y1,z1),v(x0,y1,z1)];q(m,p[0],p[3],p[2],p[1],mat);q(m,p[5],p[6],p[7],p[4],mat);q(m,p[4],p[7],p[3],p[0],mat);q(m,p[1],p[2],p[6],p[5],mat);q(m,p[3],p[7],p[6],p[2],mat);q(m,p[4],p[0],p[1],p[5],mat)}
function cylinder(m,x,y,z,r,h,n,mat,rTop=r){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,p0=v(x+r*Math.cos(a),y,z+r*Math.sin(a)),p1=v(x+r*Math.cos(b),y,z+r*Math.sin(b)),p2=v(x+rTop*Math.cos(b),y+h,z+rTop*Math.sin(b)),p3=v(x+rTop*Math.cos(a),y+h,z+rTop*Math.sin(a));q(m,p0,p3,p2,p1,mat);m.tri(v(x,y,z),p0,p1,mat);m.tri(v(x,y+h,z),p2,p3,mat)}}
function sphere(m,x,y,z,r,n,mat){const rows=Math.max(4,n>>1);for(let j=0;j<rows;j++){const a0=-Math.PI/2+j*Math.PI/rows,a1=-Math.PI/2+(j+1)*Math.PI/rows;for(let i=0;i<n;i++){const b0=i*2*Math.PI/n,b1=(i+1)*2*Math.PI/n,pt=(a,b)=>v(x+r*Math.cos(a)*Math.cos(b),y+r*Math.sin(a),z+r*Math.cos(a)*Math.sin(b));q(m,pt(a0,b0),pt(a1,b0),pt(a1,b1),pt(a0,b1),mat)}}}
function dome(m,x,y,z,r,seg,rows,mat){for(let j=0;j<rows;j++){const a0=j/rows*(Math.PI/2),a1=(j+1)/rows*(Math.PI/2);for(let i=0;i<seg;i++){const b0=i*2*Math.PI/seg,b1=(i+1)*2*Math.PI/seg,pt=(a,b)=>v(x+r*Math.cos(a)*Math.cos(b),y+r*Math.sin(a),z+r*Math.cos(a)*Math.sin(b));q(m,pt(a0,b0),pt(a1,b0),pt(a1,b1),pt(a0,b1),mat)}}}
function coneDir(m,o,d,r,len,n,mat){const dir=norm(d);const ax=Math.abs(dir[1])<.9?[0,1,0]:[1,0,0];const u=norm(cross(ax,dir)),w=cross(dir,u),A=v(o[0]+dir[0]*len,o[1]+dir[1]*len,o[2]+dir[2]*len),p=[];
 for(let i=0;i<n;i++){const a=i*2*Math.PI/n;p.push(v(o[0]+r*(Math.cos(a)*u[0]+Math.sin(a)*w[0]),o[1]+r*(Math.cos(a)*u[1]+Math.sin(a)*w[1]),o[2]+r*(Math.cos(a)*u[2]+Math.sin(a)*w[2])))}
 for(let i=0;i<n;i++){const j=(i+1)%n;m.tri(p[i],p[j],A,mat);m.tri(o,p[j],p[i],mat)}}
/* quad with an explicit outward direction: the winding is chosen so the face normal matches dir */
function qd(m,p0,p1,p2,p3,dir,mat){const u=p1.map((x,i)=>x-p0[i]),w=p2.map((x,i)=>x-p0[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
 if(n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]>=0){m.tri(p0,p1,p2,mat);m.tri(p0,p2,p3,mat)}else{m.tri(p0,p3,p2,mat);m.tri(p0,p2,p1,mat)}}
/* hollow ring segment: outer wall, inner wall, top and bottom annulus */
function band(m,x,y,z,ri,ro,h,seg,mat){const y0=y,y1=y+h;
 for(let i=0;i<seg;i++){const a=i*2*Math.PI/seg,b=(i+1)*2*Math.PI/seg;
  const cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b);
  const o0a=v(x+ro*cA,y0,z+ro*sA),o0b=v(x+ro*cB,y0,z+ro*sB),o1b=v(x+ro*cB,y1,z+ro*sB),o1a=v(x+ro*cA,y1,z+ro*sA);
  const i0a=v(x+ri*cA,y0,z+ri*sA),i0b=v(x+ri*cB,y0,z+ri*sB),i1b=v(x+ri*cB,y1,z+ri*sB),i1a=v(x+ri*cA,y1,z+ri*sA);
  qd(m,o0a,o0b,o1b,o1a,v(cA,0,sA),mat);
  qd(m,i0a,i0b,i1b,i1a,v(-cA,0,-sA),mat);
  qd(m,i1a,i1b,o1b,o1a,v(0,1,0),mat);
  qd(m,i0a,i0b,o0b,o0a,v(0,-1,0),mat)}}
/* spiked ground mine: footprint radius 0.72 m, height 0.85 m, base at y=0 */
function hazardTrap(variant){const m=new Model('hazard_trap'),c=HAZ[variant].trap;
 m.mats={base:{c:shade(c,.55),e:[0,0,0]},body:{c:rgb(c),e:[0,0,0]},spike:{c:shade(c,.42),e:[0,0,0]},glow:{c:rgb(c),e:rgb(c)}};
 m.part('trap_body');cylinder(m,0,0,0,.72,.08,12,'base');dome(m,0,.3,0,.34,8,3,'body');
 m.part('trap_spikes');
 for(let i=0;i<8;i++){const a=i*Math.PI/4+.39;coneDir(m,[0,.3,0],[Math.cos(a)*.94,.34,Math.sin(a)*.94],.09,.42,5,'spike')}
 for(let i=0;i<3;i++){const a=i*2.0944+.5;coneDir(m,[0,.62,0],[Math.cos(a)*.9,.62,Math.sin(a)*.9],.08,.4,5,'spike')}
 coneDir(m,[0,.62,0],[0,1,0],.09,.23,6,'spike')
 m.part('glow',{role:'emissive-core'});sphere(m,0,.58,0,.13,6,'glow');
 return m}
/* hovering drone: body radius 0.74, pods reach 0.82, model centred on y=0 */
function hazardMob(variant){const m=new Model('hazard_mob'),c=HAZ[variant].mob;
 m.mats={body:{c:rgb(c),e:[0,0,0]},pod:{c:shade(c,.5),e:[0,0,0]},glow:{c:rgb(c),e:rgb(c)},eye:{c:rgb(0xfff4d0),e:rgb(0xffe9b0)}};
 m.part('mob_body');sphere(m,0,0,0,.74,8,'body');
 for(let i=0;i<4;i++){const a=i*Math.PI/2,dx=Math.cos(a),dz=Math.sin(a);coneDir(m,[dx*.55,0,dz*.55],[dx,0,dz],.12,.27,6,'pod')}
 coneDir(m,[0,.6,0],[0,1,0],.11,.22,6,'pod');coneDir(m,[0,-.6,0],[0,-1,0],.11,.22,6,'pod');
 m.part('glow',{role:'emissive-band'});band(m,0,-.05,0,.74,.8,.1,12,'glow');
 m.part('eye',{role:'visor'});sphere(m,0,.05,-.62,.19,6,'eye');
 return m}
/* boost box: 1.15 m cube, base at y=0 */
function boostBox(){const m=new Model('boost_box'),S=1.15,R=.16,H=S/2,Y=S/2;
 m.mats={rail:{c:shade(BOOST,.45),e:[0,0,0]},panel:{c:rgb(BOOST),e:[0,0,0]},glow:{c:rgb(BOOST),e:rgb(BOOST)}};
 m.part('boost_box');
 for(const sy of [-1,1])for(const sz of [-1,1])box(m,0,Y+sy*(H-R/2),sz*(H-R/2),S,R,R,'rail');
 for(const sx of [-1,1])for(const sz of [-1,1])box(m,sx*(H-R/2),Y,sz*(H-R/2),R,S-2*R,R,'rail');
 for(const sx of [-1,1])for(const sy of [-1,1])box(m,sx*(H-R/2),Y+sy*(H-R/2),0,R,R,S-2*R,'rail');
 for(const sy of [-1,1])box(m,0,Y+sy*(H-R+.02),0,S-2*R,.04,S-2*R,'panel');
 for(const sx of [-1,1])box(m,sx*(H-R+.02),Y,0,.04,S-2*R,S-2*R,'panel');
 for(const sz of [-1,1])box(m,0,Y,sz*(H-R+.02),S-2*R,S-2*R,.04,'panel');
 m.part('glow',{role:'emissive-symbol'});
 box(m,0,Y+H-.02,0,.9,.04,.14,'glow');box(m,0,Y+H-.02,0,.14,.04,.9,'glow');
 for(const sx of [-1,1])box(m,sx*(H-R+.05),Y,0,.04,.5,.12,'glow');
 for(const sz of [-1,1])box(m,0,Y,sz*(H-R+.05),.12,.5,.04,'glow');
 return m}
function exportGLB(m){const names=Object.keys(m.mats),bin=[],views=[],accessors=[],meshes=[],nodes=[],materials=names.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...m.mats[n].c,1],metallicFactor:n==='pod'?.5:.05,roughnessFactor:n==='pod'?.55:.7},emissiveFactor:m.mats[n].e,doubleSided:false}));
 function put(arr,target,type,component=5126,min=null,max=null){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);views.push({buffer:0,byteOffset:off,byteLength:b.length,target});accessors.push({bufferView:views.length-1,componentType:component,count:arr.length/({VEC2:2,VEC3:3,VEC4:4}[type]||1),type,...(min?{min,max}:{})});return accessors.length-1}
 for(const p of m.parts){const primitives=[];
  for(const [mat,faces] of p.groups){const pos=[],norm=[],indices=[],dedup=new Map();let count=0;
   for(const f of faces){const[a,b,c]=f,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]),nn=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...nn)||1,n=nn.map(x=>x/l);
    for(const x of f){const key=x.map(q2=>q2.toFixed(5)).join(',')+'|'+n.map(q2=>q2.toFixed(4)).join(',');let ix=dedup.get(key);if(ix===undefined){ix=count++;dedup.set(key,ix);pos.push(...x);norm.push(...n)}indices.push(ix)}}
   const min=[0,1,2].map(k=>Math.min(...pos.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...pos.filter((_,i)=>i%3===k)));
   const mi=names.indexOf(mat);if(mi<0)throw Error('unknown material '+mat+' in node '+p.name);
   primitives.push({attributes:{POSITION:put(pos,34962,'VEC3',5126,min,max),NORMAL:put(norm,34962,'VEC3')},indices:put(indices,34963,'SCALAR',count>65535?5125:5123),material:mi,mode:4})}
  meshes.push({name:p.name,primitives,extras:{triangleCount:[...p.groups.values()].reduce((s,a)=>s+a.length,0)}});
  const nd={name:p.name,mesh:meshes.length-1};if(p.translation)nd.translation=p.translation;if(p.rotation)nd.rotation=p.rotation;if(p.role)nd.extras={role:p.role};nodes.push(nd)}
 const data=Buffer.concat(bin),doc={asset:{version:'2.0',generator:'Pure Node T-26 race-hazards'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};
 const jb=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);
 const len=12+8+jp.length+8+bp.length,o=Buffer.alloc(len);o.writeUInt32LE(0x46546c67,0);o.writeUInt32LE(2,4);o.writeUInt32LE(len,8);o.writeUInt32LE(jp.length,12);o.writeUInt32LE(0x4e4f534a,16);jp.copy(o,20);
 const bo=20+jp.length;o.writeUInt32LE(bp.length,bo);o.writeUInt32LE(0x004e4942,bo+4);bp.copy(o,bo+8);
 return{bytes:o,triangles:meshes.reduce((s,x)=>s+x.extras.triangleCount,0),nodeNames:nodes.map(n=>n.name)}}
const files=[];
for(const variant of Object.keys(HAZ)){for(const m of [hazardTrap(variant),hazardMob(variant),boostBox()]){
 const r=exportGLB(m);
 if(r.triangles>400||r.bytes.length>40000)throw Error(`${variant}/${m.name} exceeds acceptance: ${r.triangles} tris, ${r.bytes.length} bytes`);
 const rel=`mini-sim/first-planet/mesh/library/race_hazards/${variant}/${m.name}.glb`,full=path.join(OUT,rel);
 fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,r.bytes);
 files.push({file:rel,variant,model:m.name,triangles:r.triangles,bytes:r.bytes.length,sha256:crypto.createHash('sha256').update(r.bytes).digest('hex'),nodes:r.nodeNames})}}
const manifest={task:'T26-race-hazards',seed:SEED,coordinates:'Y-up, metres; hazard_trap and boost_box stand on y=0, hazard_mob is centred on y=0 (the game lifts it)',
 colors:{source:'mini-sim/first-planet/src/game/world.ts hazardColor()',hazardColor:HAZ,boost:BOOST,boostEmissive:BOOST,worldMobEmissive:0x6a4010},
 replaces:{trap:'THREE.ConeGeometry(0.72, 0.85, 5)',mob:'THREE.SphereGeometry(0.82, 10, 8)',boost:'THREE.BoxGeometry(1.15, 1.15, 1.15)'},
 merge:'one GLTF primitive per material per named node',files};
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`T26: ${files.length} hazard models`);for(const f of files)console.log(`${f.file}\t${f.triangles} tris\t${f.bytes}\t${f.sha256}\tnodes: ${f.nodes.join(',')}`);
