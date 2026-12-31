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
  // The pages shine blue on her, the ticket gold.
  var SRGB = "const vec3 FILM=vec3(.16,.62,2.1);vec3 lin(vec3 c){return c*c;}vec3 enc(vec3 c){return sqrt(clamp(c,0.,1.));}uniform vec3 haze;vec3 far(vec3 c,float d){return mix(c,haze,clamp((d-4.)/56.,0.,1.)*.86);}";
  // One of the hanging newspapers for the ray to sit on, round the stand; the counter side is left out.
  var PAGES = [[2.35, 1.55, -0.35], [2.62, 1.55, -1.42], [1.72, 1.55, -2.28], [0.62, 1.55, -2.05], [0.12, 1.55, -1.12]];

  function build(T, place) {
    var group = new T.Group(); group.name = "tale-stand"; place.group.add(group);
    var gold = { value: 0 }, time = { value: 0 }, blink = { value: 0 }, film = { value: 0.34 }, haze = { value: new T.Vector3(HAZE[0], HAZE[1], HAZE[2]) }, ready = false, parts = {}, head = null, paper = null;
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
    function lit(map, glow, more) { return shader({ map: { value: map }, glow: { value: glow || null }, gold: gold, film: film }, SEE, "uniform sampler2D map;uniform sampler2D glow;uniform float gold;uniform float film;varying vec2 vUv;varying float vD;void main(){vec3 c=lin(texture2D(map,vUv).rgb);" + (glow ? "c+=lin(texture2D(glow,vUv).rgb)*(gold+film*FILM);" : "") + "gl_FragColor=vec4(enc(far(c,vD)),1.);}", more); }
    function add(geometry, material, name, to) { var m = new T.Mesh(geometry, material); m.name = "tale-stand-" + name; m.userData.own = true; (to || group).add(m); return m; }

    // ── A soft round light, for the lamps, the window and the ray ──────────────────────────────────────────────────────────────
    var soft = (function () {
      var d = root.document, c = d && d.createElement ? d.createElement("canvas") : null, g; if (!c) return null; c.width = c.height = 128; g = c.getContext && c.getContext("2d"); if (!g || !g.createRadialGradient) return null;
      var r = g.createRadialGradient(64, 64, 0, 64, 64, 64); [[0, 1], [0.08, 0.72], [0.25, 0.26], [0.55, 0.06], [1, 0]].forEach(function (s) { r.addColorStop(s[0], "rgba(255,255,255," + s[1] + ")"); }); g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new T.CanvasTexture(c);
    })();
    function halo(color, size, opacity) { var s = new T.Sprite(new T.SpriteMaterial({ map: soft, color: color, transparent: true, opacity: opacity, depthWrite: false, blending: T.AdditiveBlending, fog: false })); s.scale.setScalar(size); s.userData.own = true; s.name = "tale-halo"; return s; }
    LIGHTS.forEach(function (l) { var h = halo("#ff9a48", 2.5 * l[3], 0.5); h.position.copy(place.bend(l[0], l[1], l[2])); group.add(h); h = halo("#ffd9a0", 0.95 * l[3], 0.9); h.position.copy(place.bend(l[0], l[1], l[2])); group.add(h); });
    var window_ = halo("#ff8a3a", 3.8, 0.22); window_.position.copy(place.bend(0.75, 1.55, -0.1)); group.add(window_);

    // ── The ray: a warm spark that shows the way and hides in newspapers. No signs, no arrows ─────────────────────────────────
    var ray = new T.Group(), core = halo("#fff1c4", 0.22, 1), aura = halo("#ffb545", 1.1, 0.55); ray.add(aura, core); ray.name = "tale-ray"; ray.visible = false; place.group.add(ray);
    var tail = [], TAIL = 14; for (var i = 0; i < TAIL; i += 1) { var t0 = halo("#ffc766", 0.13 * (1 - i / TAIL) + 0.02, 0.6 * (1 - i / TAIL)); t0.visible = false; place.group.add(t0); tail.push({ s: t0, at: new T.Vector3() }); }
    var rayTo = null, rayAt = new T.Vector3(), rayBorn = false;

    // ── The water behind the quay: the lamps lie on it in long broken streaks ─────────────────────────────────────────────────
    function ripples() {
      var n = 64, d = new Uint8Array(n * n * 4), h = function (x, y) { var a = x / n * Math.PI * 2, b = y / n * Math.PI * 2; return Math.sin(a * 3 + Math.sin(b * 2) * 1.3) + 0.7 * Math.sin(b * 5 + Math.sin(a * 4) * 1.1) + 0.5 * Math.sin(a * 7 - b * 6 + Math.sin(a * 2) * 2) + 0.35 * Math.sin(a * 11 + b * 9); };
      for (var y = 0; y < n; y += 1) for (var x = 0; x < n; x += 1) { var i = (y * n + x) * 4; d[i] = 128 + (h(x - 1, y) - h(x + 1, y)) * 52; d[i + 1] = 128 + (h(x, y - 1) - h(x, y + 1)) * 52; d[i + 2] = 255; d[i + 3] = 255; }
      var t = new T.DataTexture(d, n, n, T.RGBAFormat); t.wrapS = t.wrapT = T.RepeatWrapping; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
    }
    function water() {
      var g = new T.PlaneGeometry(76, 34, 38, 24), p = g.attributes.position, flat = new Float32Array(p.count * 2), i; for (i = 0; i < p.count; i += 1) { var x = p.getX(i), z = p.getY(i) - 17 - 4.62; flat[i * 2] = x; flat[i * 2 + 1] = z; v.copy(place.bend(x, 0.075, z)); p.setXYZ(i, v.x, v.y, v.z); } g.setAttribute("flat2", new T.BufferAttribute(flat, 2)); g.computeBoundingSphere();
      var eye = { value: new T.Vector3() }, m = add(g, shader({ eye: eye, waves: { value: ripples() } }, "attribute vec2 flat2;varying vec2 vP;varying float vD;void main(){vP=flat2;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform vec3 eye;uniform sampler2D waves;uniform float time;varying vec2 vP;varying float vD;float lamp(vec3 L,vec3 P,vec3 R,float k){L-=P;float d2=dot(L,L),a=max(0.,dot(R,L)*inversesqrt(d2));a*=a;a*=a;a*=a;a*=a;a*=a;a*=a;return a*k*(1.6/(1.+d2*.004));}" +
        // Only from the shore: out of space the flat night water lay on the planet as a hole in half of it (owner 30.12.2026: "like a Death Star, what has become of the planet?").
        "void main(){if(vD>125.)discard;vec2 n=texture2D(waves,vP*vec2(.11,.23)+vec2(time*.012,time*.021)).rg+texture2D(waves,vP*vec2(.29,.53)-vec2(time*.017,-time*.013)).rg-1.;vec3 N=vec3(n.x*.34,1.,n.y*.55),P=vec3(vP.x,0.,vP.y),V=normalize(P-eye),R=reflect(V,normalize(N));R.y=abs(R.y);vec3 c=mix(vec3(.004,.007,.016),vec3(.022,.034,.066),R.y);" +
        "float w=lamp(vec3(-2.6,3.,-3.3),P,R,1.)+lamp(vec3(5.2,3.,-3.2),P,R,.8)+lamp(vec3(-8.6,1.6,-10.6),P,R,.9);c+=vec3(1.,.50,.17)*w+vec3(.10,.55,1.)*lamp(vec3(-1.,9.,-24.),P,R,1.1);gl_FragColor=vec4(enc(far(c,vD)),1.);}", { side: T.DoubleSide }), "water");
      m.onBeforeRender = function (r, s, camera) { var e = place.flat(camera.position); eye.value.set(e.x, e.y, e.z); };
      return m;
    }
    // ── The paving of the whole harbour: two metres of stones laid over and over, and the light that falls on them ─────────────
    function paving(tile, normal, light) {
      [tile, normal].forEach(function (x) { x.wrapS = x.wrapT = T.RepeatWrapping; x.anisotropy = 8; x.needsUpdate = true; }); light.wrapS = light.wrapT = T.ClampToEdgeWrapping; light.needsUpdate = true;
      // The stones end in a straight line at the kerb: what was laid beyond it is drawn back to it.
      var g = new T.RingGeometry(0.01, 56, 72, 44), p = g.attributes.position, beyond = new Uint8Array(p.count), flat = new Float32Array(p.count * 2), i; for (i = 0; i < p.count; i += 1) { var x = p.getX(i), z = p.getY(i), far = Math.hypot(x, z); beyond[i] = z < -4.7 ? 1 : 0; z = Math.max(z, -4.7); flat[i * 2] = x; flat[i * 2 + 1] = z; v.copy(place.bend(x, far > 55.5 ? -0.8 : 0.045, z)); p.setXYZ(i, v.x, v.y, v.z); }
      // The ring looks up only after its corners have been turned over.
      var I = g.index.array, kept = []; for (i = 0; i < I.length; i += 3) { if (beyond[I[i]] && beyond[I[i + 1]] && beyond[I[i + 2]]) continue; kept.push(I[i + 1], I[i], I[i + 2]); } g.setIndex(kept); g.setAttribute("flat2", new T.BufferAttribute(flat, 2)); g.computeBoundingSphere();
      var glowAt = new Float32Array(p.count * 4), wave = function (x, y) { return 0.5 + 0.25 * Math.sin(x * 0.61 + Math.sin(y * 0.43) * 1.7) + 0.25 * Math.sin(y * 0.52 + Math.sin(x * 0.37 + 2) * 2.1); };
      for (i = 0; i < p.count; i += 1) { var X = flat[i * 2], Z = flat[i * 2 + 1], E = [0.038, 0.052, 0.092], u = (X + 7) / 14, w = (-Z + 5.5) / 9.9; LIGHTS.forEach(function (l, k) { if (k === 3) return; var d2 = (l[0] - X) * (l[0] - X) + l[1] * l[1] + (l[2] - Z) * (l[2] - Z), e = l[3] * 1.15 * (l[1] / Math.sqrt(d2)) / (1 + d2 * 0.42); E[0] += e; E[1] += e * 0.48; E[2] += e * 0.17; }); glowAt[i * 4] = E[0]; glowAt[i * 4 + 1] = E[1]; glowAt[i * 4 + 2] = E[2]; glowAt[i * 4 + 3] = Math.max(0, Math.min(1, (wave(X, Z) - 0.52) * 3.2)) * 0.8; } g.setAttribute("light4", new T.BufferAttribute(glowAt, 4));
      var eye = { value: new T.Vector3() }, m = add(g, shader({ tile: { value: tile }, normal: { value: normal }, light: { value: light }, eye: eye }, "attribute vec2 flat2;attribute vec4 light4;uniform vec3 eye;varying vec2 vP;varying vec4 vL;varying vec3 vH;varying float vD;void main(){vP=flat2;vL=light4;vec3 P=vec3(flat2.x,0.,flat2.y),L=vec3(.55,1.5,.45)-P,V=eye-P;vH=normalize(L)+normalize(V);vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform sampler2D tile;uniform sampler2D normal;uniform sampler2D light;varying vec2 vP;varying vec4 vL;varying vec3 vH;varying float vD;void main(){if(vD>125.)discard;vec2 uv=vP*.5;vec3 s=mix(lin(texture2D(tile,uv).rgb),vec3(.56,.60,.68),vL.a);vec2 u=vec2((vP.x+7.)/14.,(-vP.y+5.5)/9.9),q=min(u,1.-u);float in_=clamp(min(q.x*16.,q.y*14.),0.,1.);vec3 E=vL.rgb;if(in_>0.)E+=max(vec3(0.),lin(texture2D(light,vec2(u.x,1.-u.y)).rgb)-vec3(.038,.052,.092))*in_;" +
        "vec3 c=s*E*2.;if(vD<16.){vec3 N=texture2D(normal,uv).xyz*2.-1.;float k=max(0.,dot(vec3(N.x,N.z,-N.y),normalize(vH)));k*=k;k*=k;k*=k;k*=k;k*=k;c+=vec3(1.,.56,.24)*k*(1.-vL.a)*.75/(1.+dot(vP,vP)*.10)*clamp((16.-vD)*.2,0.,1.);}gl_FragColor=vec4(enc(far(c,vD)),1.);}"), "paving");
      m.onBeforeRender = function (r, s, camera) { var e = place.flat(camera.position); eye.value.set(e.x, e.y, e.z); }; return m;
    }

    // ── Ships of this harbour, not steamers: one lies at the quay, one hangs over the water, one goes by in the sky ───────────
    // [file, length in metres, x, height, z, turn, lamps]. The hulls are the light copies of the fleet, the night and the windows are put on here.
    var screen = root.BCMOpalScreen ? root.BCMOpalScreen.build(T) : null, fleet = [["ships/lod/calico_evac_lod1.glb", 11, -9.2, 1.55, -11.5, 0.42], ["ships/Large/opal_bitboat/opal_bitboat.glb", 24, 5.0, 7.6, -23, 0.24, 0.42], ["ships/lod/pearce_f4_lod1.glb", 5, 0, 15, -26, 1.5]], hulls = [];
    function hull(spec, i) {
      return Promise.resolve(place.load(spec[0])).then(function (scene) {
        if (!scene || !group.parent) return; var P = [], N = [], UV = [], skin = null, m3 = new T.Matrix3(), a = new T.Vector3(); scene.updateMatrixWorld(true);
        scene.traverse(function (o) { if (!o.isMesh) return; var g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry; if (!g.attributes.normal) g.computeVertexNormals(); m3.getNormalMatrix(o.matrixWorld); if (o.material && o.material.emissiveMap) skin = o.material; for (var j = 0; j < g.attributes.position.count; j += 1) { a.fromBufferAttribute(g.attributes.position, j).applyMatrix4(o.matrixWorld); P.push(a.x, a.y, a.z); if (g.attributes.uv) UV.push(g.attributes.uv.getX(j), g.attributes.uv.getY(j)); a.fromBufferAttribute(g.attributes.normal, j).applyMatrix3(m3).normalize(); N.push(a.x, a.y, a.z); } });
        var g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(N, 3)); g.computeBoundingBox(); var b = g.boundingBox, d = b.getSize(new T.Vector3()), k = spec[1] / Math.max(d.x, d.y, d.z); b.getCenter(a); g.translate(-a.x, -a.y, -a.z); g.scale(k, k, k); if (d.z > d.x) g.rotateY(-Math.PI / 2);
        // The Bitboat of Opal wears its own pictures: a hull of light, and the people on its side dance, two steps to the beat.
        var opal = skin && UV.length * 3 === P.length * 2; if (opal) { g.setAttribute("uv", new T.Float32BufferAttribute(UV, 2)); [skin.map, skin.emissiveMap].forEach(function (x) { x.encoding = T.LinearEncoding; x.anisotropy = 4; x.needsUpdate = true; }); }
        var o = new T.Group(), body = add(g, opal ? shader({ map: { value: skin.map }, glow: { value: skin.emissiveMap }, screen: { value: screen ? screen.texture : skin.emissiveMap }, lively: { value: screen ? 1 : 0 } }, "varying vec2 vUv;varying vec3 vN;varying float vF;varying float vD;void main(){vUv=uv;vN=normal;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);vF=pow(1.-abs(dot(normalize(normalMatrix*normal),normalize(p.xyz))),3.);gl_Position=projectionMatrix*p;}",
          "uniform sampler2D map;uniform sampler2D glow;uniform sampler2D screen;uniform float lively;uniform float time;varying vec2 vUv;varying vec3 vN;varying float vF;varying float vD;void main(){vec3 n=normalize(vN);vec2 uv=vUv;if(lively<.5&&uv.y>.194&&uv.y<.386&&fract(time*1.05)>.5)uv.y+=.1953;vec3 b=lin(texture2D(map,uv).rgb),e=lin(texture2D(glow,uv).rgb);" +
          // The blue fore part under the wing is a screen of points (opal-screen.js); it reads the right way round on both sides.
          "vec2 s=vec2((vUv.x-.034)/.352,1.-(vUv.y-.2470)/.1115);float on=lively*step(.194,vUv.y)*step(vUv.y,.386);if(n.z<0.)s.x=1.-s.x;float in_=on*smoothstep(-.01,.03,s.x)*smoothstep(1.01,.97,s.x)*smoothstep(-.02,.03,s.y)*smoothstep(1.02,.97,s.y);vec2 cell=fract(s*vec2(96.,28.))-.5;float point=mix(smoothstep(.52,.34,max(abs(cell.x),abs(cell.y))),.8,smoothstep(30.,55.,vD));vec3 light=lin(texture2D(screen,clamp(s,.001,.999)).rgb)*point*1.5;e=mix(e*mix(1.,.0,on*step(vUv.x,.40)),light,in_);float f=vF;" +
          "vec3 c=b*(vec3(.13,.18,.30)*(1.1+1.3*max(0.,n.y))+vec3(.95,.52,.24)*.30*max(0.,-n.y*.55+abs(n.z)*.35))+vec3(.10,.22,.42)*f*.55;float wave=.72+.28*sin(uv.x*38.-time*2.6);c+=e*mix(1.5*wave+.35,1.25,in_);c=mix(c,haze,clamp((vD-10.)/90.,0.,1.)*.45);gl_FragColor=vec4(enc(c),1.);}", {}) : shader({ seed: { value: i * 7.3 }, tall: { value: d.y * k } }, "varying vec3 vP;varying vec3 vN;varying float vD;void main(){vP=position;vN=normal;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
          "uniform float seed;uniform float tall;uniform float time;varying vec3 vP;varying vec3 vN;varying float vD;float h(vec2 p){return fract(sin(dot(p+seed,vec2(41.3,289.1)))*43758.5);}void main(){vec3 n=normalize(vN);float plate=.75+.5*h(floor(vP.xz*vec2(2.2,3.1))+floor(vP.y*4.));vec3 c=vec3(.11,.125,.15)*plate*(vec3(.16,.22,.36)*(1.+1.6*max(0.,n.y))+vec3(1.,.52,.22)*.42*max(0.,n.z*.8-n.y*.35));" +
          "vec2 w=vec2(vP.x*3.4,vP.y*7./max(.6,tall)*1.2);vec2 f=fract(w),q=floor(w);float on=step(.62,h(q))*step(abs(n.y),.55)*step(abs(vP.y),tall*.30);float win=on*smoothstep(.16,.24,f.x)*smoothstep(.84,.76,f.x)*smoothstep(.28,.36,f.y)*smoothstep(.72,.64,f.y);c=mix(c,mix(vec3(1.,.62,.26),vec3(.55,.80,1.),step(.86,h(q+3.)))*(.8+.2*h(q+9.)),win);c=mix(c,haze,clamp((vD-6.)/70.,0.,1.)*.75*(1.-win));gl_FragColor=vec4(enc(c),1.);}", {}), "ship", o);
        body.name = "tale-stand-ship"; var L = spec[1] / 2;
        [[-1, 0.12, "#7fc4ff"], [-1, -0.12, "#7fc4ff"]].forEach(function (e) { var s = halo(e[2], L * 0.30, 0.75); s.position.set(L * 0.96, 0, e[1] * L); o.add(s); }); var red = halo("#ff4a3a", L * 0.16, 0.9), green = halo("#52ff9a", L * 0.16, 0.9); red.position.set(-L * 0.2, d.y * k * 0.3, L * 0.34); green.position.set(-L * 0.2, d.y * k * 0.3, -L * 0.34); o.add(red, green);
        group.add(o); hulls.push({ o: o, spec: spec, red: red, green: green, i: i });
      });
    }
    fleet.forEach(hull);
    function sail(t) {
      hulls.forEach(function (x) {
        var s = x.spec, X = s[2], Y = s[3] + Math.sin(t * 0.5 + x.i * 2) * 0.10, Z = s[4], turn = s[5]; if (x.i === 2) { var k = (t * 0.018 + 0.36) % 1; X = 34 - 68 * k; Y = 13 + 5 * Math.sin(k * Math.PI); Z = -27 + 5 * k; turn = 0.08; }
        x.o.position.copy(place.bend(X, Y, Z)); x.o.quaternion.copy(place.turn(X, Z)).multiply(q.setFromAxisAngle(up, turn)); if (s[6]) x.o.quaternion.multiply(q.setFromAxisAngle(v.set(1, 0, 0), s[6])); x.red.visible = x.green.visible = (t * 0.7 + x.i * 0.4) % 1 < 0.5;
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
      // The forearms follow the hands: from the elbow, where nothing moves, to the mitten, which goes the whole way.
      var bg = m.body.geometry.clone(), bp = bg.attributes.position, arm = new Float32Array(bp.count * 2), band = function (x, from, to) { x = Math.max(0, Math.min(1, (x - from) / (to - from))); return x * x * (3 - 2 * x); }; for (var n = 0; n < bp.count; n += 1) { var side = bp.getX(n) < 0 ? 0 : 1; arm[n * 2 + side] = band(bp.getZ(n), 0.075, 0.19) * band(Math.abs(bp.getX(n)), 0.105, 0.135) * band(bp.getY(n), 0.665, 0.70) * band(-bp.getY(n), -0.92, -0.88); }
      bg.setAttribute("arm", new T.BufferAttribute(arm, 2)); var cloth = lit(map(m.body), glow(m.body)), hands = [{ value: new T.Vector3() }, { value: new T.Vector3() }]; cloth.uniforms.handA = hands[0]; cloth.uniforms.handB = hands[1]; cloth.vertexShader = SEE.replace("void main(){", "attribute vec2 arm;uniform vec3 handA;uniform vec3 handB;void main(){").replace("vec4(position,1.)", "vec4(position+handA*arm.x+handB*arm.y,1.)");
      add(bg, cloth, "body", girl);
      // The eyes close: over the ball of the eye the skin comes down.
      var hg = m.head.geometry.clone(), hp = hg.attributes.position, eye = new Float32Array(hp.count), EYES = [[-0.06616, 1.04868, 0.10473], [0.02797, 1.05513, 0.11576]], R = 0.0315; for (var i = 0; i < hp.count; i += 1) { EYES.forEach(function (e) { var x = hp.getX(i) - e[0], y = hp.getY(i) - e[1], z = hp.getZ(i) - e[2], d = Math.hypot(x, y, z); if (Math.abs(d - R) < 0.0012 && z > 0) eye[i] = 1; if (Math.abs(d - R) < 0.0012) hp.setXYZ(i, hp.getX(i), hp.getY(i), hp.getZ(i)); }); }
      hg.setAttribute("eye", new T.BufferAttribute(eye, 1)); hg.translate(-NECK[0], -NECK[1], -NECK[2]);
      head = add(hg, shader({ map: { value: map(m.head) }, glow: { value: glow(m.head) }, gold: gold, film: film, blink: blink }, "attribute float eye;varying float vE;varying float vY;varying vec2 vUv;varying float vD;void main(){vUv=uv;vE=eye;vY=position.y+position.x*-.07;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}",
        "uniform sampler2D map;uniform sampler2D glow;uniform float gold;uniform float film;uniform float blink;varying float vE;varying float vY;varying vec2 vUv;varying float vD;void main(){vec3 g=lin(texture2D(glow,vUv,3.4).rgb),c=lin(texture2D(map,vUv).rgb);c+=g*film*FILM+dot(g,vec3(.4,.45,.15))*vec3(1.,.70,.34)*gold;float edge=mix(.128,.078,blink);if(vE>.98&&vY>edge){vec3 s=vec3(.24,.105,.055)+vec3(.62,.30,.09)*gold;c=mix(vec3(.03,.013,.006),s,smoothstep(edge,edge+.004,vY));}gl_FragColor=vec4(enc(far(c,vD)),1.);}"), "head", neck);
      paper = root.BCMTalePaper.build(T, { girl: girl, sheet: m.sheet_in.geometry, back: m.sheet_out.geometry.clone(), news: [map(m.news1), map(m.news2), map(m.news3)], ticket: map(m.ticket), shader: shader, halo: halo }); hands[0].value = paper.hands[0]; hands[1].value = paper.hands[1]; paper.gone(gone);
      add(bent(m.kiosk.geometry), lit(map(m.kiosk), null, { side: T.DoubleSide }), "kiosk"); add(bent(m.props.geometry), lit(map(m.props), null, { side: T.DoubleSide }), "props");
      add(bent(m.papers.geometry), shader({ map: { value: map(m.papers) }, light: { value: glow(m.papers) } }, SEE.replace("varying vec2 vUv;", "attribute vec2 uv2;varying vec2 vL;varying vec2 vUv;").replace("vUv=uv;", "vUv=uv;vL=uv2;"), "uniform sampler2D map;uniform sampler2D light;varying vec2 vL;varying vec2 vUv;varying float vD;void main(){vec3 b=lin(texture2D(map,vUv).rgb);vec3 c=vUv.y<.505?b*(.85+lin(texture2D(light,vL).rgb)*.5):b*lin(texture2D(light,vL).rgb)*4.;gl_FragColor=vec4(enc(far(c,vD)),1.);}", { side: T.DoubleSide }), "papers");
      add(bent(m.shine.geometry), new T.MeshBasicMaterial({ color: "#ffd594", fog: false }), "lamps");
      var fc = m.far.geometry; add(bent(fc), shader({}, "attribute vec4 color;varying vec4 vC;varying float vD;void main(){vC=color;vec4 p=modelViewMatrix*vec4(position,1.);vD=length(p.xyz);gl_Position=projectionMatrix*p;}", "varying vec4 vC;varying float vD;void main(){vec3 c=lin(vC.rgb);gl_FragColor=vec4(enc(mix(far(c,vD*1.5),c,vC.a*.8)),1.);}", { side: T.DoubleSide }), "far");
      ready = true;
    });

    // ── The snow: soft flakes round the eye, blown a little to one side ───────────────────────────────────────────────────────
    var FLAKES = 380, fp = new Float32Array(FLAKES * 3), fs = new Float32Array(FLAKES); for (var f = 0; f < FLAKES; f += 1) { for (var k = 0; k < 3; k += 1) { var c = Math.sin((f * 3 + k) * 127.1 + 311.7) * 43758.5453; fp[f * 3 + k] = c - Math.floor(c); } c = Math.sin(f * 91.7) * 917.3; fs[f] = c - Math.floor(c); }
    var fg = new T.BufferGeometry(); fg.setAttribute("position", new T.BufferAttribute(fp, 3)); fg.setAttribute("kind", new T.BufferAttribute(fs, 1));
    var eyeFlat = { value: new T.Vector3() }, snow = new T.Points(fg, new T.ShaderMaterial({ uniforms: { time: time, eyeAt: eyeFlat, high: { value: 700 } }, transparent: true, depthWrite: false, vertexShader: "attribute float kind;uniform float time;uniform vec3 eyeAt;uniform float high;varying float vA;void main(){vec3 box=vec3(18.,9.,18.);vec3 p=position*box;p.y-=time*(.55+kind*.5);p.x+=time*.22+sin(time*(.6+kind)+kind*40.)*.25;p.z+=sin(time*.5+kind*70.)*.2;p=mod(p-eyeAt,box)-box*.5;vec4 v=modelViewMatrix*vec4(p,1.);float d=length(v.xyz);vA=smoothstep(9.,5.,d)*smoothstep(.25,.8,d)*(.45+.5*kind);gl_PointSize=min(14.,high*(.010+.012*kind)/max(.3,-v.z));gl_Position=projectionMatrix*v;}",
      fragmentShader: "varying float vA;void main(){float r=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(vec3(.86,.90,1.),vA*smoothstep(1.,.25,r));}" })); snow.frustumCulled = false; snow.userData.own = true; snow.name = "tale-stand-snow"; snow.onBeforeRender = function (r) { snow.material.uniforms.high.value = r.domElement ? r.domElement.height : 700; }; place.group.add(snow);

    // The children who sing come out of the papers of this stand (tale-kids.js).
    var choir = root.BCMTaleKids ? root.BCMTaleKids.choir(T, { group: group, bend: place.bend, turn: place.turn, load: place.load, papers: PAGES, voice: root.BCMTaleVoice ? root.BCMTaleVoice.build((root.BCMMiniSimConfig || {}).taleVoiceUrl || "") : null }) : null;

    var said = root.BCMTaleVoice && root.BCMTaleVoice.teller ? root.BCMTaleVoice.teller((root.BCMMiniSimConfig || {}).taleTellerUrl || "", root.BCMTaleVoice.ZERO.lines, root.BCMTaleVoice.ZERO.from) : null;

    // ── Life ──────────────────────────────────────────────────────────────────────────────────────────────────────────────────
    var goldTo = 0, look = 0, lookTo = 0, nod = 0, nodTo = 0, nextLook = 2, nextBlink = 1.5, watch = null, gone = false;
    function step(dt) {
      time.value += dt; var t = time.value; sail(t); if (choir) choir.step(dt); if (said) said.step(dt); var sung = !!choir && choir.state.t >= 0 && choir.state.t < 60; if (screen) screen.step(dt);
      if (paper) paper.step(dt); var warm = Math.max(goldTo * (paper && paper.state.act >= 0 ? 0 : 1), paper ? paper.gold() : 0); film.value += ((warm > 0.3 ? 0.05 : sung ? 0.12 : 0.34) * (0.94 + 0.06 * Math.sin(t * 3.7)) - film.value) * Math.min(1, dt * 4);
      gold.value += (warm * (0.86 + 0.14 * Math.sin(t * 9.1) * Math.sin(t * 5.3)) - gold.value) * Math.min(1, dt * 4);
      nextBlink -= dt; if (nextBlink < -0.16) nextBlink = 1.6 + 3.2 * Math.abs(Math.sin(t * 7.7)); blink.value = nextBlink < 0 ? Math.sin(Math.min(1, -nextBlink / 0.16) * Math.PI) : 0;
      if (sung) { lookTo = -0.42 + 0.16 * Math.sin(t * 0.8); nodTo = -0.06 + 0.05 * Math.sin(t * Math.PI * 2); } else if (paper && paper.gaze.on && (!watch || paper.state.act >= 0 || paper.state.show >= 0)) { lookTo = paper.gaze.turn; nodTo = paper.gaze.nod; } else if (watch) { v.copy(watch).sub(foot).applyQuaternion(q.copy(pose).invert()); lookTo = Math.max(-0.75, Math.min(0.75, Math.atan2(v.x, v.z) + 0.1)); nodTo = -0.16; } else { nextLook -= dt; if (nextLook < 0) { nextLook = 2.4 + 2 * Math.abs(Math.sin(t * 3.1)); lookTo = Math.sin(t * 12.9) * 0.10; nodTo = Math.sin(t * 5.7) * 0.05; } }
      look += (lookTo - look) * Math.min(1, dt * 2.6); nod += (nodTo - nod) * Math.min(1, dt * 2.6); neck.rotation.set(nod + Math.sin(t * 1.3) * 0.008, look, Math.sin(t * 0.7) * 0.012); girl.scale.y = 1 + Math.sin(t * 1.9) * 0.0022;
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
      // The leaf is turned to and fro and the ticket torn out of it; say(name) tells when: contest, ticket, tear, mine, kept.
      tear: function (say) { if (paper) paper.tear(say); return !!paper; }, paper: function () { return paper; },
      choir: choir, teller: said,
      // From the platform on the one who is led is the girl herself; two of her would be one too many.
      away: function (on) { girl.visible = !on; },
      gone: function (on) { gone = on; if (paper) paper.gone(on); },
      // The Bitboat over the water looks on and shows what it feels.
      mood: function (name) { if (screen) screen.mood(name); }, screen: screen,
      ray: function (at) { rayTo = at; ray.visible = !!at; if (!at) { rayBorn = false; tail.forEach(function (x) { x.at.set(0, 0, 0); x.s.visible = false; }); } },
      view: function (camera) { var e = place.flat(camera.position); snow.position.copy(camera.position); snow.quaternion.copy(place.turn(e.x, e.z)); eyeFlat.value.set(e.x, e.y, e.z); },
      snow: snow
    };
  }
  root.BCMTaleStand = { build: build, PAGES: PAGES, KIOSK: KIOSK, FILE: FILE };
})(typeof window !== "undefined" ? window : globalThis);
