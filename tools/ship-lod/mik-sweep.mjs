// Source-topology Mik LOD candidate. No dependencies, source positions/colour only.
// Run: node tools/ship-lod/mik-sweep.mjs
import {decodeShip,review} from "./reference-render.mjs";
import {readFileSync,writeFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
function simplifyMik(ship,cfg){
 const sub=(a,b)=>a.map((x,i)=>x-b[i]),dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],dist=(a,b)=>Math.hypot(...sub(a,b));
 function components(pos,faces){let ids=new Map(),par=[],lookup=pos.map(x=>{let k=x.join(",");if(!ids.has(k)){ids.set(k,par.length);par.push(par.length)}return ids.get(k)});function find(x){while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x}function join(a,b){a=find(a);b=find(b);par[b]=a}for(const f of faces){let [a,b,c]=f.map(j=>lookup[j]);join(a,b);join(a,c)}let groups=new Map;for(const f of faces){let k=find(lookup[f[0]]);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(f)}return [...groups.values()]}
 function select(points,count,mandatory=[]){const n=points.length,keep=new Set([0,n-1,...mandatory]);while(keep.size<count&&keep.size<n){const sorted=[...keep].sort((a,b)=>a-b);let best=-1,err=-1;for(let t=1;t<sorted.length;t++){const a=sorted[t-1],b=sorted[t],u=sub(points[b],points[a]),l=dot(u,u);for(let j=a+1;j<b;j++){let v=sub(points[j],points[a]),k=l?Math.max(0,Math.min(1,dot(v,u)/l)):0,d=Math.hypot(...v.map((x,i)=>x-k*u[i]));if(d>err){best=j;err=d}}}if(best<0)break;keep.add(best)}return [...keep].sort((a,b)=>a-b)}
 if(ship.triangles!==27208||ship.parts.length!==6)throw Error("unexpected Mik source geometry");
 const parts=ship.parts.map((p,mi)=>{const pos=p.pos,fs=[];for(let i=0;i<p.idx.length;i+=3)fs.push(p.idx.slice(i,i+3));if(new Set(p.col.map(x=>x.join(","))).size!==1)throw Error("sweep expects uniform colour per authored part");
 const partPins=new Set();for(let k=0;k<3;k++)for(const sign of [1,-1]){let i=0;for(let j=1;j<pos.length;j++)if(sign*pos[j][k]>sign*pos[i][k])i=j;partPins.add(i)}
 const stats=[],out=[],seen=new Set();function add(f){if(new Set(f).size!==3)return;let n=cross(sub(pos[f[1]],pos[f[0]]),sub(pos[f[2]],pos[f[0]]));const key=f.slice().sort((a,b)=>a-b).join(":");if(Math.hypot(...n)>1e-10&&!seen.has(key)){seen.add(key);out.push(f)}}
 function face(a,b,c,center){const n=cross(sub(pos[b],pos[a]),sub(pos[c],pos[a]));if(dot(n,sub(pos[a],center))<0)add([a,c,b]);else add([a,b,c])}
 for(const f of components(pos,fs)){let ids=[...new Set(f.flat())].sort((a,b)=>a-b),n=f.length,start=ids[0],end=ids.at(-1),done=false;
  // A source tube is a sequence of separately capped, interleaved ring pairs.
  // Validate both cap centres and continuity before reconstructing a surface.
  for(const sides of [6,7,8]){let stride=2+2*sides,segments=n/(4*sides);if(segments<1||!Number.isInteger(segments)||ids.length!==segments*stride||end-start+1!==ids.length)continue;
   let valid=true;for(let t=0;t<segments;t++){let k=start+t*stride;let seg=f.slice(t*4*sides,(t+1)*4*sides);if(seg.some(face=>face.some(i=>i<k||i>=k+stride))||seg.filter(face=>face.includes(k)).length!==sides||seg.filter(face=>face.includes(k+3)).length!==sides){valid=false;break}if(t&&dist(pos[k],pos[k-stride+3])>1e-6){valid=false;break}}
   if(!valid)continue;
   const centers=Array.from({length:segments+1},(_,i)=>pos[i===segments?start+(i-1)*stride+3:start+i*stride]);
   const rings=Array.from({length:segments+1},(_,i)=>{let k=i===segments?start+(i-1)*stride:start+i*stride;return Array.from({length:sides},(_,j)=>k+(i===segments?(j===0?2:3+2*j):(j===0?1:2+2*j)))});
   const short=n===192,round=n===308,count=n>=720?cfg.long:short?cfg.short:round?cfg.round:cfg.mid;let radial=n>=720?(mi===3&&cfg.greenRad?cfg.greenRad:cfg.longRad):short?cfg.shortRad:segments===1?cfg.singleRad:cfg.midRad;
   const mandatory=[];for(let i=0;i<rings.length;i++)if(rings[i].some(j=>partPins.has(j)))mandatory.push(i);
   let keep=select(centers,count,mandatory),choose=Array.from({length:Math.min(radial,sides)},(_,i)=>Math.floor(i*sides/Math.min(radial,sides)));
   const chosen=new Set(choose);for(const i of keep)rings[i].forEach((j,k)=>{if(partPins.has(j))chosen.add(k)});const rr=keep.map(i=>rings[i].filter((_,k)=>chosen.has(k)));
   let r=rr[0].length;for(let j=1;j<rr.length;j++){let prev=rr[j-1],next=rr[j],center=centers[keep[j-1]].map((x,k)=>(x+centers[keep[j]][k])/2);for(let k=0;k<r;k++){let q=(k+1)%r;face(prev[k],prev[q],next[q],center);face(prev[k],next[q],next[k],center)}}
   for(const [i,adj] of [[0,1],[rr.length-1,rr.length-2]])for(let k=1;k+1<r;k++)face(rr[i][0],rr[i][k],rr[i][k+1],centers[keep[adj]]);
   stats.push({n,kind:"tube",r,rings:keep.length});done=true;break;
  }
  if(done)continue;
  // The thin wing skins are paired top/bottom stations (two vertices per skin).
  if(mi===2&&ids.length===148&&n===292&&end-start+1===148){const stations=37,half=74,at=i=>[start+2*i,start+2*i+1,start+half+2*i,start+half+2*i+1];if(Array.from({length:stations},(_,i)=>at(i)).some(a=>Math.abs(pos[a[0]][2]-pos[a[2]][2])>1e-6||Math.abs(pos[a[1]][2]-pos[a[3]][2])>1e-6))throw Error("unexpected wing stations");
   const centers=Array.from({length:stations},(_,i)=>pos[at(i)[1]]),mandatory=[];for(let i=0;i<stations;i++)if(at(i).some(j=>partPins.has(j)))mandatory.push(i);const keep=select(centers,cfg.wing,mandatory);for(let i=1;i<keep.length;i++){let a=at(keep[i-1]),b=at(keep[i]),center=[0,1,2].map(k=>a.concat(b).reduce((s,j)=>s+pos[j][k],0)/8);for(const [u,v] of [[0,1],[1,3],[3,2],[2,0]]){face(a[u],a[v],b[v],center);face(a[u],b[v],b[u],center)}}for(const [i,j] of [[0,1],[keep.length-1,keep.length-2]]){let a=at(keep[i]),b=at(keep[j]),center=[0,1,2].map(k=>b.reduce((s,x)=>s+pos[x][k],0)/4);face(a[0],a[1],a[3],center);face(a[0],a[3],a[2],center)}stats.push({n,kind:"wing",rings:keep.length});continue}
  // Preserve the original compact body/trim rather than approximate it with boxes.
  for(const a of f)add(a);stats.push({n,kind:"keep"});
 }
 let used=new Set(out.flat());for(const i of partPins){if(!used.has(i)){let f=fs.find(f=>f.includes(i)&&Math.hypot(...cross(sub(pos[f[1]],pos[f[0]]),sub(pos[f[2]],pos[f[0]])))>1e-10);if(f){add(f);used=new Set(out.flat())}}}
 for(let k=0;k<3;k++)for(const sign of [1,-1])if(Math.max(...[...used].map(i=>sign*pos[i][k]))!==Math.max(...pos.map(p=>sign*p[k])))throw Error("part extrema lost");
 return {...p,idx:out.flat(),stats}});
 if(parts.flatMap(p=>p.stats).filter(s=>s.kind==="tube").length<100)throw Error("unexpected sweep topology");
 return {...ship,parts,triangles:parts.reduce((a,p)=>a+p.idx.length/3,0)};
}
function encodeMik(raw,lod){
 const dv=new DataView(raw.buffer,raw.byteOffset,raw.byteLength),jl=dv.getUint32(12,true);let js="";for(let i=20;i<20+jl;i+=4096)js+=String.fromCharCode(...raw.subarray(i,Math.min(i+4096,20+jl)));const s=JSON.parse(js);
 if(s.meshes.length!==lod.parts.length||s.nodes.some((n,i)=>n.mesh!==i)||s.meshes.some(m=>m.primitives.length!==1))throw Error("unexpected source layout");
 const accessors=[],bufferViews=[],chunks=[];let offset=0;
 function write(rows,type,component,target,normalized=false){const n=rows[0].length,size=component===5121?1:component===5123?2:4,pad=(4-offset%4)%4;if(pad){chunks.push(new Uint8Array(pad));offset+=pad}
  const data=new Uint8Array(rows.length*n*size),v=new DataView(data.buffer);
  rows.forEach((row,i)=>row.forEach((x,k)=>{const o=(i*n+k)*size;if(component===5126)v.setFloat32(o,x,true);else if(component===5123)v.setUint16(o,x,true);else v.setUint8(o,x)}));
  const a={bufferView:bufferViews.length,componentType:component,count:rows.length,type};if(normalized)a.normalized=true;if(type==="VEC3"){a.min=[0,1,2].map(k=>Math.min(...rows.map(p=>p[k])));a.max=[0,1,2].map(k=>Math.max(...rows.map(p=>p[k])))}
  bufferViews.push({buffer:0,byteOffset:offset,byteLength:data.length,target});chunks.push(data);offset+=data.length;accessors.push(a);return accessors.length-1}
 const meshes=s.meshes.map((m,i)=>{const p=lod.parts[i],used=[...new Set(p.idx)],map=new Map(used.map((x,j)=>[x,j])),pr=m.primitives[0];return {name:m.name,primitives:[{attributes:{POSITION:write(used.map(i=>p.pos[i]),"VEC3",5126,34962),COLOR_0:write(used.map(i=>p.col[i]),"VEC4",5121,34962,true)},indices:write(p.idx.map(i=>[map.get(i)]),"SCALAR",5123,34963),...(pr.material!==undefined?{material:pr.material}:{}),mode:4}]}});
 const bl=(offset+3)&~3,output={asset:{version:"2.0",generator:"BCM Mik source sweep LOD"},scene:s.scene??0,scenes:s.scenes,nodes:s.nodes,meshes,...(s.materials?{materials:s.materials}:{}),accessors,bufferViews,buffers:[{byteLength:bl}]};
 const jb=Uint8Array.from(JSON.stringify(output),c=>{const n=c.charCodeAt(0);if(n>127)throw Error("non-ASCII model");return n}),jp=(jb.length+3)&~3,bytes=new Uint8Array(28+jp+bl),d=new DataView(bytes.buffer);
 d.setUint32(0,0x46546c67,true);d.setUint32(4,2,true);d.setUint32(8,bytes.length,true);d.setUint32(12,jp,true);d.setUint32(16,0x4e4f534a,true);bytes.fill(32,20,20+jp);bytes.set(jb,20);d.setUint32(20+jp,bl,true);d.setUint32(24+jp,0x004e4942,true);let cursor=28+jp;for(const c of chunks){bytes.set(c,cursor);cursor+=c.length}
 if(lod.triangles>3000||bytes.length>150000)throw Error("Mik candidate exceeds existing LOD budget");return bytes;
}
// Restore authored source triangles where the simplified hull loses eroded
// interior coverage in the parked-hull perspective fixture. Sample subpixel
// phases and a narrow scale range, not just one screenshot pixel centre.
export function repairMikCoverage(original,lod){
 const W=640,H=480,sub=(a,b)=>a.map((v,i)=>v-b[i]),dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],unit=a=>a.map(v=>v/Math.hypot(...a));
 const center=original.min.map((v,i)=>(v+original.max[i])/2),scale=12/Math.max(original.max[0]-original.min[0],original.max[2]-original.min[2]);
 const parts=lod.parts.map(p=>({...p,idx:p.idx.slice()})),seen=parts.map(p=>new Set(Array.from({length:p.idx.length/3},(_,i)=>p.idx.slice(3*i,3*i+3).sort((a,b)=>a-b).join(":"))));
 const holes=[],options=new Map();
 function raster(a,b,c,emit){
  const den=(b[1]-c[1])*(a[0]-c[0])+(c[0]-b[0])*(a[1]-c[1]);if(den>=-1e-10)return;
  for(let y=Math.max(0,Math.floor(Math.min(a[1],b[1],c[1])));y<=Math.min(H-1,Math.ceil(Math.max(a[1],b[1],c[1])));y++)
   for(let x=Math.max(0,Math.floor(Math.min(a[0],b[0],c[0])));x<=Math.min(W-1,Math.ceil(Math.max(a[0],b[0],c[0])));x++){
    const p=((b[1]-c[1])*(x+.5-c[0])+(c[0]-b[0])*(y+.5-c[1]))/den,q=((c[1]-a[1])*(x+.5-c[0])+(a[0]-c[0])*(y+.5-c[1]))/den;
    if(Math.min(p,q,1-p-q)>=-1e-7)emit(y*W+x);
   }
 }
 for(const dir of [[-1,.6,-1],[1,.35,-1],[-.12,1,-.1]])for(const factorScale of [.98,1,1.02])for(const dx of [-.25,0,.25])for(const dy of [-.25,0,.25]){
  const f=unit(dir),r=unit(cross([0,1,0],f)),u=cross(f,r);
  const pp=original.parts.map(p=>p.pos.map(v=>{const q=sub(v,center).map(x=>x*scale*factorScale),factor=240/Math.tan(21*Math.PI/180)/(165-dot(q,f));return [320+dx+dot(q,r)*factor,240+dy-dot(q,u)*factor]}));
  function visit(ship,emit){ship.parts.forEach((p,mi)=>{for(let k=0;k<p.idx.length;k+=3){const ids=p.idx.slice(k,k+3);raster(...ids.map(i=>pp[mi][i]),i=>emit(i,mi,ids))}})}
  const a=new Uint8Array(W*H),b=new Uint8Array(W*H);visit(original,i=>a[i]=1);visit(lod,i=>b[i]=1);
  const missing=new Map();
  for(let i=0;i<a.length;i++){if(!a[i]||b[i])continue;const x=i%W,y=Math.floor(i/W);if(x<2||x>=W-2||y<2||y>=H-2)continue;let solid=true;for(let v=-2;v<=2;v++)for(let w=-2;w<=2;w++)if(!a[i+v*W+w])solid=false;if(solid){missing.set(i,holes.length);holes.push({dir,factorScale,dx,dy,x,y})}}
  if(!missing.size)continue;
  visit(original,(i,mi,ids)=>{if(!missing.has(i))return;const key=ids.slice().sort((a,b)=>a-b).join(":");if(seen[mi].has(key))return;const p=original.parts[mi].pos;if(Math.hypot(...cross(sub(p[ids[1]],p[ids[0]]),sub(p[ids[2]],p[ids[0]])))<=1e-10)return;const id=mi+"/"+key;if(!options.has(id))options.set(id,{mi,ids,coverage:new Set()});options.get(id).coverage.add(missing.get(i))});
 }
 const remaining=new Set(holes.map((_,i)=>i)),added=[];
 while(remaining.size){let best=null,score=0;for(const row of options.values()){const n=[...row.coverage].filter(i=>remaining.has(i)).length;if(n>score){best=row;score=n}}if(!best)throw Error("unrepairable source coverage");if(lod.triangles+added.length>=3000)throw Error("coverage repair exceeds LOD budget");parts[best.mi].idx.push(...best.ids);added.push({part:best.mi,indices:best.ids});for(const i of best.coverage)remaining.delete(i)}
 return {lod:{...lod,parts,triangles:lod.triangles+added.length},holes,added};
}

