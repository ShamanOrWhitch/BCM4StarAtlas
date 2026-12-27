import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { WebSocket, WebSocketServer } from "ws";
import { LOCATIONS, LOCATION_IDS, isFlightLocation } from "../../mini-sim/network/locations.mjs";
import { SimRoomRegistry } from "../../mini-sim/network/room-registry.mjs";
import { createPirateBattle, hitInBattle, battleFrame, stepPirateBattle } from "../../mini-sim/network/pirate-battle.mjs";
import { isHoldActs, isHoldHeroes, isHoldLife, isHoldPeople, isHoldState } from "../../mini-sim/network/shared-hold.mjs";
import "../../mini-sim/assets/js/calico-deck-core.js";

const HOST = "127.0.0.1";
const SESSION_ID = "local-network-lab";
const FLIGHT_SESSION_ID = "minisim-flight";
const START_LOCATION = "starbase";
const FLIGHT_IDLE = "flight-idle";
const ROOM_SEED = 62137;
const MAX_PILOTS = 8;
const MAX_MESSAGES_PER_SECOND = 90;
const MAX_SEND_BUFFER = 64 * 1024;
const INPUT_TIMEOUT_MS = 350;
const TICK_MS = 50;
const SPEED = 0.22;
const MAX_FLIGHT_ROOMS = 128;
const MAX_FLIGHT_COORDINATE = 100000;
// Public rooms (IDEA-159, N1): friends meet by a short code, no accounts and nothing stored.
const PUBLIC_MAX_PILOTS = 64;
const PUBLIC_MAX_PER_CODE = 4;
const PUBLIC_MAX_CODES = 24;
// N4: a sector left for this long forgets its battle; a short visit to the hold does not heal the pirates or mend the rocks.
const BATTLE_MEMORY_MS = 5 * 60 * 1000;
const MAX_BATTLES = 256;
const HEARTBEAT_MS = 20000;
// N6: a living game speaks at least every two seconds. A double silent for this long gives its place to the pilot who came back.
const SILENT_MS = 5000;
const PILOT_KEY = /^[a-v0-9]{16}$/;
const ROOM_CODE = /^[A-HJ-NP-Z2-9]{6}$/;
const CLOSE_ROOM_FULL = 4001;
const CLOSE_SERVER_FULL = 4002;
const destinationIds = new Set(LOCATION_IDS);
const deckCore = globalThis.BCMCalicoDeckCore;
const deckBays = new Set(deckCore.CELLS.filter((cell) => cell.kind === "bay").map(({ id }) => id));

const files = new Map([
  ["/", [new URL("./lab.html", import.meta.url), "text/html"]],
  ["/lab.css", [new URL("./lab.css", import.meta.url), "text/css"]],
  ["/lab-client.mjs", [new URL("./lab-client.mjs", import.meta.url), "text/javascript"]],
  ["/locations.mjs", [
    new URL("../../mini-sim/network/locations.mjs", import.meta.url), "text/javascript"
  ]]
]);

const clientFields = new Map([
  ["travel", ["type", "locationId"]],
  ["input", ["type", "sequence", "moveX", "moveY"]],
  ["flight:pose", ["type", "sequence", "locationId", "position", "quaternion"]],
  ["flight:ship", ["type", "shipId", "shipFile", "name"]],
  ["flight:warp", ["type", "x", "y"]],
  ["flight:guard", ["type", "category", "size", "hull"]],
  ["flight:hit", ["type", "what", "i", "from", "dir"]],
  ["hold:visit", ["type", "id"]],
  ["hold:state", ["type", "state", "people"]],
  ["hold:life", ["type", "life", "live"]],
  ["hold:look", ["type", "heroes"]],
  ["hold:act", ["type", "x", "y", "facing", "acts"]],
  ["ping", ["type", "nonce"]],
  ["deck:get", ["type"]],
  ["deck:command", ["type", "revision", "action", "cellId", "module"]]
]);

