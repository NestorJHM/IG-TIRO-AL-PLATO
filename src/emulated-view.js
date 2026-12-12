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
  }

  reset() {
    if (this.baseRotation) {
      this.playerRig.quaternion.copy(this.baseRotation);
      this.playerRig.position.copy(this.basePosition);
      this.playerRig.updateMatrixWorld(true);
    }
    this.baseRotation = this.basePosition = this.previous = null;
  }

  update(headRotation, headPosition) {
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
}
