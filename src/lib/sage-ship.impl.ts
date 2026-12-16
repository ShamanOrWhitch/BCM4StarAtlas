import { Connection, PublicKey } from "@solana/web3.js";
import { SAGE_PROGRAM,SAGE_GAME,shipDiscriminator,readSageShip,activeShips,type SageShipSnapshot } from "./sage-ship-core";
let cache:SageShipSnapshot|undefined;
let pending:Promise<SageShipSnapshot>|undefined;
function base58(b:Buffer){
 const alphabet="123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
 let n=BigInt("0x"+b.toString("hex")),s="";
 while(n>0n){s=alphabet[Number(n%58n)]+s;n/=58n;}
 for(const x of b){if(x!==0)break;s="1"+s;}return s;
}
async function pull(endpoint:string):Promise<SageShipSnapshot>{
 const rpc=new Connection(endpoint,{commitment:"confirmed",disableRetryOnRateLimit:true,fetch:(url,init)=>fetch(url,{...init,signal:AbortSignal.timeout(20000)})});
 const program=new PublicKey(SAGE_PROGRAM);
 const game=await rpc.getAccountInfoAndContext(new PublicKey(SAGE_GAME));
 if(!game.value||!game.value.owner.equals(program)||game.value.data.length<17||!game.value.data.subarray(0,8).equals(shipDiscriminator("Game")))throw new Error("Unknown SAGE Game");
 const gameUpdateId=game.value.data.readBigUInt64LE(9).toString();
 const result=await rpc.getProgramAccounts(program,{withContext:true,commitment:"confirmed",minContextSlot:game.context.slot,filters:[{memcmp:{offset:0,bytes:base58(shipDiscriminator("Ship"))}},{memcmp:{offset:9,bytes:SAGE_GAME}}]});
 const layouts:Record<string,number>={};
 for(const row of result.value){const len=String(row.account.data.length);layouts[len]=(layouts[len]??0)+1;}
 const diagnostic="game update "+gameUpdateId+"; accounts "+result.value.length+"; lengths "+JSON.stringify(layouts);
 console.info("SAGE Ship: "+diagnostic);
 const rows=result.value.map(r=>{if(!r.account.owner.equals(program))throw new Error("Wrong owner");return readSageShip(r.pubkey.toBase58(),r.account.data,b=>new PublicKey(b).toBase58());});
 const ships=activeShips(rows,gameUpdateId);
 if(!ships.length)throw new Error("No active SAGE ships: "+diagnostic+"; sample versions "+JSON.stringify(rows.slice(0,5).map(r=>({name:r.name,updateId:r.updateId,maxUpdateId:r.maxUpdateId}))));
 return {at:Date.now(),slot:result.context.slot,gameUpdateId,ships,stale:false};
}
export async function loadSageShips():Promise<SageShipSnapshot>{
 if(cache&&Date.now()-cache.at<600000)return cache;
 if(pending)return pending;
 pending=(async()=>{for(const url of ["https://solana-rpc.publicnode.com","https://api.mainnet-beta.solana.com"]){try{cache=await pull(url);return cache;}catch(error){console.warn("SAGE Ship read failed at "+new URL(url).hostname+": "+(error instanceof Error?error.message:String(error)));}}if(cache)return {...cache,stale:true};throw new Error("SAGE Ship: Mainnet недоступен или формат изменился");})();
 try{return await pending;}finally{pending=undefined;}
}
