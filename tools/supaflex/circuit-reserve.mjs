// Cheap visible-board heuristic, not a solution or a proof of a deadlock.
// On a solid floor adjacent rocks cannot be pushed outward (the other rock
// blocks the standing cell) or inward (the destination is occupied). A rock
// touching an immutable wall has the same problem. Ignore this restriction
// where a disk could change the geometry or a rock could still fall/roll.
export function circuitReserve(b, q) {
  const [x0,y0,x1,y1]=q;
  const at=(s,x,y)=>x<x0||x>x1||y<y0||y>y1?'#':b.sides[s].cells[y][x];
  if(b.disks>0||b.bombs?.length)return {shortage:0,locked:0};
  for(let s=0;s<2;s++)for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++)if(at(s,x,y)==='f')return {shortage:0,locked:0};
  let shortage=0,locked=0;
  for(let s=0;s<2;s++){
    const side=b.sides[s];let empty=0,free=0,stuck=0;
    const supported=(x,y)=>at(s,x,y)==='o'&&at(s,x,y+1)==='#';
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const plate=side.plates[y][x]||side.relayPlates?.[y]?.[x];
      const c=at(s,x,y);
      if(plate){if(c!=='o')empty++;continue;}
      if(c!=='o')continue;
      const fixed=supported(x,y)&&(at(s,x-1,y)==='#'||at(s,x+1,y)==='#'||supported(x-1,y)||supported(x+1,y));
      if(fixed)stuck++;else free++;
    }
    if(empty){shortage+=Math.max(0,empty-free);locked+=stuck;}
  }
  return {shortage,locked};
}
export function circuitPenalty(b,q) {
  const {shortage,locked}=circuitReserve(b,q);
  // Losing the last available rock is worse than collecting one more chip.
  return 4000*shortage+35*locked;
}
