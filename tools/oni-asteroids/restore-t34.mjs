// T34 is an independently authored kit, distributed in an exact source ZIP.
// Restore its three shipped GLBs; never silently exempt them from rebuild QA.
import {inflateRawSync} from "node:zlib";
import {createHash} from "node:crypto";
const PREFIX="mini-sim/assets/mesh/oni_asteroids/";
const EXPECTED=new Map([
 ["crystal_crab_blue.glb",{size:46444,crc:0x64659ac3}],
 ["crystal_crab_teal.glb",{size:49324,crc:0x0e433809}],
 ["crystal_crab_violet.glb",{size:49704,crc:0xb492010b}]
]);
export function crc32(bytes){let c=0xffffffff;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}return (c^0xffffffff)>>>0}
export function restoreT34(zip){
 const end=zip.length-22;
 if(end<0||zip.readUInt32LE(end)!==0x06054b50||zip.readUInt16LE(end+20)!==0||zip.readUInt16LE(end+4)!==0||zip.readUInt16LE(end+6)!==0)throw Error("unexpected T34 ZIP layout");
 const count=zip.readUInt16LE(end+10),start=zip.readUInt32LE(end+16),size=zip.readUInt32LE(end+12);
 if(start+size!==end||zip.readUInt16LE(end+8)!==count)throw Error("invalid T34 ZIP central directory");
 const found=new Map();let at=start;
 for(let i=0;i<count;i++){
  if(at+46>end||zip.readUInt32LE(at)!==0x02014b50)throw Error("bad ZIP entry");
  const n=zip.readUInt16LE(at+28),x=zip.readUInt16LE(at+30),c=zip.readUInt16LE(at+32),next=at+46+n+x+c;
  if(next>end)throw Error("truncated ZIP directory");
  const name=zip.toString("utf8",at+46,at+46+n),file=name.slice(PREFIX.length);
  if(name.startsWith(PREFIX)&&name.endsWith(".glb")){
   const expected=EXPECTED.get(file),length=zip.readUInt32LE(at+24),crc=zip.readUInt32LE(at+16),compressed=zip.readUInt32LE(at+20),local=zip.readUInt32LE(at+42);
   if(!expected||found.has(file)||length!==expected.size||crc!==expected.crc||zip.readUInt16LE(at+10)!==8||(zip.readUInt16LE(at+8)&1))throw Error("unexpected T34 entry "+name);
   if(local+30>start||zip.readUInt32LE(local)!==0x04034b50||zip.readUInt16LE(local+8)!==8)throw Error("bad local ZIP entry");
   const localName=zip.readUInt16LE(local+26),localExtra=zip.readUInt16LE(local+28),begin=local+30+localName+localExtra;
   if(begin+compressed>start||zip.toString("utf8",local+30,local+30+localName)!==name)throw Error("bad local ZIP bounds");
   const bytes=inflateRawSync(zip.subarray(begin,begin+compressed),{maxOutputLength:length});
   if(bytes.length!==length||crc32(bytes)!==crc||bytes.readUInt32LE(0)!==0x46546c67||bytes.readUInt32LE(4)!==2||bytes.readUInt32LE(8)!==length)throw Error("corrupt T34 GLB "+name);
   const gltf=JSON.parse(bytes.toString("utf8",20,20+bytes.readUInt32LE(12)));
   const triangles=gltf.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+gltf.accessors[p.indices??p.attributes.POSITION].count/3,0);
   if(triangles<1||triangles>800)throw Error("T34 triangle budget");
   found.set(file,{file,bytes,triangles,sha256:createHash("sha256").update(bytes).digest("hex")});
  }
  at=next;
 }
 if(at!==end||found.size!==EXPECTED.size)throw Error("incomplete T34 kit");
 return [...found.values()].sort((a,b)=>a.file.localeCompare(b.file));
}
