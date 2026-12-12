import { ARCADE } from "./config.js";

export function createInterface({ game, session, renderer, actions }) {
  const el = (id) => document.getElementById(id);
  let recorded = false;

  function recordResult() {
    if (game.phase !== "finished" || recorded) return;
    recorded = true;
    const values = [
      game.playerName,
      game.score,
      `${game.hits}/${game.totalPlates}`,
      game.perfectDoubles,
      game.ufoHits,
    ];
    const row = document.createElement("tr");
    for (const value of values) {
      const cell = document.createElement("td");
      cell.textContent = value;
      row.appendChild(cell);
    }
    el("results-body").appendChild(row);
    el("results-section").hidden = false;
  }

  el("player-input").value = ARCADE.defaultPlayer;
  el("player-input").maxLength = ARCADE.nameMaxLength;
  el("level-select").value = game.level.id;
  el("level-select").addEventListener("change", () =>
    actions.selectLevel(el("level-select").value),
  );
  return {
    getPlayerName() {
      return el("player-input").value.trim() || ARCADE.defaultPlayer;
    },
    newPlayer() {
      recorded = false;
    },
    update() {
      el("welcome").hidden = session.active;
      renderer.domElement.hidden = !session.active;
      if (session.active) document.body.classList.add("in-vr");
      else document.body.classList.remove("in-vr");
      el("player-input").disabled = !game.newPlayer;
      el("level-select").disabled = !game.newPlayer;
      el("level-select").value = game.level.id;
      recordResult();
    },
  };
}
