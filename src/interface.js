import { ARCADE, SHOTGUN } from "./config.js";
import { getTandaMessage } from "./messages.js";

export function createInterface({ game, session, renderer, actions }) {
  const el = (id) => document.getElementById(id);
  let recorded = false;

  function setText(id, text) {
    const element = el(id);
    if (element.textContent !== text) element.textContent = text;
  }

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
  el("desktop-entry").addEventListener("click", actions.enterDesktop);
  el("desktop-menu").addEventListener("click", actions.leaveDesktop);
  el("desktop-help-toggle").addEventListener("click", actions.toggleHelp);
  el("desktop-help-close").addEventListener("click", () => actions.setHelp(false));
  el("desktop-left").addEventListener("click", () => actions.chooseHand("left"));
  el("desktop-right").addEventListener("click", () => actions.chooseHand("right"));
  el("keyboard-vr").addEventListener("change", () =>
    actions.setKeyboardSimulation(el("keyboard-vr").checked),
  );

  return {
    getPlayerName() {
      return el("player-input").value.trim() || ARCADE.defaultPlayer;
    },
    newPlayer() {
      recorded = false;
    },
    update(message, keyboardEnabled) {
      const desktop = session.mode === "desktop";
      el("welcome").hidden = session.active;
      renderer.domElement.hidden = !session.active;
      for (const [mode, className] of [
        ["desktop", "in-desktop"],
        ["vr", "in-vr"],
      ]) {
        if (session.mode === mode) document.body.classList.add(className);
        else document.body.classList.remove(className);
      }
      el("desktop-ui").hidden = !desktop;
      el("desktop-hand-menu").hidden = !desktop || !session.choosingHand || session.helpVisible;
      el("desktop-help").hidden = !desktop || !session.helpVisible;
      el("desktop-hud").hidden = !desktop || session.helpVisible || session.choosingHand;
      el("desktop-scoreboard").hidden = !desktop || session.helpVisible || session.choosingHand;
      el("player-input").disabled = !game.newPlayer;
      el("level-select").disabled = !game.newPlayer;
      el("level-select").value = game.level.id;
      el("keyboard-vr").checked = keyboardEnabled;
      setText("desktop-score", String(game.score).padStart(5, "0"));
      setText(
        "desktop-round",
        `${game.level.name.toUpperCase()} · TANDA ${game.launchedTandas}/${game.totalTandas}`,
      );
      const ammoText =
        game.reloadRemaining > 0
          ? `${game.reloadRemaining.toFixed(1)} s`
          : `${game.ammo} / ${SHOTGUN.capacity}`;
      setText("desktop-ammo-label", game.reloadRemaining > 0 ? "RECARGANDO" : "CARTUCHOS");
      setText("desktop-ammo", ammoText);
      setText("desktop-status", getTandaMessage(game));
      setText("desktop-feedback", message);
      recordResult();
    },
  };
}
