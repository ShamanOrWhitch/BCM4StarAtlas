# T-36 - the deck props of the calico_evac_v1

The interior of the evacuation ship.  The hull and the 3D Crew are already on the
deck, but there was not a single interior object - only the 2D hold atlases of
`mini-sim/assets/hold-kits/`.  This kit is the missing third dimension: 23
low-poly GLB props for the eleven live compartments of the cutaway reference and
the fifteen isometric objects of the prop reference.

## The props

**Carryable (7)** - the Crew picks them up and carries them in both arms:

| file | what |
| --- | --- |
| `crate_rusted.glb` | the rusty crate of the reference, with its lid, ribs and latch |
| `crate_steel.glb` | the steel crate with the diamond-plate lid |
| `crate_wood.glb` | the wooden crate of slats and cross braces |
| `barrel_water.glb` | the water drum with its hoops, the water rim and the tap |
| `barrels_food.glb` | the tray of four food canisters |
| `scrap_pile.glb` | the heap of scrap metal |
| `ore_heap.glb` | the pan of ore |

**Rooms (11)**: `shelf_storage`, `hydro_bed_1`, `hydro_bed_2`, `hydro_bed_3`,
`water_filter`, `workbench`, `bunk_bed`, `mess_table`, `weapon_rack`,
`reactor_crystal`, `monitor_console`.

**Workstations (3)**: `helm_console`, `radar`, `turret_post`.

**Effects (2)**: `fire_smoke`, `breach_patch`.

## The conventions

The house conventions of `mini-sim/first-planet/src/game/island/rig.ts`:

- Y up, metres;
- the pivot stands on the floor - every vertex has `y >= 0` and the node origin
  is `(0, 0, 0)`;
- `+Z` is the front of the prop;
- the props are sized for a 1.8 m Crew, a carryable prop fits into both arms.

The paint lives in `COLOR_0` (vertex colours) - there is no atlas and no texture
in the kit.  The materials carry the surface only: `steel`, `steelDull`,
`gunmetal`, `paint`, `wood`, `cloth`, `leaf`, `stone`, `water` and the emissive
families `glowTeal`, `glowOrange`, `glowYellow`, `glowGreen`, `glowRed`.

## How to use them

```ts
import { libraryUrl } from "@/game/mesh-url";

const loader = new GLTFLoader();
loader.loadAsync(libraryUrl("deck_props/crate_rusted.glb")).then((gltf) => {
  const prop = gltf.scene;          // the pivot stands on the floor, +Z is the front
  prop.position.set(x, 0, z);        // the deck is y = 0
  scene.add(prop);
});
```

The library manifest next to the models
(`mini-sim/first-planet/mesh/library/deck_props/manifest.json`) lists every prop
with its triangles, bytes, size, hash and whether it is carryable.

## The tools

```sh
node tools/deck-props/generate.mjs            # the models and the manifest
node scripts/deck-props.test.mjs              # the acceptance test
python3 tools/deck-props/contact_sheet.py     # the contact list (numpy + Pillow)
node tools/deck-props/package.mjs             # the whole chain and the archive
```

The generator is pure Node.js - no packages, no network - and deterministic: two
runs give the same bytes.  The contact sheet is a plain software renderer, so it
needs neither a browser nor three.js.
