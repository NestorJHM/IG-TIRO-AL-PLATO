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

test("la recarga y los agarres tienen prioridad sobre el ovni y el final", () => {
  const { game, session, context } = setup();
  game.phase = "finished";
  context.bonusActive = true;
  game.ammo = 0;
  game.openAction();
  assert.equal(getVRInstruction(game, session, context), "CIERRA LA ESCOPETA");
  game.cancelAction();
  context.rig.valid = false;
  assert.match(getVRInstruction(game, session, context), /MANTEN PULSADO EL AGARRE/);
  context.rig.valid = true;
  assert.match(getVRInstruction(game, session, context), /NUEVA PARTIDA/);
});

test("la recarga por gesto sigue indicando que hay que cerrar después de cargar", () => {
  const { game, session, context } = setup();
  game.ammo = 0;
  game.openAction();
  assert.match(getVRInstruction(game, session, context), /MANTEN ABIERTA/);
  game.tick(game.weapon.reloadSeconds);
  assert.equal(getVRInstruction(game, session, context), "SUBE LA MANO DELANTERA PARA CERRAR");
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
