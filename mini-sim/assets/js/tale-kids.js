/* The children who sing in the tale of the golden ticket (owner 28.12.2026: "чтобы дети, вот эти все, кто поёт, чтобы их было видно иногда").
 * Four made-up children, sculpted by tools/tale-sculpt/kids.mjs. A point knows its colour, the shade of its fold and what it is made of; the
 * light of the lamps, the grain of wool and fur, the eyes and the singing mouth are done here. No sound is played here: how wide the mouth
 * is open is given from outside, a voice can lead it later.
 * root.BCMTaleKids: load(THREE, load, light) → Promise of children { name, group, pose, sing, step }; raw(THREE, data) for the workshop. */
(function (root) {
  "use strict";
  var NAMES = ["ryzhik", "zara", "mishka", "dreda"], FILE = "tale/kids.glb";
  var LAMPS = [[[-2.6, 3.0, -3.3], [1.0, 0.52, 0.22], 1.5], [[2.4, 2.6, 3.4], [1.0, 0.70, 0.46], 1.25], [[1.35, 1.7, -0.4], [1.0, 0.55, 0.24], 0.9]];
  var VERTEX = "const float REACH=1.6;attribute vec4 tint;attribute vec4 made_;uniform float open;uniform float wide;uniform float bend;uniform float lean;uniform float rig;uniform float gait;uniform float amp;uniform float low;uniform float gape;uniform float kick;varying vec4 vC;varying vec3 vN;varying vec3 vL;varying vec3 vW;varying vec3 vP;varying float vK;varying float vD;" +
    "void main(){vec3 p=position*REACH;vec4 made=vec4(floor(made_.x*255.+.5),made_.yzw);float shut=1.-open;p.y+=made.y*shut*(.0315+gape);p.z+=made.y*shut*.004;p.y-=made.z*shut*.0035*(1.-made.y);p.x*=1.+made.z*(wide*.30-open*.04);p.x+=lean*made.w*made.w;p.z+=bend*made.w*made.w;" +
    // A step. Two legs: they swing by turns, the arms the other way, the shoulders turn a little. Four legs: each at its own quarter, the back rolls.
    // Left and right go by turns only where there really is a leg: the belly and the tail hang in the middle, and between two halves that went apart one saw through him (BUG-145).
    // low: he creeps, the body sinks between the shoulders. The tail follows late, like a rope.
    // The knees (owner 31.12.2026: "his legs do not bend"): a lifted paw folds back under the elbow, behind the knee goes forward and the heel back; low, all of them stay bent.
    "if(rig>1.5){float leg=smoothstep(.06,.20,abs(p.x))*(1.-smoothstep(1.12,1.28,-p.z)),hind=1.-smoothstep(-.52,-.20,p.z),r=step(0.,p.x)*3.1416+hind*1.6,w=smoothstep(.90,.20,p.y)*leg,a=gait+r,tail=smoothstep(1.02,1.34,-p.z),up=max(0.,cos(a))*amp,knee=smoothstep(.20,.52,p.y)*(1.-smoothstep(.62,.92,p.y))*leg,heel=smoothstep(.08,.30,p.y)*(1.-smoothstep(.34,.58,p.y))*leg,foot=(1.-smoothstep(.10,.36,p.y))*leg,Y=p.y;" +
    "p.z+=sin(a)*amp*.20*w+mix(-1.,1.,hind)*knee*(up*.13+low*.09)-hind*heel*(up*.10+low*.05)-(1.-hind)*foot*up*.09;p.x+=sign(p.x)*low*.045*knee;" +
    "p.y+=up*(.17*foot+.09*knee)+smoothstep(.45,.95,Y)*amp*(sin(gait*2.+p.z*2.4)*.020+sin(gait+hind*1.6)*clamp(p.x*5.,-1.,1.)*.030);p.x+=smoothstep(.4,.95,Y)*sin(gait+p.z*1.8)*amp*.034*(1.-tail)+tail*tail*sin(gait*.5+Y*1.6)*(.05+.07*amp);p.y-=low*smoothstep(.18,.80,Y)*(.20-.07*hind);float paw=kick*(1.-hind)*smoothstep(.10,.22,p.x)*(1.-smoothstep(.45,.95,Y));p.z+=paw*.46;p.y+=paw*.62;p.x-=paw*.14;p.y+=kick*.10*(1.-hind)*smoothstep(.6,.95,Y);}" +
    "else if(rig>.5){float s=clamp(p.x/.06,-1.,1.),w=smoothstep(.56,.16,p.y),arm=smoothstep(.15,.23,abs(p.x))*smoothstep(.96,.62,p.y)*smoothstep(.38,.50,p.y);p.z+=s*sin(gait)*amp*.17*w;p.y+=max(0.,s*cos(gait))*amp*.075*w;p.z-=s*sin(gait)*amp*.12*arm;p.z-=sin(gait)*amp*p.x*.16*smoothstep(.5,.9,p.y);float leg=1.-smoothstep(.20,.56,p.y),bent=smoothstep(.10,.30,p.y)*(1.-smoothstep(.34,.62,p.y));p.z+=low*(.16*bent-.05*leg)+low*.10*smoothstep(.5,1.,p.y);p.y-=low*.30*smoothstep(.14,.56,p.y);float right=smoothstep(.0,.07,p.x)*leg;p.z+=kick*right*(.44-.30*p.y);p.y+=kick*right*(.30-.30*p.y);}" +
    "vC=tint;vK=made.x;vP=position*REACH;vL=normal;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;vec4 e=viewMatrix*w;vD=length(e.xyz);gl_Position=projectionMatrix*e;}";
  var FRAGMENT = "vec3 lin(vec3 c){return c*c;}uniform vec3 lampAt[3];uniform vec3 lampIs[3];uniform vec3 sky;uniform vec3 below;uniform vec3 up;uniform vec3 page;uniform vec3 pageAt;uniform vec3 iris;uniform vec3 skin;uniform vec2 gaze;uniform float blink;uniform vec3 haze;uniform float fog_;uniform float glow;uniform float holo;uniform float slit;uniform float soul;uniform float time;varying vec4 vC;varying vec3 vN;varying vec3 vL;varying vec3 vW;varying vec3 vP;varying float vK;varying float vD;" +
    "float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}" +
    "void main(){int k=int(vK+.5);vec3 a=lin(vC.rgb),N=normalize(vN),V=normalize(cameraPosition-vW);float shade=vC.a,near=1.-smoothstep(2.5,7.,vD),soft=.25,shine=0.,power=20.,through=0.;" +
    "if(k==0){soft=.42;shine=.10;power=18.;through=1.;a*=.96+.08*n3(vP*300.)*near;}else if(k==1){a*=1.+(.30*n3(vP*vec3(420.,420.,420.))-.15)*near;soft=.35;}" +
    "else if(k==2){float r=atan(vP.x,vP.z)*30.;float s=sin(vP.y*430.+cos(r)*1.6);a*=1.+(.26*s*abs(sin(r))+.05)*near;soft=.35;}else if(k==3){a*=.86+.32*n3(vec3(vP.x*260.,vP.y*46.,vP.z*260.));shine=.30;power=26.;}" +
    "else if(k==4){float f=n3(vP*vec3(330.,150.,330.))*.6+n3(vP*620.)*.4;a*=.66+.72*mix(.5,f,.35+.65*near);soft=.5;}else if(k==5){shine=.34;power=34.;}else if(k==8){soft=.5;shine=.22;power=30.;}else if(k==9){shine=.5;power=40.;}" +
    // The ball of the eye: the iris looks where it is told, the lid comes down over it.
    "if(k==7){vec3 q=normalize(vL),g=normalize(vec3(gaze,1.));vec3 sl=mix(vec3(1.),vec3(1.9,.62,1.),slit);float t=acos(clamp(dot(q,g),-1.,1.)),tp=mix(t,length((q-g)*sl)*1.05,slit),spoke=.82+.36*n3(vec3(atan(q.x-g.x,q.y-g.y)*7.,t*9.,1.));vec3 w=vec3(.86,.85,.84);vec3 c=mix(iris*iris*(1.5-1.1*smoothstep(.20,.62,t))*2.4*spoke,vec3(.012),smoothstep(.55,.63,t));c=mix(vec3(.004),c,smoothstep(.27,.31,tp));c+=slit*vec3(.95,.30,.04)*exp(-abs(tp-.36)*16.)*.5;w=mix(w,vec3(.085,.040,.022),slit);a=mix(c,w,smoothstep(.62,.68,t));a*=.46+.54*smoothstep(.62,.18,q.y);shade=1.;soft=.5;shine=.0;" +
    "float lid=mix(.95,-.62,blink)+slit*.42*q.x*sign(vP.x),bag=slit*(-.52-.10*q.x*sign(vP.x))-(1.-slit)*2.;if(q.y>lid||q.y<bag){if(q.y<bag)lid=2.*q.y-bag;a=lin(skin)*.86*smoothstep(lid,lid+.05,q.y)+vec3(.012,.007,.005)*(1.-smoothstep(lid,lid+.05,q.y));}else{vec3 s=normalize(vec3(-.30,.42,.86));a+=vec3(1.7)*smoothstep(.972,.985,dot(q,s))+vec3(.5)*smoothstep(.988,.995,dot(q,normalize(vec3(.34,-.22,.90))));}}" +
    "if(k==6){gl_FragColor=vec4(sqrt(clamp(vC.rgb*vC.rgb*(1.1+glow),0.,1.)),1.);return;}" +
    "float ao=mix(.10,1.,shade*shade*(3.-2.*shade)),h=.5+.5*dot(N,up);vec3 c=a*mix(below,sky,h)*ao,sp=vec3(0.);" +
    "for(int i=0;i<3;i++){vec3 L=lampAt[i]-vW;float d2=dot(L,L);L*=inversesqrt(d2);float w=dot(N,L),d=clamp((w+soft)/(1.+soft),0.,1.);d*=d;vec3 e=lampIs[i]*(3.2/(1.+d2*.34));vec3 warm=mix(vec3(1.),vec3(1.25,.72,.55),through*(1.-smoothstep(.05,.55,d))*.7);c+=a*e*d*warm*mix(ao,1.,.25);float s=pow(max(0.,dot(N,normalize(L+V))),power);sp+=e*s*shine*ao;}" +
    "{vec3 L=pageAt-vW;float d2=dot(L,L);L*=inversesqrt(d2);float d=clamp((dot(N,L)+.35)/1.35,0.,1.);c+=a*page*d*d*(1./(1.+d2*1.6))*ao;}" +
    "float rim=pow(1.-max(0.,dot(N,V)),3.);c+=(a*.6+.04)*sky*rim*(k==4?3.2:1.5)*ao;c+=sp*.35;if(k==7)c+=a*soul;if(holo>.001){float l=dot(c,vec3(.35,.5,.15)),line=.70+.30*step(.45,fract(vP.y*70.-time*1.7));vec3 b=(vec3(.10,.46,.85)*(.25+l*2.6)+vec3(.35,.9,1.2)*pow(1.-max(0.,dot(N,V)),2.5)*.55)*line;c=mix(c,b,holo);}c=mix(c,haze,clamp((vD-4.)/56.,0.,1.)*.86*fog_);gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);}";
  function lights(T) {
    return { lampAt: { value: LAMPS.map(function (l) { return new T.Vector3(l[0][0], l[0][1], l[0][2]); }) }, lampIs: { value: LAMPS.map(function (l) { return new T.Vector3(l[1][0], l[1][1], l[1][2]).multiplyScalar(l[2]); }) }, sky: { value: new T.Vector3(0.20, 0.26, 0.42) }, below: { value: new T.Vector3(0.13, 0.085, 0.07) }, up: { value: new T.Vector3(0, 1, 0) }, page: { value: new T.Vector3(0, 0, 0) }, pageAt: { value: new T.Vector3(0, 1, 1) }, haze: { value: new T.Vector3(0.051, 0.074, 0.137) }, fog_: { value: 1 }, time: { value: 0 } };
  }
  function child(T, spec, head, body, light) {
    var own = { open: { value: 0 }, wide: { value: 0 }, bend: { value: 0 }, lean: { value: 0 }, gaze: { value: new T.Vector2() }, blink: { value: 0 }, gait: { value: 0 }, amp: { value: 0 }, low: { value: 0 }, gape: { value: 0 }, kick: { value: 0 }, rig: { value: 0 }, glow: { value: 0 }, slit: { value: spec.rig === 2 ? 1 : 0 }, soul: { value: 0 }, holo: { value: 0 }, iris: { value: new T.Vector3(spec.iris[0], spec.iris[1], spec.iris[2]) }, skin: { value: new T.Vector3(spec.skin[0], spec.skin[1], spec.skin[2]) } };
    var material = new T.ShaderMaterial({ uniforms: Object.assign({}, own, light), vertexShader: VERTEX, fragmentShader: FRAGMENT }), group = new T.Group(), neck = new T.Group(), legs = new T.ShaderMaterial({ uniforms: Object.assign({}, own, light, { rig: { value: spec.rig || 0 } }), vertexShader: VERTEX, fragmentShader: FRAGMENT }), b = new T.Mesh(body, legs), h = new T.Mesh(head, material);
    group.name = "tale-kid-" + spec.name; b.name = group.name + "-body"; h.name = group.name + "-head"; b.userData.own = h.userData.own = true; neck.add(h); group.add(b, neck); group.scale.setScalar(spec.tall);
    var S = { spec: spec, name: spec.name, group: group, neck: neck, uniforms: own, open: 0, voice: 0, t: spec.phase || 0, tempo: 1, next: 1.5 + (spec.phase || 0), turn: 0, nod: 0, turnTo: 0, nodTo: 0, joy: 1 };
    S.pose = function (p) {
      own.open.value = p.open || 0; own.wide.value = p.wide || 0; own.blink.value = Math.max(p.blink || 0, S.lid || 0); own.lean.value = p.sway || 0; own.bend.value = p.bend || 0; own.gaze.value.set(p.gazeX || 0, p.gazeY || 0);
      neck.position.set(spec.neck[0] + (p.sway || 0) * 1.0, spec.neck[1], spec.neck[2] + (p.bend || 0)); neck.rotation.set(p.nod || 0, p.turn || 0, -(p.sway || 0) * 1.3 + (p.tilt || 0)); group.position.y = S.ground || 0; if (spec.rig === 1) { neck.position.y -= own.low.value * 0.30; neck.position.z += own.low.value * 0.096; } if (spec.rig === 2) { var g = own.gait.value, m = own.amp.value; neck.position.x += Math.sin(g + 0.65) * m * 0.034; neck.position.y += Math.sin(g * 2 + 0.86) * m * 0.020 - own.low.value * 0.20; neck.position.z += own.low.value * 0.05; neck.position.y += own.kick.value * 0.10; }   // the head goes where the shoulders go if (p.hop) group.position.y += p.hop;
    };
    // voice 0…1: how loud it is now. The mouth follows at once, the body swings to the beat, the eyes smile on the high ones.
    S.step = function (dt, voice) {
      S.t += dt; S.voice = voice || 0; S.open += (Math.min(1, S.voice * 1.15) - S.open) * Math.min(1, dt * 16); var beat = S.t * Math.PI * S.tempo, k = S.joy; S.next -= dt; if (S.next < -0.15) S.next = 1.8 + 2.7 * Math.abs(Math.sin(S.t * 5.3));
      S.turn += (S.turnTo - S.turn) * Math.min(1, dt * 2.4); S.nod += (S.nodTo - S.nod) * Math.min(1, dt * 2.4); own.glow.value = 0.5 + 0.5 * Math.sin(beat * 2);
      S.pose({ open: S.open, wide: 0.5 + 0.5 * Math.sin(S.t * 2.3) - S.open * 0.6, blink: S.next < 0 ? Math.sin(Math.min(1, -S.next / 0.15) * Math.PI) : 0.10 * S.open, sway: Math.sin(beat) * 0.030 * k, bend: Math.sin(beat * 2) * 0.006 * k, tilt: Math.sin(beat + 0.7) * 0.05 * k, turn: S.turn + Math.sin(S.t * 0.6) * 0.06, nod: S.nod - S.open * 0.08 + Math.sin(beat * 2) * 0.025 * k, gazeX: S.turnTo * 0.3 - S.turn * 0.2 + Math.sin(S.t * 0.9) * 0.06, gazeY: 0.02, hop: Math.max(0, Math.sin(beat * 2)) * 0.010 * k });
    };
    S.dispose = function () { head.dispose(); body.dispose(); material.dispose(); legs.dispose(); }; S.pose({}); return S;
  }
  var REACH = 1.6;
  // Places in sixteen bits, the rest in eight: one row of 20 bytes for a point.
  function packed(T, bytes, index) {
    var n = bytes.byteLength / 20, o = new T.BufferGeometry(), s16 = new T.InterleavedBuffer(new Int16Array(bytes), 10), s8 = new T.InterleavedBuffer(new Int8Array(bytes), 20), u8 = new T.InterleavedBuffer(new Uint8Array(bytes), 20);
    o.setAttribute("position", new T.InterleavedBufferAttribute(s16, 3, 0, true)); o.setAttribute("normal", new T.InterleavedBufferAttribute(s8, 3, 8, true)); o.setAttribute("tint", new T.InterleavedBufferAttribute(u8, 4, 12, true)); o.setAttribute("made_", new T.InterleavedBufferAttribute(u8, 4, 16, true));
    o.setIndex(new T.BufferAttribute(n < 65536 ? new Uint16Array(index) : index, 1)); o.boundingSphere = new T.Sphere(new T.Vector3(0, 0.4, 0), 1.2); return o;
  }
  function bytesOf(b64) { var s = atob(b64), u = new Uint8Array(s.length); for (var i = 0; i < s.length; i += 1) u[i] = s.charCodeAt(i); return u.buffer; }
  function raw(T, k) { function g(p) { return packed(T, bytesOf(p.v), new Uint32Array(bytesOf(p.i))); } return child(T, k, g(k.head), g(k.body), lights(T)); }
  // How loud the owner's own record is ("0 глава", the voice without music), ten times a second from 0:46.1, where the high voices begin.
  // The mouths go by it already now; when the sound itself is put in, it will fit.
  var SONG = "00cfnphqngfbfd8e811100dfifhemsmidb32111000mpfhldda22113gb91111bh922a8233agmqrvsijfpkqjcb431111twgcimjnnmf42211rqhdedgwqba9421hgc443111hme54ddb731cjduopsldf797e6110015dejsjhzvodc8331101svo4mvpca77525kna4njjjdfd7me55acgfphyvjjgdjsqfdca8442dzznakne88bc8214nq7gjd8ovq875sv5310000ptb21ddeqj5hr8zwmzzzzznzmichhddfh7gnhf74jeab877a76732ctryyzttzzvngda41000dhtdfjddkevk7ehgdab99rnojccohhpuqtvzuqwzzspssibmihni";
  function voiceAt(t) { var x = t * 10, i = Math.floor(x), f = x - i, a = parseInt(SONG.charAt(((i % SONG.length) + SONG.length) % SONG.length), 36) / 35, b = parseInt(SONG.charAt((((i + 1) % SONG.length) + SONG.length) % SONG.length), 36) / 35; return a + (b - a) * f; }
  // Where each stands by the girl (x right, z to the eye), which way it looks, and out of which paper of the stand it comes.
  var PLACES = { dreda: { x: -1.22, z: -0.62, yaw: 0.16, page: 4, at: 1.0, late: 0.10 }, ryzhik: { x: -1.86, z: 0.12, yaw: 0.34, page: 3, at: 2.5, late: 0 }, zara: { x: -0.74, z: 0.20, yaw: 0.14, page: 0, at: 4.0, late: 0.06 }, mishka: { x: 0.80, z: 0.66, yaw: -0.26, page: 1, at: 5.5, late: 0.18 } }, FLY = 2.6;
  function ease(x) { x = x < 0 ? 0 : x > 1 ? 1 : x; return x * x * (3 - 2 * x); }
  /** The choir: the papers of the stand come off as windows of light, grow, and a child steps out of each. kit: { group, bend, turn, load, papers } */
  function choir(T, kit) {
    var light = lights(T), kids = [], S = { t: -1, here: false, ready: false, song: 0, look: null }, v = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), asked = null, scale = new T.Vector3();
    var pane = new T.ShaderMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, uniforms: { time: light.time, on: { value: 1 } }, vertexShader: "varying vec2 vP;void main(){vP=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "uniform float time;uniform float on;varying vec2 vP;void main(){vec2 e=min(vP,1.-vP);float edge=smoothstep(.030,.004,min(e.x,e.y*1.42)),line=.6+.4*step(.45,fract(vP.y*64.-time*2.1)),sweep=smoothstep(.09,.0,abs(vP.y-fract(time*.42)));float a=(.13*line+.75*edge+.30*sweep)*on;gl_FragColor=vec4(mix(vec3(.16,.55,.95),vec3(.75,.97,1.),edge+sweep*.6),a);}" });
    var foot = new T.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, vertexShader: "varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}", fragmentShader: "varying vec2 vP;void main(){float r=length(vP);gl_FragColor=vec4(.01,.012,.03,.62*(1.-smoothstep(.15,1.,r)));}" });
    function load() {
      if (asked) return asked; asked = Promise.resolve(kit.load(FILE)).then(function (scene) {
        if (!scene || !kit.group.parent) return false; var m = {}; scene.traverse(function (o) { if (o.isMesh) m[o.name] = o; });
        NAMES.forEach(function (n, i) {
          var h = m[n + "-head"], b = m[n + "-body"]; if (!h || !b) return; [h.geometry, b.geometry].forEach(function (g) { g.setAttribute("tint", g.attributes._tint); g.setAttribute("made_", g.attributes._made); g.deleteAttribute("_tint"); g.deleteAttribute("_made"); g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.4, 0), 1.6); });
          var u = h.userData && h.userData.tall ? h.userData : (h.parent && h.parent.userData) || {}, k = child(T, { name: n, tall: u.tall || 1, neck: u.neck || [0, 0.955, 0.004], iris: u.iris || [0.3, 0.3, 0.2], skin: u.skin || [0.8, 0.6, 0.5], phase: i * 1.37 }, h.geometry, b.geometry, light), p = PLACES[n];
          var hold = new T.Group(), w = new T.Mesh(new T.PlaneGeometry(0.80, 1.14), pane.clone()); w.material.uniforms.time = light.time; w.position.set(0, 0.70, 0.30); w.userData.own = true; w.renderOrder = 3; w.name = "tale-kid-window"; // Not a shadow, only the dark under the boots, so that nobody hangs over the stones.
          var spot = new T.Mesh(new T.CircleGeometry(0.36, 20), foot); spot.rotation.x = -Math.PI / 2; spot.position.y = 0.045; spot.userData.own = true; spot.name = "tale-kid-spot"; hold.add(k.group, w, spot); hold.visible = false; hold.name = "tale-kid-place-" + n; kit.group.add(hold); kids.push({ k: k, geo: { head: h.geometry, body: b.geometry, spec: k.spec }, hold: hold, pane: w, spot: spot, p: p, tall: u.tall || 1 });
        }); S.ready = kids.length === NAMES.length; if (S.here) stand(); return S.ready;
      }, function () { return false; }); return asked;
    }
    function put(o, x, h, z, yaw, size) { o.hold.position.copy(kit.bend(x, h, z)); o.hold.quaternion.copy(kit.turn(x, z)).multiply(q.setFromAxisAngle(up, yaw)); o.hold.scale.setScalar(size); }
    function stand() { S.here = true; kids.forEach(function (o) { put(o, o.p.x, 0.02, o.p.z, o.p.yaw, 1); o.hold.visible = o.spot.visible = true; o.pane.visible = false; o.k.uniforms.holo.value = 0; }); }
    function step(dt) {
      if (!kids.length || !(S.here || S.t >= 0)) return; light.time.value += dt; var heard = kit.voice ? kit.voice.time() : null; if (kit.voice) kit.voice.step(dt); S.song = heard === null ? S.song + dt : heard; var root_ = kit.group; root_.updateMatrixWorld();
      LAMPS.forEach(function (l, i) { light.lampAt.value[i].copy(kit.bend(l[0][0], l[0][1], l[0][2])).applyMatrix4(root_.matrixWorld); }); light.up.value.set(0, 1, 0).applyQuaternion(kit.turn(0, 0)).transformDirection(root_.matrixWorld); if (S.t >= 0) S.t = Math.max(S.t + dt, S.here || heard === null ? 0 : heard);
      kids.forEach(function (o) {
        var p = o.p, k = S.here ? 1 : Math.max(0, Math.min(1, (S.t - p.at) / FLY)), singing = S.t >= 0 && S.t < 60;
        if (!S.here) {
          o.hold.visible = k > 0; if (k > 0) {
            var from = kit.papers[p.page], a = ease(k / 0.72), grow = 0.20 + 0.80 * Math.pow(a, 1.35), arc = Math.sin(a * Math.PI), born = ease((k - 0.66) / 0.30);
            put(o, from[0] + (p.x - from[0]) * a - arc * 0.35, (from[1] - 0.14) * (1 - a) + 0.02 * a + arc * 0.42, from[2] + (p.z - from[2]) * a + arc * 0.9, p.yaw + (1 - a) * 5.2, grow); o.k.uniforms.holo.value = 1 - born; o.spot.visible = born > 0.5; o.pane.visible = born < 1; o.pane.material.uniforms.on.value = 1 - born; o.pane.scale.set(1 + born * 0.5, 1 + born * 0.35, 1); o.pane.position.y = 0.70 * o.tall;
          }
        } else { o.hold.visible = true; o.pane.visible = false; }
        o.k.joy = singing ? 1 : 0.35; o.k.turnTo = S.look ? Math.max(-0.5, Math.min(0.5, Math.atan2(S.look.x - p.x, S.look.z - p.z) - p.yaw)) : 0; o.k.step(dt, singing ? Math.max(0, voiceAt(S.song - p.late) * (0.85 + 0.25 * Math.sin(S.song * 0.7 + p.late * 40)) - 0.06) : 0);
      });
      if (!S.here && S.t > PLACES.mishka.at + FLY + 0.05) stand();
    }
    return { load: load, step: step, state: S, kids: kids, voice: kit.voice || null, start: function () { if (!S.ready) return false; if (!S.here) kids.forEach(function (o) { o.hold.visible = false; }); S.here = false; S.t = 0; S.song = 0; if (kit.voice) kit.voice.start(kit.volume ? kit.volume() : undefined); return true; }, hush: function () { if (kit.voice) kit.voice.stop(); if (S.t >= 0 && S.t < 60) { S.t = 99; stand(); } }, present: function (on) { S.here = !!on; if (!on) { S.t = -1; kids.forEach(function (o) { o.hold.visible = false; }); } else { S.t = 99; stand(); } }, look: function (at) { S.look = at; } };
  }
  root.BCMTaleKids = { raw: raw, choir: choir, voiceAt: voiceAt, PLACES: PLACES, SONG: SONG, packed: packed, child: child, lights: lights, NAMES: NAMES, FILE: FILE, LAMPS: LAMPS };
})(typeof window !== "undefined" ? window : globalThis);
