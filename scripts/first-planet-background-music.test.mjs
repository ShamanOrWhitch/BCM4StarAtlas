import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// BUG-038: the Tower preloads First Planet with live=false; gamepad A must not start its soundtrack there.
const embed = readFileSync(new URL("../mini-sim/first-planet/src/first-planet-embed.tsx", import.meta.url), "utf8");

test("a First Planet preloaded in the background never starts its music", () => {
  const play = embed.match(/const playTrack = \(audio[^]*?audio\.play\(\)/);
  assert.ok(play, "playTrack exists");
  assert.match(play[0], /if \(!audio \|\| !liveRef\.current/);
  assert.match(embed, /liveRef\.current = live;/);
});

test("going to the background pauses every planet track", () => {
  assert.match(embed, /if \(live\) \{ resumeWantedTrack\(\); return; \}\s*\[planetMusicRef\.current, raceMusicRef\.current, hackMusicRef\.current\]\.forEach\(\(audio\) => audio\?\.pause\(\)\)/);
});

test("Tower preload keeps compiling shaders and does not start the island", () => {
  const island = readFileSync(new URL("../mini-sim/first-planet/src/components/desert-island.tsx", import.meta.url), "utf8");
  const pad = readFileSync(new URL("../mini-sim/first-planet/src/game/gamepad.ts", import.meta.url), "utf8");
  assert.doesNotMatch(island, /warmup >= 2/);
  assert.match(island, /now - lastWarm < 500/);
  assert.match(island, /liveRef\.current \? phaseRef\.current : "gate"/);
  assert.match(island, /disabled=\{!live\}/);
  assert.match(pad, /closest\("\.is-preloading, \[hidden\]"\)/);
});


test("IDEA-064 uses one lazy training channel, swaps and releases selected MP3", async () => {
 const {trainingTracks,createTrainingChannel}=await import("../mini-sim/first-planet/src/game/bboy/training-music.ts");
 const list=trainingTracks([{name:"FP",url:"/FP.mp3"},{name:"duplicate",url:"/FP.mp3"},{name:"video",url:"/x.mp4"},{name:"ring",url:"/ring.mp3"}]);
 assert.deepEqual(list.map(x=>x.name),["FP","ring"]);
 const made=[];
 const channel=createTrainingChannel(url=>{const a={url,paused:true,plays:0,releases:0,pause(){this.paused=true;},removeAttribute(){this.releases++;},load(){},play(){this.plays++;this.paused=false;}};made.push(a);return a;});
 channel.select(list[0].url);assert.equal(made.length,0);
 const play=a=>a.play();channel.play(play);assert.equal(made.length,1);
 channel.select(list[0].url);channel.play(play);assert.equal(made.length,1);
 channel.select(list[1].url);assert.equal(made[0].paused,true);assert.equal(made[0].releases,1);
 channel.play(play);assert.equal(made.length,2);channel.pause();assert.equal(made[1].paused,true);
 channel.dispose();assert.equal(made[1].releases,1);
 assert.match(embed,/trainingActiveRef\.current = on/);
 assert.match(embed,/if \(liveRef\.current\) training\.play\(playTrack\)/);
});

test("P1 (owner 17.12): a refused play() retries once on the first tap, key or touch, only while live", () => {
  const retry = embed.match(/const retry = \(\) => \{[^]*?\};/);
  assert.ok(retry, "playTrack keeps a retry for a refused play()");
  assert.match(retry[0], /removeEventListener\(type, retry, true\)/, "the retry unhooks every input");
  assert.match(retry[0], /if \(liveRef\.current && audio\.paused\) audio\.play\(\)/, "a backgrounded planet stays silent");
  assert.match(embed, /\["pointerdown", "keydown", "touchend"\]\.forEach\(type => window\.addEventListener\(type, retry, \{ capture: true, once: true \}\)\)/);
});

test("BUG-033: the site's music switch mutes the island, race and SupaFlex tracks while they play", () => {
  const handler = embed.match(/const trainingMute = \(event: Event\) => \{[^]*?\n    \};/);
  assert.ok(handler, "mute handler exists");
  assert.match(handler[0], /training\.setMuted\(muted\)/);
  assert.match(handler[0], /\[planetAudio, raceAudio, hackAudio\]\.forEach\(\(audio\) => \{ if \(audio\) audio\.muted = muted; \}\)/);
  assert.match(embed, /window\.addEventListener\("bcm:game-music-mute", trainingMute\)/);
});

test("P1 (owner 17.12): a scene's music request made before the tracks exist is replayed, not lost", () => {
  // On a live mount the island/sphere [live] effect runs before this component's effect creates the Audio.
  assert.match(embed, /const wantedTrackRef = useRef<"planet" \| "race" \| "hack" \| null>\(null\);/);
  const resume = embed.match(/const resumeWantedTrack = \(\) => \{[^]*?\n  \};/);
  assert.ok(resume, "resumeWantedTrack exists");
  assert.match(resume[0], /if \(!wanted \|\| !liveRef\.current\) return;/, "a hidden planet stays silent (BUG-038)");
  assert.match(embed, /syncAmbience\(\);\s*resumeWantedTrack\(\);\s*return \(\) => \{/, "replayed right after the tracks are made");
  assert.match(embed, /if \(live\) \{ resumeWantedTrack\(\); return; \}/, "replayed when the planet lands");
  assert.match(embed, /const startPlanetMusic = \(\) => \{\s*wantedTrackRef\.current = "planet";/);
  assert.match(embed, /const startRaceMusic = \(\) => \{\s*wantedTrackRef\.current = "race";/);
  assert.match(embed, /wantedTrackRef\.current = on \? "hack" : "planet";/);
});
