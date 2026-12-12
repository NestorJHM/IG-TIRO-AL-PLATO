import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { SHOTGUN, VISUAL } from "./config.js";
import { createShotgun } from "./models.js";
import { createReticle } from "./reticle.js";

export function createWeapon(parent) {
  const pivot = new THREE.Group();
  pivot.name = "player-shotgun";
  const { model, hinge, muzzle } = createShotgun();
  pivot.add(model);
  parent.add(pivot);
  const flash = new THREE.Mesh(
    new THREE.IcosahedronGeometry(SHOTGUN.flashRadius, 0),
    new THREE.MeshBasicMaterial({ color: VISUAL.muzzle }),
  );
  flash.scale.z = SHOTGUN.flashStretch;
  flash.visible = false;
  muzzle.add(flash);
  const laser = new THREE.Line(
    new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]),
    new THREE.LineBasicMaterial({
      color: VISUAL.laser,
      transparent: true,
      opacity: SHOTGUN.laserOpacity,
    }),
  );
  laser.scale.z = SHOTGUN.laserDistance;
  muzzle.add(laser);
  const radius = SHOTGUN.ringDistance * Math.tan(THREE.MathUtils.degToRad(SHOTGUN.spreadDegrees));
  const reticle = createReticle(radius),
    spreadRing = reticle.group;
  spreadRing.position.z = -SHOTGUN.ringDistance;
  muzzle.add(spreadRing);
  const weapon = {
    pivot,
    model,
    hinge,
    muzzle,
    flash,
    laser,
    spreadRing,
    reticle,
    flashTime: 0,
    inputSource: null,
  };
  weapon.update = function update(status, delta) {
    const reloadProgress =
      status.reloadRemaining > 0 ? 1 - status.reloadRemaining / SHOTGUN.reloadSeconds : 0;
    {
      if (status.reloadMode === "timed")
        weapon.hinge.rotation.x = -Math.sin(reloadProgress * Math.PI) * SHOTGUN.breakAnimationAngle;
      weapon.flashTime = Math.max(0, weapon.flashTime - delta);
      weapon.flash.visible = weapon.flashTime > 0;
      weapon.model.position.z = Math.max(
        0,
        weapon.model.position.z - delta * SHOTGUN.recoilReturnSpeed,
      );
    }
  };
  return weapon;
}
