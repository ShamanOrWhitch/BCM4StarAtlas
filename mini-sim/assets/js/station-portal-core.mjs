// Station portal topology foundation. Pure, no renderer or network.
// Caller supplies one authoritative active station clock in milliseconds.
// Freeze route at entry; do not recalculate destination during transit.
// Not yet connected to the old physical Room1/Room2 portals.
export function createStationPortalCore(){
 const EPOCH_MS=40000;
 const gcd=(a,b)=>b?gcd(b,a%b):a;
 function create(seed,roomIds){
   if(!Array.isArray(roomIds)||roomIds.length<3||roomIds.some(id=>typeof id!=="string"||!id)||new Set(roomIds).size!==roomIds.length)throw Error("at least three unique stable room IDs required");
   const rooms=roomIds.slice().sort();
   let state=(Number(seed)>>>0)||1;
   const rand=()=>{state=(Math.imul(state,1664525)+1013904223)>>>0;return state;};
   for(let i=rooms.length-1;i>0;i--){const j=rand()%(i+1);[rooms[i],rooms[j]]=[rooms[j],rooms[i]];}
   const offsets=Array.from({length:rooms.length-1},(_,i)=>i+1).filter(n=>gcd(n,rooms.length)===1);
   const epoch=ms=>{if(!Number.isFinite(ms)||ms<0)throw Error("invalid station clock");return Math.floor(ms/EPOCH_MS);};
   function route(from,activeMs,portal=0){
     const i=rooms.indexOf(from);
     if(i<0||!Number.isSafeInteger(portal)||portal<0)throw Error("unknown room/portal");
     const e=epoch(activeMs),step=offsets[(e+portal)%offsets.length];
     return Object.freeze({from,to:rooms[(i+step)%rooms.length],portal,epoch:e});
   }
   return {rooms:Object.freeze(rooms.slice()),epoch,route};
 }
 return {EPOCH_MS,create};
}
