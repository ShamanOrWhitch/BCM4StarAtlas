/**
 * BUG-052 (owner 03.12.2026): "заглянуть в разные сектора, как у нас было организовано ранее, — сферами и летающими
 * корабликами". One SAGE sector in 3D from its plan (data/sector-plan.ts): the star glowing, its planets as spheres on
 * their orbits, ships of the repository flying around. The ship models come from the Mini-Sim plugin on the same page
 * (its asset list, or its script's folder); where there is none (the Render app), a small hull stands in.
 */
import { Canvas, useFrame } from "@react-three/fiber";
import { OrbitControls, Stars } from "@react-three/drei";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { SECTOR_SHIPS, type SectorPlan } from "@/data/sector-plan";

type MiniSimConfig = { assets?: Array<{ name?: string; relative?: string; url?: string }> };

/** Where a ship model of the Mini-Sim plugin is served on this page, or null. */
export function shipModelUrl(file: string): string | null {
  if (typeof window === "undefined") return null;
  const want = "mesh/ships/" + file;
  const cfg = (window as unknown as { BCMMiniSimConfig?: MiniSimConfig }).BCMMiniSimConfig;
  for (const a of cfg?.assets ?? []) {
    const name = String(a.relative || a.name || "").replace(/\\/g, "/");
    if (name === want && a.url) return a.url;
  }
  const script = document.querySelector<HTMLScriptElement>("script[src*='mini-sim/assets/js/']");
  if (!script) return null;
  const at = script.src.indexOf("mini-sim/assets/js/");
  return script.src.slice(0, at) + "mini-sim/assets/" + want;
}

const loads = new Map<string, Promise<THREE.Object3D | null>>();
function loadShip(file: string): Promise<THREE.Object3D | null> {
  const url = shipModelUrl(file);
  if (!url) return Promise.resolve(null);
  if (!loads.has(url)) {
    loads.set(url, new Promise((done) => new GLTFLoader().load(url, (g) => done(g.scene), undefined, () => done(null))));
  }
  return loads.get(url)!;
}

function glow(color: string) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 128;
  const g = c.getContext("2d")!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  grd.addColorStop(0, color);
  grd.addColorStop(0.35, color + "88");
  grd.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Star({ plan }: { plan: SectorPlan }) {
  const tex = useMemo(() => glow(plan.star.glow), [plan.star.glow]);
  return (
    <group>
      <mesh>
        <sphereGeometry args={[plan.star.radius, 48, 32]} />
        <meshBasicMaterial color={plan.star.color} />
      </mesh>
      <sprite scale={[plan.star.radius * 6, plan.star.radius * 6, 1]}>
        <spriteMaterial map={tex} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
      </sprite>
      <pointLight color={plan.star.color} intensity={3} distance={40} decay={1.2} />
    </group>
  );
}

function Planet({ p }: { p: SectorPlan["planets"][number] }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * p.speed + p.phase;
    ref.current.position.set(Math.cos(t) * p.orbit, Math.sin(t) * p.orbit * p.tilt, Math.sin(t) * p.orbit);
    ref.current.rotation.y += 0.003;
  });
  const ring = useMemo(() => {
    const pts = Array.from({ length: 97 }, (_, i) => {
      const a = (i / 96) * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * p.orbit, Math.sin(a) * p.orbit * p.tilt, Math.sin(a) * p.orbit);
    });
    return new THREE.BufferGeometry().setFromPoints(pts);
  }, [p.orbit, p.tilt]);
  return (
    <>
      <lineLoop geometry={ring}>
        <lineBasicMaterial color="#3a4a5a" transparent opacity={0.45} />
      </lineLoop>
      <group ref={ref}>
        <mesh>
          <sphereGeometry args={[p.radius, 32, 24]} />
          <meshStandardMaterial color={p.color} roughness={0.85} metalness={0.05} />
        </mesh>
        {p.ring ? (
          <mesh rotation={[Math.PI / 2.4, 0, 0]}>
            <ringGeometry args={[p.radius * 1.4, p.radius * 2.1, 48]} />
            <meshBasicMaterial color={p.color} transparent opacity={0.45} side={THREE.DoubleSide} />
          </mesh>
        ) : null}
      </group>
    </>
  );
}

const _ahead = new THREE.Vector3();
function FlyingShip({ s, onLoaded }: { s: SectorPlan["ships"][number]; onLoaded: () => void }) {
  const ref = useRef<THREE.Group>(null);
  const [model, setModel] = useState<THREE.Object3D | null>(null);
  useEffect(() => {
    let alive = true;
    const file = SECTOR_SHIPS.find((m) => m.id === s.model)?.file ?? SECTOR_SHIPS[0].file;
    void loadShip(file).then((src) => {
      if (!alive || !src) return;
      const o = src.clone(true);
      const box = new THREE.Box3().setFromObject(o);
      const size = box.getSize(new THREE.Vector3());
      const c = box.getCenter(new THREE.Vector3());
      o.position.sub(c);
      const holder = new THREE.Group();
      holder.add(o);
      holder.scale.setScalar(s.size / (Math.max(size.x, size.y, size.z) || 1));
      setModel(holder);
      onLoaded();
    });
    return () => {
      alive = false;
    };
  }, [s.model, s.size, onLoaded]);
  useFrame((state) => {
    if (!ref.current) return;
    const t = state.clock.elapsedTime * s.speed + s.phase;
    const pos = (k: number) => _ahead.set(Math.cos(k) * s.orbit, s.height + Math.sin(k * 2) * 0.1, Math.sin(k) * s.orbit);
    ref.current.position.copy(pos(t));
    // The nose (+z) along the way it flies.
    ref.current.lookAt(pos(t + Math.sign(s.speed) * 0.05));
  });
  return (
    <group ref={ref} name="galia-sector-ship">
      {model ? (
        <primitive object={model} />
      ) : (
        <mesh>
          <coneGeometry args={[s.size * 0.25, s.size, 5]} />
          <meshStandardMaterial color="#9eb6c4" emissive="#9eb6c4" emissiveIntensity={0.3} />
        </mesh>
      )}
    </group>
  );
}

export function SectorCanvas({ plan, title }: { plan: SectorPlan; title: string }) {
  const loaded = useRef(0);
  const reach = Math.max(...plan.planets.map((p) => p.orbit), plan.star.radius * 3);
  useEffect(() => {
    // For checks and the curious: what this sector shows.
    (window as unknown as { __galiaSector?: object }).__galiaSector = { title, planets: plan.planets.length, ships: plan.ships.length, models: 0 };
  }, [plan, title]);
  const onLoaded = useMemo(() => () => {
    loaded.current += 1;
    const w = window as unknown as { __galiaSector?: { models: number } };
    if (w.__galiaSector) w.__galiaSector.models = loaded.current;
  }, []);
  return (
    <Canvas camera={{ position: [0, reach * 0.55, reach * 1.6], fov: 50, near: 0.05, far: 400 }} dpr={[1, 2]}>
      <color attach="background" args={["#05070c"]} />
      <ambientLight intensity={0.7} />
      <directionalLight position={[4, 6, 5]} intensity={1.1} />
      <Stars radius={120} depth={40} count={2500} factor={3} fade />
      <Suspense fallback={null}>
        <Star plan={plan} />
        {plan.planets.map((p, i) => (
          <Planet key={i} p={p} />
        ))}
        {plan.ships.map((s, i) => (
          <FlyingShip key={i} s={s} onLoaded={onLoaded} />
        ))}
      </Suspense>
      <OrbitControls enablePan={false} minDistance={plan.star.radius * 2} maxDistance={reach * 4} />
    </Canvas>
  );
}
