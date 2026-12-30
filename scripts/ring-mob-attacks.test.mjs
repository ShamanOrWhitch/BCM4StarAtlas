// Owner 25.11.2026: "Атаки мобов" (BUG-028, after D-111). In 0.16.34 the pig mobs only walked and hurt
// by touch. Each look now attacks its own way, after a visible tell, with a bounded zone and an answer:
//   toxic  — leaves poison puddles on the floor (jump over them, they dry up);
//   tank   — aims, then fires a shell along the floor (jump it);
//   spiky  — its back is all spikes: a shot from behind glances off (shoot it in the face);
//   angel  — swoops down on a pilot below, then climbs back (step aside during the tell).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const read = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");

function mobs() {
  const c = vm.createContext({ Math, Number, Array, Object, JSON, String });
  c.window = c;
  vm.runInContext(read("mini-sim/assets/js/ring-mobs.js"), c);
  return c.BCMRingMobs;
}

function play(M, kind, input, seconds = 12, opts = {}) {
  const mob = M.create(kind, { offset: -2, dir: 1, limit: 2.15, chargeLimit: 6.5, ...opts });
  const frames = [];
  for (let i = 0; i < seconds * 60; i += 1) frames.push(JSON.parse(JSON.stringify(mob.step(1 / 60, typeof input === "function" ? input(i) : input))));
  return { mob, frames };
}
const hazards = (frames, kind) => frames.flatMap((f, i) => (f.hazards || []).filter((h) => h.kind === kind).map((h) => ({ ...h, i })));

test("the toxic pig leaves poison puddles on the floor that dry up", () => {
  const M = mobs();
  const { frames } = play(M, "toxic", { near: true, targetOffset: 1, targetY: 0 });
  const puddles = hazards(frames, "puddle");
  assert.ok(puddles.length > 0, "the toxic pig leaves no puddle");
  for (const p of puddles) {
    assert.ok(p.y0 === 0 && p.y1 <= 0.35, "a puddle reaches above ankle height: it cannot be jumped");
    assert.ok(p.x1 - p.x0 <= 1.3, "a puddle is wider than a jump");
  }
  assert.ok(Math.max(...frames.map((f) => (f.hazards || []).filter((h) => h.kind === "puddle").length)) <= 3, "the floor fills with puddles");
});

test("the tank aims for half a second, then a shell flies along the floor", () => {
  const M = mobs();
  const { frames } = play(M, "tank", { near: true, targetOffset: 3, targetY: 0 });
  const shells = hazards(frames, "shell");
  assert.ok(shells.length > 0, "the tank never fires");
  const firstShell = shells[0].i;
  const aimFrom = frames.findIndex((f) => f.state === "aim");
  assert.ok(aimFrom >= 0 && firstShell - aimFrom >= 30, "the tank fires without a half-second aim");
  for (const s of shells) assert.ok(s.y1 <= 0.9 && s.x1 - s.x0 <= 0.6, "the shell is too tall or too long to jump");
  const xs = shells.filter((s) => s.i < firstShell + 40).map((s) => (s.x0 + s.x1) / 2);
  assert.ok(Math.abs(xs[xs.length - 1] - xs[0]) > 2, "the shell does not fly");
});

test("the spiky pig's back is all spikes: a shot from behind glances off, a shot in the face counts", () => {
  const M = mobs();
  const mob = M.create("spiky", { offset: 0, dir: 1, limit: 2.15 });
  mob.step(1 / 60, { near: false }); // it walks right (facing +1)
  assert.equal(mob.hit(-3), false, "a shot in the back does not glance off");
  assert.equal(mob.hp, 2, "a shot in the back still hurts the spiky pig");
  mob.hit(3);
  assert.equal(mob.hp, 1, "a shot in the face does not count");
});

test("the angel swoops on a pilot below after a tell, then climbs back", () => {
  const M = mobs();
  const { frames } = play(M, "angel", (i) => ({ near: true, targetOffset: frames0(i), targetY: 0 }));
  function frames0() { return 0; }
  const tell = frames.findIndex((f) => f.state === "swoop-tell");
  const dive = frames.findIndex((f) => f.state === "swoop");
  assert.ok(tell >= 0 && dive - tell >= 24, "the angel dives without a tell");
  assert.ok(Math.min(...frames.slice(dive, dive + 90).map((f) => f.y)) < 0.5, "the angel does not come down to the pilot");
  assert.ok(frames.slice(dive).some((f) => f.state === "fly" && f.y > 1), "the angel does not climb back");
});

