import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { EMULATED_VIEW } from "./config.js";

const angleDelta = (current, previous) =>
  Math.atan2(Math.sin(current - previous), Math.cos(current - previous));

export class EmulatedView {
  constructor(playerRig) {
    this.playerRig = playerRig;
    this.baseRotation = null;
    this.basePosition = null;
    this.previous = null;
    this.rotation = new THREE.Euler(0, 0, 0, "YXZ");
    this.originIndicator = null;
    this.originWasVisible = false;
  }

  reset() {
    if (this.originIndicator) this.originIndicator.visible = this.originWasVisible;
    this.originIndicator = null;
    if (this.baseRotation) {
      this.playerRig.quaternion.copy(this.baseRotation);
      this.playerRig.position.copy(this.basePosition);
      this.playerRig.updateMatrixWorld(true);
    }
    this.baseRotation = this.basePosition = this.previous = null;
  }

  update(headRotation, headPosition) {
    this.hideOriginIndicator();
    const raw = new THREE.Euler().setFromQuaternion(headRotation, "YXZ");
    // Al cruzar la vertical, Euler intercambia el giro de cabeza por media vuelta.
    if (Math.abs(raw.z) > Math.PI / 2) {
      raw.x = raw.x >= 0 ? Math.PI - raw.x : -Math.PI - raw.x;
      raw.y += Math.PI;
    }
    raw.y = Math.atan2(Math.sin(raw.y), Math.cos(raw.y));
    if (!this.previous) {
      this.baseRotation = this.playerRig.quaternion.clone();
      this.basePosition = this.playerRig.position.clone();
      this.rotation.set(raw.x, raw.y, 0, "YXZ");
    } else {
      this.rotation.x += angleDelta(raw.x, this.previous.x);
      this.rotation.y += angleDelta(raw.y, this.previous.y);
    }
    this.rotation.x = THREE.MathUtils.clamp(
      this.rotation.x,
      -EMULATED_VIEW.maxPitch,
      EMULATED_VIEW.maxPitch,
    );
    this.rotation.y = THREE.MathUtils.clamp(
      this.rotation.y,
      -EMULATED_VIEW.maxYaw,
      EMULATED_VIEW.maxYaw,
    );
    this.previous = raw;
    const upright = new THREE.Quaternion().setFromEuler(this.rotation);
    this.playerRig.quaternion
      .copy(this.baseRotation)
      .multiply(upright)
      .multiply(headRotation.clone().invert());
    // Corrige el giro alrededor del visor, sin desplazar la cabeza desde el suelo.
    this.playerRig.position
      .copy(this.basePosition)
      .add(headPosition.clone().applyQuaternion(this.baseRotation))
      .sub(headPosition.clone().applyQuaternion(this.playerRig.quaternion));
    this.playerRig.updateMatrixWorld(true);
  }

  hideOriginIndicator() {
    if (!EMULATED_VIEW.hideOriginIndicator || this.originIndicator) return;
    // IWER expone los controles de su capa 3D; el anillo pertenece a esa escena.
    const handles = globalThis.window?.transformHandles;
    let overlay = handles?.get?.("left") || handles?.get?.("right");
    while (overlay?.parent) overlay = overlay.parent;
    if (!overlay?.isScene) return;
    const indicator = overlay.children.find((object) => {
      const geometry = object.geometry;
      return (
        object.isMesh &&
        ["RingGeometry", "RingBufferGeometry"].includes(geometry?.type) &&
        geometry.parameters?.innerRadius === 0.25 &&
        geometry.parameters.outerRadius === 0.27 &&
        object.material?.color?.getHex?.() === 0xffffff
      );
    });
    if (!indicator) return;
    this.originIndicator = indicator;
    this.originWasVisible = indicator.visible;
    indicator.visible = false;
  }
}
