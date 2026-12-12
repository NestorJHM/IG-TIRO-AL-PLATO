import test from "node:test";
import assert from "node:assert/strict";
import { TwoHandGesture } from "../src/two-hand.js";

const pose = () => ({
  stock: { x: 0, y: 1.3, z: 0 },
  front: { x: 0, y: 1.3, z: -0.4 },
  forward: { x: 0, y: 0, z: -1 },
  up: { x: 0, y: 1, z: 0 },
  held: true,
  tracked: true,
});

test("hacen falta las dos manos sujetas y con seguimiento", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  assert.equal(gesture.update({ ...p, held: false }, 0.2).canFire, false);
  assert.equal(gesture.update({ ...p, tracked: false }, 0.2).canFire, false);
  assert.equal(gesture.update(p, 0.2).canFire, true);
  assert.equal(gesture.update({ ...p, front: p.stock }, 0.2).canFire, false);
});

test("bajar solo el guardamanos abre; devolverlo cierra; los eventos no se repiten", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.02);
  p.front.y -= 0.26;
  assert.equal(gesture.update(p, 0.05).opened, false);
  assert.equal(gesture.update(p, 0.08).opened, true);
  assert.equal(gesture.update(p, 0.5).opened, false);
  assert.equal(gesture.update(p, 0.5).canFire, false);
  p.front.y = 1.3;
  assert.equal(gesture.update(p, 0.06).closed, false);
  assert.equal(gesture.update(p, 0.07).closed, true);
  assert.equal(gesture.update(p, 0.1).closed, false);
  assert.equal(gesture.update(p, 0.1).canFire, true);
});

test("apuntar inclinando y trasladando ambas manos no abre la escopeta", () => {
  const gesture = new TwoHandGesture();
  gesture.update(pose(), 0.1);
  const angle = 0.8;
  const forward = { x: 0, y: -Math.sin(angle), z: -Math.cos(angle) };
  const p = {
    stock: { x: 3, y: 2, z: 5 },
    front: { x: 3, y: 2 + forward.y * 0.4, z: 5 + forward.z * 0.4 },
    forward,
    up: { x: 0, y: Math.cos(angle), z: -Math.sin(angle) },
    held: true,
    tracked: true,
  };
  const state = gesture.update(p, 1);
  assert.equal(state.opened, false);
  assert.equal(state.canFire, true);
});

test("el temblor breve no inicia una recarga y perder una mano no cierra un arma abierta", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.1);
  p.front.y -= 0.3;
  assert.equal(gesture.update(p, 0.03).opened, false);
  p.front.y = 1.3;
  assert.equal(gesture.update(p, 0.1).opened, false);
  p.front.y -= 0.3;
  assert.equal(gesture.update(p, 0.15).opened, true);
  assert.equal(gesture.update({ ...p, held: false }, 2).closed, false);
  assert.equal(gesture.open, true);
  assert.equal(gesture.update(p, 0.2).closed, false);
  p.front.y = 1.3;
  assert.equal(gesture.update(p, 0.15).closed, true);
});

test("recuperar el seguimiento conserva la referencia mientras se mantienen los agarres", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.1);
  gesture.update({ ...p, tracked: false }, 0.1);
  p.front.y -= 0.3;
  assert.equal(gesture.update(p, 0.15).opened, true);
});
