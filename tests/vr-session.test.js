import test from "node:test";
import assert from "node:assert/strict";
import { VRSessionGate } from "../src/vr-session.js";

test("la guía pausa el juego y al continuar abre la selección de mano", () => {
  const session = new VRSessionGate();
  session.enter();
  session.showIntro();
  assert.equal(session.running, false);
  assert.equal(session.introVisible, true);
  assert.equal(session.handSelectionVisible, false);
  assert.equal(session.chooseHand("right"), false);
  session.setHelp(false);
  assert.equal(session.introVisible, false);
  assert.equal(session.helpVisible, false);
  assert.equal(session.handSelectionVisible, true);
  assert.equal(session.chooseHand("right"), true);
  session.completeStart();
  session.exit();
  session.enter();
  session.showIntro();
  assert.equal(session.introVisible, false, "La guía no se repite al volver a entrar");
  session.requestStart();
  assert.equal(session.handSelectionVisible, false);
  assert.equal(session.handedness, "right");
});

test("antes de entrar en VR no hay simulación activa", () => {
  const session = new VRSessionGate();
  assert.equal(session.active, false);
  assert.equal(session.running, false);
  session.setHelp(true);
  assert.equal(session.helpVisible, false);
});
test("entrar habilita la partida; las instrucciones la pausan dentro del visor", () => {
  const session = new VRSessionGate();
  session.enter();
  assert.equal(session.running, true);
  session.setHelp(true);
  assert.equal(session.active, true);
  assert.equal(session.running, false);
  session.setHelp(false);
  assert.equal(session.running, true);
});
test("salir congela el juego y volver a entrar limpia la pausa de instrucciones", () => {
  const session = new VRSessionGate();
  session.enter();
  session.setHelp(true);
  session.exit();
  assert.equal(session.active, false);
  assert.equal(session.running, false);
  assert.equal(session.helpVisible, false);
  session.enter();
  assert.equal(session.running, true);
  assert.equal(session.helpVisible, false);
});

test("el primer inicio pide mano y solo una elección válida permite preparar la tanda", () => {
  const session = new VRSessionGate();
  assert.equal(session.requestStart(), false);
  assert.equal(session.choosingHand, false);
  session.enter();
  assert.equal(session.requestStart(), false);
  assert.equal(session.choosingHand, true);
  assert.equal(session.chooseHand("other"), false);
  assert.equal(session.chooseHand("left"), true);
  assert.equal(session.handedness, "left");
  assert.equal(session.choosingHand, false);
  assert.equal(session.pendingStart, true);
  session.completeStart();
  assert.equal(session.pendingStart, false);
  assert.equal(session.requestStart(), true);
});

test("se conserva la mano al pausar y al comenzar otra partida", () => {
  const session = new VRSessionGate();
  session.enter();
  session.requestStart();
  session.chooseHand("right");
  session.completeStart();
  session.exit();
  assert.equal(session.chooseHand("left"), false);
  session.enter();
  assert.equal(session.handedness, "right");
  session.requestStart(true);
  assert.equal(session.handedness, "right");
  assert.equal(session.choosingHand, false);
  assert.equal(session.chooseHand("left"), false);
});
