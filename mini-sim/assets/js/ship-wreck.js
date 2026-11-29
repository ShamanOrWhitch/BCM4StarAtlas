/*
 * BCMShipWreck — the dead form of any ship of the catalogue (owner 29.11.2026: "исчезает — это плохо, пусть
 * будет разбитый кусок металла, раскурёженный; надо спроектировать для каждого корабля его дохлый вариант
 * GLB").
 *
 * make(THREE, model, { seed, axis, pieces }) -> THREE.Group of "wreck_chunk_<i>" meshes, in the model's own
 * frame (same nose axis as its flight GLB), built from the ship's real hull:
 *   - torn across its length along jagged lines into 2-3 pieces, the pieces bent apart at the tear;
 *   - the metal crumpled (more near the tear), 2-3 punctures with the edges dented in;
 *   - the livery kept as vertex colours (the texture sampled at each vertex), darkened and dulled;
 *     no textures in the result, so a wreck stays light. No fire, no soot of a fire: in open space there is
 *     no oxygen to burn (D-129); this is torn, dented, dead metal.
 * The same seed gives the same wreck. tools/ship-wrecks bakes one GLB per family into
 * mini-sim/assets/mesh/ships/wrecks/<id>.glb; the games load those files.
 *
 * Works with the page's r128 THREE and with First Planet's THREE (passed in, never imported).
 */
