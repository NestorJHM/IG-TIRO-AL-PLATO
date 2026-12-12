import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { CLAY_MODEL as CLAY, GUN_MODEL as GUN } from "./config.js";

let plateTemplate;
export function createPlate(diameter = CLAY.diameter) {
  if (!plateTemplate) {
    plateTemplate = new THREE.Group();
    const clay = new THREE.MeshPhongMaterial({
      color: CLAY.bodyColor,
      shininess: CLAY.shininess,
    });
    const rim = new THREE.MeshPhongMaterial({
      color: CLAY.rimColor,
      shininess: CLAY.rimShininess,
    });
    // Perfil cerrado: base ancha, hombro escalonado y centro hundido como la foto.
    plateTemplate.add(
      new THREE.Mesh(
        new THREE.LatheGeometry(
          CLAY.profile.map(([r, y]) => new THREE.Vector2(r, y)),
          CLAY.segments,
        ),
        clay,
      ),
    );
    for (const [radius, y] of CLAY.rings) {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(radius, CLAY.ringRadius, 6, CLAY.segments),
        rim,
      );
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      plateTemplate.add(ring);
    }
    const ribGeometry = new THREE.CylinderGeometry(CLAY.ribRadius, CLAY.ribRadius, 1, 5);
    for (let i = 0; i < CLAY.ribCount; i++) {
      const angle = (i / CLAY.ribCount) * Math.PI * 2;
      const start = new THREE.Vector3(
        Math.cos(angle) * CLAY.ribStart.radius,
        CLAY.ribStart.y,
        Math.sin(angle) * CLAY.ribStart.radius,
      );
      const end = new THREE.Vector3(
        Math.cos(angle) * CLAY.ribEnd.radius,
        CLAY.ribEnd.y,
        Math.sin(angle) * CLAY.ribEnd.radius,
      );
      const direction = end.clone().sub(start);
      const rib = new THREE.Mesh(ribGeometry, rim);
      rib.position.copy(start).add(end).multiplyScalar(0.5);
      rib.scale.y = direction.length();
      rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.normalize());
      plateTemplate.add(rib);
    }
  }
  const plate = plateTemplate.clone(true);
  plate.scale.setScalar(diameter / CLAY.diameter);
  return plate;
}

export function createShotgun() {
  const model = new THREE.Group();
  model.name = "shotgun";
  const steel = new THREE.MeshPhongMaterial(GUN.materials.steel);
  const wood = new THREE.MeshPhongMaterial(GUN.materials.wood);
  const brass = new THREE.MeshPhongMaterial(GUN.materials.brass);
  const barrelSteel = new THREE.MeshPhongMaterial(GUN.barrelMaterial);
  const materials = { steel, wood, brass };
  const addBox = (size, position, material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material);
    mesh.position.set(...position);
    model.add(mesh);
    return mesh;
  };
  for (const part of GUN.boxes)
    addBox(part.size, part.position, materials[part.material]).rotation.x = part.tilt;
  const triggerGuard = new THREE.Mesh(
    new THREE.TorusGeometry(GUN.triggerRadius, GUN.triggerTube, 6, 16),
    steel,
  );
  triggerGuard.rotation.y = Math.PI / 2;
  triggerGuard.position.set(...GUN.triggerPosition);
  model.add(triggerGuard);

  // Dos cañones paralelos que basculan al recargar.
  const hinge = new THREE.Group();
  hinge.position.set(...GUN.hingePosition);
  model.add(hinge);
  for (const x of GUN.barrelOffsets) {
    const barrel = new THREE.Mesh(
      new THREE.CylinderGeometry(GUN.barrelRadius, GUN.barrelRadius, GUN.barrelLength, 16),
      barrelSteel,
    );
    barrel.name = "shotgun-barrel";
    barrel.rotation.x = Math.PI / 2;
    barrel.position.set(x, GUN.barrelY, GUN.barrelZ);
    hinge.add(barrel);
  }
  const foreend = new THREE.Mesh(new THREE.BoxGeometry(...GUN.foreendSize), wood);
  foreend.position.set(...GUN.foreendPosition);
  hinge.add(foreend);
  const sight = new THREE.Mesh(new THREE.SphereGeometry(GUN.sightRadius, 8, 6), brass);
  sight.position.set(...GUN.sightPosition);
  hinge.add(sight);
  const muzzle = new THREE.Object3D();
  muzzle.position.set(...GUN.muzzlePosition);
  hinge.add(muzzle);
  return { model, hinge, muzzle };
}
