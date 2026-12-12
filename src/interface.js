export function createInterface({ game, session, renderer, actions }) {
  const el = (id) => document.getElementById(id);
  let recorded = false;
  let playerNumber = 0;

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

  el("level-select").value = game.level.id;
  el("level-select").addEventListener("change", () =>
    actions.selectLevel(el("level-select").value),
  );
  return {
    getPlayerName() {
      return `Jugador ${playerNumber + 1}`;
    },
    newPlayer() {
      playerNumber++;
      recorded = false;
    },
    update() {
      el("welcome").hidden = session.active;
      renderer.domElement.hidden = false;
      if (session.active) document.body.classList.add("in-vr");
      else document.body.classList.remove("in-vr");
      el("level-select").disabled = !game.newPlayer;
      el("level-select").value = game.level.id;
      recordResult();
    },
  };
}
