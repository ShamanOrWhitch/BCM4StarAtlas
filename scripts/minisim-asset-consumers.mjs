// Asset inventory gate. No directory-wide exemption: a new file must be
// referenced by a runtime literal or explicitly registered by exact path.
// Literal matches are static evidence, not proof that a player saw a model.
import {readdirSync,readFileSync,existsSync} from "node:fs";
import {resolve,relative,basename} from "node:path";
import {fileURLToPath} from "node:url";
const ROOTS=["mini-sim/first-planet/public","mini-sim/first-planet/mesh/library","mini-sim/assets"];
const IMAGE=/\.(glb|png|jpe?g|webp|ktx2|avif|gif|svg|bmp|dds|tga)$/i;
const SOURCE=/\.(js|mjs|ts|tsx|php|css|html)$/i;
const slash=p=>p.replaceAll("\\","/");
function walk(root,dir,accept){
  if(!existsSync(resolve(root,dir)))return [];
  const result=[];
  for(const e of readdirSync(resolve(root,dir),{withFileTypes:true})){
    const p=dir+"/"+e.name;
    if(e.isDirectory()){
      if(!["node_modules","wp-dist",".git","vendor"].includes(e.name))result.push(...walk(root,p,accept));
    }else if(e.isFile()&&accept(p))result.push(p);
  }
  return result;
}
export function inventory(root){return ROOTS.flatMap(p=>walk(root,p,x=>IMAGE.test(x))).sort();}
function sourceFiles(root){
  return [...new Set([
    ...walk(root,"mini-sim/first-planet/src",p=>SOURCE.test(p)&&!(/\.test\.|\.spec\./.test(p))),
    ...walk(root,"mini-sim/assets/js",p=>SOURCE.test(p)&&!(/\.test\.|\.spec\./.test(p))),
    ...walk(root,"mini-sim/assets/mesh",p=>SOURCE.test(p)&&!(/\.test\.|\.spec\./.test(p))),
    ...walk(root,"mini-sim/tower/assets/js",p=>SOURCE.test(p)),
    ...["mini-sim/bcm-mini-sim.php","mini-sim/tower/bcm-tower.php","mini-sim/assets/loader.js","mini-sim/first-planet/index.html"].filter(p=>existsSync(resolve(root,p)))
  ])];
}
function literals(s){
  // Ignore comment-only lines; quoted strings in block comments do not
  // count. Exact references in executable files only, never markdown/test.
  s=s.replace(/\/\*[\s\S]*?\*\//g,"").replace(/^\s*\/\/.*$/gm,"");
  const out=new Set();
  for(const m of s.matchAll(/(["'`])([^\r\n]*?)\1/g)){
    const v=m[2].replace(/\?.*$/,"");
    if(!IMAGE.test(v)||v.includes("${")||v.includes("://"))continue;
    try{out.add(slash(decodeURIComponent(v)).replace(/^\/+|^\.\//g,""));}catch{}
  }
  return out;
}
export function inspect(root,manifest){
  const files=inventory(root),actual=new Set(files),names=new Map(),suffixes=new Map();
  for(const p of files){
    const name=basename(p);names.set(name,names.has(name)?null:p);
    const a=p.split("/");
    for(let i=0;i<a.length-1;i++){const suffix=a.slice(i).join("/");const list=suffixes.get(suffix)||[];list.push(p);suffixes.set(suffix,list);}
  }
  const sources=new Map(sourceFiles(root).map(p=>[p,readFileSync(resolve(root,p),"utf8")]));
  const direct=new Map();
  for(const [source,body] of sources)for(const lit of literals(body)){
    const unique=names.get(lit);
    const list=suffixes.get(lit)||(unique?[unique]:[]);
    if(list.length===1&&!direct.has(list[0]))direct.set(list[0],source);
  }
  const errors=[],registered=new Map();
  const groupIds=new Set();
  if(manifest.schema!==1)errors.push("manifest schema must be 1");
  for(const group of manifest.groups??[]){
    if(!group.id||!group.reason||!["stock","consumer","reference"].includes(group.status)||!Array.isArray(group.files)||!group.files.length){errors.push("invalid group "+group.id);continue;}
    if(groupIds.has(group.id))errors.push("duplicate group id: "+group.id);
    groupIds.add(group.id);
    if(group.status==="consumer"){
      const c=group.consumer;
      if(!c||!sources.has(c.source)||!Array.isArray(c.anchors)||!c.anchors.length||c.anchors.some(a=>!a||!sources.get(c.source).includes(a))){
        errors.push("consumer evidence missing: "+group.id);
      }
    }
    if(group.status==="reference"){
      const ref=group.reference;
      if(!ref||ref.kind!=="authoring-preview"||typeof ref.source!=="string"||
        !ref.source.startsWith("mini-sim/")||ref.source.includes("..")||
        !/\/README\.(?:txt|md)$/i.test(ref.source)||!existsSync(resolve(root,ref.source))||
        !Array.isArray(ref.anchors)||!ref.anchors.length||
        ref.anchors.some(a=>typeof a!=="string"||!a||!readFileSync(resolve(root,ref.source),"utf8").includes(a))){
        errors.push("reference evidence missing: "+group.id);
      }else{
        const prefix=ref.source.slice(0,ref.source.lastIndexOf("/")+1);
        for(const p of group.files){
          if(typeof p!=="string"||!p.startsWith(prefix)||!/(?:_depth\.png|\/preview\.jpg)$/i.test(p))
            errors.push("invalid authoring preview: "+p);
          if(direct.has(p))errors.push("reference has runtime literal; reclassify: "+p);
        }
      }
    }
    for(const p of group.files){
      if(typeof p!=="string"||p.includes("*")||p.includes("..")){errors.push("invalid exact path: "+p);continue;}
      if(!actual.has(p)){errors.push("stale/nonexistent asset: "+p);continue;}
      if(registered.has(p))errors.push("duplicate asset: "+p);
      registered.set(p,group);
    }
  }
  // A byte-identical authoring alias stays stock, never masquerades as
  // a second runtime consumer. Enforce the equality on every inventory run.
  const aliases=new Map();
  for(const row of manifest.aliases??[]){
    const p=row?.path,q=row?.canonical;
    if(!actual.has(p)||!actual.has(q)||p===q||aliases.has(p)||registered.get(p)?.status!=="stock"||registered.get(q)?.status!=="consumer"){
      errors.push("invalid stock alias: "+p);continue;
    }
    if(!readFileSync(resolve(root,p)).equals(readFileSync(resolve(root,q)))){
      errors.push("stock alias bytes changed: "+p);continue;
    }
    aliases.set(p,q);
  }
  const unresolved=files.filter(p=>!direct.has(p)&&!registered.has(p));
  const rows=files.map(p=>{const group=registered.get(p);return {path:p,status:direct.has(p)?"literal":group?.status??"unregistered",source:direct.get(p)??group?.consumer?.source??null,task:group?.id??null,aliasOf:aliases.get(p)??null};});
  return {files:rows,unresolved,errors,counts:Object.fromEntries(["literal","consumer","reference","stock","unregistered"].map(k=>[k,rows.filter(r=>r.status===k).length]))};
}
export function readManifest(root){return JSON.parse(readFileSync(resolve(root,"mini-sim/ASSET_CONSUMERS.json"),"utf8"));}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const root=resolve(fileURLToPath(new URL("..",import.meta.url))),r=inspect(root,readManifest(root));
 console.log("[ASSET-GATE]",JSON.stringify(r.counts));
 for(const e of [...r.errors,...r.unresolved.map(p=>"unregistered asset: "+p)])console.error(e);
 if(r.errors.length||r.unresolved.length)process.exitCode=1;
}
