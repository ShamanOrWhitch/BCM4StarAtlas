(() => {
  const flag = new URLSearchParams(location.search).get("bcm_net");
  if (!flag) return;

  const roomCode = /^[A-HJ-NP-Z2-9]{6}$/.test(flag.toUpperCase()) ? flag.toUpperCase() : null;

  // N6: a random sign of this browser. After a cut the server knows by it whose silent double to take away.
  function pilotKey() {
    const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => (n & 31).toString(32)).join("");
    try {
      let key = localStorage.getItem("bcm-net-pilot");
      if (!/^[a-v0-9]{16}$/.test(key || "")) localStorage.setItem("bcm-net-pilot", key = fresh());
      return key;
    } catch {
      return fresh();
    }
  }

  // A link may name only the room. The server address comes from the site's own settings.
  function roomEndpoint() {
    try {
      const url = new URL(window.BCMMiniSimConfig?.netServer || "");
      const local = url.protocol === "ws:" && url.hostname === "127.0.0.1";
      if ((url.protocol !== "wss:" && !local) || url.username || url.password) return null;
      return `${url.origin.replace(/^http/, "ws")}/ws?mode=flight&room=${roomCode}&pilot=${pilotKey()}`;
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
  // IDEA-159, N3: who flies what (id -> { shipId, shipFile, name }), and the last call to follow a friend into Warp.
  const ships = new Map();
  // N4: the hull of each friend in a shared battle, and what this pilot last told the pirates about their own ship.
  const hulls = new Map();
  let guardSent = "";
  let shipSent = "", warpSent = "", call = null, callNode = null, lastFrame = 0;
  let retryAt = 0, retryDelay = 500, everConnected = false, suspended = false, pilotsInRoom = 0, lost = false;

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
    for (const marker of peers.values()) dropPeer(marker);
    peers.clear();
  }

  // Two ships that start from one berth would stand inside each other. The picture of the friend's ship steps aside:
  // ahead and to the right for one pilot, to the left for the other. The marker itself keeps the true place.
  function berthStep(apart, room) {
    return Math.max(0, room - apart);
  }

  function dressPeer(id, marker, THREE, api) {
    const ship = ships.get(id);
    if (!ship) return null;
    let friend = marker.userData.friend;
    const key = ship.shipId + "|" + ship.shipFile;
    if (friend && friend.key !== key) {
      if (friend.hull) api.disposePeerHull(friend.hull);
      friend.holder.parent?.remove(friend.holder);
      friend.node.remove();
      friend = marker.userData.friend = null;
    }
    if (!friend) {
      const own = api.getRuntime().ship.quaternion;
      friend = marker.userData.friend = { key, holder: new THREE.Group(), node: document.createElement("div"),
        shown: marker.position.clone(), turn: marker.quaternion.clone(), asked: false, retry: 0, hull: null, spec: null,
        side: new THREE.Vector3(pilotId < id ? 0.3 : -0.3, 0, -0.95).applyQuaternion(own) };
      marker.add(friend.holder);
      friend.node.className = "bcm-flight-goal bcm-net-friend";
      friend.node.innerHTML = '<i class="bcm-flight-goal-ring"></i><i class="bcm-flight-goal-arrow">➤</i><span></span>';
      api.getRuntime().root.appendChild(friend.node);
    }
    if (!friend.asked && performance.now() >= friend.retry) {
      const spec = api.loadPeerHull(ship.shipId, ship.shipFile, (hull) => {
        if (!hull) return;
        // The friend may have left or changed the ship while the model was on its way.
        if (marker.userData.friend !== friend) { api.disposePeerHull(hull); return; }
        friend.hull = hull;
        // From behind and away from the sun a hull is black on black; a little light of its own keeps the friend in sight.
        hull.traverse((node) => {
          for (const paint of node.isMesh ? [node.material].flat() : []) {
            if (!paint?.emissive || paint.emissive.getHex() || paint.emissiveMap) continue;
            paint.emissive.copy(paint.color).multiplyScalar(0.22);
            paint.emissiveMap = paint.map || null;
            paint.needsUpdate = true;
          }
        });
        friend.holder.add(hull);
        // The cone stays only for a friend whose model did not come.
        marker.material = new THREE.MeshBasicMaterial({ visible: false });
      });
      if (spec === false) friend.retry = performance.now() + 1000;
      else { friend.asked = true; friend.spec = spec; }
    }
    return friend;
  }

  // Poses come ten times a second; every frame the ship glides towards the last one.
  function drawPeers(now) {
    window.requestAnimationFrame(drawPeers);
    const dt = Math.min(0.1, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const api = window.BCMiniSimAPI, THREE = renderThree;
    if (!peers.size || !localRoom.startsWith("flight-") || !THREE || !api?.loadPeerHull) return;
    const own = api.getRuntime().ship;
    const english = window.BCMDialogue?.language === "en";
    for (const [id, marker] of peers) {
      const friend = dressPeer(id, marker, THREE, api);
      if (!friend) continue;
      const room = ((friend.spec?.length || 12) + api.getFlightHull().length) / 2 + 6;
      const apart = marker.position.distanceTo(own.position);
      const goal = marker.position.clone().addScaledVector(friend.side, berthStep(apart, room));
      const ease = friend.shown.distanceTo(goal) > 60 ? 1 : 1 - Math.exp(-9 * dt);
      friend.shown.lerp(goal, ease);
      friend.turn.slerp(marker.quaternion, ease);
      const back = marker.quaternion.clone().invert();
      friend.holder.position.copy(friend.shown).sub(marker.position).applyQuaternion(back);
      friend.holder.quaternion.copy(back).multiply(friend.turn);
      const place = api.placeFlightMark(friend.shown);
      friend.node.classList.toggle("is-off", place.off);
      friend.node.style.transform = `translate(${place.x.toFixed(1)}px,${place.y.toFixed(1)}px)`;
      friend.node.querySelector(".bcm-flight-goal-arrow").style.transform = `rotate(${place.turn.toFixed(0)}deg)`;
      const far = apart < room ? (english ? "beside you" : "рядом") : Math.round(apart) + (english ? " m" : " м");
      // Crew names are long; the first word is enough above a ship.
      const hurt = hulls.get(id) < 100 ? (english ? "hull " : "корпус ") + hulls.get(id) + "%" : "";
      const text = [ships.get(id).name.split(" ")[0], friend.spec?.name, far, hurt].filter(Boolean).join(" · ");
      const words = friend.node.querySelector("span");
      if (words.textContent !== text) {
        words.textContent = text;
        friend.half = words.offsetWidth / 2 + 6;
      }
      // At the edge of a phone the words slide inwards and stay whole.
      const width = api.getRuntime().root.clientWidth, half = friend.half;
      words.style.left = (Math.max(half, Math.min(width - half, place.x)) - place.x).toFixed(1) + "px";
    }
  }

  // «The friend went to Warp»: a line and a button. V, the pad's map button or a tap opens the map with that sector chosen.
  function showCall(root) {
    const here = window.BCMDeepSpaceWarpGetNetFlightSector?.();
    if (call && (performance.now() > call.until || (here && here.x === call.x && here.y === call.y))) call = null;
    window.BCMDeepSpaceWarpFollow = call && { x: call.x, y: call.y };
    if (!callNode) {
      if (!call || !root) return;
      callNode = document.createElement("button");
      callNode.type = "button";
      callNode.className = "bcm-net-warp";
      callNode.addEventListener("click", () => { callNode.blur(); window.BCMDeepSpaceWarpToggle?.(); });
      root.appendChild(callNode);
    }
    callNode.hidden = !call || localRoom === idle;
    if (!call) return;
    const english = window.BCMDialogue?.language === "en";
    const name = ships.get(call.id)?.name.split(" ")[0] || (english ? "Your friend" : "Друг");
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const text = english ? `${name} is in Warp to X ${call.x}, Y ${call.y}. ${touch ? "Tap" : "V"}: follow`
      : `${name}: прыжок Warp в X ${call.x}, Y ${call.y}. ${touch ? "Нажми" : "V"} — лететь следом`;
    if (callNode.textContent !== text) callNode.textContent = text;
  }

  function announce(api) {
    const hull = api.getFlightHull?.();
    if (hull) {
      const name = String(window.BCMMiniCrewSelection?.players?.[0]?.name || "").slice(0, 24);
      const ship = { type: "flight:ship", shipId: hull.id, shipFile: hull.file, name };
      const key = JSON.stringify(ship);
      if (key !== shipSent && send(ship)) shipSent = key;
    }
    const nav = window.BCMDeepSpaceWarpGetReturnSnapshot?.();
    const target = nav?.mode === "tube" && nav.targets.find(({ id }) => id === nav.targetSectorId);
    if (nav?.mode !== "tube") warpSent = "";
    else if (target && warpSent !== target.id && Number.isInteger(target.x) && Number.isInteger(target.y) &&
      send({ type: "flight:warp", x: target.x, y: target.y })) warpSent = target.id;
  }

  // The pirates, the hidden Tufa and the rocks of this sector are the room's: say who flies here, so that the server counts them for everybody.
  function guard() {
    const sector = window.BCMSectorSpace?.netSector?.();
    if (!sector || localRoom !== requestedRoom || localRoom !== `flight-${sector.x}-${sector.y}`) {
      guardSent = "";
      hulls.clear();
      return;
    }
    const damage = window.BCMShipDamage, info = damage?.homeInfo?.() || damage?.shipInfo?.() || {};
    const message = { type: "flight:guard", category: String(info.category || "").slice(0, 80), size: String(info.size || "").slice(0, 20),
      hull: Math.max(0, Math.min(100, Math.round(damage?.effects?.().hull ?? 100))) };
    const key = localRoom + JSON.stringify(message);
    if (key !== guardSent && send(message)) guardSent = key;
  }

  // IDEA-159, N5: the shared hold. guests: who stands in this pilot's hold; host: whose hold this pilot is in.
  const guests = new Map();
  let host = null, hostPeople = [], hostHeard = 0, asked = null;
  // The chosen Crew of the others by pilot, and the day of the owner's Crew: { life, live, heard }.
  const looks = new Map();
  let hostLife = null, lifeSent = 0, lookSent = 0;
  const damageCore = () => window.BCMShipDamage;
  const friendName = (id) => ships.get(id)?.name.split(" ")[0] || (window.BCMDialogue?.language === "en" ? "Friend" : "Друг");
  const notice = (ru, en) => window.dispatchEvent(new CustomEvent("bcm:pilot-notice", { detail: { text: window.BCMDialogue?.language === "en" ? en : ru } }));
  const person = (p) => [p.x, p.y, p.facing];
  const working = (acts) => acts.find(([name]) => ["repair", "douse", "handPump"].includes(name))?.[0];
  const stand = (map, id, [x, y, facing], acts = []) => {
    const now = performance.now(), before = map.get(id), hands = working(acts);
    map.set(id, { x, y, facing, work: hands || before?.work, workUntil: hands ? now + 350 : before?.workUntil || 0, seen: now });
  };

  window.BCMNetHold = {
    /** Friends whose ship can be boarded from here, the nearest first. */
    friends() {
      const own = window.BCMiniSimAPI?.getRuntime?.()?.ship;
      if (!own || !localRoom.startsWith("flight-") || status !== "connected") return [];
      return [...peers].filter(([id]) => ships.has(id)).map(([id, marker]) => ({ id, name: friendName(id), named: !!ships.get(id).name, far: marker.position.distanceTo(own.position) }))
        .sort((a, b) => a.far - b.far);
    },
    /** Ask the friend's game for its hold; the window changes when the first picture of it comes. */
    visit(id) {
      if (host || !send({ type: "hold:visit", id })) return false;
      asked = { id, until: performance.now() + 5000 };
      return true;
    },
    /** The window of the friend's hold is closed: back on one's own ship. */
    left() {
      if (!host) return;
      send({ type: "hold:visit", id: null });
      host = null;
      guests.clear();
      hostPeople = [];
      hostLife = null;
      damageCore()?.endVisit?.();
    },
    host: () => host && { id: host, name: friendName(host), named: !!ships.get(host)?.name },
    /** Everybody in this hold who is not at this screen. */
    people() {
      const now = performance.now();
      const others = [...guests].map(([id, p]) => ({ id, name: friendName(id), hero: looks.get(id)?.[0], ...p }));
      if (host) hostPeople.forEach(([x, y, facing], i) => others.push({ id: host + ":" + i, name: i ? "" : friendName(host), x, y, facing, hero: looks.get(host)?.[i] }));
      return others.map((p) => ({ ...p, work: p.workUntil > now ? p.work : "" }));
    },
    /** The day of the owner's Crew for a guest, or null; live: the owner's game counts it now. */
    life: () => (host && hostLife ? { life: hostLife.life, live: hostLife.live && performance.now() - hostLife.heard < 1500 } : null)
  };

  function closeVisit(ru, en) {
    asked = null;
    if (!host) return;
    if (!window.BCMHullDive?.close?.()) window.BCMNetHold.left();
    window.BCMNetHold.left();
    notice(ru, en);
  }

  function applyHold(message) {
    const D = damageCore();
    if (!D?.beginVisit) return;
    if (message.type === "hold:guests" && Array.isArray(message.ids)) {
      if (host) return;
      for (const id of guests.keys()) if (!message.ids.includes(id)) {
        guests.delete(id);
        notice(friendName(id) + ": вернулся на свой корабль", friendName(id) + " has left your hold");
      }
      for (const id of message.ids) if (!guests.has(id)) {
        stand(guests, id, [0, -1.33, 1]);
        lifeSent = lookSent = 0;
        notice(friendName(id) + " в твоём трюме и поможет с ремонтом", friendName(id) + " is in your hold and will help to repair");
      }
    } else if (message.type === "hold:act") {
      if (!Array.isArray(message.acts) || (message.id === pilotId)) return;
      stand(guests, message.id, [message.x, message.y, message.facing], message.acts);
      if (!host) D.doOrders(message.acts);
    } else if (message.type === "hold:state") {
      if (host === message.id) {
        D.seePicture(message.state);
      } else if (asked?.id === message.id) {
        asked = null;
        window.BCMHullDive?.close?.();
        if (!D.beginVisit(message.state)) return void send({ type: "hold:visit", id: null });
        host = message.id;
        hostLife = null;
        lookSent = 0;
        guests.clear();
        if (!window.BCMDeepSpaceWarpOpenHold?.() || !document.getElementById("bcm-hull-dive")) window.BCMNetHold.left();
      } else return;
      hostPeople = message.people;
      hostHeard = performance.now();
    } else if (message.type === "hold:life") {
      if (host === message.id) hostLife = { life: message.life, live: message.live, heard: performance.now() };
    } else if (message.type === "hold:look") {
      if (Array.isArray(message.heroes)) looks.set(message.id, message.heroes);
    } else if (message.type === "hold:closed") {
      if (asked) notice("Друг уже улетел из этого сектора", "Your friend has left this sector");
      closeVisit("Друг улетел, ты снова на своём корабле", "Your friend flew away, you are back on your ship");
    }
  }

  function shareHold(now) {
    const D = damageCore();
    if (!D?.holdPicture) return;
    if (asked && now > asked.until) {
      asked = null;
      send({ type: "hold:visit", id: null });
      notice("Друг не ответил, попробуй ещё раз", "Your friend did not answer, try again");
    }
    const crew = document.getElementById("bcm-hull-dive") ? window.BCMHullDive?.crew?.() || [] : [];
    if (host) {
      if (now - hostHeard > 4000) closeVisit("Связь с кораблём друга пропала, ты снова на своём", "The link to your friend's ship is lost, you are back on yours");
      else if (crew[0]) send({ type: "hold:act", x: crew[0].x, y: crew[0].y, facing: crew[0].facing, acts: D.takeOrders() });
      for (const [id, p] of guests) if (now - p.seen > 2000) guests.delete(id);
    } else if (guests.size) {
      send({ type: "hold:state", state: D.holdPicture(), people: crew.slice(0, 2).map(person) });
      // Five times a second while the owner's hold is open; with it shut the last day goes out now and then for a new guest.
      const day = window.BCMHullDive?.lifePicture?.();
      if (day && now - lifeSent > (day.live ? 200 : 2000)) {
        lifeSent = now;
        send({ type: "hold:life", life: day.life, live: day.live });
      }
    }
    if ((host || guests.size) && crew[0] && now - lookSent > 2000) {
      lookSent = now;
      send({ type: "hold:look", heroes: window.BCMHullDive.heroes?.() || [] });
    }
  }

  function sendPose(surface, runtime) {
    return send({ type: "flight:pose", sequence: sequence++, locationId: localRoom,
      position: surface?.position || runtime.ship.position.toArray(),
      quaternion: surface?.quaternion || runtime.ship.quaternion.toArray() });
  }

  function sendHit(what, i, from, dir) {
    sendPose(null, window.BCMiniSimAPI.getRuntime());
    send({ type: "flight:hit", what, i, from: [from.x, from.y, from.z], dir: [dir.x, dir.y, dir.z] });
  }

  function applyPirates(message) {
    if (message.locationId !== localRoom || !guardSent || !window.BCMSectorSpace.netFrame(message, sendHit)) return;
    hulls.clear();
    for (const [id, hull] of Array.isArray(message.hulls) ? message.hulls : []) if (Number.isInteger(hull)) hulls.set(id, hull);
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
      dropPeer(marker);
      peers.delete(id);
    }
  }

  function dropPeer(marker) {
    marker.parent?.remove(marker);
    const friend = marker.userData.friend;
    marker.userData.friend = null;
    if (!friend) return;
    friend.node?.remove();
    if (friend.hull) window.BCMiniSimAPI.disposePeerHull?.(friend.hull);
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
        if (lost) notice(`Связь вернулась, ты снова в комнате ${roomCode}`, `Back online, you are in room ${roomCode} again`);
        lost = false;
        retryDelay = 500;
        nextPing = 0;
        lastPong = performance.now();
        updateBadge();
      } else if (message?.type === "pong" && pingSent !== null && message.nonce === pingSent) {
        lastPong = performance.now();
        rtt = Math.round(lastPong - pingSent);
        pingSent = null;
        updateBadge();
      } else if (message?.type === "ships" && Array.isArray(message.ships)) {
        ships.clear();
        for (const ship of message.ships) if (ship && typeof ship.id === "string") ships.set(ship.id, ship);
      } else if (message?.type === "warp" && Number.isInteger(message.x) && Number.isInteger(message.y)) {
        call = { id: message.id, x: message.x, y: message.y, until: performance.now() + 120000 };
      } else if (message?.type === "pirates") {
        applyPirates(message);
      } else if (["pirate", "tufa", "rock"].includes(message?.type) && guardSent) {
        window.BCMSectorSpace.netEvent(message, pilotId);
      } else if (typeof message?.type === "string" && message.type.startsWith("hold:")) {
        applyHold(message);
      } else if (message?.type === "room" && Number.isInteger(message.count)) {
        pilotsInRoom = message.count;
        updateBadge();
      } else if (message?.type === "snapshot" && pilotId && Array.isArray(message.pilots) && renderThree) {
        applySnapshot(message, renderThree);
      }
    };

    opened.onclose = ({ code }) => { if (opened === socket) disconnected(code); };
  }

  function disconnected(code) {
    if (roomCode && status === "connected" && !suspended) {
      lost = true;
      notice(`Связь пропала. Вернёмся в комнату ${roomCode} сами`, `The link is lost. We will return to room ${roomCode} by ourselves`);
    }
    socket = pilotId = requestedRoom = undefined;
    if (!host) guests.clear();
    closeVisit("Связь с кораблём друга пропала, ты снова на своём", "The link to your friend's ship is lost, you are back on yours");
    rtt = pingSent = null;
    pilotsInRoom = 0;
    shipSent = warpSent = guardSent = "";
    hulls.clear();
    ships.clear();
    clearPeers();
    const full = code === 4001 || code === 4002;
    status = full ? "full" : navigator.onLine && everConnected && !suspended ? "reconnecting" : "offline";
    if (full) retryDelay = 10000;
    retryAt = performance.now() + retryDelay;
    if (!full) retryDelay = Math.min(retryDelay * 2, 4000);
    updateBadge();
  }

  // Without a network the browser waits for an answer to its goodbye; the game does not.
  function hangUp() {
    const dead = socket;
    if (!dead) return;
    disconnected();
    dead.close();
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
    showCall(runtime?.root);
    const now = performance.now();
    if (!url || !navigator.onLine) return;
    if (!socket) {
      // With a code the room opens already in the menu: friends see each other arrive before the flight.
      if ((roomCode || surface || runtime?.running) && now >= retryAt) connect(now);
      return;
    }
    if (now - lastPong > 15000) {
      hangUp();
      return;
    }
    if (!pilotId) return;
    if (api) announce(api);
    if (localRoom !== requestedRoom && send({ type: "travel", locationId: localRoom })) requestedRoom = localRoom;
    guard();
    shareHold(now);
    if (pingSent === null && now >= nextPing && send({ type: "ping", nonce: now })) {
      pingSent = now;
      nextPing = now + 2000;
    }
    if (requestedRoom !== idle && localRoom === requestedRoom) {
      sendPose(surface, runtime);
    }
  }

  window.addEventListener("offline", () => {
    hangUp();
    status = "offline";
    updateBadge();
  });
  window.addEventListener("online", () => { retryAt = 0; retryDelay = 500; });
  window.addEventListener("pagehide", () => {
    suspended = true;
    clearPeers();
    socket?.close();
  });
  window.addEventListener("pageshow", () => { suspended = false; });
  window.setInterval(tick, 100);
  window.requestAnimationFrame(drawPeers);
})();
