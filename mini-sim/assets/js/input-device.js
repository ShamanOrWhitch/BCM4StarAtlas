(function () {
  "use strict";

  if (window.BCMInputDevice) return;

  const POLL_MS = 100;
  const QUIET_MS = 150;
  const MOUSE_WINDOW_MS = 200;
  const MOUSE_DISTANCE = 12;
  const DEAD_ZONE = 0.5;
  const passive = { passive: true, capture: false };
  const modifiers = new Set(["Shift", "Control", "Alt", "AltGraph", "Meta", "OS"]);
  const pads = new Map();
  const kinds = { keyboard: "pointer", mouse: "pointer", gamepad: "pad", touch: "touch" };
  let current = window.matchMedia?.("(pointer: coarse)").matches ? "touch" : "keyboard";
  let seq = 0;
  let changedAt = performance.now();
  let lastIntentAt = -Infinity;
  let lastPollAt = -Infinity;
  let pending = null;
  let changeTimer = null;
  let pollTimer = null;
  let subscribers = 0;
  let focused = true;
  let mouseX = null;
  let mouseY = null;
  let mouseStart = -Infinity;
  let mouseDx = 0;
  let mouseDy = 0;

  function clearPending() {
    if (changeTimer !== null) window.clearTimeout(changeTimer);
    changeTimer = null;
    pending = null;
  }

  function changeDevice(next) {
    clearPending();
    current = next;
    changedAt = performance.now();
    seq++;
    window.dispatchEvent(new CustomEvent("bcm:input-device", {
      detail: Object.freeze({ current, kind: kinds[current], seq })
    }));
  }

  function record(next, time, delay = 0) {
    if (!focused) return;
    if (next === current) {
      // Drift in the mouse can keep arriving while an intentional pad action is settling.
      if (current === "mouse" && pending) return;
      lastIntentAt = time;
      clearPending();
      return;
    }
    const currentRecent = time - lastIntentAt < QUIET_MS;
    const pendingRecent = pending && time - pending.at < QUIET_MS;
    if (next === "mouse" && (currentRecent || (pendingRecent && pending.device !== "mouse"))) return;
    if (delay && pending?.device === next) return;
    if (next === "gamepad" && (
      (currentRecent && (current === "keyboard" || current === "touch")) ||
      (pendingRecent && (pending.device === "keyboard" || pending.device === "touch"))
    )) return;

    // A pad edge is sampled, so give a nearby keyboard or touch event time to win.
    const due = Math.max(lastIntentAt + QUIET_MS, time + (next === "gamepad" ? QUIET_MS : delay));
    if (due <= time) {
      lastIntentAt = time;
      changeDevice(next);
      return;
    }
    clearPending();
    pending = { device: next, at: time };
    changeTimer = window.setTimeout(() => {
      lastIntentAt = performance.now();
      changeDevice(pending.device);
    }, due - time);
  }

  function samplePad(pad, previous, forceBaseline) {
    const fresh = forceBaseline || !previous || previous.id !== pad.id;
    const buttons = fresh ? [] : previous.buttons;
    const axes = fresh ? [] : previous.axes;
    let edge = false;
    let active = false;
    for (let i = 0; i < pad.buttons.length; i++) {
      const down = pad.buttons[i].value > DEAD_ZONE;
      edge ||= down && !buttons[i];
      active ||= down;
      buttons[i] = down;
    }
    for (let i = 0; i < pad.axes.length; i++) {
      const outside = Math.abs(pad.axes[i]) >= DEAD_ZONE;
      edge ||= outside && !axes[i];
      active ||= outside;
      axes[i] = outside;
    }
    buttons.length = pad.buttons.length;
    axes.length = pad.axes.length;
    if (fresh) pads.set(pad.index, { id: pad.id, buttons, axes });
    return forceBaseline ? active : !fresh && edge;
  }

  function pollPads(time, baseline = false) {
    if (!focused || (!baseline && time - lastPollAt < POLL_MS)) return false;
    lastPollAt = time;
    let connected;
    try {
      connected = navigator.getGamepads?.() || [];
    } catch {
      pads.clear();
      return false;
    }
    for (const index of pads.keys()) {
      if (!connected[index]?.connected) pads.delete(index);
    }
    let first = Infinity;
    for (const pad of connected) {
      if (pad?.connected && samplePad(pad, pads.get(pad.index), baseline)) first = Math.min(first, pad.index);
    }
    if (first === Infinity) return false;
    if (!baseline) record("gamepad", time);
    return true;
  }

  function keyboard(event) {
    // The menu's synthetic Escape is not a physical keyboard action.
    if (event.bcmInputSource === "gamepad") return;
    if (!event.repeat && !modifiers.has(event.key)) record("keyboard", performance.now());
  }

  function mouseAction(event) {
    if (!event.sourceCapabilities?.firesTouchEvents) record("mouse", performance.now());
  }

  function touchAction(event) {
    if (event.pointerType === "touch") record("touch", performance.now());
  }

  function mouseMove(event) {
    if (event.sourceCapabilities?.firesTouchEvents) return;
    const time = performance.now();
    const locked = !!document.pointerLockElement;
    const dx = locked ? event.movementX : mouseX === null ? 0 : event.clientX - mouseX;
    const dy = locked ? event.movementY : mouseY === null ? 0 : event.clientY - mouseY;
    mouseX = event.clientX;
    mouseY = event.clientY;
    if (time - mouseStart > MOUSE_WINDOW_MS) {
      mouseStart = time;
      mouseDx = mouseDy = 0;
    }
    mouseDx += dx;
    mouseDy += dy;
    if (Math.hypot(mouseDx, mouseDy) > MOUSE_DISTANCE) {
      mouseDx = mouseDy = 0;
      record("mouse", time, MOUSE_WINDOW_MS);
    }
  }

  function resetSampling() {
    clearPending();
    pads.clear();
    mouseX = mouseY = null;
    mouseStart = -Infinity;
    mouseDx = mouseDy = 0;
    lastIntentAt = -Infinity;
  }

  if (pollPads(changedAt, true)) current = "gamepad";
  window.addEventListener("keydown", keyboard, passive);
  // Hull Dive consumes these events before they can reach passive bubbling listeners.
  window.addEventListener("bcm-input-device-observe", ({ detail }) => {
    if (detail.type === "keydown") keyboard(detail);
    else if (detail.pointerType === "mouse") mouseAction(detail);
    else touchAction(detail);
  }, passive);
  window.addEventListener("mousedown", mouseAction, passive);
  window.addEventListener("wheel", mouseAction, passive);
  window.addEventListener("mousemove", mouseMove, passive);
  window.addEventListener("pointerdown", touchAction, passive);
  window.addEventListener("gamepadconnected", (event) => {
    if (focused && event.gamepad?.connected) samplePad(event.gamepad, null, true);
  }, passive);
  window.addEventListener("gamepaddisconnected", (event) => pads.delete(event.gamepad.index), passive);
  window.addEventListener("blur", () => {
    focused = false;
    resetSampling();
  }, passive);
  window.addEventListener("focus", () => {
    focused = true;
    resetSampling();
    pollPads(performance.now(), true);
  }, passive);

  const device = Object.freeze({
    get current() { return current; },
    get kind() { return kinds[current]; },
    get seq() { return seq; },
    get changedAt() { return changedAt; },
    now() {
      pollPads(performance.now());
      return device;
    },
    // The menu reader has observed a real physical action. Notify before
    // its click opens the next scene, without waiting for the pad sampler.
    noteGamepadAction() {
      if (!focused) return;
      lastIntentAt = performance.now();
      if (current !== "gamepad") changeDevice("gamepad");
      else clearPending();
    },
    onChange(fn) {
      const listener = (event) => fn(event.detail);
      window.addEventListener("bcm:input-device", listener, passive);
      if (++subscribers === 1) pollTimer = window.setInterval(() => pollPads(performance.now()), POLL_MS);
      let active = true;
      return () => {
        if (!active) return;
        active = false;
        window.removeEventListener("bcm:input-device", listener, passive);
        if (--subscribers === 0) {
          window.clearInterval(pollTimer);
          pollTimer = null;
        }
      };
    }
  });
  window.BCMInputDevice = device;
})();