function inBounds(value) {
  return Math.min(0.97, Math.max(0.03, value));
}

function startingPosition(slot) {
  const angle = 2 * Math.PI * slot / MAX_PILOTS;
  return { x: 0.5 + 0.16 * Math.cos(angle), y: 0.5 + 0.16 * Math.sin(angle) };
}

function pilotPosition(state, pilot) {
  const position = state.positions[pilot.id];
  return position?.visit === pilot.visit ? position : pilot.spawn;
}

function validateMessage(message) {
  const fields = message && clientFields.get(message.type);
  if (!fields || Object.keys(message).length !== fields.length ||
      !fields.every((field) => Object.hasOwn(message, field))) {
    throw new TypeError("Invalid lab message");
  }
}

function acceptFlightPose(pilot, { sequence, locationId, position, quaternion }) {
  if (!pilot.flight || pilot.locationId === FLIGHT_IDLE || locationId !== pilot.locationId) return;
  if (!Number.isSafeInteger(sequence) || sequence < 0 ||
      !Array.isArray(position) || position.length !== 3 ||
      !position.every((n) => Number.isFinite(n) && Math.abs(n) <= MAX_FLIGHT_COORDINATE) ||
      !Array.isArray(quaternion) || quaternion.length !== 4 || !quaternion.every(Number.isFinite)) {
    throw new TypeError("Invalid flight pose");
  }
  const length = Math.hypot(...quaternion);
  if (length < 0.5 || length > 1.5) throw new TypeError("Invalid flight rotation");
  if (sequence <= pilot.flightSequence) return;
  pilot.flightSequence = sequence;
  pilot.pose = { position, quaternion: quaternion.map((n) => n / length) };
}

// IDEA-159, N3: which ship a friend flies and who sits at its helm. The game looks the ship up in its own catalogue.
function acceptFlightShip(pilot, { shipId, shipFile, name }) {
  if (!pilot.flight || typeof shipId !== "string" || !/^[a-z0-9_-]{1,48}$/i.test(shipId) ||
      typeof shipFile !== "string" || !/^[\w. /-]{0,160}$/.test(shipFile) || typeof name !== "string") {
    throw new TypeError("Invalid ship");
  }
  pilot.ship = { shipId, shipFile, name: [...name.replace(/[\p{C}\s]+/gu, " ").trim()].slice(0, 24).join("") };
}

// N4: what the pirates look at when they choose whom to attack, and the hull a friend sees over the ship.
function acceptGuard(pilot, { category, size, hull }) {
  if (!pilot.flight || typeof category !== "string" || category.length > 80 || typeof size !== "string" || size.length > 20 ||
      !Number.isInteger(hull) || hull < 0 || hull > 100) {
    throw new TypeError("Invalid guard");
  }
  pilot.guard = { category, size, hull };
}

function isLoopbackRequest(request) {
  const { localAddress, localPort, remoteAddress } = request.socket;
  return localAddress === HOST && remoteAddress === HOST &&
    request.headers.host === HOST + ":" + localPort;
}

async function serveFile(request, response) {
  const pathname = request.url?.split("?", 1)[0];
  if (!isLoopbackRequest(request) || request.method !== "GET") {
    response.writeHead(403).end();
    return;
  }
  if (pathname === "/favicon.ico") {
    response.writeHead(204).end();
    return;
  }
  const file = files.get(pathname);
  if (!file) {
    response.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file[0]);
    response.writeHead(200, {
      "content-type": file[1] + "; charset=utf-8",
      "cache-control": "no-store",
      "x-content-type-options": "nosniff"
    }).end(body);
  } catch {
    response.writeHead(500).end("Lab assets unavailable.");
  }
}

function roomCodeFrom(requestUrl) {
  const match = /^\/ws\?mode=flight&room=([^&]*)(?:&pilot=([^&]*))?$/.exec(requestUrl || "");
  if (!match || !ROOM_CODE.test(match[1]) || (match[2] !== undefined && !PILOT_KEY.test(match[2]))) return null;
  return { code: match[1], key: match[2] ?? null };
}

