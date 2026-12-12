import test from "node:test";
import assert from "node:assert/strict";
import { VRSessionGate } from "../src/vr-session.js";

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

test("se conserva la mano al pausar y se elige de nuevo para otro jugador", () => {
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
  assert.equal(session.handedness, null);
  assert.equal(session.choosingHand, true);
  session.chooseHand("left");
  session.requestStart(true);
  assert.equal(session.handedness, "left", "No vuelve a borrar una elección pendiente");
});

test("escritorio y VR comparten la partida y la ayuda pausa ambos modos", () => {
  const session = new VRSessionGate();
  session.enter("desktop");
  assert.equal(session.mode, "desktop");
  assert.equal(session.running, true);
  session.requestStart();
  session.chooseHand("left");
  session.completeStart();
  session.setHelp(true);
  assert.equal(session.running, false);
  session.exit();
  assert.equal(session.mode, null);
  assert.equal(session.running, false);
  session.enter("vr");
  assert.equal(session.mode, "vr");
  assert.equal(session.running, true);
  assert.equal(session.handedness, "left");
  session.exit();
  session.enter("invalid");
  assert.equal(session.active, false);
});
