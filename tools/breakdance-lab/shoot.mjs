/* global THREE */
// Breakdance Lab: a DeepMotion take (assets/breakdance/moves/<name>.glb) played beside the source video, frame for frame.
// Usage: BCM_QA_BROWSER_CHANNEL=brave node tools/breakdance-lab/shoot.mjs 99 "G:/StarAtlas Movie/break dance/99 720p.mp4"
// Output: .qa-artifacts/breakdance-lab/<name>.jpg (top row video, bottom row the mocap, 8 moments) and <name>.json (foot/hand heights).
import { qaBrowser } from "../qa-browser.mjs";
import { createServer } from "node:http";
import { createReadStream, statSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join, extname, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { cleanClip } from "./clean-clip.mjs";
import { withArmDirections } from "./arm-directions.mjs";

const [name = "99", video] = process.argv.slice(2);
const ROOT = resolve(new URL("../../", import.meta.url).pathname.replace(/^\/([A-Z]:)/, "$1"));
const OUT = join(ROOT, ".qa-artifacts/breakdance-lab");
mkdirSync(OUT, { recursive: true });
const { chromium } = await import("playwright");

const types = { ".js": "text/javascript", ".glb": "model/gltf-binary", ".mp4": "video/mp4", ".html": "text/html" };
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, "http://x").pathname);
  if (path === "/") { res.writeHead(200, { "Content-Type": "text/html" }); res.end("<html><body style='margin:0;background:#111'></body></html>"); return; }
  const file = path === "/video.mp4" && video ? video : join(ROOT, path);
  let size;
  try { size = statSync(file).size; } catch { res.writeHead(404); res.end(); return; }
  const type = types[extname(file)] || "application/octet-stream";
  const range = req.headers.range;
  if (range) {
    const [a, b] = range.replace("bytes=", "").split("-");
    const start = Number(a), end = b ? Number(b) : size - 1;
    res.writeHead(206, { "Content-Range": `bytes ${start}-${end}/${size}`, "Accept-Ranges": "bytes", "Content-Length": end - start + 1, "Content-Type": type });
    createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { "Content-Length": size, "Content-Type": type, "Accept-Ranges": "bytes" });
    createReadStream(file).pipe(res);
  }
});
await new Promise((r) => server.listen(0, r));
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ ...qaBrowser(), args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("pageerror", (e) => console.error("page:", e.message));
await page.goto(base + "/");
await page.addScriptTag({ url: base + "/mini-sim/assets/js/three.min.js" });
await page.addScriptTag({ url: base + "/mini-sim/assets/js/GLTFLoader.js" });

const result = await page.evaluate(async ({ glb, hasVideo }) => {
  window.__times = [];
  const N = 8, W = 320, H = 180;
  const sheet = document.createElement("canvas"); sheet.width = W * N; sheet.height = H * 2;
  const g = sheet.getContext("2d"); g.fillStyle = "#111"; g.fillRect(0, 0, sheet.width, sheet.height);
  const gltf = await new Promise((ok, bad) => new THREE.GLTFLoader().load(glb, ok, undefined, bad));
  const clip = gltf.animations[0];
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H);
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x30343c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
  const sun = new THREE.DirectionalLight(0xffffff, 0.8); sun.position.set(2, 4, 3); scene.add(sun);
  scene.add(new THREE.GridHelper(6, 12, 0x888888, 0x555555));
  const model = gltf.scene; scene.add(model);
  const box0 = new THREE.Box3().setFromObject(model);
  const k = 1.8 / Math.max(0.01, box0.max.y - box0.min.y); // DeepMotion rigs come in cm: stand the man 1.8 m tall
  model.scale.setScalar(k);
  const mixer = new THREE.AnimationMixer(model); mixer.clipAction(clip).play();
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100); camera.position.set(0, 1.0, 5.2); camera.lookAt(0, 0.8, 0);
  const bone = (n) => model.getObjectByName(n);
  const parts = ["hips_JNT", "head_JNT", "l_hand_JNT", "r_hand_JNT", "l_foot_JNT", "r_foot_JNT"];
  const v = hasVideo ? document.createElement("video") : null;
  if (v) { v.muted = true; v.src = "/video.mp4"; await new Promise((ok) => { v.onloadedmetadata = ok; }); }
  const track = [];
  // The compact clip for the Crew bodies (bboy/mocap.ts): pelvis, body turn, six limb directions in the body frame.
  const P = (n) => bone(n).getWorldPosition(new THREE.Vector3());
  const clipFrames = [];
  let legLen = 0, origin = null;
  const r = (x) => +x.toFixed(4);
  // Every frame for heights, so the floor and side checks see the whole take.
  const fps = 30, frames = Math.floor(clip.duration * fps);
  const wp = new THREE.Vector3();
  for (let f = 0; f <= frames; f += 1) {
    mixer.setTime(f / fps); model.updateMatrixWorld(true);
    const row = { t: +(f / fps).toFixed(3) };
    for (const p of parts) { bone(p).getWorldPosition(wp); row[p.replace("_JNT", "")] = [+wp.x.toFixed(3), +wp.y.toFixed(3), +wp.z.toFixed(3)]; }
    track.push(row);
    const hips = P("hips_JNT");
    const up = P("spine2_JNT").sub(hips).normalize();
    const left = P("l_upleg_JNT").sub(P("r_upleg_JNT"));
    left.sub(up.clone().multiplyScalar(left.dot(up))).normalize();
    const fwd = new THREE.Vector3().crossVectors(left, up).normalize();
    const basis = new THREE.Matrix4().makeBasis(left, up, fwd);
    const q = new THREE.Quaternion().setFromRotationMatrix(basis);
    const inv = q.clone().invert();
    const d = (a, b) => P(b).sub(P(a)).applyQuaternion(inv).normalize();
    if (!legLen) legLen = P("l_upleg_JNT").distanceTo(P("l_leg_JNT")) + P("l_leg_JNT").distanceTo(P("l_foot_JNT"));
    if (!origin) origin = hips.clone();
    const out = [r((hips.x - origin.x) / legLen), r(hips.y / legLen), r((hips.z - origin.z) / legLen), r(q.x), r(q.y), r(q.z), r(q.w)];
    for (const [a, b] of [["l_arm_JNT", "l_hand_JNT"], ["r_arm_JNT", "r_hand_JNT"], ["l_upleg_JNT", "l_leg_JNT"], ["r_upleg_JNT", "r_leg_JNT"], ["l_leg_JNT", "l_foot_JNT"], ["r_leg_JNT", "r_foot_JNT"]]) out.push(...d(a, b).toArray().map(r));
    clipFrames.push(out);
  }
  for (let i = 0; i < N; i += 1) {
    const t = (clip.duration * (i + 0.5)) / N;
    if (v) {
      v.currentTime = t; await new Promise((ok) => { v.onseeked = ok; setTimeout(ok, 4000); });
      g.drawImage(v, i * W, 0, W, H);
    }
    mixer.setTime(t); renderer.render(scene, camera);
    g.drawImage(renderer.domElement, i * W, H);
    g.fillStyle = "#ff0"; g.font = "16px sans-serif"; g.fillText(t.toFixed(1) + " s", i * W + 6, 18);
  }
  return { clip: { name: clip.name, fps, frames: clipFrames }, duration: clip.duration, tracks: clip.tracks.length, scale: k, jpg: sheet.toDataURL("image/jpeg", 0.85), track };
}, { glb: `/mini-sim/assets/breakdance/moves/${name}.glb`, hasVideo: Boolean(video) });

