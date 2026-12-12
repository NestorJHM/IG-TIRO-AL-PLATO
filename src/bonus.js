import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { UFO } from "./config.js";
import { UfoFlight } from "./ufo-flight.js";

export function createBonus(scene) {
  const flight = new UfoFlight();
  const mesh = new THREE.Group();
  mesh.name = "bonus-ufo";
  mesh.userData.kind = "ufo";
  mesh.visible = false;
  const hull = new THREE.Mesh(
    new THREE.SphereGeometry(UFO.radius, 24, 12),
    new THREE.MeshPhongMaterial({ color: UFO.bodyColor, shininess: 80 }),
  );
  hull.scale.y = UFO.height / UFO.radius;
  mesh.add(hull);
  const dome = new THREE.Mesh(
    new THREE.SphereGeometry(UFO.domeRadius, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2),
    new THREE.MeshPhongMaterial({
      color: UFO.domeColor,
      emissive: UFO.domeColor,
      emissiveIntensity: UFO.domeEmission,
      shininess: 90,
    }),
  );
  dome.scale.y = UFO.domeHeight / UFO.domeRadius;
  dome.position.y = UFO.height;
  mesh.add(dome);
  const lights = new THREE.Group();
  const lightGeometry = new THREE.SphereGeometry(UFO.lightRadius, 8, 6);
  const lightMaterial = new THREE.MeshBasicMaterial({ color: UFO.lightColor });
  for (let i = 0; i < UFO.lightCount; i++) {
    const angle = (i / UFO.lightCount) * Math.PI * 2;
    const light = new THREE.Mesh(lightGeometry, lightMaterial);
    light.position.set(Math.cos(angle) * UFO.radius, 0, Math.sin(angle) * UFO.radius);
    lights.add(light);
  }
  mesh.add(lights);
  scene.add(mesh);
  return {
    mesh,
    get active() {
      return flight.active;
    },
    reset() {
      flight.reset();
      mesh.visible = false;
    },
    hit() {
      const hit = flight.hit();
      if (hit) mesh.visible = false;
      return hit;
    },
    update(delta, enabled, canSpawn = enabled) {
      if (!enabled) {
        if (flight.active) this.reset();
        return;
      }
      flight.update(delta, canSpawn);
      mesh.visible = flight.active;
      if (!flight.active) return;
      mesh.position.set(
        flight.x,
        flight.y + Math.sin(flight.elapsed * UFO.bobFrequency) * UFO.bobAmplitude,
        flight.z,
      );
      lights.rotation.y = flight.elapsed * UFO.spinSpeed;
    },
  };
}
