/**
 * B-boy training hall (IDEA-022; owner 07.12.2026: "Тренировочные залы для танцев с multi или single по очереди
 * добавить в локации планет").
 *
 * Solo: one 30 s set, the best score kept. Battle: two players on one keyboard or pad take turns, two rounds each,
 * 20 s a turn; the higher total wins. Network battles are Dr Sol's line (#48) and are not here.
 *
 * Moves come from one mocap take (assets/breakdance/moves/99.clip.json, the owner's 99):
 *   - toprock (hold W): steps on the spot (the walking rig), 1 point a second;
 *   - the 99 (Space): the take from the entry to the stand-up, 6 points when it lands;
 *   - freeze (Q, during the 99 once the hand is planted): the handstand held, 2 points a second, up to 3 s.
 * A move done again in the same turn scores half: the judges want variety (BBOY §10). Each new move in a turn adds 2.
 *
 * Pure: no DOM, no THREE. The scene reads `move` and `clipT` to pose the dancer.
 */

import { dampedImpulse } from "../spring";
import {nearestAccent,upcomingAccent,type RhythmChart} from "./rhythm";
import {createTut,requestTut,tickTut,cancelTut,TUT_PREP,type TutFlow} from "./tutting";

export type DanceMode = "solo" | "battle";
export type DanceMove = "idle" | "toprock" | "99" | "freeze" | "tutting";

export const SOLO_TURN = 30;
export const BATTLE_TURN = 20;
export const BATTLE_ROUNDS = 2;
export const SWAP_PAUSE = 2;
export const BOW_SECONDS = 1.9;
/** Waist flex, not a rotation of the feet. Smooth bow and brief damped return. */
export function bowFlex(elapsed: number): number {
  if (elapsed <= 0 || elapsed >= BOW_SECONDS) return 0;
  const bow = elapsed < 1.45 ? .48 * Math.sin(Math.PI * elapsed / 1.45) ** 2 : 0;
  return bow + dampedImpulse(elapsed - 1.45, .65, 3, 7, BOW_SECONDS - 1.45);
}

/** The part of the 99 take that is the move: from the entry to the stand-up (seconds of the clip). */
export const POWER = { from: 0.4, to: 9.6, plantedAt: 3.2, freezeAt: 5.7, landsAfter: 9.2 } as const;
export const SCORE = { toprockPerSecond: 1, power: 6, freezePerSecond: 2, freezeMax: 3, variety: 2 } as const;

export const TOPROCK_PREP = .12;
export type ToprockTiming={hits:number;attempts:number;combo:number;last:number|null;beat:number;pending:number|null};
function createToprockTiming():ToprockTiming{return {hits:0,attempts:0,combo:0,last:null,beat:-1,pending:null};}
// A tap prepares the step, then scores once at its actual contact. Holding W
// still practices the basic movement but cannot farm accent bonuses.
function scoreToprockAccent(b:Battle,clock:number,dt:number,edge:boolean){
  const f=b.toprockTiming;
  if(edge&&f.pending===null)f.pending=clock+TOPROCK_PREP;
  if(f.pending===null||f.pending>clock+dt+1e-9)return;
  const accent=nearestAccent(b.chart,"kick",f.pending),beat=accent.index,error=accent.error;
  f.pending=null;
  if(!b.chart&&beat===f.beat)return;
  f.last=Number.isFinite(error)?error:null;f.attempts++;b.toprockTotals[b.player].attempts++;
  const good=beat!==f.beat&&Math.abs(error)<=.09;
  if(!b.chart||good)f.beat=beat;
  if(good){f.hits++;f.combo++;b.toprockTotals[b.player].hits++;b.scores[b.player]+=(.75+Math.min(4,f.combo-1)*.125)*(.75+.25*accent.strength);}
  else {f.combo=0;if(b.live)b.note="Toprock · мимо акцента";else if(b.chart){b.stumbles[b.player]++;b.recovery=Math.abs(error)>.2?.35:.15;b.note="Toprock · сбился шаг";}}
}

export type TeacherMove = "toprock" | "99" | "freeze";
/** A lesson plays the existing take without awarding points or consuming a turn. */
export function teacherLessonPose(move: TeacherMove, elapsed: number) {
  const t = Math.max(0, Number.isFinite(elapsed) ? elapsed : 0);
  const length = POWER.to - POWER.from;
  if (move === "toprock") return { move, clipT: 0, done: t >= 4 };
  const holdAt = POWER.freezeAt - POWER.from;
  const hold = move === "freeze" ? 2 : 0;
  const frozen = hold > 0 && t >= holdAt && t < holdAt + hold;
  const clipT = frozen ? POWER.freezeAt : Math.min(POWER.to, POWER.from + t - (t >= holdAt + hold ? hold : 0));
  return { move: frozen ? "freeze" as const : "99" as const, clipT, done: t >= length + hold };
}


