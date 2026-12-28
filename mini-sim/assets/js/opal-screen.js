/* The living screen on the side of the Opal Bitboat (owner 28.12.2026: "синий и голубой цвета, в пиксельной форме рисунки, рекламная надпись,
 * глазик, подобное лицу, мимика; под сцены, как будто живое, вот этот корабль"). A small picture of W × H points, drawn eight times a second:
 * a face that blinks, squints, wonders and is glad, words that run by, pictures, and people who dance.
 * root.BCMOpalScreen.build(THREE) → { texture, step(dt), mood(name) }; mood: "look", "wow", "happy", "sleep", or null for its own life. */
(function (root) {
  "use strict";
  var W = 96, H = 28, BEAT = 1 / 8, INK = ["#041226", "#0a3f86", "#1477d4", "#36b4ff", "#9be8ff", "#f2fdff"];
  var LINES = { ru: ["OPAL BITBOAT", "ВОЛЬНАЯ ГАВАНЬ ПРИВЕТСТВУЕТ ТЕБЯ", "ПОЕЗД ОПАЗДЫВАЕТ, НО ПРИДЁТ", "ТАНЦУЙ, ПОКА ИДЁТ СНЕГ", "С НОВЫМ ГОДОМ!"], en: ["OPAL BITBOAT", "FREE HARBORS WELCOMES YOU", "THE TRAIN IS LATE, BUT IT WILL COME", "DANCE WHILE IT SNOWS", "HAPPY NEW YEAR!"] };
  // One sign, one point; the figure is the ink, a dot is dark.
  var PICTURES = {
    heart: [".55...55.", "5444.4445", "544444445", "544444445", ".5444445.", "..54445..", "...545...", "....5...."],
    train: ["...33.........", "...3..........", "..444..5555555", "..4.4..5.5.5.5", "44444445555555", "44444445555555", "4444444.555555", ".3.3.3..3.3.3."],
    fish: ["....333......3", "..3344443...33", ".344444444.343", "3454444444443.", ".344444444.343", "..3344443...33", "....333......3"],
    flake: ["....5....", ".5..5..5.", "..5.5.5..", "...555...", "555555555", "...555...", "..5.5.5..", ".5..5..5.", "....5...."],
    ship: ["......5......", ".....454.....", "....44444....", "3..4454544..3", "33444444444433".slice(0, 13), "3.444444444.3", "...33.3.33..."],
    note: ["...5555", "...5..5", "...5..5", "...5..5", ".555555", "5555555", ".55..55"]
  };
  var STEPS = [["..5..", ".555.", "5.5.5", "..5..", ".5.5.", "5...5"], ["5.5.5", ".555.", "..5..", "..5..", ".5.5.", ".5.5."], ["..5.5", ".555.", "5.5..", "..5..", ".5.5.", "5..5."], ["5.5..", ".555.", "..5.5", "..5..", ".5.5.", ".5..5"]];

  function build(T) {
    var doc = root.document, canvas = doc && doc.createElement ? doc.createElement("canvas") : null, g; if (!canvas) return null; canvas.width = W; canvas.height = H; g = canvas.getContext && canvas.getContext("2d"); if (!g || !g.fillRect) return null;
    var texture = new T.CanvasTexture(canvas); texture.magFilter = texture.minFilter = T.NearestFilter; texture.generateMipmaps = false;
    var time = 0, left = 0, show = "face", rest = 6, turn = 0, line = 0, run = 0, wide = 0, mood = null, blink = 0, next = 2, pupil = [0, 0], want = [0, 0], open = 1, pic = "heart", row = null;
    function dot(x, y, k) { if (x < 0 || y < 0 || x >= W || y >= H) return; g.fillStyle = INK[k]; g.fillRect(x | 0, y | 0, 1, 1); }
    function art(rows, x, y, by) { rows.forEach(function (r, j) { for (var i = 0; i < r.length; i += 1) if (r[i] !== ".") { var k = +r[i]; for (var a = 0; a < by; a += 1) for (var b = 0; b < by; b += 1) dot(x + i * by + a, y + j * by + b, k); } }); }
    // The sea behind everything: slow waves of two dark blues.
    function sea() { for (var y = 0; y < H; y += 1) for (var x = 0; x < W; x += 1) { var s = Math.sin(x * 0.17 + time * 1.3) + Math.sin(y * 0.6 - time * 0.9 + x * 0.05); dot(x, y, s > 1.25 && (x + y) % 2 === 0 ? 1 : 0); } }
    // The face, looking ahead to the nose: the eye near it, a cheek, the long mouth of a whale.
    function face(kind) {
      var cx = 24, cy = 12, rx = 10, ry = 8.4 * open, x, y; sea(); pupil[0] += (want[0] - pupil[0]) * 0.45; pupil[1] += (want[1] - pupil[1]) * 0.45;
      var glad = kind === "happy", wow = kind === "wow", sleep = kind === "sleep";
      if (glad || sleep || blink > 0) { for (x = -rx; x <= rx; x += 1) { y = Math.round((glad ? -1 : 1) * 5 * (1 - (x / rx) * (x / rx))) + (glad ? 3 : 0); dot(cx + x, cy + y, 5); dot(cx + x, cy + y + 1, 4); } }
      else {
        if (wow) { rx = 11; ry = 10; } for (y = -11; y <= 11; y += 1) for (x = -12; x <= 12; x += 1) { var e = (x / rx) * (x / rx) + (y / ry) * (y / ry); if (e <= 1) dot(cx + x, cy + y, e > 0.74 ? 4 : 5); }
        var r = wow ? 3.2 : 4.6; for (y = -6; y <= 6; y += 1) for (x = -6; x <= 6; x += 1) if (x * x + y * y <= r * r) { var a = pupil[0] + x, b = pupil[1] + y; if ((a / rx) * (a / rx) + (b / ry) * (b / ry) < 0.72) dot(cx + a, cy + b, x * x + y * y < r * r * 0.45 ? 0 : 2); } dot(cx + pupil[0] - 2, cy + pupil[1] - 2, 5); dot(cx + pupil[0] - 1, cy + pupil[1] - 2, 5);
      }
      // the brow
      for (x = -8; x <= 8; x += 1) dot(cx + x, Math.round(cy - (wow ? 12 : 10.5) - (glad ? 0.8 : 0.4) + (x * x) / 40), 3);
      // the mouth runs back along the side
      for (x = 0; x < 44; x += 1) { var k = x / 43, bend = glad ? 7.5 : wow ? 1.5 : 4.5; y = Math.round(23 - bend * k * k + Math.sin(time * 2 + x * 0.2) * 0.35); dot(4 + x, y, 4); dot(4 + x, y + 1, 2); if (glad && x > 5 && x < 38 && x % 5 === 0) dot(4 + x, y - 1, 5); }
      if (glad) { art([".33.33.", "3333333", ".33333.", "..333..", "...3..."], 41, 9 + Math.round(Math.sin(time * 5)), 1); for (x = 0; x < 4; x += 1) { var p = (time * 9 + x * 13) % 52; art(["5.5", "555", ".5."], 52 + p, 22 - Math.round(p * 0.35 + Math.sin(p * 0.3 + x) * 2), 1); } }
      if (wow) { art([".5.", ".5.", ".5.", ".5.", "...", ".5."], 45, 5, 2); }
      if (sleep) { art(["555", "..5", ".5.", "5..", "555"], 42 + Math.round(time * 4 % 14), 14 - Math.round(time * 4 % 14) + 2, 1); }
    }
    function words() {
      if (!row) { var en = root.BCMDialogue && root.BCMDialogue.language === "en", text = LINES[en ? "en" : "ru"][line % LINES.ru.length]; line += 1; row = doc.createElement("canvas"); var c = row.getContext("2d"), font = "700 18px Arial,sans-serif"; c.font = font; wide = Math.ceil((c.measureText(text) || { width: 80 }).width) + 4; row.width = wide; row.height = H; c = row.getContext("2d"); c.font = font; c.textBaseline = "middle"; c.fillStyle = "#fff"; c.fillText(text, 2, H / 2 + 1); run = -W; try { row.bits = c.getImageData(0, 0, wide, H).data; } catch (e) { row.bits = null; } }
      sea(); run += 2.4; if (row.bits) for (var x = 0; x < W; x += 1) { var s = Math.floor(x + run); if (s < 0 || s >= wide) continue; for (var y = 0; y < H; y += 1) if (row.bits[(y * wide + s) * 4 + 3] > 120) dot(x, y, y < 11 ? 5 : y < 17 ? 4 : 3); } if (run > wide) { row = null; rest = 0; }
    }
    function dance() { sea(); for (var i = 0; i < 9; i += 1) art(STEPS[(Math.floor(time * 2.1) + i) % 4], 3 + i * 10.4 | 0, 7 + (Math.floor(time * 4.2) + i) % 2 * 2, 2); for (i = 0; i < W; i += 1) dot(i, 25, (i + Math.floor(time * 8)) % 6 < 3 ? 3 : 1); }
    function picture() { sea(); var rows = PICTURES[pic], by = 2, w = rows[0].length * by, x = pic === "train" || pic === "fish" || pic === "ship" ? Math.round(W - ((time * 14) % (W + w))) : (W - w) / 2, y = (H - rows.length * by) / 2 + Math.round(Math.sin(time * 2.4) * 1.4); if (pic === "flake") for (var i = 0; i < 7; i += 1) art(rows, i * 15 - 4, Math.round((time * 7 + i * 11) % 38) - 9, 1); else art(rows, Math.round(x), Math.round(y), by); }
    var ORDER = ["face", "words", "face", "picture", "face", "dance"], names = Object.keys(PICTURES);
    function draw() {
      next -= BEAT; if (blink > 0) blink -= BEAT; if (next < 0) { next = 1.4 + 2.6 * Math.abs(Math.sin(time * 5.3)); if (Math.sin(time * 17.1) > -0.2) blink = 0.2; want = mood === "look" ? [2, 4] : [Math.round(Math.sin(time * 3.7) * 5), Math.round(Math.sin(time * 2.3) * 3)]; }
      if (mood === "look") want = [3, 3];
      open += ((mood === "look" ? 0.78 : Math.sin(time * 0.6) > 0.8 ? 0.55 : 1) - open) * 0.3;
      if (mood) { face(mood); return; } rest -= BEAT; if (rest <= 0) { turn = (turn + 1) % ORDER.length; show = ORDER[turn]; rest = show === "words" ? 60 : show === "face" ? 6.5 : 6; row = null; if (show === "picture") { pic = names[Math.floor(Math.abs(Math.sin(time * 9.7)) * names.length) % names.length]; } }
      if (show === "words") words(); else if (show === "dance") dance(); else if (show === "picture") picture(); else face("calm");
    }
    draw();
    return { texture: texture, canvas: canvas, size: [W, H], step: function (dt) { time += dt; left -= dt; if (left > 0) return; left = BEAT; draw(); texture.needsUpdate = true; }, mood: function (name) { if (name !== mood) { mood = name || null; if (!mood) { show = "face"; rest = 4; } blink = 0; } }, showing: function () { return mood || show; }, play: function (name) { show = name; rest = 60; row = null; } };
  }
  root.BCMOpalScreen = { build: build, W: W, H: H, PICTURES: PICTURES, LINES: LINES };
})(typeof window !== "undefined" ? window : globalThis);
