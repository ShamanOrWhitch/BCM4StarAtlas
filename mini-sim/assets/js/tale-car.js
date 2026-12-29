/* The carriage of the tale (the owner, 29.12.2026: "делай дальше в вагоне", and their picture: red plush, warm wood, a bell lamp, snow in the
 * window). Ten bays of one sculpted piece, lit by formula (tools/tale-sculpt/car.mjs); outside a winter night runs by, with firs, lights and the
 * ships of the game flying level with the train. Who rides here: the girl, two who change papers, the inspectors, the beasts, the hare, Ded Moroz
 * and his sack (cast.mjs). root.BCMTaleCar.build(THREE, kit) → { load, ready, step, show, who, put, seat, lampOf, … }.
 * kit: { group, bend(x, h, z), turn(x, z), flat(world) → {x,y,z}, load(rel), half: metres to each end }. */
(function (root) {
  "use strict";
  var FILE = "tale/car.glb", BAY = 2.4, REACH = 2.4, LAMP_Y = 2.11;
  var VERTEX = "const float REACH=2.4;attribute vec4 tint;attribute vec4 made_;uniform vec3 page;uniform vec3 pageAt;varying vec4 vC;varying vec3 vN;varying vec3 vP;varying vec3 vW;varying vec3 vM;varying vec3 vL;varying float vK;" +
    "void main(){vec3 p=position*REACH;vC=tint;vK=floor(made_.x*255.+.5);vM=made_.yzw;vP=p;vL=normal;vN=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(p,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}";
  var FRAGMENT = "uniform vec3 page;uniform vec3 pageAt;uniform float time;uniform float glim;uniform float dim;uniform vec3 eyeIn;varying vec4 vC;varying vec3 vN;varying vec3 vP;varying vec3 vW;varying vec3 vM;varying vec3 vL;varying float vK;vec3 lin(vec3 c){return c*c;}" +
    "float h3(vec3 p){return fract(sin(dot(p,vec3(127.1,311.7,74.7)))*43758.5453);}float n3(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}" +
    "void main(){int k=int(vK+.5);vec3 a=lin(vC.rgb),N=normalize(vL),V=normalize(eyeIn-vP);float ao=vC.a;if(k==6){gl_FragColor=vec4(vec3(1.,.93,.74)*mix(.12,1.,dim),1.);return;}float shine=.0,power=30.,rim=0.;" +
    "if(k>=10&&k<=12){vec3 g=k==10?vec3(3.,34.,46.):k==11?vec3(40.,3.,46.):vec3(40.,40.,2.6);float r=n3(vP*g+n3(vP*g*.21)*3.),f=n3(vP*g*vec3(3.1));a*=.62+.62*r;a*=.90+.20*f;shine=.42;power=46.;}else if(k==13){float w=n3(vP*vec3(210.));a*=.86+.28*w;rim=1.15;}else if(k==14){shine=1.5;power=26.;}else if(k==15){a*=.94+.10*n3(vP*vec3(26.));shine=.10;}else if(k==5){shine=.22;}" +
    "vec3 warm=vec3(1.,.63,.31),cold=vec3(.26,.46,1.);float lamp=vM.x*vM.x*.35+vM.x*.85;vec3 c=a*(warm*lamp*2.5*dim+cold*vM.y*(.85+.9*glim)+vec3(.120,.080,.066)*ao*(.35+.65*dim)+vec3(.030,.045,.085)*ao);" +
    "for(int i=-1;i<2;i++){vec3 L=vec3(0.,2.11,float(i)*2.4)-vP;float d2=dot(L,L);L*=inversesqrt(d2);float s=pow(max(0.,dot(N,normalize(L+V))),power);vec3 t=k==14?a*1.6:vec3(1.);c+=warm*t*s*shine*vM.x*2.6*dim/(.6+d2*.5);}" +
    "if(k==14){float e=.5+.5*N.y;c+=a*mix(vec3(.10,.06,.04),vec3(.85,.55,.28),e*e)*.55*(.3+.7*ao)*(.3+.7*dim);}if(rim>0.){float f=1.-max(0.,dot(N,V));c+=a*f*f*rim*(lamp*1.7*dim+vM.y*.5+.05)*vec3(1.,.55,.45);}" +
    "{vec3 L=pageAt-vW;float d2=dot(L,L);L*=inversesqrt(d2);float d=clamp((dot(normalize(vN),L)+.25)/1.25,0.,1.);c+=a*page*d*d/(1.+d2*2.2)*ao;}gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);}";
  // What runs by behind the glass. Every layer is asked at its own distance along the look, so near firs fly and far hills stand.
  var OUTSIDE = "uniform float time;uniform float run;uniform vec3 eyeIn;uniform sampler2D ships;uniform float warm;varying vec3 vP;varying vec2 vU;float h1(float x){return fract(sin(x*127.1)*43758.5453);}float h2(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}float n1(float x){float i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}" +
    "vec2 fir(vec2 q,float cell,float tall,float seed){float i=floor(q.x/cell),r=h1(i+seed),t=tall*(.55+.45*h1(i*3.7+seed)),x=abs(q.x-(i+.5+(r-.5)*.5)*cell),y=q.y/t;if(y<0.||y>1.)return vec2(0.);float s=fract(y*7.),w=(1.-y)*.27*t*(.62+.38*(1.-s))+.02;float in_=smoothstep(w,w-.05*t*.4,x);return vec2(in_,in_*smoothstep(.55,.0,s)*step(.05,y));}" +
    "vec3 at(float D,vec3 d,float sx){return vP+d*((sx*D-vP.x)/d.x);}float hill(float z,float s){return n1(z*s)*.6+n1(z*s*2.3+7.)*.3;}" +
    "void main(){vec3 d=vP-eyeIn;float sx=sign(vP.x);vec3 n=normalize(d);float up=n.y;vec3 c=mix(vec3(.030,.052,.120),vec3(.008,.012,.040),smoothstep(-.05,.55,up));" +
    "vec2 st=vec2(atan(n.z,abs(n.x))*70.,up*70.);vec2 si=floor(st),sf=fract(st)-.5;float sr=h2(si);c+=vec3(.8,.9,1.)*step(.955,sr)*smoothstep(.16,.02,length(sf-(vec2(h2(si+3.),h2(si+9.))-.5)*.6))*(.5+.5*sin(time*2.+sr*90.))*step(0.,up);" +
    "vec3 moon=normalize(vec3(sx,.46,-.55));float m=dot(n,moon);c+=vec3(.55,.66,.9)*smoothstep(.9945,.9955,m)*(.75+.25*h2(floor(n.zy*60.)))+vec3(.16,.22,.40)*pow(max(0.,m),60.);" +
    // The ships fly almost as fast as the train.
    "for(int i=0;i<3;i++){float f=float(i),D=15.+f*9.;vec3 p=at(D,d,sx);float per=64.+f*23.,z=p.z-time*(.55-.38*f)*sx-f*21.;z=mod(z+per*.5,per)-per*.5;float W=i==0?17.:i==1?12.:8.;vec2 u=vec2(z*sx/W+.5,(p.y-(4.2+f*2.6+sin(time*.4+f*2.)*.25))/(W*.332)+.5);if(u.x>0.&&u.x<1.&&u.y>0.&&u.y<1.){vec4 t=texture2D(ships,vec2(u.x,(f+1.-u.y)*170./512.));vec3 s=t.rgb*t.rgb*vec3(.50,.62,.95)*(i==0?1.35:.62);c=mix(c,s,t.a);}}" +
    "{vec3 p=at(70.,d,sx);float z=p.z+run,h=-1.2+hill(z,.035)*9.;float in_=smoothstep(h+.12,h-.12,p.y);c=mix(c,mix(vec3(.030,.048,.100),vec3(.085,.120,.215),smoothstep(h-5.,h,p.y)),in_);}" +
    "{vec3 p=at(34.,d,sx);float z=p.z+run,h=-1.2+hill(z+90.,.06)*3.6;float in_=smoothstep(h+.06,h-.06,p.y);c=mix(c,vec3(.042,.062,.122),in_);vec2 t=fir(vec2(z,p.y-h+.1),2.1,4.2,3.);c=mix(c,vec3(.012,.026,.048)+vec3(.10,.14,.22)*t.y,t.x);" +
    // A house now and then, with a light on.
    "float ci=floor(z/26.),cz=(ci+.5+(h1(ci)-.5)*.5)*26.,x=z-cz,y=p.y-h-.0;if(h1(ci+5.)>.35){float wall=step(abs(x),1.5)*step(0.,y)*step(y,1.5),roof=step(abs(x)*.55+y,2.35)*step(1.35,y);c=mix(c,vec3(.040,.030,.034),wall);c=mix(c,vec3(.26,.33,.48),roof);vec2 w=abs(vec2(abs(x)-.65,y-.75));c=mix(c,vec3(1.,.62,.22),step(w.x,.24)*step(w.y,.28));c+=vec3(.55,.28,.08)*exp(-dot(vec2(x,y-.75),vec2(x,y-.75))*.30)*.5;}}" +
    "{vec3 p=at(13.,d,sx);float z=p.z+run,h=-1.2+hill(z+20.,.12)*1.1;vec2 t=fir(vec2(z,p.y-h+.1),2.7,5.6,11.);c=mix(c,vec3(.010,.022,.040)+vec3(.105,.150,.245)*t.y,t.x);c=mix(c,vec3(.070,.100,.185),smoothstep(h+.04,h-.04,p.y));}" +
    // The snow by the track takes the light of the windows.
    "if(d.y<0.){vec3 p=vP+d*((-1.25-vP.y)/d.y);float far=abs(p.x);if(far<13.){float z=p.z,lit=exp(-(far-1.8)*.42)*(.45+.55*smoothstep(-.4,.7,cos((z)/2.4*6.2832)));float g=.86+.28*n1((z+run)*1.7+far*2.1)*n1(far*3.-(z+run)*.6);c=vec3(.060,.088,.165)*g+vec3(1.,.55,.22)*lit*.42*warm*g;}}" +
    "{vec3 p=at(5.2,d,sx);float z=p.z+run;vec2 t=fir(vec2(z,p.y+1.3),7.5,6.4,29.);float k=t.x*step(.42,h1(floor(z/7.5)+41.));c=mix(c,vec3(.008,.014,.024)+vec3(.20,.24,.33)*t.y+vec3(.30,.15,.05)*warm*.5,k);}" +
    "for(int i=0;i<3;i++){float f=float(i),D=2.4+f*1.7,s=2.6-f*.5;vec3 p=at(D,d,sx);vec2 q=vec2((p.z+run*1.02)*s*.42,(p.y+time*(.8+f*.2))*s);vec2 g=floor(q),r=fract(q)-.5;float a=h2(g+f*17.);r-=vec2(h2(g+2.)-.5,h2(g+5.)-.5)*.7;c+=vec3(.75,.84,1.)*step(.45,a)*smoothstep(.11,.02,length(r*vec2(.42,1.)))*(.55-f*.10);}" +
    // Frost creeps in from the frame; the lamp is seen in the glass.
    "vec2 e=min(vU,1.-vU)*vec2(1.7,.92);float edge=min(e.x,e.y),fr=smoothstep(.16,.0,edge-.07*n1(vU.x*31.+n1(vU.y*27.)*4.));c=mix(c,vec3(.24,.32,.48),fr*.55);c+=vec3(1.,.62,.28)*.045*warm*smoothstep(.0,.5,vU.y);gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);}";
  function build(T, kit) {
    var group = new T.Group(); group.name = "tale-car"; kit.group.add(group); var K = root.BCMTaleKids, half = kit.half || 12, bays = Math.round(half * 2 / BAY), time = { value: 0 }, run = { value: 0 }, dim = { value: 1 }, glim = { value: 0 }, page = { value: new T.Vector3() }, pageAt = { value: new T.Vector3(0, 1, 0) }, asked = null, ticket = null, cast = {}, bayAt = [], S = { ready: false, speed: 11, look: null };
    var v = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 1, 0), eye = { x: 0, y: 1.5, z: 0 };
    function bayZ(i) { return (i + 0.5) * BAY - bays * BAY / 2; }
    function lampsFor(l, z) { var i = Math.max(0, Math.min(bays - 1, Math.floor((z + bays * BAY / 2) / BAY))); [i, i - 1, i + 1].forEach(function (b, k) { l.where[k] = [0, LAMP_Y, bayZ(b)]; }); }
    function light() { var l = K.lights(T); l.sky.value.set(0.115, 0.090, 0.082); l.below.value.set(0.105, 0.060, 0.040); l.fog_.value = 0; l.lampIs.value.forEach(function (c, i) { c.set(1.0, 0.66, 0.36).multiplyScalar(i ? 0.50 : 0.86); }); l.page = page; l.pageAt = pageAt; l.where = []; return l; }
    function load() {
      if (asked) return asked; asked = Promise.resolve(kit.load(FILE)).then(function (scene) {
        if (!scene || !kit.group.parent) return false; var m = {}; scene.traverse(function (o) { if (o.isMesh) m[o.name] = o; });
        function rows(o) { var g = o.geometry; g.setAttribute("tint", g.attributes._tint); g.setAttribute("made_", g.attributes._made); g.deleteAttribute("_tint"); g.deleteAttribute("_made"); g.boundingSphere = new T.Sphere(new T.Vector3(0, 0.5, 0), 3); return g; }
        if (!m["bay-body"] || !m["girl-head"]) return false; var shape = rows(m["bay-body"]), glass = new T.PlaneGeometry(1.66, 0.92), map = m.window && m.window.material.map; if (map) { map.encoding = T.LinearEncoding; map.needsUpdate = true; }
        for (var i = 0; i < bays; i += 1) {
          var z = bayZ(i), own = { value: new T.Vector3() }, b = new T.Mesh(shape, new T.ShaderMaterial({ uniforms: { page: page, pageAt: pageAt, time: time, glim: glim, dim: dim, eyeIn: own }, vertexShader: VERTEX, fragmentShader: FRAGMENT })); b.position.copy(kit.bend(0, 0, z)); b.quaternion.copy(kit.turn(0, z)); b.name = "tale-car-bay"; b.userData.own = true; group.add(b); bayAt.push({ m: b, eye: own, z: z });
          [-1, 1].forEach(function (s) { var p = new T.Mesh(glass, new T.ShaderMaterial({ uniforms: { time: time, run: { value: 0 }, eyeIn: own, ships: { value: map }, warm: dim, side: { value: s }, off: { value: z } }, vertexShader: "uniform float side;varying vec3 vP;varying vec2 vU;void main(){vU=uv;vec3 p=vec3(side*1.70,1.385+position.y,position.x*side);vP=p;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: OUTSIDE, side: T.DoubleSide })); p.name = "tale-car-window"; p.userData.own = true; p.frustumCulled = false; b.add(p); bayAt[bayAt.length - 1]["w" + (s > 0 ? 1 : 0)] = p; });
        }
        ["girl", "man", "lady", "inspector", "beast", "hare", "moroz", "frost", "sack"].forEach(function (n, i) { var hd = m[n + "-head"], bd = m[n + "-body"], u = bd.userData && bd.userData.tall ? bd.userData : bd.parent.userData; cast[n] = { head: hd ? rows(hd) : new T.BufferGeometry(), body: rows(bd), spec: { name: n, tall: u.tall, neck: u.neck, iris: u.iris, skin: u.skin, phase: i * 1.7 } }; });
        var tm = m.ticket && m.ticket.material.map; ticket = new T.Mesh(new T.PlaneGeometry(0.111, 0.196, 8, 1), new T.ShaderMaterial({ side: T.DoubleSide, uniforms: { map: { value: tm }, time: time, glow: { value: 1 } }, vertexShader: "varying vec2 vU;void main(){vU=uv;vec3 p=position;p.z-=p.x*p.x*3.;gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}", fragmentShader: "uniform sampler2D map;uniform float time;uniform float glow;varying vec2 vU;void main(){vec2 u=vec2(vU.x,1.-vU.y);if(!gl_FrontFacing)u.x=1.-u.x;vec3 c=texture2D(map,u).rgb;c*=c;float s=fract(vU.x*.5+vU.y*.7-time*.28);c=c*(1.7+1.5*glow)+vec3(1.,.80,.40)*(smoothstep(.12,.0,abs(s-.5))*.7+.07*glow);gl_FragColor=vec4(sqrt(clamp(c,0.,1.)),1.);}" })); ticket.name = "tale-car-ticket"; ticket.userData.own = true; ticket.visible = false; group.add(ticket); if (tm) { tm.encoding = T.LinearEncoding; tm.anisotropy = 4; tm.needsUpdate = true; }
        S.ready = true; return true;
      }, function () { return false; }); return asked;
    }
    // Somebody rides: one of the cast at a place of the carriage. The same child may be asked for twice (two inspectors, two beasts).
    function who(name, x, z, h, yaw) {
      var c = cast[name]; if (!c) return null; var l = light(), k = K.child(T, c.spec, c.head, c.body, l), hold = new T.Group(); hold.name = "tale-car-" + name; hold.add(k.group); group.add(hold); var o = { k: k, hold: hold, light: l, name: name, x: x || 0, z: z || 0, h: h || 0, yaw: yaw || 0 }; if (!c.spec.name) o = null; put(o, o.x, o.z, o.h, o.yaw); S.all = (S.all || []).concat(o); return o;
    }
    function put(o, x, z, h, yaw) { o.x = x; o.z = z; if (h !== undefined) o.h = h; if (yaw !== undefined) o.yaw = yaw; o.hold.position.copy(kit.bend(o.x, o.h, o.z)); o.hold.quaternion.copy(kit.turn(o.x, o.z)).multiply(q.setFromAxisAngle(up, o.yaw)); lampsFor(o.light, o.z); }
    // A child of the choir on a seat of the carriage: the same children, the light of this place.
    function borrow(head, body, spec, x, z, h, yaw) { var l = light(), k = K.child(T, spec, head, body, l), hold = new T.Group(); hold.add(k.group); hold.name = "tale-car-" + spec.name; group.add(hold); var o = { k: k, hold: hold, light: l, name: spec.name, x: x, z: z, h: h, yaw: yaw }; put(o, x, z, h, yaw); S.all = (S.all || []).concat(o); return o; }
    function step(dt) {
      if (!S.ready || !group.visible) return; time.value += dt; run.value += dt * S.speed; var t = time.value; group.updateMatrixWorld(); glim.value = Math.pow(Math.max(0, Math.sin(run.value * 0.12)), 18) + 0.6 * Math.pow(Math.max(0, Math.sin(run.value * 0.071 + 2)), 30);
      (S.all || []).forEach(function (o) { o.light.time.value = t; o.light.lampAt.value.forEach(function (p, i) { var w = o.light.where[i]; p.copy(kit.bend(w[0], w[1], w[2])).applyMatrix4(group.matrixWorld); }); o.light.up.value.set(0, 1, 0).applyQuaternion(kit.turn(o.x, o.z)).transformDirection(group.matrixWorld); });
      bayAt.forEach(function (b) { b.w0.material.uniforms.run.value = run.value + b.z; b.w1.material.uniforms.run.value = run.value + b.z; });
    }
    function view(camera) { bayAt.forEach(function (b) { b.eye.value.copy(camera.position); b.m.updateMatrixWorld(); b.m.worldToLocal(b.eye.value); }); }
    return { group: group, load: load, state: S, step: step, view: view, who: who, borrow: borrow, put: put, cast: cast, dim: dim, ticket: function () { return ticket; }, page: page, pageAt: pageAt, bays: bayAt, bayZ: bayZ, show: function (on) { group.visible = !!on; }, world: function (x, h, z) { return kit.bend(x, h, z).applyMatrix4(group.matrixWorld); } };
  }
  root.BCMTaleCar = { build: build, FILE: FILE, BAY: BAY };
})(typeof window !== "undefined" ? window : globalThis);
