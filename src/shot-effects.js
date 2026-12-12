import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { FLIGHT, SHOTGUN, VISUAL } from "./config.js";

export function createShotEffects(scene, pelletCount) {
  const traceGeometry = new THREE.BufferGeometry();
  traceGeometry.setAttribute(
    "position",
    new THREE.Float32BufferAttribute(new Float32Array(pelletCount * 6), 3),
  );
  const trace = new THREE.LineSegments(
    traceGeometry,
    new THREE.LineBasicMaterial({
      color: VISUAL.tracer,
      transparent: true,
      opacity: 1,
      depthWrite: false,
    }),
  );
  trace.frustumCulled = false;
  trace.visible = false;
  scene.add(trace);
  let traceTime = 0;
  const pieces = new THREE.InstancedMesh(
    new THREE.TetrahedronGeometry(SHOTGUN.fragmentRadius, 0),
    new THREE.MeshPhongMaterial({ color: VISUAL.clay }),
    SHOTGUN.fragmentsPerTarget * SHOTGUN.maxBursts,
  );
  pieces.frustumCulled = false;
  pieces.visible = false;
  scene.add(pieces);
  let bursts = [];
  const dummy = new THREE.Object3D();

  function fire(start, ends, origins) {
    const positions = traceGeometry.attributes.position;
    ends.forEach((end, index) => {
      positions.setXYZ(index * 2, start.x, start.y, start.z);
      positions.setXYZ(index * 2 + 1, end.x, end.y, end.z);
    });
    positions.needsUpdate = true;
    trace.material.color.setHex(origins.length ? VISUAL.hit : VISUAL.tracer);
    trace.material.opacity = SHOTGUN.traceOpacity;
    trace.visible = true;
    traceTime = SHOTGUN.traceSeconds;
    for (const origin of origins) bursts.push({ origin: origin.clone(), age: 0 });
    bursts = bursts.slice(-SHOTGUN.maxBursts);
  }

  function update(delta) {
    if (trace.visible) {
      traceTime = Math.max(0, traceTime - delta);
      trace.material.opacity = (traceTime / SHOTGUN.traceSeconds) * SHOTGUN.traceOpacity;
      trace.visible = traceTime > 0;
    }
    bursts = bursts.filter((burst) => {
      burst.age += delta;
      return burst.age < SHOTGUN.fragmentLifetime;
    });
    pieces.visible = bursts.length > 0;
    pieces.count = bursts.length * SHOTGUN.fragmentsPerTarget;
    bursts.forEach((burst, j) => {
      for (let i = 0; i < SHOTGUN.fragmentsPerTarget; i++) {
        const angle = (i / SHOTGUN.fragmentsPerTarget) * Math.PI * 2;
        dummy.position.set(
          burst.origin.x + Math.cos(angle) * burst.age * SHOTGUN.fragmentSpeed,
          burst.origin.y +
            Math.sin(angle) * burst.age * SHOTGUN.fragmentSpeed -
            (FLIGHT.gravity / 2) * burst.age ** 2,
          burst.origin.z +
            Math.sin(i * SHOTGUN.fragmentSpin) * burst.age * SHOTGUN.fragmentDepthSpeed,
        );
        dummy.rotation.set(
          i + burst.age * SHOTGUN.fragmentSpin,
          i * 2,
          burst.age * SHOTGUN.fragmentSpin,
        );
        dummy.scale.setScalar(1 - burst.age / SHOTGUN.fragmentLifetime);
        dummy.updateMatrix();
        pieces.setMatrixAt(j * SHOTGUN.fragmentsPerTarget + i, dummy.matrix);
      }
    });
    if (pieces.visible) pieces.instanceMatrix.needsUpdate = true;
  }
  return { fire, update };
}
