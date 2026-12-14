/* BCM4SA Warp sector math — CPU-only, browser/THREE independent. */
(function (root) {
  "use strict";

  var CELL_SIZE = 180;
  var LOAD_MARGIN = 60;
  var UNLOAD_MARGIN = 120;
  var DEFAULT_SHIP_RADIUS = 2.5;
  var DEFAULT_CAMERA_FAR = 400;
  var ROCK_BUDGET = 765;
  var ASTEROID_FIELD_BUDGET = 2125;
  var TAU = Math.PI * 2;

  function finiteNumber(value, fallback) {
    var n = Number(value);
    return Number.isFinite(n) ? n : fallback;
  }

  function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
  }

  function vector(value, fallback) {
    var s = value || fallback || {};
    return {
      x: finiteNumber(s.x, 0),
      y: finiteNumber(s.y, 0),
      z: finiteNumber(s.z, 0)
    };
  }

  function add(a, b) {
    return { x: a.x + b.x, y: a.y + b.y, z: a.z + b.z };
  }

  function subtract(a, b) {
    return { x: a.x - b.x, y: a.y - b.y, z: a.z - b.z };
  }

  function scale(a, n) {
    return { x: a.x * n, y: a.y * n, z: a.z * n };
  }

  function dot(a, b) {
    return a.x * b.x + a.y * b.y + a.z * b.z;
  }

  function length(a) {
    return Math.sqrt(dot(a, a));
  }

  /* 32-bit avalanche mixer. Negative sector numbers intentionally wrap as uint32. */
  function mix32(value) {
    var x = Number(value) >>> 0;
    x ^= x >>> 16;
    x = Math.imul(x, 0x7feb352d);
    x ^= x >>> 15;
    x = Math.imul(x, 0x846ca68b);
    x ^= x >>> 16;
    return x >>> 0;
  }

  function hashSeed(value) {
    var text = String(value);
    var hash = 2166136261;
    for (var i = 0; i < text.length; i += 1) {
      hash ^= text.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    return mix32(hash) || 1;
  }

  function randomFrom(seed) {
    var state = (Number(seed) >>> 0) || 1;
    return function () {
      state += 0x6D2B79F5;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function cellAt(position) {
    return {
      x: Math.floor(position.x / CELL_SIZE) || 0,
      y: Math.floor(position.y / CELL_SIZE) || 0,
      z: Math.floor(position.z / CELL_SIZE) || 0
    };
  }

  function cellKey(x, y, z) { return x + ":" + y + ":" + z; }

  function rockKey(sectorId, cell, index) {
    return sectorId + ":" + cellKey(cell.x, cell.y, cell.z) + ":" + index;
  }

  function axisGap(position, cellIndex) {
    var min = cellIndex * CELL_SIZE;
    return Math.max(min - position, position - (min + CELL_SIZE), 0);
  }

  function cellDistanceSquared(position, x, y, z) {
    return axisGap(position.x, x) ** 2 + axisGap(position.y, y) ** 2 + axisGap(position.z, z) ** 2;
  }

  function planCells(resident, position, far) {
    var load = [], unload = [];
    var inner = far + LOAD_MARGIN;
    var outer = far + UNLOAD_MARGIN;
    var minX = Math.floor((position.x - inner) / CELL_SIZE);
    var maxX = Math.floor((position.x + inner) / CELL_SIZE);
    var minY = Math.floor((position.y - inner) / CELL_SIZE);
    var maxY = Math.floor((position.y + inner) / CELL_SIZE);
    var minZ = Math.floor((position.z - inner) / CELL_SIZE);
    var maxZ = Math.floor((position.z + inner) / CELL_SIZE);
    if (![minX, maxX, minY, maxY, minZ, maxZ].every(Number.isSafeInteger)) return { load: load, unload: unload };
    resident.forEach(function (cell, key) {
      if (cellDistanceSquared(position, cell.x, cell.y, cell.z) > outer * outer) unload.push(key);
    });
    for (var x = minX; x <= maxX; x += 1) {
      for (var y = minY; y <= maxY; y += 1) {
        for (var z = minZ; z <= maxZ; z += 1) {
          if (cellDistanceSquared(position, x, y, z) >= inner * inner) continue;
          var key = cellKey(x, y, z);
          if (!resident.has(key)) load.push({ x: x || 0, y: y || 0, z: z || 0, key: key });
        }
      }
    }
    return { load: load, unload: unload };
  }

  function nearbyCells(resident, position) {
    var center = cellAt(position);
    var cells = [];
    for (var x = center.x - 1; x <= center.x + 1; x += 1) {
      for (var y = center.y - 1; y <= center.y + 1; y += 1) {
        for (var z = center.z - 1; z <= center.z + 1; z += 1) {
          var cell = resident.get(cellKey(x, y, z));
          if (cell) cells.push(cell);
        }
      }
    }
    return cells;
  }

  // Every instance is keyed independently, including its template choice.
  function rockForCell(sectorSeed, cell, index, profile) {
    var seed = mix32(sectorSeed ^ Math.imul(cell.x, 0x9e3779b1) ^ Math.imul(cell.y, 0x85ebca77) ^
      Math.imul(cell.z, 0xc2b2ae3d) ^ Math.imul(index + 1, 0x27d4eb2f));
    var random = randomFrom(seed);
    return {
      x: (cell.x + random()) * CELL_SIZE,
      y: (cell.y + random()) * CELL_SIZE,
      z: (cell.z + random()) * CELL_SIZE,
      rotationX: random() * TAU,
      rotationY: random() * TAU,
      rotationZ: random() * TAU,
      radius: profile.size[0] + random() * (profile.size[1] - profile.size[0]),
      model: profile.models[Math.floor(random() * profile.models.length)]
    };
  }

  function componentSpheresFromGeometry(positions, indices, epsilon) {
    var source = positions && positions.array ? positions.array : positions;
    if (!source || typeof source.length !== "number") return [];
    var vertexCount = Math.floor(source.length / 3);
    if (vertexCount < 3) return [];

    var eps = Math.max(1e-7, finiteNumber(epsilon, 1e-4));
    var canonical = new Int32Array(vertexCount);
    var canonicalPositions = [];
    var keyToCanonical = new Map();

    for (var vertex = 0; vertex < vertexCount; vertex += 1) {
      var x = finiteNumber(source[vertex * 3], 0);
      var y = finiteNumber(source[vertex * 3 + 1], 0);
      var z = finiteNumber(source[vertex * 3 + 2], 0);
      var key = Math.round(x / eps) + "," + Math.round(y / eps) + "," + Math.round(z / eps);
      var id = keyToCanonical.get(key);
      if (id == null) {
        id = canonicalPositions.length;
        keyToCanonical.set(key, id);
        canonicalPositions.push({ x: x, y: y, z: z });
      }
      canonical[vertex] = id;
    }

    var uniqueCount = canonicalPositions.length;
    if (uniqueCount < 3) return [];
    var parent = new Int32Array(uniqueCount);
    var rank = new Uint8Array(uniqueCount);
    for (var init = 0; init < uniqueCount; init += 1) parent[init] = init;

    function find(a) {
      var node = a;
      while (parent[node] !== node) {
        parent[node] = parent[parent[node]];
        node = parent[node];
      }
      return node;
    }

    function union(a, b) {
      var ra = find(a);
      var rb = find(b);
      if (ra === rb) return;
      if (rank[ra] < rank[rb]) parent[ra] = rb;
      else if (rank[ra] > rank[rb]) parent[rb] = ra;
      else {
        parent[rb] = ra;
        rank[ra] += 1;
      }
    }

    var indexSource = indices && indices.array ? indices.array : indices;
    var triangleCount = indexSource && typeof indexSource.length === "number"
      ? Math.floor(indexSource.length / 3)
      : Math.floor(vertexCount / 3);

    for (var tri = 0; tri < triangleCount; tri += 1) {
      var ia = indexSource ? Math.floor(indexSource[tri * 3]) : tri * 3;
      var ib = indexSource ? Math.floor(indexSource[tri * 3 + 1]) : tri * 3 + 1;
      var ic = indexSource ? Math.floor(indexSource[tri * 3 + 2]) : tri * 3 + 2;
      if (ia < 0 || ib < 0 || ic < 0 ||
          ia >= vertexCount || ib >= vertexCount || ic >= vertexCount) continue;
      var a = canonical[ia];
      var b = canonical[ib];
      var c = canonical[ic];
      union(a, b);
      union(b, c);
    }

    var groups = new Map();
    for (var p = 0; p < uniqueCount; p += 1) {
      var componentRoot = find(p);
      var group = groups.get(componentRoot);
      if (!group) {
        group = [];
        groups.set(componentRoot, group);
      }
      group.push(canonicalPositions[p]);
    }

    var spheres = [];
    groups.forEach(function (points) {
      if (points.length < 3) return;
      var center = { x: 0, y: 0, z: 0 };
      points.forEach(function (point) {
        center.x += point.x;
        center.y += point.y;
        center.z += point.z;
      });
      center.x /= points.length;
      center.y /= points.length;
      center.z /= points.length;

      var radiusSq = 0;
      points.forEach(function (point) {
        var dx = point.x - center.x;
        var dy = point.y - center.y;
        var dz = point.z - center.z;
        radiusSq = Math.max(radiusSq, dx * dx + dy * dy + dz * dz);
      });
      spheres.push({
        center: center,
        radius: Math.sqrt(radiusSq) + eps,
        vertexCount: points.length
      });
    });

    spheres.sort(function (a, b) {
      if (a.center.x !== b.center.x) return a.center.x - b.center.x;
      if (a.center.y !== b.center.y) return a.center.y - b.center.y;
      return a.center.z - b.center.z;
    });
    return spheres;
  }

  function templateExtentFromSpheres(spheres) {
    var extent = 0;
    (spheres || []).forEach(function (sphere) {
      var center = vector(sphere && sphere.center);
      var radius = Math.max(0, finiteNumber(sphere && sphere.radius, 0));
      extent = Math.max(extent, length(center) + radius);
    });
    return extent;
  }

  function closestPointOnSegment(point, start, end) {
    var p = vector(point);
    var a = vector(start);
    var b = vector(end);
    var ab = subtract(b, a);
    var denominator = dot(ab, ab);
    var t = denominator > 1e-12 ? clamp(dot(subtract(p, a), ab) / denominator, 0, 1) : 0;
    return {
      t: t,
      point: add(a, scale(ab, t))
    };
  }

  function axialDistanceToSegment(axial, startAxial, endAxial) {
    var min = Math.min(startAxial, endAxial);
    var max = Math.max(startAxial, endAxial);
    if (axial < min) return min - axial;
    if (axial > max) return axial - max;
    return 0;
  }

  function sweepSphere(start, end, sphereCenter, combinedRadius) {
    var radius = Math.max(0, finiteNumber(combinedRadius, 0));
    var center = vector(sphereCenter);
    var a = vector(start);
    var b = vector(end);
    var depthGap = axialDistanceToSegment(center.z, a.z, b.z);
    if (depthGap > radius) {
      return { hit: false, broadphase: false, depthGap: depthGap };
    }

    var closest = closestPointOnSegment(center, a, b);
    var delta = subtract(closest.point, center);
    var distanceSq = dot(delta, delta);
    var hit = distanceSq <= radius * radius;
    var distance = Math.sqrt(distanceSq);
    // Earliest contact, not closest approach: a central hit must rebound
    // opposite the incoming velocity, and nearer surfaces must win.
    var travel = subtract(b, a);
    var travelSq = dot(travel, travel);
    var startDelta = subtract(a, center);
    if (hit && travelSq > 1e-12) {
      var c = dot(startDelta, startDelta) - radius * radius;
      var h = dot(startDelta, travel);
      var t = c <= 0 ? 0 : clamp((-h - Math.sqrt(Math.max(0, h*h - travelSq*c))) / travelSq, 0, 1);
      closest = { t: t, point: add(a, scale(travel, t)) };
      delta = subtract(closest.point, center);
    }
    var contactDistance = length(delta);
    var normal = contactDistance > 1e-9 ? scale(delta, 1 / contactDistance)
      : travelSq > 1e-12 ? scale(travel, -1 / Math.sqrt(travelSq)) : { x: 1, y: 0, z: 0 };
    return {
      hit: hit,
      broadphase: true,
      t: closest.t,
      point: closest.point,
      normal: normal,
      distance: distance,
      penetration: Math.max(0, radius - distance),
      depthGap: depthGap,
      radius: radius
    };
  }

  var api = {
    CELL_SIZE: CELL_SIZE,
    LOAD_MARGIN: LOAD_MARGIN,
    UNLOAD_MARGIN: UNLOAD_MARGIN,
    DEFAULT_SHIP_RADIUS: DEFAULT_SHIP_RADIUS,
    DEFAULT_CAMERA_FAR: DEFAULT_CAMERA_FAR,
    ROCK_BUDGET: ROCK_BUDGET,
    ASTEROID_FIELD_BUDGET: ASTEROID_FIELD_BUDGET,
    cellAt: cellAt,
    cellKey: cellKey,
    rockKey: rockKey,
    hashSeed: hashSeed,
    cellDistanceSquared: cellDistanceSquared,
    planCells: planCells,
    nearbyCells: nearbyCells,
    rockForCell: rockForCell,
    componentSpheresFromGeometry: componentSpheresFromGeometry,
    templateExtentFromSpheres: templateExtentFromSpheres,
    sweepSphere: sweepSphere
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.BCMWarpSectorCore = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
