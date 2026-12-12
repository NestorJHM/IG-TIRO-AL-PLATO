import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { CONTROLS, HUD, SHOTGUN, VR_HELP } from "./config.js";
import { getVRInstruction } from "./messages.js";

export function createVRPanels(camera) {
  const hudCanvas = document.createElement("canvas");
  hudCanvas.width = HUD.width;
  hudCanvas.height = HUD.height;
  const hudContext = hudCanvas.getContext("2d");
  const hudTexture = new THREE.CanvasTexture(hudCanvas);
  const hudMaterial = new THREE.MeshBasicMaterial({
    map: hudTexture,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    fog: false,
  });
  let previousHUD = "";
  const hud = new THREE.Mesh(new THREE.PlaneGeometry(HUD.worldWidth, HUD.worldHeight), hudMaterial);
  hud.name = "player-status";
  hud.renderOrder = HUD.renderOrder;
  hud.visible = false;
  camera.add(hud);
  const helpCanvas = document.createElement("canvas");
  helpCanvas.width = VR_HELP.width;
  helpCanvas.height = VR_HELP.height;
  const helpContext = helpCanvas.getContext("2d");
  const helpTexture = new THREE.CanvasTexture(helpCanvas);
  const helpPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(VR_HELP.worldWidth, VR_HELP.worldHeight),
    new THREE.MeshBasicMaterial({
      map: helpTexture,
      transparent: true,
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  helpPanel.name = "vr-instructions";
  helpPanel.position.copy(VR_HELP.position);
  helpPanel.renderOrder = VR_HELP.renderOrder;
  helpPanel.visible = false;
  camera.add(helpPanel);
  let previousHelp = "";
  function anchorHUD(viewCamera) {
    const views = viewCamera.cameras?.length ? viewCamera.cameras : [viewCamera];
    // Usa el área común de ambos ojos para mantener el panel dentro del visor.
    const left = Math.max(
      ...views.map((view) => {
        const projection = view.projectionMatrix.elements;
        return (HUD.distance * (-1 + projection[8])) / projection[0];
      }),
    );
    const bottom = Math.max(
      ...views.map((view) => {
        const projection = view.projectionMatrix.elements;
        return (HUD.distance * (-1 + projection[9])) / projection[5];
      }),
    );
    hud.position.set(left + HUD.worldWidth / 2, bottom + HUD.worldHeight / 2, -HUD.distance);
  }
  function updateHelp(status, session, keyboardEnabled) {
    const controls = keyboardEnabled
      ? [
          "VR con teclado · V: volver a los mandos reales",
          "1: zurdo · 2: diestro · S / Espacio: empezar",
          "Flechas: apuntar · Espacio: gatillo de la culata",
          "G / H: soltar o agarrar culata / guardamanos",
          "I K / J L / U O: apoyo arriba-abajo / lados / fondo",
          `B: mantener abierta ${SHOTGUN.reloadSeconds} s; soltar para cerrar`,
          "R: recarga automática · C: centrar los mandos",
        ]
      : [
          session.handedness
            ? `Culata: mano ${session.handedness === "left" ? "izquierda" : "derecha"}. Mantén su agarre.`
            : "Antes de jugar, elige DIESTRO o ZURDO.",
          "La otra mano dirige el guardamanos con su agarre.",
          "Gatillo de la culata: empezar, disparar o avanzar.",
          "Recarga: baja el guardamanos para abrir.",
          `Mantén abierta ${SHOTGUN.reloadSeconds} s y vuelve a subirlo para cerrar.`,
          "V: activar simulación de mandos con teclado",
        ];
    const lines = [
      `${status.roundCount} rondas · ${status.totalTandas} tandas de ${status.roundSize} platos`,
      `Cada plato acertado: ${status.options.platePoints} punto`,
      `Dos platos con dos disparos limpios: ${status.options.perfectDoublePoints} puntos en total`,
      `Ovni: +${status.options.ufoPoints} puntos`,
      ...controls,
      `${CONTROLS.labels.start}: empezar · ${CONTROLS.labels.reload}: recargar`,
      "Mover mucho la mira la reduce; acertar la aumenta.",
      `${CONTROLS.labels.help}: cerrar instrucciones y continuar`,
    ];
    const key = lines.join("|");
    if (key === previousHelp) return;
    previousHelp = key;
    helpContext.clearRect(0, 0, VR_HELP.width, VR_HELP.height);
    helpContext.fillStyle = HUD.background;
    helpContext.fillRect(0, 0, VR_HELP.width, VR_HELP.height);
    helpContext.fillStyle = HUD.foreground;
    helpContext.textAlign = "left";
    helpContext.font = `bold ${VR_HELP.headingSize}px ${HUD.fontFamily}`;
    helpContext.fillText(
      "Instrucciones · partida en pausa",
      VR_HELP.padding,
      VR_HELP.headingY,
      VR_HELP.width - VR_HELP.padding * 2,
    );
    helpContext.font = `${VR_HELP.fontSize}px ${HUD.fontFamily}`;
    lines.forEach((line, i) =>
      helpContext.fillText(
        line,
        VR_HELP.padding,
        VR_HELP.firstLineY + i * VR_HELP.lineHeight,
        VR_HELP.width - VR_HELP.padding * 2,
      ),
    );
    helpTexture.needsUpdate = true;
  }
  function updateHUD(status, session, context) {
    const line = getVRInstruction(status, session, context);
    const key = `${status.roundIndex}|${status.ammo}|${status.score}|${line}|${context.keyboardEnabled}`;
    if (key === previousHUD) return;
    previousHUD = key;
    hudContext.clearRect(0, 0, HUD.width, HUD.height);
    hudContext.fillStyle = HUD.background;
    hudContext.fillRect(0, 0, HUD.width, HUD.height);
    hudContext.textAlign = "center";
    hudContext.fillStyle = HUD.muted;
    hudContext.font = `bold ${HUD.headingSize}px ${HUD.fontFamily}`;
    hudContext.fillText(
      `${context.keyboardEnabled ? "TECLADO · " : ""}RONDA ${status.roundIndex + 1}/${status.roundCount} · ${status.score} PUNTOS`,
      HUD.width / 2,
      HUD.headingY,
    );
    hudContext.fillStyle = status.ammo ? HUD.ammoColor : HUD.emptyColor;
    hudContext.font = `bold ${HUD.ammoSize}px ${HUD.fontFamily}`;
    hudContext.fillText(`CARTUCHOS ${status.ammo}/${SHOTGUN.capacity}`, HUD.width / 2, HUD.ammoY);
    hudContext.fillStyle = HUD.foreground;
    hudContext.font = `${HUD.instructionSize}px ${HUD.fontFamily}`;
    hudContext.fillText(line, HUD.width / 2, HUD.instructionY);
    hudTexture.needsUpdate = true;
  }

  return {
    hide() {
      hud.visible = helpPanel.visible = false;
    },
    update(game, session, context) {
      hud.visible = context.inVR && !session.helpVisible && !session.handSelectionVisible;
      helpPanel.visible = context.inVR && Boolean(session.helpVisible);
      if (!context.inVR) return;
      anchorHUD(context.viewCamera);
      updateHUD(game, session, context);
      if (helpPanel.visible) updateHelp(game, session, context.keyboardEnabled);
    },
  };
}
