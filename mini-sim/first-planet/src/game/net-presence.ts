import { ConeGeometry, Mesh, MeshBasicMaterial, type Scene } from "three";
const markerFactory = { ConeGeometry, Mesh, MeshBasicMaterial };

type Pose = { position: number[]; quaternion: number[] };
type Presence = Pose & { room: string; scene: Scene; THREE: typeof markerFactory };
type Reader = () => Presence | null;

const active = new Set<Reader>();

export function registerPlanetPresence(planet: string, seed: number, scene: Scene, sample: () => Pose | null) {
  if (!new URLSearchParams(window.location.search).get("bcm_net")) return () => {};
  const host = window as Window & {
    BCMDeepSpaceWarpGetNetFlightSector?: () => { x: number; y: number } | null;
    BCMNetPlanetPresence?: Reader;
  };
  const reader: Reader = () => {
    const sector = host.BCMDeepSpaceWarpGetNetFlightSector?.();
    const pose = sample();
    if (!sector || !pose) return null;
    return { ...pose, room: `planet-${planet}-${sector.x}-${sector.y}-${seed}`, scene, THREE: markerFactory };
  };
  active.add(reader);
  host.BCMNetPlanetPresence = () => {
    for (const read of active) {
      const value = read();
      if (value) return value;
    }
    return null;
  };
  return () => {
    active.delete(reader);
    if (!active.size) delete host.BCMNetPlanetPresence;
  };
}
