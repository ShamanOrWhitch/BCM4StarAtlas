import * as THREE from "three";

// Both jobs use the same chassis. Equipment is local to the resident, so
// neither the shared GLB nor its materials change on another island.
export function equipOrr(pivot: THREE.Object3D, planet: string, track: (mesh: THREE.Mesh) => void) {
  if (planet !== "first" && planet !== "fable") return;
  const survey = planet === "fable";
  const kit = new THREE.Group();
  kit.name = survey ? "cobalt-survey" : "orr-archive";
  pivot.add(kit);
  const shell = new THREE.MeshStandardMaterial({color: survey ? 0x2377ab : 0x883c24});
  const light = new THREE.MeshBasicMaterial({color: survey ? 0x52edff : 0xffcc50});
  function part(geometry: THREE.BufferGeometry, material: THREE.Material, x: number, y: number, z: number) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x,y,z);
    kit.add(mesh);
    track(mesh);
    return mesh;
  }
  const rim = new THREE.TorusGeometry(.22,.036,6,20);
  if (survey) {
    // A pair of horizontal receivers and a sweeping pointer on the outer dial.
    const arm = new THREE.BoxGeometry(.55,.12,.18);
    for (const side of [-1,1]) {
      part(arm,shell,.45*side,1.25,-.14);
      part(rim,light,.73*side,1.25,-.08);
    }
    const needle = part(new THREE.BoxGeometry(.4,.046,.06),light,.73,1.25,-.04);
    return (elapsed: number, done: boolean) => {
      needle.rotation.z = done ? 0 : elapsed * 1.8;
      light.color.setHex(done ? 0x7cff85 : 0x52edff);
    };
  }
  // The archive lock indicator clears when the door opens.
  part(new THREE.BoxGeometry(.48,.7,.34),shell,-.54,1.03,-.12);
  part(rim,light,-.54,1.38,-.1);
  const bolt = part(new THREE.BoxGeometry(.09,.42,.08),light,-.54,1.02,.1);
  const tooth = part(new THREE.BoxGeometry(.21,.09,.08),light,-.47,.85,.1);
  return (_elapsed: number, done: boolean) => {
    bolt.visible = tooth.visible = !done;
    light.color.setHex(done ? 0x7cff85 : 0xffcc50);
  };
}
