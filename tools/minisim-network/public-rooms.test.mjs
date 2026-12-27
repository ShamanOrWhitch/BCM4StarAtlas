import test from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { WebSocket } from "ws";
import { createNetworkLabServer } from "./server.mjs";

const SITE = "https://game.example";

async function withRooms(verify, options = {}) {
  const server = createNetworkLabServer({ publicRooms: true, allowedOrigins: [SITE], ...options });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  const host = "127.0.0.1:" + server.address().port;
  const sockets = [];
  // The proxy in front of a hosted server passes the public Host header on.
  const join = (path, { origin = SITE, ...rest } = {}) => {
    const socket = new WebSocket("ws://" + host + path, { origin, headers: { host: "rooms.example" }, ...rest });
    socket.inbox = [];
    socket.on("message", (data) => socket.inbox.push(JSON.parse(data)));
    socket.on("error", () => {});
    sockets.push(socket);
    return socket;
  };
  const room = (code, options) => join("/ws?mode=flight&room=" + code, options);
  try {
    await verify({ host, join, room });
  } finally {
    for (const socket of sockets) socket.terminate();
    await new Promise((resolve) => server.close(resolve));
  }
}

async function until(read) {
  const deadline = Date.now() + 3000;
  for (;;) {
    const value = read();
    if (value) return value;
    if (Date.now() > deadline) assert.fail("Timed out waiting for the room server");
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const welcome = (socket) => until(() => socket.inbox.find(({ type }) => type === "welcome"));
const refusal = async (socket) => {
  const [response] = await Promise.race([
    once(socket, "unexpected-response").then(([, res]) => [res.statusCode]),
    once(socket, "open").then(() => ["open"])
  ]);
  return response;
};
function enter(socket, x) {
  socket.send(JSON.stringify({ type: "travel", locationId: "flight-station" }));
  socket.send(JSON.stringify({ type: "flight:pose", locationId: "flight-station", sequence: 0,
    position: [x, 0, 0], quaternion: [0, 0, 0, 1] }));
}

test("friends with one code meet, and another code in the same place stays apart", () =>
  withRooms(async ({ room }) => {
    const [a, b, stranger] = [room("ABC234"), room("ABC234"), room("XYZ789")];
    const ids = (await Promise.all([a, b, stranger].map(welcome))).map(({ pilotId }) => pilotId);
    [a, b, stranger].forEach((socket, index) => enter(socket, index));
    const seen = (socket, count) => until(() => socket.inbox.findLast((message) =>
      message.type === "snapshot" && message.locationId === "flight-station" && message.pilots.length === count));
    const pair = (await seen(a, 2)).pilots.map(({ id }) => id).sort();
    assert.deepEqual(pair, [ids[0], ids[1]].sort());
    await seen(b, 2);
    await seen(stranger, 1);
    const strangers = stranger.inbox.flatMap(({ pilots }) => pilots ?? []).map(({ id }) => id);
    assert.deepEqual([...new Set(strangers)], [ids[2]]);
  }));

test("friends learn how many are in their room, and nobody else's", () =>
  withRooms(async ({ room }) => {
    const count = (socket, n) => until(() => socket.inbox.findLast(({ type }) => type === "room")?.count === n);
    const a = room("ABC234");
    await count(a, 1);
    const stranger = room("XYZ789");
    await count(stranger, 1);
    const b = room("ABC234");
    await Promise.all([count(a, 2), count(b, 2)]);
    b.close();
    await count(a, 1);
    assert.ok(stranger.inbox.every(({ type, count: seen }) => type !== "room" || seen === 1));
  }));

test("a public server refuses other sites, missing codes and the lab", () =>
  withRooms(async ({ host, join, room }) => {
    assert.equal(await refusal(room("ABC234", { origin: "https://other.example" })), 403);
    assert.equal(await refusal(room("ABC234", { origin: "http://127.0.0.1:5000" })), 403);
    for (const path of ["/ws", "/ws?mode=flight", "/ws?mode=flight&room=abc", "/ws?mode=flight&room=ABC10O",
      "/ws?mode=flight&room=ABC234&pilot=", "/ws?mode=flight&room=ABC234&pilot=not-a-key"]) {
      assert.equal(await refusal(join(path)), 403, path);
    }
    assert.equal((await fetch(`http://${host}/`)).status, 404);
    assert.equal((await fetch(`http://${host}/lab-client.mjs`)).status, 404);
    await welcome(room("ABC234"));
    assert.deepEqual(await (await fetch(`http://${host}/health`)).json(), { ok: true, rooms: 1, pilots: 1 });
    assert.throws(() => createNetworkLabServer({ publicRooms: true }), /site origin/);
  }));

test("a full room says so and gives a place back when a friend leaves", () =>
  withRooms(async ({ room, host }) => {
    const friends = Array.from({ length: 4 }, () => room("ABC234"));
    await Promise.all(friends.map(welcome));
    const [code] = await once(room("ABC234"), "close");
    assert.equal(code, 4001);
    await welcome(room("XYZ789"));
    friends[0].close();
    // The friend's side closes first; wait until the server has freed the place.
    let pilots;
    do ({ pilots } = await (await fetch(`http://${host}/health`)).json()); while (pilots > 4);
    await welcome(room("ABC234"));
  }));

test("the server limits how many codes live at once", () =>
  withRooms(async ({ room }) => {
    const letters = "ABCDEFGHJKLMNPQRSTUVWXYZ";
    await Promise.all(Array.from(letters, (letter) => welcome(room("AAAAA" + letter))));
    const [code] = await once(room("BBBBBB"), "close");
    assert.equal(code, 4002);
    await welcome(room("AAAAAA"));
  }));

test("a silent dead connection loses its place, a live one keeps it", () =>
  withRooms(async ({ room, host }) => {
    const dead = room("ABC234", { autoPong: false });
    const alive = room("ABC234");
    await Promise.all([welcome(dead), welcome(alive)]);
    await once(dead, "close");
    await new Promise((resolve) => setTimeout(resolve, 900));
    assert.equal(alive.readyState, WebSocket.OPEN);
    assert.equal((await (await fetch(`http://${host}/health`)).json()).pilots, 1);
  }, { heartbeatMs: 300 }));

test("a friend's ship, name and Warp run reach the room only (IDEA-159, N3)", () =>
  withRooms(async ({ room }) => {
    const [a, stranger] = [room("ABC234"), room("XYZ789")];
    const [{ pilotId }] = await Promise.all([a, stranger].map(welcome));
    const say = (message) => a.send(JSON.stringify(message));
    // A folder of the catalogue may have a space in its name.
    const file = "mesh/ships/medium/fimbull packlite/packlite.glb";
    say({ type: "flight:ship", shipId: "opal", shipFile: file, name: "  Юки\u0000\n " + "я".repeat(40) });
    await until(() => a.inbox.some(({ type, ships }) => type === "ships" && ships.length === 1));
    // A friend who comes later learns the ship too.
    const b = room("ABC234");
    const { ships } = await until(() => b.inbox.find(({ type }) => type === "ships"));
    assert.deepEqual(ships, [{ id: pilotId, shipId: "opal", shipFile: file, name: "Юки " + "я".repeat(20) }]);
    say({ type: "flight:warp", x: -41, y: 30 });
    assert.deepEqual(await until(() => b.inbox.find(({ type }) => type === "warp")), { type: "warp", id: pilotId, x: -41, y: 30 });
    for (const bad of [{ type: "flight:warp", x: 900, y: 0 }, { type: "flight:warp", x: 0.5, y: 0 },
      { type: "flight:ship", shipId: "opal", shipFile: "https://other.example/x.glb", name: "" },
      { type: "flight:ship", shipId: { a: 1 }, shipFile: "", name: "" }]) {
      a.inbox.length = 0;
      say(bad);
      assert.equal((await until(() => a.inbox.find(({ type }) => type === "error"))).code, "INVALID_MESSAGE");
    }
    assert.ok(stranger.inbox.every(({ type, ships: seen }) => type !== "warp" && (type !== "ships" || !seen.length)));
    assert.equal(a.inbox.some(({ type }) => type === "warp"), false);
  }));

test("one battle for the room: the same pirates, one health, and a sector left and entered again keeps it (IDEA-159, N4)", () =>
  withRooms(async ({ room }) => {
    const [a, b, stranger] = [room("ABC234"), room("ABC234"), room("XYZ789")];
    const [{ pilotId: idA }, { pilotId: idB }] = await Promise.all([a, b, stranger].map(welcome));
    const say = (socket, message) => socket.send(JSON.stringify(message));
    let sequence = 0;
    const arrive = (socket) => {
      say(socket, { type: "travel", locationId: "flight--36-29" });
      say(socket, { type: "flight:pose", locationId: "flight--36-29", sequence: sequence++, position: [0, 0, -140], quaternion: [0, 0, 0, 1] });
      say(socket, { type: "flight:guard", category: "Transport", size: "small", hull: 80 });
    };
    [a, b, stranger].forEach(arrive);
    const frame = (socket, accept) => until(() => socket.inbox.findLast((message) => message.type === "pirates" && accept(message)));
    const seen = await frame(b, ({ hulls }) => hulls.length === 2);
    assert.equal(seen.list.length, 4);
    assert.deepEqual(seen.hulls.map(([id, hull]) => [id, hull]).sort(), [[idA, 80], [idB, 80]].sort());
    // Pirate 0 begins 340 m away; both come within reach of it.
    const [x, y, z] = seen.list[0], from = [x + 60, y, z];
    for (const socket of [a, b]) say(socket, { type: "flight:pose", locationId: "flight--36-29", sequence: sequence++, position: from, quaternion: [0, 0, 0, 1] });
    for (const socket of [a, b]) say(socket, { type: "flight:hit", what: "pirate", i: 0, from, dir: [-1, 0, 0] });
    assert.equal((await until(() => a.inbox.findLast(({ event }) => event === "hit" ))).i, 0);
    await frame(a, ({ list }) => list[0][3] === 1);
    await frame(b, ({ list }) => list[0][3] === 1);
    for (const socket of [a, b]) say(socket, { type: "travel", locationId: "flight-idle" });
    await until(() => a.inbox.findLast(({ type }) => type === "snapshot")?.locationId === "flight-idle");
    a.inbox.length = 0;
    arrive(a);
    assert.equal((await frame(a, () => true)).list[0][3], 1);
    assert.ok(stranger.inbox.every(({ type, list, event }) => event !== "hit" && (type !== "pirates" || list[0][3] === 3)));
    a.inbox.length = 0;
    say(a, { type: "flight:guard", category: "Fighter", size: "small", hull: 900 });
    assert.equal((await until(() => a.inbox.find(({ type }) => type === "error"))).code, "INVALID_MESSAGE");
  }));

test("a guest in a friend's hold: the owner's picture goes to the guest, the guest's work to the owner (IDEA-159, N5)", () =>
  withRooms(async ({ room }) => {
    const [a, b, stranger] = [room("ABC234"), room("ABC234"), room("XYZ789")];
    const [{ pilotId: idA }, { pilotId: idB }] = await Promise.all([a, b, stranger].map(welcome));
    const say = (socket, message) => socket.send(JSON.stringify(message));
    const got = (socket, type) => until(() => socket.inbox.findLast((message) => message.type === type));
    [a, b, stranger].forEach((socket, index) => enter(socket, index));
    const state = { id: "packlite", size: "medium", category: "Freight", kits: 3, rooms: Array(3).fill(Array(11).fill(0)),
      parts: Array(13).fill([100, 0, 0, 0]), doors: [1, 1], gear: [1, 1] };
    say(stranger, { type: "hold:visit", id: idA });
    await got(stranger, "hold:closed");
    say(b, { type: "hold:visit", id: idA });
    assert.deepEqual((await got(a, "hold:guests")).ids, [idB]);
    say(a, { type: "hold:state", state, people: [[1, -1.3, 1]] });
    assert.deepEqual(await got(b, "hold:state"), { type: "hold:state", id: idA, state, people: [[1, -1.3, 1]] });
    const work = { type: "hold:act", x: 0, y: -1.3, facing: -1, acts: [["repair", "hold-low", 0.1]] };
    say(b, work);
    assert.deepEqual(await got(a, "hold:act"), { ...work, id: idB });
    const life = { place: "plain", crew: [[565475, "Mierese", "Crudzor", "Flight", 1, 1, 0, "food", "", 1, -1, null]], tanks: [1, 0, 3, 0, 10, 2, 2, 80, 1, 4], pipes: [[1, null, 0]] };
    say(a, { type: "hold:life", life, live: true });
    assert.deepEqual(await got(b, "hold:life"), { type: "hold:life", id: idA, life, live: true });
    say(b, { type: "hold:look", heroes: [[1011784, "Mierese"]] });
    assert.deepEqual(await got(a, "hold:look"), { type: "hold:look", id: idB, heroes: [[1011784, "Mierese"]] });
    for (const bad of [{ type: "hold:look", heroes: [["https://example.com/x.png", ""]] }, { type: "hold:life", life: { ...life, place: "" }, live: true }, { ...work, acts: [["reset", 0, 1]] }, { type: "hold:state", state: { ...state, kits: "9" }, people: [] }]) {
      b.inbox.length = 0;
      say(b, bad);
      assert.equal((await got(b, "error")).code, "INVALID_MESSAGE");
    }
    say(a, { type: "travel", locationId: "flight--36-29" });
    await got(b, "hold:closed");
    a.inbox.length = 0;
    say(b, work);
    say(b, { type: "ping", nonce: 7 });
    await got(b, "pong");
    assert.equal(a.inbox.some(({ type }) => type === "hold:act"), false);
    assert.equal(stranger.inbox.some(({ type }) => type === "hold:state" || type === "hold:act"), false);
  }));

const KEY = "&pilot=" + "a1".repeat(8);
// A living game speaks every two seconds; here faster, to the shorter limit of the test.
function keepTalking(socket) {
  const timer = setInterval(() => socket.readyState === WebSocket.OPEN && socket.send(JSON.stringify({ type: "ping", nonce: 1 })), 50);
  socket.on("close", () => clearInterval(timer));
}

test("a pilot who comes back after a cut takes the place of the silent double, even in a full room (IDEA-159, N6)", () =>
  withRooms(async ({ room }) => {
    const cut = room("ABC234" + KEY);
    const friends = [room("ABC234"), room("ABC234"), room("ABC234")];
    await Promise.all([cut, ...friends].map(welcome));
    friends.forEach(keepTalking);
    await new Promise((resolve) => setTimeout(resolve, 500));
    const back = room("ABC234" + KEY);
    await welcome(back);
    keepTalking(back);
    await until(() => cut.readyState === WebSocket.CLOSED);
    await until(() => back.inbox.findLast(({ type }) => type === "room")?.count === 4);
    assert.ok(friends.every(({ readyState }) => readyState === WebSocket.OPEN));
    assert.equal(JSON.stringify([...friends, back].map(({ inbox }) => inbox)).includes("a1a1"), false, "the key stays with the server");
  }, { silentMs: 300 }));

test("a quick return waits for the double to fall silent; two living tabs and another room stay (IDEA-159, N6)", () =>
  withRooms(async ({ room }) => {
    const cut = room("ABC234" + KEY), tab = room("ABC234" + KEY), other = room("XYZ789" + KEY);
    await Promise.all([cut, tab, other].map(welcome));
    keepTalking(tab);
    await until(() => tab.inbox.findLast(({ type }) => type === "room")?.count === 2);
    await until(() => cut.readyState === WebSocket.CLOSED);
    const second = room("ABC234" + KEY);
    await welcome(second);
    keepTalking(second);
    await new Promise((resolve) => setTimeout(resolve, 700));
    for (const socket of [tab, second, other]) assert.equal(socket.readyState, WebSocket.OPEN);
  }, { silentMs: 300 }));
