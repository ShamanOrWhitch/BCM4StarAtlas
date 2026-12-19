// Owner, live site 16.11.2026, Shoal Race: "текстуры трассы не подключены, хотя
// они там есть, ищи в mesh" and "нету вариантов: двигатель работает или нет".
// The track pieces in mini-sim/assets/mesh (coast_straight.glb: dark asphalt, a
// dashed yellow centre line, kerbs; colours in the vertices) define the look of
// the race road, and a race ship has a running form and a rest form.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import "./lib/first-planet-sim.mjs"; // resolves "@/..." and extensionless imports

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8");
const SKIN = new URL("mini-sim/first-planet/src/game/track-skin.ts", ROOT);

/** POSITION and COLOR_0 of the piece, as the file stores them (colours 0..1). */
function piece(name) {
  const buf = readFileSync(new URL(`mini-sim/assets/mesh/${name}.glb`, ROOT));
  const jsonLength = buf.readUInt32LE(12);
  const json = JSON.parse(buf.subarray(20, 20 + jsonLength).toString("utf8"));
  const bin = buf.subarray(20 + jsonLength + 8);
  const prim = json.meshes[0].primitives[0];
  const read = (index) => {
    const acc = json.accessors[index];
    const view = json.bufferViews[acc.bufferView];
    const size = { 5126: 4, 5123: 2, 5121: 1 }[acc.componentType];
    const n = { VEC3: 3, VEC4: 4 }[acc.type];
    const stride = view.byteStride || n * size;
    const base = (view.byteOffset || 0) + (acc.byteOffset || 0);
    const out = new Float32Array(acc.count * n);
    for (let i = 0; i < acc.count; i += 1) {
      for (let c = 0; c < n; c += 1) {
        const o = base + stride * i + c * size;
        out[i * n + c] = size === 4 ? bin.readFloatLE(o) : size === 2 ? bin.readUInt16LE(o) / 65535 : bin.readUInt8(o) / 255;
      }
    }
    return { data: out, size: n };
  };
  return { position: read(prim.attributes.POSITION), color: read(prim.attributes.COLOR_0) };
}

/** A closed oval, sampled like track.ts samples a track. */
function oval(halfWidth = 6.5, turn = 1) {
  const samples = [];
  const n = 240;
  const rx = 80;
  const rz = 50;
  let s = 0;
  let px = rx;
  let pz = 0;
  for (let i = 0; i < n; i += 1) {
    const a = turn * (i / n) * Math.PI * 2;
    const x = Math.cos(a) * rx;
    const z = Math.sin(a) * rz;
    if (i) s += Math.hypot(x - px, z - pz);
    px = x;
    pz = z;
    const tx = -Math.sin(a) * rx * turn;
    const tz = Math.cos(a) * rz * turn;
    const tl = Math.hypot(tx, tz);
    // Same frame as track.ts: the normal is the tangent turned left (nx = -tz, nz = tx).
    samples.push({ x, z, nx: -tz / tl, nz: tx / tl, s });
  }
  const last = samples[n - 1];
  return { samples, length: s + Math.hypot(samples[0].x - last.x, samples[0].z - last.z), halfWidth };
}