test("the Ring draws and applies the mob attacks", () => {
  const src = read("mini-sim/assets/js/ring-platformer.js");
  assert.match(src, /ring-mob-puddle/, "the puddles are not drawn");
  assert.match(src, /ring-mob-shell/, "the shell is not drawn");
  assert.match(src, /function damageCellMob\(mob, fromX, damage, now, knockback = 0, hitY = NaN\)/, "the mob damage helper is missing");
  assert.match(src, /mob\.ai\.hit\(fromX - path\.homeX\)/, "the mob hit loses its source position");
  assert.match(src, /damageCellMob\(hit\.mob,\s*player\.worldX,\s*shot\.damage,\s*now,\s*0,\s*end\.y\)/, "weapon damage is not sent through the mob hit helper");
  assert.match(src, /\(out\.hazards \|\| \[\]\)\.forEach/, "the mob attacks do not hurt the pilot");
});

test("committed attacks have a harmless warning, dangerous active interval and harmless recovery",()=>{
  const M=mobs();
  for(const [kind,tell,attack,recovery] of [["drill","rev","charge","stuck"],["tank","aim",null,"recoil"],["angel","swoop-tell","swoop","rise"],["spider","drop-tell","drop","climb"]]){
    const {frames}=play(M,kind,{near:true,targetOffset:kind==="drill"||kind==="tank"?3:0,targetY:0},12);
    assert.ok(frames.some(f=>f.state===tell&&f.tell&&!f.hurts),kind+" no warning");
    if(attack)assert.ok(frames.some(f=>f.state===attack&&f.hurts),kind+" no active attack");
    assert.ok(frames.some(f=>f.state===recovery&&f.recovering&&!f.hurts),kind+" no recovery");
  }
  const mob=M.create("tank",{offset:0});
  mob.hit(3);const first=mob.step(.05,{near:false});
  assert.ok(first.stagger>0&&!first.hurts);
  for(let i=0;i<8;i++)mob.step(.05,{near:false});
  assert.equal(mob.step(.05,{near:false}).stagger,0);
});

function meleeDisplacement(M,kind,impulse,solidAt){
 const mob=M.create(kind,{offset:0,dir:1,limit:2.15,chargeLimit:6.5});
 mob.hit(-3,impulse);let out;
 for(let i=0;i<12;i++)out=mob.step(1/60,{near:false,solidAt});
 return out;
}
test("Ring melee combo physically pushes enemies, heavy armour resists, walls stop recoil",()=>{
 const M=mobs();
 const normal=meleeDisplacement(M,"amethyst",2.2),finish=meleeDisplacement(M,"amethyst",5.2);
 assert.ok(finish.offset>normal.offset+.15);
 assert.ok(finish.stagger>normal.stagger);
 const heavy=meleeDisplacement(M,"tank",5.2);assert.ok(heavy.offset<finish.offset);
 assert.equal(meleeDisplacement(M,"amethyst",0).offset,0,"laser does not throw enemy");
 const wall=meleeDisplacement(M,"amethyst",5.2,(x)=>x>.52);assert.ok(wall.offset<.52);
 const spike=M.create("spiky",{offset:0,dir:1});spike.hit(-3,5.2);assert.equal(spike.hp,2);
});

test("amethyst guardian warns, sends two jumpable crystal waves, rests and respects cover",()=>{
 const M=mobs(),mob=M.create("amethyst",{offset:0,dir:1,chargeLimit:6.5});
 let told=0,fired=false,rested=false,wall=false,seen=new Set();
 for(let i=0;i<240;i++){
   const f=mob.step(1/60,{near:true,targetOffset:2,targetY:0,solidAt:(x,y0,y1)=>wall&&x>=2.5&&x<3.1&&y0<1&&y1>0});
   if(f.state==="pulse-tell"){assert.ok(f.tell&&!f.hurts);told++;}
   for(const z of f.hazards.filter(h=>h.style==="crystal")){
     if(!fired){assert.ok(told>=44);fired=true;}
     seen.add(z.dir);assert.ok(z.y1<=.7+1e-9);assert.ok(z.x1<=2.5+1e-6);
   }
   if(f.state==="pulse-tell")wall=true;
   if(f.state==="pulse-rest"){assert.ok(f.recovering&&!f.hurts);rested=true;}
 }
 assert.ok(fired&&rested);assert.deepEqual([...seen].sort(),[-1,1]);
});

