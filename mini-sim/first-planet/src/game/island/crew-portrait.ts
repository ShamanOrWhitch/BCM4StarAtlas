import * as THREE from "three";

// Reuse Crew Core's decoded, transparent silhouette, never the raw NFT card.
// Each renderer owns its own CanvasTexture; the source pixels and segmentation are shared.
type Cutout = (image: string) => Promise<{ canvas: HTMLCanvasElement }>;
export type CrewPerson = { species?: string; name?: string; image?: string };

export function portraitRegion(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 2 || height < 2 || Math.max(width,height)>512) return null;
  // Provisional central head crop of the tightly cropped full-body silhouette.
  const h = Math.max(1, Math.round(height * .24));
  const w = Math.min(width, Math.max(1, Math.round(h * 1.05)));
  return { x: Math.floor((width-w)/2), y: 0, w, h };
}

export function attachCrewPortrait(body: THREE.Object3D, person?: CrewPerson,
  cutout: Cutout | undefined = (globalThis as { BCMCrewCore?: { crewCutout?: Cutout } }).BCMCrewCore?.crewCutout): () => void {
  if (!person?.image || !cutout) return () => {};
  const heads: THREE.Object3D[] = [];
  body.traverse(obj => { if (/^(head|helmet)(?:_\d+)?$/i.test(obj.name)) heads.push(obj); });
  const head = heads[0];
  if (!head) return () => {};
  // Called in the model's neutral +Z facing pose, before parenting or rotation.
  body.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(head);
  if (box.isEmpty()) return () => {};
  const size = box.getSize(new THREE.Vector3());
  if (size.x <= 0 || size.y <= 0) return () => {};
  const center = box.getCenter(new THREE.Vector3());
  let front = box.max.z;
  body.traverse(obj => {
    if (!/^(nose|face|lower_face|visor|eye)(?:_|$)/i.test(obj.name)) return;
    const detail = new THREE.Box3().setFromObject(obj);
    if (!detail.isEmpty() && detail.min.y <= box.max.y && detail.max.y >= box.min.y) front = Math.max(front, detail.max.z);
  });
  const anchor = new THREE.Group();
  anchor.name = "bcm_nft_portrait_anchor";
  anchor.position.set(center.x,center.y,front+size.y*.015);
  head.attach(anchor);
  let cancelled = false;
  let portrait: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
  Promise.resolve().then(() => cancelled ? null : cutout(person.image!)).then(result => {
    if (cancelled || !result) return;
    const canvas = result.canvas;
    const crop = portraitRegion(canvas.width, canvas.height);
    if (!crop) return;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.repeat.set(crop.w/canvas.width,crop.h/canvas.height);
    texture.offset.set(crop.x/canvas.width,1-(crop.y+crop.h)/canvas.height);
    const aspect = crop.w/crop.h;
    const height = Math.min(size.y*.84,size.x*.88/aspect);
    portrait = new THREE.Mesh(new THREE.PlaneGeometry(height*aspect,height),
      new THREE.MeshBasicMaterial({map:texture,alphaTest:.42,side:THREE.FrontSide,depthWrite:true,toneMapped:false}));
    portrait.name = "bcm_nft_portrait";
    anchor.add(portrait);
  }).catch(() => { /* Unavailable cutout: keep the authored race model. */ });
  return () => {
    if (cancelled) return;
    cancelled = true;
    anchor.removeFromParent();
    if (portrait) {
      portrait.geometry.dispose();
      portrait.material.map?.dispose();
      portrait.material.dispose();
      portrait = undefined;
    }
  };
}
