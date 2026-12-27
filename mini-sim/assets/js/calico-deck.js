(() => {
  "use strict";

  const root = document.querySelector(".bcm-mini-sim");
  const core = window.BCMCalicoDeckCore;
  if (!root || !core) return;

  let storage;
  try { storage = window.localStorage; } catch {}
  const voyageCore = window.BCMCalicoVoyageCore;
  const shipForVoyage = () => window.BCMCalicoVoyageHost?.selectedShip() ?? {id:"calico-evac",name:"Calico Evac"};
  let session = voyageCore?.createSession(storage, shipForVoyage().id, core);
  window.BCMCalicoVoyageHost?.bindSession?.(session);
  const networkEnabled = window.BCMMiniSimConfig?.calicoNetworkDeck === true &&
    window.location.hostname === "127.0.0.1";
  const text = {
    ru: {
      entry: "Рейс Calico Evac", onlineEntry: "Войти в сетевую палубу", title: "Calico Evac", close: "Закрыть",
      livingTab: "Палуба", voyageTab: "Рейс", fitTab: "Оснащение", networkIntro: "Две независимые палубы. Готовность каждого корабля видна другим пилотам в комнате.",
      instruction: "Назначь экипаж на генератор и подай питание на склад. Соседние отсеки соединяются через общую стенку. Для длинного маршрута используй до двух реле.",
      power: "Питание", storage: "Склад", crew: "Экипаж", remove: "Снять модуль",
      rotate: "Повернуть на 90°", prepare: "Подготовить к вылету", fly: "К вылету",
      cockpit: "Вернуться в кабину", bridge: "Мостик", empty: "Отсек",
      assigned: "Экипаж на посту", missing: "Требуется", complete: "Палуба готова к проверке",
      prepared: "Корабль подготовлен к вылету", invalid: "Это действие недоступно в выбранном отсеке.",
      view: "Ракурс", layout: "План палубы Calico Evac", relay: "Реле", connection: "Питание склада",
      energized: "Под питанием", connecting: "Подключение к палубе…", connected: "Палуба подключена",
      closed: "Связь потеряна. Открой палубу заново для нового входа.",
      peers: (count, ready) => "Другие пилоты в комнате: " + count + " · Готовы: " + ready
    },
    en: {
      entry: "Calico Evac voyage", onlineEntry: "Join the network deck", title: "Calico Evac", close: "Close",
      livingTab: "Deck", voyageTab: "Voyage", fitTab: "Outfitting", networkIntro: "Two independent decks. Other pilots in the room can see each ship’s readiness.",
      instruction: "Assign crew to the generator and power the storage bay. Bays connect along shared walls. Use up to two relays to extend a circuit.",
      power: "Power", storage: "Storage", crew: "Crew", remove: "Remove module",
      rotate: "Rotate 90°", prepare: "Prepare for launch", fly: "Continue to launch",
      cockpit: "Return to cockpit", bridge: "Bridge", empty: "Bay",
      assigned: "Crew assigned", missing: "Required", complete: "Deck is ready for inspection",
      prepared: "Ship is ready for launch", invalid: "This action is unavailable in the selected bay.",
      view: "View", layout: "Calico Evac deck plan", relay: "Relay", connection: "Power to storage",
      energized: "Powered", connecting: "Connecting to the deck…", connected: "Deck connected",
      closed: "Connection lost. Reopen the deck to join again.",
      peers: (count, ready) => "Other pilots here: " + count + " · Ready: " + ready
    }
  };

  const dialog = document.createElement("dialog");
  dialog.className = "bcm-calico-deck";
  dialog.setAttribute("data-calico-deck", "");
  dialog.setAttribute("aria-labelledby", "bcm-calico-deck-title");
  dialog.innerHTML =
    '<div class="bcm-calico-header"><h2 id="bcm-calico-deck-title" data-label="title"></h2>' +
      '<button type="button" data-calico-close data-label="close"></button></div>' +
    '<nav class="calico-voyage-tabs" data-calico-tabs>' +
      '<button type="button" data-calico-tab="living" data-label="livingTab"></button>' +
      '<button type="button" data-calico-tab="voyage" data-label="voyageTab"></button>' +
      '<button type="button" data-calico-tab="fit" data-label="fitTab"></button></nav>' +
    '<section data-calico-living-panel hidden></section><div data-calico-voyage-panel hidden></div><section data-calico-fit-panel>' +
    '<p class="bcm-calico-intro" data-label="instruction"></p>' +
    '<p class="bcm-calico-link" data-calico-link role="status" hidden></p>' +
    '<p class="bcm-calico-peers" data-calico-peers aria-live="polite" hidden></p>' +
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
          '<button type="button" data-calico-tool="relay" data-label="relay"></button>' +
          '<button type="button" data-calico-tool="crew" data-label="crew"></button>' +
          '<button type="button" data-calico-tool="remove" data-label="remove"></button>' +
        '</div>' +
        '<p class="bcm-calico-readiness" data-calico-readiness role="status"></p>' +
        '<p class="bcm-calico-feedback" data-calico-feedback role="status" hidden></p>' +
        '<button type="button" class="bcm-calico-prepare" data-calico-ready data-label="prepare"></button>' +
        '<button type="button" class="bcm-calico-continue" data-calico-flight hidden></button>' +
      '</div>' +
    '</div></section>';
  root.append(dialog);

  const grid = dialog.querySelector("[data-calico-grid]");
  const link = dialog.querySelector("[data-calico-link]");
  const peerLabel = dialog.querySelector("[data-calico-peers]");
  const checklist = dialog.querySelector("[data-calico-readiness]");
  const feedback = dialog.querySelector("[data-calico-feedback]");
  const prepareButton = dialog.querySelector("[data-calico-ready]");
  const flyButton = dialog.querySelector("[data-calico-flight]");
  const viewLabel = dialog.querySelector("[data-calico-view]");
  const tools = [...dialog.querySelectorAll("[data-calico-tool]")];
  const cells = new Map();
  const entries = [];
  const solo = root.querySelector(".bcm-mini-sim-start");
  const fitPanel = dialog.querySelector("[data-calico-fit-panel]");
  const voyagePanel = dialog.querySelector("[data-calico-voyage-panel]");
  const livingPanel = dialog.querySelector("[data-calico-living-panel]");
  const tabs = dialog.querySelector("[data-calico-tabs]");
  const networkDescription = root.querySelector(".bcm-mini-sim-network-status");
  let soloState = session?.fit() ?? core.normalizeState({ layout: { r1c1: "power", r1c2: "storage" }, crewCell: "r1c1" });
  let remoteState = core.createState();
  let state = soloState;
  let network = false;
  let tool = "power";
  let source = "start";
  let openedBy = null;
  let pausedApi = null;
  let originLease=null;
  let inHold=false;
  let launchAfterClose = false;
  let warpAfterClose = false;
  let language = text.ru;
  let socket = null;
  let revision = null;
  let pending = false;
  let connection = networkEnabled ? "connecting" : "offline";
  let peers = [];

  const mountVoyage = () => window.BCMCalicoVoyage?.mount(voyagePanel, {
    session, shipName: shipForVoyage().name,
    english: () => language === text.en,
    powered: () => core.readiness(soloState).ready,
    paused:()=>inHold,
    deckRest:()=>living?.restingCrew(),
    preflightActive: () => !inHold && dialog.open && !network && (!livingPanel.hidden || !voyagePanel.hidden),
    helm: () => { launchAfterClose = true; dialog.close(); },
    warp: () => { warpAfterClose = true; dialog.close(); }
  });

  function openRepairHold(entry){
    if(inHold||!dialog.open||network||livingPanel.hidden||!window.BCMHullDive?.open||
       !window.BCMCalicoVoyageHost?.damage(entry.shipId)||document.getElementById("bcm-hull-dive"))return false;
    inHold=true;dialog.classList.add("bcm-calico-in-hold");dialog.inert=true;
    if(living.suspendForHold)living.suspendForHold();else living.show(false);session.suspend();
    const restore=result=>{
      if(!inHold)return;
      inHold=false;dialog.classList.remove("bcm-calico-in-hold");dialog.inert=false;
      if(result?.shipId===entry.shipId&&result.crewId===entry.crewId)living.returnFromHold(result);
      if(dialog.open){if(living.resumeFromHold)living.resumeFromHold(result);else living.show(true);}
    };
    try{
      window.BCMHullDive.open(restore,entry);
      if(!document.getElementById("bcm-hull-dive")){restore(null);return false;}
      return true;
    }catch(error){window.BCMHullDive.close?.();restore(null);console.error("Calico repair hold",error);return false;}
  }
  const mountLiving = () => session && window.BCMCalicoVoyage?.mountLivingDeck(livingPanel,session,{menu:()=>showTab("voyage"),hold:openRepairHold,close:()=>dialog.close(),powered:()=>core.readiness(soloState).ready,storage});
  let voyage = mountVoyage();
  let living = mountLiving();
  window.BCMCalicoLivingQA = () => living?.snapshot();
  /** The hold over the flight, one with the deck's. Resolves to false when this ship has no such deck. */
  window.BCMCalicoCockpitHold={async open(onClose,options){
    const mine=living,entry=!network&&!dialog.open?await mine?.cockpitEntry?.(options):null;
    if(!entry||options?.cancelled?.()||mine!==living||dialog.open||document.getElementById("bcm-hull-dive"))return false;
    // BUG-100: a hold that broke while it was being built stayed on the screen without frames: R3 was dead and the plain hold never came.
    let building=true;
    const finished=result=>{if(result?.shipId===entry.shipId)mine.returnFromHold(result);if(!building)onClose?.();};
    try{window.BCMHullDive.open(finished,entry);}
    catch(error){try{window.BCMHullDive.close?.();}catch(e){}document.getElementById("bcm-hull-dive")?.remove();throw error;}
    building=false;
    return !!document.getElementById("bcm-hull-dive");
  }};
  function syncShip() {
    const ship=shipForVoyage();
    if (!voyageCore || session?.shipId===ship.id) return;
    voyage?.dispose();
    living?.dispose();
    session=voyageCore.createSession(storage,ship.id,core);
    window.BCMCalicoVoyageHost?.bindSession?.(session);
    soloState=session.fit();
    voyage=mountVoyage();
    living=mountLiving();
  }

  let panelSpring = null;
  function cancelPanelSpring() {
    panelSpring?.cancel();
    panelSpring = null;
  }
  // IDEA-079: a compositor-only impulse, never a delay or a new UI state.
  function playPanelSpring(panel) {
    const impulse = window.BCMCrewCore?.dampedImpulse;
    if (!impulse || !panel.animate || window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const duration = .32;
    const frames = Array.from({length: 21}, (_, i) => {
      const y = Math.max(-4, Math.min(4, -impulse(duration*i/20, 120, 5, 8, duration)));
      return {transform: "translateY(" + y + "px)"};
    });
    panelSpring = panel.animate(frames, {duration: duration*1000, easing: "linear", id: "bcm-calico-panel-spring"});
    const animation = panelSpring;
    animation.onfinish = () => { if (panelSpring === animation) panelSpring = null; };
  }

  function showTab(tab, animate = false) {
    const showVoyage = !network && !!voyage && tab === "voyage";
    const showLiving = !network && tab === "living";
    // Solo always opens on the living deck. A missing/late module is
    // explicitly retriable, never a silent fallback into the legacy menu.
    if(showLiving && !living){
      if(!session && window.BCMCalicoVoyageCore){
        session=window.BCMCalicoVoyageCore.createSession(storage,shipForVoyage().id,core);
        window.BCMCalicoVoyageHost?.bindSession?.(session);
        soloState=session.fit();
      }
      living=mountLiving();
      if(!living){
        const status=document.createElement("p");status.setAttribute("role","status");
        status.textContent="Палуба ещё не загружена. Повтори вход.";
        const retry=document.createElement("button");retry.type="button";retry.textContent="Повторить загрузку";
        retry.addEventListener("click",()=>showTab("living"));
        livingPanel.replaceChildren(status,retry);
      }
    }
    if (showLiving && dialog.open) {
      session?.claimRingReward(window.BCMRingWeaponProgress);
      session?.claimFirstWins();
    }
    const changed = voyagePanel.hidden === showVoyage || livingPanel.hidden === showLiving;
    // Main view is not a modal. Only the legacy menu uses the top layer.
    if(dialog.open && dialog.matches(":modal")===showLiving){
      dialog.close();
      if(showLiving)dialog.show();else dialog.showModal();
    }
    dialog.classList.toggle("bcm-calico-living-open",showLiving);
    if (changed) cancelPanelSpring();
    fitPanel.hidden = showVoyage || showLiving;
    livingPanel.hidden = !showLiving;
    voyagePanel.hidden = !showVoyage;
    tabs.hidden = network || !voyage || showLiving;
    dialog.classList.toggle("bcm-calico-voyage-open", showVoyage || showLiving);
    for (const item of tabs.querySelectorAll("[data-calico-tab]")) {
      item.setAttribute("aria-pressed", String(item.dataset.calicoTab === (showLiving ? "living" : showVoyage ? "voyage" : "fit")));
    }
    voyage?.show(showVoyage && dialog.open);
    living?.show(showLiving && dialog.open);
    if(showLiving && dialog.open) session?.start({auto:true});
    if (animate && changed && dialog.open && !showLiving) playPanelSpring(showVoyage ? voyagePanel : fitPanel);
  }
  tabs.addEventListener("click", (event) => {
    const tab = event.target.closest("[data-calico-tab]");
    if (tab) showTab(tab.dataset.calicoTab, true);
  });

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

  function render() {
    const readiness = core.readiness(state);
    const powered = new Set(readiness.poweredCells);
    const locked = network && (revision === null || pending);
    link.dataset.status = connection;
    link.hidden = !network;
    if (network && link.textContent !== language[connection]) link.textContent = language[connection];
    peerLabel.dataset.count = String(peers.length);
    peerLabel.dataset.preparedCount = String(peers.filter((pilot) => pilot.prepared).length);
    peerLabel.hidden = connection !== "connected";
    const peerCopy = language.peers(peers.length, Number(peerLabel.dataset.preparedCount));
    if (peerLabel.textContent !== peerCopy) peerLabel.textContent = peerCopy;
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
      node.dataset.powered = String(powered.has(cell.id));
      if (cell.kind === "bay") node.setAttribute("aria-disabled", String(locked));
      label.textContent = language[cell.kind === "bridge" ? "bridge" : module || "empty"];
      crew.textContent = crewed ? language.assigned : "";
      node.setAttribute("aria-label", [label.textContent, (cell.row + 1) + "–" + (cell.col + 1),
        crew.textContent, powered.has(cell.id) ? language.energized : ""].filter(Boolean).join(", "));
    }

    for (const item of tools) item.setAttribute("aria-pressed", String(item.dataset.calicoTool === tool));
    prepareButton.disabled = locked || !readiness.ready || state.prepared;
    flyButton.hidden = network || !state.prepared;
    flyButton.textContent = language[source === "start" ? "fly" : "cockpit"];
    const status = state.prepared ? language.prepared : readiness.ready ? language.complete :
      language.missing + " · " + readiness.missing.map((item) => language[item]).join(" · ");
    if (checklist.textContent !== status) checklist.textContent = status;
  }

  function update(next) {
    if (next === state) return false;
    state = next;
    if (network) remoteState = next;
    else soloState = next;
    if (!network) session?.setFit(state);
    render();
    return true;
  }

  function showFeedback(rejected) {
    feedback.hidden = !rejected;
    feedback.textContent = rejected ? language.invalid : "";
  }

  function connect() {
    if (socket?.readyState === WebSocket.OPEN || socket?.readyState === WebSocket.CONNECTING) return;
    connection = "connecting";
    revision = null;
    peers = [];
    remoteState = core.rotate(core.createState(), remoteState.rotation);
    if (network) { state = remoteState; render(); }
    socket = new WebSocket("ws://" + window.location.host + "/ws");
    socket.addEventListener("open", () => socket.send(JSON.stringify({ type: "deck:get" })));
    socket.addEventListener("message", (event) => {
      const message = JSON.parse(event.data);
      if (message.type !== "deck:state") return;
      connection = "connected";
      revision = message.revision;
      peers = message.peers;
      remoteState = core.normalizeState({ ...message.state, rotation: remoteState.rotation });
      if (message.ack) pending = false;
      if (!network) return;
      state = remoteState;
      if (message.ack) showFeedback(!!message.code);
      render();
      if (message.ack && !message.code && state.prepared && dialog.open) {
        dialog.querySelector("[data-calico-close]").focus({ preventScroll: true });
      }
    });
    socket.addEventListener("close", () => {
      connection = "closed";
      revision = null;
      pending = false;
      peers = [];
      if (network) render();
    });
  }

  function act(action, cellId = null, module = null) {
    if (network) {
      if (socket?.readyState !== WebSocket.OPEN || revision === null || pending) return false;
      socket.send(JSON.stringify({ type: "deck:command", revision, action, cellId, module }));
      pending = true;
      render();
      return true;
    }
    const next = action === "prepare" ? core.prepare(state) :
      action === "crew" ? core.assignCrew(state, cellId) : core.place(state, cellId, module);
    const changed = update(next);
    showFeedback(!changed);
    return changed;
  }

  function open(entry) {
    if (dialog.open) return;
    cancelPanelSpring();
    source = entry.dataset.calicoEntry;
    network = source === "online";
    const warp = entry.closest(".bcm-warp-overlay");
    if(warp?.hidden)return;
    openedBy=entry;
    // Native close is queued; release any old lease before taking a new one.
    originLease?.release();originLease=null;pausedApi?.pauseForWarp(false);pausedApi=null;
    const api=window.BCMiniSimAPI,transition=window.BCMSceneTransition;
    // A map or strategy is a retained source, not a request to cancel its
    // target, reset the route or transfer to another hull.
    const underlay=warp||entry.closest("[data-tactical-panel]");
    if(source!=="start"&&source!=="online"&&api?.getRuntime?.().running){
      api.releaseFlightPointerLock();
      if(api.claimDeckPause&&transition){
        const release=api.claimDeckPause();
        originLease=transition.claimOrigin(underlay,release);
      }else{
        api.pauseForWarp(true);pausedApi=api;
      }
    }else if(underlay&&transition)originLease=transition.claimOrigin(underlay);
    if (!network) {
      if(source!=="warp"&&source!=="strategy")living?.show(false);
      syncShip();
      window.BCMCalicoVoyageHost?.bindDamage(session?.shipId);
    }
    state = network ? remoteState : soloState;
    language = labels();
    for (const item of entries) item.textContent = entryLabel(item.dataset.calicoEntry);
    for (const item of dialog.querySelectorAll("[data-label]")) item.textContent = item.dataset.label === "title" && !network ? shipForVoyage().name : language[item.dataset.label];
    feedback.hidden = true;
    launchAfterClose = false;
    warpAfterClose = false;
    render();
    if(!network)dialog.show();else dialog.showModal();
    showTab(network ? "fit" : "living");
    // Owner 27.12: from the cockpit the ship is seen from above, comes near and turns into its section.
    if(source==="flight")living?.unfold?.();
    if(!network){dialog.dataset.calicoOrigin=source;transition?.enterPanel(dialog,shipForVoyage().name);}
    if (network) connect();
  }

  function entryLabel(name) {
    const en=labels()===text.en,pad=window.BCMInputDevice?.kind==="pad";
    // X and Y are gamepad buttons: with a keyboard or a finger the entry is only clicked.
    if(name==="warp"||name==="strategy")return (en?"Board own ship":"На борт своего корабля")+(pad?name==="warp"?" · X":" · Y":"");
    return labels()[name === "online" ? "onlineEntry" : "entry"] + (name === "flight" ? " · K" : "");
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
  const tacticsPanel=root.querySelector("[data-tactical-panel]");
  if(tacticsPanel)addEntry(tacticsPanel,"strategy");
  if (networkEnabled && networkDescription) {
    addEntry(networkDescription, "online");
  }

  function syncNetworkMenu() {
    if (!networkEnabled || !networkDescription) return;
    const online = entries.find(item => item.dataset.calicoEntry === "online");
    if (online) networkDescription.replaceChildren(document.createTextNode(labels().networkIntro + " "), online);
  }
  syncNetworkMenu();

  // Warp creates its own menu at runtime. Attach after it opens, without changing navigation.
  const modeObserver = new MutationObserver(() => {
    const panel=root.querySelector("[data-tactical-panel]");
    if(panel&&!panel.querySelector('[data-calico-entry="strategy"]'))addEntry(panel,"strategy");
    if (!root.classList.contains("bcm-warp-open")) return;
    const actions = root.querySelector(".bcm-warp-map-view .bcm-warp-actions");
    if (actions && !actions.querySelector('[data-calico-entry="warp"]')) addEntry(actions, "warp");
    const mapTop=root.querySelector(".bcm-warp-overlay .bcm-warp-topbar");
    if(mapTop&&!mapTop.querySelector("[data-calico-map-browse]")){
      addEntry(mapTop,"warp");entries[entries.length-1].dataset.calicoMapBrowse="";
    }
  });
  modeObserver.observe(root, { attributeFilter: ["class"] });
  window.addEventListener("bcm:input-device",()=>{for(const item of entries)item.textContent=entryLabel(item.dataset.calicoEntry);});
  const title = root.querySelector(".bcm-mini-sim-title");
  if (title) new MutationObserver(() => {
    for (const item of entries) item.textContent = entryLabel(item.dataset.calicoEntry);
    syncNetworkMenu();
  }).observe(title, { childList: true });

  window.addEventListener("keydown", (event) => {
    // Hull Dive handles U in the capture phase even while flight is paused.
    if(inHold)return;
    if(dialog.open && dialog.classList.contains("bcm-calico-living-open")){
      if(event.code==="Escape"){event.preventDefault();event.stopImmediatePropagation();dialog.close();return;}
      // Route hero input before the flight guard stops propagation.
      living?.keyInput(event);
      // Flight must not receive keys while this non-modal scene owns input.
      if(!["Tab","Enter","Space"].includes(event.code)){event.preventDefault();event.stopImmediatePropagation();return;}
    }
    if (dialog.open && event.code === "KeyU") {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    // K with the small hold over the flight: the hold itself takes it and fills the screen.
    if (event.code === "KeyK" && !dialog.open && document.getElementById("bcm-hull-dive")) return;
    if (dialog.open || event.code !== "KeyK" || event.repeat ||
        event.altKey || event.ctrlKey || event.metaKey ||
        event.target.closest?.("input, select, textarea, [contenteditable]")) return;
    const flightEntry = entries.find((item) => item.dataset.calicoEntry === (root.classList.contains("bcm-tactical-active")?"strategy":"flight"));
    if (!flightEntry?.offsetParent || root.querySelector(".bcm-mini-sim-settings:not([hidden])")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    open(flightEntry);
  }, true);
  document.addEventListener("click", (event) => {
    if (dialog.open && !dialog.contains(event.target) && !(inHold&&event.target.closest?.("#bcm-hull-dive"))) {
      event.preventDefault();
      event.stopImmediatePropagation();
    }
  }, true);
  dialog.addEventListener("keydown", (event) => event.stopPropagation());
  dialog.addEventListener("keyup", (event) => event.stopPropagation());
  dialog.addEventListener("close", () => {
    // Native dialog.close() queues its close event. A quick reopen may already
    // own a new pause and visible voyage by the time the old event arrives.
    if (dialog.open) return;
    if(inHold)window.BCMHullDive?.close?.();
    cancelPanelSpring();
    dialog.classList.remove("bcm-calico-living-open");
    pausedApi?.pauseForWarp(false);
    pausedApi = null;
    originLease?.release();originLease=null;
    voyage?.show(false);
    const origin=openedBy?.dataset?.calicoEntry;
    const retain=(origin==="warp"||origin==="strategy")&&!launchAfterClose&&!warpAfterClose&&!inHold;
    if(!retain||!living?.park())living?.show(false);
    const previousEntry = openedBy;
    openedBy = null;
    if (warpAfterClose) {
      warpAfterClose = false;
      if (!window.BCMCalicoVoyageHost?.openWarp() && previousEntry) {
        open(previousEntry);
        voyage?.unavailable();
      }
    } else if (launchAfterClose) {
      launchAfterClose = false;
      previousEntry?.closest?.(".bcm-warp-overlay")?.querySelector("[data-warp-close]")?.click();
      if (!window.BCMCalicoVoyageHost?.takeHelm()) solo?.click();
    } else {
      previousEntry?.focus({ preventScroll: true });
    }
  });

  dialog.querySelector("[data-calico-close]").addEventListener("click", () => dialog.close());
  dialog.querySelector("[data-calico-rotate]").addEventListener("click", () => update(core.rotate(state, 1)));
  prepareButton.addEventListener("click", () => {
    if (act("prepare") && !network) flyButton.focus({ preventScroll: true });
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
    if (!cell || cell.disabled || cell.getAttribute("aria-disabled") === "true") return;
    const id = cell.dataset.calicoCell;
    if (tool === "crew") act("crew", id);
    else act("place", id, tool === "remove" ? null : tool);
  });
})();