(function (root) {
  "use strict";

  function seeded(seed) {
    var s = (Number(seed) >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function hashSeed(text) {
    var h = 2166136261;
    var str = String(text || "");
    for (var i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return h >>> 0;
  }

  // Smooth 3D value noise in -1..1 from a seed.
  function makeNoise(seed) {
    var perm = [];
    var rand = seeded(seed);
    for (var i = 0; i < 256; i++) perm.push(rand() * 2 - 1);
    function h(x, y, z) {
      var n = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 2147483647);
      n = Math.imul(n ^ (n >>> 13), 1274126177);
      return perm[(n ^ (n >>> 16)) & 255];
    }
    function fade(t) { return t * t * (3 - 2 * t); }
    function lerp(a, b, t) { return a + (b - a) * t; }
    return function (x, y, z) {
      var xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      var xf = fade(x - xi), yf = fade(y - yi), zf = fade(z - zi);
      var x00 = lerp(h(xi, yi, zi), h(xi + 1, yi, zi), xf);
      var x10 = lerp(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), xf);
      var x01 = lerp(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), xf);
      var x11 = lerp(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), xf);
      return lerp(lerp(x00, x10, yf), lerp(x01, x11, yf), zf);
    };
  }

  function srgbToLinear(c) { return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); }

  /** A sampler of a material's colour at a UV: the texture's pixel times the material colour (linear). */
  function colourSampler(material) {
    var base = material && material.color ? [material.color.r, material.color.g, material.color.b] : [0.6, 0.62, 0.66];
    var img = material && material.map && material.map.image;
    var pixels = null, w = 0, h = 0;
    if (img && typeof document !== "undefined" && (img.width || img.naturalWidth)) {
      try {
        w = Math.min(256, img.width || img.naturalWidth);
        h = Math.min(256, img.height || img.naturalHeight);
        var c = document.createElement("canvas");
        c.width = w; c.height = h;
        var g = c.getContext("2d");
        g.drawImage(img, 0, 0, w, h);
        pixels = g.getImageData(0, 0, w, h).data;
      } catch (e) { pixels = null; }
    }
    var flipY = !(material && material.map && material.map.flipY === false);
    return function (u, v) {
      if (!pixels) return base.slice();
      var uu = u - Math.floor(u), vv = v - Math.floor(v);
      var x = Math.min(w - 1, Math.floor(uu * w));
      var y = Math.min(h - 1, Math.floor((flipY ? 1 - vv : vv) * h));
      var k = (y * w + x) * 4;
      return [
        srgbToLinear(pixels[k] / 255) * base[0],
        srgbToLinear(pixels[k + 1] / 255) * base[1],
        srgbToLinear(pixels[k + 2] / 255) * base[2]
      ];
    };
  }

  var AXES = { "+x": [1, 0, 0], "-x": [-1, 0, 0], "+z": [0, 0, 1], "-z": [0, 0, -1], "+y": [0, 1, 0], "-y": [0, -1, 0] };

  /**
   * Collect the hull: every mesh's triangles in the model's frame, with a colour per vertex.
   * Returns { pos: number[], col: number[], tri: number[] } (indexed; vertices shared within a mesh).
   */
  function collect(THREE, model) {
    model.updateMatrixWorld(true);
    var inv = new THREE.Matrix4();
    if (inv.copy && model.matrixWorld) {
      inv.copy(model.matrixWorld);
      if (inv.invert) inv.invert(); else inv.getInverse(model.matrixWorld);
    }
    var pos = [], col = [], tri = [];
    var v = new THREE.Vector3();
    var m = new THREE.Matrix4();
    model.traverse(function (node) {
      if (!node.isMesh || !node.geometry || !node.geometry.attributes || !node.geometry.attributes.position) return;
      var geo = node.geometry;
      var p = geo.attributes.position;
      var uv = geo.attributes.uv || null;
      var vc = geo.attributes.color || null;
      m.multiplyMatrices(inv, node.matrixWorld);
      var mats = Array.isArray(node.material) ? node.material : [node.material];
      var samplers = mats.map(colourSampler);
      var matOfVertex = new Int32Array(p.count);
      if (geo.groups && geo.groups.length && mats.length > 1) {
        var idxA = geo.index;
        geo.groups.forEach(function (g) {
          for (var i = g.start; i < g.start + g.count; i++) matOfVertex[idxA ? idxA.getX(i) : i] = g.materialIndex || 0;
        });
      }
      var start = pos.length / 3;
      for (var i = 0; i < p.count; i++) {
        v.set(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(m);
        pos.push(v.x, v.y, v.z);
        var c = samplers[Math.min(samplers.length - 1, matOfVertex[i])](uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0);
        if (vc) { c[0] *= vc.getX(i); c[1] *= vc.getY(i); c[2] *= vc.getZ(i); }
        col.push(c[0], c[1], c[2]);
      }
      var index = geo.index;
      var n = index ? index.count : p.count;
      for (var t = 0; t + 2 < n; t += 3) {
        tri.push(start + (index ? index.getX(t) : t), start + (index ? index.getX(t + 1) : t + 1), start + (index ? index.getX(t + 2) : t + 2));
      }
    });
    return { pos: pos, col: col, tri: tri };
  }

  /**
   * Split long triangles (midpoints shared per edge) so a low-poly hull has vertices to crumple and a
   * ragged tear; stops at a triangle budget so a detailed hull is left as it is.
   */
  function tessellate(hull, maxEdge, budget) {
    var pos = hull.pos, col = hull.col, tri = hull.tri;
    for (var pass = 0; pass < 4 && tri.length / 3 < budget; pass++) {
      var mid = new Map();
      var next = [];
      var split = false;
      var midpoint = function (a, b) {
        var key = a < b ? a + "_" + b : b + "_" + a;
        var m = mid.get(key);
        if (m !== undefined) return m;
        m = pos.length / 3;
        pos.push((pos[a * 3] + pos[b * 3]) / 2, (pos[a * 3 + 1] + pos[b * 3 + 1]) / 2, (pos[a * 3 + 2] + pos[b * 3 + 2]) / 2);
        col.push((col[a * 3] + col[b * 3]) / 2, (col[a * 3 + 1] + col[b * 3 + 1]) / 2, (col[a * 3 + 2] + col[b * 3 + 2]) / 2);
        mid.set(key, m);
        return m;
      };
      var edge = function (a, b) {
        var dx = pos[a * 3] - pos[b * 3], dy = pos[a * 3 + 1] - pos[b * 3 + 1], dz = pos[a * 3 + 2] - pos[b * 3 + 2];
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
      };
      for (var t = 0; t < tri.length; t += 3) {
        var a = tri[t], b = tri[t + 1], c = tri[t + 2];
        if (Math.max(edge(a, b), edge(b, c), edge(c, a)) <= maxEdge || (next.length + tri.length - t) / 3 > budget) {
          next.push(a, b, c);
          continue;
        }
        split = true;
        var ab = midpoint(a, b), bc = midpoint(b, c), ca = midpoint(c, a);
        next.push(a, ab, ca, ab, b, bc, ca, bc, c, ab, bc, ca);
      }
      tri = next;
      if (!split) break;
    }
    hull.tri = tri;
    return hull;
  }

  function make(THREE, model, opts) {
    var o = opts || {};
    var seed = typeof o.seed === "number" ? o.seed : hashSeed(o.seed || "wreck");
    var rand = seeded(seed);
    var noise = makeNoise(seed ^ 0x5bd1e995);
    var hull = collect(THREE, model);
    // Size of the hull first, to split long faces in proportion to it.
    var span0 = 0;
    (function () {
      var lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
      for (var q0 = 0; q0 < hull.pos.length; q0 += 3) for (var a0 = 0; a0 < 3; a0++) {
        lo[a0] = Math.min(lo[a0], hull.pos[q0 + a0]); hi[a0] = Math.max(hi[a0], hull.pos[q0 + a0]);
      }
      span0 = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) || 1;
    })();
    tessellate(hull, span0 * 0.07, 16000);
    var pos = hull.pos, col = hull.col, tri = hull.tri;
    var count = pos.length / 3;
    var out = new THREE.Group();
    out.name = "wreck";
    if (!count || !tri.length) return out;

    // Bounds and the long axis (the nose axis of the catalogue when given).
    var min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
    for (var i = 0; i < count; i++) for (var a = 0; a < 3; a++) {
      var x = pos[i * 3 + a];
      if (x < min[a]) min[a] = x;
      if (x > max[a]) max[a] = x;
    }
    var size = [max[0] - min[0], max[1] - min[1], max[2] - min[2]];
    var centre = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var axis = AXES[o.axis] || (size[0] >= size[2] ? [1, 0, 0] : [0, 0, 1]);
    var L = Math.max(size[0], size[1], size[2]) || 1;
    var along = function (k) {
      return (pos[k * 3] - centre[0]) * axis[0] + (pos[k * 3 + 1] - centre[1]) * axis[1] + (pos[k * 3 + 2] - centre[2]) * axis[2];
    };
    var halfLen = Math.abs(size[0] * axis[0]) / 2 + Math.abs(size[1] * axis[1]) / 2 + Math.abs(size[2] * axis[2]) / 2 || L / 2;

    // Tears: 1-2 jagged cuts across the length.
    var pieces = Math.max(2, Math.min(3, Number(o.pieces) || 3));
    var cuts = [];
    for (var c = 1; c < pieces; c++) {
      var f = (c / pieces) + (rand() - 0.5) * 0.18 / pieces;
      cuts.push(-halfLen + f * 2 * halfLen);
    }
    var jag = function (k) {
      var x = pos[k * 3] / L * 7, y = pos[k * 3 + 1] / L * 7, z = pos[k * 3 + 2] / L * 7;
      return noise(x + 11, y, z) * L * 0.07 + noise(x * 3, y * 3 + 5, z * 3) * L * 0.025;
    };
    var pieceOf = function (k) {
      var s = along(k) + jag(k);
      var p = 0;
      for (var j = 0; j < cuts.length; j++) if (s > cuts[j]) p = j + 1;
      return p;
    };
    var nearTear = function (k) {
      var s = along(k);
      var best = Infinity;
      for (var j = 0; j < cuts.length; j++) best = Math.min(best, Math.abs(s - cuts[j]));
      return Math.max(0, 1 - best / (L * 0.18));
    };

    // Punctures: points on the hull where the shots went in.
    var holes = [];
    var holeCount = 2 + Math.floor(rand() * 2);
    for (var hcount = 0; hcount < holeCount; hcount++) {
      var vk = Math.floor(rand() * count);
      holes.push({ x: pos[vk * 3], y: pos[vk * 3 + 1], z: pos[vk * 3 + 2], r: L * (0.05 + rand() * 0.05) });
    }
    var holeDepth = function (k) {
      var best = 0;
      for (var j = 0; j < holes.length; j++) {
        var hx = pos[k * 3] - holes[j].x, hy = pos[k * 3 + 1] - holes[j].y, hz = pos[k * 3 + 2] - holes[j].z;
        var d = Math.sqrt(hx * hx + hy * hy + hz * hz) / holes[j].r;
        if (d < 2.2) best = Math.max(best, 1 - d / 2.2);
      }
      return best;
    };

    // Crumple every vertex: noise along all three axes, stronger near a tear; dents push in towards the centre.
    var dented = new Float32Array(count * 3);
    var dark = new Float32Array(count);
    for (var k = 0; k < count; k++) {
      var px = pos[k * 3], py = pos[k * 3 + 1], pz = pos[k * 3 + 2];
      var sx = px / L * 5, sy = py / L * 5, sz = pz / L * 5;
      var tear = nearTear(k);
      var amp = L * (0.022 + 0.075 * tear);
      var dx = noise(sx, sy, sz + 3) * amp, dy = noise(sx + 7, sy, sz) * amp, dz = noise(sx, sy + 13, sz) * amp;
      var hole = holeDepth(k);
      if (hole > 0) {
        var cx = centre[0] - px, cy = centre[1] - py, cz = centre[2] - pz;
        var cl = Math.sqrt(cx * cx + cy * cy + cz * cz) || 1;
        var push = hole * L * 0.06;
        dx += cx / cl * push; dy += cy / cl * push; dz += cz / cl * push;
      }
      dented[k * 3] = px + dx; dented[k * 3 + 1] = py + dy; dented[k * 3 + 2] = pz + dz;
      dark[k] = Math.min(1, tear * 0.8 + hole);
    }

    // Each piece is bent apart at its tear: a small turn about an axis across the hull, and a gap.
    var bends = [];
    for (var b = 0; b < pieces; b++) {
      var side = b - (pieces - 1) / 2;
      var ax = [rand() - 0.5, rand() - 0.5, rand() - 0.5];
      var axl = Math.sqrt(ax[0] * ax[0] + ax[1] * ax[1] + ax[2] * ax[2]) || 1;
      bends.push({
        axis: new THREE.Vector3(ax[0] / axl, ax[1] / axl, ax[2] / axl),
        angle: side === 0 ? (rand() - 0.5) * 0.25 : side * (0.3 + rand() * 0.3),
        gap: side * L * (0.06 + rand() * 0.05)
      });
    }

    var pieceTris = [];
    for (var pp = 0; pp < pieces; pp++) pieceTris.push([]);
    for (var t = 0; t < tri.length; t += 3) {
      var a0 = tri[t], a1 = tri[t + 1], a2 = tri[t + 2];
      // A puncture: the hull is gone at its middle.
      if (holeDepth(a0) > 0.55 && holeDepth(a1) > 0.55 && holeDepth(a2) > 0.55) continue;
      var pcs = pieceOf(a0);
      // A triangle across the tear is torn away: the edge stays ragged.
      if (pieceOf(a1) !== pcs || pieceOf(a2) !== pcs) continue;
      pieceTris[pcs].push(a0, a1, a2);
    }

    var q = new THREE.Quaternion();
    var vv = new THREE.Vector3();
    for (var pi = 0; pi < pieces; pi++) {
      var list = pieceTris[pi];
      if (!list.length) continue;
      var remap = new Map();
      var P = [], C = [], I = [];
      var bend = bends[pi];
      q.setFromAxisAngle(bend.axis, bend.angle);
      var pivot = cuts.length ? (pi === 0 ? cuts[0] : cuts[Math.min(cuts.length - 1, pi - 1)]) : 0;
      for (var li = 0; li < list.length; li++) {
        var key = list[li];
        var at = remap.get(key);
        if (at === undefined) {
          at = P.length / 3;
          remap.set(key, at);
          // Turn about the tear's point on the axis, then open the gap along the axis.
          vv.set(dented[key * 3] - (centre[0] + axis[0] * pivot), dented[key * 3 + 1] - (centre[1] + axis[1] * pivot), dented[key * 3 + 2] - (centre[2] + axis[2] * pivot));
          vv.applyQuaternion(q);
          P.push(
            vv.x + centre[0] + axis[0] * (pivot + bend.gap),
            vv.y + centre[1] + axis[1] * (pivot + bend.gap),
            vv.z + centre[2] + axis[2] * (pivot + bend.gap)
          );
          // Dead metal: the livery dulled and darkened, darkest at a tear or a puncture (bare torn edges).
          var d = 0.42 - 0.22 * dark[key];
          var grey = (col[key * 3] + col[key * 3 + 1] + col[key * 3 + 2]) / 3;
          C.push(
            (col[key * 3] * 0.6 + grey * 0.4) * d,
            (col[key * 3 + 1] * 0.6 + grey * 0.4) * d,
            (col[key * 3 + 2] * 0.6 + grey * 0.4) * d
          );
        }
        I.push(at);
      }
      var geo = new THREE.BufferGeometry();
      var setAttr = geo.setAttribute ? "setAttribute" : "addAttribute";
      geo[setAttr]("position", new THREE.BufferAttribute(new Float32Array(P), 3));
      // Colours as bytes (RGBA, normalised) and no stored normals: a wreck GLB stays light. A loader
      // shades a hull without normals flat, which is the look of crumpled metal anyway.
      var bytes = new Uint8Array((C.length / 3) * 4);
      for (var ci = 0, bi = 0; ci < C.length; ci += 3, bi += 4) {
        bytes[bi] = Math.round(Math.min(1, C[ci]) * 255);
        bytes[bi + 1] = Math.round(Math.min(1, C[ci + 1]) * 255);
        bytes[bi + 2] = Math.round(Math.min(1, C[ci + 2]) * 255);
        bytes[bi + 3] = 255;
      }
      geo[setAttr]("color", new THREE.BufferAttribute(bytes, 4, true));
      geo.setIndex(I);
      var mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({
        vertexColors: true, metalness: 0.55, roughness: 0.82, flatShading: true, side: THREE.DoubleSide
      }));
      mesh.name = "wreck_chunk_" + pi;
      out.add(mesh);
    }
    return out;
  }

  var api = { make: make, hashSeed: hashSeed };
  root.BCMShipWreck = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
