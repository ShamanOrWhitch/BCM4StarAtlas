// Owner 17.12 «стыки дороги … у арки»; the plate seen hanging over the road behind the arch
// on Fable and Opus (19.12). Arena's lap_gate.glb (T-14, the same geometry on every planet)
// carries a small sign on the back of the beam: its "wet" plate stops 0.5 m below the
// beam's underside strip, so it floats in the air, and its "trim" emblem was authored
// lying flat, a yellow oval sticking out of the plate. These fix the arrays of the loaded
// file before it is baked: the plate reaches the beam, the emblem stands on its face.
// No THREE here: plain position/normal arrays, so the test reads the real file.

type Arr = { length: number; [i: number]: number };

/** Half-width of the sign plate in the file (the beam strip runs to ±6.2 m). */
const PLATE_HALF = 0.85;

function plateBounds(position: Arr) {
  let stripBottom = Infinity, top = -Infinity, bottom = Infinity, back = Infinity;
  for (let i = 0; i < position.length; i += 3) {
    const x = position[i], y = position[i + 1], z = position[i + 2];
    if (Math.abs(x) > PLATE_HALF + 0.1) stripBottom = Math.min(stripBottom, y);
    else { top = Math.max(top, y); bottom = Math.min(bottom, y); back = Math.min(back, z); }
  }
  return { stripBottom, top, bottom, back };
}

/** The sign plate ("wet"): its top edge moved up to the beam strip. Returns the plate box after the fix, or null. */
export function seatGatePlate(position: Arr) {
  const b = plateBounds(position);
  if (!Number.isFinite(b.stripBottom) || !Number.isFinite(b.top) || b.stripBottom <= b.top) return null;
  const gap = b.stripBottom - b.top;
  if (gap > 0.02 && gap < 1.5) {
    for (let i = 0; i < position.length; i += 3) {
      if (Math.abs(position[i]) <= PLATE_HALF + 0.1 && Math.abs(position[i + 1] - b.top) < 1e-3) position[i + 1] = b.stripBottom;
    }
  }
  return { top: b.stripBottom, bottom: b.bottom, back: b.back };
}

/**
 * The emblem ("trim"): a flat oval (thin in y, long in z) turned 90° about x so it stands
 * upright, centred on the plate and laid just behind its back face. Normals turn with it.
 */
export function standGateEmblem(position: Arr, normal: Arr | null, plate: { top: number; bottom: number; back: number }) {
  let minY = Infinity, maxY = -Infinity, minZ = Infinity, maxZ = -Infinity;
  for (let i = 0; i < position.length; i += 3) {
    minY = Math.min(minY, position[i + 1]); maxY = Math.max(maxY, position[i + 1]);
    minZ = Math.min(minZ, position[i + 2]); maxZ = Math.max(maxZ, position[i + 2]);
  }
  const thick = maxY - minY, long = maxZ - minZ;
  if (!(thick < 0.15 && long > thick * 3)) return false; // already upright
  const cy = (minY + maxY) / 2, cz = (minZ + maxZ) / 2;
  const toY = (plate.top + plate.bottom) / 2, toZ = plate.back - thick / 2 - 0.004;
  for (let i = 0; i < position.length; i += 3) {
    const y = position[i + 1] - cy, z = position[i + 2] - cz;
    // Rx(90°): y' = -z, z' = y
    position[i + 1] = toY - z;
    position[i + 2] = toZ + y;
  }
  if (normal) {
    for (let i = 0; i < normal.length; i += 3) {
      const ny = normal[i + 1], nz = normal[i + 2];
      normal[i + 1] = -nz;
      normal[i + 2] = ny;
    }
  }
  return true;
}
