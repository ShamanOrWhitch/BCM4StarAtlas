// IDEA-153, B2.13: on a software renderer the island is lit without gloss; a video card keeps its materials.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const THREE = await import("../mini-sim/first-planet/node_modules/three/build/three.module.js");
const { mattePaint } = await import("../mini-sim/first-planet/src/game/island/matte-paint.ts");
const compiled = material => {
  const shader = { ...THREE.ShaderLib.standard, uniforms: {} };
  material.onBeforeCompile(shader);
  return shader;
};

test("standard materials take the Lambert shader and stay the same objects", () => {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry();
  const a = new THREE.MeshStandardMaterial({ color: 0x336699, metalness: 0.4 }), b = new THREE.MeshStandardMaterial();
  const mesh = new THREE.Mesh(box, a), many = new THREE.Mesh(box, [a, b]);
  scene.add(mesh, many);
  const pass = mattePaint();
  pass(scene);
  assert.equal(mesh.material, a);
  assert.equal(a.type, "MeshStandardMaterial");
  for (const m of [a, b]) {
    const shader = compiled(m);
    // Without this line the shared light code asks for the physical tables and nothing is drawn.
    assert.match(shader.fragmentShader, /^#undef STANDARD\n/);
    assert.match(shader.vertexShader, /^#undef STANDARD\n/);
    assert.match(shader.fragmentShader, /#include <lights_lambert_fragment>/);
    assert.doesNotMatch(shader.fragmentShader, /lights_physical/);
    assert.match(shader.fragmentShader, /uniform float metalness;/);
    assert.match(shader.fragmentShader, /diffuseColor\.rgb \*= 1\.0 - metalness;/);
  }
  assert.equal(a.customProgramCacheKey(), b.customProgramCacheKey(), "one program for both");
  assert.notEqual(a.customProgramCacheKey(), new THREE.MeshStandardMaterial().customProgramCacheKey());
});

test("a material is prepared once, and a model that arrives later is prepared too", () => {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry(), pass = mattePaint();
  const first = new THREE.MeshStandardMaterial();
  scene.add(new THREE.Mesh(box, first));
  pass(scene);
  const version = first.version;
  const late = new THREE.MeshStandardMaterial();
  scene.add(new THREE.Mesh(box, late));
  pass(scene);
  assert.equal(first.version, version, "no second compile");
  assert.match(compiled(late).fragmentShader, /lights_lambert/);
});

test("other materials and materials with their own shader are left alone", () => {
  const scene = new THREE.Scene(), box = new THREE.BoxGeometry();
  const own = () => {}, custom = new THREE.MeshStandardMaterial();
  custom.onBeforeCompile = own;
  const others = [new THREE.MeshLambertMaterial(), new THREE.MeshBasicMaterial(), new THREE.MeshPhysicalMaterial()];
  const before = others.map(m => m.onBeforeCompile);
  for (const m of [custom, ...others]) scene.add(new THREE.Mesh(box, m));
  mattePaint()(scene);
  assert.equal(custom.onBeforeCompile, own);
  assert.deepEqual(others.map(m => m.onBeforeCompile), before);
});

test("only the software renderer gets the matte pass and the plain texture filter", () => {
  const src = readFileSync(new URL("../mini-sim/first-planet/src/game/island/scene.ts", import.meta.url), "utf8");
  const start = src.indexOf("  if (softwareRaster) {\n    const submitGround".replaceAll("\n", src.includes("\r\n") ? "\r\n" : "\n"));
  assert.ok(start > 0);
  const block = src.slice(start, src.indexOf("const groundMaterial", start));
  assert.match(block, /const matte = mattePaint\(\);/);
  assert.match(block, /matte\(scene\);/);
  assert.equal(src.match(/mattePaint\(\)/g).length, 1);
  assert.match(src, /if \(softwareRaster\) tex\.minFilter = THREE\.LinearMipmapNearestFilter;\s+else tex\.anisotropy=Math\.min\(4,/);
});
