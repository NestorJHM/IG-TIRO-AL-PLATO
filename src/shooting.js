import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { createWeapon } from "./weapon.js";
import { createShotEffects } from "./shot-effects.js";
import { TwoHandGesture } from "./two-hand.js";
import { AdaptiveAim } from "./aim.js";
import { calibrateAim } from "./aim-alignment.js";
import { GunViewPose } from "./gun-view.js";
import { createVirtualHands } from "./virtual-hands.js";
import { createControls } from "./controls.js";
import { createVRPanels } from "./vr-panels.js";
import { DESKTOP, GUN_MODEL, GUN_VIEW, SHOTGUN, TWO_HAND, VISUAL } from "./config.js";

export function createPelletDirections(forward, scale = 1) {
  const center = forward.clone().normalize();
  const reference =
    Math.abs(center.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  const right = new THREE.Vector3().crossVectors(center, reference).normalize();
  const up = new THREE.Vector3().crossVectors(right, center).normalize();
  const directions = [center];
  for (const { count, fraction } of SHOTGUN.pelletRings) {
    const theta = THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees * fraction * scale);
    for (let i = 0; i < count; i++) {
      const phi = (i / count) * Math.PI * 2;
      directions.push(
        center
          .clone()
          .multiplyScalar(Math.cos(theta))
          .addScaledVector(right, Math.cos(phi) * Math.sin(theta))
          .addScaledVector(up, Math.sin(phi) * Math.sin(theta))
          .normalize(),
      );
    }
  }
  return directions;
}

