#!/usr/bin/env node
/** T-27 Island Keep landmark (Shoal race beacon castle). Pure Node.js built-ins; deterministic, no network/packages. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
const rnd=mulberry32(SEED);
const rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const shade=(n,f)=>rgb(n).map(c=>Math.max(0,Math.min(1,c*f)));
/* materials from mini-sim/first-planet/src/game/world.ts */
const STONE=0xd2c2a4,ROOF=0xe25b3a,GLASS=0xe4a322,BEACON=0xffe9b0;
const KEEP=11,WALL_T=1.1,WALL_H=5,FLOOR_H=.5,DOOR_W=2.6;
const TOWER_BASE=4.5,TOWER_H=16,TOWER_RB=3.5,TOWER_RT=3.1;
const ROOF_R=4.4,ROOF_H=4.2;
const v=(x,y,z)=>[x,y,z],q=(m,a,b,c,d,mat)=>{m.tri(a,b,c,mat);m.tri(a,c,d,mat)};
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const norm=a=>{const l=Math.hypot(...a)||1;return a.map(x=>x/l)};
class Model{constructor(name){this.name=name;this.parts=[];this.current=null;this.mats={}}
 part(name,opts={}){const p={name,groups:new Map(),...opts};this.parts.push(p);this.current=p;return p}
 tri(a,b,c,mat){const p=this.current;if(!p.groups.has(mat))p.groups.set(mat,[]);p.groups.get(mat).push([a,b,c])}}
function box(m,x,y,z,sx,sy,sz,mat,ang=0){const c=Math.cos(ang),s=Math.sin(ang),h=[sx/2,sy/2,sz/2];
 const p=[[-h[0],-h[1],-h[2]],[h[0],-h[1],-h[2]],[h[0],h[1],-h[2]],[-h[0],h[1],-h[2]],[-h[0],-h[1],h[2]],[h[0],-h[1],h[2]],[h[0],h[1],h[2]],[-h[0],h[1],h[2]]].map(([a,b,d])=>v(x+a*c+d*s,y+b,z-a*s+d*c));
 q(m,p[0],p[3],p[2],p[1],mat);q(m,p[5],p[6],p[7],p[4],mat);q(m,p[4],p[7],p[3],p[0],mat);q(m,p[1],p[2],p[6],p[5],mat);q(m,p[3],p[7],p[6],p[2],mat);q(m,p[4],p[0],p[1],p[5],mat)}
function cylinder(m,x,y,z,r,h,n,mat,rTop=r){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,p0=v(x+r*Math.cos(a),y,z+r*Math.sin(a)),p1=v(x+r*Math.cos(b),y,z+r*Math.sin(b)),p2=v(x+rTop*Math.cos(b),y+h,z+rTop*Math.sin(b)),p3=v(x+rTop*Math.cos(a),y+h,z+rTop*Math.sin(a));q(m,p0,p3,p2,p1,mat);m.tri(v(x,y,z),p0,p1,mat);m.tri(v(x,y+h,z),p2,p3,mat)}}
function td(m,p0,p1,p2,dir,mat){const u=p1.map((x,i)=>x-p0[i]),w=p2.map((x,i)=>x-p0[i]),n=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]];
 if(n[0]*dir[0]+n[1]*dir[1]+n[2]*dir[2]>=0)m.tri(p0,p1,p2,mat);else m.tri(p0,p2,p1,mat)}
function cone(m,x,y,z,r,h,n,mat){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,cA=Math.cos(a),sA=Math.sin(a),cB=Math.cos(b),sB=Math.sin(b);
 const p0=v(x+r*cA,y,z+r*sA),p1=v(x+r*cB,y,z+r*sB),A=v(x,y+h,z);
 td(m,p0,p1,A,v((cA+cB)/2,.7,(sA+sB)/2),mat);
 td(m,v(x,y,z),p1,p0,v(0,-1,0),mat)}}
