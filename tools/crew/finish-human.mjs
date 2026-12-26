/**
 * The human figure brought to a finished look (IDEA-160 D5): a sculpted face with eyes, lips and ears, five fingers, limbs that
 * stay whole when they bend, a body under the vest. joint-split.mjs calls it last. Every joint keeps its name, its place and its
 * parent, so the walks, the dances and the poses fit as before. Colours come from the figure itself: Hahnemann and
 * Ja Victorn share the shape and keep their own suits.
 */
import { ball, rod, join, cut, surfaceZ, solid, tube, egg, faceted, merge, mix, shade } from "./sculpt.mjs";

const dist = (x, y) => Math.sqrt(x * x + y * y);
const TYPES = { 5121: [1, "readUInt8", 255], 5123: [2, "readUInt16LE", 65535], 5125: [4, "readUInt32LE", 1], 5126: [4, "readFloatLE", 1] };
const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4 };

function open(glb) {
  const n = glb.readUInt32LE(12), j = JSON.parse(glb.subarray(20, 20 + n).toString("utf8")), bin = glb.subarray(28 + n);
  const read = (i) => {
    const a = j.accessors[i], v = j.bufferViews[a.bufferView], [b, fn, max] = TYPES[a.componentType], c = SIZE[a.type], step = v.byteStride || b * c;
    return Array.from({ length: a.count }, (_, r) => Array.from({ length: c }, (_, k) => bin[fn]((v.byteOffset || 0) + (a.byteOffset || 0) + r * step + k * b) / (a.normalized ? max : 1)));
  };
  const parts = new Map();
  const walk = (i, parent, base) => {
    const o = j.nodes[i], place = base.map((x, k) => x + (o.translation?.[k] || 0));
    const pr = o.mesh === undefined ? null : j.meshes[o.mesh].primitives[0];
    const mesh = pr && { pos: read(pr.attributes.POSITION).map((p) => p.map((x, k) => x + place[k])), col: read(pr.attributes.COLOR_0).map((c) => c.slice(0, 3)), idx: read(pr.indices).map((r) => r[0]) };
    parts.set(o.name, { parent, place, mesh });
    (o.children || []).forEach((c) => walk(c, o.name, place));
  };
  j.scenes[j.scene || 0].nodes.forEach((i) => walk(i, null, [0, 0, 0]));
  return parts;
}

