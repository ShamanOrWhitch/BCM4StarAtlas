#!/usr/bin/env node
/**
 * Split one flat, vertex-coloured SupaCrew-style GLB into six rigid joint chains.
 * Pure Node.js; no dependencies, network, skinning, or material/texture edits.
 * A human is then given its finished shape by finish-human.mjs; the other races keep their source shapes.
 * Usage: node tools/crew/joint-split.mjs <source.glb>
 * Writes <source>_jointed.glb beside the source.
 */
import fs from 'node:fs';
import path from 'node:path';
import { finishHuman } from './finish-human.mjs';

const input = process.argv[2];
if (!input) { console.error('Usage: node tools/crew/joint-split.mjs <source.glb>'); process.exit(2); }
const sourcePath = path.resolve(input);
const bytes = fs.readFileSync(sourcePath);
const readGlb = (b) => {
  if (b.toString('ascii',0,4)!=='glTF' || b.readUInt32LE(4)!==2 || b.readUInt32LE(8)!==b.length) throw Error('Expected a valid binary glTF 2.0 file');
  let p=12, json=null, bin=null;
  while(p<b.length){ if(p+8>b.length)throw Error('Truncated GLB chunk header'); const n=b.readUInt32LE(p),t=b.readUInt32LE(p+4);p+=8;if(p+n>b.length)throw Error('Truncated GLB chunk');const c=b.subarray(p,p+n);p+=n;if(t===0x4e4f534a)json=JSON.parse(c.toString('utf8').replace(/[\u0000\u0020]+$/g,''));else if(t===0x004e4942)bin=c; }
  if(!json||!bin||json.asset?.version!=='2.0')throw Error('Missing JSON/BIN chunk or glTF 2.0 asset marker');
  if((json.buffers||[]).length!==1 || (json.buffers[0].uri))throw Error('Only self-contained GLB files with one embedded buffer are supported');
  return {json,bin};
};
const {json:j,bin:bin0}=readGlb(bytes);
if(j.skins?.length)throw Error('This tool is for rigid, unskinned models; source unexpectedly contains skins');
const raceDir=path.basename(path.dirname(sourcePath)).toLowerCase();
const stem=path.basename(sourcePath).replace(/\.glb$/i,'');
const suffixSide=(name)=>{const m=name.match(/(?:^|_)(-1|1)(?:_|$)/);return m?Number(m[1]):0;};
const one= (name,re)=>re.test(name);
const defs={
  human:{legUpper:/^thigh_(?:-1|1)(?:_|$)/,legLower:/^shin_(?:-1|1)(?:_|$)/,foot:/^boot_(?:-1|1)(?:_|$)/,legWhole:null,armUpper:/^sleeve_(?:-1|1)(?:_|$)/,armLower:null,hand:/^glove_(?:-1|1)(?:_|$)/,armWhole:null},
  high:{legUpper:null,legLower:null,foot:/^paw_(?:-1|1)(?:_|$)/,legWhole:/^leg_(?:-1|1)(?:_|$)/,armUpper:null,armLower:null,hand:/^hand_(?:-1|1)(?:_|$)/,armWhole:/^arm_(?:-1|1)(?:_|$)/},
  mierese:{legUpper:/^upper_leg_(?:-1|1)(?:_|$)/,legLower:/^lower_leg_(?:-1|1)(?:_|$)/,foot:/^boot_(?:-1|1)(?:_|$)/,legWhole:null,armUpper:null,armLower:null,hand:/^glove_(?:-1|1)(?:_|$)/,armWhole:/^arm_(?:-1|1)(?:_|$)/},
  profound:{legUpper:null,legLower:null,foot:/^paw_(?:-1|1)(?:_|$)/,legWhole:/^leg_(?:-1|1)(?:_|$)/,armUpper:null,armLower:null,hand:/^hand_(?:-1|1)(?:_|$)/,armWhole:/^arm_(?:-1|1)(?:_|$)/},
  sogmian:{legUpper:/^thigh_(?:-1|1)(?:_|$)/,legLower:/^shin_(?:-1|1)(?:_|$)/,foot:/^boot_(?:-1|1)(?:_|$)/,legWhole:null,armUpper:/^upper_arm_(?:-1|1)(?:_|$)/,armLower:/^forearm_(?:-1|1)(?:_|$)/,hand:/^glove_(?:-1|1)(?:_|$)/,armWhole:null},
  ustur:{legUpper:/^thigh_(?:-1|1)(?:_|$)/,legLower:/^shin_(?:-1|1)(?:_|$)/,foot:/^foot_(?:-1|1)(?:_|$)/,legWhole:null,armUpper:null,armLower:null,hand:/^fist_(?:-1|1)(?:_|$)/,armWhole:/^arm_(?:-1|1)(?:_|$)/},
};
let race=defs[raceDir]?raceDir:Object.keys(defs).find(k=>stem.toLowerCase().includes(k));const profile=race?defs[race]:null;
if(!profile)throw Error(`Cannot infer supported race from path/filename (${raceDir}/${stem}); expected human, high, mierese, profound, sogmian or ustur`);
const accRead=(idx)=>{const a=j.accessors[idx],v=j.bufferViews[a.bufferView];if(!a||!v)throw Error(`Bad accessor ${idx}`);const c={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}[a.type];if(!c)throw Error(`Unsupported accessor type ${a.type}`);const info={5120:[1,'readInt8'],5121:[1,'readUInt8'],5122:[2,'readInt16LE'],5123:[2,'readUInt16LE'],5125:[4,'readUInt32LE'],5126:[4,'readFloatLE']}[a.componentType];if(!info)throw Error(`Unsupported component ${a.componentType}`);const stride=v.byteStride||info[0]*c,base=(v.byteOffset||0)+(a.byteOffset||0),out=[];for(let r=0;r<a.count;r++){const row=[];for(let k=0;k<c;k++){const off=base+r*stride+k*info[0];let x=bin0[info[1]](off);if(a.normalized&&a.componentType!==5126){const max=a.componentType===5121?255:a.componentType===5123?65535:a.componentType===5125?4294967295:a.componentType===5120?127:32767;x=Math.max(-1,x/max);}row.push(x);}out.push(row);}return out;};
const meshData=(mi)=>{const mesh=j.meshes[mi];if(!mesh||mesh.primitives.length!==1)throw Error(`Mesh ${mesh?.name||mi} has multiple primitives; manual review needed`);const pr=mesh.primitives[0];if(pr.mode!==undefined&&pr.mode!==4)throw Error(`Mesh ${mesh.name} is not triangles`);const pos=accRead(pr.attributes.POSITION);const col=pr.attributes.COLOR_0!==undefined?accRead(pr.attributes.COLOR_0):pos.map(()=>[1,1,1,1]);let idx=pr.indices===undefined?pos.map((_,i)=>i):accRead(pr.indices).map(r=>r[0]);if(idx.length%3)throw Error(`Mesh ${mesh.name} index count is not triangular`);return {pos:pos.map(x=>x.slice(0,3)),col:col.map(x=>[...x, ...(x.length===3?[1]:[])]),idx,sourceMesh:mi,material:pr.material};};
const geomCache=new Map();const gForNode=(ni)=>{const mi=j.nodes[ni].mesh;if(mi===undefined)throw Error(`Node ${j.nodes[ni].name} has no mesh`);if(!geomCache.has(mi))geomCache.set(mi,meshData(mi));return geomCache.get(mi);};
const box=(g)=>{const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];for(const p of g.pos)for(let a=0;a<3;a++){lo[a]=Math.min(lo[a],p[a]);hi[a]=Math.max(hi[a],p[a]);}return {lo,hi,mid:lo.map((x,i)=>(x+hi[i])/2)};};
const nodes=j.nodes;for(let i=0;i<nodes.length;i++)if(nodes[i].mesh!==undefined&&(nodes[i].translation||nodes[i].rotation||nodes[i].scale))throw Error(`Source node ${nodes[i].name} has a transform; preserving world placement needs a custom pass`);
const byName=(re,side)=>nodes.map((n,i)=>({n,i})).filter(x=>x.n.mesh!==undefined&&re&&one(x.n.name,re)&&suffixSide(x.n.name)===side);
const selectUnique=(re,side,label)=>{const a=byName(re,side);if(a.length!==1)throw Error(`${label} side ${side>0?'L':'R'}: expected one source mesh for ${re}, found ${a.map(x=>x.n.name).join(', ')||'none'}`);return a[0];};
const allSources=new Set(),planned=[];const jointReport={};const attached=new Set();
const centroidAt=(g,y,side)=>{const pts=g.pos.filter(p=>Math.abs(p[1]-y)<=0.035);if(pts.length<3){const near=[...g.pos].sort((a,b)=>Math.abs(a[1]-y)-Math.abs(b[1]-y)).slice(0,Math.min(24,g.pos.length));return [near.reduce((s,p)=>s+p[0],0)/near.length,y,near.reduce((s,p)=>s+p[2],0)/near.length];}return [pts.reduce((s,p)=>s+p[0],0)/pts.length,y,pts.reduce((s,p)=>s+p[2],0)/pts.length];};
const extremaPoint=(g,which,side)=>{const b=box(g),y=which==='top'?b.hi[1]:b.lo[1],pts=g.pos.filter(p=>Math.abs(p[1]-y)<Math.max(.003,(b.hi[1]-b.lo[1])*.025));if(!pts.length)return [b.mid[0],y,b.mid[2]];return [pts.reduce((s,p)=>s+p[0],0)/pts.length,y,pts.reduce((s,p)=>s+p[2],0)/pts.length];};
const chooseJointMesh=(side,pattern)=>{const a=byName(pattern,side);return a.length?a[0]:null;};
const sectionAt=(g,y)=>{
  const upper={pos:[],col:[],idx:[]},lower={pos:[],col:[],idx:[]},segments=[];
  const emit=(dst,poly)=>{for(let k=1;k+1<poly.length;k++){const tri=[poly[0],poly[k],poly[k+1]];for(const q of tri){dst.idx.push(dst.pos.length);dst.pos.push(q.p);dst.col.push(q.c);}}};
  const clip=(tri,keepUpper)=>{let out=tri;for(let a=0;a<out.length;a++){}const res=[];for(let i=0;i<out.length;i++){const A=out[i],B=out[(i+1)%out.length],da=A.p[1]-y,db=B.p[1]-y,ina=keepUpper?da>=-1e-7:da<=1e-7,inb=keepUpper?db>=-1e-7:db<=1e-7;if(ina)res.push(A);if(ina!==inb){const t=da/(da-db),p=A.p.map((v,k)=>v+(B.p[k]-v)*t),c=A.c.map((v,k)=>v+(B.c[k]-v)*t);p[1]=y;res.push({p,c});}}return res;};
  for(let q=0;q<g.idx.length;q+=3){const tri=[0,1,2].map(k=>({p:g.pos[g.idx[q+k]],c:g.col[g.idx[q+k]]}));const cross=tri.some(v=>v.p[1]<y-1e-7)&&tri.some(v=>v.p[1]>y+1e-7);if(cross){const ints=[];for(let k=0;k<3;k++){const A=tri[k],B=tri[(k+1)%3];if((A.p[1]<y&&B.p[1]>y)||(A.p[1]>y&&B.p[1]<y)){const t=(y-A.p[1])/(B.p[1]-A.p[1]);ints.push({p:A.p.map((v,h)=>v+(B.p[h]-v)*t),c:A.c.map((v,h)=>v+(B.c[h]-v)*t)});}}if(ints.length===2)segments.push(ints);}
    emit(upper,clip(tri,true));emit(lower,clip(tri,false));
  }
  // Cap each actual intersection loop. Triangle-soup inputs intentionally carry no normals.
  const key=(p)=>p.map(v=>Math.round(v*1e5)).join(',');const verts=new Map();for(const s of segments)for(const v of s){const k=key(v.p);if(!verts.has(k))verts.set(k,{p:v.p,c:v.c,count:1});else{const a=verts.get(k);a.c=a.c.map((x,i)=>x+v.c[i]);a.count++;}}
  const vs=[...verts.values()].map(v=>({p:v.p,c:v.c.map(x=>x/v.count)}));if(vs.length>=3){const center=[vs.reduce((s,v)=>s+v.p[0],0)/vs.length,y,vs.reduce((s,v)=>s+v.p[2],0)/vs.length],cc=[0,0,0,0];for(const v of vs)for(let k=0;k<4;k++)cc[k]+=v.c[k]/vs.length;vs.sort((a,b)=>Math.atan2(a.p[2]-center[2],a.p[0]-center[0])-Math.atan2(b.p[2]-center[2],b.p[0]-center[0]));const cv={p:center,c:cc};for(let k=0;k<vs.length;k++){let a=vs[k],b=vs[(k+1)%vs.length]; // top cap points upward; bottom cap reverses winding
      const face=[cv,a,b];for(const dst of [upper,lower]){const t=dst===upper?[cv,b,a]:face;for(const v of t){dst.idx.push(dst.pos.length);dst.pos.push(v.p);dst.col.push(v.c);}}
    }}
  return {upper,lower,segments:segments.length,capVertices:vs.length};
};
const clipBand=(g,lo,hi)=>{let a=sectionAt(g,lo).upper;return sectionAt(a,hi).lower;};
const addExtra=[];const moved=new Set();const nodeCopies=[];let outMeshes=j.meshes.length,extraBin=[];let binLen=bin0.length;const views=j.bufferViews,accessors=j.accessors;
const pad4=(b)=>b.length%4?Buffer.concat([b,Buffer.alloc(4-b.length%4)]):b;
const addView=(buf,target)=>{const b=pad4(buf),idx=views.length;views.push({buffer:0,byteOffset:binLen,byteLength:buf.length,...(target?{target}:{})});extraBin.push(b);binLen+=b.length;return idx;};
const writeGeom=(g,name,material)=>{if(g.pos.length===0||g.idx.length===0)throw Error(`Empty output mesh ${name}`);const vp=[],vc=[],ix=[],dedup=new Map();for(const old of g.idx){const p=g.pos[old],c=g.col[old],key=[...p.map(x=>x.toFixed(6)),...c.map(x=>x.toFixed(5))].join('/');let id=dedup.get(key);if(id===undefined){id=vp.length;dedup.set(key,id);vp.push(p);vc.push(c);}ix.push(id);}const pb=Buffer.alloc(vp.length*12);vp.forEach((p,i)=>p.forEach((x,k)=>pb.writeFloatLE(x,i*12+k*4)));const pi=addView(pb,34962),pacc=accessors.push({bufferView:pi,componentType:5126,count:vp.length,type:'VEC3',min:[0,1,2].map(k=>Math.min(...vp.map(p=>p[k]))),max:[0,1,2].map(k=>Math.max(...vp.map(p=>p[k])) )})-1;
  const cb=Buffer.alloc(vc.length*4);vc.forEach((c,i)=>c.forEach((x,k)=>cb.writeUInt8(Math.max(0,Math.min(255,Math.round((x<=1?x*255:x)))),i*4+k)));const ci=addView(cb,34962),cacc=accessors.push({bufferView:ci,componentType:5121,normalized:true,count:vc.length,type:'VEC4'})-1;
  const use16=vp.length<65536,ib=Buffer.alloc(ix.length*(use16?2:4));ix.forEach((x,i)=>use16?ib.writeUInt16LE(x,i*2):ib.writeUInt32LE(x,i*4));const ii=addView(ib,34963),iacc=accessors.push({bufferView:ii,componentType:use16?5123:5125,count:ix.length,type:'SCALAR'})-1;const primitive={attributes:{POSITION:pacc,COLOR_0:cacc},indices:iacc,mode:4};if(material!==undefined)primitive.material=material;const mi=j.meshes.push({name,primitives:[primitive]})-1;return mi;};
