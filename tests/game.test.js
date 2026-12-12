import test from "node:test";
import assert from "node:assert/strict";
import { ClayGame } from "../src/game.js";
import { ARCADE, LEVELS, SHOTGUN } from "../src/config.js";
function begin(game) {
  assert.equal(game.advance(), true);
  assert.equal(game.tick(ARCADE.countdownSeconds), 2);
}
function shot(game, hits) {
  assert.equal(game.fire().fired, true);
  for (let i = 0; i < hits; i++) game.resolvePlate(true);
  game.tick(SHOTGUN.cooldown);
}

test("el nivel se elige antes de jugar y se mantiene al reiniciar", () => {
  const game = new ClayGame();
  assert.equal(game.level.id, "beginner");
  for (const level of LEVELS) {
    assert.equal(game.selectLevel(level.id), true);
    assert.equal(game.level, level);
  }
  assert.equal(game.selectLevel("inexistente"), false);
  assert.equal(game.level.id, "pro");
  begin(game);
  assert.equal(game.selectLevel("beginner"), false, "No cambia durante la partida");
  game.resolvePlate(false);
  game.resolvePlate(false);
  assert.equal(game.selectLevel("intermediate"), false, "Tampoco cambia entre tandas");
  game.reset("Ana");
  assert.equal(game.level.id, "pro");
  assert.equal(game.selectLevel("intermediate"), true);
});

test("al terminar se puede elegir otro nivel para la siguiente partida", () => {
  const game = new ClayGame({ ...ARCADE, rounds: [{ ...ARCADE.rounds[0], tandas: 1 }] });
  begin(game);
  game.resolvePlate(false);
  game.resolvePlate(false);
  assert.equal(game.phase, "finished");
  assert.equal(game.selectLevel("pro"), true);
  begin(game);
  assert.equal(game.level.id, "pro");
});

