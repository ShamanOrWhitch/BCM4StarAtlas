import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const src = readFileSync(new URL("../src/lib/crafting-core.ts", import.meta.url), "utf8");
const { readRecipe, discriminator, gameCraftingDomain, displayAmount } = await import("data:text/javascript;base64," + Buffer.from(stripTypeScriptTypes(src)).toString("base64"));
const enc = b => b.toString("hex");
const domain = "01".repeat(32);
function row() {
  const b = Buffer.alloc(223 + 4*40);
  discriminator("Recipe").copy(b); b.fill(1,9,41); b.fill(2,41,73);
  b.writeBigInt64LE(60n,105); b.writeBigInt64LE(5n,113);
  b.write("Fixture",121); b[153]=2; b.writeBigUInt64LE(12345678901234567890n,154);
  b.fill(3,162,194); b[218]=1; b[219]=1; b[220]=2; b.writeUInt16LE(4,221);
  for (let i=0;i<4;i++){ b.writeBigUInt64LE(i===0?18446744073709551615n:BigInt(i+1),223+i*40); b.fill(i+4,231+i*40,263+i*40); }
  return b;
}
test("exact quantities, tool and multiple output separation",()=>{
  const r=readRecipe("r",row(),domain,enc);
  assert.equal(r.inputs[0].amount,"18446744073709551615");
  assert.equal(r.inputs[0].mint,"04".repeat(32)); assert.equal(r.tools[0].amount,"2");
  assert.deepEqual(r.outputs.map(x=>x.amount),["3","4"]);
  assert.equal(r.feeAmount,"12345678901234567890"); assert.equal(r.duration,"60");
});
test("reject broken layout and ignore wrong domain or inactive",()=>{
  const b=row(); assert.throws(()=>readRecipe("r",b.subarray(0,-1),domain,enc));
  assert.equal(readRecipe("r",b,"00".repeat(32),enc),null);
  b[153]=1; assert.equal(readRecipe("r",b,domain,enc),null);
  b[153]=2; b[218]=2; assert.throws(()=>readRecipe("r",b,domain,enc));
});
test("domain extraction and exact display",()=>{
  const b=Buffer.alloc(535); discriminator("Game").copy(b); b.fill(1,503,535);
  assert.equal(gameCraftingDomain(b,enc),domain);
  assert.equal(displayAmount("18446744073709551615",8),"184467440737.09551615");
  assert.equal(displayAmount("1000",3),"1"); assert.equal(displayAmount("0",undefined),"0 (raw)");
});

const holdingsSrc=readFileSync(new URL("../src/lib/crafting-holdings.ts",import.meta.url),"utf8");
const {accumulateHoldings,craftNeeds}=await import("data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(holdingsSrc)).toString("base64"));
test("raw balances sum exactly across token accounts; duplicate material/tool/fee requirements aggregate",()=>{
 const mint="A".repeat(32);
 assert.equal(accumulateHoldings([{mint,amount:"18446744073709551615"},{mint,amount:"2"}])[mint],"18446744073709551617");
 const r={inputs:[{mint,amount:"4"}],tools:[{mint,amount:"2"}],feeRecipient:"fee",feeAmount:"3"};
 const s={feeMints:{fee:mint}};
 assert.deepEqual(craftNeeds(r,s,{amounts:{[mint]:"8"}}).rows,[{mint,required:"9",owned:"8",deficit:"1"}]);
 assert.equal(craftNeeds(r,s,{amounts:{[mint]:"9"}}).ready,true);
 assert.equal(craftNeeds(r,s,null).ready,null);
 assert.equal(craftNeeds(r,{feeMints:{}},{amounts:{[mint]:"9"}}).ready,null);
 assert.throws(()=>accumulateHoldings([{mint,amount:"1.5"}]));
});

const {completeCraftSnapshot}=await import("data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(src)).toString("base64"));
test("disk snapshot requires exact complete mint metadata and unique recipes",()=>{
 const mint="A".repeat(32), domain="B".repeat(32), addr="C".repeat(32);
 const recipe={address:addr,domain,category:"D".repeat(32),name:"fixture",duration:"5",minDuration:"1",feeAmount:"5",feeRecipient:"E".repeat(32),usageCount:"0",usageLimit:"100",inputs:[{mint,amount:"3"}],tools:[],outputs:[]};
 const snap={at:1,slot:1,domain,stale:false,recipes:[recipe],decimals:{[mint]:0},feeMints:{[recipe.feeRecipient]:mint}};
 assert.equal(completeCraftSnapshot(snap),true);
 assert.equal(completeCraftSnapshot({...snap,decimals:{}}),false);
 assert.equal(completeCraftSnapshot({...snap,feeMints:{}}),false);
 assert.equal(completeCraftSnapshot({...snap,recipes:[recipe,recipe]}),false);
});
