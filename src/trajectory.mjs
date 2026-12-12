// Unidades: metros, segundos y radianes en las funciones de cálculo.
import { ARCADE, FLIGHT } from "./config.mjs";

export function sampleLaunch(settings = ARCADE.rounds[0], random = Math.random) {
  const degrees = settings.minAngleDegrees + random() *
    (settings.maxAngleDegrees - settings.minAngleDegrees);
  const speed = settings.minSpeed + random() *
    (settings.maxSpeed - settings.minSpeed);
  return { angle: degrees * Math.PI / 180, speed };
}

export function getFlightPosition(origin, speed, angle, elapsed) {
  return {
    // Cruza de derecha a izquierda a una profundidad constante.
    x: origin.x - speed * Math.cos(angle) * elapsed,
    y: origin.y + speed * Math.sin(angle) * elapsed -
      0.5 * FLIGHT.gravity * elapsed * elapsed,
    z: origin.z,
  };
}

// Raíz positiva de height + vy*t - ½g*t² = 0.
export function getFlightDuration(height, speed, angle) {
  const verticalSpeed = speed * Math.sin(angle);
  return (verticalSpeed + Math.sqrt(verticalSpeed ** 2 +
    2 * FLIGHT.gravity * height)) / FLIGHT.gravity;
}
