import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { CONTROLS, HAND_SELECTION, KEYBOARD_VR } from "./config.js";
import { createHandSelection } from "./hand-selection.js";
import { KeyboardVRControllers } from "./keyboard-vr.js";

export function createControls({
  scene,
  camera,
  renderer,
  getSession,
  isActive,
  isAwaitingStart = () => false,
  isNewPlayer = () => false,
  onStart,
  onToggleHelp,
  onReload,
  onChooseHand,
  onFireVR,
  resetTracking,
  onSimulationChange,
}) {
  const hands = [];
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
    if (renderer.xr.isPresenting && !simulator.enabled && session.introVisible) {
      onStart?.();
      return;
    }
    if (!renderer.xr.isPresenting || simulator.enabled || session.helpVisible) return;
    if (session.handSelectionVisible) {
      handSelection.setVisible(true);
      const choice = handSelection.select(hand.controller);
      if (choice) onChooseHand?.(choice);
      return;
    }
    if (!session.handedness || isNewPlayer()) {
      onStart?.();
      return;
    }
    const pair = getHandPair();
    if (hand === pair.front) onReload();
    else if (hand === pair.stock) {
      if (isAwaitingStart()) onStart?.();
      else onFireVR();
    }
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
    const hand = {
      controller,
      grip,
      menuRay,
      inputSource: null,
      held: false,
      helpPressed: false,
    };
    hands.push(hand);
    controller.addEventListener("connected", (event) => {
      hand.inputSource = event.data;
      hand.helpPressed = false;
    });
    controller.addEventListener("disconnected", () => {
      hand.inputSource = null;
      hand.held = false;
      hand.helpPressed = false;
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

  function updateButtons() {
    let toggleHelp = false;
    for (const hand of hands) {
      const source = hand.inputSource;
      const pressed = Boolean(
        renderer.xr.isPresenting &&
        source?.targetRayMode === "tracked-pointer" &&
        ["left", "right"].includes(source.handedness) &&
        source.gamepad?.mapping === "xr-standard" &&
        source.gamepad.buttons[CONTROLS.vrHelpButton]?.pressed,
      );
      if (pressed && !hand.helpPressed) toggleHelp = true;
      hand.helpPressed = pressed;
    }
    // Una pulsación alterna la ayuda, aunque se mantenga el botón apretado.
    if (toggleHelp) {
      simulator.clearKeys();
      onToggleHelp?.();
    }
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
    if (event.code === keys.open && !session.handSelectionVisible) {
      event.preventDefault();
      if (!event.repeat) onReload();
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
    if (getSession().introVisible && ["Enter", KEYBOARD_VR.keys.trigger].includes(event.code)) {
      event.preventDefault();
      onStart?.();
      return;
    }
    if (
      event.code === KEYBOARD_VR.keys.reset &&
      !simulator.enabled &&
      !getSession().helpVisible &&
      !getSession().handSelectionVisible
    ) {
      event.preventDefault();
      resetTracking();
      return;
    }
    if (
      event.code === CONTROLS.help ||
      (event.code === CONTROLS.closeHelp && getSession().helpVisible)
    ) {
      event.preventDefault();
      simulator.clearKeys();
      onToggleHelp?.();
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

  document.addEventListener("keydown", handleKeyDown);
  document.addEventListener("keyup", (event) => simulator.keyUp(event.code));
  document.addEventListener("visibilitychange", () => simulator.clearKeys());
  globalThis.window?.addEventListener("blur", () => simulator.clearKeys());
  renderer.xr.addEventListener("sessionend", () => {
    for (const hand of hands) {
      hand.held = false;
      hand.helpPressed = false;
      hand.menuRay.visible = false;
    }
    simulator.reset();
    simulator.root.visible = false;
    handSelection.setVisible(false);
  });

  return {
    getHandPair,
    updateButtons,
    setKeyboardSimulation,
    get keyboardEnabled() {
      return simulator.enabled;
    },
    resetPose() {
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