export function createShooting({
  scene,
  camera,
  renderer,
  getTargets,
  requestShot,
  onHit,
  onShot,
  onReload,
  onOpenReload,
  onCloseReload,
  onCancelReload,
  getStatus,
  getSession,
  getBonusActive = () => false,
  onStart,
  onToggleHelp,
  onChooseHand,
  onMenu,
  getMode = () => (renderer.xr.isPresenting ? "vr" : null),
  onSimulationChange,
}) {
  const desktop = () => getMode() === "desktop" && !renderer.xr.isPresenting;
  const active = () => renderer.xr.isPresenting || desktop();
  const raycaster = new THREE.Raycaster();
  raycaster.far = SHOTGUN.rayFar;
  const quaternion = new THREE.Quaternion();
  const localForward = new THREE.Vector3(0, 0, -1);
  const gesture = new TwoHandGesture();
  const adaptiveAim = new AdaptiveAim();
  let lastInVR = renderer.xr.isPresenting;
  let modelHandedness = null;
  let calibrated = false;
  const aimCorrection = new THREE.Quaternion();
  const viewPose = new GunViewPose();
  let virtualHands = null;
  let rig = { valid: false, canFire: false, opening: 0 };
  const stockPosition = new THREE.Vector3();
  const frontPosition = new THREE.Vector3();
  const gestureFrontPosition = new THREE.Vector3();
  const stockForward = new THREE.Vector3();
  const stockUp = new THREE.Vector3();
  const stockRotation = new THREE.Quaternion();
  const stockOffset = new THREE.Quaternion();
  const aimRotation = new THREE.Quaternion();
  const bendRotation = new THREE.Quaternion();
  const aimMatrix = new THREE.Matrix4();
  const stockAnchor = new THREE.Vector3().copy(TWO_HAND.stockAnchor);
  const muzzleFromStock = new THREE.Vector3()
    .fromArray(GUN_MODEL.hingePosition)
    .add(new THREE.Vector3().fromArray(GUN_MODEL.muzzlePosition))
    .sub(stockAnchor);

  if (!camera.parent) scene.add(camera);
  // Ambos modos comparten el arma y sus efectos.
  const weapon = createWeapon(scene);
  weapon.pivot.visible = false;
  weapon.laser.visible = weapon.spreadRing.visible = false;
  const panels = createVRPanels(camera);
  const controls = createControls({
    scene,
    camera,
    renderer,
    getStatus,
    getSession,
    isDesktop: desktop,
    isActive: active,
    onStart,
    onToggleHelp,
    onReload,
    onChooseHand,
    onMenu,
    onFireVR: triggerVR,
    onFireDesktop: triggerDesktop,
    resetTracking,
    onSimulationChange,
  });

  function triggerVR() {
    if (!renderer.xr.isPresenting || getSession().helpVisible || getSession().handSelectionVisible)
      return;
    if (!getSession().handedness || getStatus().awaitingStart) {
      onStart?.();
      return;
    }
    updateVRPose(0);
    if (!rig.canFire) return;
    scene.updateMatrixWorld(true);
    aimFromMuzzle();
    shoot();
  }

  function aimFromMuzzle() {
    weapon.muzzle.getWorldPosition(raycaster.ray.origin);
    weapon.muzzle.getWorldQuaternion(quaternion);
    raycaster.ray.direction.copy(localForward).applyQuaternion(quaternion).normalize();
  }

  function triggerDesktop() {
    updateDesktopPose();
    aimFromMuzzle();
    shoot();
  }

  function resetCalibration() {
    calibrated = false;
    aimCorrection.identity();
    stockOffset.identity();
    gesture.reset();
    viewPose.reset();
    adaptiveAim.resetMotion();
  }

  function resetTracking() {
    if (getStatus().breakOpen || getStatus().reloadMode === "gesture") onCancelReload?.();
    resetCalibration();
    adaptiveAim.resetMotion();
    weapon.hinge.rotation.x = 0;
    weapon.model.position.z = 0;
  }
  function syncHandedness() {
    const selected = getSession().handedness || (desktop() ? DESKTOP.defaultHand : null);
    if (selected === modelHandedness) return;
    modelHandedness = selected;
    resetCalibration();
    if (virtualHands) {
      weapon.model.remove(virtualHands.stock);
      weapon.hinge.remove(virtualHands.support);
      virtualHands = null;
    }
    if (selected) {
      virtualHands = createVirtualHands(selected);
      weapon.model.add(virtualHands.stock);
      weapon.hinge.add(virtualHands.support);
    }
    weapon.model.position.z = 0;
    weapon.hinge.rotation.x = 0;
    adaptiveAim.resetMotion();
  }

  function updateDesktopPose() {
    syncHandedness();
    camera.updateWorldMatrix(true, false);
    const anchor = camera.localToWorld(
      new THREE.Vector3(
        GUN_VIEW.shoulder.x * (modelHandedness === "left" ? -1 : 1),
        GUN_VIEW.shoulder.y,
        GUN_VIEW.shoulder.z,
      ),
    );
    raycaster.setFromCamera(controls.pointer, camera);
    const target = raycaster.ray.at(DESKTOP.aimDistance, new THREE.Vector3());
    weapon.pivot.quaternion.copy(
      calibrateAim(camera, anchor, new THREE.Quaternion(), muzzleFromStock, target),
    );
    weapon.pivot.position
      .copy(anchor)
      .sub(stockAnchor.clone().applyQuaternion(weapon.pivot.quaternion));
    weapon.pivot.visible = true;
    weapon.inputSource = null;
    rig = {
      valid: true,
      canFire: !getSession().handSelectionVisible && !getSession().helpVisible,
      opening: 0,
    };
    if (virtualHands) virtualHands.stock.visible = virtualHands.support.visible = true;
    weapon.laser.visible = weapon.spreadRing.visible = rig.canFire;
    weapon.hinge.rotation.x = 0;
    weapon.pivot.updateWorldMatrix(true, true);
  }

  function updateVRPose(delta) {
    controls.updateSimulation(delta);
    if (weapon.pivot.parent !== scene) scene.add(weapon.pivot);
    syncHandedness();
    if (!modelHandedness || getSession().handSelectionVisible) {
      weapon.pivot.visible = false;
      rig = { valid: false, canFire: false, opening: 0 };
      return;
    }
    const { stock, front } = controls.getHandPair();
    const tracked = Boolean(stock && front && stock.grip.visible && front.grip.visible);
    if (!stock || !stock.grip.visible || !stock.held) {
      weapon.pivot.visible = false;
      rig = gesture.update(
        {
          stock: { x: 0, y: 0, z: 0 },
          front: { x: 0, y: 0, z: 0 },
          forward: { x: 0, y: 0, z: -1 },
          up: { x: 0, y: 1, z: 0 },
          held: Boolean(stock?.held && front?.held),
          tracked: false,
        },
        delta,
      );
      return;
    }
    stock.grip.updateWorldMatrix(true, false);
    stock.grip.getWorldPosition(stockPosition);
    stock.grip.getWorldQuaternion(stockRotation);
    stockForward.copy(localForward).applyQuaternion(stockRotation);
    stockUp.set(0, 1, 0).applyQuaternion(stockRotation);
    if (front) {
      front.grip.updateWorldMatrix(true, false);
      front.grip.getWorldPosition(frontPosition);
    } else frontPosition.copy(stockPosition);
    gestureFrontPosition.copy(frontPosition);
    // Recolocar el apoyo al apuntar no debe abrir la escopeta.
    if (front?.aimOffset) gestureFrontPosition.sub(front.aimOffset);
    rig = gesture.update(
      {
        stock: stockPosition,
        front: gestureFrontPosition,
        forward: stockForward,
        up: stockUp,
        held: Boolean(stock.held && front?.held),
        tracked,
      },
      delta,
    );
    if (rig.opened) onOpenReload();
    if (rig.closed) onCloseReload();
    let viewAnchor;
    if (rig.valid) {
      aimMatrix.lookAt(stockPosition, frontPosition, stockUp);
      aimRotation.setFromRotationMatrix(aimMatrix);
      if (!calibrated) {
        viewAnchor = viewPose.calibrate(camera, stockPosition, stockRotation, modelHandedness);
        aimCorrection.copy(calibrateAim(camera, viewAnchor, aimRotation, muzzleFromStock));
        calibrated = true;
        weapon.model.position.z = 0;
      } else viewAnchor = viewPose.update(camera, stockPosition, stockRotation);
      aimRotation.multiply(aimCorrection);
      // La mano delantera mueve los cañones; la culata no cae con ellos.
      const bend = Math.max(0, rig.opening - TWO_HAND.bendDeadZone);
      bendRotation.setFromAxisAngle(new THREE.Vector3(1, 0, 0), bend);
      weapon.pivot.quaternion.copy(aimRotation).multiply(bendRotation);
      weapon.hinge.rotation.x = -bend;
      if (!gesture.open && rig.opening < TWO_HAND.calibrationAngle) {
        stockOffset.copy(stockRotation).invert().multiply(weapon.pivot.quaternion);
      }
    } else {
      if (!calibrated) {
        weapon.pivot.visible = false;
        return;
      }
      viewAnchor = viewPose.update(camera, stockPosition, stockRotation);
      weapon.pivot.quaternion.copy(stockRotation).multiply(stockOffset);
    }
    weapon.pivot.visible = true;
    weapon.pivot.position
      .copy(viewAnchor)
      .sub(stockAnchor.clone().applyQuaternion(weapon.pivot.quaternion));
    if (virtualHands) {
      virtualHands.stock.visible = Boolean(stock.held && stock.grip.visible);
      virtualHands.support.visible = Boolean(front?.held && front.grip.visible);
    }
    weapon.inputSource = stock.inputSource;
    weapon.laser.visible = weapon.spreadRing.visible = rig.canFire;
    weapon.pivot.updateWorldMatrix(true, true);
  }

  const effects = createShotEffects(scene, createPelletDirections(localForward).length);

  function targetsForRaycast() {
    const targets = getTargets().filter((target) => target.visible);
    for (const target of targets) target.updateWorldMatrix(true, true);
    return targets;
  }

  function shoot() {
    if (!active() || getSession().helpVisible) return;
    // Una descarga consume un cartucho, aunque se lancen muchos perdigones.
    if (!requestShot({ inVR: renderer.xr.isPresenting })) return;
    const targets = targetsForRaycast();
    const targetSet = new Set(targets);
    const centralDirection = raycaster.ray.direction.clone();
    const directions = createPelletDirections(centralDirection, adaptiveAim.scale);
    const start = weapon.muzzle.getWorldPosition(new THREE.Vector3());
    const hits = new Map();
    const ends = [];
    directions.forEach((pellet) => {
      raycaster.ray.direction.copy(pellet);
      const intersection = raycaster.intersectObjects(targets, true)[0];
      const end = intersection
        ? intersection.point
        : raycaster.ray.at(SHOTGUN.traceDistance, new THREE.Vector3());
      ends.push(end);
      if (intersection) {
        let target = intersection.object;
        while (target && !targetSet.has(target)) target = target.parent;
        if (target) hits.set(target, intersection);
      }
    });
    raycaster.ray.direction.copy(centralDirection);
    effects.fire(
      start,
      ends,
      [...hits.keys()].map((target) => target.position),
    );
    weapon.flashTime = SHOTGUN.flashSeconds;
    weapon.flash.visible = true;
    weapon.model.position.z = SHOTGUN.recoilDistance;
    for (const [target, intersection] of hits) {
      onHit(target, intersection);
    }
    adaptiveAim.recordShot(hits.size);
    onShot(hits.size, {
      plates: [...hits.keys()].filter((target) => target.userData.kind !== "ufo").length,
      ufos: [...hits.keys()].filter((target) => target.userData.kind === "ufo").length,
    });
    const actuator = weapon.inputSource?.gamepad?.hapticActuators?.[0];
    if (actuator?.pulse) {
      try {
        actuator
          .pulse(hits.size ? SHOTGUN.hapticHit : SHOTGUN.hapticMiss, SHOTGUN.hapticMs)
          ?.catch?.(() => {});
      } catch {
        /* La vibración es opcional. */
      }
    }
  }

  renderer.xr.addEventListener("sessionend", () => {
    if (getStatus().breakOpen || getStatus().reloadMode === "gesture") onCancelReload();
    resetCalibration();
    rig = { valid: false, canFire: false, opening: 0 };
    weapon.hinge.rotation.x = 0;
    weapon.pivot.visible = false;
    weapon.laser.visible = weapon.spreadRing.visible = false;
    panels.hide();
    adaptiveAim.resetMotion();
  });

  function updateAim(status, delta) {
    if (
      status.phase === "playing" &&
      !status.breakOpen &&
      !status.reloadRemaining &&
      !getSession().helpVisible
    ) {
      if (rig.canFire) {
        weapon.pivot.updateWorldMatrix(true, true);
        weapon.muzzle.getWorldQuaternion(quaternion);
        adaptiveAim.update(localForward.clone().applyQuaternion(quaternion), delta);
      }
    } else adaptiveAim.resetMotion();
  }

  function updateReticle() {
    const spreadAngle = THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees * adaptiveAim.scale);
    weapon.spreadRing.scale.setScalar(
      Math.tan(spreadAngle) / Math.tan(THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees)),
    );
    const ringDistance = desktop() ? DESKTOP.aimDistance : SHOTGUN.ringDistance;
    weapon.spreadRing.position.z = -ringDistance;
    weapon.spreadRing.scale.multiplyScalar(ringDistance / SHOTGUN.ringDistance);
    if (weapon.pivot.visible && rig.canFire) {
      weapon.pivot.updateWorldMatrix(true, true);
      aimFromMuzzle();
      const intersection = raycaster.intersectObjects(targetsForRaycast(), true)[0];
      weapon.laser.scale.z = intersection ? intersection.distance : SHOTGUN.laserDistance;
      weapon.laser.material.color.setHex(intersection ? VISUAL.hit : VISUAL.laser);
      weapon.reticle.setHit(Boolean(intersection));
    }
  }

  return {
    isReady() {
      if (desktop()) {
        updateDesktopPose();
        return Boolean(getSession().handedness) && !getSession().handSelectionVisible;
      }
      if (
        !renderer.xr.isPresenting ||
        getSession().handSelectionVisible ||
        !getSession().handedness
      )
        return false;
      updateVRPose(0);
      return calibrated && rig.canFire;
    },
    beginTanda() {
      adaptiveAim.beginTanda();
    },
    resetMotion() {
      adaptiveAim.resetMotion();
    },
    resetPose() {
      resetCalibration();
      controls.resetPose();
    },
    setKeyboardSimulation: controls.setKeyboardSimulation,
    get keyboardSimulationEnabled() {
      return controls.keyboardEnabled;
    },
    update(delta) {
      const inVR = renderer.xr.isPresenting;
      const status = getStatus();
      if (inVR !== lastInVR) {
        adaptiveAim.resetMotion();
        lastInVR = inVR;
      }
      const viewCamera = inVR ? renderer.xr.getCamera?.(camera) || camera : camera;
      controls.updateSelection(viewCamera);
      if (inVR) {
        updateVRPose(delta);
      } else if (desktop()) {
        updateDesktopPose();
      } else {
        controls.hideSimulation();
        panels.hide();
        weapon.pivot.visible = false;
        weapon.laser.visible = weapon.spreadRing.visible = false;
        adaptiveAim.resetMotion();
        return;
      }
      panels.update(status, getSession(), {
        inVR,
        rig,
        pair: controls.getHandPair(),
        viewCamera,
        keyboardEnabled: controls.keyboardEnabled,
        bonusActive: getBonusActive(),
      });
      weapon.update(status, delta);
      updateAim(status, delta);
      updateReticle();
      effects.update(delta);
    },
  };
}
