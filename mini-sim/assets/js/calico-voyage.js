(() => {
  "use strict";

  const core = window.BCMCalicoVoyageCore;
  const host = window.BCMCalicoVoyageHost;
  if (!core || !host) return;
  const crewArt = ["one_eye_robot", "spherical_robot", "hooded_traveller"].map(name =>
    new URL("../mesh/twinsun_characters_test/" + name + "_blockout.png", document.currentScript.src).href);
  const roles = { bridge: "helm", power: "engine", cargo: "crates", turret: "gun", workshop: "pump", medbay: "medical" };
  const ru = {
    bridge: "Мостик", power: "Реактор", cargo: "Трюм", turret: "Турель", workshop: "Мастерская", medbay: "Лазарет",
    engineer: "Инженер", quartermaster: "Снабженец", gunner: "Стрелок",
    helm: "Взять штурвал", warp: "Открыть Warp", buy: "Купить руду", sell: "Продать руду",
    fire: "Залп по перехватчику", repair: "Ремонт корпуса", emergency: "Аварийное восстановление",
    credits: "Кредиты", ore: "Руда", hull: "Корпус", charge: "Заряд турели",
    food:"Еда", water:"Питьевая вода", scrap:"Лом", filter:"Фильтры", buyScrap:"Купить лом", craftFilter:"Фильтр: лом + вода", installFilter:"Установить фильтр", filterActive:"Активен", eat:"Поесть", drink:"Выпить", buyFood:"Купить еду", buyWater:"Купить воду", rest:"Отдыхает", fatigue:"Истощение: скорость −30%, меткость −50%",fatigueMiss:"Промах: стрелки истощены.",
    home: "ONI CSS", opus: "Орбита Opus", flight: "Сектор", dock: "Перед вылетом",
    buying: "Купи руду у ONI CSS по 3 кредита. Затем проложи Warp к Opus (−41, 30).",
    homeBound: "Рейс завершён. Вернись к ONI CSS за следующей партией.",
    carrying: "Руда в трюме. Следующая точка — Opus (−41, 30).",
    selling: "Продай руду на Opus по 7 кредитов за единицу.",
    combat: "Перехватчик атакует. Отправь стрелка к турели и дай залп после зарядки.",
    wreck: "Корпус уничтожен. Физический корпус восстанавливается в трюме; резервный — ограниченным аварийным действием.",
    unfitted: "Трюму нужно питание. Проверь генератор, реле и склад в «Оснащении».",
    reactorIdle: "Отправь члена экипажа в реактор, чтобы запитать корабль.",
    holdIdle: "Назначь члена экипажа в трюм для работы с грузом.",
    pilot: "Сядь за штурвал Calico Evac, чтобы начать рейс из ONI CSS.",
    offRoute: "Найди на карте Warp ONI CSS или Opus. Торговые операции доступны в этих секторах.",
    crew: "Выбери члена экипажа, затем укажи отсек на палубе.",
    blocked: "Переход пока недоступен. Закончи текущий манёвр.",
    autoCrew:"Автономный режим", manualCrew:"Ручные команды", jobNames:{food:"За едой",water:"За водой",rest:"Восстановление",return:"Возврат на пост",duty:"Рабочий пост"},
    move: "Идёт", idle: "На посту", threat: "Перехватчик",
    phaseNames:{docked:"Стоянка",voyage:"Рейс",encounter:"Бой",disabled:"Недоступен"},activeTime:"Активное время",airLabel:"Воздух отсека",fireLabel:"Огонь",smokeLabel:"Дым",waterLabel:"Затопление",vacuum:"Недостаточно воздуха",suitLabel:"Резерв воздуха",healthLabel:"Здоровье",evacuation:"Эвакуация в лазарет",needsNames:["Сытость","Вода","Бодрость"]
  };
  const en = {
    bridge: "Bridge", power: "Reactor", cargo: "Cargo hold", turret: "Turret", workshop: "Workshop", medbay: "Medbay",
    engineer: "Engineer", quartermaster: "Quartermaster", gunner: "Gunner",
    helm: "Take the helm", warp: "Open Warp", buy: "Buy ore", sell: "Sell ore",
    fire: "Fire on interceptor", repair: "Repair hull", emergency: "Emergency recovery",
    credits: "Credits", ore: "Ore", hull: "Hull", charge: "Turret charge",
    food:"Food", water:"Drinking water", scrap:"Scrap", filter:"Filters", buyScrap:"Buy scrap", craftFilter:"Filter: scrap + water", installFilter:"Install filter", filterActive:"Active", eat:"Eat", drink:"Drink", buyFood:"Buy food", buyWater:"Buy water", rest:"Resting", fatigue:"Exhausted: speed −30%, accuracy −50%",fatigueMiss:"Miss: turret crew exhausted.",
    home: "ONI CSS", opus: "Opus orbit", flight: "Sector", dock: "Before departure",
    buying: "Buy ore at ONI CSS for 3 credits. Plot a Warp jump to Opus (−41, 30).",
    homeBound: "Delivery complete. Return to ONI CSS for another shipment.",
    carrying: "Ore aboard. Next stop: Opus (−41, 30).",
    selling: "Sell ore at Opus for 7 credits per unit.",
    combat: "Interceptor incoming. Send your gunner to the turret and fire when charged.",
    wreck: "Hull disabled. Use Hull Dive for physical repairs; fallback recovery has a limited separate action.",
    unfitted: "Cargo needs power. Check the generator, relays and storage in Outfitting.",
    reactorIdle: "Send a crew member to the reactor to restore power.",
    holdIdle: "Assign a crew member to the cargo hold to handle the shipment.",
    pilot: "Take the helm of Calico Evac to depart from ONI CSS.",
    offRoute: "Find ONI CSS or Opus on the Warp chart. Trade is available in those sectors.",
    crew: "Select a crew member, then select a room on the deck.",
    blocked: "Finish the current maneuver before leaving this view.",
    autoCrew:"Autonomous crew", manualCrew:"Manual orders", jobNames:{food:"Fetching food",water:"Fetching water",rest:"Resting",return:"Returning to duty",duty:"Duty"},
    move: "En route", idle: "On station", threat: "Interceptor",
    phaseNames:{docked:"Docked",voyage:"Voyage",encounter:"Encounter",disabled:"Disabled"},activeTime:"Active time",airLabel:"Compartment air",fireLabel:"Fire",smokeLabel:"Smoke",waterLabel:"Flooding",vacuum:"Unsafe air",suitLabel:"Air reserve",healthLabel:"Health",evacuation:"Medbay evacuation",needsNames:["Satiety","Water","Energy"]
  };

  function mount(container, hooks) {
    const session = hooks.session;
    if (!session) return null;
    let state = session.voyage();
    const roster = session.roster();
    let selected = roster.find(c=>c.post==="weapons")?.id ?? roster[2]?.id ?? roster[0]?.id;
    let active = false;
    let message = "";

    container.className = "bcm-calico-voyage";
    container.innerHTML =
      '<header class="calico-voyage-brief"><div><strong data-voyage-sector></strong>' +
      '<p data-voyage-phase></p><p data-voyage-intent aria-live="polite"></p></div></header>' +
      '<div class="calico-voyage-main"><section class="calico-voyage-deck">' +
      '<div class="calico-voyage-map" role="group" aria-label="Calico Evac">' +
      '<div class="calico-voyage-paths" aria-hidden="true"></div></div>' +
      '<p class="calico-voyage-crew-help" data-voyage-label="crew"></p>' +
      '<div class="calico-voyage-crew"></div></section>' +
      '<aside class="calico-voyage-ops"><div class="calico-voyage-stats">' +
      ["credits", "ore", "hull", "charge", "food", "water", "scrap", "filter"].map(key =>
        '<div><span data-voyage-label="' + key + '"></span><strong data-voyage-stat="' + key + '"></strong></div>'
      ).join("") + '</div><div class="calico-voyage-contact" data-voyage-contact hidden></div>' +
      '<div class="calico-voyage-actions">' +
      ["helm", "warp", "autoCrew", "buy", "sell", "fire", "repair", "emergency", "eat", "drink", "buyFood", "buyWater", "buyScrap", "craftFilter", "installFilter"].map(action =>
        '<button type="button" data-voyage-action="' + action + '" data-voyage-label="' + action + '"></button>'
      ).join("") + '</div><p data-voyage-message hidden role="status"></p></aside></div>';
    const map = container.querySelector(".calico-voyage-map");
    map.setAttribute("aria-label", hooks.shipName || session.shipId);
    const brief = container.querySelector("[data-voyage-sector]");
    if (/^[a-z0-9-]+$/.test(session.shipId)) brief.parentElement.parentElement.style.setProperty("--voyage-ship-preview", `url("../mesh/ships/previews/${session.shipId}.webp")`);
    const phaseNode=container.querySelector("[data-voyage-phase]");
    const intent = container.querySelector("[data-voyage-intent]");
    const contact = container.querySelector("[data-voyage-contact]");
    const feedback = container.querySelector("[data-voyage-message]");
    const paths = container.querySelector(".calico-voyage-paths");
    const crewList = container.querySelector(".calico-voyage-crew");
    const crewNodes = new Map();
    const rooms = new Map();
    const statNodes = new Map([...container.querySelectorAll("[data-voyage-stat]")]
      .map(node => [node.dataset.voyageStat, node]));
    const actions = new Map([...container.querySelectorAll("[data-voyage-action]")]
      .map(node => [node.dataset.voyageAction, node]));
    const labelNodes = [...container.querySelectorAll("[data-voyage-label]")];

    function drawPaths() {
      if (!map.clientWidth) return;
      for (const [from, to] of core.LINKS) {
        const a = core.NODES[from], b = core.NODES[to];
        const dx = (b.x - a.x) * map.clientWidth / 100;
        const dy = (b.y - a.y) * map.clientHeight / 100;
        const edge = document.createElement("span");
        edge.className = "calico-voyage-conduit";
        edge.style.left = a.x + "%";
        edge.style.top = a.y + "%";
        edge.style.width = Math.hypot(dx, dy) + "px";
        edge.style.transform = "rotate(" + Math.atan2(dy, dx) + "rad)";
        paths.append(edge);
      }
    }
    const resize = new ResizeObserver(() => {
      paths.replaceChildren();
      drawPaths();
    });
    resize.observe(map);

    function applyArt(node, role) {
      const kits = window.BCMHoldKits;
      if (!kits) return;
      const item = role === "crates" ? { kit: "cargo", i: kits?.list("cargo", "crates")[0] } :
        kits?.pick("cargo", role);
      const sprite = item && kits.atlas[item.kit]?.items?.[item.i];
      const url = item && kits.url(item.kit);
      if (!sprite || !url) return;
      const [x, y, right, bottom] = sprite;
      const width = right - x, height = bottom - y;
      node.style.setProperty("--room-atlas", "url(" + JSON.stringify(url) + ")");
      node.style.setProperty("--room-sprite-scale", (100 / width) + "% " + (100 / height) + "%");
      node.style.setProperty("--room-sprite-position", (100 * x / (1 - width)) + "% " +
        (100 * y / (1 - height)) + "%");
    }

    function setPosition(element, node) {
      element.style.left = node.x + "%";
      element.style.top = node.y + "%";
    }

    for (const [id, node] of Object.entries(core.NODES)) {
      if (node.kind !== "room") continue;
      const room = document.createElement("button");
      room.type = "button";
      room.className = "calico-voyage-room";
      room.dataset.room = id;
      room.dataset.voyageRoom = id;
      applyArt(room, roles[id]);
      const label = document.createElement("strong");
      room.append(label);
      setPosition(room, node);
      room.addEventListener("click", () => {
        message = "";
        session.command(selected,id);state=session.voyage();
        render();
      });
      rooms.set(id, { room, label });
      map.append(room);
    }

    for (const [index, crew] of roster.entries()) {
      const actor = document.createElement("button");
      actor.type="button";
      actor.className = "calico-voyage-agent";
      actor.dataset.voyageCrew = crew.id;
      actor.dataset.crewIndex = String(index);
      const figure = document.createElement("img");
      figure.src = crewArt[index % crewArt.length];
      actor.dataset.voyagePost = crew.post || crew.id;
      actor.dataset.voyageAt = state.crew[crew.id].at;
      figure.alt = "";
      actor.append(figure);
      actor.addEventListener("click",()=>{selected=crew.id;render();});
      map.append(actor);

      const row = document.createElement("button");
      row.type = "button";
      row.dataset.voyageSelect = crew.id;
      row.dataset.voyagePost = crew.post || crew.id;
      row.dataset.crewIndex = String(index);
      const portrait = document.createElement("span");
      portrait.className = "calico-voyage-portrait";
      portrait.setAttribute("aria-hidden", "true");
      const portraitImage = figure.cloneNode();
      portrait.append(portraitImage);
      const copy = document.createElement("span");
      const name = document.createElement("strong");
      const job = document.createElement("small");
      const needs=document.createElement("small");
      needs.dataset.voyageNeeds=crew.id;
      copy.append(name, job, needs);
      row.append(portrait, copy);
      row.addEventListener("click", () => {
        selected = crew.id;
        render();
      });
      crewList.append(row);
      crewNodes.set(crew.id, { actor, row, name, job, needs });
    }

    function update(next) {
      if (next === state) return;
      state = next;
      session.setVoyage(state);
    }

    function refreshLocation() {
      const D = host.damage(session.shipId);
      const sector = host.selectedShip()?.id === session.shipId ? host.sector() : null;
      if (D) update(core.projectDamage(state, D));
      if (sector) update(core.locate(state, sector));
      return sector;
    }

    function setText(node, value) {
      const copy = String(value);
      if (node.textContent !== copy) node.textContent = copy;
    }

    function render(sector = host.selectedShip()?.id === session.shipId ? host.sector() : null) {
      const l = hooks.english() ? en : ru;
      const D = host.damage(session.shipId);
      const configuration = { powered: hooks.powered(), damage: D };
      if (D) update(core.projectDamage(state,D));
      const status = core.status(state, configuration);
      const autoButton=actions.get("autoCrew");
      for (const element of labelNodes) setText(element, l[element.dataset.voyageLabel]);
      const selectedJob=session.job(selected);
      autoButton.disabled=!selectedJob;
      autoButton.setAttribute("aria-pressed",String(!!selectedJob?.auto));
      setText(autoButton,selectedJob?.auto?l.autoCrew:l.manualCrew);
      brief.textContent = !sector ? l.dock : status.port === "oni" ? l.home : status.port === "opus"
        ? l.opus : l.flight + " " + sector.x + ", " + sector.y;
      const phase=session.phase({running:host.selectedShip()?.id===session.shipId&&host.running(),sector});
      phaseNode.dataset.voyagePhase=phase;
      phaseNode.dataset.activeSeconds=String(session.activeSeconds());
      setText(phaseNode,(l.phaseNames[phase]||phase)+" · "+l.activeTime+": "+Math.floor(session.activeSeconds())+" s");
      let instruction = "offRoute";
      if (!sector) instruction = "pilot";
      else if (state.hull <= 0) instruction = "wreck";
      else if (!configuration.powered) instruction = "unfitted";
      else if (!status.powerStaffed) instruction = "reactorIdle";
      else if (status.combat) instruction = "combat";
      else if (status.port && !status.cargoStaffed) instruction = "holdIdle";
      else if (status.port === "oni") instruction = state.ore ? "carrying" : "buying";
      else if (status.port === "opus") instruction = state.ore ? "selling" : "homeBound";
      if (intent.textContent !== l[instruction]) intent.textContent = l[instruction];
      setText(statNodes.get("credits"), state.credits);
      setText(statNodes.get("ore"), state.ore + " / " + core.RULES.maxOre);
      setText(statNodes.get("hull"), D ? Math.round(D.hp()) + " / " + D.maxHp() : state.hull + " / " + core.RULES.maxHull);
      setText(statNodes.get("charge"), state.charge + " / " + core.RULES.maxCharge);
      const supplies=session.supplies();
      setText(statNodes.get("food"),supplies.food+" / "+supplies.capacity);
      setText(statNodes.get("water"),supplies.water+" / "+supplies.capacity);
      const onboard=host.running()&&host.selectedShip()?.id===session.shipId;
      const stock=session.workshopStock();
      setText(statNodes.get("scrap"),stock.scrap+" / "+stock.capacity);
      const filterLeft=D?.filterRemaining?.()??0;
      setText(statNodes.get("filter"),stock.filter+" / "+stock.capacity+(filterLeft>0?" · "+l.filterActive+" "+Math.ceil(filterLeft)+"s":""));
      actions.get("installFilter").disabled=!onboard||!session.canInstallFilter(configuration);
      actions.get("buyScrap").hidden=!sector||status.port!=="oni";
      actions.get("buyScrap").disabled=!onboard||!session.canBuyScrap(configuration);
      setText(actions.get("buyScrap"),l.buyScrap+" · "+core.SUPPLY_RULES.price);
      actions.get("craftFilter").disabled=!onboard||!session.canCraftFilter(configuration);
      for(const [action,kind] of [["eat","food"],["drink","water"]]){
        actions.get(action).disabled=!onboard||!session.canUseSupply(selected,kind);
      }
      for(const [action,kind] of [["buyFood","food"],["buyWater","water"]]){
        const button=actions.get(action);
        button.hidden=!sector||status.port!=="oni";
        button.disabled=!onboard||!sector||!session.canBuySupply(kind,configuration);
        setText(button,l[action]+" · "+core.SUPPLY_RULES.price);
      }
      contact.hidden = !status.combat;
      if (status.combat) contact.textContent = l.threat + " · " + status.combat.hp;
      actions.get("warp").hidden = !sector;
      actions.get("buy").hidden = !sector || status.port !== "oni";
      actions.get("sell").hidden = !sector || status.port !== "opus";
      actions.get("fire").hidden = !sector || !status.combat;
      actions.get("repair").hidden = !sector || (D ? D.hp() >= D.maxHp() - 1e-6 : state.hull >= core.RULES.maxHull);
      actions.get("emergency").hidden = !sector || !!D || state.hull !== 0;
      actions.get("emergency").disabled = !sector || !status.canEmergencyRepair;
      actions.get("emergency").textContent = l.emergency + " · " + (2 - state.emergencyRepairs) + "/2";
      actions.get("warp").disabled = !sector || state.hull <= 0;
      actions.get("buy").disabled = !sector || !status.canBuy;
      actions.get("sell").disabled = !sector || !status.canSell;
      actions.get("fire").disabled = !sector || !status.canFire;
      actions.get("repair").disabled = !sector || !status.canRepair;
      actions.get("buy").textContent = l.buy + " · " + core.RULES.buyPrice;
      actions.get("sell").textContent = l.sell + " · +" + core.RULES.sellPrice;
      feedback.hidden = !message;
      feedback.textContent = message ? l[message] : "";

      for (const [id, { room, label }] of rooms) {
        setText(label, l[id]);
        room.dataset.staffed = String(core.staffed(state.crew,id,D));
        const condition=core.compartmentConditions(id,D);
        if(!condition){
          for(const key of ["air","fire","smoke","water","hazard"])delete room.dataset[key];
          room.removeAttribute("title");
        }else{
          for(const key of ["air","fire","smoke","water"])room.dataset[key]=String(Math.round(condition[key]*100));
          room.dataset.hazard=condition.fire>.2?"fire":condition.air<core.MIN_BREATHABLE_AIR||condition.smoke>.65?"air":condition.water>.6?"water":"none";
          room.title=l.airLabel+" "+room.dataset.air+"% · "+l.fireLabel+" "+room.dataset.fire+"% · "+l.smokeLabel+" "+room.dataset.smoke+"% · "+l.waterLabel+" "+room.dataset.water+"%"+(condition.air<core.MIN_BREATHABLE_AIR?" · "+l.vacuum:"");
        }
      }
      const grouped = new Map();
      for (const [id, member] of Object.entries(state.crew)) { const group=grouped.get(member.at)||[]; group.push(id); grouped.set(member.at,group); }
      for (const [id, { actor, row, name, job, needs }] of crewNodes) {
        const crew = state.crew[id];
        const walking = crew.at !== crew.target;
        const group=grouped.get(crew.at), index=group.indexOf(id), node=core.NODES[crew.at];
        const angle=index * 2*Math.PI/group.length, radius=group.length>1?Math.min(6, 2.2+group.length*.35):0;
        setPosition(actor, {x:node.x+Math.cos(angle)*radius,y:node.y+Math.sin(angle)*radius});
        actor.dataset.voyageAt=crew.at;
        actor.dataset.selected = String(id === selected);
        actor.dataset.walking = String(walking);
        row.setAttribute("aria-pressed", String(id === selected));
        const post=crew.post || id;
        const label=host.postLabel(post,hooks.english()) || l[id] || post;
        setText(name, label + (/-\d+$/.test(id) ? " " + id.split("-").pop() : ""));
        const assignment=session.job(id);
        actor.setAttribute("aria-label",label);
        actor.setAttribute("aria-pressed",String(id===selected));
        setText(job,(assignment?.auto?l.jobNames[assignment.task]:(walking?l.move:crew.at==="medbay"?l.rest:l.idle))+" · "+l[crew.target]);
        const values=session.needs(id);
        if(values){
          needs.dataset.satiety=String(values.satiety);needs.dataset.water=String(values.water);needs.dataset.energy=String(values.energy);
          const exhausted=values.energy<core.EXHAUSTION.threshold;
          needs.dataset.exhausted=String(exhausted);
          const air=core.compartmentAir(crew.at,D);
          if(air===null)delete needs.dataset.air;
          else needs.dataset.air=String(Math.round(air*100));
          const survival=D?.crewSurvival?.(id);
          if(survival){needs.dataset.suitSeconds=String(Math.ceil(survival.airSeconds));needs.dataset.health=String(Math.ceil(survival.health));}
          else {delete needs.dataset.suitSeconds;delete needs.dataset.health;}
          setText(needs,[values.satiety,values.water,values.energy].map((v,i)=>l.needsNames[i]+" "+v+"%").join(" · ")+(exhausted?" · "+l.fatigue:"")+
            (air===null?"":" · "+l.airLabel+" "+needs.dataset.air+"%"+(air<core.MIN_BREATHABLE_AIR?" · "+l.vacuum:""))+
            (survival?" · "+l.suitLabel+" "+needs.dataset.suitSeconds+" s · "+l.healthLabel+" "+needs.dataset.health+"%"+(survival.incapacitated?" · "+l.evacuation:""):""));
        }
      }
    }

    actions.get("helm").addEventListener("click", hooks.helm);
    actions.get("warp").addEventListener("click", hooks.warp);
    actions.get("autoCrew").addEventListener("click",()=>{
      const job=session.job(selected);
      if(job)session.setAuto(selected,!job.auto);
      state=session.voyage();render();
    });
    for (const action of ["buy", "sell", "fire", "repair", "emergency"]) {
      actions.get(action).addEventListener("click", () => {
        if (!refreshLocation()) return;
        const rules = { powered: hooks.powered(), damage: host.damage(session.shipId) };
        message="";
        if(action==="fire"){
          const shot=session.fire(rules);state=session.voyage();
          if(shot.fired&&!shot.hit)message="fatigueMiss";
          render();return;
        }
        const next = action === "repair" ? core.repair(state, rules) : action === "emergency" ? core.emergencyRepair(state, rules)
          : core.trade(state, action, rules);
        update(next);
        render();
      });
    }

    for(const [action,kind] of [["eat","food"],["drink","water"],["buyFood","food"],["buyWater","water"]]){
      actions.get(action).addEventListener("click",()=>{
        if(!host.running()||host.selectedShip()?.id!==session.shipId)return;
        const sector=refreshLocation();
        if(action==="eat"||action==="drink")session.useSupply(selected,kind);
        else if(sector)session.buySupply(kind,{powered:hooks.powered(),damage:host.damage(session.shipId)});
        state=session.voyage();render(sector);
      });
    }

    for(const [action,method] of [["buyScrap","buyScrap"],["craftFilter","craftFilter"],["installFilter","installFilter"]]){
      actions.get(action).addEventListener("click",()=>{
        if(!host.running()||host.selectedShip()?.id!==session.shipId)return;
        refreshLocation();
        session[method]({powered:hooks.powered(),damage:host.damage(session.shipId)});
        state=session.voyage();render();
      });
    }

    function cycle() {
      if (!session.started() || document.hidden || host.selectedShip()?.id !== session.shipId) {session.suspend();return;}
      const sector = refreshLocation(), D = host.damage(session.shipId);
      // Only bridge an idle host: flight/Hull Dive already step physical damage when active.
      state = session.advanceTo(performance.now(),{ powered: hooks.powered(), damage: D, encounterActive: !!sector, crewActive:host.running(),
        beforeTick(){if(D&&host.damageIdle())for(let i=0;i<17;i++)D.step(.05,"space");} });
      if (active) render(sector);
    }
    // A single timer lives with the mounted session, not the dialog. scripts/calico-life-probe.mjs.
    const timer = setInterval(cycle, core.VOYAGE_TICK_MS);
    const suspendClock=()=>session.suspend();
    document.addEventListener("visibilitychange",suspendClock);
    return {
      show(value) {
        active = value;
        if (active) {
          session.start({auto:true});
          render(refreshLocation());
          paths.replaceChildren();
          drawPaths();
        }
      },
      unavailable() { message = "blocked"; if (active) render(); },
      dispose() { clearInterval(timer); document.removeEventListener("visibilitychange",suspendClock);session.suspend();resize.disconnect(); }
    };
  }

  window.BCMCalicoVoyage = Object.freeze({ mount });
})();