test("the race road takes its look from the coast track piece in the mesh folder", () => {
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(read("mini-sim/first-planet/src/game/track-skin.ts"), /coast_straight\.glb/);
  assert.match(world, /trackSkinFile\(scenery\.id, !!track\.heightAt\)/);
  assert.match(world, /const trackPieceUrl = propUrl\(file\)/);
  assert.match(world, /readTrackSkin\(/);
  assert.match(world, /skinnedRoad\(/);
});

test("the coast piece reads as dark asphalt with kerbs and a dashed yellow centre line", async () => {
  assert.ok(existsSync(SKIN), "there is no reader for the track pieces");
  const { readTrackSkin } = await import(SKIN.href);
  const { position, color } = piece("coast_straight");
  const skin = readTrackSkin(position.data, color.data, color.size);
  const rgb = (c) => c.map((v) => Math.round(v * 255));
  assert.deepEqual(rgb(skin.surface), [54, 58, 58]);
  assert.deepEqual(rgb(skin.kerb), [180, 156, 113]);
  assert.deepEqual(rgb(skin.line), [238, 218, 151]);
  // Proportions in road widths (the piece is 2 m wide and 4 m long).
  assert.ok(Math.abs(skin.kerbWidth - 0.06) < 0.005, `kerb width ${skin.kerbWidth}`);
  assert.ok(Math.abs(skin.kerbHeight - 0.045) < 0.005, `kerb height ${skin.kerbHeight}`);
  assert.ok(Math.abs(skin.dashLength - 0.225) < 0.01, `dash length ${skin.dashLength}`);
  assert.ok(Math.abs(skin.dashPeriod - 0.5) < 0.01, `dash period ${skin.dashPeriod}`);
  // The desert piece has no centre line; that is a look too, not an error.
  const desert = piece("desert_straight");
  const sand = readTrackSkin(desert.position.data, desert.color.data, desert.color.size);
  assert.equal(sand.line, null);
  assert.deepEqual(rgb(sand.surface), [200, 151, 85]);
});

test("the skinned road has asphalt, two raised kerbs and centre dashes along the whole lap", async () => {
  assert.ok(existsSync(SKIN), "there is no reader for the track pieces");
  const { readTrackSkin, skinnedRoad } = await import(SKIN.href);
  const { position, color } = piece("coast_straight");
  const skin = readTrackSkin(position.data, color.data, color.size);
  const track = oval();
  const road = skinnedRoad(track, skin, 1.52);
  assert.equal(road.position.length, road.color.length);
  assert.ok(road.index.length % 3 === 0 && Math.max(...road.index) < road.position.length / 3);
  const near = (i, c) => Math.abs(road.color[i * 3] - c[0]) < 0.004 && Math.abs(road.color[i * 3 + 1] - c[1]) < 0.004 && Math.abs(road.color[i * 3 + 2] - c[2]) < 0.004;
  const count = road.position.length / 3;
  let asphalt = 0;
  let line = 0;
  let kerbLeft = 0;
  let kerbRight = 0;
  let kerbTop = -Infinity;
  for (let i = 0; i < count; i += 1) {
    const x = road.position[i * 3];
    const y = road.position[i * 3 + 1];
    const z = road.position[i * 3 + 2];
    if (near(i, skin.surface)) asphalt += 1;
    if (near(i, skin.line)) {
      line += 1;
      // Dashes lie on the centre line of the oval: (x/80)^2 + (z/50)^2 = 1.
      assert.ok(Math.abs((x / 80) ** 2 + (z / 50) ** 2 - 1) < 0.02, "a dash is off the centre line");
    }
    if (near(i, skin.kerb)) {
      kerbTop = Math.max(kerbTop, y);
      if ((x / 80) ** 2 + (z / 50) ** 2 > 1) kerbRight += 1;
      else kerbLeft += 1;
    }
  }
  assert.ok(asphalt > 400, "no asphalt surface");
  assert.ok(kerbLeft > 400 && kerbRight > 400, `kerbs must run on both sides (inner ${kerbLeft}, outer ${kerbRight} vertices)`);
  assert.ok(kerbTop > 1.52 + 0.1 && kerbTop < 1.52 + 0.4, `kerb top at ${(kerbTop - 1.52).toFixed(2)} m above the road`);
  // Dashes cover the lap: about one per 6.5 m on a 13 m road.
  const dashes = line / 8; // each dash is drawn with 8 vertices or more
  assert.ok(dashes >= track.length / (skin.dashPeriod * 13) * 0.8, `only about ${dashes.toFixed(0)} dashes on a ${track.length.toFixed(0)} m lap`);
});

test("the road faces up whichever way the lap runs (a road facing down is invisible from above)", async () => {
  const { readTrackSkin, skinnedRoad } = await import(SKIN.href);
  const { position, color } = piece("coast_straight");
  const skin = readTrackSkin(position.data, color.data, color.size);
  const forward = oval(6.5, 1);
  const back = oval(6.5, -1);
  for (const [name, track] of [["as sampled", forward], ["reversed", back]]) {
    const road = skinnedRoad(track, skin, 1.52);
    let up = 0;
    let down = 0;
    for (let t = 0; t < road.index.length; t += 3) {
      const [a, b, c] = [road.index[t], road.index[t + 1], road.index[t + 2]].map((i) => [road.position[i * 3], road.position[i * 3 + 1], road.position[i * 3 + 2]]);
      const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const ny = e1[2] * e2[0] - e1[0] * e2[2];
      const flat = Math.abs(a[1] - b[1]) < 1e-6 && Math.abs(a[1] - c[1]) < 1e-6;
      if (!flat) continue; // kerb faces are checked by eye in Planet Lab
      if (ny > 0) up += 1;
      else if (ny < 0) down += 1;
    }
    assert.ok(up > 400, `${name}: no road surface faces up`);
    assert.equal(down, 0, `${name}: ${down} road triangles face down and cannot be seen from above (${up} face up)`);
  }
  // The plain ribbon used before the piece loads must face up too.
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world, /faceUp\(/,"the plain road ribbon is built without checking which way it faces");
});

test("a race ship has a running form and a rest form", async () => {
  const ships = await import(new URL("mini-sim/first-planet/src/game/ships.ts", ROOT).href);
  assert.ok(Array.isArray(ships.RACE_SHIP_FORMS), "the race loads one form per ship: the engine never reads as off");
  assert.ok(ships.RACE_SHIP_FORMS.length >= 3);
  let twoForms = 0;
  for (const form of ships.RACE_SHIP_FORMS) {
    assert.ok(existsSync(new URL("mini-sim/assets/mesh/" + form.running, ROOT)), form.running + " is missing");
    assert.ok(existsSync(new URL("mini-sim/assets/mesh/" + form.rest, ROOT)), form.rest + " is missing");
    if (form.rest !== form.running) twoForms += 1;
  }
  assert.ok(twoForms >= 3, `only ${twoForms} race ships have a separate rest model`);
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world, /engineOn/, "the race never switches a ship between its running and rest forms");
});


test("desert and ice flat laps select the real texture-free tiles without the coast centre dashes", async()=>{
  const {trackSkinFile,readTrackSkin,skinnedRoad}=await import(SKIN.href);
  for(const [look,name,size,rgb] of [["desert","desert_straight",1860,[200,151,85]],["ice","ice_straight",1856,[81,141,177]]]){
    assert.equal(trackSkinFile(look,false),name+".glb");
    assert.equal(trackSkinFile(look,true),"coast_straight.glb");
    const buf=readFileSync(new URL("mini-sim/assets/mesh/"+name+".glb",ROOT));
    const d=JSON.parse(buf.subarray(20,20+buf.readUInt32LE(12)).toString());
    assert.equal(buf.length,size);assert.equal(d.images?.length??0,0);
    assert.equal(d.meshes.flatMap(m=>m.primitives).reduce((n,p)=>n+d.accessors[p.indices??p.attributes.POSITION].count/3,0),36);
    const {position,color}=piece(name);
    const skin=readTrackSkin(position.data,color.data,color.size);
    assert.equal(skin.line,null);assert.deepEqual(skin.surface.map(v=>Math.round(v*255)),rgb);
    const track=oval(), road=skinnedRoad(track,skin,1.52);
    assert.equal(road.index.length,track.samples.length*6*5,"no unnecessary centre-line geometry");
  }
  assert.equal(trackSkinFile("lava",false),"coast_straight.glb");
  assert.equal(trackSkinFile("coast",false),"coast_straight.glb");
  const world=read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world,/if \(activeTrackSkinFile === file\) trackSkinDirty = true/);
  assert.match(world,/const trackSkin = trackSkins.get\(file\) \?\? null/);
  assert.match(world,/finally \{ disposeRaw\(gltf.scene\); \}/);
});

