/**
 * SupaFlex on screen (owner 03.12.2026: "попробуй сделать как-то просто, как было в той реализации, используя наш же
 * three.js"). The board of core.ts drawn with Orbis's own renderer (one WebGL context): its own scene and camera, the
 * side the ball is on — green (0) or blue (1) — flipped over when the ball goes through a hole. Rocks and the ball glide
 * to their cells between ticks. Simple shapes are the look of the board itself, not stand-ins for models.
 */
import * as THREE from "three";
import { doorsOpen, type Board } from "./core";

const SIDE_TONE = [
  { plate: 0x0d2a18, board: 0x1f7a3a, trace: "#7cf0a0" },
  { plate: 0x0d1a33, board: 0x1f4f9a, trace: "#8cc8ff" },
];

function circuit(trace: string, base: string) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const g = c.getContext("2d")!;
  g.fillStyle = base;
  g.fillRect(0, 0, 64, 64);
  g.strokeStyle = trace;
  g.globalAlpha = 0.55;
  g.lineWidth = 2;
  const lines = [[8, 0, 8, 22, 30, 22], [40, 64, 40, 44, 58, 44], [0, 34, 20, 34, 20, 52], [64, 12, 50, 12, 50, 30]];
  for (const l of lines) { g.beginPath(); g.moveTo(l[0], l[1]); for (let i = 2; i < l.length; i += 2) g.lineTo(l[i], l[i + 1]); g.stroke(); }
  g.globalAlpha = 0.9;
  g.fillStyle = trace;
  for (const [x, y] of [[30, 22], [58, 44], [20, 52], [50, 30]]) { g.beginPath(); g.arc(x, y, 3, 0, Math.PI * 2); g.fill(); }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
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
    rock: g(new THREE.DodecahedronGeometry(0.43, 0)),
    chip: g(new THREE.BoxGeometry(0.52, 0.52, 0.16)),
    exit: g(new THREE.TorusGeometry(0.34, 0.08, 8, 24)),
    hole: g(new THREE.CylinderGeometry(0.38, 0.38, 0.04, 24)),
    plate: g(new THREE.BoxGeometry(0.82, 0.82, 0.06)),
    door: g(new THREE.BoxGeometry(0.92, 0.92, 0.7)),
    ball: g(new THREE.SphereGeometry(0.4, 24, 16)),
    eye: g(new THREE.SphereGeometry(0.07, 10, 8)),
  };
  const MAT = {
    board: SIDE_TONE.map((t) => m(new THREE.MeshStandardMaterial({ map: circuit(t.trace, "#" + t.board.toString(16).padStart(6, "0")), roughness: 0.7 }))),
    wall: m(new THREE.MeshStandardMaterial({ color: 0x4a4f58, metalness: 0.6, roughness: 0.45 })),
    rock: m(new THREE.MeshStandardMaterial({ color: 0x8a8f98, roughness: 0.9, flatShading: true })),
    chip: m(new THREE.MeshStandardMaterial({ color: 0x1fb8d8, emissive: 0x1fb8d8, emissiveIntensity: 0.8 })),
    exitShut: m(new THREE.MeshStandardMaterial({ color: 0x6a4a20, emissive: 0x3a2008, emissiveIntensity: 0.4 })),
    exitOpen: m(new THREE.MeshStandardMaterial({ color: 0xffb040, emissive: 0xffa020, emissiveIntensity: 1.1 })),
    hole: m(new THREE.MeshBasicMaterial({ color: 0x020305 })),
    plate: m(new THREE.MeshStandardMaterial({ color: 0x8a1818, emissive: 0x400808, emissiveIntensity: 0.5 })),
    plateOn: m(new THREE.MeshStandardMaterial({ color: 0xff3030, emissive: 0xff2020, emissiveIntensity: 1 })),
    door: m(new THREE.MeshStandardMaterial({ color: 0xc08a30, metalness: 0.7, roughness: 0.35 })),
    ball: m(new THREE.MeshStandardMaterial({ color: 0xffd84a, roughness: 0.4, emissive: 0x402a00, emissiveIntensity: 0.4 })),
    eye: m(new THREE.MeshBasicMaterial({ color: 0x101010 })),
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
        mesh.position.set(toX(b, x), toY(b, y), 0);
        root.add(mesh);
        row.push(mesh);
      }
      cells.push(row);
    }
    builtFor = b;
    glide.clear();
    lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
    ballFrom = { x: b.player.x, y: b.player.y, t0: 0 };
    lastTicks = b.ticks;
    // Frame the board.
    const span = Math.max(b.w * 0.62, b.h);
    camera.position.set(0, -span * 0.55, span * 1.55);
    camera.lookAt(0, -0.3, 0);
  }

  function dress(mesh: THREE.Mesh, c: string, b: Board, s: number, pressed: boolean, now: number) {
    mesh.visible = c !== " ";
    mesh.rotation.set(0, 0, 0);
    mesh.position.z = 0;
    switch (c) {
      case ".": mesh.geometry = GEO.board; mesh.material = MAT.board[s]; break;
      case "#": mesh.geometry = GEO.wall; mesh.material = MAT.wall; mesh.position.z = 0.33; break;
      case "o": mesh.geometry = GEO.rock; mesh.material = MAT.rock; mesh.position.z = 0.43; if (pressed) mesh.position.z += 0.06; break;
      case "*": mesh.geometry = GEO.chip; mesh.material = MAT.chip; mesh.position.z = 0.3; mesh.rotation.z = now * 0.002; break;
      case "E": mesh.geometry = GEO.exit; mesh.material = b.cores >= b.need ? MAT.exitOpen : MAT.exitShut; mesh.position.z = 0.35; break;
      case "O": mesh.geometry = GEO.hole; mesh.material = MAT.hole; mesh.rotation.x = Math.PI / 2; mesh.position.z = 0.02; break;
      case "_": mesh.geometry = GEO.plate; mesh.material = MAT.plate; mesh.position.z = 0.03; break;
      case "D": mesh.geometry = GEO.door; mesh.material = MAT.door; mesh.position.z = 0.35; mesh.visible = !doorsOpen(b, s); break;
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
        else ballFrom = { x: lastPlayer.x, y: lastPlayer.y, t0: now };
        const dx = b.player.x - lastPlayer.x;
        if (dx) ball.rotation.y = dx > 0 ? Math.PI / 2 : -Math.PI / 2;
        else if (b.player.y !== lastPlayer.y) ball.rotation.y = 0;
        lastPlayer = { x: b.player.x, y: b.player.y, side: b.player.side };
      }
    }
    if (base) base.material = MAT.base[s];
    const cellsOf = b.sides[s];
    for (let y = 0; y < b.h; y += 1) for (let x = 0; x < b.w; x += 1) {
      const mesh = cells[y][x];
      const c = cellsOf.cells[y][x];
      dress(mesh, c, b, s, cellsOf.plates[y][x], now);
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
    // Through a hole: the board flips over to its other side.
    const f = flipAt >= 0 ? Math.min(1, (now - flipAt) / 320) : 1;
    root.scale.x = f < 1 ? Math.abs(Math.cos(f * Math.PI)) * 0.98 + 0.02 : 1;
    renderer.render(scene, camera);
  }

  function dispose() {
    geos.forEach((x) => x.dispose());
    mats.forEach((x) => { const mm = x as THREE.MeshStandardMaterial; if (mm.map) mm.map.dispose(); x.dispose(); });
  }

  return { render, dispose };
}