export type DanceInput = { toprock?: boolean; power?: boolean; freeze?: boolean; pass?: boolean; skipBow?: boolean; tutLeft?:boolean;tutRight?:boolean };

export type Battle = {
  mode: DanceMode;
  /** 0 or 1: whose turn. */
  player: number;
  /** 1-based round of the current player. */
  round: number;
  rounds: number;
  turnLength: number;
  timeLeft: number;
  /** Seconds of the swap pause left between turns (nobody dances). */
  swap: number;
  bow: "opening" | "final" | null;
  bowElapsed: number;
  scores: [number, number];
  move: DanceMove;
  /** Time in the mocap take for the 99 / freeze. */
  clipT: number;
  /** Freeze seconds held in the current 99. */
  freezeHeld: number;
  freezeRepeated: boolean;
  /** Moves already scored in this turn. */
  done: DanceMove[];
  note: string;
  over: boolean;
  /** 0 or 1, or -1 for a draw; null while the battle goes on. */
  winner: number | null;
  powerPrev: boolean;
  passPrev: boolean;
  freezePrev: boolean;
  powerPending: boolean;
  freezePending: boolean;
  tut:TutFlow;tutLeftPrev:boolean;tutRightPrev:boolean;
  tutPending:number; tutPowerPending:boolean;
  tutTotals:[{hits:number;attempts:number},{hits:number;attempts:number}];
  /** live: the chart belongs to the track that is playing (IDEA-156), musicTime is the place in it. */
  live:boolean;musicTime:number|null;musicRead:number;musicStep:number;
  chart:RhythmChart|null;recovery:number;stumbles:[number,number];
  toprockPrev:boolean;toprockTiming:ToprockTiming;
  toprockTotals:[{hits:number;attempts:number},{hits:number;attempts:number}];
};

/** The clock the accents are read by: the track's own position, or the turn when no track is followed. */
export const beatClock=(b:Battle)=>b.musicTime??b.turnLength-b.timeLeft;
/** IDEA-156: follow the playing track. A jump (loop, next track, a hidden tab) forgets the prepared step.
 * One frame reads the player once and makes several steps, so the steps of a frame start at the previous reading
 * and end at this one; on a slow computer that is a tenth of a second and more.
 * A chart the player loaded from a file keeps the turn's clock, as before. */
export function followMusic(b:Battle,dt:number,music:{chart:RhythmChart;time:number}|null){
  if(b.chart&&!b.live)return;
  const chart=music?.chart??null,forget=()=>{b.toprockTiming.pending=null;b.toprockTiming.beat=-1;b.tut.accent=-1;};
  if(chart!==b.chart){b.chart=chart;b.live=!!chart;b.musicTime=null;forget();}
  if(!music)return;
  const now=music.time,before=b.musicRead;
  if(b.musicTime===null||now<before||now-before>1){b.musicTime=now;forget();}
  else {
    b.musicTime+=b.musicStep;
    const drift=before-b.musicTime;
    if(now!==before&&Math.abs(drift)>.25){b.musicTime=before;forget();}
    else if(now!==before)b.musicTime+=drift*.2;
  }
  b.musicRead=now;b.musicStep=dt;
}

export function createBattle(mode: DanceMode,chart:RhythmChart|null=null): Battle {
  const turnLength = mode === "solo" ? SOLO_TURN : BATTLE_TURN;
  return {
    mode,
    player: 0,
    round: 1,
    rounds: mode === "solo" ? 1 : BATTLE_ROUNDS,
    turnLength,
    timeLeft: turnLength,
    live: false,
    musicTime: null,
    musicRead: 0,
    musicStep: 0,
    swap: 0,
    bow: mode === "battle" ? "opening" : null,
    bowElapsed: 0,
    scores: [0, 0],
    move: "idle",
    clipT: 0,
    freezeHeld: 0,
    freezeRepeated: false,
    done: [],
    // Keys live in the device-specific control line below; a keyboard-only list here misled pad and touch players.
    note: mode === "solo" ? "Соло: повторяй за JahMan, попадай в такт — очки за точность" : "Приветствие — поклон",
    over: false,
    winner: null,
    powerPrev: false,
    passPrev: false,
    freezePrev: false,
    powerPending: false,
    freezePending: false,
    tut:createTut(),tutLeftPrev:false,tutRightPrev:false,
    tutPending:0,tutPowerPending:false,tutTotals:[{hits:0,attempts:0},{hits:0,attempts:0}],
    chart,recovery:0,stumbles:[0,0],
    toprockPrev:false,toprockTiming:createToprockTiming(),toprockTotals:[{hits:0,attempts:0},{hits:0,attempts:0}],
  };
}

