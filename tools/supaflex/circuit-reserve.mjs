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

// A relaxed one-to-one assignment, not a route or a deadlock proof. The
// nearest-rock sum can use one rock twice and even prefer an immovable pair.
// Reserve a distinct available rock for each uncovered plate. Gravity may
// lower a rock but cannot raise it. Keep the old estimate on large boards or
// explosive puzzles; the critic must remain cheap and never read certificates.
export function circuitAssignmentCost(b, q, fallback) {
  if (b.disks > 0 || b.bombs?.length) return fallback;
  const [x0,y0,x1,y1]=q;
  let total=0;
  for(let s=0;s<2;s++){
    const side=b.sides[s], plates=[], rocks=[];
    const at=(x,y)=>x<x0||x>x1||y<y0||y>y1?"#":side.cells[y][x];
    for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){
      const plate=side.plates[y][x]||side.relayPlates?.[y]?.[x], c=at(x,y);
      if(c==="f")return fallback;
      if(plate&&c!=="o")plates.push([x,y]);
      if(c!=="o"||plate)continue;
      const fixed=at(x,y+1)==="#"&&[x-1,x+1].some(nx=>at(nx,y)==="#"||(at(nx,y)==="o"&&at(nx,y+1)==="#"));
      if(!fixed)rocks.push([x,y]);
    }
    if(!plates.length)continue;
    if(plates.length>5||rocks.length>16)return fallback;
    let dp=new Map([[0,0]]);
    for(const [x,y] of rocks){
      const next=new Map(dp);
      for(const [mask,value] of dp)for(let j=0;j<plates.length;j++){
        if(mask&(1<<j))continue;
        const [px,py]=plates[j];
        if(y>py)continue;
        const m=mask|(1<<j), cost=value+Math.abs(x-px)+py-y;
        next.set(m,Math.min(next.get(m)??Infinity,cost));
      }
      dp=next;
    }
    let best=Infinity;
    for(const [mask,value] of dp){
      let matched=0;
      for(let j=0;j<plates.length;j++)matched+=(mask>>j)&1;
      best=Math.min(best,value+100*(plates.length-matched));
    }
    total+=best;
  }
  return total;
}
