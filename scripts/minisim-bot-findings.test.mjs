import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {verify,findings} from "./minisim-bot-findings.mjs";
const sha="d41584a507cd5337619c37173965c769b102e91f";
const registry=JSON.parse(readFileSync(new URL("../mini-sim/BOT_FINDINGS.json",import.meta.url),"utf8"));
const journal=readFileSync(new URL("../mini-sim/JOURNAL_BUGS.md",import.meta.url),"utf8");
// Actual run 48416295611, job 148705192442: not invented benchmark data.
const observed={checks:[{method:"tap",warningMs:34831,reached:{seed:3041674257,at:13}},{method:"A",warningMs:33054,reached:{seed:3041674257,at:13}},{method:"Start",warningMs:32637,reached:{seed:3041674257,at:13}}],errors:[]};
test("PROCESS-A2: measured SupaFlex latency finding must have a real BUG disposition",()=>{
 const r=verify("restart",observed,sha,registry,journal);
 assert.equal(r.findings.length,1);
 assert.equal(r.findings[0].id,"SUPAFLEX-WARNING-LATENCY");
 assert.deepEqual(r.missing,[],"real browser measured >20 s; finding has no BUG/RED disposition");
 assert.deepEqual(r.invalid,[]);
 assert.equal(r.pass,true);
});
test("PROCESS-A2: unknown lab error stays red, false BUG link stays red",()=>{
 const report={pageErrors:["Pearce: missing actual resource"],consoleErrors:[]};
 const r=verify("planet-lab",report,sha,{},"");
 assert.equal(r.pass,false);assert.equal(r.missing.length,1);
 const d={[r.missing[0]]:{bug:"BUG-999",issue:999,repro:"replay"}};
 const bad=verify("planet-lab",report,sha,d,journal);
 assert.equal(bad.pass,false);assert.deepEqual(bad.invalid,r.missing);
});
test("PROCESS-A2: solver cap is diagnostic, not a proved defect",()=>{
 const report=Array.from({length:25},(_,k)=>({seed:1,k:k+1,profile:"medium",won:k<20,unknownEnds:k===1?1:0,silentDeadEnds:0}));
 const r=findings("critic",report);
 assert.deepEqual(r.findings,[]);assert.equal(r.diagnostics[0].actual,1);
 assert.throws(()=>findings("critic",report.slice(1)),/missing rooms/);
});
