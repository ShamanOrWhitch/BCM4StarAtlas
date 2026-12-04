/**
 * SupaFlex on screen (owner 03.12.2026: "попробуй сделать как-то просто, как было в той реализации, используя наш же
 * three.js"). The board of core.ts drawn with Orbis's own renderer (one WebGL context): its own scene and camera, the
 * side the ball is on — green (0) or blue (1) — flipped over when the ball goes through a hole. Rocks and the ball glide
 * to their cells between ticks. Simple shapes are the look of the board itself, not stand-ins for models.
 * A big board (25 rooms, owner 03.12.2026: "уровни надо расширить в 25 раз"; "вот такие платки мне понравились, просто
 * улучшаем"): the same look, a camera that follows the ball, only the cells near it drawn; won rooms dim, gates glow.
 */
import * as THREE from "three";
import { doorsOpen, roomRect, type Board } from "./core";

const SIDE_TONE = [
  { plate: 0x0d2a18, board: 0x1f7a3a, trace: "#7cf0a0" },
  { plate: 0x0d1a33, board: 0x1f4f9a, trace: "#8cc8ff" },
];

/** Trace layouts of the board tiles: different tiles, one mechanic (every board tile holds a rock until it is eaten). */
const TRACES = [
  [[8, 0, 8, 22, 30, 22], [40, 64, 40, 44, 58, 44], [0, 34, 20, 34, 20, 52], [64, 12, 50, 12, 50, 30]],
  [[0, 16, 26, 16, 26, 40, 64, 40], [44, 0, 44, 24], [12, 64, 12, 46, 34, 46]],
  [[32, 0, 32, 64], [0, 32, 20, 32], [44, 32, 64, 32], [10, 10, 22, 22], [54, 54, 42, 42]],
  [[0, 50, 50, 50, 50, 0], [14, 0, 14, 36, 36, 36]],
];
const PADS = [[[30, 22], [58, 44], [20, 52], [50, 30]], [[26, 40], [44, 24], [34, 46]], [[32, 32], [22, 22], [42, 42]], [[50, 50], [36, 36]]];

function circuit(trace: string, base: string, kind = 0) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = trace;
  g.globalAlpha = 0.55;
  g.lineWidth = 2;
  const lines = TRACES[kind];
  for (const l of lines) { g.beginPath(); g.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) g.lineTo(l[i], l[i + 1]); g.stroke(); }
  g.globalAlpha = 0.9;
  g.fillStyle = trace;
  if (kind === 2) { g.globalAlpha = 0.5; g.fillStyle = "#0a0f0a"; g.fillRect(22, 22, 20, 20); g.fillStyle = trace; }
  for (const [x, y] of PADS[kind]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Canvas texture helper. */
function canvasTex(size: number, draw: (g: CanvasRenderingContext2D) => void) {
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  draw(c.getContext("2d")!);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** The artists' sheets (art/Supaflex, 03.12.2026): a steel ball with a glowing orange band round its middle. */
function rockBand() {
  return canvasTex(64, (g) => {
    const grad = g.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, "#d8dde4");
    grad.addColorStop(0.42, "#8a9099");
    grad.addColorStop(0.44, "#ff7a18");
    grad.addColorStop(0.5, "#ffd23a");
    grad.addColorStop(0.56, "#ff3a10");
    grad.addColorStop(0.58, "#7a8088");
    grad.addColorStop(1, "#3a3e46");
    g.fillStyle = grad;
    g.fillRect(0, 0, 64, 64);
  });
}
function rockGlow() {
  return canvasTex(64, (g) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, 64, 64);
    const grad = g.createLinearGradient(0, 24, 0, 40);
    grad.addColorStop(0, "#000");
    grad.addColorStop(0.5, "#ff8a20");
    grad.addColorStop(1, "#000");
    g.fillStyle = grad;
    g.fillRect(0, 24, 64, 16);
  });
}
/** Hardware: a steel module with hazard stripes at its rim and two amber lights (the artists' walls). */
function hardware() {
  return canvasTex(128, (g) => {
    g.fillStyle = "#4a4f58";
    g.fillRect(0, 0, 128, 128);
    g.save();
    g.beginPath();
    g.rect(0, 0, 128, 128);
    g.rect(14, 14, 100, 100);
    g.clip("evenodd");
    g.fillStyle = "#f0b020";
    g.fillRect(0, 0, 128, 128);
    g.fillStyle = "#15171b";
    for (let k = -128; k < 256; k += 18) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 9, 0); g.lineTo(k + 9 - 128, 128); g.lineTo(k - 128, 128); g.fill(); }
    g.restore();
    g.fillStyle = "#5a606a";
    g.fillRect(20, 20, 88, 88);
    g.strokeStyle = "#2a2e34";
    g.lineWidth = 3;
    g.strokeRect(30, 44, 68, 40);
    g.fillStyle = "#ffb040";
    for (const x of [46, 82]) { g.beginPath(); g.arc(x, 64, 5, 0, Math.PI * 2); g.fill(); }
  });
}

