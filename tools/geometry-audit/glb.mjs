// Read-only static GLB duplicate surface audit. No mesh modification.
// Quantized identical triangles (including reversed winding), after scene-node
// transforms; NOT a complete coplanar intersection or animated hull detector.
import {readFileSync,readdirSync,statSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";
export function auditGLB(bytes,epsilon=0.0001){
  if(!Number.isFinite(epsilon)||epsilon<=0)throw Error("invalid epsilon");
  const d=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  if(d.getUint32(0,true)!==0x46546c67||d.getUint32(4,true)!==2)throw Error("expected GLB v2");
  const jsonLen=d.getUint32(12,true), jb=bytes.subarray(20,20+jsonLen);
  const json=JSON.parse(typeof TextDecoder!=="undefined"?new TextDecoder().decode(jb):decodeURIComponent(Array.from(jb,v=>"%"+v.toString(16).padStart(2,"0")).join("")));
  const bin=20+jsonLen+8;
  const result={triangles:0,duplicates:0,findings:[],skipped:[]};
  const identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
  function multiply(a,b){return Array.from({length:16},(_,i)=>{const r=i%4,c=i>>2;return a[r]*b[c*4]+a[r+4]*b[c*4+1]+a[r+8]*b[c*4+2]+a[r+12]*b[c*4+3]})}
  function local(n){if(n.matrix)return n.matrix;const [x,y,z,w]=n.rotation??[0,0,0,1], [sx,sy,sz]=n.scale??[1,1,1], [tx,ty,tz]=n.translation??[0,0,0];return [(1-2*y*y-2*z*z)*sx,(2*x*y+2*z*w)*sx,(2*x*z-2*y*w)*sx,0,(2*x*y-2*z*w)*sy,(1-2*x*x-2*z*z)*sy,(2*y*z+2*x*w)*sy,0,(2*x*z+2*y*w)*sz,(2*y*z-2*x*w)*sz,(1-2*x*x-2*y*y)*sz,0,tx,ty,tz,1]}
  function reader(i,position){const a=json.accessors?.[i],v=json.bufferViews?.[a?.bufferView];if(!a||!v||a.sparse||v.buffer!==0||v.extensions?.EXT_meshopt_compression)throw Error("unsupported accessor "+i);
    const type=a.componentType;const size={5121:1,5123:2,5125:4,5126:4}[type];
    if(!size||(position?(type!==5126||a.type!=="VEC3"):(![5121,5123,5125].includes(type)||a.type!=="SCALAR")))throw Error("unsupported component "+i);
    const start=bin+(v.byteOffset??0)+(a.byteOffset??0),stride=v.byteStride??size*(position?3:1);
    return {count:a.count,get:(n)=>{if(n<0||n>=a.count)throw Error("index out of range");let p=start+n*stride;if(position)return [d.getFloat32(p,true),d.getFloat32(p+4,true),d.getFloat32(p+8,true)];return type===5121?d.getUint8(p):type===5123?d.getUint16(p,true):d.getUint32(p,true)}};
  }
  const seen=new Map();
  function visit(i,parent,ancestors){if(ancestors.has(i))throw Error("node cycle");const n=json.nodes?.[i];if(!n)return;const m=multiply(parent,local(n)),next=new Set(ancestors);next.add(i);
    if(n.mesh!==undefined){const mesh=json.meshes[n.mesh];for(let pi=0;pi<mesh.primitives.length;pi++){const p=mesh.primitives[pi];const id={node:n.name??i,mesh:mesh.name??n.mesh,primitive:pi,material:json.materials?.[p.material]?.name??p.material??null};
      if(n.skin!==undefined||p.targets?.length||n.extensions?.EXT_mesh_gpu_instancing||p.extensions?.KHR_draco_mesh_compression||(p.mode??4)!==4){result.skipped.push({...id,reason:"animated/deformed/compressed/non-triangle primitive"});continue}
      try{const pos=reader(p.attributes.POSITION,true),idx=p.indices===undefined?null:reader(p.indices,false),count=idx?.count??pos.count;
        const world=k=>{const [x,y,z]=pos.get(k);return [m[0]*x+m[4]*y+m[8]*z+m[12],m[1]*x+m[5]*y+m[9]*z+m[13],m[2]*x+m[6]*y+m[10]*z+m[14]]};
        for(let k=0;k+2<count;k+=3){const v=[0,1,2].map(o=>world(idx?idx.get(k+o):k+o));if(v.flat().some(x=>!Number.isFinite(x)))continue;const keys=v.map(p=>p.map(x=>Math.round(x/epsilon)).join(",")).sort();if(new Set(keys).size!==3)continue;result.triangles++;const key=keys.join("|"),where={...id,triangle:k/3};const before=seen.get(key);if(before){result.duplicates++;if(result.findings.length<100)result.findings.push({first:before,second:where,center:v[0].map((_,j)=>(v[0][j]+v[1][j]+v[2][j])/3)});}else seen.set(key,where);}
      }catch(e){result.skipped.push({...id,reason:String(e.message??e)})}
    }}
    for(const child of n.children??[])visit(child,m,next);
  }
  const scene=json.scenes?.[json.scene??0];if(!scene)throw Error("no active scene");
  for(const i of scene.nodes??[])visit(i,identity,new Set());
  return result;
}
function files(path){return statSync(path).isDirectory()?readdirSync(path).sort().flatMap(n=>files(join(path,n))):/\.glb$/i.test(path)?[path]:[]}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  const paths=process.argv.slice(2);
  if(!paths.length){console.error("Usage: node tools/geometry-audit/glb.mjs <GLB or directory> ...");process.exitCode=2;}
  else for(const path of [...new Set(paths.flatMap(files))]){
    try{console.log(JSON.stringify({path,...auditGLB(readFileSync(path))}));}
    catch(error){console.log(JSON.stringify({path,error:String(error.message??error)}));process.exitCode=1;}
  }
}
