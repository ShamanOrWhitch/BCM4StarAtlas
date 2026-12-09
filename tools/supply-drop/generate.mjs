#!/usr/bin/env node
/** T-24 IDEA-061a supply drop crates. Pure Node.js built-ins; deterministic, no network/packages. */
import fs from 'node:fs';import path from 'node:path';import crypto from 'node:crypto';import {fileURLToPath} from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url)),ROOT=path.resolve(HERE,'../..'),OUT=path.resolve(process.argv[2]||ROOT),SEED=Number(process.argv[3]||20261116)>>>0;
const rgb=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const M={panel:{c:rgb(0xffb52f),e:[0,0,0]},rib:{c:rgb(0x8a5410),e:[0,0,0]},frame:{c:rgb(0x7d7a72),e:[0,0,0]},dark:{c:rgb(0x241d15),e:[0,0,0]},glow:{c:rgb(0xffb52f),e:rgb(0xa85b05)},chuteA:{c:rgb(0xe8e6df),e:[0,0,0]},chuteB:{c:rgb(0xd2451e),e:[0,0,0]},cord:{c:rgb(0x1a1a18),e:[0,0,0]},batt:{c:rgb(0x3f6f8a),e:[0,0,0]},tool:{c:rgb(0x8a6a3f),e:[0,0,0]},ration:{c:rgb(0x7a9a4a),e:[0,0,0]},spool:{c:rgb(0x6a6a72),e:[0,0,0]},label:{c:rgb(0xc0342a),e:[0,0,0]}};
const v=(x,y,z)=>[x,y,z],q=(m,a,b,c,d,mat)=>{m.tri(a,b,c,mat);m.tri(a,c,d,mat)};
class Model{constructor(name){this.name=name;this.parts=[];this.current=null}part(name,opts={}){const p={name,groups:new Map(),...opts};this.parts.push(p);this.current=p;return p}tri(a,b,c,mat){const p=this.current;if(!p.groups.has(mat))p.groups.set(mat,[]);p.groups.get(mat).push([a,b,c])}}
function box(m,x,y,z,sx,sy,sz,mat){const x0=x-sx/2,x1=x+sx/2,y0=y-sy/2,y1=y+sy/2,z0=z-sz/2,z1=z+sz/2,p=[v(x0,y0,z0),v(x1,y0,z0),v(x1,y1,z0),v(x0,y1,z0),v(x0,y0,z1),v(x1,y0,z1),v(x1,y1,z1),v(x0,y1,z1)];q(m,p[0],p[3],p[2],p[1],mat);q(m,p[5],p[6],p[7],p[4],mat);q(m,p[4],p[7],p[3],p[0],mat);q(m,p[1],p[2],p[6],p[5],mat);q(m,p[3],p[7],p[6],p[2],mat);q(m,p[4],p[0],p[1],p[5],mat)}
function cylinder(m,x,y,z,r,h,n,mat,rTop=r){for(let i=0;i<n;i++){const a=i*2*Math.PI/n,b=(i+1)*2*Math.PI/n,p0=v(x+r*Math.cos(a),y,z+r*Math.sin(a)),p1=v(x+r*Math.cos(b),y,z+r*Math.sin(b)),p2=v(x+rTop*Math.cos(b),y+h,z+rTop*Math.sin(b)),p3=v(x+rTop*Math.cos(a),y+h,z+rTop*Math.sin(a));q(m,p0,p3,p2,p1,mat);m.tri(v(x,y,z),p0,p1,mat);m.tri(v(x,y+h,z),p2,p3,mat)}}
function beam(m,a,b,w,d,mat){const dx=b[0]-a[0],dy=b[1]-a[1],dz=b[2]-a[2],len=Math.hypot(dx,dy,dz)||1,ux=dx/len,uy=dy/len,uz=dz/len,ax=Math.abs(uy)<.9?[0,1,0]:[1,0,0];let vx=uy*ax[2]-uz*ax[1],vy=uz*ax[0]-ux*ax[2],vz=ux*ax[1]-uy*ax[0],vl=Math.hypot(vx,vy,vz)||1;vx/=vl;vy/=vl;vz/=vl;const wx=uy*vz-uz*vy,wy=uz*vx-ux*vz,wz=ux*vy-uy*vx,P=[];for(const t of [-1,1])for(const s of [-1,1])for(const r of [-1,1])P.push(v((a[0]+b[0])/2+ux*len*t/2+vx*w*s/2+wx*d*r/2,(a[1]+b[1])/2+uy*len*t/2+vy*w*s/2+wy*d*r/2,(a[2]+b[2])/2+uz*len*t/2+vz*w*s/2+wz*d*r/2));for(const [i,j,k,l] of [[0,1,3,2],[4,6,7,5],[0,4,5,1],[2,3,7,6],[0,2,6,4],[1,5,7,3]])q(m,P[i],P[j],P[k],P[l],mat)}
/* crate shell: 1.15 x 1.15 x 1.15 m, floor y=0, corner posts, top rim, mid band, face ribs */
function crateShell(m,open){
 m.part('crate_body');
 box(m,0,.045,0,1.15,.09,1.15,'rib');
 if(open){box(m,-.485,.57,0,.06,.96,.91,'panel');box(m,.485,.57,0,.06,.96,.91,'panel');box(m,0,.57,-.485,.91,.96,.06,'panel');box(m,0,.57,.485,.91,.96,.06,'panel');}
 else box(m,0,.57,0,1.03,.96,1.03,'panel');
 m.part('crate_ribs');
 for(const sx of [-1,1])for(const sz of [-1,1])box(m,sx*.515,.62,sz*.515,.12,1.06,.12,'rib');
 box(m,0,1.1,.515,1.15,.1,.12,'rib');box(m,0,1.1,-.515,1.15,.1,.12,'rib');
 box(m,.515,1.1,0,.12,.1,1.15,'rib');box(m,-.515,1.1,0,.12,.1,1.15,'rib');
 if(!open){box(m,0,.58,.54,1.03,.07,.05,'rib');box(m,0,.58,-.54,1.03,.07,.05,'rib');box(m,.54,.58,0,.05,.07,1.03,'rib');box(m,-.54,.58,0,.05,.07,1.03,'rib');}
 for(const x of [-.17,.17]){box(m,x,.57,.54,.09,.86,.05,'rib');box(m,x,.57,-.54,.09,.86,.05,'rib');}
 for(const z of [-.17,.17]){box(m,.54,.57,z,.05,.86,.09,'rib');box(m,-.54,.57,z,.05,.86,.09,'rib');}
 m.part('crate_glow');
 for(const x of [0]){box(m,x,.57,.5225,.07,.86,.015,'glow');box(m,x,.57,-.5225,.07,.86,.015,'glow');box(m,.5225,.57,x,.015,.86,.07,'glow');box(m,-.5225,.57,x,.015,.86,.07,'glow');}
 m.part('crate_handles');
 for(const z of [.6,-.6]){box(m,.13,.72,z,.05,.05,.1,'frame');box(m,-.13,.72,z,.05,.05,.1,'frame');box(m,0,.72,z,.31,.05,.05,'frame');}
}
function crateClosed(){const m=new Model('crate_closed');crateShell(m,false);return m}
function crateFalling(){const m=new Model('crate_falling');crateShell(m,false);m.part('chute',{role:'parachute-toggle'});
 const SEG=12,RINGS=3,BR=.95,CY=2.3,HH=.62,ring=[];
 for(let j=0;j<=RINGS;j++){const phi=j/RINGS*(Math.PI/2)*.92;ring.push({r:BR*Math.cos(phi),y:CY+HH*Math.sin(phi)})}
 for(let j=0;j<RINGS;j++)for(let i=0;i<SEG;i++){const a0=i*2*Math.PI/SEG,a1=(i+1)*2*Math.PI/SEG,mat=i%2?'chuteB':'chuteA';
  const p0=v(ring[j].r*Math.cos(a0),ring[j].y,ring[j].r*Math.sin(a0)),p1=v(ring[j].r*Math.cos(a1),ring[j].y,ring[j].r*Math.sin(a1)),
        p2=v(ring[j+1].r*Math.cos(a1),ring[j+1].y,ring[j+1].r*Math.sin(a1)),p3=v(ring[j+1].r*Math.cos(a0),ring[j+1].y,ring[j+1].r*Math.sin(a0));
  q(m,p0,p3,p2,p1,mat)}
 const top=v(0,CY+HH,0);
 for(let i=0;i<SEG;i++){const a0=i*2*Math.PI/SEG,a1=(i+1)*2*Math.PI/SEG;
  m.tri(v(ring[RINGS].r*Math.cos(a0),ring[RINGS].y,ring[RINGS].r*Math.sin(a0)),top,v(ring[RINGS].r*Math.cos(a1),ring[RINGS].y,ring[RINGS].r*Math.sin(a1)),'chuteA')}
 for(let i=0;i<4;i++){const a=Math.PI/4+i*Math.PI/2;beam(m,v(BR*Math.cos(a),CY,BR*Math.sin(a)),v(.515*Math.sign(Math.cos(a)),1.15,.515*Math.sign(Math.sin(a))),.03,.03,'cord')}
 return m}
