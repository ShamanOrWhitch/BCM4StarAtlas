/* TALE-003 and TALE-004 as the owner told them aloud on 27.12.2026: the girl, the golden ticket, the train, the hare, the snowmen.
 * It is lived on foot on the planet of Free Harbors, by walking alone, so it plays on a keyboard, a gamepad and a phone:
 *   0 paper    the girl at the newspaper stand by the water (tale-stand.js): the owner's record tells it in one breath, the picture goes after it (FILM)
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
  /* Chapter zero by the seconds of the owner's record: [from, words, look, what happens]. Until 31.12.2026 it was cut into lines, and each waited until the
     pilot had walked to the girl and caught a ray three times; nobody told him so, and the voice fell silent in the middle of a phrase (BUG-139). */
  var FILM = [[93.4, "lamp", "wide"], [97.6, "paper", "close", "read"], [102.5, "search"], [107.4, "ray1", "", "wow"], [110, "ray2", "found", "wow"], [112.9, "flash"], [116.6, "inner"], [121.2, "ticket", "", "happy"], [122.6, "", "", "tear"], [123.3, "wagon"], [129.1, "contest"], [131.5, "torn"], [134.7, "ticket2", "", "wow"]], FILM_ENDS = 136.9;
  var WORDS = {
    flash: ["СКАЗКА", "Сверкнуло в глаз, отразив звёзды в недрах углубления…", "TALE", "It flashed into her eye and mirrored the stars, deep down…"],
    inner: ["СКАЗКА", "…извилин, вращающих чудесные мысли. Что-то соскочило изнутри и проявилось.", "TALE", "…where wonderful thoughts turn. Something leapt from within and showed itself."],
    wagon: ["СКАЗКА", "Золотой поезд, золотой вагон меня ждёт уже там. Смотри, дорога начинается здесь.", "TALE", "A golden train, a golden carriage is waiting for me there already. Look, the road begins here."],
    stop: ["СКАЗКА", "Пустая остановка. До следующего поезда минута.", "TALE", "An empty stop. A minute to the next train."],
    lost: ["СКАЗКА", "Зверь её учуял, и её высадили на пустой остановке. Хорошо, что в сумке нашёлся аквариум вместо шлема и зонтик.", "TALE", "The beast smelled her out, and she was put off at an empty stop. Luckily there was a fishbowl for a helmet in her bag, and an umbrella."],
    lostair: ["СКАЗКА", "Воздух вышел весь. Очнулась она на пустой остановке, в аквариуме вместо шлема и под зонтиком.", "TALE", "All the air was gone. She came to at an empty stop, in a fishbowl for a helmet and under an umbrella."],
    lostfell: ["СКАЗКА", "Пол проломился, и она полетела к звёздам. Зонтик раскрылся и опустил её на пустую остановку.", "TALE", "The floor gave way and she flew to the stars. The umbrella opened and set her down at an empty stop."],
    gasp: ["ЗАЙЧИК", "Дышать нечем! Беги в другую секцию или к пульту под окном.", "HARE", "Nothing to breathe! Run to another section or to the panel under the window."],
    passed: ["СКАЗКА", "Прошёл мимо.", "TALE", "He has passed by."],
    strict: ["ПРОВЕРЯЮЩИЙ", "Билет из вчерашних новостей? Всё, приплыли. Выходи.", "INSPECTOR", "A ticket out of yesterday's news? That's it, end of the line. Out you go."],
    easy: ["ПРОВЕРЯЮЩИЙ", "О, золотой билет. Ну ладно, едь дальше.", "INSPECTOR", "Oh, a golden ticket. All right, ride on."],
    inside: ["СКАЗКА", "Девочка юркнула внутрь. Мешок замкнулся, и мир стал тёплым и круглым.", "TALE", "The girl slipped inside. The sack closed, and the world grew warm and round."],
    hare: ["СКАЗКА", "И тут она заметила зайчика. Сейчас будет интересно.", "TALE", "And then she noticed the hare. Now it will be interesting."],
    low: ["СКАЗКА", "Девочка наклонилась, будто завязать шнурки, а на самом деле чтобы стать ниже, тише, ближе к полу вагона.", "TALE", "The girl bent as if to tie her laces, but truly to be lower, quieter, nearer to the floor."],
    cut: ["СКАЗКА", "Она вырезала билет из вчерашних новостей, чтобы однажды уехать в завтрашний день.", "TALE", "She cut the ticket out of yesterday's news, to leave one day for tomorrow."],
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
    beasts: ["СКАЗКА", "Проверяющие шли снова. Но теперь не людьми, а большими сторожевыми зверями.", "TALE", "The inspectors came again. Not as people now, but as big guard beasts."],
    acid: ["ЗАЙЧИК", "Слюна прожгла пол, воздух уходит! Под сиденьем напротив прилипла жвачка. Залепи дырку, пока он не смотрит.", "HARE", "The spit has burned the floor, the air is leaving! There is gum stuck under the seat across. Mend the hole while he looks away."],
    air: ["СКАЗКА", "Воздух кончился, и стало темно. Она отдышалась у вентиляции и попробовала снова.", "TALE", "The air ran out and it grew dark. She got her breath by the vent and tried again."],
    tongue: ["ЗАЙЧИК", "Язык! Он нашёл тебя языком. Так почти не бывает.", "HARE", "The tongue! He found you with his tongue. That hardly ever happens."],
    tears: ["ЗАЙЧИК", "Пол рвётся! Вагон долго не выдержит, скорее жвачку на дырку!", "HARE", "The floor is tearing! The carriage will not hold for long, the gum on the hole, quick!"],
    fell: ["СКАЗКА", "Нога соскользнула в звёзды. Она едва успела ухватиться за сиденье.", "TALE", "Her foot slipped among the stars. She caught hold of a seat just in time."],
    trail: ["СКАЗКА", "Из дырявого мешка сыпались ириски, и след вёл туда, где задремал Дед Мороз. Там кто-то тихо шуршал.", "TALE", "Toffees fell out of the torn sack, and the trail led to where Ded Moroz dozed. Something rustled there."],
    seen: ["ЗАЙЧИК", "Заметили. Пережди и попробуй ещё раз.", "HARE", "They saw you. Wait and try again."],
    sack: ["СКАЗКА", "Рядом оказался мешок. Обычный, холщовый, пахнущий дорогой и зерном.", "TALE", "There was a sack beside. A plain one, of canvas, smelling of the road and of grain."],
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
    // Golden belts and a row of lit windows on the hull, as they are inside: a ray finds the skin of the ship at each place.
    function dress(hold, ship, size, k) {
      hold.updateMatrixWorld(true); var ray = new T.Raycaster(), cx = (size.min.x + size.max.x) / 2, mid_ = (size.min.y + size.max.y) / 2, high = size.max.y - size.min.y, long = size.max.z - size.min.z, inv = new T.Matrix4().copy(ship.matrixWorld).invert(), list = [], a = new T.Vector3(), b = new T.Vector3(), up = new T.Vector3(0, 0, 1);
      for (var side = -1; side <= 1; side += 2) for (var i = 0; i < 15; i += 1) { var z = size.min.z + long * (0.20 + i * 0.042); a.set(cx + side * 80, mid_ - high * 0.02, z).applyMatrix4(ship.matrixWorld); b.set(cx, mid_ - high * 0.02, z).applyMatrix4(ship.matrixWorld).sub(a).normalize(); ray.set(a, b); var hit = ray.intersectObject(ship, true)[0]; if (!hit || !hit.face) continue; var p = hit.point.clone().applyMatrix4(inv); if (Math.abs(p.x - cx) > (size.max.x - size.min.x) * 0.30) continue; list.push({ p: p, n: hit.face.normal.clone() }); }
      if (!list.length) return; var glassy = new T.InstancedMesh(new T.CircleGeometry(1.15, 20), new T.MeshBasicMaterial({ color: "#ffd792", fog: false }), list.length), ringy = new T.InstancedMesh(new T.TorusGeometry(1.3, 0.22, 7, 24), new T.MeshBasicMaterial({ color: "#c98d35", fog: false }), list.length), M = new T.Matrix4(), q = new T.Quaternion(), one = new T.Vector3(1.25, 0.9, 1);
      list.forEach(function (o, i) { q.setFromUnitVectors(up, o.n); M.compose(o.p.addScaledVector(o.n, 0.16), q, one); glassy.setMatrixAt(i, M); ringy.setMatrixAt(i, M); }); own(glassy, "tale-liner-windows"); own(ringy, "tale-liner-frames"); ship.add(glassy, ringy);
    }
    function train(bright) {
      var o = { cars: [trainCar(bright, true), trainCar(bright), trainCar(bright), trainCar(bright)], angle: 0, shown: true };
      o.cars.forEach(function (c) { c.name = bright ? "tale-golden-train" : "tale-train"; group.add(c); });
      // a: where the middle carriage stands on the round of the rails.
      o.at = function (a) { o.angle = a; o.cars.forEach(function (c, i) { rail(c, a + (12.6 - i * 8.6 + (i ? 0 : -0.3)) / (R * Math.cos(beta)), 0, 0.12, 0); }); };
      /* Owner 31.12.2026: "some old little engine has come, of the eighteen hundreds… ours is a game of the future", "may be it will be the Opal Bitboat, a liner between the stars of the
         luxe class". So the liner itself comes and hangs over the platform on a column of light; the old cars stay only where its file is not there. */
      if (kit.load) Promise.resolve(kit.load("ships/Large/opal_bitboat/opal_bitboat.glb")).then(function (scene) {
        if (!scene || !group.parent) return; var ship = scene.clone(true), size = new T.Box3().setFromObject(ship), long = size.max.z - size.min.z, k = 25 / long, hold = new T.Group(), seen = [];
        ship.traverse(function (m) { if (!m.isMesh) return; m.material = m.material.clone(); seen.push(m.material); m.material.onBeforeCompile = function (sh) { sh.fragmentShader = sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\nfloat bl=clamp((diffuseColor.b-diffuseColor.r)*3.2,0.,1.);diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.,.93,.79),vec3(.045,.23,.165)*(.55+diffuseColor.g*1.7),bl);" + (bright ? "diffuseColor.rgb=mix(diffuseColor.rgb*vec3(1.25,.92,.42),vec3(.72,.46,.14)*(.5+diffuseColor.g*1.6),bl);" : "")).replace("#include <emissivemap_fragment>", "totalEmissiveRadiance=diffuseColor.rgb*" + (bright ? ".62" : ".42") + ";"); }; m.material.needsUpdate = true; });
        ship.position.set(-(size.min.x + size.max.x) / 2, -size.min.y, -(size.min.z + size.max.z) / 2); hold.add(ship); hold.scale.setScalar(k); hold.rotation.y = -Math.PI / 2; hold.position.set(-4.3, 2.75, 0); hold.name = "tale-liner";
        o.cars.forEach(function (c) { c.children.forEach(function (x) { x.visible = false; }); }); o.cars[1].add(hold);
        // The way in: a column of warm light from the belly down to the platform, and a ring of gold on the stones.
        var beam = own(new T.Mesh(new T.CylinderGeometry(0.85, 1.25, 3.3, 28, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, uniforms: {}, vertexShader: "varying float h;varying float a;void main(){h=uv.y;a=uv.x;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying float h;varying float a;void main(){gl_FragColor=vec4(vec3(1.,.80,.45)*(.16+.34*h)*(.85+.15*sin(a*88.)),1.);}" })), "tale-liner-beam"); beam.position.set(-4.0, 1.62, 2.4); o.cars[1].add(beam);
        var rimO = own(new T.Mesh(new T.TorusGeometry(1.25, 0.045, 8, 40), glow("#ffcf6a", 0.95)), "tale-liner-ring"); rimO.rotation.x = Math.PI / 2; rimO.position.set(-4.0, 0.10, 2.4); o.cars[1].add(rimO); o.liner = hold; o.beam = beam; o.rim = rimO; dress(hold, ship, size, k);
      }).catch(function () { /* the old one comes */ });
      // Down out of the stars: k: how much of the way is left. The column of light opens when she hangs still.
      o.high = function (k) { if (o.liner) { o.liner.position.y = 2.75 + 34 * k; o.liner.rotation.x = 0; o.liner.rotation.z = 0.16 * k; } if (o.beam) { var on = Math.max(0, 1 - k * 14); o.beam.visible = o.rim.visible = on > 0.01; o.beam.scale.set(1, on, 1); o.beam.position.y = 3.27 - 1.65 * on; } };
      o.show = function (on) { o.shown = on; o.cars.forEach(function (c) { c.visible = on; }); };
      return o;
    }
    var aim = null;
    // Where to go is shown by the ray itself: it flies a little ahead of the one who walks and waits there (lead, below).
    function setGoal(z, x, y) { aim = z ? toN(z, x, y) : null; }
    var SHOTS = {
      // [seconds, eye from, eye to, look from, look to, angle from, angle to], in the metres of the quay.
      wide: [7.5, [-6.4, 3.4, 8.4], [-3.1, 1.05, 3.4], [1.2, 2.2, -2.0], [0.62, 1.42, -0.5], 40, 36],
      // The train comes to the platform: the eye of the one who will step in.
      come: [9.5, [4.6, 1.25, 10.6], [2.3, 1.75, 9.4], [-7.0, 13.0, -6.0], [-0.6, 3.1, -1.0], 66, 52, 1, "door"],
      close: [6.4, [-1.25, 1.34, 2.05], [-0.80, 1.24, 1.62], [0.22, 1.06, 0.0], [0.24, 1.04, 0.0], 33, 30],
      // The great one: the pages turn, the ticket is torn out and shown. The camera comes near in the first third and then only breathes.
      found: [15.4, [-0.80, 1.27, 1.55], [-0.42, 1.15, 1.30], [0.10, 1.02, 0.10], [-0.06, 0.985, 0.20], 31, 30, 3],
      // The children come out of the shining papers; then the eye goes along the singing faces.
      choir: [10.6, [0.10, 1.22, 2.9], [-0.75, 1.30, 4.3], [0.15, 1.15, -0.4], [-0.45, 0.82, -0.1], 38, 36, 2.4],
      faces: [16.6, [-2.35, 1.06, 1.75], [0.55, 0.98, 2.35], [-1.62, 0.98, -0.1], [0.42, 0.84, 0.35], 34, 36],
      // In the metres of the carriage: the window of the girl, the hare who points, Ded Moroz who carries the sack away.
      train: [9.5, [0.30, 1.62, 6.96], [0.12, 1.50, 6.52], [-1.36, 1.24, 5.50], [-1.40, 1.26, 5.36], 58, 50, 1, "car"],
      hare: [8.5, [-0.88, 0.50, -1.12], [-0.22, 0.30, -1.56], [0.70, 0.10, -2.10], [0.70, 0.20, -2.15], 52, 40, 1.5, "car"],
      carry: [10.0, [0.34, 1.62, 2.4], [0.34, 1.50, 10.4], [-0.06, 1.05, -1.4], [-0.06, 1.00, 6.8], 50, 46, 1, "car"]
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
      var pad = kit.group.getObjectByName("sector-landing-site"), steel = new T.MeshBasicMaterial({ color: "#20283a", fog: false }), warm = new T.MeshBasicMaterial({ color: "#ffb764", fog: false }), rim = new T.MeshBasicMaterial({ color: "#3f5b6c", fog: false }); if (!pad) return;
      // Dark under the lamps of the night; out of space the round pad was an eye on the planet, so there it takes the colour of the ground.
      var far = new T.Color("#8995a6"), near = new T.Color("#20283a"), spot = new T.Vector3(), here = new T.Vector3(), fade = function (r, sc, camera) { var d = camera.getWorldPosition(spot).distanceTo(pad.getWorldPosition(here)); steel.color.copy(near).lerp(far, Math.max(0, Math.min(1, (d - 70) / 50))); rim.color.set("#3f5b6c").lerp(far, Math.max(0, Math.min(1, (d - 70) / 50))); };
      pad.traverse(function (m) { if (!m.isMesh) return; if (m === site.beam) { m.material.opacity = 0; return; } var ball = m.geometry.type === "SphereGeometry", old = m.material; m.material = ball ? warm : m.geometry.type === "TorusGeometry" ? rim : steel; if (ball) m.scale.setScalar(0.42); if (m.geometry.type === "TorusGeometry") m.scale.set(1, 1, 0.12); if (old.dispose) old.dispose(); if (m.material === steel) m.onBeforeRender = fade; });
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

    function doorBend(x, high, z) { return toN(yard, doorAt.x + x, doorAt.z + z).multiplyScalar(R + high).add(mid); }

    // ── The carriage: a long room on the open way ──────────────────────────────────────────────────────────────────────────────
    var inside = new T.Group(); inside.name = "tale-carriage"; group.add(inside);
    // The carriage itself (tale-car.js) and what happens in it (tale-train.js). Without their pictures the rules are the same.
    var holdAt = new T.Object3D(), bodyCar = root.BCMTaleCar && kit.load ? root.BCMTaleCar.build(T, { group: inside, half: CAR.z, load: kit.load, bend: carBend, turn: function (x, z) { return put(holdAt, car, x, z, 0).quaternion.clone(); } }) : null;
    function carBend(x, h, z) { return mid.clone().addScaledVector(toN(car, x, z), R + h); }
    var train = root.BCMTaleTrain.build({ car: bodyCar, calm: kit.calm, spin: function (x, y, z) { return new T.Quaternion().setFromEuler(new T.Euler(x, y, z)); }, loud: root.BCMTaleKids ? root.BCMTaleKids.voiceAt : null, kids: function () { return stand && stand.choir ? stand.choir.kids.map(function (o) { return o.geo; }).filter(Boolean) : []; },
      say: function (name) { if (name === "seen") { words.cut("seen"); veil.set("#05060c", 1); S.dark = 1.5; } else if (name === "gum") kit.say(en() ? "Chewing gum! Now to the hole" : "Есть жвачка! Теперь к дырке"); else if (name === "mended") kit.say(en() ? "It holds. The air comes back" : "Держит! Воздух возвращается"); else if (name === "vent") kit.say(en() ? "LEAK! The vent gives some air" : "УТЕЧКА! Вентиляция дала воздуха"); else if (name === "sweet") kit.say(en() ? "A toffee! There are more of them ahead" : "Ириска! Дальше ещё лежат"); else if (name === "thin") kit.say(en() ? "The air is getting thin" : "Воздуха всё меньше"); else if (name === "gasp") words.cut("gasp"); else if (name === "acid" || name === "air" || name === "tongue" || name === "tears" || name === "fell") { words.cut(name); if (name !== "acid" && name !== "tears") { veil.set("#05060c", 1); S.dark = 1.5; } } else if (name === "hide") kit.say(en() ? "This one likes no tickets. Hide between the seats and keep still" : "Этому билет не нужен. Спрячься между сиденьями и замри"); else speak(name); },
      record: function (name) { if (!carSong || !carSong.say(name)) return false; if (!carSong.heard()) { carSong.stop(); return false; } words.cut(); return true; }, recordAt: function (name) { return carSong && carSong.line() === name ? carSong.at() : null; }, quiet: function () { return !S.shot && !(stand && stand.teller && stand.teller.line && stand.teller.line()); }, times: root.BCMTaleVoice && root.BCMTaleVoice.CAR ? Object.assign({ papers: root.BCMTaleVoice.CAR.lines.papers[1] - 0.4 }, root.BCMTaleVoice.CAR) : null,
      hit: function (x) { noise.hit(x); }, sizzle: function (x) { noise.sizzle(x); }, pop: function (k) { noise.pop(k); }, yelp: function () { noise.yelp(); }, random: kit.random, me: function () { return me && site.feet && S.place === car && S.act !== "stop" ? me : null; }, bed: function (name) { if (story) story.bed(name); } }), noise = root.BCMTaleTrain.sounds();
    var takes = root.BCMTaleVoice && root.BCMTaleVoice.RIDES ? root.BCMTaleVoice.RIDES.map(function (t, i) { return { t: t, url: (root.BCMMiniSimConfig || {})["taleRide" + (i ? i + 1 : "") + "Url"] || "" }; }).filter(function (t, i) { return !i || t.url; }) : [], take = takes.length ? takes[Math.floor(Math.random() * takes.length) % takes.length] : null;
    var story = take && root.BCMTaleVoice.narrator ? root.BCMTaleVoice.narrator(take.url, take.t.lines, take.t.beds) : null;
    var cfg = root.BCMMiniSimConfig || {}, LAYERS = [cfg.taleRideLowUrl, cfg.taleRideBeatUrl, cfg.taleRideAirUrl].filter(Boolean); if (LAYERS.length < 3) LAYERS = null;
    var carSong = root.BCMTaleVoice && root.BCMTaleVoice.CAR && (root.BCMMiniSimConfig || {}).taleCarUrl ? root.BCMTaleVoice.narrator((root.BCMMiniSimConfig || {}).taleCarUrl, root.BCMTaleVoice.CAR.lines, {}) : null;
    function speak(name) { var told = story && story.say(name); S.told = told ? name : null; S.toldAt = S.time; if (told && name !== "hare" && name !== "sack" && name !== "inside") words.cut(); else words.cut(name); }   // by the hare the words stand on the picture too: there one must understand what to do
    // An empty stop somewhere in space: planks, a lamp, a bench, a board with no trains on it. It hangs high over the ground, so nothing else is near.
    var HIGH = 46, stop = (function () {
      var o = new T.Group(), sky = own(new T.Mesh(new T.SphereGeometry(34, 32, 20), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: { time: { value: 0 } }, vertexShader: "varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec3 d;uniform float time;float h(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float n(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z);}void main(){vec3 v=normalize(d);vec3 c=vec3(.004,.006,.016);float b=n(v*2.2+3.)*.6+n(v*5.1)*.4;c+=vec3(.05,.03,.10)*pow(b,3.)+vec3(.01,.05,.07)*pow(n(v*3.+9.),4.);for(int k=0;k<2;k++){float z=k==0?46.:90.;vec3 p=v*z,i=floor(p),f=fract(p)-.5;float r=h(i);c+=mix(vec3(.7,.8,1.),vec3(1.,.85,.6),h(i+5.))*step(.985,r)*smoothstep(.34,.0,length(f))*(.55+.45*sin(time*1.7+r*900.))*(k==0?1.:.6);}gl_FragColor=vec4(sqrt(c),1.);}" })), "tale-stop-sky"); sky.renderOrder = -5; o.add(sky);
      var list = [], i; for (i = -5; i <= 5; i += 1) list.push([box, i % 2 ? "#4a3a2c" : "#54422f", i * 0.62, -0.06, 0, 0, 0, 0, 0.58, 0.12, 3.2]); [-2.6, 0, 2.6].forEach(function (x) { list.push([box, "#2c2620", x, -0.9, 0, 0, 0, 0, 0.18, 1.6, 0.18]); }); list.push([box, "#2c2620", 0, -0.2, 1.3, 0, 0, 0, 7, 0.16, 0.16], [box, "#2c2620", 0, -0.2, -1.3, 0, 0, 0, 7, 0.16, 0.16]);
      list.push([box, "#6a4a32", 0.9, 0.44, 1.1, 0, 0, 0, 1.7, 0.07, 0.42], [box, "#6a4a32", 0.9, 0.78, 1.32, 0.12, 0, 0, 1.7, 0.30, 0.05], [box, "#26282e", 0.2, 0.22, 1.1, 0, 0, 0, 0.06, 0.44, 0.36], [box, "#26282e", 1.6, 0.22, 1.1, 0, 0, 0, 0.06, 0.44, 0.36], [tube, "#26282e", -1.5, 1.4, 1.1, 0, 0, 0, 0.09, 2.8, 0.09], [box, "#26282e", -1.5, 2.78, 0.86, 0, 0, 0, 0.07, 0.07, 0.6], [tube, "#26282e", 2.7, 1.0, 1.1, 0, 0, 0, 0.07, 2.0, 0.07], [box, "#1d2733", 2.7, 1.95, 1.06, 0, 0, 0, 1.0, 0.5, 0.06]); o.add(thing(list, "tale-stop-planks"));
      o.add(thing([[ball, "#ffd98a", -1.5, 2.64, 0.60, 0, 0, 0, 0.24]], "tale-stop-lamp", lit)); o.halo = own(new T.Mesh(new T.ConeGeometry(1.25, 2.6, 24, 1, true), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending, vertexShader: "varying float h;varying vec3 n;varying vec3 e;void main(){h=uv.y;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}", fragmentShader: "uniform float opacity;varying float h;varying vec3 n;varying vec3 e;void main(){float f=abs(dot(normalize(n),normalize(e)));gl_FragColor=vec4(vec3(1.,.80,.46)*h*h*f*f*opacity*3.2,1.);}", uniforms: { opacity: { value: 0.10 } } })), "tale-stop-light"); o.halo.position.set(-1.5, 1.34, 0.60); o.add(o.halo); o.train = own(new T.Mesh(new T.SphereGeometry(0.5, 16, 12), glow("#fff0c0", 0.95)), "tale-stop-train"); o.beam = own(new T.Mesh(new T.SphereGeometry(1.7, 16, 12), glow("#ffcf7a", 0.22)), "tale-stop-beam"); o.add(o.train, o.beam);
      o.sky = sky; o.visible = false; inside.parent.add(put(o, car, 0, 0, HIGH)); return o;
    })();
    function hareFigure() { return thing([[ball, "#f1ede6", 0, 0.28, 0.05, 0, 0, 0, 0.42, 0.5, 0.5], [ball, "#f1ede6", 0, 0.64, -0.12, 0, 0, 0, 0.34], [ball, "#f1ede6", -0.08, 0.98, -0.08, 0.1, 0, 0.12, 0.1, 0.5, 0.08], [ball, "#f1ede6", 0.08, 0.98, -0.08, 0.1, 0, -0.12, 0.1, 0.5, 0.08], [ball, "#ffb7b7", 0, 0.62, -0.29, 0, 0, 0, 0.05], [ball, "#20161a", -0.09, 0.69, -0.26, 0, 0, 0, 0.05], [ball, "#20161a", 0.09, 0.69, -0.26, 0, 0, 0, 0.05], [ball, "#ffffff", 0, 0.24, 0.32, 0, 0, 0, 0.17]], "tale-hare"); }
    function sackThing() { return thing([[ball, "#a88454", 0, 0.55, 0, 0, 0, 0, 1.25, 1.2, 1.25], [cone, "#a88454", 0, 1.2, 0, 0, 0, 0, 0.8, 0.7, 0.8], [ring, "#6e4f2c", 0, 1.22, 0, Math.PI / 2, 0, 0, 0.5], [cone, "#c09a66", 0, 1.55, 0, Math.PI, 0, 0, 0.7, 0.45, 0.7]], "tale-sack"); }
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
    var harbour = pour("harbour"), wood = pour("snow");
    // Only what can be seen from here is drawn; from the golden train everything can.
    // What is not seen does not have its places counted either: in the carriage the harbour, the wood and both trains sleep (BUG-146).
    var asleep = null, noMove = function () { /* sleeps */ };
    function sleep(on) { if (on === asleep) return; asleep = on; [harbour, wood].concat(stand && stand.group ? [stand.group] : [], plain.cars, golden.cars, men).forEach(function (o) { if (!o) return; if (on) o.updateMatrixWorld = noMove; else { delete o.updateMatrixWorld; o.updateMatrixWorld(true); } }); }
    function scenery() { var all = S.act === "ride"; harbour.visible = all || S.place === yard; wood.visible = all || S.place === snow; if (inside.visible !== (S.place === car) || S.room === undefined) { S.room = S.place === car; if (root.document && root.document.body && root.document.body.classList) root.document.body.classList.toggle("bcm-tale-car", S.room); } inside.visible = S.place === car && S.act !== "stop"; stop.visible = S.place === car && S.act === "stop"; if (bodyCar) bodyCar.show(inside.visible); men.forEach(function (m) { m.visible = wood.visible; }); girl2.visible = false;   // she is the one who is led
      if (stand) stand.show(harbour.visible); }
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
      // Whoever comes down hears it from the beginning, however far he was: it was passed over in silence for all who had been in the train once (owner 31.12.2026). Space goes further.
      if (save.step < 4) { save.step = 0; film(); } else if (save.step === 7) words.cut("told"); else if (save.step >= 4) words.cut("back"); else callTrain();
    }
    // ── Chapter zero: the record leads, or, where no sound is allowed, the clock on the wall ─────────────────────────────────────
    function clock() { return root.performance && root.performance.now ? root.performance.now() : 0; }
    function film() {
      if (bodyCar) bodyCar.load();   // the carriage is on its way while the story is told, or one stepped into an empty place (BUG-139)
      S.act = "film"; S.met = true; if (stand && stand.away) stand.away(false); S.film = { t: FILM[0][0], next: 0, look: null, wall: clock() }; setGoal(null); words.cut(); if (stand) { stand.watch(null); stand.gold(1); if (stand.teller) stand.teller.say("zero"); }
      kit.say(en() ? "SPACE · FURTHER" : "ПРОБЕЛ · ДАЛЬШЕ"); onFilm(0);
    }
    function onFilm(dt, want) {
      var m = S.film, now = clock(), gap = Math.max(dt, Math.min(0.5, (now - m.wall) / 1000 || 0)), voice = stand && stand.teller && stand.teller.line() === "zero" ? FILM[0][0] + stand.teller.at() : null; m.wall = now; m.t = voice !== null && voice > m.t - 1.5 ? Math.max(m.t, voice) : m.t + gap;
      while (m.next < FILM.length && m.t >= FILM[m.next][0]) {
        var e = FILM[m.next]; m.next += 1; if (e[1]) words.cut(e[1]);
        if (e[2]) { var to = FILM_ENDS; for (var i = m.next; i < FILM.length; i += 1) if (FILM[i][2]) { to = FILM[i][0]; break; } m.look = [e[0], to]; shoot(e[2]); }
        if (stand) { if (e[3] === "read") stand.mood("look"); else if (e[3] === "wow" || e[3] === "happy") { stand.mood(e[3]); S.felt = 4; } else if (e[3] === "tear") stand.tear(function (beat) { if (beat === "kept") kit.say(en() ? "The golden ticket is in the inventory" : "Золотой билет в инвентаре"); }); }
      }
      if (S.shot && m.look) S.shot.t = Math.max(0, Math.min(1, (m.t - m.look[0]) / (m.look[1] - m.look[0]))) * SHOTS[S.shot.name][0];
      if (m.t < FILM_ENDS && !(want && want.jump && m.t > FILM[0][0] + 1)) return;
      S.film = null; S.shot = null; screen(false); if (stand && stand.teller) stand.teller.stop(); golden.show(false); next(1); sing(callTrain);
    }
    // ── The eye of the story: one look at a time, and the one who is in a hurry may walk on ───────────────────────────────────
    function shoot(name, then) { S.shot = { name: name, t: 0, then: then || null }; screen(true); }
    // A slow computer draws fewer pictures, but the voice does not wait: while it sounds, it says how far the scene has gone.
    function heard() { return S.act === "choir" && stand && stand.choir && stand.choir.voice ? stand.choir.voice.time() : null; }
    function inShot(dt, want) {
      var s = S.shot, d = SHOTS[s.name], song = heard(), now = clock(); s.t += Math.max(dt, Math.min(0.5, (now - (s.wall || now)) / 1000)); s.wall = now; if (song !== null) s.t = Math.max(s.t, song - (s.name === "faces" ? SHOTS.choir[0] : 0)); if (want && s.t > 1 && (want.jump || s.name === "wide" && s.t > 2.2 && Math.abs(want.ahead || 0) > 0.5)) s.t = d[0];
      if (s.t < d[0]) return; S.shot = null; screen(false); if (s.then) s.then();
    }
    // While the story looks, the buttons of the ship are out of the picture.
    function screen(on) {
      var d = root.document, host = d && d.querySelector && d.querySelector(".bcm-mini-sim"); if (!host || !host.classList) return; host.classList.toggle("bcm-tale-scene", on); if (d.body && d.body.classList) d.body.classList.toggle("bcm-tale-look", on);
      if (d.getElementById && !d.getElementById("bcm-tale-style")) { var st = d.createElement("style"); st.id = "bcm-tale-style"; st.textContent = ".bcm-tale-scene::before,.bcm-tale-scene::after{content:'';position:absolute;left:0;right:0;height:0;background:#000;z-index:50;pointer-events:none;transition:height .9s ease}.bcm-tale-scene::before{top:0;height:9%}.bcm-tale-scene::after{bottom:0;height:15%}body.bcm-tale-look #bcm-tale-words{bottom:max(1.6%,env(safe-area-inset-bottom))!important;min-height:11%;display:flex;flex-direction:column;justify-content:center}body.bcm-tale-car .bcm-warp-launch,body.bcm-tale-car .bcm-warp-hull-enter,body.bcm-tale-car [data-calico-entry],body.bcm-tale-car [data-tactical-toggle]{display:none!important}body.bcm-tale-look button,body.bcm-tale-look .bcm-mini-sim-status,body.bcm-tale-look .bcm-comic-dialogs{opacity:0!important;visibility:hidden!important;pointer-events:none!important}"; if (d.head) d.head.appendChild(st); }
    }
    var POINTS = false;
    // The ray flies ahead, never further than a few steps, and comes back when one stands still.
    function lead(feet) {
      if (!stand) return; if (S.act === "film" && S.film && S.film.t > 102.5 && S.film.t < 112.9) { var p = PAGES[Math.floor(S.film.t * 0.9) % PAGES.length]; stand.ray(bend(p[0], p[1], p[2])); return; } if (S.shot || S.act === "ride" || S.act === "tumble" || S.act === "beasts" && S.look < 0) { stand.ray(null); return; }
      // Only the ray of the story itself, over the pages of the newspaper. It does not run at the feet and show the way any more (owner 30.12.2026).
      if (!POINTS || !aim) { stand.ray(null); return; } var c = Math.min(1, feet.n.dot(aim)), arc = Math.acos(c), go = Math.min(arc, 4.2 / R), side = aim.clone().addScaledVector(feet.n, -c); if (side.lengthSq() < 1e-9) side.copy(feet.face); side.normalize();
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
    function callTrain() { if (stand && stand.away) stand.away(true); plain.show(true); plain.at(-0.62); S.fly = 0; S.act = "coming"; words.cut("perron", "cut"); if (stand && stand.teller) stand.teller.say("perron"); setGoal(yard, doorAt.x, doorAt.z, 0.33); go(yard, doorAt.x, doorAt.z + 6.5, doorAt.x, doorAt.z); shoot("come"); }
    function inYard(dt) {
      var feet = site.feet, at = local(yard, feet.n), door = Math.hypot(at.x - doorAt.x, at.z - doorAt.z);
      // Told once, the golden train takes one round the planet whenever one steps into it.
      if (save.step === 7 && golden.shown) { if (door > 6) S.away = true; if (S.away && door < NEAR) { ride(0, 1); return; } }
      if (save.step === 0 || save.step === 7) {
        // Told once: whoever comes to the girl again hears it from the beginning.
        if (!S.met && reached(feet, 3)) film(); return;
      }
      if (save.step >= 4) { if (reached(feet)) tumble(); return; }
      if (S.act === "stands" && reached(feet)) {
        // The door opens when the carriage is there; the dark of the doorway lasts no longer than twelve seconds.
        if (bodyCar && kit.load && !bodyCar.state.ready && !bodyCar.state.failed && (S.door = (S.door || 0) + dt) < 12) { bodyCar.load(); veil.set("#05060c", Math.min(1, S.door * 2)); feet.v.set(0, 0, 0); return; }
        S.door = 0; veil.set("#05060c", 0); enterCar();
      }
    }
    // One and the same ticket: the one that was torn out of the paper is the one in the hand (owner 31.12.2026: "why does ours differ from hers? it is us").
    var same = false;
    function sameTicket() {
      var own_ = !same && bodyCar && bodyCar.ticket && bodyCar.ticket(); if (!own_) return; same = true;
      ticket.geometry.dispose(); ticket.geometry = own_.geometry.clone(); ticket.material.dispose(); ticket.material = own_.material; ticket.scale.setScalar(1.35);
    }
    function enterCar() {
      sameTicket(); S.act = "papers"; S.wait = 0; S.seen = 0; S.dark = 0; next(2); setGoal(null); train.enter(); if (stand && stand.teller) stand.teller.stop(); if (bodyCar) bodyCar.load();
      sit(); S.asked = false; stop.visible = false; if (S.again) { S.again = false; kit.say(en() ? "In the train again" : "Снова в поезде"); } else if (bodyCar && bodyCar.state.ready) { shoot("train"); } else words.cut("papers");
    }
    /* Owner 31.12.2026: "let us sit in that seat after all, and not in the doorway". One rides in the girl's own place by the window; a step lifts one up into the gap
       between the seats, and when the lamps go out she slides down there by herself. */
    /* Owner 31.12.2026: "as if we lead the girl, not a camera that flies beside", and then: "as in Alone in the Dark, the first part: the camera hangs somewhere and we move". So the
       eyes hang in the corners of the carriage, one for every two windows, and are changed by a cut; who ducks between the seats is seen from the other side of the aisle, low, and
       the paws go by between. The keys go by the picture; while a key is held its direction does not turn over with a cut. */
    function third0() { return !!(bodyCar && bodyCar.state.ready && bodyCar.cast.walker); }
    function bySeat(at) { var t = train.state; return third() && !t.seated && (t.act === "papers" || t.act === "after") && !(t.guard && t.guard.kind === "strict") && at.x < -0.55 && train.bayOf(at.z) === train.girlBay; }
    var me = null, held = { shift: false }, corner = null, pan = { x: 0, y: 0 }, keysDir = new T.Vector3(), camDir = new T.Vector3(), wantDir = new T.Vector3(), stepAside = new T.Vector3();
    function third() { return !!(bodyCar && bodyCar.state.ready && bodyCar.cast.walker && S.place === car && S.act !== "stop" && inside.visible); }
    function headingIn(z, n, dir) { var a = local(z, n), b = local(z, n.clone().addScaledVector(dir, 0.5 / R).normalize()); return Math.atan2(b.x - a.x, b.z - a.z); }
    function steer(dt, turn, tilt, want) {
      var feet = site.feet, a = want.ahead || 0, b = want.side || 0, on = Math.abs(a) + Math.abs(b) > 0.12; pan.x = Math.max(-0.42, Math.min(0.42, pan.x + (turn || 0) * dt)); pan.y = Math.max(-0.25, Math.min(0.25, pan.y + (tilt || 0) * dt)); if (on) { pan.x *= Math.exp(-dt * 0.8); pan.y *= Math.exp(-dt * 0.8); }
      if (!on || keysDir.lengthSq() < 0.5) keysDir.copy(camDir); feet.face.applyAxisAngle(feet.n, -(turn || 0) * dt);
      // In the carriage nobody jumps: the same key is a kick.
      if (want.jump && !held.jump && !train.state.seated && !train.state.kick && !(train.state.low > 0.5)) { var at = local(car, feet.n); train.kick(at.x, at.z, Math.cos(headingIn(car, feet.n, feet.face)) < 0 ? -1 : 1); } held.jump = !!want.jump; want.jump = false; if (!on || keysDir.lengthSq() < 0.5) { want.ahead = want.side = 0; return; }
      wantDir.copy(keysDir).addScaledVector(feet.n, -keysDir.dot(feet.n)).normalize(); stepAside.crossVectors(wantDir, feet.n); wantDir.multiplyScalar(a).addScaledVector(stepAside, b).normalize();
      if (train.state.act === "beasts" && train.state.low > 0.7 && train.inGap(local(car, feet.n).x)) { var along = Math.cos(headingIn(car, feet.n, wantDir)); if (Math.abs(along) > 0.72) { train.crawl(along * dt); want.ahead = want.side = 0; return; } } feet.face.copy(wantDir); want.ahead = Math.min(1, Math.hypot(a, b)); want.side = 0;
    }
    function hang(camera) {
      var at = local(car, site.feet.n), t = train.state, low = t.low > 0.5 && train.inGap(at.x), side = at.x < 0 ? -1 : 1, bay = train.bayOf(at.z), c = train.bayZ(bay), name, from, to, lensTo;
      if (t.seated) { name = "seat"; from = [0.50, 1.84, 7.72]; to = [-0.92, 0.98, 5.30]; lensTo = 50; }
      else if (t.act === "hare") { name = "hare"; var L_ = train.LAST; from = [-0.34, 1.32, L_ + 1.75]; to = [0.52, 0.40, L_ - 0.55]; lensTo = 52; }
      else if (low && (t.drip && t.drip.t > 0.25 || t.hole && t.t - (S.hitAt || -9) < 2.4)) { var dz = (t.drip || t.hole).z; if (t.drip) S.hitAt = t.t; name = "drop"; from = [-side * 0.60, 0.40, dz + 0.80]; to = [side * 0.22, 0.20 + (t.drip ? 0.14 * Math.max(0, 1 - Math.max(0, t.drip.t - train.LET) / 0.42) : 0), dz]; lensTo = 47; }
      else if (low) { name = "low" + bay + side; var cr = t.crawl === undefined ? 0.8 : t.crawl; from = [-side * 1.02, 0.40, c + cr * 0.55 - 0.20]; to = [side * 0.98, 0.33, c + cr * 0.88]; lensTo = 60; }
      else { var LONG = 3.6, zone = Math.floor((at.z + 12) / LONG); if (corner && corner.zone !== undefined && Math.abs(at.z + 12 - (corner.zone + 0.5) * LONG) < LONG / 2 + 0.35) zone = corner.zone; var mid_ = (zone + 0.5) * LONG - 12, s = zone % 2 ? 1 : -1; name = "zone" + zone; from = [s * 0.44, 2.12, Math.min(11.3, mid_ + LONG / 2 + 0.95)]; to = [at.x * 0.6, 0.70, Math.min(mid_ - 0.2, at.z * 0.5 + mid_ * 0.5) - 0.9]; lensTo = 58; corner = corner && corner.name === name ? corner : { name: name, zone: zone, fresh: true }; }
      if (!corner || corner.name !== name) corner = { name: name, zone: corner && corner.zone, fresh: true }; if (corner.fresh) { corner.fresh = false; pan.x = pan.y = 0; }
      camera.position.copy(carBend(from[0], from[1], from[2])); seat.copy(camera.position).sub(mid).normalize(); camera.up.copy(seat); camera.lookAt(carBend(to[0], to[1], to[2])); camera.up.set(0, 1, 0); angle(camera, lensTo);
      camera.quaternion.premultiply(turnQ.setFromAxisAngle(seat, pan.x)).multiply(turnQ.setFromAxisAngle(new T.Vector3(1, 0, 0), pan.y)); var shake = kit.calm ? 0 : train.state.danger * 0.012 + (t.thump || 0) * 0.010 + (t.shake || 0) * 0.014; camera.position.addScaledVector(seat, Math.sin(S.time * 41) * shake);
      camDir.set(0, 0, -1).applyQuaternion(camera.quaternion); camDir.addScaledVector(site.feet.n, -camDir.dot(site.feet.n)).normalize();
    }
    // The board says how long there is to wait; its warm light lies on the bowl.
    var boardAt = null, boardDraw = null;
    function board() {
      var left = Math.max(0, Math.ceil(13.2 - S.wait)); if (!boardAt) { var d = root.document, c = d && d.createElement && d.createElement("canvas"); if (!c) return; c.width = 256; c.height = 128; boardDraw = c.getContext && c.getContext("2d"); if (!boardDraw) return; var tx = new T.CanvasTexture(c); boardAt = own(new T.Mesh(new T.PlaneGeometry(0.94, 0.45), new T.MeshBasicMaterial({ map: tx, fog: false })), "tale-stop-board"); boardAt.position.set(2.7, 1.95, 1.02); boardAt.rotation.y = Math.PI; stop.add(boardAt); var other = own(new T.Mesh(boardAt.geometry, boardAt.material), "tale-stop-board-back"); other.position.set(2.7, 1.95, 1.18); stop.add(other); }
      if (S.boarded === left || !boardDraw) return; S.boarded = left; var g = boardDraw; g.fillStyle = "#101a26"; g.fillRect(0, 0, 256, 128); g.fillStyle = "#f4d9a5"; g.font = "700 30px Georgia,serif"; g.textAlign = "center"; if (g.fillText) { g.fillText(en() ? "TRAIN" : "ПОЕЗД", 128, 44); g.font = "700 52px Georgia,serif"; g.fillText(left > 0 ? "0:" + (left < 10 ? "0" : "") + left : en() ? "HERE" : "ЗДЕСЬ", 128, 100); } boardAt.material.map.needsUpdate = true;
    }
    // At the empty stop: a fishbowl on the head, an umbrella of eight bright pieces, and a rain of meteors that rattles on it.
    var bowl = null, brolly = null, rain = null;
    function outfit(dt) {
      var on = S.act === "stop"; if (!bowl && on) {
        bowl = own(new T.Mesh(new T.SphereGeometry(0.255, 28, 20, 0, Math.PI * 2, 0, 2.45), new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, vertexShader: "varying vec3 n;varying vec3 e;void main(){n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);e=normalize(-q.xyz);gl_Position=projectionMatrix*q;}", fragmentShader: "varying vec3 n;varying vec3 e;void main(){float f=1.-abs(dot(normalize(n),normalize(e))),h=pow(max(0.,dot(normalize(n),normalize(vec3(-.4,.7,.6)))),40.);gl_FragColor=vec4(vec3(.55,.85,1.)*f*1.1+h,pow(f,2.2)*.75+h*.9+.05);}" })), "tale-bowl"); bowl.position.y = 1.075; bowl.renderOrder = 4;
        var brim = own(new T.Mesh(new T.TorusGeometry(0.165, 0.016, 8, 28), new T.MeshBasicMaterial({ color: "#d9b25a", fog: false })), "tale-bowl-brim"); brim.rotation.x = Math.PI / 2; brim.position.y = -0.196; bowl.add(brim); out.k.group.add(bowl);
        brolly = new T.Group(); var paint = ["#d8332b", "#f2c230", "#2f9e4f", "#f4ead0"]; for (var i = 0; i < 8; i += 1) { var g = new T.SphereGeometry(0.62, 4, 6, i * Math.PI / 4, Math.PI / 4, 0, 1.12); g.scale(1, 0.72, 1); brolly.add(own(new T.Mesh(g, new T.MeshLambertMaterial({ color: paint[i % 4], emissive: paint[i % 4], emissiveIntensity: 0.32, side: T.DoubleSide, fog: false })), "tale-brolly")); }
        var pole = own(new T.Mesh(new T.CylinderGeometry(0.011, 0.011, 1.02, 7), new T.MeshBasicMaterial({ color: "#8a5a2c", fog: false })), "tale-brolly-pole"); pole.position.y = -0.08; brolly.add(pole); brolly.position.set(0.235, 1.18, 0.05); out.k.group.add(brolly);
        rain = []; for (i = 0; i < 16; i += 1) { var m = own(new T.Mesh(new T.CylinderGeometry(0.004, 0.030, 1.5, 6, 1, true), glow(i % 3 ? "#bfe4ff" : "#ffd9a0", 0.75)), "tale-meteor"); m.userData.wait = i * 0.23; stop.add(m); rain.push(m); }
      }
      if (!bowl) return; bowl.visible = on; S.open = Math.max(0, Math.min(1, (S.open || 0) + (on && S.wait > 1.6 && S.shade ? dt : -dt) * 2.6)); brolly.visible = on && S.open > 0.02; if (brolly.visible) { var open_ = S.open; brolly.scale.set(0.15 + 0.85 * open_, 1, 0.15 + 0.85 * open_); brolly.rotation.z = -0.10 + 0.05 * Math.sin(S.wait * 2.3) + (S.tap || 0) * 0.10; S.tap = Math.max(0, (S.tap || 0) - dt * 5); }
      board(); var at = local(car, site.feet.n); rain.forEach(function (m, i) { var fall_ = S.wait > 3 && S.wait < 11.5, u = m.userData; u.wait -= dt; if (!fall_ && u.wait < 0) { m.visible = false; return; } if (u.wait < -0.62) { u.wait = 0.15 + Math.random() * 0.9; var near = i % 4 === 0; u.x = near && brolly.visible ? at.x + (Math.random() - 0.5) * 0.7 : (Math.random() - 0.5) * 11; u.z = near ? at.z + (Math.random() - 0.5) * 0.7 : -1 - Math.random() * 9; u.low = near ? 1.95 : -4; }
        if (u.x === undefined) { u.x = i - 8; u.z = -4; u.low = -4; } var k = Math.max(0, -u.wait / 0.62); m.visible = u.wait <= 0 && S.act === "stop"; m.position.set(u.x + (1 - k) * 4.2, u.low + (1 - k) * 10.5, u.z); m.rotation.z = -0.38; if (k > 0.94 && u.low > 0 && !u.hit) { u.hit = true; S.tap = 1; noise.pop(2); } if (k < 0.5) u.hit = false; });
    }
    // Outside the carriage one sees her from behind.
    var out = null, outStep = { gait: 0, yaw: 0, n: null, dir: new T.Vector3() };
    function outside(dt) {
      var on = !!site.feet && (S.place !== car || S.act === "stop") && S.act !== "ride" && S.act !== "tumble" && (!S.shot || S.shot.name === "come") && S.act !== "film"; if (!out && on && bodyCar && bodyCar.cast.walker && root.BCMTaleKids) { var l = root.BCMTaleKids.lights(T); out = { l: l, k: root.BCMTaleKids.child(T, bodyCar.cast.walker.spec, bodyCar.cast.walker.head, bodyCar.cast.walker.body, l), hold: new T.Group() }; out.hold.add(out.k.group); out.hold.name = "tale-me"; out.hold.visible = false; group.add(out.hold); }
      if (!out) return; out.hold.visible = on; if (!on) { outStep.n = null; return; } var feet = site.feet; if (!outStep.n) { outStep.n = feet.n.clone(); outStep.dir.copy(feet.face); }
      var gone = feet.n.clone().sub(outStep.n), far = gone.length() * R; if (far > 0.004 && far < 1) outStep.dir.lerp(gone.normalize(), Math.min(1, dt * 9)); outStep.n.copy(feet.n); outStep.dir.addScaledVector(feet.n, -outStep.dir.dot(feet.n)); if (outStep.dir.lengthSq() < 1e-6) outStep.dir.copy(feet.face); outStep.dir.normalize();
      if (far < 1) outStep.gait += far / 0.23; var u = out.k.uniforms, goes = far / Math.max(dt, 0.004) > 0.3; u.gait.value = outStep.gait; u.amp.value += ((goes ? 1.1 : 0) - u.amp.value) * Math.min(1, dt * 8); out.hold.position.copy(feet.n).multiplyScalar(R + 0.03 + (feet.high || 0) + (S.act === "stop" ? HIGH : 0)).add(mid); outfit(dt); var m = new T.Matrix4().makeBasis(new T.Vector3().crossVectors(feet.n, outStep.dir), feet.n, outStep.dir); out.hold.quaternion.setFromRotationMatrix(m); out.k.joy = goes ? 0.1 : 0.5; out.k.step(dt, 0);
      group.updateMatrixWorld(); out.l.time.value = S.time; [[-1.6, 3.0, 1.2], [1.9, 2.4, -1.0], [0.2, 2.2, -2.2]].forEach(function (p, i) { out.l.lampAt.value[i].set(p[0], p[1], p[2]).applyQuaternion(out.hold.quaternion).add(out.hold.position).applyMatrix4(group.matrixWorld); }); out.l.up.value.copy(feet.n).transformDirection(group.matrixWorld);
    }
    function behind(camera) { if (!out || !out.hold.visible) return; seat.set(0, 0, 1).applyQuaternion(camera.quaternion); var up = site.feet.n; camera.position.addScaledVector(up, -0.42).addScaledVector(seat, 2.9).addScaledVector(stepAside.set(1, 0, 0).applyQuaternion(camera.quaternion), 0.30); var high = camera.position.clone().sub(mid).length() - R; if (high < 0.45) camera.position.addScaledVector(up, 0.45 - high); }
    // How much air there is: a small bar, only while it goes.
    var air = null; function airBar() {
      var d = root.document, on = S.place === car && S.act === "beasts" && train.state.hole && (train.state.hole.shut <= 0 && train.state.hole.eaten > train.SLIT || train.state.airs.some(function (a) { return a < 0.97; })); if (!on) { if (air) { air.remove(); air = null; } return; } var host = d && d.querySelector && d.querySelector(".bcm-mini-sim"); if (!host || !host.appendChild || !d.createElement) return;
      if (!air) { air = d.createElement("div"); if (!air.style) { air = null; return; } air.id = "bcm-tale-air"; air.setAttribute && air.setAttribute("role", "status"); air.style.cssText = "position:absolute;left:max(18px,env(safe-area-inset-left));bottom:max(22px,env(safe-area-inset-bottom));z-index:61;pointer-events:none;color:#ffe9b8;font:700 14px/1.2 Georgia,serif;letter-spacing:.08em;text-shadow:0 1px 3px #000"; air.innerHTML = "<div>" + (en() ? "AIR" : "ВОЗДУХ") + " <b></b></div><div style='width:150px;height:12px;margin-top:5px;border:2px solid #d9a441;border-radius:8px;overflow:hidden;background:#120d08'><i style='display:block;height:100%'></i></div>"; host.appendChild(air); }
      var i = air.querySelector && air.querySelector("i"), b = air.querySelector && air.querySelector("b"), k = train.state.air, way = train.state.trend; if (b) { var sign = k < 0.004 ? "!!!" : way < 0 ? "▼" : way > 0 ? "▲" : ""; if (b.textContent !== sign) b.textContent = sign; } if (i) { i.style.width = Math.round(k * 100) + "%"; i.style.background = k > 0.55 ? "#4fd06a" : k > 0.28 ? "#f2c230" : "#e2412c"; }
    }
    var SEAT = { x: -1.02, z: train.bayZ(train.girlBay) - 0.62, low: 0.46 };
    function sit() { train.state.seated = true; go(car, SEAT.x, SEAT.z, 0.9, SEAT.z + 2.2); S.wasAt = { x: SEAT.x, z: SEAT.z }; }
    function rise() { if (!train.state.seated) return; train.state.seated = false; var z = train.bayZ(train.girlBay), f = site.feet.face.clone(); go(car, -0.95, z, 0, z - 2); if (f.lengthSq() > 0.5) site.feet.face.copy(f); S.wasAt = { x: -0.95, z: z }; }
    function inCar(dt) {
      if (train.state.seated && train.state.act === "beasts") rise();
      var feet = site.feet, at = train.state.seated ? { x: 0.3, z: train.bayZ(train.girlBay) } : local(car, feet.n), moved = train.state.seated ? 0 : feet.n.distanceTo(last) * R / Math.max(dt, 1e-3), did; if (third()) { me = { x: at.x, z: at.z, yaw: train.state.seated ? 0 : headingIn(car, feet.n, feet.face) }; if (train.state.seated) me = null; } else me = null; train.state.creeps = held.shift; train.state.led = third(); if (train.state.led && train.state.act === "beasts" && train.state.low > 0.7 && train.inGap(at.x)) at = { x: at.x, z: train.bayZ(train.bayOf(at.z)) + train.state.crawl };   // led by the picture she crawls under the seat by herself, and one step brings her out
      if (bySeat(at)) { if (!S.offer) { S.offer = true; kit.say(en() ? "SIT DOWN: E" : "СЕСТЬ: E"); } } else S.offer = false; did = train.step(dt, at.x, at.z, moved); S.act = train.state.act; S.seen = train.state.seen; S.wait += dt;
      if (S.act === "question" && !S.asked) { S.asked = true; kit.say(en() ? "Show the ticket: E, or touch the screen" : "Покажи билет: E или нажми на экран"); } if (S.act === "question" && train.state.shown && S.asked !== 2) { S.asked = 2; S.held = 3.4; }
      if (S.act === "beasts" && !S.trail && train.state.t > (story && story.heard() ? 15.6 : 7)) { S.trail = true; if (!(story && story.line())) words.cut("trail"); else S.trail = false; } if (S.act === "beasts" && train.state.t < 1) S.trail = false;
      if (S.told && story && !story.heard() && S.time - S.toldAt > 0.6 && S.time - S.toldAt < 3) { words.cut(S.told); S.told = null; }
      if (did && did.off) { toStop(); return; }
      if (S.act === "papers") S.asked = false; if (S.dark > 0) { S.dark -= dt; veil.set("#05060c", Math.max(0, Math.min(1, S.dark))); } else if (S.act === "beasts") veil.set("#1a0606", train.state.danger * 0.34);
      if (did && did.back && (did.air || (S.falls = (S.falls || 0) + 1) >= 2) && third()) { S.falls = 0; toStop(did.gone === "air" ? "lostair" : did.gone === "fell" ? "lostfell" : "lost"); return; }
      if (did && did.back) { S.wasAt = did.back; go(car, did.back.x, did.back.z, did.back.x > 0 ? -0.6 : 0, did.back.z - (did.back.x > 0 ? 0.2 : 2)); return; }
      if (did && did.hare) { S.dark = 0; veil.set("#05060c", 0); S.sackLine = 14.5; shoot("hare"); }
      if (S.sackLine > 0 && S.act === "hare" && ((S.sackLine -= dt) <= 0 || story && story.line() === null && story.heard())) { S.sackLine = 0; speak("sack"); kit.say(en() ? "INTO THE SACK: walk up to it or press E" : "ЗАЛЕЗАЙ В МЕШОК: подойди к нему или нажми E"); }
      if (did && did.sack) { tumble(); return; } var to = train.goal(); if (to) setGoal(car, to.x, to.z); else setGoal(null);
    }
    // "Приплыли": put off the train where nobody is. After a while another train comes by.
    function toStop(why) { train.state.seated = false; S.lost = !!why; S.act = "stop"; S.wait = 0; S.held = 0; setGoal(null); go(car, 0, 0.2, 1, -3); S.wasAt = { x: 0, z: 0.2 }; stop.visible = true; S.dark = 1.6; words.cut(why || "stop"); S.shade = true; S.boarded = -1; if (third0()) kit.say(en() ? "E: umbrella · SPACE: call the train" : "E: зонтик · ПРОБЕЛ: позвать поезд"); }
    function atStop(dt) {
      S.wait += dt; var t = S.wait, near = Math.max(0, Math.min(1, (t - 9) / 5)), far = 1 - near; stop.sky.material.uniforms.time.value = t; stop.halo.material.uniforms.opacity.value = Math.sin(t * 31) * Math.sin(t * 7.3) > 0.72 ? 0.02 : 0.10; stop.train.visible = stop.beam.visible = t > 9; stop.train.position.set(-30 * far * far - 0.5, 0.9 + far * 3, -3.4 - far * 5); stop.beam.position.copy(stop.train.position); stop.beam.scale.setScalar(0.5 + near * 1.8);
      if (S.dark > 0) { S.dark -= dt; veil.set("#02030a", Math.max(0, Math.min(1, S.dark))); } else veil.set("#fff0c0", Math.max(0, (t - 13) / 1.4)); if (t > 14.4) { veil.set("#fff0c0", 0); stop.visible = false; S.again = true; var back = S.lost; S.lost = false; enterCar(); if (back) { train.resume(); if (third()) rise(); } }
    }
    // The owner's record is one breath here: she slips in, the sack is lifted and carried, it knocks at the walls like a heart, and then a somersault.
    var beats = take && take.t.tumble || [1.2, 5.0, 14.9, 15.7, 24.9], SHUT = beats[0], LIFT = beats[1], OUT = beats[2], ROLL = beats[3], WAKE = beats[4];
    function tumble() { S.act = "tumble"; S.wait = 0; S.roll = 0; S.carry = false; setGoal(null); var far = S.place !== car; if (save.step < 4) next(4); if (far) { S.wait = ROLL - 1.2; words.cut("sack", "carries"); } else speak("inside"); site.feet.v.set(0, 0, 0); }
    function inTumble(dt, want) {
      S.wait += dt; if (story && story.line() === "inside" && S.place === car) S.wait = Math.max(S.wait, story.at()); if (want && want.jump && S.wait > 2 && S.wait < WAKE - 0.5) { S.wait = WAKE - 0.4; if (story) story.stop(); S.shot = null; screen(false); }
      var t = S.wait, calm = kit.calm, k = Math.min(1, Math.max(0, (t - ROLL) / 9)), knock = t > OUT && t < ROLL ? Math.pow(Math.max(0, Math.sin(t * Math.PI * 0.74)), 8) : 0; S.roll = calm ? 0 : Math.PI * 4 * k * k * (3 - 2 * k); S.knock = calm ? 0 : knock;
      if (S.place === car && t > LIFT && t < OUT && !S.carry) { S.carry = true; train.carried(); shoot("carry"); } if (t < OUT) veil.set("#120b06", t < LIFT ? Math.max(0, Math.min(1, (t - SHUT) / 2)) : Math.max(0, 1 - (t - LIFT) / 0.8, 1 - (OUT - t) / 0.8)); else if (t < WAKE) veil.set("#1a120a", calm ? 1 : 0.88 + 0.06 * Math.sin(t * 2.3) - knock * 0.10);
      if (S.shot && S.shot.name === "carry") S.shot.t = Math.max(S.shot.t, t - LIFT); if (t < WAKE) return; if (S.place !== snow) { S.roll = S.knock = 0; S.shot = null; screen(false); go(snow, 0, 3.4, 0, -4); fall.visible = true; }
      veil.set("#ffffff", Math.max(0, 1 - (t - WAKE) / 1.6)); if (t > WAKE + 1.6) { veil.set("#ffffff", 0); toSnow(); }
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
    // The ticket is shown to the one who asks: the key E, or a touch.
    function press(e) {
      if (e.type === "keyup" || e.type === "pointerup") { if (e.code && /^Shift/.test(e.code)) held.shift = false; if (e.type === "pointerup" || e.code === "KeyE") train.state.use = false; return; } if (e.code && /^Shift/.test(e.code)) held.shift = true; if (S.place !== car || !site.feet || S.shot) return; if (e.type === "keydown" && e.code !== "KeyE" || e.repeat) return;
      if (S.act === "stop") { S.shade = !S.shade; return; }
      var at = local(car, site.feet.n); if (bySeat(at)) { sit(); kit.say(en() ? "Any step: get up" : "Любой шаг: встать"); return; } if (train.use(at.x, at.z) === "sack") tumble();
    }
    if (root.addEventListener) { root.addEventListener("keydown", press); root.addEventListener("keyup", press); root.addEventListener("pointerdown", press); root.addEventListener("pointerup", press); }
    live = {
      state: S, save: save, words: words, site: site,
      // Where things are, as directions from the middle of the planet: for the tests and the probe.
      goal: function () { return aim; }, sing: function () { sing(callTrain); }, man: function (i) { return toN(snow, ways[i].x, ways[i].z); }, middle: function () { return toN(snow, 0, 0); },
      girl: function () { return toN(quay, 0, 2.2); }, stand: stand, quay: function (x, z) { return toN(quay, x, z); }, door: function () { return toN(yard, doorAt.x, doorAt.z); }, ship: function () { return yard.n; },
      watched: function (ahead) { return !!site.feet && S.place === car && train.watched(local(car, site.feet.n).z, ahead); }, train: train, inCar: function () { return local(car, site.feet.n); }, third: third, keysFor: function (dir) { var a = camDir.clone(), b = new T.Vector3().crossVectors(a, site.feet.n); return { ahead: dir.dot(a), side: dir.dot(b) }; }, carPoint: function (x, z) { return toN(car, x, z); }, showTicket: function () { return train.show(); }, board: function () { enterCar(); }, carriage: bodyCar, story: story,
      // The ground is a world of its own: out of space only the ball of the planet is seen, on the ground nothing of the port in orbit (BUG-139).
      apart: true,
      stepOut: function () { start(); },
      // Every frame, on foot or not.
      step: function (dt) {
        dt = Math.min(0.1, Math.max(0, dt || 0)); S.time += dt; words.step(site.feet ? dt : 0); if (S.lines && S.act === "choir") { S.sung = Math.max(S.sung + dt, heard() || 0); if (S.lines.length && S.sung >= S.lines[0][0]) words.cut(S.lines.shift()[1]); } if (S.felt > 0) { S.felt -= dt; if (S.felt <= 0 && stand) stand.mood(null); } S.held = Math.max(0, S.held - dt); S.given = Math.max(0, S.given - dt); ticket.visible = S.held > 0 && !S.shot && !third() && S.act !== "beasts" && S.act !== "hare"; crystal.visible = S.given > 0;
        if (site.feet && kit.smooth) kit.smooth(clock());
        if (stand) { if (!asleep || stand.teller && stand.teller.line && stand.teller.line()) stand.step(dt); if (site.feet) lead(site.feet); else stand.ray(null); }
        if (S.act === "coming" && plain.shown) { S.fly = Math.min(1, (S.fly || 0) + dt / 8.6); var left = Math.pow(1 - S.fly, 2.2), a = -0.62 * left; if (S.fly >= 1) { a = 0; S.act = "stands"; } plain.at(a); plain.high(left); }
        scenery(); sleep(S.place === car && S.act !== "stop" && !!site.feet); outside(dt); airBar(); if (!site.feet) return;
        if (inside.visible) train.draw(dt); if (story) story.step(dt); if (carSong) carSong.step(dt); var rides = S.place === car && S.act !== "", ts = train.state, mood = carSong && carSong.line() || story && story.line() ? "off" : S.act === "stop" ? "space" : S.act === "tumble" ? "bag" : S.act === "beasts" ? (ts.heart > 0.45 ? "near" : "dark") : S.act === "hare" ? "hopa" : ts.act === "strict" || ts.guard && ts.guard.kind === "strict" && !ts.guard.passed ? "fear" : ts.act === "question" ? "ask" : "calm"; if (rides !== !!S.hushed) { S.hushed = rides; if (root.dispatchEvent && root.CustomEvent) root.dispatchEvent(new root.CustomEvent("bcm:tape-near", { detail: rides ? 1 : 0 })); } noise.step(dt, rides, ts.heart, inside.visible ? ts.tread || 0 : 0, mood, !!(story && story.line()), LAYERS);
      },
      leave: function () { sleep(false); if (stand && stand.choir) stand.choir.hush(); if (stand && stand.teller) stand.teller.stop(); if (story) story.stop(); if (carSong) carSong.stop(); noise.stop(); S.again = S.asked = false; S.act = ""; S.film = null; S.ride = null; S.roll = S.knock = S.dark = S.sackLine = 0; S.place = yard; veil.set("#000", 0); fall.visible = false; S.held = S.given = 0; train.state.seated = false; S.shot = null; screen(false); setGoal(null); words.cut(); if (stand) { stand.ray(null); stand.gold(0); stand.watch(null); stand.mood(null); } plain.show(false); },
      // turn, tilt: what the hands ask for, radians per second. Returns true when the legs are held.
      hold: function (dt, turn, tilt, want) {
        if (S.act === "film" && S.film) { if (site.feet) site.feet.v.set(0, 0, 0); onFilm(dt, want); return true; }
        if (S.place === car && train.state.seated && !S.shot && want) { if (Math.abs(want.ahead || 0) > 0.4 || Math.abs(want.side || 0) > 0.4 || want.jump) rise(); want.ahead = want.side = 0; want.jump = false; }
        if (S.act === "stop" && want && want.jump && S.wait > 1.8 && S.wait < 8.6) S.wait = 8.6;
        if (S.shot) { if (S.act === "tumble") inTumble(dt, want); inShot(dt, want); if (site.feet) site.feet.v.set(0, 0, 0); return true; }
        if (S.act === "ride") { S.ride.yaw += (turn || 0) * dt; S.ride.pitch = Math.max(-0.9, Math.min(0.9, S.ride.pitch + (tilt || 0) * dt)); inRide(dt); return true; }
        if (S.act === "tumble") { inTumble(dt, want); return true; } if (want && third()) steer(dt, turn, tilt, want); return false;
      },
      // After the legs have gone: the walls of this place and what happens here.
      walk: function (dt) {
        var feet = site.feet, z = S.place, at = local(z, feet.n), x = at.x, y = at.z;
        if (z === car && S.act === "stop") { x = Math.max(-3.1, Math.min(3.1, x)); y = Math.max(-1.35, Math.min(0.75, y)); atStop(dt); if (S.act !== "stop") return; }
        else if (z === car && train.state.seated) { x = SEAT.x; y = SEAT.z; }
        else if (z === car) { var was = S.wasAt || { x: x, z: y }, far0 = Math.hypot(x - was.x, y - was.z), most0 = (held.shift ? 1.15 : third() ? 3.2 : 2.5) * dt; if (far0 > most0) { x = was.x + (x - was.x) * most0 / far0; y = was.z + (y - was.z) * most0 / far0; } var free = train.walls(x, y, S.wasAt); x = free.x; y = free.z; S.wasAt = free; }
        else { var far = Math.hypot(x, y), most = z === snow ? SNOW.reach + 14 : 70; if (far > most) { x *= most / far; y *= most / far; } }
        if (x !== at.x || y !== at.z) feet.n.copy(toN(z, x, y));
        if (z === yard) inYard(dt); else if (z === car && S.act !== "stop") inCar(dt); else if (S.act === "song") inSong(dt); else if (S.act === "path") inPath(); else if (S.act === "golden") inGolden();
        if (site.feet) last.copy(site.feet.n);
      },
      // The eye. After the common view of the walker; the ride has an eye of its own.
      view: function (camera) {
        eye.copy(camera.position); if (stand) { stand.snow.visible = S.place === yard && S.act !== "ride"; }
        if (S.shot) {
          var d = SHOTS[S.shot.name], k = Math.min(1, S.shot.t / d[0] * (d[7] || 1)), e = kit.calm ? 1 : k * k * (3 - 2 * k), at = function (a, b) { return (d[8] === "door" ? doorBend : d[8] ? carBend : bend)(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); }, from = at(d[1], d[2]), to = at(d[3], d[4]);
          camera.position.copy(from); camera.up.copy(from).sub(mid).normalize(); camera.lookAt(to); camera.up.set(0, 1, 0); angle(camera, d[5] + (d[6] - d[5]) * e);
        } else angle(camera, 0);
        if (!S.shot && third()) hang(camera); else if (!S.shot && (S.place !== car || S.act === "stop")) behind(camera);
        // Down between the seats, quiet; and the fear of being found shakes the picture a little.
        if (S.place === car && !S.shot && !third()) { var down = (train.state.seated ? SEAT.low : 0) + train.state.low * 1.18 + (train.state.under || 0) * 0.13, tremble = kit.calm ? 0 : train.state.danger * 0.012; seat.copy(camera.position).sub(mid).normalize(); camera.position.addScaledVector(seat, -down - (kit.calm ? 0 : (train.state.thump || 0) * 0.014) + Math.sin(S.time * 41) * tremble + (S.knock || 0) * 0.05); }
        if (S.act === "stop") { seat.copy(camera.position).sub(mid).normalize(); camera.position.addScaledVector(seat, HIGH); }
        if (stand) stand.view(camera); if (bodyCar && inside.visible) bodyCar.view(camera);
        if (S.act === "ride") {
          var c = golden.cars[2]; seat.set(-3, 5.4, 6.5).applyQuaternion(c.quaternion).add(c.position); camera.position.copy(seat);
          camera.quaternion.copy(c.quaternion).multiply(turnQ.setFromAxisAngle(UP, -Math.PI / 2 + 0.3 + S.ride.yaw)).multiply(turnQ.setFromAxisAngle(new T.Vector3(1, 0, 0), S.ride.pitch - 0.3));
        } else if (S.roll) camera.quaternion.multiply(turnQ.setFromAxisAngle(new T.Vector3(1, 0, 0), -S.roll));
        [[ticket, 0.26, -0.24], [crystal, -0.28, -0.22]].forEach(function (h) { if (!h[0].visible) return; h[0].quaternion.copy(camera.quaternion).multiply(turnQ.setFromAxisAngle(UP, 0.35 + 0.15 * Math.sin(S.time * 2))); h[0].position.set(h[1], h[2], -0.8).applyQuaternion(camera.quaternion).add(camera.position); });
        if (fall.visible) { fall.position.copy(camera.position); fall.quaternion.setFromUnitVectors(UP, seat.copy(camera.position).sub(mid).normalize()); var p = flakes.attributes.position, d = Math.min(0.05, S.time - (S.snowed || 0)); S.snowed = S.time; for (var i = 0; i < FLAKES; i += 1) { var y = p.getY(i) - d * (1 + (i % 5) * 0.25); p.setY(i, y < -5 ? y + 14 : y); } p.needsUpdate = true; }
      },
      far: function () { return S.place !== yard; },
      dispose: function () { if (air) { air.remove(); air = null; } if (kit.sharp) kit.sharp(1); if (root.document && root.document.body && root.document.body.classList) root.document.body.classList.remove("bcm-tale-car"); if (root.removeEventListener) { root.removeEventListener("keydown", press); root.removeEventListener("keyup", press); root.removeEventListener("pointerdown", press); root.removeEventListener("pointerup", press); } noise.dispose(); if (story) story.stop(); if (carSong) carSong.stop(); screen(false); words.dispose(); veil.dispose(); if (live && live.site === site) live = null; }
    };
    return live;
  }
  root.BCMTales = root.BCMTales || {};
  root.BCMTales.ticket = { build: build, live: function () { return live; }, KEY: KEY, WORDS: WORDS };
})(typeof window !== "undefined" ? window : globalThis);
