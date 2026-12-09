// Frozen historical generator from 12cb2f6e (linear BUG-072 mask), for CRIT-072 RED.
  function seeded(seed) {
    var s = (seed >>> 0) || 1;
    return function () {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cloudTexture(THREE, c) {
    var cv = root.document.createElement("canvas");
    cv.width = 256; cv.height = 256;
    var g = cv.getContext("2d");
    var rand = seeded(c.seed || 1);
    // Additive clouds over a dark sky: a dark nebula colour adds nothing, so each is lifted towards white a little.
    var lift = function (hex, k) {
      var n = parseInt(String(hex).slice(1), 16);
      var ch = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { return Math.round(v + (255 - v) * k); });
      return "rgb(" + ch.join(",") + ")";
    };
    var base = lift(c.color, 0.28), hot = lift(c.accent, 0.12);
    var blob = function (x, y, rad, col, alpha) {
      var gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, col); gr.addColorStop(1, "rgba(0,0,0,0)");
      g.globalAlpha = alpha; g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, Math.PI * 2); g.fill();
    };
    var n = { puff: 26, veil: 34, filament: 46, knot: 30, wisp: 14 }[c.shape] || 24;
    for (var i = 0; i < n; i += 1) {
      var t = i / n, x, y, rad;
      if (c.shape === "veil") { x = 20 + rand() * 216; y = 128 + Math.sin(x / 40 + c.seed) * 26 + (rand() - 0.5) * 40; rad = 26 + rand() * 40; }
      else if (c.shape === "filament") { x = 20 + t * 216; y = 128 + Math.sin(t * 7 + c.seed) * 60 + (rand() - 0.5) * 12; rad = 8 + rand() * 18; }
      else if (c.shape === "knot") { var a = rand() * 6.28, d = i < 8 ? rand() * 20 : 50 + rand() * 30; x = 128 + Math.cos(a) * d; y = 128 + Math.sin(a) * d; rad = i < 8 ? 40 + rand() * 20 : 14 + rand() * 18; }
      else if (c.shape === "wisp") { x = 30 + rand() * 196; y = 60 + rand() * 136; rad = 30 + rand() * 50; }
      else { var a2 = rand() * 6.28, d2 = Math.pow(rand(), 0.7) * 80; x = 128 + Math.cos(a2) * d2; y = 128 + Math.sin(a2) * d2 * 0.8; rad = 24 + rand() * 44; }
      blob(x, y, rad, rand() < 0.25 ? hot : base, c.shape === "wisp" ? 0.5 : 0.75);
    }
    // BUG-072: fade the canvas once, without moving or recolouring the seeded blobs.
    // Pixel/scene evidence: scripts/sector-space-probe.mjs. Two transparent border
    // pixels also keep the additive texture clean under bilinear filtering.
    g.save();
    g.globalAlpha = 1;
    g.globalCompositeOperation = "destination-in";
    var fade = function (x, y) {
      var edge = g.createLinearGradient(0, 0, x, y);
      edge.addColorStop(0, "rgba(0,0,0,0)");
      edge.addColorStop(2 / 256, "rgba(0,0,0,0)");
      edge.addColorStop(32 / 256, "rgba(0,0,0,1)");
      edge.addColorStop(224 / 256, "rgba(0,0,0,1)");
      edge.addColorStop(254 / 256, "rgba(0,0,0,0)");
      edge.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = edge;
      g.fillRect(0, 0, 256, 256);
    };
    fade(256, 0); fade(0, 256);
    g.restore();
    // End BUG-072 canvas fade.
    var tex = new THREE.CanvasTexture(cv);
    if (THREE.sRGBEncoding !== undefined) tex.encoding = THREE.sRGBEncoding;
    return tex;
  }
  function buildClouds(THREE, mine) {
    var sky = new THREE.Group();
    sky.name = "sector-clouds";
    (mine.plan.clouds || []).forEach(function (c) {
      var m = new THREE.SpriteMaterial({ map: cloudTexture(THREE, c), transparent: true, depthWrite: false, fog: false,
        opacity: c.opacity, blending: THREE.AdditiveBlending, rotation: c.spin });
      var sp = new THREE.Sprite(m);
      var wide = c.shape === "veil" ? 2.2 : c.shape === "filament" ? 1.8 : 1;
      sp.scale.set(c.size * wide, c.size, 1);
      sp.position.set(c.dir[0] * 950, c.dir[1] * 950, c.dir[2] * 950);
      sp.renderOrder = -9;
      sp.name = "sector-cloud-" + c.shape;
      sp.userData.own = true;
      sky.add(sp);
    });
    mine.group.add(sky);
    mine.sky = sky;
  }

