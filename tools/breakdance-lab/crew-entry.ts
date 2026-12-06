// Breakdance Lab page code: a real Crew GLB with the island rig, dancing a clip through bboy/mocap.ts.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { bindCrewRig } from "../../mini-sim/first-planet/src/game/island/rig";
import { bindCrewDance, type DanceClip } from "../../mini-sim/first-planet/src/game/bboy/mocap";

(globalThis as Record<string, unknown>).crewLab = async (modelUrl: string, clip: DanceClip, times: number[], W: number, H: number) => {
  const gltf = await new GLTFLoader().loadAsync(modelUrl);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x30343c);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 2));
  const sun = new THREE.DirectionalLight(0xffffff, 1.5);
  sun.position.set(2, 4, -3);
  scene.add(sun);
  scene.add(new THREE.GridHelper(6, 12, 0x888888, 0x555555));
  const body = gltf.scene;
  const b = new THREE.Box3().setFromObject(body);
  body.scale.setScalar(1.75 / (b.max.y - b.min.y));
  body.rotation.y = Math.PI; // as wearCrew() does
  scene.add(body);
  const rig = bindCrewRig(body, modelUrl);
  const dance = bindCrewDance(body, rig.joints, clip);
  // The take's dancer faces the camera; the Crew model faces +z after the yaw, so view from +z... of the take.
  const camera = new THREE.PerspectiveCamera(35, W / H, 0.1, 100);
  camera.position.set(0, 1.0, -5.2);
  camera.lookAt(0, 0.8, 0);
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H);
  const shots: string[] = [];
  for (const t of times) {
    dance.setTime(t);
    renderer.render(scene, camera);
    shots.push(renderer.domElement.toDataURL("image/png"));
  }
  return shots;
};