const rebaseMeshInPlace=(mi,pivot)=>{const mesh=j.meshes[mi];for(const pr of mesh.primitives){const ai=pr.attributes.POSITION,a=j.accessors[ai],v=j.bufferViews[a.bufferView];if(v.byteStride||a.componentType!==5126||a.type!=='VEC3')throw Error(`Cannot safely rebase shared/interleaved mesh ${mesh.name}`);const start=(v.byteOffset||0)+(a.byteOffset||0);for(let i=0;i<a.count;i++)for(let k=0;k<3;k++)bin0.writeFloatLE(bin0.readFloatLE(start+i*12+k*4)-pivot[k],start+i*12+k*4);a.min=a.min.map((x,k)=>x-pivot[k]);a.max=a.max.map((x,k)=>x-pivot[k]);}};
const reuseMesh=(ni,pivot)=>{rebaseMeshInPlace(nodes[ni].mesh,pivot);return nodes[ni].mesh;};
const makePartNode=(name,mesh,parent,pivotGlobal,parentGlobal)=>{const idx=nodes.push({name,mesh,translation:parent?pivotGlobal.map((x,k)=>x-parentGlobal[k]):pivotGlobal.slice(),children:[]})-1;if(parent!==null)nodes[parent].children.push(idx);else addExtra.push(idx);return idx;};
const makeAttach=(ni,boneIdx,bonePivot,label)=>{if(attached.has(ni)||moved.has(ni))throw Error(`Source node ${nodes[ni].name} assigned to more than one pivot`);attached.add(ni);const n=nodes[ni];reuseMesh(ni,bonePivot);n.translation=[0,0,0];n.children=[];nodes[boneIdx].children.push(ni);moved.add(ni);return ni;};
const xyz=(p)=>p.map(v=>+v.toFixed(5));
let triBefore=0;for(const n of nodes.slice(0,j.nodes.length))if(n.mesh!==undefined)for(const pr of j.meshes[n.mesh].primitives)triBefore+=(pr.indices!==undefined?j.accessors[pr.indices].count:j.accessors[pr.attributes.POSITION].count)/3;
for(const side of [-1,1]){
  const suffix=side>0?'L':'R';
  const exact=(key)=>selectUnique(profile[key],side,`${key}`);
  const foot=exact('foot');
  const legWhole=profile.legWhole?exact('legWhole'):null;
  const thigh=profile.legUpper?exact('legUpper'):null;
  const shin=profile.legLower?exact('legLower'):null;
  if(!legWhole&&(!thigh||!shin))throw Error(`${race} ${suffix}: unable to find upper and lower leg meshes`);
  const kneeDetail=chooseJointMesh(side,/^(?:knee)_(?:-1|1)(?:_|$)/);
  const legBase=legWhole?gForNode(legWhole.i):gForNode(thigh.i),shinBase=legWhole?legBase:gForNode(shin.i),footBase=gForNode(foot.i);
  const legBox=box(legBase),lowerBox=box(shinBase),footBox=box(footBase);
  const kneeY=kneeDetail?box(gForNode(kneeDetail.i)).mid[1]:(legWhole?(race==='high'?.37:.34):(legBox.lo[1]+lowerBox.hi[1])*.5);
  const ankleY=legWhole?.12:Math.max(footBox.lo[1]+.01,Math.min(footBox.hi[1]-.005,(footBox.hi[1]+lowerBox.lo[1])*.5));
  const hip=extremaPoint(legBase,'top',side),knee=kneeDetail?box(gForNode(kneeDetail.i)).mid.slice():centroidAt(legBase,kneeY,side),ankle=centroidAt(footBase,ankleY,side);knee[1]=kneeY;ankle[1]=ankleY;
  let thighGeom,shinGeom;
  if(legWhole){const a=sectionAt(legBase,kneeY-.008),b=sectionAt(a.lower,ankleY+.008);thighGeom=a.upper;shinGeom=b.upper;}
  const thighIdx=makePartNode(`thigh_${suffix}`,null,null,hip,null);
  const shinIdx=makePartNode(`shin_${suffix}`,null,thighIdx,knee,hip);
  const footIdx=makePartNode(`foot_${suffix}`,null,shinIdx,ankle,knee);
  if(legWhole){nodes[thighIdx].mesh=writeGeom({pos:thighGeom.pos.map(p=>p.map((x,k)=>x-hip[k])),col:thighGeom.col,idx:thighGeom.idx},`thigh_${suffix}`,j.meshes[nodes[legWhole.i].mesh].primitives[0].material);nodes[shinIdx].mesh=writeGeom({pos:shinGeom.pos.map(p=>p.map((x,k)=>x-knee[k])),col:shinGeom.col,idx:shinGeom.idx},`shin_${suffix}`,j.meshes[nodes[legWhole.i].mesh].primitives[0].material);moved.add(legWhole.i);}
  else{nodes[thighIdx].mesh=reuseMesh(thigh.i,hip);nodes[shinIdx].mesh=reuseMesh(shin.i,knee);moved.add(thigh.i);moved.add(shin.i);}
  nodes[footIdx].mesh=reuseMesh(foot.i,ankle);moved.add(foot.i);
  const legParts=nodes.slice(0,j.nodes.length).map((n,i)=>({n,i})).filter(x=>x.i!==foot.i&&x.i!==thigh?.i&&x.i!==shin?.i&&x.i!==legWhole?.i&&suffixSide(x.n.name)===side&&/(?:^|_)(?:thigh|leg|knee|shin|boot|foot|paw|ankle)(?:_|$)/i.test(x.n.name));
  for(const x of legParts){const bb=box(gForNode(x.i));const dest=bb.mid[1]>=kneeY?thighIdx:bb.mid[1]>=ankleY?shinIdx:footIdx;makeAttach(x.i,dest,dest===thighIdx?hip:dest===shinIdx?knee:ankle,`limb_${suffix}`);}
  // Arms: either an already separate upper/lower pair, or split the one-piece source at the elbow plane.
  const wholeArm=profile.armWhole?exact('armWhole'):null,upperArm=profile.armUpper?exact('armUpper'):null,lowerArm=profile.armLower?exact('armLower'):null,armSplit=wholeArm||(!lowerArm?upperArm:null),hand=exact('hand');
  if(!wholeArm&&!upperArm)throw Error(`${race} ${suffix}: no upper-arm mesh`);
  const armUpperBase=gForNode((wholeArm||upperArm).i),armLowerBase=lowerArm?gForNode(lowerArm.i):armUpperBase,handBase=gForNode(hand.i);
  const elbowDetail=chooseJointMesh(side,/^(?:elbow|elbow_guard)_(?:-1|1)(?:_|$)/);
  const elbowY=wholeArm?(race==='high'?.88:race==='profound'?.79:1.055):(lowerArm?(box(armUpperBase).lo[1]+box(armLowerBase).hi[1])*.5:1.055);
  const shoulder=extremaPoint(armUpperBase,'top',side),elbow=elbowDetail?box(gForNode(elbowDetail.i)).mid.slice():centroidAt(armUpperBase,elbowY,side);elbow[1]=elbowY;
  const wristY=(box(armLowerBase).lo[1]+box(handBase).hi[1])*.5,wrist=centroidAt(armLowerBase,wristY,side);wrist[1]=wristY;
  const upperIdx=makePartNode(`upper_arm_${suffix}`,null,null,shoulder,null),foreIdx=makePartNode(`forearm_${suffix}`,null,upperIdx,elbow,shoulder),handIdx=makePartNode(`hand_${suffix}`,null,foreIdx,wrist,elbow);
  if(armSplit){const a=sectionAt(armUpperBase,elbowY-.008),up=a.upper,lo=a.lower,src=armSplit.i,material=j.meshes[nodes[src].mesh].primitives[0].material;nodes[upperIdx].mesh=writeGeom({pos:up.pos.map(p=>p.map((x,k)=>x-shoulder[k])),col:up.col,idx:up.idx},`upper_arm_${suffix}`,material);nodes[foreIdx].mesh=writeGeom({pos:lo.pos.map(p=>p.map((x,k)=>x-elbow[k])),col:lo.col,idx:lo.idx},`forearm_${suffix}`,material);moved.add(src);}
  else{nodes[upperIdx].mesh=reuseMesh(upperArm.i,shoulder);nodes[foreIdx].mesh=reuseMesh(lowerArm.i,elbow);moved.add(upperArm.i);moved.add(lowerArm.i);}
  nodes[handIdx].mesh=reuseMesh(hand.i,wrist);moved.add(hand.i);
  const armParts=nodes.slice(0,j.nodes.length).map((n,i)=>({n,i})).filter(x=>x.i!==wholeArm?.i&&x.i!==upperArm?.i&&x.i!==lowerArm?.i&&x.i!==hand.i&&suffixSide(x.n.name)===side&&/(?:shoulder|elbow|forearm|upper_arm|(?:^|_)arm(?:_|$)|sleeve|glove|fist|hand|wrist)/i.test(x.n.name));
  for(const x of armParts){const bb=box(gForNode(x.i));const dest=bb.mid[1]>=elbowY?upperIdx:bb.mid[1]>=wristY?foreIdx:handIdx;makeAttach(x.i,dest,dest===upperIdx?shoulder:dest===foreIdx?elbow:wrist,`limb_${suffix}`);}
  jointReport[suffix]={hip:xyz(hip),knee:xyz(knee),ankle:xyz(ankle),shoulder:xyz(shoulder),elbow:xyz(elbow),wrist:xyz(wrist),parts:{thigh:legWhole?`split:${nodes[legWhole.i].name}`:nodes[thigh.i].name,shin:legWhole?`split:${nodes[legWhole.i].name}`:nodes[shin.i].name,foot:nodes[foot.i].name,upper_arm:armSplit?`split:${nodes[armSplit.i].name}`:nodes[upperArm.i].name,forearm:armSplit?'cut-at-elbow':nodes[lowerArm.i].name,hand:nodes[hand.i].name}};
}
// Replace moved root meshes with the new canonical skeleton roots. Unchanged body/head/gear remain as roots.
const scene0=j.scenes?.[j.scene||0];if(!scene0)throw Error('No default glTF scene');scene0.nodes=(scene0.nodes||[]).filter(i=>!moved.has(i)).concat(addExtra);
const outBin=Buffer.concat([bin0,...extraBin]);j.buffers[0].byteLength=binLen;j.nodes=nodes;
const jsonBuf=Buffer.from(JSON.stringify(j));const jp=pad4(jsonBuf);if(jp.length>jsonBuf.length)jp.fill(0x20,jsonBuf.length);
const bp=pad4(outBin),total=12+8+jp.length+8+bp.length,out=Buffer.alloc(total);out.writeUInt32LE(0x46546c67,0);out.writeUInt32LE(2,4);out.writeUInt32LE(total,8);out.writeUInt32LE(jp.length,12);out.writeUInt32LE(0x4e4f534a,16);jp.copy(out,20);let at=20+jp.length;out.writeUInt32LE(bp.length,at);out.writeUInt32LE(0x004e4942,at+4);bp.copy(out,at+8);
const outPath=path.join(path.dirname(sourcePath),`${stem}_jointed.glb`);fs.writeFileSync(outPath,race==='human'?finishHuman(out):out);
const countScene=(rootIds,seen=new Set())=>{let n=0;for(const id of rootIds){if(seen.has(id))continue;seen.add(id);const nd=j.nodes[id];if(nd.mesh!==undefined)for(const p of j.meshes[nd.mesh].primitives)n+=j.accessors[p.indices].count/3;n+=countScene(nd.children||[],seen);}return n;};
const triAfter=countScene(scene0.nodes),size=fs.statSync(outPath).size;
console.log(`Input: ${sourcePath}`);console.log(`Output: ${outPath}`);console.log(`Race: ${race}; GLB bytes ${bytes.length} → ${size}; triangles ${triBefore} → ${triAfter}`);console.log(JSON.stringify(jointReport,null,2));
