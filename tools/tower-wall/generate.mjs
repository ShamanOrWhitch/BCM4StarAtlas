#!/usr/bin/env node
/** Pure-Node procedural Tower wall modules. Usage: node tools/tower-wall/generate.mjs [seed] */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
const HERE=path.dirname(fileURLToPath(import.meta.url));
const ROOT=path.resolve(HERE,'../..');
const OUT=path.join(ROOT,'mini-sim/tower/assets/mesh/wall');
const SEED=Number.parseInt(process.argv[2]||'20261116',10)>>>0;
const R=8.4,ARC=Math.PI/9,STEP_Y=4,ATLAS='../platforms/tower-platforms-atlas.webp';
fs.mkdirSync(OUT,{recursive:true});
const rng0=(seed)=>{let s=seed>>>0;return()=>{s=(s+0x6D2B79F5)>>>0;let t=s;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};};
const materials={cornice:1,pipes:10,porthole:11,brackets:1};
class G{
 constructor(tile){this.tile=tile;this.p=[];this.n=[];this.uv=[];this.c=[];this.i=[];this.tris=0;}
 addTri(v,n,tile=this.tile,ao=.88){const base=this.p.length/3,x0=(tile%4)/4,y0=1-(Math.floor(tile/4)+1)/4,du=.25,dv=.25;const uv=[[.06,.06],[.94,.06],[.94,.94]];for(let k=0;k<3;k++){this.p.push(...v[k]);this.n.push(...n);this.uv.push(x0+uv[k][0]*du,y0+uv[k][1]*dv);this.c.push(ao,ao,ao,1);}this.i.push(base,base+1,base+2);this.tris++;}
 quad(v,n,tile=this.tile,ao=.88){this.addTri([v[0],v[1],v[2]],n,tile,ao);this.addTri([v[0],v[2],v[3]],n,tile,ao);}
 box(x,y,z,sx,sy,sz,tile=this.tile,yaw=0,ao=.85){const c=Math.cos(yaw),s=Math.sin(yaw),xf=(v)=>[v[0]*c+v[2]*s,v[1],-v[0]*s+v[2]*c];const fs=[
  {n:[0,1,0],p:[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],a:1.06},{n:[0,-1,0],p:[[0,0,0],[1,0,0],[1,0,1],[0,0,1]],a:.55},
  {n:[0,0,1],p:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],a:.9},{n:[0,0,-1],p:[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],a:.72},
  {n:[1,0,0],p:[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],a:.8},{n:[-1,0,0],p:[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],a:.78}];
  for(const f of fs){const v=f.p.map(([a,b,d])=>{const q=xf([(a-.5)*sx+x,y+(b-.5)*sy,(d-.5)*sz+z]);return q;});const nn=xf(f.n).map(q=>q);this.quad(v,nn,tile,ao*f.a);}}
 beam(x,y1,z1,y2,z2,width,thick,tile=this.tile,yaw=0){const dy=y2-y1,dz=z2-z1,L=Math.hypot(dy,dz)||1,py=-dz/L*thick/2,pz=dy/L*thick/2;const pts=[];for(const [yy,zz] of [[y1,z1],[y2,z2]])for(const xx of [-width/2,width/2])for(const sign of [-1,1])pts.push([xx+x,yy+py*sign,zz+pz*sign]);const [a,b,c,d]=pts.slice(0,4),[e,f,g,h]=pts.slice(4);const rot=(v)=>{const cs=Math.cos(yaw),sn=Math.sin(yaw);return [v[0]*cs+v[2]*sn,v[1],-v[0]*sn+v[2]*cs];};const q=[[a,b,f,e],[b,d,h,f],[d,c,g,h],[c,a,e,g],[e,f,h,g],[c,d,b,a]].map(v=>v.map(rot));const ns=[[0,0,-1],[0,1,0],[0,0,1],[0,-1,0],[0,0,1],[0,0,-1]];q.forEach((v,i)=>this.quad(v,ns[i],tile,i<4?.8:1));}
 porthole(cx,cy,cz,ro,ri,depth,tile){const N=8,rot=(p)=>[p[0],p[1],p[2]];for(let i=0;i<N;i++){const a=2*Math.PI*i/N,b=2*Math.PI*(i+1)/N;const outer0=[cx+ro*Math.cos(a),cy+ro*Math.sin(a),cz],outer1=[cx+ro*Math.cos(b),cy+ro*Math.sin(b),cz],inner0=[cx+ri*Math.cos(a),cy+ri*Math.sin(a),cz],inner1=[cx+ri*Math.cos(b),cy+ri*Math.sin(b),cz];this.quad([outer0,outer1,inner1,inner0],[0,0,1],tile,1.08);const back0=[outer0[0],outer0[1],cz-depth],back1=[outer1[0],outer1[1],cz-depth],ib0=[inner0[0],inner0[1],cz-depth],ib1=[inner1[0],inner1[1],cz-depth];this.quad([back1,back0,ib0,ib1],[0,0,-1],tile,.72);this.quad([outer0,back0,back1,outer1],[Math.cos((a+b)/2),Math.sin((a+b)/2),0],tile,.75);this.quad([inner1,ib1,ib0,inner0],[-Math.cos((a+b)/2),-Math.sin((a+b)/2),0],tile,.7);}
  // recessed blue eight-sided glass pane, placed just behind the rim
  const pts=Array.from({length:N},(_,i)=>{const a=2*Math.PI*i/N;return [cx+ri*.90*Math.cos(a),cy+ri*.90*Math.sin(a),cz-depth*.72];});for(let i=0;i<N;i++)this.addTri([[cx,cy,cz-depth*.72],pts[i],pts[(i+1)%N]],[0,0,1],4,.95);
 }
}
function build(kind){const g=new G(materials[kind]);if(kind==='cornice'){
 const n=10,span=ARC/n;for(let i=0;i<n;i++){const a=-ARC/2+(i+.5)*span,r=8.48;g.box(0,-.08,r,r*span+.025,.22,.22,1,a,.9);g.box(0,.055,r-.01,r*span+.025,.045,.28,11,a,1.05);}
 for(let a of [-ARC/2+.025,ARC/2-.025])g.box(0,-.12,8.50,.07,.35,.34,10,a,.95);
 }else if(kind==='pipes'){
 const rr=[8.49,8.62,8.75],ys=[1.15,.43,-.54],seg=8;
 for(let j=0;j<3;j++)for(let i=0;i<seg;i++){const da=ARC/seg,a=-ARC/2+(i+.5)*da,len=rr[j]*da+.025;g.box(0,ys[j],rr[j],len,.12,.12,j===1?10:1,a,.92);}
 // narrow clamp blocks tie each conduit to the wall; total remains below 400 tris.
 for(let i of [1,3,6]){const a=-ARC/2+(i+.5)*ARC/seg;for(let j=0;j<3;j++)g.box(0,ys[j],8.455,.12,.2,.1,11,a,.8);}
 }else if(kind==='porthole'){
 // Octagonal rim + inset glass, centered on a single 20-degree wall sector.
 g.porthole(0,0,8.49,.82,.68,.09,11);
 // Corner mounting pads and a short sill keep the window readable from the outside.
 for(const x of [-.88,.88])for(const y of [-.88,.88])g.box(x,y,8.49,.1,.1,.08,10,0,1.05);
 g.box(0,-.98,8.48,1.95,.1,.18,1,0,.85);
 }else if(kind==='brackets'){
 const rand=rng0(SEED^0xb47c);
 for(const x of [-.76,.76]){
   const yaw=(x<0?-1:1)*ARC*.2;
   g.beam(x,.18,8.43,x,-1.15,9.85,.18,.16,1,yaw);
   g.beam(x,-1.15,9.85,x,-1.15,8.45,.18,.16,10,yaw);
   g.box(x,-1.15,9.78,.48,.12,.25,11,yaw,.96);
 }
 g.box(0,-1.02,9.2,1.65,.12,.12,10,0,.84);
 if(rand()<.5)g.box(0,-.67,8.78,1.2,.08,.08,1,0,.75);
 }
 return g;}
