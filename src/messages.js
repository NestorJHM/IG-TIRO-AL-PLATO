import { ARCADE, CONTROLS } from "./config.js";

export function getTandaMessage(game) {
  switch (game.phase) {
    case "countdown":
      return `Lanzamiento en ${Math.ceil(game.countdown)}…`;
    case "playing":
      return `Platos pendientes: ${game.remaining}.`;
    case "between":
      return `Tanda terminada. Recarga y pulsa ${CONTROLS.labels.start} para continuar.`;
    case "finished":
      return `Final: ${game.score} puntos · ${game.hits}/${game.totalPlates} platos · ${game.perfectDoubles} dobles perfectos · ${game.ufoHits} ovnis.`;
    default:
      return `Pulsa ${CONTROLS.labels.start} para empezar.`;
  }
}

export function getHandMessage(session, keyboardEnabled) {
  if (session.mode === "desktop") return "Ratón: apuntar · clic: disparar · R: recargar.";
  if (keyboardEnabled) {
    return "Mandos con teclado: flechas para apuntar, Espacio para disparar. TAB muestra las teclas.";
  }
  const side = session.handedness === "left" ? "zurdo" : "diestro";
  return `Elegido ${side}. Sujeta la culata y el guardamanos para calibrar la puntería.`;
}

export function getShotMessage(game, count, { plates, ufos }) {
  if (game.lastPerfect && plates > 0) {
    return `¡Doble perfecto! ${ARCADE.perfectDoublePoints} puntos en la tanda.`;
  }
  if (!count) return "Fallo. La mira conserva su tamaño hasta la siguiente tanda.";
  const points = plates * ARCADE.platePoints + ufos * ARCADE.ufoPoints;
  if (ufos) return `¡Ovni alcanzado! +${points} puntos.`;
  return `¡Acierto! +${points} ${points === 1 ? "punto" : "puntos"}.`;
}

function getGripInstruction(session, pair, keyboardEnabled) {
  if (keyboardEnabled) return "G: AGARRAR CULATA · H: AGARRAR GUARDAMANOS";
  if (!pair.stock?.held) {
    const side = session.handedness === "left" ? "IZQUIERDA" : "DERECHA";
    return `AGARRA LA CULATA CON LA ${side}`;
  }
  if (!pair.front?.held) return "AGARRA EL GUARDAMANOS CON LA OTRA MANO";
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
  if (game.awaitingStart) return "S O GATILLO: EMPEZAR TANDA";
  if (game.phase === "countdown") return "PREPARATE…";
  return "GATILLO: DISPARAR";
}
