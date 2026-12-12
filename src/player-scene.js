import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { VRButton } from "https://unpkg.com/three@0.126.0/examples/jsm/webxr/VRButton.js";
import { PLAYER, PLAYER_POSITION, SUN_POSITION, VISUAL } from "./config.js";
import { EmulatedView } from "./emulated-view.js";

export function createPlayerScene() {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(VISUAL.background);
  scene.fog = new THREE.Fog(VISUAL.fogColor, VISUAL.fogNear, VISUAL.fogFar);
  const playerRig = new THREE.Group();
  playerRig.name = "player-rig";
  playerRig.position.copy(PLAYER_POSITION);
  scene.add(playerRig);
  const emulatedView = new EmulatedView(playerRig);
  const camera = new THREE.PerspectiveCamera(
    PLAYER.baseFov,
    window.innerWidth / window.innerHeight,
    PLAYER.near,
    PLAYER.far,
  );
  camera.position.set(0, PLAYER.eyeHeight, 0);
  playerRig.add(camera);
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, VISUAL.pixelRatioLimit));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.xr.enabled = true;
  renderer.xr.setReferenceSpaceType("local-floor");
  renderer.domElement.hidden = true;
  document.body.appendChild(renderer.domElement);
  const vrButton = VRButton.createButton(renderer);
  const translateButton = () => {
    if (vrButton.textContent === "ENTER VR") vrButton.textContent = "ENTRAR VR";
    if (vrButton.textContent === "EXIT VR") vrButton.textContent = "SALIR VR";
  };
  translateButton();
  if (typeof MutationObserver !== "undefined") {
    new MutationObserver(translateButton).observe(vrButton, { childList: true, characterData: true, subtree: true });
  }
  document.getElementById("vr-entry").appendChild(vrButton);
  scene.add(
    new THREE.HemisphereLight(VISUAL.skyLight, VISUAL.groundLight, VISUAL.ambientIntensity),
  );
  const sunlight = new THREE.DirectionalLight(VISUAL.sunlight, VISUAL.sunIntensity);
  sunlight.position.copy(SUN_POSITION);
  scene.add(sunlight);
  window.addEventListener("resize", () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
  renderer.xr.addEventListener("sessionend", () => emulatedView.reset());

  return {
    scene,
    camera,
    renderer,
    updateHeadPose() {
      if (!renderer.xr.isPresenting) return;
      renderer.xr.getCamera?.(camera);
      if (globalThis.window?.CustomWebXRPolyfill === true) {
        emulatedView.update(camera.quaternion, camera.position);
        renderer.xr.getCamera?.(camera);
      }
    },
  };
}
