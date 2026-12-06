import test from "node:test";
import assert from "node:assert/strict";
import { SimRoomRegistry } from "../mini-sim/network/room-registry.mjs";

test("separate location instances remain independent within one session", () => {
  let clock = 1000;
  const rooms = new SimRoomRegistry({
    now: () => clock,
    createInitialState: ({ locationId, seed }) => ({ locationId, seed, counter: 0 })
  });
  const a = rooms.join({ sessionId: "session-a", locationId: "hangar", clientId: "client-a", seed: 101 });
  const b = rooms.join({ sessionId: "session-a", locationId: "boss-arena", clientId: "client-b", seed: 202 });

  assert.notEqual(a.roomId, b.roomId);
  assert.equal(rooms.metrics().activeRooms, 2);
  rooms.stepRoom(a.roomId, 0.05, (state) => ({ ...state, counter: state.counter + 1 }));
  rooms.stepRoom(b.roomId, 0.05, (state) => ({ ...state, counter: state.counter + 10 }));
  assert.equal(rooms.snapshot(a.roomId).state.counter, 1);
  assert.equal(rooms.snapshot(b.roomId).state.counter, 10);
});

test("clients submit only normalized inputs; stale sequences are rejected", () => {
  const rooms = new SimRoomRegistry();
  const room = rooms.join({ sessionId: "s", locationId: "l", clientId: "c", seed: 7 });
  assert.deepEqual(rooms.submitInput({
    roomId: room.roomId, clientId: "c", sequence: 4,
    input: { moveX: 7, moveY: -8, buttons: { jump: true, dash: "true", unexpected: true } }
  }), { accepted: true, lastAcceptedSequence: 4 });
  assert.deepEqual(rooms.submitInput({
    roomId: room.roomId, clientId: "c", sequence: 4, input: { moveX: 0 }
  }), { accepted: false, reason: "stale-sequence", lastAcceptedSequence: 4 });
  const state = rooms.snapshot(room.roomId).state;
  assert.deepEqual(state, { seed: 7, tick: 0, entities: [] });
  rooms.stepRoom(room.roomId, 0.05, (world, inputs) => {
    assert.equal(inputs[0].input.moveX, 1);
    assert.equal(inputs[0].input.moveY, -1);
    assert.equal(inputs[0].input.buttons.jump, true);
    assert.equal(inputs[0].input.buttons.dash, false);
    return { ...world, tick: world.tick + 1 };
  });
  assert.equal(rooms.snapshot(room.roomId).state.tick, 1);
});

test("seed mismatch and room/client caps fail explicitly", () => {
  const rooms = new SimRoomRegistry({ maxRooms: 1, maxClientsPerRoom: 1 });
  const room = rooms.join({ sessionId: "s", locationId: "l", clientId: "c", seed: 9 });
  assert.throws(() => rooms.join({ sessionId: "s", locationId: "l", clientId: "other", seed: 9 }), /ROOM_PLAYER_CAPACITY_REACHED/);
  assert.throws(() => rooms.join({ sessionId: "s", locationId: "l", clientId: "c", seed: 10 }), /ROOM_SEED_MISMATCH/);
  assert.throws(() => rooms.join({ sessionId: "s", locationId: "another", clientId: "d", seed: 11 }), /ROOM_CAPACITY_REACHED/);
  assert.equal(rooms.metrics().roomsTotal, 1);
  assert.equal(room.seed, 9);
});

test("empty locations retain state for a grace period then are swept", () => {
  let clock = 0;
  const rooms = new SimRoomRegistry({ now: () => clock, idleRetentionMs: 500 });
  const room = rooms.join({ sessionId: "s", locationId: "far-sector", clientId: "c", seed: 22 });
  rooms.stepRoom(room.roomId, 0.05, (state) => ({ ...state, eventCounter: 3 }));
  rooms.leave({ roomId: room.roomId, clientId: "c" });
  clock = 499;
  assert.equal(rooms.sweep(), 0);
  assert.equal(rooms.snapshot(room.roomId).state.eventCounter, 3);
  clock = 500;
  assert.equal(rooms.sweep(), 1);
  assert.equal(rooms.snapshot(room.roomId), null);
});

test("invalid dt, oversized state and client movement between locations are rejected", () => {
  const rooms = new SimRoomRegistry({ maxRooms: 3, maxStateBytes: 1024 });
  const room = rooms.join({ sessionId: "s", locationId: "l1", clientId: "c", seed: 1 });
  assert.throws(() => rooms.stepRoom(room.roomId, 0.2, (state) => state), /dtSeconds/);
  assert.throws(() => rooms.stepRoom(room.roomId, 0.05, () => ({ data: "x".repeat(1100) })), /byte limit/);
  assert.throws(() => rooms.join({ sessionId: "s", locationId: "l2", clientId: "c", seed: 2 }), /CLIENT_ALREADY_JOINED_ANOTHER_LOCATION/);
  assert.equal(rooms.heartbeat({ roomId: room.roomId, clientId: "c" }).tick, 0);
  assert.throws(() => rooms.heartbeat({ roomId: room.roomId, clientId: "missing" }), /CLIENT_NOT_IN_ROOM/);
});

