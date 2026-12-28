/* The first scene of the tale of the golden ticket as a picture that lives (owner 28.12.2026: "яркая, крутая сцена"; "да, переноси в игру").
 * The girl, the newspaper stand and the paving are sculpted and lit in Blender (tools/tale-sculpt); the light lies in the pictures of
 * the models, so nothing is lit or shaded here and a weak computer draws a dozen things. What moves is done here: the head, the
 * eyelids, the page, the light of the ticket, the water, the snow, the ray that leads, and the camera of the scene.
 * Every model has a second picture, the light of the ticket alone, added by `gold`, 0…1.
 * root.BCMTaleStand.build(THREE, place) → the stand. place: { group, bend(x, h, z) → Vector3, turn(x, z) → Quaternion, load(rel) }. */
(function (root) {
  "use strict";
  var FILE = "tale/stand.glb", HAZE = [0.051, 0.074, 0.137], NECK = [0, 0.955, 0.004], KIOSK = [1.35, -1.05];
  var LIGHTS = [[-2.6, 3.0, -3.3, 1], [-5.6, 3.0, -1.2, 0.8], [5.2, 3.0, -3.2, 0.8], [1.35, 3.57, -1.05, 0.9]];
  var SRGB = "vec3 lin(vec3 c){return pow(c,vec3(2.2));}vec3 enc(vec3 c){return pow(clamp(c,0.,1.),vec3(.4545));}uniform vec3 haze;vec3 far(vec3 c,float d){return mix(c,haze,clamp((d-4.)/56.,0.,1.)*.86);}";
  // One of the hanging newspapers for the ray to sit on, round the stand; the counter side is left out.
  var PAGES = [[2.35, 1.55, -0.35], [2.62, 1.55, -1.42], [1.72, 1.55, -2.28], [0.62, 1.55, -2.05], [0.12, 1.55, -1.12]];

  function build(T, place) {
    var group = new T.Group(); group.name = "tale-stand"; place.group.add(group);
    var gold = { value: 0 }, time = { value: 0 }, blink = { value: 0 }, haze = { value: new T.Vector3(HAZE[0], HAZE[1], HAZE[2]) }, ready = false, parts = {}, head = null, ticket = null;
    var up = new T.Vector3(0, 1, 0), v = new T.Vector3(), q = new T.Quaternion();

    // From the flat place where it was made to the round ground of the planet, corner by corner.
    function bent(geometry, own) {
      var g = own ? geometry : geometry.clone(), p = g.attributes.position; for (var i = 0; i < p.count; i += 1) { v.copy(place.bend(p.getX(i), p.getY(i), p.getZ(i))); p.setXYZ(i, v.x, v.y, v.z); }
      p.needsUpdate = true; g.computeBoundingSphere(); return g;
    }
    function shader(uniforms, vertex, fragment, more) {
      uniforms.haze = haze; uniforms.time = time; return new T.ShaderMaterial(Object.assign({ uniforms: uniforms, vertexShader: vertex, fragmentShader: SRGB + fragment }, more || {}));
    }
    var SEE = "varying vec2 vUv;varying float vD;void main(){vUv=uv;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}";
    function lit(map, glow, more) { return shader({ map: { value: map }, glow: { value: glow || null }, gold: gold }, SEE, "uniform sampler2D map;uniform sampler2D glow;uniform float gold;varying vec2 vUv;varying float vD;void main(){vec3 c=lin(texture2D(map,vUv).rgb);" + (glow ? "c+=lin(texture2D(glow,vUv).rgb)*gold;" : "") + "gl_FragColor=vec4(enc(far(c,vD)),1.);}", more); }
    function add(geometry, material, name, to) { var m = new T.Mesh(geometry, material); m.name = "tale-stand-" + name; m.userData.own = true; (to || group).add(m); return m; }

    // ── A soft round light, for the lamps, the window and the ray ──────────────────────────────────────────────────────────────
    var soft = (function () {
      var d = root.document, c = d && d.createElement ? d.createElement("canvas") : null, g; if (!c) return null; c.width = c.height = 128; g = c.getContext && c.getContext("2d"); if (!g || !g.createRadialGradient) return null;
      var r = g.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.08, 0.72], [0.25, 0.26], [0.55, 0.06], [1, 0]].forEach(function (s) { r.addColorStop(s[0], "rgba(255,255,255," + s[1] + ")"); }); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
    })();
    function halo(color, size, opacity) { var s = new T.Sprite(new T.SpriteMaterial({ map: soft, color: color, transparent: true, opacity: opacity, depthWrite: false, blending: T.AdditiveBlending, fog: false })); s.scale.setScalar(size); s.userData.own = true; s.name = "tale-halo"; return s; }
    LIGHTS.forEach(function (l) { var h = halo("#ff9a48", 3.4 * l[3], 0.5); h.position.copy(place.bend(l[0], l[1], l[2])); group.add(h); h = halo("#ffd9a0", 0.95 * l[3], 0.9); h.position.copy(place.bend(l[0], l[1], l[2])); group.add(h); });
    var window_ = halo("#ff8a3a", 5.2, 0.20); window_.position.copy(place.bend(0.75, 1.55, -0.1)); group.add(window_);

    // ── The ray: a warm spark that shows the way and hides in newspapers. No signs, no arrows ─────────────────────────────────
    var ray = new T.Group(), core = halo("#fff1c4", 0.22, 1), aura = halo("#ffb545", 1.1, 0.55); ray.add(aura, core); ray.name = "tale-ray"; ray.visible = false; place.group.add(ray);
    var tail = [], TAIL = 14; for (var i = 0; i < TAIL; i += 1) { var t0 = halo("#ffc766", 0.13 * (1 - i / TAIL) + 0.02, 0.6 * (1 - i / TAIL)); t0.visible = false; place.group.add(t0); tail.push({ s: t0, at: new T.Vector3() }); }
    var rayTo = null, rayAt = new T.Vector3(), rayBorn = false;

    // ── The water behind the quay: the lamps lie on it in long broken streaks ─────────────────────────────────────────────────
    function water(ground) {
      var g = new T.PlaneGeometry(76, 34, 38, 24), p = g.attributes.position, flat = new Float32Array(p.count * 2), i; for (i = 0; i < p.count; i += 1) { var x = p.getX(i), z = p.getY(i) - 17 - 4.62; flat[i * 2] = x; flat[i * 2 + 1] = z; v.copy(place.bend(x, 0.075, z)); p.setXYZ(i, v.x, v.y, v.z); } g.setAttribute("flat2", new T.BufferAttribute(flat, 2)); g.computeBoundingSphere();
      var eye = { value: new T.Vector3() }, lamps = LIGHTS.map(function (l) { return new T.Vector4(l[0], l[1], l[2], l[3]); }).concat([new T.Vector4(-8.6, 1.6, -10.6, 0.9), new T.Vector4(10, 5, -20, 0.7)]);
      var m = add(g, shader({ eye: eye, lamps: { value: lamps } }, "attribute vec2 flat2;varying vec2 vP;varying float vD;void main(){vP=flat2;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform vec3 eye;uniform vec4 lamps[6];uniform float time;varying vec2 vP;varying float vD;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
        "void main(){vec2 p=vP;float e=.06;vec2 a=vec2(time*.18,time*.25),b=vec2(-time*.13,time*.2);\nfloat o=n(p*vec2(1.6,3.4)+a)+.5*n(p*vec2(4.1,8.3)+b),x=n((p+vec2(e,0))*vec2(1.6,3.4)+a)+.5*n((p+vec2(e,0))*vec2(4.1,8.3)+b),y=n((p+vec2(0,e))*vec2(1.6,3.4)+a)+.5*n((p+vec2(0,e))*vec2(4.1,8.3)+b);vec3 N=normalize(vec3((o-x)*.9,1.,(o-y)*1.5));" +
        "vec3 P=vec3(p.x,0.,p.y),V=normalize(P-eye),R=reflect(V,N);R.y=abs(R.y);float f=pow(1.-max(0.,dot(-V,N)),4.);vec3 c=mix(vec3(.004,.007,.016),vec3(.020,.030,.058),f+.25*R.y);\nfor(int i=0;i<6;i++){vec3 L=lamps[i].xyz-P;float d=length(L);L/=d;c+=vec3(1.,.50,.17)*lamps[i].w*pow(max(0.,dot(R,L)),130.)*2.2/(1.+d*.05);}gl_FragColor=vec4(enc(far(c,vD)),1.);}"), "water");
      m.onBeforeRender = function (r, s, camera) { var e = place.flat(camera.position); eye.value.set(e.x, e.y, e.z); };
      return m;
    }
    // ── The paving of the whole harbour: two metres of stones laid over and over, and the light that falls on them ─────────────
    function paving(tile, normal, light) {
      [tile, normal].forEach(function (x) { x.wrapS = x.wrapT = T.RepeatWrapping; x.anisotropy = 8; x.needsUpdate = true; }); light.wrapS = light.wrapT = T.ClampToEdgeWrapping; light.needsUpdate = true;
      var g = new T.RingGeometry(0.01, 56, 72, 30), p = g.attributes.position, flat = new Float32Array(p.count * 2), i; for (i = 0; i < p.count; i += 1) { var x = p.getX(i), z = p.getY(i), far = Math.hypot(x, z); flat[i * 2] = x; flat[i * 2 + 1] = z; v.copy(place.bend(x, far > 55.5 ? -0.8 : 0.045, z)); p.setXYZ(i, v.x, v.y, v.z); }
      // The ring looks up only after its corners have been turned over.
      var I = g.index.array; for (i = 0; i < I.length; i += 3) { var s = I[i]; I[i] = I[i + 1]; I[i + 1] = s; } g.setAttribute("flat2", new T.BufferAttribute(flat, 2)); g.computeBoundingSphere();
      var eye = { value: new T.Vector3() }, m = add(g, shader({ tile: { value: tile }, normal: { value: normal }, light: { value: light }, eye: eye, gold: gold, lamps: { value: LIGHTS.map(function (l) { return new T.Vector4(l[0], l[1], l[2], l[3]); }) } }, "attribute vec2 flat2;varying vec2 vP;varying float vD;void main(){vP=flat2;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform sampler2D tile;uniform sampler2D normal;uniform sampler2D light;uniform vec3 eye;uniform float gold;uniform vec4 lamps[4];varying vec2 vP;varying float vD;float h(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5);}float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}" +
        "void main(){vec2 uv=vP*.5;vec3 s=lin(texture2D(tile,uv).rgb),N=texture2D(normal,uv).xyz*2.-1.;N=normalize(vec3(N.x,N.z,-N.y));float drift=smoothstep(.42,.72,n(vP*.34+7.)*.65+n(vP*1.3)*.35);s=mix(s,vec3(.60,.64,.72),drift*.8);" +
        "vec2 u=vec2((vP.x+7.)/14.,(-vP.y+5.5)/9.9);float in_=smoothstep(0.,.05,u.x)*smoothstep(1.,.95,u.x)*smoothstep(0.,.06,u.y)*smoothstep(1.02,.93,u.y);vec3 sky=vec3(.038,.052,.092);vec3 E=mix(sky,lin(texture2D(light,vec2(clamp(u.x,.002,.998),1.-clamp(u.y,.002,.998))).rgb),in_);\nvec3 P=vec3(vP.x,0.,vP.y),V=normalize(eye-P),spec=vec3(0.);for(int i=0;i<4;i++){vec3 L=lamps[i].xyz-P;float d=length(L);L/=d;E+=vec3(1.,.48,.17)*lamps[i].w*max(0.,dot(N,L))*(i==3?.10:.62)/(1.+d*d*.55);vec3 H=normalize(L+V);spec+=vec3(1.,.55,.22)*lamps[i].w*pow(max(0.,dot(N,H)),70.)*(1.-drift)*1.1/(1.+d*d*.10);}" +
        "vec3 G=vec3(.55,1.42,.45)-P;float gd=length(G);spec+=vec3(1.,.56,.24)*pow(max(0.,dot(N,normalize(G/gd+V))),46.)*(1.-drift)*.9/(1.+gd*gd*.16);vec3 c=s*E*2.*(.72+.28*N.y)+spec*.5;gl_FragColor=vec4(enc(far(c,vD)),1.);}"), "paving");
      m.onBeforeRender = function (r, s, camera) { var e = place.flat(camera.position); eye.value.set(e.x, e.y, e.z); }; return m;
    }

    // ── Ships of this harbour, not steamers: one lies at the quay, one hangs over the water, one goes by in the sky ───────────
    // [file, length in metres, x, height, z, turn, lamps]. The hulls are the light copies of the fleet, the night and the windows are put on here.
    var fleet = [["ships/lod/calico_evac_lod1.glb", 11, -9.2, 1.55, -11.5, 0.42], ["ships/lod/fimbul_mamba_lod1.glb", 13, 10.5, 5.2, -21, -0.5], ["ships/lod/pearce_f4_lod1.glb", 5, 0, 15, -26, 1.5]], hulls = [];
    function hull(spec, i) {
      return Promise.resolve(place.load(spec[0])).then(function (scene) {
        if (!scene || !group.parent) return; var P = [], N = [], m3 = new T.Matrix3(), a = new T.Vector3(); scene.updateMatrixWorld(true);
        scene.traverse(function (o) { if (!o.isMesh) return; var g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; if (!g.attributes.normal) g.computeVertexNormals(); m3.getNormalMatrix(o.matrixWorld); for (var j = 0; j < g.attributes.position.count; j += 1) { a.fromBufferAttribute(g.attributes.position, j).applyMatrix4(o.matrixWorld); P.push(a.x, a.y, a.z); a.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(m3).normalize(); N.push(a.x, a.y, a.z); } });
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.computeBoundingBox(); var b = g.boundingBox, d = b.getSize(new T.Vector3()), k = spec[1] / Math.max(d.x, d.y, d.z); b.getCenter(a); g.translate(-a.x, -a.y, -a.z); g.scale(k, k, k); if (d.z > d.x) g.rotateY(Math.PI / 2);
        var o = new T.Group(), body = add(g, shader({ seed: { value: i * 7.3 }, tall: { value: d.y * k } }, "varying vec3 vP;varying vec3 vN;varying float vD;void main(){vP=position;vN=normal;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
          "uniform float seed;uniform float tall;uniform float time;varying vec3 vP;varying vec3 vN;varying float vD;float h(vec2 p){return fract(sin(dot(p+seed,vec2(41.3,289.1)))*43758.5);}void main(){vec3 n=normalize(vN);float plate=.75+.5*h(floor(vP.xz*vec2(2.2,3.1))+floor(vP.y*4.));vec3 c=vec3(.11,.125,.15)*plate*(vec3(.16,.22,.36)*(1.+1.6*max(0.,n.y))+vec3(1.,.52,.22)*.42*max(0.,n.z*.8-n.y*.35));" +
          "vec2 w=vec2(vP.x*3.4,vP.y*7./max(.6,tall)*1.2);vec2 f=fract(w),q=floor(w);float on=step(.62,h(q))*step(abs(n.y),.55)*step(abs(vP.y),tall*.30);float win=on*smoothstep(.16,.24,f.x)*smoothstep(.84,.76,f.x)*smoothstep(.28,.36,f.y)*smoothstep(.72,.64,f.y);c=mix(c,mix(vec3(1.,.62,.26),vec3(.55,.80,1.),step(.86,h(q+3.)))*(.8+.2*h(q+9.)),win);c=mix(c,haze,clamp((vD-6.)/70.,0.,1.)*.75*(1.-win));gl_FragColor=vec4(enc(c),1.);}", { side: T.DoubleSide }), "ship", o);
        body.name = "tale-stand-ship"; var L = spec[1] / 2;
        [[-1, 0.12, "#7fc4ff"], [-1, -0.12, "#7fc4ff"]].forEach(function (e) { var s = halo(e[2], L * 0.30, 0.75); s.position.set(L * 0.96, 0, e[1] * L); o.add(s); }); var red = halo("#ff4a3a", L * 0.16, 0.9), green = halo("#52ff9a", L * 0.16, 0.9); red.position.set(-L * 0.2, d.y * k * 0.3, L * 0.34); green.position.set(-L * 0.2, d.y * k * 0.3, -L * 0.34); o.add(red, green);
        group.add(o); hulls.push({ o: o, spec: spec, red: red, green: green, i: i });
      });
    }
    fleet.forEach(hull);
    function sail(t) {
      hulls.forEach(function (x) {
        var s = x.spec, X = s[2], Y = s[3] + Math.sin(t * 0.5 + x.i * 2) * 0.10, Z = s[4], turn = s[5]; if (x.i === 2) { var k = (t * 0.018 + 0.36) % 1; X = 34 - 68 * k; Y = 13 + 5 * Math.sin(k * Math.PI); Z = -27 + 5 * k; turn = 0.08; }
        x.o.position.copy(place.bend(X, Y, Z)); x.o.quaternion.copy(place.turn(X, Z)).multiply(q.setFromAxisAngle(up, turn)); x.red.visible = x.green.visible = (t * 0.7 + x.i * 0.4) % 1 < 0.5;
      });
    }

    // ── The models ────────────────────────────────────────────────────────────────────────────────────────────────────────────
    var pose = place.turn(0, 0), foot = place.bend(0, 0.02, 0);
    var girl = new T.Group(); girl.name = "tale-girl"; girl.position.copy(foot); girl.quaternion.copy(pose); group.add(girl);
    var neck = new T.Group(); neck.position.set(NECK[0], NECK[1], NECK[2]); girl.add(neck);
    Promise.resolve(place.load(FILE)).then(function (scene) {
      if (!scene || !group.parent) return; var m = {}; scene.updateMatrixWorld(true); scene.traverse(function (o) { if (o.isMesh) m[o.name] = o; }); if (!m.head || !m.ground) return;
      var map = function (o) { return o.material.map; }, glow = function (o) { return o.material.emissiveMap; };
      Object.keys(m).forEach(function (k) { [map(m[k]), glow(m[k]), m[k].material.normalMap].forEach(function (x) { if (x) { x.encoding = T.LinearEncoding; x.anisotropy = 4; x.needsUpdate = true; } }); });
      paving(map(m.ground), m.ground.material.normalMap, glow(m.ground)); water();
      add(m.body.geometry.clone(), lit(map(m.body), glow(m.body)), "body", girl);
      // The eyes close: over the ball of the eye the skin comes down.
      var hg = m.head.geometry.clone(), hp = hg.attributes.position, eye = new Float32Array(hp.count), EYES = [[-0.06616, 1.04868, 0.10473], [0.02797, 1.05513, 0.11576]], R = 0.0315; for (var i = 0; i < hp.count; i += 1) { EYES.forEach(function (e) { var x = hp.getX(i) - e[0], y = hp.getY(i) - e[1], z = hp.getZ(i) - e[2], d = Math.hypot(x, y, z); if (Math.abs(d - R) < 0.0012 && z > 0) eye[i] = 1; if (Math.abs(d - R) < 0.0012) hp.setXYZ(i, hp.getX(i), hp.getY(i), hp.getZ(i)); }); }
      hg.setAttribute("eye", new T.BufferAttribute(eye, 1)); hg.translate(-NECK[0], -NECK[1], -NECK[2]);
      head = add(hg, shader({ map: { value: map(m.head) }, glow: { value: glow(m.head) }, gold: gold, blink: blink }, "attribute float eye;varying float vE;varying float vY;varying vec2 vUv;varying float vD;void main(){vUv=uv;vE=eye;vY=position.y+position.x*-.07;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform sampler2D map;uniform sampler2D glow;uniform float gold;uniform float blink;varying float vE;varying float vY;varying vec2 vUv;varying float vD;void main(){vec3 c=lin(texture2D(map,vUv).rgb)+lin(texture2D(glow,vUv).rgb)*gold;float edge=mix(.128,.078,blink);if(vE>.98&&vY>edge){vec3 s=vec3(.24,.105,.055)+vec3(.62,.30,.09)*gold;c=mix(vec3(.03,.013,.006),s,smoothstep(edge,edge+.004,vY));}gl_FragColor=vec4(enc(far(c,vD)),1.);}"), "head", neck);
      // The open page breathes in the wind.
      var PAGE = SEE.replace("vec4 p=modelViewMatrix*vec4(position,1.);", "vec3 w=position;float e=abs(uv.x-.5)*2.;w.y+=(sin(time*2.1+uv.x*7.)*.004+sin(time*5.3+uv.y*5.+uv.x*3.)*.0022)*e*(1.-uv.y+.25);w.z+=sin(time*1.7+uv.x*5.)*.003*e;vec4 p=modelViewMatrix*vec4(w,1.);").replace("varying vec2 vUv;", "uniform float time;varying vec2 vUv;");
      ["sheet_in", "sheet_out"].forEach(function (k) { var w = lit(map(m[k]), glow(m[k])); w.vertexShader = PAGE; w.side = T.FrontSide; add(m[k].geometry.clone(), w, k, girl); });
      add(bent(m.kiosk.geometry), lit(map(m.kiosk), null, { side: T.DoubleSide }), "kiosk"); add(bent(m.props.geometry), lit(map(m.props), null, { side: T.DoubleSide }), "props");
      add(bent(m.papers.geometry), shader({ map: { value: map(m.papers) }, light: { value: glow(m.papers) } }, SEE.replace("varying vec2 vUv;", "attribute vec2 uv2;varying vec2 vL;varying vec2 vUv;").replace("vUv=uv;", "vUv=uv;vL=uv2;"), "uniform sampler2D map;uniform sampler2D light;varying vec2 vL;varying vec2 vUv;varying float vD;void main(){vec3 c=lin(texture2D(map,vUv).rgb)*lin(texture2D(light,vL).rgb)*4.;gl_FragColor=vec4(enc(far(c,vD)),1.);}", { side: T.DoubleSide }), "papers");
      add(bent(m.shine.geometry), new T.MeshBasicMaterial({ color: "#ffd594", fog: false }), "lamps");
      var fc = m.far.geometry; add(bent(fc), shader({}, "attribute vec4 color;varying vec4 vC;varying float vD;void main(){vC=color;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}", "varying vec4 vC;varying float vD;void main(){vec3 c=lin(vC.rgb);gl_FragColor=vec4(enc(mix(far(c,vD*1.5),c,vC.a*.8)),1.);}", { side: T.DoubleSide }), "far");
      ticket = add(m.ticket.geometry.clone(), shader({ map: { value: map(m.ticket) } }, SEE, "uniform sampler2D map;uniform float time;varying vec2 vUv;varying float vD;void main(){vec3 c=lin(texture2D(map,vUv).rgb);float s=fract(vUv.x*.7+vUv.y*.35-time*.32);c=c*1.25+vec3(1.,.86,.5)*smoothstep(.10,.0,abs(s-.5))*.55;gl_FragColor=vec4(enc(c),1.);}", { side: T.DoubleSide }), "ticket", girl); ticket.visible = false; ready = true;
    });

    // ── The snow: soft flakes round the eye, blown a little to one side ───────────────────────────────────────────────────────
    var FLAKES = 700, fp = new Float32Array(FLAKES * 3), fs = new Float32Array(FLAKES); for (var f = 0; f < FLAKES; f += 1) { for (var k = 0; k < 3; k += 1) { var c = Math.sin((f * 3 + k) * 127.1 + 311.7) * 43758.5453; fp[f * 3 + k] = c - Math.floor(c); } c = Math.sin(f * 91.7) * 917.3; fs[f] = c - Math.floor(c); }
    var fg = new T.BufferGeometry(); fg.setAttribute("position", new T.BufferAttribute(fp, 3)); fg.setAttribute("kind", new T.BufferAttribute(fs, 1));
    var eyeFlat = { value: new T.Vector3() }, snow = new T.Points(fg, new T.ShaderMaterial({ uniforms: { time: time, eyeAt: eyeFlat, high: { value: 700 } }, transparent: true, depthWrite: false, vertexShader: "attribute float kind;uniform float time;uniform vec3 eyeAt;uniform float high;varying float vA;void main(){vec3 box=vec3(18.,9.,18.);vec3 p=position*box;p.y-=time*(.55+kind*.5);p.x+=time*.22+sin(time*(.6+kind)+kind*40.)*.25;p.z+=sin(time*.5+kind*70.)*.2;p=mod(p-eyeAt,box)-box*.5;vec4 v=modelViewMatrix*vec4(p,1.);float d=length(v.xyz);vA=smoothstep(9.,5.,d)*smoothstep(.25,.8,d)*(.45+.5*kind);gl_PointSize=min(14.,high*(.010+.012*kind)/max(.3,-v.z));gl_Position=projectionMatrix*v;}",
      fragmentShader: "varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.86,.90,1.),vA*smoothstep(1.,.25,r));}" })); snow.frustumCulled = false; snow.userData.own = true; snow.name = "tale-stand-snow"; snow.onBeforeRender = function (r) { snow.material.uniforms.high.value = r.domElement ? r.domElement.height : 700; }; place.group.add(snow);

    // ── Life ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
    var goldTo = 0, look = 0, lookTo = 0, nod = 0, nodTo = 0, nextLook = 2, nextBlink = 1.5, reveal = -1, watch = null;
    function step(dt) {
      time.value += dt; var t = time.value; sail(t);
      gold.value += (goldTo * (0.86 + 0.14 * Math.sin(t * 9.1) * Math.sin(t * 5.3)) - gold.value) * Math.min(1, dt * 4);
      nextBlink -= dt; if (nextBlink < -0.16) nextBlink = 1.6 + 3.2 * Math.abs(Math.sin(t * 7.7)); blink.value = nextBlink < 0 ? Math.sin(Math.min(1, -nextBlink / 0.16) * Math.PI) : 0;
      if (watch) { v.copy(watch).sub(foot).applyQuaternion(q.copy(pose).invert()); lookTo = Math.max(-0.75, Math.min(0.75, Math.atan2(v.x, v.z) + 0.1)); nodTo = -0.16; } else { nextLook -= dt; if (nextLook < 0) { nextLook = 2.4 + 2 * Math.abs(Math.sin(t * 3.1)); lookTo = Math.sin(t * 12.9) * 0.10; nodTo = Math.sin(t * 5.7) * 0.05; } }
      look += (lookTo - look) * Math.min(1, dt * 2.6); nod += (nodTo - nod) * Math.min(1, dt * 2.6); neck.rotation.set(nod + Math.sin(t * 1.3) * 0.008, look, Math.sin(t * 0.7) * 0.012); girl.scale.y = 1 + Math.sin(t * 1.9) * 0.0022;
      if (ticket && reveal >= 0) { reveal += dt; var a = Math.min(1, reveal / 1.5), e = a * a * (3 - 2 * a), out = Math.max(0, reveal - 4.6) / 0.8; ticket.visible = out < 1; ticket.position.set(0.085 - 0.13 * e, 0.852 + 0.13 * e - 0.25 * out, 0.30 + 0.16 * e - 0.10 * out); ticket.rotation.set(-0.9 * (1 - e) + 0.10 * Math.sin(t * 1.6) * e, -0.42 * e + (1 - e) * 0.2 + 0.16 * Math.sin(t * 1.1) * e, 0.05 * Math.sin(t * 1.3) * e); var k = (0.052 + 0.042 * e) * Math.max(0.05, 1 - out); ticket.scale.set(k, k * 0.47, k); if (out >= 1) reveal = -1; }
      if (ray.visible) {
        if (rayTo) { if (!rayBorn) { rayAt.copy(rayTo); rayBorn = true; } rayAt.lerp(rayTo, 1 - Math.exp(-dt * 2.4)); } v.copy(rayAt).sub(place.middle).normalize(); ray.position.copy(rayAt).addScaledVector(v, Math.sin(t * 2.3) * 0.07); aura.material.opacity = 0.42 + 0.16 * Math.sin(t * 6.1); core.scale.setScalar(0.2 + 0.05 * Math.sin(t * 11));
        tail.unshift(tail.pop()); tail[0].at.copy(ray.position);
      }
      tail.forEach(function (x, i) { x.s.visible = ray.visible && rayBorn; x.s.position.copy(x.at); x.s.scale.setScalar(0.12 * (1 - i / TAIL) + 0.015); x.s.material.opacity = 0.5 * (1 - i / TAIL); });
    }
    return {
      group: group, PAGES: PAGES, ready: function () { return ready; }, step: step,
      show: function (on) { group.visible = on; },
      gold: function (x) { goldTo = x; },
      // The girl looks at the one who has come, or back into her paper.
      watch: function (at) { watch = at; if (!at) { lookTo = nodTo = 0; } },
      reveal: function () { reveal = 0; },
      ray: function (at) { rayTo = at; ray.visible = !!at; if (!at) { rayBorn = false; tail.forEach(function (x) { x.at.set(0, 0, 0); x.s.visible = false; }); } },
      view: function (camera) { var e = place.flat(camera.position); snow.position.copy(camera.position); snow.quaternion.copy(place.turn(e.x, e.z)); eyeFlat.value.set(e.x, e.y, e.z); },
      snow: snow
    };
  }
  root.BCMTaleStand = { build: build, PAGES: PAGES, KIOSK: KIOSK, FILE: FILE };
})(typeof window !== "undefined" ? window : globalThis);
