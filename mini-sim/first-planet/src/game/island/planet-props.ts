// Lightweight Arena stock: four scatter roles and distinct landmarks per planet.
// Existing scatter positions and landmark slots remain the scene's authority.
const LANDMARKS: Record<string, Array<[string,number]>> = {
  "first": [
    [
      "landmark_sun_obelisk",
      5.4
    ],
    [
      "landmark_desert_water_tower",
      4.2
    ]
  ],
  "akenat": [
    [
      "landmark_crystal_arch",
      4.8
    ],
    [
      "landmark_mushroom_tree",
      5.6
    ]
  ],
  "ioki": [
    [
      "landmark_tufa_drop_pod",
      4.6
    ],
    [
      "landmark_ustur_robot_head",
      3.8
    ],
    [
      "landmark_dormant_pylon",
      6.2
    ]
  ],
  "pearce": [
    [
      "landmark_stone_well",
      3.2
    ],
    [
      "landmark_old_oak",
      6.4
    ],
    [
      "landmark_wood_windmill",
      7.2
    ]
  ],
  "fable": [
    [
      "landmark_fork_signpost",
      3.3
    ],
    [
      "landmark_tower_cottage",
      5.4
    ]
  ],
  "opus": [
    [
      "landmark_broken_limestone_column",
      3.7
    ]
  ]
};
const SCATTER = ["tall", "rock", "small", "shrub"] as const;
export function planetPropPlan(id: string) {
  if (!Object.prototype.hasOwnProperty.call(LANDMARKS,id)) return null;
  const prefix = "planet_" + id + "/";
  return {
    scatter: SCATTER.map(role => prefix + role + ".glb"),
    landmarks: LANDMARKS[id].map(([name,height],i) => ({slot:i+1,file:prefix+name+".glb",height})),
  };
}

// T20: fill the five remaining old decorative slots only on Twinsun.
// Use the authored heights, especially for long horizontal ruins.
export function desertSettlementPlan(id:string) {
  if(id!=="first") return [];
  return [
    {slot:3,file:"desert_settle/shipwreck_hull.glb",height:2.144},
    {slot:4,file:"desert_settle/nomad_camp.glb",height:2.55},
    {slot:5,file:"desert_settle/ruin_arch.glb",height:3.35},
    {slot:6,file:"desert_settle/glow_obelisk.glb",height:5.12},
    {slot:7,file:"desert_settle/sand_beast_skeleton.glb",height:2.035},
  ];
}

 // Twinsun: one authored alternative per existing scatter role, no extra sites.
const DESERT_SCATTER_VARIANTS = ["desert_details/cactus_cluster_spires.glb","desert_details/rocks_sandstone.glb","desert_details/cactus_barrel_round.glb","desert_details/shrub_sage.glb"] as const;
// Existing rock/shrub slots get a deterministic alternate, not another batch.
const DESERT_ROCK_VARIANTS = [DESERT_SCATTER_VARIANTS[1],"desert_details/cairn_low.glb","desert_details/cairn_tall.glb","desert_details/cairn_wide.glb"] as const;
const DESERT_SHRUB_VARIANTS = [DESERT_SCATTER_VARIANTS[3],"desert_details/shrub_green.glb"] as const;
export function desertScatterVariant(id:string,slot:number,seed=0) {
  if(id!=="first")return undefined;
  const n=Number(seed)>>>0;
  // Preserve existing low-seed scenery and rotate three authored details into
  // the same normal slots on alternating 32-seed blocks.
  if((n&32)!==0){
    if(slot===1)return "desert_details/rocks_gray.glb";
    if(slot===2)return "desert_details/cactus_branching.glb";
    if(slot===3)return "desert_details/shrub_dry.glb";
  }
  // Original desert_pack01: rotate a single authored alternative per role
  // only on higher seed blocks, retaining the earlier detail variants.
  if((n&128)!==0&&(n&32)===0){
    if(slot===0)return (n&64)!==0?"desert_pack01/cactus_cluster.glb":"desert_pack01/cactus_tall.glb";
    if(slot===1)return "desert_pack01/sandstone_boulders.glb";
  }
  if(slot===1)return DESERT_ROCK_VARIANTS[n%DESERT_ROCK_VARIANTS.length];
  if(slot===3)return DESERT_SHRUB_VARIANTS[(n>>>2)%DESERT_SHRUB_VARIANTS.length];
  return DESERT_SCATTER_VARIANTS[slot];
}
export function scatterVariantFits(count:number,primaryTriangles:number,variantTriangles:number) {
  return count>=2 && primaryTriangles>0 && variantTriangles>0 &&
    variantTriangles<=1500 && (count-1)*primaryTriangles+variantTriangles<=4500;
}

 // Four ornamental ground plants replace existing fern slots, never quest plants.
const OASIS_FLOWERS = ["desert_oasis_pack/desert_oasis_pack/orchid_pink.glb","desert_oasis_pack/desert_oasis_pack/orchid_purple.glb","desert_oasis_pack/desert_oasis_pack/orchid_white.glb","desert_oasis_pack/desert_oasis_pack/rare_turquoise_bloom.glb"] as const;
export function oasisFlowerPlan(id:string) {
  return id==="first"?OASIS_FLOWERS.map((file,i)=>({file,height:i===3?.85:.7})): [];
}

// Green is the only assembled colour not already loaded as a preview alias.
export function twinsunDecorCrystal(id:string,seed=0) {
  return id==="first" && ((Number(seed)>>>0)&1)===1 ? "twinsun_pack01/twinsun_pack01/assembled/crystal_rock_green.glb" : undefined;
}

// Reuse native silhouettes at the old mesa and ruin anchors, without
// duplicating the fork sign or the cottage in their two authored slots.
export function fableGrove(slot: number) {
  const spec: Record<number,[string,number]> = {
    0:["tall",10], 3:["rock",2.2], 4:["tall",6.4],
    5:["shrub",3], 6:["rock",3.1], 7:["tall",8.5],
  };
  const entry=spec[slot];
  return entry ? {file:"planet_fable/"+entry[0]+".glb",height:entry[1]} : null;
}
