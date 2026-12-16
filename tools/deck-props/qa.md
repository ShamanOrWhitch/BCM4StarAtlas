# T-36 - deck props of the calico_evac_v1

Interior props for the live deck of the evacuation ship. 23 low-poly GLB props, painted with
vertex colours, no texture atlas.  The style follows the two owner references
(`hold-ref-cutaway.webp` - eleven live compartments, `hold-ref-props.webp` - fifteen isometric objects).

## Where the files are

| what | where |
| --- | --- |
| the models | `mini-sim/first-planet/mesh/library/deck_props/*.glb` |
| the library manifest | `mini-sim/first-planet/mesh/library/deck_props/manifest.json` |
| the generator | `tools/deck-props/generate.mjs` |
| the contact sheet | `tools/deck-props/contact_sheet.py` |
| the acceptance test | `scripts/deck-props.test.mjs` |
| the QA sheet | `tools/deck-props/qa.md` |

The game loads a prop the same way it loads every other library model:

```ts
import { libraryUrl } from "@/game/mesh-url";
loader.loadAsync(libraryUrl("deck_props/crate_rusted.glb"));
```

## The conventions of the kit

| rule | value |
| --- | --- |
| axes | Y up, metres |
| pivot | on the floor - every vertex has y >= 0, the node stands at (0, 0, 0) |
| front | +Z |
| paint | COLOR_0, vertex colours; there is no atlas and no texture in the kit |
| light | emissive families for the instruments (teal), the reactor (orange), the buttons (green, red, yellow) |
| size | scaled for a 1.8 m Crew - a carryable prop fits into both arms |

## The acceptance of the task

| requirement | limit | result |
| --- | --- | --- |
| a carryable prop | <= 400 triangles | 316 triangles (barrels_food) - PASS |
| the whole kit | <= 600,0 KB | 340,4 KB (23 props) - PASS |
| the atlas | <= 512 px or vertex colours | vertex colours only, no texture, no image, no sampler - PASS |
| the pivot | on the floor | every model stands on y = 0 - PASS |
| the front | +Z | declared and checked on the readable props - PASS |
| the contact list | top view | `T36-deck-props-contact.png`, isometric and top view of every prop - PASS |
| the QA | triangles and weight | the table below - PASS |
| the test suite | all green | `node scripts/deck-props.test.mjs` -> 10/10 green - PASS |
| determinism | two runs are the same | two runs, byte for byte the same - PASS |
| the package | the archive is whole | `unzip -t` on the written archive - checked after the archive is written |

## The props

