// Owner 18-19.11.2026: "везде свои персонажи, на каждой планете"; "имена и
// роли меняются, и системы квестов — больше разнообразия". Each planet brings
// its own residents (names, roles, lines) and hands out its quests through a
// different mix of quest kinds, including a new "relay" (carry something from
// one resident to another). Played on the real island sim by keys.
import { test } from "node:test";
import assert from "node:assert/strict";
import { playIsland } from "./lib/first-planet-sim.mjs";

const SRC = new URL("../mini-sim/first-planet/src/", import.meta.url).href;
const content = await import(SRC + "game/island/content.ts").catch(() => null);
const terrain = await import(SRC + "game/island/terrain.ts");

/** Walk the sim to a point (teleport the feet: the test is about quests, not paths). */
function at(sim, p) {
  sim.x = p.x;
  sim.z = p.z;
  sim.y = terrain.footY(p.x, p.z, 0);
}

function talkThrough(sim, hold, tap) {
  tap("KeyE");
  for (let i = 0; i < 8 && sim.dialogue; i += 1) tap("KeyE");
}

/**
 * IDEA-006: the crystal of a quest is the home of a crab, so it can only be
 * taken while the crab sits above the sand. The test stands next to the crab,
 * waits for it to come up and takes it then.
 */
function catchCrab(sim, tap, index) {
  const crab = sim.herd.crabs[index];
  at(sim, { x: crab.x, z: crab.z });
  for (let i = 0; i < 60 * 90; i += 1) {
    sim.step(1 / 60);
    if (crab.phase !== "exposed") continue;
    at(sim, { x: crab.x, z: crab.z });
    sim.step(1 / 60);
    tap("KeyE");
    if (sim.crystals[index]) {
      // the catch opens its own dialogue; close it before the next catch
      for (let i = 0; i < 8 && sim.dialogue; i += 1) tap("KeyE");
      return true;
    }
  }
  return false;
}

test("finishing planet quests earns distinct stories that play at the TV on another planet", () => {
  const quests = [
    { planet: "fable", title: "НЛО4-2", file: "НЛО4-2.mp4" },
    { planet: "ioki", title: "Сказки Джа — Киев 2022 Some Trips", file: "Сказки-Джа-Киев-2022-Some-Trips.mp4" },
    { planet: "akenat", title: "Жил-был Нетужил", file: "Сказки-Джа-Глава-1-Жил-Был-Нетужил.mp4" },
    { planet: "opus", title: "Генератор", file: "генератор.mp4" },
  ];
  for (const [i, { planet, title }] of quests.entries()) {
    const { sim, hold, tap } = playIsland(20 + i, planet, { keepSave: i > 0 });
    const quest = content.planetContent(planet).residents.orr;
    at(sim, terrain.NPC.orr);
    talkThrough(sim, hold, tap);
    assert.equal(sim.quests.orr, "go");
    const spots = quest.kind === "relay" ? [terrain.NPC[quest.to]]
      : quest.kind === "collect" ? terrain.CRYSTALS : [terrain.KEY_SPOT];
    if (quest.kind === "collect") {
      for (let i = 0; i < terrain.CRYSTALS.length; i += 1) {
        assert.ok(catchCrab(sim, tap, i), `${planet}: the crab of the crystal ${i} was not caught`);
      }
    } else {
      for (const spot of spots) {
        at(sim, spot);
        talkThrough(sim, hold, tap);
      }
    }
    assert.ok(sim.ready("orr"));
    assert.ok(!sim.hud().tapes.some((tape) => tape.title === title), `${title} was given before turn-in`);
    at(sim, terrain.NPC.orr);
    talkThrough(sim, hold, tap);
    assert.equal(sim.quests.orr, "done");
    assert.equal(sim.hud().tapes.filter((tape) => tape.title === title).length, 1, `${planet} turn-in gives ${title}`);
    talkThrough(sim, hold, tap);
    assert.equal(sim.hud().tapes.filter((tape) => tape.title === title).length, 1, `${title} must be awarded once`);
  }
  const { sim, tap } = playIsland(999, "pearce", { keepSave: true });
  assert.equal(sim.quests.orr, "new", "the collection must not share quest progress");
  at(sim, terrain.STORY_BOX);
  for (const { title, file } of quests) {
    const tape = sim.hud().tapes.find((tape) => tape.title === title);
    assert.ok(tape, `${title} did not survive travel to another planet and seed`);
    assert.ok(sim.selectTape(tape.id));
    tap("KeyE");
    assert.equal(sim.tapePhase, "playing");
    assert.equal(sim.hud().watchingTape, true);
    tap("KeyE");
    assert.equal(sim.tapePhase, "paused");
    assert.equal(sim.hud().watchingTape, true, "pause holds the close-up");
    sim.x -= 1.6;
    assert.equal(sim.hud().watchingTape, false, "walking away restores the camera");
    at(sim, terrain.STORY_BOX);
    tap("KeyE");
    assert.equal(sim.tapePhase, "playing");
    assert.ok(decodeURIComponent(new URL(sim.tapeUrl).pathname).endsWith("/" + file));
  }
  assert.ok(sim.ejectTape());
  assert.equal(sim.hud().watchingTape, false);
});

