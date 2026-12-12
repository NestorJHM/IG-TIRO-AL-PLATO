export function getVRInstruction(game) {
  return game.reloadRemaining > 0
    ? `RECARGANDO · ${game.reloadRemaining.toFixed(1)} s`
    : "";
}
