import SHIP_CATALOG from "../../../assets/mesh/ships/catalog.json";
import { meshUrl, propUrl } from "@/game/mesh-url";

/** Every ship the game asks for lives under mini-sim/assets/mesh/ships/. */
export function shipUrl(path: string) {
  const plugin = propUrl(path);
  if (plugin) return plugin;
  return meshUrl(path);
}

type CatalogShip = {
  id: string;
  name: string;
  category: string;
  crew: string;
  /** Size class of the catalogue: xxsmall … medium, Large, Capital, Commander, Titan. */
  size: string;
  /** Where the model's nose points: "+x" | "-x" | "+z" | "-z". Absent: read from part names. */
  nose?: string;
  flight: string;
  parked: string;
  /** The dead form: torn, crumpled pieces of this hull (tools/ship-wrecks, owner 29.11.2026). */
  wreck?: string;
  planetDrive: boolean;
  planetRace: boolean;
  islandLength: number;
  raceLength: number;
  yardLength: number;
  showLength: number;
};

export type PilotShip = {
  id: string;
  name: string;
  /** Rest/parked form, when the family has a separate idle GLB. */
  file: string;
  /** Motion/flight form; single-model families intentionally reuse file. */
  flightFile: string;
  crew: string;
  /** Catalogue nose axis, or "" when the hull names its nose and tail parts. */
  nose: string;
  /** The wreck GLB in the same frame as the flight form ("" when none is baked). */
  wreckFile: string;
  island: number;
  race: number;
  show: number;
  planetRace: boolean;
};

const CATALOG = (SHIP_CATALOG as { families: CatalogShip[] }).families;
function toPilotShip(ship: CatalogShip): PilotShip {
  return {
    id: ship.id,
    name: ship.name,
    file: "ships/" + (ship.parked || ship.flight),
    flightFile: "ships/" + ship.flight,
    crew: ship.crew || "human",
    nose: String(ship.nose || ""),
    wreckFile: ship.wreck ? "ships/" + ship.wreck : "",
    island: Number(ship.islandLength) || 6,
    race: Number(ship.raceLength) || 9,
    show: Number(ship.showLength) || 12,
    planetRace: Boolean(ship.planetRace),
  };
}

/** Small hulls can be boarded on the island; all other families live on the asteroid showcase. */
export const PILOT_SHIPS: PilotShip[] = CATALOG.filter((ship) => ship.planetDrive).map(toPilotShip);
export const ASTEROID_SHOW: PilotShip[] = CATALOG.filter((ship) => !ship.planetDrive).map(toPilotShip);

const SHIP_ID_ALIASES: Record<string, string> = {
  pearce4: "pearce-x4",
  "pearce4-blue": "pearce-x4",
  x4: "pearce-x4",
  busan: "busan-pulse",
  x5: "pearce-x5",
  "opal-white": "opal",
  chi: "rainbow-chi",
  om: "rainbow-om",
  arc: "rainbow-arc",
  compakt: "calico-hero",
};

export function pilotShip(id: string) {
  const normalized = SHIP_ID_ALIASES[id] ?? id;
  return [...PILOT_SHIPS, ...ASTEROID_SHOW].find((ship) => ship.id === normalized) ?? PILOT_SHIPS[0];
}

// The asteroid showroom is not the pilot's selected ship. Use one paired,
 // texture-free Jetjet paint scheme per location seed; no extra hulls.
const JETJET_SHOWCASE_COLORS = ["blue","gold","ivory","red","silver"] as const;
export function showcaseShip(id:string,seed:number):PilotShip {
  const base=pilotShip(id);
  if(base.id!=="jetjet")return base;
  const index=(Number(seed)>>>0)%(JETJET_SHOWCASE_COLORS.length+1);
  if(index===0)return base;
  const stem="ships/xsmall/jetjet/jetjet_"+JETJET_SHOWCASE_COLORS[index-1];
  return {...base,file:stem+"_parked.glb",flightFile:stem+"_flight.glb"};
}

