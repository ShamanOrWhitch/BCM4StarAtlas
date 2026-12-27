// node scripts/scene-compare.mjs [previous-ref] [current-ref]
// Two committed builds, same driver, no branch switch or changes to the working tree.
import {execFileSync, spawnSync} from "node:child_process";
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {compare} from "./scene-metrics.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const git=(...args)=>execFileSync("git",args,{cwd:root,encoding:"utf8"}).trim();
const revision=ref=>git("rev-parse","--verify","--end-of-options",ref+"^{commit}");
const current=revision(process.argv[3]||"HEAD");
const version=sha=>git("show",sha+":mini-sim/bcm-mini-sim.php").match(/Version:\s*([\d.]+)/)[1];
const previous=process.argv[2]?revision(process.argv[2]):git("rev-list","-n","30",current,"--","mini-sim/bcm-mini-sim.php")
  .split("\n").find(sha=>version(sha)!==version(current));
if(!previous || previous===current)throw Error("Need two revisions. Fetch history or pass a previous commit.");
const dir=resolve(root,".qa-artifacts/scene-comparison");
mkdirSync(dir,{recursive:true});
rmSync(resolve(dir,"comparison.json"),{force:true});
const probe=resolve(root,"scripts/scene-profile-probe.mjs");
const fixture="scripts/minisim-standalone-qa.mjs";
function run(sha) {
  const build=mkdtempSync(resolve(tmpdir(),"scene-build-"));
  const out=resolve(dir,sha);
  try {
    // Export only tracked runtime files into a disposable fixture.
    const env={...process.env,GIT_INDEX_FILE:resolve(build,"snapshot.index")};
    execFileSync("git",["read-tree",sha],{cwd:root,env});
    const files=execFileSync("git",["ls-files","-z","mini-sim","tools/minisim-qa/standalone-shell.html",fixture],{cwd:root,env});
    execFileSync("git",["checkout-index","--prefix="+build+"/","-z","--stdin"],{cwd:root,env,input:files});
    console.log("Profiling",version(sha),sha);
    rmSync(resolve(out,"frames.json"),{force:true});
    const child=spawnSync(process.execPath,[fixture],{cwd:build,stdio:"inherit",
      env:{...process.env,MINISIM_QA_CHILD:probe,SCENE_SHA:sha,SCENE_OUT:out}});
    if(child.error)throw child.error;
    const report=JSON.parse(readFileSync(resolve(out,"frames.json"),"utf8"));
    if(report.sha!==sha)throw Error("mismatched snapshot");
    if(child.status!==0||report.errors.length)process.exitCode=1;
    return report;
  } finally {rmSync(build,{recursive:true,force:true});}
}
const a=run(previous), b=run(current), rows=compare(a,b);
const round=n=>Number(n.toFixed(2));
// Preserve the checkpoint order in JSON. Show the slowest current scenes first in the CLI.
const table=[...rows].sort((a,b)=>(b.timing?.after.medianMs ?? Infinity) -
  (a.timing?.after.medianMs ?? Infinity)).map(({scene,after,delta,timing})=>{
  if(!delta){process.exitCode=1;return {scene,error:"missing sample"};}
  return {scene,medianBefore:round(timing.before.medianMs),medianAfter:round(timing.after.medianMs),
    savedMs:round(timing.savedMs),rangeMs:round(timing.rangeMs),verdict:timing.verdict,...Object.fromEntries(Object.keys(after).flatMap(k=>[[k,round(after[k])],["Δ "+k,round(delta[k])]]))};
});
console.table(table);
writeFileSync(resolve(dir,"comparison.json"),JSON.stringify({previous,current,config:a.config,rows,
  errors:{previous:a.errors,current:b.errors}},null,2));