function sphere(m,x,y,z,r,n,mat){const rows=Math.max(4,n>>1);for(let j=0;j<rows;j++){const a0=-Math.PI/2+j*Math.PI/rows,a1=-Math.PI/2+(j+1)*Math.PI/rows;for(let i=0;i<n;i++){const b0=i*2*Math.PI/n,b1=(i+1)*2*Math.PI/n,pt=(a,b)=>v(x+r*Math.cos(a)*Math.cos(b),y+r*Math.sin(a),z+r*Math.cos(a)*Math.sin(b));q(m,pt(a0,b0),pt(a1,b0),pt(a1,b1),pt(a0,b1),mat)}}}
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
/* fortress base: 11 x 11 m curtain wall with corner turrets, merlons and a gate */
function keepBase(m){
 m.part('keep_base');
 box(m,0,FLOOR_H/2,0,KEEP,FLOOR_H,KEEP,'stone');
 const wy=FLOOR_H+WALL_H/2;
 box(m,0,wy,-(KEEP-WALL_T)/2,KEEP,WALL_H,WALL_T,'stone');
 box(m,-(KEEP-WALL_T)/2,wy,0,WALL_T,WALL_H,KEEP-2*WALL_T,'stone');
 box(m,(KEEP-WALL_T)/2,wy,0,WALL_T,WALL_H,KEEP-2*WALL_T,'stone');
 const segW=(KEEP-DOOR_W)/2;
 box(m,-(DOOR_W/2+segW/2),wy,(KEEP-WALL_T)/2,segW,WALL_H,WALL_T,'stone');
 box(m,(DOOR_W/2+segW/2),wy,(KEEP-WALL_T)/2,segW,WALL_H,WALL_T,'stone');
 box(m,0,FLOOR_H+3.6,(KEEP-WALL_T)/2,DOOR_W,1.2,WALL_T,'stone');
 box(m,0,FLOOR_H+1.5,(KEEP-WALL_T)/2-.7,DOOR_W-.2,3,.2,'stone_dark');
 for(const sx of [-1,1])box(m,sx*(DOOR_W/2+.3),FLOOR_H+1.9,(KEEP-WALL_T)/2+.15,.6,3.8,WALL_T+.3,'stone');
 for(const sx of [-1,1])for(const sz of [-1,1]){
  box(m,sx*(KEEP/2-1.15),3.75,sz*(KEEP/2-1.15),2.3,7.5,2.3,'stone');
  box(m,sx*(KEEP/2-1.15),7.65,sz*(KEEP/2-1.15),2.3,.3,2.3,'stone_dark');
  box(m,sx*(KEEP/2-1.15),8.05,sz*(KEEP/2-1.15),1.6,.5,1.6,'stone_dark');}
 const merlon=(x,z,w,d,rot)=>{const roll=rnd();if(roll<.22)return;const h=.55+roll*.25;box(m,x,FLOOR_H+WALL_H+h/2,z,w,h,d,roll>.72?'stone_dark':'stone',rot)};
 for(let i=0;i<10;i++){const x=-4.95+i*1.1;merlon(x,-(KEEP-WALL_T)/2,.8,.45,0);merlon(x,(KEEP-WALL_T)/2,.8,.45,0)}
 for(let i=0;i<8;i++){const z=-4.4+i*1.1;merlon(-(KEEP-WALL_T)/2,z,.45,.8,Math.PI/2);merlon((KEEP-WALL_T)/2,z,.45,.8,Math.PI/2)}
 for(const sx of [-1,1])for(const sz of [-1,1])for(let i=0;i<2;i++){const t=i*2-1;
  box(m,sx*(KEEP/2-1.15)+t*.8,7.95,sz*(KEEP/2-1.15)+sz*1.05,.6,.6,1.3,'stone');
  box(m,sx*(KEEP/2-1.15)+sx*1.05,7.95,sz*(KEEP/2-1.15)+t*.8,1.3,.6,.6,'stone')}}
