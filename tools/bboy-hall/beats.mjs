#!/usr/bin/env node
// IDEA-156: studies the hall's tracks once and writes first-planet/beats/<name>.json (tempo and accents).
// Run it again after a track is replaced or added (and add the name to CHARTED in track-rhythm.ts).
// The mp3 files are only read. The browser is used as the mp3 decoder.
//   BCM_QA_BROWSER_CHANNEL=brave node tools/bboy-hall/beats.mjs [name ...]
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium } from "playwright";
import "../../scripts/lib/first-planet-sim.mjs";
const { analyzeRhythm } = await import("../../mini-sim/first-planet/src/game/bboy/rhythm.ts");
const { followChart, packChart } = await import("../../mini-sim/first-planet/src/game/bboy/track-rhythm.ts");
const mini = new URL("../../mini-sim/", import.meta.url), out = new URL("first-planet/beats/", mini);
const files = { supaflex: "assets/supaflex.mp3", tower: "tower/assets/tower.mp3", fp: "first-planet/audio/FP.mp3", desertrace: "first-planet/audio/desertrace.mp3" };
const names = process.argv.slice(2).length ? process.argv.slice(2) : Object.keys(files);
let pcm = null;
const server = createServer((req, res) => {
  const name = req.url.slice(1);
  if (req.method === "POST") { const parts = []; req.on("data", (d) => parts.push(d)); req.on("end", () => { pcm = Buffer.concat(parts); res.end(); }); return; }
  if (files[name]) return res.end(readFileSync(new URL(files[name], mini)));
  res.setHeader("content-type", "text/html"); res.end("<p>beats");
});
await new Promise((ok) => server.listen(0, "127.0.0.1", ok));
const browser = await chromium.launch({ ...qaBrowser() });
try {
  mkdirSync(out, { recursive: true });
  for (const name of names) {
    // A page per track gives the decoder's memory back before the next one.
    const page = await browser.newPage(); await page.goto(`http://127.0.0.1:${server.address().port}/`);
    const { rate, duration } = await page.evaluate(async (name) => {
      const audio = await new OfflineAudioContext(1, 1, 16000).decodeAudioData(await (await fetch("/" + name)).arrayBuffer());
      await fetch("/" + name, { method: "POST", body: audio.getChannelData(0).slice() });
      return { rate: audio.sampleRate, duration: audio.duration };
    }, name);
    await page.close();
    const samples = new Float32Array(new Uint8Array(pcm).buffer);
    const chart = followChart(analyzeRhythm(samples, rate, name, 1800));
    if (!chart) { console.log(name, "no clear tempo, no chart written"); continue; }
    const text = JSON.stringify(packChart({ ...chart, duration }));
    writeFileSync(new URL(name + ".json", out), text + "\n");
    console.log(name, chart.bpm, "BPM", duration.toFixed(1) + " s", "steps", chart.lanes.kick.length, "hands", chart.lanes.melody.length, (text.length / 1024).toFixed(0) + " KB");
  }
} finally { await browser.close(); server.close(); }
