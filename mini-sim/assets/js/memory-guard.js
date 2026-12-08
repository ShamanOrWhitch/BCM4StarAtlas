/*
 * BCMMemoryGuard — how much the game may keep in memory now (owner 29.11.2026: "главное, чтобы игра следила
 * за памятью RAM; если мало осталось — от самых старых потихоньку пусть исчезают из кеша мёртвые GLB").
 *
 * A page cannot see the free RAM of the machine. What it can read:
 *   - performance.memory (Chrome, Edge): the JS heap in use and its limit;
 *   - navigator.deviceMemory (Chrome, Edge, Android): the device's RAM class in GB (0.25 … 8).
 * pressure() turns that into 0 (plenty) … 1 (nearly out); keep(n) says how many of n optional things to keep.
 * A browser that tells nothing gets pressure 0: an unknown reading never starves the game.
 * GPU memory is not visible to a page at all; models are let go by their age (lru) under pressure.
 *
 *   BCMMemoryGuard.pressure()            the page's own reading
 *   BCMMemoryGuard.keep(30, 4)           how many of 30 to keep, at least 4
 *   BCMMemoryGuard.lru({ dispose })      a cache whose oldest unused entries can be let go: evict(n, inUse)
 *   BCMMemoryGuard.sectorsToDrop(here, keys)   cached sectors more than 3 away: let them go
 *   BCMMemoryGuard.create({ performance, navigator })   the same over given readings
 *   BCMMemoryGuard.warpBrokenRocks()     recently destroyed rock keys, capped per Warp sector
 */
(function (root) {
  "use strict";

  var WARP_BROKEN_ROCK_LIMIT = 5000;

  function create(env) {
    var e = env || {};
    function reading() {
      var perf = e.performance || null;
      var mem = perf && perf.memory ? perf.memory : null;
      var used = mem ? Number(mem.usedJSHeapSize) || 0 : 0;
      var limit = mem ? Number(mem.jsHeapSizeLimit) || 0 : 0;
      var nav = e.navigator || null;
      var deviceGB = nav && isFinite(Number(nav.deviceMemory)) && Number(nav.deviceMemory) > 0 ? Number(nav.deviceMemory) : null;
      return { used: used, limit: limit, heap: limit > 0 ? used / limit : null, deviceGB: deviceGB };
    }
    function pressure() {
      var r = reading();
      // The heap: nothing below 60% used, then up to 1 at 90%.
      var heap = r.heap == null ? 0 : Math.max(0, Math.min(1, (r.heap - 0.6) / 0.3));
      // The device: a small one is careful from the start.
      var device = r.deviceGB == null ? 0 : r.deviceGB <= 1 ? 0.7 : r.deviceGB <= 2 ? 0.5 : r.deviceGB <= 4 ? 0.25 : 0;
      return Math.max(heap, device);
    }
    function keep(n, min) {
      var floor = typeof min === "number" ? min : 4;
      var count = Math.round(Number(n) * (1 - 0.8 * pressure()));
      return Math.max(Math.min(floor, Number(n)), Math.min(Number(n), count));
    }
    return { reading: reading, pressure: pressure, keep: keep };
  }

  /** A cache that remembers when each entry was last used; evict lets the oldest unused ones go. */
  function lru(opts) {
    var o = opts || {};
    var map = new Map();
    return {
      has: function (key) { return map.has(key); },
      get: function (key) {
        if (!map.has(key)) return undefined;
        var value = map.get(key);
        map.delete(key);
        map.set(key, value);
        return value;
      },
      set: function (key, value) {
        map.delete(key);
        map.set(key, value);
        return value;
      },
      size: function () { return map.size; },
      /** Let up to n of the least recently used entries go, skipping those inUse(key) says are shown. */
      evict: function (n, inUse) {
        var gone = [];
        // Map iteration visits entries in recency order because get/set move a key to the end.
        // Callbacks may touch the cache. Keep the original order for that eviction.
        var entries = inUse || o.dispose ? Array.from(map) : map;
        for (var entry of entries) {
          if (gone.length >= n) break;
          var key = entry[0];
          if (inUse && inUse(key)) continue;
          map.delete(key);
          if (o.dispose) o.dispose(key, entry[1]);
          gone.push(key);
        }
        return gone;
      }
    };
  }

  function warpBrokenRocks() {
    var sectors = new Map();
    return {
      has: function (sectorId, key) {
        var cache = sectors.get(sectorId);
        return !!cache && cache.get(key) === true;
      },
      add: function (sectorId, key) {
        var cache = sectors.get(sectorId);
        if (!cache) {
          cache = lru();
          sectors.set(sectorId, cache);
        }
        cache.set(key, true);
        if (cache.size() > WARP_BROKEN_ROCK_LIMIT) cache.evict(1);
      },
      size: function (sectorId) {
        var cache = sectors.get(sectorId);
        return cache ? cache.size() : 0;
      },
      clear: function () { sectors.clear(); }
    };
  }

  /**
   * Sectors to let go (owner 29.11.2026: "отлёт далее чем на 3 сектора пусть тоже чистит кеш"): every cached
   * sector key "x,y" more than `radius` (3) sectors away from the ship's sector on either axis.
   */
  function sectorsToDrop(current, cachedKeys, radius) {
    var r = typeof radius === "number" ? radius : 3;
    var cx = Number(current && current.x), cy = Number(current && current.y);
    return (cachedKeys || []).filter(function (key) {
      var parts = String(key).split(",");
      var x = Number(parts[0]), y = Number(parts[1]);
      if (!isFinite(x) || !isFinite(y)) return false;
      return Math.max(Math.abs(x - cx), Math.abs(y - cy)) > r;
    });
  }

  var page = create({
    performance: typeof performance !== "undefined" ? performance : null,
    navigator: typeof navigator !== "undefined" ? navigator : null
  });
  var api = {
    create: create, lru: lru, sectorsToDrop: sectorsToDrop, pressure: page.pressure, keep: page.keep, reading: page.reading,
    warpBrokenRocks: warpBrokenRocks, WARP_BROKEN_ROCK_LIMIT: WARP_BROKEN_ROCK_LIMIT
  };
  root.BCMMemoryGuard = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof window !== "undefined" ? window : globalThis);