if (name === "99") {
  const sourceBvh = readFileSync(join(ROOT, "mini-sim/assets/breakdance/moves/99.bvh"), "utf8");
  const cleaned = cleanClip(withArmDirections(result.clip, sourceBvh));
  result.clip = cleaned.clip;
  writeFileSync(join(OUT, `${name}-cleanup.json`), JSON.stringify(cleaned.edits, null, 2));
}
writeFileSync(join(ROOT, `mini-sim/assets/breakdance/moves/${name}.clip.json`), JSON.stringify(result.clip));
writeFileSync(join(OUT, `${name}.jpg`), Buffer.from(result.jpg.split(",")[1], "base64"));

// The same take on the Crew bodies (bboy/mocap.ts with the island rig), one row per race, under the video row.
{
  const { createRequire } = await import("node:module");
  const planet = createRequire(join(ROOT, "mini-sim/first-planet/package.json"));
  const { build } = await import(pathToFileURL(planet.resolve("rolldown")).href);
  const bundle = join(OUT, "crew-lab.js");
  await build({ input: join(ROOT, "tools/breakdance-lab/crew-entry.ts"), cwd: join(ROOT, "mini-sim/first-planet"), output: { file: bundle, format: "iife" }, logLevel: "warn" });
  const crewPage = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  crewPage.on("pageerror", (e) => console.error("crew page:", e.message));
  await crewPage.goto(base + "/");
  await crewPage.addScriptTag({ path: bundle });
  const models = (process.env.BCM_CREW || "human/hahnemann_prototype.glb,profound/profound_prototype.glb,ustur/ustur_prototype.glb").split(",");
  const clipJson = JSON.parse(readFileSync(join(ROOT, `mini-sim/assets/breakdance/moves/${name}.clip.json`), "utf8"));
  const jpg = await crewPage.evaluate(async ({ models, clip, top, duration }) => {
    const N = 8, W = 320, H = 180;
    const times = Array.from({ length: N }, (_, i) => (duration * (i + 0.5)) / N);
    const c = document.createElement("canvas"); c.width = W * N; c.height = H * (models.length + 1);
    const g = c.getContext("2d");
    const img = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.src = src; });
    const head = await img(top);
    g.drawImage(head, 0, 0, W * N, H, 0, 0, W * N, H);
    for (let m = 0; m < models.length; m += 1) {
      const shots = await window.crewLab("/mini-sim/assets/mesh/characters 3d/" + models[m], clip, times, W, H);
      for (let i = 0; i < N; i += 1) g.drawImage(await img(shots[i]), i * W, (m + 1) * H);
      g.fillStyle = "#ff0"; g.font = "14px sans-serif"; g.fillText(models[m].split("/").pop(), 6, (m + 2) * H - 8);
    }
    return c.toDataURL("image/jpeg", 0.85);
  }, { models, clip: clipJson, top: result.jpg, duration: result.duration });
  writeFileSync(join(OUT, `${name}-crew.jpg`), Buffer.from(jpg.split(",")[1], "base64"));
}
const { track } = result;
const ys = (k) => track.map((r) => r[k][1]);
const summary = {
  duration: +result.duration.toFixed(2), tracks: result.tracks, frames: track.length,
  lowest: Math.min(...track.flatMap((r) => [r.l_hand[1], r.r_hand[1], r.l_foot[1], r.r_foot[1], r.head[1]])).toFixed(3),
  feetUpFrames: track.filter((r) => r.l_foot[1] > 0.5 && r.r_foot[1] > 0.5).length,
  headBelowHips: track.filter((r) => r.head[1] < r.hips[1]).length,
  handMinY: { l: Math.min(...ys("l_hand")).toFixed(3), r: Math.min(...ys("r_hand")).toFixed(3) },
};
writeFileSync(join(OUT, `${name}.json`), JSON.stringify({ summary, track }, null, 1));
console.log(JSON.stringify(summary, null, 1));
await browser.close();
server.close();
