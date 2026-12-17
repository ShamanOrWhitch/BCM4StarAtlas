# T-37 - the stones of the Warp tube

IDEA-012: «в варпе астероидов так и не появилось» (owner, 15.11.2026).  The Warp
tube is a separate Canvas corridor with its own twenty-four obstacles; the
asteroid field of the sectors was never projected into it.  This kit gives the
tube real bodies: eight low-poly stones that fly through the corridor.

## The stones

**Broken pieces (6)** - six different silhouettes, from 0.5 m to 2.15 m:

| file | kind | what |
| --- | --- | --- |
| `rock_chip_a.glb` | chipped | the small stone with three knocked-off corners |
| `rock_chip_b.glb` | chipped | the bigger stone with four breaks |
| `rock_shard_long` | elongated | the long splinter, 2.15 m from tip to tip |
| `rock_slab_flat.glb` | flat | the flat slab, a broken plate |
| `rock_slab_flat_b.glb` | flat | the smaller flat slab |
| `rock_wedge.glb` | wedge | the wedge with one slanted break |

**Ice shards (2)** - the crystals of the tube, with a light emissive:

| file | kind | what |
| --- | --- | --- |
| `ice_shard_a.glb` | ice | the cluster of three points, 1.56 m |
| `ice_shard_b.glb` | ice | the small crystal with a spike, 0.80 m |

## The conventions

- Y up, metres, one unit is one metre;
- **the middle of every stone is `(0, 0, 0)`** - these are flying bodies, the
  tube spins them around their own centre;
- the paint lives in `COLOR_0` (vertex colours) - no atlas, no texture;
- the meshes are merged by material: one primitive for the stone, one for the
  ice.

## The palette

The colours are not invented: the generator reads them out of the raw asteroid
GLB files of `mini-sim/assets/mesh/oni_asteroids/`.

- the grey of the boulders (`boulder_bear`, `boulder_star`, `boulder_stripes`)
  is the body of the stones;
- the warm accents of the boulders are the rare warm faces;
- the shine of the crystals (`crystal_blue`, `crystal_teal`) is the ice, with
  the grey base of the crystals under the shards;
- the fresh break of a stone is painted a little lighter than the weathered
  surface.

The acceptance test proves it: every colour of every stone has to be a colour
of an asteroid, byte by byte.

## How the stones are built

A stone is an icosphere that is **cut, never dented**:

1. the icosahedron is subdivided once (42 points, 80 faces);
2. a few corners are knocked off with a plane - the fresh break becomes a flat
   facet, the way a real stone breaks;
3. the surface is roughened: every point moves on its own ray, so the body
   stays closed;
4. the body is scaled into its shape - long, flat, a wedge - and centred on
   `(0, 0, 0)`.

A body that is cut but never dented keeps every face pointing outwards, so no
face of the kit can come out inside out.  The last law of the generator checks
it anyway, face by face.

## The tools

```sh
node tools/warp-tube-rocks/generate.mjs         # the models and the manifest
node tools/warp-tube-rocks/qa.mjs                # the acceptance check
node --test scripts/warp-tube-rocks.test.mjs     # the acceptance test
python3 tools/warp-tube-rocks/contact_sheet.py   # the contact sheet (numpy + Pillow)
```

The generator is pure Node.js - no packages, no network - and deterministic:
two runs give the same bytes.  The contact sheet is a plain software renderer,
so it needs neither a browser nor three.js.

## The limits of the task

- at most 240 triangles and at most 20 KiB per stone;
- the middle of the stone in `(0, 0, 0)`;
- not one face inside out;
- the size of a stone between 0.4 m and 2.5 m;
- the two ice shards carry a light emissive.
