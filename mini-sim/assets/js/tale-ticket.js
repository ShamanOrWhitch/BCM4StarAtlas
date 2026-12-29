/* TALE-003 and TALE-004 as the owner told them aloud on 27.12.2026: the girl, the golden ticket, the train, the hare, the snowmen.
 * It is lived on foot on the planet of Free Harbors, by walking alone, so it plays on a keyboard, a gamepad and a phone:
 *   0 paper    the girl reads at the stand by the water (tale-stand.js); a ray jumps over the papers on it; caught three times it is the golden ticket
 *   1 perron   the train comes, one steps into the carriage
 *   2 carriage people change papers for papers; the inspectors ask one question; they come back as beasts: when they look, stand still
 *   3 sack     the hare nods, the sack closes, a somersault
 *   4 song     the snowmen glow one after another; walk to them in the same order
 *   5 path     the crystal shows the way, light by light
 *   6 train    the golden train goes round the planet and brings one back
 *   7 told     the golden train stays at the station; the newspaper begins the tale anew
 * Nothing can be lost. The words are the owner's, shortened. sector-space.js gives the ground under it (kit) and calls
 * step (every frame), walk (on foot) and view (the eye). root.BCMTales.ticket.build(kit) → the tale of this visit. */
(function (root) {
  "use strict";
  var KEY = "bcm_ticket_tale_v1", BETA = 47, NEAR = 2.1, CATCH = 3;
  var CAR = { x: 1.55, z: 12, start: 10.6, sack: -10.4 }, SNOW = { reach: 34, ring: 7 }, SONG = [2, 3, 4];
  var PATH = [[9, 3], [13, 8], [18, 5], [21, -2], [26, -6], [32, 0]];
  var WORDS = {
    torn: ["СКАЗКА", "Взяла и осторожно вырезала объявление.", "TALE", "She took it and carefully cut the notice out."],
    lamp: ["СКАЗКА", "Жила девчонка, верившая в свет, что Джа однажды даст ей золотой билет.", "TALE", "There lived a girl who believed in the light, that Jah would one day give her a golden ticket."],
    search: ["СКАЗКА", "И вдруг среди них, среди этих планет, светом вращающих, новостей о важных пустяках…", "TALE", "And all at once, among them, among these planets of light and their news of important trifles…"],
    paper: ["СКАЗКА", "Она смотрела в утреннюю газету, где каждый лист будто раскачивал планету.", "TALE", "She looked into the morning paper, where every page seemed to rock a planet."],
    ray1: ["СКАЗКА", "Ах, это он, лучик, отскочил прямо в глаз!", "TALE", "Ah, it is the ray, it leapt right into her eye!"],
    ray2: ["СКАЗКА", "Это он, золотой билет в газете. Помню, как сейчас.", "TALE", "It is the golden ticket in the paper. I remember it as if it were now."],
    contest: ["СКАЗКА", "А на обороте конкурс красоты.", "TALE", "And on the back, a beauty contest."],
    ticket: ["СКАЗКА", "Смотри, это он, золотой билет!", "TALE", "Look, here it is, the golden ticket!"],
    ticket2: ["СКАЗКА", "И поняла, куда её дорога в рай.", "TALE", "And she knew where her road to paradise went."],
    // The owner's own lines from chapter zero.
    choir1: ["ДЕТИ", "И когда-нибудь… не сейчас… потом… Всё найдёт своё, как река океан.", "CHILDREN", "And someday… not now… later… all will find its own, as the river finds the ocean."],
    choir2: ["ДЕТИ", "И когда-нибудь… не сейчас, потом… Всё найдёт своё, как реки океан.", "CHILDREN", "And someday… not now, later… all will find its own, as rivers find the ocean."],
    perron: ["СКАЗКА", "Собралась внутри и вышла на перрон, где уже ждал поезд. Вот и он.", "TALE", "She gathered herself within and came out on the platform, where the train was already waiting. Here it is."],
    papers: ["СКАЗКА", "В вагоне сидели люди. Они меняли бумажки на другие бумажки и очень старались выглядеть занятыми.", "TALE", "People sat in the carriage. They changed papers for other papers and tried hard to look busy."],
    question: ["ПРОВЕРЯЮЩИЙ", "Ты едешь туда, куда хочешь?", "INSPECTOR", "Are you going where you want to go?"],
    smile: ["СКАЗКА", "Она молча показала билет. Проверяющий улыбнулся не широко, а по-настоящему. И пошёл дальше.", "TALE", "She showed the ticket without a word. The inspector smiled, not widely, but truly. And went on."],
    beasts: ["СКАЗКА", "Они вернулись, но теперь виделись не людьми, а большими сторожевыми зверями. Глаза горят: замри. Погасли: иди к зайчику.", "TALE", "They came back, but now they seemed not people but great guard beasts. Eyes lit: stand still. Eyes out: go to the hare."],
    seen: ["ЗАЙЧИК", "Тише. Начни от двери и замирай, когда они смотрят. Ничего не потеряно.", "HARE", "Quietly. Begin at the door and stand still while they look. Nothing is lost."],
    sack: ["СКАЗКА", "Девочка юркнула в мешок, пахнущий дорогой и зерном. А потом кувырок: верх стал низом, а низ вдруг засмеялся.", "TALE", "The girl slipped into the sack that smelled of road and grain. Then a somersault: up became down, and down began to laugh."],
    carries: ["СКАЗКА", "Поезд уже не едет. Он несёт.", "TALE", "The train goes no more. It carries."],
    cold: ["СНЕГОВИК С ФОНАРЁМ", "Тебе холодно?", "SNOWMAN WITH THE LANTERN", "Are you cold?"],
    warm: ["ДЕВОЧКА", "Нет. У меня тепло.", "GIRL", "No. I am warm."],
    song: ["СНЕГОВИКИ", "Тепло… держи… Мы напеваем по кругу. Посмотри, кто за кем светится, и подойди к нам в том же порядке.", "SNOWMEN", "Warm… hold… We hum in a ring. See who glows after whom, and walk to us in the same order."],
    again: ["СНЕГОВИКИ", "Ничего. Здесь можно присесть и не бояться. Споём ещё раз.", "SNOWMEN", "Never mind. Here one may sit down and not be afraid. We hum it again."],
    crystal: ["МАЛЕНЬКИЙ СНЕГОВИК", "Вот снежный кристалл. Если потеряешь дорогу, посмотри в него. Видишь тропу? Там блеснуло что-то золотое.", "LITTLE SNOWMAN", "Here is a snow crystal. If you lose the way, look into it. Do you see the path? Something golden flashed there."],
    golden: ["СКАЗКА", "Там, где рельсы ещё не знали своего имени, ждал золотой поезд. Не как цель, а как напоминание. Входи.", "TALE", "Where the rails did not know their name yet, the golden train was waiting. Not as an aim, but as a reminder. Step in."],
    ride1: ["СКАЗКА", "Если у тебя есть билет сердца, дорога всегда открыта.", "TALE", "If you have the ticket of the heart, the road is always open."],
    ride2: ["СНЕГОВИКИ", "Летом мы не исчезаем. Мы просто делаем круг. Держать не значит любить.", "SNOWMEN", "In summer we do not vanish. We only go round. To hold is not to love."],
    ride3: ["СКАЗКА", "И когда-нибудь, не сейчас, потом, всё найдёт своё, как реки океан.", "TALE", "And one day, not now, later, all will find its own, as rivers find the ocean."],
    told: ["ДЕВОЧКА","Мы сделали круг! Захочешь ещё, поезд ждёт на станции.","GIRL","We have gone all the way round! If you want it again, the train waits at the station."],
    back: ["ЗАЙЧИК", "Ты уже бывал у снеговиков. Прыгай в мешок у перрона, вернёмся туда.", "HARE", "You have been to the snowmen. Jump into the sack by the platform, we go back there."]
  };

  // ── The words at the foot of the picture: one after another, each as long as it is read ──────────────────────────────────────
  function captions() {
    var box = null, queue = [], left = 0, doc = root.document;
    function host() { return doc && (doc.fullscreenElement || (doc.querySelector && doc.querySelector(".bcm-mini-sim")) || doc.body); }
    function show(item) {
      if (!doc || !doc.createElement || !host() || !host().appendChild) return;
      if (!box) {
        box = doc.createElement("div"); box.id = "bcm-tale-words"; box.setAttribute && box.setAttribute("aria-live", "polite");
        if (box.style) box.style.cssText = "position:absolute;left:50%;bottom:max(11%,env(safe-area-inset-bottom));transform:translateX(-50%);width:min(680px,86%);box-sizing:border-box;padding:0 12px;color:#fff6e0;text-shadow:0 1px 3px #000,0 0 14px rgba(0,0,0,.9),0 0 2px #000;font:500 clamp(17px,2.4vmin + 6px,24px)/1.35 Georgia,'Times New Roman',serif;text-align:center;z-index:60;pointer-events:none";
      }
      if (!box.isConnected) host().appendChild(box);
      var en = root.BCMDialogue && root.BCMDialogue.language === "en", who = doc.createElement("div"), text = doc.createElement("div");
      // The voice of the tale needs no name; a name stands only by those who speak.
      who.textContent = item[0] === "СКАЗКА" ? "" : item[en ? 2 : 0]; text.textContent = item[en ? 3 : 1];
      if (who.style) who.style.cssText = "color:#ffd76a;font-size:.72em;letter-spacing:.12em;margin-bottom:3px";
      box.replaceChildren ? box.replaceChildren(who, text) : (box.textContent = text.textContent);
      if (box.style) box.style.display = "";
    }
    function hide() { if (box && box.style) box.style.display = "none"; }
    return {
      now: null,
      tell: function () { for (var i = 0; i < arguments.length; i += 1) queue.push(WORDS[arguments[i]]); },
      // What is said now matters more than what was to be said.
      cut: function () { queue.length = 0; left = 0; this.now = null; hide(); this.tell.apply(this, arguments); },
      step: function (dt) {
        if (left > 0) { left -= dt; if (left > 0) return; this.now = null; if (!queue.length) hide(); }
        if (!queue.length) return;
        this.now = queue.shift(); left = Math.max(2.6, 1.4 + this.now[1].length * 0.055); show(this.now);
      },
      busy: function () { return left > 0 || queue.length > 0; },
      dispose: function () { queue.length = 0; left = 0; if (box && box.remove) box.remove(); box = null; }
    };
  }
  // A curtain over the picture: white snow or the dark of the sack.
  function curtain() {
    var el = null, doc = root.document;
    return {
      set: function (color, opacity) {
        if (!doc || !doc.createElement) return;
        if (!el) { if (!(opacity > 0)) return; el = doc.createElement("div"); el.id = "bcm-tale-curtain"; if (el.style) el.style.cssText = "position:absolute;inset:0;z-index:55;pointer-events:none"; var h = doc.fullscreenElement || (doc.querySelector && doc.querySelector(".bcm-mini-sim")) || doc.body; if (h && h.appendChild) h.appendChild(el); }
        if (el.style) { el.style.background = color; el.style.opacity = String(opacity); el.style.display = opacity > 0 ? "" : "none"; }
      },
      dispose: function () { if (el && el.remove) el.remove(); el = null; }
    };
  }

  var live = null;
  function build(kit) {
    var T = kit.THREE, R = kit.planet.r, site = kit.site, mid = new T.Vector3(kit.planet.x, kit.planet.y, kit.planet.z), words = captions(), veil = curtain();
    var save = { step: 0, told: 0 }, UP = new T.Vector3(0, 1, 0);
    try { var kept = JSON.parse(root.localStorage.getItem(KEY)) || {}; if (kept.step >= 0 && kept.step <= 7) save.step = Math.floor(kept.step); if (kept.told > 0) save.told = Math.floor(kept.told); } catch (_) {}
    function keep() { try { root.localStorage.setItem(KEY, JSON.stringify(save)); } catch (_) {} }
    var soft = { fog: false }, group = new T.Group(); group.name = "tale-ticket"; kit.group.add(group);

    // ── Places on the round ground ─────────────────────────────────────────────────────────────────────────────────────────────
    // A zone is a flat piece of thinking: x to the right, z back, in metres from its middle. q turns it to the planet.
    function zone(bearing, metres) {
      var q = new T.Quaternion(), p = new T.Vector3(), s = new T.Vector3();
      kit.matrix([null, bearing, metres, 0, 0, 0]).decompose(p, q, s); return { q: q, back: q.clone().invert(), n: UP.clone().applyQuaternion(q) };
    }
    var yard = zone(0, 0), quarter = R * Math.PI / 2, car = zone(90, quarter), snow = zone(-90, quarter);
    function toN(z, x, y) { return new T.Vector3(Math.tan(x / R), 1, Math.tan(y / R)).normalize().applyQuaternion(z.q); }
    function local(z, n) { var v = n.clone().applyQuaternion(z.back); return v.y > 0.05 ? { x: Math.atan(v.x / v.y) * R, z: Math.atan(v.z / v.y) * R } : { x: 1e6, z: 1e6 }; }
    function put(o, z, x, y, high, turn) {
      var n = toN(z, x, y); o.position.copy(mid).addScaledVector(n, R + (high || 0));
      o.quaternion.setFromUnitVectors(z.n, n).multiply(z.q).multiply(new T.Quaternion().setFromAxisAngle(UP, (turn || 0) * Math.PI / 180)); return o;
    }
    // The railway goes round the whole planet: a is the angle along it (0 the harbour, 90° the open way, -90° the snow), side metres nearer to the harbour.
    var beta = BETA / R, axis = new T.Vector3(0, 0, 1).applyQuaternion(yard.q);
    function rail(o, a, side, high, turn) {
      var b = beta - (side || 0) / R, n = new T.Vector3(Math.sin(a) * Math.cos(b), Math.cos(a) * Math.cos(b), -Math.sin(b)).applyQuaternion(yard.q);
      var along = new T.Vector3(Math.cos(a), -Math.sin(a), 0).applyQuaternion(yard.q), back = new T.Vector3().crossVectors(along, n).normalize();
      o.position.copy(mid).addScaledVector(n, R + (high || 0));
      o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(along, n, back)).multiply(new T.Quaternion().setFromAxisAngle(UP, (turn || 0) * Math.PI / 180)); return o;
    }

    // ── Things: simple solids with their colours in the corners, one mesh a thing ──────────────────────────────────────────────
    var cloth = kit.material({ vertexColors: true, roughness: 0.85, fog: false });
    if (cloth.emissive) { cloth.emissive.set("#ffffff"); cloth.emissiveIntensity = 0; }
    var gold = kit.material({ vertexColors: true, roughness: 0.6, fog: false }); if (gold.emissive) { gold.emissive.set("#a86a08"); gold.emissiveIntensity = 0.55; }
    var lit = new T.MeshBasicMaterial({ vertexColors: true, fog: false });
    // part: [geometry, colour, x, y, z, turn x, turn y, turn z, stretch x, y, z]
    function thing(parts, name, material) {
      var pos = [], nor = [], col = [], c = new T.Color(), e = new T.Euler(), q = new T.Quaternion();
      parts.forEach(function (p) {
        var g = p[0].index ? p[0].toNonIndexed() : p[0].clone();
        g.applyMatrix4(new T.Matrix4().compose(new T.Vector3(p[2] || 0, p[3] || 0, p[4] || 0), q.setFromEuler(e.set(p[5] || 0, p[6] || 0, p[7] || 0)), new T.Vector3(p[8] || 1, p[9] || p[8] || 1, p[10] || p[8] || 1)));
        var a = g.attributes.position.array, b = g.attributes.normal.array; c.set(p[1]);
        for (var i = 0; i < a.length; i += 3) { pos.push(a[i], a[i + 1], a[i + 2]); nor.push(b[i], b[i + 1], b[i + 2]); col.push(c.r, c.g, c.b); }
        g.dispose();
      });
      var geo = new T.BufferGeometry(); geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); geo.setAttribute("normal", new T.Float32BufferAttribute(nor, 3)); geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
      var m = new T.Mesh(geo, material || cloth); m.name = name || "tale-thing"; m.userData.own = true; return m;
    }
    // Whatever never moves is poured into one mesh for each set and material: a weak computer draws a few things, not a hundred.
    var sets = {};
    function still(set, o) {
      o.updateMatrixWorld(true);
      o.traverse(function (m) {
        if (!m.isMesh) return; if (m.material !== cloth && m.material !== lit) throw new Error("tale: a still thing of another cloth");
        var key = m.material === lit ? "lit" : "cloth", to = (sets[set] = sets[set] || {})[key] = sets[set][key] || { p: [], n: [], c: [] }, g = m.geometry, v = new T.Vector3(), turn = new T.Matrix3().getNormalMatrix(m.matrixWorld), a = g.attributes;
        for (var i = 0; i < a.position.count; i += 1) { v.fromBufferAttribute(a.position, i).applyMatrix4(m.matrixWorld).sub(mid); to.p.push(v.x, v.y, v.z); v.fromBufferAttribute(a.normal, i).applyMatrix3(turn).normalize(); to.n.push(v.x, v.y, v.z); to.c.push(a.color.getX(i), a.color.getY(i), a.color.getZ(i)); }
        g.dispose();
      });
      return o;
    }
    function pour(set) {
      var o = new T.Group(); o.name = "tale-" + set; o.position.copy(mid); group.add(o);
      Object.keys(sets[set]).forEach(function (key) { var b = sets[set][key], g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(b.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(b.n, 3)); g.setAttribute("color", new T.Float32BufferAttribute(b.c, 3)); o.add(own(new T.Mesh(g, key === "lit" ? lit : cloth), "tale-" + set + "-" + key)); });
      return o;
    }
    var box = new T.BoxGeometry(1, 1, 1), ball = new T.SphereGeometry(0.5, 14, 10), tube = new T.CylinderGeometry(0.5, 0.5, 1, 14), cone = new T.ConeGeometry(0.5, 1, 12), ring = new T.TorusGeometry(0.5, 0.12, 6, 18), flat = new T.PlaneGeometry(1, 1);
    function own(m, name) { m.userData.own = true; if (name) m.name = name; return m; }
    function glow(color, opacity) { return new T.MeshBasicMaterial({ color: color, transparent: opacity < 1, opacity: opacity, depthWrite: !(opacity < 1), side: T.DoubleSide, fog: false }); }
    function cap(z, radius, color, high) {
      // A round piece of ground over the grey of the planet.
      var g = new T.RingGeometry(0.01, radius, 56, 12), p = g.attributes.position, i, v;
      for (i = 0; i < p.count; i += 1) { var x = p.getX(i), y = p.getY(i); v = toN(z, x, -y).multiplyScalar(R + high - (Math.hypot(x, y) > radius - 0.1 ? 0.6 : 0)); p.setXYZ(i, v.x, v.y, v.z); }
      g.computeVertexNormals(); var m = own(new T.Mesh(g, kit.material({ color: color, roughness: 1, fog: false })), "tale-ground"); m.position.copy(mid); group.add(m); return m;
    }
    function solid(o, x0, x1, z0, z1, top, side) { o.updateMatrixWorld(true); kit.body({ x0: x0, x1: x1, z0: z0, z1: z1, top: top === undefined ? Infinity : top, side: side }, o.matrix.clone().compose(o.position, o.quaternion, o.scale)); }

    function figure(coat, hat, size, extra) {
      var m = thing([[cone, coat, 0, 0.62, 0, 0, 0, 0, 0.62, 1.24, 0.62], [ball, "#e8b890", 0, 1.38, 0, 0, 0, 0, 0.36], [tube, hat, 0, 1.55, 0, 0, 0, 0, 0.38, 0.1, 0.38], [tube, hat, 0, 1.64, 0, 0, 0, 0, 0.27, 0.16, 0.27],
        [tube, coat, -0.24, 0.94, -0.14, 0.8, 0, -0.35, 0.13, 0.52, 0.13], [tube, coat, 0.24, 0.94, -0.14, 0.8, 0, 0.35, 0.13, 0.52, 0.13], [ball, "#e8b890", -0.34, 0.76, -0.33, 0, 0, 0, 0.13], [ball, "#e8b890", 0.34, 0.76, -0.33, 0, 0, 0, 0.13], [ball, "#20161a", -0.07, 1.41, -0.165, 0, 0, 0, 0.05], [ball, "#20161a", 0.07, 1.41, -0.165, 0, 0, 0, 0.05]].concat(extra || []), "tale-person");
      m.scale.setScalar(size || 1); return m;
    }
    function girlFigure() {
      return figure("#c8322e", "#c8322e", 0.78, [[ring, "#fff2df", 0, 1.17, 0, Math.PI / 2, 0, 0, 0.42], [ball, "#fff2df", 0, 1.78, 0, 0, 0, 0, 0.15], [ball, "#5a3320", 0, 1.36, 0.06, 0, 0, 0, 0.4, 0.42, 0.34], [tube, "#5a3320", -0.17, 1.12, 0.12, 0, 0, 0, 0.09, 0.42, 0.09], [tube, "#5a3320", 0.17, 1.12, 0.12, 0, 0, 0, 0.09, 0.42, 0.09]]);
    }
    function trainCar(golden, engine) {
      var body = golden ? "#e0a92e" : "#3c5468", trim = golden ? "#fff0b8" : "#8fa6b4", roof = golden ? "#b87a18" : "#26343f", dark = "#191c22", w, parts = [[box, dark, 0, 0.55, 0, 0, 0, 0, engine ? 7 : 8, 0.3, 2], [box, trim, 0, 1.05, 0, 0, 0, 0, engine ? 7.1 : 8.1, 0.1, 2.5]];
      for (w = -1; w <= 1; w += 2) [-2.8, -1.8, 1.8, 2.8].forEach(function (x) { parts.push([tube, dark, x, 0.42, w * 0.95, Math.PI / 2, 0, 0, 0.8, 0.14, 0.8], [tube, trim, x, 0.42, w * 1.04, Math.PI / 2, 0, 0, 0.3, 0.06, 0.3]); });
      if (engine) {
        parts.push([tube, body, 1.1, 1.95, 0, 0, 0, Math.PI / 2, 1.7, 4.6, 1.7], [tube, trim, 3.42, 1.95, 0, 0, 0, Math.PI / 2, 1.5, 0.12, 1.5], [tube, dark, 2.5, 3.1, 0, 0, 0, 0, 0.5, 1, 0.5], [cone, trim, 2.5, 3.7, 0, Math.PI, 0, 0, 0.9, 0.5, 0.9], [ball, trim, 0.9, 2.9, 0, 0, 0, 0, 0.7],
          [box, body, -2.2, 2.2, 0, 0, 0, 0, 2.4, 2.2, 2.4], [box, roof, -2.2, 3.4, 0, 0, 0, 0, 2.8, 0.2, 2.8], [cone, trim, 3.9, 0.7, 0, 0, 0, -Math.PI / 2, 1.2, 0.9, 1.8]);
      } else parts.push([box, body, 0, 1.55, 0, 0, 0, 0, 7.8, 0.95, 2.4], [box, body, 0, 2.95, 0, 0, 0, 0, 7.8, 0.35, 2.4], [box, roof, 0, 3.24, 0, 0, 0, 0, 8.1, 0.24, 2.7], [box, trim, -3.75, 2.3, 0, 0, 0, 0, 0.25, 1.3, 2.42], [box, trim, 3.75, 2.3, 0, 0, 0, 0, 0.25, 1.3, 2.42]);
      var o = new T.Group(), light = []; o.add(thing(parts, "tale-train-body", golden ? gold : cloth));
      if (engine) light.push([ball, golden ? "#fffbe0" : "#ffe9a8", 3.6, 2.9, 0, 0, 0, 0, 0.5], [box, "#ffd98a", -2.2, 2.6, 1.22, 0, 0, 0, 1.2, 0.8, 0.04], [box, "#ffd98a", -2.2, 2.6, -1.22, 0, 0, 0, 1.2, 0.8, 0.04]);
      else [-2.7, -1.35, 0, 1.35, 2.7].forEach(function (x) { for (var s = -1; s <= 1; s += 2) light.push([box, golden ? "#fff2b0" : "#ffcf7a", x, 2.35, s * 1.1, 0, 0, 0, 0.95, 0.75, 0.04]); });
      o.add(thing(light, "tale-train-light", lit)); return o;
    }
    function train(bright) {
      var o = { cars: [trainCar(bright, true), trainCar(bright), trainCar(bright), trainCar(bright)], angle: 0, shown: true };
      o.cars.forEach(function (c) { c.name = bright ? "tale-golden-train" : "tale-train"; group.add(c); });
      // a: where the middle carriage stands on the round of the rails.
      o.at = function (a) { o.angle = a; o.cars.forEach(function (c, i) { rail(c, a + (12.6 - i * 8.6 + (i ? 0 : -0.3)) / (R * Math.cos(beta)), 0, 0.12, 0); }); };
      o.show = function (on) { o.shown = on; o.cars.forEach(function (c) { c.visible = on; }); };
      return o;
    }
    var aim = null;
    // Where to go is shown by the ray itself: it flies a little ahead of the one who walks and waits there (lead, below).
    function setGoal(z, x, y) { aim = z ? toN(z, x, y) : null; }
    var SHOTS = {
      // [seconds, eye from, eye to, look from, look to, angle from, angle to], in the metres of the quay.
      wide: [7.5, [-6.4, 3.4, 8.4], [-3.1, 1.05, 3.4], [1.2, 2.2, -2.0], [0.62, 1.42, -0.5], 40, 36],
      close: [6.4, [-1.25, 1.34, 2.05], [-0.80, 1.24, 1.62], [0.22, 1.06, 0.0], [0.24, 1.04, 0.0], 33, 30],
      // The great one: the pages turn, the ticket is torn out and shown. The camera comes near in the first third and then only breathes.
      found: [15.4, [-0.80, 1.27, 1.55], [-0.42, 1.15, 1.30], [0.10, 1.02, 0.10], [-0.06, 0.985, 0.20], 31, 30, 3],
      // The children come out of the shining papers; then the eye goes along the singing faces.
      choir: [10.6, [0.10, 1.22, 2.9], [-0.75, 1.30, 4.3], [0.15, 1.15, -0.4], [-0.45, 0.82, -0.1], 38, 36, 2.4],
      faces: [16.6, [-2.35, 1.06, 1.75], [0.55, 0.98, 2.35], [-1.62, 0.98, -0.1], [0.42, 0.84, 0.35], 34, 36]
    };
    function reached(feet, metres) { return !!aim && Math.acos(Math.min(1, feet.n.dot(aim))) * R <= (metres || NEAR); }

    // ── The harbour ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    // The first scene: the newspaper stand by the water (tale-stand.js). Its own flat ground: x right, z towards the pad.
    var quay = zone(70, 26), dream = new T.Object3D();
    function bend(x, high, z) { return toN(quay, x, z).multiplyScalar(R + high).add(mid); }
    var stand = root.BCMTaleStand ? root.BCMTaleStand.build(T, { group: group, middle: mid, bend: bend, load: kit.load,
      turn: function (x, z) { return put(dream, quay, x, z, 0, 0).quaternion.clone(); },
      flat: function (p) { var n = p.clone().sub(mid), high = n.length() - R, at = local(quay, n.normalize()); return { x: at.x, y: high, z: at.z }; } }) : null;
    var PAGES = root.BCMTaleStand ? root.BCMTaleStand.PAGES : [[2, 1.5, 0]], GIRL = { x: 0, z: 0 };
    // What one walks round: the stand, the girl, the edge of the water.
    put(dream, quay, 1.35, -1.05, 0, 0); solid(dream, -0.95, 0.95, -0.95, 0.95); put(dream, quay, 0, 0, 0, 0); solid(dream, -0.2, 0.2, -0.2, 0.3, undefined, 0.3); [-24, -12, 0, 12, 24].forEach(function (x) { put(dream, quay, x, -5.1, 0, 0); solid(dream, -6.2, 6.2, -0.6, 0.6, undefined, 0.3); });
    put(dream, quay, 0, 0, 0, 0);
    // Near the edge a low kerb of stone, so that nobody looks for a way over the water.
    [-24, -16, -8, 0, 8, 16, 24].forEach(function (x) { still("harbour", put(thing([[box, "#39404d", 0, 0.05, 0, 0, 0, 0, 7.96, 0.34, 0.42], [box, "#8b96ab", 0, 0.225, 0, 0, 0, 0, 7.9, 0.03, 0.36]], "tale-kerb", lit), quay, x, -4.42, 0, 0)); });

    function ticketFace() {
      var c = root.document && root.document.createElement ? root.document.createElement("canvas") : null, g; if (!c) return null; c.width = 256; c.height = 128; g = c.getContext && c.getContext("2d"); if (!g) return null;
      g.fillStyle = "#f0b92a"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#ffe58a"; g.fillRect(8, 8, 240, 112); g.fillStyle = "#e9ad1f"; g.fillRect(13, 13, 230, 102); g.fillStyle = "#5a2c08"; g.textAlign = "center"; g.font = "700 30px Georgia,serif"; g.fillText("ЗОЛОТОЙ", 128, 52); g.fillText("БИЛЕТ", 128, 84); g.font = "italic 14px Georgia,serif"; g.fillText("в завтрашний день", 128, 105);
      var t = new T.CanvasTexture(c); t.minFilter = T.LinearFilter; t.generateMipmaps = false; return t;
    }
    // The pad of the ship in the colours of this night: dark steel, small warm lamps, no column of light.
    (function () {
      var pad = kit.group.getObjectByName("sector-landing-site"), steel = new T.MeshBasicMaterial({ color: "#20283a", fog: false }), warm = new T.MeshBasicMaterial({ color: "#ffb764", fog: false }); if (!pad) return;
      pad.traverse(function (m) { if (!m.isMesh) return; if (m === site.beam) { m.material.opacity = 0; return; } var ball = m.geometry.type === "SphereGeometry", old = m.material; m.material = ball || m.geometry.type === "TorusGeometry" ? warm : steel; if (ball) m.scale.setScalar(0.42); if (m.geometry.type === "TorusGeometry") m.scale.set(1, 1, 0.12); if (old.dispose) old.dispose(); });
    })();

    // ── The railway round the planet and the platform ──────────────────────────────────────────────────────────────────────────
    (function () {
      var pos = [], n = 160, a, i, k, o = new T.Object3D(), v = new T.Vector3(), parts = [], c = Math.cos(beta) * R;
      // Two rails as ribbons and a sleeper every four metres.
      [-0.72, 0.72].forEach(function (s) { for (i = 0; i < n; i += 1) { var q = []; for (k = 0; k < 2; k += 1) { a = (i + k) / n * Math.PI * 2; rail(o, a, s - 0.07, 0.24); q.push(o.position.clone().sub(mid)); rail(o, a, s + 0.07, 0.24); q.push(o.position.clone().sub(mid)); } [0, 1, 2, 2, 1, 3].forEach(function (j) { pos.push(q[j].x, q[j].y, q[j].z); }); } });
      var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(pos, 3)); g.computeVertexNormals(); var rails = own(new T.Mesh(g, glow("#b9c4cc", 1)), "tale-rails"); rails.position.copy(mid); group.add(rails);
      var count = Math.floor(c * Math.PI * 2 / 2.2), sleepers = own(new T.InstancedMesh(new T.BoxGeometry(0.4, 0.2, 2.3), kit.material({ color: "#4a3a2c", roughness: 1, fog: false }), count), "tale-sleepers");
      for (i = 0; i < count; i += 1) { rail(o, i / count * Math.PI * 2, 0, 0.08); o.updateMatrix(); v.copy(o.position); sleepers.setMatrixAt(i, o.matrix); } sleepers.frustumCulled = false; group.add(sleepers);
      for (i = -4; i <= 4; i += 1) { var slab = thing([[box, "#565a62", 0, 0.05, 0, 0, 0, 0, 3.7, 0.55, 4], [box, "#ffd76a", 0, 0.335, -1.85, 0, 0, 0, 3.7, 0.02, 0.16]], "tale-platform"); rail(slab, i * 3.55 / c, 3.6, 0); still("harbour", slab); solid(slab, -1.8, 1.8, -2, 2, 0.325, 0.05); }
      var hall = thing([[box, "#6b4436", 0, 1.9, 0, 0, 0, 0, 7, 3.8, 3], [cone, "#38444e", 0, 4.9, 0, 0, Math.PI / 4, 0, 9.4, 2.4, 4.6], [box, "#ffdf9a", -2, 1.8, -1.52, 0, 0, 0, 1.3, 1.7, 0.05], [box, "#ffdf9a", 2, 1.8, -1.52, 0, 0, 0, 1.3, 1.7, 0.05], [box, "#6b4436", 0, 6, 0, 0, 0, 0, 1.6, 3.4, 1.6], [cone, "#38444e", 0, 8.5, 0, 0, Math.PI / 4, 0, 2.6, 1.8, 2.6], [tube, "#fff3cf", 0, 6.7, 0.84, Math.PI / 2, 0, 0, 1.2, 0.06, 1.2], [tube, "#fff3cf", 0, 6.7, -0.84, Math.PI / 2, 0, 0, 1.2, 0.06, 1.2]], "tale-station");
      rail(hall, 11 / c, 8.2, 0); still("harbour", hall); solid(hall, -3.5, 3.5, -1.5, 1.5);
    })();
    var plain = train(false), golden = train(true); plain.at(-1.1); plain.show(false); golden.at(0); golden.show(save.step === 7);
    var door = rail(new T.Object3D(), 0, 2.4, 0), doorN = door.position.clone().sub(mid).normalize(), doorAt = local(yard, doorN);

    // ── The carriage: a long room on the open way ──────────────────────────────────────────────────────────────────────────────
    var inside = new T.Group(); inside.name = "tale-carriage"; group.add(inside);
    for (var s = -6; s <= 6; s += 1) {
      var parts = [[box, s % 2 ? "#6a4a32" : "#7a583c", 0, -0.02, 0, 0, 0, 0, 4.4, 0.12, 2.06], [box, "#8a6a4a", -2.15, 0.6, 0, 0, 0, 0, 0.14, 1.2, 2.06], [box, "#8a6a4a", 2.15, 0.6, 0, 0, 0, 0, 0.14, 1.2, 2.06], [box, "#a8865e", -2.15, 2.5, 0, 0, 0, 0, 0.14, 0.7, 2.06], [box, "#a8865e", 2.15, 2.5, 0, 0, 0, 0, 0.14, 0.7, 2.06], [box, "#8a6a4a", -2.15, 1.7, 1, 0, 0, 0, 0.16, 1.2, 0.2], [box, "#8a6a4a", 2.15, 1.7, 1, 0, 0, 0, 0.16, 1.2, 0.2], [box, "#c9ad82", 0, 2.92, 0, 0, 0, 0, 4.4, 0.12, 2.06]];
      if (Math.abs(s) === 6) parts.push([box, "#8a6a4a", 0, 1.45, s > 0 ? 1 : -1, 0, 0, 0, 4.4, 2.9, 0.14]);
      still("carriage", put(thing(parts, "tale-carriage-part"), car, 0, s * 2, 0));
      still("carriage", put(thing([[box, "#ffdf9a", 0, 2.84, 0, 0, 0, 0, 0.9, 0.05, 0.3]], "tale-carriage-lamp", lit), car, 0, s * 2, 0));
    }
    // Benches with people and their papers on both sides; the way between them is free.
    var papers = [], coats = ["#5a5f68", "#6a5a50", "#4e5a52", "#66606e", "#58504a", "#4a5562", "#6e6658", "#505058"];
    coats.forEach(function (coat, i) {
      var side = i % 2 ? 1 : -1, z = 7.4 - Math.floor(i / 2) * 4.2 - (i % 2) * 0.7, bench = put(thing([[box, "#7a2e2a", 0, 0.42, 0, 0, 0, 0, 0.7, 0.16, 1.5], [box, "#7a2e2a", side * 0.34, 0.8, 0, 0, 0, 0, 0.12, 0.8, 1.5]], "tale-bench"), car, side * 1.72, z, 0); still("carriage", bench);
      var man = figure(coat, "#33363c", 0.92); put(man, car, side * 1.62, z, -0.14, side > 0 ? 90 : -90); still("carriage", man);
      var sheet = own(new T.Mesh(flat, glow("#f2ead2", 1)), "tale-paper"); sheet.scale.set(0.24, 0.32, 1); inside.add(sheet); papers.push({ m: sheet, side: side, z: z, t: i * 0.37 });
    });
    function inspector() {
      var o = new T.Group(); o.add(figure("#d8e62a", "#2b3038", 1.12, [[box, "#ff7a1a", 0, 0.98, -0.2, 0, 0, 0, 0.36, 0.5, 0.06]]), thing([[tube, "#ffffff", 0, 0.34, 0, 0, 0, 0, 0.56, 0.07, 0.56], [tube, "#ffffff", 0, 0.6, 0, 0, 0, 0, 0.42, 0.07, 0.42], [box, "#ffffff", 0, 0.98, -0.235, 0, 0, 0, 0.36, 0.07, 0.02]], "tale-stripes", lit)); o.name = "tale-inspector"; return o;
    }
    function beast() {
      var o = new T.Group(), fur = "#262a3a"; o.add(thing([[ball, fur, 0, 1.15, 0.1, 0, 0, 0, 1.1, 1.1, 2.1], [ball, fur, 0, 1.75, -0.95, 0, 0, 0, 0.8, 0.8, 0.9], [cone, fur, 0, 1.62, -1.5, -Math.PI / 2, 0, 0, 0.5, 0.7, 0.45], [cone, fur, -0.26, 2.25, -0.85, 0, 0, 0.2, 0.3, 0.6, 0.22], [cone, fur, 0.26, 2.25, -0.85, 0, 0, -0.2, 0.3, 0.6, 0.22], [tube, fur, -0.36, 0.45, -0.6, 0, 0, 0, 0.26, 0.95, 0.26], [tube, fur, 0.36, 0.45, -0.6, 0, 0, 0, 0.26, 0.95, 0.26], [tube, fur, -0.36, 0.45, 0.75, 0, 0, 0, 0.26, 0.95, 0.26], [tube, fur, 0.36, 0.45, 0.75, 0, 0, 0, 0.26, 0.95, 0.26], [tube, fur, 0, 1.7, 1.25, 0.9, 0, 0, 0.16, 1, 0.16]], "tale-beast"),
        thing([[ring, "#d8ff5a", 0, 1.15, -0.25, 0, 0, 0, 1.12, 1.12, 0.7], [ring, "#d8ff5a", 0, 1.15, 0.5, 0, 0, 0, 1.08, 1.08, 0.7]], "tale-stripes", lit));
      var eyes = thing([[ball, "#ffb02e", -0.2, 1.86, -1.34, 0, 0, 0, 0.17], [ball, "#ffb02e", 0.2, 1.86, -1.34, 0, 0, 0, 0.17]], "tale-eyes", lit), look = own(new T.Mesh(new T.ConeGeometry(1.5, 9, 18, 1, true), glow("#ffb02e", 0.16)), "tale-look"); look.rotation.x = Math.PI / 2 - 0.1; look.position.set(0, 1.35, -5.6); o.add(eyes, look); o.eyes = eyes; o.look = look; return o;
    }
    var guards = [inspector(), inspector()], beasts = [beast(), beast()]; guards.concat(beasts).forEach(function (g) { g.visible = false; inside.add(g); });
    function hareFigure() { return thing([[ball, "#f1ede6", 0, 0.28, 0.05, 0, 0, 0, 0.42, 0.5, 0.5], [ball, "#f1ede6", 0, 0.64, -0.12, 0, 0, 0, 0.34], [ball, "#f1ede6", -0.08, 0.98, -0.08, 0.1, 0, 0.12, 0.1, 0.5, 0.08], [ball, "#f1ede6", 0.08, 0.98, -0.08, 0.1, 0, -0.12, 0.1, 0.5, 0.08], [ball, "#ffb7b7", 0, 0.62, -0.29, 0, 0, 0, 0.05], [ball, "#20161a", -0.09, 0.69, -0.26, 0, 0, 0, 0.05], [ball, "#20161a", 0.09, 0.69, -0.26, 0, 0, 0, 0.05], [ball, "#ffffff", 0, 0.24, 0.32, 0, 0, 0, 0.17]], "tale-hare"); }
    function sackThing() { return thing([[ball, "#a88454", 0, 0.55, 0, 0, 0, 0, 1.25, 1.2, 1.25], [cone, "#a88454", 0, 1.2, 0, 0, 0, 0, 0.8, 0.7, 0.8], [ring, "#6e4f2c", 0, 1.22, 0, Math.PI / 2, 0, 0, 0.5], [cone, "#c09a66", 0, 1.55, 0, Math.PI, 0, 0, 0.7, 0.45, 0.7]], "tale-sack"); }
    var hare = hareFigure(), sack = sackThing(); inside.add(put(hare, car, 0.95, CAR.sack + 0.3, 0.04, 180), put(sack, car, -0.1, CAR.sack - 0.5, 0.04));
    // The same two wait by the platform for whoever has been to the snow before.
    var hare2 = hareFigure(), sack2 = sackThing(), waits = { x: doorAt.x - 9, z: doorAt.z + 3.4 }; group.add(put(hare2, yard, waits.x + 1.3, waits.z, 0, 200), put(sack2, yard, waits.x, waits.z - 1, 0));

    // ── The wood of the snowmen ────────────────────────────────────────────────────────────────────────────────────────────────
    cap(snow, 44, "#e9f1ff", 0.05);
    (function () { for (var i = 0; i < 26; i += 1) { var a = i * 2.399, d = 15 + (i * 7) % 22, x = Math.sin(a) * d, z = Math.cos(a) * d; if (x > 4 && z > -11 && z < 13) continue; var h = 3 + (i * 5) % 4, t = thing([[tube, "#4a3524", 0, 0.5, 0, 0, 0, 0, 0.35, 1, 0.35], [cone, "#2f5a48", 0, h * 0.42, 0, 0, 0, 0, h * 0.62, h * 0.62, h * 0.62], [cone, "#dfeaf6", 0, h * 0.62, 0, 0, 0, 0, h * 0.5, h * 0.5, h * 0.5], [cone, "#3a6a54", 0, h * 0.78, 0, 0, 0, 0, h * 0.36, h * 0.42, h * 0.36]], "tale-fir"); still("snow", put(t, snow, x, z, 0, i * 40)); solid(t, -0.2, 0.2, -0.2, 0.2); } })();
    function snowman(size, extra, crooked) {
      var white = "#f7fbff", coal = "#1c1c22", list = [[ball, white, 0, 0.5, 0, 0, 0, 0, 1.2, 1.1, 1.2], [ball, white, 0, 1.3, 0, 0, 0, 0, 0.9], [ball, white, 0, 1.95, 0, 0, 0, 0, 0.64], [cone, "#ff8a2a", 0, 1.95, -0.45, -Math.PI / 2, 0, 0, 0.12, 0.4, 0.12], [ball, coal, -0.12, 2.06, -0.28, 0, 0, 0, 0.08], [ball, coal, 0.12, 2.06, -0.28, 0, 0, 0, 0.08], [ball, coal, 0, 1.4, -0.44, 0, 0, 0, 0.09], [ball, coal, 0, 1.18, -0.43, 0, 0, 0, 0.09], [tube, "#5a4030", -0.62, 1.45, 0, 0, 0, 1, 0.06, 0.8, 0.06], [tube, "#5a4030", 0.62, 1.45, 0, 0, 0, -1, 0.06, 0.8, 0.06]];
      for (var i = -2; i <= 2; i += 1) list.push([ball, coal, i * 0.06, 1.83 + i * i * 0.012 + (crooked ? i * 0.02 : 0), -0.3, 0, 0, 0, 0.045]);
      var o = new T.Group(); o.add(thing(list.concat(extra || []), "tale-snowman-body")); var halo = own(new T.Mesh(new T.SphereGeometry(1.25, 18, 12), glow("#ffcf6a", 0.3)), "tale-warmth"); halo.position.y = 1.2; halo.visible = false; o.add(halo); o.halo = halo; o.scale.setScalar(size); o.name = "tale-snowman"; return o;
    }
    var men = [snowman(1.05, [[box, "#9fe8ff", 1, 1.35, -0.1, 0, 0, 0, 0.3, 0.42, 0.3], [cone, "#c8f4ff", 1, 1.66, -0.1, 0, 0, 0, 0.36, 0.22, 0.36], [tube, "#2b3038", 0, 2.28, 0, 0, 0, 0, 0.7, 0.05, 0.7], [tube, "#2b3038", 0, 2.45, 0, 0, 0, 0, 0.44, 0.34, 0.44]]),
      snowman(1, [[tube, "#5a4030", -1, 1.9, -0.1, 0, 0, 0, 0.05, 0.9, 0.05], [ball, "#2f6a48", -1, 2.4, -0.1, 0, 0, 0, 0.4, 0.55, 0.4], [ring, "#2f6a48", 0, 2.2, 0, Math.PI / 2, 0, 0, 0.7]]), snowman(1.12, [[ring, "#c8322e", 0, 1.68, 0, Math.PI / 2, 0, 0, 0.72], [box, "#c8322e", 0.2, 1.4, -0.42, 0, 0, 0.1, 0.16, 0.5, 0.06]], true), snowman(0.6, [[cone, "#3a7ac8", 0, 2.4, 0, 0, 0, 0, 0.6, 0.6, 0.6], [ball, "#ffffff", 0, 2.72, 0, 0, 0, 0, 0.16]])];
    var ways = men.map(function (m, i) { var a = (-135 + i * 90) * Math.PI / 180, x = Math.sin(a) * SNOW.ring, z = -Math.cos(a) * SNOW.ring, turn = Math.atan2(x, z) * 180 / Math.PI; put(m, snow, x, z, 0, turn); group.add(m); solid(m, -0.35, 0.35, -0.35, 0.35); return { x: x, z: z }; });
    var girl2 = girlFigure(); group.add(put(girl2, snow, -3.2, -1.4, 0, 200));
    var steps = PATH.map(function (p) { var o = new T.Group(); o.add(own(new T.Mesh(new T.IcosahedronGeometry(0.26, 1), glow("#fff0b0", 1))), own(new T.Mesh(new T.IcosahedronGeometry(0.6, 1), glow("#ffcf6a", 0.35)))); o.name = "tale-step"; o.visible = false; group.add(put(o, snow, p[0], p[1], 1.1)); return o; });
    var crystal = (function () {
      var g = new T.OctahedronGeometry(0.05, 0), c = new T.Color(), col = []; if (g.index) g = g.toNonIndexed();
      for (var i = 0; i < g.attributes.position.count; i += 1) { c.set(["#f4fdff", "#9fe0f7", "#cdf3ff", "#6fbfe6", "#b7ebfb", "#7fd0ee", "#e3fbff", "#5aaedb"][Math.floor(i / 3) % 8]); col.push(c.r, c.g, c.b); }
      g.setAttribute("color", new T.Float32BufferAttribute(col, 3)); return own(new T.Mesh(g, lit), "tale-crystal");
    })(); crystal.scale.set(1, 1.7, 1); crystal.visible = false; group.add(crystal);
    var ticket = own(new T.Mesh(new T.PlaneGeometry(0.2, 0.1), new T.MeshBasicMaterial({ color: "#ffffff", map: ticketFace(), side: T.DoubleSide, fog: false })), "tale-golden-ticket"); ticket.visible = false; group.add(ticket);
    // Snow in the air: round the eye, wherever the eye is.
    var FLAKES = 420, flakes = new T.BufferGeometry(), fp = new Float32Array(FLAKES * 3); for (var f = 0; f < fp.length; f += 1) { var chance = Math.sin(f * 127.1 + 311.7) * 43758.5453; fp[f] = (chance - Math.floor(chance)) * 26 - 13; } flakes.setAttribute("position", new T.BufferAttribute(fp, 3));
    var fall = own(new T.Points(flakes, new T.PointsMaterial({ color: "#ffffff", size: 0.09, transparent: true, opacity: 0.9, depthWrite: false, fog: false })), "tale-snowfall"); fall.frustumCulled = false; fall.visible = false; group.add(fall);

    // ── The course of the tale ─────────────────────────────────────────────────────────────────────────────────────────────────
    var harbour = pour("harbour"), wood = pour("snow"), room = pour("carriage");
    // Only what can be seen from here is drawn; from the golden train everything can.
    function scenery() { var all = S.act === "ride"; harbour.visible = all || S.place === yard; wood.visible = all || S.place === snow; inside.visible = room.visible = S.place === car; men.forEach(function (m) { m.visible = wood.visible; }); girl2.visible = wood.visible; if (stand) stand.show(harbour.visible); }
    var S = { place: yard, time: 0, ray: 0, rayLeft: 0, caught: 0, met: false, act: "", wait: 0, still: 0, look: 0, goZ: undefined, away: false, song: null, light: 0, ride: null, roll: 0, seen: 0, shot: null, held: 0, given: 0, felt: 0 }, last = new T.Vector3(), eye = new T.Vector3();
    function go(z, x, y, tx, ty) { S.place = z; kit.feet(toN(z, x, y), toN(z, tx, ty)); last.copy(site.feet.n); }
    function en() { return !!(root.BCMDialogue && root.BCMDialogue.language === "en"); }
    function next(step) { save.step = step; keep(); }
    function aimYard() {
      hare2.visible = sack2.visible = save.step >= 4 && save.step < 7;
      if (save.step === 0 || save.step === 7) { if (S.met) setGoal(null); else setGoal(quay, 0, 2.2); } else if (save.step >= 4) setGoal(yard, waits.x, waits.z); else setGoal(yard, doorAt.x, doorAt.z, 0.33);
    }
    function start() {
      S.place = yard; S.met = false; S.act = ""; S.caught = 0; S.wait = 0; last.copy(site.feet.n);
      if (stand) { stand.gold(0); stand.watch(null); stand.gone(save.step > 0 && save.step < 7); if (stand.choir) { if (save.step > 0) { stand.choir.present(true); } stand.choir.load(); } } golden.at(0); golden.show(save.step === 7); S.away = true; aimYard();
      // Out of the ship, eyes on where the light is, whichever way the ship stands.
      if (aim) kit.feet(site.feet.n.clone(), aim);
      if (save.step === 0) { words.cut(); shoot("wide"); S.first = 1.2; } else if (save.step === 7) words.cut("told"); else if (save.step >= 4) words.cut("back"); else callTrain();
    }
    // ── The eye of the story: one look at a time, and the one who is in a hurry may walk on ───────────────────────────────────
    function shoot(name, then) { S.shot = { name: name, t: 0, then: then || null }; screen(true); }
    // A slow computer draws fewer pictures, but the voice does not wait: while it sounds, it says how far the scene has gone.
    function heard() { return S.act === "choir" && stand && stand.choir && stand.choir.voice ? stand.choir.voice.time() : null; }
    function inShot(dt, want) {
      var s = S.shot, d = SHOTS[s.name], song = heard(); s.t += dt; if (song !== null) s.t = Math.max(s.t, song - (s.name === "faces" ? SHOTS.choir[0] : 0)); if (want && s.t > 1 && (want.jump || s.name === "wide" && s.t > 2.2 && Math.abs(want.ahead || 0) > 0.5)) s.t = d[0];
      if (s.t < d[0]) return; S.shot = null; screen(false); if (s.then) s.then();
    }
    // While the story looks, the buttons of the ship are out of the picture.
    function screen(on) {
      var d = root.document, host = d && d.querySelector && d.querySelector(".bcm-mini-sim"); if (!host || !host.classList) return; host.classList.toggle("bcm-tale-scene", on); if (d.body && d.body.classList) d.body.classList.toggle("bcm-tale-look", on);
      if (d.getElementById && !d.getElementById("bcm-tale-style")) { var st = d.createElement("style"); st.id = "bcm-tale-style"; st.textContent = ".bcm-tale-scene::before,.bcm-tale-scene::after{content:'';position:absolute;left:0;right:0;height:0;background:#000;z-index:50;pointer-events:none;transition:height .9s ease}.bcm-tale-scene::before{top:0;height:9%}.bcm-tale-scene::after{bottom:0;height:15%}body.bcm-tale-look #bcm-tale-words{bottom:max(1.6%,env(safe-area-inset-bottom))!important;min-height:11%;display:flex;flex-direction:column;justify-content:center}body.bcm-tale-look button,body.bcm-tale-look .bcm-mini-sim-status,body.bcm-tale-look .bcm-comic-dialogs{opacity:0!important;visibility:hidden!important;pointer-events:none!important}"; if (d.head) d.head.appendChild(st); }
    }
    // The ray flies ahead, never further than a few steps, and comes back when one stands still.
    function lead(feet) {
      if (!stand) return; if (S.shot || S.act === "ride" || S.act === "tumble" || S.act === "beasts" && S.look < 0) { stand.ray(null); return; }
      if (S.met && S.place === yard && (save.step === 0 || save.step === 7)) { var p = PAGES[S.ray]; stand.ray(bend(p[0], p[1], p[2])); return; }
      if (!aim) { stand.ray(null); return; } var c = Math.min(1, feet.n.dot(aim)), arc = Math.acos(c), go = Math.min(arc, 4.2 / R), side = aim.clone().addScaledVector(feet.n, -c); if (side.lengthSq() < 1e-9) side.copy(feet.face); side.normalize();
      stand.ray(feet.n.clone().multiplyScalar(Math.cos(go)).addScaledVector(side, Math.sin(go)).multiplyScalar(R + 1.35).add(mid));
    }
    // The line at the foot of the picture and the owner's voice that says it.
    function tell(words_, voice) { words.cut(words_); if (stand && stand.teller) stand.teller.say(voice || words_); }
    // Scene five: no children in the file yet, or an old computer that has not loaded them: the train simply comes.
    function sing(then) {
      if (stand) { stand.gold(0); stand.watch(null); } if (!stand || !stand.choir || !stand.choir.start()) { if (stand) stand.watch(eye); then(); return; }
      S.act = "choir"; stand.mood("happy"); S.felt = 26; words.cut(); if (stand.teller) stand.teller.stop(); S.lines = [[0.3, "choir1"], [14.4, "choir2"]]; S.sung = 0;
      shoot("choir", function () { shoot("faces", function () { S.lines = null; stand.choir.hush(); stand.watch(eye); then(); }); });
    }
    function callTrain() { plain.show(true); plain.at(-1.1); S.act = "coming"; tell("perron"); setGoal(yard, doorAt.x, doorAt.z, 0.33); }
    // Which sheet the ray is on; never twice the same.
    function jumpRay() { S.ray = (S.ray + 1 + Math.floor(kit.random() * (PAGES.length - 1))) % PAGES.length; S.rayLeft = 9; }
    function pageAt(i) { return local(yard, toN(quay, PAGES[i][0], PAGES[i][2])); }
    function inYard(dt) {
      var feet = site.feet, at = local(yard, feet.n), door = Math.hypot(at.x - doorAt.x, at.z - doorAt.z);
      // Told once, the golden train takes one round the planet whenever one steps into it.
      if (save.step === 7 && golden.shown) { if (door > 6) S.away = true; if (S.away && door < NEAR) { ride(0, 1); return; } }
      if (save.step === 0 || save.step === 7) {
        if (!S.met) { if (!reached(feet, 3)) return; S.met = true; setGoal(null); tell("paper"); if (stand) { stand.mood("look"); stand.gold(1); stand.watch(null); } shoot("close", function () { if (stand) { stand.mood(null); stand.gold(0); stand.watch(eye); } jumpRay(); tell("search"); }); return; }
        S.rayLeft -= dt; if (S.rayLeft <= 0) jumpRay();
        var q = pageAt(S.ray); if (Math.hypot(at.x - q.x, at.z - q.z) > 1.75) return;
        S.caught += 1;
        if (S.caught < CATCH) { if (stand) { stand.mood("wow"); S.felt = 3; } tell(S.caught === 1 ? "ray1" : "ray2"); kit.say(S.caught + "/" + CATCH); jumpRay(); return; }
        golden.show(false); next(1); if (stand) { stand.mood("wow"); S.felt = 20; stand.watch(null); } if (!stand || !stand.tear(function (beat) { if (beat === "contest") words.cut(); else if (beat === "ticket") { tell("ticket"); stand.mood("happy"); } else if (beat === "back") tell("contest"); else if (beat === "tear") tell("torn"); else if (beat === "mine") tell("ticket2", "mine"); else if (beat === "kept") kit.say(en() ? "The golden ticket is in the inventory" : "Золотой билет в инвентаре"); })) words.cut("contest", "ticket", "ticket2"); S.act = "found"; shoot("found", function () { sing(callTrain); }); return;
      }
      if (save.step >= 4) { if (reached(feet)) tumble(); return; }
      if (S.act === "stands" && reached(feet)) enterCar();
    }
    function enterCar() {
      S.act = "papers"; S.wait = 0; S.still = 0; next(2); setGoal(null); guards.forEach(function (g) { g.visible = false; }); beasts.forEach(function (g) { g.visible = false; });
      go(car, 0, CAR.start, 0, 0); words.cut("papers"); hare.visible = false; put(sack, car, -0.1, CAR.sack - 0.5, 0.04);
    }
    function inCar(dt) {
      var feet = site.feet, at = local(car, feet.n), moved = feet.n.distanceTo(last) * R / Math.max(dt, 1e-3); S.wait += dt;
      if (S.act === "papers") {
        // The inspectors come through the far door and up to the one who has no papers.
        if (S.wait < 5) return; guards[0].visible = guards[1].visible = true; var k = Math.min(1, (S.wait - 5) / 5), z = CAR.sack + (at.z - 2.2 - CAR.sack) * k;
        put(guards[0], car, 0.35, z, 0.04 + Math.abs(Math.sin(S.wait * 6)) * 0.05 * (k < 1), 180); put(guards[1], car, -0.55, z - 1.9, 0.04 + Math.abs(Math.cos(S.wait * 6)) * 0.05 * (k < 1), 180);
        if (k >= 1) { S.act = "question"; S.wait = 0; S.held = 5.2; words.cut("question", "smile"); } return;
      }
      if (S.act === "question") {
        if (S.wait < 4.5) return; var gone = (S.wait - 4.5) * 2.4; put(guards[0], car, 0.95, Math.min(CAR.z, S.goZ === undefined ? (S.goZ = at.z - 2.2) : S.goZ + gone), 0.04, 180); put(guards[1], car, -0.95, Math.min(CAR.z, S.goZ - 1.9 + gone), 0.04, 180);
        if (S.wait > 9.5) { S.goZ = undefined; guards.forEach(function (g) { g.visible = false; }); S.act = "beasts"; S.wait = 0; S.look = -1; S.still = 0; go(car, 0, CAR.start, 0, 0); hare.visible = true; beasts.forEach(function (b, i) { b.visible = true; put(b, car, i ? -1.15 : 1.15, i ? -5.2 : 1.2, 0.04, 180); }); words.cut("beasts"); setGoal(car, 0, CAR.sack + 0.9); last.copy(feet.n); }
        return;
      }
      if (S.act !== "beasts") return;
      // The lamps go out for a moment and it is another carriage. They look and look away; the eyes light up a moment before.
      veil.set("#05060c", Math.max(0, 1 - S.wait / 1.4));
      S.look += dt; var turn = S.look % 3.6, open = S.look > 0 && turn > 1.3, harsh = open && turn > 1.9;
      beasts.forEach(function (b) { b.eyes.visible = open; b.look.visible = harsh; });
      S.still = harsh && moved > 0.9 ? S.still + dt : 0;
      if (harsh && S.still > 0.28) { S.seen += 1; S.still = 0; S.look = -1; go(car, 0, CAR.start, 0, 0); words.cut("seen"); return; }
      put(hare, car, 0.95, CAR.sack + 0.3, 0.04 + Math.abs(Math.sin(S.wait * 5)) * 0.12, 180);
      if (reached(feet)) tumble();
    }
    function tumble() { S.act = "tumble"; S.wait = 0; S.roll = 0; setGoal(null); if (save.step < 4) next(4); words.cut("sack", "carries"); site.feet.v.set(0, 0, 0); }
    function inTumble(dt) {
      S.wait += dt; var t = S.wait, calm = kit.calm; S.roll = calm ? 0 : Math.PI * 4 * Math.min(1, Math.max(0, (t - 1) / 4)); veil.set("#1a120a", Math.min(1, t / 0.9) * (t < 6.4 ? 1 : 0) * (calm ? 1 : 0.86));
      if (t < 6.4) return; if (S.place !== snow) { S.roll = 0; go(snow, 0, 3.4, 0, -4); fall.visible = true; }
      veil.set("#ffffff", Math.max(0, 1 - (t - 6.4) / 1.6)); if (t > 8) { veil.set("#ffffff", 0); toSnow(); }
    }
    function toSnow() {
      S.wait = 0; steps.forEach(function (o) { o.visible = false; });
      if (save.step <= 4) { S.act = "song"; S.song = { round: 0, way: [], time: -8, at: -1 }; compose(); words.cut("cold", "warm", "song"); return; }
      if (save.step === 5) return path(); meetTrain();
    }
    function compose() { var g = S.song, n = SONG[g.round]; g.way = []; while (g.way.length < n) { var i = Math.floor(kit.random() * men.length) % men.length; if (i !== g.way[g.way.length - 1]) g.way.push(i); } }
    function warm(i) { men.forEach(function (m, k) { m.halo.visible = k === i; }); }
    function inSong(dt) {
      var g = S.song, at = local(snow, site.feet.n), near = -1; g.time += dt;
      ways.forEach(function (w, i) { if (Math.hypot(at.x - w.x, at.z - w.z) < 2.5) near = i; });
      if (g.at < 0) { var k = Math.floor(g.time / 1.1); if (g.time < 0) return; if (k < g.way.length) { warm(g.time % 1.1 < 0.8 ? g.way[k] : -1); return; } warm(-1); g.at = 0; g.on = near === g.way[0] ? -1 : near; kit.say(kit.en() ? "NOW YOU, IN THE SAME ORDER" : "ТЕПЕРЬ ТЫ, В ТОМ ЖЕ ПОРЯДКЕ"); return; }
      if (near === g.on) return; g.on = near; if (near < 0) { warm(-1); return; }
      warm(near); if (near !== g.way[g.at]) { g.at = -1; g.time = -3; words.cut("again"); return; }
      g.at += 1; kit.say(g.at + "/" + g.way.length); if (g.at < g.way.length) return; g.round += 1; g.at = -1; g.time = -1.6;
      if (g.round < SONG.length) { compose(); return; } men.forEach(function (m) { m.halo.visible = true; }); next(5); words.cut("crystal"); path();
    }
    function path() { S.act = "path"; S.light = 0; S.given = 6; golden.show(true); golden.at(-Math.PI / 2); steps.forEach(function (o, i) { o.visible = i === 0; }); setGoal(snow, PATH[0][0], PATH[0][1]); }
    function inPath() {
      if (!reached(site.feet, 2.4)) return; steps[S.light].visible = false; S.light += 1; kit.say(S.light + "/" + PATH.length);
      if (S.light < PATH.length) { steps[S.light].visible = true; setGoal(snow, PATH[S.light][0], PATH[S.light][1]); return; } next(6); meetTrain();
    }
    function meetTrain() { S.act = "golden"; golden.show(true); golden.at(-Math.PI / 2); words.cut("golden"); var d = rail(new T.Object3D(), -Math.PI / 2, 2.4, 0).position.sub(mid).normalize(), at = local(snow, d); setGoal(snow, at.x, at.z); }
    function inGolden() { if (reached(site.feet, 2.6)) { fall.visible = true; ride(-0.25, 1.25); } }
    // Rounds of the planet, engine ahead: from the snow past the harbour and once more round, or from the harbour to the harbour. Slowly out, slowly in.
    function ride(from, turns) { S.act = "ride"; S.ride = { t: 0, yaw: 0, pitch: 0, from: from, turns: turns, time: 26 * turns }; setGoal(null); words.cut("ride1", "ride2", "ride3"); }
    function inRide(dt) {
      var r = S.ride; r.t += dt; var k = Math.min(1, r.t / r.time), e = k * k * (3 - 2 * k); golden.at((r.from + r.turns * e) * Math.PI * 2); if (k > 0.3) fall.visible = false; if (k < 1) return;
      S.ride = null; S.act = ""; warm(-1); golden.at(0); golden.show(true); plain.show(false); S.away = false; save.told += save.step === 7 ? 0 : 1; var first = save.step !== 7 && save.told === 1; next(7); S.met = false; S.caught = 0; go(yard, doorAt.x, doorAt.z + 3, 0, 0); aimYard(); words.tell("told");
      if (first) kit.reward();
    }
    // The angle of the lens for a look of the story; 0 gives the pilot's own back. A narrow picture (a phone upright) sees as much from side to side.
    var lens = 0;
    function angle(camera, want) {
      if (!camera.isPerspectiveCamera) return; if (!want) { if (lens) { camera.fov = lens; lens = 0; camera.updateProjectionMatrix(); } return; } if (!lens) lens = camera.fov;
      var wide = 16 / 9, f = camera.aspect >= wide ? want : Math.min(80, 2 * Math.atan(Math.tan(want * Math.PI / 360) * wide / camera.aspect) * 180 / Math.PI); if (Math.abs(camera.fov - f) > 0.01) { camera.fov = f; camera.updateProjectionMatrix(); }
    }
    var seat = new T.Vector3(), turnQ = new T.Quaternion();
    live = {
      state: S, save: save, words: words, site: site,
      // Where things are, as directions from the middle of the planet: for the tests and the probe.
      goal: function () { return aim; }, sing: function () { sing(callTrain); }, ray: function () { return toN(quay, PAGES[S.ray][0], PAGES[S.ray][2]); }, man: function (i) { return toN(snow, ways[i].x, ways[i].z); }, middle: function () { return toN(snow, 0, 0); },
      girl: function () { return toN(quay, 0, 2.2); }, stand: stand, quay: function (x, z) { return toN(quay, x, z); }, door: function () { return toN(yard, doorAt.x, doorAt.z); }, ship: function () { return yard.n; },
      watched: function () { return S.act === "beasts" && S.look > 0 && S.look % 3.6 > 1.2; },
      stepOut: function () { start(); },
      // Every frame, on foot or not.
      step: function (dt) {
        dt = Math.min(0.1, Math.max(0, dt || 0)); S.time += dt; words.step(site.feet ? dt : 0); if (S.first > 0 && (S.first -= dt) <= 0 && S.shot && S.shot.name === "wide") tell("lamp"); if (S.lines && S.act === "choir") { S.sung = Math.max(S.sung + dt, heard() || 0); if (S.lines.length && S.sung >= S.lines[0][0]) words.cut(S.lines.shift()[1]); } if (S.felt > 0) { S.felt -= dt; if (S.felt <= 0 && stand) stand.mood(null); } S.held = Math.max(0, S.held - dt); S.given = Math.max(0, S.given - dt); ticket.visible = S.held > 0; crystal.visible = S.given > 0;
        if (stand) { stand.step(dt); if (site.feet) lead(site.feet); else stand.ray(null); }
        if (S.act === "coming" && plain.shown) { var a = plain.angle * Math.exp(-dt * 0.75); if (a > -0.004) { a = 0; S.act = "stands"; } plain.at(a); }
        scenery(); if (!site.feet) return;
        if (inside.visible) papers.forEach(function (p) { p.t += dt * 0.55; var k = p.t % 2, w = k < 1 ? k : 2 - k; w = w * w * (3 - 2 * w); put(p.m, car, p.side * (1.15 - w * 0.55), p.z - 0.35 + w * 0.7, 1.1 + Math.sin(w * Math.PI) * 0.35, p.side * 70); });
      },
      leave: function () { if (stand && stand.choir) stand.choir.hush(); if (stand && stand.teller) stand.teller.stop(); S.act = ""; S.ride = null; S.roll = 0; S.place = yard; veil.set("#000", 0); fall.visible = false; S.held = S.given = 0; S.shot = null; screen(false); setGoal(null); words.cut(); if (stand) { stand.ray(null); stand.gold(0); stand.watch(null); stand.mood(null); } plain.show(false); },
      // turn, tilt: what the hands ask for, radians per second. Returns true when the legs are held.
      hold: function (dt, turn, tilt, want) {
        if (S.shot) { inShot(dt, want); if (site.feet) site.feet.v.set(0, 0, 0); return true; }
        if (S.act === "ride") { S.ride.yaw += (turn || 0) * dt; S.ride.pitch = Math.max(-0.9, Math.min(0.9, S.ride.pitch + (tilt || 0) * dt)); inRide(dt); return true; }
        if (S.act === "tumble") { inTumble(dt); return true; } return false;
      },
      // After the legs have gone: the walls of this place and what happens here.
      walk: function (dt) {
        var feet = site.feet, z = S.place, at = local(z, feet.n), x = at.x, y = at.z;
        if (z === car) { x = Math.max(-CAR.x, Math.min(CAR.x, x)); y = Math.max(-CAR.z + 1, Math.min(CAR.z - 1, y)); if (S.act === "beasts") beasts.forEach(function (b, i) { var bz = i ? -5.2 : 1.2, side = i ? -1 : 1; if (Math.abs(y - bz) < 1.7 && x * side > 0.25) x = side * 0.25; }); }
        else { var far = Math.hypot(x, y), most = z === snow ? SNOW.reach + 14 : 70; if (far > most) { x *= most / far; y *= most / far; } }
        if (x !== at.x || y !== at.z) feet.n.copy(toN(z, x, y));
        if (z === yard) inYard(dt); else if (z === car) inCar(dt); else if (S.act === "song") inSong(dt); else if (S.act === "path") inPath(); else if (S.act === "golden") inGolden();
        if (site.feet) last.copy(site.feet.n);
      },
      // The eye. After the common view of the walker; the ride has an eye of its own.
      view: function (camera) {
        eye.copy(camera.position); if (stand) { stand.snow.visible = S.place === yard && S.act !== "ride"; }
        if (S.shot) {
          var d = SHOTS[S.shot.name], k = Math.min(1, S.shot.t / d[0] * (d[7] || 1)), e = kit.calm ? 1 : k * k * (3 - 2 * k), at = function (a, b) { return bend(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); }, from = at(d[1], d[2]), to = at(d[3], d[4]);
          camera.position.copy(from); camera.up.copy(from).sub(mid).normalize(); camera.lookAt(to); camera.up.set(0, 1, 0); angle(camera, d[5] + (d[6] - d[5]) * e);
        } else angle(camera, 0);
        if (stand) stand.view(camera);
        if (S.act === "ride") {
          var c = golden.cars[2]; seat.set(-3, 5.4, 6.5).applyQuaternion(c.quaternion).add(c.position); camera.position.copy(seat);
          camera.quaternion.copy(c.quaternion).multiply(turnQ.setFromAxisAngle(UP, -Math.PI / 2 + 0.3 + S.ride.yaw)).multiply(turnQ.setFromAxisAngle(new T.Vector3(1, 0, 0), S.ride.pitch - 0.3));
        } else if (S.roll) camera.quaternion.multiply(turnQ.setFromAxisAngle(new T.Vector3(1, 0, 0), -S.roll));
        [[ticket, 0.26, -0.24], [crystal, -0.28, -0.22]].forEach(function (h) { if (!h[0].visible) return; h[0].quaternion.copy(camera.quaternion).multiply(turnQ.setFromAxisAngle(UP, 0.35 + 0.15 * Math.sin(S.time * 2))); h[0].position.set(h[1], h[2], -0.8).applyQuaternion(camera.quaternion).add(camera.position); });
        if (fall.visible) { fall.position.copy(camera.position); fall.quaternion.setFromUnitVectors(UP, seat.copy(camera.position).sub(mid).normalize()); var p = flakes.attributes.position, d = Math.min(0.05, S.time - (S.snowed || 0)); S.snowed = S.time; for (var i = 0; i < FLAKES; i += 1) { var y = p.getY(i) - d * (1 + (i % 5) * 0.25); p.setY(i, y < -5 ? y + 14 : y); } p.needsUpdate = true; }
      },
      far: function () { return S.place !== yard; },
      dispose: function () { screen(false); words.dispose(); veil.dispose(); if (live && live.site === site) live = null; }
    };
    return live;
  }
  root.BCMTales = root.BCMTales || {};
  root.BCMTales.ticket = { build: build, live: function () { return live; }, KEY: KEY, WORDS: WORDS };
})(typeof window !== "undefined" ? window : globalThis);