test("a completed story quest in an old save grants its tape on return", () => {
  playIsland(35, "ioki");
  globalThis.localStorage.setItem("desert-island-v1-23-ioki", JSON.stringify({
    v: 2, crystals: [false, false, false], quests: { orr: "done" }, relay: { orr: true },
    tapes: ["ded"], selectedTape: "ded",
  }));
  const { sim } = playIsland(35, "ioki", { keepSave: true });
  assert.ok(sim.hud().tapes.some((tape) => tape.title === "Сказки Джа — Киев 2022 Some Trips"));
  assert.equal(sim.selectedTape, "ded", "the new reward must respect an already selected tape");
});

test("each planet has its own three residents, with names and roles", () => {
  assert.ok(content, "First Planet has no planet content: every planet has Sera, Orr and Lamp");
  const { planetContent } = content;
  const names = (id) => Object.values(planetContent(id).residents).map((r) => r.name);
  const twinsun = names("first");
  assert.deepEqual(twinsun, ["Сера Венн", "Орр-1", "Ламп"], "Twinsun must keep its residents");
  for (const id of ["fable", "opus"]) {
    const own = names(id);
    assert.equal(new Set(own).size, 3);
    for (const name of own) assert.ok(!twinsun.includes(name), `${id} copies the Twinsun resident ${name}`);
    for (const r of Object.values(planetContent(id).residents)) {
      assert.ok(r.role && r.role.length > 3, `${r.name} has no role`);
      assert.ok(r.title && r.offer.length && r.go.length && r.ready.length && r.done.length, `${r.name} has no full quest text`);
    }
  }
});

test("quest kinds are mixed differently on each planet, and the relay kind exists", () => {
  const { planetContent } = content;
  const mix = (id) => Object.values(planetContent(id).residents).map((r) => r.kind).join(",");
  const mixes = ["first", "fable", "opus"].map(mix);
  assert.equal(new Set(mixes).size, 3, `two planets hand out quests the same way: ${mixes.join(" | ")}`);
  const kinds = new Set(["first", "fable", "opus"].flatMap((id) => Object.values(planetContent(id).residents).map((r) => r.kind)));
  for (const k of ["collect", "fetch", "light", "relay"]) assert.ok(kinds.has(k), `no planet uses the quest kind ${k}`);
});

// 26.11.2026: Opus has its own residents and quests (layout.ts, D-115) and no relay quest any more;
// the relay is played on Fable, and Opus plays its beacon quest at its own places.
test("the relay quest is played by keys: offer, hand over to the other resident, turn in", () => {
  const { planetContent } = content;
  const { sim, hold, tap } = playIsland(7, "fable");
  const residents = planetContent("fable").residents;
  const [slot, giver] = Object.entries(residents).find(([, r]) => r.kind === "relay");
  const target = residents[giver.to];
  assert.ok(target, "the relay quest has no receiver");
  const spot = (s) => terrain.NPC[s];
  at(sim, spot(slot));
  talkThrough(sim, hold, tap);
  assert.equal(sim.quests[slot], "go", "talking to the relay giver does not start the quest");
  assert.equal(sim.ready(slot), false);
  at(sim, spot(giver.to));
  tap("KeyE");
  // The receiver names the thing in any case (карту / карта): match its stem.
  assert.match(sim.dialogue?.pages.join(" ") || "", new RegExp(giver.item.slice(0, 4), "i"), `${target.name} does not take the ${giver.item}`);
  talkThrough(sim, hold, tap);
  assert.equal(sim.ready(slot), true, "after the hand-over the relay quest is not ready to turn in");
  at(sim, spot(slot));
  talkThrough(sim, hold, tap);
  assert.equal(sim.quests[slot], "done");
  const hud = sim.hud();
  assert.ok(hud.quests.some((q) => q.title === giver.title), "the HUD lists another planet's quests");
});

