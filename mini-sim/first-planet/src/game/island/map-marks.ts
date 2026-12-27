// Projected coordinates are in canvas pixels, not CSS pixels. Keep partially
// clipped symbols and one extra pixel for antialiasing along the border.
export function onMap(canvas: {width:number; height:number}, x:number, y:number, radius:number) {
  const pad = radius + 1;
  return x >= -pad && y >= -pad && x <= canvas.width + pad && y <= canvas.height + pad;
}
