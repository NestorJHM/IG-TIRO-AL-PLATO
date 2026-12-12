import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { RETICLE as C } from "./config.js";

export function createReticle(radius) {
  const group = new THREE.Group();
  group.name = "shotgun-reticle";
  const material = (color, opacity) =>
    new THREE.MeshBasicMaterial({
      color,
      opacity,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
      toneMapped: false,
      side: THREE.DoubleSide,
    });
  const shadow = material(C.shadowColor, C.shadowOpacity),
    bright = material(C.color, C.opacity),
    center = material(C.centerColor, C.opacity);
  const add = (geometry, mat, order) => {
    const mesh = new THREE.Mesh(geometry, mat);
    mesh.renderOrder = C.renderOrder + order;
    group.add(mesh);
    return mesh;
  };
  add(
    new THREE.RingGeometry(
      radius * (1 - C.thickness - C.outline),
      radius * (1 + C.outline),
      C.segments,
    ),
    shadow,
    0,
  );
  add(new THREE.RingGeometry(radius * (1 - C.thickness), radius, C.segments), bright, 1);
  add(new THREE.CircleGeometry(radius * (C.dotRadius + C.outline), C.segments), shadow, 0);
  add(new THREE.CircleGeometry(radius * C.dotRadius, C.segments), center, 2);
  for (const angle of [0, Math.PI / 2, Math.PI, Math.PI * 1.5]) {
    const length = radius * (C.crossEnd - C.crossStart),
      middle = (radius * (C.crossEnd + C.crossStart)) / 2;
    for (const [mat, extra, order] of [
      [shadow, C.outline, 0],
      [center, 0, 2],
    ]) {
      const arm = add(
        new THREE.PlaneGeometry(length + radius * extra, radius * (C.crossThickness + extra)),
        mat,
        order,
      );
      arm.position.set(Math.cos(angle) * middle, Math.sin(angle) * middle, 0);
      arm.rotation.z = angle;
    }
  }
  return {
    group,
    setHit(hit) {
      bright.color.setHex(hit ? C.hitColor : C.color);
    },
  };
}
