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

test("la recarga usa el eje Y del mundo aunque el mando esté girado", () => {
  for (const axis of ["x", "y", "z"]) {
    const gesture = new TwoHandGesture();
    const p = pose();
    p.up = { x: 1, y: 0, z: 0 };
    gesture.update(p, 0.1);
    p.front[axis] -= 0.26;
    const state = gesture.update(p, 0.15);
    assert.equal(state.opened, axis === "y", `Solo bajar en Y abre, no ${axis}`);
  }
});

test("girar el mando sin trasladarlo no inicia una recarga", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.1);
  p.up = { x: 0, y: Math.cos(1.2), z: Math.sin(1.2) };
  const state = gesture.update(p, 0.2);
  assert.equal(state.opened, false);
  assert.equal(state.canFire, true);
});

test("mover solo en Z con el apoyo elevado no se interpreta como una bajada", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  p.front.y += 0.3;
  p.front.z = -0.2;
  gesture.update(p, 0.1);
  p.front.z = -0.7;
  assert.equal(gesture.update(p, 0.2).opened, false);
});

test("mover solo la culata no abre ni cierra el arma", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.1);
  p.stock.y += 0.26;
  assert.equal(gesture.update(p, 0.2).opened, false);
  p.stock.y = 1.3;
  gesture.update(p, 0.1);
  p.front.y -= 0.26;
  assert.equal(gesture.update(p, 0.2).opened, true);
  p.stock.y -= 0.26;
  assert.equal(gesture.update(p, 0.2).closed, false);
  p.stock.y = 1.3;
  assert.equal(gesture.update(p, 0.2).closed, false);
  p.front.y = 1.3;
  assert.equal(gesture.update(p, 0.2).closed, true);
});

test("trasladar ambos mandos en Y no recarga y permite después bajar solo el apoyo", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.1);
  p.stock.y -= 0.5;
  p.front.y -= 0.5;
  assert.equal(gesture.update(p, 0.2).opened, false);
  p.front.y -= 0.26;
  assert.equal(gesture.update(p, 0.2).opened, true);
});

test("una bajada de diez centímetros abre con un pequeño temblor lateral", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.02);
  p.front.y -= 0.1;
  p.front.x += 0.05;
  assert.equal(gesture.update(p, 0.13).opened, true);
  p.front.y = 1.3;
  assert.equal(gesture.update(p, 0.13).closed, true);
});

test("un movimiento lateral de cinco centímetros no abre sin bajada en Y", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.02);
  p.front.x += 0.05;
  assert.equal(gesture.update(p, 0.2).opened, false);
});

test("apuntar gradualmente hacia abajo con los dos mandos no activa el umbral reducido", () => {
  const gesture = new TwoHandGesture();
  const p = pose();
  gesture.update(p, 0.02);
  for (let step = 1; step <= 20; step++) {
    const angle = step * 0.04;
    p.forward = { x: 0, y: -Math.sin(angle), z: -Math.cos(angle) };
    p.front.y = p.stock.y + p.forward.y * 0.4;
    p.front.z = p.stock.z + p.forward.z * 0.4;
    assert.equal(gesture.update(p, 0.15).opened, false);
  }
});
