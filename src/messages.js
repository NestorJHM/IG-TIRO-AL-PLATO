function getGripInstruction(session, pair, keyboardEnabled) {
  if (keyboardEnabled) return "G: AGARRAR CULATA · H: AGARRAR GUARDAMANOS";
  if (!pair.stock?.held) {
    const side = session.handedness === "left" ? "IZQUIERDO" : "DERECHO";
    return `MANTEN PULSADO EL AGARRE ${side}`;
  }
  if (!pair.front?.held) return "MANTEN PULSADO EL OTRO AGARRE";
  return "COLOCA LA MANO DE APOYO DELANTE";
}

export function getVRInstruction(game, session, { rig, pair, keyboardEnabled, bonusActive }) {
  // El orden importa: cerrar y sujetar el arma tiene prioridad sobre la tanda.
  if (!session.handedness) return "S O GATILLO: EMPEZAR Y ELEGIR MANO";
  if (game.reloadRemaining > 0) {
    const action = game.reloadMode === "timed" ? "RECARGANDO" : "MANTEN ABIERTA";
    return `${action} · ${game.reloadRemaining.toFixed(1)} s`;
  }
  if (game.reloadReady) return "SUBE LA MANO DELANTERA PARA CERRAR";
  if (game.breakOpen) return "CIERRA LA ESCOPETA";
  if (!rig.valid) return getGripInstruction(session, pair, keyboardEnabled);
  if (!rig.canFire) return "CIERRA LOS CANONES PARA DISPARAR";
  if (game.phase === "finished") return `${game.score} PUNTOS · S: NUEVA PARTIDA`;
  if (game.ammo === 0 || (game.awaitingStart && game.ammo < game.options.minAmmoToStart)) {
    return "R O GESTO: RECARGAR";
  }
  if (bonusActive) return `OVNI +${game.options.ufoPoints} · GATILLO: DISPARAR`;
  if (game.phase === "between") return "SIGUIENTE TANDA AUTOMATICA";
  if (game.awaitingStart) return "S O GATILLO: EMPEZAR TANDA";
  if (game.phase === "countdown") return "PREPARATE…";
  return "GATILLO: DISPARAR";
}
