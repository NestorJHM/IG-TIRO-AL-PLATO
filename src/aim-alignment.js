import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { AIM_ALIGNMENT } from "./config.js";

// Calcula una corrección local: la postura inicial apunta al centro del visor,
// y las rotaciones posteriores de ambas manos conservan la puntería libre.
export function calibrateAim(
  camera,
  stockPosition,
  rawRotation,
  muzzleFromStock,
  targetPosition = null,
) {
  camera.updateWorldMatrix(true, false);
  const headRotation = camera.getWorldQuaternion(new THREE.Quaternion());
  const target =
    targetPosition ||
    camera
      .getWorldPosition(new THREE.Vector3())
      .addScaledVector(
        new THREE.Vector3(0, 0, -1).applyQuaternion(headRotation),
        AIM_ALIGNMENT.distance,
      );
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(headRotation);
  const matrix = new THREE.Matrix4().lookAt(stockPosition, target, up);
  const desired = new THREE.Quaternion().setFromRotationMatrix(matrix);
  for (let i = 0; i < AIM_ALIGNMENT.iterations; i++) {
    const muzzle = stockPosition.clone().add(muzzleFromStock.clone().applyQuaternion(desired));
    matrix.lookAt(muzzle, target, up);
    desired.setFromRotationMatrix(matrix);
  }
  return rawRotation.clone().invert().multiply(desired);
}