function pad(b,fill=0){const n=(4-b.length%4)%4;return n?Buffer.concat([b,Buffer.alloc(n,fill)]):b;}
function glb(file,name,g){const bufs=[],views=[],acc=[];const add=(d,target)=>{const p=pad(d),off=bufs.reduce((s,x)=>s+x.length,0);bufs.push(p);views.push({buffer:0,byteOffset:off,byteLength:d.length,target});return views.length-1;};
 const attrs={};for(const [name,arr,size] of [['POSITION',g.p,3],['NORMAL',g.n,3],['TEXCOORD_0',g.uv,2],['COLOR_0',g.c,4]]){const b=Buffer.alloc(arr.length*4);arr.forEach((x,i)=>b.writeFloatLE(x,i*4));const vi=add(b,34962);const ac={bufferView:vi,componentType:5126,count:arr.length/size,type:`VEC${size}`};if(name==='POSITION'){ac.min=[0,1,2].map(k=>Math.min(...g.p.filter((_,i)=>i%3===k)));ac.max=[0,1,2].map(k=>Math.max(...g.p.filter((_,i)=>i%3===k)));}attrs[name]=acc.length;acc.push(ac);}
 const ix=Buffer.alloc(g.i.length*4);g.i.forEach((v,i)=>ix.writeUInt32LE(v,i*4));const iv=add(ix,34963),ii=acc.length;acc.push({bufferView:iv,componentType:5125,count:g.i.length,type:'SCALAR'});const bin=Buffer.concat(bufs);const j={asset:{version:'2.0',generator:'tower-wall pure Node'},scene:0,scenes:[{nodes:[0]}],nodes:[{name,mesh:0}],meshes:[{name,primitives:[{attributes:attrs,indices:ii,material:0,mode:4}]}],materials:[{name:'tower_shared_wall_atlas',pbrMetallicRoughness:{baseColorFactor:[1,1,1,1],metallicFactor:.22,roughnessFactor:.76,baseColorTexture:{index:0}}}],images:[{uri:ATLAS}],samplers:[{magFilter:9729,minFilter:9987,wrapS:10497,wrapT:10497}],textures:[{sampler:0,source:0}],buffers:[{byteLength:bin.length}],bufferViews:views,accessors:acc};let jb=pad(Buffer.from(JSON.stringify(j)),0x20),bb=pad(bin),total=12+8+jb.length+8+bb.length,head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67);head.writeUInt32LE(2,4);head.writeUInt32LE(total,8);const jh=Buffer.alloc(8);jh.writeUInt32LE(jb.length);jh.writeUInt32LE(0x4e4f534a,4);const bh=Buffer.alloc(8);bh.writeUInt32LE(bb.length);bh.writeUInt32LE(0x004e4942,4);fs.writeFileSync(file,Buffer.concat([head,jh,jb,bh,bb]));return g.tris;}
const specs=[['cornice','cornice_01.glb'],['pipes','pipes_01.glb'],['porthole','porthole_01.glb'],['brackets','platform-brackets_01.glb']];
const manifest={seed:SEED,radius_m:R,arc_degrees:20,level_height_m:STEP_Y,atlas:ATLAS,modules:{}};
for(const [kind,file] of specs){const g=build(kind);if(g.tris>400)throw Error(`${kind} exceeds 400 tris: ${g.tris}`);const p=path.join(OUT,file);glb(p,kind,g);const d=fs.readFileSync(p);manifest.modules[file]={file,kind,tris:g.tris,bytes:d.length,sha256:crypto.createHash('sha256').update(d).digest('hex')};}
fs.writeFileSync(path.join(OUT,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');
for(const x of Object.values(manifest.modules))console.log(`${x.file}\t${x.tris} tris\t${x.bytes} bytes\t${x.sha256}`);
