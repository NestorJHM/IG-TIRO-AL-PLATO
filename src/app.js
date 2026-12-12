import { ClayGame } from "./game.js";
import { VRSessionGate } from "./vr-session.js";
import { createEnvironment } from "./environment.js";
import { createBonus } from "./bonus.js";
import { createPlateField } from "./plates.js";
import { createShooting } from "./shooting.js";
import { createInterface } from "./interface.js";
import { getHandMessage, getShotMessage } from "./messages.js";

export function createGameApp({ scene, camera, renderer, resetCamera, updateHeadPose }) {
  const game = new ClayGame();
  const session = new VRSessionGate();
  const environment = createEnvironment(scene);
  const bonus = createBonus(scene);
  const plates = createPlateField({
    scene,
    onMiss: () => game.resolvePlate(false),
    onSplash: (position) => environment.splash(position),
  });
  let message = "Prepara la escopeta para la primera tanda.";
  let previousTime = null;

  const shooting = createShooting({
    scene,
    camera,
    renderer,
    getMode: () => session.mode,
    getStatus: () => game,
    getSession: () => session,
    getBonusActive: () => bonus.active,
    getTargets: () => [...plates.targets, ...(bonus.active ? [bonus.mesh] : [])],
    requestShot,
    onHit: hitTarget,
    onShot: (count, details) => {
      message = getShotMessage(game, count, details);
      refreshUI();
    },
    onReload: reload,
    onOpenReload: openReload,
    onCloseReload: closeReload,
    onCancelReload: cancelReload,
    onStart: () => {
      if (session.helpVisible) setHelp(false);
      startTanda();
    },
    onToggleHelp: toggleHelp,
    onChooseHand: chooseHand,
    onMenu: leaveDesktop,
    onSimulationChange: refreshUI,
  });
  const view = createInterface({
    game,
    session,
    renderer,
    actions: {
      enterDesktop,
      leaveDesktop,
      toggleHelp,
      setHelp,
      chooseHand,
      selectLevel: (id) => {
        if (game.selectLevel(id)) refreshUI();
      },
      setKeyboardSimulation: shooting.setKeyboardSimulation,
    },
  });

  function refreshUI() {
    view.update(message, shooting.keyboardSimulationEnabled);
  }

  function enterMode(mode) {
    session.enter(mode);
    shooting.resetPose();
    previousTime = null;
    if (game.phase === "ready") {
      const trigger = mode === "desktop" ? "clic" : "el gatillo";
      message = `Pulsa S o ${trigger} para empezar y elegir diestro o zurdo.`;
    } else {
      message =
        mode === "desktop"
          ? "Partida reanudada en escritorio."
          : "Partida reanudada dentro del visor.";
    }
    refreshUI();
  }

  function enterDesktop() {
    if (renderer.xr.isPresenting) return;
    resetCamera();
    enterMode("desktop");
    shooting.update(0);
  }

  function exitMode() {
    session.exit();
    previousTime = null;
    refreshUI();
  }

  function leaveDesktop() {
    if (session.mode !== "desktop") return;
    exitMode();
    shooting.update(0);
  }

  function setHelp(show) {
    if (!session.active) return;
    session.setHelp(show);
    previousTime = null;
    shooting.resetMotion();
    refreshUI();
  }

  function toggleHelp() {
    setHelp(!session.helpVisible);
  }

  function startTanda() {
    if (!session.running || !game.awaitingStart) return;
    if (game.startBlockReason) {
      message = game.startBlockReason;
      refreshUI();
      return;
    }
    session.requestStart(game.phase === "finished");
    if (session.choosingHand) {
      message =
        session.mode === "desktop"
          ? "Elige DIESTRO o ZURDO con un clic."
          : "Elige DIESTRO o ZURDO apuntando al recuadro y pulsando el gatillo.";
    } else if (shooting.isReady()) {
      completeStart();
    } else {
      message = "Sujeta la culata y el guardamanos: calibrando hacia el centro del visor.";
    }
    refreshUI();
  }

  function completeStart() {
    const fresh = game.newPlayer;
    if (fresh) game.playerName = view.getPlayerName();
    if (game.advance()) {
      session.completeStart();
      if (fresh) {
        bonus.reset();
        view.newPlayer();
      }
      message = `Prepárate, ${game.playerName}.`;
    } else {
      message = game.startBlockReason;
    }
    refreshUI();
  }

  function chooseHand(hand) {
    if (!session.chooseHand(hand)) return;
    message = getHandMessage(session, shooting.keyboardSimulationEnabled);
    refreshUI();
  }

  function requestShot({ inVR }) {
    if (!session.running || (session.mode === "vr") !== inVR) return false;
    if (game.awaitingStart && !bonus.active) {
      startTanda();
      return false;
    }
    const result = game.fire({ allowBonus: bonus.active });
    if (result.reason) message = result.reason;
    refreshUI();
    return result.fired;
  }

  function hitTarget(target) {
    if (target === bonus.mesh) {
      if (bonus.hit()) game.awardUfo();
    } else if (plates.hit(target)) {
      game.resolvePlate(true);
    }
  }

  function reload() {
    if (!session.running) return;
    if (game.reload()) message = "Recargando…";
    refreshUI();
  }

  function openReload() {
    if (!session.running || !renderer.xr.isPresenting) return;
    message = game.openAction() ? "Mantén abierta mientras carga." : "Escopeta abierta.";
    refreshUI();
  }

  function closeReload() {
    message = game.closeAction()
      ? "Recarga completa."
      : "Escopeta cerrada. Comprueba los cartuchos.";
    refreshUI();
  }

  function cancelReload() {
    game.cancelAction();
    message = "Recarga por gesto cancelada al salir de VR.";
    refreshUI();
  }

  function updateGame(delta) {
    const loading = game.reloadRemaining > 0;
    const wave = game.tick(delta);
    if (loading && game.reloadRemaining === 0) {
      message = game.reloadReady
        ? "Cartuchos preparados: cierra la escopeta."
        : "Recarga completa.";
    }
    if (wave) {
      shooting.beginTanda();
      plates.schedule(wave, game.difficulty, game.level.plateDiameter);
      message = `¡Tanda ${game.launchedTandas}: ${wave} platos!`;
    }
    plates.update(delta);
    refreshUI();
  }

  renderer.xr.addEventListener("sessionstart", () => enterMode("vr"));
  renderer.xr.addEventListener("sessionend", exitMode);
  document.addEventListener("visibilitychange", () => {
    previousTime = null;
    shooting.resetMotion();
  });
  refreshUI();

  return {
    update(time) {
      if (!session.active || (session.mode === "vr" && !renderer.xr.isPresenting)) {
        previousTime = null;
        return;
      }
      updateHeadPose();
      const delta = previousTime === null ? 0 : Math.max(0, (time - previousTime) / 1000);
      previousTime = time;
      if (session.running) {
        if (session.pendingStart && !session.choosingHand && shooting.isReady()) completeStart();
        updateGame(delta);
        environment.update(delta);
        bonus.update(delta, !game.newPlayer, ["countdown", "playing"].includes(game.phase));
      }
      shooting.update(session.helpVisible ? 0 : delta);
      renderer.render(scene, camera);
    },
  };
}
