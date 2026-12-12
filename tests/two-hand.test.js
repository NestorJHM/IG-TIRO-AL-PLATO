import test from "node:test";
import assert from "node:assert/strict";
import { TwoHandGesture } from "../src/two-hand.js";

const pose = () => ({
  stock: { x: 0, y: 1.3, z: 0 },
  front: { x: 0, y: 1.3, z: -0.4 },
  forward: { x: 0, y: 0, z: -1 },
  held: true,
  tracked: true,
});

test("hacen falta las dos manos sujetas y con seguimiento", () => {
  const rig = new TwoHandGesture();
  const p = pose();
  assert.equal(rig.update({ ...p, held: false }).canFire, false);
  assert.equal(rig.update({ ...p, tracked: false }).canFire, false);
  assert.equal(rig.update(p).canFire, true);
});

test("los mandos deben mantener su separación y el apoyo debe quedar delante", () => {
  const rig = new TwoHandGesture();
  const p = pose();
  for (const front of [p.stock, { x: 0, y: 1.3, z: -1 }, { x: 0, y: 1.3, z: 0.4 }]) {
    assert.equal(rig.update({ ...p, front }).canFire, false);
  }
});

test("bajar y subir el apoyo sirve para apuntar y nunca abre o cierra la escopeta", () => {
  const rig = new TwoHandGesture();
  const p = pose();
  for (const height of [1.3, 1.1, 1, 1.3, 1.5]) {
    p.front.y = height;
    const state = rig.update(p, 1.3);
    assert.equal(state.canFire, true);
    assert.equal(state.opened, false);
    assert.equal(state.closed, false);
    assert.equal(state.opening, 0);
  }
});

test("mover ambos mandos y recuperar el seguimiento tampoco provoca una recarga", () => {
  const rig = new TwoHandGesture();
  const p = pose();
  rig.update(p);
  rig.update({ ...p, tracked: false });
  p.stock.y -= 0.3;
  p.front.y -= 0.3;
  const state = rig.update(p);
  assert.equal(state.canFire, true);
  assert.equal(state.opened, false);
});
