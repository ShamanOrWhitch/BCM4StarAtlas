/**
 * BUG-052 (owner 03.12.2026): "карта … должна быть самостоятельной … с отдельной возможностью заглянуть в разные сектора,
 * как у нас было организовано ранее, — сферами и летающими корабликами". What a SAGE sector looks like in 3D, from its
 * star (kind, size) and its place: the star, its planets as spheres on orbits, ships flying. The same on every visit.
 * Pure: the scene (components/cartograph/sector-view.tsx) draws it.
 */
import type { SageStar } from "./sage-plane";

/** Ships of the repository (mini-sim/assets/mesh/ships/catalog.json): light flight models whose nose is +z. */
export const SECTOR_SHIPS = [
  { id: "shipit", file: "small/calico_shipit/shipit_black_flight.glb" },
  { id: "rainbow-chi", file: "small/rainbow_chi_photoli/rainbow_chi.glb" },
  { id: "imp-tip", file: "small/imp_tip_wings/imp_orange_flight.glb" },
  { id: "rayfam", file: "small/rayfam/rayfam_black_gold_flight.glb" },
  { id: "pearce-x6", file: "small/pearce_x6/x6_blue_flight.glb" },
  { id: "earp", file: "small/earp/earp_blue_flight.glb" },
  { id: "meditech", file: "small/meditech/medtech_orange_flight.glb" },
] as const;

/** The star by its spectral kind (SAGE: 0 white dwarf, 1 red dwarf, 2 solar, 3 hot blue, 4 red giant). */
const STAR_LOOK: Record<number, { color: string; glow: string; scale: number }> = {
  0: { color: "#eef2ff", glow: "#c9d6ff", scale: 0.55 },
  1: { color: "#ff7a4a", glow: "#ff5a2a", scale: 0.75 },
  2: { color: "#ffe9a8", glow: "#ffd36a", scale: 1 },
  3: { color: "#9cc8ff", glow: "#5a9cff", scale: 1.25 },
  4: { color: "#ff6040", glow: "#ff3a1a", scale: 1.7 },
};
const PLANET_COLORS = ["#8a6a4a", "#5a7a9a", "#9a8a6a", "#4a8a6a", "#b06a4a", "#7a6a9a", "#c8b89a", "#3a6a8a", "#a04a3a", "#6a8a4a"];

export type SectorPlan = {
  star: { color: string; glow: string; radius: number; name: string };
  planets: Array<{ radius: number; orbit: number; color: string; speed: number; phase: number; tilt: number; ring: boolean }>;
  ships: Array<{ model: (typeof SECTOR_SHIPS)[number]["id"]; orbit: number; speed: number; phase: number; height: number; size: number }>;
};

function seeded(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sectorPlan(star: Pick<SageStar, "x" | "y" | "kind" | "size" | "name">): SectorPlan {
  const rand = seeded(((star.x + 97) * 7919) ^ ((star.y + 97) * 104729) ^ (star.size | 0));
  const look = STAR_LOOK[star.kind] ?? STAR_LOOK[2];
  const radius = 0.55 * look.scale * (0.85 + Math.min(1, (star.size || 8000) / 20000) * 0.3);
  const planets: SectorPlan["planets"] = [];
  const n = 1 + Math.floor(rand() * 5);
  let orbit = radius * 2.2;
  for (let i = 0; i < n; i += 1) {
    orbit += 0.45 + rand() * 0.6;
    planets.push({
      radius: 0.08 + rand() * 0.22,
      orbit,
      color: PLANET_COLORS[Math.floor(rand() * PLANET_COLORS.length)],
      speed: (0.05 + rand() * 0.12) * (rand() < 0.15 ? -1 : 1),
      phase: rand() * Math.PI * 2,
      tilt: (rand() - 0.5) * 0.3,
      ring: rand() < 0.25,
    });
  }
  const ships: SectorPlan["ships"] = [];
  const m = 3 + Math.floor(rand() * 5);
  for (let i = 0; i < m; i += 1) {
    ships.push({
      model: SECTOR_SHIPS[Math.floor(rand() * SECTOR_SHIPS.length)].id,
      orbit: radius * 2 + 0.6 + rand() * (orbit - radius * 2),
      speed: (0.12 + rand() * 0.25) * (rand() < 0.5 ? -1 : 1),
      phase: rand() * Math.PI * 2,
      height: (rand() - 0.5) * 0.9,
      size: 0.32 + rand() * 0.16,
    });
  }
  return { star: { color: look.color, glow: look.glow, radius, name: star.name }, planets, ships };
}
