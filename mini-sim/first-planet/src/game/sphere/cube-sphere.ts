type Direction = { x: number; y: number; z: number };
type Point = [number, number, number];

// Integer coordinates keep even the centres of the smallest tiles exact.
// All six quadtrees share this lattice, including the twelve cube edges.
const N = 256;
const stride = 2 * N + 1;
const key = ([x,y,z]: Point) => (x * stride + y) * stride + z;
const mid = (a: Point, b: Point): Point => [(a[0]+b[0])/2, (a[1]+b[1])/2, (a[2]+b[2])/2];

export function cubeSphere(focus: Direction) {
  const vertices: Direction[] = [], indices: number[] = [];
  const ids = new Map<number, number>();
  function vertex(p: Point) {
    const k = key(p), known = ids.get(k);
    if (known !== undefined) return known;
    const [x,y,z] = p, length = Math.hypot(x,y,z);
    ids.set(k, vertices.length);
    return vertices.push({x:x/length, y:y/length, z:z/length}) - 1;
  }

  const tiles: Point[][] = [];
  for (let axis = 0; axis < 3; axis++) for (const sign of [-1, 1]) {
    const point = (u: number, v: number): Point =>
      axis === 0 ? [sign*N,u,v] : axis === 1 ? [v,sign*N,u] : [u,v,sign*N];
    const visit = (u: number, v: number, size: number) => {
      const half = size/2;
      const [x,y,z] = point(u+half,v+half), r = Math.hypot(x,y,z);
      const distance = Math.hypot(x-r*focus.x, y-r*focus.y, z-r*focus.z);
      if (size > 32 || (size > 2 && distance < 5*size)) {
        for (const du of [0,half]) for (const dv of [0,half]) visit(u+du,v+dv,half);
        return;
      }
      const corners = [point(u,v),point(u+size,v),point(u+size,v+size),point(u,v+size)];
      corners.forEach(vertex);
      tiles.push(sign > 0 ? corners : corners.reverse());
    };
    visit(-N,-N,2*N);
  }

  // A coarse tile must use every corner introduced along its edge by a
  // finer neighbour. Fan triangles share those vertices and their normals.
  const corners = new Set(ids.keys());
  function edge(center: number, a: Point, b: Point) {
    const m = mid(a,b);
    if (corners.has(key(m))) {
      edge(center,a,m);
      edge(center,m,b);
    } else indices.push(center,vertex(a),vertex(b));
  }
  for (const tile of tiles) {
    const center = vertex(mid(tile[0],tile[2]));
    tile.forEach((p,i) => edge(center,p,tile[(i+1)%4]));
  }
  return { vertices, indices };
}
