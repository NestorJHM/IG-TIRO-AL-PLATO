import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { CONTROLS, DESKTOP, HAND_SELECTION, KEYBOARD_VR } from "./config.js";
import { createHandSelection } from "./hand-selection.js";
import { KeyboardVRControllers } from "./keyboard-vr.js";

export function createControls({
  scene,
  camera,
  renderer,
  getStatus,
  getSession,
  isDesktop,
  isActive,
  onStart,
  onToggleHelp,
  onReload,
  onChooseHand,
  onMenu,
  onFireVR,
  onFireDesktop,
  resetTracking,
  onSimulationChange,
}) {
  const hands = [];
  const pointer = new THREE.Vector2();
  const simulator = new KeyboardVRControllers(scene);
  const handSelection = createHandSelection(camera);

  function getHandPair() {
    const available = simulator.enabled && renderer.xr.isPresenting ? simulator.hands : hands;
    const connected = available.filter(
      (hand) => hand.inputSource?.targetRayMode === "tracked-pointer",
    );
    const side = getSession().handedness || "right";
    return {
      stock: connected.find((hand) => hand.inputSource.handedness === side),
      front: connected.find(
        (hand) => hand.inputSource.handedness === (side === "left" ? "right" : "left"),
      ),
    };
  }

  function handleVRTrigger(hand) {
    const session = getSession();
    if (!renderer.xr.isPresenting || simulator.enabled || session.helpVisible) return;
    if (session.handSelectionVisible) {
      handSelection.setVisible(true);
      const choice = handSelection.select(hand.controller);
      if (choice) onChooseHand?.(choice);
      return;
    }
    if (!session.handedness) {
      onStart?.();
      return;
    }
    if (hand === getHandPair().stock) onFireVR();
  }

  for (let i = 0; i < 2; i++) {
    const controller = renderer.xr.getController(i);
    const grip = renderer.xr.getControllerGrip(i);
    const menuRay = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
      new THREE.LineBasicMaterial({
        color: HAND_SELECTION.rayColor,
        transparent: true,
        opacity: HAND_SELECTION.rayOpacity,
      }),
    );
    menuRay.visible = false;
    controller.add(menuRay);
    const hand = { controller, grip, menuRay, inputSource: null, held: false };
    hands.push(hand);
    controller.addEventListener("connected", (event) => {
      hand.inputSource = event.data;
    });
    controller.addEventListener("disconnected", () => {
      hand.inputSource = null;
      hand.held = false;
    });
    controller.addEventListener("selectstart", () => handleVRTrigger(hand));
    controller.addEventListener("squeezestart", () => {
      if (renderer.xr.isPresenting && hand.inputSource?.targetRayMode === "tracked-pointer")
        hand.held = true;
    });
    controller.addEventListener("squeezeend", () => {
      hand.held = false;
    });
    (camera.parent || scene).add(controller, grip);
  }

  function setKeyboardSimulation(enabled) {
    if (simulator.enabled === Boolean(enabled)) return;
    resetTracking();
    simulator.setEnabled(enabled);
    handSelection.setKeyboardMode(simulator.enabled);
    for (const hand of hands) hand.held = false;
    onSimulationChange?.(simulator.enabled);
  }

  function movePointer(event) {
    const rect = renderer.domElement.getBoundingClientRect();
    pointer.set(
      THREE.MathUtils.clamp(((event.clientX - rect.left) / rect.width) * 2 - 1, -1, 1),
      THREE.MathUtils.clamp(1 - ((event.clientY - rect.top) / rect.height) * 2, -1, 1),
    );
  }

  function handlePointerMove(event) {
    const session = getSession();
    if (isDesktop() && !session.helpVisible && !session.handSelectionVisible) movePointer(event);
  }

  function handlePointerDown(event) {
    const session = getSession();
    if (
      !isDesktop() ||
      event.button !== DESKTOP.fireButton ||
      session.helpVisible ||
      session.handSelectionVisible
    )
      return;
    event.preventDefault?.();
    if (getStatus().awaitingStart) {
      onStart?.();
      return;
    }
    movePointer(event);
    onFireDesktop();
  }

  function handleSimulationKey(event) {
    const session = getSession();
    const keys = KEYBOARD_VR.keys;
    if (event.code === keys.toggle) {
      event.preventDefault();
      if (!event.repeat) setKeyboardSimulation(!simulator.enabled);
      return true;
    }
    if (!simulator.enabled || session.helpVisible) return false;
    if (session.handSelectionVisible && [keys.chooseLeft, keys.chooseRight].includes(event.code)) {
      event.preventDefault();
      if (!event.repeat) onChooseHand?.(event.code === keys.chooseLeft ? "left" : "right");
      return true;
    }
    if (event.code === keys.trigger) {
      event.preventDefault();
      if (!event.repeat) onFireVR();
      return true;
    }
    if (
      !session.handSelectionVisible &&
      simulator.keyDown(event.code, event.repeat, session.handedness || "right")
    ) {
      event.preventDefault();
      if (event.code === keys.reset && !event.repeat) resetTracking();
      return true;
    }
    return false;
  }

  function handleKeyDown(event) {
    if (!isActive() || event.isComposing) return;
    if (event.target?.isContentEditable || ["INPUT", "TEXTAREA"].includes(event.target?.tagName))
      return;
    if (renderer.xr.isPresenting && handleSimulationKey(event)) return;
    if (event.repeat) return;
    if (
      event.code === CONTROLS.help ||
      (event.code === CONTROLS.closeHelp && getSession().helpVisible)
    ) {
      event.preventDefault();
      simulator.clearKeys();
      onToggleHelp?.();
      return;
    }
    if (isDesktop() && event.code === CONTROLS.closeHelp) {
      event.preventDefault();
      onMenu?.();
      return;
    }
    if (event.code === CONTROLS.start) {
      event.preventDefault();
      onStart?.();
    }
    if (event.code === CONTROLS.reload) {
      event.preventDefault();
      onReload();
    }
  }

  renderer.domElement.addEventListener("pointermove", handlePointerMove);
  renderer.domElement.addEventListener("pointerdown", handlePointerDown);
  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", (event) => simulator.keyUp(event.code));
  document.addEventListener("visibilitychange", () => simulator.clearKeys());
  globalThis.window?.addEventListener("blur", () => simulator.clearKeys());
  renderer.xr.addEventListener("sessionend", () => {
    for (const hand of hands) {
      hand.held = false;
      hand.menuRay.visible = false;
    }
    simulator.reset();
    simulator.root.visible = false;
    handSelection.setVisible(false);
  });

  return {
    pointer,
    getHandPair,
    setKeyboardSimulation,
    get keyboardEnabled() {
      return simulator.enabled;
    },
    resetPose() {
      pointer.set(0, 0);
      simulator.reset();
    },
    hideSimulation() {
      simulator.root.visible = false;
    },
    updateSimulation(delta) {
      const session = getSession();
      simulator.update(
        camera,
        session.handedness,
        delta,
        renderer.xr.isPresenting,
        Boolean(session.helpVisible),
      );
    },
    updateSelection(viewCamera) {
      handSelection.layout(viewCamera);
      const session = getSession();
      handSelection.setVisible(
        renderer.xr.isPresenting && Boolean(session.handSelectionVisible) && !session.helpVisible,
      );
      handSelection.update(simulator.enabled ? [] : hands);
      if (simulator.enabled) for (const hand of hands) hand.menuRay.visible = false;
    },
  };
}
