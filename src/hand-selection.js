import * as THREE from "https://unpkg.com/three@0.126.0/build/three.module.js";
import { HAND_SELECTION as C } from "./config.js";

export function createHandSelection(camera) {
  const group = new THREE.Group();
  group.name = "handedness-menu";
  group.position.copy(C.position);
  group.visible = false;
  camera.add(group);
  const cards = [];
  const hints = [];
  const raycaster = new THREE.Raycaster();
  const rotation = new THREE.Quaternion();
  const forward = new THREE.Vector3(0, 0, -1);
  for (const [index, choice] of C.choices.entries()) {
    const canvas = document.createElement("canvas");
    canvas.width = C.textureWidth;
    canvas.height = C.textureHeight;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = C.background;
    ctx.fillRect(0, 0, C.textureWidth, C.textureHeight);
    ctx.textAlign = "center";
    ctx.fillStyle = C.labelColor;
    ctx.font = `bold ${C.labelSize}px system-ui`;
    ctx.fillText(choice.label, C.textureWidth / 2, C.labelY, C.textureWidth - C.padding * 2);
    ctx.fillStyle = C.textColor;
    ctx.font = `${C.textSize}px system-ui`;
    ctx.fillText(
      `Culata: mano ${choice.stock}`,
      C.textureWidth / 2,
      C.stockY,
      C.textureWidth - C.padding * 2,
    );
    ctx.fillText(
      `Guardamanos: ${choice.front}`,
      C.textureWidth / 2,
      C.frontY,
      C.textureWidth - C.padding * 2,
    );
    ctx.fillStyle = C.hintColor;
    ctx.fillText(
      "Apunta y pulsa el gatillo",
      C.textureWidth / 2,
      C.hintY,
      C.textureWidth - C.padding * 2,
    );
    const card = new THREE.Mesh(
      new THREE.PlaneGeometry(C.width, C.height),
      new THREE.MeshBasicMaterial({
        map: new THREE.CanvasTexture(canvas),
        color: C.normalTint,
        depthTest: false,
        depthWrite: false,
        fog: false,
      }),
    );
    card.name = `hand-choice-${choice.hand}`;
    card.userData.handedness = choice.hand;
    card.position.x = (index - (C.choices.length - 1) / 2) * (C.width + C.gap);
    card.renderOrder = C.renderOrder;
    group.add(card);
    cards.push(card);
    hints.push({ ctx, texture: card.material.map });
  }
  const headingCanvas = document.createElement("canvas");
  headingCanvas.width = C.headingTextureWidth;
  headingCanvas.height = C.headingTextureHeight;
  const ctx = headingCanvas.getContext("2d");
  ctx.fillStyle = C.background;
  ctx.fillRect(0, 0, C.headingTextureWidth, C.headingTextureHeight);
  ctx.fillStyle = C.textColor;
  ctx.textAlign = "center";
  ctx.font = `bold ${C.headingSize}px system-ui`;
  ctx.fillText(
    "Antes de empezar: ¿diestro o zurdo?",
    C.headingTextureWidth / 2,
    C.headingTextureHeight / 2 + C.headingSize / 3,
    C.headingTextureWidth - C.padding * 2,
  );
  const heading = new THREE.Mesh(
    new THREE.PlaneGeometry(C.headingWidth, C.headingHeight),
    new THREE.MeshBasicMaterial({
      map: new THREE.CanvasTexture(headingCanvas),
      depthTest: false,
      depthWrite: false,
      fog: false,
    }),
  );
  heading.position.y = C.headingY;
  heading.renderOrder = C.renderOrder;
  group.add(heading);

  function intersect(controller) {
    camera.updateWorldMatrix(true, true);
    controller.updateWorldMatrix(true, false);
    controller.getWorldPosition(raycaster.ray.origin);
    controller.getWorldQuaternion(rotation);
    raycaster.ray.direction.copy(forward).applyQuaternion(rotation).normalize();
    return raycaster.intersectObjects(cards, false)[0] || null;
  }
  return {
    group,
    setKeyboardMode(enabled) {
      for (const { ctx, texture } of hints) {
        ctx.fillStyle = C.background;
        ctx.fillRect(
          0,
          C.hintY - C.textSize,
          C.textureWidth,
          C.textureHeight - C.hintY + C.textSize,
        );
        ctx.fillStyle = C.hintColor;
        ctx.textAlign = "center";
        ctx.font = `${C.textSize}px system-ui`;
        ctx.fillText(
          enabled ? "1: zurdo · 2: diestro" : "Apunta y pulsa el gatillo",
          C.textureWidth / 2,
          C.hintY,
          C.textureWidth - C.padding * 2,
        );
        texture.needsUpdate = true;
      }
    },
    setVisible(value) {
      group.visible = value;
    },
    select(controller) {
      return group.visible ? intersect(controller)?.object.userData.handedness || null : null;
    },
    update(hands) {
      const hovered = new Set();
      for (const hand of hands) {
        hand.menuRay.visible =
          group.visible && Boolean(hand.inputSource) && hand.controller.visible;
        if (!hand.menuRay.visible) continue;
        const hit = intersect(hand.controller);
        hand.menuRay.scale.z = hit ? hit.distance : C.rayDistance;
        if (hit) hovered.add(hit.object);
      }
      for (const card of cards)
        card.material.color.setHex(hovered.has(card) ? C.hoverTint : C.normalTint);
    },
  };
}
