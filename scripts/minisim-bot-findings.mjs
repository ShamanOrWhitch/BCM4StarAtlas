import {readFileSync,writeFileSync,existsSync,mkdirSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const ROOT=resolve(fileURLToPath(new URL("..",import.meta.url)));
export function testedSha(root=ROOT){
 const sha=process.env.GITHUB_SHA||execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error("tested SHA missing");
 return sha;
}
const finding=(id,scenario,expected,actual,repro)=>({id,scenario,expected,actual,repro});
function errorId(kind,field,value){return kind+"-"+field+"-"+createHash("sha256").update(JSON.stringify(value)).digest("hex").slice(0,12);}
export function findings(kind,report){
 const f=[],diagnostics=[];
 if(kind==="critic"){
  if(!Array.isArray(report)||!report.length||report.some(r=>typeof r.won!=="boolean"||!Number.isInteger(r.seed)||!Number.isInteger(r.k)))throw Error("invalid or empty critic report");
  const medium=report.filter(r=>r.profile==="medium");
  if(!medium.length)throw Error("critic missing medium profile");
  const seeds=[...new Set(medium.map(r=>r.seed))];
  if(seeds.some(seed=>medium.filter(r=>r.seed===seed).length!==25))throw Error("critic missing rooms");
  const avg=medium.filter(r=>r.won).length/seeds.length;
  if(avg<15)f.push(finding("SUPAFLEX-MEDIUM-THRESHOLD","medium critic",">=15/25",avg,"node tools/supaflex/critic.mjs --seeds "+seeds.length+" --profiles novice,medium"));
  const silent=report.filter(r=>(r.silentDeadEnds??0)>0);
  if(silent.length)f.push(finding("SUPAFLEX-SILENT-DEADLOCK","seeded rooms","0 unrecognized proved deadlocks",silent.map(r=>({seed:r.seed,room:r.k,id:r.id,count:r.silentDeadEnds,profile:r.profile})),"replay reported seed and room; scripts/supaflex-critic.test.mjs"));
  const unknown=report.reduce((s,r)=>s+(r.unknownEnds??0),0);
  if(unknown)diagnostics.push({id:"SUPAFLEX-SEARCH-UNKNOWN",actual:unknown,reason:"bounded solver did not prove win or deadlock; do not claim impossible"});
 }else if(["restart","planet-lab","crew-lab","browser-bot"].includes(kind)){
  if(!report||Array.isArray(report)||typeof report!=="object")throw Error("invalid browser report");
  for(const field of ["errors","pageErrors","consoleErrors","failed"]){
    if(report[field]!=null&&!Array.isArray(report[field]))throw Error("invalid "+field);
    for(const e of report[field]??[])f.push(finding(errorId(kind,field,e),kind+" "+field,"no unexpected errors",e,"replay report scenario; "+kind));
  }
  if(report.failure)f.push(finding(errorId(kind,"failure",report.failure),kind,"complete scenario",report.failure,"replay report failure"));
  if(report.status==="FAIL"&&!f.length)f.push(finding(kind+"-failed",kind,"PASS",report.status,"replay report"));
  if(kind==="restart"){
    if(!Array.isArray(report.checks))throw Error("restart checks missing");
    if(!report.failure&&report.checks.length!==3)throw Error("incomplete restart input report");
    for(const c of report.checks)if(!Number.isFinite(c.warningMs))throw Error("warning duration missing");
    const late=report.checks.filter(c=>c.warningMs>20000);
    if(late.length)f.push(finding("SUPAFLEX-WARNING-LATENCY","g3-26036 actual browser restart","<=20000 ms until proven warning",late.map(c=>({method:c.method,ms:c.warningMs,seed:c.reached?.seed,room:c.reached?.at})),"scripts/supaflex-deadlock-probe.mjs"));
  }
  if(kind==="browser-bot"){
    if(!report.summary||!Number.isFinite(report.summary.ownWins))throw Error("browser bot ownWins missing");
    if(report.summary.ownWins<15)f.push(finding("SUPAFLEX-BROWSER-THRESHOLD","autonomous browser bot",">=15 independent room wins",report.summary.ownWins,"tools/planet-lab/supaflex-bot.mjs --seed "+report.seed));
  }
 }else throw Error("unknown report kind "+kind);
 return {findings:[...new Map(f.map(x=>[x.id,x])).values()],diagnostics};
}
export function verify(kind,report,sha,registry,journal,readSource=()=>null){
 if(!/^[a-f0-9]{40}$/.test(sha))throw Error("tested SHA missing");
 const result=findings(kind,report),missing=[],invalid=[];
 for(const f of result.findings){
  const d=registry[f.id];
  if(!d){missing.push(f.id);continue;}
  if(d.bug){
   const section=journal.split(/(?=^## BUG-)/m).find(s=>s.startsWith("## "+d.bug+" "));
   if(!section||!section.includes("BOT-FINDING "+f.id)||!d.issue||!d.repro)invalid.push(f.id);
  }else if(d.test){
   const source=readSource(d.test);
   if(!source||!d.assertion||!source.includes(d.assertion)||!/^scripts\/[^/]+\.test\.mjs$/.test(d.test)||!d.redSha||!/^[a-f0-9]{7,40}$/.test(d.redSha))invalid.push(f.id);
  }else invalid.push(f.id);
  f.disposition=d;
 }
 return {schema:1,testedSha:sha,kind,...result,missing,invalid,pass:!missing.length&&!invalid.length};
}
export function auditReport(kind,report,path,root=ROOT){
 const registry=JSON.parse(readFileSync(resolve(root,"mini-sim/BOT_FINDINGS.json"),"utf8"));
 const journal=readFileSync(resolve(root,"mini-sim/JOURNAL_BUGS.md"),"utf8");
 const r=verify(kind,report,testedSha(root),registry,journal,p=>existsSync(resolve(root,p))?readFileSync(resolve(root,p),"utf8"):null);
 mkdirSync(dirname(path),{recursive:true});writeFileSync(path,JSON.stringify(r,null,2)+"\n");
 console.log("[BOT-FINDINGS]",JSON.stringify({kind,sha:r.testedSha,findings:r.findings.map(f=>f.id),missing:r.missing,invalid:r.invalid,diagnostics:r.diagnostics}));
 if(!r.pass)process.exitCode=1;
 return r;
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 const [kind,path]=process.argv.slice(2);
 if(!kind||!path)throw Error("usage: minisim-bot-findings.mjs KIND REPORT.json");
 auditReport(kind,JSON.parse(readFileSync(path,"utf8")),resolve(dirname(path),"findings.json"));
}
