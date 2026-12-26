import * as THREE from "three";

// Three selects lights by camera layer. Even a zero intensity light otherwise
// adds a loop iteration to every lit fragment. Test the whole area it lights,
// not the bulb: light beyond the edge of the screen can still reach the pilot.
export function islandLights() {
  const lights: THREE.PointLight[] = [];
  const matrix = new THREE.Matrix4();
  const frustum = new THREE.Frustum();
  const sphere = new THREE.Sphere();
  function update(camera: THREE.Camera) {
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    frustum.setFromProjectionMatrix(matrix);
    for (const light of lights) {
      sphere.center.setFromMatrixPosition(light.matrixWorld);
      // Keep a visible source for two extra metres to avoid rapid switching
      // of shader variants as the camera moves along a boundary.
      sphere.radius = light.distance + (light.visible ? 2 : 0);
      light.visible = light.intensity > 0 && (light.distance === 0 || frustum.intersectsSphere(sphere));
    }
    return frustum;
  }
  return { lights, update };
}