// Explicit verified pairs: never infer a flight mode from an arbitrary color file.
const BERTH_PAIRS:Record<string,Array<Pick<PilotShip,"file"|"flightFile">>> = {
  "pearce-x5": [
    {
      "file": "ships/xsmall/pearce_x5/x5_neon_compact_off.glb",
      "flightFile": "ships/xsmall/pearce_x5/x5_neon_compact_flight.glb"
    },
    {
      "file": "ships/xsmall/pearce_x5/x5_red_compact_off.glb",
      "flightFile": "ships/xsmall/pearce_x5/x5_red_compact_flight.glb"
    },
    {
      "file": "ships/xsmall/pearce_x5/x5_white_compact_off.glb",
      "flightFile": "ships/xsmall/pearce_x5/x5_white_compact_flight.glb"
    }
  ],
  "lowbie": [
    {
      "file": "ships/xsmall/Fimbul Lowbie/hovercar_red_off.glb",
      "flightFile": "ships/xsmall/Fimbul Lowbie/hovercar_red_orange.glb"
    },
    {
      "file": "ships/xsmall/Fimbul Lowbie/hovercar_red_off.glb",
      "flightFile": "ships/xsmall/Fimbul Lowbie/hovercar_red_violet.glb"
    }
  ],
  "imp-tip": [
    {
      "file": "ships/small/imp_tip_wings/imp_white_mech.glb",
      "flightFile": "ships/small/imp_tip_wings/imp_white_flight.glb"
    },
    {
      "file": "ships/small/imp_tip_wings/imp_yellow_mech.glb",
      "flightFile": "ships/small/imp_tip_wings/imp_yellow_flight.glb"
    }
  ],
  "earp": [
    {
      "file": "ships/small/earp/earp_red_off.glb",
      "flightFile": "ships/small/earp/earp_red_flight.glb"
    },
    {
      "file": "ships/small/earp/earp_silver_off.glb",
      "flightFile": "ships/small/earp/earp_silver_flight.glb"
    },
    {
      "file": "ships/small/earp/earp_white_off.glb",
      "flightFile": "ships/small/earp/earp_white_flight.glb"
    }
  ],
  "meditech": [
    {
      "file": "ships/small/meditech/medtech_red_off.glb",
      "flightFile": "ships/small/meditech/medtech_red_flight.glb"
    },
    {
      "file": "ships/small/meditech/medtech_turquoise_off.glb",
      "flightFile": "ships/small/meditech/medtech_turquoise_flight.glb"
    },
    {
      "file": "ships/small/meditech/medtech_white_off.glb",
      "flightFile": "ships/small/meditech/medtech_white_flight.glb"
    }
  ],
  "pearce-x6": [
    {
      "file": "ships/small/pearce_x6/x6_graphite_off.glb",
      "flightFile": "ships/small/pearce_x6/x6_graphite_flight.glb"
    },
    {
      "file": "ships/small/pearce_x6/x6_red_off.glb",
      "flightFile": "ships/small/pearce_x6/x6_red_flight.glb"
    },
    {
      "file": "ships/small/pearce_x6/x6_white_off.glb",
      "flightFile": "ships/small/pearce_x6/x6_white_flight.glb"
    }
  ],
  "rayfam": [
    {
      "file": "ships/small/rayfam/rayfam_purple_off.glb",
      "flightFile": "ships/small/rayfam/rayfam_purple_flight.glb"
    },
    {
      "file": "ships/small/rayfam/rayfam_teal_off.glb",
      "flightFile": "ships/small/rayfam/rayfam_teal_flight.glb"
    },
    {
      "file": "ships/small/rayfam/rayfam_yellow_off.glb",
      "flightFile": "ships/small/rayfam/rayfam_yellow_flight.glb"
    }
  ],
  "shipit": [
    {
      "file": "ships/small/calico_shipit/shipit_blue_off.glb",
      "flightFile": "ships/small/calico_shipit/shipit_blue_flight.glb"
    },
    {
      "file": "ships/small/calico_shipit/shipit_red_off.glb",
      "flightFile": "ships/small/calico_shipit/shipit_red_flight.glb"
    },
    {
      "file": "ships/small/calico_shipit/shipit_white_off.glb",
      "flightFile": "ships/small/calico_shipit/shipit_white_flight.glb"
    }
  ],
  "ruch-prototype": [
    {
      "file": "ships/xxsmall/ruch_prototype/ruch_white_off.glb",
      "flightFile": "ships/xxsmall/ruch_prototype/ruch_white_flight.glb"
    }
  ],
  "jetjet": [
    {
      "file": "ships/xsmall/jetjet/jetjet_teal_parked.glb",
      "flightFile": "ships/xsmall/jetjet/jetjet_teal_flight.glb"
    }
  ],
  "busan-thrill": [
    {
      "file": "ships/small/busan_thrill/thrill_obsidian_off.glb",
      "flightFile": "ships/small/busan_thrill/thrill_obsidian_flight.glb"
    },
    {
      "file": "ships/small/busan_thrill/thrill_red_off.glb",
      "flightFile": "ships/small/busan_thrill/thrill_red_flight.glb"
    },
    {
      "file": "ships/small/busan_thrill/thrill_silver_off.glb",
      "flightFile": "ships/small/busan_thrill/thrill_silver_flight.glb"
    }
  ],
  "pearce-x4": [
    {
      "file": "ships/xxsmall/pearce x 4/spacebike_blue_off.glb",
      "flightFile": "ships/xxsmall/pearce x 4/spacebike_blue_on.glb"
    },
    {
      "file": "ships/xxsmall/pearce x 4/spacebike_red_off.glb",
      "flightFile": "ships/xxsmall/pearce x 4/spacebike_red_on.glb"
    },
    {
      "file": "ships/xxsmall/pearce x 4/spacebike_white_off.glb",
      "flightFile": "ships/xxsmall/pearce x 4/spacebike_white_on.glb"
    },
    {
      "file": "ships/xxsmall/pearce x 4/spacebike_yellow_off.glb",
      "flightFile": "ships/xxsmall/pearce x 4/spacebike_yellow_on.glb"
    }
  ],
  "scud": [
    {
      "file": "ships/xsmall/scud/scud_orange_off.glb",
      "flightFile": "ships/xsmall/scud/scud_orange_flight.glb"
    },
    {
      "file": "ships/xsmall/scud/scud_silver_off.glb",
      "flightFile": "ships/xsmall/scud/scud_silver_flight.glb"
    },
    {
      "file": "ships/xsmall/scud/scud_teal_off.glb",
      "flightFile": "ships/xsmall/scud/scud_teal_flight.glb"
    }
  ],
  "airbike": [
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_blue_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_blue_full.glb"
    },
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_gray_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_gray_full.glb"
    },
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_orange_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_orange_full.glb"
    },
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_red_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_red_full.glb"
    },
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_white_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_white_full.glb"
    },
    {
      "file": "ships/xxsmall/fimbul Airbike/airbike_yellow_off.glb",
      "flightFile": "ships/xxsmall/fimbul Airbike/airbike_yellow_full.glb"
    }
  ],
  "busan-pulse": [
    {
      "file": "ships/xxsmall/busan_pulse/busan_pulse_graphite_folded.glb",
      "flightFile": "ships/xxsmall/busan_pulse/busan_pulse_graphite_flight.glb"
    },
    {
      "file": "ships/xxsmall/busan_pulse/busan_pulse_silver_folded.glb",
      "flightFile": "ships/xxsmall/busan_pulse/busan_pulse_silver_flight.glb"
    }
  ],
  "ruch": [
    {
      "file": "ships/xxsmall/ruch/ruch_white_off.glb",
      "flightFile": "ships/xxsmall/ruch/ruch_white_flight.glb"
    }
  ],
  "opal": [
    {
      "file": "ships/xxsmall/opal_jet/opal_jet_white_off.glb",
      "flightFile": "ships/xxsmall/opal_jet/opal_jet_white_flight.glb"
    },
    {
      "file": "ships/xxsmall/opal_jet/opal_jet_yellow_off.glb",
      "flightFile": "ships/xxsmall/opal_jet/opal_jet_yellow_flight.glb"
    }
  ],
  "solos": [
    {
      "file": "ships/xxsmall/solos/solos_red_off.glb",
      "flightFile": "ships/xxsmall/solos/solos_red_flight.glb"
    },
    {
      "file": "ships/xxsmall/solos/solos_silver_off.glb",
      "flightFile": "ships/xxsmall/solos/solos_silver_flight.glb"
    }
  ],
  "niruch": [
    {
      "file": "ships/xsmall/niruch/niruch_gold_off.glb",
      "flightFile": "ships/xsmall/niruch/niruch_gold_flight.glb"
    },
    {
      "file": "ships/xsmall/niruch/niruch_silver_off.glb",
      "flightFile": "ships/xsmall/niruch/niruch_silver_flight.glb"
    }
  ]
};
export function islandBerthShip(base:PilotShip,planet:string,seed:number):PilotShip {
  if(!["first","akenat","ioki","pearce","fable","opus"].includes(planet))return base;
  const pairs=BERTH_PAIRS[base.id];
  if(!pairs?.length)return base;
  const index=(Number(seed)>>>0)%(pairs.length+1);
  return index===0?base:{...base,...pairs[index-1]};
}
export const ISLAND_SHIPS = PILOT_SHIPS.map((ship) => ship.file);