function save(parts) {
  const j = { asset: { version: "2.0", generator: "BCM tools/crew/joint-split.mjs" }, scene: 0, scenes: [{ nodes: [] }], nodes: [], materials: [{ name: "cloth_and_skin", pbrMetallicRoughness: { metallicFactor: 0, roughnessFactor: .8 } }], meshes: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = []; let size = 0;
  const add = (buf, target, accessor) => { j.bufferViews.push({ buffer: 0, byteOffset: size, byteLength: buf.length, target }); const pad = Buffer.alloc((4 - buf.length % 4) % 4); chunks.push(buf, pad); size += buf.length + pad.length; return j.accessors.push({ bufferView: j.bufferViews.length - 1, ...accessor }) - 1; };
  const floats = (rows) => { const b = Buffer.alloc(rows.length * 12); rows.forEach((r, i) => r.forEach((x, k) => b.writeFloatLE(Math.round(x * 1e5) / 1e5, i * 12 + k * 4))); return b; };
  const ids = new Map();
  for (const [name, { parent, place, mesh }] of parts) {
    const from = parent ? parts.get(parent).place : [0, 0, 0], node = { name, translation: place.map((x, k) => +(x - from[k]).toFixed(6)) };
    if (mesh) {
      const pos = mesh.pos.map((p) => p.map((x, k) => Math.fround(Math.round((x - place[k]) * 1e5) / 1e5))), count = pos.length;
      const col = Buffer.alloc(count * 4, 255); mesh.col.forEach((c, i) => c.forEach((x, k) => col.writeUInt8(Math.round(Math.max(0, Math.min(1, x)) * 255), i * 4 + k)));
      const idx = Buffer.alloc(mesh.idx.length * 2); mesh.idx.forEach((x, i) => idx.writeUInt16LE(x, i * 2));
      const edge = (fn) => [0, 1, 2].map((k) => pos.reduce((v, p) => fn(v, p[k]), pos[0][k]));
      node.mesh = j.meshes.push({ name, primitives: [{ mode: 4, material: 0, attributes: {
        POSITION: add(floats(pos), 34962, { componentType: 5126, count, type: "VEC3", min: edge(Math.min), max: edge(Math.max) }),
        NORMAL: add(floats(mesh.nor), 34962, { componentType: 5126, count, type: "VEC3" }),
        COLOR_0: add(col, 34962, { componentType: 5121, normalized: true, count, type: "VEC4" }) },
        indices: add(idx, 34963, { componentType: 5123, count: mesh.idx.length, type: "SCALAR" }) }] }) - 1;
    }
    ids.set(name, j.nodes.push(node) - 1);
    if (parent) (j.nodes[ids.get(parent)].children ||= []).push(ids.get(name)); else j.scenes[0].nodes.push(ids.get(name));
  }
  j.buffers.push({ byteLength: size });
  let text = Buffer.from(JSON.stringify(j)); text = Buffer.concat([text, Buffer.alloc((4 - text.length % 4) % 4, 32)]);
  const head = Buffer.alloc(20), mid = Buffer.alloc(8);
  [0x46546c67, 2, 28 + text.length + size, text.length, 0x4e4f534a].forEach((x, i) => head.writeUInt32LE(x, i * 4)); mid.writeUInt32LE(size, 0); mid.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([head, text, mid, ...chunks]);
}

export function finishHuman(glb) {
  const parts = open(glb), at = (name) => parts.get(name).place;
  const tone = (name) => { const c = parts.get(name).mesh.col; return [0, 1, 2].map((k) => c.reduce((s, x) => s + x[k], 0) / c.length); };
  const put = (name, mesh, parent = parts.get(name)?.parent ?? null) => { const old = parts.get(name); parts.set(name, { parent, place: old ? old.place : parent ? at(parent) : [0, 0, 0], mesh }); };
  const skin = tone("head"), suit = tone("torso_suit"), vest = tone("vest"), hair = tone("hair"), belt = tone("belt"), armour = tone("vest_plate");
  const old = [...parts.keys()].filter((n) => /^(nose|eye|pupil|iris|mouth|lip|brow|hair_side|hair_ridge)/.test(n));
  old.forEach((n) => parts.delete(n));

  // --- The head. Stylised like the owner's sheet of races: a clear brow, large eyes, a firm jaw.
  const both = (f) => [f(-1), f(1)];
  const skull = ball([0, 1.612, -.006], [.075, .088, .09]);
  const face = join(.03, skull, ball([0, 1.553, .02], [.057, .088, .064]), ball([0, 1.483, .058], [.024, .02, .022]),
    ...both((s) => ball([s * .043, 1.522, .008], [.021, .026, .03])), ...both((s) => ball([s * .041, 1.56, .05], [.021, .017, .021])));
  const browed = join(.016, face, ...both((s) => rod([s * .046, 1.606, .062], [s * .012, 1.603, .081], .009)), rod([0, 1.6, .078], [0, 1.557, .099], .0075, .0115), ...both((s) => ball([s * .011, 1.552, .088], [.0085, .008, .01])));
  const socket = cut(.014, browed, join(.001, ...both((s) => ball([s * .031, 1.583, .098], [.019, .013, .022]))));
  const headShape = join(.02, socket, ball([0, 1.516, .062], [.027, .02, .02]));
  const lip = mix(skin, [.62, .27, .24], .27), flush = mix(skin, [.86, .42, .34], .13);
  put("head", solid(headShape, [-.1, 1.44, -.12], [.1, 1.72, .125], .0094, (p) => {
    const cheek = Math.max(0, 1 - dist(Math.abs(p[0]) - .043, p[1] - 1.548) / .03) * (p[2] > .02 ? 1 : 0), eye = Math.max(0, 1 - dist(Math.abs(p[0]) - .031, p[1] - 1.584) / .024) * (p[2] > .04 ? 1 : 0);
    return shade(mix(skin, flush, cheek), 1 - eye * .2);
  }));
  const lips = (y, r, bow) => tube([-.021, -.011, 0, .011, .021].map((x) => { const q = y + bow * (1 - (x / .021) ** 2); return { p: [x, q, surfaceZ(headShape, x, q) - .0008], r: [r * (1 - Math.abs(x) * 26), r * (1 - Math.abs(x) * 24)] }; }), 8, lip, { cap: 2 });
  const slit = tube([-.023, -.011, 0, .011, .023].map((x) => ({ p: [x, 1.5145, surfaceZ(headShape, x, 1.5145) + .0002], r: [.0013, .0018] })), 6, shade(lip, .42), { cap: 1 });
  put("face_mouth", merge(lips(1.5165, .0042, .0016), lips(1.5115, .005, -.0022), slit), "head");
  for (const s of [-1, 1]) {
    const z = surfaceZ(headShape, s * .031, 1.583), c = [s * .031, 1.583, z - .0055], look = (r, k) => [c[0], c[1], c[2] + k];
    // "face_": the portrait of an NFT is draped over these as well.
    put(`face_eye_${s}`, merge(egg(c, [.0165, .0125, .0125], [.95, .95, .93], 12, 8), egg(look(0, .0072), [.0074, .0078, .0062], [.24, .36, .42], 10, 6), egg(look(0, .0108), [.0036, .004, .0034], [.04, .04, .05], 8, 5)), "head");
    put(`face_eyelid_${s}`, egg(c, [.0186, .0146, .0142], shade(skin, .86), 14, 12, (d) => d[1] > .2), "head");
    const by = 1.609, bz = (x) => surfaceZ(headShape, s * x, by) + .0005;
    put(`face_brow_trim_${s}`, tube([[.05, -.004, .0022], [.036, .003, .0038], [.014, -.002, .0036]].map(([x, y, r]) => ({ p: [s * x, by + y, bz(x)], r: [r, r] })), 6, shade(hair, .72), { cap: 2 }), "head");
    const lobe = cut(.006, ball([s * .079, 1.573, -.006], [.011, .031, .02]), ball([s * .09, 1.576, .001], [.009, .019, .011]));
    put(`ear_${s}`, solid(lobe, [s * .079 - .02, 1.53, -.035], [s * .079 + .02, 1.615, .025], .009, (p) => p[0] * s > .081 && p[2] > -.012 ? shade(flush, .82) : skin), "head");
  }
  put("neck", tube([{ p: [0, 1.36, -.018], r: [.062, .058] }, { p: [0, 1.44, -.01], r: [.052, .053] }, { p: [0, 1.52, -.006], r: [.052, .055] }], 16, skin, { flat: true }));

  // --- Hair: a cap that leaves the face, the ears and the nape free, combed back in strands.
  const line = (p) => { const f = Math.max(0, Math.min(1, (p[2] + .055) / .115)); return p[2] < -.055 ? 1.535 : 1.535 + f * f * (3 - 2 * f) * .117; };
  const strands = (p) => .003 * Math.sin(p[0] * 210 + p[2] * 25) * Math.max(0, Math.min(1, (p[1] - 1.6) / .05));
  const quiff = join(.03, ball([0, 1.622, -.012], [.086, .098, .1]), rod([-.03, 1.7, .05], [.035, 1.708, .042], .021));
  put("hair", solid((p) => { const a = quiff(p) + strands(p), b = (line(p) - p[1]) * .75, h = Math.max(.012 - Math.abs(a - b), 0) / .012; return Math.max(a, b) + h * h * .003; }, [-.11, 1.51, -.135], [.11, 1.76, .115], .0135,
    (p) => shade(hair, .86 + .14 * Math.sin(p[0] * 210 + p[2] * 25))));

  if (parts.has("hair_back")) put("hair_back", solid(join(.03, ball([0, 1.6, -.06], [.07, .09, .055]), rod([0, 1.56, -.075], [0, 1.47, -.088], .04, .022)), [-.1, 1.42, -.15], [.1, 1.72, .02], .0125, (p) => shade(hair, .84 + .14 * Math.sin(p[0] * 210))));

  // --- The body: chest, waist and shoulders under the suit; the vest follows the same body.
  const trunk = join(.07, ball([0, 1.26, 0], [.162, .175, .116]), ball([0, 1.05, 0], [.138, .16, .1]), ...both((s) => rod([s * .06, 1.39, -.008], [s * .15, 1.35, -.004], .055)), rod([0, 1.36, -.012], [0, 1.44, -.012], .055));
  put("torso_suit", solid(trunk, [-.24, .86, -.16], [.24, 1.52, .16], .035, () => suit));
  put("coat_collar", tube([{ p: [0, 1.415, -.012], r: [.093, .084] }, { p: [0, 1.45, -.011], r: [.077, .073] }, { p: [0, 1.472, -.008], r: [.064, .064] }], 16, shade(suit, .8), { flat: true }), null);
  const padded = (p) => trunk(p) - .021;
  const vestShape = cut(.02, cut(.02, (p) => Math.max(padded(p), Math.abs(p[1] - 1.21) - .2, Math.abs(p[0]) - .165), ball([0, 1.45, .06], [.085, .1, .16])), join(.01, ...both((s) => rod([s * .215, 1.32, -.3], [s * .215, 1.32, .3], .075))));
  put("vest", solid(vestShape, [-.23, .96, -.18], [.23, 1.46, .18], .028, (p) => shade(vest, p[1] < 1.035 ? .72 : 1)));
  const front = (x, y) => surfaceZ(vestShape, x, y) ?? surfaceZ(trunk, x, y), back = (x, y) => surfaceZ(vestShape, x, y, -.5) ?? surfaceZ(trunk, x, y, -.5);
  // Gear lies on the vest instead of hanging in front of it.
  const lay = (name, z) => { const m = parts.get(name).mesh, near = z > 0 ? Math.min : Math.max, edge = m.pos.reduce((v, p) => near(v, p[2]), z > 0 ? 9 : -9); return z - edge; };
  const shift = (name, d) => { const o = parts.get(name); o.mesh = faceted({ ...o.mesh, pos: o.mesh.pos.map((p) => [p[0], p[1], p[2] + d]) }); };
  const plate = (p) => Math.max(trunk(p) - .033, Math.abs(p[0]) - .122, Math.abs(p[1] - 1.235) - .115, .05 - p[2]);
  put("vest_plate", solid(plate, [-.16, 1.08, .02], [.16, 1.39, .2], .024, () => armour));
  for (const n of [...parts.keys()].filter((n) => /^chest_/.test(n))) shift(n, lay(n, surfaceZ(plate, .07, 1.24) - .006));
  shift("back_panel", lay("back_panel", back(.1, 1.2) + .01));
  for (const s of [-1, 1]) {
    shift(`vest_pouch_${s}`, lay(`vest_pouch_${s}`, front(s * .145, 1.13) - .004));
    const strap = (y, z) => ({ p: [s * (.105 + (y - 1.1) * .03), y, z(s * .105, y) + (z === front ? .003 : -.003)], r: [.017, .005] });
    put(`vest_strap_${s}`, tube([1.06, 1.14, 1.22, 1.3, 1.37].map((y) => strap(y, front)), 8, tone(`vest_strap_${s}`), { cap: 1 }));
    put(`back_strap_${s}`, tube([1.06, 1.14, 1.22, 1.3, 1.37].map((y) => strap(y, back)), 8, tone(`back_strap_${s}`), { cap: 1 }));
    const top = (x) => { for (let y = 1.6; y > 1.2; y -= .001) if (Math.min(trunk([x, y, 0]), vestShape([x, y, 0])) <= 0) return y; return 1.4; };
    put(`back_orange_accent_${s}`, tube([.115, .14, .165].map((x) => ({ p: [s * x, top(s * x) + .002, 0], r: [.022, .007] })), 8, tone(`back_orange_accent_${s}`), { front: [0, 1, 0], cap: 2 }));
  }
  put("hips", solid(join(.05, ball([0, .93, 0], [.15, .09, .107]), ball([0, .855, -.006], [.09, .07, .085])), [-.2, .74, -.15], [.2, 1.06, .15], .032, () => shade(suit, .92)));
  const hoop = (y, r) => ({ p: [0, y, 0], r: [.156 + r, .114 + r] });
  put("belt", merge(tube([hoop(.892, 0), hoop(.898, .006), hoop(.936, .006), hoop(.942, 0)], 24, belt, { flat: true }), tube([{ p: [0, .9, .121], r: [.026, .006] }, { p: [0, .934, .121], r: [.026, .006] }], 4, mix(belt, [.8, .74, .55], .55), { flat: true })));

  // --- Limbs. Both sides of a joint end in the same ball around the joint, so nothing opens when it bends.
  for (const [S, s] of [["L", 1], ["R", -1]]) {
    const hip = at(`thigh_${S}`), knee = at(`shin_${S}`), ankle = at(`foot_${S}`), shoulder = at(`upper_arm_${S}`), elbow = at(`forearm_${S}`), wrist = at(`hand_${S}`);
    const on = (a, b, t, r, dx = 0, dz = 0) => { const p = mix(a, b, t); return { p: [p[0] + dx, p[1], p[2] + dz], r }; };
    const leg = tone(`thigh_${S}`), calf = tone(`shin_${S}`), boot = tone(`foot_${S}`), arm = tone(`upper_arm_${S}`), fore = tone(`forearm_${S}`), glove = tone(`hand_${S}`);
    put(`thigh_${S}`, tube([on(hip, knee, .06, [.079, .089], -s * .004), on(hip, knee, .3, [.079, .091], 0, .004), on(hip, knee, .6, [.069, .079], 0, .002), on(hip, knee, .85, [.058, .064], 0, -.004), { p: knee, r: [.054, .057] }], 16, leg));
    put(`shin_${S}`, tube([{ p: knee, r: [.053, .056] }, on(knee, ankle, .2, [.053, .06], 0, -.011), on(knee, ankle, .42, [.053, .062], 0, -.016), on(knee, ankle, .72, [.042, .047], 0, -.007), { p: ankle, r: [.037, .04] }], 16, calf));
    put(`knee_${s}`, merge(egg([knee[0], knee[1] + .004, knee[2] + .036], [.047, .062, .031], tone(`knee_${s}`), 12, 8), tube([-.03, .034].map((y) => ({ p: [knee[0], knee[1] + y - .004, knee[2]], r: [.0575, .0605] })), 16, shade(leg, .72), { flat: true })));
    put(`upper_arm_${S}`, tube([on(shoulder, elbow, .06, [.057, .062], -s * .014), on(shoulder, elbow, .4, [.05, .057], -s * .002), on(shoulder, elbow, .75, [.044, .048]), { p: elbow, r: [.043, .045] }], 14, arm));
    put(`shoulder_${s}`, tube([on(shoulder, elbow, .0, [.063, .068], -s * .014), on(shoulder, elbow, .24, [.06, .066], -s * .006)], 14, tone(`shoulder_${s}`)));
    put(`forearm_${S}`, merge(tube([{ p: elbow, r: [.042, .044] }, on(elbow, wrist, .3, [.045, .049], 0, .002), on(elbow, wrist, .7, [.038, .042]), { p: wrist, r: [.03, .034] }], 14, fore), tube([on(elbow, wrist, .74, [.042, .046]), on(elbow, wrist, .97, [.038, .042])], 14, shade(fore, .74), { flat: true })));
    put(`elbow_${s}`, egg([elbow[0], elbow[1], elbow[2] - .026], [.034, .046, .026], tone(`elbow_${s}`), 10, 7));
    // The hand hangs with its palm to the thigh and the thumb forward; the fingers curl in a little.
    const spot = (x, y, z) => [wrist[0] - s * x, wrist[1] + y, wrist[2] + z], finger = (list) => tube(list.map(([x, y, z, r]) => ({ p: spot(x, y, z), r: [r, r] })), 8, glove, { cap: 2 });
    const fingers = [[.029, .076, .0092], [.0095, .083, .0095], [-.01, .078, .0092], [-.0285, .062, .0082]].map(([z, l, r]) => finger([[0, -.07, z * .94, r * 1.06], [.003, -.085 - l * .32, z, r], [.012, -.085 - l * .68, z * .98, r * .94], [.026, -.082 - l * .94, z * .94, r * .82]]));
    const thumb = finger([[.002, -.022, .02, .0125], [.008, -.05, .041, .0115], [.014, -.077, .05, .0102], [.02, -.098, .05, .0086]]);
    const palm = tube([{ p: spot(0, 0, 0), r: [.026, .03] }, { p: spot(0, -.035, .001), r: [.0195, .038] }, { p: spot(0, -.066, .001), r: [.0165, .0405] }, { p: spot(.001, -.085, 0), r: [.0125, .038] }], 14, glove, { cap: 2 });
    put(`hand_${S}`, merge(palm, thumb, ...fingers));
    const X = ankle[0], Z = ankle[2], sole = shade(boot, .5);
    const foot = join(.035, rod([X, ankle[1], Z], [X, ankle[1] - .035, Z - .004], .05), ball([X, .038, Z - .035], [.042, .044, .046]), ball([X + s * .003, .04, Z + .045], [.045, .038, .062]), ball([X + s * .002, .03, Z + .095], [.044, .032, .05]));
    const m = solid((p) => Math.max(foot(p), .001 - p[1]), [X - .08, -.03, Z - .12], [X + .08, .2, Z + .18], .02, (p) => p[1] < .02 ? sole : boot);
    m.pos.forEach((p) => { p[1] = Math.max(0, p[1]); });
    put(`foot_${S}`, merge(m, tube([.04, .058].map((y) => ({ p: [X, ankle[1] + y - .012, Z], r: [.054, .055] })), 14, shade(boot, .75), { flat: true })));
  }
  for (const o of parts.values()) if (o.mesh && !o.mesh.nor) o.mesh = faceted(o.mesh);
  return save(parts);
}
