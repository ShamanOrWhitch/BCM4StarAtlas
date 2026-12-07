(() => {
  "use strict";

  const root = document.querySelector(".bcm-mini-sim");
  const core = window.BCMCalicoDeckCore;
  if (!root || !core) return;

  const saveKey = "bcm-mini-sim-calico-deck-1";
  const text = {
    ru: {
      entry: "Палуба Calico Evac", title: "Палуба Calico Evac", close: "Закрыть",
      instruction: "Установи питание и склад в свободные отсеки. Назначь экипаж на питание, чтобы подготовить корабль.",
      power: "Питание", storage: "Склад", crew: "Экипаж", remove: "Снять модуль",
      rotate: "Повернуть на 90°", prepare: "Подготовить к вылету", fly: "К вылету",
      cockpit: "Вернуться в кабину", bridge: "Мостик", empty: "Отсек",
      assigned: "Экипаж на посту", missing: "Требуется", complete: "Палуба готова к проверке",
      prepared: "Корабль подготовлен к вылету", invalid: "Это действие недоступно в выбранном отсеке.",
      view: "Ракурс", layout: "План палубы Calico Evac"
    },
    en: {
      entry: "Calico Evac deck", title: "Calico Evac deck", close: "Close",
      instruction: "Install power and storage in free bays. Assign crew to power to prepare the ship.",
      power: "Power", storage: "Storage", crew: "Crew", remove: "Remove module",
      rotate: "Rotate 90°", prepare: "Prepare for launch", fly: "Continue to launch",
      cockpit: "Return to cockpit", bridge: "Bridge", empty: "Bay",
      assigned: "Crew assigned", missing: "Required", complete: "Deck is ready for inspection",
      prepared: "Ship is ready for launch", invalid: "This action is unavailable in the selected bay.",
      view: "View", layout: "Calico Evac deck plan"
    }
  };

  const dialog = document.createElement("dialog");
  dialog.className = "bcm-calico-deck";
  dialog.setAttribute("data-calico-deck", "");
  dialog.setAttribute("aria-labelledby", "bcm-calico-deck-title");
  dialog.innerHTML =
    '<div class="bcm-calico-header"><h2 id="bcm-calico-deck-title" data-label="title"></h2>' +
      '<button type="button" data-calico-close data-label="close"></button></div>' +
    '<p class="bcm-calico-intro" data-label="instruction"></p>' +
    '<div class="bcm-calico-layout">' +
      '<div class="bcm-calico-board">' +
        '<div class="bcm-calico-grid" data-calico-grid role="group"></div>' +
        '<div class="bcm-calico-view"><button type="button" data-calico-rotate data-label="rotate"></button>' +
          '<span data-calico-view></span></div>' +
      '</div>' +
      '<div class="bcm-calico-plan">' +
        '<div class="bcm-calico-tools">' +
          '<button type="button" data-calico-tool="power" data-label="power"></button>' +
          '<button type="button" data-calico-tool="storage" data-label="storage"></button>' +
          '<button type="button" data-calico-tool="crew" data-label="crew"></button>' +
          '<button type="button" data-calico-tool="remove" data-label="remove"></button>' +
        '</div>' +
        '<p class="bcm-calico-readiness" data-calico-readiness role="status"></p>' +
        '<p class="bcm-calico-feedback" data-calico-feedback role="status" hidden></p>' +
        '<button type="button" class="bcm-calico-prepare" data-calico-ready data-label="prepare"></button>' +
        '<button type="button" class="bcm-calico-continue" data-calico-flight hidden></button>' +
      '</div>' +
    '</div>';
  root.append(dialog);

  const grid = dialog.querySelector("[data-calico-grid]");
  const checklist = dialog.querySelector("[data-calico-readiness]");
  const feedback = dialog.querySelector("[data-calico-feedback]");
  const prepareButton = dialog.querySelector("[data-calico-ready]");
  const flyButton = dialog.querySelector("[data-calico-flight]");
  const viewLabel = dialog.querySelector("[data-calico-view]");
  const tools = [...dialog.querySelectorAll("[data-calico-tool]")];
  const cells = new Map();
  const entries = [];
  const solo = root.querySelector(".bcm-mini-sim-start");
  let state = core.createState();
  let tool = "power";
  let source = "start";
  let openedBy = null;
  let pausedApi = null;
  let launchAfterClose = false;
  let language = text.ru;

  for (const cell of core.CELLS) {
    const node = document.createElement("button");
    node.type = "button";
    node.dataset.calicoCell = cell.id;
    node.dataset.kind = cell.kind;
    node.disabled = cell.kind !== "bay";
    const label = document.createElement("strong");
    const crew = document.createElement("span");
    node.append(label, crew);
    grid.append(node);
    cells.set(cell.id, { node, label, crew });
  }

  function labels() {
    try {
      return text[window.localStorage.getItem("bcm-mini-sim-language")] || text.ru;
    } catch {
      return text.ru;
    }
  }

  function load() {
    try {
      const saved = window.localStorage.getItem(saveKey);
      if (saved) state = core.normalizeState(JSON.parse(saved));
    } catch {
      // A bad or inaccessible save still leaves the current in-memory deck playable.
    }
  }

  function render() {
    const readiness = core.readiness(state);
    grid.dataset.rotation = String(state.rotation);
    dialog.dataset.prepared = String(state.prepared);
    grid.setAttribute("aria-label", language.layout);
    viewLabel.textContent = language.view + " " + (state.rotation * 90) + "°";

    for (const cell of core.CELLS) {
      const { node, label, crew } = cells.get(cell.id);
      const position = core.viewPosition(cell, state.rotation);
      node.style.gridRow = String(position.row + 1);
      node.style.gridColumn = String(position.col + 1);
      const module = state.layout[cell.id];
      const crewed = state.crewCell === cell.id;
      node.dataset.module = module || "";
      node.dataset.crewed = String(crewed);
      label.textContent = language[cell.kind === "bridge" ? "bridge" : module || "empty"];
      crew.textContent = crewed ? language.assigned : "";
      node.setAttribute("aria-label", [label.textContent, (cell.row + 1) + "–" + (cell.col + 1),
        crew.textContent].filter(Boolean).join(", "));
    }

    for (const item of tools) item.setAttribute("aria-pressed", String(item.dataset.calicoTool === tool));
    prepareButton.disabled = !readiness.ready || state.prepared;
    flyButton.hidden = !state.prepared;
    flyButton.textContent = language[source === "start" ? "fly" : "cockpit"];
    const status = state.prepared ? language.prepared : readiness.ready ? language.complete :
      language.missing + " · " + readiness.missing.map((item) => language[item]).join(" · ");
    if (checklist.textContent !== status) checklist.textContent = status;
  }

  function update(next) {
    if (next === state) return false;
    state = next;
    try {
      window.localStorage.setItem(saveKey, JSON.stringify(state));
    } catch {
      // The deck remains active if the browser blocks local storage.
    }
    render();
    return true;
  }

  function open(entry) {
    if (dialog.open) return;
    source = entry.dataset.calicoEntry;
    const warp = entry.closest(".bcm-warp-overlay");
    if (warp) {
      if (warp.classList.contains("is-map-only")) return;
      warp.querySelector("[data-warp-cancel]")?.click();
      if (!warp.hidden) return;
    }
    openedBy = source === "warp" ? entries.find((item) => item.dataset.calicoEntry === "flight") : entry;
    pausedApi = null;
    const api = window.BCMiniSimAPI;
    if (source !== "start" && api?.getRuntime?.().running) {
      api.releaseFlightPointerLock();
      api.pauseForWarp(true);
      pausedApi = api;
    }
    load();
    language = labels();
    for (const item of entries) item.textContent = entryLabel(item.dataset.calicoEntry);
    for (const item of dialog.querySelectorAll("[data-label]")) item.textContent = language[item.dataset.label];
    feedback.hidden = true;
    launchAfterClose = false;
    render();
    dialog.showModal();
  }

  function entryLabel(name) {
    return labels().entry + (name === "flight" ? " · K" : "");
  }

  function addEntry(container, name) {
    const entry = document.createElement("button");
    entry.type = "button";
    entry.dataset.calicoEntry = name;
    entry.textContent = entryLabel(name);
    if (name === "flight") entry.setAttribute("aria-keyshortcuts", "K");
    entry.addEventListener("click", () => open(entry));
    container.append(entry);
    entries.push(entry);
  }

  const menu = root.querySelector(".bcm-mini-sim-mode-menu");
  if (menu) addEntry(menu, "start");
  addEntry(root, "flight");

  // Warp creates its own menu at runtime. Attach after it opens, without changing navigation.
  const modeObserver = new MutationObserver(() => {
    if (!root.classList.contains("bcm-warp-open")) return;
    const actions = root.querySelector(".bcm-warp-map-view .bcm-warp-actions");
    if (actions && !actions.querySelector('[data-calico-entry="warp"]')) addEntry(actions, "warp");
  });
  modeObserver.observe(root, { attributeFilter: ["class"] });
  const title = root.querySelector(".bcm-mini-sim-title");
  if (title) new MutationObserver(() => {
    for (const item of entries) item.textContent = entryLabel(item.dataset.calicoEntry);
  }).observe(title, { childList: true });

  window.addEventListener("keydown", (event) => {
    // Hull Dive handles U in the capture phase even while flight is paused.
    if (dialog.open && event.code === "KeyU") {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    if (dialog.open || event.code !== "KeyK" || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const flightEntry = entries.find((item) => item.dataset.calicoEntry === "flight");
    if (!flightEntry?.offsetParent || root.querySelector(".bcm-mini-sim-settings:not([hidden])")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(flightEntry);
  }, true);
  document.addEventListener("click", (event) => {
    if (dialog.open && !dialog.contains(event.target)) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("keyup", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    pausedApi?.pauseForWarp(false);
    pausedApi = null;
    if (launchAfterClose) {
      launchAfterClose = false;
      solo?.click();
    } else {
      openedBy?.focus({ preventScroll: true });
    }
    openedBy = null;
  });

  dialog.querySelector("[data-calico-close]").addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-calico-rotate]").addEventListener("click", () => update(core.rotate(state, 1)));
  prepareButton.addEventListener("click", () => {
    if (update(core.prepare(state))) flyButton.focus({ preventScroll: true });
  });
  flyButton.addEventListener("click", () => {
    launchAfterClose = source === "start";
    dialog.close();
  });
  for (const item of tools) {
    item.addEventListener("click", () => {
      tool = item.dataset.calicoTool;
      feedback.hidden = true;
      render();
    });
  }
  grid.addEventListener("click", (event) => {
    const cell = event.target.closest("[data-calico-cell]");
    if (!cell || cell.disabled) return;
    const id = cell.dataset.calicoCell;
    const next = tool === "crew" ? core.assignCrew(state, id) :
      core.place(state, id, tool === "remove" ? null : tool);
    feedback.hidden = update(next);
    feedback.textContent = feedback.hidden ? "" : language.invalid;
  });
})();