// IDEA-155, owner 26.12.2026: "чтобы нырнул в лужу с зелёной кислотой с пузыриками".
test("the toxic pig dives into its acid, swims under the floor and leaps out of a pool that boils first", () => {
  const M = mobs();
  const { frames } = play(M, "toxic", { near: true, targetOffset: 2, targetY: 0 });
  const first = (state) => frames.findIndex((f) => f.state === state);
  const order = ["dive-tell", "dive", "under", "boil", "leap"].map(first);
  assert.ok(order.every((at, i) => at > (i ? order[i - 1] : 0)), "the dive is out of order: " + order);
  assert.ok(order[1] - order[0] >= 28, "no half second to shoot before it is gone");
  for (const f of frames.slice(order[2], order[4])) {
    assert.ok(f.box.y1 < 0, "its body sticks out of the floor while it swims");
    assert.equal(f.hurts, false, "it bites from under the floor");
  }
  assert.ok(order[4] - order[3] >= 45, "the pool does not warn long enough");
  for (const f of frames.slice(order[3], order[4])) assert.ok(f.hazards.some((h) => h.pool && Math.abs((h.x0 + h.x1) / 2 - f.offset) < 0.1), "it boils with no pool above it");
  assert.ok(Math.abs(frames[order[3]].offset - 2) < 0.1, "it does not come up at the pilot");
  const after = frames.findIndex((f, i) => i > order[4] && f.state === "walk");
  assert.ok(after > 0 && frames[after].y < 0.1 && frames[after].sink === 0, "it does not land and walk on");
});

test("a wound sends the toxic pig under, and nothing hits it there; two quick shots still kill it", () => {
  const M = mobs(), run = (mob, state, limit = 400) => { for (let i = 0; i < limit; i += 1) if (mob.step(1 / 60, { near: false }).state === state) return true; return false; };
  const diver = M.create("toxic", { offset: 0, dir: 1 });
  diver.step(1 / 60, { near: false });
  diver.hit(-3); assert.equal(diver.hit(-3), false); // the laser takes two
  assert.ok(run(diver, "under"), "the wounded pig does not dive");
  assert.equal(diver.hit(-3), false); assert.equal(diver.hp, 2, "a shot reaches it under the floor");
  assert.ok(run(diver, "walk"), "it never comes back");
  diver.hit(-3); assert.equal(diver.hit(-3), true);
  const slow = M.create("toxic", { offset: 0, dir: 1 });
  slow.step(1 / 60, { near: false }); slow.hit(-3); slow.hit(-3);
  for (let i = 0; i < 30; i += 1) slow.step(1 / 60, { near: false });
  slow.hit(-3); assert.equal(slow.hit(-3), true, "the squat is not an opening");
});

test("the diver does not swim through a wall, and in a purple cell it stays above the floor", () => {
  const M = mobs(), solidAt = (x, y0, y1) => x >= 1 && x < 1.5 && y0 < 2 && y1 > 0;
  const mob = M.create("toxic", { offset: -1, dir: 1, chargeLimit: 6.5 });
  let dived = false;
  for (let i = 0; i < 1500; i += 1) {
    if (i === 30) mob.hit(-3);
    const f = mob.step(1 / 60, { near: true, targetOffset: 3, targetY: 0, solidAt });
    dived ||= f.state === "under";
    assert.ok(f.offset < 1, "it came out behind the wall");
  }
  assert.ok(dived);
  const { frames } = play(M, "toxic", { near: true, targetOffset: 2, targetY: 0 }, 12, { astral: true });
  assert.ok(frames.every((f) => f.sink === 0));
});