// Owner 17.12: «стыки между кусками дороги, в том числе у арки». The start line was 0.5 m stripes painted into
// road vertices one sample apart: one smeared pale band under the arch. Now it is its own textured strip.
test("the start line is a crisp checker strip on the road under the arch, not stripes smeared into the road colours", async () => {
  const { readTrackSkin, skinnedRoad, startLine } = await import(SKIN.href);
  const { position, color } = piece("coast_straight");
  const skin = readTrackSkin(position.data, color.data, color.size);
  const track = oval();
  // The road itself carries no start paint any more: every surface vertex near s=0 has the surface colour.
  const road = skinnedRoad(track, skin, 1.52);
  for (let i = 0; i < 6; i += 1) {
    const c = [road.color[i * 3], road.color[i * 3 + 1], road.color[i * 3 + 2]];
    assert.ok(c.every((v, k) => Math.abs(v - skin.surface[k]) < 0.004), `road vertex ${i} at the line is painted ${c}`);
  }
  // A land under the lap: the strip follows it, a hair above the road.
  const hilly = { ...track, heightAt: (x, z) => 0.02 * x + 0.01 * z };
  const line = startLine(hilly, 1.52, 5.5);
  const count = line.position.length / 3;
  assert.equal(line.uv.length / 2, count);
  assert.ok(line.index.length >= 6 && Math.max(...line.index) < count);
  const s0 = track.samples[0];
  let widthMin = Infinity, widthMax = -Infinity, along = 0;
  for (let i = 0; i < count; i += 1) {
    const x = line.position[i * 3], y = line.position[i * 3 + 1], z = line.position[i * 3 + 2];
    const lift = y - 1.52 - hilly.heightAt(x, z);
    assert.ok(lift > 0.005 && lift < 0.08, `start line ${lift.toFixed(3)} m above the road`);
    const off = (x - s0.x) * s0.nx + (z - s0.z) * s0.nz;
    widthMin = Math.min(widthMin, off); widthMax = Math.max(widthMax, off);
    along = Math.max(along, Math.abs((x - s0.x) * s0.nz - (z - s0.z) * s0.nx));
  }
  assert.ok(Math.abs(widthMin + 5.5) < 0.2 && Math.abs(widthMax - 5.5) < 0.2, `line spans ${widthMin.toFixed(2)}..${widthMax.toFixed(2)} across`);
  assert.ok(along > 0.5 && along < 1, `line depth ±${along.toFixed(2)} m along the road`);
  // Faces up (seen from above), and the checker covers it once: u 0..1 across, v 0..1 along.
  for (let t = 0; t < line.index.length; t += 3) {
    const [a, b, c] = [line.index[t] * 3, line.index[t + 1] * 3, line.index[t + 2] * 3];
    const p = line.position;
    const ny = (p[b + 2] - p[a + 2]) * (p[c] - p[a]) - (p[b] - p[a]) * (p[c + 2] - p[a + 2]);
    assert.ok(ny >= 0, "a start-line triangle faces down");
  }
  assert.equal(Math.min(...line.uv), 0);
  assert.equal(Math.max(...line.uv), 1);
  // The race draws it in world.ts under the arch, and the old smeared stripes are gone.
  const world = read("mini-sim/first-planet/src/game/world.ts");
  assert.match(world, /startLine\(track, ROAD_Y/);
  assert.doesNotMatch(world, /startStripe/);
});

// Owner 17.12 «стыки между кусками дороги»: Fable's lap is a figure eight. At the crossing the raised kerbs and
// centre dashes of one branch ran across the asphalt of the other: grey ridges and stray dashes mid-crossing.
function figureEight(halfWidth = 6.5) {
  const samples = [];
  const n = 400;
  const pts = [];
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * Math.PI * 2;
    pts.push([Math.cos(a) * 120, Math.sin(a) * Math.cos(a) * 120]);
  }
  let s = 0;
  for (let i = 0; i < n; i += 1) {
    const [x, z] = pts[i];
    if (i) s += Math.hypot(x - pts[i - 1][0], z - pts[i - 1][1]);
    const [bx, bz] = pts[(i + 1) % n];
    const [ax, az] = pts[(i + n - 1) % n];
    const tl = Math.hypot(bx - ax, bz - az);
    const tx = (bx - ax) / tl;
    const tz = (bz - az) / tl;
    samples.push({ x, z, tx, tz, nx: -tz, nz: tx, s });
  }
  const last = pts[n - 1];
  return { samples, length: s + Math.hypot(pts[0][0] - last[0], pts[0][1] - last[1]), halfWidth };
}