function award(b: Battle, move: DanceMove, points: number) {
  const again = b.done.includes(move);
  let got = again ? points / 2 : points;
  if (!again && move !== "idle") {
    b.done.push(move);
    if (b.done.length > 1) got += SCORE.variety;
  }
  b.scores[b.player] += got;
  return got;
}

function endTurn(b: Battle) {
  b.move = "idle";
  b.clipT = 0;
  b.freezeHeld = 0;
  b.done = [];
  b.powerPending = false;
  b.freezePending = false;
  b.tut=createTut();b.tutPending=0;b.tutPowerPending=false;
  b.toprockTiming=createToprockTiming();b.recovery=0;
  if (b.mode === "solo") {
    b.over = true;
    b.winner = 0;
    b.note = `Соло окончено: ${Math.round(b.scores[0])} очков`;
    return;
  }
  // Player 1 then player 2 each round.
  if (b.player === 0) b.player = 1;
  else {
    b.player = 0;
    b.round += 1;
  }
  if (b.round > b.rounds) {
    const [a, c] = b.scores;
    b.winner = a === c ? -1 : a > c ? 0 : 1;
    b.bow = "final";
    b.bowElapsed = 0;
    b.note = "Финальный поклон";
    return;
  }
  b.timeLeft = b.turnLength;
  b.swap = SWAP_PAUSE;
  b.note = `Ход игрока ${b.player + 1}, раунд ${b.round}`;
}

