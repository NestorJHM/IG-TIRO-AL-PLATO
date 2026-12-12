import test from "node:test";
import assert from "node:assert/strict";
import { ClayGame } from "../src/game.js";
import { VRSessionGate } from "../src/vr-session.js";
import { getVRInstruction } from "../src/messages.js";

function setup() {
  const game = new ClayGame();
  const session = new VRSessionGate();
  session.enter();
  session.requestStart();
  session.chooseHand("right");
  const context = {
    rig: { valid: true, canFire: true },
    pair: {},
    keyboardEnabled: false,
    bonusActive: false,
  };
  return { game, session, context };
}

test("bajo los cartuchos no aparecen instrucciones de disparo, agarre, ovni ni final", () => {
  const { game, session, context } = setup();
  game.phase = "finished";
  context.bonusActive = true;
  game.ammo = 0;
  game.openAction();
  assert.equal(getVRInstruction(game, session, context), "");
  game.cancelAction();
  context.rig.valid = false;
  assert.equal(getVRInstruction(game, session, context), "");
  context.rig.valid = true;
  for (const phase of ["ready", "countdown", "playing", "between", "finished"]) {
    game.phase = phase;
    assert.equal(getVRInstruction(game, session, context), "");
  }
});

test("la recarga por gesto solo muestra RECARGANDO y el tiempo mientras carga", () => {
  const { game, session, context } = setup();
  game.ammo = 0;
  game.openAction();
  assert.equal(getVRInstruction(game, session, context), "RECARGANDO · 1.2 s");
  game.tick(game.weapon.reloadSeconds);
  assert.equal(getVRInstruction(game, session, context), "");
  assert.equal(game.ammo, 0);
});

test("preparar otra tanda distingue recarga, arma abierta y nuevo jugador", () => {
  const { game } = setup();
  game.phase = "between";
  game.ammo = 0;
  assert.equal(game.awaitingStart, true);
  assert.equal(game.newPlayer, false);
  assert.match(game.startBlockReason, /Carga los/);
  game.reload();
  assert.match(game.startBlockReason, /termine la recarga/);
  game.breakOpen = true;
  assert.match(game.startBlockReason, /Cierra/);
  game.cancelAction();
  game.phase = "finished";
  assert.equal(game.newPlayer, true);
  assert.equal(game.startBlockReason, "", "Otro jugador empieza con los cartuchos repuestos");
  game.phase = "playing";
  assert.equal(game.awaitingStart, false);
});

test("la selección de mano conserva su elección al salir y no aparece en la bienvenida", () => {
  const { session } = setup();
  session.completeStart();
  session.requestStart(true);
  assert.equal(session.handSelectionVisible, false);
  session.exit();
  assert.equal(session.handSelectionVisible, false);
  assert.equal(session.active, false);
  session.enter();
  assert.equal(session.handSelectionVisible, false);
  assert.equal(session.chooseHand("left"), false);
  session.exit();
  session.enter();
  assert.equal(session.handedness, "right");
});