export function createNetworkLabServer({
  requestListener, enableDeck = false, allowedOrigins = [], publicRooms = false, heartbeatMs = HEARTBEAT_MS, silentMs = SILENT_MS
} = {}) {
  if (publicRooms && !allowedOrigins.length) throw new TypeError("Public rooms need the site origin");
  const maxPilots = publicRooms ? PUBLIC_MAX_PILOTS : MAX_PILOTS;
  const server = createServer(requestListener ?? (publicRooms ? servePublic : serveFile));
  const flightOrigins = new Set(allowedOrigins);
  const websocket = new WebSocketServer({
    noServer: true,
    maxPayload: 2048,
    perMessageDeflate: false
  });
  const registry = new SimRoomRegistry({
    maxRooms: destinationIds.size,
    maxClientsPerRoom: MAX_PILOTS,
    maxStateBytes: 8 * 1024,
    createInitialState: () => ({ positions: {} })
  });
  const flightRegistry = new SimRoomRegistry({
    // A pilot in transit briefly holds the old and the new location.
    maxRooms: Math.max(MAX_FLIGHT_ROOMS, maxPilots * 2),
    maxClientsPerRoom: MAX_PILOTS,
    idleRetentionMs: 0,
    createInitialState: () => ({})
  });
  const pilots = new Map();
  const battles = new Map();

  // Pilots whose sector is open and drawn. The battle begins with the first of them.
  const fighters = (roomId) => [...pilots.values()].filter((pilot) => pilot.roomId === roomId && pilot.guard && pilot.pose);

  function battleOf(pilot, now) {
    const sector = /^flight-(-?\d+)-(-?\d+)$/.exec(pilot.locationId);
    if (!sector) return null;
    let entry = battles.get(pilot.roomId);
    if (!entry) {
      if (battles.size >= MAX_BATTLES) battles.delete(battles.keys().next().value);
      entry = { battle: createPirateBattle(Number(sector[1]), Number(sector[2])), seen: now };
      battles.set(pilot.roomId, entry);
    }
    return entry.battle;
  }

  function tellFighters(roomId, message) {
    for (const { socket } of fighters(roomId)) send(socket, message);
  }

  function stepBattles(now, emit) {
    for (const [roomId, entry] of battles) {
      const present = fighters(roomId);
      if (!present.length) {
        if (now - entry.seen > BATTLE_MEMORY_MS) battles.delete(roomId);
        continue;
      }
      entry.seen = now;
      if (!entry.battle) continue;
      const events = stepPirateBattle(entry.battle,
        present.map(({ id, pose, guard }) => ({ id, position: pose.position, guard })), TICK_MS / 1000);
      for (const event of events) tellFighters(roomId, event);
      if (emit) {
        tellFighters(roomId, { type: "pirates", locationId: present[0].locationId, ...battleFrame(entry.battle),
          hulls: present.map(({ id, guard }) => [id, guard.hull]) });
      }
    }
  }

  function pilotsWithCode(code) {
    return [...pilots.values()].filter((pilot) => pilot.code === code).length;
  }

  // The key stays between the browser and the server: friends never see it.
  function dropDoubles({ code, key }, except, now) {
    if (!key) return;
    for (const pilot of [...pilots.values()]) {
      if (pilot === except || pilot.code !== code || pilot.key !== key || now - pilot.heardAt < silentMs) continue;
      forget(pilot);
      pilot.socket.terminate();
    }
  }

  function forget(pilot) {
    if (!pilots.has(pilot.id)) return;
    (pilot.flight ? flightRegistry : registry).leave({ roomId: pilot.roomId, clientId: pilot.id });
    endVisits(pilot);
    pilots.delete(pilot.id);
    broadcastCode(pilot.code);
    (pilot.flight ? broadcastFlight : broadcastRoom)(pilot.roomId);
    if (pilot.deckSubscribed) broadcastDeck(pilot.roomId);
  }

  // Friends learn how many of them are in the room before anyone flies.
  function broadcastCode(code) {
    if (!code) return;
    const friends = [...pilots.values()].filter((pilot) => pilot.code === code);
    for (const { socket } of friends) send(socket, { type: "room", count: friends.length });
  }

  // Public servers answer only the health check: no lab page and no files.
  function servePublic(request, response) {
    if (request.method !== "GET" || request.url !== "/health") {
      response.writeHead(404).end();
      return;
    }
    const codes = new Set([...pilots.values()].map(({ code }) => code));
    response.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" })
      .end(JSON.stringify({ ok: true, rooms: codes.size, pilots: pilots.size }));
  }

  function send(socket, payload) {
    if (socket.readyState !== WebSocket.OPEN) return;
    if (socket.bufferedAmount >= MAX_SEND_BUFFER) {
      socket.terminate();
      return;
    }
    socket.send(JSON.stringify(payload));
  }

  function broadcastRoom(roomId) {
    const room = registry.snapshot(roomId);
    if (!room?.players.length) return;
    const frame = {
      type: "snapshot",
      locationId: room.locationId,
      pilots: room.players.map(({ clientId }) => {
        const { x, y } = pilotPosition(room.state, pilots.get(clientId));
        return { id: clientId, x, y };
      })
    };
    for (const { clientId } of room.players) send(pilots.get(clientId).socket, frame);
  }

  function broadcastFlight(roomId) {
    const room = flightRegistry.snapshot(roomId);
    if (!room?.players.length) return;
    const audience = room.players.map(({ clientId }) => pilots.get(clientId));
    const frame = { type: "snapshot", locationId: room.locationId, pilots: [] };
    for (const peer of audience) {
      if (peer.pose) frame.pilots.push({ id: peer.id, ...peer.pose });
    }
    for (const peer of audience) send(peer.socket, frame);
  }

  const flightFriends = (pilot) => [...pilots.values()].filter((peer) => peer.flight && peer.sessionId === pilot.sessionId);

  // Sent when a ship is named and when a friend joins, not with every pose.
  function broadcastShips(pilot) {
    const friends = flightFriends(pilot);
    const ships = friends.filter(({ ship }) => ship).map(({ id, ship }) => ({ id, ...ship }));
    for (const { socket } of friends) send(socket, { type: "ships", ships });
  }

  // A friend starts a Warp run: everyone else in the room learns where to.
  function broadcastWarp(pilot, { x, y }) {
    if (!pilot.flight || ![x, y].every((n) => Number.isInteger(n) && Math.abs(n) <= 50)) throw new TypeError("Invalid sector");
    for (const peer of flightFriends(pilot)) {
      if (peer !== pilot) send(peer.socket, { type: "warp", id: pilot.id, x, y });
    }
  }

  // N5: a friend in the hold of another's ship. pilot.aboard is the owner's id while the visit lasts.
  const guestsOf = (host) => [...pilots.values()].filter(({ aboard }) => aboard === host.id);
  const tellGuests = (host) => send(host.socket, { type: "hold:guests", ids: guestsOf(host).map(({ id }) => id) });

  function boardShip(pilot, id) {
    if (!pilot.flight || (id !== null && typeof id !== "string")) throw new TypeError("Invalid visit");
    const before = pilots.get(pilot.aboard), host = pilots.get(id);
    const welcome = host && host !== pilot && host.roomId === pilot.roomId && pilot.locationId !== FLIGHT_IDLE;
    pilot.aboard = welcome ? id : null;
    if (before && before !== host) tellGuests(before);
    if (welcome) tellGuests(host);
    else if (id !== null) send(pilot.socket, { type: "hold:closed" });
  }

  // The owner or the guest flew away or left: the visit is over.
  function endVisits(pilot) {
    if (pilot.aboard) {
      boardShip(pilot, null);
      send(pilot.socket, { type: "hold:closed" });
    }
    for (const guest of guestsOf(pilot)) {
      guest.aboard = null;
      send(guest.socket, { type: "hold:closed" });
    }
  }

  function shareHold(pilot, { state, people }) {
    if (!pilot.flight || !isHoldState(state) || !isHoldPeople(people)) throw new TypeError("Invalid hold");
    for (const { socket } of guestsOf(pilot)) send(socket, { type: "hold:state", id: pilot.id, state, people });
  }

  function shareLife(pilot, { life, live }) {
    if (!pilot.flight || !isHoldLife(life) || typeof live !== "boolean") throw new TypeError("Invalid life");
    for (const { socket } of guestsOf(pilot)) send(socket, { type: "hold:life", id: pilot.id, life, live });
  }

  // Everybody in one hold sees the chosen Crew of the others.
  function showHeroes(pilot, { heroes }) {
    if (!pilot.flight || !isHoldHeroes(heroes)) throw new TypeError("Invalid heroes");
    const host = pilots.get(pilot.aboard) || pilot;
    for (const other of [host, ...guestsOf(host)]) if (other !== pilot) send(other.socket, { type: "hold:look", id: pilot.id, heroes });
  }

  function workInHold(pilot, { x, y, facing, acts }) {
    if (!pilot.flight || !isHoldPeople([[x, y, facing]]) || !isHoldActs(acts)) throw new TypeError("Invalid work");
    const host = pilots.get(pilot.aboard);
    if (!host) return;
    send(host.socket, { type: "hold:act", id: pilot.id, x, y, facing, acts });
    for (const guest of guestsOf(host)) {
      if (guest !== pilot) send(guest.socket, { type: "hold:act", id: pilot.id, x, y, facing, acts: [] });
    }
  }

  function sendDeckState(pilot, { code, ack } = {}) {
    const peers = [...pilots.values()]
      .filter((peer) => peer !== pilot && peer.roomId === pilot.roomId && peer.deckSubscribed)
      .map((peer) => ({ id: peer.id, prepared: peer.deck.prepared }));
    send(pilot.socket, {
      type: "deck:state", revision: pilot.deckRevision, state: pilot.deck, peers,
      ...(code ? { code } : {}), ...(ack ? { ack: true } : {})
    });
  }

  function broadcastDeck(roomId, except) {
    for (const pilot of pilots.values()) {
      if (pilot !== except && pilot.roomId === roomId && pilot.deckSubscribed) sendDeckState(pilot);
    }
  }

  function applyDeckCommand(pilot, { action, revision, cellId, module }) {
    if (!pilot.deckSubscribed) {
      send(pilot.socket, { type: "error", code: "DECK_NOT_SUBSCRIBED" });
      return;
    }
    if (!Number.isSafeInteger(revision) || revision < 0) {
      sendDeckState(pilot, { code: "INVALID_DECK_COMMAND", ack: true });
      return;
    }
    if (pilot.deckRevision !== revision) {
      sendDeckState(pilot, { code: "STALE_DECK_REVISION", ack: true });
      return;
    }

    let next;
    if (action === "place" && deckBays.has(cellId) &&
        (module === null || (typeof module === "string" && Object.hasOwn(deckCore.MODULES, module)))) {
      next = deckCore.place(pilot.deck, cellId, module);
    } else if (action === "crew" && module === null && (cellId === null || deckBays.has(cellId))) {
      next = deckCore.assignCrew(pilot.deck, cellId);
    } else if (action === "prepare" && cellId === null && module === null) {
      next = deckCore.prepare(pilot.deck);
    } else {
      sendDeckState(pilot, { code: "INVALID_DECK_COMMAND", ack: true });
      return;
    }
    if (next === pilot.deck) {
      sendDeckState(pilot, { code: "DECK_NO_CHANGE", ack: true });
      return;
    }

    const readinessChanged = pilot.deck.prepared !== next.prepared;
    pilot.deck = next;
    pilot.deckRevision += 1;
    sendDeckState(pilot, { ack: true });
    if (readinessChanged) broadcastDeck(pilot.roomId, pilot);
  }

  function moveRoom(state, inputs, dt, now) {
    const positions = {};
    for (const { clientId, input } of inputs) {
      const pilot = pilots.get(clientId);
      const position = pilotPosition(state, pilot);
      if (now - pilot.lastInputAt > INPUT_TIMEOUT_MS) {
        positions[clientId] = { ...position, visit: pilot.visit };
        continue;
      }
      const { moveX, moveY } = input;
      const distance = SPEED * dt / Math.max(1, Math.hypot(moveX, moveY));
      positions[clientId] = {
        x: inBounds(position.x + moveX * distance),
        y: inBounds(position.y + moveY * distance),
        visit: pilot.visit
      };
    }
    return { positions };
  }

  function travel(pilot, locationId) {
    if (!(pilot.flight ? isFlightLocation(locationId) : destinationIds.has(locationId))) {
      send(pilot.socket, { type: "error", code: "UNKNOWN_LOCATION" });
      return;
    }
    const previousRoomId = pilot.roomId;
    const rooms = pilot.flight ? flightRegistry : registry;
    const broadcast = pilot.flight ? broadcastFlight : broadcastRoom;
    const destinationRoomId = rooms.roomKey(pilot.sessionId, locationId);
    if (destinationRoomId === previousRoomId) {
      broadcast(previousRoomId);
      return;
    }
    const destination = rooms.transfer({
      fromRoomId: previousRoomId,
      locationId,
      clientIds: [pilot.id],
      seed: ROOM_SEED
    });
    pilot.roomId = destination.roomId;
    pilot.locationId = destination.locationId;
    endVisits(pilot);
    pilot.pose = null;
    pilot.guard = null;
    pilot.lastInputAt = -Infinity;
    pilot.visit += 1;
    broadcast(previousRoomId);
    broadcast(destination.roomId);
    if (pilot.deckSubscribed) {
      broadcastDeck(previousRoomId);
      broadcastDeck(destination.roomId);
    }
  }

  function processMessage(pilot, data, isBinary) {
    if (!pilots.has(pilot.id)) return;
    const now = performance.now();
    pilot.heardAt = now;
    if (now - pilot.rateWindow >= 1000) {
      pilot.rateWindow = now;
      pilot.messagesInWindow = 0;
    }
    if (++pilot.messagesInWindow > MAX_MESSAGES_PER_SECOND) {
      pilot.socket.close(1008, "Message rate exceeded");
      return;
    }
    let message;
    try {
      if (isBinary) throw new TypeError("Binary data is not supported");
      message = JSON.parse(data.toString("utf8"));
      validateMessage(message);
      if ((!enableDeck || pilot.flight) && message.type.startsWith("deck:")) {
        send(pilot.socket, { type: "error", code: "DECK_DISABLED" });
        return;
      }
      switch (message.type) {
        case "deck:get":
          if (pilot.deckSubscribed) {
            sendDeckState(pilot);
          } else {
            pilot.deckSubscribed = true;
            broadcastDeck(pilot.roomId);
          }
          break;
        case "deck:command":
          applyDeckCommand(pilot, message);
          break;
        case "travel":
          travel(pilot, message.locationId);
          break;
        case "flight:pose":
          acceptFlightPose(pilot, message);
          break;
        case "flight:ship":
          acceptFlightShip(pilot, message);
          broadcastShips(pilot);
          break;
        case "flight:warp":
          broadcastWarp(pilot, message);
          break;
        case "flight:guard":
          acceptGuard(pilot, message);
          battleOf(pilot, now);
          break;
        case "flight:hit": {
          const battle = pilot.guard && battleOf(pilot, now);
          const events = battle ? hitInBattle(battle, { id: pilot.id, position: pilot.pose?.position }, message, now) : [];
          for (const event of events) tellFighters(pilot.roomId, event);
          break;
        }
        case "hold:visit":
          boardShip(pilot, message.id);
          break;
        case "hold:state":
          shareHold(pilot, message);
          break;
        case "hold:life":
          shareLife(pilot, message);
          break;
        case "hold:look":
          showHeroes(pilot, message);
          break;
        case "hold:act":
          workInHold(pilot, message);
          break;
        case "input": {
          if (pilot.flight) throw new TypeError("Flight uses world-space poses");
          const { sequence, moveX, moveY } = message;
          if (![moveX, moveY].every(Number.isFinite)) throw new TypeError("Invalid input");
          const result = registry.submitInput({
            roomId: pilot.roomId,
            clientId: pilot.id,
            sequence,
            input: { moveX, moveY }
          });
          if (result.accepted) pilot.lastInputAt = now;
          break;
        }
        case "ping": {
          const { nonce } = message;
          if (!Number.isFinite(nonce) &&
              !(typeof nonce === "string" && nonce.length > 0 && nonce.length <= 64)) {
            throw new TypeError("Invalid nonce");
          }
          send(pilot.socket, { type: "pong", nonce });
          break;
        }
      }
    } catch (error) {
      if (message?.type === "deck:command" && pilot.deckSubscribed) {
        sendDeckState(pilot, { code: "INVALID_DECK_COMMAND", ack: true });
        return;
      }
      const code = error.message === "ROOM_PLAYER_CAPACITY_REACHED" ?
        "LOCATION_FULL" : "INVALID_MESSAGE";
      send(pilot.socket, { type: "error", code });
    }
  }

  function refuse(request, socket, head, code, reason) {
    websocket.handleUpgrade(request, socket, head, (client) => {
      client.on("error", () => client.terminate());
      client.close(code, reason);
    });
  }

  function upgradePublic(request, socket, head) {
    const ticket = roomCodeFrom(request.url), code = ticket?.code;
    if (!code || !flightOrigins.has(request.headers.origin || "")) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    dropDoubles(ticket, null, performance.now());
    const inRoom = pilotsWithCode(code);
    if (inRoom >= PUBLIC_MAX_PER_CODE) {
      refuse(request, socket, head, CLOSE_ROOM_FULL, "Room full");
      return;
    }
    const codes = new Set([...pilots.values()].map((pilot) => pilot.code));
    if (pilots.size >= maxPilots || (!inRoom && codes.size >= PUBLIC_MAX_CODES)) {
      refuse(request, socket, head, CLOSE_SERVER_FULL, "Server full");
      return;
    }
    websocket.handleUpgrade(request, socket, head, (client) => {
      websocket.emit("connection", client, true, code, ticket.key);
    });
  }

  server.on("upgrade", (request, socket, head) => {
    if (publicRooms) {
      upgradePublic(request, socket, head);
      return;
    }
    const origin = "http://" + HOST + ":" + request.socket.localPort;
    const flight = request.url === "/ws?mode=flight";
    const source = request.headers.origin || "";
    const originAllowed = source === origin || (flight && (flightOrigins.has(source) || /^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(source)));
    if (!isLoopbackRequest(request) || (!flight && request.url !== "/ws") || !originAllowed) {
      socket.end("HTTP/1.1 403 Forbidden\r\nConnection: close\r\n\r\n");
      return;
    }
    if (websocket.clients.size >= MAX_PILOTS) {
      socket.end("HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\n\r\n");
      return;
    }
    websocket.handleUpgrade(request, socket, head, (client) => {
      websocket.emit("connection", client, flight);
    });
  });

  websocket.on("connection", (socket, flight, code = null, key = null) => {
    const id = randomUUID();
    const usedSlots = new Set([...pilots.values()].map(({ slot }) => slot));
    const slot = Array.from({ length: maxPilots }, (_, index) => index)
      .find((index) => !usedSlots.has(index));
    const rooms = flight ? flightRegistry : registry;
    const broadcast = flight ? broadcastFlight : broadcastRoom;
    const sessionId = code ? "room-" + code : flight ? FLIGHT_SESSION_ID : SESSION_ID;
    const room = rooms.join({
      sessionId,
      locationId: flight ? FLIGHT_IDLE : START_LOCATION, clientId: id, seed: ROOM_SEED
    });
    const pilot = {
      id,
      socket,
      slot,
      code,
      key,
      sessionId,
      alive: true,
      heardAt: performance.now(),
      roomId: room.roomId,
      locationId: room.locationId,
      flight,
      flightSequence: -1,
      pose: null,
      ship: null,
      guard: null,
      aboard: null,
      spawn: startingPosition(slot),
      visit: 0,
      lastInputAt: -Infinity,
      rateWindow: performance.now(),
      messagesInWindow: 0,
      deck: enableDeck ? deckCore.createState() : null,
      deckRevision: 0,
      deckSubscribed: false
    };
    pilots.set(id, pilot);
    socket.on("error", () => socket.terminate());
    socket.on("pong", () => { pilot.alive = true; });
    socket.on("message", (data, isBinary) => processMessage(pilot, data, isBinary));
    socket.on("close", () => forget(pilot));
    send(socket, { type: "welcome", pilotId: id, locations: LOCATIONS });
    broadcastCode(code);
    if (flight) broadcastShips(pilot);
    broadcast(room.roomId);
  });

  let timer, heartbeat;
  let emitSnapshots = true;
  server.once("listening", () => {
    timer = setInterval(() => {
      const now = performance.now();
      const activeRooms = new Set([...pilots.values()].filter((pilot) => !pilot.flight).map(({ roomId }) => roomId));
      for (const roomId of activeRooms) {
        registry.stepRoom(roomId, TICK_MS / 1000, (state, inputs, dt) =>
          moveRoom(state, inputs, dt, now));
        if (emitSnapshots) broadcastRoom(roomId);
      }
      stepBattles(now, emitSnapshots);
      if (emitSnapshots) {
        for (const pilot of [...pilots.values()]) if (pilot.key && now - pilot.heardAt < silentMs) dropDoubles(pilot, pilot, now);
        const flightRooms = new Set([...pilots.values()].filter((pilot) => pilot.flight).map(({ roomId }) => roomId));
        for (const roomId of flightRooms) broadcastFlight(roomId);
        flightRegistry.sweep();
      }
      emitSnapshots = !emitSnapshots;
      registry.sweep();
    }, TICK_MS);
    timer.unref();
    // A phone that lost power or signal never says goodbye; free its place in the room.
    heartbeat = setInterval(() => {
      for (const pilot of pilots.values()) {
        if (!pilot.alive) {
          pilot.socket.terminate();
          continue;
        }
        pilot.alive = false;
        pilot.socket.ping();
      }
    }, heartbeatMs);
    heartbeat.unref();
  });
  server.closeWebSockets = () => {
    for (const socket of websocket.clients) socket.terminate();
  };
  server.once("close", () => {
    clearInterval(timer);
    clearInterval(heartbeat);
    websocket.close();
  });
  return server;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  const port = Number(process.env.PORT ?? 8090);
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new RangeError("PORT must be an integer from 0 through 65535");
  }
  const allowedOrigins = (process.env.BCM_NET_ORIGINS || "").split(",").map((value) => value.trim()).filter(Boolean);
  const publicRooms = process.env.BCM_NET_PUBLIC === "1";
  const server = createNetworkLabServer({ allowedOrigins, publicRooms });
  server.listen(port, publicRooms ? "0.0.0.0" : HOST, () => {
    console.log(publicRooms ? "Mini-Sim rooms on port " + server.address().port
      : "Mini-Sim Network Lab: http://" + HOST + ":" + server.address().port + "/");
  });
}
