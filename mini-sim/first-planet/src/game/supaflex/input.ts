/**
 * SupaFlex input (owner 04.12.2026: "управление на джойстике какое-то тугое"). One stepper for pad and keyboard:
 * a new direction moves the ball at once; a held one repeats after a short delay, then quickly. The stick gives the
 * direction of its dominant axis (the key order up-before-left turned a mostly-right stick upward).
 */
import { createDeadlockScan, roomRect, type Board, type Dir } from "./core";

// BUG-070 (owner 07.12 and 09.12.2026: "мобы двигаются настолько быстро, что это непроходимо"): with nothing held the
// world ticked every 150 ms, so mobs ran ~7 cells a second while the player thought. Idle ticks now come every
// 480 ms; a held direction keeps its pace. Checked in scripts/supaflex-idle-pace.test.mjs.
export const REPEAT = { delay: 170, every: 120, wait: 480 };
const DEAD = 0.35; // as crew-core's PAD_DEAD, so the pad's WASD and its direction agree

type PadLike = { axes: readonly number[]; buttons: readonly { pressed: boolean; value: number }[] };

/** The direction a pad points: the d-pad first, else the left stick's dominant axis past its dead zone. */
export function padDir(pad: PadLike | null | undefined): Dir | null {
  if (!pad) return null;
  const btn = (i: number) => !!pad.buttons[i] && (pad.buttons[i].pressed || pad.buttons[i].value > 0.5);
  const up=btn(12),down=btn(13),left=btn(14),right=btn(15);
  // Opposite buttons cancel rather than issuing an arbitrary move. A real
  // D-pad press takes precedence over noisy analog input.
  if(up||down||left||right){
    if(up!==down)return up?"U":"D";
    if(left!==right)return left?"L":"R";
    return null;
  }
  const x = Number.isFinite(pad.axes[0]) ? pad.axes[0] : 0;
  const y = Number.isFinite(pad.axes[1]) ? pad.axes[1] : 0;
  // Require the dominant axis itself to cross the dead zone. Two weak
  // diagonal components must not advance the puzzle or its hazards.
  if (Math.max(Math.abs(x),Math.abs(y)) < DEAD) return null;
  return Math.abs(x) >= Math.abs(y) ? (x > 0 ? "R" : "L") : y > 0 ? "D" : "U";
}

export type Stepper = { dir: Dir; since: number; last: number; repeats: number };
export const createStepper = (): Stepper => ({ dir: "W", since: 0, last: -Infinity, repeats: 0 });

/** A room entry, resume or explicit disk move starts a fresh input interval.
 * Keep a held direction held, rather than generating a second press. */
export function rebaseStepper(st: Stepper, now: number, held: Dir = "W"): void {
  st.dir = held;
  st.since = now;
  st.last = now;
  st.repeats = 0;
}

/** Whether the ball moves now for direction `dir` ("W" = nothing held: gravity still ticks every REPEAT.wait). */
export function step(st: Stepper, dir: Dir, now: number): boolean {
  if (dir !== st.dir) {
    st.dir = dir;
    st.since = now;
    st.repeats = 0;
    if (dir !== "W") { st.last = now; return true; }
    // Releasing a long-held direction starts an idle interval rather than
    // immediately advancing gravity and enemies in the same input transition.
    st.last = now;
  }
  if (dir === "W") {
    if (now - st.last >= REPEAT.wait) { st.last = now; return true; }
    return false;
  }
  const gap = st.repeats === 0 ? REPEAT.delay : REPEAT.every;
  if (now - st.last >= gap) { st.last = now; st.repeats += 1; return true; }
  return false;
}

/** Real elapsed time without new chips, occupied plates or broken fragile walls. Walking in circles is not progress. */
export function createProgressHint() {
  let board: Board | null = null, phase = -1, room = -1, last = 0, best = 0;
  return (b: Board | null, now: number): boolean => {
    if (!b || b.state !== "play") { board = null; return false; }
    const at = b.rooms?.at ?? 0;
    const q = roomRect(b);
    let plates = 0, fragile = 0;
    for (const side of b.sides) for (let y = q[1]; y <= q[3]; y++) for (let x = q[0]; x <= q[2]; x++) {
      if (side.plates[y][x] && side.cells[y][x] === "o") plates++;
      if (side.cells[y][x] === "%") fragile++;
    }
    const progress = 10 * b.cores + 3 * plates - 2 * fragile;
    if (board !== b || phase !== b.phase || room !== at) {
      board = b; phase = b.phase; room = at; last = now; best = progress;
    } else if (progress > best) { best = progress; last = now; }
    return now - last >= 20000;
  };
}


/** A proof from an earlier position remains valid until a restart or gate:
 * later legal moves cannot turn a state with no winning continuation into a
 * winning state. A positive/limited search is not a proof about later moves.
 * Call with active play time (not wall-clock time during menu/pause). */
export function createDeadlockMonitor() {
  const hint=createProgressHint();
  let board:Board|null=null,phase=-1,room=-1,lastProgress=0,lastBest=-Infinity,scanAt=0;
  let scan:ReturnType<typeof createDeadlockScan>|null=null,deadlock=false;
  return (b:Board|null,now:number,budget=64,maxSliceMs=Infinity)=>{
    const warning=hint(b,now);
    if(!b||b.state!=="play"){board=null;scan=null;deadlock=false;return {warning:false,deadlock:false};}
    const at=b.rooms?.at??0,q=roomRect(b);
    if(board!==b||phase!==b.phase||room!==at){
      board=b;phase=b.phase;room=at;lastProgress=now;lastBest=-Infinity;scanAt=now;scan=null;deadlock=false;
    }
    if(deadlock)return {warning:true,deadlock:true};
    // A cheap per-room metric, no scan for normal forward progress.
    let plates=0,fragile=0;
    for(const side of b.sides)for(let y=q[1];y<=q[3];y++)for(let x=q[0];x<=q[2];x++){
      if(side.plates[y][x]&&side.cells[y][x]==="o")plates++;
      if(side.cells[y][x]==="%")fragile++;
    }
    const p=10*b.cores+3*plates-2*fragile;
    if(p>lastBest){lastBest=p;lastProgress=now;scan=null;}
    if(!scan&&now-lastProgress>=1500&&now>=scanAt){
      scan=createDeadlockScan(b);scanAt=now+5000;
    }
    if(scan&&budget>0){
      const r=scan.advance(budget,maxSliceMs);
      if(r.status==="deadlock"){deadlock=true;scan=null;}
      else if(r.status!=="searching"){scan=null;scanAt=now+5000;}
    }
    return {warning:warning||deadlock,deadlock};
  };
}

/** Physical puzzle actions never come from the island/ship key aliases. Track
 * buttons in ALL contexts; a held button entering a new context is not an edge. */
export function hackPadEdges(pad:PadLike|null|undefined,previous:readonly boolean[],sameContext:boolean) {
  const down=Array.from({length:17},(_,i)=>!!pad?.buttons[i]&&(pad.buttons[i].pressed||pad.buttons[i].value>.5));
  const edge=(i:number)=>sameContext&&down[i]&&!previous[i];
  return {down,confirm:edge(0),back:edge(1),restart:edge(3),disk:edge(5),reset:edge(8),start:edge(9),rules:edge(11)};
}
