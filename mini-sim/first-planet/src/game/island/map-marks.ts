// Projected coordinates are in canvas pixels, not CSS pixels. Keep partially
// clipped symbols and one extra pixel for antialiasing along the border.
export function onMap(canvas: {width:number; height:number}, x:number, y:number, radius:number) {
  const pad = radius + 1;
  return x >= -pad && y >= -pad && x <= canvas.width + pad && y <= canvas.height + pad;
}

// One cache per scene. A remounted HUD gets a fresh backing store even when
// its dimensions match. The Opus overlay also has moving enemies and sparks.
export function mapChanged() {
  let last: HTMLCanvasElement | undefined;
  let width = 0, height = 0, px = 0, pz = 0, angle = 0;
  let markX: number | undefined, markZ: number | undefined;
  return (canvas: HTMLCanvasElement, x: number, z: number, yaw: number,
          cargo: { x: number; z: number } | null | undefined) => {
    if (last === canvas && width === canvas.width && height === canvas.height &&
        px === x && pz === z && angle === yaw && markX === cargo?.x && markZ === cargo?.z) return false;
    last = canvas;
    width = canvas.width;
    height = canvas.height;
    px = x;
    pz = z;
    angle = yaw;
    markX = cargo?.x;
    markZ = cargo?.z;
    return true;
  };
}
