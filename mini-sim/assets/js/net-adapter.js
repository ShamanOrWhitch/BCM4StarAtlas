(() => {
  const flag = new URLSearchParams(location.search).get("bcm_net");
  if (!flag) return;

  const roomCode = /^[A-HJ-NP-Z2-9]{6}$/.test(flag.toUpperCase()) ? flag.toUpperCase() : null;

  // A link may name only the room. The server address comes from the site's own settings.
  function roomEndpoint() {
    try {
      const url = new URL(window.BCMMiniSimConfig?.netServer || "");
      const local = url.protocol === "ws:" && url.hostname === "127.0.0.1";
      if ((url.protocol !== "wss:" && !local) || url.username || url.password) return null;
      return `${url.origin.replace(/^http/, "ws")}/ws?mode=flight&room=${roomCode}`;
    } catch {
      return null;
    }
  }

  function endpoint() {
    if (roomCode) return roomEndpoint();
    try {
      const url = new URL(flag);
      if (url.protocol !== "ws:" || url.hostname !== "127.0.0.1" || !url.port ||
          url.username || url.password || url.search || url.hash || !["/", "/ws"].includes(url.pathname)) return null;
      url.pathname = "/ws";
      url.searchParams.set("mode", "flight");
      return url.href;
    } catch {
      return null;
    }
  }

  const url = endpoint();
  const idle = "flight-idle";
  const peers = new Map();
  let socket, pilotId, scene, geometry, material, badge, renderThree;
  let localRoom = idle, requestedRoom, sequence = 0;
  let status = roomCode && !url ? "unavailable" : "offline", rtt = null, nextPing = 0, pingSent = null, lastPong = 0;
  let retryAt = 0, retryDelay = 500, everConnected = false, suspended = false, pilotsInRoom = 0;

  function updateBadge() {
    if (roomCode) window.BCMNetLobby?.room({ status, pilots: pilotsInRoom });
    if (!badge) return;
    const label = { offline: "OFFLINE", reconnecting: "RECONNECTING", connected: "CONNECTED",
      unavailable: "NO SERVER", full: "ROOM FULL" }[status];
    const text = "NET · " + (roomCode ? roomCode + " · " : "") + label + (rtt === null ? "" : ` · ${rtt} ms`);
    if (badge.textContent !== text) badge.textContent = text;
    badge.dataset.bcmNetStatus = status;
  }

  function clearPeers() {
    for (const marker of peers.values()) marker.parent?.remove(marker);
    peers.clear();
  }

  function applySnapshot(message, THREE) {
    if (message.locationId !== localRoom || localRoom === idle || !scene) return;
    const present = new Set();
    for (const peer of message.pilots) {
      if (!peer || typeof peer.id !== "string" || peer.id === pilotId ||
          !Array.isArray(peer.position) || peer.position.length !== 3 || !peer.position.every(Number.isFinite) ||
          !Array.isArray(peer.quaternion) || peer.quaternion.length !== 4 || !peer.quaternion.every(Number.isFinite) ||
          Math.hypot(...peer.quaternion) < 1e-8) continue;
      present.add(peer.id);
      let marker = peers.get(peer.id);
      if (!marker) {
        if (!geometry) {
          if (localRoom.startsWith("tower-")) {
            geometry = new THREE.ConeGeometry(0.27, 0.65, 4);
            geometry.rotateZ(Math.PI);
            geometry.translate(0, 1, 0);
          } else {
            geometry = new THREE.ConeGeometry(0.75, 2.3, 4);
            geometry.rotateX(-Math.PI / 2);
            // Keep the marker in sight when independent arrivals share the same spawn.
            geometry.translate(0, 0.55, -2.6);
          }
          material = new THREE.MeshBasicMaterial({ color: 0x5ef0ff });
        }
        marker = new THREE.Mesh(geometry, material);
        marker.name = "bcm-net-pilot";
        marker.userData.bcmNetPilot = peer.id;
        peers.set(peer.id, marker);
        scene.add(marker);
      }
      marker.position.fromArray(peer.position);
      marker.quaternion.fromArray(peer.quaternion);
    }
    for (const [id, marker] of peers) {
      if (present.has(id)) continue;
      marker.parent?.remove(marker);
      peers.delete(id);
    }
  }

  function locationFor(api) {
    const phase = api.getNetFlightMode();
    const sector = window.BCMDeepSpaceWarpGetNetFlightSector?.();
    if (!phase || !sector) return idle;
    if (sector.x === -40 && sector.y === 30 && phase === "station") return "flight-station";
    return `flight-${sector.x}-${sector.y}`;
  }

  function send(message) {
    if (socket?.readyState !== WebSocket.OPEN) return false;
    if (socket.bufferedAmount >= 64 * 1024) {
      socket.close();
      return false;
    }
    socket.send(JSON.stringify(message));
    return true;
  }

  function connect(now) {
    retryAt = now + retryDelay;
    let opened;
    try { opened = new WebSocket(url); }
    catch { return; }
    socket = opened;
    lastPong = now;
    if (status !== "full") status = everConnected ? "reconnecting" : "offline";
    updateBadge();

    opened.onmessage = (event) => {
      if (opened !== socket || suspended) return;
      let message;
      try { message = JSON.parse(event.data); }
      catch { return; }
      if (message?.type === "welcome") {
        pilotId = message.pilotId;
        everConnected = true;
        status = "connected";
        retryDelay = 500;
        nextPing = 0;
        lastPong = performance.now();
        updateBadge();
      } else if (message?.type === "pong" && pingSent !== null && message.nonce === pingSent) {
        lastPong = performance.now();
        rtt = Math.round(lastPong - pingSent);
        pingSent = null;
        updateBadge();
      } else if (message?.type === "room" && Number.isInteger(message.count)) {
        pilotsInRoom = message.count;
        updateBadge();
      } else if (message?.type === "snapshot" && pilotId && Array.isArray(message.pilots) && renderThree) {
        applySnapshot(message, renderThree);
      }
    };

    opened.onclose = ({ code }) => {
      if (opened !== socket) return;
      socket = pilotId = requestedRoom = undefined;
      rtt = pingSent = null;
      pilotsInRoom = 0;
      clearPeers();
      const full = code === 4001 || code === 4002;
      status = full ? "full" : navigator.onLine && everConnected && !suspended ? "reconnecting" : "offline";
      if (full) retryDelay = 10000;
      retryAt = performance.now() + retryDelay;
      if (!full) retryDelay = Math.min(retryDelay * 2, 4000);
      updateBadge();
    };
  }

  function tick() {
    if (suspended) return;
    const api = window.BCMiniSimAPI;
    const runtime = api?.getRuntime?.();
    const surface = window.BCMNetPlanetPresence?.() || window.BCMTowerAPI?.getNetPresence?.();
    const activeScene = surface?.scene || runtime?.scene;
    if (activeScene !== scene) {
      clearPeers();
      geometry?.dispose();
      material?.dispose();
      geometry = material = undefined;
      scene = activeScene;
      renderThree = surface?.THREE || window.THREE;
    }
    if (!badge && runtime?.root) {
      badge = document.createElement("output");
      badge.className = "bcm-mini-sim-status bcm-mini-sim-net-status";
      badge.setAttribute("aria-live", "off");
      runtime.root.querySelector(".bcm-mini-sim-status")?.after(badge);
      updateBadge();
    }
    const current = surface?.room || (runtime?.running && api.getNetFlightMode ? locationFor(api) : idle);
    if (current !== localRoom) {
      localRoom = current;
      clearPeers();
    }
    const now = performance.now();
    if (!url || !navigator.onLine) return;
    if (!socket) {
      // With a code the room opens already in the menu: friends see each other arrive before the flight.
      if ((roomCode || surface || runtime?.running) && now >= retryAt) connect(now);
      return;
    }
    if (now - lastPong > 15000) {
      socket.close();
      return;
    }
    if (!pilotId) return;
    if (localRoom !== requestedRoom && send({ type: "travel", locationId: localRoom })) requestedRoom = localRoom;
    if (pingSent === null && now >= nextPing && send({ type: "ping", nonce: now })) {
      pingSent = now;
      nextPing = now + 2000;
    }
    if (requestedRoom !== idle && localRoom === requestedRoom) {
      send({ type: "flight:pose", sequence: sequence++, locationId: localRoom,
        position: surface?.position || runtime.ship.position.toArray(),
        quaternion: surface?.quaternion || runtime.ship.quaternion.toArray() });
    }
  }

  window.addEventListener("offline", () => {
    status = "offline";
    rtt = null;
    clearPeers();
    socket?.close();
    updateBadge();
  });
  window.addEventListener("online", () => { retryAt = 0; });
  window.addEventListener("pagehide", () => {
    suspended = true;
    clearPeers();
    socket?.close();
  });
  window.addEventListener("pageshow", () => { suspended = false; });
  window.setInterval(tick, 100);
})();