/* tower: ~7 m diameter, 16 m tall, stone courses and a balcony */
function tower(m){
 m.part('tower');
 cylinder(m,0,TOWER_BASE,0,TOWER_RB,TOWER_H,12,'stone',TOWER_RT);
 cylinder(m,0,TOWER_BASE,0,TOWER_RB+.25,.7,12,'stone_dark');
 for(const y of [9.5,14.5,19.2]){const r=TOWER_RB+(TOWER_RT-TOWER_RB)*(y-TOWER_BASE)/TOWER_H;cylinder(m,0,y,0,r+.12,.28,12,'stone_dark')}
 for(let i=0;i<4;i++){const a=i*Math.PI/2+.39,px=Math.cos(a)*3.3,pz=Math.sin(a)*3.3;
  box(m,px,12.4,pz,.34,15.6,.34,'stone',-a)}
 cylinder(m,0,20.2,0,4,.3,12,'stone_dark');
 for(let i=0;i<12;i++){const a=i*2*Math.PI/12;box(m,Math.cos(a)*3.85,20.925,Math.sin(a)*3.85,.14,.75,.14,'stone_dark',-a)}
 band(m,0,21.3,0,3.75,3.95,.12,12,'stone_dark')}
/* windows: emissive slits on the shaft */
function windows(m){
 m.part('windows',{role:'emissive-windows'});
 const ring=(radius,y,w,h,d,n,off)=>{for(let i=0;i<n;i++){const a=i*2*Math.PI/n+off;box(m,Math.cos(a)*radius,y,Math.sin(a)*radius,w,h,d,'glass',Math.PI/2-a)}};
 ring(3.3,13.7,.7,1.3,.2,4,0);
 ring(3.22,17.6,.5,.9,.18,4,Math.PI/4)}
/* conical roof over the tower */
function roof(m){
 m.part('roof');
 cone(m,0,TOWER_BASE+TOWER_H,0,ROOF_R,ROOF_H,12,'roof');
 band(m,0,TOWER_BASE+TOWER_H-.2,0,4.2,4.6,.2,12,'roof')}
/* beacon: emissive lamp with a cage on the very top */
function beacon(m){
 m.part('beacon',{role:'beacon',light:{type:'point',color:0xffd9a0,intensity:4,distance:60,decay:2}});
 const peak=TOWER_BASE+TOWER_H+ROOF_H;
 band(m,0,peak-.05,0,.55,.85,.16,12,'stone_dark');
 for(let i=0;i<4;i++){const a=i*Math.PI/2+Math.PI/4;box(m,Math.cos(a)*.62,peak+.55,Math.sin(a)*.62,.1,1.1,.1,'stone_dark',-a)}
 band(m,0,peak+1.05,0,.62,.8,.1,12,'stone_dark');
 sphere(m,0,peak+.58,0,.52,12,'beacon')}
function build(){
 const m=new Model('island_keep');
 m.mats={stone:{c:rgb(STONE),e:[0,0,0]},stone_dark:{c:shade(STONE,.72),e:[0,0,0]},roof:{c:rgb(ROOF),e:[0,0,0]},glass:{c:rgb(GLASS),e:rgb(GLASS)},beacon:{c:rgb(BEACON),e:rgb(BEACON)}};
 keepBase(m);tower(m);windows(m);roof(m);beacon(m);
 return m}