export function stepBattle(b: Battle, dt: number, input: DanceInput) {
  const topEdge=!!input.toprock&&!b.toprockPrev;
  b.toprockPrev=!!input.toprock;
  const power = !!input.power;
  const pass = !!input.pass;
  const powerEdge = power && !b.powerPrev;
  const passEdge = pass && !b.passPrev;
  const freezeEdge = !!input.freeze && !b.freezePrev;
  const left=!!input.tutLeft&&!b.tutLeftPrev,right=!!input.tutRight&&!b.tutRightPrev;
  const tutIntent=(right?1:0)-(left?1:0);
  b.tutLeftPrev=!!input.tutLeft;b.tutRightPrev=!!input.tutRight;
  b.freezePrev = !!input.freeze;
  b.powerPrev = power;
  b.passPrev = pass;
  if (b.over) return;
  dt = Math.max(0, Number.isFinite(dt) ? dt : 0);
  if (b.bow) {
    b.bowElapsed = Math.min(BOW_SECONDS, b.bowElapsed + Math.max(0, dt));
    if (input.skipBow || powerEdge || b.bowElapsed >= BOW_SECONDS) {
      if (b.bow === "final") {
        b.over = true;
        b.note = b.winner === -1 ? "Ничья" : `Победил игрок ${(b.winner ?? 0) + 1}`;
      } else b.note = "Баттл: ход игрока 1";
      b.bow = null;
      b.bowElapsed = 0;
    }
    return;
  }
  if (b.swap > 0) {
    b.swap = Math.max(0, b.swap - dt);
    return;
  }

  dt = Math.min(dt, b.timeLeft);
  const clock=beatClock(b);
  b.recovery=Math.max(0,b.recovery-dt);
  if(b.move==="99"||b.move==="freeze"||b.tut.active||tutIntent||powerEdge||b.recovery>0)b.toprockTiming.pending=null;
  else scoreToprockAccent(b,clock,dt,topEdge);
  if (b.move === "99" || b.move === "freeze") {
    // Queue the intent, then advance to the authored contact event in real
    // clip time. A late request must never rewind the dancer to a handstand.
    if (powerEdge){b.powerPending=true;b.tutPending=0;}
    if(tutIntent){b.tutPending=tutIntent;b.powerPending=false;}
    if (freezeEdge && b.move === "99" && b.clipT <= POWER.freezeAt && b.freezeHeld === 0) b.freezePending = true;
    const minFreeze = b.move === "freeze" && b.freezeHeld < 0.25;
    const sustain = b.move === "freeze" && (input.freeze || minFreeze) && b.freezeHeld < SCORE.freezeMax;
    const capture = b.move === "99" && b.freezeHeld === 0 && b.clipT <= POWER.freezeAt &&
      b.clipT + dt >= POWER.freezeAt && (b.freezePending || input.freeze);
    if (sustain || capture) {
      let holdDt = dt;
      if (capture) {
        holdDt = Math.max(0, dt - (POWER.freezeAt - b.clipT));
        b.clipT = POWER.freezeAt;
        b.move = "freeze";
        b.freezeRepeated = b.done.includes("freeze");
        b.freezePending = false;
      }
      const before = b.freezeHeld;
      b.freezeHeld = Math.min(SCORE.freezeMax, b.freezeHeld + holdDt);
      const spent=b.freezeHeld-before;
      if(spent>0){
        // Repetition is per completed move, not per simulation frame.
        const points=spent*SCORE.freezePerSecond;
        if(before===0)award(b,"freeze",points);
        else b.scores[b.player]+=b.freezeRepeated?points/2:points;
      }
      // On the step crossing the hold cap, use the remaining time for
      // the dismount instead of lengthening the authored take.
      if(holdDt>spent+1e-9){b.move="99";b.clipT=POWER.freezeAt+holdDt-spent;}
    } else {
      b.move = "99";
      b.clipT += dt;
      if (b.clipT > POWER.freezeAt) b.freezePending = false;
      if (b.clipT >= POWER.to) {
        award(b, "99", SCORE.power);
        b.note = "99 приземлено";
        b.move = b.powerPending ? "99" : b.tutPending ? "tutting" : input.toprock ? "toprock" : "idle";
        b.clipT = b.powerPending ? POWER.from : 0;
        if(b.tutPending){requestTut(b.tut,b.tutPending);b.tutPending=0;}
        b.powerPending = false;
        b.freezePending = false;
        b.freezeHeld = 0;
      }
    }
  } else if(b.recovery>0){
    b.move="idle";
  } else if ((powerEdge||b.tutPowerPending)&&(!b.tut.active||b.tut.settled)) {
    cancelTut(b.tut);b.tutPowerPending=false;
    b.move = "99";
    b.clipT = POWER.from;
    b.freezeHeld = 0;
  } else if(tutIntent||b.tut.active){
    if(powerEdge){b.tutPowerPending=true;b.tut.queued=0;}
    if(tutIntent){b.tutPowerPending=false;requestTut(b.tut,tutIntent);}
    b.move="tutting";
    const before=b.tut.attempts,hits=b.tut.hits;
    const points=tickTut(b.tut,dt,clock,b.chart);
    b.tutTotals[b.player].attempts+=b.tut.attempts-before;
    b.tutTotals[b.player].hits+=b.tut.hits-hits;
    if(b.chart&&b.tut.attempts>before&&b.tut.hits===hits)b.note=b.live?"Tutting · мимо акцента":"Tutting · фигура сорвана";
    if(points){
      // Repeated shapes need correct timing, not a held key; no frame-based award.
      b.scores[b.player]+=points;
      if(!b.done.includes("tutting")){if(b.done.length)b.scores[b.player]+=SCORE.variety;b.done.push("tutting");}
      b.note=Math.abs(b.tut.last??1)<=.105?"Tutting · точная фиксация":"Tutting · вне сетки";
    }
    // Show the completed figure for at least one scoring tick; the queued
    // power entry begins on the next step, not on an unlanded pose.
    if(!b.tut.active)b.move=input.toprock?"toprock":"idle";
  } else if (input.toprock) {
    b.move = "toprock";
    award(b, "toprock", dt * SCORE.toprockPerSecond);
  } else b.move = "idle";

  b.timeLeft = Math.max(0, b.timeLeft - dt);
  // The clock may run out in the middle of a 99: the move that does not land scores nothing.
  if (b.timeLeft <= 0 || passEdge) endTurn(b);
}

/** What the HUD shows. */
export function battleHud(b: Battle) {
  return {
    mode: b.mode,
    player: b.player + 1,
    round: b.round,
    rounds: b.rounds,
    timeLeft: Math.ceil(b.timeLeft),
    swap: b.swap > 0,
    bow: b.bow,
    scores: [Math.round(b.scores[0]), Math.round(b.scores[1])] as [number, number],
    move: b.move,
    tutTotals:b.tutTotals.map(s=>({...s})),
    toprockTotals:b.toprockTotals.map(s=>({...s})),
    chart:b.chart?{name:b.chart.name,duration:b.chart.duration,bpm:b.chart.bpm??null,live:b.live}:null,
    stumbles:[...b.stumbles],recovery:b.recovery,
    toprock:{...b.toprockTiming,prepare:TOPROCK_PREP,until:upcomingAccent(b.chart,"kick",beatClock(b))},
    tut:{hits:b.tut.hits,attempts:b.tut.attempts,combo:b.tut.combo,error:b.tut.last,until:upcomingAccent(b.chart,"melody",beatClock(b)),prepare:TUT_PREP},
    percussionUntil:upcomingAccent(b.chart,"percussion",beatClock(b)),
    note: b.note,
    over: b.over,
    winner: b.over ? b.winner : null,
  };
}