test("where the lap crosses itself the road is one open crossing: no kerb or dash of one branch on the other", async () => {
  const { readTrackSkin, skinnedRoad } = await import(SKIN.href);
  const { position, color } = piece("coast_straight");
  const skin = readTrackSkin(position.data, color.data, color.size);
  const track = figureEight();
  const road = skinnedRoad(track, skin, 1.52);
  const near = (i, c) => Math.abs(road.color[i * 3] - c[0]) < 0.004 && Math.abs(road.color[i * 3 + 1] - c[1]) < 0.004 && Math.abs(road.color[i * 3 + 2] - c[2]) < 0.004;
  // Distance from a point to the centre line of the lap, counting only parts of the lap far along the road.
  const farCentre = (x, z, s) => {
    let best = Infinity;
    for (const p of track.samples) {
      const d = Math.abs(p.s - s);
      if (Math.min(d, track.length - d) < 4 * track.halfWidth + 8) continue;
      best = Math.min(best, Math.hypot(p.x - x, p.z - z));
    }
    return best;
  };
  const nearestS = (x, z) => {
    let best = Infinity, s = 0;
    for (const p of track.samples) { const d = Math.hypot(p.x - x, p.z - z); if (d < best) { best = d; s = p.s; } }
    return s;
  };
  let kerbOnOther = 0, lineOnOther = 0, kerbs = 0, lines = 0;
  for (let t = 0; t < road.index.length; t += 3) {
    const v = [road.index[t], road.index[t + 1], road.index[t + 2]];
    const x = v.reduce((a, i) => a + road.position[i * 3], 0) / 3;
    const z = v.reduce((a, i) => a + road.position[i * 3 + 2], 0) / 3;
    const kerb = v.every((i) => near(i, skin.kerb));
    const line = v.every((i) => near(i, skin.line));
    if (!kerb && !line) continue;
    // Triangles of the other branch lie within the asphalt of that branch (inside the kerbs, 0.3 m margin).
    const onOther = farCentre(x, z, nearestS(x, z)) < track.halfWidth - 0.3;
    if (kerb) { kerbs += 1; if (onOther) kerbOnOther += 1; }
    if (line) { lines += 1; if (onOther) lineOnOther += 1; }
  }
  assert.ok(kerbs > 800 && lines > 40, `the rest of the lap keeps its kerbs (${kerbs}) and dashes (${lines})`);
  assert.equal(kerbOnOther, 0, `${kerbOnOther} kerb triangles run across the other branch at the crossing`);
  assert.equal(lineOnOther, 0, `${lineOnOther} dash triangles lie across the other branch at the crossing`);
});
