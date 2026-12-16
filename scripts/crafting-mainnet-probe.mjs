// Exact production loader, transpiled with Node's type stripper for this read-only probe.
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { stripTypeScriptTypes } from "node:module";
const dir=mkdtempSync(join(process.cwd(),".crafting-qa-"));
try {
 for(const name of ["crafting-core","crafting-holdings","crafting.impl"]){
  const source=readFileSync("src/lib/"+name+".ts","utf8");
  const js=stripTypeScriptTypes(source).replaceAll('"./crafting-core"','"./crafting-core.mjs"').replaceAll('"./crafting-holdings"','"./crafting-holdings.mjs"');
  writeFileSync(join(dir,name+".mjs"),js);
 }
 const {loadCraftingSnapshot}=await import(pathToFileURL(join(dir,"crafting.impl.mjs")).href);
 const snap=await loadCraftingSnapshot();
 assert.equal(snap.stale,false);assert.ok(snap.slot>0);assert.ok(snap.recipes.length>0);
 assert.equal(new Set(snap.recipes.map(r=>r.address)).size,snap.recipes.length);
 const allMints=new Set();
 for(const r of snap.recipes){
  assert.equal(r.domain,snap.domain);assert.ok(r.name);
  for(const i of [...r.inputs,...r.tools,...r.outputs]){assert.match(i.amount,/^\d+$/);allMints.add(i.mint);}
  assert.match(r.feeAmount,/^\d+$/);
  if(r.feeRecipient && BigInt(r.feeAmount)>0n && snap.feeMints[r.feeRecipient]) allMints.add(snap.feeMints[r.feeRecipient]);
 }
 const missingDecimals=[...allMints].filter(m=>snap.decimals[m]===undefined);
 const missingFeeMints=snap.recipes.filter(r=>r.feeRecipient&&BigInt(r.feeAmount)>0n&&!snap.feeMints[r.feeRecipient]).map(r=>r.address);
 const report={slot:snap.slot,at:snap.at,domain:snap.domain,recipes:snap.recipes.length,mints:allMints.size,missingDecimals,missingFeeMints};
 const out=resolve("crafting-qa-output");mkdirSync(out,{recursive:true});
 writeFileSync(join(out,"starbased-recipes.json"),JSON.stringify(snap,null,2)+"\n");
 writeFileSync(join(out,"report.json"),JSON.stringify(report,null,2)+"\n");
 console.log(JSON.stringify(report,null,2));
 assert.deepEqual(missingDecimals,[],"Missing mint decimals; snapshot retained for diagnosis");
 assert.deepEqual(missingFeeMints,[],"Missing fee mint; snapshot retained for diagnosis");
} finally {rmSync(dir,{recursive:true,force:true});}
