import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { KEYBOARD_VR as C } from "./config.js";

// Mandos independientes de los nodos que WebXR actualiza en cada fotograma.
export class KeyboardVRControllers {
  constructor(scene) {
    this.enabled = false;
    this.root = new THREE.Group();
    this.root.name = "keyboard-vr-controllers";
    this.root.visible = false;
    scene.add(this.root);
    this.hands = ["left", "right"].map((handedness) => {
      const grip = new THREE.Group(),
        controller = new THREE.Group();
      grip.name = `keyboard-${handedness}-grip`;
      controller.name = `keyboard-${handedness}-ray`;
      this.root.add(grip, controller);
      return {
        grip,
        controller,
        held: true,
        aimOffset: new THREE.Vector3(),
        inputSource: {
          handedness,
          targetRayMode: "tracked-pointer",
          simulated: true,
        },
      };
    });
    this.reset();
  }
  reset() {
    this.pressed = new Set();
    this.yaw = this.pitch = this.drop = 0;
    this.support = new THREE.Vector3().fromArray(C.support);
    this.headReference = null;
    for (const hand of this.hands) hand.held = true;
  }
  clearKeys() {
    this.pressed.clear();
  }
  setEnabled(value) {
    this.enabled = Boolean(value);
    this.reset();
    this.root.visible = false;
  }
  keyDown(code, repeat = false, handedness = "right") {
    if (!this.enabled) return false;
    const k = C.keys;
    if (
      ![
        k.left,
        k.right,
        k.up,
        k.down,
        k.supportUp,
        k.supportDown,
        k.supportLeft,
        k.supportRight,
        k.supportForward,
        k.supportBack,
        k.open,
        k.stockGrip,
        k.supportGrip,
        k.reset,
      ].includes(code)
    )
      return false;
    if (!repeat) {
      const stock = this.hands.find((hand) => hand.inputSource.handedness === handedness),
        front = this.hands.find((hand) => hand !== stock);
      if (code === k.stockGrip) stock.held = !stock.held;
      if (code === k.supportGrip) front.held = !front.held;
      if (code === k.reset) this.reset();
    }
    this.pressed.add(code);
    return true;
  }
  keyUp(code) {
    this.pressed.delete(code);
  }
  update(camera, handedness, delta, active, paused = false) {
    this.root.visible = this.enabled && active;
    if (!this.root.visible) return;
    const dt = Math.max(0, Math.min(delta, C.maxFrameSeconds)),
      k = C.keys;
    const axis = (positive, negative) =>
      Number(this.pressed.has(positive)) - Number(this.pressed.has(negative));
    if (!paused) {
      this.yaw = THREE.MathUtils.clamp(
        this.yaw + axis(k.left, k.right) * C.angularSpeed * dt,
        -C.maxYaw,
        C.maxYaw,
      );
      this.pitch = THREE.MathUtils.clamp(
        this.pitch + axis(k.up, k.down) * C.angularSpeed * dt,
        -C.maxPitch,
        C.maxPitch,
      );
      this.support.x = THREE.MathUtils.clamp(
        this.support.x + axis(k.supportRight, k.supportLeft) * C.supportSpeed * dt,
        -C.supportLimits.x,
        C.supportLimits.x,
      );
      this.support.y = THREE.MathUtils.clamp(
        this.support.y + axis(k.supportUp, k.supportDown) * C.supportSpeed * dt,
        -C.supportLimits.y,
        C.supportLimits.y,
      );
      this.support.z = THREE.MathUtils.clamp(
        this.support.z + axis(k.supportBack, k.supportForward) * C.supportSpeed * dt,
        C.supportLimits.minZ,
        C.supportLimits.maxZ,
      );
      const goal = this.pressed.has(k.open) ? C.openDrop : 0;
      this.drop += THREE.MathUtils.clamp(goal - this.drop, -C.openSpeed * dt, C.openSpeed * dt);
    }
    camera.updateWorldMatrix(true, false);
    camera.getWorldPosition(this.root.position);
    camera.getWorldQuaternion(this.root.quaternion);
    if (!this.headReference) this.headReference = this.root.quaternion.clone();
    const headRotation = this.headReference.clone().invert().multiply(this.root.quaternion);
    const headAngles = new THREE.Euler().setFromQuaternion(headRotation, "YXZ");
    const stock = this.hands.find(
        (hand) => hand.inputSource.handedness === (handedness || "right"),
      ),
      front = this.hands.find((hand) => hand !== stock);
    stock.grip.position.fromArray(C.stock);
    stock.grip.position.x *= handedness === "left" ? -1 : 1;
    stock.grip.quaternion.setFromEuler(new THREE.Euler(this.pitch, this.yaw, 0, "YXZ"));
    const supportX = THREE.MathUtils.clamp(
      this.support.x - (this.yaw + headAngles.y) * C.aimSupport.x,
      -C.supportLimits.x,
      C.supportLimits.x,
    );
    const supportY = THREE.MathUtils.clamp(
      this.support.y + (this.pitch + headAngles.x) * C.aimSupport.y,
      -C.supportLimits.y,
      C.supportLimits.y,
    );
    front.grip.position.set(supportX, supportY - this.drop, this.support.z);
    front.grip.position.applyQuaternion(stock.grip.quaternion).add(stock.grip.position);
    front.grip.quaternion.copy(stock.grip.quaternion);
    for (const hand of this.hands) {
      hand.aimOffset.set(0, 0, 0);
      hand.grip.visible = true;
      hand.controller.position.copy(hand.grip.position);
      hand.controller.quaternion.copy(hand.grip.quaternion);
    }
    front.aimOffset
      .set(supportX - this.support.x, supportY - this.support.y, 0)
      .applyQuaternion(stock.grip.quaternion)
      .applyQuaternion(this.root.quaternion);
    this.root.updateWorldMatrix(true, true);
  }
}