function crateOpen(){const m=new Model('crate_open');crateShell(m,true);
 m.part('lid',{role:'hinged-crate-lid',translation:[0,1.05,.485],rotation:[.5,0,0,-.866025]});
 box(m,0,-.04,.485,1.03,.08,.97,'panel');
 for(const x of [-.3,.3])box(m,x,-.09,.485,.08,.02,.85,'glow');
 box(m,0,-.1,.86,.3,.05,.06,'frame');
 m.part('module_battery');box(m,-.24,.22,.2,.34,.26,.3,'batt');box(m,-.24,.37,.2,.1,.04,.1,'frame');
 m.part('module_tool');box(m,.22,.18,.22,.26,.18,.24,'tool');box(m,.22,.28,.22,.28,.03,.08,'frame');
 m.part('module_ration');box(m,.2,.19,-.24,.3,.2,.28,'ration');box(m,.2,.3,-.24,.32,.03,.3,'frame');
 m.part('module_spool');cylinder(m,-.26,.09,-.22,.13,.26,8,'spool');box(m,-.26,.36,-.22,.24,.04,.05,'frame');
 return m}
function exportGLB(m){const names=Object.keys(M),bin=[],views=[],accessors=[],meshes=[],nodes=[],materials=names.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...M[n].c,1],metallicFactor:n==='frame'?.45:.05,roughnessFactor:n==='frame'?.6:.72},emissiveFactor:M[n].e,doubleSided:false}));
 function put(arr,target,type,component=5126,min=null,max=null){while(bin.reduce((s,b)=>s+b.length,0)%4)bin.push(Buffer.from([0]));const off=bin.reduce((s,b)=>s+b.length,0),size=component===5123?2:4,b=Buffer.alloc(arr.length*size);arr.forEach((x,i)=>component===5123?b.writeUInt16LE(x,i*2):b.writeFloatLE(x,i*4));bin.push(b);views.push({buffer:0,byteOffset:off,byteLength:b.length,target});accessors.push({bufferView:views.length-1,componentType:component,count:arr.length/(type==='VEC3'?3:1),type,...(min?{min,max}:{})});return accessors.length-1}
 for(const p of m.parts){const primitives=[];for(const [mat,faces] of p.groups){const pos=[],norm=[],indices=[],dedup=new Map();let count=0;
  for(const f of faces){const[a,b,c]=f,u=b.map((x,i)=>x-a[i]),w=c.map((x,i)=>x-a[i]),nn=[u[1]*w[2]-u[2]*w[1],u[2]*w[0]-u[0]*w[2],u[0]*w[1]-u[1]*w[0]],l=Math.hypot(...nn)||1,n=nn.map(x=>x/l);
   for(const x of f){const key=x.map(q2=>q2.toFixed(5)).join(',')+'|'+n.map(q2=>q2.toFixed(4)).join(',');let ix=dedup.get(key);if(ix===undefined){ix=count++;dedup.set(key,ix);pos.push(...x);norm.push(...n)}indices.push(ix)}}
  const min=[0,1,2].map(k=>Math.min(...pos.filter((_,i)=>i%3===k))),max=[0,1,2].map(k=>Math.max(...pos.filter((_,i)=>i%3===k)));
  primitives.push({attributes:{POSITION:put(pos,34962,'VEC3',5126,min,max),NORMAL:put(norm,34962,'VEC3')},indices:put(indices,34963,'SCALAR',count>65535?5125:5123),material:names.indexOf(mat),mode:4})}
  meshes.push({name:p.name,primitives,extras:{triangleCount:[...p.groups.values()].reduce((s,a)=>s+a.length,0)}});
  const nd={name:p.name,mesh:meshes.length-1};if(p.translation)nd.translation=p.translation;if(p.rotation)nd.rotation=p.rotation;if(p.role)nd.extras={role:p.role};nodes.push(nd)}
 const data=Buffer.concat(bin),doc={asset:{version:'2.0',generator:'Pure Node T-24 supply-drop'},scene:0,scenes:[{nodes:nodes.map((_,i)=>i)}],nodes,meshes,materials,accessors,bufferViews:views,buffers:[{byteLength:data.length}]};
 const jb=Buffer.from(JSON.stringify(doc)),jp=Buffer.alloc((jb.length+3)&~3,32),bp=Buffer.alloc((data.length+3)&~3);jb.copy(jp);data.copy(bp);
 const len=12+8+jp.length+8+bp.length,o=Buffer.alloc(len);o.writeUInt32LE(0x46546c67,0);o.writeUInt32LE(2,4);o.writeUInt32LE(len,8);o.writeUInt32LE(jp.length,12);o.writeUInt32LE(0x4e4f534a,16);jp.copy(o,20);
 const bo=20+jp.length;o.writeUInt32LE(bp.length,bo);o.writeUInt32LE(0x004e4942,bo+4);bp.copy(o,bo+8);
 return{bytes:o,triangles:meshes.reduce((s,x)=>s+x.extras.triangleCount,0),nodeNames:nodes.map(n=>n.name)}}
