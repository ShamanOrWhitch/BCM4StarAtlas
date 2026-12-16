import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const src = readFileSync(new URL("../src/lib/crafting-cost.ts", import.meta.url), "utf8");
const {estimateCraft,ATLAS_MINT}=await import("data:text/javascript;base64,"+Buffer.from(stripTypeScriptTypes(src)).toString("base64"));
const recipe={inputs:[{mint:"ore",amount:"300"}],tools:[{mint:"tool",amount:"1"}],outputs:[{mint:"part",amount:"2"}],feeRecipient:"recipient",feeAmount:"250"};
const data={decimals:{ore:2,tool:0,part:0,[ATLAS_MINT]:2},feeMints:{recipient:ATLAS_MINT}};
const market={atlas:{usd:0.01},resources:[{mint:"ore",atlasAsks:[{price:2}],usdcAsks:[{price:0.03}]},{mint:"tool",atlasAsks:[{price:100}]},{mint:"part",atlasAsks:[{price:10}],atlasBids:[{price:8}]}]};
test("recipe fee decimals, tools not consumed, alternative books and explicit network fee",()=>{
 const x=estimateCraft(recipe,data,market,0.5);
 assert.equal(x.materials,6);assert.equal(x.tools,100);assert.equal(x.fee,2.5);assert.equal(x.total,9);assert.equal(x.unit,4.5);assert.equal(x.buyOutput,20);assert.equal(x.sellOutput,16);
});
test("missing fee or ask never becomes zero or a bid",()=>{
 const x=estimateCraft(recipe,{...data,feeMints:{}},{...market,resources:[{mint:"ore",atlasAsks:[],atlasAsk:9,atlasBids:[{price:1}]}]},0);
 assert.equal(x.materials,null);assert.equal(x.fee,null);assert.equal(x.total,null);assert.ok(x.missing.includes("ore"));
});
test("unknown network fee and multi-output do not imply complete unit cost",()=>{
 assert.equal(estimateCraft(recipe,data,market).total,null);
 assert.equal(estimateCraft(recipe,data,market).subtotal,8.5);
 assert.equal(estimateCraft({...recipe,outputs:[...recipe.outputs,...recipe.outputs]},data,market,0).unit,null);
});