test("espera a empezar y cada tanda lanza dos platos una sola vez", () => {
  const game = new ClayGame();
  assert.equal(game.tick(100), 0);
  assert.equal(game.fire().fired, false);
  assert.equal(game.advance(), true);
  assert.equal(game.advance(), false);
  assert.equal(game.fire().fired, false);
  assert.equal(game.tick(ARCADE.countdownSeconds), 2);
  assert.equal(game.tick(0), 0);
});
test("un acierto suma uno; dos limpios con dos disparos suman tres en total", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 1);
  assert.equal(game.score, 1);
  shot(game, 1);
  assert.equal(game.score, 3);
  assert.equal(game.hits, 2);
  assert.equal(game.perfectDoubles, 1);
});
test("un solo disparo doble no cumple la regla de dos disparos del doble perfecto", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 2);
  assert.equal(game.score, 2);
  assert.equal(game.perfectDoubles, 0);
});
test("fallar antes de un doble no da un doble perfecto", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 0);
  shot(game, 2);
  assert.equal(game.score, 2);
  assert.equal(game.perfectDoubles, 0);
});
test("recargar durante la tanda anula el doble perfecto", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 1);
  assert.equal(game.reload(), true);
  game.tick(SHOTGUN.reloadSeconds);
  shot(game, 1);
  assert.equal(game.score, 2);
  assert.equal(game.perfectDoubles, 0);
});
test("los platos que caen no puntúan y las tandas no rellenan cartuchos", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 1);
  game.resolvePlate(false);
  assert.equal(game.score, 1);
  assert.equal(game.phase, "between");
  assert.equal(game.ammo, 1);
  assert.equal(game.advance(), false);
  game.reload();
  game.tick(SHOTGUN.reloadSeconds);
  begin(game);
  assert.equal(game.roundIndex, 0);
});
test("cinco dificultades progresivas terminan tras diez parejas: máximo treinta puntos sin ovnis", () => {
  const game = new ClayGame();
  assert.equal(game.totalTandas, 10);
  for (let i = 0; i < 10; i++) {
    begin(game);
    assert.equal(game.roundIndex, Math.floor(i / 2));
    shot(game, 1);
    shot(game, 1);
    assert.equal(game.completedTandas, i + 1);
    assert.equal(game.phase, i === 9 ? "finished" : "between");
    if (i < 9) {
      assert.equal(game.reload(), true);
      game.tick(SHOTGUN.reloadSeconds);
    }
  }
  assert.equal(game.hits, 20);
  assert.equal(game.score, 30);
  assert.equal(game.shots, 20);
  assert.equal(game.perfectDoubles, 10);
  assert.equal(game.fire().fired, false);
  assert.equal(game.tick(100), 0);
});
test("los ovnis suman cinco aparte y no consumen platos de la tanda", () => {
  const game = new ClayGame();
  begin(game);
  assert.equal(game.fire().fired, true);
  game.awardUfo();
  assert.equal(game.score, 5);
  assert.equal(game.remaining, 2);
  assert.equal(game.hits, 0);
  game.resolvePlate(true);
  game.tick(SHOTGUN.cooldown);
  shot(game, 1);
  assert.equal(game.score, 8);
  assert.equal(game.perfectDoubles, 1);
  assert.equal(game.ufoHits, 1);
});
test("se puede disparar al ovni entre tandas, sin alterar el doble ya contabilizado", () => {
  const game = new ClayGame();
  begin(game);
  game.resolvePlate(false);
  game.resolvePlate(false);
  assert.equal(game.fire().fired, false);
  assert.equal(game.fire({ allowBonus: true }).fired, true);
  game.awardUfo();
  assert.equal(game.score, 5);
  assert.equal(game.completedTandas, 1);
  assert.equal(game.launchedTandas, 1);
});
test("límite de dos cartuchos, recarga manual y bloqueo durante la recarga", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 0);
  shot(game, 0);
  assert.equal(game.ammo, 0);
  assert.equal(game.fire().fired, false);
  game.tick(10);
  assert.equal(game.ammo, 0);
  assert.equal(game.reload(), true);
  assert.equal(game.reload(), false);
  assert.equal(game.fire().fired, false);
  game.tick(SHOTGUN.reloadSeconds);
  assert.equal(game.ammo, 2);
  assert.equal(game.fire().fired, true);
});
test("la recarga por gesto requiere abrir, cargar y cerrar", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 0);
  shot(game, 0);
  game.openAction();
  game.tick(SHOTGUN.reloadSeconds / 2);
  assert.equal(game.openAction(), false);
  assert.equal(game.fire().fired, false);
  game.tick(SHOTGUN.reloadSeconds / 2);
  assert.equal(game.reloadReady, true);
  assert.equal(game.ammo, 0);
  assert.equal(game.closeAction(), true);
  assert.equal(game.ammo, 2);
  assert.equal(game.fire().fired, true);
});
test("cerrar pronto o cancelar al salir de VR no regala cartuchos", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 0);
  game.openAction();
  game.tick(SHOTGUN.reloadSeconds / 2);
  assert.equal(game.closeAction(), false);
  game.tick(10);
  assert.equal(game.ammo, 1);
  game.openAction();
  game.tick(SHOTGUN.reloadSeconds);
  game.cancelAction();
  assert.equal(game.ammo, 1);
});
test("abrir incluso con cartuchos bloquea disparo y avance", () => {
  const game = new ClayGame();
  game.openAction();
  assert.equal(game.advance(), false);
  game.closeAction();
  begin(game);
  game.openAction();
  assert.equal(game.fire().fired, false);
  assert.equal(game.reload(), false);
  game.closeAction();
  assert.equal(game.fire().fired, true);
});
test("el reparto se deriva de las constantes, sin asumir cinco tandas en la lógica", () => {
  const options = {
    ...ARCADE,
    rounds: ARCADE.rounds.map((round) => ({ ...round, tandas: 5 })),
  };
  const game = new ClayGame(options);
  assert.equal(game.totalTandas, 25);
  assert.equal(game.totalPlates, 50);
  for (let i = 0; i < 6; i++) {
    begin(game);
    assert.equal(game.roundIndex, i < 5 ? 0 : 1);
    game.resolvePlate(false);
    game.resolvePlate(false);
  }
});
test("un nuevo jugador comienza con sus propios puntos y lanzamientos", () => {
  const game = new ClayGame();
  begin(game);
  shot(game, 1);
  game.awardUfo();
  game.reset("Ana");
  assert.equal(game.playerName, "Ana");
  assert.equal(game.score, 0);
  assert.equal(game.hits, 0);
  assert.equal(game.launchedTandas, 0);
  assert.equal(game.ammo, 2);
  assert.equal(game.ufoHits, 0);
});