export const MIK_SWEEP_CONFIG=Object.freeze({"long":8,"short":3,"round":4,"mid":3,"longRad":4,"greenRad":6,"shortRad":3,"midRad":3,"singleRad":3,"wing":8});
export function buildMikSweep(raw){
 const original=decodeShip(raw),base=simplifyMik(original,MIK_SWEEP_CONFIG),repair=repairMikCoverage(original,base),lod=repair.lod,bytes=encodeMik(raw,lod);
 const verify=repairMikCoverage(original,lod);if(verify.holes.length)throw Error("Mik perspective coverage remains incomplete");
 const metrics=review(original,decodeShip(bytes)).metrics;
 if(!metrics.every(m=>m.distance.iou>=.95&&m.distance.interiorMissing<=.01&&m.distance.meanRGBError<=16))throw Error("Mik CPU reference gate failed");
 return {bytes,metrics,triangles:lod.triangles,parts:lod.parts.map(p=>({triangles:p.idx.length/3,components:p.stats})),coverage:{samples:81,missingBefore:repair.holes.length,missingAfter:verify.holes.length,restored:repair.added}};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const root=new URL("../../",import.meta.url);
 const input=readFileSync(new URL("mini-sim/assets/mesh/ships/small/mik/mik_emerald_off.glb",root));
 const r=buildMikSweep(input);
 writeFileSync(new URL("mini-sim/assets/mesh/ships/lod/mik_emerald_off_sweep_candidate.glb",root),r.bytes);
 console.log(JSON.stringify({triangles:r.triangles,bytes:r.bytes.length,metrics:r.metrics},null,2));
}
