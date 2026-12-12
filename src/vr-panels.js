import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { CONTROLS, HUD, SHOTGUN, VR_HELP } from "./config.js";
import { getVRInstruction } from "./messages.js";
import { getViewBounds } from "./view-layout.js";
import { RETRO_FONT, drawRetroText, wrapText } from "./retro-text.js";

function createPanel(camera, name, options) {
  const canvas = document.createElement("canvas");
  canvas.width = options.width;
  canvas.height = options.height;
  const context = canvas.getContext("2d");
  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(options.worldWidth, options.worldHeight),
    new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  mesh.name = name;
  mesh.renderOrder = HUD.renderOrder;
  mesh.visible = false;
  camera.add(mesh);
  return { context, texture, mesh };
}

export function createVRPanels(camera) {
  const {
    context: hudContext,
    texture: hudTexture,
    mesh: hud,
  } = createPanel(camera, "player-status", HUD);
  const {
    context: scoreContext,
    texture: scoreTexture,
    mesh: score,
  } = createPanel(camera, "player-score", {
    width: HUD.scoreWidth,
    height: HUD.scoreHeight,
    worldWidth: HUD.scoreWorldWidth,
    worldHeight: HUD.scoreWorldHeight,
  });
  const {
    context: helpContext,
    texture: helpTexture,
    mesh: helpPanel,
  } = createPanel(camera, "vr-instructions", VR_HELP);
  const { context: callContext, mesh: callout } = createPanel(camera, "plate-callout", {
    width: 512,
    height: 128,
    worldWidth: 1.6,
    worldHeight: 0.4,
  });
  callContext.textAlign = "center";
  drawRetroText(callContext, "¡PLATO!", 256, 96, 64, HUD.scoreColor);
  const {
    context: reminderContext,
    texture: reminderTexture,
    mesh: reminder,
  } = createPanel(camera, "next-tanda-reminder", {
    width: 1024,
    height: 256,
    worldWidth: 1.6,
    worldHeight: 0.4,
  });
  const { context: hintContext, mesh: hint } = createPanel(camera, "help-hint", {
    width: 640,
    height: 80,
    worldWidth: 1,
    worldHeight: 0.125,
  });
  const hintLabel = CONTROLS.labels.vrHelp;
  const hintSuffix = ": ayuda";
  const hintFontSize = 32;
  const hintX = (640 - (hintLabel.length + hintSuffix.length) * hintFontSize) / 2;
  hintContext.textAlign = "left";
  drawRetroText(hintContext, hintLabel, hintX, 56, hintFontSize, HUD.ammoColor);
  drawRetroText(
    hintContext,
    hintSuffix,
    hintX + hintLabel.length * hintFontSize,
    56,
    hintFontSize,
    HUD.foreground,
  );
  helpPanel.position.copy(VR_HELP.position);
  helpPanel.renderOrder = VR_HELP.renderOrder;
  let previousHUD = "",
    previousScore = "",
    previousHelp = "";
  let previousStatus = "";
  let previousReminder = "";
  let hudRemaining = HUD.feedbackSeconds;

  // La referencia HTML permite que el empaquetador incluya el PNG.
  const helpImage = document.getElementById("vr-grip-guide");
  let illustrationReady = Boolean(helpImage.complete && helpImage.naturalWidth > 0);
  helpImage.onload = () => {
    illustrationReady = true;
  };
  helpImage.onerror = () => {
    illustrationReady = false;
    console.warn("No se pudo cargar la guía de agarre:", helpImage.currentSrc || helpImage.src);
  };

  function layoutPanels(viewCamera) {
    const bounds = getViewBounds(viewCamera, HUD.distance);
    const portrait = bounds.width < bounds.height;
    const marginX = bounds.width * HUD.marginX;
    const marginY = bounds.height * HUD.marginY;
    // Ambos paneles comparten la escala del texto, aunque tengan distinta altura.
    const width = bounds.width * (portrait ? HUD.portraitViewportWidth : HUD.viewportWidth);
    const height = (width * HUD.height) / HUD.width;
    hud.scale.set(width / HUD.worldWidth, height / HUD.worldHeight, 1);
    hud.position.set(
      bounds.left + marginX + width / 2,
      bounds.top - marginY - height / 2,
      -HUD.distance,
    );
    const scoreWidth = width;
    const scoreHeight = (scoreWidth * HUD.scoreHeight) / HUD.scoreWidth;
    score.scale.set(scoreWidth / HUD.scoreWorldWidth, scoreHeight / HUD.scoreWorldHeight, 1);
    score.position.set(
      bounds.right - marginX - scoreWidth / 2,
      bounds.top - marginY - scoreHeight / 2 -
        (portrait ? height + bounds.height * 0.02 : 0),
      -HUD.distance,
    );
    const callScale = Math.min((bounds.width * 0.55) / 1.6, (bounds.height * 0.2) / 0.4);
    callout.scale.setScalar(callScale);
    callout.position.set(
      (bounds.left + bounds.right) / 2,
      (bounds.bottom + bounds.top) / 2,
      -HUD.distance,
    );
    const reminderScale = Math.min(
      (bounds.width * (portrait ? 0.92 : 0.65)) / 1.6,
      (bounds.height * 0.2) / 0.4,
    );
    reminder.scale.setScalar(reminderScale);
    reminder.position.set(
      (bounds.left + bounds.right) / 2,
      (bounds.bottom + bounds.top) / 2,
      -HUD.distance,
    );
    const helpBounds = getViewBounds(viewCamera, -VR_HELP.position.z);
    const helpScale = Math.min(
      (helpBounds.width * VR_HELP.viewportWidth) / VR_HELP.worldWidth,
      (helpBounds.height * VR_HELP.viewportHeight) / VR_HELP.worldHeight,
    );
    helpPanel.scale.setScalar(helpScale);
    helpPanel.position.x = (helpBounds.left + helpBounds.right) / 2;
    helpPanel.position.y = (helpBounds.bottom + helpBounds.top) / 2;
    const hintWidth = bounds.width * (portrait ? 0.8 : 0.28);
    const hintHeight = hintWidth / 8;
    hint.scale.setScalar(hintWidth);
    hint.position.set(
      (bounds.left + bounds.right) / 2,
      bounds.bottom + hintHeight / 2 + marginY,
      -HUD.distance,
    );
  }
  function updateHelp(status, session, keyboardEnabled) {
    if (session.introVisible) {
      const key = `intro|${illustrationReady}`;
      if (key === previousHelp) return;
      previousHelp = key;
      helpContext.clearRect(0, 0, VR_HELP.width, VR_HELP.height);
      helpContext.fillStyle = HUD.background;
      helpContext.fillRect(0, 0, VR_HELP.width, VR_HELP.height);
      if (illustrationReady) {
        const imageHeight = VR_HELP.width * helpImage.naturalHeight / helpImage.naturalWidth;
        helpContext.drawImage(helpImage, 0, 0, VR_HELP.width, imageHeight);
      }
      helpContext.textAlign = "center";
      drawRetroText(helpContext, "CULATA: GATILLO PARA DISPARAR", VR_HELP.width / 2, 1020, 32, HUD.foreground);
      drawRetroText(helpContext, "GUARDAMANOS: GATILLO PARA RECARGAR", VR_HELP.width / 2, 1080, 32, HUD.scoreColor);
      drawRetroText(helpContext, `RECARGA AUTOMATICA: ${SHOTGUN.reloadSeconds} s`, VR_HELP.width / 2, 1140, 32, HUD.foreground);
      drawRetroText(helpContext, "GATILLO / Y-B / ENTER: CONTINUAR", VR_HELP.width / 2, 1220, 32, HUD.scoreColor);
      helpTexture.needsUpdate = true;
      return;
    }
    const controls = keyboardEnabled
      ? [
          "FLECHAS: APUNTAR",
          "ESPACIO: GATILLO",
          "G / H: AGARRES",
          `B / R: RECARGAR (${SHOTGUN.reloadSeconds} s)`,
          "C: CENTRAR LOS MANDOS",
          "V: MANDOS REALES",
        ]
      : [
          `CULATA: ${session.handedness === "left" ? "IZQUIERDA" : "DERECHA"}`,
          "OTRA MANO: GUARDAMANOS",
          "MANTEN AMBOS AGARRES",
          "GATILLO CULATA: DISPARAR",
          "GATILLO APOYO: RECARGAR",
          `RECARGA AUTOMATICA: ${SHOTGUN.reloadSeconds} s`,
          "C: RECALIBRAR",
          "V: MANDOS CON TECLADO",
        ];
    const columnWidth = (VR_HELP.width - VR_HELP.padding * 3) / 2;
    const lines = [
      ...controls,
      `${CONTROLS.labels.start}: EMPEZAR / ${CONTROLS.labels.reload}: CARGAR`,
      keyboardEnabled ? `${CONTROLS.labels.help}: CONTINUAR` : "Y/B: CONTINUAR",
    ].flatMap((line) => wrapText(line, Math.floor(columnWidth / VR_HELP.fontSize)));
    const rules = `${status.totalTandas} TANDAS / PLATO +${status.options.platePoints} / DOBLE ${status.options.perfectDoublePoints} / OVNI +${status.options.ufoPoints}`;
    const key = `${illustrationReady}|${rules}|${lines.join("|")}`;
    if (key === previousHelp) return;
    previousHelp = key;
    helpContext.clearRect(0, 0, VR_HELP.width, VR_HELP.height);
    helpContext.fillStyle = HUD.background;
    helpContext.fillRect(0, 0, VR_HELP.width, VR_HELP.height);
    let imageHeight = 0;
    if (illustrationReady) {
      imageHeight = Math.min(VR_HELP.height / 2,
        Math.round((VR_HELP.width * helpImage.naturalHeight) / helpImage.naturalWidth));
      const imageWidth = imageHeight * helpImage.naturalWidth / helpImage.naturalHeight;
      helpContext.imageSmoothingEnabled = false;
      helpContext.drawImage(helpImage, (VR_HELP.width - imageWidth) / 2, 0, imageWidth, imageHeight);
    }
    const headingY = imageHeight + VR_HELP.padding + VR_HELP.headingSize;
    helpContext.fillStyle = HUD.foreground;
    helpContext.textAlign = "left";
    helpContext.font = `${VR_HELP.headingSize}px ${RETRO_FONT}`;
    helpContext.fillText("PAUSA / CONTROLES", VR_HELP.padding, headingY);
    helpContext.font = `${VR_HELP.fontSize}px ${RETRO_FONT}`;
    helpContext.fillText(rules, VR_HELP.padding, headingY + VR_HELP.lineHeight);
    const rows = Math.ceil(lines.length / 2);
    lines.forEach((line, index) => {
      const column = Math.floor(index / rows);
      const row = index % rows;
      helpContext.fillText(
        line,
        VR_HELP.padding + column * (columnWidth + VR_HELP.padding),
        headingY + (row + 2) * VR_HELP.lineHeight,
      );
    });
    helpTexture.needsUpdate = true;
  }

  function updateHUD(game) {
    const line = getVRInstruction(game);
    const key = `${game.ammo}|${line}`;
    if (key === previousHUD) return;
    previousHUD = key;
    hudContext.clearRect(0, 0, HUD.width, HUD.height);
    hudContext.textAlign = "center";
    drawRetroText(
      hudContext,
      "CARTUCHOS",
      HUD.width / 2,
      HUD.headingY,
      HUD.headingSize,
      HUD.foreground,
    );
    drawRetroText(
      hudContext,
      `${game.ammo} / ${SHOTGUN.capacity}`,
      HUD.width / 2,
      HUD.ammoY,
      HUD.numberSize,
      game.ammo ? HUD.ammoColor : HUD.emptyColor,
    );
    wrapText(line, 24)
      .slice(0, 3)
      .forEach((text, index) => {
        drawRetroText(
          hudContext,
          text,
          HUD.width / 2,
          HUD.instructionY + index * HUD.instructionLineHeight,
          HUD.instructionSize,
          HUD.foreground,
        );
      });
    hudTexture.needsUpdate = true;
  }

  function updateScore(game) {
    const key = `${game.score}|${game.launchedTandas}|${game.level.id}`;
    if (key === previousScore) return;
    previousScore = key;
    // Solo se dibujan las letras: el paisaje queda visible detrás de la puntuación.
    scoreContext.clearRect(0, 0, HUD.scoreWidth, HUD.scoreHeight);
    scoreContext.textAlign = "center";
    drawRetroText(scoreContext, "PUNTOS", HUD.scoreWidth / 2, 72, HUD.headingSize, HUD.foreground);
    drawRetroText(
      scoreContext,
      String(game.score).padStart(5, "0"),
      HUD.scoreWidth / 2,
      262,
      HUD.numberSize,
      HUD.scoreColor,
    );
    drawRetroText(
      scoreContext,
      `${game.level.name.toUpperCase()} · TANDA ${game.launchedTandas}/${game.totalTandas}`,
      HUD.scoreWidth / 2,
      300,
      HUD.instructionSize,
      HUD.foreground,
    );
    scoreTexture.needsUpdate = true;
  }

  function updateReminder(game, session) {
    const key = `${game.phase}|${session.pendingStart}`;
    if (key === previousReminder) return;
    previousReminder = key;
    const lines =
      game.phase === "finished"
        ? session.pendingStart
          ? ["CIERRA Y SUJETA", "LA ESCOPETA"]
          : ["PULSA EL GATILLO", "PARA NUEVA TANDA"]
        : ["¡RECARGA!"];
    reminderContext.clearRect(0, 0, 1024, 256);
    reminderContext.textAlign = "center";
    const fontSize = game.phase === "finished" ? 40 : 96;
    const firstY = (256 - (lines.length - 1) * 56) / 2 + fontSize / 2;
    lines.forEach((line, index) => {
      drawRetroText(reminderContext, line, 512, firstY + index * 56, fontSize, HUD.scoreColor);
    });
    reminderTexture.needsUpdate = true;
  }

  return {
    hide() {
      hud.visible = score.visible = helpPanel.visible = false;
      callout.visible = false;
      hint.visible = false;
      reminder.visible = false;
      previousStatus = "";
    },
    update(game, session, context) {
      const overlays = context.inVR && !session.helpVisible && !session.handSelectionVisible;
      const delta = context.inVR && !session.helpVisible ? Math.max(0, context.delta || 0) : 0;
      const status = `${game.ammo}|${game.score}|${game.reloadMode}|${game.reloadReady}|${game.breakOpen}|${game.completedTandas}|${session.handedness}|${context.rig.valid}`;
      if (status !== previousStatus) {
        previousStatus = status;
        hudRemaining = HUD.feedbackSeconds;
      } else hudRemaining = Math.max(0, hudRemaining - delta);

      const reminderActive =
        game.waitingForReloadPrompt ||
        game.phase === "finished";

      hud.visible =
        overlays &&
        (hudRemaining > 0 || game.reloadRemaining > 0 || game.breakOpen ||
          Boolean(session.handedness && !context.rig.valid));
      score.visible = overlays && (hudRemaining > 0 || game.phase === "finished");
      const reminderLit = game.phase !== "between" || Math.floor(game.betweenElapsed / 0.25) % 2 === 0;
      reminder.visible = overlays && reminderActive && reminderLit;
      hint.visible = overlays && !reminderActive;
      helpPanel.visible = context.inVR && Boolean(session.helpVisible);
      callout.visible = overlays && game.phase === "countdown";
      if (!context.inVR) return;
      layoutPanels(context.viewCamera);
      updateHUD(game);
      updateScore(game);
      if (reminderActive) updateReminder(game, session);
      if (helpPanel.visible) updateHelp(game, session, context.keyboardEnabled);
    },
  };
}