const models=[crateClosed(),crateFalling(),crateOpen()],files=[];
for(const m of models){const r=exportGLB(m);
 if(r.triangles>600||r.bytes.length>60000)throw Error(`${m.name} exceeds acceptance: ${r.triangles} tris, ${r.bytes.length} bytes`);
 const rel=`mini-sim/first-planet/mesh/library/supply_drop/${m.name}.glb`,full=path.join(OUT,rel);
 fs.mkdirSync(path.dirname(full),{recursive:true});fs.writeFileSync(full,r.bytes);
 files.push({file:rel,triangles:r.triangles,bytes:r.bytes.length,sha256:crypto.createHash('sha256').update(r.bytes).digest('hex'),nodes:r.nodeNames})}
const manifest={task:'T24-supply-drop',seed:SEED,coordinates:'Y-up, metres; crate 1.15 x 1.15 x 1.15 m, floor y=0',colors:{body:0xffb52f,glow:0xa85b05,source:'mini-sim/first-planet/src/game/island/scene.ts cargoGeo colour and glow'},merge:'one GLTF primitive per material per named node',
 features:['crate_closed: closed crate with corner posts, rim, face ribs, handles and amber emissive strips','crate_falling: same crate plus node "chute" (canopy + shroud cords) that can be hidden','crate_open: lid as node "lid" (hinge at +Z top edge), four supply modules inside'],files};
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
console.log(`T24: ${files.length} crates`);for(const f of files)console.log(`${f.file}\t${f.triangles} tris\t${f.bytes}\t${f.sha256}\tnodes: ${f.nodes.join(',')}`);
