/* The newspaper of the first scene (owner 28.12.2026: "у нас космос, будущее… страницы должны перелистываться… тут раз, и золотой билет,
 * а с другой стороны конкурс красоты… вырвала ручками"). A film that shines by itself: six pages with living pictures. The leaf with the
 * contest is turned to and fro, the golden ticket is on its back; it is torn out by hand, shown, and goes into the pocket of the coat.
 * The pages are drawn by tools/tale-sculpt/news.mjs; the shape of the open paper comes from the sculpture, so it lies in the same mittens.
 * root.BCMTalePaper.build(THREE, kit) → { step, turn, tear, show, reset, hands, gaze, … }. kit: { girl, sheet, news: [3 textures], ticket, shader, halo }. */
(function (root) {
  "use strict";
  // Where the ticket stands on a page of 512 × 704, and the pictures that move a little: [x0, y0, x1, y1] of pages 2…7.
  var CARD = [111 / 512, 84 / 704, 401 / 512, 596 / 704], PICS = [[22, 103, 490, 328], [22, 126, 490, 393], [22, 103, 490, 298], [0, 0, 0, 0], [0, 0, 0, 0], [22, 103, 490, 252]].map(function (r) { return [r[0] / 512, r[1] / 704, r[2] / 512, r[3] / 704]; });
  var WIDE = 0.196 * (CARD[2] - CARD[0]), HIGH = 0.27 * (CARD[3] - CARD[1]), COLS = 12, ROWS = 14;
  // What happens in the great scene, second by second.
  var ACT = [[0.5, "turn", 1, 0.9], [1.4, "say", "contest"], [3.4, "turn", 2, 0.9], [4.1, "say", "ticket"], [5.5, "turn", 1, 0.6], [6.4, "say", "back"], [6.6, "turn", 2, 0.6], [7.6, "tear"], [8.9, "say", "tear"], [12.1, "say", "mine"], [14.2, "say", "kept"], [14.7, "turn", 0, 1.1]], ACT_ENDS = 15.6;
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function ease(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  function build(T, kit) {
    var girl = kit.girl, news = kit.news, v = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), h = new T.Vector3();
    // ── The open paper as it was sculpted: a point for every place on it ──────────────────────────────────────────────────────
    var P = kit.sheet.attributes.position, U = kit.sheet.attributes.uv, us = [], ws = [], cell = {}, key = function (x) { return Math.round(x * 2000); };
    for (var i = 0; i < P.count; i += 1) { var u0 = key(U.getX(i)), w0 = key(U.getY(i)); if (us.indexOf(u0) < 0) us.push(u0); if (ws.indexOf(w0) < 0) ws.push(w0); cell[u0 + "," + w0] = [P.getX(i), P.getY(i), P.getZ(i)]; }
    us.sort(function (x, y) { return x - y; }); ws.sort(function (x, y) { return x - y; });
    function near(l, x) { var j = 0; while (j < l.length - 2 && l[j + 1] < x) j += 1; return j; }
    function at(u, w, to) {
      var x = clamp(u) * 2000, y = clamp(w) * 2000, j = near(us, x), k = near(ws, y), f = clamp((x - us[j]) / (us[j + 1] - us[j])), g = clamp((y - ws[k]) / (ws[k + 1] - ws[k]));
      var q = [cell[us[j] + "," + ws[k]], cell[us[j + 1] + "," + ws[k]], cell[us[j] + "," + ws[k + 1]], cell[us[j + 1] + "," + ws[k + 1]]]; to.set(0, 0, 0);
      [(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g].forEach(function (m, n) { if (q[n]) { to.x += q[n][0] * m; to.y += q[n][1] * m; to.z += q[n][2] * m; } }); return to;
    }
    // Towards the one who looks from outside.
    var out = new T.Vector3(); at(0.5, 0, a); at(0.5, 1, b); c.copy(b).sub(a).normalize(); out.set(1, 0, 0).cross(c).negate().normalize();
    var upward = c.clone().negate();

    // ── The shine of the film ─────────────────────────────────────────────────────────────────────────────────────────────────
    var FLOW = "uniform float time;varying vec2 vP;varying float vD;void main(){vP=uv;vec3 w=position;float e=uv.x*uv.x;w.y+=(sin(time*2.1+uv.x*4.)*.003+sin(time*4.3+uv.y*5.)*.0014)*e;w.z+=sin(time*1.7+uv.x*3.)*.0025*e;vec4 p=modelViewMatrix*vec4(w,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}";
    // uv.x runs from the fold to the outer edge; half: 0 the left page of a picture, 1 the right one.
    var PAGE = "uniform float time;varying vec2 vP;varying float vD;uniform vec4 card;vec3 page(sampler2D m,float half_,vec4 pic,vec2 p){float x=half_>.5?p.x:1.-p.x;vec2 q=vec2(x,p.y);if(q.x>pic.x&&q.x<pic.z&&q.y>pic.y&&q.y<pic.w){vec2 s=(pic.xy+pic.zw)*.5,k=(pic.zw-pic.xy)*.5,d=(q-s)*.92+k*.07*vec2(sin(time*.55),cos(time*.41));q=s+d;}" +
      "vec3 c=lin(texture2D(m,vec2((q.x+half_)*.5,q.y)).rgb);float band=fract(q.y*.8-time*.11);c*=1.+.22*smoothstep(.06,.0,abs(band-.5));c+=vec3(.05,.16,.26)*smoothstep(.97,1.,p.x);return c*1.25;}" +
      "bool inCard(vec2 p,float half_){float x=half_>.5?p.x:1.-p.x;return x>card.x&&x<card.z&&p.y>card.y&&p.y<card.w;}";
    var cardAt = { value: new T.Vector4(CARD[0], CARD[1], CARD[2], CARD[3]) };
    function film(uniforms, body, side) { uniforms.card = cardAt; return kit.shader(uniforms, FLOW, PAGE + body, { side: side }); }
    function pic(n) { return { value: new T.Vector4(PICS[n][0], PICS[n][1], PICS[n][2], PICS[n][3]) }; }
    function grid(place) {
      var g = new T.BufferGeometry(), p = new Float32Array((COLS + 1) * (ROWS + 1) * 3), q = [], I = []; for (var r = 0; r <= ROWS; r += 1) for (var s = 0; s <= COLS; s += 1) { q.push(s / COLS, r / ROWS); if (r < ROWS && s < COLS) { var o = r * (COLS + 1) + s; I.push(o, o + COLS + 1, o + 1, o + 1, o + COLS + 1, o + COLS + 2); } }
      g.setAttribute("position", new T.BufferAttribute(p, 3)); g.setAttribute("uv", new T.Float32BufferAttribute(q, 2)); g.setIndex(I); lay(g, place); return g;
    }
    function lay(g, place) { var p = g.attributes.position, o = 0; for (var r = 0; r <= ROWS; r += 1) for (var s = 0; s <= COLS; s += 1) { place(s / COLS, r / ROWS, v); p.setXYZ(o, v.x, v.y, v.z); o += 1; } p.needsUpdate = true; g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.88, 0.3), 0.6); }
    function add(g, m, name) { var o = new T.Mesh(g, m); o.name = "tale-paper-" + name; o.userData.own = true; o.frustumCulled = false; girl.add(o); return o; }

    // The two pages that lie, and under a torn place the page that is below.
    var REST = "uniform sampler2D map;uniform sampler2D under;uniform float half_;uniform float hole;uniform vec4 pic;uniform vec4 pic2;void main(){vec3 c=page(map,half_,pic,vP);if(hole>.5&&inCard(vP,half_)){c=page(under,half_,pic2,vP)*.55;}gl_FragColor=vec4(enc(far(c,vD)),1.);}";
    function rest(side) { return film({ map: { value: news[0] }, under: { value: news[1] }, half_: { value: side }, hole: { value: 0 }, pic: pic(side), pic2: pic(2 + side) }, REST, T.DoubleSide); }
    var left = add(grid(function (x, y, to) { at(0.5 - 0.5 * x, y, to); }), rest(0), "left"), right = add(grid(function (x, y, to) { at(0.5 + 0.5 * x, y, to); }), rest(1), "right");
    // The side that she reads herself.
    var hers = add(kit.back, kit.shader({ map: { value: news[0] } }, "varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}", "uniform sampler2D map;varying vec2 vUv;varying float vD;void main(){gl_FragColor=vec4(enc(far(lin(texture2D(map,vUv).rgb)*1.15,vD)),1.);}", { side: T.FrontSide }), "hers");
    // The leaf that turns is a hologram: it goes over upright, a sheet of light that lets the pages below be seen through, and is a page again
    // when it has lain down. (Owner 28.12.2026: a bending leaf fell towards the eye and looked upside down.)
    var ghost = { value: 0 }, rise = new T.Vector3(0, 0.10, 0.995).normalize();
    var leaf = add(grid(function (x, y, to) { at(0.5 + 0.5 * x, y, to); }), film({ face: { value: news[0] }, back: { value: news[1] }, picF: pic(1), picB: pic(2), ghost: ghost }, "uniform sampler2D face;uniform sampler2D back;uniform vec4 picF;uniform vec4 picB;uniform float ghost;void main(){vec2 p=vP;float row=floor(p.y*46.);p.x=clamp(p.x+ghost*.035*sin(row*7.3+time*31.)*step(.72,fract(row*.37+time*3.1)),0.,1.);" +
      "vec3 c=gl_FrontFacing?page(face,1.,picF,p):page(back,0.,picB,p);float lines=.62+.38*step(.42,fract(vP.y*88.-time*2.4));c=mix(c,c*lines*1.25+vec3(.02,.10,.16),ghost);vec2 e=min(vP,1.-vP);c+=vec3(.25,.85,1.2)*smoothstep(.03,.0,min(e.x,e.y))*ghost;c+=vec3(.5,1.,1.2)*smoothstep(.07,.0,abs(vP.y-fract(time*.9)))*ghost*.5;gl_FragColor=vec4(enc(far(c,vD)),1.-.42*ghost);}", T.DoubleSide), "leaf"); leaf.material.transparent = true; leaf.visible = false;
    function swing(angle) {
      var k = ease(angle / Math.PI), up_ = Math.sin(angle); ghost.value = Math.min(1, up_ * 1.6);
      lay(leaf.geometry, function (x, y, to) {
        at(0.5, y, h); at(0.5 + 0.5 * x, y, a).sub(h); at(0.5 - 0.5 * x, y, b).sub(h); var la = a.length(), lb = b.length(); a.multiplyScalar(Math.cos(angle)); b.multiplyScalar(-Math.cos(angle));
        to.copy(h).addScaledVector(a, 1 - k).addScaledVector(b, k).addScaledVector(rise, (la * (1 - k) + lb * k) * up_).addScaledVector(out, 0.0015);
      });
    }

    // ── The piece: the contest on one side, gold on the other ─────────────────────────────────────────────────────────────────
    var torn = { value: 0 }, bright = { value: 1 };
    var piece = add(grid(function (x, y, to) { to.set(x, y, 0); }), kit.shader({ gold: { value: kit.ticket }, map: { value: news[1] }, torn: torn, bright: bright, card: cardAt }, "varying vec2 vP;varying float vD;void main(){vP=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
      "uniform sampler2D gold;uniform sampler2D map;uniform float torn;uniform float bright;uniform float time;uniform vec4 card;varying vec2 vP;varying float vD;void main(){vec3 c;if(gl_FrontFacing){c=lin(texture2D(gold,vP).rgb)*1.12;float s=fract(vP.x*.7+vP.y*.35-time*.32);c+=vec3(1.,.86,.5)*smoothstep(.10,.0,abs(s-.5))*.55;c*=bright;}else{vec2 q=mix(card.xy,card.zw,vec2(1.-vP.x,vP.y));c=lin(texture2D(map,vec2((q.x+1.)*.5,q.y)).rgb)*1.3;}" +
      // The seam shines where the fingers have already been, and before them it is a row of points.
      "vec2 e=min(vP,1.-vP);float edge=min(e.x*.57,e.y),order=(vP.x*.6+1.-vP.y)/1.6,run=vP.x*20.*step(e.y,e.x*.57)+vP.y*35.*step(e.x*.57,e.y);if(torn>.001&&torn<1.02&&edge<.014)c+=vec3(1.6,1.15,.5)*(order<torn?1.:.6*step(.5,fract(run)));gl_FragColor=vec4(enc(far(c,vD)),1.);}", { side: T.DoubleSide }), "ticket"); piece.visible = false;
    var burst = kit.halo("#ffd27a", 0.01, 0); burst.visible = false; girl.add(burst);
    var pose = { at: new T.Vector3(), turn: 0, tilt: 0, free: 0 }, REST_AT = new T.Vector3(); at((CARD[0] + CARD[2]) / 4, (CARD[1] + CARD[3]) / 2, REST_AT);
    var SHOWN = new T.Vector3(-0.262, 0.945, 0.415), ROUND = new T.Vector3(-0.300, 0.92, 0.315), POCKET = new T.Vector3(-0.095, 0.80, 0.105);
    function layPiece() {
      var p = torn.value, ct = Math.cos(pose.turn), st = Math.sin(pose.turn);
      lay(piece.geometry, function (x, y, to) {
        at((CARD[0] + (CARD[2] - CARD[0]) * x) / 2, CARD[1] + (CARD[3] - CARD[1]) * y, a).addScaledVector(out, 0.002); var d = (x * 0.6 + 1 - y) / 1.6, lift = Math.pow(Math.max(0, p * 1.35 - d), 1.5) * 0.055; a.addScaledVector(out, lift); a.x -= lift * 0.35;
        var X = (x - 0.5) * WIDE, Y = (0.5 - y) * HIGH, bow = 0.012 * (1 - 4 * (x - 0.5) * (x - 0.5)); b.copy(pose.at); b.x += X * ct + bow * st; b.z += -X * st + bow * ct; b.y += Y * Math.cos(pose.tilt); b.z -= Y * Math.sin(pose.tilt);
        to.copy(a).lerp(b, pose.free);
      });
    }

    // ── What the hands and the eyes do ────────────────────────────────────────────────────────────────────────────────────────
    var handA = new T.Vector3(), handB = new T.Vector3(), gaze = { on: false, turn: 0, nod: 0 }, S = { spread: 0, from: 0, to: 0, t: 1, time: 1, act: -1, step: 0, show: -1, idle: 3, gone: false, say: null, gold: 0 };
    function lays(n, m) { var side = m.uniforms.half_.value; m.uniforms.map.value = news[n]; m.uniforms.pic.value.set.apply(m.uniforms.pic.value, PICS[n * 2 + side]); var holed = S.gone && (side ? n === 1 : n === 2); m.uniforms.hole.value = holed ? 1 : 0; if (holed) { m.uniforms.under.value = side ? news[2] : news[1]; m.uniforms.pic2.value.set.apply(m.uniforms.pic2.value, PICS[side ? 5 : 2]); } }
    function settle() { lays(S.spread, left.material); lays(S.spread, right.material); leaf.visible = false; }
    function turn(to, time) {
      if (to === S.spread || S.t < 1) return false; S.from = S.spread; S.to = to; S.t = 0; S.time = time || 0.9; var lo = Math.min(S.from, to), hi = lo + 1; S.to = to > S.from ? hi : lo;
      lays(lo, left.material); lays(hi, right.material); var u = leaf.material.uniforms; u.face.value = news[lo]; u.back.value = news[hi]; u.picF.value.set.apply(u.picF.value, PICS[lo * 2 + 1]); u.picB.value.set.apply(u.picB.value, PICS[hi * 2]); swing(S.to > S.from ? 0.001 : Math.PI - 0.001); leaf.visible = true; return true;
    }
    function step(dt) {
      var k, s; handA.set(0, 0, 0); handB.set(0, 0, 0); gaze.on = false; S.gold = 0;
      if (S.act >= 0) {
        S.act += dt; while (S.step < ACT.length && S.act >= ACT[S.step][0]) { var e = ACT[S.step]; if (e[1] === "turn") { if (S.t < 1) { S.t = 1; S.spread = S.to; settle(); } turn(e[2], e[3]); } else if (e[1] === "say" && S.say) S.say(e[2]); else if (e[1] === "tear") { S.gone = true; settle(); piece.visible = true; torn.value = 0.001; pose.free = 0; } S.step += 1; }
        var t = S.act; gaze.on = true; gaze.nod = 0.10; gaze.turn = S.spread === 1 && S.t >= 1 || S.t < 1 && S.to === 1 ? 0.20 : S.to === 2 ? -0.20 : 0; S.gold = S.to === 2 ? 0.5 : 0.08;
        if (t >= 7.6 && t < 14.4) {
          // Two careful pulls, then it lets go.
          k = clamp((t - 7.6) / 2.1); torn.value = Math.max(0.001, 0.55 * ease(k / 0.45) + 0.47 * ease((k - 0.55) / 0.45)); s = ease((t - 9.7) / 0.8);
          handA.set(-0.010, 0.030, 0.035).multiplyScalar(ease((t - 7.3) / 0.5)); handA.addScaledVector(out, 0.030 * torn.value); hold(t - 9.7, 3.3, s); gaze.turn = -0.20 - 0.16 * s; gaze.nod = 0.10 - 0.12 * s + 0.16 * ease((t - 13) / 0.7);
        }
        if (S.act >= ACT_ENDS) { S.act = -1; S.idle = 9; }
      } else if (S.show >= 0) {
        // Out of the pocket, a look, and back again.
        S.show += dt; gaze.on = true; gaze.turn = -0.30; gaze.nod = S.show < 0.9 || S.show > 4 ? 0.16 : 0; torn.value = 2; if (S.show < 1.1) { k = ease(S.show / 1.1); piece.visible = S.show > 0.35; pose.free = 1; along(1 - k); grip(1 - k); S.gold = 0.35 * k; } else { hold(S.show - 1.1, 2.7, 1); S.gold = 0.35; }
        if (S.show >= 5) { S.show = -1; S.idle = 16; piece.visible = false; }
      } else { S.idle -= dt; if (S.idle <= 0 && S.t >= 1) { S.idle = S.spread ? 4.5 : 6; if (S.gone && !S.spread && (S.turns = (S.turns || 0) + 1) % 3 === 0) show(); else turn(S.spread ? 0 : 1, 1.0); } gaze.on = S.t < 1 || S.spread === 1; gaze.turn = S.spread === 1 ? 0.16 : -0.10; gaze.nod = 0.08; }
      if (S.t < 1) { S.t = Math.min(1, S.t + dt / S.time); k = ease(S.t); var angle = Math.PI * (S.to > S.from ? k : 1 - k); swing(angle); s = Math.sin(angle); handB.set(-0.030 * s, 0.022 * s, 0.012 * s); if (S.t >= 1) { S.spread = S.to; settle(); } }
      if (piece.visible) layPiece();
    }
    // 0 in the light, 1 in the pocket, by way of the edge of the paper.
    function along(x) { if (x < 0.5) pose.at.copy(SHOWN).lerp(ROUND, ease(x * 2)); else pose.at.copy(ROUND).lerp(POCKET, ease(x * 2 - 1)); pose.tilt = 0.25 + 0.9 * x; pose.turn = 0.10 + 0.5 * x; bright.value = 1; }
    function grip(x) { if (x < 0.5) handA.set(-0.078, 0.016, 0.155).lerp(h.set(-0.100, 0.050, 0.030), ease(x * 2)); else handA.set(-0.100, 0.050, 0.030).lerp(h.set(0.060, 0.030, -0.075), ease(x * 2 - 1)); }
    function hold(t, stay, free) {
      if (t < 0) { pose.free = 0; return; } pose.free = free; if (t < stay) { along(0); pose.turn = 0.10 - Math.PI * 2 * ease((t - 0.55) / 1.15) + 0.10 * Math.sin(t * 2.2); c.copy(handA); grip(0); handA.lerp(c, 1 - free); bright.value = 1 + 0.9 * Math.exp(-Math.pow((t - 0.85) * 3, 2)); }
      else { var x = clamp((t - stay) / 1.15); along(x); grip(x); if (x >= 1) piece.visible = false; if (x > 0.7) handA.multiplyScalar(1 - (x - 0.7) * 0.6); }
      var p = Math.exp(-Math.pow((t - 0.85) * 2.2, 2)); burst.visible = piece.visible && p > 0.02; burst.position.copy(pose.at).addScaledVector(out, -0.02); burst.scale.setScalar(0.25 + 0.75 * p); burst.material.opacity = 0.75 * p;
    }
    function show() { if (!S.gone || S.act >= 0 || S.show >= 0 || S.t < 1) return false; S.show = 0; return true; }
    settle();
    return {
      step: step, turn: turn, show: show, hands: [handA, handB], gaze: gaze, state: S,
      gold: function () { return S.gold; },
      tear: function (say) { if (S.t < 1) { S.t = 1; } S.spread = 0; S.gone = false; S.show = -1; S.say = say || null; settle(); S.act = 0; S.step = 0; torn.value = 0; piece.visible = false; pose.free = 0; },
      // The leaf without the ticket, for one who comes back later.
      gone: function (on) { if (S.act < 0) { S.gone = !!on; if (S.t >= 1) settle(); } },
      reset: function () { S.act = S.show = -1; S.t = 1; S.spread = 0; S.gone = false; S.idle = 3; piece.visible = burst.visible = false; torn.value = 0; settle(); }
    };
  }
  root.BCMTalePaper = { build: build, ACT: ACT, CARD: CARD, LASTS: ACT_ENDS };
})(typeof window !== "undefined" ? window : globalThis);
