import test from "node:test";
import assert from "node:assert/strict";
import { AdaptiveAim } from "../src/aim.js";
import { UfoFlight } from "../src/ufo-flight.js";
import {
  AIM,
  ARCADE,
  DOCK,
  FLIGHT,
  LAKE,
  LAUNCHER_POSITION,
  MACHINE,
  PLAYER,
  PLAYER_POSITION,
  UFO,
} from "../src/config.js";
import { getFlightDuration, getFlightPosition, sampleLaunch } from "../src/trajectory.js";
import { isInsideLake } from "../src/world.js";

const sweep = (aim) => {
  for (let i = 0; i < 60; i++)
    aim.update({ x: Math.sin(i * 0.2), y: 0, z: -Math.cos(i * 0.2) }, 1 / 60);
};
test("mover bruscamente encoge la mira dentro de sus límites; apuntar quieto no la agranda", () => {
  const aim = new AdaptiveAim();
  sweep(aim);
  assert.ok(aim.scale < AIM.baseScale);
  assert.ok(aim.scale >= AIM.minScale);
  const previous = aim.scale;
  for (let i = 0; i < 100; i++) aim.update(aim.previous, 1 / 60);
  assert.ok(aim.scale <= previous);
});
test("acertar agranda la mira; fallar la congela hasta la siguiente tanda", () => {
  const aim = new AdaptiveAim();
  sweep(aim);
  const small = aim.scale;
  aim.recordShot(1);
  assert.ok(aim.scale > small);
  aim.recordShot(0);
  const frozen = aim.scale;
  sweep(aim);
  assert.equal(aim.scale, frozen);
  aim.beginTanda();
  assert.equal(aim.scale, AIM.baseScale);
  assert.equal(aim.frozen, false);
  aim.recordShot(100);
  assert.equal(aim.scale, AIM.maxScale);
});
test("el ovni espera un intervalo, cruza rápido hacia ambos lados y cada uno solo se acierta una vez", () => {
  for (const random of [() => 0, () => 1]) {
    const flight = new UfoFlight(UFO, random);
    flight.update(UFO.intervalMax + 1, false);
    assert.equal(flight.active, false);
    flight.update(UFO.intervalMax + 1, true);
    assert.equal(flight.active, true);
    const x = flight.x;
    flight.update(1, true);
    assert.equal(Math.sign(flight.x - x), flight.direction);
    assert.ok(Math.abs(flight.x - x) >= UFO.minSpeed);
    assert.equal(flight.hit(), true);
    assert.equal(flight.hit(), false);
    assert.equal(flight.active, false);
  }
});
test("un ovni no alcanzado sale del escenario y espera antes de repetir", () => {
  const flight = new UfoFlight(UFO, () => 0);
  flight.update(UFO.intervalMax, true);
  flight.update((UFO.maxX - UFO.minX) / UFO.minSpeed + 1, true);
  assert.equal(flight.active, false);
  assert.ok(flight.wait >= UFO.intervalMin);
});
test("la posición se calcula a un metro del extremo del pantalán", () => {
  const edge = DOCK.startZ - (DOCK.plankCount - 1) * DOCK.plankSpacing - DOCK.plankDepth / 2;
  assert.ok(Math.abs(PLAYER_POSITION.z - edge - PLAYER.edgeSetback) < 1e-10);
  assert.equal(PLAYER.edgeSetback, 1);
});
test("las cinco dificultades son progresivas y todas las caídas extremas terminan dentro del lago", () => {
  let previousSpeed = 0;
  for (const settings of ARCADE.rounds) {
    assert.ok(settings.minSpeed > previousSpeed);
    previousSpeed = settings.minSpeed;
    assert.ok(sampleLaunch(settings, () => 0).speed === settings.minSpeed);
    for (
      let degrees = settings.minAngleDegrees;
      degrees <= settings.maxAngleDegrees;
      degrees += 0.25
    ) {
      for (const speed of [settings.minSpeed, settings.maxSpeed]) {
        const angle = (degrees * Math.PI) / 180;
        const origin = {
          x: LAUNCHER_POSITION.x - FLIGHT.muzzleOffset * Math.cos(angle),
          y: LAUNCHER_POSITION.y + MACHINE.pivotY + FLIGHT.muzzleOffset * Math.sin(angle),
          z: LAUNCHER_POSITION.z,
        };
        const duration = getFlightDuration(origin.y - LAKE.waterY, speed, angle);
        const end = getFlightPosition(origin, speed, angle, duration);
        assert.ok(isInsideLake(end.x, end.z));
        assert.ok(Math.abs(end.y - LAKE.waterY) < 1e-9);
      }
    }
  }
});