test("on Opus the castle steward's beacons are lit by keys at Opus's own places, then the castle chest opens", () => {
  const { planetContent } = content;
  const { sim, hold, tap } = playIsland(7, "opus");
  const steward = planetContent("opus").residents.bulb;
  assert.equal(steward.kind, "light");
  at(sim, terrain.NPC.bulb);
  talkThrough(sim, hold, tap);
  assert.equal(sim.quests.bulb, "go", "talking to the steward does not start the beacons");
  // The beacons stand on the ridge path and the eastern plateau, far from the classic square.
  assert.ok(terrain.BRAZIERS.every((b) => Math.hypot(b.x, b.z - 8) > 12), "an Opus beacon stands on the classic square");
  terrain.BRAZIERS.forEach((b) => { at(sim, b); tap("KeyE"); talkThrough(sim, hold, tap); });
  assert.equal(sim.ready("bulb"), true, "two lit beacons do not finish the steward's quest");
  at(sim, terrain.NPC.bulb);
  talkThrough(sim, hold, tap);
  assert.equal(sim.quests.bulb, "done");
  at(sim, terrain.CHEST);
  tap("KeyE");
  assert.match(sim.dialogue?.pages.join(" ") || "", /замков/i, "the castle chest does not open");
  assert.ok(sim.hud().quests.some((q) => q.title === steward.title));
});

test("progress is kept per planet", () => {
  const a = playIsland(7, "opus");
  a.sim.quests.sera = "done";
  a.sim.persist();
  const b = playIsland(7, "fable", { keepSave: true });
  assert.equal(b.sim.quests.sera, "new", "finishing a quest on Opus finishes it on Fable too");
});

const {planetQuestCard,QUEST_CARD_PLANETS}=await import(SRC+"game/island/quest-card.ts");
test("five planet cards use registered ids, real quest slots and existing reward records",async()=>{
  const vm=await import("node:vm"),fs=await import("node:fs");
  const registry=vm.createContext({});
  vm.runInContext(fs.readFileSync(new URL("../mini-sim/assets/js/planet-ids.js",import.meta.url),"utf8"),registry);
  assert.equal(QUEST_CARD_PLANETS.length,5);
  const ids=new Set();
  for(const planet of QUEST_CARD_PLANETS){
    assert.equal(registry.BCMPlanetIds.idFrom(planet),planet);
    const {sim}=playIsland(81,planet);
    const card=sim.hud().questCard;
    assert.ok(card);assert.equal(card.planet,planet);assert.ok(!ids.has(card.id));ids.add(card.id);
    assert.equal(card.title,sim.content.residents[card.slot].title);
    assert.ok(card.steps.length>=3&&card.steps.length<=5);
    assert.equal(card.completed,0);
  }
  assert.equal(planetQuestCard("first",{quests:{orr:"new"},ready:()=>false,tapes:[]}),null);
});
test("Fable live quest card follows offer, handover, turn-in and existing cassette exactly once",()=>{
  const {sim,hold,tap}=playIsland(82,"fable");
  const giver=sim.content.residents.orr;
  assert.equal(sim.hud().questCard.completed,0);
  at(sim,terrain.NPC.orr);talkThrough(sim,hold,tap);
  assert.equal(sim.hud().questCard.completed,1);
  at(sim,terrain.NPC[giver.to]);talkThrough(sim,hold,tap);
  assert.equal(sim.hud().questCard.completed,2);
  at(sim,terrain.NPC.orr);talkThrough(sim,hold,tap);
  assert.equal(sim.hud().questCard.completed,4);
  assert.equal(sim.hud().tapes.filter(t=>t.title==="НЛО4-2").length,1);
  const restored=playIsland(82,"fable",{keepSave:true}).sim;
  assert.equal(restored.hud().questCard.completed,4);
});


