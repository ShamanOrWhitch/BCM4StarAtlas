/* SAGE map helpers for Mini-Sim over window.BCMSageMap (generated from Galia).
   Pure lookups: which star or station sits at [x, y], what to call a sector,
   and which Galia system a station opens. IDEA-014. */
(function () {
  "use strict";
  const data = window.BCMSageMap || { stars: [], css: [], systems: [], kindColor: [], factionTone: {} };

  const stars = (data.stars || []).map((row) => ({ x: row[0], y: row[1], kind: row[2], size: row[3], name: row[4] }));
  const starByKey = new Map(stars.map((star) => [star.x + "," + star.y, star]));
  const cssByKey = new Map((data.css || []).map((css) => [css.x + "," + css.y, css]));
  const systemById = new Map((data.systems || []).map((system) => [system.id, system]));

  // Mini-Sim landmarks: places the game adds on top of the Galia map. They are
  // not SAGE systems and never go into Galia data. Planet Fable is the owner's
  // test planet, one jump north-east of ONI CSS (IDEA-002, 16.11.2026).
  const landmarks = [
    // Owner 18.11.2026: Fable took the start at ONI CSS (newest work in the
    // epicentre); the old desert island, Twinsun, lies straight north. Every
    // hundred years a message comes: the planets change sectors.
    { id: "twinsun", x: -40, y: 31, name: "Twinsun · пустыня, ушедшая с ONI", planet: "first", color: "#ff9a4a" },
    // Owner 30.11.2026: Fable, Dr Fable's own planet (the blue storm world), back in its first sector north-east of
    // ONI CSS; ONI CSS itself lands on Akenat.
    { id: "fable", x: -39, y: 31, name: "Fable · планета Dr Fable", planet: "fable", color: "#4aa8ff" },
    // Planet Opus (Claude Opus 5.5 at the owner's invitation): straight west of ONI CSS.
    { id: "opus", x: -41, y: 30, name: "Opus · планета фокуса", planet: "opus", color: "#ffb347" },
    // Owner 26.11.2026 (IDEA-033): Orbis, a whole sphere planet to fly over, one jump south-east of ONI CSS.
    { id: "orbis", x: -39, y: 29, name: "Орбис · планета-шар", planet: "orbis", color: "#6fc3ff" },
    // Owner 26.11.2026 (IDEA-035/036), 29.11.2026 "Бои фракций в центре": the centre of the map, where MUD,
    // ONI and Ustur fighters fight round an asteroid assembly.
    { id: "battle", x: 0, y: 0, name: "Центр карты · бой фракций", planet: "battle", color: "#ff6a5a" }
  ];
  // Author's "School of magicians on Sirius", 08.06.2023, partial archive.
  // Coordinates are a provisional Mini-Sim design anchor, NOT SAGE data or a
  // location quoted from the tale. Never overwrite an existing map object.
  const sirius = Object.freeze({
    id:"sirius-school", taleId:"TALE-008", x:-39,y:34,
    name:"Сириус · Школа магов", color:"#be9cff", story:true,
    // BUG-085: the planet stands in its sector (sector-look.js); the ship can stand on its pad; show the playable route separately from the unfinished story.
    look:"sirius", notice:"открыты три урока",
    source:"Сказка вдвоём · 08.06.2023 · SUMMARY",
    locations:Object.freeze([
      {id:"sirius-arrival",name:"Прибытие на Сириус",detail:"Капитан Боб Марлей; двенадцать прибывших приматоподобных существ.",status:"reference"},
      {id:"sirius-school",name:"Школа магов",detail:"Три урока в комнате со шкафами. Подбери ключ по знаку, повтори путь света и открой все дверцы.",status:"implemented"},
      {id:"sirius-study",name:"Правило обучения",detail:"Шесть лет; возврат выданного продлевает обучение ещё на шесть лет. Цикл может повторяться.",status:"planned"},
      {id:"sirius-children",name:"Мир детей и игр",detail:"Дети повсюду; через собственные игры управляют жизнью мира. Помощь детям через квесты.",status:"planned"},
      {id:"sirius-sky-islands",name:"Небесные острова",detail:"Парящие острова и сказочные места, местами близкие по ощущению к Твинсену.",status:"planned"}
    ])
  });
  const siriusKey=sirius.x+","+sirius.y;
  if(!starByKey.has(siriusKey)&&!cssByKey.has(siriusKey)&&!landmarks.some(m=>m.x===sirius.x&&m.y===sirius.y)&&!loreAt(sirius.x,sirius.y))landmarks.push(sirius);
  // Owner 30.12.2026 (IDEA-161): "a planet with 3 suns, red, yellow and green… a living planet, overgrown… rivers, meadows, temples". An empty cell, four jumps east of ONI CSS.
  const threeSuns = Object.freeze({
    id:"three-suns", taleId:"IDEA-161", x:-36, y:30, name:"Планета трёх солнц", color:"#ffd23a", story:true, look:"three-suns", notice:"живой мир",
    source:"Идея владельца · 30.12.2026", locations:Object.freeze([
      {id:"three-suns-valley",name:"Долина трёх солнц",detail:"Красное, жёлтое и зелёное солнце ходят по кругу, и вся долина меняет краски. Река, мост, храм в зарослях.",status:"implemented"}
    ])
  });
  const sunsKey=threeSuns.x+","+threeSuns.y;
  if(!starByKey.has(sunsKey)&&!cssByKey.has(sunsKey)&&!landmarks.some(m=>m.x===threeSuns.x&&m.y===threeSuns.y)&&!loreAt(threeSuns.x,threeSuns.y))landmarks.push(threeSuns);
  const landmarkByKey = new Map(landmarks.map((mark) => [mark.x + "," + mark.y, mark]));
  const STORY_KEY="bcm-minisim-story-discoveries-v1";
  function storyAt(x,y){const mark=landmarkAt(x,y);return mark?.story?mark:null;}
  function storyDiscoveries(){
    try {const v=JSON.parse(window.localStorage?.getItem(STORY_KEY)||"{}");return v&&typeof v==="object"&&!Array.isArray(v)?v:{};}catch{return {};}
  }
  function discoverStory(x,y){
    const mark=storyAt(x,y);if(!mark)return false;
    window.BCMPlanetPhases?.visit(mark.id);
    const found=storyDiscoveries();if(found[mark.id]===true)return false;
    found[mark.id]=true;try{window.localStorage?.setItem(STORY_KEY,JSON.stringify(found));}catch{return false;}return true;
  }

  function landmarkAt(x, y) {
    return landmarkByKey.get(Number(x) + "," + Number(y)) || null;
  }

  function starAt(x, y) {
    return starByKey.get(Number(x) + "," + Number(y)) || null;
  }

  function cssAt(x, y) {
    return cssByKey.get(Number(x) + "," + Number(y)) || null;
  }

  function starColor(star) {
    return (star && data.kindColor && data.kindColor[star.kind]) || "#e6c15a";
  }

  // Star dot radius in map pixels, from the star's size (5 000 … 19 000).
  function starRadius(star, zoom) {
    const size = Math.max(4000, Math.min(20000, Number(star && star.size) || 9000));
    return (1.3 + (size - 4000) / 16000 * 1.6) * (zoom >= 4 ? 1.35 : 1);
  }

  // Owner 23.11.2026: menus name the planet that stands in a station sector. The planets
  // change sectors (every hundred years); today Akenat stands under ONI CSS, Pearce at MUD CSS,
  // Ioki at Ustur CSS. Owner 07.12.2026: "ONI CSS не Fable … надо убрать все упоминания Fable из ONI CSS".
  // The station → planet table is planet-ids.js (window.BCMPlanetIds, D-185), asked when a title is drawn; without it
  // the title is the station's own name, with no planet guessed.
  function stationPlanetName(system) {
    const ids = window.BCMPlanetIds;
    const id = ids && typeof ids.idFrom === "function" ? ids.idFrom(system) : null;
    return id ? id.charAt(0).toUpperCase() + id.slice(1) : null;
  }

  /** The Star Atlas lore sector at a cell (galia-lore.js), or null. */
  function loreAt(x, y) {
    const lore = window.BCMGaliaLore;
    return lore && typeof lore.at === "function" ? lore.at(x, y) : null;
  }

  function sectorTitle(x, y) {
    const css = cssAt(x, y);
    if (css) {
      const planet = stationPlanetName(css.system);
      return (planet ? planet + " · " : "") + css.name;
    }
    // Owner 24.11.2026: lore sectors on the real map by their Star Atlas names (galia-lore.js).
    const lore = loreAt(x, y);
    if (lore) return lore.name + " · " + (lore.place || lore.code) + " [" + x + ", " + y + "]";
    const star = starAt(x, y);
    if (star) return star.name + " [" + x + ", " + y + "]";
    const mark = landmarkAt(x, y);
    if (mark) return mark.name + (mark.notice ? " · " + mark.notice : "") + " [" + x + ", " + y + "]";
    return "[" + x + ", " + y + "] · пустой сектор";
  }

  // The Galia system a station sector opens (ONI CSS → Akenat), or null.
  function systemForSector(x, y) {
    const css = cssAt(x, y);
    return css && css.system ? systemById.get(css.system) || null : null;
  }

  // Which planet a landing in this sector stands on: a landmark planet, or the
  // Galia system of a station sector. null = no planet of its own.
  function planetForSector(x, y) {
    const mark = landmarkAt(x, y);
    if (mark && mark.planet) return { id: mark.planet, name: mark.name, landmark: true };
    const system = systemForSector(x, y);
    return system ? { id: system.id, name: system.name, landmark: false } : null;
  }

  window.BCMSageMapCore = {
    data: data,
    stars: stars,
    css: data.css || [],
    starAt: starAt,
    cssAt: cssAt,
    starColor: starColor,
    starRadius: starRadius,
    sectorTitle: sectorTitle,
    loreAt: loreAt,
    systemForSector: systemForSector,
    landmarks: landmarks,
    storyAt, discoverStory, storyDiscoveries,
    landmarkAt: landmarkAt,
    planetForSector: planetForSector,
    factionTone: function (faction) { return (data.factionTone || {})[faction] || "#9fb6c7"; }
  };
})();
