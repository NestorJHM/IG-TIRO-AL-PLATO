/*  */import { ClayGame } from "./game.js";
import { VRSessionGate } from "./vr-session.js";
import { createEnvironment } from "./environment.js";
import { createBonus } from "./bonus.js";
import { createPlateField } from "./plates.js";
import { createShooting } from "./shooting.js";
import { createInterface } from "./interface.js";
import { createWelcomeScene } from "./welcome-scene.js";

export function createGameApp({ scene, camera, renderer, updateHeadPose }) {
  const game = new ClayGame();
  const session = new VRSessionGate();
  const environment = createEnvironment(scene);
  const welcomeScene = createWelcomeScene(scene, camera);
  const bonus = createBonus(scene);
  const plates = createPlateField({
    scene,
    onMiss: () => game.resolvePlate(false),
    onSplash: (position) => environment.splash(position),
  });
  let previousTime = null;

  const shooting = createShooting({
    scene,
    camera,
    renderer,
    getStatus: () => game,
    getSession: () => session,
    getBonusActive: () => bonus.active,
    getTargets: () => [...plates.targets, ...(bonus.active ? [bonus.mesh] : [])],
    requestShot,
    onHit: hitTarget,
    onShot: refreshUI,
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
    onSimulationChange: refreshUI,
  });
  const view = createInterface({
    game,
    session,
    renderer,
    actions: {
      selectLevel: (id) => {
        if (game.selectLevel(id)) refreshUI();
      },
    },
  });

  function refreshUI() {
    view.update();
  }

  function enterVR() {
    session.enter();
    welcomeScene.hide();
    if (game.newPlayer && !session.handedness) {
      if (session.introSeen) session.requestStart();
      else session.showIntro();
    }
    shooting.resetPose();
    previousTime = null;
    refreshUI();
  }

  function exitMode() {
    session.exit();
    previousTime = null;
    refreshUI();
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
    if (game.waitingForReloadPrompt) return;
    session.requestStart();
    if (game.startBlockReason) {
      refreshUI();
      return;
    }
    if (!session.choosingHand && shooting.isReady()) completeStart();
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
    }
    refreshUI();
  }

  function chooseHand(hand) {
    if (!session.chooseHand(hand)) return;
    refreshUI();
  }

  function requestShot() {
    if (!session.running || !renderer.xr.isPresenting) return false;
    if (game.awaitingStart && !bonus.active) {
      startTanda();
      return false;
    }
    const result = game.fire({ allowBonus: bonus.active });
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
    game.reload();
    refreshUI();
  }

  function openReload() {
    if (!session.running || !renderer.xr.isPresenting) return;
    game.openAction();
    refreshUI();
  }

  function closeReload() {
    game.closeAction();
    refreshUI();
  }

  function cancelReload() {
    game.cancelAction();
    refreshUI();
  }

  function updateGame(delta) {
    const wave = game.tick(delta);
    if (wave) {
      shooting.beginTanda();
      plates.schedule(wave, game.difficulty, game.level.plateDiameter);
    }
    plates.update(delta);
    if (
      game.phase === "between" &&
      !game.waitingForReloadPrompt &&
      !game.startBlockReason && shooting.isReady()
    ) startTanda();
    refreshUI();
  }

  renderer.xr.addEventListener("sessionstart", enterVR);
  renderer.xr.addEventListener("sessionend", exitMode);
  document.addEventListener("visibilitychange", () => {
    previousTime = null;
    shooting.resetMotion();
  });
  refreshUI();

  return {
    update(time) {
      if (!session.active || !renderer.xr.isPresenting) {
        previousTime = null;
        welcomeScene.update(time, renderer, environment);
        return;
      }
      updateHeadPose();
      let delta = previousTime === null ? 0 : Math.max(0, (time - previousTime) / 1000);
      previousTime = time;
      if (session.running) {
        if (session.pendingStart && !session.choosingHand && !game.startBlockReason && shooting.isReady()) {
          completeStart();
          delta = 0;
        }
        updateGame(delta);
        environment.update(delta);
        bonus.update(delta, !game.newPlayer, ["countdown", "playing"].includes(game.phase));
      }
      shooting.update(session.helpVisible ? 0 : delta);
      renderer.render(scene, camera);
    },
  };
}