test("the toxic pig swells, then lobs acid where the pilot stands; the arc can be walked out of and leaves a puddle", () => {
  const M = mobs();
  const { frames } = play(M, "toxic", { near: true, targetOffset: 3, targetY: 0 }, 5, { spit: true });
  const turns = play(M, "toxic", { near: true, targetOffset: 3, targetY: 0 }, 14, { spit: true }).frames.map((f) => f.state);
  assert.ok(turns.indexOf("spit-tell") < turns.indexOf("dive") && turns.lastIndexOf("spit-tell") > turns.indexOf("leap"), "the spit and the dive do not take turns");
  const tell = frames.findIndex((f) => f.state === "spit-tell"), out = frames.findIndex((f) => f.state === "spit-rest");
  assert.ok(tell > 0 && out - tell >= 34, "no warning before the spit");
  for (const f of frames.slice(tell, out)) {
    assert.equal(f.hurts, false);
    assert.ok(f.charge && !f.hazards.some((h) => h.style === "acid"), "the glob hurts before it flies");
  }
  const globs = hazards(frames, "shell").filter((h) => h.style === "acid" && h.id === 1);
  assert.ok(globs.length >= 40, "the glob flies too fast to walk away: " + globs.length + " frames");
  assert.ok(Math.max(...globs.map((g) => g.y)) > 1.4, "it is not a lob");
  assert.ok(Math.abs(globs.at(-1).x - 3) < 0.5, "it does not land at the pilot");
  const land = globs.at(-1).i + 1;
  assert.equal(frames[land].splashes.length, 1);
  assert.ok(frames.slice(land, land + 5).some((f) => f.hazards.some((h) => h.kind === "puddle" && Math.abs((h.x0 + h.x1) / 2 - 3) < 0.5)), "no puddle where it fell");
});

test("the acid breaks on a wall, and a glob that hit a pilot is gone", () => {
  const M = mobs(), solidAt = (x, y0, y1) => x >= 1 && x < 1.5 && y1 > 1.3 && y0 < 9;
  const mob = M.create("toxic", { offset: -2, dir: 1, chargeLimit: 6.5, spit: true });
  let broke = false;
  for (let i = 0; i < 400; i += 1) {
    const f = mob.step(1 / 60, { near: true, targetOffset: 3, targetY: 0, solidAt });
    for (const h of f.hazards) if (h.style === "acid") assert.ok(h.x < 1, "the acid flew through the wall");
    broke ||= f.splashes.length > 0;
  }
  assert.ok(broke);
  const other = M.create("toxic", { offset: -2, dir: 1, chargeLimit: 6.5, spit: true });
  let glob = null;
  for (let i = 0; i < 400 && !glob; i += 1) glob = other.step(1 / 60, { near: true, targetOffset: 3, targetY: 0 }).hazards.find((h) => h.style === "acid");
  other.consumeShell(glob.id);
  assert.ok(!other.step(1 / 60, { near: true, targetOffset: 3, targetY: 0 }).hazards.some((h) => h.id === glob.id));
});

test("with nobody in sight the toxic pig stops, breathes and looks round; a pilot or a wound wakes it", () => {
  const M = mobs();
  const { frames } = play(M, "toxic", { near: false }, 14);
  assert.ok(play(M, "toxic", { near: true, targetOffset: 9, targetY: 0 }).frames.some((f) => f.state === "idle"), "a far pilot keeps it on its feet");
  const idle = frames.filter((f) => f.state === "idle"), first = frames.findIndex((f) => f.state === "idle");
  assert.ok(idle.length > 120 && frames.slice(first).some((f) => f.state === "walk"), "it never rests or never walks on");
  const rest = frames.slice(first, first + 150);
  assert.ok(rest.every((f) => f.offset === rest[0].offset), "it slides while it rests");
  assert.ok(new Set(rest.map((f) => f.facing)).size === 2, "it does not look round");
  assert.ok(Math.max(...rest.map((f) => f.pose)) > 0.05 && Math.min(...rest.map((f) => f.pose)) < -0.05, "it does not breathe");
  const mob = M.create("toxic", { offset: 0, dir: 1 }), step = (near) => mob.step(1 / 60, { near, targetOffset: 1, targetY: 0 });
  while (step(false).state !== "idle");
  assert.equal(step(true).state, "walk");
  while (step(false).state !== "idle");
  mob.hit(-3);
  let dived = false;
  for (let i = 0; i < 60; i += 1) dived ||= step(false).state === "dive-tell";
  assert.ok(dived, "a wounded sleeper does not dive");
});
