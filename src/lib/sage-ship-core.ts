import { createHash } from "node:crypto";
export const SAGE_PROGRAM="SAGE2HAwep459SNq61LHvjxPk4pLPEJLoMETef7f7EE";
export const SAGE_GAME="GAMEzqJehF8yAnKiTARUuhZMvLvkZVAsCVri5vSfemLr";
export const shipDiscriminator=(name:string)=>createHash("sha256").update("account:"+name).digest().subarray(0,8);
export const SHIP_BYTES=278;
export type SageShipStats={
 address:string; mint:string; name:string; sizeClass:number; updateId:string; maxUpdateId:string; next:string|null;
 movement:{subwarpSpeed:number;warpSpeed:number;maxWarpDistance:number;warpCoolDown:number;subwarpFuelConsumptionRate:number;warpFuelConsumptionRate:number;planetExitFuelAmount:number};
 cargo:{cargoCapacity:number;fuelCapacity:number;ammoCapacity:number;ammoConsumptionRate:number;foodConsumptionRate:number;miningRate:number;upgradeRate:number;cargoTransferRate:number;tractorBeamGatherRate:number};
 misc:{crew:string;respawnTime:number;scanCoolDown:number;sduPerScan:number;scanCost:number};
};
export type SageShipSnapshot={at:number;slot:number;gameUpdateId:string;ships:SageShipStats[];stale:boolean};
export function readSageShip(address:string,b:Buffer,encode:(b:Buffer)=>string):SageShipStats {
 if(b.length<SHIP_BYTES||b.subarray(SHIP_BYTES).some(n=>n!==0)||!b.subarray(0,8).equals(shipDiscriminator("Ship"))||encode(b.subarray(9,41))!==SAGE_GAME)throw new Error("Unknown SAGE Ship layout: "+address+" ("+b.length+" bytes, version "+b[8]+")");
 // SAGE SizeClass is a numeric u8, not the zero-based Anchor enum ordinal.
 // Official SDK: XX-Small=1, Commander=7, Titan=9; preserve reserved class 8 raw.
 if(b[137]<1||b[137]>9)throw new Error("Invalid size class "+b[137]+" at "+address);
 const u32=(o:number)=>b.readUInt32LE(o),u16=(o:number)=>b.readUInt16LE(o),u64=(o:number)=>b.readBigUInt64LE(o).toString();
 return {address,mint:encode(b.subarray(41,73)),name:b.subarray(73,137).toString("utf8").replace(/\0+$/,""),sizeClass:b[137],
 movement:{subwarpSpeed:u32(138),warpSpeed:u32(142),maxWarpDistance:u16(146),warpCoolDown:u16(148),subwarpFuelConsumptionRate:u32(150),warpFuelConsumptionRate:u32(154),planetExitFuelAmount:u32(158)},
 cargo:{cargoCapacity:u32(162),fuelCapacity:u32(166),ammoCapacity:u32(170),ammoConsumptionRate:u32(174),foodConsumptionRate:u32(178),miningRate:u32(182),upgradeRate:u32(186),cargoTransferRate:u32(190),tractorBeamGatherRate:u32(194)},
 misc:{crew:u64(198),respawnTime:u16(206),scanCoolDown:u16(208),sduPerScan:u32(210),scanCost:u32(214)},
 updateId:u64(230),maxUpdateId:u64(238),next:b.subarray(246,278).every(n=>n===0)?null:encode(b.subarray(246,278))};
}
export function activeShips(rows:SageShipStats[],gameUpdateId:string):SageShipStats[]{
 const game=BigInt(gameUpdateId), byMint=new Map<string,SageShipStats>();
 for(const r of rows){
  if(BigInt(r.updateId)>game||BigInt(r.maxUpdateId)<game)continue;
  const prev=byMint.get(r.mint);
  if(prev&&BigInt(prev.updateId)===BigInt(r.updateId)&&prev.address!==r.address)throw new Error("Ambiguous current ship: "+r.mint);
  if(!prev||BigInt(r.updateId)>BigInt(prev.updateId))byMint.set(r.mint,r);
 }
 return [...byMint.values()].sort((a,b)=>a.name.localeCompare(b.name)||a.mint.localeCompare(b.mint));
}
