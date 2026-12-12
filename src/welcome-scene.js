import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { PLAYER, PLAYER_POSITION } from "./config.js";
import { getViewBounds } from "./view-layout.js";

// Cámara y pájaros exclusivos de la bienvenida; no alteran la pose del visor.
export function createWelcomeScene(scene, gameCamera) {
  const camera = new THREE.PerspectiveCamera(gameCamera.fov, gameCamera.aspect, PLAYER.near, PLAYER.far);
  camera.position.copy(PLAYER_POSITION);
  camera.position.y += PLAYER.eyeHeight;
  camera.rotation.x = -0.06;
  scene.add(camera);
  const flock = new THREE.Group();
  flock.name = "welcome-birds";
  camera.add(flock);
  const material = new THREE.MeshBasicMaterial({ color: 0x233d48, side: THREE.DoubleSide, fog: false });
  const wingShape = new THREE.BufferGeometry();
  wingShape.setAttribute("position", new THREE.Float32BufferAttribute([
    0, 0, 0, 0.65, 0.12, 0, 0.22, -0.12, 0,
  ], 3));
  const birds = Array.from({ length: 7 }, (_, index) => {
    const bird = new THREE.Group();
    const wings = [-1, 1].map((side) => {
      const pivot = new THREE.Group();
      const wing = new THREE.Mesh(wingShape, material);
      wing.scale.x = side;
      pivot.add(wing);
      bird.add(pivot);
      return pivot;
    });
    bird.scale.setScalar(0.65 + (index % 3) * 0.16);
    flock.add(bird);
    return { bird, wings, direction: index % 2 ? -1 : 1 };
  });
  let lastTime = null;
  return {
    hide() {
      flock.visible = false;
      lastTime = null;
    },
    update(time, renderer, environment) {
      const delta = lastTime === null ? 0 : Math.min(0.1, Math.max(0, (time - lastTime) / 1000));
      lastTime = time;
      camera.aspect = gameCamera.aspect;
      camera.updateProjectionMatrix();
      const bounds = getViewBounds(camera, 35);
      flock.visible = true;
      const seconds = time / 1000;
      birds.forEach(({ bird, wings, direction }, index) => {
        const progress = (seconds * (0.035 + index * 0.002) + index / birds.length) % 1;
        bird.position.set(
          direction * (progress - 0.5) * bounds.width * 1.15,
          bounds.height * (0.18 + (index % 4) * 0.06) + Math.sin(seconds + index) * 0.3,
          -35,
        );
        const flap = Math.sin(seconds * 7 + index * 1.9) * 0.55;
        wings[0].rotation.z = -flap;
        wings[1].rotation.z = flap;
      });
      environment.update(delta);
      renderer.render(scene, camera);
    },
  };
}