function exportGLB(m){const names=Object.keys(m.mats),bin=[],views=[],accessors=[],meshes=[],nodes=[],materials=names.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...m.mats[n].c,1],metallicFactor:n==='beacon'?.1:.04,roughnessFactor:n==='roof'?.55:n==='stone'?.78:.7},emissiveFactor:m.mats[n].e,doubleSided:false}));
 function put(arr,target,type,component=5126,min=null,max=null){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);views.push({buffer:0,byteOffset:off,byteLength:b.length,target});accessors.push({bufferView:views.length-1,componentType:component,count:arr.length/({VEC2:2,VEC3:3,VEC4:4}[type]||1),type,...(min?{min,max}:{})});return accessors.length-1}
 for(const p of m.parts){const primitives=[];
  for(const [mat,faces] of p.groups){const pos=[],norm=[],indices=[],dedup=new Map();let count=0;
   for(const f of faces){const[a,b,c]=f,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]),nn=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...nn)||1,n=nn.map(x=>x/l);
    for(const x of f){const key=x.map(q2=>q2.toFixed(5)).join(',')+'|'+n.map(q2=>q2.toFixed(4)).join(',');let ix=dedup.get(key);if(ix===undefined){ix=count++;dedup.set(key,ix);pos.push(...x);norm.push(...n)}indices.push(ix)}}
   const min=[0,1,2].map(k=>Math.min(...pos.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...pos.filter((_,i)=>i%3===k)));
   const mi=names.indexOf(mat);if(mi<0)throw Error('unknown material '+mat+' in node '+p.name);
   primitives.push({attributes:{POSITION:put(pos,34962,'VEC3',5126,min,max),NORMAL:put(norm,34962,'VEC3')},indices:put(indices,34963,'SCALAR',count>65535?5125:5123),material:mi,mode:4})}
  meshes.push({name:p.name,primitives,extras:{triangleCount:[...p.groups.values()].reduce((s,a)=>s+a.length,0)}});
  const nd={name:p.name,mesh:meshes.length-1};if(p.role||p.light)nd.extras={...(p.role?{role:p.role}:{}),...(p.light?{light:p.light}:{})};nodes.push(nd)}
 const data=Buffer.concat(bin),doc={asset:{version:'2.0',generator:'Pure Node T-27 race-landmark'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};
 const jb=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);
 const len=12+8+jp.length+8+bp.length,o=Buffer.alloc(len);o.writeUInt32LE(0x46546c67,0);o.writeUInt32LE(2,4);o.writeUInt32LE(len,8);o.writeUInt32LE(jp.length,12);o.writeUInt32LE(0x4e4f534a,16);jp.copy(o,20);
 const bo=20+jp.length;o.writeUInt32LE(bp.length,bo);o.writeUInt32LE(0x004e4942,bo+4);bp.copy(o,bo+8);
 return{bytes:o,triangles:meshes.reduce((s,x)=>s+x.extras.triangleCount,0),nodeNames:nodes.map(n=>n.name)}}
const m=build(),r=exportGLB(m);
if(r.triangles>3000||r.bytes.length>150000)throw Error(`island_keep exceeds acceptance: ${r.triangles} tris, ${r.bytes.length} bytes`);
const rel='mini-sim/first-planet/mesh/library/race_landmark/island_keep.glb',full=path.join(OUT,rel);
fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,r.bytes);
const sha=crypto.createHash('sha256').update(r.bytes).digest('hex');
const manifest={task:'T27-island-keep',seed:SEED,coordinates:'Y-up, metres, floor y=0',materials:{stone:STONE,roof:ROOF,glass:GLASS,beacon:BEACON},
 dimensions:{keepFootprint:`${KEEP} x ${KEEP} m`,towerHeight:TOWER_H,towerDiameter:TOWER_RB*2,roofHeight:ROOF_H},
 replaces:{keep:'THREE.BoxGeometry(11, 4.2, 11)',shaft:'THREE.CylinderGeometry(3.1, 3.5, 16, 12)',roof:'THREE.ConeGeometry(4.4, 4.2, 12)',windows:'4 x THREE.BoxGeometry(0.7, 1.3, 0.2)'},
 merge:'one GLTF primitive per material per named node',files:[{file:rel,model:'island_keep',triangles:r.triangles,bytes:r.bytes.length,sha256:sha,nodes:r.nodeNames}]};
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`${rel}\t${r.triangles} tris\t${r.bytes.length}\t${sha}\tnodes: ${r.nodeNames.join(',')}`);