test("two pilots can travel together, split and reunite with independent input", () => {
  const registry = new SimRoomRegistry({ maxClientsPerRoom: 2 });
  const sessionId = "party";
  const locationId = "starbase";
  const join = (clientId) => registry.join({ sessionId, locationId, clientId, seed: 8 });
  const start = join("pilot-a");
  join("pilot-b");

  registry.submitInput({ roomId: start.roomId, clientId: "pilot-a", sequence: 7, input: { moveX: 1 } });
  registry.submitInput({ roomId: start.roomId, clientId: "pilot-b", sequence: 3, input: { moveX: -1 } });
  const travel = (fromRoomId, next, clientIds, seed) =>
    registry.transfer({ fromRoomId, locationId: next, clientIds, seed });
  const move = (_state, inputs, dt) => ({ x: Object.fromEntries(
    inputs.map(({ clientId, input }) => [clientId, input.moveX * dt])
  ) });
  registry.stepRoom(start.roomId, 0.05, move);
  assert.deepEqual(registry.snapshot(start.roomId).state.x, { "pilot-a": 0.05, "pilot-b": -0.05 });

  const together = travel(start.roomId, "warp", ["pilot-a", "pilot-b"], 19);
  assert.equal(together.sessionId, sessionId);
  assert.equal(registry.snapshot(start.roomId).players.length, 0);
  assert.throws(() => registry.submitInput({
    roomId: start.roomId, clientId: "pilot-a", sequence: 8, input: { moveX: 1 }
  }), /CLIENT_NOT_IN_ROOM/);
  assert.deepEqual(together.players.map((p) => p.lastInputSequence), [7, 3]);
  assert.equal(registry.submitInput({ roomId: together.roomId, clientId: "pilot-a", sequence: 7 }).accepted, false);
  registry.stepRoom(together.roomId, 0.05, move);
  assert.deepEqual(registry.snapshot(together.roomId).state.x, { "pilot-a": 0, "pilot-b": 0 });

  const split = travel(together.roomId, "planet", ["pilot-a"], 21);
  assert.deepEqual(registry.snapshot(together.roomId).players.map((p) => p.clientId), ["pilot-b"]);
  registry.stepRoom(split.roomId, 0.05, move);
  registry.stepRoom(together.roomId, 0.05, move);
  assert.equal(registry.snapshot(split.roomId).tick, 1);
  assert.equal(registry.snapshot(together.roomId).tick, 2);
  const reunited = travel(together.roomId, "planet", ["pilot-b"], 21);
  assert.deepEqual(reunited.players.map((p) => p.clientId), ["pilot-a", "pilot-b"]);
});

test("a failed group transfer leaves both pilots in their source room", () => {
  const registry = new SimRoomRegistry({
    maxClientsPerRoom: 2,
    createInitialState({ locationId }) {
      if (locationId === "unavailable-sector") throw new Error("sector initialization failed");
      return {};
    }
  });
  const join = (locationId, clientId) => registry.join({ sessionId: "party", locationId, clientId, seed: 1 });
  const source = join("starbase", "pilot-a");
  join("starbase", "pilot-b");
  const destination = join("warp", "other");
  const transfer = (locationId, seed) => registry.transfer({
    fromRoomId: source.roomId, locationId, seed, clientIds: ["pilot-a", "pilot-b"]
  });
  assert.throws(() => transfer("warp", 1), /ROOM_PLAYER_CAPACITY_REACHED/);
  assert.throws(() => transfer("new-sector", -1), /unsigned 32-bit/);
  assert.throws(() => transfer("unavailable-sector", 1), /sector initialization failed/);
  const sparseClientIds = ["pilot-a"];
  sparseClientIds.length = 2;
  assert.throws(() => registry.transfer({
    fromRoomId: source.roomId, locationId: "new-sector", clientIds: sparseClientIds, seed: 1
  }), /clientId must contain/);
  assert.deepEqual(registry.snapshot(source.roomId).players.map((p) => p.clientId), ["pilot-a", "pilot-b"]);
  assert.deepEqual(registry.snapshot(destination.roomId).players.map((p) => p.clientId), ["other"]);
  assert.equal(registry.metrics().roomsTotal, 2);
});