| file | kind | triangles | bytes | size (w x h x d) | notes |
| --- | --- | ---: | ---: | --- | --- |
| `deck_props/crate_rusted.glb` | переносимый (Crew несёт в руках) | 236 | 14 044 | 0.84 x 0.71 x 0.88 m | Crew carries it in both arms |
| `deck_props/crate_steel.glb` | переносимый (Crew несёт в руках) | 152 | 8 916 | 0.82 x 0.58 x 0.89 m | Crew carries it in both arms |
| `deck_props/crate_wood.glb` | переносимый (Crew несёт в руках) | 276 | 14 928 | 0.84 x 0.76 x 0.89 m | Crew carries it in both arms |
| `deck_props/barrel_water.glb` | переносимый (Crew несёт в руках) | 284 | 13 868 | 0.58 x 0.87 x 0.64 m | Crew carries it in both arms |
| `deck_props/barrels_food.glb` | переносимый (Crew несёт в руках) | 316 | 16 896 | 0.78 x 0.38 x 0.78 m | Crew carries it in both arms |
| `deck_props/scrap_pile.glb` | переносимый (Crew несёт в руках) | 156 | 9 796 | 0.89 x 0.61 x 0.68 m | Crew carries it in both arms |
| `deck_props/ore_heap.glb` | переносимый (Crew несёт в руках) | 156 | 11 936 | 0.85 x 0.38 x 0.85 m | Crew carries it in both arms |
| `deck_props/shelf_storage.glb` | помещение (отсек) | 188 | 12 008 | 1.70 x 1.86 x 0.56 m | stands in the compartment |
| `deck_props/hydro_bed_1.glb` | помещение (отсек) | 164 | 12 020 | 1.56 x 0.65 x 0.76 m | stage 1 of the bed |
| `deck_props/hydro_bed_2.glb` | помещение (отсек) | 188 | 13 224 | 1.56 x 0.78 x 0.76 m | stage 2 of the bed |
| `deck_props/hydro_bed_3.glb` | помещение (отсек) | 212 | 14 424 | 1.56 x 0.88 x 0.76 m | stage 3 of the bed |
| `deck_props/water_filter.glb` | помещение (отсек) | 304 | 16 512 | 1.28 x 1.68 x 0.90 m | stands in the compartment |
| `deck_props/workbench.glb` | помещение (отсек) | 246 | 14 160 | 1.62 x 1.34 x 0.74 m | stands in the compartment |
| `deck_props/bunk_bed.glb` | помещение (отсек) | 380 | 22 476 | 2.04 x 1.72 x 0.85 m | stands in the compartment |
| `deck_props/mess_table.glb` | помещение (отсек) | 336 | 18 548 | 2.10 x 0.97 x 1.52 m | stands in the compartment |
| `deck_props/weapon_rack.glb` | помещение (отсек) | 420 | 23 364 | 1.30 x 1.82 x 0.36 m | stands in the compartment |
| `deck_props/reactor_crystal.glb` | помещение (отсек) | 244 | 14 028 | 0.84 x 1.28 x 0.80 m | stands in the compartment |
| `deck_props/monitor_console.glb` | помещение (отсек) | 260 | 16 020 | 0.66 x 0.95 x 0.56 m | stands in the compartment |
| `deck_props/helm_console.glb` | рабочее место | 398 | 23 028 | 1.27 x 1.55 x 1.08 m | the Crew works here |
| `deck_props/radar.glb` | рабочее место | 178 | 11 684 | 1.53 x 2.28 x 1.49 m | the Crew works here |
| `deck_props/turret_post.glb` | рабочее место | 312 | 18 380 | 0.93 x 1.28 x 1.72 m | the Crew works here |
| `deck_props/fire_smoke.glb` | эффект | 290 | 19 992 | 0.73 x 1.27 x 0.64 m | dropped on the deck |
| `deck_props/breach_patch.glb` | эффект | 120 | 8 324 | 1.16 x 0.19 x 1.12 m | dropped on the deck |

| | triangles | bytes |
| --- | ---: | ---: |
| переносимый (Crew несёт в руках) (7) | 1576 | 90 384 |
| помещение (отсек) (11) | 2942 | 176 784 |
| рабочее место (3) | 888 | 53 092 |
| эффект (2) | 410 | 28 316 |
| **the kit** | **5816** | **348 576** |

## The composition of the kit

**Carryable (7)** - the rusted crate, the steel crate, the wooden crate, the water barrel, the
food canisters, the heap of scrap and the heap of ore.  Every one of them is under
400 triangles, so the Crew can pick it up and carry it into another compartment.

**Rooms (11)** - the storage shelf, the hydroponic bed in three stages of growth, the water
filter, the workbench, the double bunk, the mess table, the weapon rack, the glowing reactor
crystal and the monitor console.

**Workstations (3)** - the helm with its wheel and console, the radar dish and the turret post.

**Effects (2)** - the fire with its smoke and the torn hull breach, both simple meshes that
can be dropped on a deck.

## How to rebuild

```sh
node tools/deck-props/generate.mjs                 # the models and the manifest
node scripts/deck-props.test.mjs                  # the acceptance test
python3 tools/deck-props/contact_sheet.py         # the contact list
node tools/deck-props/package.mjs                  # the package
```

The generator is pure Node.js (no packages, no network) and deterministic: two runs give the
same bytes.  The contact sheet is a plain software renderer (numpy + Pillow), so it needs no
browser and no three.js.

## What was not checked

- the props were not placed inside the real `calico_evac_v1` hull yet - the deck scene of the
  ship does not exist in the checkout, so the kit is ready but not dressed in place;
- the look in the game (real lights, the ship interior, the Crew walking between the props)
  has to be seen by the owner.