test("Twinsun stock rock and shrub alternatives preserve the old seed and one role budget",async()=>{
  const {desertScatterVariant,scatterVariantFits}=await import("../mini-sim/first-planet/src/game/island/planet-props.ts");
  const rocks=Array.from({length:4},(_,seed)=>desertScatterVariant("first",1,seed));
  assert.deepEqual(rocks,["desert_details/rocks_sandstone.glb","desert_details/cairn_low.glb","desert_details/cairn_tall.glb","desert_details/cairn_wide.glb"]);
  assert.equal(desertScatterVariant("first",3,0),"desert_details/shrub_sage.glb");
  assert.equal(desertScatterVariant("first",3,4),"desert_details/shrub_green.glb");
  for(const planet of ["akenat","ioki","pearce","fable","opus"])assert.equal(desertScatterVariant(planet,1,3),undefined);
  assert.equal(desertScatterVariant("first",1,3),desertScatterVariant("first",1,3));
  assert.ok(scatterVariantFits(6,700,400));assert.ok(!scatterVariantFits(6,850,400));
});


test("island placement audit rejects penetration across batches, accepts surface contact and separate heights",async()=>{
 const {createPlacementAudit,overlapVolume}=await import("../mini-sim/first-planet/src/game/island/placement-audit.ts");
 const audit=createPlacementAudit(),box=(x,y,z)=>({min:{x,y,z},max:{x:x+2,y:y+2,z:z+2}});
 assert.equal(audit.reserve("landmark",box(0,0,0)),true);
 assert.equal(audit.reserve("tree",box(1,0,1)),false);
 assert.equal(audit.reserve("rock",box(2,0,0)),true);
 assert.equal(audit.reserve("high platform",box(0,3,0)),true);
 assert.equal(overlapVolume(box(0,0,0),box(0,2,0)),0);
 const report=audit.report();assert.equal(report.placed.length,3);assert.equal(report.rejected[0].against,"landmark");assert.equal(report.rejected[0].name,"tree");assert.equal(report.rejected[0].overlap,2);
 report.placed[0].bounds.min.x=100;assert.equal(audit.report().placed[0].bounds.min.x,0);
});

test("Twinsun escort: proximity, walking, separation, safe arrival, reward once and save",async()=>{
 const {ESCORT_ROUTE,escortPosition,ESCORT_REWARD}=await import(SRC+"game/island/escort.ts");
 const {sim,tap}=playIsland(782,"first");
 at(sim,ESCORT_ROUTE[0]);talkThrough(sim,null,tap);
 assert.equal(sim.escort.phase,"escort");
 const before=sim.coins;
 const p=escortPosition(sim.escort);
 at(sim,{x:p.x,z:p.z+15});
 for(let i=0;i<60;i++)sim.step(1/60);
 assert.equal(sim.escort.distance,0);
 for(let i=0;i<2400&&sim.escort.phase==="escort";i++){
   const q=escortPosition(sim.escort);
   at(sim,{x:q.x,z:Math.min(24,q.z+2)});
   sim.step(1/60);
 }
 assert.equal(sim.escort.phase,"safe");
 assert.equal(sim.coins,before+ESCORT_REWARD);
 sim.persist();
 const again=playIsland(782,"first",{keepSave:true}).sim;
 assert.equal(again.escort.phase,"safe");
 assert.equal(again.coins,before+ESCORT_REWARD);
 for(let i=0;i<60;i++)again.step(1/60);
 assert.equal(again.coins,before+ESCORT_REWARD);
 assert.equal(playIsland(783,"pearce").sim.escort,null);
});

test("A9: the island gate announces the selected course and E still starts departure", async () => {
  const { raceModeFor, saveRaceKind } = await import(SRC + "game/race-modes.ts");
  for (const planet of ["first", "pearce", "ioki", "fable", "opus", "akenat"]) {
    for (const kind of ["laps", "slalom", "derby", "elimination"]) {
      globalThis.localStorage.clear();
      saveRaceKind(planet, kind);
      const { sim, tap } = playIsland(7, planet, { keepSave: true });
      at(sim, terrain.RING);
      sim.refreshPrompt();
      assert.equal(sim.prompt, "E — гонка · " + raceModeFor(planet, 1, kind).map);
      tap("KeyE");
      assert.equal(sim.depart, true);
    }
  }
});
