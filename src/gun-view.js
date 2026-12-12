import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { GUN_VIEW } from "./config.js";

// Reubica la pose inicial en el hombro y conserva el movimiento del mando.
// Los límites evitan que la culata entre en la cámara y oculte los cañones.
export class GunViewPose {
  constructor(options = GUN_VIEW) {
    this.options = options;
    this.reset();
  }
  reset() {
    this.offset = null;
    this.side = 1;
  }
  calibrate(camera, stockPosition, stockRotation, handedness) {
    camera.updateWorldMatrix(true, false);
    this.side = handedness === "left" ? -1 : 1;
    const local = new THREE.Vector3(
      this.options.shoulder.x * this.side,
      this.options.shoulder.y,
      this.options.shoulder.z,
    );
    const desired = camera.localToWorld(local);
    this.offset = desired.sub(stockPosition).applyQuaternion(stockRotation.clone().invert());
    return this.update(camera, stockPosition, stockRotation);
  }
  update(camera, stockPosition, stockRotation) {
    camera.updateWorldMatrix(true, false);
    const position = stockPosition.clone();
    if (this.offset) position.add(this.offset.clone().applyQuaternion(stockRotation));
    const local = camera.worldToLocal(position);
    const bounds = this.options.bounds;
    local.x =
      this.side * THREE.MathUtils.clamp(local.x * this.side, bounds.minSide, bounds.maxSide);
    local.y = THREE.MathUtils.clamp(local.y, bounds.minY, bounds.maxY);
    local.z = THREE.MathUtils.clamp(local.z, bounds.minZ, bounds.maxZ);
    return camera.localToWorld(local);
  }
}
