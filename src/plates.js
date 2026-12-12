import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { FLIGHT, LAKE, LAUNCHER_POSITION, MACHINE } from "./config.js";
import { sampleLaunch, getFlightDuration, getFlightPosition } from "./trajectory.js";
import { createPlate } from "./models.js";

export function createPlateField({ scene, onMiss, onSplash }) {
  const flights = [];
  const pendingLaunches = [];
  const launcherPivot = createLauncher(scene);

  function schedule(count, difficulty, diameter) {
    for (let i = 0; i < count; i++) {
      const launch = sampleLaunch(difficulty);
      // Cada plato ocupa una parte distinta del abanico de lanzamiento.
      launch.angle = THREE.MathUtils.degToRad(
        difficulty.minAngleDegrees +
          ((i + Math.random()) / count) * (difficulty.maxAngleDegrees - difficulty.minAngleDegrees),
      );
      pendingLaunches.push({ ...launch, diameter, delay: i * FLIGHT.staggerSeconds });
    }
  }

  function hit(target) {
    const index = flights.findIndex((flight) => flight.mesh === target);
    if (index < 0) return false;
    target.visible = false;
    scene.remove(target);
    flights.splice(index, 1);
    return true;
  }

  function update(delta) {
    for (let i = pendingLaunches.length - 1; i >= 0; i--) {
      pendingLaunches[i].delay -= delta;
      if (pendingLaunches[i].delay <= 0) {
        launchPlate(pendingLaunches[i]);
        pendingLaunches.splice(i, 1);
      }
    }
    for (let i = flights.length - 1; i >= 0; i--) {
      const flight = flights[i];
      flight.elapsed += delta;
      if (flight.elapsed >= flight.duration) {
        onSplash(getFlightPosition(flight.origin, flight.speed, flight.angle, flight.duration));
        flight.mesh.visible = false;
        scene.remove(flight.mesh);
        flights.splice(i, 1);
        onMiss();
        continue;
      }
      flight.mesh.position.copy(
        getFlightPosition(flight.origin, flight.speed, flight.angle, flight.elapsed),
      );
      flight.mesh.rotation.y = flight.elapsed * FLIGHT.plateSpin;
    }
  }
  function launchPlate({ angle, speed, diameter }) {
    launcherPivot.rotation.x = angle - Math.PI / 2;
    launcherPivot.updateWorldMatrix(true, false);
    const origin = launcherPivot.localToWorld(new THREE.Vector3(0, FLIGHT.muzzleOffset, 0));
    const mesh = createPlate(diameter);
    mesh.userData.kind = "plate";
    mesh.position.copy(origin);
    mesh.rotation.x = FLIGHT.plateTilt;
    scene.add(mesh);
    flights.push({
      mesh,
      origin,
      angle,
      speed,
      elapsed: 0,
      duration: getFlightDuration(origin.y - LAKE.waterY, speed, angle),
    });
  }

  return {
    schedule,
    hit,
    update,
    get targets() {
      return flights.map((flight) => flight.mesh);
    },
  };
}

function createLauncher(scene) {
  const machine = new THREE.Group();
  machine.position.copy(LAUNCHER_POSITION);
  machine.rotation.y = MACHINE.yaw;
  scene.add(machine);
  const metal = new THREE.MeshPhongMaterial({ color: MACHINE.metal });
  const body = new THREE.Mesh(new THREE.BoxGeometry(...MACHINE.bodySize), metal);
  body.position.y = MACHINE.bodyY;
  machine.add(body);
  for (const x of [-MACHINE.footX, MACHINE.footX]) {
    const foot = new THREE.Mesh(new THREE.BoxGeometry(...MACHINE.footSize), metal);
    foot.position.set(x, MACHINE.footY, 0);
    machine.add(foot);
  }
  const pivot = new THREE.Group();
  pivot.position.y = MACHINE.pivotY;
  machine.add(pivot);
  const barrel = new THREE.Mesh(
    new THREE.CylinderGeometry(...MACHINE.barrelRadii, MACHINE.barrelLength, 24),
    new THREE.MeshPhongMaterial({ color: MACHINE.barrel }),
  );
  barrel.position.y = MACHINE.barrelY;
  pivot.add(barrel);
  const opening = new THREE.Mesh(
    new THREE.CircleGeometry(MACHINE.openingRadius, 24),
    new THREE.MeshPhongMaterial({ color: MACHINE.opening }),
  );
  opening.rotation.x = -Math.PI / 2;
  opening.position.y = MACHINE.openingY;
  pivot.add(opening);
  pivot.rotation.x = THREE.MathUtils.degToRad(FLIGHT.restAngleDegrees) - Math.PI / 2;
  return pivot;
}
