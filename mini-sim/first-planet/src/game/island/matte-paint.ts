import * as THREE from "three";

// IDEA-153, B2: a software renderer works out the light of every pixel on the
// processor. The physical gloss of MeshStandardMaterial is most of that work and
// is hardly seen on the rough, matte things of an island. Only there each
// standard material is drawn by the shader of MeshLambertMaterial: the same
// object, colours, maps, glow and lamps, so code that changes a material still
// works. What goes is the highlight. A video card never comes here.

// The material still announces itself as STANDARD to the shared light code.
const AS_LAMBERT = "#undef STANDARD\n";

function matte(shader: { vertexShader: string; fragmentShader: string }) {
  shader.vertexShader = AS_LAMBERT + THREE.ShaderLib.lambert.vertexShader;
  shader.fragmentShader = AS_LAMBERT + THREE.ShaderLib.lambert.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float metalness;")
    // Metal gives back less plain light: the same share as in the full shader.
    .replace("#include <lights_lambert_fragment>",
      "diffuseColor.rgb *= 1.0 - metalness;\n#include <lights_lambert_fragment>");
}

const plain = THREE.Material.prototype.onBeforeCompile;

/** Returns a pass over a scene; call it before each frame, new models arrive as they load. */
export function mattePaint() {
  const seen = new WeakSet<THREE.Material>();
  const paint = (material: THREE.Material) => {
    if (seen.has(material)) return;
    seen.add(material);
    // Exactly MeshStandardMaterial (not Physical), and only without a shader of its own.
    if (material.type !== "MeshStandardMaterial" || material.onBeforeCompile !== plain) return;
    material.onBeforeCompile = matte;
    material.needsUpdate = true;
  };
  return (scene: THREE.Object3D) => scene.traverse((obj) => {
    const material = (obj as THREE.Mesh).material;
    if (!material) return;
    if (Array.isArray(material)) material.forEach(paint);
    else paint(material);
  });
}