/** Only road-safe racers are used in Shoal Race. Combat and cargo hulls stay on the island/showcase. */
export const RACE_SHIPS = PILOT_SHIPS.filter((ship) => ship.planetRace).map((ship) => ship.flightFile);

/**
 * Owner 16.11.2026: "нету вариантов: двигатель работает или нет". A race ship
 * has a running form (engine on) and a rest form (engine off, folded, parked).
 * Single-model families use the same file for both.
 */
export const RACE_SHIP_FORMS = PILOT_SHIPS.filter((ship) => ship.planetRace).map((ship) => ({
  id: ship.id,
  running: ship.flightFile,
  rest: ship.file,
  /** The dead form (D-130): shown where a derby car is wrecked. */
  wreckFile: ship.wreckFile,
  nose: ship.nose,
  length: ship.race,
}));

export function shipNose(file: string) {
  const base=[...PILOT_SHIPS, ...ASTEROID_SHOW].find((ship) => ship.flightFile === file || ship.file === file);
  if(base)return base.nose;
  for(let i=1;i<=JETJET_SHOWCASE_COLORS.length;i++){
    const variant=showcaseShip("jetjet",i);
    if(variant.file===file||variant.flightFile===file)return variant.nose;
  }
  for(const [id,pairs] of Object.entries(BERTH_PAIRS)){
    if(pairs.some(p=>p.file===file||p.flightFile===file))return pilotShip(id).nose;
  }
  return "";
}