export function createSupaflexView(renderer: THREE.WebGLRenderer) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070a10);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);
  scene.add(new THREE.HemisphereLight(0xdfefff, 0x101820, 0.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.2);
  key.position.set(-4, 8, 12);
  scene.add(key);

  const geos: THREE.BufferGeometry[] = [];
  const mats: THREE.Material[] = [];
  const g = <T extends THREE.BufferGeometry>(x: T) => { geos.push(x); return x; };
  const m = <T extends THREE.Material>(x: T) => { mats.push(x); return x; };
  const GEO = {
    board: g(new THREE.BoxGeometry(0.96, 0.96, 0.14)),
    wall: g(new THREE.BoxGeometry(1, 1, 0.8)),
    rock: g(new THREE.SphereGeometry(0.43, 24, 16)),
    chip: g(new THREE.BoxGeometry(0.52, 0.52, 0.16)),
    exit: g(new THREE.TorusGeometry(0.34, 0.08, 8, 24)),
    hole: g(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24)),
    plate: g(new THREE.BoxGeometry(0.82, 0.82, 0.06)),
    door: g(new THREE.BoxGeometry(0.92, 0.92, 0.7)),
    ball: g(new THREE.SphereGeometry(0.4, 24, 16)),
    eye: g(new THREE.SphereGeometry(0.07, 10, 8)),
    // Mobs after the artists' sheets (art/Supaflex): a red bug, a blue drone with two rotors, a green slime.
    shell: g(new THREE.SphereGeometry(0.36, 18, 12, 0, Math.PI * 2, 0, Math.PI / 2)),
    head: g(new THREE.SphereGeometry(0.16, 12, 8)),
    drone: g(new THREE.SphereGeometry(0.26, 18, 12)),
    rotor: g(new THREE.CylinderGeometry(0.16, 0.16, 0.05, 16)),
    slime: g(new THREE.SphereGeometry(0.36, 18, 12)),
    blade: g(new THREE.BoxGeometry(0.78, 0.13, 0.06)),
    pivot: g(new THREE.SphereGeometry(0.1, 12, 8)),
    roller: g(new THREE.SphereGeometry(0.34, 20, 14)),
    band: g(new THREE.TorusGeometry(0.34, 0.045, 8, 28)),
    mound: g(new THREE.SphereGeometry(0.3, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2)),
    segment: g(new THREE.SphereGeometry(0.2, 14, 10)),
  };
  const MAT = {
    board: SIDE_TONE.map((t) => m(new THREE.MeshStandardMaterial({ map: circuit(t.trace, "#" + t.board.toString(16).padStart(6, "0")), roughness: 0.7 }))),
    /** Board tile kinds per side (index by a cell hash). */
    // The board glows from within (the artists' green and blue glass tiles); the traces light brightest.
    kinds: SIDE_TONE.map((t) => TRACES.map((_, k) => { const tex = circuit(t.trace, "#" + t.board.toString(16).padStart(6, "0"), k); return m(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0xffffff, emissiveIntensity: 0.35, roughness: 0.35, metalness: 0.1 })); })),
    wall: (() => { const tex = hardware(); return m(new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: 0x2a1a00, emissiveIntensity: 0.6, metalness: 0.55, roughness: 0.45 })); })(),
    frame: m(new THREE.MeshStandardMaterial({ color: 0x23262c, metalness: 0.7, roughness: 0.5 })),
    rock: m(new THREE.MeshStandardMaterial({ map: rockBand(), emissiveMap: rockGlow(), emissive: 0xffffff, emissiveIntensity: 1, metalness: 0.75, roughness: 0.28 })),
    chip: m(new THREE.MeshStandardMaterial({ color: 0x1fb8d8, emissive: 0x1fb8d8, emissiveIntensity: 0.8 })),
    exitShut: m(new THREE.MeshStandardMaterial({ color: 0x6a4a20, emissive: 0x3a2008, emissiveIntensity: 0.4 })),
    exitOpen: m(new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xffa020, emissiveIntensity: 1.1 })),
    hole: m(new THREE.MeshBasicMaterial({ color: 0x020305 })),
    plate: m(new THREE.MeshStandardMaterial({ color: 0x8a1818, emissive: 0x400808, emissiveIntensity: 0.5 })),
    plateOn: m(new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 1 })),
    door: m(new THREE.MeshStandardMaterial({ color: 0xc08a30, metalness: 0.7, roughness: 0.35 })),
    ball: m(new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.4, emissive: 0x402a00, emissiveIntensity: 0.4 })),
    eye: m(new THREE.MeshBasicMaterial({ color: 0x101010 })),
    gateShut: m(new THREE.MeshStandardMaterial({ color: 0x1a3a48, emissive: 0x081820, emissiveIntensity: 0.4 })),
    gateOpen: m(new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x20c8ff, emissiveIntensity: 1.2 })),
    done: SIDE_TONE.map(() => m(new THREE.MeshStandardMaterial({ color: 0x23302a, roughness: 0.9 }))),
    base: SIDE_TONE.map((t) => m(new THREE.MeshStandardMaterial({ color: t.plate, roughness: 0.9 }))),
  };

  const root = new THREE.Group();
  scene.add(root);
  let builtFor: Board | null = null;
  let base: THREE.Mesh | null = null;
  let cells: THREE.Mesh[][] = [];
  const ball = new THREE.Group();
  ball.add(new THREE.Mesh(GEO.ball, MAT.ball));
  const eyes = [new THREE.Mesh(GEO.eye, MAT.eye), new THREE.Mesh(GEO.eye, MAT.eye)];
  eyes[0].position.set(-0.13, 0.12, 0.34);
  eyes[1].position.set(0.13, 0.12, 0.34);
  eyes.forEach((e) => ball.add(e));
  root.add(ball);
  const MOB_MAT = {
    shell: m(new THREE.MeshStandardMaterial({ color: 0xc8261e, roughness: 0.4, metalness: 0.2 })),
    dark: m(new THREE.MeshStandardMaterial({ color: 0x16181c, roughness: 0.6 })),
    drone: m(new THREE.MeshStandardMaterial({ color: 0x2a6adf, emissive: 0x0a2a70, emissiveIntensity: 0.6, metalness: 0.5, roughness: 0.3 })),
    rotor: m(new THREE.MeshStandardMaterial({ color: 0x8a96a8, metalness: 0.7, roughness: 0.35 })),
    slime: m(new THREE.MeshStandardMaterial({ color: 0x3ad04a, emissive: 0x0e5a14, emissiveIntensity: 0.7, roughness: 0.25, transparent: true, opacity: 0.9 })),
    glow: m(new THREE.MeshBasicMaterial({ color: 0xffe08a })),
    steel: m(new THREE.MeshStandardMaterial({ color: 0xc8d0dc, metalness: 0.85, roughness: 0.2 })),
    pivot: m(new THREE.MeshStandardMaterial({ color: 0xd02a2a, emissive: 0x500808, emissiveIntensity: 0.6 })),
    hunt: m(new THREE.MeshStandardMaterial({ color: 0xff3020, emissive: 0xff2010, emissiveIntensity: 1.4 })),
    gun: m(new THREE.MeshStandardMaterial({ color: 0x4a525e, metalness: 0.8, roughness: 0.3 })),
    cyan: m(new THREE.MeshStandardMaterial({ color: 0x40e0ff, emissive: 0x20c0ff, emissiveIntensity: 1.2 })),
    dirt: m(new THREE.MeshStandardMaterial({ color: 0x6a4a2a, roughness: 0.95 })),
    worm: m(new THREE.MeshStandardMaterial({ color: 0xd8a070, roughness: 0.6, emissive: 0x3a1a08, emissiveIntensity: 0.4 })),
  };
  function mobMesh(kind: string) {
    const grp = new THREE.Group();
    if (kind === "b") {
      const sh = new THREE.Mesh(GEO.shell, MOB_MAT.shell); sh.rotation.x = Math.PI / 2; grp.add(sh);
      const hd = new THREE.Mesh(GEO.head, MOB_MAT.dark); hd.position.set(0, 0.3, 0.1); grp.add(hd);
      for (const x of [-0.07, 0.07]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.glow); e.scale.setScalar(0.5); e.position.set(x, 0.42, 0.18); grp.add(e); }
    } else if (kind === "d") {
      grp.add(new THREE.Mesh(GEO.drone, MOB_MAT.drone));
      for (const x of [-0.36, 0.36]) { const r = new THREE.Mesh(GEO.rotor, MOB_MAT.rotor); r.rotation.x = Math.PI / 2; r.position.set(x, 0, 0.12); grp.add(r); }
      for (const x of [-0.08, 0.08]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.glow); e.scale.setScalar(0.6); e.position.set(x, -0.12, 0.2); grp.add(e); }
    } else if (kind === "k") {
      // кусач: two crossed steel blades on a red pivot.
      for (const a of [0.5, -0.5]) { const bl = new THREE.Mesh(GEO.blade, MOB_MAT.steel); bl.rotation.z = a; grp.add(bl); }
      grp.add(new THREE.Mesh(GEO.pivot, MOB_MAT.pivot));
    } else if (kind === "r") {
      // шар-бот: a gunmetal ball with a cyan band and one eye.
      grp.add(new THREE.Mesh(GEO.roller, MOB_MAT.gun));
      const band = new THREE.Mesh(GEO.band, MOB_MAT.cyan); grp.add(band);
      const eye = new THREE.Mesh(GEO.eye, MOB_MAT.cyan); eye.scale.setScalar(1.3); eye.position.set(0, 0.22, 0.24); grp.add(eye);
    } else if (kind === "w") {
      // червь: a mound while it warns (child 0), segments when it is up (child 1).
      const mound = new THREE.Mesh(GEO.mound, MOB_MAT.dirt); mound.rotation.x = Math.PI / 2; mound.scale.set(1, 1, 0.5); grp.add(mound);
      const body = new THREE.Group();
      for (let k = 0; k < 3; k += 1) { const seg = new THREE.Mesh(GEO.segment, MOB_MAT.worm); seg.position.z = 0.15 + k * 0.22; seg.scale.setScalar(1 - k * 0.12); body.add(seg); }
      const mouth = new THREE.Mesh(GEO.eye, MOB_MAT.dark); mouth.scale.setScalar(1.6); mouth.position.set(0, -0.14, 0.62); body.add(mouth);
      grp.add(body);
    } else {
      const bl = new THREE.Mesh(GEO.slime, MOB_MAT.slime); bl.scale.set(1, 1, 0.6); grp.add(bl);
      for (const x of [-0.1, 0.1]) { const e = new THREE.Mesh(GEO.eye, MOB_MAT.dark); e.position.set(x, -0.08, 0.2); grp.add(e); }
    }
    return grp;
  }
  /** One mesh per mob of the board, gliding from its last cell. */
  let mobMeshes: THREE.Group[] = [];
  let mobFrom: Array<{ x: number; y: number; t0: number }> = [];

  /** Glides: a cell's mesh starts offset from where it came from and settles into its cell. */
  const glide = new Map<string, { dx: number; dy: number; t0: number }>();
  let ballFrom = { x: 0, y: 0, t0: 0 };
  let lastPlayer = { x: -1, y: -1, side: -1 };
  let lastTicks = -1;
  let flipAt = -1;
  const GLIDE_MS = 140;
  const toX = (b: Board, x: number) => x - (b.w - 1) / 2;
  const toY = (b: Board, y: number) => (b.h - 1) / 2 - y;

  function build(b: Board) {
    root.clear();
    root.add(ball);
    base = new THREE.Mesh(g(new THREE.BoxGeometry(b.w + 0.4, b.h + 0.4, 0.3)), MAT.base[0]);
    base.position.z = -0.25;
    root.add(base);
    cells = [];
    for (let y = 0; y < b.h; y += 1) {
      const row: THREE.Mesh[] = [];
      for (let x = 0; x < b.w; x += 1) {
        const mesh = new THREE.Mesh(GEO.board, MAT.board[0]);
        mesh.userData = { x, y };
        mesh.position.set(toX(b, x), toY(b, y), 0);
        root.add(mesh);
        row.push(mesh);
      }
      cells.push(row);
    }
    mobMeshes = b.mobs.map((mb) => { const grp = mobMesh(mb.kind); root.add(grp); return grp; });
    mobFrom = b.mobs.map((mb) => ({ x: mb.x, y: mb.y, t0: 0 }));
    builtFor = b;
    glide.clear();
    lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
    ballFrom = { x: b.player.x, y: b.player.y, t0: 0 };
    lastTicks = b.ticks;
    // Frame the board; a big board is framed a room at a time around the ball.
    look = { x: toX(b, b.player.x), y: toY(b, b.player.y) };
    frame(b);
  }

  /** Where the camera looks (board units); it eases after the ball on a big board. */
  let look = { x: 0, y: 0 };
  let lastNow = 0;
  function frame(b: Board) {
    if (!b.rooms) {
      const span = Math.max(b.w * 0.62, b.h);
      camera.position.set(0, -span * 0.55, span * 1.55);
      camera.lookAt(0, -0.3, 0);
      return;
    }
    const span = Math.max((b.rooms.rw + 5) * 0.62, b.rooms.rh + 5);
    camera.position.set(look.x, look.y - span * 0.55, span * 1.55);
    camera.lookAt(look.x, look.y - 0.3, 0);
  }
  /** The cells drawn: all on a one-room board, the window round the camera on a big one. */
  const VIEW = { x: 16, y: 11 };

  function dress(mesh: THREE.Mesh, c: string, b: Board, s: number, pressed: boolean, now: number) {
    mesh.visible = c !== " ";
    mesh.rotation.set(0, 0, 0);
    mesh.position.z = 0;
    switch (c) {
      case ".": mesh.geometry = GEO.board; mesh.material = MAT.kinds[s][((mesh.userData.x * 7 + mesh.userData.y * 13) ^ (mesh.userData.x >> 2)) % TRACES.length]; break;
      case "#": {
        // A room's frame is plain dark steel, set lower; the hardware modules with hazard stripes stand inside.
        const r = b.rooms, x = mesh.userData.x, y = mesh.userData.y;
        const rim = r ? x % r.rw === 0 || x % r.rw === r.rw - 1 || y % r.rh === 0 || y % r.rh === r.rh - 1 : x === 0 || y === 0 || x === b.w - 1 || y === b.h - 1;
        mesh.geometry = GEO.wall; mesh.material = rim ? MAT.frame : MAT.wall; mesh.position.z = rim ? 0.12 : 0.33;
        break;
      }
      case "o": mesh.geometry = GEO.rock; mesh.material = MAT.rock; mesh.position.z = 0.43; if (pressed) mesh.position.z += 0.06; break;
      case "*": mesh.geometry = GEO.chip; mesh.material = MAT.chip; mesh.position.z = 0.3; mesh.rotation.z = now * 0.002; break;
      case "E": mesh.geometry = GEO.exit; mesh.material = b.cores >= b.need ? MAT.exitOpen : MAT.exitShut; mesh.position.z = 0.35; break;
      case "G": {
        // A room's gate: lit once its room's chips are in; it spins while it waits for the ball.
        const r = b.rooms, open = !!r && r.got[r.at] >= r.need[r.at] && roomRect(b)[0] <= mesh.userData.x && mesh.userData.x <= roomRect(b)[2] && roomRect(b)[1] <= mesh.userData.y && mesh.userData.y <= roomRect(b)[3];
        mesh.geometry = GEO.exit; mesh.material = open ? MAT.gateOpen : MAT.gateShut; mesh.position.z = 0.35;
        if (open) mesh.rotation.y = now * 0.004;
        break;
      }
      case "O": mesh.geometry = GEO.hole; mesh.material = MAT.hole; mesh.rotation.x = Math.PI / 2; mesh.position.z = 0.02; break;
      case "_": mesh.geometry = GEO.plate; mesh.material = MAT.plate; mesh.position.z = 0.03; break;
      case "D": mesh.geometry = GEO.door; mesh.material = MAT.door; mesh.position.z = 0.35; mesh.visible = !doorsOpen(b, s, mesh.userData.x, mesh.userData.y); break;
      default: mesh.visible = false;
    }
  }

  let w = 0, h = 0;
  function resize() {
    const canvas = renderer.domElement;
    const cw = canvas.clientWidth || 1, ch = canvas.clientHeight || 1;
    if (cw === w && ch === h) return;
    w = cw; h = ch;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }

  function render(b: Board, now: number) {
    resize();
    if (b !== builtFor) build(b);
    const s = b.player.side;
    // A new tick: note where each moved rock came from, and where the ball was.
    if (b.ticks !== lastTicks) {
      lastTicks = b.ticks;
      for (const [ms, fx, fy, tx, ty] of b.moved) if (ms === s) glide.set(tx + ":" + ty, { dx: fx - tx, dy: fy - ty, t0: now });
      if (b.player.x !== lastPlayer.x || b.player.y !== lastPlayer.y || b.player.side !== lastPlayer.side) {
        if (b.player.side !== lastPlayer.side) { flipAt = now; ballFrom = { x: b.player.x, y: b.player.y, t0: 0 }; }
        else if (Math.abs(b.player.x - lastPlayer.x) + Math.abs(b.player.y - lastPlayer.y) > 1) ballFrom = { x: b.player.x, y: b.player.y, t0: 0 };
        else ballFrom = { x: lastPlayer.x, y: lastPlayer.y, t0: now };
        const dx = b.player.x - lastPlayer.x;
        if (dx) ball.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (b.player.y !== lastPlayer.y) ball.rotation.y = 0;
        lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
      }
    }
    if (base) base.material = MAT.base[s];
    const cellsOf = b.sides[s];
    // The camera eases after the ball (a big board).
    const dt = lastNow ? Math.min(0.1, (now - lastNow) / 1000) : 1;
    lastNow = now;
    if (b.rooms) {
      const e = 1 - Math.exp(-dt * 5);
      // The whole room in view, leaning toward the ball.
      const q = roomRect(b);
      const tx = toX(b, (q[0] + q[2]) / 2) * 0.6 + toX(b, b.player.x) * 0.4, ty = toY(b, (q[1] + q[3]) / 2) * 0.6 + toY(b, b.player.y) * 0.4;
      look.x += (tx - look.x) * e;
      look.y += (ty - look.y) * e;
      frame(b);
    }
    const cx = look.x + (b.w - 1) / 2, cy = (b.h - 1) / 2 - look.y;
    const r = b.rooms;
    const doneUpTo = r ? r.at : 0;
    const roomOf = (x: number, y: number) => (r ? r.order.indexOf(Math.floor(y / r.rh) * r.cols + Math.floor(x / r.rw)) : 0);
    for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) {
      const mesh = cells[y][x];
      if (r && (Math.abs(x - cx) > VIEW.x || Math.abs(y - cy) > VIEW.y)) { mesh.visible = false; continue; }
      const c = cellsOf.cells[y][x];
      dress(mesh, c, b, s, cellsOf.plates[y][x], now);
      // A won room dims: its board is spent.
      if (r && c === "." && roomOf(x, y) < doneUpTo) mesh.material = MAT.done[s];
      // A rock on a plate shows the plate lit under it.
      if (c === "o" && cellsOf.plates[y][x]) mesh.material = MAT.rock;
      mesh.position.x = toX(b, x);
      mesh.position.y = toY(b, y);
      const gl = glide.get(x + ":" + y);
      if (gl && c === "o") {
        const k = Math.min(1, (now - gl.t0) / GLIDE_MS);
        mesh.position.x += gl.dx * (1 - k);
        mesh.position.y -= gl.dy * (1 - k);
        mesh.rotation.z = -gl.dx * (1 - k) * 1.2;
        if (k >= 1) glide.delete(x + ":" + y);
      }
    }
    // The ball rolls from its last cell into its new one.
    const k = ballFrom.t0 ? Math.min(1, (now - ballFrom.t0) / GLIDE_MS) : 1;
    const bx = ballFrom.x + (b.player.x - ballFrom.x) * k, by = ballFrom.y + (b.player.y - ballFrom.y) * k;
    ball.position.set(toX(b, bx), toY(b, by), 0.42);
    ball.scale.setScalar(b.state === "crushed" ? 0.6 : 1);
    ball.scale.z = b.state === "crushed" ? 0.2 : 1;
    // Mobs: on the side shown, alive, gliding to their new cell.
    b.mobs.forEach((mb, i) => {
      const grp = mobMeshes[i];
      if (!grp) return;
      const fr = mobFrom[i];
      const last = grp.userData.at as { x: number; y: number } | undefined;
      if (!last || last.x !== mb.x || last.y !== mb.y) {
        const jump = !last || Math.abs(last.x - mb.x) + Math.abs(last.y - mb.y) > 1;
        mobFrom[i] = { x: jump ? mb.x : last!.x, y: jump ? mb.y : last!.y, t0: jump ? 0 : now };
        grp.userData.at = { x: mb.x, y: mb.y };
      }
      const k = fr && fr.t0 ? Math.min(1, (now - fr.t0) / GLIDE_MS) : 1;
      const f2 = mobFrom[i];
      const mx = f2.x + (mb.x - f2.x) * k, my = f2.y + (mb.y - f2.y) * k;
      grp.visible = mb.alive && mb.side === s;
      grp.position.set(toX(b, mx), toY(b, my), mb.kind === "d" ? 0.5 + Math.sin(now * 0.006 + i) * 0.05 : 0.3);
      grp.rotation.z = [0, -Math.PI / 2, Math.PI, Math.PI / 2][mb.dir] ?? 0;
      if (mb.kind === "s") { const w = 1 + Math.sin(now * 0.008 + i) * 0.08; grp.scale.set(w, 2 - w, 1); }
      if (mb.kind === "d") grp.children.forEach((c, ci) => { if (ci === 1 || ci === 2) c.rotation.y = now * 0.03; });
      if (mb.kind === "k") {
        // Hunting: the blades snap and the pivot glows red.
        const snap = mb.mode === "hunt" ? Math.sin(now * 0.03) * 0.35 : Math.sin(now * 0.004) * 0.1;
        (grp.children[0] as THREE.Mesh).rotation.z = 0.5 + snap;
        (grp.children[1] as THREE.Mesh).rotation.z = -0.5 - snap;
        (grp.children[2] as THREE.Mesh).material = mb.mode === "hunt" ? MOB_MAT.hunt : MOB_MAT.pivot;
      }
      if (mb.kind === "r") {
        // Rolling: the ball turns; checking: its eye blinks.
        grp.children[0].rotation.x = mb.mode === "roll" ? now * 0.02 : 0;
        grp.children[2].visible = mb.mode !== "check" || Math.floor(now / 180) % 2 === 0;
      }
      if (mb.kind === "w") {
        grp.visible = mb.alive && mb.side === s && (mb.mode === "warn" || mb.mode === "up");
        grp.children[0].visible = mb.mode === "warn";
        grp.children[1].visible = mb.mode === "up";
        grp.position.z = mb.mode === "up" ? 0.05 + Math.sin(now * 0.01 + i) * 0.06 : 0.02;
        grp.rotation.z = Math.sin(now * 0.005 + i) * 0.4;
      }
    });
    // Through a hole: the board flips over to its other side.
    const f = flipAt >= 0 ? Math.min(1, (now - flipAt) / 320) : 1;
    root.scale.x = f < 1 ? Math.abs(Math.cos(f * Math.PI)) * 0.98 + 0.02 : 1;
    // Flip round the ball, not round the middle of a big board.
    root.position.x = ball.position.x * (1 - root.scale.x);
    renderer.render(scene, camera);
  }

  function dispose() {
    geos.forEach((x) => x.dispose());
    mats.forEach((x) => { const mm = x as THREE.MeshStandardMaterial; if (mm.map) mm.map.dispose(); x.dispose(); });
  }

  return { render, dispose };
}