export function raceLength(file: string) {
  return [...PILOT_SHIPS, ...ASTEROID_SHOW].find((ship) => ship.flightFile === file || ship.file === file)?.race ?? 9;
}

/** Height of the species in metres. Sogmian stays tall. Every Punaab (High, Profound, plain)
 *  stands about at a human's waist (owner 29.11.2026). */
export const PUNAAB_HEIGHT = 0.95;
export function characterHeight(species: string) {
  const key = species.toLowerCase();
  if (key.includes("sogmian")) return 2.05;
  if (key.includes("high") || key.includes("profound") || key.includes("punaab")) return PUNAAB_HEIGHT;
  if (key.includes("ustur")) return 1.7;
  if (key.includes("mierese")) return 1.66;
  if (key.includes("victorn") || key.includes("dread")) return 1.84;
  return 1.78;
}
export function characterPath(species: string) {
  const key = species.toLowerCase();
  if (key.includes("ustur")) return "characters 3d/ustur/ustur_prototype.glb";
  if (key.includes("mierese")) return "characters 3d/mierese/mierese_prototype.glb";
  if (key.includes("sogmian")) return "characters 3d/sogmian/trandor_prototype.glb";
  // "High Punaab" NFTs carry "punaab" too: High first, or every High crew member wore the Profound body.
  if (key.includes("high")) return "characters 3d/high/high_prototype.glb";
  if (key.includes("profound") || key.includes("punaab")) return "characters 3d/profound/profound_prototype.glb";
  if (key.includes("victorn") || key.includes("dread")) return "characters 3d/human/ja_victorn_prototype.glb";
  return "characters 3d/human/hahnemann_prototype.glb";
}

/**
 * Real length of a ship class in open space, metres (owner 29.11.2026: "класс кораблей Titan … Large — они правда
 * большие"; megalophobia). The island and the races keep their compressed lengths (islandLength, raceLength,
 * yardLength); open space shows the class as it is.
 */
export const CLASS_LENGTH: Record<string, number> = {
  xxsmall: 8,
  xsmall: 12,
  small: 18,
  medium: 45,
  large: 150,
  capital: 350,
  commander: 700,
  titan: 1500,
};
export function classLength(id: string) {
  const normalized = SHIP_ID_ALIASES[id] ?? id;
  const ship = CATALOG.find((s) => s.id === normalized);
  return CLASS_LENGTH[String(ship?.size || "small").toLowerCase()] ?? 18;
}
